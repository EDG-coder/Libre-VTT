// ---------- Server di gioco: l'unica fonte vera dei dati ----------
// Senza dipendenze, come il server dei file. Si avvia in due modi:
//
//   node server/game-server.js host          il master: tiene lo stato, decide, tira i dadi
//   node server/game-server.js join          un giocatore: fa solo da ponte verso uffa-link
//
// Con LIBRE_DEDICATO=1 l'host è un «server dedicato» (vedi server/server-dedicato.js): gira da solo su una
// macchina senza schermo e nessuno su questa macchina è il master. Il master entra da fuori, come gli altri,
// e lo diventa solo se il server lo autorizza: con la chiave del master (data/master.chiave) o perché un
// master già autorizzato gli ha dato quel ruolo dal pannello.
//
// Porte (tutte e due i modi):
//   4000  pannello di controllo (http) e collegamento del browser (ws://127.0.0.1:4000/ws)
//   4010  porta di servizio per uffa-link (solo in «host»: ci arrivano i giocatori da iroh)
//
// Il browser parla sempre con 127.0.0.1:4000, sia che tu sia il master sia che tu sia
// un giocatore. Chi comanda è deciso qui, non dal browser.

'use strict';
const http = require('http'), net = require('net'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { StringDecoder } = require('string_decoder');
const LUCE = require('../condiviso/luce-calcolo.js');
const VERS = require('../condiviso/versioni.js');
const CALCOLO = require('../condiviso/calcolo.js');
const { dimensioniImmagine } = require('./dimensioni-immagine.js');

const MODE = (process.argv[2] || 'host').toLowerCase();
const DEDICATO = MODE === 'host' && process.env.LIBRE_DEDICATO === '1';
const PORT = +(process.env.PORT || 4000);
const LINK_PORT = +(process.env.LINK_PORT || 4010);
const ROOT = path.join(__dirname, '..');           // la cartella del programma
const WEB = path.join(ROOT, 'web');                // le pagine (qui: il pannello e le traduzioni)
// DATA_DIR serve a tenere separati i dati quando sulla stessa macchina girano host e giocatore.
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
// uffa-link scrive qui l'ID della sessione (nella sua cartella di lavoro): il pannello lo legge.
const LINK_ID_FILE = process.env.LINK_ID_FILE || path.join(ROOT, 'uffa-link.id');
fs.mkdirSync(DATA, { recursive: true });

// ======================= Il motore della partita =======================
// Le regole (permessi, visuale, dadi, schede, chat, deposito delle immagini) stanno in condiviso/motore-partita.js,
// uguali qui e nel sito (dove il master conduce dal browser). Qui gli si danno i file della cartella dei dati,
// le chiavi e i pezzi che ci sono solo in Node.
fs.mkdirSync(path.join(DATA, 'assets'), { recursive: true });
const SVG = require('../condiviso/svg-pulito.js');
const ZIP = require('../condiviso/compressione.js');
const MANUALI = require('./manuali-privati.js');
const { intestazioniPagina, segretoOk } = require('./csp.js');
/** Un file dentro la cartella dei dati (mai fuori). */
function nelDATA(f) {
  const p = path.resolve(DATA, String(f));
  if (!p.startsWith(DATA + path.sep)) throw new Error('percorso fuori dai dati: ' + f);
  return p;
}
const FILE = {
  leggiTesto(f) { try { return fs.readFileSync(nelDATA(f), 'utf8'); } catch { return null; } },
  scriviTesto(f, testo) { const p = nelDATA(f); fs.writeFileSync(p + '.tmp', testo); fs.renameSync(p + '.tmp', p); },
  sposta(f, g) { fs.renameSync(nelDATA(f), nelDATA(g)); },
  leggiByte(f) { try { return fs.readFileSync(nelDATA(f)); } catch { return null; } },
  scriviByte(f, buf) { fs.writeFileSync(nelDATA(f), buf); return true; },
  esiste(f) { try { return fs.existsSync(nelDATA(f)); } catch { return false; } },
  togli(f) { fs.rmSync(nelDATA(f), { force: true }); }
};
// Il relay (i giocatori del sito) si accende più giù, in avviaRelay.
let relay = null;
const RELAY_CHIAVE = process.env.LIBRE_RELAY_CHIAVE || '';
const motore = require('../condiviso/motore-partita.js')({
  modo: MODE, dedicato: DEDICATO,
  Buffer, crypto, LUCE, VERS, CALCOLO, SVG, dimensioniImmagine, jsonConManuale: MANUALI.jsonConManuale, èManuale: MANUALI.èManuale,
  file: FILE,
  yjs: () => { try { return require('../condiviso/yjs-server.js'); } catch { return null; } },    // i documenti condivisi (modifica insieme)
  env: { CAMPAGNA_NOME: process.env.CAMPAGNA_NOME, LIBRE_ID_UTENTE: process.env.LIBRE_ID_UTENTE },
  pannello: msg => { for (const r of panels) { try { r.write('data: ' + JSON.stringify(msg) + '\n\n'); } catch {} } },
  avviatore: (cosa, dati) => avviatore(cosa, dati),
  relay: () => relay, relayChiave: RELAY_CHIAVE,
  plugin: MODE === 'host' && !DEDICATO && process.env.LIBRE_PLUGINS_DIR && process.env.LIBRE_PLUGINS_STATE
    ? require('./plugins.js').createPlugins({ dir: path.resolve(process.env.LIBRE_PLUGINS_DIR), stateFile: path.resolve(process.env.LIBRE_PLUGINS_STATE), appVersion: process.env.LIBRE_VERSIONE || '' })
    : null,
  // Da dove passa ogni giocatore (diretto, relay, misto): lo scrive uffa-link accanto al suo ID.
  percorsi: () => JSON.parse(fs.readFileSync(path.join(path.dirname(LINK_ID_FILE), 'uffa-link.percorsi.json'), 'utf8')),
  sessionId: () => fs.readFileSync(LINK_ID_FILE, 'utf8').trim(),
  // (server dedicato) le immagini citate dal mondo con il percorso della campagna, o del programma
  leggiCampagna(rel) {
    const CAMP = process.env.CAMPAIGN_DIR ? path.resolve(process.env.CAMPAIGN_DIR) : path.dirname(DATA);
    const base = /^(condiviso|sistemi)\//.test(rel) ? ROOT : CAMP;
    const f = path.resolve(base, rel);
    if (!f.startsWith(base + path.sep)) return null;
    try { return fs.readFileSync(f); } catch { return null; }
  }
});
const { clients, attach, detach, str, isHash, haveAsset, assetFile, assetIndex, mimeAmmesso, storeAsset,
  ASSET_HEADERS, API_PANNELLO, apiPannello, panelPush, maxPer, ID_UTENTE, MAX_LINK, MAX_LINK_MUTI } = motore;
const nuovoId = motore.nuovoId;
// in «join» il browser parla col ponte (più giù); sull'host decide il motore
let onMessage = (c, raw) => motore.onMessage(c, raw);
// (giocatore) il nome che ha in questa campagna, ricordato dall'avviatore: si presenta con quello
let nomeQui = String(process.env.LIBRE_NOME_CAMPAGNA || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);


// ======================= WebSocket, scritto a mano =======================
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function wsAccept(key) {
  return crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
}
function wsFrame(data, opcode = 1) {
  const buf = Buffer.from(data);
  const n = buf.length;
  let head;
  if (n < 126) { head = Buffer.alloc(2); head[1] = n; }
  else if (n < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  head[0] = 0x80 | opcode;
  return Buffer.concat([head, buf]);
}
/** Estrae i messaggi completi da quello che è arrivato finora. */
function wsParse(state) {
  const out = [];
  for (;;) {
    const b = state.buf;
    if (b.length < 2) break;
    const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f;
    const masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) break; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) {
      if (b.length < 10) break;
      const big = b.readBigUInt64BE(2);
      if (big > 8n * 1024n * 1024n) { out.push({ op: 8 }); state.buf = Buffer.alloc(0); return out; }
      len = Number(big); off = 10;
    }
    if (masked) { if (b.length < off + 4) break; }
    const maskKey = masked ? b.slice(off, off + 4) : null;
    if (masked) off += 4;
    if (b.length < off + len) break;
    let payload = b.slice(off, off + len);
    if (masked) { payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3]; }
    state.buf = b.slice(off + len);

    if (op === 8) { out.push({ op: 8 }); return out; }
    if (op === 9) { out.push({ op: 9, payload }); continue; }
    if (op === 10) { out.push({ op: 10 }); continue; }
    if (op === 0) state.frag = Buffer.concat([state.frag || Buffer.alloc(0), payload]);
    else state.frag = payload;
    if (fin) { out.push({ op: 1, text: (state.frag || Buffer.alloc(0)).toString('utf8') }); state.frag = null; }
  }
  return out;
}

