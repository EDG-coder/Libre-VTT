// What a creature can do, read from its sheet: weapon attacks and spells (with a saving throw, with an attack roll,
// or neither). Casting uses the slot and the action / bonus action / reaction, then asks for the targets only then.
import { isParty } from './los.js';
import { mineSheet, ctx, cfg, t, say, sayPublic, isGM, sheetById, tokenOfSheet, visibleTokens, tokenName, sheetOfToken, centerOf, cellPx, pidOf, tokenByPid, J, saveJ, touched, changed, esc, abilityIn } from './core.js';
import { read as readSpell } from './leggi.js';
import { startArea } from './areas.js';
import { cfgOf } from './spellcfg.js';
import { reach, pointOk, blocked, distPointFt } from './los.js';

const RE_SAVE = /tiro salvezza|tiri salvezza|saving throw|\b(?:CD|DC)\s*\d+/i;
const RE_ATK = /attacco (?:a distanza |in mischia )?con incantesimo|(?:ranged|melee) spell attack|spell attack/i;
const RE_REACT = /\breazione\b|\breaction\b/i, RE_BONUS = /azione bonus|azione aggiuntiva|bonus action/i;
const clean = x => String(x || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim();
export const fieldOf = (s, k) => String(s.f[k] ?? '');

// ---------- the list ----------
export function weaponRows(s) {
  const out = [], linked = new Set();
  for (const f of Object.keys(s.f)) if (/_atk$/.test(f) && s.f[f] !== '') linked.add(String(s.f[f]));
  for (const f of Object.keys(s.f)) {
    const m = /^an(\d+)$/.exec(f); if (!m) continue;
    const n = m[1];
    if (![`an${n}`, `ab${n}`, `ad${n}`].some(k => fieldOf(s, k).trim())) continue;
    const bonus = fieldOf(s, 'ab' + n).trim(), isSave = /^\s*(?:CD|DC|TS)\b/i.test(bonus);
    const name = fieldOf(s, 'an' + n).trim() || t('attack');
    out.push({ kind: isSave ? 'save' : 'weapon', n, name, bonus, dmg: fieldOf(s, 'ad' + n).trim(), spellRow: linked.has(n), range: weaponRange(s, n, name + ' ' + bonus) });
  }
  return out.sort((a, b) => +a.n - +b.n);
}
/** The reach / range of a weapon row in feet: the one set by hand, else read from the name («reach 10», «range 80/320», «portata 3 m»), else 5. */
export function weaponRange(s, n, text) {
  const set = J(s, 'vautoW', {})[n];
  if (set != null && set !== '') return +set;
  const x = String(text || '');
  let m = /(?:portata|reach|gittata|range)\s*:?\s*(\d+)(?:\s*\/\s*\d+)?\s*(m\b|metri|ft|feet|piedi)?/i.exec(x) || /\b(\d+)\s*\/\s*(\d+)\b/.exec(x);
  if (m) return /^m(etri)?$/i.test(m[2] || '') ? Math.round(+m[1] / 1.5 * 5) : +m[1];
  if (/\b(arco|balestra|bow|crossbow|fionda|sling|dardo|dart|giavellotto|javelin|lancio|thrown|distanza|ranged)\b/i.test(x)) return 80;
  return 5;
}
export function setWeaponRange(s, n, v) { const w = J(s, 'vautoW', {}); if (v === '' || v == null) delete w[n]; else w[n] = +v; saveJ(s, 'vautoW', w); }
export function spellList(s) {
  const out = [];
  for (const f of Object.keys(s.f)) {
    const m = /^sp(\d)_(\d+)$/.exec(f); if (!m) continue;
    const title = fieldOf(s, f).trim(); if (!title) continue;
    out.push(spellInfo(s, f, +m[1]));
  }
  return out.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}
export function spellInfo(s, k, level) {
  if (level == null) { const m = /^sp(\d)_/.exec(k); level = m ? +m[1] : 0; }
  const c = cfgOf(s, k), linked = fieldOf(s, k + '_atk'), row = linked !== '' && [`an${linked}`, `ab${linked}`, `ad${linked}`].some(x => fieldOf(s, x).trim()) ? linked : null;
  return { key: k, level, name: clean(fieldOf(s, k)) || t('spell'), kind: c.type === 'none' ? 'other' : c.type, ability: c.ability, area: c.area, conds: c.conds, rounds: c.rounds, concentration: c.conc, half: c.half,
    row, dmg: c.dmg, time: c.time, range: c.range, who: c.who, max: c.max || 0, proj: c.proj || 0, dis: !!c.dis, fx: c.fx };
}

// ---------- action economy: action, bonus action, reaction (back at the start of the creature's turn) ----------
export const ECO = ['a', 'b', 'r'];
export const ecoOf = s => ({ a: 0, b: 0, r: 0, ...J(s, 'vautoEco', {}) });
/** The reaction is also the «Reaction» tick of the sheet: ticked = it is available. */
function mirrorSheet(s) {
  try { const w = typeof wins !== 'undefined' && wins.get(s.id); if (w) for (const f of ['reaz', 'conc']) w.querySelectorAll(`[data-f="${f}"]`).forEach(el => { el.checked = !!s.f[f]; }); } catch {}
}
export function setEco(s, k, v) {
  const e = ecoOf(s); e[k] = v ? 1 : 0; saveJ(s, 'vautoEco', e);
  if (k === 'r') { s.f.reaz = v ? '' : '1'; touched(s); mirrorSheet(s); }
}
export function resetEco(s) { saveJ(s, 'vautoEco', { a: 0, b: 0, r: 0 }); s.f.reaz = '1'; touched(s); mirrorSheet(s); }
/** The sheet and the plugin agree: whoever ticks «Reaction» in the sheet gives it back; whoever clears «Concentration» ends it. */
export function syncSheets() {
  for (const s of sheets) {
    if (!mineSheet(s)) continue;
    const e = J(s, 'vautoEco', null);
    if (e && e.r && s.f.reaz) { e.r = 0; saveJ(s, 'vautoEco', e); }
    if (s.f.vautoConc && !s.f.conc) { s.f.vautoConc = ''; touched(s); }
  }
}
export const concOf = s => (s.f.conc ? (s.f.vautoConc || '…') : '');
export function setConc(s, name) { s.f.conc = '1'; s.f.vautoConc = name || ''; touched(s); mirrorSheet(s); }
export function endConc(s) { s.f.conc = ''; s.f.vautoConc = ''; touched(s); mirrorSheet(s); }

// ---------- spell slots ----------
/** Takes one slot for a cast of this level (a higher one if that level is empty). Cantrips cost nothing. Returns what happened. */
export function consumeSlot(s, level) {
  if (!level) return { ok: true, level: 0, none: true };
  const pts = J(s, 'avPunti', {});
  if (pts.on && typeof avanzUsaCasella === 'function') { avanzUsaCasella(s, level); return { ok: true, level, points: true }; }
  for (let L = level; L <= 9; L++) {
    const tot = parseInt(s.f['sl' + L + 't'], 10) || 0, used = parseInt(s.f['sl' + L + 'u'], 10) || 0;
    if (!tot || used >= tot) continue;
    s.f['sl' + L + 'u'] = String(used + 1); touched(s); refreshSheet(s);
    return { ok: true, level: L, left: tot - used - 1, upcast: L !== level };
  }
  return { ok: false, level };
}
function refreshSheet(s) {
  try { const w = typeof wins !== 'undefined' && wins.get(s.id); if (w) for (const L of [1, 2, 3, 4, 5, 6, 7, 8, 9]) { const el = w.querySelector(`[data-f="sl${L}u"]`); if (el && document.activeElement !== el) el.value = s.f['sl' + L + 'u'] ?? ''; } } catch {}
}

/** Everything a cast costs: slot, action and, with concentration, the previous concentration ends. `extra` = { time, note } from the metamagic. */
export function payCast(s, sp, extra = {}) {
  const slot = consumeSlot(s, sp.level);
  const time = extra.time || sp.time, e = ecoOf(s), was = !!e[time];
  setEco(s, time, true);
  const words = { a: t('eco.a'), b: t('eco.b'), r: t('eco.r') };
  let line = `${t('cast.uses')}: ${words[time]}`;
  if (slot.none) line += ` · ${t('cast.cantrip')}`;
  else if (slot.ok) line += ` · ${t('cast.slot', { l: slot.level })}` + (slot.left != null ? ` (${t('cast.left', { n: slot.left })})` : '') + (slot.upcast ? ` ↑` : '');
  else line += ` · ⚠ ${t('cast.noslot', { l: slot.level })}`;
  if (was) line += ` · ⚠ ${t('cast.already', { w: words[time] })}`;
  if (sp.concentration) {
    if (s.f.conc && s.f.vautoConc && s.f.vautoConc !== sp.name) line += ` · 🧠 ${t('conc.ends', { n: s.f.vautoConc })}`;
    setConc(s, sp.name); line += ` · 🧠 ${t('conc.on')}`;
  }
  if (extra.note) line += ' · ' + extra.note;
  say(`✨ ${s.name} · ${sp.name}`, line, !cfg('publicResults'));
  return slot;
}

// ---------- choosing the targets, only when the action starts ----------
let pickerEl = null;
export function closePicker() { if (pickerEl) { pickerEl.remove(); pickerEl = null; } document.querySelectorAll('.vauto-hover').forEach(e => e.classList.remove('vauto-hover')); }
const feet = (a, b) => { const A = centerOf(a), B = centerOf(b); return Math.round(Math.hypot(A.x - B.x, A.y - B.y) / cellPx() * (cfg('ftPerCell') || 5)); };

/**
 * `who` = the acting sheet, `opts` = { title, multi, max, area, range, who }. Calls `done(tokenElements)` (empty list = no target).
 * With an area the person draws it on the map (only where the creature can see and reach); otherwise a list of the
 * tokens that can be reached: in range, seen through walls, light and darkvision. The others are shown, greyed out, with the reason.
 */
export function chooseTargets(who, opts, done) {
  closePicker();
  const me = tokenOfSheet(who), range = opts.range == null || opts.range < 0 ? null : opts.range;
  if (opts.area && opts.area.shape) {
    const self = range === 0 && me, fixed = me && (opts.area.shape === 'cone' || opts.area.shape === 'line' || self) ? centerOf(me) : null;
    say(t('area.title'), t('area.ask', { s: opts.title }), true);
    ctx.vtt.ui.notify(t('area.ask', { s: opts.title }) + (range != null && range > 0 ? ' ' + t('area.range', { n: range }) : ''));
    const check = me && !fixed ? p => pointOk(me, p, range) : null;
    return startArea(opts.area.shape, opts.area.size, (els, origin) => done(els.filter(e => (e.dataset.layer || 'tokens') === 'tokens' && !(me && e === me && fixed && !self)).filter(e => !origin || !blocked(origin, centerOf(e)))), { fixed, check, notify: r => ctx.vtt.ui.notify(t(r === 'range' ? 'area.far' : 'area.hidden')) });
  }
  const all = visibleTokens().filter(e => e !== me || opts.who === 'allies' || opts.who === 'any');   // the caster can be the target of a heal or a buff
  const st = reach(me, all, range);
  const list = all.sort((a, b) => (st.get(b).ok - st.get(a).ok) || (me ? (st.get(a).ft ?? 0) - (st.get(b).ft ?? 0) : 0));
  const max = opts.max || (opts.multi ? 99 : 1);
  const box = pickerEl = document.createElement('div');
  box.className = 'vauto-pick'; box.dataset.noi18n = '';
  const whyText = r => r.why === 'range' ? t('pick.far') : t('pick.hidden');
  const side = e => me ? (isParty(e) === isParty(me) ? '🤝' : '⚔') : '';
  box.innerHTML = `<div class="va-head"><b>🎯 ${esc(opts.title)}</b><span class="va-sp"></span><button type="button" data-p="cancel">✕</button></div>
    <p class="va-muted">${esc(t('pick.help', { s: who.name }))}${range != null ? ' ' + esc(t('pick.range', { n: range })) : ''}${max > 1 && max < 99 ? ' ' + esc(t('pick.max', { n: max })) : ''}</p>
    <div class="vp-list">${list.length ? list.map(e => { const r = st.get(e); return `<label data-pid="${esc(pidOf(e))}" class="${r.ok ? '' : 'vp-off'}"><input type="checkbox" ${r.ok ? '' : 'disabled'}> <b>${esc(tokenName(e))}</b> <small title="${esc(t('pick.side'))}">${side(e)}</small>${sheetOfToken(e) ? '' : ' <i title="' + esc(t('no.sheet.tip')) + '">⚠</i>'}<span class="va-muted">${r.ok ? (r.ft != null ? r.ft + ' ft' : '') : '🚫 ' + esc(whyText(r)) + (r.ft != null ? ' · ' + r.ft + ' ft' : '')}</span></label>`; }).join('') : `<span class="va-muted">${esc(t('pick.none'))}</span>`}</div>
    <div class="va-row"><button type="button" data-p="sel">${esc(t('targets.sel'))}</button><span class="va-sp"></span><button type="button" data-p="none">${esc(t('pick.notarget'))}</button><button type="button" class="va-go" data-p="ok">${esc(t('pick.go'))}</button></div>`;
  document.body.appendChild(box);
  const checked = () => [...box.querySelectorAll('label[data-pid]')].filter(l => l.querySelector('input').checked).map(l => tokenByPid(l.dataset.pid)).filter(Boolean);
  const finish = els => { closePicker(); done(els); };
  box.addEventListener('mouseover', e => { const l = e.target.closest('label[data-pid]'); document.querySelectorAll('.vauto-hover').forEach(x => x.classList.remove('vauto-hover')); const el = l && tokenByPid(l.dataset.pid); if (el) el.classList.add('vauto-hover'); });
  box.addEventListener('change', e => {
    const c = e.target; if (!c.matches || !c.matches('input[type=checkbox]')) return;
    const on = [...box.querySelectorAll('label[data-pid] input')].filter(x => x.checked);
    if (c.checked && on.length > max) { if (max === 1) on.forEach(x => { if (x !== c) x.checked = false; }); else c.checked = false; }
  });
  box.addEventListener('dblclick', e => { const l = e.target.closest('label[data-pid]'); if (l && max === 1 && !l.classList.contains('vp-off')) { const el = tokenByPid(l.dataset.pid); if (el) finish([el]); } });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'cancel') return closePicker();
    if (b.dataset.p === 'none') return finish([]);
    if (b.dataset.p === 'sel') { const sel = (typeof selection !== 'undefined' ? selection : []).filter(e2 => e2 && e2.classList && e2.classList.contains('photo') && !e2._shape && e2 !== me && (!st.get(e2) || st.get(e2).ok)); return sel.length ? finish(sel.slice(0, max)) : undefined; }
    if (b.dataset.p === 'ok') { const els = checked(); if (els.length) finish(els); }
  });
  changed();
}
