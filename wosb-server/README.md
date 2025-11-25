# WOSB Chat Server

Discord OAuth 인증을 사용하는 실시간 채팅 서버

## 📋 기능

- ✅ Discord OAuth 2.0 로그인
- ✅ 실시간 채팅 (Socket.io)
- ✅ 채널 관리
- ✅ 길드 시스템
- ✅ 게시판
- ✅ SQLite 데이터베이스

## 🚀 설치 방법

### 1. 패키지 설치
```bash
npm install
```

### 2. Discord 개발자 앱 설정

1. https://discord.com/developers/applications 접속
2. "New Application" 클릭
3. OAuth2 설정:
   - Redirect URIs: `http://sdt-ad.xyz/auth/discord/callback`
   - Scopes: `identify`, `email`
4. Client ID와 Client Secret 복사

### 3. 환경 변수 설정

`.env` 파일 생성:
```bash
cp .env.example .env
```

`.env` 파일 수정:
```env
DISCORD_CLIENT_ID=your_client_id_here
DISCORD_CLIENT_SECRET=your_secret_here
DISCORD_CALLBACK_URL=http://sdt-ad.xyz/auth/discord/callback
PORT=3000
SESSION_SECRET=random_secret_key_12345
DOMAIN=http://sdt-ad.xyz
```

### 4. 데이터베이스 초기화
```bash
node database.js
```

### 5. 서버 실행
```bash
npm start
```

개발 모드 (자동 재시작):
```bash
npm run dev
```

## 🌐 Cloudflare Tunnel 설정

### 1. cloudflared 설치
```bash
# Windows
winget install --id Cloudflare.cloudflared

# macOS
brew install cloudflare/cloudflare/cloudflared

# Linux
wget https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
sudo mv cloudflared-linux-amd64 /usr/local/bin/cloudflared
sudo chmod +x /usr/local/bin/cloudflared
```

### 2. 로그인
```bash
cloudflared tunnel login
```

### 3. 터널 생성
```bash
cloudflared tunnel create wosb-chat
```

### 4. DNS 설정
```bash
cloudflared tunnel route dns wosb-chat sdt-ad.xyz
```

### 5. 설정 파일 생성

`config.yml` 생성:
```yaml
tunnel: <YOUR_TUNNEL_ID>
credentials-file: /path/to/.cloudflared/<YOUR_TUNNEL_ID>.json

ingress:
  - hostname: sdt-ad.xyz
    service: http://localhost:3000
  - service: http_status:404
```

### 6. 터널 실행
```bash
cloudflared tunnel run wosb-chat
```

## 📡 API 엔드포인트

### 인증
- `GET /auth/discord` - Discord 로그인
- `GET /auth/discord/callback` - OAuth 콜백
- `GET /auth/logout` - 로그아웃
- `GET /auth/me` - 현재 사용자 정보

### 채널
- `GET /api/channels` - 채널 목록
- `POST /api/channels` - 채널 생성
- `GET /api/channels/:id/messages` - 채널 메시지

### 길드
- `GET /api/guilds` - 길드 목록
- `POST /api/guilds` - 길드 생성
- `PUT /api/guilds/:id` - 길드 수정
- `DELETE /api/guilds/:id` - 길드 삭제

### 게시판
- `GET /api/posts` - 게시글 목록
- `POST /api/posts` - 게시글 작성

## 🔌 Socket.IO 이벤트

### 클라이언트 → 서버
- `join-channel` - 채널 입장
- `leave-channel` - 채널 퇴장
- `send-message` - 메시지 전송

### 서버 → 클라이언트
- `new-message` - 새 메시지
- `member-count-updated` - 멤버 수 업데이트
- `channel-created` - 채널 생성
- `guild-created` - 길드 생성
- `guild-updated` - 길드 수정
- `guild-deleted` - 길드 삭제
- `post-created` - 게시글 작성

## 📁 프로젝트 구조

```
wosb-server/
├── server.js          # 메인 서버
├── database.js        # DB 초기화
├── package.json       # 패키지 정보
├── .env              # 환경 변수
├── .env.example      # 환경 변수 예시
└── wosb.db           # SQLite 데이터베이스
```

## 🐛 트러블슈팅

### 포트가 이미 사용 중
```bash
# 프로세스 찾기
netstat -ano | findstr :3000  # Windows
lsof -i :3000                 # macOS/Linux

# 프로세스 종료
taskkill /PID <PID> /F        # Windows
kill -9 <PID>                 # macOS/Linux
```

### Discord OAuth 오류
- Redirect URI가 정확한지 확인
- Discord 개발자 앱에서 Bot이 아닌 OAuth2 사용
- HTTPS 필요 없음 (로컬 테스트는 HTTP 가능)

## 📝 TODO

- [ ] 관리자 권한 시스템
- [ ] 채널 비밀번호 검증
- [ ] 파일 업로드
- [ ] 이미지 호스팅
- [ ] Rate limiting
- [ ] 로그 시스템

## 📄 라이선스

MIT License