function onUpgrade(req, sock, head) {
  if (!hostLocale(req, PORT)) { sock.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  const url = new URL(req.url, 'http://localhost');
  const local = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(sock.remoteAddress || '');
  const org = req.headers.origin || '';
  const okOrigin = !org || /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(org);
  if (!key || url.pathname !== '/ws' || !local || !okOrigin || !segretoOk(req)) { sock.destroy(); return; }

  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + wsAccept(key) + '\r\n\r\n');
  sock.setNoDelay(true);

  const state = { buf: head && head.length ? Buffer.from(head) : Buffer.alloc(0), frag: null };
  const c = {
    id: nuovoId(), kind: 'ws', token: '', name: '', role: 'player', peer: null,
    send(msg) { try { sock.write(wsFrame(JSON.stringify(msg))); } catch {} },
    close() { chiudi(sock); }
  };
  attach(c);

  sock.on('data', d => {
    state.buf = Buffer.concat([state.buf, d]);
    for (const f of wsParse(state)) {
      if (f.op === 8) { sock.end(); return; }
      if (f.op === 9) { try { sock.write(wsFrame(f.payload, 10)); } catch {} continue; }
      if (f.op === 10) { c.alive = true; continue; }
      if (f.op === 1) onMessage(c, f.text);
    }
  });
  sock.on('close', () => detach(c));
  sock.on('error', () => detach(c));
}

// Si saluta e, se dall'altra parte nessuno chiude, dopo poco si stacca lo stesso.
function chiudi(sock) {
  try { sock.end(); } catch {}
  setTimeout(() => sock.destroy(), 2000).unref();
}

// ======================= I giocatori che arrivano da iroh (solo modo host) =======================
function startLinkServer() {
  net.createServer(sock => {
    // un tetto ai collegamenti: chi ne apre a centinaia (ognuno può tenere da parte una riga lunga) non deve
    // poter mangiare la memoria di chi ospita
    let aperti = 0, muti = 0;
    for (const x of clients) if (x.kind === 'link' && !x.web) { aperti++; if (!x.token) muti++; }
    if (aperti >= MAX_LINK || muti >= MAX_LINK_MUTI) { sock.destroy(); return; }
    sock.setNoDelay(true);
    let buf = '';
    sock.setEncoding('utf8');                               // una lettera accentata può arrivare in due pezzi
    const c = {
      id: nuovoId(), kind: 'link', token: '', name: '', role: 'player', peer: null,
      send(msg) { try { const t = JSON.stringify(msg); sock.write((c.z && msg.t !== 'asset.data' ? ZIP.impacchetta(t) : t) + '\n'); } catch {} },   // (le immagini sono già compresse)
      close() { chiudi(sock); },
      ingorgo: () => sock.writableLength                    // quanto aspetta ancora di partire
    };
    attach(c);
    sock.on('data', d => {
      buf += d;
      // una riga di un giocatore non arriva a tanto; prima del saluto ancora meno (saluto, «ci sei?», richieste di file)
      if (buf.length > (c.token ? 2 * 1024 * 1024 : 64 * 1024)) { sock.destroy(); return; }
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (line.trim()) onMessage(c, line);
      }
    });
    sock.on('close', () => detach(c));
    sock.on('error', () => detach(c));
  }).listen(LINK_PORT, '127.0.0.1', () => console.log(`In ascolto per uffa-link su 127.0.0.1:${LINK_PORT}`));
}

// ======================= Modo «join»: solo un ponte =======================
// Il browser parla con noi; noi parliamo con uffa-link, che parla con l'host.
let bridge = null, bridgeBuf = '', bridgeTesto = new StringDecoder('utf8'), bridgeQueue = [], bridgeQueueBytes = 0;
// Il saluto dell'ultimo browser: se il tubo cade e si riapre, l'host vede una connessione
// nuova e non sa chi sia. Glielo ripresentiamo noi, così il giocatore rientra da solo,
// con lo stesso gettone (quindi stesso nome, stessi permessi, stesse schede).
let lastHello = null;
// Il master spento: la copia dell'ultimo mondo visto e le modifiche fatte da soli (vedi server/offline-ponte.js).
const OFF = MODE === 'join' && /^[a-f0-9]{64}$/.test(process.env.LIBRE_JOIN_ID || '')
  ? require('./offline-ponte.js')({ dir: path.join(DATA, 'offline'), id: process.env.LIBRE_JOIN_ID }) : null;
