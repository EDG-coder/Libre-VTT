// ---------- Map maker in una finestra a parte (mapmaker.html) ----------
// Prende il tema dal tavolo che l'ha aperta e apre subito l'editor.
(function () {
  try { const t = window.opener && window.opener.document.documentElement.dataset.theme; if (t) document.documentElement.dataset.theme = t; } catch { }
  window.LibreMapMaker.apri();
})();
