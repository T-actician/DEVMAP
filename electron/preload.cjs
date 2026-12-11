const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('devmap', {
  isDesktop: true,
  load: () => ipcRenderer.invoke('ws:load'),
  save: (ws) => ipcRenderer.invoke('ws:save', ws),
  openFiles: () => ipcRenderer.invoke('file:open'),
  fetchUrl: (u) => ipcRenderer.invoke('url:fetch', u),
  saveFile: (n, c) => ipcRenderer.invoke('file:save', n, c),
  openExternal: (u) => ipcRenderer.send('open:external', u),
  openDataFolder: () => ipcRenderer.send('open:data'),
  win: (a) => ipcRenderer.send('win', a),
  version: () => ipcRenderer.invoke('app:version'),
  ai: {
    status: (url) => ipcRenderer.invoke('ai:status', url),
    generate: (o) => ipcRenderer.invoke('ai:generate', o),
  },
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.send('update:install'),
    onStatus: (cb) => ipcRenderer.on('update:status', (_e, s) => cb(s)),
  },
});
