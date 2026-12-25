// Turn changes (recharges, things that end by themselves) and the rests.
import { ctx, cfg, t, say, sheetById, tokenByPid, tokens, sheetOfToken, selectedTokens, every, isGM, turnState, J, saveJ, touched, changed } from './core.js';
import { expire } from './conds.js';
import { resetEco } from './actions.js';
import { rollDeath, isDown, applies } from './death.js';
import { resetDamage } from './boxes.js';

let last = null;
const stateKey = T => T ? [T.on ? 1 : 0, T.round, T.cur, T.righe && T.righe[T.cur] && T.righe[T.cur].id].join('|') : '';
export function startTurns() { last = stateKey(turnState()); every(400, tick); }

function tick() {
  if (!isGM()) return;
  const T = turnState(), k = stateKey(T);
  if (k === last) return;
  last = k;
  if (!T || !T.on || !T.righe || !T.righe.length) return;
  const row = T.righe[T.cur] || null;
  let sid = row && row.sheet || null;
  if (!sid && row && row.pid) { const el = tokenByPid(row.pid); sid = el && el.dataset.sheet || null; }
  expire(+T.round || 1, sid);
  const s = sheetById(sid);
  if (s && isDown(s) && applies(s)) rollDeath(s);
  if (s) resetEco(s);                                   // action, bonus action and reaction come back
  if (s && cfg('autoRecharge')) recharge(s);
}

// ---------- resources that come back by themselves ----------
// The tags are written by the person in the resource's name: «Breath (turn)», «Breath (recharge 5-6)».
const RE_TURN = /\((?:turno|turn|round)\)|↻/i;
const RE_ROLL = /\((?:ricarica|recharge)\s*(\d)(?:\s*[-–]\s*6)?\)/i;
const dieD6 = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + (a[0] % 6); };
const maxOf = (s, r) => Math.max(0, Math.round((window._avanzate && window._avanzate.formula ? window._avanzate.formula(s, r.max ?? r.formula) : 0) || +r.max || 0));

export function recharge(s) {
  const done = [];
  const ris = J(s, 'avRis', []);
  let c1 = false;
  for (const r of ris) {
    const name = String(r.nome || ''), max = maxOf(s, r);
    if (!max || (+r.cur || 0) >= max) continue;
    if (RE_TURN.test(name)) { r.cur = max; c1 = true; done.push(name.replace(RE_TURN, '').trim()); continue; }
    const m = RE_ROLL.exec(name);
    if (m) { const d = dieD6(); if (d >= +m[1]) { r.cur = max; c1 = true; done.push(`${name.replace(RE_ROLL, '').trim()} (${d})`); } else done.push(`${name.replace(RE_ROLL, '').trim()} ✗ (${d})`); }
  }
  if (c1) s.f.avRis = JSON.stringify(ris);
  const riq = J(s, 'avRiq', { cats: [], items: [] });
  let c2 = false;
  for (const r of riq.items || []) {
    if (r.tipo !== 'contatore') continue;
    const name = String(r.nome || ''), max = Math.round(r.formula ? (window._avanzate.formula(s, r.formula)) : +r.max || 0);
    if (!max || (+r.val || 0) >= max) continue;
    if (RE_TURN.test(name)) { r.val = max; c2 = true; done.push(name.replace(RE_TURN, '').trim()); continue; }
    const m = RE_ROLL.exec(name);
    if (m) { const d = dieD6(); if (d >= +m[1]) { r.val = max; c2 = true; done.push(`${name.replace(RE_ROLL, '').trim()} (${d})`); } else done.push(`${name.replace(RE_ROLL, '').trim()} ✗ (${d})`); }
  }
  if (c2) s.f.avRiq = JSON.stringify(riq);
  if (c1 || c2) touched(s);
  if (done.length) say(`↻ ${s.name}`, t('recharge', { list: done.join(', ') }), !cfg('publicResults'));
  return done;
}

// ---------- rests for several creatures ----------
export function sheetsInPlay(onlyTargets) {
  const sel = onlyTargets ? selectedTokens() : [];
  const els = sel.length ? sel : tokens();
  const out = [];
  for (const el of els) { const s = sheetOfToken(el); if (s && !out.includes(s)) out.push(s); }
  return out;
}
export function rest(long) {
  const list = sheetsInPlay(true);
  if (!list.length) return say(t('rest.title'), t('rest.none'), true);
  if (long && !confirm(t('rest.confirm', { n: list.length }))) return;
  for (const s of list) { if (typeof avanzRiposo === 'function') avanzRiposo(s, long); if (long) resetDamage(s); }
  say(long ? '🌙' : '☕', t(long ? 'rest.long' : 'rest.short', { n: list.length }), !cfg('publicResults'));
}
