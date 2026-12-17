// Presenza su Discord («Sta giocando a Libre-VTT»): parla con l'app Discord aperta sullo stesso computer,
// dal canale locale che Discord stesso mette a disposizione (niente rete, niente dipendenze).
// Parte solo se la persona la accende nelle impostazioni del tavolo. Se Discord non è aperto non succede nulla.
'use strict';
const net = require('net'), path = require('path');
const ID_APP = '1579182563119857736';
const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };

function percorsi() {
  if (process.platform === 'win32') return Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`);
  const dirs = [process.env.XDG_RUNTIME_DIR, process.env.TMPDIR, process.env.TMP, process.env.TEMP, '/tmp'].filter(Boolean);
  const out = [];
  for (const d of dirs) for (let i = 0; i < 10; i++) {
    out.push(path.join(d, `discord-ipc-${i}`));
    if (d === process.env.XDG_RUNTIME_DIR) { out.push(path.join(d, 'app', 'com.discordapp.Discord', `discord-ipc-${i}`), path.join(d, 'snap.discord', `discord-ipc-${i}`)); }
  }
  return out;
}
function frame(op, dati) {
  const corpo = Buffer.from(JSON.stringify(dati), 'utf8'), b = Buffer.alloc(8 + corpo.length);
  b.writeInt32LE(op, 0); b.writeInt32LE(corpo.length, 4); corpo.copy(b, 8);
  return b;
}
function provaSocket(p) {
  return new Promise(ok => {
    const s = net.createConnection(p); let fatto = false;
    // il timer di attesa va fermato a collegamento riuscito: prima restava acceso e dopo 1,5 secondi chiudeva il canale
    // (Discord toglieva la presenza, che non tornava più)
    const t = setTimeout(() => { s.destroy(); fine(null); }, 1500);
    if (t.unref) t.unref();
    const fine = v => { if (!fatto) { fatto = true; clearTimeout(t); ok(v); } };
    s.once('connect', () => fine(s));
    s.once('error', () => { s.destroy(); fine(null); });
  });
}

let sock = null, pronto = false, connettendo = false, ultimo = null, nonce = 0, prossimoTentativo = 0, inAttesa = null;

async function connetti() {
  if (sock || connettendo || Date.now() < prossimoTentativo) return;
  connettendo = true;
  try {
    let s = null;
    for (const p of percorsi()) { s = await provaSocket(p); if (s) break; }
    if (!s) { prossimoTentativo = Date.now() + 5000; return; }   // Discord non è aperto: riproviamo fra un po' (finché serve)
    sock = s; let buf = Buffer.alloc(0);
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 8) {
        const op = buf.readInt32LE(0), n = buf.readInt32LE(4);
        if (n < 0 || n > 65536) { s.destroy(); return; }
        if (buf.length < 8 + n) break;
        let m = null; try { m = JSON.parse(buf.subarray(8, 8 + n).toString('utf8')); } catch { /* ignora */ }
        buf = buf.subarray(8 + n);
        if (op === OP.CLOSE) { s.destroy(); return; }
        if (op === OP.PING) { try { s.write(frame(OP.PONG, m || {})); } catch { /* ok */ } continue; }   // Discord chiude chi non risponde al «ping»: la presenza spariva dopo pochi secondi
        if (m && m.evt === 'READY') { pronto = true; if (inAttesa) invia(inAttesa); }
      }
    });
    // se il canale cade (Discord riavviato o chiuso) la presenza si rimette da sola appena torna, finché serve
    const giu = () => { if (sock === s) { sock = null; pronto = false; prossimoTentativo = Date.now() + 3000; if (inAttesa) riprova(); } };
    s.on('close', giu); s.on('error', giu);
    s.write(frame(OP.HANDSHAKE, { v: 1, client_id: ID_APP }));
  } finally { connettendo = false; }
}
// il tavolo rinnova la presenza ogni 20 secondi: se per due minuti e mezzo non arriva niente il tavolo è stato chiuso
// (anche di colpo) e la presenza si toglie, così alla riapertura il tempo riparte da zero
let timerScaduta = null;
function armaScadenza() {
  clearTimeout(timerScaduta);
  timerScaduta = setTimeout(() => imposta(null), 150000);
  if (timerScaduta.unref) timerScaduta.unref();
}
let timerRiprova = null;
function riprova() {
  if (timerRiprova || !inAttesa) return;
  timerRiprova = setTimeout(() => { timerRiprova = null; if (!inAttesa) return; connetti().then(() => { if (!sock && inAttesa) riprova(); }).catch(() => {}); }, 5000);
  if (timerRiprova.unref) timerRiprova.unref();
}
function invia(attivita) {
  inAttesa = attivita;
  if (!sock || !pronto) return;
  sock.write(frame(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: attivita }, nonce: String(++nonce) }));
}
const cut = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

// dati = { dettagli, stato, inizio (ms), giocatori, max } oppure null per togliere la presenza
function imposta(dati) {
  if (!dati) { clearTimeout(timerScaduta); ultimo = null; inAttesa = null; if (sock && pronto) sock.write(frame(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid }, nonce: String(++nonce) })); return; }
  const a = { details: cut(dati.dettagli, 120) || 'Libre-VTT', instance: false };
  const st = cut(dati.stato, 120); if (st.length >= 2) a.state = st;
  const t = Math.floor(+dati.inizio / 1000);
  if (t > 1e9 && t < 4e9) a.timestamps = { start: t };
  const g = Math.floor(+dati.giocatori), m = Math.floor(+dati.max);
  if (g >= 1 && m >= g && m <= 100) a.party = { id: 'libre-vtt', size: [g, m] };
  armaScadenza();
  const chiave = JSON.stringify(a);
  inAttesa = a;
  if (chiave === ultimo && sock && pronto) return; ultimo = chiave;
  connetti().then(() => { invia(a); if (!sock) riprova(); }).catch(() => {});
}
function chiudi() { clearTimeout(timerScaduta); inAttesa = null; clearTimeout(timerRiprova); timerRiprova = null; try { if (sock) sock.destroy(); } catch { /* ok */ } sock = null; pronto = false; ultimo = null; }
module.exports = { imposta, chiudi, stato: () => ({ connesso: !!(sock && pronto) }) };
