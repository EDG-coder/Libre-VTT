// ---------- Collegamento al server di gioco ----------
// Se il server c'è, comanda lui: il browser chiede, il server decide e dice com'è andata.
// Se non c'è, il VTT funziona come sempre, da solo su questo computer.

const NET = {
  on: false, ws: null, me: null, players: [],
  world: null,                 // l'ultimo mondo ricevuto
  photosById: new Map(),       // id del segnalino -> com'era sul server
  applying: false,             // stiamo ridisegnando: non rimandare indietro niente
  tries: 0, port: 4000,
  views: {}                    // id della scena -> la MIA vista {x, y, s} (non viaggia mai)
};
// L'avviatore dice al tavolo dove sono gli altri pezzi (?gs=porta del server di gioco, 0 = da
// soli; ?ui=porta dell'avviatore): se le porte di sempre erano occupate da altri programmi ne ha
// scelte altre. Ce le si segna e si toglie la richiesta dall'indirizzo.
try {
  const q = new URLSearchParams(location.search);
  if (q.has('gs')) localStorage.setItem('uffa-gs-port', String(Math.max(0, Math.min(65535, +q.get('gs') || 0))));
  if (q.has('ui')) localStorage.setItem('uffa-ui-port', String(+q.get('ui') || 4100));
  if (q.has('vista')) { sessionStorage.setItem('uffa-vista', '1'); if (/^[a-f0-9]{24}$/.test(q.get('vista'))) localStorage.setItem('uffa-token-vista', q.get('vista')); }
  if (q.has('gs') || q.has('ui') || q.has('vista')) history.replaceState(null, '', location.pathname + location.hash);
} catch {}
try {
  const g = localStorage.getItem('uffa-gs-port');
  NET.port = g == null ? 0 : Math.max(0, +g || 0);               // 0: da soli, nessun server da cercare (senza indirizzo non si prova a indovinarlo)
  NET.uiPort = +(localStorage.getItem('uffa-ui-port') || 4100) || 4100;
} catch { NET.uiPort = 4100; }
try { NET.views = JSON.parse(localStorage.getItem('uffa-views') || '{}') || {}; } catch { NET.views = {}; }

// «Vista giocatore»: la seconda finestra che il master apre dalle Impostazioni (per uno schermo in più o la TV).
// Entra in partita come un giocatore a sé, con un'identità sua (altrimenti, nello stesso browser, risulterebbe
// il master): il gettone e la firma stanno sotto altri nomi, e il nome è «Vista giocatore».
const NET_VISTA = (() => { try { return sessionStorage.getItem('uffa-vista') === '1'; } catch { return false; } })();
const NET_K_TOKEN = NET_VISTA ? 'uffa-token-vista' : 'uffa-token', NET_K_FIRMA = NET_VISTA ? 'uffa-firma-vista' : 'uffa-firma';
if (NET_VISTA) document.documentElement.classList.add('vista-giocatore');
if (NET_VISTA) {
  // la vista è solo la mappa: niente menu contestuali, scorciatoie né file trascinati (aprirebbero schede o altre pagine)
  const ferma = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  for (const t of ['contextmenu', 'dragover', 'drop']) addEventListener(t, ferma, true);
  addEventListener('keydown', e => e.stopImmediatePropagation(), true);
  addEventListener('DOMContentLoaded', () => setTimeout(() => { const t = document.querySelector('#side .tab[data-tab="settings"]'); if (t) t.click(); }, 0));
}

let netFromServer = false;

const netToken = () => {
  let t = '';
  try { t = localStorage.getItem(NET_K_TOKEN) || ''; } catch {}
  if (!/^[a-f0-9]{24}$/.test(t)) {
    t = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(NET_K_TOKEN, t); } catch {}
  }
  return t;
};
// La firma del gettone, data dall'host: senza, il gettone non basta per rientrare con la stessa identità.
const netFirma = () => { try { const f = localStorage.getItem(NET_K_FIRMA) || ''; return /^[a-f0-9]{32}$/.test(f) ? f : undefined; } catch { return undefined; } };
// Il nome al tavolo è di ogni campagna: lo tiene l'host (nel suo registro) e, per chi si unisce, l'avviatore.
// Nell'app quindi il browser non ne ricorda uno per tutte (prima con «uffa-name» passava da una campagna all'altra):
// al primo ingresso in una campagna ci si presenta con il proprio ID (lo aggiunge il server di gioco di qui).
// Sul sito invece non c'è un avviatore: lì il nome resta nel browser, come prima.
const netNomeNelBrowser = () => !!window.LIBRE_WEB;
const netName = () => { if (NET_VISTA) return 'Vista giocatore'; if (!netNomeNelBrowser()) return ''; try { return localStorage.getItem('uffa-name') || ''; } catch { return ''; } };
const netRicordaNome = n => { if (netNomeNelBrowser()) try { localStorage.setItem('uffa-name', n); } catch {} };

// Finché non si sa niente, vale la regola di prima: sei solo, quindi comandi tu.
// Se però la sessione è solo caduta e ci si sta ricollegando, valgono ancora i tuoi permessi:
// un giocatore non diventa master perché il filo si è staccato per un attimo.
// E chi era (o risulta, dalla copia della mappa salvata qui) un giocatore resta giocatore anche scollegato del
// tutto: la sua copia è quella del server, e non deve vederla come la vedrebbe chi conduce (mappa intera, niente buio).
NET.giocatore = false;
const netAs = () => NET.on || (NET.retrying && !!NET.me) || NET.giocatore;
// NET.adotta: un master entrato da fuori (server dedicato) sta prendendo il mondo dal server, come farebbe un
// giocatore: per quel momento non comanda (altrimenti il suo mondo locale, vuoto, prenderebbe il posto di quello vero).
// Sul sito (window.LIBRE_WEB) si entra da giocatore: mai il master, neanche da scollegati. Tranne chi conduce
// proprio dal sito (/gioca/?master, window.LIBRE_WEB_MASTER): lì la partita gira nella sua pagina, come nell'app.
const netSoloGiocatore = () => !!window.LIBRE_WEB && !window.LIBRE_WEB_MASTER;
function isMaster() { if (netSoloGiocatore()) return false; return !netAs() || !!(!NET.adotta && NET.me && NET.me.role === 'master'); }
/** Sei il master ma l'host è un'altra macchina (server dedicato): il mondo vero sta lì, non qui. */
function masterRemoto() { return !!(NET.remoto && NET.me && NET.me.role === 'master'); }
function can(p) { if (netSoloGiocatore() && !NET.me) return false; return !netAs() ? true : NET.me ? !!(NET.me.perms && NET.me.perms[p]) : !NET.giocatore; }

function netSend(o) { try { NET.ws && NET.ws.readyState === 1 && NET.ws.send(JSON.stringify(o)); } catch {} }   // una funzione (non una costante): i plugin la possono agganciare (net.send)
// ---------- La coda: quello che si fa senza collegamento non si perde ----------
// Ogni intento ha un numero (q) e resta in coda finché il server non risponde «ok» (fatto, o rifiutato).
// Se il collegamento cade, quello che c'è in coda si rimanda al ritorno, in ordine; il server riconosce i
// doppioni dal numero e li fa una volta sola. I movimenti dello stesso segnalino si fondono in uno (vale
// l'ultimo), e così i salvataggi della stessa scheda. Il ping, la prova del percorso durante il trascinamento
// e i pezzi delle immagini non aspettano: senza collegamento non partono (le immagini hanno la loro attesa).
NET.coda = []; NET.n = 0;
NET.sessione = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
const NET_SUBITO = new Set(['percorso.prova', 'ping', 'sound', 'righello', 'asset.put', 'asset.have', 'asset.get', 'doc.open', 'doc.close', 'doc.update', 'doc.aw', 'plugin.msg', 'luce.moto']);   // (i documenti si rimettono a posto da soli al ritorno: non servono in coda)
function netChiave(op, x) {
  switch (op) {
    case 'token.move': return 'mv:' + x.scene + ':' + x.id;
    case 'scatta': return 'sc:' + x.scene + ':' + x.id;
    case 'token.luce': return 'tl:' + x.scene + ':' + x.id;
    case 'sheet.save': return 'sh:' + x.id;
    case 'board': return 'board';
    case 'music': return 'music';
    case 'soundboard': return 'soundboard';
    case 'notes.save': return 'notes';
    case 'fog.set': return 'fog:' + x.scene;
    default: return null;
  }
}
// La coda sopravvive a un ricaricamento della pagina (con un collegamento debole capita di ricaricare mentre un
// tiro sta ancora partendo): si tiene in sessionStorage per qualche minuto e, rientrati, si rimanda. Il server
// riconosce dal numero (q) ciò che ha già fatto, quindi niente doppioni.
const NET_CODA_CHIAVE = 'uffa-coda', NET_CODA_VALIDA = 10 * 60 * 1000;
function netCodaSalva() {
  try {
    if (NET.coda.length) sessionStorage.setItem(NET_CODA_CHIAVE, JSON.stringify({ ts: Date.now(), token: NET.me && NET.me.token || localStorage.getItem(NET_K_TOKEN) || '', n: NET.n, sess: NET.sessione, coda: NET.coda.map(e => ({ n: e.n, q: e.q, op: e.op, x: e.x, k: e.k })) }));
    else sessionStorage.removeItem(NET_CODA_CHIAVE);
  } catch {}
}
/** Dopo un ricaricamento: rimette in coda quello che non aveva ancora avuto risposta (una volta sola, e solo se è recente). */
function netCodaRecupera(token) {
  try {
    const raw = sessionStorage.getItem(NET_CODA_CHIAVE);
    if (!raw) return;
    sessionStorage.removeItem(NET_CODA_CHIAVE);
    const d = JSON.parse(raw);
    if (!d || Date.now() - d.ts > NET_CODA_VALIDA || (d.token && token && d.token !== token) || !Array.isArray(d.coda)) return;
    const gia = new Set(NET.coda.map(e => e.q));
    const prima = d.coda.filter(e => e && typeof e.q === 'string' && typeof e.op === 'string' && !gia.has(e.q) && !NET_SUBITO.has(e.op)).map(e => ({ n: 0, q: e.q, op: e.op, x: e.x || {}, k: e.k || null }));
    NET.coda = prima.concat(NET.coda);
  } catch {}
}
addEventListener('pagehide', () => netCodaSalva());
// Ogni messaggio porta l'identità di chi lo manda: il master la confronta con quella del collegamento. Si mette
// alla partenza (non quando si accoda), così dopo un rientro vale il collegamento di adesso.
const netMittente = op => ['chat', 'roll', 'roll.prov', 'rule'].includes(op) && NET.me && NET.me.token ? { byId: NET.me.token } : null;
const netAperto = () => !!(NET.on && NET.ws && NET.ws.readyState === 1);
function intent(op, extra) {
  if (NET_SUBITO.has(op)) { if (NET.on) netSend({ t: 'intent', op, ...extra }); return; }
  if (!netAs()) return;                                       // da soli: non c'è nessun server
  const x = extra || {}, k = netChiave(op, x);
  if (k) NET.coda = NET.coda.filter(e => e.k !== k);
  const e = { n: ++NET.n, q: NET.sessione + '.' + NET.n, op, x, k };
  NET.coda.push(e);
  if (NET.coda.length > 500) NET.coda.splice(0, NET.coda.length - 500);
  if (netAperto()) { netSend({ t: 'intent', op, q: e.q, ...x, ...netMittente(op) }); e.via = true; }   // (col tubo giù il ponte la tiene da parte)
  // un host di prima della 3.7 non conferma: quello che è partito non resta in coda (al ritorno lo rifarebbe)
  if (e.via && NET.conferme === false) NET.coda = NET.coda.filter(y => y !== e);
  netCodaSalva();
  if (!netAperto() || NET.hostDown) netAvvisaCoda();
}
const netInAttesa = () => NET.coda.length;
/** Mentre si è scollegati: quante cose aspettano di partire. */
function netAvvisaCoda() {
  if (NET.on && !NET.hostDown) return;
  if (NET.offline) return;                                     // senza il master le cose le tiene il ponte (e lo si è già detto)
  netSay(tr('Sei scollegato: {n} cose in attesa, partono appena torna il collegamento.', { n: netInAttesa() }), 'retry', { label: tr('Smetti'), fn: netDisconnect });
}
/** Rientrati: si rimanda tutto quello che non ha ancora avuto risposta, in ordine. */
function netRimanda() {
  const n = NET.coda.length;
  for (const e of NET.coda) { netSend({ t: 'intent', op: e.op, q: e.q, ...e.x, ...netMittente(e.op) }); e.via = true; }
  return n;
}
/** Uno spostamento di questo segnalino aspetta ancora la risposta del server: la posizione giusta è quella di qui. */
const netMossaInAttesa = id => NET.coda.some(e => e.op === 'token.move' && e.x.id === id);
/** Spostato qui con le frecce (o il controller) da pochi secondi: la risposta del server a una mossa precedente
 *  non lo deve riportare indietro, e la mossa nuova non è ancora partita (spostaSelezione, extras.js). */
