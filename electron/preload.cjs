const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deskforge', {
  openLoopForge: () => ipcRenderer.invoke('desk:open-loopforge'),
  stageMode: () => ipcRenderer.invoke('desk:stage-mode'),
  setAlwaysOnTop: (value) => ipcRenderer.invoke('desk:set-always-on-top', Boolean(value)),
  toggleFullscreen: () => ipcRenderer.invoke('desk:toggle-fullscreen'),
  getInfo: () => ipcRenderer.invoke('desk:get-info'),
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
});
