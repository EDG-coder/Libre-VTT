// Zoom delle immagini della pagina: un clic su una foto (img[data-foto] o img[data-zoom]) la allarga al centro con
// un'animazione che parte dal punto in cui si trova; un clic, Esc o un tocco la riportano al suo posto.
(function () {
  const riduci = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let aperto = null;
  const durata = riduci ? 0 : 320;
  function apri(img) {
    if (aperto) return;
    const da = img.getBoundingClientRect();
    if (!da.width || !img.naturalWidth) return;
    const fondo = document.createElement('div');
    fondo.className = 'zoom-fondo'; fondo.setAttribute('role', 'dialog'); fondo.setAttribute('aria-modal', 'true'); fondo.setAttribute('aria-label', img.alt || '');
    const grande = document.createElement('img');
    grande.className = 'zoom-img'; grande.src = img.currentSrc || img.src; grande.alt = img.alt || ''; grande.decoding = 'async';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'zoom-x'; x.textContent = '✕'; x.setAttribute('aria-label', (document.documentElement.lang === 'en' ? 'Close' : 'Chiudi'));
    fondo.append(grande, x); document.body.append(fondo);
    // dimensione finale: la foto intera dentro lo schermo, con un po' di margine
    const m = 24, W = innerWidth - 2 * m, H = innerHeight - 2 * m, r = img.naturalWidth / img.naturalHeight;
    let w = Math.min(W, H * r, img.naturalWidth * 2), h = w / r;
    const a = { l: (innerWidth - w) / 2, t: (innerHeight - h) / 2, w, h };
    Object.assign(grande.style, { left: a.l + 'px', top: a.t + 'px', width: a.w + 'px', height: a.h + 'px' });
    const trasf = () => `translate(${da.left - a.l}px, ${da.top - a.t}px) scale(${da.width / a.w}, ${da.height / a.h})`;
    grande.style.transformOrigin = '0 0'; grande.style.transform = trasf();
    img.style.visibility = 'hidden';
    grande.getBoundingClientRect();                                   // fissa lo stato di partenza
    fondo.classList.add('su'); grande.style.transition = `transform ${durata}ms cubic-bezier(.2,.8,.2,1)`; grande.style.transform = 'none';
    aperto = { img, fondo, grande, trasf };
    const chiudi = () => {
      if (!aperto) return; const { img, fondo, grande, trasf } = aperto; aperto = null;
      document.removeEventListener('keydown', tasto);
      const rr = img.getBoundingClientRect();                         // l'immagine può essersi spostata (scroll)
      const t2 = `translate(${rr.left - a.l}px, ${rr.top - a.t}px) scale(${rr.width / a.w}, ${rr.height / a.h})`;
      fondo.classList.remove('su'); grande.style.transform = t2;
      setTimeout(() => { img.style.visibility = ''; fondo.remove(); }, durata);
    };
    const tasto = e => { if (e.key === 'Escape') chiudi(); };
    document.addEventListener('keydown', tasto);
    fondo.addEventListener('click', chiudi); x.focus({ preventScroll: true });
  }
  document.addEventListener('click', e => {
    const img = e.target.closest && e.target.closest('img[data-foto], img[data-zoom]');
    if (img) apri(img);
  });
  for (const img of document.querySelectorAll('img[data-foto], img[data-zoom]')) { img.style.cursor = 'zoom-in'; img.tabIndex = 0; img.setAttribute('role', 'button'); img.addEventListener('keydown', e => { if (e.key === 'Enter') apri(img); }); }
})();