const netMossoDaPoco = el => !!el && el._mossoT > 0 && Date.now() - el._mossoT < 3000;

// ---------- Avviso in alto ----------
const netBar = mk('div', '', '<span class="nbDot"></span><span class="nbTxt"></span><button type="button" class="nbX" aria-label="Chiudi">×</button>');
netBar.id = 'netBar'; netBar.hidden = true;
document.body.appendChild(netBar);
netBar.querySelector('.nbX').addEventListener('click', () => { netBar.hidden = true; });
let netBarTimer = 0;
const netBarAct = mk('button', 'nbAct', '');
netBarAct.type = 'button'; netBarAct.hidden = true;
netBar.insertBefore(netBarAct, netBar.querySelector('.nbX'));
netBarAct.addEventListener('click', () => { const f = netBarAct._fn; if (f) f(); });
const netBarAlt = mk('button', 'nbAct', '');                   // una seconda azione (es. «Lavora offline»)
netBarAlt.type = 'button'; netBarAlt.hidden = true;
netBar.insertBefore(netBarAlt, netBar.querySelector('.nbX'));
netBarAlt.addEventListener('click', () => { const f = netBarAlt._fn; if (f) f(); });
/** kind: '' | 'warn' | 'live' (resta) | 'retry' (resta, puntino che pulsa). act: { label, fn } */
function netSay(text, kind = '', act = null, alt = null) {
  netBar.className = kind;
  netBar.querySelector('.nbTxt').textContent = text;
  netBarAct.hidden = !act;
  if (act) { netBarAct.textContent = act.label; netBarAct._fn = act.fn; }
  netBarAlt.hidden = !alt;
  if (alt) { netBarAlt.textContent = alt.label; netBarAlt._fn = alt.fn; }
  netBar.hidden = false;
  clearTimeout(netBarTimer);
  if (kind !== 'live' && kind !== 'retry' && !act) netBarTimer = setTimeout(() => { netBar.hidden = true; }, 5000);
}
// (master) Qualcuno aspetta alla porta («Chiedi a me prima di far entrare»): lo si dice qui sul tavolo, con il
// pulsante per farlo entrare. Chi non si vuole far entrare si rifiuta dal pannello della sessione.
const netAvvisati = new Set();
let netAspettaChi = null;
function netChiAspetta() {
  if (!isMaster()) return;
  const inAttesa = (NET.players || []).filter(p => p.pending && !p.attesaPlugin && p.online !== false && p.token);
  for (const t of [...netAvvisati]) if (!inAttesa.some(p => p.token === t)) netAvvisati.delete(t);
  if (netAspettaChi && !inAttesa.some(p => p.token === netAspettaChi)) { netAspettaChi = null; netSayHide(); }
  const p = inAttesa.find(x => !netAvvisati.has(x.token));
  if (!p) return;
  netAvvisati.add(p.token); netAspettaChi = p.token;
  netEvento(tr('{n} chiede di entrare nella partita.', { n: p.name || tr('Qualcuno') }), 'live',
    { label: tr('Fai entrare'), fn: () => { netSend({ t: 'ammetti', token: p.token }); netAspettaChi = null; netSayHide(); } }, null, { chiave: 'entra' });
}
function netSayHide() { clearTimeout(netBarTimer); netBar.hidden = true; }
/** Un avviso che arriva dalla partita (non la risposta a un proprio tocco): nelle app esce come notifica del telefono
 *  (vedi notifiche.js). La barra in alto resta se ha un pulsante, se opz.soloDietro (la notifica serve solo con
 *  l'app dietro) o se il telefono non ha mostrato niente. */
function netEvento(text, kind = '', act = null, alt = null, opz = {}) {
  const N = window.LibreNotifiche;
  const barraSubito = !N || !N.disponibile() || act || alt || opz.soloDietro;
  if (barraSubito) netSay(text, kind, act, alt);
  if (N) N.manda(tr(text), opz).then(mostrata => { if (!mostrata && !barraSubito) netSay(text, kind, act, alt); });
}

// ---------- Collegamento ----------
// Se la sessione cade mentre l'app è aperta, ci si ricollega da soli e si continua a provare
// finché non torna: non c'è un numero massimo di tentativi. Si smette solo se ti sei
// scollegato tu, oppure se il master ti ha allontanato (quella è una decisione, non un guasto).
NET.manual = false;     // scollegato a mano: non insistere
NET.stopped = false;    // allontanato, bandito, o ricollegato da un'altra finestra
NET.retrying = false;   // la sessione è caduta e ci stiamo ricollegando
NET.hostDown = false;   // (giocatore) il proprio server c'è, ma il tubo verso l'host no
let netTimer = 0;

function netConnect() {
  clearTimeout(netTimer); netTimer = 0;
  if (!NET.port && !NET.relay) return;                      // si gioca da soli (NET.relay: dal sito, vedi gioca-web.js)
  if (NET.ws && NET.ws.readyState <= 1) return;            // ce n'è già uno aperto o in apertura
  let ws;
  try { ws = new WebSocket(NET.relay || 'ws://127.0.0.1:' + NET.port + '/ws'); } catch { return netRetry(); }
  NET.ws = ws;
  ws.onopen = () => netSaluta(ws);
  ws.onmessage = e => {
    if (NET.ws !== ws) return;
    NET.ultimo = Date.now();
    if (e.data === 'pong') { clearTimeout(NET._eco); NET._eco = 0; return; }   // la risposta del relay al «ping» (vedi netControlla)
    if (NET.relay && NET._zOk) { netZCoda(ws, e.data); return; }   // dal sito le righe lunghe arrivano compresse («~…»): si apre una alla volta, in ordine
    let m; try { m = JSON.parse(e.data); } catch { return; }
    netHandle(m);
  };
  ws.onclose = e => netCaduto(ws, e);
  ws.onerror = () => {};
}
// ---------- Righe compresse (dal sito) ----------
// L'host comprime le righe lunghe (mondo, compendio…) per chi lo chiede con «z: 1» nel saluto: «~» + deflate in base64.
// Aprirle è asincrono, quindi tutto passa da una coda sola, così l'ordine dei messaggi resta quello di partenza.
NET._zOk = (() => { try { new DecompressionStream('deflate-raw'); return true; } catch { return false; } })();
async function netZApri(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}
function netZCoda(ws, dati) {
  NET._zc = (NET._zc || Promise.resolve()).then(async () => {
    if (NET.ws !== ws) return;
    let m;
    try { m = JSON.parse(typeof dati === 'string' && dati.charCodeAt(0) === 126 ? await netZApri(dati.slice(1)) : dati); } catch { return; }
    netHandle(m);
  }).catch(e => console.error(e));                     // (un errore in un messaggio non ferma la coda)
}
/** Da che apparecchio si gioca, per il pannello del master: telefono, tablet o computer, e il sistema.
 *  (Se si arriva dal sito o dall'app lo decide il server, che lo sa da sé: qui non serve dirlo.) */
function netDispositivo() {
  const N = window.LIBRE_NATIVO;
  const ua = navigator.userAgent || '';
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  let sistema = N && N.disponibile ? N.piattaforma
    : /Android/.test(ua) ? 'android' : (/iPhone|iPod/.test(ua) || ipad) ? 'ios' : /CrOS/.test(ua) ? 'chromeos'
    : /Windows/.test(ua) ? 'windows' : /Mac OS X|Macintosh/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : '';
  let apparecchio;
  if (N && N.disponibile && N.info && (N.info.telefono || N.info.tablet)) apparecchio = N.info.telefono ? 'telefono' : 'tablet';
  else if (ipad || (/Android/.test(ua) && !/Mobile/.test(ua)) || /Tablet/.test(ua)) apparecchio = 'tablet';
  else if ((navigator.userAgentData && navigator.userAgentData.mobile) || /Mobi|iPhone|iPod|Android/.test(ua)) apparecchio = 'telefono';
  else apparecchio = 'computer';
  return { apparecchio, sistema: sistema || undefined };
}
/** Il saluto: chi sono e da dove riparto. Si rimanda (sullo stesso collegamento) quando, davanti alla porta, si
 *  accettano i plugin che il master chiede per entrare (vedi js/plugins/condivisi.js). */
function netSaluta(ws = NET.ws) {
  if (!ws || ws.readyState !== 1) return;
  // delta: sappiamo ricevere solo i pezzi cambiati; ver e chatDa: dove eravamo rimasti (per rientrare senza ricaricare tutto)
  // NET.account (solo dal sito, vedi gioca-web.js): codice e impronta della password, tenuti solo in memoria
  // plugins: sappiamo ricevere i plugin del master; pluginsOk: quelli a cui abbiamo già dato il consenso
  const C = window.LIBRE && window.LIBRE.condivisi;
  ws.send(JSON.stringify({ t: 'hello', token: netToken(), firma: netFirma(), name: netName(), client: 'LIBRE VTT 2', delta: 1, z: NET.relay && NET._zOk ? 1 : undefined, ver: NET.ver || 0, chatDa: NET.chatUltimo || '', account: NET.account || undefined, invito: NET.parolaInvito || undefined,
    plugins: C ? 1 : undefined, pluginsOk: C ? C.perSaluto() : undefined, dispositivo: netDispositivo() }));
}
/** Il collegamento locale è caduto (o lo diamo per morto noi): ci si ricollega. */
function netCaduto(ws, e) {
  if (NET.ws !== ws) return;                                  // uno vecchio, già sostituito
  NET.ws = null;
  clearTimeout(NET._eco); NET._eco = 0;
  try { ws.close(); } catch {}
  const was = NET.on;
  NET.on = false;
  // dal sito: il relay dice perché ha chiuso (il master non c'è, se n'è andato, stanza piena…). Se gioca-web.js
  // decide che non si deve insistere, si esce dalla partita e si torna alla schermata d'ingresso.
  if (NET.relay && typeof window.libreWebChiuso === 'function' && window.libreWebChiuso(e ? e.code : 0, e ? String(e.reason || '') : '')) {
    NET.stopped = true; NET.retrying = false; NET.hostDown = false;
    clearTimeout(netTimer); netTimer = 0;
    if (window.LIBRE && window.LIBRE.condivisi) window.LIBRE.condivisi.fuori();
    if (was || NET.me) applyRole();
    return;
  }
  if (NET.everOn && !NET.manual && !NET.stopped) NET.retrying = true;
  if (was) applyRole();
  netRetry();
}
// ---------- Accorgersi prima ----------
// Quando la rete torna o l'app torna in primo piano (il telefono tirato fuori dalla tasca) non si aspetta il
// prossimo tentativo: se il collegamento è giù ci si ricollega subito; se sembra su si chiede «ci sei?» e, se in
// 3 secondi nessuno risponde, lo si dà per morto. Il server del giocatore, ricevuto il «ci sei?», controlla a
// sua volta il tubo verso l'host. Lo stesso controllo si fa da soli se da 20 secondi non arriva niente.
NET.ultimo = Date.now();
function netControlla() {
  if (NET.manual || NET.stopped || !(NET.port || NET.relay) || !NET.everOn) return;
  const ws = NET.ws;
  if (!ws || ws.readyState > 1) { NET.tries = 0; netConnect(); return; }
  if (ws.readyState !== 1 || NET._eco) return;
  NET._eco = setTimeout(() => { NET._eco = 0; netCaduto(ws); }, 3000);
  // dal sito (relay): il «ping» lo risponde il relay stesso senza svegliare la stanza, così un tavolo fermo non consuma durata
  // (se il master se ne va, il relay chiude il collegamento di tutti e ci si accorge lo stesso)
  if (NET.relay) { try { ws.send('ping'); } catch {} } else netSend({ t: 'eco' });
}
addEventListener('online', netControlla);
addEventListener('pageshow', netControlla);
document.addEventListener('visibilitychange', () => { if (!document.hidden) netControlla(); });
setInterval(() => { if (NET.on && !document.hidden && Date.now() - NET.ultimo > 20000) netControlla(); }, 5000);
function netRetry() {
  if (NET.manual || NET.stopped) { if (NET.retrying) { NET.retrying = false; applyRole(); } return; }
  NET.tries++;
  // Se non c'è mai stato un server, dopo pochi tentativi si smette: si sta giocando da soli
  // e non ha senso riempire la console di errori. Se invece la sessione è caduta, si insiste
  // senza limite, ogni pochi secondi.
  // dal sito: finché il master non apre la partita si aspetta, senza smettere
  if (NET.relay && !NET.everOn) {
    netSay(tr('Aspetto che il master apra la partita… (tentativo {n})', { n: NET.tries }), 'retry', { label: tr('Smetti'), fn: netDisconnect });
    clearTimeout(netTimer);
    netTimer = setTimeout(netConnect, Math.min(15000, 2000 * NET.tries));
    return;
  }
  if (!NET.everOn && NET.tries > 4) {
    if (netBar.className === 'retry') netSay('Nessun server di gioco su questa porta: stai giocando da solo.', 'warn');
    return;
  }
  const wait = NET.everOn ? Math.min(5000, 500 * NET.tries) : Math.min(8000, 700 * NET.tries);
  if (NET.retrying) {
    netSay(netInAttesa() ? tr('Collegamento perso: mi ricollego da solo… (tentativo {n}, {k} cose in attesa)', { n: NET.tries, k: netInAttesa() })
      : `Collegamento perso: mi ricollego da solo… (tentativo ${NET.tries})`, 'retry',
      { label: 'Smetti', fn: netDisconnect });
  }
  clearTimeout(netTimer);
  netTimer = setTimeout(netConnect, wait);
}
/** Scollegarsi a mano: si esce dalla sessione e non si riprova finché non lo chiedi tu. */
function netDisconnect() {
  NET.manual = true; NET.retrying = false; NET.hostDown = false;
  if (window.LIBRE && window.LIBRE.condivisi) window.LIBRE.condivisi.fuori();
  clearTimeout(netTimer); netTimer = 0;
  const ws = NET.ws;
  if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify({ t: 'leave' })); } catch {} }
  NET.ws = null;
  if (ws) setTimeout(() => { try { ws.close(); } catch {} }, 150);   // il tempo di far partire il saluto
  const was = NET.on;
  NET.on = false;
  if (was || NET.me) applyRole();
  netSay('Ti sei scollegato dalla sessione.', '', { label: 'Ricollegati', fn: netReconnectNow });
  if (typeof netSyncForm === 'function') netSyncForm();
}
/** Ricollegarsi adesso (pulsante): azzera tutto e riparte subito. */
function netReconnectNow() {
  NET.manual = false; NET.stopped = false; NET.tries = 0;
  const ws = NET.ws;
  NET.ws = null;
  if (ws) { try { ws.close(); } catch {} }
  netSay('Mi collego…', 'retry');
  netConnect();
}