if (OFF) {
  process.on('exit', () => OFF.salvaOra());
  process.on('SIGTERM', () => process.exit(0));
  process.on('SIGINT', () => process.exit(0));
}
/** Il tubo verso l'host è giù: al browser si dà la copia salvata (con i soli permessi ammessi senza il master). */
function entraOffline(c, avvisa) {
  if (!OFF || c.offlineDato) return;
  const w = OFF.benvenuto(c);
  if (!w) {
    if (avvisa && !masterQui()) c.send({ t: 'notice', kind: 'live', text: 'Il master non c\'è e di questa campagna non ho ancora una copia: serve entrare almeno una volta con il master acceso.' });
    return;
  }
  c.offlineDato = true;
  // al ritorno del master il mondo vero va preso intero, non «da dove eravamo»
  if (lastHello) { lastHello = { ...lastHello, ver: 0 }; delete lastHello.chatDa; }
  c.send(w);
}
function inviaOffline() {
  const p = OFF && OFF.pacco();
  if (p) bridgeSend({ t: 'offline.invia', id: p.id, cambi: p.cambi });
}
let invitoInAttesa = null;            // il codice nuovo mandato dall'host, finché chi gioca non lo accetta
let hostUp = false, lastFromHost = 0, bridgeTries = 0, bridgeTimer = 0;

// ---- Il tubo può passare dal relay, al posto di uffa-link (iroh) ----
// LIBRE_JOIN_VIA: «iroh» (di sempre), «relay» (solo relay) o «auto» (iroh; se in ~30 secondi l'host non risponde, il relay).
// Il relay è lo stesso di «Partita pubblica» (relay/src/index.js): ci si collega alla stanza del codice come un giocatore
// qualsiasi del sito, quindi l'host ci vede un collegamento «web» (mai master). Niente buchi nel router da fare.
const JOIN_RELAY = MODE === 'join' && /^wss?:\/\//i.test(process.env.LIBRE_JOIN_RELAY || '') ? String(process.env.LIBRE_JOIN_RELAY).replace(/\/+$/, '') : '';
const JOIN_CODICE = /^[a-f0-9]{64}$/.test(process.env.LIBRE_JOIN_CODICE || '') ? process.env.LIBRE_JOIN_CODICE : '';
const JOIN_VIA = JOIN_RELAY && JOIN_CODICE && typeof WebSocket === 'function' && ['relay', 'auto'].includes(process.env.LIBRE_JOIN_VIA) ? process.env.LIBRE_JOIN_VIA : 'iroh';
if (MODE === 'join' && JOIN_RELAY && JOIN_VIA === 'iroh' && process.env.LIBRE_JOIN_VIA !== 'iroh') console.log('Relay: non posso usarlo (serve Node 22 e un codice valido): uso uffa-link.');
let viaRelay = JOIN_VIA === 'relay';
/** Fa finta di essere un socket (le poche cose che il ponte usa): ogni riga è un messaggio del relay. */
class SocketRelay extends require('events') {
  constructor(url) {
    super();
    this.readyState = 'opening'; this.connecting = true; this.destroyed = false; this.bufferedAmount = 0;
    let finito = false;
    const fine = () => { if (finito) return; finito = true; this.readyState = 'closed'; this.connecting = false; this.emit('close'); };
    let ws;
    try { ws = new WebSocket(url); } catch { setImmediate(fine); return; }
    this.ws = ws;
    ws.onopen = () => { this.readyState = 'open'; this.connecting = false; this.emit('connect'); };
    ws.onmessage = e => { if (typeof e.data === 'string') this.emit('data', Buffer.from(e.data + '\n', 'utf8')); };
    ws.onclose = fine; ws.onerror = fine;
    this.fine = fine;
  }
  setNoDelay() {}
  write(testo) {
    if (!this.ws || this.readyState !== 'open') return false;
    for (const riga of String(testo).split('\n')) if (riga) { try { this.ws.send(riga); } catch {} }
    return true;
  }
  destroy() { this.destroyed = true; try { this.ws && this.ws.close(); } catch {} this.fine && this.fine(); }
}
const apriTubo = () => viaRelay
  ? new SocketRelay(JOIN_RELAY + '/v1/stanza/' + crypto.createHash('sha256').update('libre-vtt-stanza|' + JOIN_CODICE).digest('hex'))
  : net.connect(LINK_PORT, '127.0.0.1');
