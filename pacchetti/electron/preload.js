'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.executeInMainWorld({
  func: chiedi => { window.prompt = (testo, valore) => chiedi(String(testo ?? ''), String(valore ?? '')); },
  args: [(testo, valore) => ipcRenderer.sendSync('chiedi', testo, valore)]
});