// ---------- Messaggi dal server ----------
// L'orologio dell'host: chi ha l'orologio del telefono o del computer avanti o indietro sentirebbe la musica
// nel punto sbagliato (t0 è un'ora dell'host). Ogni messaggio arriva un po' dopo essere partito, quindi la
// stima migliore è la più alta vista da quando si è entrati.
function netOrologio(m, nuovo) {
  if (!m || !Number.isFinite(m.ora)) return;
  const d = m.ora - Date.now();
  NET.orologio = nuovo || !Number.isFinite(NET.orologio) ? d : Math.max(NET.orologio, d);
}

function netHandle(m) {
  netOrologio(m, m.t === 'welcome');
  switch (m.t) {
    case 'beat': netSend({ t: 'pong' }); return;
    case 'eco': clearTimeout(NET._eco); NET._eco = 0; return;   // c'è
    case 'ok': NET.coda = NET.coda.filter(e => e.q !== m.q); netCodaSalva(); return;   // fatto (o rifiutato): esce dalla coda
    case 'leggera':                              // il server ha visto che il collegamento è debole (o di nuovo buono)
      NET.leggera = !!m.on;
      document.body.classList.toggle('net-leggera', NET.leggera);
      netSay(NET.leggera ? 'Collegamento debole: modalità leggera. Chat, dadi e segnalini arrivano subito; immagini e musica dopo.' : 'Il collegamento è tornato buono.', NET.leggera ? 'warn' : '');
      return;
    case 'welcome': {
      if (window.LIBRE && window.LIBRE.condivisi) window.LIBRE.condivisi.dentro();   // davanti alla porta non si sta più
      if (typeof window.libreWebEntrato === 'function') window.libreWebEntrato();   // dal sito: via la schermata d'ingresso
      const back = NET.retrying || NET.hostDown;
      NET.on = true; NET.everOn = true; NET.me = m.you;
      NET.giocatore = m.you.role !== 'master';
      NET.retrying = false; NET.hostDown = false; NET.tries = 0; NET.pending = false;
      NET.offline = !!m.offline;                 // il master non c'è: è la copia salvata, non la partita
      if (NET.offline) NET.hostDown = true;      // i dadi, ecc. si comportano come da scollegati
      try { localStorage.setItem(NET_K_TOKEN, m.you.token); if (m.you.firma) localStorage.setItem(NET_K_FIRMA, m.you.firma); } catch {}
      NET.conferme = Array.isArray(m.sa) && m.sa.includes('ok');   // l'host conferma gli intenti? (dalla 3.7)
      NET.sa = Array.isArray(m.sa) ? m.sa : [];
      try { if (window.DocumentiRete) DocumentiRete.riconnesso(); } catch {}    // i documenti condivisi aperti si rimettono in pari con il server
      netRighelliVia();
      if (typeof netAreeVia === 'function') netAreeVia();
      NET.conferme = Array.isArray(m.sa) && m.sa.includes('ok');
      if (NET.conferme) netCodaRecupera(m.you.token); else { try { sessionStorage.removeItem(NET_CODA_CHIAVE); } catch {} }
      const rimandate = netRimanda();
      if (!NET.conferme) NET.coda = [];
      if (NET.offline) netSay(tr('Il master non c\'è: lavori sulla copia che ho salvato. Quello che fai gli arriva quando torna, e decide lui.'), 'live');
      else if (back && rimandate) netSay(tr('Ricollegato: ho mandato le {n} cose fatte mentre eri scollegato.', { n: rimandate }), 'live');
      else if (back) netSay('Ricollegato: sei di nuovo nella sessione.', 'live');
      else netSay(m.you.role === 'master'
        ? 'Sei collegato come master: la sessione è tua.'
        : 'Sei collegato come giocatore (' + m.you.name + ').', 'live');
      if (back) setTimeout(() => { if (netBar.className === 'live') netSayHide(); }, 4000);
      NET.remoto = !!m.remoto;                   // l'host è altrove (siamo passati dal ponte di questo computer)
      // Master entrato da fuori: la prima volta il mondo vero è quello del server, e lo si prende così com'è.
      // Dopo (rientrando da una caduta) si continua come un master qualsiasi.
      if (m.world && masterRemoto() && !NET.adottato) {
        netAdotta(m.world, m.ver);
        if (m.needName && !window.LIBRE_PROVA) askName('Scegli il nome con cui ti vedranno gli altri.');
        return;
      }
      applyRole();
      if (m.world) netMondoPieno(m.world, m.ver);
      else if (m.riprendi) netRiprendi(m);       // rientrato dopo una caduta: solo quello che ci si è persi
      if (isMaster()) netPushBoard();            // da adesso il server ha il mondo del master
      if (m.needName && !window.LIBRE_PROVA) askName('Scegli il nome con cui ti vedranno gli altri.');
      return;
    }
    case 'account':                              // (dal sito) il master ti ha dato un account, o la password è stata scelta
      if (typeof window.libreWebAccount === 'function') window.libreWebAccount(m);
      return;
    case 'invito': {                             // (giocatore) il master ha cambiato il codice: si passa al nuovo solo se lo dici tu
      const codice = String(m.codice || '');
      if (!/^[a-f0-9]{64}$/.test(codice)) return;
      if (NET.relay && typeof window.libreWebNuovoCodice === 'function') { window.libreWebNuovoCodice(codice); return; }
      netEvento(tr('Il master ha cambiato il codice della campagna. Passo al codice nuovo e mi ricollego?'), 'live',
        { label: tr('Sì, passa al nuovo'), fn: () => { netSend({ t: 'invito.accetta', codice }); netSay(tr('Codice nuovo salvato: mi ricollego…'), 'retry'); } }, null, { chiave: 'codice' });
      return;
    }
    case 'link':                                 // (giocatore) com'è il tubo verso l'host
      if (m.up) return;                          // quando torna su arriva il «welcome»: lì si avvisa
      if ((!NET.everOn && !NET.giocatore) || NET.manual || NET.stopped) return;
      NET.hostDown = true;
      netEvento('Il collegamento con chi conduce si è interrotto: mi ricollego da solo…', 'retry',
        { label: 'Smetti', fn: netDisconnect },
        NET.giocatore && !NET.offline ? { label: tr('Lavora offline'), fn: () => netSend({ t: 'offline.passa' }) } : null,
        { chiave: 'collegamento', soloDietro: true });
      return;
    case 'you': {
      const before = NET.me;
      NET.me = m.you;
      NET.giocatore = m.you.role !== 'master';
      // diventato master su un server dedicato: finora vedeva il mondo da giocatore (solo una parte), quindi
      // prima di comandare prende quello intero, che il server gli manda subito dopo
      if (NET.remoto && m.you.role === 'master' && (!before || before.role !== 'master')) {
        NET.adotta = true; NET.daAdottare = true;
        setTimeout(() => { if (NET.daAdottare) netSend({ t: 'sync' }); }, 5000);
      }
      netRicordaNome(m.you.name);
      applyRole();
      if (before && before.name !== m.you.name) netEvento('Adesso ti chiami «' + m.you.name + '».');
      else if (!window.LIBRE_PROVA) netEvento('I tuoi permessi sono cambiati.', 'warn', null, null, { chiave: 'permessi' });
      if (typeof netSyncForm === 'function') netSyncForm();
      return;
    }
    case 'offline.richieste': if (window.libreOffline) window.libreOffline.richieste(m.lista || []); return;   // (master) i giocatori mandano quello che hanno fatto senza di te
    case 'offline.cfg': return;
    case 'rename': askName(m.reason || 'Il master ti chiede di cambiare nome.'); return;
    case 'notice': netEvento(m.text || '', m.kind || 'warn'); return;
    case 'world':
      if (NET.daAdottare && masterRemoto()) { NET.daAdottare = false; netAdotta(m.world, m.ver); return; }
      netMondoPieno(m.world, m.ver); return;
    case 'delta': netDelta(m); return;
    case 'players':
      NET.players = m.list || [];
      netChiAspetta();
      return;
    case 'plugins.offerta': case 'plugins.pezzo': case 'plugins.no':     // i plugin che il master condivide
      if (window.LIBRE && window.LIBRE.condivisi) window.LIBRE.condivisi.ricevi(m);
      return;
    case 'chat':
      netChat(m.msg);
      if (window.LibreNotifiche) LibreNotifiche.chat(m.msg);
      // dadi 3D: solo un tiro appena arrivato (non la chat ripresa) e solo se chi tira li ha chiesti
      if (m.msg && m.msg.kind === 'roll' && m.msg.d3 && window.Dadi3D) Dadi3D.mostra(m.msg, !!(NET.me && m.msg.byId === NET.me.token));
      return;
    case 'chat.upd': if (m.msg && m.msg.id) updateChat(m.msg); return;
    case 'facce': chatFacceDalServer(m); return;
    case 'chat.del': netFromServer = true; try { deleteChat(m.id); } finally { netFromServer = false; } return;
    case 'ping': {
      const x = m.x * view.s + view.x, y = m.y * view.s + view.y;
      netFromServer = true;
      try { startPing(x, y, { r: m.r, v: m.v, color: m.color, altrui: true }); } finally { netFromServer = false; }
      return;
    }
    case 'plg': if (window.LIBRE && LIBRE.plugNetRicevi) LIBRE.plugNetRicevi(m); return;     // il canale dei plugin (vedi js/plugins/loader.js)
    case 'righello': netRighelloAltrui(m); return;
    case 'area': if (typeof netAreaAltrui === 'function') netAreaAltrui(m); return;
    case 'doc': if (window.DocumentiRete) DocumentiRete.ricevi(m); return;     // documenti condivisi: aggiornamenti e cursori
    case 'notes':
      if (typeof noteDalServer === 'function' && m.notes) noteDalServer(m.notes, m.from === (NET.me && NET.me.id));
      return;
    case 'music':
      if (m.state) NET.musicaServer = JSON.stringify(m.state);
      if (typeof musicApply === 'function' && m.state) musicApply(m.state);
      return;
    case 'sound': if (typeof soundDaRete === 'function') soundDaRete(m); return;
    case 'tune': if (typeof musichetteDaRete === 'function') musichetteDaRete(m); return;
    case 'denied':
      if (m.q) { NET.coda = NET.coda.filter(e => e.q !== m.q); netCodaSalva(); }
      netSay(tr('Non si può:') + ' ' + tr(m.reason || 'il master non te l\'ha permesso.'), 'warn');
      // un movimento rifiutato (un muro, troppo lontano): il segnalino torna indietro piano
      if (m.op === 'token.move' && NET.ultimoMosso && NET.ultimoMosso.isConnected) {
        const el = NET.ultimoMosso; el.classList.add('torna'); setTimeout(() => el.classList.remove('torna'), 600);
      }
      if (NET.world) applyWorld(NET.world);      // rimetti le cose come stanno davvero
      return;
    case 'salto':                                // il segnalino è passato per un passaggio: la vista lo segue
      if (typeof seguiSalto === 'function') seguiSalto(m.x, m.y);
      return;
    case 'percorso':                             // risposta alla prova durante il trascinamento
      if (typeof percorsoRisposta === 'function') percorsoRisposta(m);
      return;
    case 'asset.ok': {
      const res = NET.assetWait.get(m.id);
      if (typeof res === 'function') { NET.assetWait.delete(m.id); res(m.hash || true); }
      if (m.hash) NET.assetKnown.add(m.hash);
      return;
    }
    case 'asset.data': case 'asset.miss':          // (dal sito) i pezzi di un'immagine chiesta al master: vedi gioca-web.js
      if (typeof window.libreWebAsset === 'function') window.libreWebAsset(m);
      return;
    case 'asset.need':
      for (const h of m.hashes || []) NET.assetKnown.delete(h);
      if (typeof NET.onAssetNeed === 'function') NET.onAssetNeed(m.hashes || []);
      return;
    case 'pending':
      NET.pending = true;
      netSay('Sei in sala d\'attesa: il master deve farti entrare.', 'live');
      if (typeof window.libreWebAttesa === 'function') window.libreWebAttesa();
      return;
    case 'session':
      NET.session = m.session || {};
      if (NET.session.paused && !isMaster()) netEvento('Il master ha messo la sessione in pausa.', 'warn', null, null, { chiave: 'pausa' });
      return;
    case 'bye': {
      // Non insistere: è stata una decisione (o ti sei ricollegato da un'altra finestra), non un guasto.
      NET.stopped = true; NET.retrying = false; NET.hostDown = false; NET.offline = false;
      clearTimeout(netTimer);
      if (window.LIBRE && window.LIBRE.condivisi) window.LIBRE.condivisi.fuori();
      const ws = NET.ws;
      NET.ws = null; NET.on = false;
      applyRole();
      try { ws && ws.close(); } catch {}
      netEvento(m.reason || 'Il master ti ha scollegato.', 'warn',
        m.replaced ? { label: 'Usa questa finestra', fn: netReconnectNow } : null, null, { chiave: 'collegamento' });
      return;
    }
  }
}

