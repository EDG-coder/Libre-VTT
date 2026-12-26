// ---------- CSS dei plugin puliti (gli stessi conti sul server e nel browser) ----------
// Lo stile di un plugin non carica niente da internet: chi guarda la mappa non deve farsi vedere da altri siti.
// Via gli @import, e ogni indirizzo di fuori (dentro url() o scritto come testo, che image-set() e le variabili
// accettano) diventa un indirizzo che non porta da nessuna parte. Restano i file del plugin, data: e blob:.
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else radice.CSS_PULITO = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FUGA = /\\(?:([0-9a-f]{1,6})(?:\r\n|[ \t\r\n\f])?|(\r\n|[\s\S]))/gi;
  const carattere = h => { const n = parseInt(h, 16); return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '\ufffd'; };
  /** Come il browser legge un pezzo di testo: caratteri scritti in codice, a capo e spazi compresi. */
  const letto = s => s.replace(FUGA, (_, h, c) => h ? carattere(h) : /^[\r\n\f]/.test(c) ? '' : c).replace(/[\u0000-\u0020]/g, '');
  const diFuori = s => { const t = letto(s); return /^[/\\]{2}/.test(t) || (/^[a-z][a-z0-9+.-]*:/i.test(t) && /^(https?|wss?|ftp|file|javascript|filesystem):/i.test(t)); };

  function pulisci(testo) {
    return String(testo)
      // le lettere scritte in codice tornano lettere: «u\72l(» è «url(»
      .replace(FUGA, (tutto, h, c) => { const l = h ? carattere(h) : c; return /^[a-z]$/i.test(l) && (h || /[g-z]/i.test(l)) ? l : tutto; })
      .replace(/@import[^;]*;?/gi, '/* @import removed */')
      .replace(/(url\(\s*["']?|["'])(?=([^"')]{0,400}))/gi, (tutto, inizio, dopo) => diFuori(dopo) ? inizio + 'about:blank#' : tutto)
      .replace(/expression\s*\(/gi, 'removed(');
  }
  return { pulisci };
});
