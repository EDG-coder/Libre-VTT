'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('finestrella', {
  dati: () => ipcRenderer.sendSync('dati'),
  misura: alta => ipcRenderer.send('misura', alta),
  rispondi: v => ipcRenderer.send('risposta', v)
});