const linkState = up => {
  if (hostUp === up) return;
  hostUp = up;
  panelPush({ t: 'link', up });
  for (const c of clients) c.send({ t: 'link', up });   // il browser mostra «mi sto ricollegando…»
};
function bridgeConnect() {
  // «auto»: se uffa-link non ha mai portato niente (nemmeno un battito) dopo due tentativi falliti, si passa al relay
  if (JOIN_VIA === 'auto' && !viaRelay && bridgeTries >= 2) { viaRelay = true; console.log('Collegamento diretto (iroh) non riuscito: passo al relay.'); panelPush({ t: 'link', via: 'relay' }); }
  const sock = apriTubo();
  bridge = sock;
  sock.setNoDelay(true);
  sock.on('connect', () => {
    bridgeBuf = ''; bridgeTesto = new StringDecoder('utf8');   // via i pezzi di riga del collegamento vecchio
    lastFromHost = Date.now();
    console.log(viaRelay ? 'Ponte aperto verso il relay.' : 'Ponte aperto verso uffa-link.');
    if (lastHello) sock.write(JSON.stringify(lastHello) + '\n');
    else sock.write('{"t":"eco"}\n');                   // nessun saluto da ripresentare: almeno sapere se l'host c'è
  });
  sock.on('data', d => {
    lastFromHost = Date.now();
    bridgeTries = 0;
    // Quello che si era accumulato mentre eravamo giù parte solo adesso che l'host ha risposto: uffa-link
    // accetta subito il collegamento anche quando l'host non lo raggiunge, e lo chiude poco dopo
    // (prima la coda partiva lì dentro e andava persa).
    if (!sock.pronto) {
      sock.pronto = true;
      bridgeQueueBytes = 0;
      for (const line of bridgeQueue.splice(0)) {
        if (/^\{"t":"(hello|pong|eco)"/.test(line)) continue;   // via i saluti e le risposte ai battiti vecchi
        if (line.startsWith('{"t":"intent","op":"asset.get"')) continue;   // le immagini si richiedono qui sotto, da dove erano arrivate
        sock.write(line);
      }
      bridgeRiprendiImmagini();
    }
    linkState(true);                                     // l'host ha risposto: il tubo è davvero aperto
    bridgeBuf += typeof d === 'string' ? d : bridgeTesto.write(d);
    let i;
    while ((i = bridgeBuf.indexOf('\n')) >= 0) {
      const line = bridgeBuf.slice(0, i); bridgeBuf = bridgeBuf.slice(i + 1);
      if (!line.trim()) continue;
      let msg; try { msg = JSON.parse(line[0] === '~' ? ZIP.spacchetta(line) : line); } catch { continue; }   // «~»: riga compressa dall'host
      if (msg.t === 'asset.data' || msg.t === 'asset.miss') { bridgeAsset(msg); continue; }   // roba nostra
      if (msg.t === 'beat') { bridgeSend({ t: 'pong' }); continue; }   // il ponte è vivo anche senza browser
      if (msg.t === 'eco') continue;                        // la risposta al nostro «ci sei?»: basta che sia arrivata
      if (msg.t === 'offline.ricevuto') {                   // il master ha ricevuto le cose fatte da soli
        const n = OFF && !msg.pieno && !msg.fuori ? OFF.ricevuto(msg.id) : 0;
        if (n) versoBrowser({ t: 'notice', kind: 'live', text: n === 1 ? 'Ho mandato al master la cosa che hai fatto mentre non c\'era: decide lui se applicarla.' : `Ho mandato al master le ${n} cose che hai fatto mentre non c'era: decide lui quali applicare.` });
        continue;
      }
      if (msg.t === 'welcome') hostSaStabile = Array.isArray(msg.sa) && msg.sa.includes('stabile');
      if (msg.t === 'pannello.r') { const f = pannelloAttese.get(String(msg.id)); if (typeof f === 'function') { pannelloAttese.delete(String(msg.id)); f({ codice: +msg.codice || 500, dati: msg.dati }); } continue; }
      if (msg.t === 'pannello.e') { if (masterQui() && msg.msg) panelPush(msg.msg); continue; }
      versoBrowser(msg);
    }
    stabileApri();                                         // l'host c'è: apriamo anche il canale stabile
  });
  let gone = false;
  const retry = () => {
    if (gone) return;
    gone = true;
    if (bridge === sock) bridge = null;
    linkState(false);
    bridgeTries++;
    clearTimeout(bridgeTimer);
    bridgeTimer = setTimeout(bridgeConnect, Math.min(1000 * bridgeTries, 4000));
  };
  sock.on('close', retry);
  sock.on('error', () => {});
}
/** Un messaggio dell'host (dal tubo o dal canale stabile) per il browser. */
const arrivati = new Set(), arrivatiL = [];
let attesaDelta = new Map(), attesaTimer = 0;
function versoBrowser(msg, giaInOrdine) {
  // doppio (è arrivato anche dall'altra strada): il primo vince
  if (msg.d) {
    if (arrivati.has(msg.d)) return;
    arrivati.add(msg.d); arrivatiL.push(msg.d);
    if (arrivatiL.length > 3000) arrivati.delete(arrivatiL.shift());
  }
  // le differenze vanno in ordine: una arrivata prima di quella che la precede (dal canale stabile, mentre
  // quella grossa viaggia nel tubo) aspetta un momento; dopo 3 secondi passa comunque (il browser, se non
  // torna, si fa rimandare il mondo)
  if (msg.t === 'delta' && lastHello && lastHello.ver && !giaInOrdine) {
    if (msg.a <= lastHello.ver) return;
    if (msg.da !== lastHello.ver) {
      attesaDelta.set(msg.da, msg);
      if (!attesaTimer) attesaTimer = setTimeout(() => {
        attesaTimer = 0;
        const l = [...attesaDelta.values()].sort((a, b) => a.da - b.da); attesaDelta = new Map();
        for (const x of l) versoBrowser(x, true);
      }, 3000);
      return;
    }
  }
  if (msg.t === 'world' || msg.t === 'welcome') { attesaDelta = new Map(); clearTimeout(attesaTimer); attesaTimer = 0; }
  // il browser deve sapere che l'host è altrove: un master entrato da fuori prende il mondo dal server
  if (msg.t === 'welcome') msg = { ...msg, remoto: true };
  if ((msg.t === 'welcome' || msg.t === 'you') && msg.you) ruoloQui = msg.you.role || null;
  if (msg.t === 'bye') ruoloQui = null;
  if (msg.t === 'welcome' && msg.you && lastHello) {    // l'identità data dall'host (con la firma): da qui in poi si usa quella
    lastHello.token = msg.you.token; if (msg.you.firma) lastHello.firma = msg.you.firma;
    if (msg.you.name) { lastHello.name = msg.you.name; nomeQui = msg.you.name; }
    avviatore('identita', { token: msg.you.token, firma: msg.you.firma || null, campagna: msg.you.campagna || null, nome: msg.you.name || null });
  }
  // nome cambiato (da te o dal master): l'avviatore lo ricorda per questa campagna
  if (msg.t === 'you' && msg.you && msg.you.name && lastHello && /^[a-f0-9]{24}$/.test(String(lastHello.token || ''))) {
    lastHello = { ...lastHello, name: msg.you.name }; nomeQui = msg.you.name;
    avviatore('identita', { token: lastHello.token, firma: lastHello.firma || null, nome: msg.you.name });
  }
  // il codice nuovo si tiene da parte: si passa lì solo quando chi gioca lo conferma (invito.accetta)
  if (msg.t === 'invito' && /^[a-f0-9]{64}$/.test(String(msg.codice || ''))) invitoInAttesa = msg.codice;
  if (msg.t === 'bye') lastHello = null;                // allontanato: non lo si ripresenta da soli
  // dove è arrivato il browser (versione del mondo, ultimo messaggio di chat): se il tubo si riapre
  // lo ripresentiamo da lì, e l'host gli manda solo quello che si è perso
  else if (lastHello) {
    if ((msg.t === 'world' || msg.t === 'welcome') && msg.ver) lastHello.ver = msg.ver;
    if (msg.t === 'delta') lastHello.ver = msg.a;
    const ch = msg.t === 'chat' ? [msg.msg] : msg.world && msg.world.chat || msg.chatDopo || [];
    if (ch.length && ch[ch.length - 1] && ch[ch.length - 1].id) lastHello.chatDa = ch[ch.length - 1].id;
  }
  if (OFF) {
    OFF.segui(msg);
    if (msg.t === 'welcome' && !msg.offline) { OFF.fine(); for (const c of clients) c.offlineDato = false; setTimeout(inviaOffline, 300); }   // il master c'è: gli si manda quello che si è fatto da soli
  }
  for (const c of clients) c.send(msg);                 // al browser
  if (msg.t === 'delta' && lastHello) {                 // quelle che aspettavano questa
    const dopo = attesaDelta.get(lastHello.ver);
    if (dopo) { attesaDelta.delete(lastHello.ver); versoBrowser(dopo, true); }
  }
}

// ---------- Il canale stabile (vedi «Il canale stabile» più su) ----------
// Una seconda connessione verso uffa-link, che riconosce la prima riga e la fa passare solo dai relay.
// Si apre quando il tubo è su e c'è un browser da presentare; se cade si riapre da sola.
const STABILE = process.env.LINK_STABILE !== '0';
let stabile = null, stabileBuf = '', stabileTimer = 0, stabileUltimo = 0, hostSaStabile = false;
const OPS_A = new Set(['chat', 'rule', 'roll', 'roll.prov', 'token.move', 'scatta', 'token.luce', 'luce.porta', 'chat.del', 'chat.svela']);
function stabileApri() {
  if (!STABILE || viaRelay || !hostSaStabile || stabile || stabileTimer || !lastHello || !lastHello.token) return;   // (dal relay non c'è il canale stabile)
  const sock = net.connect(LINK_PORT, '127.0.0.1');
  stabile = sock; sock.setNoDelay(true); sock.setEncoding('utf8');
  stabileBuf = '';
  sock.on('connect', () => {
    stabileUltimo = Date.now();
    sock.write('{"t":"canale","tipo":"stabile"}\n');
    sock.write(JSON.stringify({ t: 'hello', canale: 'stabile', token: lastHello ? lastHello.token : '', firma: lastHello ? lastHello.firma : undefined }) + '\n');
  });
  sock.on('data', d => {
    stabileUltimo = Date.now();
    if (!sock.pronto) { sock.pronto = true; console.log('Canale stabile aperto.'); }
    stabileBuf += d;
    if (stabileBuf.length > 4 * 1024 * 1024) { sock.destroy(); return; }
    let i;
    while ((i = stabileBuf.indexOf('\n')) >= 0) {
      const line = stabileBuf.slice(0, i); stabileBuf = stabileBuf.slice(i + 1);
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      if (msg.d) versoBrowser(msg);                      // solo i messaggi doppi: il resto arriva dal tubo
    }
  });
  const giu = () => {
    if (stabile !== sock) return;
    stabile = null;
    stabileTimer = setTimeout(() => { stabileTimer = 0; stabileApri(); }, 5000);
  };
  sock.on('close', giu);
  sock.on('error', () => {});
}
// «ci sei?» ogni 10 secondi; se per 30 non risponde lo si riapre
setInterval(() => {
  if (!stabile || !stabile.pronto) return;
  if (Date.now() - stabileUltimo > 30000) { stabile.destroy(); return; }
  try { stabile.write('{"t":"eco"}\n'); } catch {}
}, 10000);
function stabileManda(m) {
  if (stabile && stabile.pronto && m && m.t === 'intent' && m.q && OPS_A.has(m.op)) {
    const line = JSON.stringify(m);
    if (line.length < 4000) try { stabile.write(line + '\n'); } catch {}
  }
}

// L'host manda un battito ogni 5 secondi. Se per 15 secondi non arriva niente il tubo è
// morto anche se nessuno ce l'ha detto (wifi caduto, portatile chiuso…): lo chiudiamo noi
// e ne apriamo uno nuovo.
const BRIDGE_MORTO = 15000;
function bridgeWatchdog() {
  setInterval(() => {
    if (bridge && !bridge.connecting && Date.now() - lastFromHost > BRIDGE_MORTO) {
      console.log('L\'host non risponde da 15 secondi: riapro il collegamento.');
      bridge.destroy();
    }
  }, 1000);
}
/** Il browser si è appena svegliato (rete tornata, app di nuovo in primo piano): il tubo c'è ancora? Se è
 *  giù si riprova subito (senza aspettare il prossimo tentativo); se è su ma zitto da un po', «ci sei?»,
 *  e se in 3 secondi non risponde lo si riapre. */
let bridgeEco = 0;
function bridgeSveglia() {
  if (!bridge || bridge.destroyed) { bridgeTries = 0; clearTimeout(bridgeTimer); if (!bridge) bridgeConnect(); return; }
  if (bridge.connecting || bridgeEco || Date.now() - lastFromHost < 4000) return;
  const prima = lastFromHost, sock = bridge;
  bridgeSend({ t: 'eco' });
  bridgeEco = setTimeout(() => {
    bridgeEco = 0;
    if (bridge === sock && lastFromHost === prima) { console.log('L\'host non risponde al risveglio: riapro il collegamento.'); sock.destroy(); }
  }, 3000);
}
// ---------- Richieste di file all'host (solo in modo «join») ----------
// Il browser chiede un'immagine al suo server locale; se qui non c'è, se la fa mandare
// dall'host attraverso il tubo e la scrive nella cartella, così la volta dopo è già pronta.
const waiting = new Map();               // hash -> { parts, bytes, mime, name, res:[], timer }

let byteDallHost = 0;                  // (giocatore) quanto ha già salvato di quello mandato dall'host
function wantAsset(hash) {
  let w = waiting.get(hash);
  if (w) return w.promise;
  w = { parts: [], bytes: 0, mime: '', name: '', inizio: Date.now(), ultimo: Date.now() };
  w.promise = new Promise(resolve => { w.done = resolve; });
  waiting.set(hash, w);
  bridgeSend({ t: 'intent', op: 'asset.get', hash, conferma: 1 });
  return w.promise;
}
// Si rinuncia a un'immagine se l'host, con il tubo aperto, non ne manda un pezzo da 30 secondi (o dopo 3 minuti
// in tutto). Mentre il tubo è giù si aspetta: al ritorno la si richiede da dove era arrivata.
setInterval(() => {
  for (const [h, w] of waiting) if ((hostUp && Date.now() - w.ultimo > 30000) || Date.now() - w.inizio > 180000) { waiting.delete(h); w.done(null); }
}, 5000);
function bridgeRiprendiImmagini() {
  for (const [hash, w] of waiting) { w.ultimo = Date.now(); bridgeSend({ t: 'intent', op: 'asset.get', hash, da: w.bytes, conferma: 1 }); }
}
function bridgeAsset(msg) {
  const w = waiting.get(msg.hash);
  if (!w) return;
  if (msg.t === 'asset.data' && typeof msg.off === 'number' && msg.off !== w.bytes) return;   // un pezzo doppio o fuori posto
  w.ultimo = Date.now();
  if (msg.t === 'asset.miss') { clearTimeout(w.timer); waiting.delete(msg.hash); w.done(null); return; }
  const part = Buffer.from(String(msg.data || ''), 'base64');
  w.parts.push(part); w.bytes += part.length;
  if (msg.conferma) bridgeSend({ t: 'intent', op: 'asset.preso', hash: msg.hash, byte: w.bytes });   // l'host manda il prossimo
  w.mime = w.mime || msg.mime; w.name = w.name || msg.name;
  if (w.bytes > maxPer(w.mime)) { clearTimeout(w.timer); waiting.delete(msg.hash); w.done(null); return; }
  if (!msg.last) return;
  clearTimeout(w.timer); waiting.delete(msg.hash);
  const buf = Buffer.concat(w.parts);
  const got = crypto.createHash('sha256').update(buf).digest('hex');
  if (got !== msg.hash) { console.error('file arrivato rovinato:', msg.hash.slice(0, 8)); w.done(null); return; }
  // un host che manda immagini su immagini non riempie il disco di chi gioca: 3 GB per sessione al massimo
  if ((byteDallHost += buf.length) > 3 * 1024 * 1024 * 1024) { console.error('troppe immagini dall\'host: non le salvo più'); w.done(null); return; }
  storeAsset(buf, w.mime, w.name);
  console.log(`↓ ricevuta immagine ${(w.name || msg.hash.slice(0, 8))} (${Math.round(buf.length / 1024)} kB)`);
  w.done(buf);
}

function bridgeSend(obj) {
  const line = JSON.stringify(obj) + '\n';
  // il saluto parte subito anche se l'host non ha ancora risposto: è quello che lo fa rispondere
  if (bridge && !bridge.destroyed && bridge.readyState === 'open' && (bridge.pronto || obj.t === 'hello')) bridge.write(line);
  // mentre il tubo è giù si tiene da parte (fino a 8 MB); quello che non ci sta lo rimanda il browser,
  // che tiene le sue cose finché l'host non le conferma
  else if (bridgeQueueBytes + line.length < 8 * 1024 * 1024) { bridgeQueue.push(line); bridgeQueueBytes += line.length; }
}

// ======================= Pannello di controllo =======================
// (gli avvisi: vedi panelPush nel motore, che li scrive qui e li gira ai master entrati da fuori)
const panels = new Set();

// ---------- Il pannello di un master entrato da fuori (solo in «join») ----------
// L'host ci ha fatto master: le richieste del pannello di questo computer vanno all'host, con un numero, e
// la risposta torna con lo stesso numero.
let ruoloQui = null;
const masterQui = () => ruoloQui === 'master';
const pannelloAttese = new Map();
let pannelloN = 0;
function pannelloDallHost(p, corpo) {
  const id = 'p' + (++pannelloN);
  return new Promise(res => {
    const t = setTimeout(() => { pannelloAttese.delete(id); res({ codice: 504, dati: 'Il server non ha risposto.' }); }, 15000);
    pannelloAttese.set(id, r => { clearTimeout(t); res(r); });
    bridgeSend({ t: 'pannello', id, p, corpo });
  });
}

/** Il corpo JSON di una richiesta (al massimo `max` byte; 0: nessun corpo). */
function leggiCorpo(req, res, max, fn) {
  const fatto = m => Promise.resolve().then(() => fn(m)).catch(e => { console.error('api', e.message); if (!res.headersSent) sendHttp(res, 500, 'errore'); });
  if (!max) return fatto({});
  let body = '';
  req.on('data', d => { body += d; if (body.length > max) req.destroy(); });
  req.on('end', () => {
    let m; try { m = JSON.parse(body || '{}'); } catch { return sendHttp(res, 400, 'dati non validi'); }
    fatto(m && typeof m === 'object' ? m : {});
  });
}

// Le azioni del pannello (permessi, moderazione, regole della sessione...). Le stesse arrivano dall'http di
// questa macchina (il master locale) o dal tubo (un master entrato da fuori, sul server dedicato).
const sendHttp = (res, code, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    ...(type.startsWith('text/html') ? intestazioniPagina(body) : {}) });
  res.end(body);
};
// Contro il «DNS rebinding»: un sito aperto nel browser potrebbe far puntare il suo nome a
// 127.0.0.1 e leggere le nostre risposte. Il browser però manda il suo nome nell'intestazione Host:
// accettiamo solo 127.0.0.1, localhost o [::1], con la nostra porta.
function hostLocale(req, porta) {
  const h = String(req.headers.host || '').toLowerCase();
  if (!h) return true;
  const m = /^(127\.0\.0\.1|localhost|\[::1\])(?::(\d+))?$/.exec(h);
  return !!m && (!m[2] || +m[2] === +porta);
}
function httpHandler(req, res) {
  if (!hostLocale(req, PORT)) { res.writeHead(403); return res.end('Host non permesso'); }
  const url = new URL(req.url, 'http://localhost');
  const local = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '');
  if (!local) return sendHttp(res, 403, 'Il pannello si apre solo da questo computer.');
  // le immagini del deposito si chiedono anche senza cookie (fetch da un'altra porta); tutto il resto no
  if (!url.pathname.startsWith('/asset/') && req.method !== 'OPTIONS' && !segretoOk(req)) return sendHttp(res, 403, 'Questa finestra non è quella di LIBRE VTT.');

  // Il VTT sta su un'altra porta di questo stesso computer: gli lasciamo chiamare le api.
  const origin = req.headers.origin || '';
  if (/^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
  }
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  // Le richieste che cambiano qualcosa (inviti, moderazione, permessi...) arrivano solo dalle nostre
  // pagine: un altro sito aperto nel browser non deve poterle mandare. Il browser mette sempre Origin
  // sui POST, e un JSON vero (Content-Type application/json) da un altro sito vuole il suo permesso.
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (origin && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(origin)) return sendHttp(res, 403, 'Origine non consentita');
    if (!/^application\/json(\s*;|$)/i.test(req.headers['content-type'] || '')) return sendHttp(res, 415, 'Serve application/json');
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    return fs.readFile(path.join(WEB, 'panel.html'), (e, d) =>
      e ? sendHttp(res, 404, 'panel.html non trovato') : sendHttp(res, 200, d, 'text/html; charset=utf-8'));
  }
  if (url.pathname === '/condiviso/attesa.js') {                        // l'anello di attesa del pannello
    return fs.readFile(path.join(ROOT, 'condiviso', 'attesa.js'), (e, d) =>
      e ? sendHttp(res, 404, 'no') : sendHttp(res, 200, d, 'text/javascript; charset=utf-8'));
  }
  if (url.pathname === '/i18n.js' || url.pathname === '/icone.js' || /^\/lingua-[a-z]{2}\.js$/.test(url.pathname)) {   // le traduzioni
    return fs.readFile(path.join(WEB, 'js', 'base', url.pathname.slice(1)), (e, d) =>
      e ? sendHttp(res, 404, 'no') : sendHttp(res, 200, d, 'text/javascript; charset=utf-8'));
  }
  // Le immagini del mondo: /asset/<hash>. In «join», se manca, la si chiede all'host.
  if (url.pathname.startsWith('/asset/')) {
    const hash = url.pathname.slice(7);
    if (!isHash(hash)) return sendHttp(res, 400, 'Richiesta non valida');
    const serve = () => {
      fs.readFile(nelDATA(assetFile(hash)), (e, d) => {
        if (e) return sendHttp(res, 404, 'Immagine non trovata');
        // un tipo registrato prima di questo controllo e non ammesso si dà come byte qualsiasi
        const tipo = mimeAmmesso(assetIndex[hash] && assetIndex[hash].mime) || 'application/octet-stream';
        // Vary: la stessa immagine la chiedono un <img> semplice (senza Origin) e il tavolo con CORS: la copia in cache dell'uno
        // non deve servire all'altro (senza Access-Control-Allow-Origin il browser la rifiuterebbe)
        const testa = { 'Content-Type': tipo, 'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes', Vary: 'Origin', ...ASSET_HEADERS };
        // le canzoni si chiedono a pezzi (Range): Safari e iPhone senza non le suonano
        const r = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
        if (r && (r[1] || r[2])) {
          let da = r[1] ? +r[1] : Math.max(0, d.length - +r[2]), a = r[1] && r[2] ? Math.min(+r[2], d.length - 1) : d.length - 1;
          if (da >= d.length || da > a) { res.writeHead(416, { 'Content-Range': 'bytes */' + d.length, ...ASSET_HEADERS }); return res.end(); }
          res.writeHead(206, { ...testa, 'Content-Range': `bytes ${da}-${a}/${d.length}`, 'Content-Length': a - da + 1 });
          return res.end(d.subarray(da, a + 1));
        }
        res.writeHead(200, testa);
        res.end(d);
      });
    };
    if (haveAsset(hash)) return serve();
    if (MODE !== 'join') return sendHttp(res, 404, 'Immagine non trovata');
    return wantAsset(hash).then(buf => buf ? serve() : sendHttp(res, 504, 'L\'host non ha mandato l\'immagine'));
  }

  // --- le api del pannello ---
  // Sull'host le esegue lui. Da giocatore, se l'host ci ha fatto master (server dedicato), le giriamo all'host
  // dal tubo; altrimenti lo stato è quello di questo ponte e il resto non si può fare.
  if (url.pathname === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': benvenuto\n\n');
    panels.add(res);
    req.on('close', () => panels.delete(res));
    return;
  }
  const api = API_PANNELLO[url.pathname];
  if (api && (api === 'GET' ? req.method === 'GET' : req.method === 'POST')) {
    return leggiCorpo(req, res, api === 'GET' ? 0 : 40000, async m => {
      let r;
      if (MODE === 'join' && masterQui()) r = await pannelloDallHost(url.pathname, m);
      else if (MODE === 'join' && url.pathname !== '/api/state') r = { codice: 409, dati: 'questo è un giocatore, non l\'host' };
      else r = apiPannello(url.pathname, m);
      const testo = typeof r.dati === 'string' ? r.dati : JSON.stringify(r.dati);
      sendHttp(res, r.codice, testo, typeof r.dati === 'string' ? 'text/plain; charset=utf-8' : 'application/json');
    });
  }
  sendHttp(res, 404, 'Non trovato');
}

