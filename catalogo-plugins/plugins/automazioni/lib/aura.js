// Auras: a bonus around a token that follows whoever carries it and applies to the creatures inside the radius
// (for example the paladin's protection aura: + Charisma modifier to saving throws).
// Stored in the carrier's sheet (vautoAura); the bonus is written in each receiver's «Modifiers» while it is inside.
import { condsOf, immuneTo } from './conds.js';
import { isParty } from './los.js';
import { ctx, cfg, t, J, saveJ, say, sheetById, sheetOfToken, tokens, tokenOfSheet, centerOf, cellPx, every, rid, isGM } from './core.js';

const PREFIX = 'vaura-';
const rings = new Map();                       // aura id -> <circle>
let layer = null;
export const aurasOf = s => (s ? J(s, 'vautoAura', []) : []).filter(a => a && a.id);
const pxPerFt = () => cellPx() / (cfg('ftPerCell') || 5);

export function addAura(s, { name, r, a, v, self, others, conds, who, pick }) {
  const list = aurasOf(s); list.push({ id: rid(), nome: name, r: Math.max(1, +r || 10), a, v: String(v), self: !!self, others: others !== false, conds: conds || [], who: who || 'all', pick: pick || [] });
  saveJ(s, 'vautoAura', list);
  say(`◌ ${s.name}`, t('aura.on', { n: name, r: Math.max(1, +r || 10) }), !cfg('publicResults'));
  tick();
}
export function removeAura(s, id) {
  saveJ(s, 'vautoAura', aurasOf(s).filter(x => x.id !== id));
  tick();
}
const valueOf = (src, v) => { const x = String(v).trim(); if (/^[+-]?\d+$/.test(x)) return +x; return typeof avanzFormula === 'function' ? Math.trunc(avanzFormula(src, x)) : 0; };
const fmt = n => (n >= 0 ? '+' : '') + n;

function ensureLayer() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  layer.setAttribute('class', 'vauto-auras'); layer.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:1';
  world.appendChild(layer);
  return layer;
}

/** Does this aura apply to this creature? Allies (same side as the carrier), enemies, everybody, or the creatures picked by hand. */
function wanted(au, carrier, el, rs) {
  const who = au.who || 'all';
  if (who === 'all') return true;
  if (who === 'pick') return (au.pick || []).includes(rs.id);
  const same = isParty(el) === isParty(carrier);
  return who === 'allies' ? same : !same;
}
/** Called often: who is inside which aura, and what that means for the sheets. */
export function tick() {
  if (!isGM()) return;
  const want = new Map();                                      // sheet id -> Map(aura id -> { nome, a, v, src })
  const alive = new Set();
  for (const src of sheets) {
    for (const au of aurasOf(src)) {
      const tok = tokenOfSheet(src);
      alive.add(au.id);
      if (!tok) { dropRing(au.id); continue; }
      const c = centerOf(tok), R = au.r * pxPerFt();
      ring(au.id, c, R);
      for (const el of tokens()) {
        const rs = sheetOfToken(el); if (!rs) continue;
        const isSelf = rs.id === src.id;
        if (isSelf ? !au.self : au.others === false) continue;
        if (!isSelf && !wanted(au, tok, el, rs)) continue;
        const p = centerOf(el);
        if (Math.hypot(p.x - c.x, p.y - c.y) > R) continue;
        if (!want.has(rs.id)) want.set(rs.id, new Map());
        want.get(rs.id).set(au.id, { nome: au.nome, a: au.a, v: fmt(valueOf(src, au.v)), src: src.name, conds: au.conds || [] });
      }
    }
  }
  for (const id of [...rings.keys()]) if (!alive.has(id)) dropRing(id);
  aliveSet = alive;
  // write only what changed
  for (const s of sheets) {
    const mods = J(s, 'avMod', []), mine = want.get(s.id) || new Map();
    let out = mods.filter(m => !String(m.id || '').startsWith(PREFIX) || (mine.has(m.id.slice(PREFIX.length)) && alive.has(m.id.slice(PREFIX.length))));
    syncConds(s, mine);
    let changed = out.length !== mods.length;
    for (const [id, w] of mine) {
      const cur = out.find(m => m.id === PREFIX + id), nota = `◌ ${w.nome} (${w.src})`;
      if (!w.a) continue;
      if (!cur) { out.push({ id: PREFIX + id, a: w.a, v: w.v, on: true, nota }); changed = true; }
      else if (cur.v !== w.v || cur.a !== w.a || cur.nota !== nota) { cur.v = w.v; cur.a = w.a; cur.nota = nota; changed = true; }
    }
    if (changed) saveJ(s, 'avMod', out);
  }
}
/** The conditions an aura imposes stay while the creature is inside, and go when it leaves. */
function syncConds(s, mine) {
  const cur = condsOf(s); let list = cur.slice(), ch = false;
  list = list.filter(c => { if (!c.aura) return true; const w = mine.get(c.aura); const keep = !!w && alive_(c.aura) && (w.conds || []).includes(c.c); if (!keep) ch = true; return keep; });
  for (const [id, w] of mine) for (const k of w.conds || []) {
    if (list.some(c => c.c === k && c.aura === id) || immuneTo(s, k)) continue;
    list.push({ c: k, aura: id }); ch = true;
  }
  if (ch) saveJ(s, 'vautoCond', list);
}
let aliveSet = new Set();
const alive_ = id => aliveSet.has(id);
function ring(id, c, R) {
  let el = rings.get(id);
  if (!el) { el = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); el.setAttribute('fill', 'rgba(255,215,90,.12)'); el.setAttribute('stroke', 'rgba(255,215,90,.9)'); el.setAttribute('stroke-dasharray', '10 6'); ensureLayer().appendChild(el); rings.set(id, el); }
  el.setAttribute('cx', c.x); el.setAttribute('cy', c.y); el.setAttribute('r', R); el.setAttribute('stroke-width', 2 / (view.s || 1));
}
function dropRing(id) { const el = rings.get(id); if (el) el.remove(); rings.delete(id); }
export function startAuras() { every(300, tick); }
/** On switching the plugin off: nothing stays stuck in the sheets. */
export function clearAuras() {
  for (const id of [...rings.keys()]) dropRing(id);
  if (layer) layer.remove(); layer = null;
  for (const s of sheets) {
    const mods = J(s, 'avMod', []), out = mods.filter(m => !String(m.id || '').startsWith(PREFIX));
    if (out.length !== mods.length) saveJ(s, 'avMod', out);
    const cs = condsOf(s); if (cs.some(c => c.aura)) saveJ(s, 'vautoCond', cs.filter(c => !c.aura));
  }
}
