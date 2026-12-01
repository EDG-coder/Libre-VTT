#!/usr/bin/env node
// Un relay finto, per provare sul proprio computer le partite che passano dal relay (relay/src/index.js) senza
// Cloudflare: stesso protocollo (v1), stesse chiusure (4001, 4003, 4004…), stessa firma Ed25519 del master.
// Solo per le prove: tiene tutto in memoria, non ha limiti di stanze, non serve per giocare davvero.
//
//   node sviluppo/prove/relay-di-prova.mjs [porta]      (di base 8787)  →  ws://127.0.0.1:8787
//
// Il sito costruito si prova con ?relay=ws://127.0.0.1:8787 nell'indirizzo; l'app con LIBRE_RELAY / relay.json.
import http from 'node:http';
import crypto from 'node:crypto';

const PORTA = +(process.argv[2] || process.env.PORT || 8787);
const VERSIONE = 'v1';
const nomeStanza = codice => crypto.createHash('sha256').update('libre-vtt-stanza|' + codice).digest('hex');

// ---------- WebSocket, quanto basta ----------
function cornice(testo, op = 1) {
  const b = Buffer.from(testo), n = b.length;
  let h;
  if (n < 126) { h = Buffer.alloc(2); h[1] = n; }
  else if (n < 65536) { h = Buffer.alloc(4); h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  h[0] = 0x80 | op;
  return Buffer.concat([h, b]);
}
function presa(sock, testa) {
  const ws = { aperto: true, buf: Buffer.from(testa || []), frammenti: [], onmessage: null, onclose: null };
  ws.send = t => { if (ws.aperto) try { sock.write(cornice(t)); } catch {} };
  ws.close = (code = 1000, motivo = '') => {
    if (!ws.aperto) return;
    const r = Buffer.from(String(motivo).slice(0, 120)), p = Buffer.alloc(2 + r.length);
    p.writeUInt16BE(code, 0); r.copy(p, 2);
    try { sock.write(cornice(p, 8)); } catch {}
    ws.aperto = false;
    setTimeout(() => sock.destroy(), 100);
    if (ws.onclose) { const f = ws.onclose; ws.onclose = null; f(code); }
  };
  sock.on('data', d => {
    ws.buf = Buffer.concat([ws.buf, d]);
    for (;;) {
      const b = ws.buf;
      if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 15, mascherato = b[1] & 0x80;
      let n = b[1] & 127, o = 2;
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); o = 4; }
      else if (n === 127) { if (b.length < 10) return; n = Number(b.readBigUInt64BE(2)); o = 10; }
      if (b.length < o + (mascherato ? 4 : 0) + n) return;
      const m = mascherato ? b.subarray(o, o + 4) : null; if (mascherato) o += 4;
      const p = Buffer.from(b.subarray(o, o + n)); if (m) for (let i = 0; i < p.length; i++) p[i] ^= m[i & 3];
      ws.buf = b.subarray(o + n);
      if (op === 8) { const code = p.length >= 2 ? p.readUInt16BE(0) : 1005; ws.close(code === 1005 ? 1000 : code); return; }
      if (op === 9) { try { sock.write(cornice(p, 10)); } catch {} continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) ws.frammenti = [p]; else if (op === 0) ws.frammenti.push(p);
      if (fin && ws.frammenti.length) { const t = Buffer.concat(ws.frammenti).toString('utf8'); ws.frammenti = []; if (ws.onmessage) ws.onmessage(t); }
    }
  });
  const giu = () => { if (ws.aperto) { ws.aperto = false; if (ws.onclose) { const f = ws.onclose; ws.onclose = null; f(1006); } } };
  sock.on('close', giu); sock.on('error', giu);
  return ws;
}

// ---------- le stanze ----------
const stanze = new Map();          // nome → { master, ok, giocatori: Map(id → ws) }
const stanzaDi = n => { let s = stanze.get(n); if (!s) stanze.set(n, s = { master: null, giocatori: new Map() }); return s; };

function entraMaster(ws, nome) {
  const s = stanzaDi(nome);
  let ok = false;
  ws.onmessage = t => {
    if (!ok) {
      let p; try { p = JSON.parse(t); } catch { p = null; }
      const no = motivo => { ws.send(JSON.stringify({ t: 'rifiutato', motivo })); ws.close(4003, motivo); };
      if (!p || p.t !== 'master' || !/^[a-f0-9]{64}$/.test(p.codice || '') || !/^[a-f0-9]{128}$/.test(p.firma || '')) return no('Presentazione non valida.');
      if (Math.abs(Date.now() - (+p.ts || 0)) > 5 * 60 * 1000) return no('Orologio sbagliato.');
      if (nomeStanza(p.codice) !== nome) return no('Il codice non è quello di questa stanza.');
      let buona = false;
      try {
        const k = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(p.codice, 'hex')]), format: 'der', type: 'spki' });
        buona = crypto.verify(null, Buffer.from(`libre-vtt-relay|${VERSIONE}|${nome}|${p.ts}`), k, Buffer.from(p.firma, 'hex'));
      } catch { buona = false; }
      if (!buona) return no('Firma sbagliata: non sei il master di questa partita.');
      if (s.master && s.master !== ws) s.master.close(4002, 'Sostituito da un collegamento nuovo.');
      s.master = ws; ok = true;
      ws.send(JSON.stringify({ t: 'pronto', versione: VERSIONE }));
      for (const g of [...s.giocatori.values()]) g.close(4001, 'Il master si è ricollegato.');
      console.log('master pronto in', nome.slice(0, 8));
      return;
    }
    if (t[0] === 'x') { const g = s.giocatori.get(t.slice(1, 9)); if (g) g.close(4000, 'Chiuso dal master.'); return; }
    const i = t.indexOf('\n');
    if (i <= 0) return;
    const g = s.giocatori.get(t.slice(0, i));
    if (g) g.send(t.slice(i + 1));
  };
  ws.onclose = () => {
    if (s.master !== ws) return;
    s.master = null;
    for (const g of [...s.giocatori.values()]) g.close(4004, 'Il master si è scollegato.');
    console.log('master uscito da', nome.slice(0, 8));
  };
}
function entraGiocatore(ws, nome) {
  const s = stanzaDi(nome);
  if (!s.master) { setTimeout(() => ws.close(4004, 'Il master non ha aperto la partita (o non è collegato).'), 10); return; }
  let id = '';
  do id = crypto.randomBytes(4).toString('hex'); while (s.giocatori.has(id));
  s.giocatori.set(id, ws);
  s.master.send('+' + id);
  ws.onmessage = t => {
    if (t === 'ping') { ws.send('pong'); return; }
    if (!s.master) { ws.close(4004, 'Il master si è scollegato.'); return; }
    s.master.send(id + '\n' + t);
  };
  ws.onclose = () => { if (s.giocatori.get(id) === ws) { s.giocatori.delete(id); if (s.master) s.master.send('-' + id); } };
}

const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Relay di prova di LIBRE VTT\n'); });
server.on('upgrade', (req, sock, testa) => {
  const u = new URL(req.url, 'http://x');
  const m = u.pathname.match(/^\/v1\/stanza\/([a-f0-9]{64})$/);
  const key = req.headers['sec-websocket-key'];
  if (!m || !key) { sock.destroy(); return; }
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
    crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  sock.setNoDelay(true);
  const ws = presa(sock, testa);
  if (u.searchParams.get('ruolo') === 'master') entraMaster(ws, m[1]); else entraGiocatore(ws, m[1]);
});
server.listen(PORTA, '127.0.0.1', () => console.log('Relay di prova su ws://127.0.0.1:' + PORTA));