/** Una riga per l'avviatore, che legge quello che scriviamo (vedi launcher.js, «@@LIBRE»). */
// La riga porta la parola segreta che l'avviatore ci ha dato (LIBRE_CANALE): senza, la ignora.
const CANALE = /^[a-f0-9]{32}$/.test(process.env.LIBRE_CANALE || '') ? process.env.LIBRE_CANALE : '0'.repeat(32);
delete process.env.LIBRE_CANALE;
function avviatore(cosa, dati) { process.stdout.write('@@LIBRE ' + CANALE + ' ' + cosa + ' ' + JSON.stringify(dati || {}) + '\n'); }
// L'identità salvata dall'avviatore per questa campagna (nel file di configurazione del programma):
// se il browser ha perso la sua (dati cancellati, un altro browser), si presenta con questa.
let identitaSalvata = null;
const CHIAVE_MASTER = /^[a-f0-9]{32}$/i.test(String(process.env.CHIAVE_MASTER || '').replace(/[\s-]/g, '')) ? String(process.env.CHIAVE_MASTER).replace(/[\s-]/g, '').toLowerCase() : '';
delete process.env.CHIAVE_MASTER;
const JOIN_PAROLA = /^[a-f0-9]{32}$/.test(process.env.LIBRE_JOIN_PAROLA || '') ? process.env.LIBRE_JOIN_PAROLA : '';
delete process.env.LIBRE_JOIN_PAROLA;
try { const x = JSON.parse(process.env.IDENTITA || 'null'); if (x && /^[a-f0-9]{24}$/.test(x.token)) identitaSalvata = x; } catch {}
/** La miniatura dell'ultima scena vista, per il riquadro di «Mi unisco» (la tiene l'avviatore). */
function salvaMiniatura(m) {
  const d = /^data:image\/(webp|png|jpeg);base64,([a-z0-9+/=]+)$/i.exec(String(m.data || ''));
  if (!d || d[2].length > 400000) return;
  try {
    fs.writeFileSync(path.join(DATA, 'miniatura-ultima.' + (d[1] === 'jpeg' ? 'jpg' : d[1])), Buffer.from(d[2], 'base64'));
    avviatore('miniatura', { file: path.join(DATA, 'miniatura-ultima.' + (d[1] === 'jpeg' ? 'jpg' : d[1])), scena: str(m.scena, 80) });
  } catch {}
}

