const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayAPI', {
  onInitChannel: (callback) => ipcRenderer.on('init-channel', (event, data) => callback(data)),
  onUpdateChannel: (callback) => ipcRenderer.on('update-channel', (event, data) => callback(data)),
  onNewMessage: (callback) => ipcRenderer.on('new-message', (event, message) => callback(message)),
  sendMessage: (message) => ipcRenderer.send('send-message-from-overlay', message)
});

contextBridge.exposeInMainWorld('electron', {
  ipcRenderer: {
    invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args)
  }
});
