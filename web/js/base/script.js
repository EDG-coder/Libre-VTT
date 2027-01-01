const $ = id => document.getElementById(id);
const viewport = $('viewport'), stage = $('stage'), world = $('world'), bgBox = $('bgBox'), map = $('map'), mapVideo = $('mapVideo');
const board = $('board'), boardFill = $('boardFill'), pingsEl = $('pings'), targetSwitch = $('targetSwitch');
const upload = $('upload'), gridEl = $('grid');

// ---------- Grafica leggera (per questo dispositivo) ----------
// Sui tablet e telefoni economici sfocature dietro i pannelli, ombre dei segnalini e canvas a doppia
// risoluzione rendono scattosi zoom e spostamenti. Accesa: niente sfocature né ombre, canvas a risoluzione 1.
// Di base si accende da sola su un dispositivo touch con poca memoria (navigator.deviceMemory ≤ 4, solo Chrome/Android).
const K_LEGGERA = 'libre-grafica-leggera';
function graficaLeggeraScelta() {
  let v = null; try { v = localStorage.getItem(K_LEGGERA); } catch {}
  if (v === '1' || v === '0') return v === '1';
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return !!(touch && navigator.deviceMemory && navigator.deviceMemory <= 4);
}
document.documentElement.classList.toggle('graficaLeggera', graficaLeggeraScelta());
const graficaLeggera = () => document.documentElement.classList.contains('graficaLeggera');
// Movimento animato: un segnalino spostato da un altro (arriva dalla rete) scivola fino al nuovo posto
// invece di comparirci. Per dispositivo; acceso di base.
const K_MOSSE = 'libre-mosse-animate';
const mosseAnimate = () => { try { return localStorage.getItem(K_MOSSE) !== '0'; } catch { return true; } };
/** Fa scivolare «el» verso la posizione che gli si dà subito dopo (la transizione di .photo.torna). */
function scivola(el) {
  if (!mosseAnimate() || !el.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.add('torna'); clearTimeout(el._scivola);
  el._scivola = setTimeout(() => el.classList.remove('torna'), 600);
}
const dprTela = () => graficaLeggera() ? 1 : Math.min(devicePixelRatio || 1, 2);

const STEP = 1.1;          // fattore di zoom per ogni scatto della rotellina
const BTN_STEP = 1.3;      // fattore di zoom dei pulsanti + e −
const MIN_FACTOR = 0.4;    // zoom minimo = 40% della vista "adatta allo schermo"
const MAX_FACTOR = 8;      // zoom massimo = 8 volte la vista "adatta allo schermo"
const KEEP = 80;           // px di contenuto che devono restare sempre visibili
const MIN_PHOTO = 30;      // dimensione minima di una foto/sfondo, in px a schermo
const DEFAULT_RECT = { x: 0, y: 0, w: 1900, h: 1100 };   // rettangolo di default (38 x 22 celle da 50)
const DEFAULT_BG = 'assets/Sfondi/main.webp';    // sfondo della prima scena (la schermata di benvenuto)
const BG_FOLDER = 'Sfondi';               // cartella degli assets dove finiscono gli sfondi caricati
const SNAP_PX = 8;         // distanza (px a schermo) entro cui i bordi del rettangolo e dell'immagine si agganciano
const PING_HOLD = 350;     // ms di pressione prima che parta il ping
const CM = 96 / 2.54;      // px CSS in un centimetro
const SIDE_DEFAULT = 340, SIDE_MIN = 280;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const view = { x: 0, y: 0, s: 1 };
let zTop = 1;
let layer = 'tokens';      // 'tokens' = si modificano i segnalini, 'map' = si modifica il rettangolo / lo sfondo
let target = 'board';      // nel livello Mappa: 'board' = rettangolo, 'bg' = immagine

// ---------- Impostazioni e scene ----------
const DEFAULT_GRID = { show: false, snap: false, fitToken: true, size: 50, color: '#ffffff', opacity: 85 };
const DEFAULT_BORDER = { color: '#000000', transparent: false, width: 3 };
// size in cm, speed in cm/s, fade in ms; modo 'griglia' = diametro in caselle (caselle); legacy = il cerchio pieno di prima
const DEFAULT_PING = { color: '#ff4d4d', size: 2, speed: 8, fade: 2500, modo: 'cm', caselle: 2, legacy: false };
const RESOLUTIONS = [[480, '480p'], [720, '720p'], [1080, '1080p'], [1440, '1440p'], [0, 'Originale']];
const settings = { theme: 'dark', autoBg: true, fogColor: 'auto', fogVeil: 0.55, caratLibere: false, spareggioDes: true, follia: false, prefT: 0, boxLabels: ['', '', ''], resToken: 720, resBg: 1080, gridDefault: { ...DEFAULT_GRID }, border: { ...DEFAULT_BORDER }, ping: { ...DEFAULT_PING },
  tools: {}, drawerOpen: true, publicScene: null, unit: 'ft', sheetClose: 'x', rulerCenter: false, diag5: false, misuraTrascina: true, dockOpen: true, hiddenLayer: { show: true, opacity: 45 }, chatTabs: { rolls: false, rules: false },
  sheetStyle: { preset: 'parchment', accent: '', scale: 100, font: 'serif' }, pen: { color: '#ff4d4d', width: 4, tool: 'pen', fill: false } };
// Le impostazioni scelte nella home (rotellina): arrivano nell'indirizzo e valgono se sono più nuove
// di quelle salvate nella campagna. La dimensione dell'interfaccia sul telefono è lo zoom della pagina.
const PREF_HOME = (() => { try { const p = JSON.parse(new URLSearchParams(location.search).get('pref')); return p && typeof p === 'object' ? p : null; } catch { return null; } })();
(function scalaPagina() {
  let sc = PREF_HOME && +PREF_HOME.scala;
  try { if (sc) localStorage.setItem('libre-scala', String(sc)); else sc = +localStorage.getItem('libre-scala'); } catch {}
  if (!window.LIBRE_NATIVO || !LIBRE_NATIVO.disponibile || !(sc >= 70 && sc <= 160) || sc === 100) return;
  const v = document.querySelector('meta[name=viewport]'), k = sc / 100;
  if (v) v.content = `initial-scale=${k}, minimum-scale=${k}, maximum-scale=${k}, user-scalable=no, viewport-fit=cover`;
})();
function prefDallaHome() {
  const p = PREF_HOME;
  if (!p || !(+p.t > (settings.prefT || 0))) return false;
  if (['dark', 'light', 'system'].includes(p.tema)) settings.theme = p.tema;
  if (typeof p.caratLibere === 'boolean') settings.caratLibere = p.caratLibere;
  if (typeof p.spareggioDes === 'boolean') settings.spareggioDes = p.spareggioDes;
  if (typeof p.follia === 'boolean') settings.follia = p.follia;
  settings.prefT = +p.t;
  return true;
}
let scenes = [], cur = null;            // cur = scena attiva
let grid = { ...DEFAULT_GRID };         // = cur.grid (stessa referenza)

// ---------- Salvataggio dello stato (chat e mappa) ----------
let online = false, boardReady = false, boardTimer = 0;
const persist = {
  async load(key) {
    try {
      if (online) { const r = await fetch('api/state?key=' + key); return r.ok ? await r.json() : null; }
      const v = localStorage.getItem('uffa-' + key);
      return v ? JSON.parse(v) : null;
    } catch { return null; }
  },
  save(key, value, flush) {
    // La «vista giocatore» (seconda finestra del master) usa lo stesso server del master: se salvasse, la sua copia
    // ridotta (una sola scena, solo le sue schede) prenderebbe il posto della campagna vera. Lì non si salva niente.
    if (document.documentElement.classList.contains('vista-giocatore')) return;
    // mentre si ripristina un backup niente va salvato: la copia in memoria è quella vecchia e prenderebbe il posto di quella appena rimessa
    if (window.libreBackupInCorso) return;
    const body = JSON.stringify(value);
    if (online) {
      fetch('api/state?key=' + key, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body, keepalive: !!flush && body.length < 60000 }).catch(() => {});
    } else {
      try { localStorage.setItem('uffa-' + key, body); } catch {}
    }
  }
};

// ---------- Geometria: sfondo, segnalini, limiti ----------
const num = (el, p) => parseFloat(el.style[p]) || 0;
const rectOf = el => ({ x: num(el, 'left'), y: num(el, 'top'), w: num(el, 'width'), h: num(el, 'height') });
const bgRect = () => bgBox.hidden ? null : rectOf(bgBox);
const boardRect = () => rectOf(board);
const baseRect = boardRect;

// il rettangolo (#board) è la fonte; #boardFill lo copia
function syncFill() { for (const p of ['left', 'top', 'width', 'height']) boardFill.style[p] = board.style[p]; }
function setBoard(r) {
  Object.assign(board.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  syncFill(); clipBg();
}
// l'immagine si vede solo dentro il rettangolo (tranne quando la si sta modificando)
function clipBg() {
  if (bgBox.hidden) return;
  if (layer === 'map' && target === 'bg') { bgBox.style.clipPath = ''; return; }
  const b = boardRect(), r = rectOf(bgBox);
  const l = Math.max(0, b.x - r.x), t = Math.max(0, b.y - r.y);
  const rr = Math.max(0, r.x + r.w - (b.x + b.w)), bb = Math.max(0, r.y + r.h - (b.y + b.h));
  bgBox.style.clipPath = l || t || rr || bb ? `inset(${t}px ${rr}px ${bb}px ${l}px)` : '';
}
setBoard(DEFAULT_RECT);

// tutto quello che si deve poter raggiungere: rettangolo + sfondo + segnalini.
// L'ingombro dei segnalini si ricalcola solo quando cambiano (non a ogni movimento delle dita).
let ingombroFoto = null;
new MutationObserver(() => { ingombroFoto = null; }).observe(world, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
function contentBounds() {
  const r = boardRect(), g = bgRect();
  let l = r.x, t = r.y, rr = r.x + r.w, b = r.y + r.h;
  if (g) { l = Math.min(l, g.x); t = Math.min(t, g.y); rr = Math.max(rr, g.x + g.w); b = Math.max(b, g.y + g.h); }
  if (!ingombroFoto) {
    let fl = Infinity, ft = Infinity, fr = -Infinity, fb = -Infinity;
    for (const p of world.querySelectorAll('.photo')) {
      const q = rectOf(p);
      fl = Math.min(fl, q.x); ft = Math.min(ft, q.y); fr = Math.max(fr, q.x + q.w); fb = Math.max(fb, q.y + q.h);
    }
    ingombroFoto = { l: fl, t: ft, r: fr, b: fb };
  }
  const f = ingombroFoto;
  if (f.l !== Infinity) { l = Math.min(l, f.l); t = Math.min(t, f.t); rr = Math.max(rr, f.r); b = Math.max(b, f.b); }
  return { x: l, y: t, w: rr - l, h: b - t };
}
const fitScale = r => Math.min(innerWidth / r.w, innerHeight / r.h);
function limits() {
  const fit = fitScale(baseRect());
  return { minS: fit * 0.9 * MIN_FACTOR, maxS: Math.max(fit * 0.9 * MAX_FACTOR, 4) };
}

// ---------- Vista (pan + zoom) ----------
function clampView() {
  const { minS, maxS } = limits(), b = contentBounds();
  view.s = clamp(view.s, minS, maxS);
  view.x = clamp(view.x, KEEP - (b.x + b.w) * view.s, innerWidth - KEEP - b.x * view.s);
  view.y = clamp(view.y, KEEP - (b.y + b.h) * view.s, innerHeight - KEEP - b.y * view.s);
}
function applyView() {
  cancelAnimationFrame(vistaRaf); vistaRaf = 0;
  clampView();
  const t = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
  for (const el of [stage, world]) { el.style.transform = t; el.style.setProperty('--inv', 1 / view.s); }
  placeGrid();
  disegnaTela();
  inMovimento();
}
// ---------- Sui dispositivi touch la mappa si disegna su un canvas grande quanto lo schermo ----------
// La mappa è un'immagine dentro un livello ingrandito con una trasformazione CSS: finito il gesto,
// Chrome di Android ridisegna quel livello alla nuova scala a tessere, e a zoom alto le tessere superano
// la memoria grafica (blocchi neri, poi schermo nero per un attimo). Qui l'immagine resta nascosta e un
// canvas della misura dello schermo copia, a ogni movimento, solo la parte che si vede alla risoluzione
// giusta: la memoria è quella di uno schermo, a qualsiasi zoom. Sul computer resta tutto com'è.
// ?tela=0 nell'indirizzo lo spegne (in caso di problemi), ?tela=1 lo accende anche col mouse.
const TELA = (() => {
  const q = new URLSearchParams(location.search).get('tela');
  if (q === '0' || typeof HTMLCanvasElement === 'undefined') return null;
  if (q !== '1' && !matchMedia('(pointer: coarse)').matches) return null;
  const c = document.createElement('canvas');
  c.id = 'mappaTela'; c.setAttribute('aria-hidden', 'true');
  stage.before(c);                                    // sotto tutto quello che sta nella scena (nebbia, luci, bordo)
  return { c, ctx: c.getContext('2d'), raf: 0 };
})();
// gli SVG si lasciano all'immagine: il browser li ridisegna nitidi a ogni zoom (su canvas verrebbero sgranati)
const sfondoSvg = () => /\.svg(?:[?#]|$)|^data:image\/svg/i.test(bgBox.dataset.url || '') || /^data:image\/svg|\.svg(?:[?#]|$)/i.test(map.currentSrc || map.src || '');
const sfondoMosso = () => bgBox.dataset.anim === 'video' || (bgBox.dataset.anim === 'img' && SFONDO_ANIM.attivo);
// sul computer (senza tela) i pezzi di una mappa enorme sono immagini sopra la mappa (js/mappa/mappa-pezzi.js)
function pezziNellaPagina() {
  if (!window.MAPPA_PEZZI) return;
  if (!bgPezzi || bgBox.hidden) { MAPPA_PEZZI.dom(bgBox, { r: { w: 0, h: 0 } }); return; }
  const r = rectOf(bgBox), W = innerWidth, H = innerHeight;
  const l = Math.max(r.x, -view.x / view.s), t = Math.max(r.y, -view.y / view.s);
  const rr = Math.min(r.x + r.w, (W - view.x) / view.s), bb = Math.min(r.y + r.h, (H - view.y) / view.s);
  MAPPA_PEZZI.dom(bgBox, { r, l, t, rr, bb, k: view.s * (devicePixelRatio || 1), anteprimaW: map.naturalWidth, risolvi: resolveUrl });
}
map.addEventListener('load', () => { if (!TELA) pezziNellaPagina(); });
function disegnaTela() {
  if (!TELA) { pezziNellaPagina(); return; }
  const { c, ctx } = TELA, W = innerWidth, H = innerHeight, dpr = dprTela();
  // uno sfondo animato resta nella pagina (sul canvas si fermerebbe al fotogramma del disegno)
  const usa = !bgBox.hidden && map.complete && map.naturalWidth > 0 && !sfondoSvg() && !sfondoMosso();
  document.documentElement.classList.toggle('mappaSuTela', usa);
  const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.width = W + 'px'; c.style.height = H + 'px'; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (!usa) return;
  // anche il colore del rettangolo (il riempimento sta sotto l'immagine, quindi si disegna qui)
  {
    const b = boardRect(), fill = getComputedStyle(boardFill).backgroundColor;
    if (fill && b.w > 0 && b.h > 0) { ctx.fillStyle = fill; ctx.fillRect((view.x + b.x * view.s) * dpr, (view.y + b.y * view.s) * dpr, b.w * view.s * dpr, b.h * view.s * dpr); }
  }
  const r = rectOf(bgBox);
  if (!(r.w > 0 && r.h > 0)) return;
  // la parte dell'immagine da mostrare: tutta mentre la si modifica, altrimenti solo dentro il rettangolo
  let l = r.x, t = r.y, rr = r.x + r.w, bb = r.y + r.h;
  if (bgBox.style.clipPath) { const b = boardRect(); l = Math.max(l, b.x); t = Math.max(t, b.y); rr = Math.min(rr, b.x + b.w); bb = Math.min(bb, b.y + b.h); }
  // e solo quello che sta nello schermo
  l = Math.max(l, -view.x / view.s); t = Math.max(t, -view.y / view.s);
  rr = Math.min(rr, (W - view.x) / view.s); bb = Math.min(bb, (H - view.y) / view.s);
  if (rr <= l || bb <= t) return;
  const kx = map.naturalWidth / r.w, ky = map.naturalHeight / r.h;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = graficaLeggera() ? 'low' : view.s * Math.min(1 / kx, 1 / ky) > 1 ? 'medium' : 'high';
  try {
    ctx.drawImage(map, (l - r.x) * kx, (t - r.y) * ky, (rr - l) * kx, (bb - t) * ky,
      (view.x + l * view.s) * dpr, (view.y + t * view.s) * dpr, (rr - l) * view.s * dpr, (bb - t) * view.s * dpr);
  } catch {}
  // una mappa a pezzi (js/mappa/mappa-pezzi.js): ingrandita oltre l'anteprima, sopra vanno i pezzi a piena risoluzione
  if (bgPezzi && window.MAPPA_PEZZI) MAPPA_PEZZI.disegna(ctx, { r, l, t, rr, bb, k: view.s * dpr, ox: view.x * dpr, oy: view.y * dpr,
    anteprimaW: map.naturalWidth, risolvi: resolveUrl, ridisegna: ridisegnaTela, leggera: graficaLeggera() });
  tintaSuTela(ctx, dpr);
}
// Il colore delle luci dinamiche (#luceTinta, in luce.js) si fonde con la mappa in «soft-light».
// Con la mappa su questo canvas, fuori da #stage, il browser non ha sotto niente con cui fonderlo:
// su iPad, mentre la vista si muove, la tinta diventava una velatura gialla su tutta la mappa.
// Qui la si disegna direttamente sopra la mappa, con la stessa fusione; quella nella pagina resta nascosta.
function tintaSuTela(ctx, dpr) {
  const t = document.getElementById('luceTinta');
  if (!t || t.hidden || !(t.width > 0 && t.height > 0)) return;
  const x = parseFloat(t.style.left) || 0, y = parseFloat(t.style.top) || 0;
  const w = parseFloat(t.style.width) || 0, h = parseFloat(t.style.height) || 0;
  if (!(w > 0 && h > 0)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.85;
  try { ctx.drawImage(t, (view.x + x * view.s) * dpr, (view.y + y * view.s) * dpr, w * view.s * dpr, h * view.s * dpr); } catch {}
  ctx.restore();
}
const ridisegnaTela = () => { if (TELA && !TELA.raf) TELA.raf = requestAnimationFrame(() => { TELA.raf = 0; disegnaTela(); }); };
if (TELA) {
  // Safari (iPhone/iPad) a volte dà l'immagine per caricata prima di averla decodificata: il primo
  // disegno veniva vuoto e la mappa restava nera finché non la si spostava. Si ridisegna anche a
  // decodifica finita e poco dopo.
  map.addEventListener('load', () => {
    ridisegnaTela();
    if (typeof map.decode === 'function') map.decode().then(ridisegnaTela, () => {});
    setTimeout(ridisegnaTela, 300);
  });
  new MutationObserver(ridisegnaTela).observe(bgBox, { attributes: true, attributeFilter: ['style', 'hidden', 'data-url'] });
  new MutationObserver(ridisegnaTela).observe(board, { attributes: true, attributeFilter: ['style'] });
}
// Durante un gesto (dita, rotellina) la vista si ridisegna una volta per fotogramma, e la mappa sta
// su un livello a parte (will-change) che si sposta senza ridisegnarla. Finito il gesto si toglie:
// il browser la ridisegna nitida alla nuova scala, solo la parte che si vede. Tenerlo sempre
// (com'era) su Android fissava la risoluzione e, ingrandendo molto, le tessere finivano la memoria
// della scheda grafica: mappa a blocchi, poi un rettangolo, poi niente.
let vistaRaf = 0, fermaMovimento = 0;
function richiediVista() { if (!vistaRaf) vistaRaf = requestAnimationFrame(() => { vistaRaf = 0; applyView(); }); }
function inMovimento() {
  // solo se manca: anche un add() che non cambia niente fa scattare i MutationObserver che guardano la classe
  // del body (mobile.js: dimensionaStrumenti, con letture di stile e di layout), cioè uno per ogni movimento
  if (!document.body.classList.contains('vistaMuove')) document.body.classList.add('vistaMuove');
  clearTimeout(fermaMovimento);
  fermaMovimento = setTimeout(() => document.body.classList.remove('vistaMuove'), 180);
}

// animazione breve per i pulsanti dello zoom
let tween = 0, goal = null;
const stopTween = () => { cancelAnimationFrame(tween); goal = null; };
function setView(t, anim) {
  stopTween();
  if (!anim || matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(view, t); applyView(); scheduleBoardSave(); return; }
  const from = { ...view }, t0 = performance.now(), D = 240;
  goal = t;
  const step = now => {
    const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
    for (const p of ['x', 'y', 's']) view[p] = from[p] + (t[p] - from[p]) * e;
    applyView();
    if (k < 1) tween = requestAnimationFrame(step); else { goal = null; scheduleBoardSave(); }
  };
  tween = requestAnimationFrame(step);
}
function zoomBy(f, cx = innerWidth / 2, cy = innerHeight / 2) {
  const from = goal || view, { minS, maxS } = limits();
  const s = clamp(from.s * f, minS, maxS), k = s / from.s;
  setView({ s, x: cx - (cx - from.x) * k, y: cy - (cy - from.y) * k }, true);
}
// centra tutto lo sfondo alla massima dimensione possibile, senza tagliarlo (margin < 1 lascia un po' d'aria)
// La parte dello schermo che la mappa può usare: senza la colonna degli strumenti a sinistra, il pannello
// aperto a destra (sul computer) e i pulsanti in basso. Così «Centra la mappa» non la mette sotto i pulsanti.
function areaVista() {
  const tutto = { L: 0, T: 0, R: innerWidth, B: innerHeight };
  const vis = el => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 1 && r.left < innerWidth - 1 && r.bottom > 1 && r.top < innerHeight - 1 && getComputedStyle(el).visibility !== 'hidden' ? r : null;
  };
  let { L, T, R, B } = tutto;
  const td = vis($('toolDrawer')); if (td && td.left < 80 && td.width < innerWidth * .3 && !document.documentElement.classList.contains('ui-coricato')) L = td.right;
  const sd = vis($('side')); if (sd && sd.left > innerWidth * .45) R = sd.left;
  const dk = vis($('dock')); if (dk && dk.top > innerHeight * .6) B = dk.top;
  if (document.documentElement.classList.contains('ui-cassetto')) {   // in verticale: barra in alto, linguetta degli strumenti in basso
    if (dk && dk.bottom < innerHeight * .4) T = dk.bottom;
    const lg = vis(document.querySelector('#toolDrawer.closed > .dhandle')); if (lg) B = Math.min(B, lg.top);
  }
  if (document.documentElement.classList.contains('ui-coricato')) {   // fuori dalla striscia della tacca e dal pulsante
    const st = getComputedStyle(document.documentElement), sa = k => parseFloat(st.getPropertyValue('--sa-' + k)) || 0;
    L = Math.max(L, sa('left') + 56); R = Math.min(R, innerWidth - sa('right'));
  }
  // con le dita la linguetta della barra si vede sempre: la mappa non ci finisce sotto
  const dh = document.documentElement.classList.contains('ui-touch') && vis($('dockHandle')); if (dh && dh.top > innerHeight * .6) B = Math.min(B, dh.top);
  L += 8; T += 8; R -= 8; B -= 8;
  return R - L < innerWidth * .4 || B - T < innerHeight * .4 ? tutto : { L, T, R, B };
}
function fitView(anim, margin = 1) {
  const r = baseRect(), a = areaVista(), W = a.R - a.L, H = a.B - a.T;
  const s = Math.min(W / r.w, H / r.h) * margin;
  setView({ s, x: a.L + (W - r.w * s) / 2 - r.x * s, y: a.T + (H - r.h * s) / 2 - r.y * s }, anim);
}
// una vista salvata su uno schermo di un'altra misura (il master sul computer, il telefono girato):
// si tiene lo stesso punto della mappa al centro e si scala nella stessa proporzione
function adattaVista(v) {
  const W = innerWidth, H = innerHeight;
  if (!(v.w > 0 && v.h > 0)) return (W < 600 || (H < 500 && W < 1000)) ? null : v;   // vista vecchia senza misura: sul telefono si centra
  if (v.w === W && v.h === H) return v;
  const cx = (v.w / 2 - v.x) / v.s, cy = (v.h / 2 - v.y) / v.s, s = v.s * Math.min(W / v.w, H / v.h);
  return { x: W / 2 - cx * s, y: H / 2 - cy * s, s };
}
let vistaW = innerWidth, vistaH = innerHeight;
addEventListener('resize', () => {
  // Telefono (o tablet) girato: si tiene la stessa parte di mappa che si vedeva, la più grande possibile
  // nella parte di schermo libera. Prima si teneva la scala in proporzione al lato più corto e, girando
  // da verticale a orizzontale, la mappa diventava piccola e restava spostata.
  const girato = innerWidth !== vistaW && (vistaW > vistaH) !== (innerWidth > innerHeight) && vistaW > 0 && vistaH > 0;
  if (girato) {
    const b = baseRect(), s = view.s;
    const x0 = Math.max(b.x, -view.x / s), x1 = Math.min(b.x + b.w, (vistaW - view.x) / s);
    const y0 = Math.max(b.y, -view.y / s), y1 = Math.min(b.y + b.h, (vistaH - view.y) / s);
    if (x1 > x0 && y1 > y0) {
      vistaW = innerWidth; vistaH = innerHeight;
      applyView();
      // un fotogramma dopo: il menu degli strumenti e la barra in basso si sono già sistemati (areaVista)
      requestAnimationFrame(() => {
        const a = areaVista(), W = a.R - a.L, H = a.B - a.T, k = Math.min(W / (x1 - x0), H / (y1 - y0));
        Object.assign(view, { s: k, x: a.L + (W - (x1 - x0) * k) / 2 - x0 * k, y: a.T + (H - (y1 - y0) * k) / 2 - y0 * k });
        applyView();
      });
      return;
    }
  }
  // cambia la larghezza (finestra ridimensionata): stesso centro. Se cambia solo
  // l'altezza (la tastiera del telefono che si apre) la mappa resta dov'è.
  if (innerWidth !== vistaW) { const v = adattaVista({ x: view.x, y: view.y, s: view.s, w: vistaW, h: vistaH }); if (v) Object.assign(view, { x: v.x, y: v.y, s: v.s }); }
  vistaW = innerWidth; vistaH = innerHeight;
  applyView();
});

// Zoom con la rotellina, centrato sul puntatore (con limiti min/max)
viewport.addEventListener('wheel', e => {
  e.preventDefault();
  stopTween();
  const { minS, maxS } = limits();
  // La misura segue quanto gira davvero la rotellina: uno scatto di mouse (100 px) fa un passo (STEP); il
  // touchpad manda tanti piccoli eventi e prima ognuno contava come un passo intero (zoom impazzito). Il pizzico
  // (Ctrl) è più fine; lo scorrimento solo in orizzontale non zooma.
  const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
  const dy = e.deltaY * px;
  if (!dy || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 2) return;
  const k = e.ctrlKey ? 0.01 : Math.log(STEP) / 100;
  const newS = clamp(view.s * Math.exp(-Math.max(-150, Math.min(150, dy)) * k), minS, maxS);
  const f = newS / view.s;
  view.x = e.clientX - (e.clientX - view.x) * f;
  view.y = e.clientY - (e.clientY - view.y) * f;
  view.s = newS;
  richiediVista();
  scheduleBoardSave();
}, { passive: false });

// Pizzico col touchpad (arriva come rotellina con Ctrl): mai lo zoom di tutta la pagina.
// Sulla mappa ci pensa la mappa; sulla scheda Standard ingrandisce il foglio; altrove non fa niente.
addEventListener('wheel', e => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  const w = e.target.closest && e.target.closest('.stdWin');
  // Firefox con la rotellina conta a righe (deltaMode 1), non a pixel come gli altri: si riporta a pixel
  const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
  if (w && typeof stdZoom === 'function') stdZoom(w, Math.exp(-Math.max(-60, Math.min(60, dy)) / 250));
}, { passive: false, capture: true });
// Safari / iPad: il pizzico arriva anche come «gesture»
for (const t of ['gesturestart', 'gesturechange']) addEventListener(t, e => e.preventDefault(), { passive: false });

// ---------- Griglia (disegnata a schermo ma solo dentro il rettangolo, con linee sempre sottili) ----------
// Si disegna su un canvas dentro #grid, con ogni linea su un pixel intero dello schermo: con il motivo in
// CSS le linee cambiavano spessore mentre la mappa si muoveva, e quelle sul bordo sfarfallavano.
function paintGrid() { placeGrid(); }
let gridTela = null;
function placeGrid() {
  const r = boardRect(), s = view.s, o = gridOrigin();
  // risoluzione piena dello schermo (non limitata a 2 come la tela della mappa): qui sono solo righe sottili
  const dpr = graficaLeggera() ? 1 : Math.min(devicePixelRatio || 1, 3);
  const pix = v => Math.round(v * dpr) / dpr;
  // il riquadro parte da un pixel CSS che è anche un pixel intero dello schermo (al 125% uno ogni 4),
  // se no il browser ricampiona il canvas e le righe si sfocano a tratti
  const giu = v => { let n = Math.floor(v); for (let k = 0; k < 7 && (n * (devicePixelRatio || 1)) % 1; k++) n--; return n; };
  // i lati veri del rettangolo sullo schermo, e il riquadro che li contiene
  const bx = view.x + r.x * s, by = view.y + r.y * s, bx1 = view.x + (r.x + r.w) * s, by1 = view.y + (r.y + r.h) * s;
  const l = Math.max(0, giu(bx)), t = Math.max(0, giu(by));
  const rr = Math.min(innerWidth, Math.ceil(bx1)), bb = Math.min(innerHeight, Math.ceil(by1));
  const visible = (!!grid.show && !grid.hideLines || gridPreview) && rr > l && bb > t;
  gridEl.classList.toggle('on', visible);
  gridEl.classList.toggle('benvenuto', bgBox.dataset.url === DEFAULT_BG);   // vedi style.css
  if (!visible) return;
  Object.assign(gridEl.style, { left: l + 'px', top: t + 'px', width: rr - l + 'px', height: bb - t + 'px' });
  if (!gridTela) { gridTela = document.createElement('canvas'); gridTela.style.cssText = 'position:absolute;left:0;top:0'; gridEl.appendChild(gridTela); }
  const W = rr - l, H = bb - t, cw = Math.ceil(W * dpr), ch = Math.ceil(H * dpr);
  if (gridTela.width !== cw || gridTela.height !== ch) { gridTela.width = cw; gridTela.height = ch; }
  Object.assign(gridTela.style, { width: cw / dpr + 'px', height: ch / dpr + 'px' });   // un pixel del canvas = uno dello schermo
  const ctx = gridTela.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw / dpr, ch / dpr);
  const colore = gridPreview ? '#ff2bd6' : grid.color, alfa = gridPreview ? 1 : (+(grid.opacity ?? 85)) / 100;
  const bordi = { x0: pix(bx - l), y0: pix(by - t), x1: pix(bx1 - l), y1: pix(by1 - t) };
  ctx.save();
  ctx.beginPath(); ctx.rect(bordi.x0, bordi.y0, bordi.x1 - bordi.x0, bordi.y1 - bordi.y0); ctx.clip();
  ctx.globalAlpha = alfa;
  if (GRIGLIA_FORME.semplice(grid)) grigliaQuadrati(ctx, dpr, Math.max(3, grid.size * s), view.x + o.x * s - l, view.y + o.y * s - t, W, H, colore, bordi);
  else GRIGLIA_FORME.disegna(ctx, grid, o, view, l, t, W, H, colore, 'rgba(0, 0, 0, .4)');
  ctx.restore();
}
// I quadrati: linee larghe 1 px (un numero intero di pixel dello schermo, anche al 125%) con l'ombra scura di 3 px sotto. Quelle che cadono su un lato del
// rettangolo stanno tutte dentro, sempre intere (se no, secondo l'arrotondamento, si assottigliavano
// o sparivano mentre la mappa si muoveva).
function grigliaQuadrati(ctx, dpr, c, px, py, W, H, colore, b) {
  const pix = v => Math.round(v * dpr) / dpr;
  const u = Math.max(1, Math.round(dpr)) / dpr;
  const dentro = (v, da, a) => Math.abs(v - da) <= 1 ? da : Math.abs(v - a) <= 1 ? a - u : v;
  const xs = [], ys = [];
  for (let x = px - Math.ceil((px + 3) / c) * c; x <= W + 3; x += c) xs.push(dentro(pix(x), b.x0, b.x1));
  for (let y = py - Math.ceil((py + 3) / c) * c; y <= H + 3; y += c) ys.push(dentro(pix(y), b.y0, b.y1));
  const a = ctx.globalAlpha;
  ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0, 0, 0, .4)';
  for (const x of xs) ctx.fillRect(x - u, 0, 3 * u, H);
  for (const y of ys) ctx.fillRect(0, y - u, W, 3 * u);
  ctx.globalAlpha = a; ctx.fillStyle = colore;
  for (const x of xs) ctx.fillRect(x, 0, u, H);
  for (const y of ys) ctx.fillRect(0, y, W, u);
}
// Le celle partono dall'angolo in alto a sinistra del rettangolo, spostate di grid.ox, grid.oy
// (per farle combaciare con la griglia disegnata sulla mappa). Tutti passano da queste funzioni.
function gridOrigin(g = grid) { const b = boardRect(); return { x: b.x + (+g.ox || 0), y: b.y + (+g.oy || 0) }; }
/** La casella che contiene il punto: { i, j } (colonna, riga). */
function cellOf(x, y) { const o = gridOrigin(), s = grid.size; return { i: Math.floor((x - o.x) / s), j: Math.floor((y - o.y) / s) }; }
/** L'angolo in alto a sinistra della casella i, j. */
function cellPos(i, j) { const o = gridOrigin(), s = grid.size; return { x: o.x + i * s, y: o.y + j * s }; }
/** Il punto messo dentro la casella sotto (x, y), per un oggetto w × h: centrato. */
function cellFit(x, y, w, h) {
  if (!GRIGLIA_FORME.semplice(grid)) { const c = GRIGLIA_FORME.centroCella(grid, gridOrigin(), x, y); return { x: c.x - w / 2, y: c.y - h / 2 }; }
  const c = cellOf(x, y), p = cellPos(c.i, c.j); return { x: p.x + (grid.size - w) / 2, y: p.y + (grid.size - h) / 2 };
}
/** Il centro della casella sotto (x, y), per qualunque forma della griglia. */
function cellCentre(x, y) {
  if (!GRIGLIA_FORME.semplice(grid)) return GRIGLIA_FORME.centroCella(grid, gridOrigin(), x, y);
  const c = cellOf(x, y), p = cellPos(c.i, c.j); return { x: p.x + grid.size / 2, y: p.y + grid.size / 2 };
}
// Con i quadrati l'angolo in alto a sinistra va su un incrocio delle linee. Con le altre forme non ci
// sono incroci regolari: un oggetto (w × h) si centra nella sua casella, un punto va al centro della casella.
const snapPoint = (x, y, w, h) => {
  if (!grid.snap) return { x, y };
  if (!GRIGLIA_FORME.semplice(grid)) {
    if (w > 0 && h > 0) return cellFit(x + w / 2, y + h / 2, w, h);
    return GRIGLIA_FORME.centroCella(grid, gridOrigin(), x, y);
  }
  const o = gridOrigin(), s = grid.size;
  return { x: o.x + Math.round((x - o.x) / s) * s, y: o.y + Math.round((y - o.y) / s) * s };
};
/** Spostando un segnalino con l'aggancio: con i quadrati va avanti di caselle intere e resta dove l'hai messo dentro la casella
 *  (prima l'angolo veniva arrotondato all'incrocio: piccoli e grandi finivano sempre nello stesso angolo). Le altre forme: come snapPoint. */
function snapSposta(ox, oy, x, y, w, h) {
  if (!grid.snap || !GRIGLIA_FORME.semplice(grid)) return snapPoint(x, y, w, h);
  const s = grid.size;
  return { x: ox + Math.round((x - ox) / s) * s, y: oy + Math.round((y - oy) / s) * s };
}
/** Centra il segnalino nella casella dov'è il suo centro (voce «Centra nella casella» del menu). */
function centraNellaCasella(el) {
  const w = num(el, 'width'), h = num(el, 'height');
  const p = cellFit(num(el, 'left') + w / 2, num(el, 'top') + h / 2, w, h);
  el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
}
let gridPreview = false;     // la griglia in colore acceso, sopra quella della mappa, mentre la si regola

function paintBorder() {
  const b = settings.border;
  board.style.setProperty('--bw', b.width);
  board.style.setProperty('--bc', b.transparent ? 'transparent' : b.color);
}
paintBorder();

// ---------- Selezione (anche multipla) ----------
let selected = null;       // l'ultimo selezionato
let selection = [];        // tutti i selezionati
function setSelection(list) {
  for (const p of selection) p.classList.remove('selected');
  selection = list.filter(p => p && p.isConnected);
  selected = selection[selection.length - 1] || null;
  for (const p of selection) p.classList.add('selected');
  world.classList.toggle('multi', selection.length > 1);     // con più segnalini niente maniglie
}
const select = photo => setSelection(photo ? [photo] : []);
const marqueeEl = document.createElement('div');
marqueeEl.id = 'marquee'; marqueeEl.hidden = true;
document.body.appendChild(marqueeEl);
function finishMarquee() {
  const r = marqueeEl.getBoundingClientRect();
  marqueeEl.hidden = true;
  setSelection([...world.querySelectorAll('.photo')].filter(p => {
    if ((p.dataset.layer || 'tokens') !== layer) return false;
    const q = p.getBoundingClientRect();
    return q.right >= r.left && q.left <= r.right && q.bottom >= r.top && q.top <= r.bottom;
  }));
}

// ---------- Livelli: segnalini / mappa ----------
const editTarget = () => target === 'bg' && !bgBox.hidden ? bgBox : board;
function refreshEditing() {
  const inMap = layer === 'map', hasBg = !bgBox.hidden;
  board.classList.toggle('editing', inMap && !(target === 'bg' && hasBg));
  bgBox.classList.toggle('editing', inMap && target === 'bg' && hasBg);
  targetSwitch.hidden = !(inMap && hasBg);
  targetSwitch.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.target === (target === 'bg' && hasBg ? 'bg' : 'board')));
  clipBg();
}
function setLayer(l) {
  layer = l;
  viewport.classList.toggle('layer-map', l === 'map');
  viewport.classList.toggle('layer-hidden', l === 'hidden');
  select(null);
  document.querySelectorAll('#layerSwitch button').forEach(b => b.classList.toggle('active', b.dataset.layer === l));
  refreshEditing();
}
document.querySelectorAll('#layerSwitch button').forEach(b => b.addEventListener('click', () => setLayer(b.dataset.layer)));
targetSwitch.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { target = b.dataset.target; refreshEditing(); }));

