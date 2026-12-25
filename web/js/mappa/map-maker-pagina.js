// ---------- Il map maker come pagina a sé (sul sito: /mapmaker/) ----------
// «Usala in Libre VTT»: la mappa si mette da parte in questo browser e la riprende il tavolo del sito
// (sviluppo/sito-web/gioca/mappa-consegna.js), oppure si scarica per l'app.
(function () {
  const T = window.tr || (s => s);
  const DB = 'libre-map-maker-consegna';
  const db = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function metti(consegna) {
    const d = await db();
    try { await new Promise((ok, no) => { const t = d.transaction('m', 'readwrite'); t.objectStore('m').put(consegna, 'mappa'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); }
    finally { d.close(); }
  }

  function usa(api) {
    const radice = api.radice(), el = api.el, sito = document.documentElement.classList.contains('mm-sito');
    const vecchio = radice.querySelector('.mmCopie'); if (vecchio) vecchio.remove();
    const nome = () => api.P.nome || T('Mappa');
    const nelSito = async () => {
      try {
        await metti({ testo: JSON.stringify(api.uvtt(true)), progetto: api.progetto(), nome: nome(), quando: Date.now() });
        location.href = new URL('./?master', document.baseURI).href;
      } catch { api.avviso(T('Non riesco a passare la mappa al tavolo: scarica il file .dd2vtt e trascinalo sulla mappa.')); }
    };
    const scarica = () => api.scarica(new Blob([JSON.stringify(api.uvtt())], { type: 'application/json' }), api.nomeFile() + '.dd2vtt');
    const box = el('div', { class: 'mmCopie mmUsa', role: 'dialog', 'aria-label': T('Usala in Libre VTT') },
      el('div', { class: 'mmCopieTesta' }, el('h4', { text: T('Usala in Libre VTT') }), el('button', { type: 'button', class: 'mmIcona', title: T('Chiudi'), 'aria-label': T('Chiudi'), onclick: () => box.remove() }, api.ico('chiudi'))),
      sito ? el('p', { class: 'mmNota', text: T('Apre il tavolo di questo sito: scegli una campagna (o creane una) e la mappa diventa una scena con muri, porte e luci.') }) : null,
      sito ? el('button', { type: 'button', class: 'mmPrimario', onclick: nelSito }, el('span', { text: T('Aprila nel tavolo del sito') })) : null,
      el('p', { class: 'mmNota', text: T('Per l\'app (o un altro tavolo virtuale): scarica il file e trascinalo sulla mappa.') }),
      el('button', { type: 'button', onclick: scarica }, el('span', { text: T('Scarica il file .dd2vtt') })));
    radice.append(box);
  }

  window.LibreMapPagina = { usa };
})();
