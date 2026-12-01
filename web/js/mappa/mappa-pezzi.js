// ---------- Mappe enormi a pezzi, ad alta risoluzione ----------
// Una mappa più grande di 8192 px di lato (o di 40 megapixel), caricata con la risoluzione degli sfondi su
// «Originale», non diventa un unico WebP (il WebP si ferma a 16383 px, e telefoni e iPad non reggono immagini
// così grandi): si salva
//   - un'anteprima di al massimo 4096 px di lato, nella cartella degli sfondi: è lo sfondo vero e proprio, quello
//     che vedono le versioni vecchie, la miniatura della scena, il colore della pagina e i giocatori da lontano;
//   - i pezzi di 2048 × 2048 px a piena risoluzione, nella cartella «Pezzi_<nome>_<larghezza>x<altezza>».
// Il rettangolo della mappa ha le misure dell'originale (la griglia si allinea come con l'immagine intera).
// Sulla tela della mappa (script.js, disegnaTela) quando si ingrandisce oltre la risoluzione dell'anteprima
// si disegnano sopra i pezzi che si vedono, caricati solo quando servono e tenuti in memoria pochi alla volta.
// Nella scena: bg.pezzi = { w, h, lato, t: [{ url, aid?, gid? }, …] } (riga per riga, da sinistra a destra).
// In rete il master manda i pezzi al deposito della partita un po' alla volta (net.js): finché un pezzo non c'è,
// i giocatori vedono l'anteprima.
(function () {
  'use strict';
  const LATO = 2048, ANTEPRIMA = 4096, SOGLIA_LATO = 8192, SOGLIA_PIXEL = 40e6;
  const touch = () => matchMedia('(pointer: coarse)').matches;
  const MAX_CACHE = () => (touch() ? 12 : 32);             // pezzi decodificati tenuti in memoria
  const IN_VOLO = 4;                                       // pezzi che si scaricano insieme

  const serve = (w, h) => Math.max(w, h) > SOGLIA_LATO || w * h > SOGLIA_PIXEL;
  const colonne = p => Math.ceil(p.w / p.lato), righe = p => Math.ceil(p.h / p.lato);

  async function inBlob(c, q) {
    let b = await new Promise(r => c.toBlob(r, 'image/webp', q));
    if (!b || b.type !== 'image/webp') b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));   // Safari: niente WebP
    if (!b) throw new Error(tr('Non riesco a preparare la mappa a pezzi in questo browser.'));
    return b;
  }

  /**
   * Il file è una mappa enorme? Allora la salva a pezzi e restituisce l'asset dell'anteprima con «pezzi».
   * Altrimenti null (e lo sfondo si salva come sempre). `avviso(testo)` dice a che punto è.
   */
  async function carica(file, nome, avviso) {
    if (typeof createImageBitmap !== 'function' || file.type === 'image/svg+xml') return null;
    let bmp;
    try { bmp = await createImageBitmap(file); }
    catch { throw new Error(tr('Questa immagine è troppo grande per questo browser: prova a ridurla o a usare l\'app per computer.')); }
    try {
      const W = bmp.width, H = bmp.height;
      if (!serve(W, H)) return null;
      const say = t => { try { if (avviso) avviso(t); } catch {} };
      const p = { w: W, h: H, lato: LATO, t: [] }, cols = colonne(p), rows = righe(p), tot = cols * rows;
      // l'anteprima
      const k = ANTEPRIMA / Math.max(W, H), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const ant = await inBlob(c, 0.85);
      c.width = c.height = 0;
      try { await store.addFolder(BG_FOLDER); } catch { /* esiste già */ }
      const rec = await store.add(nome + (ant.type === 'image/webp' ? '.webp' : '.jpg'), BG_FOLDER, ant);
      // la cartella dei pezzi, col nome dell'anteprima (così la si ritrova scegliendo l'anteprima tra gli assets)
      const stem = String(rec.name).replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^[._]+/, '').slice(0, 28) || 'mappa';
      let cartella = '';
      for (let i = 0; i < 50 && !cartella; i++) {
        try { cartella = await store.addFolder(`Pezzi_${stem}_${W}x${H}${i ? '-' + i : ''}`); } catch { /* esiste già: si prova col numero */ }
      }
      if (!cartella) throw new Error(tr('Non riesco a creare la cartella dei pezzi.'));
      const pz = document.createElement('canvas'), px = pz.getContext('2d');
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const x = q * LATO, y = r * LATO, w = Math.min(LATO, W - x), h = Math.min(LATO, H - y);
        pz.width = w; pz.height = h;
        px.drawImage(bmp, x, y, w, h, 0, 0, w, h);
        const b = await inBlob(pz, 0.85);
        const a = await store.add(`r${r}c${q}${b.type === 'image/webp' ? '.webp' : '.jpg'}`, cartella, b);
        p.t.push(a.id != null && typeof a.id === 'number' ? { url: a.url, aid: a.id } : { url: a.url });
        say(tr('Mappa a pezzi: {n} di {tot}', { n: p.t.length, tot }));
      }
      pz.width = pz.height = 0;
      return { ...rec, pezzi: p };
    } finally { bmp.close(); }
  }

  /** Scegliendo l'anteprima tra gli assets: i suoi pezzi, se ci sono ancora (dalla cartella col suo nome). */
  function daAsset(a, dati) {
    if (!a || !dati || !Array.isArray(dati.folders)) return null;
    const stem = String(a.name || '').replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^[._]+/, '').slice(0, 28);
    if (!stem) return null;
    let trovato = null;
    for (const f of dati.folders) {
      const m = /^Pezzi_(.+)_(\d+)x(\d+)(?:-\d+)?$/u.exec(f.name);
      if (!m || m[1] !== stem) continue;
      const p = { w: +m[2], h: +m[3], lato: LATO, t: [] }, cols = colonne(p), rows = righe(p);
      const qui = dati.items.filter(i => i.folder === f.name);
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const it = qui.find(i => new RegExp(`^r${r}c${q}\\.(webp|jpe?g)$`).test(i.name));
        if (!it) { p.t = null; break; }
        p.t.push(typeof it.id === 'number' ? { url: it.url, aid: it.id } : { url: it.url });
      }
      if (p.t && p.t.length === cols * rows) trovato = p;
    }
    return trovato;
  }

  // ---------- il disegno ----------
  const cache = new Map();          // indirizzo -> { img, w, h } (in ordine d'uso: l'ultimo usato in fondo)
  const inCorso = new Set(), falliti = new Map();
  let attuali = null;               // i pezzi della mappa sullo schermo
  let riprova = 0;                  // un nuovo tentativo per i pezzi non arrivati (in rete: non ancora nel deposito)
  let imposta = function (p) {
    const nuovi = p && Array.isArray(p.t) && p.t.length ? p : null;
    // la stessa mappa (in rete cambiano solo gli hash dei pezzi arrivati nel deposito): la memoria resta
    const stessa = nuovi && attuali && nuovi.w === attuali.w && nuovi.h === attuali.h && nuovi.t.length === attuali.t.length
      && nuovi.t[0].url === attuali.t[0].url;
    attuali = nuovi;
    if (!stessa) svuota();
  };
  function svuota() {
    for (const v of cache.values()) try { v.img.close && v.img.close(); } catch {}
    cache.clear(); falliti.clear();
  }
  function usa(url) { const v = cache.get(url); if (v) { cache.delete(url); cache.set(url, v); } return v; }
  function pota(tieni) {
    const max = Math.max(MAX_CACHE(), tieni.size + 2);
    for (const [u, v] of cache) {
      if (cache.size <= max) break;
      if (tieni.has(u)) continue;
      cache.delete(u); try { v.img.close && v.img.close(); } catch {}
    }
  }
  async function scarica(url, ridisegna) {
    inCorso.add(url);
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      const blob = await r.blob();
      let img;
      if (typeof createImageBitmap === 'function') img = await createImageBitmap(blob);
      else { img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); }
      if (attuali) { cache.set(url, { img, w: img.width || img.naturalWidth, h: img.height || img.naturalHeight }); ridisegna(); }
      else try { img.close && img.close(); } catch {}
    } catch { falliti.set(url, performance.now()); }
    finally { inCorso.delete(url); }
  }
  /**
   * Sulla tela, sopra l'anteprima già disegnata: i pezzi visibili, se servono (ingrandito oltre l'anteprima).
   * r = rettangolo della mappa; l, t, rr, bb = la parte da disegnare (coordinate della mappa); k = pixel dello
   * schermo per unità della mappa (view.s × dpr); ox, oy = dove cade l'origine della mappa sullo schermo.
   */
  function disegna(ctx, { r, l, t, rr, bb, k, ox, oy, anteprimaW, risolvi, ridisegna, leggera }) {
    const p = attuali;
    if (!p || !(r.w > 0) || !(r.h > 0)) return;
    const sx = r.w / p.w, sy = r.h / p.h;                  // unità della mappa per pixel dell'originale
    // l'anteprima basta finché un suo pixel non diventa più grande di un pixel e un quarto dello schermo
    if (!anteprimaW || k * r.w / anteprimaW <= 1.25) return;
    const cols = colonne(p), rows = righe(p), passo = p.lato;
    const c0 = Math.max(0, Math.floor((l - r.x) / sx / passo)), c1 = Math.min(cols - 1, Math.floor((rr - r.x) / sx / passo));
    const r0 = Math.max(0, Math.floor((t - r.y) / sy / passo)), r1 = Math.min(rows - 1, Math.floor((bb - r.y) / sy / passo));
    if (c1 < c0 || r1 < r0) return;
    const tieni = new Set(), mancano = [];
    ctx.save();
    ctx.beginPath(); ctx.rect(ox + l * k, oy + t * k, (rr - l) * k, (bb - t) * k); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = leggera ? 'low' : 'medium';
    const cx = (c0 + c1) / 2, cy = (r0 + r1) / 2;
    for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) {
      const pezzo = p.t[y * cols + x], url = pezzo && risolvi(pezzo);
      if (!url) continue;
      tieni.add(url);
      const v = usa(url);
      const wx = r.x + x * passo * sx, wy = r.y + y * passo * sy;
      // bordi arrotondati al pixel e mezzo pixel in più: niente righe sottili tra un pezzo e l'altro
      const X0 = Math.floor(ox + wx * k), Y0 = Math.floor(oy + wy * k);
      if (v) {
        const X1 = Math.ceil(ox + (wx + v.w * sx) * k), Y1 = Math.ceil(oy + (wy + v.h * sy) * k);
        try { ctx.drawImage(v.img, X0, Y0, X1 - X0 + 0.5, Y1 - Y0 + 0.5); } catch {}
      } else if (!inCorso.has(url) && !(performance.now() - (falliti.get(url) || -1e9) < 10000)) {
        mancano.push({ url, d: (x - cx) ** 2 + (y - cy) ** 2 });     // prima quelli in mezzo allo schermo
      }
    }
    ctx.restore();
    mancano.sort((a, b) => a.d - b.d);
    for (const m of mancano) { if (inCorso.size >= IN_VOLO) break; scarica(m.url, ridisegna); }
    if (falliti.size && !mancano.length && inCorso.size === 0 && !riprova) riprova = setTimeout(() => { riprova = 0; ridisegna(); }, 10000);
    pota(tieni);
  }

  // ---------- sul computer: la mappa è un'immagine nella pagina, e i pezzi delle immagini sopra di lei ----------
  // (sui dispositivi touch la mappa sta sulla tela, e i pezzi li disegna disegna() qui sopra)
  // Le immagini dei pezzi stanno in un livello dentro #bgBox, in percentuale: si spostano e si ingrandiscono con
  // la mappa senza fare niente. Ci sono solo quelle dei pezzi che si vedono (più qualcuna appena vista).
  const domImg = new Map();         // indirizzo -> <img> (in ordine d'uso)
  let livello = null;
  function svuotaDom() { for (const im of domImg.values()) im.remove(); domImg.clear(); }
  function dom(box, { r, l, t, rr, bb, k, anteprimaW, risolvi }) {
    const p = attuali;
    const serveOra = p && r.w > 0 && r.h > 0 && anteprimaW && k * r.w / anteprimaW > 1.25;
    if (!serveOra) { if (livello) livello.hidden = true; if (!p) svuotaDom(); return; }
    if (!livello || livello.parentNode !== box) {
      livello = document.createElement('div'); livello.className = 'mapPezzi'; livello.setAttribute('aria-hidden', 'true');
      const m = box.querySelector('#map'); if (m) m.after(livello); else box.prepend(livello);
    }
    livello.hidden = false;
    const sx = r.w / p.w, sy = r.h / p.h, cols = colonne(p), rows = righe(p), passo = p.lato;
    const c0 = Math.max(0, Math.floor((l - r.x) / sx / passo)), c1 = Math.min(cols - 1, Math.floor((rr - r.x) / sx / passo));
    const r0 = Math.max(0, Math.floor((t - r.y) / sy / passo)), r1 = Math.min(rows - 1, Math.floor((bb - r.y) / sy / passo));
    const tieni = new Set();
    for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) {
      const pezzo = p.t[y * cols + x], url = pezzo && risolvi(pezzo);
      if (!url) continue;
      tieni.add(url);
      let im = domImg.get(url);
      if (im) { domImg.delete(url); domImg.set(url, im); continue; }
      im = new Image(); im.decoding = 'async'; im.draggable = false; im.alt = '';
      const w = Math.min(passo, p.w - x * passo), h = Math.min(passo, p.h - y * passo);
      Object.assign(im.style, { left: (x * passo / p.w * 100) + '%', top: (y * passo / p.h * 100) + '%', width: (w / p.w * 100) + '%', height: (h / p.h * 100) + '%' });
      im.onerror = () => { im.remove(); domImg.delete(url); falliti.set(url, performance.now()); };
      if (performance.now() - (falliti.get(url) || -1e9) < 10000) continue;
      im.src = url;
      domImg.set(url, im); livello.appendChild(im);
    }
    const max = Math.max(MAX_CACHE(), tieni.size + 4);
    for (const [u, im] of domImg) { if (domImg.size <= max) break; if (!tieni.has(u)) { im.remove(); domImg.delete(u); } }
  }
  const imposta0 = imposta;
  imposta = function (p) { const prima = attuali; imposta0(p); if (attuali !== prima && !(attuali && prima && attuali.t[0].url === prima.t[0].url)) svuotaDom(); };

  window.MAPPA_PEZZI = { carica, daAsset, imposta: p => imposta(p), disegna, dom, serve, LATO, ANTEPRIMA };
})();