// ---------- Interazione: destro = vista, sinistro = foto (o rettangolo/sfondo nel livello Mappa) ----------
viewport.addEventListener('contextmenu', e => e.preventDefault());

// Il segnalino su cui agisce un clic: quello più in alto. Per un giocatore net.js lo cambia: tra quelli
// impilati sotto il puntatore, il primo che può muovere (così il suo si prende anche se un altro lo copre).
function fotoDelClic(e) { return e.target.closest('.photo'); }

let mode = null;           // 'pan' | 'photo' | 'frame' | 'resize' | 'rotate' | 'ping' | null
let startX = 0, startY = 0;
let origX = 0, origY = 0;  // posizione iniziale (vista o elemento)
let origW = 0, origH = 0;  // dimensioni iniziali dell'elemento
let dir = '';              // maniglia in uso: n, s, e, w, ne, nw, se, sw
let origRot = 0, rotCx = 0, rotCy = 0, rotA0 = 0;   // rotazione: gradi di partenza, centro sullo schermo, angolo del puntatore
let activeEl = null;       // foto, rettangolo o sfondo in uso
let companion = null;      // spostando il rettangolo, l'immagine lo segue (posizione iniziale)
let group = [], photoMoved = false;       // altri segnalini selezionati che si muovono insieme
let rightPhoto = null, moved = false;   // clic destro su una foto = duplica (se non si trascina)
let holdTimer = 0, livePing = null;

viewport.addEventListener('pointerdown', e => {
  stopTween();
  if (e.button === 2) {                       // tasto destro: sposta la vista
    mode = 'pan';
    rightPhoto = e.target.closest('.photo'); moved = false;
    origX = view.x; origY = view.y;
    viewport.classList.add('panning');
  } else if (e.button === 0 && layer === 'map' && !e.target.closest('.photo')) {   // livello Mappa: si sposta/ridimensiona il rettangolo o lo sfondo
    const el = editTarget(), r = rectOf(el);
    const wx = (e.clientX - view.x) / view.s, wy = (e.clientY - view.y) / view.s;
    const handle = e.target.closest('.handle');
    if (handle && handle.parentElement === el) { mode = 'resize'; dir = handle.dataset.d; }
    else if (wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h) { mode = 'frame'; viewport.classList.add('panning'); }
    else return;
    activeEl = el; origX = r.x; origY = r.y; origW = r.w; origH = r.h;
    companion = el === board && !bgBox.hidden ? { x: num(bgBox, 'left'), y: num(bgBox, 'top') } : null;
  } else if (e.button === 0) {                // livello Segnalini: seleziona / sposta / ridimensiona la foto
    const photo = fotoDelClic(e);
    if (!photo) {                             // clic su un punto libero: deseleziona; se si tiene premuto parte il ping
      select(null);
      mode = 'ping';
      const x = e.clientX, y = e.clientY;
      holdTimer = setTimeout(() => { holdTimer = 0; startPing(x, y); }, PING_HOLD);
    } else {
      if (!selection.includes(photo)) select(photo);
      activeEl = photo; photoMoved = false;
      if (photo.dataset.layer !== 'map') photo.style.zIndex = ++zTop;
      group = selection.length > 1 ? selection.filter(p => p !== photo).map(p => ({ el: p, x: num(p, 'left'), y: num(p, 'top') })) : [];
      origX = num(photo, 'left'); origY = num(photo, 'top');
      origW = num(photo, 'width'); origH = num(photo, 'height');
      const handle = e.target.closest('.handle');
      if (handle && photo.contains(handle) && handle.dataset.d === 'rot') {
        // la maniglia della rotazione: si gira attorno al centro (doppio clic o doppio tocco: dritto, vedi sotto)
        const r = photo.getBoundingClientRect();
        rotCx = r.left + r.width / 2; rotCy = r.top + r.height / 2;
        rotA0 = Math.atan2(e.clientY - rotCy, e.clientX - rotCx);
        origRot = +photo.dataset.rot || 0;
        mode = 'rotate'; photo.classList.add('dragging', 'rotating');
      }
      else if (handle && photo.contains(handle) && !maniglieSottoIlDito(photo, handle, e)) { mode = 'resize'; dir = handle.dataset.d; }
      else { mode = 'photo'; photo.classList.add('dragging'); }
    }
  } else return;
  startX = e.clientX; startY = e.clientY;
  viewport.setPointerCapture(e.pointerId);
});

// doppio clic (o doppio tocco) sulla maniglia della rotazione: il segnalino torna dritto (e non si apre la scheda)
viewport.addEventListener('dblclick', e => {
  // (con il puntatore «catturato» dalla mappa il bersaglio del doppio clic può essere la mappa stessa: conta il punto)
  const sotto = document.elementFromPoint(e.clientX, e.clientY) || e.target;
  const hd = sotto.closest && sotto.closest('.handle[data-d="rot"]');
  if (!hd) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const p = hd.closest('.photo');
  if (p && +p.dataset.rot) { ruotaSegnalino(p, 0); scheduleBoardSave(); }
}, true);

// ---- aggancio dei bordi: il rettangolo si aggancia all'immagine e viceversa ----
function snapSource(el) {
  if (el === board) { const g = bgRect(); return g && { xs: [g.x, g.x + g.w], ys: [g.y, g.y + g.h] }; }
  if (el === bgBox) { const b = boardRect(); return { xs: [b.x, b.x + b.w], ys: [b.y, b.y + b.h] }; }
  return null;
}
function snapTo(v, cands) {
  let best = v, d = SNAP_PX / view.s;
  for (const c of cands) { const k = Math.abs(c - v); if (k < d) { d = k; best = c; } }
  return best;
}
function snapMove(v, size, cands) {          // aggancia il bordo iniziale o quello finale
  let best = v, d = SNAP_PX / view.s;
  for (const c of cands) {
    if (Math.abs(v - c) < d) { d = Math.abs(v - c); best = c; }
    if (Math.abs(v + size - c) < d) { d = Math.abs(v + size - c); best = c - size; }
  }
  return best;
}

// Le maniglie hanno una misura fissa sullo schermo (10-14 px): su un segnalino piccolo (rimpicciolito o con la
// mappa molto lontana) coprivano tutto e il clic ridimensionava sempre, senza modo di spostarlo. Sotto i 48 px
// sullo schermo le maniglie dei lati non contano e quelle degli angoli solo nella parte fuori dal segnalino:
// dentro, il clic sposta.
function maniglieSottoIlDito(photo, handle, e) {
  const r = photo.getBoundingClientRect();
  if (Math.min(r.width, r.height) >= 48) return false;
  if (handle.dataset.d.length < 2) return true;
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
function resizeEl(el, dx, dy) {
  const min = MIN_PHOTO / view.s, sn = snapSource(el);
  const sx = v => sn ? snapTo(v, sn.xs) : v, sy = v => sn ? snapTo(v, sn.ys) : v;
  const hasE = dir.includes('e'), hasW = dir.includes('w');
  const hasS = dir.includes('s'), hasN = dir.includes('n');
  let L = origX, T = origY, R = origX + origW, B = origY + origH;

  if (dir.length === 2 && el !== board) {
    // angolo: ridimensionamento proporzionale, ancorato all'angolo opposto (il rettangolo invece è libero)
    const nw = origW + (hasE ? dx : -dx);
    const nh = origH + (hasS ? dy : -dy);
    const k = Math.max(nw / origW, nh / origH, min / origW, min / origH);
    const w = origW * k, h = origH * k;
    L = hasW ? origX + origW - w : origX; R = L + w;
    T = hasN ? origY + origH - h : origY; B = T + h;
  } else {
    // lato (o angolo libero): si sposta solo quel bordo
    if (hasE) R = Math.max(L + min, sx(origX + origW + dx));
    if (hasW) L = Math.min(origX + origW - min, sx(origX + dx));
    if (hasS) B = Math.max(T + min, sy(origY + origH + dy));
    if (hasN) T = Math.min(origY + origH - min, sy(origY + dy));
  }
  el.style.left = L + 'px'; el.style.top = T + 'px';
  el.style.width = (R - L) + 'px'; el.style.height = (B - T) + 'px';
}

let dito = false;
// Tocco aptico mentre si trascina un segnalino col dito: un colpetto a ogni casella, più forte se va veloce.
let apticoUltimo = null;
function apticoPasso(p, quando) {
  if (!window.LibreAptico) return;
  if (!apticoUltimo) apticoUltimo = { x: origX, y: origY, t: quando - 250 };
  const passo = Math.hypot(p.x - apticoUltimo.x, p.y - apticoUltimo.y);
  if (passo < grid.size * 0.9) return;
  const veloce = passo / grid.size / Math.max(30, quando - apticoUltimo.t) * 1000;   // caselle al secondo
  apticoUltimo = { x: p.x, y: p.y, t: quando };
  if (dito) LibreAptico.colpo(0.25 + veloce * 0.04, 0.6);
}

viewport.addEventListener('pointermove', e => {
  if (!mode) return;
  dito = e.pointerType === 'touch';
  const dx = e.clientX - startX, dy = e.clientY - startY;
  if (mode === 'ping') {
    if (livePing || Math.hypot(dx, dy) <= 6) return;
    clearTimeout(holdTimer); holdTimer = 0; mode = 'marquee'; marqueeEl.hidden = false;   // si sta trascinando: niente ping, rettangolo di selezione
  }
  if (mode === 'marquee') {
    Object.assign(marqueeEl.style, { left: Math.min(startX, e.clientX) + 'px', top: Math.min(startY, e.clientY) + 'px', width: Math.abs(dx) + 'px', height: Math.abs(dy) + 'px' });
    return;
  }
  if (mode === 'pan') {
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    view.x = origX + dx;
    view.y = origY + dy;
    applyView();
  } else if (mode === 'photo') {
    // le foto vivono nelle coordinate della mappa: dividi per lo zoom
    const p = snapSposta(origX, origY, origX + dx / view.s, origY + dy / view.s, num(activeEl, 'width'), num(activeEl, 'height'));
    activeEl.style.left = p.x + 'px';
    activeEl.style.top  = p.y + 'px';
    if (Math.hypot(dx, dy) > 3) photoMoved = true;
    if (photoMoved) apticoPasso(p, e.timeStamp);
    for (const g of group) { g.el.style.left = g.x + (p.x - origX) + 'px'; g.el.style.top = g.y + (p.y - origY) + 'px'; }
    if (photoMoved && typeof misuraTrascinamento === 'function') misuraTrascinamento(activeEl, origX, origY);
  } else if (mode === 'frame') {
    const nx = origX + dx / view.s, ny = origY + dy / view.s;
    if (activeEl === board) {                 // il rettangolo porta con sé l'immagine
      board.style.left = nx + 'px'; board.style.top = ny + 'px';
      if (companion) { bgBox.style.left = companion.x + (nx - origX) + 'px'; bgBox.style.top = companion.y + (ny - origY) + 'px'; }
    } else {                                  // l'immagine si aggancia ai bordi del rettangolo
      const b = boardRect();
      bgBox.style.left = snapMove(nx, origW, [b.x, b.x + b.w]) + 'px';
      bgBox.style.top = snapMove(ny, origH, [b.y, b.y + b.h]) + 'px';
    }
  } else if (mode === 'resize') {
    resizeEl(activeEl, dx / view.s, dy / view.s);
  } else if (mode === 'rotate') {
    // gradi interi; con Maiusc a scatti di 15°, e senza si aggancia da solo ai quattro lati se ci si passa vicino
    let a = origRot + (Math.atan2(e.clientY - rotCy, e.clientX - rotCx) - rotA0) * 180 / Math.PI;
    a = e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a);
    const q = Math.round(a / 90) * 90;
    if (!e.shiftKey && Math.abs(a - q) <= 3) a = q;
    ruotaSegnalino(activeEl, a);
  }
  if (activeEl === board || activeEl === bgBox) { syncFill(); clipBg(); placeGrid(); }
});

function stop() {
  if (mode === 'marquee') finishMarquee();
  if (mode === 'photo' && !photoMoved && selection.length > 1) select(activeEl);     // clic semplice: resta solo questo
  // passato per un passaggio (le scale fra due piani)? esce dall'altra parte (per i giocatori in rete decide il server)
  if (mode === 'photo' && photoMoved && activeEl && typeof dopoSpostamento === 'function') dopoSpostamento([[activeEl, origX, origY], ...group.map(g => [g.el, g.x, g.y])]);
  group = [];
  // il segnalino posato
  if (mode === 'photo' && photoMoved && dito && window.LibreAptico) LibreAptico.colpo(0.75, 0.3);
  apticoUltimo = null; dito = false;
  if (typeof misuraTrascinamento === 'function') misuraTrascinamento(null);
  const wasFrame = activeEl === bgBox || activeEl === board;
  clearTimeout(holdTimer); holdTimer = 0;
  if (livePing) { livePing.held = false; livePing = null; }     // rilasciato: il ping smette di crescere e sbiadisce
  mode = null; companion = null;
  viewport.classList.remove('panning');
  if (activeEl) activeEl.classList.remove('dragging', 'rotating');
  activeEl = null;
  if (wasFrame) applyView();     // i limiti della vista e la griglia dipendono dal rettangolo e dallo sfondo
  scheduleBoardSave();
}
viewport.addEventListener('pointerup', () => { rightPhoto = null; stop(); });
viewport.addEventListener('pointercancel', stop);

