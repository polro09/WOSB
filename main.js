const { app, BrowserWindow, ipcMain, globalShortcut, screen, session } = require('electron');
const path = require('path');
const config = require('./config');

let mainWindow;
let overlayWindow;
let authWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    frame: true,
    transparent: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'assets', 'logo.png')
  });

  mainWindow.loadFile('index.html');
  
  // 개발자 도구 켜기
  mainWindow.webContents.openDevTools();

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (overlayWindow) {
      overlayWindow.close();
    }
  });
}

function createOverlayWindow(channelData) {
  console.log('🎮 오버레이 창 생성 요청');
  
  if (overlayWindow) {
    console.log('⚠️ 이미 존재함 - 포커스');
    overlayWindow.show();
    overlayWindow.focus();
    overlayWindow.webContents.send('update-channel', channelData);
    return;
  }

  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  console.log('📺 화면 크기:', width, 'x', height);
  
  // 간단한 고정 설정 사용
  const overlaySettings = global.overlaySettings || {
    width: 400,
    height: 500,
    x: width - 420,
    y: 20,
    opacity: 0.8  // 기본 80%
  };
  
  console.log('⚙️ 오버레이 설정:', overlaySettings);

  overlayWindow = new BrowserWindow({
    width: overlaySettings.width,
    height: overlaySettings.height,
    x: overlaySettings.x,
    y: overlaySettings.y,
    frame: false,
    transparent: true,  // 투명 창으로 변경
    alwaysOnTop: true,
    skipTaskbar: false,
    resizable: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload-overlay.js')
    }
  });

  console.log('📂 overlay.html 로딩...');
  overlayWindow.loadFile('overlay.html');
  
  // 채널 데이터 저장 (기본값 설정)
  overlayWindow.channelData = channelData || {};
  
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.setVisibleOnAllWorkspaces(true);
  // setOpacity는 불투명 창에서 작동 안 함 - CSS로 처리
  
  console.log('✅ 오버레이 창 설정 완료');
  
  // 개발자 도구
  overlayWindow.webContents.openDevTools({ mode: 'detach' });

  overlayWindow.on('closed', () => {
    console.log('❌ 오버레이 창 닫힘');
    overlayWindow = null;
  });
  
  overlayWindow.on('ready-to-show', () => {
    console.log('✅ 오버레이 준비 완료 - 표시');
    overlayWindow.show();
  });

  // 위치와 크기 저장
  overlayWindow.on('moved', () => {
    if (overlayWindow) {
      const bounds = overlayWindow.getBounds();
      global.overlaySettings = { ...global.overlaySettings, x: bounds.x, y: bounds.y };
    }
  });

  overlayWindow.on('resized', () => {
    if (overlayWindow) {
      const bounds = overlayWindow.getBounds();
      global.overlaySettings = { ...global.overlaySettings, width: bounds.width, height: bounds.height };
    }
  });

  // 채널 데이터 전송
  overlayWindow.webContents.on('did-finish-load', () => {
    console.log('📨 채널 데이터 전송:', channelData);
    overlayWindow.webContents.send('init-channel', channelData);
  });
}

