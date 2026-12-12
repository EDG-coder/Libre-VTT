// Tema chiaro / scuro della pagina: parte da quello del sistema, il pulsante lo cambia e la scelta resta in questo browser.
// Sta nel <head>, senza defer: il tema scelto si applica prima del primo disegno (niente lampo).
(function () {
  var K = 'libre-tema', r = document.documentElement, t = '';
  try { t = localStorage.getItem(K) || ''; } catch (e) {}
  if (t === 'light' || t === 'dark') r.setAttribute('data-tema', t);
  function attuale() {
    var s = r.getAttribute('data-tema');
    if (s === 'light' || s === 'dark') return s;
    return window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  function colore(m) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', m === 'light' ? '#f4f6f8' : '#12151c');
  }
  var tr = { it: { light: 'Tema chiaro: passa allo scuro', dark: 'Tema scuro: passa al chiaro' }, en: { light: 'Light theme: switch to dark', dark: 'Dark theme: switch to light' } };
  function etichetta(b, m) {
    var l = window.LIBRE_LINGUA === 'en' ? 'en' : 'it';
    b.setAttribute('data-modo', m); b.setAttribute('aria-label', tr[l][m]); b.title = tr[l][m];
  }
  function crea() {
    var nav = document.querySelector('.testa nav'); if (!nav || document.getElementById('tema')) return;
    var b = document.createElement('button'); b.id = 'tema'; b.type = 'button'; b.className = 'tema';
    var raggi = '';
    for (var i = 0; i < 8; i++) { var a = i * 45 * Math.PI / 180; raggi += '<line x1="' + (12 + 7.6 * Math.cos(a)).toFixed(2) + '" y1="' + (12 + 7.6 * Math.sin(a)).toFixed(2) + '" x2="' + (12 + 9.6 * Math.cos(a)).toFixed(2) + '" y2="' + (12 + 9.6 * Math.sin(a)).toFixed(2) + '"/>'; }
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><mask id="tema-maschera"><rect x="-12" y="-12" width="48" height="48" fill="#fff"/><circle class="taglio" cx="24" cy="0" r="8" fill="#000"/></mask></defs>' +
      '<g mask="url(#tema-maschera)"><circle class="nucleo" cx="12" cy="12" r="5" fill="currentColor"/></g>' +
      '<g class="raggi" stroke="currentColor" stroke-width="2" stroke-linecap="round">' + raggi + '</g></svg>';
    var m = attuale(); etichetta(b, m); colore(m);
    b.addEventListener('click', function () {
      var n = attuale() === 'light' ? 'dark' : 'light';
      r.setAttribute('data-tema', n); try { localStorage.setItem(K, n); } catch (e) {}
      etichetta(b, n); colore(n);
    });
    var lin = document.getElementById('lingua');
    nav.insertBefore(b, lin || null);
    // il cambio di lingua aggiorna il testo del pulsante
    if (lin) lin.addEventListener('click', function () { setTimeout(function () { etichetta(b, attuale()); }, 50); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', crea); else crea();
})();