/** Il master entrato da fuori prende il mondo del server (scene, schede, note, turni, sistema di gioco). Si
 *  aspetta che la mappa e le schede salvate su questo computer siano caricate: arrivando dopo, le coprirebbero. */
async function netAdotta(w, ver) {
  NET.adotta = true;
  try {
    for (let i = 0; i < 150 && !((typeof boardReady === 'undefined' || boardReady) && (typeof sheetsReady === 'undefined' || sheetsReady)); i++) await new Promise(r => setTimeout(r, 100));
    await netMondoPieno(w, ver);
    if (w.turni && typeof turniDaSalvataggio === 'function') turniDaSalvataggio(w.turni);
    if (w.fogColor) settings.fogColor = w.fogColor;
    settings.dadiProvvisori = !!w.dadiProvvisori;
  } catch (e) { console.error('mondo del server', e); }
  finally { NET.adotta = false; }
  NET.adottato = true;
  applyRole();
  netSay('Sei il master: la campagna è quella del server.', 'live');
  if (typeof scheduleBoardSave === 'function') scheduleBoardSave();      // una copia anche qui
}

// ---------- I file (mappe, segnalini) ----------
// Il master carica l'immagine una volta sola; il mondo poi la cita con il suo hash.
// Chi gioca la scarica dal proprio server locale, che se la fa mandare dall'host.
NET.assetHash = new Map();      // indirizzo locale -> hash
NET.assetKnown = new Set();     // hash che il server ha già
NET.assetWait = new Map();      // id del caricamento -> promessa

// Da soli non c'è il server di gioco: le immagini del deposito della campagna le dà il tavolo stesso.
const netAssetUrl = hash => NET.port ? 'http://127.0.0.1:' + NET.port + '/asset/' + hash : 'asset/' + hash;

const toHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
function b64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** Carica il file a pezzi e aspetta la conferma del server. */
function netPutAsset(hash, bytes, mime, name) {
  const id = hash.slice(0, 12) + '-' + Date.now().toString(36);
  const STEP = 48 * 1024;
  const done = new Promise(res => NET.assetWait.set(id, res));
  for (let off = 0; off < bytes.length || off === 0; off += STEP) {
    const part = bytes.subarray(off, off + STEP);
    const last = off + STEP >= bytes.length;
    netSend({ t: 'intent', op: 'asset.put', id, mime, name, data: b64(part), last });
    if (last) break;
  }
  return Promise.race([done, new Promise(r => setTimeout(() => r(null), 60000))]);
}

/** Si assicura che il server abbia quest'immagine, e ne restituisce l'hash. */
async function netEnsureAsset(url, name) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('gs:')) return url.slice(3);
  if (url.startsWith('data:') || url.startsWith('blob:')) return null;   // le prime le gestisce il server
  if (NET.assetHash.has(url)) return NET.assetHash.get(url);
  try {
    // solo indirizzi di questo stesso tavolo (le immagini del tavolo stanno qui): niente richieste verso altri siti
    let u; try { u = new URL(url, location.href); } catch { return null; }
    if (u.origin !== location.origin) return null;
    const r = await fetch(location.origin + u.pathname + u.search);      // l'indirizzo comincia sempre da questo tavolo
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    // un video (sfondo animato) può arrivare a 25 MB, come nel deposito della partita
    const tipo = String(r.headers.get('content-type') || '').toLowerCase(), video = /^video\//.test(tipo);
    if (buf.byteLength > (video ? 25 : 12) * 1024 * 1024) { netSay('«' + (name || (video ? 'video' : 'immagine')) + (video ? '» supera i 25 MB: i giocatori non lo vedranno.' : '» supera i 12 MB: i giocatori non la vedranno.'), 'warn'); return null; }
    const hash = toHex(await crypto.subtle.digest('SHA-256', buf));
    NET.assetHash.set(url, hash);
    if (!NET.assetKnown.has(hash)) {
      const ok = await netPutAsset(hash, new Uint8Array(buf), r.headers.get('content-type') || 'image/webp', name || url.split('/').pop());
      if (ok) NET.assetKnown.add(hash);
    }
    return hash;
  } catch { return null; }
}

/** Prima di mandare il mondo: tutte le immagini citate devono essere già dall'altra parte. */
async function netEnsureWorldAssets(scenes2, sheets2) {
  const jobs = [];
  const mark = (o, name) => {
    if (!o || !o.url || o.gid) return;
    jobs.push(netEnsureAsset(o.url, name).then(h => { if (h) o.gid = h; }));
  };
  for (const sc of scenes2 || []) {
    mark(sc.bg, sc.name);
    if (sc.bg && sc.bg.pezzi && !sc.bg.anim) netPezziMappa(sc.bg.pezzi);
    for (const ph of sc.photos || []) if (!ph.shape) mark(ph, ph.name || 'segnalino');
  }
  for (const sh of sheets2 || []) if (sh.icon) mark(sh.icon, sh.name);
  if (jobs.length) await Promise.all(jobs);
  await netCopieGiocatori(scenes2);
}

// ---------- I pezzi di una mappa enorme (js/mappa/mappa-pezzi.js) ----------
// Non si aspettano (possono essere decine): partono uno alla volta verso il deposito della partita e, ogni tanto
// e alla fine, il mondo si rimanda con i loro hash. Finché un pezzo non c'è, i giocatori vedono l'anteprima.
NET.pezziCoda = []; NET.pezziVa = false;
function netPezziMappa(p) {
  if (!isMaster() || !Array.isArray(p.t)) return;
  for (const t of p.t) {
    if (!t || t.gid) continue;
    const u = resolveUrl({ ...t, gid: undefined }), h = u && NET.assetHash.get(u);
    if (h && NET.assetKnown.has(h)) t.gid = h;
    else if (u && !NET.pezziCoda.includes(u)) NET.pezziCoda.push(u);
  }
  if (!NET.pezziVa && NET.pezziCoda.length) netPezziVai();
}
async function netPezziVai() {
  NET.pezziVa = true;
  let fatti = 0;
  try {
    while (NET.on && NET.pezziCoda.length) {
      const u = NET.pezziCoda.shift();
      if (await netEnsureAsset(u, 'pezzo-mappa')) fatti++;
      if (fatti && fatti % 12 === 0) scheduleBoardSave();
    }
  } finally { NET.pezziVa = false; }
  if (fatti) scheduleBoardSave();
}

// ---------- La copia della mappa per i giocatori ----------
// Una mappa enorme (oltre 4096 px di lato, o più di 3 MB) ai giocatori arriva come copia ridotta in WebP,
// fatta qui una volta sola: si scarica prima e pesa meno su telefoni e computer deboli. Il master tiene
// l'originale (e il server la manda solo se ce l'ha: altrimenti va l'originale, come prima). Le misure
// sulla mappa non cambiano: l'immagine si stira nello stesso rettangolo.
const LATO_GIOCATORI = 4096, BYTE_GIOCATORI = 3 * 1024 * 1024;
NET.copie = new Map();          // hash dell'originale -> promessa della copia
NET.copieOk = new Map();        // hash dell'originale -> hash della copia ('' = non serve)
async function netCopieGiocatori(scenes2) {
  const pubId = settings.publicScene || (cur && cur.id);
  const subito = [];
  for (const sc of scenes2 || []) {
    const bg = sc.bg;
    if (!bg || !bg.gid || bg.anim) continue;
    if (NET.copieOk.has(bg.gid)) { const h = NET.copieOk.get(bg.gid); if (h) bg.gr = h; continue; }
    const p = copiaGiocatori(bg);
    // quella che vedono adesso i giocatori si aspetta (poco: una volta sola), le altre arrivano col prossimo invio
    if (sc.id === pubId) subito.push(Promise.race([p.then(h => { if (h) bg.gr = h; }), new Promise(r => setTimeout(r, 10000))]));
    else p.then(h => { if (h && isMaster()) scheduleBoardSave(); });
  }
  if (subito.length) await Promise.all(subito);
}
function copiaGiocatori(bg) {
  let p = NET.copie.get(bg.gid);
  if (!p) {
    // null: non serve (piccola, SVG, Safari…); undefined: non è riuscita adesso (file non ancora sul server,
    // collegamento giù), e si riprova dopo 30 secondi
    p = faiCopiaGiocatori(bg).catch(() => undefined).then(h => {
      if (h === undefined) setTimeout(() => { NET.copie.delete(bg.gid); if (NET.on && isMaster()) scheduleBoardSave(); }, 30000); else NET.copieOk.set(bg.gid, h || '');
      return h || null;
    });
    NET.copie.set(bg.gid, p);
  }
  return p;
}
async function faiCopiaGiocatori(bg) {
  if (typeof createImageBitmap !== 'function') return null;
  // prima il file del master (stessa origine della pagina), poi il deposito della partita
  const proprio = bg.url && !/^(gs:|blob:)/.test(bg.url) ? resolveUrl({ ...bg, gid: undefined }) : null;
  const url = proprio || resolveUrl(bg);
  if (!url) return null;
  // «no-store»: la mappa già mostrata (con <img>, senza CORS) è nella cache del browser senza il permesso per
  // un'altra porta, e la fetch da lì verrebbe bloccata
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) return undefined;
  const blob = await r.blob();
  // gli SVG restano nitidi a ogni zoom, GIF e video si muovono: si lasciano come sono
  if (!/^image\/(png|jpeg|webp|avif|bmp)$/i.test(blob.type || '')) return null;
  const bmp = await createImageBitmap(blob);
  try {
    const lato = Math.max(bmp.width, bmp.height);
    if (lato <= LATO_GIOCATORI && blob.size <= BYTE_GIOCATORI) return null;
    const k = Math.min(1, LATO_GIOCATORI / lato);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise(res => c.toBlob(res, 'image/webp', 0.85));
    c.width = c.height = 0;
    // Safari non sa fare WebP (dà un PNG): niente copia. E se non pesa almeno un quinto in meno, non serve.
    if (!out || out.type !== 'image/webp' || out.size > blob.size * 0.8) return null;
    const buf = new Uint8Array(await out.arrayBuffer());
    const hash = toHex(await crypto.subtle.digest('SHA-256', buf));
    if (!NET.assetKnown.has(hash)) {
      if (!await netPutAsset(hash, buf, 'image/webp', 'mappa-giocatori.webp')) return undefined;
      NET.assetKnown.add(hash);
    }
    return hash;
  } finally { bmp.close(); }
}

