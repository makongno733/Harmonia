const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('exportApi', {
  onRun: (handler) => ipcRenderer.on('export:run', (_event, payload) => handler(payload)),
  progress: (payload) => ipcRenderer.send('export:progress', payload),
  chunk: (payload) => ipcRenderer.send('export:chunk', payload),
  done: (payload) => ipcRenderer.send('export:done', payload),
  failed: (payload) => ipcRenderer.send('export:failed', payload),
  diffRender: (payload) => ipcRenderer.invoke('diffsinger:render', payload)
});
