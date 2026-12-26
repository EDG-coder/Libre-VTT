// Death saving throws: a creature at 0 HP rolls at the start of its turn; damage at 0 HP is a failure (two on a critical).
// Uses the sheet's own boxes (successes ds1-3, failures df1-3). The roll can be public, hidden (whisper) or secret (GM only).
import { ctx, cfg, t, say, sayPublic, isGM, sheetByName, sheetById, tokenOfSheet, tokens, sheetOfToken, every, touched, changed } from './core.js';
import { isParty } from './los.js';
import { addCond, removeCond, condsOf } from './conds.js';

const last = new Map();
const hpOf = s => { const v = parseInt(s.f.hp, 10); return Number.isFinite(v) ? v : null; };
const count = (s, p) => [1, 2, 3].filter(i => s.f[p + i]).length;
const RE_DEATH = /·\s*(tiro salvezza contro la morte|death saving throw)/i;
export const isDeathRoll = label => RE_DEATH.test(String(label || ''));

/** Creatures that roll death saves: the party (or everyone, in the settings). */
export function applies(s) {
  if (!cfg('death')) return false;
  const el = tokenOfSheet(s); if (!el) return false;
  return cfg('deathAll') || isParty(el);
}
function syncDom(s) {
  try { const w = typeof wins !== 'undefined' && wins.get(s.id); if (w) w.querySelectorAll('[data-f]').forEach(el => { const f = el.dataset.f; if (!/^(ds|df)[123]$|^hp$/.test(f)) return; if (el.type === 'checkbox') el.checked = !!s.f[f]; else if (document.activeElement !== el) el.value = s.f[f] ?? ''; }); } catch {}
}
function setTicks(s, ds, df) {
  for (let i = 1; i <= 3; i++) { s.f['ds' + i] = i <= ds ? '1' : ''; s.f['df' + i] = i <= df ? '1' : ''; }
  touched(s); syncDom(s);
}
const out = (s, text) => (cfg('deathVis') === 'public' ? sayPublic : (a, b) => say(a, b, true))(`💀 ${s.name}`, text);
function cross(s, on) {
  const el = tokenOfSheet(s); if (!el) return;
  if (on) el.dataset.crossed = '1'; else delete el.dataset.crossed;
  if (typeof fxDaDati === 'function') { try { fxDaDati(el, { fx: el.dataset.fx, crossed: on || undefined, vals: el.dataset.vals }); } catch {} }
  if (typeof scheduleBoardSave === 'function') scheduleBoardSave();
}

/** Roll for this creature now (the start of its turn). */
export function rollDeath(s) {
  if (!isGM() || !s || hpOf(s) == null || hpOf(s) > 0 || s.f.vautoStable || s.f.vautoDead) return;
  ctx.pendingDeath = { id: s.id, t: Date.now() };
  const vis = cfg('deathVis'), prev = typeof diceMode !== 'undefined' ? { secret: diceMode.secret, cieco: diceMode.cieco } : null;
  if (prev) { diceMode.secret = vis === 'hidden'; diceMode.cieco = vis === 'secret'; }
  try { if (!rollExpr('1d20', `${s.name} · ${t('death.label')}`)) ctx.pendingDeath = null; }
  finally { if (prev) { diceMode.secret = prev.secret; diceMode.cieco = prev.cieco; } }
}
/** The roll arrived. */
export function onDeathRoll(m) {
  const p = ctx.pendingDeath; if (!p || Date.now() - p.t > 15000) return;
  ctx.pendingDeath = null;
  const s = sheetById(p.id); if (!s) return;
  const kept = (m.rolls || []).filter((_, i) => !(m.drop || []).includes(i)), nat = kept.length ? kept[0] : Math.round(m.total);
  let ds = count(s, 'ds'), df = count(s, 'df'), msg;
  if (nat === 20) { s.f.hp = '1'; setTicks(s, 0, 0); s.f.vautoStable = ''; touched(s); syncDom(s); return out(s, t('death.nat20')); }
  if (nat === 1) { df += 2; msg = t('death.nat1'); }
  else if (nat >= 10) { ds += 1; msg = t('death.ok', { n: nat }); }
  else { df += 1; msg = t('death.fail', { n: nat }); }
  finish(s, ds, df, msg);
}
function finish(s, ds, df, msg) {
  ds = Math.min(3, ds); df = Math.min(3, df);
  setTicks(s, ds, df);
  msg += ` (${t('death.ticks', { s: ds, f: df })})`;
  if (df >= 3) { s.f.vautoDead = '1'; touched(s); cross(s, true); msg += ' · ' + t('death.dead'); }
  else if (ds >= 3) { s.f.vautoStable = '1'; touched(s); msg += ' · ' + t('death.stable'); }
  out(s, msg);
}
/** Damage on a creature that is already at 0 HP: a failure (two if it was a critical). */
export function damageAtZero(s, crit) {
  if (!applies(s) || s.f.vautoDead) return;
  s.f.vautoStable = ''; touched(s);
  finish(s, count(s, 'ds'), count(s, 'df') + (crit ? 2 : 1), crit ? t('death.hitcrit') : t('death.hit'));
}
export const isDown = s => { const h = hpOf(s); return h != null && h <= 0; };

function poll() {
  if (!isGM() || !cfg('death')) return;
  for (const el of tokens()) {
    const s = sheetOfToken(el); if (!s || !applies(s)) continue;
    const h = hpOf(s); if (h == null) continue;
    const was = last.get(s.id); last.set(s.id, h);
    if (h > 0) {
      if (count(s, 'ds') || count(s, 'df') || s.f.vautoStable || s.f.vautoDead || s.f.vautoDown) {
        setTicks(s, 0, 0); s.f.vautoStable = ''; if (s.f.vautoDead) cross(s, false); s.f.vautoDead = '';
        if (s.f.vautoDown) { s.f.vautoDown = ''; if (condsOf(s).some(c => c.c === 'Svenuto')) removeCond(s, 'Svenuto'); }
        touched(s);
      }
    } else if (was != null && was > 0 && !s.f.vautoDown) {
      s.f.vautoDown = '1'; touched(s);
      addCond(s, 'Svenuto', 0);
      out(s, t('death.down'));
    }
  }
}
export function startDeath() { every(500, poll); }