app.whenReady().then(() => {
  console.log('🚀 앱 시작');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC 핸들러
ipcMain.handle('save-login', async (event, userData) => {
  return { success: true };
});

ipcMain.handle('get-login', async (event) => {
  return { success: true };
});

// 오버레이 창 열기
ipcMain.handle('open-overlay', async (event, channelData) => {
  console.log('📡 IPC: open-overlay 요청');
  createOverlayWindow(channelData);
  return { success: true };
});

// 오버레이 창 닫기
ipcMain.handle('close-overlay', async (event) => {
  console.log('📡 IPC: close-overlay 요청');
  if (overlayWindow) {
    overlayWindow.close();
    overlayWindow = null;
  }
  return { success: true };
});

// Discord OAuth 로그인
ipcMain.handle('discord-login', async (event) => {
  console.log('🔐 Discord 로그인 시작');
  
  return new Promise((resolve, reject) => {
    // OAuth 창 생성
    authWindow = new BrowserWindow({
      width: 500,
      height: 700,
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        session: session.defaultSession
      }
    });

    // Discord OAuth URL로 이동
    const authUrl = `${config.SERVER_URL}/auth/discord`;
    console.log('🔗 OAuth URL:', authUrl);
    authWindow.loadURL(authUrl);

    authWindow.once('ready-to-show', () => {
      authWindow.show();
    });

    // 페이지 로딩 완료 감지
    authWindow.webContents.on('did-navigate', (event, url) => {
      console.log('📍 현재 URL:', url);
      
      // 루트 URL로 리다이렉트되면 로그인 완료
      if (url === config.SERVER_URL || url === `${config.SERVER_URL}/`) {
        console.log('✅ 로그인 완료 - 쿠키 확인 중...');
        
        // 잠시 대기 후 쿠키 확인 (쿠키 설정 시간 필요)
        setTimeout(async () => {
          try {
            const cookies = await session.defaultSession.cookies.get({ url: config.SERVER_URL });
            console.log('🍪 쿠키 개수:', cookies.length);
            
            if (cookies.length > 0) {
              console.log('✅ 쿠키 동기화 완료');
              authWindow.close();
              resolve({ success: true });
            } else {
              console.log('⚠️ 쿠키가 없습니다');
              authWindow.close();
              resolve({ success: false, error: 'No cookies found' });
            }
          } catch (err) {
            console.error('❌ 쿠키 확인 실패:', err);
            authWindow.close();
            reject(err);
          }
        }, 1000);
      }
    });

    // 창 닫기 처리
    authWindow.on('closed', () => {
      authWindow = null;
      if (!authWindow) {
        resolve({ success: false, cancelled: true });
      }
    });
  });
});

// 사용자 정보 확인
ipcMain.handle('check-auth', async (event) => {
  try {
    const axios = require('axios');
    const cookies = await session.defaultSession.cookies.get({});
    const cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ');
    
    const response = await axios.get(`${config.SERVER_URL}/auth/me`, {
      headers: {
        'Cookie': cookieHeader
      },
      withCredentials: true
    });
    
    return { success: true, user: response.data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 로그아웃
ipcMain.handle('logout', async (event) => {
  try {
    const axios = require('axios');
    const cookies = await session.defaultSession.cookies.get({});
    const cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ');
    
    await axios.get(`${config.SERVER_URL}/auth/logout`, {
      headers: {
        'Cookie': cookieHeader
      },
      withCredentials: true
    });
    
    // 세션 쿠키 삭제
    await session.defaultSession.clearStorageData({ storages: ['cookies'] });
    
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// API 프록시 (쿠키 포함)
async function makeApiRequest(method, path, data = null) {
  try {
    const axios = require('axios');
    const cookies = await session.defaultSession.cookies.get({ url: config.SERVER_URL });
    const cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ');
    
    console.log(`🔌 API ${method} ${path}`);
    console.log('🍪 쿠키 개수:', cookies.length);
    
    const options = {
      method: method,
      url: `${config.API_URL}${path}`,
      headers: {
        'Cookie': cookieHeader,
        'Content-Type': 'application/json'
      },
      withCredentials: true
    };
    
    if (data) {
      options.data = data;
    }
    
    const response = await axios(options);
    return { success: true, data: response.data };
  } catch (error) {
    console.error(`❌ API ${method} ${path} 실패:`, error.message);
    return { 
      success: false, 
      error: error.response?.data || error.message,
      status: error.response?.status
    };
  }
}

ipcMain.handle('api-get', async (event, path) => {
  return makeApiRequest('GET', path);
});

ipcMain.handle('api-post', async (event, path, data) => {
  return makeApiRequest('POST', path, data);
});

ipcMain.handle('api-put', async (event, path, data) => {
  return makeApiRequest('PUT', path, data);
});

ipcMain.handle('api-delete', async (event, path) => {
  return makeApiRequest('DELETE', path);
});

// 메시지 전송 (메인 <-> 오버레이)
ipcMain.on('send-message-to-overlay', (event, message) => {
  if (overlayWindow) {
    overlayWindow.webContents.send('new-message', message);
  }
});

ipcMain.on('send-message-from-overlay', (event, message) => {
  if (mainWindow) {
    mainWindow.webContents.send('new-message-from-overlay', message);
  }
});

// 투명도 조절
ipcMain.handle('set-overlay-opacity', async (event, opacity) => {
  console.log('📡 투명도 변경:', opacity);
  if (overlayWindow) {
    overlayWindow.setOpacity(opacity);
    global.overlaySettings = { ...global.overlaySettings, opacity };
  }
  return { success: true };
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
