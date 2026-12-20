// Guscio Electron (prototipo, solo Mac): accende server/launcher.js con il Node di Electron e mostra la sua pagina
// in una finestra nostra. Il VTT sta in Resources/vtt, separato da questo guscio (Resources/app).
'use strict';
const { app, BrowserWindow, ipcMain, shell, session, dialog } = require('electron');
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs');

const VTT = path.join(process.resourcesPath, 'vtt');
// Dati e campagne del prototipo stanno a parte: non tocca l'app installata né le campagne vere.
const DATI = process.env.LIBRE_USERDIR || path.join(app.getPath('appData'), 'LIBRE VTT Prototipo');
app.setPath('userData', path.join(DATI, 'electron'));

const locale = u => /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+(\/|$)/.test(u);
let server = null, finestra = null, indirizzo = null, uscendo = false;
const registro = [];

function accendi() {
  fs.mkdirSync(DATI, { recursive: true });
  const gancio = process.env.LIBRE_GANCIO ? ['--require', process.env.LIBRE_GANCIO] : [];   // solo per le misure
  server = spawn(process.execPath, [...gancio, path.join(VTT, 'server', 'launcher.js')], {
    env: {
      ...process.env, ELECTRON_RUN_AS_NODE: '1', LIBRE_FINESTRA: 'app', LIBRE_NO_AGGIORNAMENTI: '1',
      LIBRE_USERDIR: DATI, LIBRE_CAMPAGNE: process.env.LIBRE_CAMPAGNE || path.join(DATI, 'Campagne'),
      UI_PORT: process.env.UI_PORT || '4170'      // la porta dell'app installata resta libera
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const leggi = d => {
    const t = String(d); process.stdout.write(t);
    registro.push(t); if (registro.length > 100) registro.shift();
    const m = /finestra su (http:\/\/127\.0\.0\.1:\d+)/.exec(t);
    if (m && !indirizzo) { indirizzo = m[1] + '/'; apri(); }
  };
  server.stdout.on('data', leggi); server.stderr.on('data', leggi);
  server.on('exit', codice => {
    server = null;
    if (!uscendo && codice) dialog.showErrorBox('LIBRE VTT si è fermato', registro.join('').slice(-1500));
    app.quit();
  });
}

const PREFERENZE = { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.js') };
function apri() {
  finestra = new BrowserWindow({ width: 1440, height: 900, title: 'LIBRE VTT', backgroundColor: '#111111', webPreferences: PREFERENZE });
  finestra.on('closed', () => { finestra = null; app.quit(); });
  finestra.loadURL(indirizzo);
}

// Le pagine nostre si aprono in finestre nostre; tutto il resto va nel browser di tutti i giorni.
function fuori(u) { if (/^(https?|mailto):/i.test(u)) shell.openExternal(u); }
app.on('web-contents-created', (_e, contenuto) => {
  contenuto.setWindowOpenHandler(({ url }) => {
    if (locale(url) || url === 'about:blank' || url === '') return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: PREFERENZE } };
    fuori(url); return { action: 'deny' };
  });
  contenuto.on('will-navigate', (e, url) => { if (!locale(url)) { e.preventDefault(); fuori(url); } });
});

// prompt (che in Electron non esiste), confirm e alert: una finestrella nostra che blocca la pagina finché si risponde.
ipcMain.on('chiedi', (e, dati) => {
  const genitore = BrowserWindow.fromWebContents(e.sender);
  const w = new BrowserWindow({
    parent: genitore, modal: true, width: 440, height: 170, useContentSize: true, resizable: false, show: false,
    backgroundColor: (dati.colori && dati.colori.panel) || '#12151c',
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload-domanda.js') }
  });
  const c = w.webContents;
  let risposta = dati.tipo === 'prompt' ? null : false;
  c.ipc.on('dati', ev => { ev.returnValue = dati; });
  c.ipc.on('misura', (_ev, alta) => { w.setContentSize(440, Math.min(600, Math.max(100, Math.ceil(alta)))); w.show(); });
  c.ipc.on('risposta', (_ev, v) => { risposta = v; w.close(); });
  w.on('closed', () => { e.returnValue = risposta; });
  w.loadFile(path.join(__dirname, 'domanda.html'));
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (finestra) { if (finestra.isMinimized()) finestra.restore(); finestra.focus(); } });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((wc, _permesso, ok, d) => ok(locale(d.requestingUrl || wc.getURL())));
    accendi();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { uscendo = true; if (server) server.kill('SIGTERM'); });
}
