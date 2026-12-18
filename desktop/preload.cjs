// Мост окна Electron → веб-интерфейсу. Никакого Node в самом интерфейсе.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('offmusicDesktop', {
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  getInfo: () => ipcRenderer.invoke('get-desktop-info'),
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  setUiTheme: (theme) => ipcRenderer.invoke('set-ui-theme', theme),
});
