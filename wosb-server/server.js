require('dotenv').config();
const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const session = require('express-session');
const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;
const db = require('./database');

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
  cors: {
    origin: process.env.DOMAIN || 'http://localhost:3000',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// 미들웨어
app.use(cors({
  origin: process.env.DOMAIN || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 세션 설정
app.use(session({
  secret: process.env.SESSION_SECRET || 'wosb-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7일
    httpOnly: true,
    secure: false, // 로컬 개발 시 false, 프로덕션에서는 true
    sameSite: 'lax' // CORS 문제 해결
  }
}));

// Passport 초기화
app.use(passport.initialize());
app.use(passport.session());

// Discord OAuth 전략
passport.use(new DiscordStrategy({
  clientID: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  callbackURL: process.env.DISCORD_CALLBACK_URL,
  scope: ['identify', 'email']
}, (accessToken, refreshToken, profile, done) => {
  // 사용자 DB에 저장 또는 업데이트
  const userId = `discord-${profile.id}`;
  
  // Discord avatar URL 생성
  const avatarUrl = profile.avatar 
    ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
    : `https://cdn.discordapp.com/embed/avatars/${parseInt(profile.discriminator) % 5}.png`;
  
  try {
    const stmt = db.prepare(`
      INSERT INTO users (id, discord_id, username, avatar, discriminator)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(discord_id) DO UPDATE SET
        username = excluded.username,
        avatar = excluded.avatar,
        discriminator = excluded.discriminator
    `);
    
    stmt.run(
      userId,
      profile.id,
      profile.username,
      avatarUrl,
      profile.discriminator
    );

    const user = db.prepare('SELECT * FROM users WHERE discord_id = ?').get(profile.id);
    return done(null, user);
  } catch (error) {
    return done(error);
  }
}));

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser((id, done) => {
  try {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    done(null, user);
  } catch (error) {
    done(error);
  }
});

// 인증 미들웨어
function isAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ error: '로그인이 필요합니다.' });
}

// ============ API 라우트 ============

// 헬스 체크
app.get('/', (req, res) => {
  res.json({ 
    message: 'WOSB Chat Server',
    status: 'running',
    version: '1.0.0'
  });
});

// Discord OAuth 로그인
app.get('/auth/discord', passport.authenticate('discord'));

// Discord OAuth 콜백
app.get('/auth/discord/callback',
  passport.authenticate('discord', { failureRedirect: '/login' }),
  (req, res) => {
    res.redirect(process.env.DOMAIN || 'http://localhost:3000');
  }
);

// 로그아웃
app.get('/auth/logout', (req, res) => {
  req.logout(() => {
    res.json({ success: true });
  });
});

// 현재 사용자 정보
app.get('/auth/me', isAuthenticated, (req, res) => {
  res.json(req.user);
});

// 채널 목록
app.get('/api/channels', isAuthenticated, (req, res) => {
  const channels = db.prepare('SELECT * FROM channels ORDER BY created_at DESC').all();
  res.json(channels);
});

