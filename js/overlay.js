class OverlayChatApp {
  constructor() {
    this.channelData = null;
    this.messages = [];
    this.init();
  }

  init() {
    this.setupElements();
    this.setupEventListeners();
    this.setupIPCListeners();
  }

  setupElements() {
    this.container = document.getElementById('overlayContainer');
    this.background = document.getElementById('overlayBackground');
    this.messagesDiv = document.getElementById('overlayMessages');
    this.input = document.getElementById('overlayInput');
    this.channelIcon = document.getElementById('overlayChannelIcon');
    this.channelName = document.getElementById('overlayChannelName');
    this.memberCount = document.getElementById('overlayMemberCount');
  }

  setupEventListeners() {
    // 닫기 버튼
    document.getElementById('closeOverlayBtn').addEventListener('click', () => {
      window.close();
    });

    // Enter로 메시지 전송
    this.input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.sendMessage();
      }
    });
  }

  setupIPCListeners() {
    // 채널 초기화
    window.overlayAPI.onInitChannel((channelData) => {
      this.channelData = channelData;
      this.updateChannelInfo();
      this.addSystemMessage(`${channelData.name}에 오신 것을 환영합니다!`);
    });

    // 채널 업데이트
    window.overlayAPI.onUpdateChannel((channelData) => {
      this.channelData = channelData;
      this.updateChannelInfo();
    });

    // 새 메시지 수신 (다른 사용자의 메시지만)
    window.overlayAPI.onNewMessage((message) => {
      // 내가 보낸 메시지는 이미 추가했으므로 중복 방지
      const isDuplicate = this.messages.some(m => m.id === message.id);
      if (!isDuplicate) {
        this.addMessage(message);
      }
    });
  }

  updateChannelInfo() {
    if (!this.channelData) return;

    const icon = this.channelData.type === 'voice' ? '🔊' :
                 this.channelData.type === 'game' ? '🎮' : '💬';
    
    this.channelIcon.textContent = icon;
    this.channelName.textContent = this.channelData.name;
    this.memberCount.textContent = `👥 ${this.channelData.members || 0}`;
  }

  sendMessage() {
    const text = this.input.value.trim();
    if (!text) return;

    const message = {
      id: Date.now(),
      author: '나',
      avatar: 'assets/logo.png',
      text: text,
      time: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
      isMine: true
    };

    // 로컬에만 추가 (메인 프로세스로는 전송만)
    this.addMessage(message);
    
    // 메인 프로세스로 메시지 전송 (다른 창들에게 전파용)
    if (window.overlayAPI && window.overlayAPI.sendMessage) {
      window.overlayAPI.sendMessage(message);
    }

    this.input.value = '';
    this.input.focus();
  }

  addMessage(message) {
    this.messages.push(message);

    const messageEl = document.createElement('div');
    messageEl.className = 'overlay-message';
    messageEl.innerHTML = `
      <img src="${message.avatar}" alt="${message.author}" class="overlay-message-avatar">
      <div class="overlay-message-content">
        <div class="overlay-message-header">
          <span class="overlay-message-author">${this.escapeHtml(message.author)}</span>
          <span class="overlay-message-time">${message.time}</span>
        </div>
        <div class="overlay-message-text">${this.escapeHtml(message.text)}</div>
      </div>
    `;

    this.messagesDiv.appendChild(messageEl);
    this.messagesDiv.scrollTop = this.messagesDiv.scrollHeight;

    // 메시지 제한 (성능)
    if (this.messages.length > 100) {
      this.messages.shift();
      this.messagesDiv.firstChild?.remove();
    }
  }

  addSystemMessage(text) {
    const message = {
      id: Date.now(),
      author: '시스템',
      avatar: 'assets/logo.png',
      text: text,
      time: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    };
    this.addMessage(message);
  }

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
}

// 앱 초기화
const overlayApp = new OverlayChatApp();

console.log('Overlay Chat initialized!');
