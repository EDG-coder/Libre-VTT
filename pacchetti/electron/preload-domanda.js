'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rispondi', v => ipcRenderer.send('risposta', v));
