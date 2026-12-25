// Who can be reached from a token: distance, walls, light and darkvision, using the table's own lighting code.
import { cfg, tokens, centerOf, cellPx, sheetOfToken } from './core.js';

const ftPerCell = () => (typeof settings !== 'undefined' && settings.unit === 'm' ? 5 : (cfg('ftPerCell') || 5));
/** Distance in feet between two tokens, edge to edge, squares counted like the table does (adjacent = 5 ft). */
export function distFt(a, b) {
  const A = centerOf(a), B = centerOf(b), cs = cellPx();
  const w = (parseFloat(a.style.width) + parseFloat(b.style.width)) / 2 || cs, h = (parseFloat(a.style.height) + parseFloat(b.style.height)) / 2 || cs;
  const gx = Math.max(0, Math.abs(A.x - B.x) - w), gy = Math.max(0, Math.abs(A.y - B.y) - h);
  return Math.round((Math.max(gx, gy) / cs) * ftPerCell() + ftPerCell());
}
export const distPointFt = (a, p) => { const A = centerOf(a); return Math.round(Math.hypot(A.x - p.x, A.y - p.y) / cellPx() * ftPerCell()); };

const lighting = () => (typeof cur !== 'undefined' && cur && cur.luce && cur.luce.on && window.LUCE_CALCOLO) ? cur.luce : null;
/** What the token sees (walls, light, its darkvision). Null = no dynamic light on this scene: everything is seen. */
export function viewOf(el) {
  // on a player's table the server already sends what the party sees
  if (typeof isMaster === 'function' && !isMaster()) return typeof cur !== 'undefined' && cur && cur.vista && window.LUCE_CALCOLO ? { C: window.LUCE_CALCOLO, v: cur.vista } : null;
  const l = lighting(); if (!l) return null;
  const C = window.LUCE_CALCOLO, luce = C.pulisci(l); if (!luce) return null;
  const cs = cellPx(), sh = sheetOfToken(el), p = centerOf(el);
  const luciT = [];
  for (const o of tokens()) {
    if ((o.dataset.layer || 'tokens') !== 'tokens') continue;
    let lt = null; try { lt = o.dataset.luce ? JSON.parse(o.dataset.luce) : null; } catch {}
    if (lt && (lt.r > 0 || lt.rf > 0)) { const q = centerOf(o); luciT.push({ x: q.x, y: q.y, r: lt.r, rf: lt.rf, col: lt.col || '#ffd27a' }); }
  }
  const scuro = el.dataset.scuro != null ? +el.dataset.scuro || 0 : C.scurovisione(sh && sh.f, settings.unit);
  const v = C.vista(luce, rectOf(board), cs, [{ x: p.x, y: p.y, scuro }], luciT);
  return { C, v, luce };
}
export const seesPoint = (view, p) => !view || view.C.visibile(view.v, p.x, p.y);
/** Can this token see the point? Walls also block it. */
export function pointOk(el, p, range) {
  if (range != null && range >= 0 && distPointFt(el, p) > range) return { ok: false, why: 'range' };
  if (!seesPoint(viewOf(el), p)) return { ok: false, why: 'sight' };
  return { ok: true };
}
/** For a list of tokens: { ok, why, ft } each, seen from `from` with a range in feet (null / -1 = any). */
export function reach(from, list, range) {
  const view = from ? viewOf(from) : null, out = new Map();
  for (const el of list) {
    if (!from) { out.set(el, { ok: true, ft: null }); continue; }
    const ft = distFt(from, el);
    if (range != null && range >= 0 && ft > range) { out.set(el, { ok: false, why: 'range', ft }); continue; }
    if (!seesPoint(view, centerOf(el))) { out.set(el, { ok: false, why: 'sight', ft }); continue; }
    out.set(el, { ok: true, ft });
  }
  return out;
}
/** A wall between two points (for areas: the blast does not go through walls). */
export function blocked(a, b) {
  const l = lighting(); if (!l) return false;
  const C = window.LUCE_CALCOLO; return C.attraversa(C.pulisci(l), a.x, a.y, b.x, b.y);
}
/** Party or not, like the table's lighting decides it (players' tokens = party). */
export function isParty(el) {
  if (el.dataset.party === '1') return true;
  if (el.dataset.party === '0') return false;
  return !!el.dataset.owner;
}
