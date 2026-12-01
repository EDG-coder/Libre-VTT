// Solo nella versione sito web (costruisci.mjs lo mette prima di tutti gli altri script del tavolo).
// Sul sito non c'è il programma: le richieste al suo server (api/…, sistema/…, compendio/… della
// campagna) rispondono subito «non c'è», senza andare in rete, e il tavolo usa quello che ha già
// (salvataggio nel browser, sistema e compendio di base).
// Con ?master nell'indirizzo invece si conduce dal browser (gioca/master-web.js): quelle richieste le fa la
// cartella della campagna scelta dal master (gioca/tavolo-locale.js), appena è aperta.
window.LIBRE_WEB = true;
window.LIBRE_WEB_VERSIONE = '__VERSIONE__';
window.LIBRE_WEB_MASTER = (() => { try { return new URLSearchParams(location.search).has('master'); } catch { return false; } })();
(function () {
  const originale = window.fetch.bind(window);
  const SOLO_PROGRAMMA = /^(api|sistema|compendio)\//;
  // del master: tutto quello che nell'app darebbe il server del tavolo
  const DEL_MASTER = /^(api\/|asset\/[a-f0-9]{64}$|assets\/|musica\/|suoni\/|compendio\/|sistema\/)/;
  let risolvi;
  // master-web.js chiama LIBRE_LOCALE.pronto(tavolo) quando la cartella è aperta; fino ad allora le richieste aspettano
  const locale = window.LIBRE_LOCALE = { tavolo: null, fetchSito: originale, attesa: new Promise(r => { risolvi = r; }), pronto(t) { locale.tavolo = t; risolvi(t); } };
  window.fetch = function (risorsa, opzioni) {
    try {
      const u = new URL(typeof risorsa === 'string' || risorsa instanceof URL ? String(risorsa) : risorsa.url, location.href);
      const base = new URL('./', location.href);
      if (u.origin === base.origin && u.pathname.startsWith(base.pathname)) {
        const rel = decodeURIComponent(u.pathname.slice(base.pathname.length));
        if (window.LIBRE_WEB_MASTER && DEL_MASTER.test(rel)) {
          const req = new Request(risorsa instanceof Request ? risorsa : u.href, opzioni);
          return locale.attesa.then(t => t.rispondi(req));
        }
        if (SOLO_PROGRAMMA.test(rel)) return Promise.resolve(new Response('', { status: 404, statusText: 'Versione web' }));
      }
    } catch {}
    return originale(risorsa, opzioni);
  };
})();