// ---------- Ping: tieni premuto e partono delle onde dal cursore ----------
// Il ping sta sulla mappa: il centro e il raggio sono in coordinate del mondo, quindi resta nello stesso
// punto se sposti la vista e cresce o rimpicciolisce con lo zoom. La dimensione delle impostazioni è in
// cm (vale per lo zoom di chi lo fa) oppure in caselle della griglia (diametro: uguale per tutti, a
// qualunque zoom). Chi lo riceve ha raggio e velocità già in unità del mondo (o.r, o.v).
// Due modi di disegnarlo, scelti da chi lo guarda:
//  - onde (predefinito): anelli che si allargano dal punto e svaniscono, uno dietro l'altro; finché si
//    tiene premuto ne partono altri;
//  - legacy: il cerchio pieno di prima, che cresce finché si tiene premuto e poi sbiadisce.
// Con il ping a caselle il cerchio arriva sempre alla misura piena, anche se si lascia subito.
const pingAGriglia = () => settings.ping.modo === 'griglia' && +grid.size > 0;
const pingTempo = () => clamp(settings.ping.size / (settings.ping.speed || 1), 0.2, 1.5);    // secondi per crescere (legacy)
function pingMondo() {
  if (pingAGriglia()) {
    const r = clamp(+settings.ping.caselle || 2, 0.5, 20) * grid.size / 2;
    return { r, v: r / pingTempo() };
  }
  return { r: settings.ping.size * CM / view.s, v: settings.ping.speed * CM / view.s };
}
function startPing(x, y, o) {
  const { color, fade } = settings.ping;
  const wx = (x - view.x) / view.s, wy = (y - view.y) / view.s;
  const def = pingMondo();
  const max = +(o && o.r) > 0 ? +o.r : def.r, rate = +(o && o.v) > 0 ? +o.v : def.v;   // unità del mondo e unità/s
  const mio = !o || !o.altrui, pieno = mio && (pingAGriglia() || !!(o && o.pieno));   // pieno: arriva alla misura piena anche senza tenere premuto
  const ping = { held: true };
  if (mio) livePing = ping;
  if (!settings.ping.legacy) return pingOnde(wx, wy, max, rate, (o && o.color) || color, ping, mio && !pieno);
  const el = document.createElement('div');
  el.className = 'ping';
  el.style.setProperty('--pc', (o && o.color) || color);
  pingsEl.appendChild(el);
  const t0 = performance.now();
  let tf = 0, r = 0;
  const frame = now => {
    if (!tf) {
      r = Math.min(max, (now - t0) / 1000 * rate);
      if (r >= max || (!ping.held && !pieno)) { tf = now; if (livePing === ping && r >= max) livePing = null; }   // crescita finita (o rilascio): inizia a sbiadire
    }
    el.style.left = (wx * view.s + view.x) + 'px'; el.style.top = (wy * view.s + view.y) + 'px';
    el.style.width = el.style.height = 2 * r * view.s + 'px';
    if (tf) {
      const k = fade > 0 ? (now - tf) / fade : 1;
      if (k >= 1) { el.remove(); return; }
      el.style.opacity = 1 - k;
    }
    requestAnimationFrame(frame);
  };
  frame(t0);
}
// Le onde: ogni anello va da 0 al raggio pieno in `dur` secondi, rallentando; resta spesso finché
// cresce, poi si assottiglia e svanisce. Il secondo parte poco dopo il primo; tenendo premuto ne
// partono altri (solo per il proprio ping, al massimo per 20 secondi).
function pingOnde(wx, wy, max, rate, colore, ping, ripete) {
  const dur = clamp(4 * max / (rate || 1), 0.6, 2.4) * 1000, passo = dur * 0.32;
  const t0 = performance.now(), onde = [];
  let partite = 0;
  const nuova = () => {
    const el = document.createElement('div');
    el.className = 'pingOnda';
    el.style.setProperty('--pc', colore);
    pingsEl.appendChild(el);
    onde.push({ el, t: t0 + partite * passo });
    partite++;
  };
  const frame = now => {
    // la prima e la seconda partono sempre; le altre solo mentre si tiene premuto
    while (now >= t0 + partite * passo && (partite < 2 || (ripete && ping.held && now - t0 < 20000))) nuova();
    if (!ping.held && livePing === ping) livePing = null;
    const cx = wx * view.s + view.x, cy = wy * view.s + view.y, rpx = max * view.s;
    const spesso = clamp(rpx * 0.11, 3, 12);
    for (let i = onde.length - 1; i >= 0; i--) {
      const o = onde[i], k = (now - o.t) / dur;
      if (k < 0) continue;
      if (k >= 1) { o.el.remove(); onde.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - k, 3);                       // rallenta verso la fine
      const r = rpx * e, w = spesso * (k < 0.55 ? 1 : 1 - 0.75 * (k - 0.55) / 0.45);
      Object.assign(o.el.style, { left: cx + 'px', top: cy + 'px', width: 2 * r + 'px', height: 2 * r + 'px', borderWidth: w + 'px', opacity: k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4 });
    }
    if (onde.length || (ripete && ping.held && now - t0 < 20000)) requestAnimationFrame(frame);
    else if (livePing === ping) livePing = null;
  };
  nuova();
  frame(t0);
}

// ---------- Foto (segnalini) sulla mappa ----------
const HANDLES = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];   // i lati prima, gli angoli sopra
let added = 0;
const addHandles = el => { for (const d of HANDLES) { const hd = document.createElement('div'); hd.className = 'handle'; hd.dataset.d = d; el.appendChild(hd); } };
// La maniglia della rotazione: un pallino sopra il segnalino, collegato da una lineetta (solo per le immagini).
function addRotHandle(el) {
  const hd = document.createElement('div');
  hd.className = 'handle'; hd.dataset.d = 'rot';
  hd.title = tr('Trascina per ruotare (Maiusc: a scatti di 15°, doppio clic: dritto)');
  el.appendChild(hd);
}
/** Gira l'immagine del segnalino (in gradi, 0-359; 0 = dritto). Il riquadro, le maniglie e le icone restano dritti. */
function ruotaSegnalino(el, gradi) {
  const g = ((Math.round(+gradi || 0) % 360) + 360) % 360;
  if (g) el.dataset.rot = String(g); else delete el.dataset.rot;
  if (typeof applyLook === 'function') applyLook(el);
}
addHandles(bgBox);
addHandles(board);

function createPhoto(url, w, h, l, t, aid, silent, lay) {
  const photo = document.createElement('div');
  photo.className = 'photo';
  photo.dataset.layer = lay || 'tokens';
  if (aid != null) photo.dataset.aid = aid;
  Object.assign(photo.style, { width: w + 'px', height: h + 'px', left: l + 'px', top: t + 'px', zIndex: ++zTop });
  const img = new Image();
  // Un'immagine della sessione può non essere ancora arrivata: si riprova qualche volta
  // prima di dare per perso il segnalino.
  let tries = 0;
  img.onerror = () => {
    if (/\/asset\/[a-f0-9]{64}/.test(url) && ++tries <= 6) { setTimeout(() => { img.src = url + '?r=' + tries; }, 900 * tries); return; }
    photo.remove(); setSelection(selection); scheduleBoardSave();
  };
  img.src = url; img.draggable = false; img.alt = typeof tr === 'function' ? tr('Segnalino') : '';
  photo.appendChild(img);
  addHandles(photo);
  addRotHandle(photo);
  world.appendChild(photo);
  if (!silent) { select(photo); scheduleBoardSave(); }
  return photo;
}

// `at` = centro in coordinate mappa (es. punto di rilascio); senza, va al centro dello schermo
function addPhotoToMap(url, at, aid) {
  const img = new Image();
  img.onload = () => {
    let w = Math.min(img.naturalWidth, 250);
    let h = w * img.naturalHeight / img.naturalWidth;
    const fit = grid.show && grid.fitToken;           // con la griglia visibile il lato lungo è una casella
    if (fit) { const k = grid.size / Math.max(img.naturalWidth, img.naturalHeight); w = img.naturalWidth * k; h = img.naturalHeight * k; }
    let l, t;
    if (at && fit && grid.snap) {                     // al centro della casella sotto il rilascio
      ({ x: l, y: t } = cellFit(at.x, at.y, w, h));
    }
    else if (at) { l = at.x - w / 2; t = at.y - h / 2; }
    else {
      const off = (added++ % 8) * 20;
      l = (innerWidth / 2 - view.x) / view.s - w / 2 + off;
      t = (innerHeight / 2 - view.y) / view.s - h / 2 + off;
    }
    const p = fit && grid.snap && at ? { x: l, y: t } : snapPoint(l, t, w, h);
    if (layer === 'map') setLayer('tokens');
    createPhoto(url, w, h, p.x, p.y, aid, false, layer === 'hidden' ? 'hidden' : 'tokens');
  };
  img.src = url;
}

// Duplica con stessa dimensione e proporzioni, spostata di poco (di una cella se la griglia aggancia)
// Copia un oggetto con TUTTE le sue impostazioni (misure, livello, collegamento alla scheda, forma...)
function cloneEl(src, dx, dy) {
  const l = num(src, 'left') + dx, t = num(src, 'top') + dy, w = num(src, 'width'), h = num(src, 'height');
  const el = src._shape ? createShape({ ...src._shape }, w, h, l, t, src.dataset.layer)
    : createPhoto(src.querySelector('img').src, w, h, l, t, src.dataset.aid, false, src.dataset.layer);
  for (const k of Object.keys(src.dataset)) if (k !== 'aid' && k !== 'pid') el.dataset[k] = src.dataset[k];   // la copia è un segnalino nuovo: id suo (anche nei turni)
  applyLook(el);
  return el;
}
function duplicatePhoto(src) {
  const d = grid.snap ? grid.size : 20 / view.s;
  return cloneEl(src, d, d);
}

// Canc / Backspace elimina la foto selezionata
addEventListener('keydown', e => {
  if ((e.key === 'Delete' || e.key === 'Backspace') && selected && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
    e.preventDefault();
    for (const p of selection) p.remove();
    setSelection([]);
    scheduleBoardSave();
  }
});

// Rilascio di una miniatura sulla mappa
viewport.addEventListener('dragover', e => {
  const t = e.dataTransfer.types;
  if (t.includes('application/x-asset') || (t.includes('Files') && cartelleAttive())) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
});
viewport.addEventListener('drop', e => {
  // una mappa di Dungeondraft (.dd2vtt, .uvtt) lasciata sulla mappa diventa una scena nuova
  const mappe = [...(e.dataTransfer.files || [])].filter(f => typeof eUvtt === 'function' && eUvtt(f));
  if (mappe.length) { e.preventDefault(); if (cartelleAttive()) importaMappeUvtt(mappe); return; }
  const raw = e.dataTransfer.getData('application/x-asset');
  if (!raw) return;
  e.preventDefault();
  const a = JSON.parse(raw);
  if (SFONDO_ANIM.eVideoNome(a.name)) return setBackground(a.url, a.id, { anim: 'video' });     // un video sulla mappa è lo sfondo
  addPhotoToMap(a.url, { x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s }, a.id);
});

async function importaMappeUvtt(files) {
  let ultima = null;
  for (const f of files) {
    const sc = newScene(f.name.replace(/\.[^.]+$/, '').slice(0, 40), 'map');
    try { setStatus('⟦hourglassNotDone⟧ ' + tr('Importo {nome}…', { nome: f.name })); const testo = await scenaDaUvtt(f, sc); scenes.push(sc); ultima = sc; setStatus(testo); }
    catch (err) { setStatus('⟦crossMark⟧ ' + f.name + ': ' + err.message); }
  }
  if (ultima) { await showScene(ultima); scheduleBoardSave(); }
}

// ---------- Sfondo della scena ----------
let bgPezzi = null;           // i pezzi a piena risoluzione dello sfondo (mappa enorme), vedi js/mappa/mappa-pezzi.js
function setBgBox(bg) {
  bgPezzi = bg && !bg.anim && bg.pezzi && Array.isArray(bg.pezzi.t) && bg.pezzi.t.length ? bg.pezzi : null;
  if (window.MAPPA_PEZZI) MAPPA_PEZZI.imposta(bgPezzi);
  if (!bg) {
    bgBox.hidden = true; bgBox.dataset.url = ''; bgBox.dataset.aid = ''; bgBox.dataset.anim = '';
    map.removeAttribute('src'); map.hidden = false; fermaVideo();
    refreshEditing();
    return;
  }
  bgBox.hidden = false;
  Object.assign(bgBox.style, { left: bg.x + 'px', top: bg.y + 'px', width: bg.w + 'px', height: bg.h + 'px' });
  bgBox.dataset.url = bg.url; bgBox.dataset.aid = bg.aid ?? ''; bgBox.dataset.gid = bg.gid || '';
  // «anim»: 'video' (mp4/webm in loop, muto) o 'img' (GIF, WebP o PNG animati); niente = immagine ferma
  bgBox.dataset.anim = bg.anim === 'video' || bg.anim === 'img' ? bg.anim : '';
  mostraSfondo(bg.url);
  refreshEditing();
}
// ---------- Sfondi animati (vedi js/mappa/sfondo-animato.js) ----------
mapVideo.muted = true; mapVideo.defaultMuted = true;          // senza audio: la musica è un'altra cosa
function fermaVideo() {
  mapVideo.hidden = true;
  if (!mapVideo.dataset.url) return;
  mapVideo.pause(); mapVideo.removeAttribute('src'); mapVideo.dataset.url = '';
  try { mapVideo.load(); } catch {}
}
function mostraSfondo(indirizzo) {
  const anim = bgBox.dataset.anim, url = SFONDO_ANIM.urlMedia(indirizzo);
  if (!url) { map.removeAttribute('src'); fermaVideo(); return; }
  map.dataset.nw = map.dataset.nh = '';
  if (anim === 'video') {
    map.removeAttribute('src'); map.hidden = true;
    mapVideo.hidden = false;
    // #t=0.001: Safari (iPhone) altrimenti mostra nero finché il video non parte
    if (mapVideo.dataset.url !== url) { mapVideo.dataset.url = url; mapVideo.src = url + (url.includes('#') ? '' : '#t=0.001'); }
    muoviVideo();
    return;
  }
  fermaVideo(); map.hidden = false;
  if (anim === 'img') {                         // né copia ridotta né canvas: perderebbero il movimento
    map.src = url;
    if (!SFONDO_ANIM.attivo) SFONDO_ANIM.fermaImmagine(url).then(f => { if (bgBox.dataset.url === indirizzo && bgBox.dataset.anim === 'img' && !SFONDO_ANIM.attivo) map.src = f; }, () => {});
    return;
  }
  map.src = url;
  riduciSulTelefono(indirizzo);
}
// il video gira solo se il movimento è acceso e la pagina si vede (in un'altra scheda consumerebbe per niente)
function muoviVideo() {
  if (mapVideo.hidden || !mapVideo.dataset.url) return;
  if (SFONDO_ANIM.attivo && !document.hidden) { if (mapVideo.paused) { const p = mapVideo.play(); if (p) p.catch(() => {}); } }
  else if (!mapVideo.paused) mapVideo.pause();
}
document.addEventListener('visibilitychange', muoviVideo);
// se il browser non lo fa partire da solo (risparmio energetico dell'iPhone), parte al primo tocco
addEventListener('pointerdown', () => { if (mapVideo.paused) muoviVideo(); }, { passive: true, capture: true });
mapVideo.addEventListener('loadedmetadata', () => { if (typeof ridisegnaTela === 'function') ridisegnaTela(); });
SFONDO_ANIM.quandoCambia(() => { if (!bgBox.hidden && bgBox.dataset.anim) { mostraSfondo(bgBox.dataset.url); if (typeof ridisegnaTela === 'function') ridisegnaTela(); } });
// Sul telefono una mappa enorme (oltre 4096 px di lato) si mostra da una copia ridotta, fatta qui
// e tenuta solo in memoria: la campagna resta com'è. Le misure restano quelle dell'originale.
const LATO_TELEFONO = 4096, copieRidotte = new Map();
async function riduciSulTelefono(url) {
  map.dataset.nw = map.dataset.nh = '';
  if (!matchMedia('(pointer: coarse)').matches || !url || typeof createImageBitmap !== 'function') return;
  try {
    let copia = copieRidotte.get(url);
    if (!copia) {
      const im = new Image(); im.src = url; await im.decode();
      const lato = Math.max(im.naturalWidth, im.naturalHeight);
      if (lato <= LATO_TELEFONO) return;
      const k = LATO_TELEFONO / lato, w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(im, 0, 0, w, h);
      const blob = await new Promise(r => c.toBlob(r, 'image/webp', .9));
      if (!blob) return;
      copia = { src: URL.createObjectURL(blob), nw: im.naturalWidth, nh: im.naturalHeight };
      copieRidotte.set(url, copia);
    }
    if (bgBox.dataset.url !== url) return;            // nel frattempo è cambiato lo sfondo
    map.dataset.nw = copia.nw; map.dataset.nh = copia.nh;
    map.src = copia.src;
  } catch {}
}
const misuraMappa = () => bgPezzi ? { w: bgPezzi.w, h: bgPezzi.h } : bgBox.dataset.anim === 'video' ? { w: mapVideo.videoWidth, h: mapVideo.videoHeight }
  : { w: +map.dataset.nw || map.naturalWidth, h: +map.dataset.nh || map.naturalHeight };
// legge le misure naturali dell'immagine (o del video): {url, aid, x, y, w, h, anim?} oppure null se non si carica
const loadBg = (url, aid, anim) => anim === 'video'
  ? SFONDO_ANIM.misureVideo(url).then(m => m ? { url, aid, x: 0, y: 0, w: m.w, h: m.h, anim } : null)
  : new Promise(res => {
    const im = new Image();
    im.onload = () => res({ url, aid, x: 0, y: 0, w: im.naturalWidth, h: im.naturalHeight, ...(anim === 'img' ? { anim } : {}) });
    im.onerror = () => res(null);
    im.src = url;
  });
// «anim» se lo si sa già (appena caricato); altrimenti si guarda il file («nome» aiuta a riconoscere i video)
async function setBackground(url, aid, { anim, nome, pezzi } = {}) {
  if (anim === undefined) anim = await SFONDO_ANIM.tipoDaUrl(url, nome);
  const bg = await loadBg(url, aid, anim);
  if (!bg) { setStatus(anim === 'video' ? '⟦crossMark⟧ ' + tr('Questo video non si apre in questo browser: prova un mp4 (H.264) o un webm.') : '⟦crossMark⟧ Non riesco a leggere questa immagine come sfondo.'); return; }
  // l'anteprima di una mappa a pezzi (scelta tra gli assets: i pezzi si ritrovano dalla loro cartella):
  // il rettangolo prende le misure dell'originale
  if (!anim && !pezzi && nome && window.MAPPA_PEZZI) pezzi = MAPPA_PEZZI.daAsset({ name: nome }, data);
  if (!anim && pezzi) { bg.pezzi = pezzi; bg.w = pezzi.w; bg.h = pezzi.h; }
  setBgBox(bg);
  setBoard({ x: bg.x, y: bg.y, w: bg.w, h: bg.h });     // il rettangolo copre tutta la mappa
  fitView(false, 0.9);
  updatePageColor();
  scheduleBoardSave();
}

// ---------- Colore della pagina dall'immagine di sfondo (colore più presente) ----------
const colorCache = new Map();
function dominantColor(url, anim) {
  return new Promise(async res => {
    const im = anim === 'video' ? await SFONDO_ANIM.fotogramma(url) : new Image();
    if (!im) return res(null);
    const w = () => im.naturalWidth || im.width, h = () => im.naturalHeight || im.height;     // un'immagine o (video) un canvas
    const leggi = () => {
      try {
        const k = Math.min(1, 64 / Math.max(w(), h()));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w() * k)); c.height = Math.max(1, Math.round(h() * k));
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(im, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height).data, buckets = new Map();
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          const key = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);   // 16 livelli per canale
          let b = buckets.get(key); if (!b) buckets.set(key, b = [0, 0, 0, 0]);
          b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2];
        }
        let best = null;
        for (const b of buckets.values()) if (!best || b[0] > best[0]) best = b;
        res(best ? `rgb(${Math.round(best[1] / best[0])}, ${Math.round(best[2] / best[0])}, ${Math.round(best[3] / best[0])})` : null);
      } catch { res(null); }      // es. aprendo index.html con doppio clic il browser blocca la lettura dei pixel
    };
    if (anim === 'video') return leggi();
    im.onload = leggi;
    im.onerror = () => res(null);
    im.src = url;
  });
}
async function updatePageColor() {
  const root = document.documentElement, url = settings.autoBg && !bgBox.hidden ? bgBox.dataset.url : '';
  let color = null;
  if (url) {
    if (!colorCache.has(url)) colorCache.set(url, await dominantColor(url, bgBox.dataset.anim));
    if (bgBox.dataset.url !== url || !settings.autoBg) return;       // nel frattempo è cambiato qualcosa
    color = colorCache.get(url);
  }
  if (color) root.style.setProperty('--page-bg', color); else root.style.removeProperty('--page-bg');
  document.querySelector('meta[name=theme-color]').content = color || getComputedStyle(root).getPropertyValue('--bg').trim();
  if (typeof fogApply === 'function') fogApply();            // la nebbia «automatica» ha il colore dello sfondo
}

// ---------- Tema ----------
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  document.documentElement.dataset.theme = settings.theme === 'system' ? (darkMq.matches ? 'dark' : 'light') : settings.theme;
  updatePageColor();
}
darkMq.addEventListener('change', () => settings.theme === 'system' && applyTheme());


// ---------- Scene ----------
function newScene(name, type) {
  const g = { ...settings.gridDefault, show: type === 'map' };
  if (type !== 'map') g.snap = false;
  return { id: uid(), name, type, bg: null, board: { ...DEFAULT_RECT }, grid: g, photos: [], view: null };
}

// scrive nella scena attiva quello che c'è sullo schermo
function captureScene() {
  if (!cur) return;
  cur.view = { x: view.x, y: view.y, s: view.s, w: innerWidth, h: innerHeight };
  cur.board = rectOf(board);
  cur.bg = bgBox.hidden ? null : { ...rectOf(bgBox), url: rifImmagine(bgBox.dataset.url, bgBox.dataset.gid), gid: bgBox.dataset.gid || undefined, aid: bgBox.dataset.aid === '' ? undefined : +bgBox.dataset.aid, anim: bgBox.dataset.anim || undefined, pezzi: bgPezzi || undefined };
  cur.photos = [...world.querySelectorAll('.photo')].map(p => ({
    id: p.dataset.pid && p.dataset.pid !== 'pending' ? p.dataset.pid : (p.dataset.pid = uid()),
    owner: p.dataset.owner || undefined, gid: p.dataset.gid || undefined,
    url: p._shape ? undefined : rifImmagine(p.querySelector('img').getAttribute('src'), p.dataset.gid), shape: p._shape, layer: p.dataset.layer, aid: p.dataset.aid === undefined ? undefined : +p.dataset.aid,
    l: num(p, 'left'), t: num(p, 'top'), w: num(p, 'width'), h: num(p, 'height'), z: +p.style.zIndex, sheet: p.dataset.sheet, name: p.dataset.name, round: p.dataset.round, ring: p.dataset.ring,
    rot: +p.dataset.rot || undefined, fx: p.dataset.fx || undefined, crossed: p.dataset.crossed ? true : undefined, vals: p.dataset.vals || undefined,
    ...(typeof luceDatiSegnalino === 'function' ? luceDatiSegnalino(p) : {})
  }));
  if (typeof drawSnapshot === 'function') cur.draw = drawSnapshot();
}

// Un'immagine si salva sempre con il suo riferimento stabile («gs:<hash>» per il deposito della
// partita, «assets/…» per quelle della campagna), mai con l'indirizzo calcolato per mostrarla
// (http://127.0.0.1:<porta>/asset/<hash>): la porta cambia a ogni avvio e l'immagine sparirebbe.
// Le campagne salvate così dalle versioni prima si sistemano da sole quando si rileggono.
function rifImmagine(url, gid) {
  if (gid) return 'gs:' + gid;
  const m = /^https?:\/\/(?:127\.0\.0\.1|localhost):\d+\/asset\/([a-f0-9]{64})/.exec(String(url || ''));
  if (m) return 'gs:' + m[1];
  const a = /^https?:\/\/(?:127\.0\.0\.1|localhost):\d+\/(assets\/.+)$/.exec(String(url || ''));
  return a ? decodeURI(a[1]) : url;
}
// i link blob: durano solo una sessione: in modalità "solo browser" si ritrovano tramite l'id dell'asset
function resolveUrl(o) {
  if (!o || !o.url) return null;
  if (!o.gid && /^https?:/.test(o.url)) { const r = rifImmagine(o.url); if (r !== o.url) o = { ...o, url: r }; }
  // «gs:<hash>» è un file del deposito della sessione: lo serve il server di gioco locale
  const gid = o.gid || (o.url.startsWith('gs:') ? o.url.slice(3) : null);
  if (gid && typeof netAssetUrl === 'function') return netAssetUrl(gid);
  if (o.url.startsWith('gs:')) return null;
  if (o.aid != null && store === localStore) return data.items.find(i => i.id === o.aid)?.url || null;
  return o.url.startsWith('blob:') ? null : o.url;
}

