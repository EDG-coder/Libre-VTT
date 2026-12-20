'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// prompt, confirm e alert diventano finestrelle nostre, con i colori del tema della pagina che le chiede.
contextBridge.executeInMainWorld({
  func: chiedi => {
    const apri = (tipo, testo, valore) => {
      const radice = document.documentElement, stile = getComputedStyle(radice), colori = {};
      for (const k of ['panel', 'panel-2', 'line', 'text', 'accent', 'btn', 'btn-hover']) colori[k] = stile.getPropertyValue('--' + k).trim();
      colori.schema = stile.colorScheme;
      const lingua = (window.LIBRE_I18N && window.LIBRE_I18N.lingua) || radice.lang || 'it';
      return chiedi({ tipo, testo: String(testo ?? ''), valore: String(valore ?? ''), colori, lingua });
    };
    window.prompt = (testo, valore) => apri('prompt', testo, valore);
    window.confirm = testo => apri('confirm', testo) === true;
    window.alert = testo => { apri('alert', testo); };
  },
  args: [dati => ipcRenderer.sendSync('chiedi', dati)]
});
