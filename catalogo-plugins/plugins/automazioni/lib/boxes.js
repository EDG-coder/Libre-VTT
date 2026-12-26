// The three fillable boxes of a token (green · red · blue) show, for creatures with a sheet:
// green = maximum HP, red = total damage taken, blue = current HP.
import { ctx, cfg, every, isGM, tokens, sheetOfToken, J } from './core.js';

const last = new Map();      // sheet id → HP seen the last time (to count the damage)
const hpNow = s => (parseInt(s.f.hp, 10) || 0) + (parseInt(s.f.hpt, 10) || 0);
export const damageOf = s => parseInt(s.f.vautoDmg, 10) || 0;
export const resetDamage = s => { s.f.vautoDmg = '0'; if (typeof schedaCambiata === 'function') schedaCambiata(s); };

function track(s) {
  if (s.f.hp === '' || s.f.hp == null) return;
  const now = hpNow(s), was = last.get(s.id);
  last.set(s.id, now);
  if (was != null && now < was) { s.f.vautoDmg = String(damageOf(s) + (was - now)); if (typeof schedaCambiata === 'function') schedaCambiata(s); }
}
let saveTimer = 0;
function paint() {
  if (!isGM()) return;
  let changedAny = false;
  const seen = new Set();
  for (const s of (typeof sheets !== 'undefined' ? sheets : [])) track(s);
  for (const el of tokens()) {
    const s = sheetOfToken(el); if (!s || seen.has(s.id) && false) continue;
    if (!cfg('boxes') || s.f.hp === '' || s.f.hp == null && s.f.hpmax == null) continue;
    const v = [parseInt(s.f.hpmax, 10), damageOf(s), parseInt(s.f.hp, 10)].map(x => Number.isFinite(x) ? x : '').join('|');
    if (el.dataset.vals !== v) { el.dataset.vals = v; changedAny = true; }
  }
  if (changedAny) {
    if (typeof hudDisegna === 'function') { try { hudDisegna(); } catch {} }
    clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (typeof scheduleBoardSave === 'function') scheduleBoardSave(); }, 400);
  }
}
export function startBoxes() { for (const s of (typeof sheets !== 'undefined' ? sheets : [])) last.set(s.id, hpNow(s)); every(500, paint); ctx.cleanups.push(() => { clearTimeout(saveTimer); last.clear(); }); }