/** Un segnalino (o un disegno) dai dati salvati o arrivati dal server; null se l'immagine non c'è. */
function creaDaDati(p) {
  if (p.shape) {
    const el = createShape(p.shape, p.w, p.h, p.l, p.t, p.layer, true);
    if (p.sheet) el.dataset.sheet = p.sheet;
    if (p.id) el.dataset.pid = p.id;
    if (p.owner) el.dataset.owner = p.owner;
    return el;
  }
  const url = resolveUrl(p);
  if (!url) return null;
  const el = createPhoto(url, p.w, p.h, p.l, p.t, p.aid, true, p.layer);
  datiSuSegnalino(el, p);
  return el;
}
/** Nome, scheda, proprietario, effetti, immagine condivisa: dai dati al segnalino che c'è già. */
function datiSuSegnalino(el, p) {
  for (const k of ['sheet', 'name', 'round', 'ring']) if (p[k]) el.dataset[k] = p[k]; else delete el.dataset[k];
  const gr = ((Math.round(+p.rot || 0) % 360) + 360) % 360;    // la rotazione (gradi)
  if (gr) el.dataset.rot = String(gr); else delete el.dataset.rot;
  if (p.id) el.dataset.pid = p.id;
  if (p.owner) el.dataset.owner = p.owner; else delete el.dataset.owner;
  if (typeof fxDaDati === 'function') fxDaDati(el, p);
  const g = p.gid || (String(p.url).startsWith('gs:') ? p.url.slice(3) : '');
  if (g) el.dataset.gid = g; else delete el.dataset.gid;
  applyLook(el);
}

async function showScene(sc) {
  if (cur && cur !== sc) captureScene();
  cur = sc; grid = sc.grid;
  stopTween(); select(null);
  world.replaceChildren();
  for (const p of sc.photos.slice().sort((a, b) => a.z - b.z)) creaDaDati(p);
  if (typeof drawLoad === 'function') drawLoad(sc.draw);
  if (typeof updateTokenBars === 'function') updateTokenBars();
  setBoard(sc.board);
  const url = resolveUrl(sc.bg);
  setBgBox(url ? { ...sc.bg, url, gid: sc.bg.gid || (String(sc.bg.url).startsWith('gs:') ? sc.bg.url.slice(3) : undefined) } : null);
  attesaMappa();
  setLayer('tokens');
  paintGrid();
  const vista = sc.view && adattaVista(sc.view);
  if (vista) { Object.assign(view, { x: vista.x, y: vista.y, s: vista.s }); applyView(); } else fitView(false, 0.9);
  updatePageColor();
  renderSceneUI(); syncSettings();
}

// mappa grande ancora in arrivo: dopo un quarto di secondo compare l'anello sopra la scena, e sparisce appena l'immagine c'è.
// Uno solo alla volta: cambiando di nuovo scena (anche verso una senza mappa o con un video, dove 'load' non arriva) il
// velo di prima si chiude subito.
let attesaMappaFine = null;
function attesaMappa() {
  if (attesaMappaFine) attesaMappaFine();
  if (!window.LibreAttesa || document.getElementById('attesaIniziale') || !map.src || map.complete) return;
  const v = LibreAttesa.schermata('Carico la mappa…', { ritardo: 250, velo: true, massimo: 15000 });
  const fine = () => { map.removeEventListener('load', fine); map.removeEventListener('error', fine); v.chiudi(); if (attesaMappaFine === fine) attesaMappaFine = null; };
  map.addEventListener('load', fine); map.addEventListener('error', fine);
  attesaMappaFine = fine;
}

async function switchScene(id) {
  closeSceneMenu();
  const sc = scenes.find(s => s.id === id);
  if (!sc || sc === cur) return;
  await showScene(sc);
  scheduleBoardSave();
}

// menu delle scene
const sceneMenu = $('sceneMenu'), sceneBtn = $('sceneBtn');
const closeSceneMenu = () => { sceneMenu.hidden = true; sceneBtn.setAttribute('aria-expanded', 'false'); };
sceneBtn.addEventListener('click', () => {
  const open = sceneMenu.hidden;
  sceneMenu.hidden = !open;
  sceneBtn.setAttribute('aria-expanded', open);
});
addEventListener('pointerdown', e => { if (!sceneMenu.hidden && !$('sceneWrap').contains(e.target)) closeSceneMenu(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape') closeSceneMenu(); });

function renderSceneUI() {
  $('sceneName').textContent = cur.name;
  // la vista giocatore ha un titolo suo: chi fa lo streaming di una sola finestra (OBS, Discord) distingue le due
  document.title = (document.documentElement.classList.contains('vista-giocatore') ? 'VISTA GIOCATORE - ' : '') + 'LIBRE VTT - ' + cur.name;
  IC.rich($('sceneIcon'), cur.type === 'map' ? '⟦worldMap⟧' : '⟦clapperBoard⟧');
  $('gridSceneName').textContent = '«' + cur.name + '»';
  if ($('sceneFolderNew')) $('sceneFolderNew').hidden = !cartelleAttive();
  $('sceneList').replaceChildren(...alberoScene(sc => {
    const row = document.createElement('div');
    row.className = 'sceneRow' + (sc === cur ? ' active' : '');
    row.dataset.id = sc.id;
    const pick = document.createElement('button');
    pick.type = 'button'; pick.className = 'pick';
    const ic = document.createElement('span'); IC.rich(ic, sc.type === 'map' ? '⟦worldMap⟧' : '⟦clapperBoard⟧');
    const nm = document.createElement('span'); nm.textContent = sc.name; nm.title = sc.name; nm.dataset.noi18n = '';   // il nome intero anche quando si taglia
    pick.append(ic, nm);
    pick.addEventListener('click', () => switchScene(sc.id));
    const ren = document.createElement('button');
    ren.type = 'button'; ren.textContent = '✎'; ren.title = 'Rinomina'; ren.setAttribute('aria-label', 'Rinomina ' + sc.name);
    ren.addEventListener('click', () => {
      const n = prompt('Nuovo nome della scena', sc.name);
      if (n && n.trim()) { sc.name = n.trim().slice(0, 40); renderSceneUI(); scheduleBoardSave(); }
    });
    row.append(pick, ren);
    if (cartelleAttive()) {
      const sp = document.createElement('button');
      sp.type = 'button'; IC.rich(sp, '⟦fileFolder⟧'); sp.title = 'Sposta in una cartella'; sp.setAttribute('aria-label', 'Sposta ' + sc.name + ' in una cartella');
      sp.addEventListener('click', () => scegliCartella(sc));
      row.append(sp);
      row.draggable = true;
      row.addEventListener('dragstart', e => { e.dataTransfer.setData('application/x-scena', sc.id); e.dataTransfer.effectAllowed = 'move'; });
    }
    if (typeof decorateSceneRow === 'function') decorateSceneRow(row, sc);
    if (scenes.length > 1) {
      const del = document.createElement('button');
      del.type = 'button'; IC.rich(del, '⟦wastebasket⟧'); del.title = 'Elimina'; del.setAttribute('aria-label', 'Elimina ' + sc.name);
      del.addEventListener('click', async () => {
        const schede = typeof sheets !== 'undefined' ? sheets.filter(s => s.scena === sc.id).length : 0;
        const resto = schede ? '\n\n' + tr('Le sue schede ({n}) non si cancellano: passano in «Tutte le scene».', { n: schede }) : '';
        if (!confirm(tr('Eliminare la scena «{name}» con tutti i suoi segnalini?', { name: sc.name }) + resto)) return;
        const i = scenes.indexOf(sc);
        if (sc === cur) { const next = scenes[i + 1] || scenes[i - 1]; scenes.splice(i, 1); cur = null; await showScene(next); }
        else { scenes.splice(i, 1); renderSceneUI(); }
        scheduleBoardSave();
      });
      row.append(del);
    }
    if (cartelleAttive()) {                                   // sul telefono i comandi stanno dietro «⋯»
      const altro = document.createElement('button');
      altro.type = 'button'; altro.className = 'altro'; altro.textContent = '⋯'; altro.title = 'Altri comandi';
      altro.setAttribute('aria-label', 'Altri comandi'); altro.setAttribute('aria-expanded', 'false');
      altro.addEventListener('click', e => { e.stopPropagation(); altro.setAttribute('aria-expanded', row.classList.toggle('azioniAperte')); });
      row.append(altro);
    }
    return row;
  }));
  if (typeof afterSceneUI === 'function') afterSceneUI();
  if (typeof schedeLatoAggiorna === 'function') schedeLatoAggiorna();
}

// ---------- Cartelle delle scene (solo per chi conduce) ----------
// settings.cartelle = [{ id, nome, padre, chiusa }] (al massimo 3 livelli) e sc.cartella = id della
// cartella, facoltativo: le scene senza cartella stanno in cima, come prima. Eliminare una cartella
// non cancella le scene: tornano nella cartella di sopra. Ai giocatori non arriva niente (sceneFor).
const MAX_LIVELLI_CARTELLE = 3;
const cartelleAttive = () => typeof isMaster !== 'function' || isMaster();
const cartelle = () => Array.isArray(settings.cartelle) ? settings.cartelle : (settings.cartelle = []);
const cartella = id => cartelle().find(c => c.id === id) || null;
function livelloCartella(c) { let n = 0; for (let x = c; x && n < 10; x = cartella(x.padre)) n++; return n; }
/** Le righe del menu: cartelle (con il loro contenuto, se aperte) e scene, rientrate per livello. */
function alberoScene(rigaScena) {
  if (!cartelleAttive() || !cartelle().length) return scenes.map(rigaScena);
  const out = [], valida = id => !!cartella(id);
  const giu = (padre, livello) => {
    for (const c of cartelle().filter(c => (c.padre && valida(c.padre) ? c.padre : null) === padre)) {
      out.push(rigaCartella(c, livello));
      if (!c.chiusa) giu(c.id, livello + 1);
    }
    for (const sc of scenes.filter(sc => (sc.cartella && valida(sc.cartella) ? sc.cartella : null) === padre)) {
      const r = rigaScena(sc); r.style.paddingLeft = livello * 14 + 'px'; out.push(r);
    }
  };
  giu(null, 0);
  return out;
}
function rigaCartella(c, livello) {
  const row = document.createElement('div');
  row.className = 'sceneRow sceneFolder'; row.dataset.cartella = c.id; row.style.paddingLeft = livello * 14 + 'px';
  const apri = document.createElement('button');
  apri.type = 'button'; apri.className = 'pick';
  const n = scenes.filter(sc => sc.cartella === c.id).length;
  apri.innerHTML = IC.h(`<span>${c.chiusa ? '▸' : '▾'} ⟦fileFolder⟧</span><span></span>`);
  apri.lastChild.textContent = `${c.nome} (${n})`;
  apri.addEventListener('click', () => { c.chiusa = !c.chiusa; renderSceneUI(); scheduleBoardSave(); });
  const altro = (txt, tit, fn) => { const b = document.createElement('button'); b.type = 'button'; IC.rich(b, txt); b.title = tit; b.setAttribute('aria-label', tit + ' ' + c.nome); b.addEventListener('click', fn); return b; };
  row.append(apri,
    altro('✎', 'Rinomina', () => { const v = prompt('Nuovo nome della cartella', c.nome); if (v && v.trim()) { c.nome = v.trim().slice(0, 40); renderSceneUI(); scheduleBoardSave(); } }),
    ...(livelloCartella(c) < MAX_LIVELLI_CARTELLE ? [altro('＋', 'Nuova cartella dentro', () => nuovaCartella(c.id))] : []),
    altro('⟦wastebasket⟧', 'Elimina la cartella', () => eliminaCartella(c)));
  // si può lasciar cadere una scena (o una cartella) qui sopra
  row.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('application/x-scena') || e.dataTransfer.types.includes('application/x-cartella')) { e.preventDefault(); row.classList.add('sopra'); } });
  row.addEventListener('dragleave', () => row.classList.remove('sopra'));
  row.addEventListener('drop', e => { e.preventDefault(); row.classList.remove('sopra'); lasciaCadere(e, c.id); });
  row.draggable = true;
  row.addEventListener('dragstart', e => { e.dataTransfer.setData('application/x-cartella', c.id); e.dataTransfer.effectAllowed = 'move'; });
  return row;
}
function lasciaCadere(e, dove) {
  const idS = e.dataTransfer.getData('application/x-scena'), idC = e.dataTransfer.getData('application/x-cartella');
  if (idS) { const sc = scenes.find(s => s.id === idS); if (sc) spostaScena(sc, dove); }
  else if (idC) spostaCartella(cartella(idC), dove);
}
function spostaScena(sc, dove) {
  if ((sc.cartella || null) === (dove || null)) return;
  if (dove) sc.cartella = dove; else delete sc.cartella;
  const c = cartella(dove); if (c) c.chiusa = false;
  renderSceneUI(); scheduleBoardSave();
}
function spostaCartella(c, dove) {
  if (!c || c.id === dove) return;
  for (let x = cartella(dove); x; x = cartella(x.padre)) if (x.id === c.id) return;     // non dentro sé stessa
  // tutta la cartella (con quelle dentro) deve restare entro i 3 livelli
  const prof = id => 1 + Math.max(0, ...cartelle().filter(x => x.padre === id).map(x => prof(x.id)));
  if ((dove ? livelloCartella(cartella(dove)) : 0) + prof(c.id) > MAX_LIVELLI_CARTELLE) return setStatus(tr('Al massimo 3 livelli di cartelle.'));
  c.padre = dove || null; renderSceneUI(); scheduleBoardSave();
}
function nuovaCartella(padre = null) {
  const n = prompt('Nome della nuova cartella', tr('Cartella') + ' ' + (cartelle().length + 1));
  if (!n || !n.trim()) return;
  cartelle().push({ id: uid(), nome: n.trim().slice(0, 40), padre, chiusa: false });
  const p = cartella(padre); if (p) p.chiusa = false;
  renderSceneUI(); scheduleBoardSave();
}
function eliminaCartella(c) {
  if (!confirm(tr('Eliminare la cartella «{nome}»? Le scene restano: tornano fuori.', { nome: c.nome }))) return;
  for (const sc of scenes) if (sc.cartella === c.id) { if (c.padre) sc.cartella = c.padre; else delete sc.cartella; }
  for (const x of cartelle()) if (x.padre === c.id) x.padre = c.padre || null;
  settings.cartelle = cartelle().filter(x => x !== c);
  renderSceneUI(); scheduleBoardSave();
}
/** Dal pulsante 📁 (anche col dito): sceglie la cartella con un numero. */
function scegliCartella(sc) {
  const voci = [{ id: null, nome: tr('(fuori dalle cartelle)') }];
  const giu = (padre, liv) => { for (const c of cartelle().filter(c => (c.padre || null) === padre)) { voci.push({ id: c.id, nome: '  '.repeat(liv) + c.nome }); giu(c.id, liv + 1); } };
  giu(null, 0);
  if (voci.length === 1) return nuovaCartella();
  const r = prompt(tr('In quale cartella spostare «{nome}»? Scrivi il numero.', { nome: sc.name }) + '\n\n' + voci.map((v, i) => `${i}. ${v.nome}`).join('\n'), '');
  if (r == null || r.trim() === '') return;
  const v = voci[parseInt(r, 10)];
  if (v) spostaScena(sc, v.id);
}
// lasciando una scena sulla zona vuota del menu, esce dalle cartelle
$('sceneList').addEventListener('dragover', e => { if (e.dataTransfer.types.includes('application/x-scena') || e.dataTransfer.types.includes('application/x-cartella')) e.preventDefault(); });
$('sceneList').addEventListener('drop', e => { if (e.target.closest('.sceneFolder')) return; e.preventDefault(); lasciaCadere(e, null); });
$('sceneNew').insertAdjacentHTML('beforebegin', '<button id="sceneFolderNew" type="button">＋ Nuova cartella</button>');
$('sceneFolderNew').addEventListener('click', () => nuovaCartella());

// finestra "Nuova scena"
const sceneDialog = $('sceneDialog'), sceneForm = $('sceneForm');
$('sceneNew').addEventListener('click', () => {
  closeSceneMenu();
  sceneForm.reset();
  $('sceneNameInput').value = tr('Scena') + ' ' + (scenes.length + 1);
  sceneDialog.showModal();
  $('sceneNameInput').select();
});
$('sceneCancel').addEventListener('click', () => sceneDialog.close());
sceneForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('sceneCreate'); btn.disabled = true;
  const type = sceneForm.elements.sceneType.value;
  const sc = newScene($('sceneNameInput').value.trim().slice(0, 40) || tr('Scena') + ' ' + (scenes.length + 1), type);
  const file = $('sceneBgInput').files[0];
  if (file && typeof eUvtt === 'function' && eUvtt(file)) {
    try { setStatus(await scenaDaUvtt(file, sc)); }
    catch (err) { setStatus('⟦crossMark⟧ ' + err.message); btn.disabled = false; return; }
  } else if (file) {
    try {
      const rec = await uploadBackground(file);
      sc.bg = await loadBg(rec.url, rec.id, rec.anim);
      if (sc.bg) sc.board = { x: sc.bg.x, y: sc.bg.y, w: sc.bg.w, h: sc.bg.h };
    } catch (err) { setStatus('⟦crossMark⟧ ' + err.message); }
  }
  scenes.push(sc);
  await showScene(sc);
  scheduleBoardSave();
  btn.disabled = false;
  sceneDialog.close();
});

// ---------- Impostazioni ----------
const SWATCHES = [['#ffffff', 'Bianco'], ['#000000', 'Nero'], ['#ff4d4d', 'Rosso'], ['#ffd93d', 'Giallo'], ['#4dff88', 'Verde'], ['#4da6ff', 'Azzurro']];