// ---------- Il mondo che arriva dal server: intero o a pezzi (condiviso/versioni.js) ----------
NET.ver = 0;          // la versione del mondo che abbiamo (0: nessuna, o un server che manda sempre tutto)
NET.parti = null;     // il mondo a pezzi, come lo tiene il server
NET.chatUltimo = '';  // l'ultimo messaggio di chat arrivato dal server
/** Il mondo fatto dai pezzi. Scene e schede sono copie: chi le tocca qui non sporca i pezzi. */
function netMondoDaiPezzi() {
  const w = VERSIONI.ricomponi(NET.parti);
  w.scenes = structuredClone(w.scenes); w.sheets = structuredClone(w.sheets);
  return w;
}
function netMondoPieno(w, ver) {
  if (Array.isArray(w.chat) && w.chat.length) NET.chatUltimo = w.chat[w.chat.length - 1].id || NET.chatUltimo;
  if (!ver || typeof VERSIONI === 'undefined') { NET.ver = 0; NET.parti = null; return applyWorld(w); }
  NET.ver = ver;
  NET.parti = VERSIONI.pezzi(w);
  const pronto = netMondoDaiPezzi();
  pronto.chat = w.chat;
  return applyWorld(pronto);
}
function netDelta(m) {
  // non siamo alla versione da cui parte la differenza (un pezzo perso per strada): ci si fa mandare tutto
  if (!NET.parti || m.da !== NET.ver) { netSend({ t: 'sync' }); return; }
  const toccati = VERSIONI.applica(NET.parti, m);
  NET.ver = m.a;
  return applyWorld(netMondoDaiPezzi(), toccati);
}
/** Rientrati con il mondo già giusto: si aggiunge la chat persa e si tolgono i messaggi cancellati nel frattempo. */
function netRiprendi(m) {
  for (const msg of m.chatDopo || []) if (msg && !chat.some(x => x.id === msg.id)) netChat(msg);
  for (const msg of m.chatSvelati || []) if (msg && msg.id) updateChat(msg);
  for (const id of m.chatVia || []) if (chat.some(x => x.id === id)) { netFromServer = true; try { deleteChat(id); } finally { netFromServer = false; } }
}

function normScene(s) {
  return {
    id: s.id, name: s.name || 'Scena', type: s.type === 'cinematic' ? 'cinematic' : 'map',
    bg: s.bg || null, grid: { ...DEFAULT_GRID, ...s.grid }, photos: s.photos || [],
    view: s.view || null, draw: s.draw || null, board: s.board || { ...DEFAULT_RECT },
    fog: s.fog || null, luce: s.luce || null, vista: s.vista || null, vistoParty: s.vistoParty || null, mm: s.mm || undefined,
    ora: s.ora || undefined, luciNotte: s.luciNotte || undefined
  };
}

/** toccati: i campi del mondo cambiati (da una differenza); senza, si ripassa tutto. */
async function applyWorld(w, toccati) {
  const t = k => !toccati || toccati.has(k);
  NET.world = w;
  // le copie per i giocatori che il server ha già (anche da una sessione prima): non si rifanno
  if (isMaster()) for (const s of w.scenes || []) if (s.bg && s.bg.gid && s.bg.gr && !NET.copieOk.has(s.bg.gid)) NET.copieOk.set(s.bg.gid, s.bg.gr);
  NET.applying = true;
  try {
    if (t('sheets') || t('schedeTolte')) mergeSheets(w.sheets, w.schedeTolte);
    if (w.notes && t('notes') && typeof noteDalServer === 'function') noteDalServer(w.notes, false);
    if (w.docs && t('docs') && window.DocumentiRete) DocumentiRete.dalServer(w.docs);
    if (w.sistema && t('sistema') && typeof sistemaDalMaster === 'function') sistemaDalMaster(w.sistema);
    if (w.compendio && t('compendio') && typeof compendioDalMaster === 'function') compendioDalMaster(w.compendio);
    if (Array.isArray(w.chat)) {
      chat = w.chat;
      if (typeof renderChat === 'function') renderChat();
    }
    const pubPrima = settings.publicScene;
    settings.publicScene = w.publicScene || null;
    // la scena mostrata cambiata dal pannello (non da qui): parte la sua musica, come dal 📌
    if (isMaster() && NET.mondoVisto && pubPrima !== settings.publicScene && settings.publicScene && typeof musicaDellaScena === 'function') musicaDellaScena(settings.publicScene, true);
    if (!isMaster()) settings.fogColor = w.fogColor || 'auto';     // il colore della nebbia lo decide chi conduce
    if (!isMaster() && 'follia' in w && !!w.follia !== !!settings.follia) { settings.follia = !!w.follia; if (typeof applicaFollia === 'function') applicaFollia(); }   // anche la follia nelle schede
    if (!isMaster() && t('turni') && typeof turniDaMondo === 'function') turniDaMondo(w.turni);
    // la musica cambiata mentre eri scollegato (o con la linea debole): arriva con il mondo.
    // Anche all'ingresso (pagina ricaricata): si riprende dal punto giusto, calcolato dall'ora di partenza,
    // e non da quello che la pagina si era salvata
    if (!isMaster() && t('music')) {
      const j = JSON.stringify(w.music || null), primo = NET.musicaServer === undefined;
      if (typeof musicApply === 'function') {
        if (w.music && (primo || j !== NET.musicaServer)) musicApply(w.music);
        else if (!w.music && primo && settings.music.playing) musicApply({ playing: false, at: 0, t0: 0 });
      }
      NET.musicaServer = j;
    }

    // la soundboard: il master la tiene da sé (e la manda); gli altri la ricevono e preparano i suoni
    if (t('suoni') && typeof soundDalMondo === 'function') soundDalMondo(w.suoni);

    if (!t('scenes') && !t('active')) { /* le scene non sono cambiate */ }
    else if (isMaster()) {
      // Il mondo del master è il suo: dal server prende solo quello che hanno fatto gli altri.
      mergeIntoCurrent(w);
    } else if (Array.isArray(w.scenes) && w.scenes.length) {
      const keepId = cur && cur.id;
      scenes = w.scenes.map(normScene);
      // La vista (dove guardi e quanto zoom) è di ciascuno: quella salvata dal master non conta.
      // La prima volta che vedi una scena si adatta allo schermo, poi resta dove l'hai portata tu.
      for (const s of scenes) s.view = NET.views[s.id] || null;
      const want = scenes.find(s => s.id === w.active) || scenes.find(s => s.id === keepId) || scenes[0];
      if (cur && want.id === keepId && world.isConnected) aggiornaSulPosto(want);   // stessa scena: si cambia solo quello che è cambiato
      else { cur = null; await showScene(want); }  // scena nuova: si ridisegna da zero
    }
    rememberPhotos();
    if (typeof fogApply === 'function') fogApply();
    if (typeof luceRidisegna === 'function') luceRidisegna();
  } finally {
    NET.applying = false;
    NET.mondoVisto = true;
  }
}

/**
 * Per il giocatore, quando arriva il mondo e la scena è la stessa: si aggiornano solo i segnalini cambiati
 * (posizione, nome, effetti, immagine), si aggiungono quelli nuovi e si tolgono quelli spariti. Così la
 * selezione resta e un trascinamento in corso non si interrompe (prima si ridisegnava tutto).
 */
function aggiornaSulPosto(sc) {
  const prima = cur;
  cur = sc; grid = sc.grid;
  const uguale = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
  if (!uguale(prima.board, sc.board)) setBoard(sc.board);
  if (!uguale(prima.grid, sc.grid)) paintGrid();
  if (!uguale(prima.bg, sc.bg)) {
    const url = resolveUrl(sc.bg);
    setBgBox(url ? { ...sc.bg, url, gid: sc.bg.gid || (String(sc.bg.url).startsWith('gs:') ? sc.bg.url.slice(3) : undefined) } : null);
    if (typeof updatePageColor === 'function') updatePageColor();
  }
  if (!uguale(prima.draw, sc.draw) && typeof drawLoad === 'function') drawLoad(sc.draw);
  const tutti = [...world.querySelectorAll('.photo')].filter(e => e.dataset.pid);
  const qui = new Map(tutti.filter(e => e.dataset.pid !== 'pending').map(e => [e.dataset.pid, e]));
  const vecchi = new Map((prima.photos || []).map(p => [p.id, p]));
  const visti = new Set();
  for (const p of sc.photos.slice().sort((a, b) => a.z - b.z)) {
    if (!p.id) continue;
    visti.add(p.id);
    let el = qui.get(p.id);
    const v = vecchi.get(p.id);
    // un disegno cambiato, un'immagine diversa o un altro livello: si rifà quel segnalino solo
    if (el && (p.shape ? !uguale(el._shape, p.shape) : (v && (v.url !== p.url || v.gid !== p.gid))) || (el && (el.dataset.layer || 'tokens') !== (p.layer || 'tokens'))) {
      const eraSel = selection.includes(el);
      el.remove(); el = null;
      const nuovo = creaDaDati(p);
      if (nuovo && eraSel) setSelection(selection.filter(x => x.isConnected).concat(nuovo));
      continue;
    }
    if (!el) { creaDaDati(p); continue; }
    // lo sta spostando chi guarda, o lo ha appena spostato e il server non ha ancora risposto: si lascia stare
    const muove = (el === activeEl && mode) || netMossaInAttesa(p.id) || netMossoDaPoco(el);
    if (!muove) {
      // spostato da un altro (stessa misura, altro posto): scivola fin lì, se lo si vuole
      if (typeof scivola === 'function' && el.style.width === p.w + 'px' && el.style.height === p.h + 'px' && (el.style.left !== p.l + 'px' || el.style.top !== p.t + 'px')) scivola(el);
      Object.assign(el.style, { left: p.l + 'px', top: p.t + 'px', width: p.w + 'px', height: p.h + 'px' });
    }
    if (p.z && el.dataset.layer !== 'map') el.style.zIndex = p.z;
    if (!p.shape) {
      // la rotazione appena data qui e non ancora confermata dal server non torna indietro
      const rot = muove ? el.dataset.rot : null;
      datiSuSegnalino(el, p);
      if (muove && String(rot || '') !== String(el.dataset.rot || '')) ruotaSegnalino(el, +rot || 0);
    }
  }
  let tolti = false;
  for (const el of tutti) if (!visti.has(el.dataset.pid) && el !== activeEl) {
    const id = el.dataset.pid;
    // uno appena creato qui, che il server non aveva ancora confermato: al suo posto c'è quello vero
    if (id === 'pending' && selection.includes(el)) {
      const nuovo = [...world.querySelectorAll('.photo')].find(x => x.dataset.pid && !vecchi.has(x.dataset.pid) && x.dataset.owner === (NET.me && NET.me.token));
      if (nuovo) setSelection(selection.filter(x => x !== el).concat(nuovo));
    }
    el.remove(); tolti = true;
  }
  if (tolti) setSelection(selection.filter(x => x.isConnected));
  zTop = Math.max(zTop, ...sc.photos.map(p => +p.z || 0));
  if (typeof updateTokenBars === 'function') updateTokenBars();
  if (typeof hudDisegna === 'function') hudDisegna();
}

/** Le schede: si aggiornano quelle che ci sono, si aggiungono quelle nuove. Il master toglie quelle che un
 *  giocatore ha cancellato (il server le elenca in «schedeTolte»), altrimenti al salvataggio dopo le rimanderebbe. */
