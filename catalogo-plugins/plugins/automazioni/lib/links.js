// On the map: a coloured line from the acting token to each of its targets, and a label on the target with the
// name of who is acting on it. Only for the latest actions that are not finished.
import { ctx, cfg, sheetById, sheetByName, tokenOfSheet, tokenByPid, centerOf, esc, tokens } from './core.js';

let svg = null, lbl = null, sig = '';
export const colorOf = name => { let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 85% 58%)`; };
const active = c => c.targets && c.targets.length && Date.now() - c.t < 4 * 60 * 1000 && !(c.targets.every(e => e.applied) && c.dmg);

export function paintLinks() {
  const on = cfg('links') && typeof world !== 'undefined';
  const list = on ? ctx.cards.filter(active).slice(0, 3) : [];
  const items = [];
  for (const c of list) {
    const s = sheetById(c.src.sheetId) || sheetByName(c.src.name), from = tokenOfSheet(s);
    for (const e of c.targets) { const to = tokenByPid(e.pid); if (to) items.push({ c, from, to }); }
  }
  // redraw only when something moved
  const key = items.map(i => [i.c.id, i.to.dataset.pid, i.to.style.left, i.to.style.top, i.from && i.from.style.left, i.from && i.from.style.top, i.c.targets.length].join()).join('|') + '|' + (typeof view !== 'undefined' ? view.s : 1);
  if (key === sig) return; sig = key;
  clearLinks();
  if (!items.length) return;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'vauto-links'); svg.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:99990';
  lbl = document.createElement('div'); lbl.className = 'vauto-lbls'; lbl.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:99991';
  const k = 1 / (typeof view !== 'undefined' ? view.s : 1), stack = new Map();
  let g = '', html = '';
  for (const { c, from, to } of items) {
    const col = colorOf(c.src.name), B = centerOf(to), n = stack.get(to) || 0; stack.set(to, n + 1);
    if (from) {
      const A = centerOf(from), a = Math.atan2(B.y - A.y, B.x - A.x), r = Math.min(parseFloat(to.style.width) || 40, parseFloat(to.style.height) || 40) / 2;
      const ex = B.x - Math.cos(a) * r, ey = B.y - Math.sin(a) * r, h = 12 * k;
      g += `<line x1="${A.x}" y1="${A.y}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="${3 * k}" stroke-dasharray="${8 * k} ${5 * k}" opacity=".9"/>`
        + `<polygon points="${ex},${ey} ${ex - Math.cos(a - .45) * h},${ey - Math.sin(a - .45) * h} ${ex - Math.cos(a + .45) * h},${ey - Math.sin(a + .45) * h}" fill="${col}"/>`
        + `<circle cx="${A.x}" cy="${A.y}" r="${6 * k}" fill="${col}"/>`;
    }
    const L = parseFloat(to.style.left) || 0, T = parseFloat(to.style.top) || 0, w = parseFloat(to.style.width) || 40;
    html += `<div style="position:absolute;left:${L + w / 2}px;top:${T - (18 + n * 18) * k}px;transform:translateX(-50%) scale(${k});transform-origin:50% 100%;background:${col};color:#000;font:700 12px/1 system-ui,sans-serif;padding:3px 7px;border-radius:9px;white-space:nowrap;box-shadow:0 1px 4px #0008">⚔ ${esc(c.src.name)} · ${esc(c.title)}</div>`;
    to.style.outline = `3px solid ${col}`; to.dataset.vautoOut = '1';
  }
  svg.innerHTML = g; lbl.innerHTML = html;
  world.appendChild(svg); world.appendChild(lbl);
  const marked = new Set(items.map(i => i.to));
  for (const el of tokens()) if (el.dataset.vautoOut && !marked.has(el)) { el.style.outline = ''; delete el.dataset.vautoOut; }
}
export function clearLinks() {
  if (svg) svg.remove(); if (lbl) lbl.remove(); svg = lbl = null;
}
export function resetLinks() {
  clearLinks(); sig = '';
  if (typeof world !== 'undefined') for (const el of tokens()) if (el.dataset.vautoOut) { el.style.outline = ''; delete el.dataset.vautoOut; }
}