// Crea i controlli di un gruppo di impostazioni dentro `root`; lavora sull'oggetto restituito da get()
const gridFields = withShow => [
  ...(withShow ? [{ f: 'show', type: 'check', label: 'Mostra la griglia' }] : []),
  { f: 'forma', type: 'select', label: 'Forma delle caselle', options: GRIGLIA_FORME.FORMA_NOMI },
  { f: 'rot', type: 'range', label: 'Rotazione della casella', min: 0, max: 359, step: 1, unit: '°' },
  { f: 'snap', type: 'check', label: 'Aggancia le immagini alla griglia' },
  { f: 'fitToken', type: 'check', label: 'Nuovi segnalini grandi quanto una casella (con la griglia visibile)' },
  { f: 'size', type: 'range', label: 'Cella', min: 10, max: 300, step: 0.1 },
  ...(withShow ? [
    { f: 'size', type: 'number', label: 'Cella esatta', min: 10, max: 300, step: 0.1, unit: ' px', cls: 'fine' },
    { f: 'ox', type: 'number', label: 'Spostamento →', min: -300, max: 300, step: 1, unit: ' px', cls: 'fine' },
    { f: 'oy', type: 'number', label: 'Spostamento ↓', min: -300, max: 300, step: 1, unit: ' px', cls: 'fine' },
    { f: 'hideLines', type: 'check', label: 'Nascondi le linee di LIBRE VTT (resta l\'aggancio)' }
  ] : []),
  { f: 'color', type: 'color', label: 'Colore' },
  { f: 'opacity', type: 'range', label: 'Opacità', min: 10, max: 100, step: 5, unit: '%' }
];
const BORDER_FIELDS = [
  { f: 'color', type: 'color', label: 'Colore' },
  { f: 'transparent', type: 'check', label: 'Bordo trasparente' },
  { f: 'width', type: 'range', label: 'Spessore', min: 1, max: 12, step: 1, unit: ' px' }
];
const PING_FIELDS = [
  { f: 'color', type: 'color', label: 'Colore' },
  { f: 'modo', type: 'select', label: 'Misura del ping', options: [['cm', 'Centimetri'], ['griglia', 'Caselle della griglia']] },
  { f: 'caselle', type: 'number', label: 'Dimensione (diametro)', min: 0.5, max: 20, step: 0.5, unit: ' caselle' },
  { f: 'size', type: 'range', label: 'Dimensione (raggio)', min: 0.3, max: 5, step: 0.1, unit: ' cm' },
  { f: 'speed', type: 'range', label: 'Velocità di crescita', min: 0.5, max: 10, step: 0.5, unit: ' cm/s' },
  { f: 'fade', type: 'number', label: 'Durata (dissolvenza)', min: 300, max: 8000, step: 100, unit: ' ms' },
  { f: 'legacy', type: 'check', label: 'Ping legacy (il cerchio pieno delle versioni prima)' }
];
function fieldHtml(d) {
  const rng = `min="${d.min}" max="${d.max}" step="${d.step}"`;
  if (d.type === 'select') return IC.h(`<label class="row">${d.label} <select data-f="${d.f}">${d.options.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`);
  if (d.type === 'check') return IC.h(`<label class="check"><input data-f="${d.f}" type="checkbox"> ${d.label}</label>`);
  if (d.type === 'range') return IC.h(`<label class="row">${d.label} <span class="cursoreV"><input data-f="${d.f}" type="range" ${rng}><span class="valU"><output data-o="${d.f}"></output>${d.unit || ''}</span></span></label>`);
  if (d.type === 'number') return IC.h(`<label class="row${d.cls ? ' ' + d.cls : ''}">${d.label} <input data-f="${d.f}" type="number" ${rng}>${d.unit || ''}</label>`);
  return IC.h(`<div class="row">${d.label} <div class="swatches">`) +
    SWATCHES.map(([c, n]) => IC.h(`<button type="button" data-color="${c}" title="${n}" aria-label="${n}" style="background:${c}"></button>`)).join('') +
    IC.h(`</div><input data-f="${d.f}" type="color" title="Altro colore"></div>`);
}
function buildForm(root, fields, { get, onChange }) {
  root.innerHTML = fields.map(fieldHtml).join('');
  const sync = () => {
    const g = get();
    root.querySelectorAll('[data-f]').forEach(i => {
      if (i.type === 'checkbox') i.checked = !!g[i.dataset.f];
      else if (i.tagName === 'SELECT') i.value = g[i.dataset.f] ?? i.options[0].value;
      else if (!(i.type === 'number' && i === document.activeElement)) i.value = g[i.dataset.f] ?? 0;   // non disturbare chi sta scrivendo
    });
    root.querySelectorAll('[data-o]').forEach(o => { o.textContent = +(+g[o.dataset.o] || 0).toFixed(1); });
    root.querySelectorAll('.swatches button').forEach(b => b.classList.toggle('active', !g.transparent && b.dataset.color === g.color));
  };
  root.addEventListener('input', e => {
    const i = e.target, f = i.dataset.f; if (!f) return;
    const g = get();
    if (i.type === 'checkbox') g[f] = i.checked;
    else if (i.type === 'range') g[f] = +i.value;
    else if (i.tagName === 'SELECT') g[f] = i.value !== '' && Number.isFinite(+i.value) ? +i.value : i.value;
    else if (i.type === 'number') { const v = parseFloat(i.value); if (!Number.isFinite(v)) return; g[f] = clamp(v, +i.min, +i.max); }
    else { g[f] = i.value; if ('transparent' in g) g.transparent = false; }
    sync(); onChange();
  });
  root.querySelectorAll('.swatches button').forEach(b => b.addEventListener('click', () => {
    const g = get(); g.color = b.dataset.color; if ('transparent' in g) g.transparent = false;
    sync(); onChange();
  }));
  return sync;
}
const syncSceneGrid = buildForm($('gridScene'), gridFields(true), { get: () => grid, onChange: () => { paintGrid(); scheduleBoardSave(); } });
// Regolazione fine: frecce su e giù di 1 px, con Maiusc di 0,1 px; intanto la griglia è in colore
// acceso, così si vede sopra quella disegnata sulla mappa.
let finePreview = 0;
function anteprimaGriglia(ms = 1500) {
  gridPreview = true; paintGrid();
  clearTimeout(finePreview);
  if (ms) finePreview = setTimeout(() => { if (!fitGrid) { gridPreview = false; paintGrid(); } }, ms);
}
$('gridScene').addEventListener('keydown', e => {
  const i = e.target;
  if (!i.matches('.fine input') || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const passo = (e.shiftKey ? 0.1 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
  grid[i.dataset.f] = clamp(Math.round(((+grid[i.dataset.f] || 0) + passo) * 10) / 10, +i.min, +i.max);
  i.value = grid[i.dataset.f];
  syncSceneGrid(); paintGrid(); scheduleBoardSave(); anteprimaGriglia();
});
$('gridScene').addEventListener('input', e => { if (e.target.matches('.fine input, [data-f=size]')) anteprimaGriglia(); });

// ---- Adatta la griglia a quella disegnata sulla mappa ----
// Due clic su due angoli opposti di una casella dell'immagine (o di un blocco di N × M caselle):
// da lì misura e spostamento. Con «mappa» si ridimensiona invece lo sfondo, e la griglia resta.
let fitGrid = null;      // { modo: 'griglia' | 'mappa', a: primo angolo }
function avviaAdatta(modo) {
  if (modo === 'mappa' && bgBox.hidden) return setStatus('Questa scena non ha uno sfondo.');
  fitGrid = { modo, a: null };
  viewport.classList.add('fitGrid');
  anteprimaGriglia(0);
  setStatus('Clicca un angolo di una casella disegnata sulla mappa, poi l\'angolo opposto (Esc annulla).');
}
function fineAdatta(msg) {
  fitGrid = null; viewport.classList.remove('fitGrid');
  gridPreview = false; paintGrid();
  if (msg) setStatus(msg);
}
function caselleTra() {
  const r = prompt('Quante caselle ci sono tra i due angoli? Una sola (1), oppure larghezza x altezza (es. 5x3).', '1');
  if (r == null) return null;
  const m = String(r).trim().match(/^(\d+)(?:\s*[x×*]\s*(\d+))?$/i);
  if (!m) return null;
  const n = Math.max(1, +m[1]), k = Math.max(1, +(m[2] || m[1]));
  return { n, m: k };
}
viewport.addEventListener('pointerdown', e => {
  if (!fitGrid || e.button !== 0) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const p = { x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s };
  if (!fitGrid.a) { fitGrid.a = p; setStatus('Ora l\'angolo opposto.'); return; }
  const a = fitGrid.a, modo = fitGrid.modo, dx = Math.abs(p.x - a.x), dy = Math.abs(p.y - a.y);
  if (dx < 4 || dy < 4) return setStatus('I due angoli sono troppo vicini: riprova con l\'angolo opposto.');
  const quante = caselleTra();
  if (!quante) return fineAdatta('Adattamento annullato.');
  const misura = (dx / quante.n + dy / quante.m) / 2;      // le caselle sono quadrate: la media dei due lati
  const x0 = Math.min(a.x, p.x), y0 = Math.min(a.y, p.y);
  if (modo === 'griglia') {
    if (misura < 10 || misura > 300) return fineAdatta('La casella misurata è fuori misura (10-300 px): riprova.');
    grid.size = Math.round(misura * 10) / 10;
    allineaOrigine(x0, y0);
  } else {
    // si ridimensiona lo sfondo (e il rettangolo, se lo copriva) attorno al primo angolo
    const k = grid.size / misura, r = rectOf(bgBox), b = boardRect();
    const copre = Math.abs(b.x - r.x) < 1 && Math.abs(b.y - r.y) < 1 && Math.abs(b.w - r.w) < 1 && Math.abs(b.h - r.h) < 1;
    const nr = { x: x0 - (x0 - r.x) * k, y: y0 - (y0 - r.y) * k, w: r.w * k, h: r.h * k };
    Object.assign(bgBox.style, { left: nr.x + 'px', top: nr.y + 'px', width: nr.w + 'px', height: nr.h + 'px' });
    if (copre) setBoard({ ...nr });
    allineaOrigine(x0, y0);
  }
  if (!grid.snap) grid.snap = true;
  fineAdatta(`Griglia adattata: casella di ${+grid.size.toFixed(1)} px.`);
  // una volta sola per scena: le linee di LIBRE VTT servono ancora, o basta l'aggancio?
  if (!grid.chiesto) {
    grid.chiesto = true;
    if (confirm('Nascondere le linee della griglia di LIBRE VTT? Resta quella della mappa, e i segnalini si agganciano lo stesso.')) grid.hideLines = true;
  }
  grid.show = true;
  syncSceneGrid(); paintGrid(); applyView(); scheduleBoardSave();
}, true);
/** Sposta l'origine della griglia perché un angolo di casella cada in (x, y). */
function allineaOrigine(x, y) {
  const b = boardRect(), s = grid.size, mod = v => Math.round((((v % s) + s) % s) * 10) / 10;
  grid.ox = mod(x - b.x); grid.oy = mod(y - b.y);
}
addEventListener('keydown', e => { if (fitGrid && e.key === 'Escape') { e.preventDefault(); fineAdatta('Adattamento annullato.'); } }, true);
$('gridScene').insertAdjacentHTML('beforeend',
  `<div class="row gridFit"><button id="gridFitMap" type="button" class="btn">Adatta alla griglia della mappa</button>` +
  `<button id="mapFitGrid" type="button" class="btn ghost" title="Ridimensiona lo sfondo perché le sue caselle siano grandi quanto quelle di LIBRE VTT">Adatta la mappa alla griglia</button></div>`);
$('gridFitMap').addEventListener('click', () => avviaAdatta('griglia'));
$('mapFitGrid').addEventListener('click', () => avviaAdatta('mappa'));
const syncDefaultGrid = buildForm($('gridDefault'), gridFields(false), { get: () => settings.gridDefault, onChange: scheduleBoardSave });
const syncBorder = buildForm($('borderForm'), BORDER_FIELDS, { get: () => settings.border, onChange: () => { paintBorder(); scheduleBoardSave(); } });
const syncPingCampi = buildForm($('pingForm'), PING_FIELDS, { get: () => settings.ping, onChange: () => { syncPingForm(); scheduleBoardSave(); } });
// si vedono solo i campi che servono: cm o caselle; la dissolvenza solo per il ping legacy
function syncPingForm() {
  syncPingCampi();
  const p = settings.ping, riga = f => $('pingForm').querySelector(`[data-f="${f}"]`).closest('label, .row');
  riga('caselle').hidden = p.modo !== 'griglia';
  riga('size').hidden = p.modo === 'griglia';
  riga('fade').hidden = !p.legacy;
}

// sezioni comprimibili: titolo + freccia, il contenuto scorre via. Partono tutte chiuse; quali hai aperto
// (sezioni, sottogruppi e scheda scelta) lo ricorda questo dispositivo, non la campagna.
const CHEVRON = '<svg class="chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const IMP_APERTE = new Set((() => { try { return JSON.parse(localStorage.getItem('libre-imp-aperte')) || []; } catch { return []; } })());
const ricordaImp = () => { try { localStorage.setItem('libre-imp-aperte', JSON.stringify([...IMP_APERTE])); } catch {} };
const sects = [...document.querySelectorAll('#tab-settings .sect')].map(sec => {
  const h = sec.querySelector(':scope > h4');
  const head = document.createElement('button'), title = document.createElement('span');
  head.type = 'button'; head.className = 'sectHead'; title.className = 'sectTitle';
  title.append(...h.childNodes); h.remove();
  head.append(title); head.insertAdjacentHTML('beforeend', CHEVRON);
  const body = document.createElement('div'), inner = document.createElement('div'), content = document.createElement('div');
  body.className = 'sectBody'; inner.className = 'sectInner'; content.className = 'sectContent';
  content.append(...sec.childNodes); inner.append(content); body.append(inner);
  sec.append(head, body);
  // `si` mancante = come ricordata (la ricerca apre le sezioni senza cambiare quello che si ricorda)
  sec.apri = (si = IMP_APERTE.has(sec.dataset.sect)) => {
    if (si) spiegazioniDietroI(content);
    sec.classList.toggle('open', si); head.setAttribute('aria-expanded', si); inner.inert = !si;
  };
  head.addEventListener('click', () => {
    const si = !sec.classList.contains('open');
    IMP_APERTE[si ? 'add' : 'delete'](sec.dataset.sect); ricordaImp(); sec.apri(si);
  });
  return sec;
});
// Le spiegazioni lunghe stanno dietro una ⓘ, accanto al comando di cui parlano.
function spiegazioniDietroI(content) {
  for (const p of content.querySelectorAll('p.note')) {
    if (p.dataset.info || p.id || p.hidden || p.className !== 'note' || p.textContent.trim().length < 60 || p.querySelector('input, button, select')) continue;
    p.dataset.info = '1';
    let prima = p.previousElementSibling;
    while (prima && prima.matches('p.note, .impInfo')) prima = prima.previousElementSibling;
    const riga = prima && prima.matches('label.check, div.row, label.row') && !prima.closest('#caselleSect') ? prima : null;
    let b = (riga || content.closest('.sect')).querySelector(':scope > .impInfo');   // una ⓘ sola per comando; se la spiegazione è di tutta la sezione, sta nel titolo
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.className = 'impInfo'; b.textContent = 'ⓘ'; b.title = 'Spiegazione'; b.setAttribute('aria-label', 'Spiegazione'); b.setAttribute('aria-expanded', false);
      b.note = [];
      b.addEventListener('click', e => { e.preventDefault(); const si = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', si); b.note.forEach(n => n.classList.toggle('aperta', si)); });
      if (riga) riga.append(b); else { content.closest('.sect').querySelector(':scope > .sectHead').after(b); }
    }
    b.note.push(p);
    p.classList.add('impNota');
  }
}
// ---------- in cima alle impostazioni: cerca, indice, schede e sottogruppi ----------
// Sotto la sessione ci sono tre schede (Per me, Campagna, Scena) e dentro, i sottogruppi comprimibili.
// I giocatori vedono solo «Per me».
{
  const pane = $('tab-settings');
  const testa = document.createElement('div'); testa.id = 'impTesta';
  testa.innerHTML = '<input id="impCerca" type="search" placeholder="Cerca nelle impostazioni…" aria-label="Cerca nelle impostazioni" autocomplete="off"><div class="impRiga"><select id="impIndice" aria-label="Vai a una sezione"></select><button id="impChiudi" type="button" class="btn ghost" title="Chiudi tutte le sezioni">Chiudi tutte</button></div><p class="note" id="impVuoto" hidden>Nessuna impostazione con questa parola.</p>';
  pane.prepend(testa);
  const SCHEDE = [['tuo', 'Per me'], ['campagna', 'Campagna'], ['scena', 'Scena']];
  // l'ordine dentro ogni scheda; senza nome = sezione da sola, fuori dai sottogruppi
  const GRUPPI = {
    tuo: [['', ['accesso', 'look']], ['Audio', ['soundVol']], ['Chat e schede', ['chat', 'sheets', 'compendio', 'bambino']],
      ['Strumenti', ['tools', 'ordineStrumenti', 'ping']], ['Altro', ['controller', 'tastiera', 'mapmaker', 'discord', 'ore']]],
    campagna: [['Regole e segnalini', ['sistema', 'regole', 'caselle']], ['Mappa e nebbia', ['fog', 'hidden', 'res', 'gridDefault']], ['Salvataggi', ['livelli', 'backup']]],
    scena: [['', ['grid', 'map', 'border', 'sceneMov', 'sceneMusic']]]
  };
  const sotto = [];
  const barra = document.createElement('div'); barra.id = 'impSchede'; barra.setAttribute('role', 'tablist');
  pane.querySelector(':scope > .impGruppo[data-gruppo="tuo"]').before(barra);
  for (const [scheda, nome] of SCHEDE) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.scheda = scheda; b.setAttribute('role', 'tab'); b.textContent = nome;
    b.addEventListener('click', () => { $('impCerca').value = ''; scegli(scheda); filtra(); });
    barra.append(b);
    const titolo = pane.querySelector(`:scope > .impGruppo[data-gruppo="${scheda}"]`);
    titolo.dataset.scheda = scheda;
    let dopo = titolo;
    const metti = el => { dopo.after(el); dopo = el; };
    for (const [gruppo, chiavi] of GRUPPI[scheda]) {
      let h = null;
      if (gruppo) {
        h = document.createElement('button'); h.type = 'button'; h.className = 'impSotto'; h.dataset.scheda = scheda; h.dataset.sotto = gruppo;
        const t = document.createElement('span'); t.textContent = gruppo; h.append(t); h.insertAdjacentHTML('beforeend', CHEVRON);
        h.addEventListener('click', () => { const k = 'g:' + gruppo; IMP_APERTE[IMP_APERTE.has(k) ? 'delete' : 'add'](k); ricordaImp(); mostraTutto(); });
        sotto.push(h); metti(h);
      }
      for (const chiave of chiavi) {
        const sec = sects.find(x => x.dataset.sect === chiave);
        if (!sec) continue;
        sec.dataset.scheda = scheda;
        if (h) sec.dataset.sotto = gruppo;
        metti(sec);
      }
    }
  }
  let scheda = 'tuo';
  try { const v = localStorage.getItem('libre-imp-scheda'); if (GRUPPI[v]) scheda = v; } catch {}
  const giocatore = () => document.body.classList.contains('net-player');
  function scegli(v) { scheda = v; try { localStorage.setItem('libre-imp-scheda', v); } catch {} mostraTutto(); }
  const tutte = () => [...pane.querySelectorAll(':scope > .sect')];
  // c'è per questo ruolo? (si guarda senza le nostre classi: scheda, sottogruppo, ricerca)
  const esiste = sec => {
    const c = ['impNascosta', 'impFuori'].filter(x => sec.classList.contains(x));
    sec.classList.remove(...c);
    const si = !sec.hidden && getComputedStyle(sec).display !== 'none';
    sec.classList.add(...c);
    return si;
  };
  const titolo = sec => (sec.querySelector('.sectTitle') || sec).textContent.trim();
  function mostraTutto() {
    const cerco = !!$('impCerca').value.trim(), attiva = giocatore() ? 'tuo' : scheda;
    barra.hidden = giocatore() || cerco;
    barra.querySelectorAll('button').forEach(b => { const si = b.dataset.scheda === attiva; b.classList.toggle('active', si); b.setAttribute('aria-selected', si); });
    for (const h of pane.querySelectorAll(':scope > .impGruppo[data-scheda]')) {
      const vede = tutte().some(x => x.dataset.scheda === h.dataset.scheda && esiste(x) && !x.classList.contains('impNascosta'));
      h.classList.toggle('impFuori', cerco ? !vede : h.dataset.scheda !== attiva);
      h.classList.toggle('impCercando', cerco);                     // durante la ricerca il nome della scheda serve
    }
    for (const sec of tutte()) {
      if (!sec.dataset.scheda) continue;
      const chiuso = sec.dataset.sotto && !IMP_APERTE.has('g:' + sec.dataset.sotto);
      sec.classList.toggle('impFuori', !cerco && (sec.dataset.scheda !== attiva || !!chiuso));
      sec.classList.toggle('impDentro', !!sec.dataset.sotto);
    }
    for (const h of sotto) {
      const si = cerco || IMP_APERTE.has('g:' + h.dataset.sotto);
      const vede = tutte().some(x => x.dataset.sotto === h.dataset.sotto && esiste(x) && !x.classList.contains('impNascosta'));
      h.classList.toggle('impFuori', !vede || (!cerco && h.dataset.scheda !== attiva));
      h.classList.toggle('open', si); h.setAttribute('aria-expanded', si);
    }
  }
  function indice() {
    const sel = $('impIndice');
    const prima = document.createElement('option'); prima.value = ''; prima.textContent = 'Vai a una sezione…';
    sel.replaceChildren(prima);
    for (const [k, nome] of [['', 'Partita'], ...SCHEDE]) {
      if (giocatore() && k && k !== 'tuo') continue;
      const vis = tutte().filter(x => (x.dataset.scheda || '') === k && esiste(x));
      if (!vis.length) continue;
      const g = document.createElement('optgroup'); g.label = nome;
      g.append(...vis.map(sec => { const o = document.createElement('option'); o.value = sec.dataset.sect; o.textContent = titolo(sec); return o; }));
      sel.append(g);
    }
    mostraTutto();
  }
  // porta in vista un pezzo delle impostazioni (scheda e sottogruppo giusti): lo usano l'indice e il tutorial
  function mostra(el) {
    let n = el;
    while (n && n.parentElement !== pane) n = n.parentElement;
    if (!n || !n.dataset.scheda) return;
    if (n.dataset.sotto && !IMP_APERTE.has('g:' + n.dataset.sotto)) { IMP_APERTE.add('g:' + n.dataset.sotto); ricordaImp(); }
    scegli(n.dataset.scheda);
  }
  window.mostraImpostazione = mostra;
  const chiudiTutte = () => { IMP_APERTE.clear(); ricordaImp(); tutte().forEach(sec => sec.apri(false)); };
  $('impIndice').addEventListener('change', e => {
    const sec = tutte().find(x => x.dataset.sect === e.target.value); e.target.value = '';
    if (!sec) return;
    $('impCerca').value = ''; filtra();
    chiudiTutte();                                                   // solo quella aperta: si trova subito
    IMP_APERTE.add(sec.dataset.sect); sec.apri(true);
    if (sec.dataset.scheda) mostra(sec); else mostraTutto();
    ricordaImp();
    requestAnimationFrame(() => pane.scrollTo({ top: sec.offsetTop - testa.offsetHeight - 4, behavior: 'auto' }));
  });
  $('impChiudi').addEventListener('click', () => { chiudiTutte(); mostraTutto(); });
  const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function filtra() {
    const q = norm($('impCerca').value.trim());
    let n = 0;
    for (const sec of tutte()) {
      const ok = !q || norm(sec.textContent).includes(q) || norm(sec.dataset.parole || '').includes(q) || [...sec.querySelectorAll('option')].some(o => norm(o.textContent).includes(q));
      sec.classList.toggle('impNascosta', !ok);
      if (q) { if (ok) sec.apri(true); } else sec.apri();
      if (ok && esiste(sec)) n++;
    }
    mostraTutto();
    $('impVuoto').hidden = !q || n > 0;
  }
  // dalla rotellina ⚙ di uno strumento: apre il pannello laterale, la scheda Impostazioni e la sezione giusta
  window.apriImpostazioni = sez => {
    const side = $('sideToggle');
    if (side && side.getAttribute('aria-expanded') !== 'true') side.click();
    document.querySelector('.tab[data-tab="settings"]').click();
    setTimeout(() => {
      indice();
      const sel = $('impIndice');
      if (![...sel.options].some(o => o.value === sez)) return;
      sel.value = sez; sel.dispatchEvent(new Event('change'));
    }, 60);
  };
  $('impCerca').addEventListener('input', filtra);
  $('impCerca').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { $('impCerca').value = ''; filtra(); } });
  // l'indice si rifà quando si apre la scheda (le sezioni del master non si vedono ai giocatori)
  document.querySelector('.tab[data-tab="settings"]').addEventListener('click', () => setTimeout(indice, 0));
  new MutationObserver(indice).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  sects.forEach(sec => sec.apri());
  indice();
}


// pulsanti a scelta singola
function segmented(root, get, set) {
  const sync = () => root.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.v === String(get())));
  root.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { set(b.dataset.v); sync(); }));
  return sync;
}
const syncTheme = segmented($('themeSeg'), () => settings.theme, v => { settings.theme = v; settings.prefT = Date.now(); applyTheme(); scheduleBoardSave(); });
// la lingua dell'interfaccia, anche in partita: ognuno la sua (vale per questo dispositivo)
// Schermo intero: toglie barra di ricerca e schede del browser (dove il browser lo permette).
// Si comanda dal tasto in barra e dalle Impostazioni. Su telefono e tablet è acceso di partenza: il browser
// lo concede solo dentro un tocco, quindi parte al primo. Chi lo spegne non se lo ritrova acceso.
{
  const btn = $('schermoIntBtn'), riga = $('schermoIntRiga'), tasto = $('schermoIntTasto');
  const el = document.documentElement;
  const richiedi = el.requestFullscreen || el.webkitRequestFullscreen;
  const nellApp = !!(window.LIBRE_NATIVO && window.LIBRE_NATIVO.disponibile);   // l'app è già a tutto schermo
  if (richiedi && !nellApp) {
    const PREF = 'libre-schermo-intero';
    const voluto = () => { try { return localStorage.getItem(PREF) !== '0'; } catch { return true; } };
    const ricorda = v => { try { localStorage.setItem(PREF, v ? '1' : '0'); } catch {} };
    const attivo = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
    let entrato = false;                  // una volta usciti (anche col gesto del telefono) non si rientra da soli
    const entra = avvisa => {
      const no = () => { if (avvisa) setStatus(tr('Questo browser non permette lo schermo intero.')); };
      try { Promise.resolve(richiedi.call(el)).catch(no); } catch { no(); }
    };
    const cambia = () => {
      entrato = true; ricorda(!attivo());
      if (!attivo()) return entra(true);
      try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch {}
    };
    const aggiorna = () => {
      const on = attivo();
      if (on) entrato = true;
      if (btn) { btn.textContent = tr(on ? 'Disattiva' : 'Attiva'); btn.classList.toggle('on', on); }
      if (tasto) {
        tasto.classList.toggle('on', on);
        tasto.title = tr(on ? 'Esci dallo schermo intero' : 'Schermo intero');
        tasto.setAttribute('aria-label', tasto.title);
      }
    };
    btn?.addEventListener('click', cambia);
    if (tasto) { tasto.hidden = false; tasto.addEventListener('click', cambia); }
    document.addEventListener('fullscreenchange', aggiorna);
    document.addEventListener('webkitfullscreenchange', aggiorna);
    addEventListener('lingua', aggiorna);
    aggiorna();
    // in salita (non in cattura): così un tocco che apre la scelta di un file o condivide fa prima il suo lavoro
    addEventListener('click', e => {
      if (entrato || attivo() || !voluto() || !matchMedia('(pointer: coarse)').matches || el.classList.contains('vista-giocatore')) return;
      // scrivendo si aprirebbe la tastiera (l'iPad esce dallo schermo intero); file e collegamenti vogliono il tocco per sé
      if (e.target.closest?.('input, textarea, select, label, a[href], [contenteditable], #schermoIntTasto, #schermoIntBtn')) return;
      entra(false);
    });
  } else if (riga) { riga.hidden = true; if (riga.nextElementSibling) riga.nextElementSibling.hidden = true; }
}
if (window.LIBRE_I18N && $('linguaSeg')) {
  const I = window.LIBRE_I18N;
  $('linguaSeg').replaceChildren(...Object.entries(I.lingue).map(([k, nome]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.v = k; b.lang = k; b.textContent = nome; b.setAttribute('data-noi18n', ''); return b;
  }));
  const syncLingua = segmented($('linguaSeg'), () => I.lingua, v => I.imposta(v));
  syncLingua(); addEventListener('lingua', syncLingua);
}
let uploadAs = 'token';
const syncUploadAs = segmented($('uploadAs'), () => uploadAs, v => { uploadAs = v; });
syncUploadAs();

for (const [id, key] of [['resToken', 'resToken'], ['resBg', 'resBg']]) {
  $(id).replaceChildren(...RESOLUTIONS.map(([v, l]) => new Option(l, v)));
  $(id).addEventListener('change', e => { settings[key] = +e.target.value; scheduleBoardSave(); });
}
$('autoBg').addEventListener('input', e => { settings.autoBg = e.target.checked; updatePageColor(); scheduleBoardSave(); });
// per questo dispositivo, non per la campagna: chi ha il telefono scarico ferma gli sfondi animati solo per sé
$('sfondiAnimati').checked = SFONDO_ANIM.attivo;
$('sfondiAnimati').addEventListener('input', e => { SFONDO_ANIM.attivo = e.target.checked; });
$('mosseAnimate').checked = mosseAnimate();
$('mosseAnimate').addEventListener('input', e => { try { localStorage.setItem(K_MOSSE, e.target.checked ? '1' : '0'); } catch {} });
$('graficaLeggera').checked = graficaLeggera();
$('graficaLeggera').addEventListener('input', e => {
  try { localStorage.setItem(K_LEGGERA, e.target.checked ? '1' : '0'); } catch {}
  document.documentElement.classList.toggle('graficaLeggera', e.target.checked);
  if (typeof luceRidisegna === 'function') luceRidisegna();      // senza la tinta delle luci colorate (o di nuovo con)
  if (typeof ridisegnaTela === 'function') ridisegnaTela();
  if (typeof placeGrid === 'function') placeGrid();
});
// per questo dispositivo: forza i cursori semplici (manina e freccia) quando il browser non disegna quelli speciali
$('cursoreSempliceCk').checked = document.documentElement.classList.contains('cursoreSemplice');
$('cursoreSempliceCk').addEventListener('input', e => {
  try { localStorage.setItem('libre-cursore-semplice', e.target.checked ? '1' : '0'); } catch {}
  document.documentElement.classList.toggle('cursoreSemplice', e.target.checked);
});
// per questo dispositivo: dimensione dei tasti degli strumenti a sinistra (mobile.js li ridimensiona)
segmented($('tastiStrSeg'), () => { try { return localStorage.getItem('libre-tasti-strumenti') || 'auto'; } catch { return 'auto'; } },
  v => { try { localStorage.setItem('libre-tasti-strumenti', v); } catch {} dispatchEvent(new Event('resize')); })();
$('spareggioDes').addEventListener('input', e => { settings.spareggioDes = e.target.checked; settings.prefT = Date.now(); scheduleBoardSave(); if (typeof turniDisegna === 'function') turniDisegna(); });
['caselleG', 'caselleR', 'caselleB'].forEach((id, i) => $(id).addEventListener('input', e => {
  settings.boxLabels[i] = e.target.value.slice(0, 14); scheduleBoardSave(); if (typeof hudDisegna === 'function') hudDisegna();
}));
// Il livello di follia (regola facoltativa): spento, nelle schede non c'è. In partita lo decide chi conduce.
function applicaFollia() { document.documentElement.classList.toggle('conFollia', !!settings.follia); }
$('follia').addEventListener('input', e => {
  settings.follia = e.target.checked; settings.prefT = Date.now(); applicaFollia(); scheduleBoardSave();   // in partita arriva anche ai giocatori
});
$('caratLibere').addEventListener('input', e => {
  settings.caratLibere = e.target.checked; settings.prefT = Date.now(); scheduleBoardSave();
  document.querySelectorAll('.sheetWin input[type=number]').forEach(i => {
    if (!CARATTERISTICHE.has(i.dataset.f)) return;
    if (settings.caratLibere) { i.removeAttribute('min'); i.removeAttribute('max'); } else { i.min = 1; i.max = 30; }
  });
});

// nebbia di guerra: colore (per tutti) e quanto copre per chi conduce
let fogColorUltimo = '#000000';
const fogColorReady = () => typeof fogApply === 'function';
const syncFogColor = segmented($('fogColorSeg'), () => settings.fogColor === 'auto' ? 'auto' : 'custom', v => {
  settings.fogColor = v === 'auto' ? 'auto' : ($('fogColorIn').value || fogColorUltimo);
  syncFog(); if (fogColorReady()) fogApply(); scheduleBoardSave();
});
$('fogColorIn').addEventListener('input', e => {
  fogColorUltimo = e.target.value; settings.fogColor = e.target.value;
  syncFog(); if (fogColorReady()) fogApply(); scheduleBoardSave();
});
$('fogVeilIn').addEventListener('input', e => {
  settings.fogVeil = Math.max(0.1, Math.min(1, +e.target.value / 100));
  $('fogVeilOut').textContent = e.target.value + '%';
  if (fogColorReady()) fogApply(); scheduleBoardSave();
});
function syncFog() {
  syncFogColor();
  const auto = settings.fogColor === 'auto';
  if (!auto) $('fogColorIn').value = settings.fogColor;
  $('fogColorIn').classList.toggle('spento', auto);
  $('fogColorNota').hidden = !auto;
  const v = Math.round((settings.fogVeil || 0.55) * 100);
  $('fogVeilIn').value = v; $('fogVeilOut').textContent = v + '%';
}

