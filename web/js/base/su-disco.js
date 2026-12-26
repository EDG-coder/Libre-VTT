// ---------- Quello che sta nel browser, anche su disco (lato server: server/dati-utente.js) ----------
// Il profilo del browser si può perdere (cancellato, computer nuovo, un altro browser, un'altra porta). Con il
// programma, progetti del map maker e immagini «Miei» vanno nella campagna; preferenze, memoria dei plugin,
// dadi e suonerie nella cartella dell'utente. Il disco comanda; il browser resta com'era (niente si cancella).
// Sul sito e aprendo il file a mano non c'è un server: SuDisco non esiste e tutto resta nel browser.
// Va caricato per primo: le preferenze si leggono già mentre partono gli altri script.
(function () {
  'use strict';
  try { if (/[?&]vista=/.test(location.search) || sessionStorage.getItem('uffa-vista') === '1') return; } catch {}   // la vista giocatore non salva

  const chiedi = url => { try { const x = new XMLHttpRequest(); x.open('GET', url, false); x.send(); return x.status === 200 ? x.responseText : null; } catch { return null; } };
  let dati = null;
  try { dati = JSON.parse(chiedi('api/dati')); } catch {}
  if (!dati) return;

  // ---------- scritture: in fila per indirizzo, così l'ultima arriva per ultima ----------
  const code = new Map();
  function manda(url, metodo, body) {
    const piccolo = !body || (body.size !== undefined ? body.size : body.length * 3) < 60000;   // oltre, keepalive non è ammesso
    const fai = () => fetch(url, { method: metodo, body, keepalive: piccolo, headers: typeof body === 'string' ? { 'Content-Type': 'application/json' } : undefined })
      .then(r => r.ok, () => false);
    const p = (code.get(url) || Promise.resolve()).then(fai);
    code.set(url, p);
    return p;
  }

  const ls = window.localStorage;
  const metti = Storage.prototype.setItem, leva = Storage.prototype.removeItem;

  // ---------- preferenze e memoria dei plugin ----------
  // quelle di questo programma; non i progetti del map maker (stanno nella campagna), l'identità in rete (è già su disco) e le cose del sito
  const mia = k => /^(libre-|libre_|vtt-help|uffa-side-w$|uffa-chatNascosti$|uffa-tiro-)/.test(k) && !/^libre-(map-maker(:|$)|map-maker-pagina|su-disco|web-|sessione$)/.test(k);
  if (dati.ls) {
    let attesa = {}, t = 0;
    const invia = () => { clearTimeout(t); if (!Object.keys(attesa).length) return; const b = JSON.stringify(attesa); attesa = {}; manda('api/dati/ls', 'PUT', b); };
    const segna = (k, v) => { attesa[k] = v; clearTimeout(t); t = setTimeout(invia, 400); };
    try {
      for (const [k, v] of Object.entries(dati.ls)) if (mia(k)) try { metti.call(ls, k, v); } catch {}
      for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (mia(k) && !(k in dati.ls)) segna(k, ls.getItem(k)); }   // quelle di prima
    } catch {}
    Storage.prototype.setItem = function (k, v) { metti.call(this, k, v); if (this === ls && mia(String(k))) segna(String(k), String(v)); };
    Storage.prototype.removeItem = function (k) { leva.call(this, k); if (this === ls && mia(String(k))) segna(String(k), null); };
    addEventListener('pagehide', invia);
  }

  // ---------- progetti del map maker ----------
  const urlProgetto = id => 'api/dati/progetto?id=' + encodeURIComponent(id || '');
  const inSospeso = chiave => 'libre-su-disco:' + chiave;           // scritto nel browser ma non ancora confermato su disco
  const progetto = {
    /** il testo del progetto: quello del disco; quello del browser se il disco non l'ha ancora */
    leggi(id, chiave) {
      let b = null, sospeso = false;
      try { b = ls.getItem(chiave); sospeso = !!ls.getItem(inSospeso(chiave)); } catch {}
      if (sospeso && b) { progetto.salva(id, chiave, b); return b; }
      const d = chiedi(urlProgetto(id));
      return d && d !== 'null' ? d : b;
    },
    salva(id, chiave, testo) {
      const segno = Date.now() + ':' + Math.random();
      try { metti.call(ls, inSospeso(chiave), segno); } catch {}
      return manda(urlProgetto(id), 'PUT', testo).then(ok => {
        try { if (ok && ls.getItem(inSospeso(chiave)) === segno) leva.call(ls, inSospeso(chiave)); } catch {}
        return ok;
      });
    },
    togli(id, chiave) { try { leva.call(ls, inSospeso(chiave)); } catch {} return manda(urlProgetto(id), 'DELETE'); }
  };

  // ---------- immagini «Miei» ----------
  const urlMio = id => 'api/dati/mio?id=' + encodeURIComponent(id);
  const miei = {
    async lista() { try { return (await (await fetch('api/dati/miei')).json()).miei || []; } catch { return []; } },
    salva: (a, migra) => manda(urlMio(a.id) + (migra ? '&migra=1' : ''), 'PUT', JSON.stringify(a)),
    togli: id => manda(urlMio(id), 'DELETE')
  };

  // ---------- file grandi della cartella dell'utente (dadi, suonerie) ----------
  const urlFile = (a, k) => 'api/dati/file?a=' + a + (k ? '&k=' + encodeURIComponent(k) : '');
  const file = dati.ls ? {
    async lista(a) { try { return (await (await fetch(urlFile(a))).json()).voci || []; } catch { return []; } },
    async leggi(a, k) { try { const r = await fetch(urlFile(a, k)); return r.ok ? await r.arrayBuffer() : null; } catch { return null; } },
    salva: (a, k, blob, nome, tipo) => manda(urlFile(a, k) + '&nome=' + encodeURIComponent(nome || '') + '&tipo=' + encodeURIComponent(tipo || ''), 'PUT', new Blob([blob])),
    togli: (a, k) => manda(urlFile(a, k), 'DELETE')
  } : null;

  window.SuDisco = { progetto, miei, file, attendi: () => Promise.all(code.values()) };

  // ---------- il passaggio: al primo avvio del tavolo, quello che c'è già va su disco senza aprire niente ----------
  async function passaggio() {
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i), m = /^libre-map-maker(?::([a-z0-9]+))?$/i.exec(k);
      if (m) await manda(urlProgetto(m[1]) + '&migra=1', 'PUT', ls.getItem(k));
    }
    const db = await new Promise(ok => {
      const r = indexedDB.open('libre-map-maker', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('miei', { keyPath: 'id' });       // come in map-maker.js
      r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
    });
    if (!db) return;
    const tutte = await new Promise(ok => { const q = db.transaction('miei').objectStore('miei').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); });
    db.close();
    for (const a of tutte) await miei.salva(a, true);
  }
  if (!document.documentElement.classList.contains('mm-finestra')) addEventListener('load', () => passaggio().catch(() => {}));
})();
