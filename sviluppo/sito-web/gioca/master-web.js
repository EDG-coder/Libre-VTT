// Solo sul sito, con ?master nell'indirizzo (costruisci.mjs lo mette dopo tutti gli altri script del tavolo).
// Il master conduce dal browser, senza installare niente e senza che il sito tenga niente per sé:
//   - la campagna è una cartella del suo computer (o un .zip, dove il browser non può scrivere nelle cartelle):
//     cartella.js la legge e ci scrive mentre si gioca
//   - le regole della partita girano qui, nella pagina: è lo stesso motore dell'app (condiviso/motore-partita.js)
//   - il tavolo del master gli parla con un collegamento finto (dentro la pagina), come nell'app parla col server
//     di gioco su 127.0.0.1
//   - quello che nell'app fa il server del tavolo (immagini, musica, salvataggi) lo fa tavolo-locale.js
//   - i giocatori (dal sito o dall'app) arrivano dal relay, nella stanza del codice, come nell'app con «Partita pubblica»
// Il codice da mandare ai giocatori comincia con «web-»: così l'app sa che il master è sul sito e passa dal relay.
(function () {
  'use strict';
  if (!window.LIBRE_WEB || !window.LIBRE_WEB_MASTER || typeof NET === 'undefined') return;
  const tr = window.tr || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m) : s);
  const $ = id => document.getElementById(id);
  const NODE = window.LibreNode, LOCALE = window.LIBRE_LOCALE;
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const daHex = h => Uint8Array.from(String(h).match(/../g) || [], x => parseInt(x, 16));
  const casuale = n => hex(crypto.getRandomValues(new Uint8Array(n)));
  const cod = new TextEncoder(), decod = new TextDecoder();
  const ls = { get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const WS_ORIGINALE = window.WebSocket;
  const URL_LOCALE = 'libre-locale://master';
  const PREFISSO = 'web-';

  let C = null;                  // la cartella della campagna (cartella.js)
  let motore = null;
  let nomeCampagna = '';
  let chiave = null;             // { seme, codice, privata } la chiave del codice (data/invito.chiave)
  let relayHost = null;
  const incorniciato = window.parent !== window;            // dentro «Gioca ora»
  const solo = new URLSearchParams(location.search).has('solo');   // «Gioco da solo»: stessa pagina, senza relay
  const alPadre = m => { if (incorniciato) try { window.parent.postMessage(m, location.origin); } catch {} };
  let rispondiMotore;
  const motorePronto = new Promise(r => { rispondiMotore = r; });
  // il tavolo del master entra nella partita quando lascia la schermata d'ingresso («Al tavolo»): prima le sue
  // finestre (il nome, il benvenuto) finirebbero sopra la schermata col codice
  let rispondiTavolo;
  const alTavolo = new Promise(r => { rispondiTavolo = r; });

  // ======================= il collegamento finto del tavolo del master =======================
  // net.js apre new WebSocket(NET.relay): con l'indirizzo «libre-locale://» il collegamento resta qui, verso il motore.
  class SocketLocale extends EventTarget {
    constructor() {
      super();
      this.url = URL_LOCALE; this.readyState = 0; this.bufferedAmount = 0; this.protocol = ''; this.extensions = ''; this.binaryType = 'blob';
      this.onopen = this.onmessage = this.onclose = this.onerror = null;
      Promise.all([motorePronto, alTavolo]).then(([m]) => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this._c = {
          id: m.nuovoId(), kind: 'ws', token: '', name: '', role: 'player', peer: null,
          send: msg => { const d = JSON.stringify(msg); setTimeout(() => this._arriva(d), 0); },
          close: () => this._chiudi(1000, '')
        };
        m.attach(this._c);
        this._lancia(new Event('open'));
      });
    }
    _lancia(e) { const f = this['on' + e.type]; try { if (typeof f === 'function') f.call(this, e); } catch (x) { console.error(x); } this.dispatchEvent(e); }
    _arriva(d) { if (this.readyState === 1) this._lancia(new MessageEvent('message', { data: d })); }
    send(t) {
      if (this.readyState !== 1) throw new DOMException('Il collegamento non è aperto', 'InvalidStateError');
      if (t === 'ping') { setTimeout(() => this._arriva('pong'), 0); return; }   // come il relay
      const c = this._c, testo = String(t);
      setTimeout(() => { if (this.readyState === 1) { try { motore.onMessage(c, testo); } catch (e) { console.error('motore', e); } } }, 0);
    }
    close(code = 1000, reason = '') { this._chiudi(code, reason); }
    _chiudi(code, reason) {
      if (this.readyState >= 2) return;
      this.readyState = 3;
      if (this._c && motore) motore.detach(this._c);
      setTimeout(() => this._lancia(new CloseEvent('close', { code, reason, wasClean: true })), 0);
    }
  }
  for (const [k, v] of Object.entries({ CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })) { SocketLocale[k] = v; SocketLocale.prototype[k] = v; }
  function WebSocketQui(url, protocolli) {
    if (String(url).startsWith('libre-locale:')) return new SocketLocale();
    return protocolli === undefined ? new WS_ORIGINALE(url) : new WS_ORIGINALE(url, protocolli);
  }
  WebSocketQui.prototype = WS_ORIGINALE.prototype;
  for (const k of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) WebSocketQui[k] = WS_ORIGINALE[k];
  window.WebSocket = WebSocketQui;
  NET.port = 0;
  NET.relay = URL_LOCALE;

  // ======================= i file del motore (data/ della campagna) =======================
  // Il motore legge e scrive senza aspettare (come con i file in Node): i file piccoli che usa si leggono tutti
  // all'apertura, e si tengono qui; le scritture partono subito in memoria e arrivano nella cartella appena
  // possibile, una dopo l'altra. Le immagini del deposito si leggono dalla cartella quando servono.
  const testi = new Map();       // percorso dentro data/ → testo
  const noti = new Set();        // i file che ci sono dentro data/ (e data/assets/)
  const pendenti = new Map();    // percorso → testo | byte | null (da togliere), ancora da scrivere nella cartella
  let scrivendo = null, timerScrivi = 0, erroreScrittura = null;
  const pulito = f => { const p = String(f).replace(/\\/g, '/').split('/').filter(Boolean); if (p.some(x => x === '..' || x.startsWith('.'))) throw new Error('percorso non valido: ' + f); return p.join('/'); };
  function programma() { clearTimeout(timerScrivi); timerScrivi = setTimeout(svuota, 250); }
  function svuota() {
    if (scrivendo) return scrivendo;
    scrivendo = (async () => {
      while (pendenti.size) {
        const [f, v] = pendenti.entries().next().value;
        pendenti.delete(f);
        try {
          if (v === null) await C.togli('data/' + f); else await C.scrivi('data/' + f, v);
          if (erroreScrittura) { erroreScrittura = null; avvisoScrittura(); }
        } catch (e) {
          if (!pendenti.has(f)) pendenti.set(f, v);           // si riprova (se nel frattempo non è arrivata una versione nuova)
          erroreScrittura = e; avvisoScrittura();
          setTimeout(programma, 5000);
          break;
        }
      }
    })().finally(() => { scrivendo = null; });
    return scrivendo;
  }
  /** Tutto quello che è in attesa, scritto nella cartella (prima di salvare il .zip, o di uscire). */
  async function tuttoScritto() { clearTimeout(timerScrivi); while (pendenti.size || scrivendo) { await svuota(); if (erroreScrittura) throw erroreScrittura; } }
  const FILE = {
    leggiTesto(f) {
      f = pulito(f);
      if (pendenti.has(f)) { const v = pendenti.get(f); return v === null ? null : typeof v === 'string' ? v : decod.decode(v); }
      return testi.has(f) ? testi.get(f) : null;
    },
    scriviTesto(f, t) { f = pulito(f); t = String(t); testi.set(f, t); noti.add(f); pendenti.set(f, t); programma(); },
    leggiByte(f) {
      f = pulito(f);
      if (pendenti.has(f)) { const v = pendenti.get(f); return v === null ? null : NODE.Buffer.from(typeof v === 'string' ? cod.encode(v) : v); }
      if (testi.has(f)) return NODE.Buffer.from(cod.encode(testi.get(f)));
      if (!noti.has(f)) return null;
      return C.leggi('data/' + f).then(b => b ? NODE.Buffer.from(b) : null);
    },
    scriviByte(f, buf) { f = pulito(f); pendenti.set(f, new Uint8Array(buf)); noti.add(f); testi.delete(f); programma(); return true; },
    esiste(f) { f = pulito(f); return pendenti.has(f) ? pendenti.get(f) !== null : noti.has(f) || testi.has(f); },
    togli(f) { f = pulito(f); testi.delete(f); noti.delete(f); pendenti.set(f, null); programma(); }
  };
  // i file del tavolo (li legge e li scrive tavolo-locale.js, non il motore): qui non servono
  const DEL_TAVOLO = /^(board|chat|chats|sheets|notes|docs|predefinite)\.json$/;
  async function caricaDati() {
    testi.clear(); noti.clear(); pendenti.clear();
    for (const x of await C.elenca('data')) {
      if (x.dir) continue;
      noti.add(x.name);
      if (DEL_TAVOLO.test(x.name) || !/\.(json|chiave|segreto)$/.test(x.name) || x.size > 64 * 1024 * 1024) continue;
      const b = await C.leggi('data/' + x.name);
      if (b) testi.set(x.name, decod.decode(b));
    }
    for (const x of await C.elenca('data/assets')) {
      if (x.dir) continue;
      noti.add('assets/' + x.name);
      if (/\.json$/.test(x.name) && x.size < 32 * 1024 * 1024) { const b = await C.leggi('data/assets/' + x.name); if (b) testi.set('assets/' + x.name, decod.decode(b)); }
    }
  }
  /** Dopo il ripristino di un backup: i file della cartella sono cambiati sotto il motore, che li rilegge e rimanda il mondo a tutti. */
  async function ricaricaDaCartella() { await tuttoScritto(); await caricaDati(); if (motore) motore.ricaricaMondo(); }
  /** Un'immagine del deposito della partita, per tavolo-locale.js (gli indirizzi «asset/<hash>»). */
  async function deposito(hash) {
    if (!motore || !motore.isHash(hash)) return null;
    const info = motore.assetIndex[hash], f = motore.assetFile(hash);
    if (!info || !f) return null;
    const b = await FILE.leggiByte(f);
    return b ? { byte: new Uint8Array(b.buffer, b.byteOffset, b.byteLength), mime: info.mime } : null;
  }

  // ======================= la chiave del codice e il relay =======================
  const PKCS8 = '302e020100300506032b657004220420';
  async function chiaveDa(seme) {
    const privata = await crypto.subtle.importKey('pkcs8', daHex(PKCS8 + seme), { name: 'Ed25519' }, true, ['sign']);
    const jwk = await crypto.subtle.exportKey('jwk', privata);
    const b = atob(jwk.x.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((jwk.x.length + 3) % 4));
    return { seme, privata, codice: hex(Uint8Array.from(b, c => c.charCodeAt(0))) };
  }
  /** La chiave e la parola d'invito della campagna (come le fa l'app: data/invito.chiave e data/invito.segreto). */
  async function chiaveCampagna(nuova) {
    let seme = nuova ? '' : String(FILE.leggiTesto('invito.chiave') || '').trim();
    if (!/^[a-f0-9]{64}$/.test(seme)) { seme = casuale(32); FILE.scriviTesto('invito.chiave', seme); }
    let parola = nuova ? '' : String(FILE.leggiTesto('invito.segreto') || '').trim();
    if (!/^[a-f0-9]{32}$/.test(parola)) { parola = casuale(16); FILE.scriviTesto('invito.segreto', parola); }
    const k = await chiaveDa(seme);
    try {
      const m = JSON.parse(decod.decode(await C.leggi('campagna.json') || cod.encode('{}'))) || {};
      if (!m.invito || m.invito.codice !== k.codice) { m.invito = { codice: k.codice, creato: new Date().toISOString() }; await C.scrivi('campagna.json', JSON.stringify(m, null, 2)); }
    } catch {}
    return k;
  }
  const parola = () => String(FILE.leggiTesto('invito.segreto') || '').trim();
  const codiceIntero = () => chiave ? PREFISSO + chiave.codice + parola() : '';
  async function nomeStanza(codice) { return hex(await crypto.subtle.digest('SHA-256', cod.encode('libre-vtt-stanza|' + codice))); }

  // Come server/relay-host.js, ma nel browser: il master entra nella stanza del suo codice firmando con la chiave,
  // e ogni giocatore del relay diventa un collegamento del motore (kind 'link', web: true).
  function creaRelay({ entra, esce, avvisa }) {
    const VERSIONE = 'v1';
    let url = '', ws = null, timer = 0, tentativi = 0, fermo = true;
    let stato = { attivo: false, collegato: false, errore: null, codice: null };
    const giocatori = new Map();
    const dici = () => { try { avvisa({ ...stato }); } catch {} };
    const chiudiGiocatori = () => { for (const c of giocatori.values()) esce(c); giocatori.clear(); };
    async function collega() {
      clearTimeout(timer); timer = 0;
      if (fermo) return;
      const k = chiave;
      if (!k) { stato.errore = 'Manca la chiave del codice della partita.'; dici(); return riprova(); }
      const stanza = await nomeStanza(k.codice);
      if (fermo || ws) return;
      stato.codice = k.codice;
      let w;
      try { w = new WS_ORIGINALE(url.replace(/\/+$/, '') + '/' + VERSIONE + '/stanza/' + stanza + '?ruolo=master'); } catch { stato.errore = 'Indirizzo del relay non valido.'; dici(); return; }
      ws = w;
      w.onopen = async () => {
        const ts = Date.now();
        try {
          const firma = hex(await crypto.subtle.sign({ name: 'Ed25519' }, k.privata, cod.encode(`libre-vtt-relay|${VERSIONE}|${stanza}|${ts}`)));
          if (ws === w && w.readyState === 1) w.send(JSON.stringify({ t: 'master', codice: k.codice, ts, firma }));
        } catch (e) { stato.errore = 'Il browser non sa firmare con la chiave del codice: ' + e.message; dici(); }
      };
      w.onmessage = e => {
        if (ws !== w) return;
        const d = String(e.data);
        if (d[0] === '{') {
          let m; try { m = JSON.parse(d); } catch { return; }
          if (m.t === 'pronto') { tentativi = 0; stato.collegato = true; stato.errore = null; dici(); }
          else if (m.t === 'rifiutato') { stato.errore = String(m.motivo || 'rifiutato').slice(0, 200); dici(); }
          return;
        }
        if (d[0] === '+') {
          const id = d.slice(1, 9);
          const c = {
            kind: 'link', web: true, relayId: id,
            send(msg) { try { if (ws === w && w.readyState === 1) w.send(id + '\n' + JSON.stringify(msg)); } catch {} },
            close() { try { if (ws === w && w.readyState === 1) w.send('x' + id); } catch {} },
            ingorgo: () => w.bufferedAmount || 0
          };
          giocatori.set(id, c);
          entra(c);
          return;
        }
        if (d[0] === '-') { const c = giocatori.get(d.slice(1, 9)); if (c) { giocatori.delete(c.relayId); esce(c); } return; }
        const i = d.indexOf('\n');
        if (i <= 0) return;
        const c = giocatori.get(d.slice(0, i));
        if (c && c.onRaw) c.onRaw(d.slice(i + 1));
      };
      const giu = e => {
        if (ws !== w) return;
        ws = null;
        try { w.close(); } catch {}
        chiudiGiocatori();
        const eraSu = stato.collegato;
        stato.collegato = false;
        // la stessa campagna aperta in un'altra scheda (o su un altro computer, o nell'app) ha preso il posto di questa:
        // non si insiste, altrimenti le due si ruberebbero la stanza a vicenda
        if (e && e.code === 4002) { fermo = true; stato = { attivo: false, collegato: false, errore: 'La partita è stata aperta da un\'altra parte (un\'altra scheda, un altro computer o l\'app): i giocatori ora sono lì. Ricarica questa pagina per riprenderla qui.', codice: null }; dici(); return; }
        if (e && e.code === 4003) stato.errore = e.reason || stato.errore || 'Il relay non ti riconosce come master.';
        else if (!stato.errore || eraSu) stato.errore = eraSu ? 'Collegamento col relay caduto: riprovo…' : 'Il relay non risponde: riprovo…';
        dici();
        riprova();
      };
      w.onclose = giu;
      w.onerror = () => {};
    }
    function riprova() {
      if (fermo) return;
      tentativi++;
      clearTimeout(timer);
      timer = setTimeout(collega, Math.min(60000, 1000 * Math.pow(2, Math.min(tentativi, 6))));
    }
    // il computer torna dalla sospensione o la rete torna: non si aspetta il prossimo tentativo
    addEventListener('online', () => { if (!fermo && !ws) { tentativi = 0; collega(); } });
    return {
      avvia(nuovoUrl) {
        if (!/^wss?:\/\/[^\s]+$/i.test(String(nuovoUrl || ''))) { stato = { attivo: false, collegato: false, errore: 'Indirizzo del relay non valido.', codice: null }; dici(); return false; }
        this.ferma(true);
        url = String(nuovoUrl); fermo = false; tentativi = 0;
        stato = { attivo: true, collegato: false, errore: null, codice: null, url };
        dici();
        collega();
        return true;
      },
      ricollega() { if (fermo) return; const w = ws; ws = null; chiudiGiocatori(); try { w && w.close(1000); } catch {} tentativi = 0; stato.collegato = false; dici(); collega(); },
      ferma(zitto) {
        fermo = true; clearTimeout(timer); timer = 0;
        const w = ws; ws = null;
        chiudiGiocatori();
        try { w && w.close(1000); } catch {}
        stato = { attivo: false, collegato: false, errore: null, codice: null };
        if (!zitto) dici();
      },
      stato: () => ({ ...stato })
    };
  }
  async function indirizzoRelay() {
    const q = new URLSearchParams(location.search).get('relay');
    if (q && (/^wss:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/i.test(q) || /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[\w./-]*)?$/i.test(q))) return q.replace(/\/+$/, '');
    try {
      const j = await (await LOCALE.fetchSito('../relay.json', { cache: 'no-cache' })).json();
      if (j && /^wss:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/i.test(String(j.relay || ''))) return j.relay.replace(/\/+$/, '');
    } catch {}
    return null;
  }

  // ======================= «Cambia codice» (dal pannello) =======================
  let cambiando = false;
  async function cambiaCodice() {
    if (cambiando || !motore) return;
    cambiando = true;
    try {
      chiave = await chiaveCampagna(true);
      motore.apiPannello('/api/invito', { codice: chiave.codice });   // ai giocatori collegati; il relay si ricollega da solo tra poco
      mostraCodice();
      netSay(tr('Codice nuovo: l\'ho mandato ai giocatori collegati. Chi è fuori deve averlo da te.'), 'live');
    } catch (e) { netSay(tr('Non sono riuscito a cambiare il codice:') + ' ' + e.message, 'warn'); }
    finally { cambiando = false; }
  }

  // ======================= il pannello della sessione (pannello.html, in una finestra a parte) =======================
  // pannello-web.js, nella finestra del pannello, chiama queste due funzioni (stessa origine: window.opener)
  const ascoltatori = new Set();
  window.libreMasterApi = (p, corpo) => {
    if (!motore) return { codice: 503, dati: 'La partita non è ancora aperta.' };
    if (!motore.API_PANNELLO[p]) return { codice: 404, dati: 'Non trovato' };
    if (p === '/api/invito' || p === '/api/relay') return { codice: 403, dati: 'non dal pannello' };
    const r = motore.apiPannello(p, corpo || {}, null);
    if (p === '/api/state' && r.dati) {
      // il codice da mandare è quello «web-…»; e il master (il collegamento di questa pagina) gioca dal sito, non dall'app
      // e chi arriva da fuori passa per forza dal relay
      const giusto = x => !x ? x : x.kind === 'ws' ? { ...x, dispositivo: { ...(x.dispositivo || {}), via: 'sito' } } : x.kind === 'link' ? { ...x, percorso: 'relay' } : x;
      r.dati = { ...r.dati, web: true, players: (r.dati.players || []).map(giusto), roster: (r.dati.roster || []).map(x => ({ ...x, live: giusto(x.live) })) };
      if (r.dati.invito) Object.assign(r.dati, { invito: codiceIntero(), sessionId: PREFISSO + r.dati.sessionId });
    }
    return JSON.parse(JSON.stringify(r));               // una copia: la finestra del pannello non tocca gli oggetti del motore
  };
  window.libreMasterAscolta = fn => { if (typeof fn === 'function') ascoltatori.add(fn); return () => ascoltatori.delete(fn); };
  function alPannello(msg) {
    const s = JSON.stringify(msg);
    for (const fn of [...ascoltatori]) { try { fn(s); } catch { ascoltatori.delete(fn); } }   // finestra chiusa: si dimentica
  }
  function apriPannello(e) {
    if (e) { e.preventDefault(); e.stopImmediatePropagation(); }
    if (!motore) return;
    const lingua = window.LIBRE_I18N ? LIBRE_I18N.lingua : 'it';
    const w = window.open('pannello.html?lang=' + lingua, 'libre-pannello', 'popup,width=1180,height=860');
    if (!w) netSay(tr('Il browser ha bloccato la finestra del pannello: permetti i popup per questo sito.'), 'warn');
  }

  // ======================= le richieste dei file (dal service worker) =======================
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', e => {
      if (!e.data || e.data.t !== 'libre-file' || !e.ports[0]) return;
      const porta = e.ports[0];
      LOCALE.attesa.then(T => T.rispondi(new Request(String(e.data.url), { headers: e.data.range ? { range: String(e.data.range) } : {} })))
        .then(async r => { const corpo = await r.arrayBuffer(); porta.postMessage({ status: r.status, headers: [...r.headers], corpo }, [corpo]); })
        .catch(() => porta.postMessage({ status: 500, headers: [], corpo: new ArrayBuffer(0) }));
    });
  }

  // ======================= la schermata d'ingresso =======================
  const st = document.createElement('style');
  st.textContent = `
  .mwBox { --bg: #12151c; --panel: #1a1e28; --panel-2: #222836; --line: #2d3443; --text: #e9edf5; --muted: #98a2b5; --accent: #7c5cff;
    position: fixed; inset: 0; z-index: 2147483000; overflow: auto; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: safe center;
    background: var(--bg); color: var(--text); font: 15px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif;
    padding: 24px max(16px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
  :root[data-theme="light"] .mwBox { --bg: #f3f5f9; --panel: #fff; --panel-2: #eef1f6; --line: #d6dce7; --text: #1b2230; --muted: #5d6879; --accent: #6a4cf0; }
  .mwBox[hidden], .mwBox [hidden] { display: none !important; }
  .mwTesta { text-align: center; margin-bottom: 26px; flex: none; }
  .mwTesta b { display: block; font-size: 2rem; font-weight: 800; letter-spacing: -.02em; margin-bottom: 4px; }
  .mwTesta b span { color: var(--accent); }
  .mwTesta small { color: var(--muted); font-size: .95rem; }
  .mwCard { width: min(760px, 100%); flex: none; box-sizing: border-box; background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; }
  .mwCard h2 { margin: 0 0 10px; font-size: .72rem; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
  .mwCard p { margin: 0 0 12px; color: var(--muted); font-size: .88rem; }
  .mwCard input[type=text] { flex: 1; min-width: 0; font: inherit; font-size: 16px; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--panel-2); color: inherit; }
  .mwCard input:focus-visible, .mwCard button:focus-visible, .mwCard select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mwCard button { font: inherit; font-size: .88rem; padding: 9px 15px; border-radius: 10px; cursor: pointer; border: 1px solid var(--line); background: var(--panel-2); color: inherit; }
  .mwCard button:hover:not(:disabled) { border-color: var(--accent); }
  .mwCard button.forte { background: var(--accent); border-color: transparent; color: #fff; }
  .mwCard button:disabled { opacity: .5; cursor: default; }
  .mwRiga { display: flex; flex-wrap: wrap; gap: 9px; align-items: center; margin-top: 10px; }
  .mwRiga .mwSpazio { flex: 1; }
  .mwElenco { display: flex; flex-direction: column; gap: 8px; }
  .mwVuoto { color: var(--muted); font-size: .9rem; padding: 14px 4px; }
  .mwSv { display: flex; align-items: stretch; gap: 6px; }
  .mwCard .mwSv .mwApriUna { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; text-align: left; padding: 11px 13px; border-radius: 12px; }
  .mwIc { font-size: 1.35rem; line-height: 1; flex: none; }
  .mwTx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .mwTx b { font-size: .96rem; overflow-wrap: anywhere; }
  .mwTx small { color: var(--muted); font-size: .78rem; }
  .mwVai { color: var(--accent); font-size: .84rem; font-weight: 600; flex: none; }
  .mwAzioni { display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, 28px); grid-auto-columns: 30px; align-content: center; gap: 4px; }
  .mwCard .mwAzioni button { padding: 0; border-radius: 8px; color: var(--muted); font-size: .8rem; }
  .mwCard .mwAzioni button.mwSicuro { grid-row: span 2; width: 74px; color: #ff8a80; }
  .mwSis { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
  .mwSis > span { font-size: .8rem; color: var(--muted); }
  .mwSis label { display: flex; gap: 9px; align-items: flex-start; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; margin: 0; }
  .mwSis label:has(input:checked) { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .mwSis small { display: block; color: var(--muted); font-size: .8rem; }
  .mwSis select { font: inherit; font-size: .88rem; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--line); background: var(--panel-2); color: inherit; margin-top: 6px; }
  .mwCard .err { color: #ff8a80; font-size: .88rem; margin: 8px 0 0; min-height: 1em; }
  .mwCard .err:empty { display: none; }
  :root[data-theme="light"] .mwCard .err { color: #b3261e; }
  .mwCard .piccolo { font-size: .8rem; margin: 12px 0 0; line-height: 1.45; }
  .mwCard .codice { font: 600 14px/1.4 ui-monospace, Menlo, monospace; word-break: break-all; background: var(--panel-2); border: 1px solid var(--line); border-radius: 10px; padding: 10px; user-select: all; }
  .mwCard .stato { display: flex; gap: 9px; align-items: center; margin: 12px 0; }
  .mwCard .stato::before { content: ''; flex: none; width: 9px; height: 9px; border-radius: 50%; background: #e0b341; }
  .mwCard .stato.ok::before { background: #4caf7a; }
  .mwCard .stato.no::before { background: #ff8a80; }
  @media (max-width: 520px) {
    .mwBox { justify-content: flex-start; padding-top: 8px; }
    .mwTesta { margin-bottom: 14px; }
    .mwSv { flex-wrap: wrap; }
    .mwCard .mwSv .mwApriUna { flex-basis: 100%; }
    .mwAzioni { grid-template-rows: 36px; grid-auto-columns: minmax(0, 1fr); width: 100%; }
    .mwCard .mwAzioni button.mwSicuro { grid-row: auto; width: auto; }
    .mwElencoRiga > button { flex: 1 1 40%; min-height: 48px; }
    .mwElencoRiga .mwSpazio { display: none; }
  }
`;
  document.head.append(st);
  const box = document.createElement('div');
  box.id = 'masterWeb'; box.className = 'mwBox';
  box.innerHTML = IC.h(`
  <div class="mwTesta"><b>LIBRE <span>VTT</span></b><small data-t="Che cosa facciamo?">Che cosa facciamo?</small></div>
  <div class="mwCard" id="mwApri">
    <h2 id="mwDomanda"></h2>
    <div class="mwElenco" id="mwElenco">
      <div class="mwSv" id="mwRiapriRiga" hidden><button type="button" class="mwApriUna" id="mwRiapri"></button></div>
      <div id="mwSalvate" class="mwElenco" hidden></div>
    </div>
    <div class="mwVuoto" id="mwVuoto" data-t="Non hai ancora nessuna campagna: creane una nuova, oppure importa quella che ti hanno dato.">Non hai ancora nessuna campagna: creane una nuova, oppure importa quella che ti hanno dato.</div>
    <div id="mwNome" hidden>
      <div class="mwRiga"><input type="text" id="mwNomeIn" maxlength="60" autocomplete="off"><button type="button" class="forte" id="mwNomeOk" data-t="Crea">Crea</button><button type="button" id="mwNomeNo" data-t="Annulla">Annulla</button></div>
      <div class="mwSis" id="mwSis"></div>
      <div class="mwRiga"><button type="button" id="mwNomeBrowser" hidden data-t="Se la cartella non va: salva in questo browser">Se la cartella non va: salva in questo browser</button></div>
    </div>
    <div id="mwStrana" hidden>
      <p class="err" id="mwStranaTesto"></p>
      <div class="mwRiga"><button type="button" id="mwStranaNo" data-t="Scegline un'altra">Scegline un'altra</button><button type="button" class="forte" id="mwStranaOk" data-t="Usala comunque">Usala comunque</button></div>
    </div>
    <div class="mwRiga mwElencoRiga">
      <button type="button" id="mwNuova">＋ <span data-t="Nuova campagna">Nuova campagna</span></button>
      <button type="button" id="mwRicevi" hidden>⟦inboxTray⟧ <span data-t="Ricevi da un altro dispositivo">Ricevi da un altro dispositivo</span></button>
      <button type="button" id="mwCartella">⟦openFileFolder⟧ <span data-t="Apri una cartella…">Apri una cartella…</span></button>
      <button type="button" id="mwZip">⟦inboxTray⟧ <span data-t="Importa (.zip)…">Importa (.zip)…</span></button>
      <button type="button" id="mwPassa" hidden>⟦mobilePhone⟧ <span data-t="Passa una cartella">Passa una cartella</span></button>
      <span class="mwSpazio"></span>
      <button type="button" id="mwIndietro" data-t="Indietro">Indietro</button>
    </div>
    <input type="file" id="mwZipFile" accept=".zip,application/zip" hidden>
    <p class="err" id="mwErr" role="alert"></p>
    <p class="piccolo" id="mwNotaCartelle" data-t="La campagna resta in una cartella del tuo computer: il sito non tiene niente.">La campagna resta in una cartella del tuo computer: il sito non tiene niente.</p>
    <p class="piccolo" id="mwSenzaCartelle" hidden></p>
  </div>
  <div class="mwCard" id="mwAperta" hidden>
    <h2 id="mwTitolo"></h2>
    <p data-t="La partita è aperta. Manda questo codice ai giocatori: entrano dal sito (Gioca ora) o dall'app (Mi unisco).">La partita è aperta. Manda questo codice ai giocatori: entrano dal sito (Gioca ora) o dall'app (Mi unisco).</p>
    <div class="codice" id="mwCodice" data-noi18n></div>
    <div class="mwRiga"><button type="button" id="mwCopia" data-t="Copia il codice">Copia il codice</button><button type="button" id="mwCopiaLink" data-t="Copia il link">Copia il link</button></div>
    <p class="stato" id="mwRelay" role="status"></p>
    <p class="piccolo" id="mwNelBrowser" hidden data-t="La campagna si salva da sola in questo browser, su questo dispositivo. Per averne una copia (o spostarla) usa «Salva la campagna (.zip)».">La campagna si salva da sola in questo browser, su questo dispositivo. Per averne una copia (o spostarla) usa «Salva la campagna (.zip)».</p>
    <p class="piccolo" id="mwMemoria" hidden data-t="La campagna è solo in questa pagina: prima di chiuderla scaricala con «Salva la campagna (.zip)», fra gli strumenti (il dischetto).">La campagna è solo in questa pagina: prima di chiuderla scaricala con «Salva la campagna (.zip)», fra gli strumenti (il dischetto).</p>
    <p class="piccolo" data-t="Tieni aperta questa scheda finché giocate: la partita gira qui. Il codice e i giocatori li ritrovi nel pannello della sessione (Impostazioni › Sessione).">Tieni aperta questa scheda finché giocate: la partita gira qui. Il codice e i giocatori li ritrovi nel pannello della sessione (Impostazioni › Sessione).</p>
    <div class="mwRiga" id="mwFondo"><button type="button" class="forte" id="mwTavolo" data-t="Al tavolo">Al tavolo</button></div>
  </div>`);
  document.body.append(box);
  // «Salva la campagna (.zip)»: uno strumento del tavolo, con il dischetto (c'è solo se la campagna non sta in una cartella)
  const salvaBox = document.createElement('div');
  salvaBox.id = 'salvaStrumento'; salvaBox.className = 'glass';
  const salvaBtn = document.createElement('button');
  salvaBtn.type = 'button';
  salvaBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.500 3.500h10.700l4.300 4.300v10.700a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M7.500 3.800v3.900a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3.800"/><path d="M13 5.400v1.700"/><path d="M7 20.200v-5.700a1.500 1.500 0 0 1 1.500-1.500h7a1.500 1.500 0 0 1 1.500 1.500v5.700"/><path d="M9.800 16.500h4.400"/></svg>';
  salvaBox.append(salvaBtn);
  const nomeSalva = () => { salvaBtn.title = tr('Salva la campagna (.zip)'); salvaBtn.setAttribute('aria-label', salvaBtn.title); };
  nomeSalva(); addEventListener('lingua', nomeSalva);
  for (const el of [...box.querySelectorAll('[data-t]')]) IC.rich(el, tr(el.dataset.t));
  // (i pulsanti con la riga piccola: il testo sta negli span)
  const errore = t => { $('mwErr').textContent = t || ''; };
  const occupato = si => { for (const b of $('mwApri').querySelectorAll('button')) b.disabled = si; };
  // le finestre del tavolo (per esempio il benvenuto) restano chiuse finché si è qui
  const chiudiDialoghi = () => { if (!box.hidden) document.querySelectorAll('dialog[open]:not(#benvenuto):not(#cosaFare):not(.passa)').forEach(d => { try { d.close(); } catch {} }); };
  new MutationObserver(chiudiDialoghi).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  const nelBrowser = !LibreCartella.disponibile() && LibreCartella.nelBrowserDisponibile();   // Xbox, telefoni, Safari…: la campagna resta nel browser
  if (!LibreCartella.disponibile()) {
    $('mwCartella').hidden = true; $('mwNotaCartelle').hidden = true; $('mwSenzaCartelle').hidden = false;
    $('mwSenzaCartelle').textContent = nelBrowser
      ? tr('Le campagne si salvano da sole in questo browser, su questo dispositivo. Con «Salva la campagna (.zip)» ne tieni una copia.')
      : tr('Questo browser non può tenere le campagne: si aprono da un .zip e alla fine le scarichi con «Salva la campagna».');
  }
  $('mwDomanda').textContent = solo ? tr('Con quale campagna giochi?') : tr('Quale campagna conduci?');
  $('mwNomeIn').placeholder = tr('Nome della campagna (es. La miniera perduta)');
  const vuotoSe = () => { $('mwVuoto').hidden = !$('mwRiapriRiga').hidden || !$('mwSalvate').hidden || !$('mwNome').hidden; };
  // ---------- le campagne tenute in questo browser ----------
  const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo !== undefined) IC.rich(e, testo); return e; };
  function voce(bottone, nome, sotto) {
    const tx = el('span', 'mwTx'), b = el('b'), s2 = el('small');
    b.textContent = nome; s2.textContent = sotto; tx.append(b, s2);
    const ic = el('span', 'mwIc'); IC.rich(ic, '⟦scroll⟧');
    bottone.replaceChildren(ic, tx, el('span', 'mwVai', tr('Apri') + ' ›'));
    return s2;
  }
  // «2 scene · 1 scheda · 3 immagini · oggi · 5e»: si leggono solo i file che servono, non tutta la campagna
  async function dettagli(x, dove) {
    const leggiJ = async f => { try { const b = await LibreCartella.leggiSalvato(x.id, f); return b ? JSON.parse(decod.decode(new Uint8Array(await new Response(b).arrayBuffer()))) : null; } catch { return null; } };
    const [m, b, sh, w, nomi] = await Promise.all([leggiJ('campagna.json'), leggiJ('data/board.json'), leggiJ('data/sheets.json'), leggiJ('data/world.json'), LibreCartella.nomiSalvati(x.id)]);
    const quante = (n, una, tante) => n ? n + ' ' + tr(n === 1 ? una : tante) : '';
    const scene = (b && b.scenes && b.scenes.length) || (w && w.scenes && w.scenes.length) || 0;
    const schede = (Array.isArray(sh) && sh.length) || (w && w.sheets && w.sheets.length) || 0;
    const immagini = nomi.filter(f => /^assets\/.*\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(f)).length;
    const g = Math.floor((Date.now() - x.mtime) / 86400000);
    const quando = g <= 0 ? tr('oggi') : g === 1 ? tr('ieri') : new Date(x.mtime).toLocaleDateString();
    const testo = [quante(scene, 'scena', 'scene'), quante(schede, 'scheda', 'schede'), quante(immagini, 'immagine', 'immagini'), quando, m && m.sistema && m.sistema.nome].filter(Boolean).join(' · ');
    if (testo) dove.textContent = testo;
  }
  async function scarica(c, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await c.zip());
    a.download = (nomeCartella(nome) || 'campagna') + '.zip';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function elencaSalvate() {
    const box2 = $('mwSalvate');
    // sempre, se il browser sa tenere dati: una campagna salvata col pulsante «salva in questo browser» sta qui anche dove le cartelle ci sono
    let l = []; if (LibreCartella.nelBrowserDisponibile()) try { l = await LibreCartella.salvate(); } catch { /* ok */ }
    box2.replaceChildren(); box2.hidden = !l.length; vuotoSe();
    for (const x of l) {
      const riga = el('div', 'mwSv'), ap = el('button', 'mwApriUna'), az = el('div', 'mwAzioni'); ap.type = 'button';
      dettagli(x, voce(ap, x.nome, new Date(x.mtime).toLocaleDateString())).catch(() => {});
      ap.onclick = async () => { occupato(true); errore(''); try { await apri(await LibreCartella.apriSalvata(x.id)); } catch (e) { errore(e.message); } occupato(false); };
      const tasto = (icona, titolo, fn) => { const b = el('button', '', icona); b.type = 'button'; b.title = titolo; b.setAttribute('aria-label', titolo + ' «' + x.nome + '»'); b.onclick = fn; az.append(b); return b; };
      tasto('⟦cardIndexDividers⟧', tr('Salva la campagna (.zip)'), async () => { errore(''); try { await scarica(await LibreCartella.apriSalvata(x.id), x.nome); } catch (e) { errore(e.message); } });
      tasto('⟦mobilePhone⟧', tr('Passa a un altro dispositivo'), async () => { errore(''); try { await passa(await LibreCartella.apriSalvata(x.id)); } catch (e) { errore(e.message); } });
      const via = tasto('⟦wastebasket⟧', tr('Elimina'), async () => {
        if (via.dataset.sicuro !== '1') { via.dataset.sicuro = '1'; via.classList.add('mwSicuro'); via.textContent = tr('Sicuro?'); setTimeout(() => { via.dataset.sicuro = ''; via.classList.remove('mwSicuro'); IC.rich(via, '⟦wastebasket⟧'); }, 4000); return; }
        await LibreCartella.eliminaSalvata(x.id); elencaSalvate();
      });
      riga.append(ap, az); box2.append(riga);
    }
  }
  elencaSalvate();

  // ---------- passare il testimone: la campagna da un dispositivo all'altro, attraverso il relay ----------
  let lavoro = null;
  const nomeDispositivo = () => { const u = navigator.userAgent || ''; return /iPhone/.test(u) ? 'iPhone (sito)' : /iPad/.test(u) ? 'iPad (sito)' : /Android/.test(u) ? 'Android (sito)' : /Xbox/.test(u) ? 'Xbox (sito)' : 'browser'; };
  const passaUi = LibrePassaUI({
    ricevi,
    annulla() { const l = lavoro; lavoro = null; if (l) l.annulla(); },
    finito: () => elencaSalvate()
  });
  const relayPerPassare = async () => { const u = await indirizzoRelay(); if (!u) throw new Error(tr('Questo sito non ha un relay.')); return u; };
  function segui(l, base) {
    lavoro = l;
    l.avanza = a => { if (lavoro === l) passaUi.mostra({ ...base, ...a }); };
    l.fine.then(r => {
      if (lavoro !== l) return;
      lavoro = null; passaUi.mostra({ ...base, fase: 'fatto', ...r }); elencaSalvate();
    }, e => { if (lavoro !== l) return; lavoro = null; passaUi.mostra({ ...base, fase: 'errore', errore: e.message }); });
  }
  async function passa(c) {
    if (lavoro) return;
    const t = await LibrePassaWeb.testimone(c);
    if (t && t.passata) { errore(tr('Questa campagna è già passata a un altro dispositivo: prima riprendila.')); return; }
    let nome = c.nome;
    try { nome = String(JSON.parse(decod.decode(await c.leggi('campagna.json'))).nome || nome).slice(0, 60); } catch {}
    const relay = await relayPerPassare();
    const codice = LibrePassaggio.nuovoCodice(), base = { verso: 'invio', codice, nome, fase: 'preparo' };
    const l = LibrePassaggio.invia({ sorgente: LibrePassaWeb.sorgente(c, nome), relay, codice, avanza: a => l.avanza(a) });
    passaUi.mostra(base); segui(l, base);
  }
  async function ricevi(codice) {
    if (lavoro) return;
    if (!LibrePassaggio.pulisciCodice(codice)) return { errore: 'Il codice di passaggio non è giusto: sono 12 lettere e numeri.' };
    let relay; try { relay = await relayPerPassare(); } catch (e) { return { errore: e.message }; }
    const base = { verso: 'arrivo', fase: 'cerco' };
    const l = LibrePassaggio.ricevi({
      relay, codice, dispositivo: nomeDispositivo(), avanza: a => l.avanza(a),
      apri: info => { base.nome = info.nome; return LibrePassaWeb.destinazione(info); }
    });
    passaUi.mostra(base); segui(l, base);
  }
  $('mwRicevi').hidden = !LibreCartella.nelBrowserDisponibile();
  $('mwPassa').hidden = !LibreCartella.disponibile();
  $('mwRicevi').onclick = () => passaUi.chiedi();
  $('mwPassa').onclick = async () => {
    errore('');
    try { const c = await LibreCartella.scegli(); const x = await comE(c); if (!x.campagna) { errore(tr('In quella cartella non c\'è una campagna.')); return; } await passa(c); }
    catch (e) { if (!annullato(e)) errore(e.message); }
  };

  // ---------- l'ultima cartella aperta (solo il «segnalibro»: la campagna resta dov'è) ----------
  const IDB = (() => {
    const apri = () => new Promise((ok, no) => { const r = indexedDB.open('libre-web-master', 1); r.onupgradeneeded = () => r.result.createObjectStore('cartelle'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const fai = (modo, fn) => apri().then(db => new Promise((ok, no) => { const t = db.transaction('cartelle', modo); const r = fn(t.objectStore('cartelle')); t.oncomplete = () => { ok(r && r.result); db.close(); }; t.onerror = () => { no(t.error); db.close(); }; }));
    return { prendi: () => fai('readonly', s => s.get('ultima')).catch(() => null), metti: h => fai('readwrite', s => s.put(h, 'ultima')).catch(() => {}) };
  })();
  let ultima = null;
  if (LibreCartella.disponibile()) IDB.prendi().then(h => {
    if (!h || !h.name) return;
    ultima = h;
    voce($('mwRiapri'), h.name, tr('L\'ultima campagna aperta da questo browser.'));
    $('mwRiapriRiga').hidden = false; vuotoSe();
  });

  // ---------- il sistema di gioco: si sceglie quando nasce la campagna, come nell'app ----------
  let sistemi = null;
  const dalSito = async f => { const r = await LOCALE.fetchSito('sistemi/' + f); if (!r.ok) throw new Error(tr('Non trovo i file del sistema sul sito')); return new Uint8Array(await r.arrayBuffer()); };
  async function leggiSistemi() {
    if (sistemi) return sistemi;
    const indice = JSON.parse(decod.decode(await dalSito('indice.json'))), l = [];
    for (const id of Object.keys(indice)) { const j = JSON.parse(decod.decode(await dalSito(id + '/sistema.json'))); l.push({ id, nome: j.nome || id, file: indice[id].file || [] }); }
    return (sistemi = l);
  }
  async function disegnaSistemi() {
    const box3 = $('mwSis');
    if (box3.childElementCount) return;
    let l; try { l = await leggiSistemi(); } catch { return; }
    if (box3.childElementCount) return;
    box3.append(el('span', '', tr('Sistema di gioco')));
    const op = (val, tit, sotto, scelto) => {
      const lab = el('label'), i = el('input'), t = el('span'), b = el('b'), sm = el('small');
      i.type = 'radio'; i.name = 'mwSistema'; i.value = val; i.checked = scelto; b.textContent = tit; sm.textContent = sotto;
      t.append(b, sm); lab.append(i, t); box3.append(lab); return { i, t };
    };
    const SRD = { 'dnd5e-2014': 'Regole e contenuti dell\'SRD 5.1', 'dnd5e-2024': 'Regole e contenuti dell\'SRD 5.2' };
    const pronti = l.filter(x => x.id !== 'vuoto');
    pronti.forEach((x, k) => op(x.id, x.nome, SRD[x.id] ? tr(SRD[x.id]) : '', !k));
    const p = op('personalizzato', tr('Sistema personalizzato'), tr('Parte da uno vuoto o da una copia. Lo modifichi dal tavolo.'), false);
    const sel = el('select'); sel.id = 'mwSisDa'; sel.setAttribute('aria-label', tr('Da dove parte il sistema personalizzato'));
    sel.append(new Option(tr('Vuoto'), 'vuoto'), ...pronti.map(x => new Option(tr('Copia di {nome}', { nome: x.nome }), x.id)));
    sel.onchange = () => { p.i.checked = true; };
    p.t.append(sel);
  }
  async function mettiSistema(c, m) {
    const scelto = document.querySelector('input[name="mwSistema"]:checked');
    if (!scelto) return;                       // la prova e le campagne senza scelta: come prima
    const l = await leggiSistemi(), mio = scelto.value === 'personalizzato';
    const x = l.find(y => y.id === (mio ? $('mwSisDa').value : scelto.value));
    if (!x) return;
    if (!mio) { m.sistema = { id: x.id, nome: x.nome }; return; }
    for (const f of x.file) await c.scrivi('sistema/' + f, await dalSito(x.id + '/' + f));
    const j = JSON.parse(decod.decode(await c.leggi('sistema/sistema.json')));
    j.id = 'personalizzato'; j.nome = j.nome + ' (personalizzato)';
    await c.scrivi('sistema/sistema.json', JSON.stringify(j, null, 2));
    m.sistema = { id: 'personalizzato', nome: j.nome };
  }

  // ---------- com'è fatta la cartella scelta ----------
  async function comE(c) {
    const voci = (await c.elenca('')).filter(x => x.name !== '.DS_Store');
    const campagna = voci.some(x => !x.dir && x.name === 'campagna.json') || voci.some(x => x.dir && x.name === 'data');
    return { campagna, vuota: !voci.length };
  }
  async function preparaNuova(c, nome) {
    const m = { nome: nome || c.nome, programma: 'LIBRE VTT', creata: new Date().toISOString() };
    if (!await c.esiste('campagna.json')) await mettiSistema(c, m);
    if (!await c.esiste('campagna.json')) await c.scrivi('campagna.json', JSON.stringify(m, null, 2));
    await c.creaDir('data'); await c.creaDir('data/assets'); await c.creaDir('assets');
    // lo sfondo di benvenuto, come nelle campagne nuove dell'app
    if (!await c.esiste('assets/Sfondi/main.webp')) {
      const en = window.LIBRE_I18N && LIBRE_I18N.lingua === 'en';
      for (const f of en ? ['main-en.webp', 'main.webp'] : ['main.webp']) {
        try { const r = await LOCALE.fetchSito('assets/Sfondi/' + f + '?dal-sito=1'); if (r.ok) { await c.scrivi('assets/Sfondi/main.webp', new Uint8Array(await r.arrayBuffer())); break; } } catch {}
      }
    }
  }
  const nomeCartella = n => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, 60);

  // ---------- aprire ----------
  let inAttesaStrana = null;
  async function apri(c, nuova, nome) {
    occupato(true); errore('');
    try {
      if (!nuova) {
        const x = await comE(c);
        if (!x.campagna && !x.vuota && inAttesaStrana !== c) {
          inAttesaStrana = c;
          $('mwStranaTesto').textContent = tr('La cartella «{n}» non sembra una campagna di LIBRE VTT (non ha data/ né campagna.json). Se la usi, ci aggiungo i file della campagna accanto a quelli che ci sono.', { n: c.nome });
          $('mwStrana').hidden = false;
          return;
        }
        if (!x.campagna) nuova = true;
      }
      inAttesaStrana = null; $('mwStrana').hidden = true;
      if (nuova) await preparaNuova(c, nome);
      const t = await LibrePassaWeb.testimone(c);
      if (t && t.passata) {
        if (!confirm(t.passata.a
          ? tr('Questa campagna è passata a {a}. Riprenderla qui?\n\nDa adesso è una campagna per conto suo: le modifiche fatte sull\'altro dispositivo non arrivano qui.', { a: t.passata.a })
          : tr('Il passaggio di questa campagna non è stato confermato. Controlla che sull\'altro dispositivo risulti passata. Riprenderla qui?'))) return;
        await LibrePassaWeb.riprendi(c);
      }
      await avvia(c);
    } catch (e) {
      console.error(e);
      errore(tr('Non sono riuscito ad aprire la campagna:') + ' ' + (e && e.message || e));
    } finally { occupato(false); }
  }
  $('mwStranaOk').onclick = () => { if (inAttesaStrana) apri(inAttesaStrana); };
  $('mwStranaNo').onclick = () => { inAttesaStrana = null; $('mwStrana').hidden = true; $('mwCartella').click(); };
  const annullato = e => e && (e.name === 'AbortError' || /abort/i.test(e.message || ''));
  $('mwCartella').onclick = async () => {
    errore('');
    let c; try { c = await LibreCartella.scegli(); } catch (e) { if (!annullato(e)) errore(e.message); return; }
    IDB.metti(c.handle);
    apri(c);
  };
  $('mwRiapri').onclick = async () => {
    if (!ultima) return;
    errore('');
    try {
      const ok = (await ultima.queryPermission({ mode: 'readwrite' })) === 'granted' || (await ultima.requestPermission({ mode: 'readwrite' })) === 'granted';
      if (!ok) { errore(tr('Il browser non ha dato il permesso di usare la cartella.')); return; }
      apri(LibreCartella.daHandle(ultima));
    } catch (e) { errore(tr('Non trovo più la cartella: sceglila di nuovo.') + ' (' + e.message + ')'); }
  };
  $('mwNuova').onclick = () => { $('mwNome').hidden = false; vuotoSe(); disegnaSistemi(); $('mwNomeIn').value = ''; $('mwNomeIn').focus(); };
  $('mwNomeNo').onclick = () => { $('mwNome').hidden = true; vuotoSe(); };
  $('mwIndietro').onclick = () => { if (incorniciato) alPadre({ libre: 'master-home', aperta: false }); else location.href = '../gioca-ora/'; };
  // dove il browser ha le cartelle ma non le lascia usare (e non lo dice): la strada del browser c'è sempre
  $('mwNomeBrowser').hidden = !(LibreCartella.disponibile() && LibreCartella.nelBrowserDisponibile());
  $('mwNomeBrowser').onclick = async () => {
    const nome = nomeCartella($('mwNomeIn').value);
    if (nome.length < 2) { errore(tr('Scrivi un nome di almeno due lettere.')); $('mwNomeIn').focus(); return; }
    errore('');
    try { $('mwNome').hidden = true; apri(await LibreCartella.nuovaNelBrowser(nome), true, nome); } catch (e) { errore(e.message); }
  };
  $('mwNomeIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('mwNomeOk').click(); } });
  $('mwNomeOk').onclick = async () => {
    const nome = nomeCartella($('mwNomeIn').value);
    if (nome.length < 2) { errore(tr('Scrivi un nome di almeno due lettere.')); $('mwNomeIn').focus(); return; }
    errore('');
    if (!LibreCartella.disponibile()) {
      $('mwNome').hidden = true;
      try { apri(nelBrowser ? await LibreCartella.nuovaNelBrowser(nome) : LibreCartella.vuota(nome), true, nome); } catch (e) { errore(e.message); }
      return;
    }
    let dove;
    try { dove = await window.showDirectoryPicker({ id: 'libre-vtt-campagne', mode: 'readwrite' }); }
    catch (e) {
      if (annullato(e)) return;
      // il browser rifiuta le cartelle (succede su console e in certi browser): la campagna si tiene nel browser
      if (LibreCartella.nelBrowserDisponibile()) { $('mwNome').hidden = true; try { apri(await LibreCartella.nuovaNelBrowser(nome), true, nome); } catch (e2) { errore(e2.message); } return; }
      errore(e.message); return;
    }
    try {
      if (dove.requestPermission && (await dove.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error(tr('Il browser non ha dato il permesso di scrivere nella cartella.'));
      let h;
      try { await dove.getDirectoryHandle(nome); errore(tr('Lì c\'è già una cartella «{n}»: scegli un altro nome o un altro posto.', { n: nome })); return; } catch {}
      h = await dove.getDirectoryHandle(nome, { create: true });
      IDB.metti(h);
      $('mwNome').hidden = true;
      apri(LibreCartella.daHandle(h), true, nome);
    } catch (e) { errore(e.message); }
  };
  // «Cosa vuoi fare?» (tappe.js): la cripta di prova sta solo in memoria, non tocca nessuna campagna
  window.LIBRE_APRI_STRADA = async k => {
    if (k === 'entro' && incorniciato) { alPadre({ libre: 'master-unisciti' }); return; }
    if (k === 'entro') { location.href = location.pathname + location.search.replace(/[?&](master|strada)(=[^&]*)?/g, '').replace(/^&/, '?'); return; }
    if (k === 'tappe') { $('mwNuova').onclick(); $('mwNomeIn').value = tr('La mia prima sessione'); return; }
    occupato(true); errore('');
    try {
      const prendi = async f => new Uint8Array(await (await LOCALE.fetchSito('condiviso/demo/' + f)).arrayBuffer());
      const c = LibreCartella.vuota(tr('La cripta nel bosco'));
      await c.scrivi('data/board.json', await prendi('cripta-nel-bosco.json'));
      await c.scrivi('assets/Sfondi/La_cripta_nel_bosco.webp', await prendi('cripta-nel-bosco.webp'));
      window.LIBRE_PROVA = true;        // per provare non si chiede il nome
      await apri(c);
      if (!solo) $('mwTavolo').click();            // è una prova: niente codice da mandare, si va dritti al tavolo
    } catch (e) { errore(e.message); }
    occupato(false);
  };
  $('mwZip').onclick = () => $('mwZipFile').click();
  $('mwZipFile').onchange = async () => {
    const f = $('mwZipFile').files[0];
    $('mwZipFile').value = '';
    if (!f) return;
    occupato(true); errore('');
    let c;
    try { c = nelBrowser ? await LibreCartella.daZipNelBrowser(f) : await LibreCartella.daZip(f); }
    catch (e) { occupato(false); errore(tr('Non riesco a leggere il .zip:') + ' ' + e.message); return; }
    occupato(false);
    apri(c);
  };

  // ======================= la partita =======================
  async function avvia(c) {
    C = c;
    // il nome della cartella: i plugin ad accesso completo del catalogo si applicano solo dopo una conferma che lo nomini
    window.LIBRE_WEB_CARTELLA = () => C ? { nome: String(C.nome || ''), tipo: C.tipo } : null;
    window.dispatchEvent(new Event('libre-cartella'));
    try { nomeCampagna = String((JSON.parse(decod.decode(await C.leggi('campagna.json') || cod.encode('{}'))) || {}).nome || C.nome || '').slice(0, 80); } catch { nomeCampagna = C.nome || ''; }
    await caricaDati();
    chiave = await chiaveCampagna(false);
    const relayUrl = await indirizzoRelay();
    relayHost = creaRelay({
      entra(x) { x.id = motore.nuovoId(); x.token = ''; x.name = ''; x.role = 'player'; x.peer = null; x.onRaw = raw => motore.onMessage(x, raw); motore.attach(x); },
      esce(x) { motore.detach(x); },
      avvisa(s) { statoRelay(s); if (motore) motore.panelPush({ t: 'relay', relay: s }); }
    });
    motore = window.LibreMotore({
      modo: 'host',
      Buffer: NODE.Buffer, crypto: NODE.crypto,
      LUCE: window.LUCE_CALCOLO, VERS: window.VERSIONI, CALCOLO: window.CALCOLO, SVG: window.SVG_PULITO,
      dimensioniImmagine: window.DimensioniImmagine.dimensioniImmagine, jsonConManuale: ManualiVoci.jsonConManuale, èManuale: ManualiVoci.èManuale,
      file: FILE,
      yjs: () => (window.LibreEditorDoc && window.LibreEditorDoc.yjs) || null,      // i documenti condivisi: le funzioni di Yjs dell'editor (già nella pagina)
      env: { CAMPAGNA_NOME: nomeCampagna },
      pannello: alPannello,
      avviatore: cosa => { if (cosa === 'cambia-codice') cambiaCodice(); },
      relay: () => relayHost,
      sessionId: () => chiave && chiave.codice
    });
    window.LIBRE_MOTORE = motore;              // (per le prove e per chi vuole guardare dentro dalla console)
    setInterval(() => { try { motore.battito(); } catch (e) { console.error(e); } }, 5000);
    LOCALE.pronto(LibreTavoloLocale(C, { deposito, sync: tuttoScritto, ricarica: ricaricaDaCartella }));
    rispondiMotore(motore);
    if (solo) { /* da solo: la partita non si apre a nessuno */ }
    else if (relayUrl) relayHost.avvia(relayUrl);
    else statoRelay({ attivo: false, errore: 'Questo sito non ha un relay: i giocatori non possono entrare.' });
    // la schermata «partita aperta»
    $('mwApri').hidden = true; $('mwAperta').hidden = false;
    $('mwTitolo').textContent = nomeCampagna || tr('Campagna');
    $('mwMemoria').hidden = C.tipo !== 'memoria';
    $('mwNelBrowser').hidden = C.tipo !== 'browser';
    if (C.tipo !== 'disco' && !TOOLS.some(x => x.id === 'salva')) registerTool('salva', salvaBox, salvaBtn, 'Salva la campagna (.zip)');
    if (!solo) mostraCodice();
    // per «Continua» nella home di «Gioca ora»
    if (C.tipo !== 'memoria') ls.set('libre-web-ultima-master', JSON.stringify({ nome: nomeCampagna || C.nome, cartella: C.nome, tipo: C.tipo, solo, t: Date.now() }));
    promemoriaZip();
    document.title = (nomeCampagna ? nomeCampagna + ' · ' : '') + 'LIBRE VTT';
    if (solo) $('mwTavolo').click();
    else $('mwTavolo').focus();
  }
  // Una campagna tenuta nel browser (o in memoria) sparisce se i dati del browser si cancellano, backup compresi:
  // dopo più di 7 giorni dall'ultimo .zip scaricato lo si ricorda (il conto parte dalla prima volta che la si apre).
  const CHIAVE_ZIP = 'libre-web-zip-ultimo', SETTE_GIORNI = 7 * 24 * 3600 * 1000;
  function ultimiZip(nuovi) {
    let m = {}; try { m = JSON.parse(localStorage.getItem(CHIAVE_ZIP) || '{}') || {}; } catch {}
    if (nuovi) { Object.assign(m, nuovi); try { localStorage.setItem(CHIAVE_ZIP, JSON.stringify(m)); } catch {} }
    return m;
  }
  function promemoriaZip() {
    if (!C || C.tipo === 'disco') return;
    const k = nomeCampagna || C.nome || '', m = ultimiZip();
    if (!m[k]) { ultimiZip({ [k]: Date.now() }); return; }
    if (Date.now() - m[k] > SETTE_GIORNI) {
      netSay(tr('Sono passati più di 7 giorni dall\'ultimo .zip di «{n}». I dati del browser possono andare persi, backup compresi: premi «Salva la campagna (.zip)» per scaricarne uno.', { n: k }), 'warn');
      ultimiZip({ [k]: Date.now() - SETTE_GIORNI + 24 * 3600 * 1000 });      // lo si ricorda di nuovo fra un giorno
    }
  }
  function mostraCodice() {
    $('mwCodice').textContent = codiceIntero();
    alPadre({ libre: 'master-aperta', nome: nomeCampagna || tr('Campagna'), codice: codiceIntero() });
  }
  function statoRelay(s) {
    const el = $('mwRelay');
    el.className = 'stato' + (s.collegato ? ' ok' : s.errore && !s.attivo ? ' no' : '');
    el.textContent = s.collegato ? tr('Collegato: i giocatori possono entrare.') : s.errore ? tr(s.errore) : tr('Apro la partita ai giocatori…');
    // al tavolo: un avviso solo quando il collegamento cade o torna
    if (box.hidden) {
      if (s.collegato && statoRelay.giu) netSay(tr('Di nuovo collegato: i giocatori possono rientrare.'), 'live');
      else if (!s.collegato && s.errore && !statoRelay.giu) netSay(tr(s.errore), 'warn');
    }
    statoRelay.giu = !s.collegato;
  }
  const copia = async (testo, btn) => {
    try { await navigator.clipboard.writeText(testo); const t = btn.textContent; btn.textContent = tr('Copiato'); setTimeout(() => { btn.textContent = t; }, 1400); }
    catch { const r = document.createRange(); r.selectNodeContents($('mwCodice')); getSelection().removeAllRanges(); getSelection().addRange(r); }
  };
  $('mwCopia').onclick = () => copia(codiceIntero(), $('mwCopia'));
  $('mwCopiaLink').onclick = () => copia(new URL('./#' + codiceIntero(), location.href).href.replace(/\?[^#]*/, ''), $('mwCopiaLink'));
  $('mwTavolo').onclick = () => { box.hidden = true; alPadre({ libre: 'master-fase', tavolo: true }); rispondiTavolo(); if (window.LibreMapConsegna) LibreMapConsegna.controlla(); };

  // ---------- salvare (.zip) e uscire ----------
  let salvataInMemoria = 0;
  salvaBtn.onclick = async () => {
    if (!C) return;
    salvaBtn.disabled = true;
    try {
      await tuttoScritto();
      const blob = await C.zip();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (nomeCartella(nomeCampagna) || 'campagna') + '.zip';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      C.modificata = false; salvataInMemoria = Date.now();
      ultimiZip({ [nomeCampagna || C.nome || '']: Date.now() });
    } catch (e) { netSay(tr('Non sono riuscito a preparare il .zip:') + ' ' + e.message, 'warn'); }
    finally { salvaBtn.disabled = false; }
  };
  addEventListener('beforeunload', e => {
    if (!C) return;
    if (pendenti.size) svuota();
    if (pendenti.size || scrivendo || (C.tipo === 'memoria' && C.modificata)) { e.preventDefault(); e.returnValue = ''; }
  });
  function avvisoScrittura() {
    if (erroreScrittura) netSay(tr('Non riesco a salvare nella cartella della campagna: riprovo. ({e})', { e: erroreScrittura.message || erroreScrittura }), 'warn');
    else netSay(tr('Salvataggio nella cartella di nuovo a posto.'), 'live');
  }

  // ---------- i link del tavolo: la home è il sito, il pannello si apre qui ----------
  const porta = $('netPortIn'); if (porta && porta.closest('label')) porta.closest('label').hidden = true;
  // dentro «Gioca ora» (iframe) «home» non cambia pagina: dice alla pagina di mostrare la sua home (la partita,
  // se ce n'è una, resta accesa)
  const esci = e => { if (e) e.preventDefault(); alPadre({ libre: 'master-home', aperta: !!C, solo }); };
  for (const a of [$('netHome'), $('sceneHome')]) {
    if (!a) continue;
    a.href = '../gioca-ora/'; a.hidden = false; a.removeAttribute('target');
    if (incorniciato) a.addEventListener('click', esci, true);
  }
  const pn = $('netPanel');
  if (pn) { pn.removeAttribute('target'); pn.href = 'pannello.html'; pn.addEventListener('click', apriPannello, true); }
  // dalla schermata «partita aperta» si torna alla home senza entrare al tavolo
  if (incorniciato) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = tr('Torna alla home'); b.onclick = esci;
    $('mwFondo').append(b);
  }
  // «Continua» dalla home: si riapre l'ultima campagna (se la cartella non ha più il permesso, resta «Riapri»)
  const continua = new URLSearchParams(location.search).get('continua');
  if (continua) (async () => {
    try {
      const u = JSON.parse(ls.get('libre-web-ultima-master') || 'null');
      if (!u) return;
      if (continua === 'browser') {
        const x = (await LibreCartella.salvate()).find(s => s.nome === u.cartella);
        if (x) apri(await LibreCartella.apriSalvata(x.id));
      } else {
        const h = await IDB.prendi();
        if (h && h.name === u.cartella && (await h.queryPermission({ mode: 'readwrite' })) === 'granted') apri(LibreCartella.daHandle(h));
      }
    } catch (e) { errore(e.message); }
  })();
  // il master non si scollega da sé stesso: «Ricollegati» riapre il collegamento finto
  window.libreWebMasterSchermata = () => { box.hidden = false; alPadre({ libre: 'master-fase', tavolo: false }); };
})();