function mergeSheets(list, tolte) {
  if (!Array.isArray(list)) return;
  if (!isMaster()) { sheets = list; if (typeof renderSheetList === 'function') renderSheetList(); return; }
  let touched = false;
  if (Array.isArray(tolte) && tolte.length) {
    const via = new Set(tolte.filter(id => !list.some(s => s.id === id)));
    for (const s of sheets.filter(x => via.has(x.id))) {
      if (typeof wins !== 'undefined' && wins.get(s.id)) closeWin(wins.get(s.id));
      world.querySelectorAll('.photo').forEach(p => { if (p.dataset.sheet === s.id) delete p.dataset.sheet; });
      touched = true;
    }
    if (touched) sheets = sheets.filter(x => !via.has(x.id));
  }
  const have = new Map(sheets.map(s => [s.id, s]));
  for (const s of list) {
    const old = have.get(s.id);
    if (!old) { sheets.push(s); touched = true; continue; }
    if (JSON.stringify(old.f) !== JSON.stringify(s.f) || old.name !== s.name || (old.scena || '') !== (s.scena || '')) {
      old.f = s.f; old.name = s.name; old.owner = s.owner; touched = true;
      if (s.scena) old.scena = s.scena; else delete old.scena;      // di tutte le scene o di una (schede-scena.js)
    }
    // l'icona cambiata da un giocatore (solo quelle già nel deposito della partita: le altre sono del master)
    if (s.icon && String(s.icon.url || '').startsWith('gs:') && JSON.stringify(old.icon || null) !== JSON.stringify(s.icon)) {
      old.icon = s.icon; touched = true;
      if (typeof wins !== 'undefined' && wins.get(old.id)) refreshWinIcon(wins.get(old.id));
    }
  }
  if (touched && typeof renderSheetList === 'function') renderSheetList();
}

/** Per il master: dalla scena del server prende i segnalini aggiunti, tolti o spostati dagli altri. */
function mergeIntoCurrent(w) {
  if (!cur) return;
  const sc = (w.scenes || []).find(s => s.id === cur.id);
  if (!sc) return;
  const byId = new Map((sc.photos || []).map(p => [p.id, p]));
  const here = new Set();
  for (const el of [...world.querySelectorAll('.photo')]) {
    const id = el.dataset.pid;
    if (!id || id === 'pending') continue;
    const p = byId.get(id);
    if (!p) { if (NET.photosById.has(id)) el.remove(); continue; }   // tolto da qualcun altro
    here.add(id);
    if (el === activeEl || mode || netMossoDaPoco(el)) continue;     // il master lo sta muovendo adesso
    if (Math.abs(num(el, 'left') - p.l) > 0.5) el.style.left = p.l + 'px';
    if (Math.abs(num(el, 'top') - p.t) > 0.5) el.style.top = p.t + 'px';
    if (!p.shape && (+p.rot || 0) !== (+el.dataset.rot || 0)) ruotaSegnalino(el, p.rot);   // girato da un giocatore
    // la torcia accesa o spenta da un giocatore (solo se è cambiata là: quella appena data qui resta)
    if (!p.shape && NET.photosById.has(id) && typeof luceDalServer === 'function') {
      const era = NET.photosById.get(id).luce, ora = JSON.stringify(p.luce || null);
      if (era !== ora) luceDalServer(el, p.luce);
    }
    // l'immagine cambiata da un giocatore (la sua icona nuova): la prende anche il master
    const prima = NET.photosById.get(id), img = el.querySelector('img');
    if (img && prima && prima.url !== p.url && String(p.url || '').startsWith('gs:')) {
      const u = resolveUrl(p); if (u) { img.src = u; el.dataset.gid = p.url.slice(3); }
    }
  }
  for (const [id, p] of byId) {
    if (here.has(id)) continue;
    if ([...world.querySelectorAll('.photo')].some(e => e.dataset.pid === id)) continue;
    const url = resolveUrl(p);
    const el = p.shape ? createShape(p.shape, p.w, p.h, p.l, p.t, p.layer, true)
      : url ? createPhoto(url, p.w, p.h, p.l, p.t, p.aid, true, p.layer) : null;
    if (!el) continue;
    el.dataset.pid = id;
    for (const k of ['sheet', 'name', 'round', 'ring']) if (p[k]) el.dataset[k] = p[k];
    if (+p.rot && !p.shape) el.dataset.rot = String(+p.rot);
    if (typeof applyLook === 'function') applyLook(el);
    if (typeof fxDaDati === 'function') fxDaDati(el, p);
  }
  // la nebbia del server, se non ne abbiamo qui una più recente (preparata da soli: sta per partire con il mondo)
  if (sc.fog !== undefined && !(cur.fog && sc.fog && (+cur.fog.t || 0) > (+sc.fog.t || 0))) cur.fog = sc.fog;
  // le porte aperte o chiuse dai giocatori
  if (sc.luce && Array.isArray(sc.luce.muri) && cur.luce && Array.isArray(cur.luce.muri)) {
    const porte = new Map(sc.luce.muri.filter(m => m.porta).map(m => [m.id, !!m.aperta]));
    for (const m of cur.luce.muri) if (m.porta && porte.has(m.id)) m.aperta = porte.get(m.id);
  }
  if (typeof updateTokenBars === 'function') updateTokenBars();
}

function rememberPhotos() {
  NET.photosById = new Map();
  const sc = NET.world && (NET.world.scenes || []).find(s => s.id === (cur && cur.id));
  for (const p of (sc && sc.photos) || []) NET.photosById.set(p.id, { l: p.l, t: p.t, w: p.w, h: p.h, rot: +p.rot || 0, url: p.url, luce: JSON.stringify(p.luce || null) });
}

// ---------- Quello che manda il browser ----------
// Il master manda tutto il mondo; il giocatore manda solo quello che ha cambiato.
async function netPushBoard() {
  if (!NET.on || !isMaster() || NET.applying || NET.pushing || !cur) return;   // !cur: il tavolo si sta ancora aprendo
  NET.pushing = true;
  try {
    const b = boardState();
    await netEnsureWorldAssets(b.scenes, sheets);
    // l'hash torna anche sugli oggetti vivi, così non si ricarica la stessa immagine ogni volta
    for (const sc of b.scenes) {
      const live = scenes.find(x => x.id === sc.id);
      if (live && sc.bg && sc.bg.gid) { live.bg = live.bg || {}; live.bg.gid = sc.bg.gid; if (cur && cur.id === sc.id) bgBox.dataset.gid = sc.bg.gid; }
      for (const ph of sc.photos || []) if (ph.gid) {
        const el = [...world.querySelectorAll('.photo')].find(e => e.dataset.pid === ph.id);
        if (el) el.dataset.gid = ph.gid;
      }
    }
    // il master entrato da fuori non ha qui il compendio della campagna (sta sul server): quello resta com'è
    const compendio = !masterRemoto() && typeof COMPENDIO !== 'undefined' && COMPENDIO.perRete ? await COMPENDIO.perRete().catch(() => null) : null;
    const sistema = masterRemoto() && NET.world && NET.world.sistema ? null : typeof SISTEMA !== 'undefined' && SISTEMA.perRete ? SISTEMA.perRete() : null;
    intent('board', { board: { compendio, active: b.active, publicScene: settings.publicScene, fogColor: settings.fogColor, dadiProvvisori: !!settings.dadiProvvisori, follia: !!settings.follia, unita: settings.unit, turni: settings.turni || null, scenes: b.scenes, sheets, sistema } });
  } finally { NET.pushing = false; }
}

function netPushPlayerChanges() {
  if (!netAs() || isMaster() || NET.applying || !cur) return;
  const seen = new Set();
  for (const el of world.querySelectorAll('.photo')) {
    const id = el.dataset.pid;
    const box = { l: num(el, 'left'), t: num(el, 'top'), w: num(el, 'width'), h: num(el, 'height'), rot: +el.dataset.rot || 0 };
    if (id && NET.photosById.has(id)) {
      seen.add(id);
      const was = NET.photosById.get(id);
      if (Math.abs(was.l - box.l) > 0.5 || Math.abs(was.t - box.t) > 0.5 || Math.abs(was.w - box.w) > 0.5 || (+was.rot || 0) !== box.rot) {
        intent('token.move', { scene: cur.id, id, pos: box });
        NET.ultimoMosso = el;
        Object.assign(was, box);
      }
    } else if (!id) {
      const img = el.querySelector('img');
      intent('token.add', { scene: cur.id, token: {
        url: img ? rifImmagine(img.getAttribute('src'), el.dataset.gid) : undefined, shape: el._shape,
        layer: 'tokens', ...box, sheet: el.dataset.sheet, name: el.dataset.name,
        round: el.dataset.round, ring: el.dataset.ring
      } });
      el.dataset.pid = 'pending';                 // non rimandarlo finché il server non risponde
    }
  }
  for (const id of NET.photosById.keys()) if (!seen.has(id)) intent('token.del', { scene: cur.id, id });
}

// ---------- Aggancio alle funzioni che c'erano già ----------
// Ogni volta che la vista cambia (tasto destro, rotella, pulsanti di zoom) ce la teniamo per noi.
var applyView = (prev => function () {
  prev();
  if (!NET.on || !cur || isMaster()) return;
  NET.views[cur.id] = { x: view.x, y: view.y, s: view.s };
  clearTimeout(NET._viewT);
  NET._viewT = setTimeout(() => { try { localStorage.setItem('uffa-views', JSON.stringify(NET.views)); } catch {} }, 400);
})(applyView);

// Salvataggio della mappa: per il master è anche l'invio al server.
var scheduleBoardSave = (prev => function () {
  prev();
  if (!netAs() || NET.applying) return;                    // anche scollegati per un momento: va in coda
  clearTimeout(NET._pushT);
  NET._pushT = setTimeout(() => { isMaster() ? netPushBoard() : netPushPlayerChanges(); }, 160);
})(scheduleBoardSave);

// Chat e tiri: quando c'è il server, li scrive lui.
var addChat = (prev => function (m) {
  if (netAs() && !netFromServer && (m.kind === 'text' || m.kind === 'rule')) {
    const op = m.kind === 'text' ? 'chat' : 'rule';
    const x = m.kind === 'text' ? (m.to ? { text: m.text, to: m.to } : { text: m.text }) : (m.soloMaster ? { title: m.title, text: m.text, soloMaster: true } : { title: m.title, text: m.text });
    Object.assign(x, chatComeInvio());                 // «Parla come»: la scheda (e la sua faccia)
    const via = NET.on && !NET.hostDown;
    intent(op, x);
    if (via) return;
    // scollegati: il messaggio aspetta in coda; intanto lo si vede, in grigio, finché non torna dal server
    const id = 'attesa-' + NET.n;
    prev({ ...m, id, ...chatIoAttesa(), inAttesa: true });
    chatLog.querySelectorAll('.msg').forEach(el => { if (el.dataset.id === id) el.classList.add('inAttesa'); });
    return;
  }
  if (NET.on && !netFromServer && m.kind === 'roll') return;   // i tiri passano da rollExpr / rollDice
  return prev(m);
})(addChat);
function netChat(msg) {
  if (msg && msg.id) NET.chatUltimo = msg.id;
  // il proprio tiro provvisorio è arrivato al server: via la copia grigia
  if (msg && msg.provvisorio && NET.me && msg.byId === NET.me.token) {
    const grigio = chat.find(x => x.inAttesa && x.provvisorio && x.label === msg.label && x.total === msg.total);
    if (grigio) { netFromServer = true; try { deleteChat(grigio.id); } finally { netFromServer = false; } }
  }
  // il proprio messaggio scritto da scollegati è arrivato davvero: via la copia grigia
  if (msg && NET.me && msg.byId === NET.me.token && (msg.kind === 'text' || msg.kind === 'rule')) {
    const grigio = chat.find(x => x.inAttesa && x.text === msg.text && x.kind === msg.kind);
    if (grigio) { netFromServer = true; try { deleteChat(grigio.id); } finally { netFromServer = false; } }
  }
  netFromServer = true;
  try { addChat(msg); } finally { netFromServer = false; }
  // il proprio tiro, tornato dal server: il risultato anche sotto ai dadi
  if (msg && msg.kind === 'roll' && !msg.hidden && NET.me && msg.byId === NET.me.token) diceShowLast(msg);
  // il proprio tiro segreto: il risultato lo vede solo il master
  else if (msg && msg.kind === 'roll' && msg.hidden && msg.cieco && NET.me && msg.byId === NET.me.token && typeof diceLast !== 'undefined') {
    IC.rich(diceLast, tr('⟦locked⟧ Tiro segreto: il risultato lo vede solo il master.')); if (typeof fitDice === 'function') fitDice();
  }
}

// In rete i dadi li tira il server: qui si manda solo l'espressione (già con vantaggio o
// svantaggio) e se è segreto. Il server la controlla da capo e decide chi vede il risultato.
var rollExpr = (prev => function (expr, label) {
  if (NET.retrying || NET.hostDown) {
    // scollegati: se il master lo permette si tira qui, «in provvisorio»; il tiro parte al ritorno, segnato come non verificato
    if (NET.world && NET.world.dadiProvvisori && can('roll')) return netTiroProvvisorio(expr, label);
    if (NET.offline) { netSay(tr('Il master non c\'è e non ha ammesso i dadi senza di lui.'), 'warn'); return true; }
    netSay('Sei scollegato: il tiro partirà quando torna il collegamento. Riprova tra un attimo.', 'warn'); return true;
  }
  if (!NET.on) return prev(expr, label);
  if (!can('roll')) { netSay('Non puoi tirare i dadi.', 'warn'); return true; }
  const d = diceApply(expr);
  if (!parseExpr(d.expr)) return false;                     // si vede subito se è scritto male
  intent('roll', { expr: d.expr, label: label || String(expr).replace(/\s+/g, ''), secret: d.secret, cieco: d.cieco, d3: d.d3, doppio: !!window.tiroDoppio, crit: window.tiroCritico || undefined, rif: window.tiroRif || undefined, ...chatComeInvio(window.tiroRif && window.tiroRif.sh) });
  diceLast.textContent = 'Tiro mandato al server…';
  return true;
})(rollExpr);

