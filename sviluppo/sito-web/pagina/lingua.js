// La lingua della pagina, decisa prima che si disegni (questo file sta nel <head>, senza defer): così chi
// legge in inglese vede subito le foto del tavolo in inglese, senza vederle cambiare dopo.
// Le foto con data-foto hanno nell'src quella italiana; in inglese l'src si cambia appena l'<img> compare,
// prima del primo disegno della pagina. Il resto (testi e cambio di lingua col pulsante) lo fa pagina.js.
(function () {
  var l = '', p = location.pathname;
  // /it/ e /eng/ hanno la lingua nell'indirizzo; la pagina senza lingua usa quella scelta o quella del browser
  window.LIBRE_BASE = /\/(it|eng|gioca-ora)\/?(index\.html)?$/.test(p) ? '../' : '';
  if (/\/it\/?(index\.html)?$/.test(p)) l = 'it'; else if (/\/eng\/?(index\.html)?$/.test(p)) l = 'en';
  // ?lang=it|en (i link di /it/ e /eng/ verso le altre pagine): vale e si ricorda
  var q = /[?&]lang=(it|en)\b/.exec(location.search);
  if (!l && q) { l = q[1]; try { localStorage.setItem('libre-lingua', l); } catch (e) {} }
  if (!l) { try { l = localStorage.getItem('libre-lingua') || ''; } catch (e) {} }
  // senza scelta: la prima lingua della lista del browser che conosciamo (it o en), non solo la prima in assoluto
  // (chi ha «tedesco, italiano» vede l'italiano); se nessuna delle due, l'inglese
  if (l !== 'it' && l !== 'en') {
    l = 'en';
    var lista = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ''];
    for (var i0 = 0; i0 < lista.length; i0++) { var c = String(lista[i0] || '').toLowerCase().slice(0, 2); if (c === 'it' || c === 'en') { l = c; break; } }
  }
  window.LIBRE_LINGUA = l;
  document.documentElement.lang = l;
  // il selettore della lingua di tutte le pagine: «IT | EN» con quella in uso evidenziata (un solo pulsante: cambia l'altra)
  window.LIBRE_LINGUA_BOTTONE = function (b, lin) {
    if (!b) return;
    b.textContent = '';
    ['it', 'en'].forEach(function (k, i) {
      if (i) b.appendChild(document.createTextNode(' | '));
      var s = document.createElement('span'); s.textContent = k.toUpperCase(); s.className = k === lin ? 'su' : ''; s.lang = k; b.appendChild(s);
    });
    b.setAttribute('aria-label', lin === 'en' ? 'Language: English. Switch to Italiano' : 'Lingua: italiano. Passa a English');
    b.title = lin === 'en' ? 'Italiano' : 'English';
  };
  if (l !== 'en' || typeof MutationObserver !== 'function') return;
  // il nome si prende dall'elenco qui sotto, mai dalla pagina: nell'src finisce solo un indirizzo scritto qui
  var FOTO = ['bosco', 'cripta', 'scheda'];
  function inglese(img) {
    var nome = null, chiesto = img.getAttribute('data-foto');
    for (var i = 0; i < FOTO.length; i++) if (FOTO[i] === chiesto) nome = FOTO[i];
    if (!nome || img.getAttribute('data-lingua') === 'en') return;
    img.setAttribute('data-lingua', 'en');
    img.setAttribute('src', window.LIBRE_BASE + 'immagini/' + nome + '-en.webp');
  }
  var mo = new MutationObserver(function (lista) {
    for (var i = 0; i < lista.length; i++) for (var j = 0; j < lista[i].addedNodes.length; j++) {
      var n = lista[i].addedNodes[j];
      if (n.nodeName === 'IMG') inglese(n);
      else if (n.querySelectorAll) { var dentro = n.querySelectorAll('img[data-foto]'); for (var k = 0; k < dentro.length; k++) inglese(dentro[k]); }
    }
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', function () {
    mo.disconnect();
    var tutte = document.querySelectorAll('img[data-foto]');
    for (var i = 0; i < tutte.length; i++) inglese(tutte[i]);
  });
})();