$('applyDefault').addEventListener('click', () => {
  const show = grid.show;
  Object.assign(grid, settings.gridDefault, { show, ox: 0, oy: 0, hideLines: false });
  syncSceneGrid(); paintGrid(); scheduleBoardSave();
});
$('bgReset').addEventListener('click', () => {
  if (bgBox.hidden) setBoard({ ...DEFAULT_RECT });
  else {
    const { w, h } = misuraMappa();
    Object.assign(bgBox.style, { left: '0px', top: '0px', width: w + 'px', height: h + 'px' });
    setBoard({ x: 0, y: 0, w, h });
  }
  fitView(true, 0.9);
});
$('bgFit').addEventListener('click', () => {
  if (bgBox.hidden) return;
  setBoard(rectOf(bgBox));
  applyView(); scheduleBoardSave();
});
$('bgRemove').addEventListener('click', () => {
  if (bgBox.hidden || !confirm('Togliere lo sfondo da questa scena? Il rettangolo resta.')) return;
  setBgBox(null); applyView(); updatePageColor(); scheduleBoardSave();
});

function syncSettings() {
  syncTheme(); syncSceneGrid(); syncDefaultGrid(); syncBorder(); syncPingForm(); sects.forEach(sec => sec.apri());
  $('autoBg').checked = settings.autoBg;
  $('caratLibere').checked = !!settings.caratLibere;
  $('spareggioDes').checked = settings.spareggioDes !== false;
  $('follia').checked = !!settings.follia; applicaFollia();
  ['caselleG', 'caselleR', 'caselleB'].forEach((id, i) => { if (document.activeElement !== $(id)) $(id).value = settings.boxLabels[i] || ''; });
  syncFog();
  $('resToken').value = settings.resToken; $('resBg').value = settings.resBg;
}

// ---------- Zoom: la lente si allunga ----------
const zoomBox = $('zoomBox');
$('zoomToggle').addEventListener('click', () => {
  const open = !zoomBox.classList.contains('open');
  zoomBox.classList.toggle('open', open);
  $('zoomBody').inert = !open;
  $('zoomToggle').setAttribute('aria-expanded', open);
  if (open && typeof chiudiSovrapposti === 'function') chiudiSovrapposti(zoomBox);
});
$('zoomIn').addEventListener('click', () => zoomBy(BTN_STEP));
$('zoomOut').addEventListener('click', () => zoomBy(1 / BTN_STEP));
$('zoomFit').addEventListener('click', () => fitView(true));

// ---------- Menu laterale ----------
const side = document.getElementById('side');
const sideBody = document.getElementById('sideBody');
const sideToggle = document.getElementById('sideToggle');

sideToggle.addEventListener('click', () => {
  const open = !side.classList.contains('open');
  side.classList.remove(open ? 'closing' : 'open');
  side.classList.add(open ? 'open' : 'closing');
  sideBody.inert = !open;
  document.body.classList.toggle('menu-open', open);
  sideToggle.setAttribute('aria-expanded', open);
});
side.addEventListener('animationend', e => {
  if (e.animationName === 'slideOut') side.classList.remove('closing');
});

// Bordo sinistro trascinabile: cambia la larghezza del pannello (si ricorda)
const sideGrip = $('sideGrip'), rootEl = document.documentElement;
const sideMax = () => Math.max(SIDE_MIN, Math.min(900, innerWidth * 0.92));
function setSideW(w, save) {
  w = Math.round(clamp(w, SIDE_MIN, sideMax()));
  rootEl.style.setProperty('--side-w', w + 'px');
  if (save) { try { localStorage.setItem('uffa-side-w', w); } catch {} }
  return w;
}
try { const w = parseFloat(localStorage.getItem('uffa-side-w')); if (w > 0) setSideW(w); } catch {}
let sideDrag = null;
sideGrip.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault();
  sideDrag = e.pointerId;
  sideGrip.setPointerCapture(e.pointerId);
  document.body.classList.add('side-resizing');
});
sideGrip.addEventListener('pointermove', e => { if (e.pointerId === sideDrag) setSideW(innerWidth - e.clientX); });
const endSideDrag = e => {
  if (e.pointerId !== sideDrag) return;
  sideDrag = null;
  document.body.classList.remove('side-resizing');
  setSideW(side.getBoundingClientRect().width, true);
};
sideGrip.addEventListener('pointerup', endSideDrag);
sideGrip.addEventListener('pointercancel', endSideDrag);
sideGrip.addEventListener('dblclick', () => setSideW(SIDE_DEFAULT, true));

// Schede: cambia la sezione sotto e l'aura colorata
const tabs = document.querySelectorAll('.tab');
tabs.forEach(tab => tab.addEventListener('click', () => {
  tabs.forEach(t => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tab.dataset.tab));
  sideBody.style.setProperty('--aura', tab.style.getPropertyValue('--aura'));
}));

// ---------- Chat (salvata, si cancella con clic destro) ----------
const chatLog = document.getElementById('chatLog');
const chatInput = document.getElementById('chatInput');
let chat = [], chatReady = false;

// Un colore stabile per ogni persona, ricavato dal suo nome.
function whoHue(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}
function whoTag(m) {
  if (!m.by) return null;
  const b = document.createElement('b');
  b.className = 'who mNome';
  b.textContent = m.by;
  b.dataset.noi18n = '';
  b.style.setProperty('--wh', whoHue(m.by));
  return b;
}

// Nel messaggio del tiro per colpire: «Danni» e, se il d20 è un critico, «Danni critici». Li vedono solo chi
// ha tirato e il master (gli altri non devono tirare i danni al posto suo).
function pulsantiDanni(d, m, critico) {
  if (!m.rif || typeof tiraDanni !== 'function') return;
  const inRete = typeof NET !== 'undefined' && NET.on;
  if (inRete && !(isMaster() || (NET.me && m.byId === NET.me.token))) return;
  const box = document.createElement('span'); box.className = 'rDanni';
  const b = (t, crit) => { const x = document.createElement('button'); x.type = 'button'; IC.rich(x, tr(t)); if (crit) x.className = 'crit'; x.addEventListener('click', () => tiraDanni(m.rif, crit, m.cieco ? 'cieco' : !!m.secret)); return x; };
  box.append(b('⟦dagger⟧ Danni', false));
  if (critico) box.append(b('⟦collision⟧ Danni critici', true));
  d.append(box);
}

// ---------- I messaggi dei danni: un riquadro a sé, ben distinto dai tiri normali ----------
// «Ari · Danni Spada lunga · perforanti»: chi tira (piccolo), che cosa (grande), il tipo come etichetta,
// una riga, il totale grande con i dadi piccoli accanto; con più tipi una riga per tipo.
const RE_DANNO = /(^|·\s*)(danni|damage|critical damage)\b/i;      // «Critical damage …»: il critico in inglese
const eDanno = m => m && m.kind === 'roll' && Array.isArray(m.rolls) && !m.hidden && (Array.isArray(m.parti) && m.parti.length > 0 || RE_DANNO.test(String(m.label || '')));
function msgDanno(carta, m) {
  carta.classList.add('danno');
  const pezzi = String(m.label || '').split(/\s+·\s+/).filter(Boolean);
  const iDanni = pezzi.findIndex(x => RE_DANNO.test(x));
  const chi = iDanni > 0 ? pezzi.slice(0, iDanni).join(' · ') : '';
  const cosa = iDanni >= 0 ? pezzi[iDanni] : pezzi[0] || tr('Danni');
  const tipo = iDanni >= 0 ? pezzi.slice(iDanni + 1).join(' · ') : pezzi.slice(1).join(' · ');
  const sotto = mEl('div', 'mSotto');
  if (chi && chi !== m.by) sotto.append(mEl('span', 'dChi', chi));
  if (tipo && !(Array.isArray(m.parti) && m.parti.length > 1)) sotto.append(mEl('span', 'mChip rosso dTipo', tipo));
  if (m.secret) sotto.append(etichettaNascosto(m));
  if (m.provvisorio) sotto.append(etichettaProvvisorio());
  if (m.rolls.length > 1 || m.mod) sotto.append(formulaTiro(m));
  const sx = mEl('div', 'mSx'); sx.append(mEl('div', 'mTit', cosa), sotto);
  carta.append(sx, mEl('b', 'mTot', String(m.total)));
  if (Array.isArray(m.parti) && m.parti.length > 1) {
    const ul = mEl('div', 'dParti');
    for (const p of m.parti) { const r = mEl('div', 'dParte'); r.append(mEl('b', '', String(p.total)), mEl('span', '', p.tipo || '')); ul.append(r); }
    carta.append(ul);
  }
}
function mEl(tag, cl, txt) { const e = document.createElement(tag); if (cl) e.className = cl; if (txt != null) IC.rich(e, txt); return e; }
// «2d8: 7 + 5 + 4» (i dadi scartati barrati)
function formulaTiro(m) {
  const out = mEl('span', 'mDadi'), drop = new Set(m.drop || []), mod = m.mod || 0;
  if (m.sides) out.append((m.rolls.length > 1 ? m.rolls.length : '') + 'd' + m.sides + ': ');
  m.rolls.forEach((v, i) => {
    if (i) out.append(v < 0 && !drop.has(i) ? ' − ' : ' + ');
    else if (v < 0) out.append('− ');
    const n = mEl(drop.has(i) ? 's' : 'span', '', String(Math.abs(v)));
    if (drop.has(i)) n.title = tr('scartato');
    out.append(n);
  });
  if (mod) out.append((mod > 0 ? ' + ' : ' − ') + Math.abs(mod));
  return out;
}
function etichettaProvvisorio() {
  const s = mEl('span', 'mChip rosso provv', '⟦warning⟧ non verificato');
  s.title = tr('Tirato da scollegato: i dadi li ha tirati il suo dispositivo, non il server');
  return s;
}
// Il tiro segreto, per chi conduce: «👁 Mostra a tutti» toglie la censura e il risultato lo vedono tutti.
// Un tiro segreto già mostrato porta il segno «👁 mostrato».
function pulsanteSvela(d, m) {
  if (m.svelato) {
    const s = document.createElement('span'); s.className = 'svelato'; IC.rich(s, tr('⟦eye⟧ mostrato'));
    s.title = tr('Era un tiro segreto: il master l\'ha mostrato a tutti'); d.append(s);
    return;
  }
  if (!m.secret || m.provvisorio || !(typeof isMaster !== 'function' || isMaster())) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'svela';
  IC.rich(b, tr('⟦eye⟧ Mostra a tutti')); b.title = tr('Toglie la censura: il risultato di questo tiro lo vedranno tutti');
  b.addEventListener('click', e => { e.stopPropagation(); svelaTiro(m.id); });
  d.append(b);
}
function svelaTiro(id) {
  if (typeof NET !== 'undefined' && NET.on) { intent('chat.svela', { id }); return; }
  const m = chat.find(x => x.id === id);
  if (!m || !m.secret) return;
  const nuovo = { ...m, svelato: true }; delete nuovo.secret; delete nuovo.cieco;
  updateChat(nuovo);
}
/** Un messaggio già in chat cambia (es. un tiro segreto mostrato a tutti): lo si ridisegna dov'è, anche nelle finestre della chat. */
function updateChat(m) {
  const i = chat.findIndex(x => x.id === m.id);
  if (i < 0) return;
  chat[i] = m;
  document.querySelectorAll('.msg').forEach(el => { if (el.dataset.id === m.id) el.replaceWith(msgEl(m)); });
  sistemaTutte();
  if (chatReady) persist.save('chat', chat);
}
// il messaggio in chat; i tiri nascosti hanno in fondo il pulsante del master per mostrarli a tutti
// «Elimina per me»: nasconde il messaggio solo su questo dispositivo, al suo posto resta una riga grigia.
// Chi lo toglie per tutti (autore o master) lo fa sparire dal server, senza segnaposto.
const chatNascosti = (() => { try { return new Set(JSON.parse(localStorage.getItem('uffa-chatNascosti') || '[]')); } catch { return new Set(); } })();
function chatNascondi(id, si) {
  if (si) chatNascosti.add(id); else chatNascosti.delete(id);
  try { localStorage.setItem('uffa-chatNascosti', JSON.stringify([...chatNascosti].slice(-500))); } catch {}
  const m = chat.find(x => x.id === id);
  if (m) document.querySelectorAll('.msg').forEach(el => { if (el.dataset.id === id && !el.closest('.chatWin')) el.replaceWith(msgEl(m)); });
  sistemaTutte();
}
function msgCancellatoEl(m) {
  const d = document.createElement('div');
  d.className = 'msg cancellato'; d.dataset.id = m.id;
  if (m.ts) d.dataset.ts = m.ts;
  d.textContent = tr('Questo messaggio è stato cancellato');
  return d;
}
function msgEl(m) {
  if (chatNascosti.has(m.id)) return msgCancellatoEl(m);
  const d = msgElBase(m);
  segnaAutore(d, m);
  if (m.kind === 'roll' && !m.hidden && Array.isArray(m.rolls)) pulsanteSvela(d.querySelector('.mAzioni') || d.querySelector('.mCarta'), m);
  return d;
}
// l'etichetta di un tiro nascosto: 🔒 segreto (solo il master) o 🤫 sussurro (chi tira e il master)
function etichettaNascosto(m) {
  const s = document.createElement('span'); s.className = 'mChip sec' + (m.cieco ? ' cieco rosso' : '');
  IC.rich(s, tr(m.cieco ? '⟦locked⟧ segreto' : '⟦shushingFace⟧ sussurro'));
  s.title = tr(m.cieco ? 'Lo vede solo il master: anche chi ha tirato vede il risultato censurato' : 'Lo vedete solo tu e il master');
  return s;
}
// Un messaggio: faccia a sinistra, sopra il nome e l'ora, sotto il contenuto. Giorni e messaggi di fila
// della stessa persona li sistema chat.js (sistemaChat).
function msgElBase(m) {
  const d = document.createElement('div');
  d.className = 'msg k-' + (m.kind || 'text');
  d.dataset.id = m.id;
  if (m.ts) d.dataset.ts = m.ts;
  d.dataset.autore = chiaveAutore(m);
  const testa = mEl('div', 'mTesta'), corpo = mEl('div', 'mCorpo'), col = mEl('div', 'mCol');
  const who = whoTag(m);
  if (who) testa.append(who);
  if (m.ts) testa.append(oraMsg(m.ts));
  col.append(testa, corpo);
  d.append(facciaMsg(m), col);
  d.style.setProperty('--wh', whoHue(m.by));
  if (m.kind === 'roll') {
    d.classList.add('roll');
    if (m.secret) d.classList.add('secret');
    const carta = mEl('div', 'mCarta mTiro');
    corpo.append(carta);
    if (m.hidden || !Array.isArray(m.rolls)) {          // il tiro segreto di un altro: si sa solo che c'è stato
      d.classList.add('hiddenRoll');
      carta.classList.add('nascosto');
      const sx = mEl('div', 'mSx'), sotto = mEl('div', 'mSotto', tr(m.cieco ? '⟦locked⟧ Lo vede solo il master' : '⟦shushingFace⟧ Lo vedono chi ha tirato e il master'));
      sotto.title = tr(m.cieco ? 'Lo vede solo il master, finché non decide di mostrarlo a tutti' : 'Lo vedono solo chi ha tirato e il master');
      sx.append(mEl('div', 'mTit', tr(m.cieco ? 'Tiro segreto' : 'Tiro sussurrato al master')), sotto);
      const q = mEl('b', 'mTot censura', '?'); q.setAttribute('aria-label', tr('risultato nascosto'));
      carta.append(sx, q);
      return d;
    }
    if (eDanno(m) && !m.doppio) { msgDanno(carta, m); azioniTiro(carta, m, false); return d; }
    const sx = mEl('div', 'mSx'), sotto = mEl('div', 'mSotto');
    // «Ari · Percezione» sotto il nome di Ari diventa «Percezione»
    let titolo = String(m.label || '');
    if (m.by && titolo.startsWith(m.by + ' · ')) titolo = titolo.slice(m.by.length + 3);
    sx.append(mEl('div', 'mTit', titolo), sotto);
    const mod = m.mod || 0, drop = new Set(m.drop || []);
    const kept = m.rolls.filter((_, i) => !drop.has(i));
    let tot, critico = false;
    if (m.doppio && m.rolls.length === 2) {             // due tiri alla pari: si vedono tutti e due, senza dire quale vale
      d.classList.add('doppio');
      tot = mEl('b', 'mTot mDue'); tot.title = tr('Due tiri: scegli tu quale tenere');
      m.rolls.forEach((v, i) => {
        if (i) tot.append(' · ');
        const x = mEl('span', '', String(v + mod));
        if (m.sides === 20 && v >= (m.crit || 20)) x.className = 'max'; else if (m.sides === 20 && v === 1) x.className = 'min';
        tot.append(x);
      });
      critico = m.sides === 20 && m.rolls.some(v => v >= (m.crit || 20));   // critico se lo è almeno uno dei due: sceglie chi tira
    } else {
      // critico: 20 naturale, o dal valore «Critico da» della scheda (19, 18…); l'1 naturale resta sempre un fallimento
      if (m.sides === 20 && kept.length === 1 && kept[0] >= (m.crit || 20)) { critico = true; d.classList.add('max'); carta.classList.add('crit'); sotto.append(mEl('span', 'mChip verde', tr('critico'))); }
      if (m.sides === 20 && kept.length === 1 && kept[0] === 1) { d.classList.add('min'); carta.classList.add('fallito'); sotto.append(mEl('span', 'mChip rosso', tr('fallimento'))); }
      tot = mEl('b', 'mTot', String(m.total));
    }
    if (m.adv && !m.doppio) sotto.append(mEl('span', 'mChip adv ' + m.adv, tr(m.adv === 'adv' ? 'vantaggio' : 'svantaggio')));
    if (m.secret) sotto.append(etichettaNascosto(m));
    // tirato da scollegati (dadi provvisori): il server non l'ha tirato lui, ha solo controllato che i dadi tornino
    if (m.provvisorio) sotto.append(etichettaProvvisorio());
    if (m.rolls.length > 1 || mod) sotto.append(formulaTiro(m));
    carta.append(sx, tot);
    // danni di più tipi: il totale di ciascuno («8 tagliente + 3 fuoco»)
    if (Array.isArray(m.parti) && m.parti.length > 1) {
      const pt = mEl('div', 'rParti');
      m.parti.forEach((p, i) => { if (i) pt.append(' + '); pt.append(mEl('b', '', String(p.total)), ' ' + (p.tipo || '')); });
      carta.append(pt);
    }
    azioniTiro(carta, m, critico);
  } else if (m.kind === 'rule') {
    d.classList.add('rule');
    const carta = mEl('div', 'mCarta mRegola');
    if (m.soloMaster && typeof netAs === 'function' && netAs()) {   // danni e cure: in rete li legge solo il master
      carta.classList.add('riservato');
      const w = mEl('span', 'mChip', tr('⟦locked⟧ solo master'));
      w.title = tr('Lo vedono solo il master e chi l\'ha scritto');
      carta.append(w);
    }
    carta.append(mEl('div', 'mTit', m.title), mEl('div', 'mTesto', m.text));
    corpo.append(carta);
  } else if (m.kind === 'calc') {                     // «2+2=» scritto in chat: il risultato, subito sotto
    d.classList.add('calc');
    if (m.errore) d.classList.add('calcErr');
    if (m.whisper) d.classList.add('whisper');
    const riga = mEl('div', 'mCalc', (m.expr || '') + ' = ');
    riga.append(mEl('b', 'cRis', m.errore ? '?' : String(m.risultato)));
    if (m.errore) riga.append(' ', mEl('span', 'cNota', tr(m.errore)));
    corpo.append(riga);
  } else if (m.kind === 'link') {
    d.classList.add('link');
    const b = mEl('button', 'mLink', '⟦link⟧ Apri la chat «' + m.text + '»');
    b.type = 'button';
    b.addEventListener('click', () => { if (typeof openChatWin === 'function') openChatWin(m.target); });
    corpo.append(b);
  } else {
    if (m.whisper) {                                   // sussurro: lo vedono solo i due e chi conduce
      d.classList.add('whisper');
      const w = mEl('span', 'wh', tr('⟦shushingFace⟧ sussurro a {nome}', { nome: m.whisper.toName }));
      w.title = tr('Lo vedete solo voi due e il master');
      testa.insertBefore(w, testa.querySelector('time'));
    }
    const t = mEl('div', 'mTesto');
    t.append(...testoConTiri(m.text));
    corpo.append(t);
  }
  return d;
}
// «Danni» sotto il tiro per colpire (e, per il master, «Mostra a tutti»)
function azioniTiro(carta, m, critico) {
  const riga = mEl('div', 'mAzioni');
  carta.append(riga);
  pulsantiDanni(riga, m, critico);
}
// [[1d20+5]] o [[2d6+3 | Danni]] dentro un messaggio: diventa un pulsante che tira (come nelle schede)
function testoConTiri(t) {
  const out = [], re = /\[\[\s*([^\]|]+?)\s*(?:\|\s*([^\]]+?)\s*)?\]\]/g;
  let da = 0, m;
  while ((m = re.exec(String(t)))) {
    if (m.index > da) out.push(document.createTextNode(t.slice(da, m.index)));
    const b = document.createElement('button'), expr = m[1], nome = m[2] || m[1];
    b.type = 'button'; b.className = 'chipRoll'; IC.rich(b, '⟦gameDie⟧ ' + nome); b.title = expr;
    b.addEventListener('click', () => { if (typeof rollExpr === 'function' && !rollExpr(expr, nome)) addChat({ kind: 'text', text: 'Tiro non valido: ' + expr }); });
    out.push(b);
    da = re.lastIndex;
  }
  if (da < String(t).length) out.push(document.createTextNode(String(t).slice(da)));
  return out;
}
// La chat scorre da sola solo se eri già in fondo (o quasi). Se sei più su compare il pulsante ↓ per tornare
// all'ultimo messaggio; se nel frattempo ne arrivano di nuovi diventa «Nuovi messaggi N ↓».
const chatInFondo = () => chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 48;
let chatNonLetti = 0;
function chatPulsanteGiu() {
  const b = $('chatNuovi');
  if (!chatLog.clientHeight || chatInFondo()) { chatNonLetti = 0; b.hidden = true; return; }
  // appena sopra il fondo della chat (la casella di testo può crescere su più righe)
  const pane = b.parentElement;
  b.style.bottom = Math.max(8, pane.clientHeight - (chatLog.offsetTop + chatLog.offsetHeight) + 10) + 'px';
  b.classList.toggle('conNuovi', chatNonLetti > 0);
  b.querySelector('.cnConta').textContent = chatNonLetti > 1 ? String(chatNonLetti > 99 ? '99+' : chatNonLetti) : '';
  b.hidden = false;
}
function chatGiu() { chatLog.scrollTop = chatLog.scrollHeight; chatNonLetti = 0; chatPulsanteGiu(); }
$('chatNuovi').addEventListener('click', () => { chatGiu(); if (!matchMedia('(pointer: coarse)').matches) chatInput.focus({ preventScroll: true }); });
chatLog.addEventListener('scroll', chatPulsanteGiu, { passive: true });
// la chat cambia altezza (pannello allargato, telefono ruotato, immagini caricate, scheda Chat riaperta)
if (typeof ResizeObserver === 'function') new ResizeObserver(() => chatPulsanteGiu()).observe(chatLog);
function addChat(m) {
  m.id = m.id || Date.now() + '-' + Math.random().toString(36).slice(2, 7);   // quelli del server hanno già il loro (serve per cancellarli)
  chiScrive(m);                                        // da soli: ora e nome li mette questa pagina (in rete il server)
  chat.push(m);
  if (typeof chatVisible !== 'function' || chatVisible(m)) {
    const giu = chatInFondo();
    chatLog.appendChild(msgEl(m));
    sistemaChat(chatLog);
    if (giu) chatGiu(); else { chatNonLetti++; chatPulsanteGiu(); }      // chi sta leggendo più su non viene spostato
  }
  else if (typeof chatUnread === 'function') chatUnread(m);
  if (chatReady) persist.save('chat', chat);
}
function sendChat() {
  const text = chatInput.value.trim();
  if (!text) return;
  if (typeof chatCommand === 'function' && chatCommand(text)) { chatInput.value = ''; chatInput.style.height = ''; return; }
  addChat({ kind: 'text', text });
  // da soli (senza server) il conto lo fa questa pagina; in rete lo fa il server, per tutti
  if (!(typeof netAs === 'function' && netAs()) && typeof CALCOLO === 'object') {
    const r = CALCOLO.calcola(text);
    if (r) addChat({ kind: 'calc', expr: r.expr, ...(r.errore ? { errore: r.errore } : { risultato: r.risultato }) });
  }
  chatInput.value = ''; chatInput.style.height = '';
}
document.getElementById('chatSend').addEventListener('click', sendChat);
chatInput.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendChat(); } });   // Maiusc+Invio va a capo
chatInput.addEventListener('input', () => { chatInput.style.height = 'auto'; chatInput.style.height = Math.min(120, chatInput.scrollHeight) + 'px'; });
// Il testo grigio di aiuto resta su una riga: se nella casella non ci sta tutto, usa la versione corta.
// (Il CSS lo tiene comunque su una riga; qui si sceglie la frase giusta invece di tagliarla a metà.)
{
  const LUNGO = 'Scrivi un messaggio…', CORTO = 'Scrivi…';
  const righello = document.createElement('canvas').getContext('2d');
  const adatta = () => {
    const cs = getComputedStyle(chatInput);
    const spazio = chatInput.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (!(spazio > 0)) return;                     // casella nascosta (pannello chiuso): si rifà quando ricompare
    const t = typeof tr === 'function' ? tr : x => x;
    righello.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const it = righello.measureText(t(LUNGO)).width <= spazio - 2 ? LUNGO : CORTO;
    if (chatInput.getAttribute('placeholder') !== t(it)) chatInput.setAttribute('placeholder', it);   // la traduzione la mette i18n
  };
  if ('ResizeObserver' in window) new ResizeObserver(adatta).observe(chatInput);
  addEventListener('resize', adatta);
  addEventListener('lingua', () => setTimeout(adatta));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(adatta).catch(() => {});
  adatta();
}