// 채널 생성
app.post('/api/channels', isAuthenticated, (req, res) => {
  const { name, type, password } = req.body;
  const id = `channel-${Date.now()}`;
  
  const stmt = db.prepare(`
    INSERT INTO channels (id, name, type, password, owner_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  
  stmt.run(id, name, type || 'text', password, req.user.id);
  
  const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(id);
  io.emit('channel-created', channel);
  res.json(channel);
});

// 채널 메시지 조회
app.get('/api/channels/:id/messages', isAuthenticated, (req, res) => {
  const messages = db.prepare(`
    SELECT m.*, u.username, u.avatar
    FROM messages m
    JOIN users u ON m.user_id = u.id
    WHERE m.channel_id = ?
    ORDER BY m.created_at DESC
    LIMIT 100
  `).all(req.params.id);
  
  res.json(messages.reverse());
});

// 길드 목록
app.get('/api/guilds', isAuthenticated, (req, res) => {
  const guilds = db.prepare(`
    SELECT g.*, u.username as owner_name
    FROM guilds g
    LEFT JOIN users u ON g.owner_id = u.id
    ORDER BY g.created_at DESC
  `).all();
  res.json(guilds);
});

// 길드 생성
app.post('/api/guilds', isAuthenticated, (req, res) => {
  const { name, game, description, members, recruiting, contact, logo } = req.body;
  const id = `guild-${Date.now()}`;
  
  const stmt = db.prepare(`
    INSERT INTO guilds (id, name, game, description, members, recruiting, contact, logo, owner_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  stmt.run(id, name, game, description, members || 0, recruiting || 'open', contact, logo, req.user.id);
  
  const guild = db.prepare('SELECT * FROM guilds WHERE id = ?').get(id);
  io.emit('guild-created', guild);
  res.json(guild);
});

// 길드 수정
app.put('/api/guilds/:id', isAuthenticated, (req, res) => {
  const guild = db.prepare('SELECT * FROM guilds WHERE id = ?').get(req.params.id);
  
  if (!guild) {
    return res.status(404).json({ error: '길드를 찾을 수 없습니다.' });
  }
  
  if (guild.owner_id !== req.user.id && !req.user.is_admin) {
    return res.status(403).json({ error: '권한이 없습니다.' });
  }
  
  const { name, game, description, members, recruiting, contact, logo } = req.body;
  
  const stmt = db.prepare(`
    UPDATE guilds
    SET name = ?, game = ?, description = ?, members = ?, recruiting = ?, contact = ?, logo = ?
    WHERE id = ?
  `);
  
  stmt.run(name, game, description, members, recruiting, contact, logo, req.params.id);
  
  const updated = db.prepare('SELECT * FROM guilds WHERE id = ?').get(req.params.id);
  io.emit('guild-updated', updated);
  res.json(updated);
});

// 길드 삭제
app.delete('/api/guilds/:id', isAuthenticated, (req, res) => {
  const guild = db.prepare('SELECT * FROM guilds WHERE id = ?').get(req.params.id);
  
  if (!guild) {
    return res.status(404).json({ error: '길드를 찾을 수 없습니다.' });
  }
  
  if (guild.owner_id !== req.user.id && !req.user.is_admin) {
    return res.status(403).json({ error: '권한이 없습니다.' });
  }
  
  db.prepare('DELETE FROM guilds WHERE id = ?').run(req.params.id);
  io.emit('guild-deleted', req.params.id);
  res.json({ success: true });
});

// 게시판 목록
app.get('/api/posts', isAuthenticated, (req, res) => {
  const posts = db.prepare(`
    SELECT p.*, u.username
    FROM posts p
    JOIN users u ON p.author_id = u.id
    ORDER BY p.created_at DESC
  `).all();
  res.json(posts);
});

// 게시글 작성
app.post('/api/posts', isAuthenticated, (req, res) => {
  const { title, content } = req.body;
  const id = `post-${Date.now()}`;
  
  const stmt = db.prepare(`
    INSERT INTO posts (id, title, content, author_id)
    VALUES (?, ?, ?, ?)
  `);
  
  stmt.run(id, title, content, req.user.id);
  
  const post = db.prepare(`
    SELECT p.*, u.username
    FROM posts p
    JOIN users u ON p.author_id = u.id
    WHERE p.id = ?
  `).get(id);
  
  io.emit('post-created', post);
  res.json(post);
});

// 게시글 삭제
app.delete('/api/posts/:id', isAuthenticated, (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  
  if (!post) {
    return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
  }
  
  if (post.author_id !== req.user.id && !req.user.is_admin) {
    return res.status(403).json({ error: '권한이 없습니다.' });
  }
  
  db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
  io.emit('post-deleted', req.params.id);
  res.json({ success: true });
});

// ============ Socket.IO ============

io.on('connection', (socket) => {
  console.log('✅ 사용자 연결:', socket.id);

  // 채널 입장
  socket.on('join-channel', (channelId) => {
    socket.join(channelId);
    console.log(`사용자 ${socket.id}가 채널 ${channelId}에 입장`);
    
    // 채널 멤버 수 업데이트
    const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId);
    if (channel) {
      const memberCount = io.sockets.adapter.rooms.get(channelId)?.size || 0;
      db.prepare('UPDATE channels SET members = ? WHERE id = ?').run(memberCount, channelId);
      io.to(channelId).emit('member-count-updated', { channelId, count: memberCount });
    }
  });

  // 채널 퇴장
  socket.on('leave-channel', (channelId) => {
    socket.leave(channelId);
    console.log(`사용자 ${socket.id}가 채널 ${channelId}에서 퇴장`);
    
    // 채널 멤버 수 업데이트
    const memberCount = io.sockets.adapter.rooms.get(channelId)?.size || 0;
    db.prepare('UPDATE channels SET members = ? WHERE id = ?').run(memberCount, channelId);
    io.to(channelId).emit('member-count-updated', { channelId, count: memberCount });
  });

  // 메시지 전송
  socket.on('send-message', (data) => {
    const { channelId, userId, text } = data;
    const id = `msg-${Date.now()}`;
    
    // DB에 저장
    db.prepare(`
      INSERT INTO messages (id, channel_id, user_id, text)
      VALUES (?, ?, ?, ?)
    `).run(id, channelId, userId, text);
    
    // 메시지 브로드캐스트
    const message = db.prepare(`
      SELECT m.*, u.username, u.avatar
      FROM messages m
      JOIN users u ON m.user_id = u.id
      WHERE m.id = ?
    `).get(id);
    
    io.to(channelId).emit('new-message', message);
  });

  socket.on('disconnect', () => {
    console.log('❌ 사용자 연결 해제:', socket.id);
  });
});

// 서버 시작
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 서버 실행 중: http://localhost:${PORT}`);
  console.log(`📡 Socket.IO 준비 완료`);
  console.log(`🔐 Discord OAuth: ${process.env.DISCORD_CALLBACK_URL}`);
});