/** Un tiro fatto da scollegati: i dadi li tira questo dispositivo; si vede subito (in grigio) e parte al ritorno.
 *  Il server controlla che i dadi tornino con la formula e lo mette in chat con «⚠ non verificato». */
function netTiroProvvisorio(expr, label) {
  const d = diceApply(expr);
  // un tiro segreto da scollegati non si può: i dadi li tirerebbe (e li vedrebbe) questo dispositivo
  if (d.cieco) { netSay('Sei scollegato: un tiro segreto si può fare solo quando torna il collegamento.', 'warn'); return true; }
  const r = parseExpr(d.expr);
  if (!r) return false;
  const lab = label || String(expr).replace(/\s+/g, '');
  intent('roll.prov', { expr: d.expr, label: lab, dadi: r.rolls.map(Math.abs), secret: d.secret, quando: Date.now(), ...chatComeInvio() });
  const id = 'attesa-' + NET.n;
  netFromServer = true;
  try { addChat({ kind: 'roll', label: lab, ...r, secret: d.secret || undefined, provvisorio: true, inAttesa: true, id, ...chatIoAttesa() }); } finally { netFromServer = false; }
  chatLog.querySelectorAll('.msg').forEach(el => { if (el.dataset.id === id) el.classList.add('inAttesa'); });
  if (typeof diceLast !== 'undefined') diceLast.textContent = tr('Tiro provvisorio: {n} (parte quando torna il collegamento)', { n: r.total });
  return true;
}

// ---------- Righello: chi misura lo vedono tutti, con il nome sopra ----------
// Si manda al più ogni 80 ms (punti nel mondo, non sullo schermo: ognuno lo vede alla sua vista) e quando
// sparisce. Un host di prima della 3.8.2 non lo conosce: non gli si manda niente.
let righelloUltimo = 0, righelloTimer = 0, righelloMandato = false;
function netRighello(r, fine) {
  clearTimeout(righelloTimer);
  if (!NET.on || !(NET.sa || []).includes('righello')) return;
  if (fine || !r) { if (righelloMandato) { righelloMandato = false; intent('righello', { fine: true }); } return; }
  const manda = () => {
    if (!ruler) return;
    righelloUltimo = Date.now(); righelloMandato = true;
    const p = q => [Math.round(q.x), Math.round(q.y)];
    intent('righello', { scene: cur && cur.id, pts: ruler.pts.map(p), b: p(ruler.b) });
  };
  const attesa = 80 - (Date.now() - righelloUltimo);
  if (attesa <= 0) manda(); else righelloTimer = setTimeout(manda, attesa);
}
const righelliAltrui = new Map();      // chi sta misurando -> { by, scene, pts, b, timer }
const righelliSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
righelliSvg.id = 'righelliSvg'; document.body.appendChild(righelliSvg);
function netRighelloAltrui(m) {
  const k = String(m.id), prima = righelliAltrui.get(k);
  if (prima) clearTimeout(prima.timer);
  if (m.fine || !Array.isArray(m.pts) || !Array.isArray(m.b)) righelliAltrui.delete(k);
  else {
    const r = { by: String(m.by || '?'), scene: m.scene || null, pts: m.pts.map(([x, y]) => ({ x: +x || 0, y: +y || 0 })), b: { x: +m.b[0] || 0, y: +m.b[1] || 0 } };
    r.timer = setTimeout(() => { righelliAltrui.delete(k); disegnaRighelliAltrui(); }, 8000);   // se non arriva la fine
    righelliAltrui.set(k, r);
  }
  disegnaRighelliAltrui();
}
function disegnaRighelliAltrui() {
  let svg = '';
  for (const r of righelliAltrui.values()) {
    if (r.scene && cur && r.scene !== cur.id) continue;      // misura su un'altra scena
    svg += rulerSvgDi([...r.pts, r.b], r.by);
  }
  righelliSvg.innerHTML = svg;
}
function netRighelliVia() { for (const r of righelliAltrui.values()) clearTimeout(r.timer); righelliAltrui.clear(); disegnaRighelliAltrui(); }
// seguono la mappa quando si sposta o si ingrandisce la vista
var applyView = (prev => function () { const r = prev.apply(this, arguments); if (righelliAltrui.size) disegnaRighelliAltrui(); return r; })(applyView);

// Ping: lo vedono tutti.
var startPing = (prev => function (x, y, o) {
  if (NET.on) {
    if (!can('ping')) { netSay('Non puoi fare ping.', 'warn'); return; }
    if (!netFromServer) intent('ping', { x: (x - view.x) / view.s, y: (y - view.y) / view.s, color: settings.ping.color, ...pingMondo() });
  }
  return prev(x, y, o);
})(startPing);

// Musica: la sceglie chi ne ha il permesso.
if (typeof musicSet === 'function') {
  var musicSet = (prev => function (patch) {
    if (NET.on && !can('controlMusic')) { netSay('La musica la sceglie chi conduce.', 'warn'); return; }
    prev(patch);
    if (NET.on) intent('music', { state: { ...settings.music } });
  })(musicSet);
}

// Schede: quando c'è il server è lui a tenerle. Si manda quella che si sta scrivendo.
addEventListener('input', e => {
  if (!netAs() || isMaster() || NET.applying) return;
  const w = e.target.closest && e.target.closest('.sheetWin');
  if (!w || !w._sheet) return;
  const s = w._sheet;
  // la finestra può tenere la copia di quando la scheda è nata: i permessi si guardano anche su quella del server
  const srv = sheets.find(x => x.id === s.id);
  const mia = o => o && (o._access === 'rw' || (NET.me && o.owner === NET.me.token) || o._mia);
  if (!(mia(s) || mia(srv))) return;
  clearTimeout(NET._shT);
  NET._shT = setTimeout(() => intent('sheet.save', { id: s.id, name: s.name, f: s.f, icon: s.icon }), 400);
}, true);

// ---------- Che cosa può toccare chi non conduce ----------
function applyRole() {
  const b = document.body;
  const on = netAs();                       // collegato, o solo momentaneamente caduto
  b.classList.toggle('net-on', on);
  b.classList.toggle('net-player', on && !isMaster());
  b.classList.toggle('net-retry', !NET.on && on);
  for (const p of ['seeHiddenLayer', 'seeAllScenes', 'editScene', 'uploadAssets', 'draw', 'revealFog', 'controlMusic', 'playSounds', 'createMusic', 'createTokens', 'ping', 'roll', 'chat']) {
    b.classList.toggle('no-' + p, on && !can(p));
  }
  // se il livello nascosto è vietato e ci sei dentro, torna ai segnalini
  if (on && !can('seeHiddenLayer') && layer === 'hidden') setLayer('tokens');
  if (on && !can('editScene') && layer === 'map') setLayer('tokens');
  if (typeof musicRefresh === 'function') musicRefresh();
  if (typeof fogApply === 'function') fogApply();
}

// Blocca i tasti che non deve poter usare chi non ha il permesso.
addEventListener('pointerdown', e => {
  if (!netAs() || isMaster()) return;
  if (!can('editScene') && e.target.closest('#sceneBtn, #sceneMenu, #sceneNew, [data-layer="map"]')) {
    e.stopPropagation(); e.preventDefault(); netSay('La scena la cambia chi conduce.', 'warn');
  }
  if (!can('seeHiddenLayer') && e.target.closest('[data-layer="hidden"]')) {
    e.stopPropagation(); e.preventDefault(); netSay('Il livello nascosto non è per te.', 'warn');
  }
  if (!can('uploadAssets') && e.target.closest('label[for="upload"], #newFolder')) {
    e.stopPropagation(); e.preventDefault();
    netSay('Puoi usare le foto del tuo computer solo per creare un segnalino (strumento Segnalini → Immagine).', 'warn');
  }
}, true);
addEventListener('click', e => {
  if (!netAs() || isMaster() || can('uploadAssets')) return;
  if (e.target.closest('label[for="upload"], #newFolder')) { e.stopPropagation(); e.preventDefault(); }
}, true);

// Un giocatore non può muovere i segnalini che non sono suoi: glielo si dice subito,
// ma la parola definitiva resta del server.
function netCanMove(el) {
  if (!netAs() || isMaster()) return true;
  if (can('moveAnyToken')) return true;
  if (!can('moveOwnTokens')) return false;
  const id = el.dataset.pid;
  const sc = NET.world && (NET.world.scenes || []).find(s => s.id === (cur && cur.id));
  const p = sc && (sc.photos || []).find(x => x.id === id);
  if (!p) return true;                            // appena creato da lui
  if (p.owner && p.owner === NET.me.token) return true;
  const sh = p.sheet && sheets.find(s => s.id === p.sheet);
  return !!(sh && (sh.owner === NET.me.token || sh._access === 'rw'));
}
// Per un giocatore i segnalini degli altri sono come quelli del livello Mappa: non si selezionano.
// Un clic passa sotto, al primo segnalino suo (se c'è), altrimenti vale come un clic sulla mappa
// (sposta la vista, ping). Il master sceglie sempre quello in cima.
const netSelezionabile = p => (p.dataset.layer || 'tokens') === 'tokens' && netCanMove(p);
fotoDelClic = function (e) {                                                   // eslint-disable-line no-global-assign
  const sopra = e.target.closest('.photo');
  if (!sopra || !netAs() || isMaster()) return sopra;
  if (netCanMove(sopra)) return sopra;
  return document.elementsFromPoint(e.clientX, e.clientY)
    .map(x => x.closest && x.closest('.photo')).filter(Boolean)
    .find(netSelezionabile) || null;
};
// anche il riquadro di selezione prende solo i suoi
if (typeof setSelection === 'function') {
  const primaSel = setSelection;
  setSelection = function (list) { return primaSel.call(this, netAs() && !isMaster() ? (list || []).filter(p => p && netCanMove(p)) : list); };   // eslint-disable-line no-global-assign
}
// e il puntatore non cambia sopra quelli degli altri
function netSegnaAltrui() {
  const gioc = netAs() && !isMaster();
  for (const p of world.querySelectorAll('.photo')) p.classList.toggle('altrui', gioc && !netCanMove(p));
}
new MutationObserver(() => { clearTimeout(netSegnaAltrui.t); netSegnaAltrui.t = setTimeout(netSegnaAltrui, 120); }).observe(world, { childList: true, attributes: true, attributeFilter: ['data-owner', 'data-sheet'] });

// ---------- Nome con cui ti presenti ----------
document.body.insertAdjacentHTML('beforeend', `
<dialog id="nameDialog">
  <form method="dialog" id="nameForm">
    <h3>Come ti chiami in questa campagna?</h3>
    <p class="note" id="nameWhy">Il nome compare in chat e serve al master per darti le schede.</p>
    <label class="field">Nome <input id="nameInput" type="text" maxlength="40" autocomplete="off" placeholder="Es. Pino"></label>
    <div class="dialogBtns"><button type="submit" class="btn">Va bene</button></div>
  </form>
</dialog>`);

function askName(why) {
  const dlg = $('nameDialog'), inp = $('nameInput');
  $('nameWhy').textContent = why || 'Il nome compare in chat e serve al master per darti le schede.';
  inp.value = (NET.me && NET.me.name) || netName() || '';
  if (!dlg.open) dlg.showModal();
  setTimeout(() => inp.select(), 0);
}
$('nameForm').addEventListener('submit', e => {
  e.preventDefault();
  const n = $('nameInput').value.trim().slice(0, 40);
  if (n.length < 2) { $('nameWhy').textContent = 'Serve almeno di due lettere.'; return; }
  netRicordaNome(n);
  netSend({ t: 'name', name: n });
  $('nameDialog').close();
});
const netAskName = () => askName();