// ======================= Il relay: i giocatori del sito =======================
// Vedi server/relay-host.js. L'avviatore passa l'indirizzo (LIBRE_RELAY, solo se la partita è pubblica) e il
// file con la chiave del codice (LIBRE_RELAY_CHIAVE); si accende e si spegne anche a partita aperta (/api/relay).
function avviaRelay() {
  if (MODE !== 'host' || !RELAY_CHIAVE) return;
  relay = require('./relay-host.js')({
    entra(c) {
      c.id = nuovoId(); c.token = ''; c.name = ''; c.role = 'player'; c.peer = null;
      c.onRaw = raw => onMessage(c, raw);
      attach(c);
    },
    esce(c) { detach(c); },
    avvisa(st) { avviatore('relay', st); panelPush({ t: 'relay', relay: st }); }
  });
  if (process.env.LIBRE_RELAY) relay.avvia(process.env.LIBRE_RELAY, RELAY_CHIAVE);
}

// ======================= Avvio =======================
if (MODE === 'join') {
  // In «join» il browser manda tutto all'host e riceve tutto dall'host: qui non si decide niente.
  onMessage = function (c, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'eco') { c.send({ t: 'eco' }); bridgeSveglia(); return; }   // il browser c'è; e il tubo?
    if (m.t === 'miniatura') return salvaMiniatura(m);         // resta qui: all'host non serve
    if (m.t === 'invito.accetta') {                            // chi gioca ha detto sì al codice nuovo del master
      if (invitoInAttesa && m.codice === invitoInAttesa) { avviatore('nuovo-codice', { codice: invitoInAttesa }); invitoInAttesa = null; }
      return;
    }
    // Vale l'identità salvata per questa campagna: il browser ne tiene una sola per tutte (e può
    // averla persa: dati cancellati, un altro browser)
    if (m.t === 'hello' && !m.canale && identitaSalvata) m = { ...m, token: identitaSalvata.token, firma: identitaSalvata.firma || undefined };
    // la chiave del master del server dedicato, se chi gioca l'ha scritta entrando (vale solo lì)
    if (m.t === 'hello' && !m.canale && CHIAVE_MASTER) m = { ...m, chiaveMaster: CHIAVE_MASTER };
    // la parola d'invito (la seconda metà del codice scritto entrando): serve all'host finché non ci conosce
    if (m.t === 'hello' && !m.canale && JOIN_PAROLA) m = { ...m, invito: JOIN_PAROLA };
    // l'ID di chi gioca (uguale in tutte le campagne) e il nome che ha in questa: il browser non ne sa niente
    if (m.t === 'hello' && !m.canale) m = { ...m, z: 1, idUtente: ID_UTENTE || undefined, name: nomeQui || m.name || ID_UTENTE || undefined };
    if (OFF && m.t === 'offline.passa') { entraOffline(c, true); return; }   // chi gioca sceglie di continuare da solo
    if (OFF && OFF.inCorso && m.t === 'intent') { OFF.intento(c, m); return; }
    // la copia va tenuta al passo con le differenze: se non abbiamo il mondo in memoria (il ponte è appena
    // ripartito, il browser no) ci si fa mandare il mondo intero invece di «riprendere da dove eravamo»
    if (OFF && m.t === 'hello' && !m.canale && !OFF.haMondo() && m.ver) m = { ...m, ver: 0 };
    if (m.t === 'hello') lastHello = m;
    if (m.t === 'name' && lastHello) lastHello = { ...lastHello, name: m.name };
    if (m.t === 'leave') { lastHello = null; if (stabile) stabile.destroy(); }   // scollegato a mano: non ripresentarlo
    bridgeSend(m);
    stabileManda(m);                                         // gli intenti piccoli anche dall'altra strada
    if (m.t === 'hello') c.send({ t: 'link', up: hostUp });  // appena arrivato: sappia subito com'è il tubo
    // il master non risponde: dopo qualche secondo si entra sulla copia salvata (prima, se il tubo è già noto come giù)
    if (OFF && m.t === 'hello' && !m.canale && !c.offlineDato) {
      setTimeout(() => { if (!hostUp && !c.offlineDato && clients.has(c)) entraOffline(c, true); }, bridgeTries >= 1 ? 1200 : 5000);
    }
  };
  bridgeConnect();
  bridgeWatchdog();
} else {
  startLinkServer();
  avviaRelay();
}

