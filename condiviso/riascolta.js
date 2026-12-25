'use strict';
// Su iPhone e iPad, dopo un po' in altre app, iOS toglie al programma la porta su cui stava in ascolto: il server
// sembra vivo ma non risponde più, e al ritorno la finestra resta vuota. Qui ogni pochi secondi ci si bussa da soli;
// se due volte di fila non risponde nessuno, si chiude e si riapre l'ascolto sulla stessa porta.
const http = require('http');

module.exports = function riascolta(server, porta, { ogni = 3000, attesa = 2000 } = {}) {
  let mute = 0, inCorso = false;
  // tutte le connessioni, anche i websocket (che closeAllConnections lascia aperti e terrebbero fermo close)
  const aperte = new Set();
  server.on('connection', s => { aperte.add(s); s.once('close', () => aperte.delete(s)); });
  const bussa = () => new Promise(res => {
    const r = http.request({ host: '127.0.0.1', port: porta, method: 'HEAD', path: '/', agent: false }, m => { m.resume(); res(true); });
    r.setTimeout(attesa, () => r.destroy(new Error('muto')));
    r.on('error', () => res(false));
    r.end();
  });
  const riapri = () => new Promise(res => {
    const ascolta = () => { server.listen(porta, '127.0.0.1'); res(); };
    for (const s of aperte) s.destroy();
    if (server.listening) server.close(ascolta); else ascolta();
  });
  const timer = setInterval(async () => {
    if (inCorso) return;
    inCorso = true;
    try {
      mute = (await bussa()) ? 0 : mute + 1;
      if (mute >= 2) { mute = 0; console.log('La porta ' + porta + ' non risponde più: la riapro.'); await riapri(); }
    } finally { inCorso = false; }
  }, ogni);
  timer.unref();
  return timer;
};