// ---------- Le schede: quando nascono e quando spariscono il server lo deve sapere ----------
function onSheetCreated(s) {
  if (!NET.on || NET.applying) return;
  if (isMaster()) { netPushBoard(); return; }
  s._mia = true;                                  // l'ha creata questo giocatore: può scriverci subito
  intent('sheet.add', { sheet: { id: s.id, name: s.name, tpl: s.tpl, icon: s.icon, f: s.f } });
}
// L'icona di una scheda cambiata dal menu: senza questo restava solo su questo computer,
// e chi trascinava la scheda sulla mappa (o ricaricava) vedeva ancora quella di prima.
async function onSheetIcon(s) {
  if (!NET.on || NET.applying) return;
  if (isMaster()) { netPushBoard(); return; }
  // un giocatore: un'immagine del suo computer va prima nel deposito della partita (piccola: 256 px, WebP),
  // così la vedono tutti; poi la scheda (e i suoi segnalini) la usano con «gs:<hash>»
  let u = s.icon && (s.icon.gid ? 'gs:' + s.icon.gid : String(s.icon.url || ''));
  if (u && !/^(gs:|data:image\/)/.test(u)) {
    const hash = await netCaricaIcona(u, s.name);
    if (!hash) { netSay('Non sono riuscito a mandare l\'immagine: gli altri vedranno l\'icona di prima.', 'warn'); return; }
    s.icon = { url: 'gs:' + hash, gid: hash }; u = s.icon.url;
  }
  intent('sheet.save', { id: s.id, name: s.name, f: s.f, icon: u ? { url: u, gid: s.icon.gid } : null });
}
/** Un'immagine (indirizzo o file) → al massimo 256 px, WebP → nel deposito della partita. Restituisce l'hash. */
async function netCaricaIcona(sorgente, nome) {
  if (!can('uploadTokenImage') && !can('uploadAssets')) return null;
  try {
    const blob = sorgente instanceof Blob ? sorgente : await (await fetch(sorgente)).blob();
    const bmp = await immagineDisegnabile(blob);      // anche un SVG (un segnalino generato) diventa WebP
    const k = Math.min(1, 256 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp.img, 0, 0, c.width, c.height); bmp.close();
    const out = await new Promise(r => c.toBlob(r, 'image/webp', 0.86));
    if (!out) return null;
    const mime = out.type === 'image/png' ? 'image/png' : 'image/webp';     // Safari non sa fare WebP e dà un PNG
    const buf = new Uint8Array(await out.arrayBuffer());
    const hash = toHex(await crypto.subtle.digest('SHA-256', buf));
    if (!NET.assetKnown.has(hash) && !await netPutAsset(hash, buf, mime, (nome || 'segnalino') + (mime === 'image/png' ? '.png' : '.webp'))) return null;
    NET.assetKnown.add(hash);
    return hash;
  } catch (e) { console.warn('icona', e); return null; }
}
/** «Cambia icona…» di una scheda. Un giocatore senza il permesso degli assets sceglie una foto dal suo computer. */
function scegliIconaScheda(s) {
  if (!s) return;
  if (!NET.on || isMaster() || can('uploadAssets')) { pickAsset(a => setSheetIcon(s, a)); return; }
  if (!can('uploadTokenImage')) { netSay('Il master non ti ha dato il permesso di usare una tua immagine.', 'warn'); return; }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    netSay('Mando la tua immagine…');
    const hash = await netCaricaIcona(f, s.name);
    if (!hash) { netSay('Non sono riuscito a mandare l\'immagine.', 'warn'); return; }
    setSheetIcon(s, { url: 'gs:' + hash, gid: hash });
  });
  inp.click();
}
// Messaggi cancellati: lo decide il server, che lo dice a tutti.
function chatPuoCancellare(m) { return !NET.on || isMaster() || (!!m.byId && !!NET.me && m.byId === NET.me.token); }
var deleteChat = (prev => function (id) {
  if (NET.on && !netFromServer) { intent('chat.del', { id }); return; }
  prev(id);
})(deleteChat);
/** Una scheda che chi guarda può cancellare: in partita il giocatore solo le sue. */
function schedaMia(s) { return !NET.on || isMaster() || !!s._mia || (!!NET.me && s.owner === NET.me.token); }
function onSheetDeleted(id) {
  if (!NET.on || NET.applying) return;
  intent('sheet.del', { id });
}

// Ogni tanto si dice al server che cosa si sta guardando: serve al master per orientarsi.
NET._tel = 0;
setInterval(() => {
  if (!NET.on || !cur) return;
  if (NET.relay && document.hidden) return;                   // dal sito, scheda in secondo piano: niente (tiene sveglia la stanza sul relay)
  if (NET.leggera && (++NET._tel % 5)) return;                // con il collegamento debole, una volta ogni 20 secondi
  const t = { t: 'telemetry', scene: cur.id, view: { x: view.x, y: view.y, s: view.s } };
  if (NET.relay) {                                            // dal sito: solo se è cambiato (o ogni minuto), così la stanza può dormire nelle pause
    const k = JSON.stringify([t.scene, Math.round(t.view.x), Math.round(t.view.y), Math.round(t.view.s * 100)]);
    if (k === NET._telK && Date.now() - NET._telT < 60000) return;
    NET._telK = k; NET._telT = Date.now();
  }
  netSend(t);
}, 4000);

addEventListener('DOMContentLoaded', () => setTimeout(netConnect, 600));

// ---------- Riquadro «Sessione» nelle impostazioni ----------
function netSyncForm() {
  const st = $('netState'), ni = $('netNameIn'), pi = $('netPortIn');
  if (!st) return;
  if (!pi.matches(':focus')) pi.value = NET.port || '';
  pi.placeholder = 'nessuno (da solo)';
  const pn = $('netPanel'); if (pn && NET.port) pn.href = 'http://127.0.0.1:' + NET.port + '/?lang=' + (window.LIBRE_I18N ? LIBRE_I18N.lingua : 'it');
  if (!ni.matches(':focus')) ni.value = (NET.me && NET.me.name) || netName() || '';
  st.textContent = NET.offline
    ? tr('Il master non c\'è: lavori sulla copia salvata. Quello che fai gli arriva quando torna.')
    : NET.retrying
    ? `Collegamento perso: mi sto ricollegando da solo (tentativo ${NET.tries}).`
    : NET.hostDown
      ? 'Il collegamento con chi conduce si è interrotto: mi sto ricollegando da solo.'
      : NET.manual
        ? 'Ti sei scollegato a mano: non riprovo finché non premi «Collegati adesso».'
        : !NET.on && NET.giocatore
          ? 'Sei un giocatore: aspetto di potermi collegare a chi conduce.'
        : !NET.on
          ? (document.documentElement.classList.contains('ui-touch') ? 'Non collegato: stai giocando da solo su questo dispositivo.' : 'Non collegato: stai giocando da solo su questo computer.')
          : NET.me.role === 'master'
            ? `Stai conducendo tu. Collegati adesso: ${NET.players.length}.`
            : `Sei un giocatore in questa sessione (${NET.me.name}).`;
  const vg = $('netVista');
  if (vg) vg.hidden = NET_VISTA || !NET.on || !isMaster() || !!window.LIBRE_WEB;
  const lv = $('netLeave');
  if (lv) lv.hidden = !(NET.on || NET.retrying || NET.hostDown);
  const dp = $('netDadiProv');
  if (dp) { dp.closest('label').hidden = !(NET.on && isMaster()); dp.checked = !!settings.dadiProvvisori; }
  // per chi conduce: com'è il collegamento di ciascun giocatore (pallino verde, giallo, rosso)
  const ul = $('netGiocatori');
  if (ul) {
    const altri = NET.on && isMaster() ? NET.players.filter(p => p.token !== (NET.me && NET.me.token) && !p.pending) : [];
    ul.hidden = !altri.length;
    const DETTO = { verde: 'Collegamento buono', giallo: 'Collegamento debole', rosso: 'Collegamento pessimo' };
    const html = altri.map(p => IC.h(`<li><span class="qDot q-${p.qualita || 'verde'}" title="${DETTO[p.qualita || 'verde']}"></span><span class="qNome" data-noi18n></span><span class="qRit">${p.rtt == null ? '' : p.rtt + ' ms'}${p.leggera ? ' · ' + tr('modalità leggera') : ''}</span></li>`)).join('');
    if (ul._html !== html) {
      ul._html = html; ul.innerHTML = html;
      ul.querySelectorAll('.qNome').forEach((el, i) => { el.textContent = altri[i].name; });
    }
  }
}
// Il collegamento «torna all'avvio» ha senso solo se sei partito dall'app.
// Sta anche nel menu delle scene, dove si trova subito, e, per chi gioca (che il menu delle scene non lo può usare),
// come pulsante «Esci» nella barra in basso, accanto ai livelli.
if ($('netHome') && !window.LIBRE_WEB) {   // nella versione web non c'è nessun avviatore da cercare
  const home = [$('netHome'), $('sceneHome'), $('dockEsci')].filter(Boolean);
  for (const a of home) {
    a.hidden = true; a.href = 'http://127.0.0.1:' + NET.uiPort + '/';
    a.addEventListener('click', () => { try { fetch('http://127.0.0.1:' + NET.uiPort + '/api/passaggio', { keepalive: true, mode: 'no-cors' }).catch(() => {}); } catch {} });   // non è una chiusura
  }
  fetch('http://127.0.0.1:' + NET.uiPort + '/api/vivo').then(r => {
    if (!r.ok) return;
    for (const a of home) a.hidden = false;
    // aperti dall'avviatore: gli si dice ogni tanto che la pagina c'è ancora
    setInterval(() => fetch('http://127.0.0.1:' + NET.uiPort + '/api/vivo').catch(() => {}), 20000);
    // e un filo sempre aperto: quando la finestra si chiude cade, e l'avviatore spegne tutto (anche su
    // macOS, dove il browser resta acceso nel Dock dopo aver chiuso la finestra)
    try { if (typeof EventSource === 'function') new EventSource('http://127.0.0.1:' + NET.uiPort + '/api/presente'); } catch {}
  }).catch(() => {});
}
// Il pannello della sessione: in una finestra sua, come un'app (la apre l'avviatore, vedi /api/pannello), anche in
// una partita da soli, dove dice che la partita è in locale. Senza avviatore si apre da qui, come finestra a sé.
if ($('netPanel') && !window.LIBRE_WEB) {
  $('netPanel').addEventListener('click', async e => {
    e.preventDefault();
    const lingua = window.LIBRE_I18N ? LIBRE_I18N.lingua : 'it';
    let r = null;
    try { r = await fetch('http://127.0.0.1:' + NET.uiPort + '/api/pannello?lang=' + lingua, { method: 'POST', headers: { 'X-Libre-VTT': 'pannello' } }).then(x => x.ok ? x.json() : null); } catch {}
    if (r && r.ok) return;
    if (r && r.url) { window.open(r.url, 'libre-pannello', 'popup,width=1180,height=860'); return; }
    if (!NET.port) { netSay('La partita è in locale: il pannello della sessione serve solo quando giochi con altri.', 'warn'); return; }
    window.open($('netPanel').href, 'libre-pannello', 'popup,width=1180,height=860');
  });
}
if ($('netVista')) $('netVista').addEventListener('click', () => {
  // un'altra finestra, staccata dalla prima: va portata su un altro schermo; ?vista la fa entrare come giocatore
  // il master prepara il posto (gettone nuovo, già ammesso) e la finestra entra con quello
  // (sempre lo stesso per questo browser: riaprendo la finestra non si riempie l'elenco dei giocatori)
  let tk = ''; try { tk = localStorage.getItem('uffa-vista-posto') || ''; } catch {}
  if (!/^[a-f0-9]{24}$/.test(tk)) { tk = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem('uffa-vista-posto', tk); } catch {} }
  netSend({ t: 'vista.prepara', token: tk });
  const w = window.open(location.pathname + '?vista=' + tk, 'libre-vista-giocatore', 'popup,width=1280,height=800');
  if (!w) netSay('Il browser ha bloccato la nuova finestra: consentila per questo indirizzo e riprova.', 'warn');
});
if ($('netNameIn')) {
  $('netNameIn').addEventListener('change', e => {
    const n = e.target.value.trim().slice(0, 40);
    netRicordaNome(n);
    netSend({ t: 'name', name: n });
  });
  $('netPortIn').addEventListener('change', e => {
    const v = Math.max(0, Math.min(65535, +e.target.value || 0));
    NET.port = v;
    try { localStorage.setItem('uffa-gs-port', v); } catch {}
  });
  $('netReconnect').addEventListener('click', () => { netReconnectNow(); netSyncForm(); });
  if ($('netDadiProv')) $('netDadiProv').addEventListener('input', e => { settings.dadiProvvisori = e.target.checked; scheduleBoardSave(); });
  $('netLeave').addEventListener('click', () => { netDisconnect(); netSyncForm(); });
  setInterval(netSyncForm, 2000);
  netSyncForm();
}
