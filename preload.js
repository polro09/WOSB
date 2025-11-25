const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // 인증
  discordLogin: () => ipcRenderer.invoke('discord-login'),
  checkAuth: () => ipcRenderer.invoke('check-auth'),
  logout: () => ipcRenderer.invoke('logout'),
  
  // API 요청 (쿠키 포함)
  apiGet: (path) => ipcRenderer.invoke('api-get', path),
  apiPost: (path, data) => ipcRenderer.invoke('api-post', path, data),
  apiPut: (path, data) => ipcRenderer.invoke('api-put', path, data),
  apiDelete: (path) => ipcRenderer.invoke('api-delete', path),
  
  // 채널
  openOverlay: (channelData) => ipcRenderer.invoke('open-overlay', channelData),
  closeOverlay: () => ipcRenderer.invoke('close-overlay'),
  
  // 메시지
  sendMessageToOverlay: (message) => ipcRenderer.send('send-message-to-overlay', message),
  onNewMessageFromOverlay: (callback) => ipcRenderer.on('new-message-from-overlay', (event, message) => callback(message)),
  
  // 설정
  setOverlayOpacity: (opacity) => ipcRenderer.invoke('set-overlay-opacity', opacity),
  setHotkey: (hotkey) => ipcRenderer.invoke('set-hotkey', hotkey)
});
