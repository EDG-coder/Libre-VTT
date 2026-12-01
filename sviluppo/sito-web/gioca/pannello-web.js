// Solo sul sito: il pannello della sessione (pannello.html, una copia di web/panel.html fatta da costruisci.mjs) per
// il master che conduce dal browser. Nell'app il pannello parla col server di gioco (/api/…, /api/events); qui il
// «server» è la pagina del tavolo che l'ha aperto (master-web.js): stesse domande, stesse risposte, senza rete.
(function () {
  'use strict';
  const master = () => { try { const o = window.opener; return o && !o.closed && typeof o.libreMasterApi === 'function' ? o : null; } catch { return null; } };
  const originale = window.fetch.bind(window);
  window.fetch = async function (risorsa, opzioni = {}) {
    const u = new URL(typeof risorsa === 'string' || risorsa instanceof URL ? String(risorsa) : risorsa.url, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith('/api/')) return originale(risorsa, opzioni);
    const m = master();
    if (!m) { avviso(); return new Response(JSON.stringify('La pagina della partita non c\'è più.'), { status: 503, headers: { 'Content-Type': 'application/json' } }); }
    let corpo = {};
    if (opzioni.body) { try { corpo = JSON.parse(String(opzioni.body)); } catch {} }
    const r = m.libreMasterApi(u.pathname, corpo);
    return new Response(JSON.stringify(r.dati), { status: r.codice, headers: { 'Content-Type': 'application/json' } });
  };
  // le novità in diretta: la pagina della partita chiama la funzione data qui (se la pagina si ricarica, ci si riaggancia)
  window.EventSource = class {
    constructor() {
      this.onmessage = null; this.onerror = null; this.readyState = 1;
      let agganciata = null, via = null;
      const ricevi = d => { if (typeof this.onmessage === 'function') this.onmessage({ data: d }); };
      const aggancia = () => {
        const m = master();
        if (!m) { agganciata = null; return; }
        if (m.libreMasterAscolta !== agganciata) { agganciata = m.libreMasterAscolta; via = m.libreMasterAscolta(ricevi); }
      };
      aggancia();
      setInterval(aggancia, 3000);
      addEventListener('pagehide', () => { try { via && via(); } catch {} });
    }
    close() {}
  };
  let avvisato = false;
  function avviso() {
    if (avvisato || !document.body) return;
    avvisato = true;
    const d = document.createElement('div');
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:sticky;top:0;z-index:10;background:#5a2330;color:#fff;padding:10px 14px;font:15px system-ui,sans-serif';
    d.textContent = (window.tr || (s => s))('Questo pannello va aperto dal tavolo della partita (Impostazioni › Sessione): da solo non sa niente.');
    document.body.prepend(d);
  }
  addEventListener('DOMContentLoaded', () => { if (!master()) avviso(); });
})();