async function loadChat() {
  const saved = await persist.load('chat');
  if (Array.isArray(saved)) {
    const merged = saved.concat(chat);           // eventuali messaggi scritti mentre caricava
    const changed = merged.length !== saved.length;
    chat = merged;
    if (typeof renderChat === 'function') renderChat(); else { chatLog.replaceChildren(...chat.map(msgEl)); sistemaChat(chatLog); chatLog.scrollTop = chatLog.scrollHeight; }
    chatReady = true;
    if (changed) persist.save('chat', chat);
  } else {
    chatReady = true;
    if (chat.length) persist.save('chat', chat);
  }
}

// ---------- Menu del clic destro (generico) ----------
// items: [{ label, fn, danger, off, items: [sottomenu] }] oppure '-' come separatore
const ctx = document.getElementById('ctx');
let ctxStack = [];
const closeCtx = () => { ctx.hidden = true; ctxStack = []; };
function menuBtn(it) {
  const b = document.createElement('button');
  b.type = 'button';
  // l'icona iniziale (emoji o simbolo) in una colonna sua, così i testi partono tutti dallo stesso punto;
  // la freccia dei sottomenu a destra. Si traduce qui, prima di separare l'icona dal testo.
  const testo = typeof window.tr === 'function' ? window.tr(it.label) : it.label;
  // (un'icona ⟦nome⟧ del programma, oppure un simbolo/emoji messo da un plugin)
  const m = /^(\u27e6\w+\u27e7|(?:\p{Extended_Pictographic}|[✂⚔✎←⬚＋+])\uFE0F?)\s*/u.exec(testo);
  const ic = document.createElement('span'); ic.className = 'ctxIc'; ic.setAttribute('aria-hidden', 'true'); IC.rich(ic, m ? m[1] : '');
  const lab = document.createElement('span'); lab.className = 'ctxLab'; IC.rich(lab, m ? testo.slice(m[0].length) : testo);
  b.append(ic, lab);
  if (it.items) { const a = document.createElement('span'); a.className = 'ctxSub'; a.setAttribute('aria-hidden', 'true'); a.textContent = '›'; b.append(a); }
  b.dataset.noi18n = '';
  b.classList.toggle('danger', !!it.danger); b.disabled = !!it.off;
  b.addEventListener('click', () => {
    if (it.items) { ctxStack.push(it.items); drawMenu(); return; }
    if (!it.keep) closeCtx();
    if (it.fn) it.fn();
  });
  return b;
}
function drawMenu() {
  const rows = [];
  if (ctxStack.length > 1) rows.push(menuBtn({ label: '← Indietro', keep: true, fn: () => { ctxStack.pop(); drawMenu(); } }));
  for (const it of ctxStack[ctxStack.length - 1]) {
    if (it === '-') { const d = document.createElement('div'); d.className = 'sep'; rows.push(d); } else rows.push(menuBtn(it));
  }
  ctx.replaceChildren(...rows);
  ctx.classList.toggle('conIcone', rows.some(r => r.querySelector && r.querySelector('.ctxIc')?.textContent));
}
function showMenu(x, y, items) {
  if (!items || !items.length) return;
  ctxStack = [items]; drawMenu();
  ctx.hidden = false; ctx.style.left = '0px'; ctx.style.top = '0px';
  ctx.style.left = Math.max(4, Math.min(x, innerWidth - ctx.offsetWidth - 8)) + 'px';
  ctx.style.top = Math.max(4, Math.min(y, innerHeight - ctx.offsetHeight - 8)) + 'px';
}
function deleteChat(id) {
  chat = chat.filter(m => m.id !== id);
  chatLog.querySelectorAll('.msg').forEach(el => { if (el.dataset.id === id) el.remove(); });
  sistemaChat(chatLog);
  persist.save('chat', chat);
}
addEventListener('pointerdown', e => { if (!ctx.hidden && !ctx.contains(e.target)) closeCtx(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape') closeCtx(); });
chatLog.addEventListener('scroll', closeCtx);
addEventListener('blur', closeCtx);
// ---------- Assets: server (cartella assets/) oppure, se spento, solo questo browser ----------
const folderBar = $('folderBar'), assetGrid = $('assetGrid'), storeStatus = $('storeStatus');
let modeMsg = '';
const setStatus = (msg = modeMsg) => { IC.rich(storeStatus, msg); };

const serverStore = {
  async call(method, path, params = {}, body) {
    let r;
    try {
      r = await fetch(`api/${path}?${new URLSearchParams(params)}`, { method, headers: body ? { 'Content-Type': body.type } : {}, body });
    } catch { throw new Error('server non raggiungibile'); }
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  list: () => serverStore.call('GET', 'assets'),
  add: (name, folder, blob) => serverStore.call('POST', 'assets', { name, folder }, blob),
  remove: a => serverStore.call('DELETE', 'assets', { name: a.name, folder: a.folder }),
  move: (a, to) => serverStore.call('POST', 'move', { name: a.name, from: a.folder, to }),
  addFolder: async name => (await serverStore.call('POST', 'folders', { name })).name,
  removeFolder: name => serverStore.call('DELETE', 'folders', { name })
};

// Stesse operazioni, ma dentro IndexedDB: funziona anche aprendo index.html con doppio clic
const localStore = (() => {
  let dbp;
  const urls = new Map();   // id -> blob URL (non si revoca: le foto sulla mappa lo usano)
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const open = () => dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('uffa-assets', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('items', { keyPath: 'id', autoIncrement: true });
      r.result.createObjectStore('folders', { keyPath: 'name' });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const stores = async (mode = 'readonly') => {
    const tx = (await open()).transaction(['items', 'folders'], mode);
    return [tx.objectStore('items'), tx.objectStore('folders')];
  };
  const free = (all, folder, name) => {
    const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    for (let i = 0; ; i++) {
      const n = i ? `${stem}-${i}${ext}` : name;
      if (!all.some(x => x.folder === folder && x.name === n)) return n;
    }
  };
  return {
    async list() {
      const [it, fo] = await stores();
      const [all, names] = await Promise.all([req(it.getAll()), req(fo.getAllKeys())]);
      all.sort((a, b) => b.t - a.t);
      const items = all.map(i => {
        if (!urls.has(i.id)) { urls.set(i.id, URL.createObjectURL(i.blob)); SFONDO_ANIM.ricordaBlob(urls.get(i.id), i.blob); }
        return { id: i.id, name: i.name, folder: i.folder, url: urls.get(i.id) };
      });
      const folders = names.sort((a, b) => a.localeCompare(b)).map(name => ({ name, count: items.filter(i => i.folder === name).length }));
      return { folders, items };
    },
    async add(name, folder, blob) {
      const [it] = await stores('readwrite');
      const final = free(await req(it.getAll()), folder, name);
      const id = await req(it.add({ name: final, folder, blob, t: Date.now() }));
      urls.set(id, URL.createObjectURL(blob)); SFONDO_ANIM.ricordaBlob(urls.get(id), blob);
      return { id, name: final, folder, url: urls.get(id) };
    },
    async remove(a) { const [it] = await stores('readwrite'); await req(it.delete(a.id)); },
    async move(a, to) {
      const [it] = await stores('readwrite');
      const all = await req(it.getAll()), rec = all.find(x => x.id === a.id);
      if (!rec) throw new Error('foto non trovata');
      rec.name = free(all, to, rec.name); rec.folder = to;
      await req(it.put(rec));
    },
    async addFolder(raw) {
      const name = raw.replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^[._]+/, '').slice(0, 60);
      if (!name) throw new Error('nome non valido');
      const [, fo] = await stores('readwrite');
      if (await req(fo.get(name))) throw new Error('esiste già una cartella con questo nome');
      await req(fo.put({ name }));
      return name;
    },
    async removeFolder(name) {
      const [it, fo] = await stores('readwrite');
      if ((await req(it.getAll())).some(i => i.folder === name)) throw new Error('la cartella non è vuota');
      await req(fo.delete(name));
    }
  };
})();

let store = serverStore, data = { folders: [], items: [] }, current = '';

async function reload(gia) {
  try { data = gia || await store.list(); } catch (err) { setStatus('⟦crossMark⟧ ' + err.message); return; }
  if (current && !data.folders.some(f => f.name === current)) current = '';
  render();
}
async function act(fn) {
  setStatus();
  try { await fn(); await reload(); } catch (err) { setStatus('⟦crossMark⟧ ' + err.message); }
}

function chip(name, label, count) {
  const c = document.createElement('div');
  c.className = 'chip' + (name === current ? ' active' : '');
  c.dataset.folder = name;
  const main = document.createElement('button');
  main.type = 'button';
  IC.rich(main, label + (count == null ? '' : ` (${count})`));
  main.addEventListener('click', () => { current = name; render(); });
  c.appendChild(main);
  if (name && count === 0) {                       // si può eliminare solo una cartella vuota
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Elimina la cartella ' + name);
    x.addEventListener('click', () => confirm(`Eliminare la cartella «${name}»?`) && act(() => store.removeFolder(name)));
    c.appendChild(x);
  }
  // le miniature trascinate qui vengono spostate nella cartella
  c.addEventListener('dragover', e => {
    if (e.dataTransfer.types.includes('application/x-asset')) { e.preventDefault(); c.classList.add('over'); }
  });
  c.addEventListener('dragleave', () => c.classList.remove('over'));
  c.addEventListener('drop', e => {
    e.preventDefault(); c.classList.remove('over');
    const a = JSON.parse(e.dataTransfer.getData('application/x-asset'));
    if (a.folder !== name) act(() => store.move(a, name));
  });
  return c;
}

function assetEl(a) {
  const d = document.createElement('div');
  d.className = 'asset'; d.draggable = true; d.title = a.name; d._asset = a;
  const video = SFONDO_ANIM.eVideoNome(a.name);
  let im;
  if (video) {                                  // un video: il primo fotogramma, fermo, e il segno ▶
    im = document.createElement('video');
    im.muted = true; im.preload = 'metadata'; im.playsInline = true; im.src = a.url + '#t=0.1';
    im.setAttribute('aria-label', a.name); d.classList.add('assetVideo');
  } else { im = new Image(); im.src = a.url; im.alt = a.name; im.loading = 'lazy'; }
  im.draggable = false;
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'del'; x.textContent = '×'; x.setAttribute('aria-label', 'Elimina ' + a.name);
  x.addEventListener('click', () => confirm(tr('Eliminare «{name}» dalle immagini?', { name: a.name })) && act(() => store.remove(a)));
  d.addEventListener('dragstart', e => {
    e.dataTransfer.setData('application/x-asset', JSON.stringify(a));
    e.dataTransfer.effectAllowed = 'copyMove';
  });
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'bgBtn'; IC.rich(b, '⟦framedPicture⟧'); b.title = 'Usa come sfondo della scena'; b.setAttribute('aria-label', 'Usa ' + a.name + ' come sfondo');
  b.addEventListener('click', () => setBackground(a.url, a.id, { anim: a.anim, nome: a.name }));
  const m = document.createElement('button');
  m.type = 'button'; m.className = 'bgBtn mostraBtn'; IC.rich(m, '⟦eye⟧'); m.title = tr('Mostra ai giocatori'); m.setAttribute('aria-label', tr('Mostra ai giocatori') + ': ' + a.name);
  m.addEventListener('click', () => mostraImmagine(a));
  d.append(im, b, x);
  if (typeof isMaster !== 'function' || isMaster()) d.append(m);
  return d;
}

function render() {
  folderBar.replaceChildren(chip('', 'Principale'), ...data.folders.map(f => chip(f.name, '⟦fileFolder⟧ ' + f.name, f.count)));
  assetGrid.replaceChildren(...data.items.filter(i => i.folder === current).map(assetEl));
}

$('newFolder').addEventListener('click', () => {
  const n = prompt('Nome della nuova cartella');
  if (n && n.trim()) act(async () => { current = await store.addFolder(n.trim()); });
});

/** Un'immagine da disegnare su un canvas: { img, width, height, close }. createImageBitmap non sa
 *  leggere gli SVG: quelli passano da un <img> (con le misure del file, o 512 px se non le ha). */
async function immagineDisegnabile(blob) {
  if (blob.type !== 'image/svg+xml') { const b = await createImageBitmap(blob); return { img: b, width: b.width, height: b.height, close: () => b.close() }; }
  const url = URL.createObjectURL(blob), im = new Image();
  try { im.src = url; await im.decode(); } catch (e) { URL.revokeObjectURL(url); throw new Error(tr('Non riesco a leggere questa immagine.')); }
  const w = im.naturalWidth || 512, h = im.naturalHeight || 512;
  return { img: im, width: w, height: h, close: () => URL.revokeObjectURL(url) };
}
// WebP con il lato corto limitato alla risoluzione scelta (0 = originale), sRGB senza profili ICC incorporati
async function toWebp(file, res) {
  const bmp = await immagineDisegnabile(file);
  const k = res ? Math.min(1, res * 16 / 9 / Math.max(bmp.width, bmp.height), res / Math.min(bmp.width, bmp.height)) : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp.img, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise(res => c.toBlob(res, 'image/webp', 0.82));
  if (blob && blob.type === 'image/webp') return blob;
  // Safari (iPhone/iPad/Mac) non sa creare WebP e darebbe un PNG: si usa il PNG, che tiene la trasparenza, con l'estensione giusta
  const png = blob && blob.type === 'image/png' ? blob : await new Promise(res => c.toBlob(res, 'image/png'));
  if (!png) throw new Error(tr('Non riesco a leggere questa immagine.'));
  return png;
}

// Un SVG resta vettoriale (si ingrandisce senza sgranare): si ripulisce e si tiene così com'è.
const eSvg = file => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
async function comeSvg(file) {
  if (file.size > SVG_PULITO.MAX_BYTE) throw new Error(tr('SVG troppo grande (massimo 8 MB)'));
  const p = SVG_PULITO.pulisci(await file.text());
  if (p.errore) throw new Error(tr(p.errore));
  return new Blob([p.svg], { type: 'image/svg+xml' });
}
// l'immagine pronta da salvare: { nome, blob } (WebP alla risoluzione scelta, o l'SVG ripulito)
async function preparaImmagine(file, res) {
  const nome = file.name.replace(/\.[^.]+$/, '');
  if (eSvg(file)) return { nome: nome + '.svg', blob: await comeSvg(file) };
  const blob = await toWebp(file, res);
  return { nome: nome + (blob.type === 'image/png' ? '.png' : '.webp'), blob };
}
// salva l'immagine nella cartella degli sfondi (creandola se serve) e restituisce l'asset
// Uno sfondo animato (video, GIF, WebP o PNG animati) si tiene così com'è: rifatto in WebP perderebbe il movimento.
// Il risultato ha «anim» ('video' / 'img') se è animato.
async function uploadBackground(file, volte = 1) {   // volte: quante mappe affiancate (i piani del map maker), ognuna con la risoluzione scelta
  try { await store.addFolder(BG_FOLDER); } catch { /* esiste già */ }
  const anim = await SFONDO_ANIM.tipo(file, file.name), nome = file.name.replace(/\.[^.]+$/, '') || 'sfondo';
  if (anim === 'video') {
    if (file.size > SFONDO_ANIM.MAX_VIDEO) throw new Error(tr('Video troppo grande (massimo 25 MB): accorcialo o abbassane la risoluzione.'));
    const webm = /webm/i.test(file.type) || /\.webm$/i.test(file.name);
    const rec = await store.add(nome + (webm ? '.webm' : '.mp4'), BG_FOLDER, new Blob([file], { type: webm ? 'video/webm' : 'video/mp4' }));
    return { ...rec, anim };
  }
  if (anim === 'img') {
    if (file.size > SFONDO_ANIM.MAX_ANIMATA) throw new Error(tr('Immagine animata troppo grande (massimo 12 MB).'));
    const ext = ((/^image\/(gif|webp|a?png)$/i.exec(file.type) || /\.(gif|webp|a?png)$/i.exec(file.name) || [, 'gif'])[1]).toLowerCase().replace('apng', 'png');
    const rec = await store.add(nome + '.' + ext, BG_FOLDER, new Blob([file], { type: 'image/' + ext }));
    return { ...rec, anim };
  }
  // con la risoluzione «Originale» una mappa enorme si salva a pezzi (js/mappa/mappa-pezzi.js)
  if (!settings.resBg && !eSvg(file) && window.MAPPA_PEZZI) {
    const r = await MAPPA_PEZZI.carica(file, nome, t => setStatus('⟦hourglassNotDone⟧ ' + t));
    if (r) { setStatus(); return r; }
  }
  const im = await preparaImmagine(file, settings.resBg && Math.min(Math.max(8192, settings.resBg), settings.resBg * volte));
  return store.add(im.nome, BG_FOLDER, im.blob);
}

upload.addEventListener('change', () => { const f = [...upload.files]; upload.value = ''; /* permette di ricaricare lo stesso file */ caricaFile(f); });

// Le foto da caricare: dal pulsante «Carica foto» o incollate (Ctrl/Cmd+V, o «Incolla foto» dove il browser non apre i file del computer, come sulla Xbox)
async function caricaFile(tutti) {
  const files = tutti.filter(f => f.type.startsWith('image/') || SFONDO_ANIM.eVideoFile(f));
  setStatus();
  let first = null;
  for (const file of files) {
    try {
      // un video è sempre uno sfondo (un segnalino non può esserlo)
      if (uploadAs === 'bg' || SFONDO_ANIM.eVideoFile(file)) { const rec = await uploadBackground(file); first ||= rec; }
      else { const im = await preparaImmagine(file, settings.resToken); await store.add(im.nome, current, im.blob); }
    } catch (err) { setStatus('⟦crossMark⟧ ' + err.message); }
  }
  if (first) current = BG_FOLDER;
  await reload();
  if (first) setBackground(first.url, first.id, { anim: first.anim || '', pezzi: first.pezzi });      // il primo file diventa lo sfondo della scena attiva
}

// Incollare una foto copiata: vale come «Carica foto» (con «Carica come» scelto sotto). Non tocca i campi di testo.
const fotoIncollabile = () => !(typeof netAs === 'function' && netAs() && !isMaster() && typeof can === 'function' && !can('uploadAssets'));
addEventListener('paste', e => {
  const t = e.target;
  if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || '')) || e.defaultPrevented) return;
  const files = [...(e.clipboardData && e.clipboardData.files || [])].filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  e.preventDefault();
  if (!fotoIncollabile()) { setStatus('⟦crossMark⟧ ' + tr('Puoi usare le foto solo per creare un segnalino (strumento Segnalini → Immagine).')); return; }
  const nome = 'Incollata-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  caricaFile(files.map((f, i) => f.name && !/^image\.\w+$/i.test(f.name) ? f : new File([f], nome + (files.length > 1 ? '-' + (i + 1) : '') + '.' + ((f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')), { type: f.type })));
});
// Il pulsante «Incolla foto»: legge gli appunti (il browser può chiedere il permesso)
$('incollaFoto').addEventListener('click', async () => {
  if (!fotoIncollabile()) { setStatus('⟦crossMark⟧ ' + tr('Puoi usare le foto solo per creare un segnalino (strumento Segnalini → Immagine).')); return; }
  if (!navigator.clipboard || !navigator.clipboard.read) { setStatus('⟦crossMark⟧ ' + tr('Questo browser non lascia leggere gli appunti dal pulsante: premi Ctrl+V (o Cmd+V) con la finestra del tavolo in primo piano.')); return; }
  try {
    const files = [];
    for (const it of await navigator.clipboard.read()) {
      const tipo = it.types.find(x => x.startsWith('image/'));
      if (tipo) { const b = await it.getType(tipo); files.push(new File([b], 'Incollata-' + Date.now().toString(36) + '.' + (tipo.split('/')[1] || 'png').replace('jpeg', 'jpg'), { type: tipo })); }
    }
    if (!files.length) { setStatus('⟦crossMark⟧ ' + tr('Negli appunti non c\'è nessuna foto: copiane una e riprova.')); return; }
    caricaFile(files);
  } catch (err) { setStatus('⟦crossMark⟧ ' + tr('Non riesco a leggere gli appunti: premi Ctrl+V (o Cmd+V) con la finestra del tavolo in primo piano.')); }
});

// ---------- Stato della mappa: scene, impostazioni ----------
function boardState() {
  captureScene();
  const ok = o => o && (o.shape || o.aid != null || !o.url.startsWith('blob:'));      // i link temporanei non sopravvivono al ricaricamento
  return {
    v: 2, active: cur.id, settings,
    // la copia di un giocatore (quella che gli manda il server): riaprendola senza l'host resta una vista da giocatore
    giocatore: typeof netAs === 'function' && netAs() && !isMaster() ? true : undefined,
    scenes: scenes.map(sc => ({ ...sc, vistoParty: undefined, bg: ok(sc.bg) ? sc.bg : null, photos: sc.photos.filter(ok) }))
  };
}
function scheduleBoardSave() {
  if (!boardReady) return;
  clearTimeout(boardTimer);
  boardTimer = setTimeout(() => saveBoard(), 400);
}
function saveBoard(flush) {
  boardTimer = 0;
  if (boardReady) persist.save('board', boardState(), flush);
}
addEventListener('pagehide', () => { if (boardTimer) { clearTimeout(boardTimer); saveBoard(true); } });

