// Areas on the map: circle, square, cone, line. The tokens inside become the targets.
import { ctx, cfg, t, tokens, centerOf, cellPx, say, changed } from './core.js';

let mode = null, off = null, preview = null;
const toWorld = e => { const r = viewport.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.s, y: (e.clientY - r.top - view.y) / view.s }; };
const pxPerFt = () => cellPx() / (cfg('ftPerCell') || 5);
const CONE = 53 / 2 * Math.PI / 180;

export const picking = () => !!mode;
export function startArea(shape, size, onDone, opts = {}) {
  cancelArea();
  mode = { shape, size: Math.max(1, +size || 20), origin: null, onDone, opts };
  document.body.classList.add('vauto-picking');
  const down = e => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const o = opts.fixed || toWorld(e);
    if (opts.fixed) { mode.origin = o; return finish(toWorld(e)); }
    if (opts.check) { const r = opts.check(o); if (!r.ok) return opts.notify && opts.notify(r.why); }
    mode.origin = o;
    if (shape === 'circle' || shape === 'square') return finish(mode.origin);
    draw(mode.origin);
  };
  const move = e => {
    if (!mode) return;
    if (opts.fixed) { mode.origin = opts.fixed; return draw(toWorld(e)); }
    if (mode.origin) draw(toWorld(e));
    else if (shape === 'circle' || shape === 'square') draw(toWorld(e), true);
  };
  const up = e => { if (mode && mode.origin && (shape === 'cone' || shape === 'line')) finish(toWorld(e)); };
  const key = e => { if (e.key === 'Escape') cancelArea(); };
  viewport.addEventListener('pointerdown', down, true);
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', up, true);
  addEventListener('keydown', key, true);
  off = () => { viewport.removeEventListener('pointerdown', down, true); removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('keydown', key, true); };
  changed();
}
export function cancelArea() {
  if (off) off(); off = null; mode = null;
  document.body.classList.remove('vauto-picking');
  if (preview) { preview.remove(); preview = null; }
  changed();
}
function inside(shape, size, o, d, p) {
  const R = size * pxPerFt(), dx = p.x - o.x, dy = p.y - o.y;
  if (shape === 'circle') return Math.hypot(dx, dy) <= R;
  if (shape === 'square') return Math.abs(dx) <= R / 2 && Math.abs(dy) <= R / 2;
  const L = Math.hypot(d.x - o.x, d.y - o.y) || 1, ux = (d.x - o.x) / L, uy = (d.y - o.y) / L;
  const along = dx * ux + dy * uy, across = Math.abs(-dx * uy + dy * ux);
  if (shape === 'line') return along >= 0 && along <= R && across <= 2.5 * pxPerFt();
  const dist = Math.hypot(dx, dy); if (!dist) return false;
  return dist <= R && Math.acos(Math.max(-1, Math.min(1, along / dist))) <= CONE;
}
function draw(d, hover) {
  const { shape, size, origin } = mode, o = hover ? d : origin, R = size * pxPerFt();
  if (!preview) {
    preview = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    preview.setAttribute('class', 'vauto-area'); preview.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:99999';
    world.appendChild(preview);
  }
  let g = '';
  if (shape === 'circle') g = `<circle cx="${o.x}" cy="${o.y}" r="${R}"/>`;
  else if (shape === 'square') g = `<rect x="${o.x - R / 2}" y="${o.y - R / 2}" width="${R}" height="${R}"/>`;
  else if (!hover) {
    const a = Math.atan2(d.y - o.y, d.x - o.x);
    if (shape === 'line') { const w = 2.5 * pxPerFt(), nx = -Math.sin(a) * w, ny = Math.cos(a) * w, ex = o.x + Math.cos(a) * R, ey = o.y + Math.sin(a) * R; g = `<polygon points="${o.x + nx},${o.y + ny} ${ex + nx},${ey + ny} ${ex - nx},${ey - ny} ${o.x - nx},${o.y - ny}"/>`; }
    else g = `<polygon points="${o.x},${o.y} ${o.x + Math.cos(a - CONE) * R},${o.y + Math.sin(a - CONE) * R} ${o.x + Math.cos(a + CONE) * R},${o.y + Math.sin(a + CONE) * R}"/>`;
  }
  const bad = hover && mode.opts && mode.opts.check && !mode.opts.check(o).ok;
  preview.innerHTML = bad ? `<g fill="rgba(120,120,120,.25)" stroke="#888" stroke-dasharray="6 4" stroke-width="${2 / view.s}">${g}</g>` : `<g fill="rgba(255,80,60,.25)" stroke="#ff5040" stroke-width="${2 / view.s}">${g}</g>`;
}
function finish(d) {
  const { shape, size, origin, onDone } = mode;
  const els = tokens().filter(el => inside(shape, size, origin, d, centerOf(el)));
  const p = preview; preview = null;
  setTimeout(() => p && p.remove(), 1800);
  cancelArea();
  say(t('area.title'), t('area.found', { n: els.length }), true);
  if (onDone) onDone(els, origin);
}
