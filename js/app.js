class GameOverlayChatApp {
  constructor() {
    this.currentUser = null;
    this.channels = [];
    this.guilds = [];
    this.notices = [];
    this.currentChannel = null;
    this.currentGuild = null;
    this.currentNotice = null;
    this.messages = {};
    this.socket = null;
    this.SERVER_URL = window.config ? window.config.SERVER_URL : 'https://sdt-ad.xyz';
    this.API_URL = window.config ? window.config.API_URL : 'https://sdt-ad.xyz/api';
    this.init();
  }

  async init() {
    await this.checkAuth();
    this.setupEventListeners();
    if (this.currentUser) {
      this.connectSocket();
      await this.loadChannels();
      await this.loadGuilds();
      await this.loadNotices();
    }
  }

  // Socket.IO 연결
  connectSocket() {
    this.socket = io(this.SERVER_URL, {
      withCredentials: true,
      transports: ['websocket', 'polling']
    });

    this.socket.on('connect', () => {
      console.log('✅ Socket.IO 연결됨:', this.socket.id);
    });

    this.socket.on('disconnect', () => {
      console.log('❌ Socket.IO 연결 끊김');
    });

    // 새 메시지 수신
    this.socket.on('new-message', (message) => {
      console.log('📨 새 메시지:', message);
      this.handleNewMessage(message);
    });

    // 채널 생성 알림
    this.socket.on('channel-created', (channel) => {
      console.log('📢 새 채널:', channel);
      this.channels.push(channel);
      this.renderChannels();
    });

    // 길드 업데이트 알림
    this.socket.on('guild-created', (guild) => {
      this.guilds.push(guild);
      this.renderGuilds();
    });

    this.socket.on('guild-updated', (guild) => {
      const index = this.guilds.findIndex(g => g.id === guild.id);
      if (index !== -1) {
        this.guilds[index] = guild;
        this.renderGuilds();
      }
    });

    this.socket.on('guild-deleted', (guildId) => {
      this.guilds = this.guilds.filter(g => g.id !== guildId);
      this.renderGuilds();
    });

    // 게시글 알림
    this.socket.on('post-created', (post) => {
      this.notices.unshift(post);
      this.renderNotices();
    });
  }

  // 새 메시지 처리
  handleNewMessage(message) {
    if (message.channel_id) {
      if (!this.messages[message.channel_id]) {
        this.messages[message.channel_id] = [];
      }
      this.messages[message.channel_id].push(message);
      
      // 현재 채널이면 화면 업데이트
      if (this.currentChannel && this.currentChannel.id === message.channel_id) {
        this.renderMessages();
      }
    }
  }

  // ===== 인증 관리 =====
  async checkAuth() {
    try {
      const result = await window.electronAPI.checkAuth();
      if (result.success && result.user) {
        this.currentUser = result.user;
        this.showMainScreen();
        return true;
      } else {
        this.showLoginScreen();
        return false;
      }
    } catch (error) {
      console.error('인증 확인 실패:', error);
      this.showLoginScreen();
      return false;
    }
  }

  // ===== 이벤트 리스너 =====
  setupEventListeners() {
    // 로그인
    document.getElementById('discordLoginBtn').addEventListener('click', () => {
      this.loginWithDiscord();
    });

    // 로그아웃
    document.getElementById('logoutBtn').addEventListener('click', () => {
      this.logout();
    });

    // 닉네임 수정
    document.getElementById('editNicknameBtn').addEventListener('click', () => {
      this.openNicknameModal();
    });

    document.getElementById('saveNicknameBtn').addEventListener('click', () => {
      this.saveNickname();
    });

    document.getElementById('cancelNicknameBtn').addEventListener('click', () => {
      this.closeNicknameModal();
    });

    // 채널 생성
    document.getElementById('createChannelBtn').addEventListener('click', () => {
      this.openCreateChannelModal();
    });

    document.getElementById('confirmCreateChannelBtn').addEventListener('click', () => {
      this.createChannel();
    });

    document.getElementById('cancelCreateChannelBtn').addEventListener('click', () => {
      this.closeCreateChannelModal();
    });

    // 채팅 기능
    document.getElementById('closeChatBtn').addEventListener('click', () => {
      this.closeChatWindow();
    });

    document.getElementById('sendMessageBtn').addEventListener('click', () => {
      this.sendMessage();
    });

    document.getElementById('chatInput').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.sendMessage();
      }
    });

    // 길드 기능
    document.getElementById('createGuildBtn').addEventListener('click', () => {
      this.openGuildFormModal();
    });

    document.getElementById('saveGuildBtn').addEventListener('click', () => {
      this.saveGuild();
    });

    document.getElementById('cancelGuildFormBtn').addEventListener('click', () => {
      this.closeGuildFormModal();
    });


    document.getElementById('guildLogoInput').addEventListener('change', (e) => {
      this.previewGuildLogo(e);
    });

    // 게시판 기능
    document.getElementById('createNoticeBtn').addEventListener('click', () => {
      this.openNoticeFormModal();
    });

    document.getElementById('saveNoticeBtn').addEventListener('click', () => {
      this.saveNotice();
    });

    document.getElementById('cancelNoticeFormBtn').addEventListener('click', () => {
      this.closeNoticeFormModal();
    });

    // 모달 외부 클릭
    document.getElementById('nicknameModal').addEventListener('click', (e) => {
      if (e.target.id === 'nicknameModal') this.closeNicknameModal();
    });

    document.getElementById('createChannelModal').addEventListener('click', (e) => {
      if (e.target.id === 'createChannelModal') this.closeCreateChannelModal();
    });

    document.getElementById('guildFormModal').addEventListener('click', (e) => {
      if (e.target.id === 'guildFormModal') this.closeGuildFormModal();
    });

    document.getElementById('guildDetailModal').addEventListener('click', (e) => {
      if (e.target.id === 'guildDetailModal') this.closeGuildDetailModal();
    });

    document.getElementById('noticeFormModal').addEventListener('click', (e) => {
      if (e.target.id === 'noticeFormModal') this.closeNoticeFormModal();
    });

    document.getElementById('noticeDetailModal').addEventListener('click', (e) => {
      if (e.target.id === 'noticeDetailModal') this.closeNoticeDetailModal();
    });
  }

  // ===== 로그인 =====
  async loginWithDiscord() {
    this.showNotification('Discord 로그인 중...', 'info');
    
    try {
      const result = await window.electronAPI.discordLogin();
      
      if (result.success) {
        // 로그인 성공 후 사용자 정보 가져오기
        const authResult = await window.electronAPI.checkAuth();
        if (authResult.success && authResult.user) {
          this.currentUser = authResult.user;
          this.showMainScreen();
          this.connectSocket();
          await this.loadChannels();
          await this.loadGuilds();
          await this.loadNotices();
          this.showNotification('Discord 로그인 성공!', 'success');
        }
      } else if (result.cancelled) {
        this.showNotification('로그인이 취소되었습니다.', 'info');
      } else {
        this.showNotification('로그인에 실패했습니다.', 'error');
      }
    } catch (error) {
      console.error('로그인 오류:', error);
      this.showNotification('로그인 중 오류가 발생했습니다.', 'error');
    }
  }

  async logout() {
    if (confirm('로그아웃 하시겠습니까?')) {
      try {
        await window.electronAPI.logout();
        
        // Socket 연결 끊기
        if (this.socket) {
          this.socket.disconnect();
          this.socket = null;
        }
        
        this.currentUser = null;
        this.channels = [];
        this.guilds = [];
        this.notices = [];
        this.closeChatWindow();
        this.showLoginScreen();
        this.showNotification('로그아웃 되었습니다.', 'info');
      } catch (error) {
        console.error('로그아웃 오류:', error);
        this.showNotification('로그아웃 중 오류가 발생했습니다.', 'error');
      }
    }
  }

  // ===== 화면 전환 =====
  showLoginScreen() {
    document.getElementById('loginScreen').classList.add('active');
    document.getElementById('mainScreen').classList.remove('active');
  }

  showMainScreen() {
    document.getElementById('loginScreen').classList.remove('active');
    document.getElementById('mainScreen').classList.add('active');
    this.updateUserInfo();
  }

  updateUserInfo() {
    if (this.currentUser) {
      // Discord username 사용 (nickname 대신)
      const displayName = this.currentUser.username || this.currentUser.nickname || 'User';
      document.getElementById('headerNickname').textContent = displayName;
      document.getElementById('headerAvatar').src = this.currentUser.avatar || 'assets/logo.png';
    }
  }

  // ===== 닉네임 수정 =====
  openNicknameModal() {
    document.getElementById('nicknameModal').classList.add('active');
    const currentName = this.currentUser.username || this.currentUser.nickname || '';
    document.getElementById('newNickname').value = currentName;
    document.getElementById('newNickname').focus();
  }

  closeNicknameModal() {
    document.getElementById('nicknameModal').classList.remove('active');
  }

  saveNickname() {
    const newNickname = document.getElementById('newNickname').value.trim();
    
    if (!newNickname || newNickname.length < 2 || newNickname.length > 20) {
      alert('닉네임은 2~20자 사이여야 합니다.');
      return;
    }

    // username 필드 업데이트
    this.currentUser.username = newNickname;
    this.currentUser.nickname = newNickname; // 호환성
    this.updateUserInfo();
    this.closeNicknameModal();
    this.showNotification('닉네임이 변경되었습니다!', 'success');
  }

  // ===== 채널 관리 =====
  openCreateChannelModal() {
    document.getElementById('createChannelModal').classList.add('active');
  }

  closeCreateChannelModal() {
    document.getElementById('createChannelModal').classList.remove('active');
    document.getElementById('channelName').value = '';
    document.getElementById('channelPassword').value = '';
    document.getElementById('channelDescription').value = '';
  }

  async createChannel() {
    const name = document.getElementById('channelName').value.trim();
    const password = document.getElementById('channelPassword').value;
    const description = document.getElementById('channelDescription').value.trim();

    if (!name) {
      alert('채널 이름을 입력해주세요.');
      return;
    }

    console.log('🔷 채널 생성 시도:', { name, password });

    try {
      console.log('🔷 API 호출 중...');
      const result = await window.electronAPI.apiPost('/channels', {
        name: name,
        type: 'text',
        password: password || null
      });

      console.log('🔷 API 응답:', result);

      if (result.success) {
        this.closeCreateChannelModal();
        this.showNotification(`채널 "${name}"이(가) 생성되었습니다!`, 'success');
        await this.loadChannels();
      } else {
        console.error('❌ 채널 생성 실패:', result);
        alert('채널 생성 실패: ' + (result.error?.error || JSON.stringify(result.error) || '알 수 없는 오류'));
      }
    } catch (error) {
      console.error('❌ 채널 생성 오류:', error);
      alert('채널 생성 중 오류가 발생했습니다: ' + error.message);
    }
  }

  saveChannelsToStorage() {
    // 더 이상 사용하지 않음 - 서버 API 사용
  }

  async loadChannels() {
    try {
      console.log('🔷 채널 목록 로딩 시작...');
      const result = await window.electronAPI.apiGet('/channels');
      
      console.log('🔷 API 응답:', result);
      
      if (result.success) {
        this.channels = result.data || [];
        console.log('✅ 채널 목록 로드 성공:', this.channels.length, '개');
      } else {
        console.error('❌ 채널 목록 로드 실패:', result);
        this.channels = [];
      }
    } catch (error) {
      console.error('❌ 채널 목록 로드 오류:', error);
      this.channels = [];
    }

    console.log('🔷 renderChannels 호출, channels:', this.channels);
    this.renderChannels(this.channels);
  }

  searchChannels(query) {
    if (!query.trim()) {
      this.renderChannels(this.channels);
      return;
    }

    const filtered = this.channels.filter(channel => 
      channel.name.toLowerCase().includes(query.toLowerCase())
    );
    this.renderChannels(filtered);
  }

  renderChannels(channels) {
    const channelList = document.getElementById('channelList');
    
    // 안전 장치
    if (!channels || !Array.isArray(channels)) {
      console.warn('channels가 유효하지 않음:', channels);
      channels = [];
    }
    
    if (channels.length === 0) {
      channelList.innerHTML = '<p style="text-align: center; color: #999; padding: 20px;">검색 결과가 없습니다.</p>';
      return;
    }

    channelList.innerHTML = channels.map(channel => {
      const hasPassword = !!channel.password;
      const icon = hasPassword ? '🔒' : 
                   channel.type === 'voice' ? '🔊' :
                   channel.type === 'game' ? '🎮' : '💬';
      
      return `
        <div class="channel-item" data-channel-id="${channel.id}">
          <div class="channel-info">
            <span class="channel-name">${icon} ${this.escapeHtml(channel.name)}</span>
            <span class="channel-users">👥 ${channel.members || 0}명</span>
          </div>
          <button class="btn-join" onclick="app.joinChannel('${channel.id}', ${hasPassword})">입장</button>
        </div>
      `;
    }).join('');
  }

  async joinChannel(channelId, hasPassword) {
    console.log('🔷 채널 입장 시도:', channelId, 'hasPassword:', hasPassword);
    
    const channel = this.channels.find(c => c.id == channelId);
    
    if (!channel) {
      console.error('❌ 채널을 찾을 수 없음:', channelId);
      alert('채널을 찾을 수 없습니다.');
      return;
    }

    console.log('✅ 채널 찾음:', channel);

    if (hasPassword && channel.password) {
      // prompt() 대신 커스텀 모달 사용
      const password = await this.showPasswordModal();
      
      if (!password) {
        console.log('⚠️ 비밀번호 입력 취소됨');
        return;
      }
      
      if (password !== channel.password) {
        alert('비밀번호가 틀렸습니다.');
        return;
      }
    }

    this.currentChannel = channel;
    
    // Socket.IO로 채널 입장
    if (this.socket) {
      console.log('🔷 Socket.IO로 채널 입장:', channelId);
      this.socket.emit('join-channel', channelId);
      
      // 채널 메시지 로드
      await this.loadChannelMessages(channelId);
    } else {
      console.warn('⚠️ Socket.IO 연결 없음');
    }
    
    // Electron 환경인지 확인
    if (window.electronAPI && window.electronAPI.openOverlay) {
      console.log('🔷 오버레이 창 열기 시도');
      // 오버레이 창 열기
      window.electronAPI.openOverlay(channel).then(() => {
        console.log('✅ 오버레이 창 열림');
        this.showNotification(`"${channel.name}" 채널 오버레이가 열렸습니다!`, 'success');
        
        // 오버레이로부터 메시지 수신
        window.electronAPI.onNewMessageFromOverlay((message) => {
          this.handleMessageFromOverlay(message);
        });
      }).catch(error => {
        console.error('❌ 오버레이 창 열기 실패:', error);
        alert('오버레이 창을 열 수 없습니다: ' + error.message);
      });
    } else {
      console.log('🔷 브라우저 환경 - 채팅창 열기');
      // 브라우저 환경: 기존 채팅창 사용
      this.openChatWindow(channel);
      this.showNotification(`"${channel.name}" 채널에 입장했습니다!`, 'success');
    }
  }

  // 비밀번호 입력 모달 (prompt 대체)
  showPasswordModal() {
    return new Promise((resolve) => {
      const modal = document.getElementById('channelPasswordModal');
      const input = document.getElementById('channelPasswordInput');
      const confirmBtn = document.getElementById('confirmPasswordBtn');
      const cancelBtn = document.getElementById('cancelPasswordBtn');
      
      // 초기화
      input.value = '';
      modal.classList.add('active');
      input.focus();
      
      const cleanup = () => {
        modal.classList.remove('active');
        confirmBtn.removeEventListener('click', onConfirm);
        cancelBtn.removeEventListener('click', onCancel);
        input.removeEventListener('keypress', onKeyPress);
      };
      
      const onConfirm = () => {
        const password = input.value;
        cleanup();
        resolve(password);
      };
      
      const onCancel = () => {
        cleanup();
        resolve(null);
      };
      
      const onKeyPress = (e) => {
        if (e.key === 'Enter') {
          onConfirm();
        } else if (e.key === 'Escape') {
          onCancel();
        }
      };
      
      confirmBtn.addEventListener('click', onConfirm);
      cancelBtn.addEventListener('click', onCancel);
      input.addEventListener('keypress', onKeyPress);
    });
  }

  async loadChannelMessages(channelId) {
    try {
      const result = await window.electronAPI.apiGet(`/channels/${channelId}/messages`);
      
      if (result.success) {
        this.messages[channelId] = result.data;
      } else {
        console.error('메시지 로드 실패:', result.status);
        this.messages[channelId] = [];
      }
    } catch (error) {
      console.error('메시지 로드 오류:', error);
      this.messages[channelId] = [];
    }
  }

  handleMessageFromOverlay(message) {
    // 오버레이에서 온 메시지를 Socket.IO로 전송
    if (this.socket && this.currentChannel) {
      this.socket.emit('send-message', {
        channelId: this.currentChannel.id,
        userId: this.currentUser.id,
        text: message.text
      });
    }
  }

  // ===== 채팅 기능 =====
  openChatWindow(channel) {
    document.getElementById('chatWindow').classList.add('active');
    document.getElementById('chatChannelIcon').textContent = 
      channel.type === 'voice' ? '🔊' :
      channel.type === 'game' ? '🎮' : '💬';
    document.getElementById('chatChannelName').textContent = channel.name;
    document.getElementById('chatMemberCount').textContent = `👥 ${channel.members}명`;
    
    this.loadMessages(channel.id);
  }

  closeChatWindow() {
    document.getElementById('chatWindow').classList.remove('active');
    this.currentChannel = null;
  }

  loadMessages(channelId) {
    if (!this.messages[channelId]) {
      this.messages[channelId] = [
        {
          id: 1,
          author: '시스템',
          avatar: 'assets/logo.png',
          text: `${this.currentChannel.name}에 오신 것을 환영합니다!`,
          time: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
        }
      ];
    }

    this.renderMessages(channelId);
  }

  renderMessages(channelId) {
    const messagesContainer = document.getElementById('chatMessages');
    const messages = this.messages[channelId] || [];

    messagesContainer.innerHTML = messages.map(msg => `
      <div class="chat-message">
        <img src="${msg.avatar}" alt="${msg.author}" class="chat-message-avatar">
        <div class="chat-message-content">
          <div class="chat-message-header">
            <span class="chat-message-author">${this.escapeHtml(msg.author)}</span>
            <span class="chat-message-time">${msg.time}</span>
          </div>
          <div class="chat-message-text">${this.escapeHtml(msg.text)}</div>
        </div>
      </div>
    `).join('');

    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  sendMessage() {
    const input = document.getElementById('chatInput');
    const text = input.value.trim();

    if (!text || !this.currentChannel) return;

    const displayName = this.currentUser.username || this.currentUser.nickname || 'User';
    
    const message = {
      id: Date.now(),
      author: displayName,
      avatar: this.currentUser.avatar || 'assets/logo.png',
      text: text,
      time: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    };

    if (!this.messages[this.currentChannel.id]) {
      this.messages[this.currentChannel.id] = [];
    }

    this.messages[this.currentChannel.id].push(message);
    this.renderMessages(this.currentChannel.id);

    input.value = '';
    input.focus();
  }

  // ===== 길드 관리 =====
  async loadGuilds() {
    try {
      const result = await window.electronAPI.apiGet('/guilds');
      
      if (result.success) {
        this.guilds = result.data;
      } else {
        console.error('길드 목록 로드 실패:', result.status);
        this.guilds = [];
      }
    } catch (error) {
      console.error('길드 목록 로드 오류:', error);
      this.guilds = [];
    }

    this.renderGuilds(this.guilds);
  }

  searchGuilds(query) {
    if (!query.trim()) {
      this.renderGuilds(this.guilds);
      return;
    }

    const filtered = this.guilds.filter(guild => 
      guild.name.toLowerCase().includes(query.toLowerCase()) ||
      guild.game.toLowerCase().includes(query.toLowerCase())
    );
    this.renderGuilds(filtered);
  }

  renderGuilds(guilds) {
    const guildList = document.getElementById('guildList');
    
    // 안전 장치
    if (!guilds || !Array.isArray(guilds)) {
      console.warn('guilds가 유효하지 않음:', guilds);
      guilds = [];
    }
    
    if (guilds.length === 0) {
      guildList.innerHTML = '<p style="text-align: center; color: #999; padding: 20px;">등록된 길드가 없습니다.</p>';
      return;
    }

    guildList.innerHTML = guilds.map(guild => {
      const status = guild.recruiting || guild.status || 'open';
      const statusText = status === 'open' ? '모집중' : '모집마감';
      
      return `
        <div class="guild-item" onclick="app.showGuildDetail('${guild.id}')">
          <img src="${guild.logo || 'assets/logo.png'}" alt="${guild.name}" class="guild-item-logo">
          <div class="guild-item-info">
            <div class="guild-item-name">${this.escapeHtml(guild.name)}</div>
            <div class="guild-item-meta">
              <span>🎮 ${this.escapeHtml(guild.game)}</span>
              <span>👥 ${guild.members || 0}명</span>
              <span class="guild-status-badge ${status === 'open' ? 'guild-status-open' : 'guild-status-closed'}">
                ${statusText}
              </span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  openGuildFormModal(guild = null) {
    this.currentGuild = guild;
    document.getElementById('guildFormModal').classList.add('active');
    
    if (guild) {
      document.getElementById('guildFormTitle').textContent = '길드 수정';
      document.getElementById('guildLogoPreview').src = guild.logo;
      document.getElementById('guildNameInput').value = guild.name;
      document.getElementById('guildGameInput').value = guild.game;
      document.getElementById('guildMembersInput').value = guild.members;
      document.getElementById('guildStatusInput').value = guild.status;
      document.getElementById('guildDescInput').value = guild.description;
      document.getElementById('guildContactInput').value = guild.contact || '';
      document.getElementById('saveGuildBtn').textContent = '수정';
    } else {
      document.getElementById('guildFormTitle').textContent = '길드 등록';
      document.getElementById('guildLogoPreview').src = 'assets/logo.png';
      document.getElementById('saveGuildBtn').textContent = '등록';
    }
  }

  closeGuildFormModal() {
    document.getElementById('guildFormModal').classList.remove('active');
    this.currentGuild = null;
    this.clearGuildForm();
  }

  clearGuildForm() {
    document.getElementById('guildNameInput').value = '';
    document.getElementById('guildGameInput').value = '';
    document.getElementById('guildMembersInput').value = '';
    document.getElementById('guildStatusInput').value = '모집중';
    document.getElementById('guildDescInput').value = '';
    document.getElementById('guildContactInput').value = '';
  }

  previewGuildLogo(e) {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        document.getElementById('guildLogoPreview').src = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  async saveGuild() {
    const name = document.getElementById('guildNameInput').value.trim();
    const game = document.getElementById('guildGameInput').value.trim();
    const members = document.getElementById('guildMembersInput').value || 1;
    const recruiting = document.getElementById('guildStatusInput').value;
    const description = document.getElementById('guildDescInput').value.trim();
    const contact = document.getElementById('guildContactInput').value.trim();
    const logo = document.getElementById('guildLogoPreview').src;

    if (!name || !game || !description) {
      alert('필수 항목을 모두 입력해주세요.');
      return;
    }

    try {
      if (this.currentGuild) {
        // 수정
        const result = await window.electronAPI.apiPut(`/guilds/${this.currentGuild.id}`, {
          name, game, members, recruiting, description, contact, logo
        });
        
        if (result.success) {
          this.showNotification('길드 정보가 수정되었습니다!', 'success');
        } else {
          alert('길드 수정 실패: ' + (result.error?.error || '알 수 없는 오류'));
          return;
        }
      } else {
        // 생성
        const result = await window.electronAPI.apiPost('/guilds', {
          name, game, members, recruiting, description, contact, logo
        });
        
        if (result.success) {
          this.showNotification('길드가 등록되었습니다!', 'success');
        } else {
          alert('길드 등록 실패: ' + (result.error?.error || '알 수 없는 오류'));
          return;
        }
      }

      await this.loadGuilds();
      this.closeGuildFormModal();
    } catch (error) {
      console.error('길드 저장 오류:', error);
      alert('길드 저장 중 오류가 발생했습니다.');
    }
  }

  showGuildDetail(guildId) {
    const guild = this.guilds.find(g => g.id == guildId);
    if (!guild) return;

    const ownerId = guild.owner_id || guild.owner;
    const ownerName = guild.owner_name || guild.ownerName || 'Unknown';
    const status = guild.recruiting || guild.status || 'open';
    const statusText = status === 'open' ? '모집중' : '모집마감';

    document.getElementById('guildDetailModal').classList.add('active');
    document.getElementById('guildDetailTitle').textContent = guild.name;
    document.getElementById('guildDetailLogo').src = guild.logo || 'assets/logo.png';
    document.getElementById('guildDetailName').textContent = guild.name;
    document.getElementById('guildDetailOwner').textContent = ownerName;
    document.getElementById('guildDetailMembers').textContent = (guild.members || 0) + '명';
    document.getElementById('guildDetailGame').textContent = guild.game;
    document.getElementById('guildDetailStatus').textContent = statusText;
    document.getElementById('guildDetailDescription').textContent = guild.description;
    document.getElementById('guildDetailContact').textContent = guild.contact || '없음';

    const actionsDiv = document.getElementById('guildDetailActions');
    actionsDiv.innerHTML = '';

    // 본인이 작성한 길드만 수정/삭제 가능
    if (this.currentUser.is_admin || ownerId === this.currentUser.id) {
      actionsDiv.innerHTML = `
        <button class="btn-primary" onclick="app.editGuild('${guild.id}')">수정</button>
        <button class="btn-logout" onclick="app.deleteGuild('${guild.id}')">삭제</button>
      `;
    }
  }

  closeGuildDetailModal() {
    document.getElementById('guildDetailModal').classList.remove('active');
  }

  editGuild(guildId) {
    const guild = this.guilds.find(g => g.id == guildId);
    if (!guild) return;

    this.closeGuildDetailModal();
    this.openGuildFormModal(guild);
  }

  async deleteGuild(guildId) {
    if (!confirm('정말 이 길드를 삭제하시겠습니까?')) return;

    try {
      const result = await window.electronAPI.apiDelete(`/guilds/${guildId}`);
      
      if (result.success) {
        await this.loadGuilds();
        this.closeGuildDetailModal();
        this.showNotification('길드가 삭제되었습니다.', 'info');
      } else {
        alert('길드 삭제 실패: ' + (result.error?.error || '알 수 없는 오류'));
      }
    } catch (error) {
      console.error('길드 삭제 오류:', error);
      alert('길드 삭제 중 오류가 발생했습니다.');
    }
  }

  // ===== 게시판 관리 =====
  async loadNotices() {
    try {
      const result = await window.electronAPI.apiGet('/posts');
      
      if (result.success) {
        this.notices = result.data;
      } else {
        console.error('게시글 목록 로드 실패:', result.status);
        this.notices = [];
      }
    } catch (error) {
      console.error('게시글 목록 로드 오류:', error);
      this.notices = [];
    }

    this.renderNotices(this.notices);
  }

  renderNotices(notices) {
    const noticeList = document.getElementById('noticeList');
    
    // 안전 장치
    if (!notices || !Array.isArray(notices)) {
      console.warn('notices가 유효하지 않음:', notices);
      notices = [];
    }
    
    if (notices.length === 0) {
      noticeList.innerHTML = '<p style="text-align: center; color: #999; padding: 20px;">등록된 게시글이 없습니다.</p>';
      return;
    }

    noticeList.innerHTML = notices.map(notice => {
      // 날짜 포맷 처리
      let displayDate = '';
      if (notice.date) {
        displayDate = notice.date;
      } else if (notice.created_at) {
        const date = new Date(notice.created_at);
        displayDate = date.toLocaleDateString('ko-KR', { 
          year: 'numeric', 
          month: '2-digit', 
          day: '2-digit' 
        }).replace(/\. /g, '.').replace(/\.$/, '');
      }
      
      // 작성자 처리
      const author = notice.username || notice.author || 'Unknown';
      
      return `
        <div class="notice-item" onclick="app.showNoticeDetail('${notice.id}')">
          <span class="notice-date">${displayDate}</span>
          <p class="notice-title">${this.escapeHtml(notice.title)}</p>
          <span class="notice-author">작성자: ${this.escapeHtml(author)}</span>
        </div>
      `;
    }).join('');
  }

  openNoticeFormModal(notice = null) {
    this.currentNotice = notice;
    document.getElementById('noticeFormModal').classList.add('active');
    
    if (notice) {
      document.getElementById('noticeFormTitle').textContent = '게시글 수정';
      document.getElementById('noticeTitleInput').value = notice.title;
      document.getElementById('noticeContentInput').value = notice.content;
      document.getElementById('saveNoticeBtn').textContent = '수정';
    } else {
      document.getElementById('noticeFormTitle').textContent = '게시글 작성';
      document.getElementById('saveNoticeBtn').textContent = '등록';
    }
  }

  closeNoticeFormModal() {
    document.getElementById('noticeFormModal').classList.remove('active');
    this.currentNotice = null;
    document.getElementById('noticeTitleInput').value = '';
    document.getElementById('noticeContentInput').value = '';
  }

  async saveNotice() {
    const title = document.getElementById('noticeTitleInput').value.trim();
    const content = document.getElementById('noticeContentInput').value.trim();

    if (!title || !content) {
      alert('제목과 내용을 모두 입력해주세요.');
      return;
    }

    try {
      // 게시글은 생성만 지원 (수정 기능 없음)
      const result = await window.electronAPI.apiPost('/posts', {
        title,
        content
      });
      
      if (result.success) {
        this.showNotification('게시글이 등록되었습니다!', 'success');
        await this.loadNotices();
        this.closeNoticeFormModal();
      } else {
        alert('게시글 등록 실패: ' + (result.error?.error || '알 수 없는 오류'));
      }
    } catch (error) {
      console.error('게시글 저장 오류:', error);
      alert('게시글 저장 중 오류가 발생했습니다.');
    }
  }

  showNoticeDetail(noticeId) {
    const notice = this.notices.find(n => n.id == noticeId);
    if (!notice) return;

    // 날짜 포맷
    let displayDate = '';
    if (notice.date) {
      displayDate = notice.date;
    } else if (notice.created_at) {
      const date = new Date(notice.created_at);
      displayDate = date.toLocaleDateString('ko-KR', { 
        year: 'numeric', 
        month: '2-digit', 
        day: '2-digit' 
      }).replace(/\. /g, '.').replace(/\.$/, '');
    }

    const authorId = notice.author_id || notice.authorId;
    const authorName = notice.username || notice.author || 'Unknown';

    document.getElementById('noticeDetailModal').classList.add('active');
    document.getElementById('noticeDetailTitle').textContent = notice.title;
    document.getElementById('noticeDetailAuthor').textContent = authorName;
    document.getElementById('noticeDetailDate').textContent = displayDate;
    document.getElementById('noticeDetailContent').textContent = notice.content;

    const actionsDiv = document.getElementById('noticeDetailActions');
    actionsDiv.innerHTML = '';

    // 본인이 작성한 게시글만 삭제 가능 (수정 기능 없음)
    if (this.currentUser.is_admin || authorId === this.currentUser.id) {
      actionsDiv.innerHTML = `
        <button class="btn-logout" onclick="app.deleteNotice('${notice.id}')">삭제</button>
      `;
    }
  }

  closeNoticeDetailModal() {
    document.getElementById('noticeDetailModal').classList.remove('active');
  }

  async deleteNotice(noticeId) {
    if (!confirm('정말 이 게시글을 삭제하시겠습니까?')) return;

    try {
      const result = await window.electronAPI.apiDelete(`/posts/${noticeId}`);
      
      if (result.success) {
        await this.loadNotices();
        this.closeNoticeDetailModal();
        this.showNotification('게시글이 삭제되었습니다.', 'info');
      } else {
        alert('게시글 삭제 실패: ' + (result.error?.error || '알 수 없는 오류'));
      }
    } catch (error) {
      console.error('게시글 삭제 오류:', error);
      alert('게시글 삭제 중 오류가 발생했습니다.');
    }
  }

  editNotice(noticeId) {
    const notice = this.notices.find(n => n.id == noticeId);
    if (!notice) return;

    this.closeNoticeDetailModal();
    this.openNoticeFormModal(notice);
  }

  deleteNotice(noticeId) {
    if (!confirm('정말 이 게시글을 삭제하시겠습니까?')) return;

    this.notices = this.notices.filter(n => n.id != noticeId);
    localStorage.setItem('notices', JSON.stringify(this.notices));
    this.loadNotices();
    this.closeNoticeDetailModal();
    this.showNotification('게시글이 삭제되었습니다.', 'info');
  }

  // ===== 유틸리티 =====
  escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return String(text).replace(/[&<>"']/g, m => map[m]);
  }

  showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    
    const colors = {
      success: '#28a745',
      error: '#dc3545',
      info: '#17a2b8',
      warning: '#ffc107'
    };

    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: ${colors[type] || colors.info};
      color: white;
      padding: 15px 25px;
      border-radius: 8px;
      box-shadow: 0 4px 15px rgba(0,0,0,0.3);
      z-index: 10000;
      animation: slideIn 0.3s ease;
      max-width: 300px;
      word-wrap: break-word;
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }
}

// 앱 초기화
const app = new GameOverlayChatApp();

console.log('WOSB Chat App initialized!');