// le impostazioni salvate (della campagna, o le predefinite per una campagna nuova)
function applicaImpostazioni(s) {
  if (['dark', 'light', 'system'].includes(s.theme)) settings.theme = s.theme;
  if (typeof s.autoBg === 'boolean') settings.autoBg = s.autoBg;
  if (RESOLUTIONS.some(r => r[0] === s.resToken)) settings.resToken = s.resToken;
  if (RESOLUTIONS.some(r => r[0] === s.resBg)) settings.resBg = s.resBg;
  settings.gridDefault = { ...DEFAULT_GRID, ...s.gridDefault };
  settings.border = { ...DEFAULT_BORDER, ...s.border };
  settings.ping = { ...DEFAULT_PING, ...s.ping };
  if (!(settings.ping.fade >= 300)) Object.assign(settings.ping, DEFAULT_PING);      // vecchi valori: il ping spariva subito
  for (const k of ['drawerOpen', 'publicScene', 'unit', 'sheetClose', 'rulerCenter', 'diag5', 'misuraTrascina', 'dockOpen']) if (s[k] !== undefined) settings[k] = s[k];
  if (s.fogColor === 'auto' || /^#[0-9a-f]{6}$/i.test(s.fogColor || '')) settings.fogColor = s.fogColor;
  if (s.fogVeil >= 0.05 && s.fogVeil <= 1) settings.fogVeil = +s.fogVeil;
  if (typeof s.caratLibere === 'boolean') settings.caratLibere = s.caratLibere;
  if (typeof s.spareggioDes === 'boolean') settings.spareggioDes = s.spareggioDes;
  if (typeof s.follia === 'boolean') settings.follia = s.follia;
  if (typeof s.dadiProvvisori === 'boolean') settings.dadiProvvisori = s.dadiProvvisori;
  if (s.turni && Array.isArray(s.turni.righe)) settings.turni = s.turni;
  if (s.tappe && typeof s.tappe === 'object') settings.tappe = s.tappe;   // a che punto è la guida «Preparo una sessione»
  if (Array.isArray(s.boxLabels)) settings.boxLabels = [0, 1, 2].map(i => String(s.boxLabels[i] || '').slice(0, 14));
  if (+s.prefT > 0) settings.prefT = +s.prefT;
  for (const k of ['tools', 'sheetStyle', 'pen', 'hiddenLayer', 'chatTabs', 'park', 'music', 'soundboard']) if (s[k] && typeof s[k] === 'object') settings[k] = { ...settings[k], ...s[k] };
  if (Array.isArray(s.modelliScheda)) settings.modelliScheda = s.modelliScheda.slice(0, 100);
  if (Array.isArray(s.musichette)) settings.musichette = s.musichette.slice(0, 200);
  settings.toolOrder = Array.isArray(s.toolOrder) ? s.toolOrder.filter(x => typeof x === 'string').slice(0, 60) : null;
  settings.cartelle = Array.isArray(s.cartelle) ? s.cartelle.filter(c => c && typeof c.id === 'string').slice(0, 200)
    .map(c => ({ id: c.id, nome: String(c.nome || 'Cartella').slice(0, 40), padre: typeof c.padre === 'string' ? c.padre : null, chiusa: !!c.chiusa })) : [];
  // le cartelle delle schede: le controlla cartelle-schede.js quando servono
  settings.cartelleSchede = s.cartelleSchede && typeof s.cartelleSchede === 'object' ? s.cartelleSchede : null;
  paintBorder();
}
/** Muri e luci ripetuti (stesso id, stesso posto): li lasciava il map maker applicato a una scena vuota. Di una
 *  porta doppia se ne aprirebbe una sola: resta una, aperta se lo era una delle due. */
function senzaDoppioni(luce) {
  if (!luce) return undefined;
  const pulisci = lista => {
    if (!Array.isArray(lista)) return lista;
    const visti = new Map();
    return lista.filter(m => {
      if (!m || !m.id) return true;
      const k = [m.id, m.x1, m.y1, m.x2, m.y2, m.x, m.y].join(), gia = visti.get(k);
      if (!gia) { visti.set(k, m); return true; }
      if (m.aperta) gia.aperta = true;
      if (m.chiave) gia.chiave = true;
      return false;
    });
  };
  return { ...luce, ...(luce.muri ? { muri: pulisci(luce.muri) } : {}), ...(luce.luci ? { luci: pulisci(luce.luci) } : {}) };
}

async function loadBoard() {
  const st = await persist.load('board');
  let first;
  if (st && Array.isArray(st.scenes) && st.scenes.length) {
    // la copia salvata da giocatore (anche quelle di prima, riconoscibili perché hanno le porte viste e non i muri):
    // finché l'host non risponde si resta giocatore, con il buio e la nebbia piena
    const daGiocatore = typeof NET !== 'undefined' && !!NET.port && (st.giocatore === true
      || st.scenes.some(sc => sc && sc.luce && Array.isArray(sc.luce.porte) && !(Array.isArray(sc.luce.muri) && sc.luce.muri.length)));
    if (daGiocatore) {
      NET.giocatore = true;
      if (typeof applyRole === 'function') applyRole();
    }
    const s = st.settings || {};
    applicaImpostazioni(s);
    const okRect = r => r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0;
    const pick = r => ({ x: r.x, y: r.y, w: r.w, h: r.h });
    scenes = st.scenes.map(sc => ({
      id: sc.id || uid(), name: sc.name || 'Scena', type: sc.type === 'cinematic' ? 'cinematic' : 'map',
      bg: sc.bg || null, grid: { ...DEFAULT_GRID, ...sc.grid }, photos: sc.photos || [], view: sc.view || null, draw: sc.draw || null,
      luce: senzaDoppioni(sc.luce), cartella: typeof sc.cartella === 'string' ? sc.cartella : undefined,
      musica: sc.musica && typeof sc.musica === 'object' ? sc.musica : undefined,
      mm: sc.mm && typeof sc.mm === 'object' ? sc.mm : undefined,     // cosa ci ha messo il map maker
      ora: sc.ora === 'notte' ? 'notte' : undefined,                  // la notte messa dal tavolo (ora.js)
      fog: sc.fog || undefined,                 // la nebbia è della campagna: senza, al salvataggio dopo sparirebbe dal file
      // per chi gioca anche quello che vedeva: senza, finché l'host non risponde la luce sarebbe tutta spenta
      ...(daGiocatore ? { vista: sc.vista || undefined } : {}),
      // salvataggi precedenti: il rettangolo coincide con la mappa (o è quello di default)
      board: okRect(sc.board) ? pick(sc.board) : okRect(sc.bg) ? pick(sc.bg) : { ...DEFAULT_RECT }
    }));
    first = scenes.find(s => s.id === st.active) || scenes[0];
  } else {
    // una campagna nuova: le impostazioni predefinite salvate per le prossime campagne (se ci sono)
    try { const r = await fetch('api/predefinite?campagna=1'); const j = r.ok ? await r.json() : null; if (j && j.settings) { applicaImpostazioni(j.settings); window.predefiniteUsate = true; } } catch {}
    first = newScene(tr('Scena') + ' 1', 'map');
    if (st) {                                  // salvataggio del formato precedente (una sola mappa)
      Object.assign(first.grid, DEFAULT_GRID, st.grid || {});
      first.photos = st.photos || []; first.view = st.view || null;
    }
    first.bg = await loadBg(DEFAULT_BG);
    if (first.bg) first.board = { x: first.bg.x, y: first.bg.y, w: first.bg.w, h: first.bg.h };
    scenes = [first];
  }
  const daHome = prefDallaHome();
  applyTheme();
  await showScene(first);
  boardReady = true;
  if (daHome || window.predefiniteUsate) scheduleBoardSave();
  if (typeof turniDisegna === 'function') turniDisegna();
  if (typeof afterBoardLoad === 'function') afterBoardLoad();
}

// ---------- Dadi ----------
const dice = $('dice'), diceToggle = $('diceToggle'), diceBody = $('diceBody');
const diceCount = $('diceCount'), diceLast = $('diceLast');

// numero casuale 1..n senza distorsioni
function rnd(n) {
  const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n + 1;
}
const diceQty = () => Math.min(100, Math.max(1, parseInt(diceCount.value, 10) || 1));
function syncQty() {
  const q = diceQty();
  [...$('diceQty').children].forEach(b => b.classList.toggle('active', +b.dataset.q === q));
}
function fitDice() { if (dice.classList.contains('open')) dice.style.setProperty('--dh', diceBody.scrollHeight + 'px'); }

// ---------- Vantaggio / svantaggio e tiri segreti ----------
// Valgono per qualsiasi tiro: i pulsanti qui, quelli delle schede, «/r» in chat.
// Vantaggio e svantaggio toccano solo il d20 del tiro (1d20+5 → 2d20kh1+5): i danni restano uguali.
// Maiusc+clic = vantaggio, Alt+clic = svantaggio, solo per quel tiro.
// secret: «sussurro al master» (lo vedete tu e il master); cieco: tiro segreto (lo vede solo il master)
const diceMode = { adv: 'none', secret: false, cieco: false, d3: !!(window.Dadi3D && Dadi3D.pref.miei) };
let diceKeys = { adv: false, dis: false, at: 0 };
addEventListener('pointerdown', e => { diceKeys = { adv: e.shiftKey, dis: e.altKey && !e.shiftKey, at: performance.now() }; }, true);
function diceAdvNow() {
  if (performance.now() - diceKeys.at < 1500) { if (diceKeys.adv) return 'adv'; if (diceKeys.dis) return 'dis'; }
  return diceMode.adv;
}
/** Applica i modi all'espressione: { expr, secret, adv } */
function diceApply(expr) {
  const adv = diceAdvNow();
  let e = String(expr || '').replace(/\s+/g, '');
  if (adv !== 'none') {
    // il primo d20 singolo («d20», «1d20») diventa due d20 di cui si tiene il migliore (o il peggiore)
    e = e.replace(/(^|[+-])1?d20(?![\dk])/i, (_, sign) => sign + '2d20' + (adv === 'adv' ? 'kh1' : 'kl1'));
  }
  return { expr: e, secret: diceMode.secret || diceMode.cieco, cieco: diceMode.cieco || undefined, adv, d3: (diceMode.d3 || window.tiro3dUna) || undefined };
}
const tagNascosto = m => m.cieco ? ' · ' + tr('⟦locked⟧ segreto') : m.secret ? ' · ' + tr('⟦shushingFace⟧ sussurro') : '';
/** Riassunto dell'ultimo tiro sotto ai dadi. */
function diceShowLast(m) {
  if (!m || !m.rolls) return;
  if (window.LibreAptico) LibreAptico.tiro(m);
  const drop = new Set(m.drop || []);
  const kept = m.rolls.filter((_, i) => !drop.has(i));
  const tag = m.adv === 'adv' ? ' (vantaggio)' : m.adv === 'dis' ? ' (svantaggio)' : '';
  const parts = m.rolls.length <= 12 ? m.rolls.map((v, i) => drop.has(i) ? `(${v})` : String(v)).join(' ') : '';
  if (m.doppio && m.rolls.length === 2) { IC.rich(diceLast, `${m.label}: ${m.rolls.map(v => v + (m.mod || 0)).join(' · ')}` + tagNascosto(m)); fitDice(); diceMostraGrande(m, ''); return; }
  IC.rich(diceLast, `${m.label}${tag}: ` + (kept.length === 1 && !m.mod && !drop.size ? m.total : (parts ? parts + ' → ' : '') + m.total) +
    tagNascosto(m));
  fitDice();
  diceMostraGrande(m, tag);
}
// Con la chat chiusa il risultato si vedeva solo nella riga piccola dei dadi: compare anche grande,
// in alto al centro, per qualche secondo (un tocco lo chiude).
let dicePopTimer = 0;
function diceMostraGrande(m, tag) {
  const chatVista = document.body.classList.contains('menu-open') && $('tab-chat') && $('tab-chat').classList.contains('active');
  if (chatVista) return;
  // con i dadi 3D il totale grande aspetta che i dadi si fermino
  const ritardo = m.d3 && window.Dadi3D ? Dadi3D.ritardo(m) : 0;
  if (ritardo && !m.d3Atteso) { m.d3Atteso = true; setTimeout(() => { try { diceMostraGrande(m, tag); } finally { delete m.d3Atteso; } }, ritardo); return; }
  let pop = $('dicePop');
  if (!pop) {
    pop = document.createElement('div'); pop.id = 'dicePop'; pop.setAttribute('role', 'status'); pop.setAttribute('popover', 'manual');
    pop.addEventListener('click', () => { pop.classList.remove('on'); });
    document.body.appendChild(pop);
  }
  const lab = document.createElement('span'), tot = document.createElement('b');
  IC.rich(lab, m.label + tag + (m.cieco ? ' · ⟦locked⟧' : m.secret ? ' · ⟦shushingFace⟧' : ''));
  tot.textContent = m.doppio && m.rolls && m.rolls.length === 2 ? m.rolls.map(v => v + (m.mod || 0)).join(' · ') : m.total;
  pop.replaceChildren(lab, tot);
  // nel livello superiore, rimostrato ogni volta: così sta davanti anche alle finestre e alle schede aperte
  try { if (pop.matches(':popover-open')) pop.hidePopover(); pop.showPopover(); } catch {}
  pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
  clearTimeout(dicePopTimer);
  dicePopTimer = setTimeout(() => pop.classList.remove('on'), 4500);
}
function diceSyncModes() {
  for (const b of $('diceAdv').children) { const on = b.dataset.adv === diceMode.adv; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); }
  const vis = diceMode.cieco ? 'cieco' : diceMode.secret ? 'secret' : 'public';
  for (const b of $('diceVis').children) { const on = b.dataset.vis === vis; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); }
  // anche a vassoio chiuso si vede che un modo è acceso: conta per i tiri delle schede
  const badge = $('diceBadge');
  const txt = (diceMode.adv === 'adv' ? 'V' : diceMode.adv === 'dis' ? 'S' : '') + (diceMode.cieco ? '⟦locked⟧' : diceMode.secret ? '⟦shushingFace⟧' : '');
  IC.rich(badge, txt); badge.hidden = !txt;
  badge.className = diceMode.adv === 'dis' ? 'dis' : diceMode.adv === 'adv' ? 'adv' : '';
  diceToggle.title = [diceMode.adv === 'adv' ? 'Vantaggio acceso' : diceMode.adv === 'dis' ? 'Svantaggio acceso' : '',
    diceMode.cieco ? 'Tiri segreti (solo il master)' : diceMode.secret ? 'Tiri sussurrati al master' : ''].filter(Boolean).join(' · ') || 'Dadi';
}

function rollDice(sides) {
  const n = diceQty();
  rollExpr(n + 'd' + sides, (n > 1 ? n : '') + 'd' + sides);
}

for (const q of [1, 2, 3, 4, 5, 6, 8, 10]) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.q = q; b.textContent = q;
  b.addEventListener('click', () => { diceCount.value = q; syncQty(); });
  $('diceQty').appendChild(b);
}
for (const n of [4, 6, 8, 10, 12, 20, 100]) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = 'd' + n;
  b.addEventListener('click', () => rollDice(n));
  $('diceTypes').appendChild(b);
}
diceCount.addEventListener('input', syncQty);
$('diceAdv').addEventListener('click', e => {
  const b = e.target.closest('[data-adv]'); if (!b) return;
  diceMode.adv = b.dataset.adv; diceSyncModes();
});
$('diceVis').addEventListener('click', e => {
  const b = e.target.closest('[data-vis]'); if (!b) return;
  diceMode.secret = b.dataset.vis === 'secret'; diceMode.cieco = b.dataset.vis === 'cieco'; diceSyncModes();
});
diceSyncModes();
{
  const c3 = $('dice3d'), ca = $('dice3dAltri');
  if (c3 && ca && window.Dadi3D) {
    c3.checked = !!diceMode.d3; ca.checked = !!Dadi3D.pref.altri;
    c3.addEventListener('change', () => { diceMode.d3 = c3.checked; Dadi3D.imposta('miei', c3.checked); });
    ca.addEventListener('change', () => Dadi3D.imposta('altri', ca.checked));
  }
  // modello 3D personalizzato: casella, file salvato in questo browser e riepilogo di cosa è stato letto
  const cm = $('dice3dModello'), bf = $('dice3dFile'), fi = $('dice3dFileIn'), st = $('dice3dStato');
  if (cm && bf && fi && st && window.Dadi3D) {
    const M = Dadi3D.modelli;
    cm.checked = !!Dadi3D.pref.modelli;
    const anteprime = []; let giro = 0;
    const fermo = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
    // il dado di ogni riga ruota piano finché il vassoio è aperto e si vede
    function giraAnteprime() {
      if (giro) return;
      const passo = ts => {
        giro = 0;
        if (!anteprime.length || $('dice3dScelte').hidden) return;
        if (dice.classList.contains('open') && !document.hidden) for (const a of anteprime) M.anteprima(a.cv, a.tipo, a.s.value, fermo ? 900 : ts);
        giro = requestAnimationFrame(passo);
      };
      giro = requestAnimationFrame(passo);
    }
    // il dado grande: gira da solo davanti a te; si trascina per ruotarlo, un clic semplice (o Esc) lo chiude
    let chiudiGrande = null;
    function grande(tipo, sel) {
      if (chiudiGrande) chiudiGrande();         // un solo dado grande alla volta
      const vel = document.createElement('div'); vel.id = 'dadoGrande';
      const cv = document.createElement('canvas'); cv.width = cv.height = 360;
      const barra = document.createElement('div'); barra.className = 'dgBarra';
      vel.append(cv, barra);
      let yaw = 0, pitch = -0.55, giu = null, mosso = false, f = 0, prima = 0, corregge = false, scelta = null, visibili = [], nascosti = false;
      const chiudi = () => { cancelAnimationFrame(f); vel.remove(); removeEventListener('keydown', tasto, true); if (chiudiGrande === chiudi) chiudiGrande = null; };
      chiudiGrande = chiudi;
      const tasto = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chiudi(); }
        else if (e.key === ' ' && corregge && e.target !== num) { e.preventDefault(); e.stopPropagation(); nascosti = !nascosti; mostra(); }   // Spazio: nascondi/mostra i numeri del VTT
      };
      // barra sotto il dado: «Correggi numeri» (solo per i modelli) e, in correzione, il numero della faccia scelta
      const bCorr = document.createElement('button'); bCorr.type = 'button'; bCorr.className = 'b';
      const info = document.createElement('span'); info.className = 'dgInfo';
      const avviso = document.createElement('div'); avviso.className = 'dgAvviso';
      const num = document.createElement('input'); num.type = 'text'; num.inputMode = 'numeric'; num.size = 3; num.maxLength = 3;
      num.setAttribute('aria-label', tr('Numero di questa faccia'));
      const bOk = document.createElement('button'); bOk.type = 'button'; bOk.className = 'b'; bOk.textContent = tr('Ok');
      const bNasc = document.createElement('button'); bNasc.type = 'button'; bNasc.className = 'b';
      const lOpp = document.createElement('label'); lOpp.className = 'dgOpp'; const cOpp = document.createElement('input'); cOpp.type = 'checkbox'; lOpp.append(cOpp, ' ' + tr('Imposta anche la faccia opposta'));
      const selCopia = document.createElement('select'); selCopia.setAttribute('aria-label', tr('Copia i numeri da un altro set'));
      const bRip = document.createElement('button'); bRip.type = 'button'; bRip.className = 'b'; bRip.textContent = tr('Ripristina');
      const riga = document.createElement('div'); riga.className = 'dgRiga'; riga.append(info, num, bOk);
      barra.append(bCorr, bNasc, riga, lOpp, selCopia, bRip, avviso);
      const mostra = () => {
        const modello = sel.value !== 'std';
        bCorr.hidden = !modello; bCorr.textContent = corregge ? tr('Fatto') : tr('Correggi numeri');
        riga.hidden = !corregge || scelta == null; bRip.hidden = !corregge; bNasc.hidden = !corregge; lOpp.hidden = !corregge || tipo === 4;
        selCopia.textContent = '';
        selCopia.add(new Option(tr('Copia i numeri da…'), ''));
        for (const x of (M.scelte().find(r => r.tipo === tipo) || { set: [] }).set) if (x.id !== sel.value) selCopia.add(new Option(x.nome, x.id));
        selCopia.hidden = !corregge || selCopia.options.length < 2 || sel.value === 'std';
        bNasc.textContent = nascosti ? tr('Mostra numeri (Spazio)') : tr('Nascondi numeri (Spazio)');
        const c = corregge ? M.controlloNumeri(tipo, sel.value) : null;
        avviso.hidden = !c || (!c.doppi.length && !c.mancano.length);
        if (c) avviso.textContent = [c.doppi.length ? tr('Ripetuti: {l}.', { l: c.doppi.join(', ') }) : '', c.mancano.length ? tr('Mancano: {l}.', { l: c.mancano.join(', ') }) : ''].filter(Boolean).join(' ');
        info.textContent = tr('Questa faccia è il numero:');
      };
      bCorr.addEventListener('click', () => { corregge = !corregge; scelta = null; nascosti = false; mostra(); });
      selCopia.addEventListener('change', () => {
        const n = selCopia.value ? M.copiaNumeri(tipo, selCopia.value, sel.value) : 0;
        mostra();
        if (selCopia.value) { avviso.hidden = false; avviso.textContent = n ? tr('Copiati {n} numeri.', { n }) : tr('Non ho trovato facce uguali da cui copiare.'); }
      });
      bNasc.addEventListener('click', () => { nascosti = !nascosti; mostra(); });
      bRip.addEventListener('click', () => { M.ripristinaNumeri(tipo, sel.value); scelta = null; mostra(); });
      const applica = () => {
        if (scelta == null) return;
        if (M.assegna(tipo, sel.value, scelta, num.value, cOpp.checked)) { scelta = null; num.value = ''; mostra(); }
        else { num.select(); info.textContent = tr('Numero non valido per questo dado.'); }
      };
      bOk.addEventListener('click', applica);
      num.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applica(); } e.stopPropagation(); });
      barra.addEventListener('click', e => e.stopPropagation());
      barra.addEventListener('pointerdown', e => e.stopPropagation());
      const passo = ts => {
        if (prima && !giu && !fermo && !corregge) yaw += (ts - prima) * 0.0007;
        prima = ts;
        M.anteprima(cv, tipo, sel.value, 0, { yaw, pitch, senza: corregge && nascosti });
        if (corregge) {
          visibili = M.facceVisibili(tipo, sel.value, cv.width, cv.height, { yaw, pitch });
          const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 15px system-ui, sans-serif';
          for (const v of visibili) {
            const sc = v.k === scelta;
            if (nascosti && !sc) continue;                   // numeri nascosti: resta solo l'anello della faccia scelta
            g.beginPath(); g.arc(v.x, v.y, nascosti ? 20 : 15, 0, 7);
            if (!nascosti) { g.fillStyle = sc ? '#ffd24a' : 'rgba(20,20,30,.78)'; g.fill(); }
            g.lineWidth = 3; g.strokeStyle = sc ? '#ffd24a' : '#fff'; g.stroke();
            if (!nascosti) { g.fillStyle = sc ? '#111' : '#fff'; g.fillText(v.num, v.x, v.y + 1); }
          }
        }
        f = requestAnimationFrame(passo);
      };
      // un clic vero: poco movimento in tutto (non solo fra due eventi) e breve; il resto è trascinamento o scorrimento
      let inizio = null;
      const eClic = e => inizio && Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) < 12 && Date.now() - inizio.t < 600;
      cv.addEventListener('pointerdown', e => { giu = { x: e.clientX, y: e.clientY }; inizio = { x: e.clientX, y: e.clientY, t: Date.now() }; mosso = false; cv.setPointerCapture(e.pointerId); e.stopPropagation(); });
      cv.addEventListener('pointermove', e => {
        if (!giu) return;
        const dx = e.clientX - giu.x, dy = e.clientY - giu.y;
        if (!mosso && Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) < 12) return;
        mosso = true; yaw += dx * 0.012; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.012)); giu = { x: e.clientX, y: e.clientY };
      });
      cv.addEventListener('pointerup', e => {
        const era = giu; giu = null; e.stopPropagation();
        if (!era || mosso || !eClic(e)) return;
        if (!corregge) { chiudi(); return; }
        // in correzione un clic sceglie la faccia più vicina
        const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
        let best = null, bd = 28;
        for (const v of visibili) { const d = Math.hypot(v.x - x, v.y - y); if (d < bd) { bd = d; best = v; } }
        if (best) { scelta = best.k; num.value = ''; mostra(); info.textContent = tr('Questa faccia è il numero:'); num.focus(); }
      });
      cv.addEventListener('pointercancel', () => { giu = null; });
      cv.addEventListener('click', e => e.stopPropagation());   // il clic dopo un trascinamento non chiude
      // fuori dal dado si chiude solo con un tocco vero, non con uno scorrimento
      let fuori = null;
      vel.addEventListener('pointerdown', e => { fuori = e.target === vel ? { x: e.clientX, y: e.clientY, t: Date.now() } : null; });
      vel.addEventListener('pointerup', e => { if (fuori && Math.hypot(e.clientX - fuori.x, e.clientY - fuori.y) < 12 && Date.now() - fuori.t < 600 && e.target === vel) chiudi(); fuori = null; });
      vel.addEventListener('wheel', e => e.preventDefault(), { passive: false });
      vel.style.touchAction = 'none';
      addEventListener('keydown', tasto, true);
      mostra();
      document.body.append(vel);
      f = requestAnimationFrame(passo);
    }
    const aggiorna = () => {
      const r = M.riassunto();
      st.hidden = !r.testo; st.textContent = r.testo;
      bf.textContent = M.locale ? tr('Cambia file…') : tr('Scegli file…');
      $('dice3dTogli').hidden = !M.locale;
      // per ogni dado: «Standard» oppure uno dei set caricati
      const box = $('dice3dScelte'), sc = M.scelte();
      box.textContent = ''; anteprime.length = 0;
      box.hidden = !sc.length || !M.attivo();
      for (const r of sc) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 96; cv.className = 'dadoAnteprima'; cv.setAttribute('aria-hidden', 'true');
        const l = document.createElement('label'); l.textContent = 'd' + r.tipo + (r.tipo === 10 ? ' · d100' : ''); l.htmlFor = 'dice3dSc' + r.tipo;
        const s = document.createElement('select'); s.id = 'dice3dSc' + r.tipo;
        const o0 = new Option(tr('Standard'), 'std'); s.add(o0);
        for (const x of r.set) s.add(new Option(x.nome, x.id));
        s.value = r.scelto && (r.scelto === 'std' || r.set.some(x => x.id === r.scelto)) ? r.scelto : r.set[r.set.length - 1].id;
        s.addEventListener('change', () => { M.scegliDado(r.tipo, s.value); numeri(); });
        // numeri già scritti o incisi sul modello: si toglie quello digitale che il VTT disegna sopra
        const ln = document.createElement('label'); ln.className = 'dadoNumeri';
        const cn = document.createElement('input'); cn.type = 'checkbox';
        ln.append(cn, ' ' + tr('Numero digitale sul dado'));
        const numeri = () => { ln.hidden = s.value === 'std'; cn.checked = !M.senzaNumeri(s.value); };
        cn.addEventListener('change', () => M.impostaSenzaNumeri(s.value, !cn.checked));
        numeri();
        cv.classList.add('clic'); cv.tabIndex = 0; cv.setAttribute('role', 'button'); cv.removeAttribute('aria-hidden'); cv.title = tr('Clic per vederlo grande'); cv.setAttribute('aria-label', cv.title);
        const apri = () => grande(r.tipo, s);
        cv.addEventListener('click', apri);
        cv.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apri(); } });
        box.append(cv, l, s, ln); anteprime.push({ cv, tipo: r.tipo, s });
      }
      if (anteprime.length) giraAnteprime();
    };
    $('dice3dTogli').addEventListener('click', () => { M.togliLocale(); });
    cm.addEventListener('change', () => { Dadi3D.imposta('modelli', cm.checked); aggiorna(); });
    bf.addEventListener('click', () => fi.click());
    fi.addEventListener('change', async () => {
      const f = [...fi.files]; fi.value = ''; if (!f.length) return;
      const e = await M.scegli(f);
      if (e) { st.hidden = false; st.textContent = tr(e); return; }
      cm.checked = true; Dadi3D.imposta('modelli', true); aggiorna();
    });
    addEventListener('libre-dadi-modelli', aggiorna);
    aggiorna();
  }
}
$('customRoll').addEventListener('click', () => {
  const n = Math.floor(+$('customSides').value);
  if (n >= 2 && n <= 1000) rollDice(n);
  else { diceLast.textContent = 'Il dado personalizzato va da 2 a 1000 facce.'; fitDice(); }
});
syncQty();

diceToggle.addEventListener('click', () => {
  const open = !dice.classList.contains('open');
  diceToggle.classList.remove('pop'); void diceToggle.offsetWidth; diceToggle.classList.add('pop');
  if (open) dice.style.setProperty('--dh', diceBody.scrollHeight + 'px');
  dice.classList.toggle('open', open);
  diceBody.inert = !open;
  diceToggle.setAttribute('aria-expanded', open);
  if (open && typeof chiudiSovrapposti === 'function') chiudiSovrapposti(dice);
});


addEventListener('DOMContentLoaded', async () => {      // dopo che sheets.js ed extras.js sono stati letti
  try { await avvioTavolo(); } finally { chiudiAttesaIniziale(); }   // anche se qualcosa va storto, la schermata d'attesa non resta
});
async function avvioTavolo() {
  let primo = null;
  try { primo = await serverStore.list(); online = true; modeMsg = document.documentElement.classList.contains('ui-touch') ? 'Le foto vengono salvate nella campagna.' : 'Le foto vengono salvate nella cartella assets/.'; }
  catch {
    store = localStore;
    modeMsg = window.LIBRE_WEB
      ? tr('Versione web: tutto resta solo in questo browser (niente partite in rete). Per giocare con gli altri scarica il programma.')
      : 'Server spento: le foto restano solo in questo browser. Per salvarle nella cartella assets/ avvia "node server.js" e apri http://localhost:3000.';
  }
  setStatus();
  await reload(primo);  // l'elenco degli assets (già letto qui sopra) serve per ritrovare le immagini delle scene
  loadChat();
  await loadBoard();
}

// la schermata con l'anello di attesa (condiviso/attesa.js) si chiude quando la scena è pronta
function chiudiAttesaIniziale() { if (window.ATTESA_INIZIALE) window.ATTESA_INIZIALE.chiudi(); }
