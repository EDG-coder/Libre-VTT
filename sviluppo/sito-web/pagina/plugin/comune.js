// Lingua delle pagine «Plugin» secondarie (invia, analizza): data-t / data-p tradotti con pagina-en.js,
// stessa scelta (localStorage «libre-lingua») della pagina Plugin. window.PLG = { t, lingua, su(fn) }.
(function () {
  const EN = window.PAGINA_EN || {};
  const ls = { get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const PLG = window.PLG = { lingua: window.LIBRE_LINGUA === 'en' ? 'en' : 'it', ascolta: [], titoli: {} };
  PLG.t = (s, v) => { let r = PLG.lingua === 'en' ? (EN[s] || s) : s; if (v) for (const k in v) r = r.split('{' + k + '}').join(v[k]); return r; };
  PLG.su = fn => PLG.ascolta.push(fn);
  PLG.applica = () => {
    document.documentElement.lang = PLG.lingua;
    if (PLG.titoli.it) document.title = PLG.titoli[PLG.lingua];
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = PLG.t(el.dataset.t);
    for (const el of document.querySelectorAll('[data-p]')) el.placeholder = PLG.t(el.dataset.p);
    const b = document.getElementById('lingua');
    b.textContent = PLG.lingua === 'en' ? 'IT' : 'EN';
    b.setAttribute('aria-label', PLG.lingua === 'en' ? 'Italiano' : 'English');
    for (const f of PLG.ascolta) f();
  };
  document.addEventListener('DOMContentLoaded', () => {
    PLG.titoli = { it: document.title, en: document.documentElement.dataset.titoloEn || document.title };
    document.getElementById('lingua').addEventListener('click', () => { PLG.lingua = PLG.lingua === 'en' ? 'it' : 'en'; ls.set('libre-lingua', PLG.lingua); PLG.applica(); });
    PLG.applica();
  });
})();