// quando ci si spegne, quello che aspettava di essere salvato si scrive subito
if (MODE === 'host') {
  process.on('exit', () => motore.salvaSeServe());
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => process.exit(0));
}

// battito: chi non risponde viene lasciato andare (vedi battito nel motore)
if (MODE === 'host') setInterval(motore.battito, 5000);

process.on('uncaughtException', e => console.error(e));
const server = http.createServer(httpHandler);
server.on('upgrade', onUpgrade);
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE'
    ? `Porta ${PORT} occupata: usa PORT=4001 node server/game-server.js ${MODE}`
    : e.message);
  process.exit(1);
});
if (process.env.LIBRE_MOBILE === 'ios') server.once('listening', () => require('../condiviso/riascolta')(server, PORT));
server.listen(PORT, '127.0.0.1', () => {
  console.log();
  console.log(`  Server di gioco in modo «${MODE}».`);
  console.log(`  Pannello:  http://localhost:${PORT}`);
  console.log(`  Il VTT si collega a ws://127.0.0.1:${PORT}/ws`);
  if (DEDICATO) console.log('  Server dedicato: nessuno conduce da questa macchina, il master entra da fuori.');
  else console.log(MODE === 'host'
    ? `  Ora avvia anche:  pacchetti/uffa-link/target/release/uffa-link host`
    : `  Ora avvia anche:  pacchetti/uffa-link/target/release/uffa-link join <ID>`);
  console.log();
});
