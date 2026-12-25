// The automation menu of a spell: what the plugin does when it is cast. It is filled in by itself from the
// description (Italian or English) and can be corrected by hand; a hand-made menu is kept as it is.
import { ctx, t, esc, J, touched, abilityName } from './core.js';
import { read as readSpell, range as readRange, heal as readHeal, acBonus, durationRounds, targetsWho, castTime, damage as readDamage, maxTargets, projectiles, autoHit, isBuff, spellAttack, disNext, hasSave, imposedSave, saveAbility, concentration as readConc } from './leggi.js';
import { CONDITIONS, condLabel, MOD_TARGETS } from './conds.js';

const field = (s, k) => String(s.f[k] ?? '');
const clean = x => String(x || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim();

/** Reads the description. */
export function detect(s, k) {
  const title = field(s, k), body = field(s, k + '_d'), text = title + '\n' + body;
  const info = readSpell(text);
  const healExpr = readHeal(text), ac = acBonus(text);
  const atkAt = text.search(/spell attack|attacco (?:in mischia |a distanza )?con incantesimo/i);
  const sv = imposedSave(text), saveAt = sv ? sv.at : -1;
  const mine = readDamage(text), vtt = typeof spellDanno === 'function' ? spellDanno(s, k) : '';
  const dmg0 = mine.includes('+') ? mine : (vtt || mine);
  const n = projectiles(text);
  let type = 'none';
  if (field(s, k + '_att') || (atkAt >= 0 && (saveAt < 0 || atkAt < saveAt))) type = 'attack';
  else if (sv) type = 'save';
  else if (healExpr) type = 'heal';
  else if (ac) type = 'effect';
  else if (dmg0 && autoHit(text) && !isBuff(text)) type = 'auto';
  const r = readRange(text);
  const who0 = targetsWho(text);
  const c = {
    type, time: castTime(text),
    range: r, area: info.area, ability: (sv && sv.ability) || info.ability || (type === 'save' ? 'dex' : ''), half: type === 'save' && !!info.half,
    dmg: type === 'heal' ? healExpr : (dmg0 || ''), conds: type === 'save' || type === 'attack' ? (info.conds || []) : [], rounds: durationRounds(text) || 0,
    dis: (type === 'save' || type === 'attack') && disNext(text),
    conc: !!info.concentration, fx: ac ? { a: 'ac', v: ac } : null,
    who: type === 'heal' || type === 'effect' ? (r === 0 ? 'self' : who0 === 'enemies' ? 'enemies' : 'allies') : (who0 === 'allies' ? 'allies' : 'enemies'),
    max: (type === 'auto' || type === 'attack') && n > 1 ? n : maxTargets(text), proj: type === 'auto' || type === 'attack' ? n : 0
  };
  if (type === 'effect' && r === 0) c.who = 'self';
  if (type === 'heal' && r === 0 && !c.max) c.who = 'self';
  return c;
}
const nameKey = (s, k) => clean(field(s, k)).toLowerCase();
const store = s => J(s, 'vautoSp', {});
/** The menu in use: the hand-made one if there is, else the one read from the description. Kept by the spell's name, so it follows the spell when the list changes. */
export function cfgOf(s, k) {
  const base = detect(s, k), st = store(s)[nameKey(s, k)];
  return st && st.manual ? { ...base, ...st } : base;
}
export const isManual = (s, k) => !!(store(s)[nameKey(s, k)] || {}).manual;
export function saveCfg(s, k, c) { const m = store(s); m[nameKey(s, k)] = { ...c, manual: true }; s.f.vautoSp = JSON.stringify(m); touched(s); }
export function resetCfg(s, k) { const m = store(s); delete m[nameKey(s, k)]; s.f.vautoSp = JSON.stringify(m); touched(s); }

// ---------- the menu inside the spell window of the sheet ----------
const sel = (id, opts, cur) => `<select data-m="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
function menuHtml(c, s) {
  const ABS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const shapes = [['', '—'], ['circle', t('a.circle')], ['square', t('a.square')], ['cone', t('a.cone')], ['line', t('a.line')]];
  return `<summary>⚙ ${esc(t('menu.title'))}</summary>
  <p class="va-muted">${esc(t('menu.help'))}</p>
  <div class="vm-grid">
   <label>${esc(t('menu.type'))} ${sel('type', [['none', t('menu.t.none')], ['save', t('menu.t.save')], ['attack', t('menu.t.attack')], ['auto', t('menu.t.auto')], ['heal', t('menu.t.heal')], ['effect', t('menu.t.effect')]], c.type)}</label>
   <label>${esc(t('menu.time'))} ${sel('time', [['a', t('eco.a')], ['b', t('eco.b')], ['r', t('eco.r')]], c.time)}</label>
   <label>${esc(t('menu.range'))} <input type="number" min="0" step="5" data-m="range" value="${c.range == null ? '' : c.range}" placeholder="${esc(t('menu.range.any'))}" title="${esc(t('menu.range.tip'))}"></label>
   <label>${esc(t('menu.who'))} ${sel('who', [['enemies', t('who.enemies')], ['allies', t('who.allies')], ['any', t('who.any')], ['self', t('who.self')]], c.who)}</label>
   <label>${esc(t('menu.area'))} ${sel('shape', shapes, c.area ? c.area.shape : '')} <input type="number" min="0" step="5" data-m="asize" value="${c.area ? c.area.size : ''}" style="width:4.5em"></label>
   <label>${esc(t('menu.proj'))} <input type="number" min="0" max="20" data-m="proj" value="${c.proj || 0}" title="${esc(t('menu.proj.tip'))}"></label>
   <label>${esc(t('menu.max'))} <input type="number" min="0" data-m="max" value="${c.max || 0}" title="${esc(t('menu.max.tip'))}"></label>
   <label>${esc(t('save.ab'))} ${sel('ability', ABS.map(a => [a, abilityName(a)]), c.ability || 'dex')}</label>
   <label class="vm-chk"><input type="checkbox" data-m="half" ${c.half ? 'checked' : ''}> ${esc(t('save.half'))}</label>
   <label>${esc(t('menu.dmg'))} <input type="text" data-m="dmg" value="${esc(c.dmg)}" placeholder="8d6 fire" title="${esc(t('menu.dmg.tip'))}"></label>
   <label>${esc(t('dlg.rounds'))} <input type="number" min="0" data-m="rounds" value="${c.rounds || 0}"></label>
   <label class="vm-chk"><input type="checkbox" data-m="dis" ${c.dis ? 'checked' : ''}> ${esc(t('menu.dis'))}</label>
   <label class="vm-chk"><input type="checkbox" data-m="conc" ${c.conc ? 'checked' : ''}> 🧠 ${esc(t('spell.conc'))}</label>
   <label>${esc(t('menu.sfx'))} ${sel('fxa', [['', '—'], ...MOD_TARGETS.map(([k]) => [k, t('mod.' + k)])], c.fx ? c.fx.a : '')} <input type="text" data-m="fxv" value="${esc(c.fx ? c.fx.v : '')}" style="width:4.5em" placeholder="+5"></label>
  </div>
  <div class="vm-conds"><b>${esc(t('spell.conds'))}</b> ${CONDITIONS.map(([k]) => `<label class="vm-chk"><input type="checkbox" data-mc="${k}" ${c.conds.includes(k) ? 'checked' : ''}> ${esc(condLabel(k))}</label>`).join('')}</div>
  <div class="va-row"><button type="button" data-m-reset="1">↺ ${esc(t('menu.reset'))}</button><span class="va-muted vm-state"></span></div>`;
}
function readForm(box, c0) {
  const g = id => box.querySelector(`[data-m="${id}"]`);
  const shape = g('shape').value, asz = +g('asize').value || 0, fxa = g('fxa').value;
  return { ...c0, type: g('type').value, time: g('time').value, range: g('range').value === '' ? null : Math.max(0, +g('range').value), who: g('who').value,
    area: shape && asz ? { shape, size: asz } : null, max: Math.max(0, +g('max').value || 0), proj: Math.max(0, +g('proj').value || 0), ability: g('ability').value, half: g('half').checked, dmg: g('dmg').value.trim(),
    rounds: Math.max(0, +g('rounds').value || 0), conc: g('conc').checked, dis: g('dis').checked, fx: fxa && g('fxv').value.trim() ? { a: fxa, v: g('fxv').value.trim() } : null,
    conds: [...box.querySelectorAll('[data-mc]')].filter(x => x.checked).map(x => x.dataset.mc) };
}
/** Adds (or refreshes) the menu in `host`, for the spell `k` of the sheet `s`. `before` = an element of host to put it before. */
export function mountMenuIn(host, s, k, before) {
  let box = host.querySelector(':scope > details.vauto-menu');
  if (!box) {
    box = document.createElement('details'); box.className = 'vauto-menu'; box.dataset.noi18n = '';
    if (before && before.parentNode === host) host.insertBefore(box, before); else host.appendChild(box);
    box.addEventListener('change', e => onChange(box, e));
    box.addEventListener('input', e => { if (e.target.type === 'text' || e.target.type === 'number') onChange(box, e); });
    box.addEventListener('click', e => { if (e.target.closest('[data-m-reset]') && box._c) { resetCfg(box._c.s, box._c.k); fill(box); } });
  }
  box._c = { s, k };
  if (box.dataset.name !== nameKey(s, k)) { box.dataset.name = nameKey(s, k); fill(box); } else if (!box.firstChild) fill(box);
  return box;
}
/** Standard sheet: the spell window. */
export function mountMenu(s, k) {
  const pop = document.getElementById('spellPop'); if (!pop) return;
  const box = mountMenuIn(pop, s, k, pop.querySelector('footer'));
  fill(box);
  if (!pop._vautoBound) { pop._vautoBound = true; const body = pop.querySelector('#spellBody'); if (body) body.addEventListener('input', () => { const b = pop.querySelector(':scope > details.vauto-menu'); if (b && b._c && !isManual(b._c.s, b._c.k)) setTimeout(() => fill(b), 50); }); }
}
/** Open sheet: every spell row whose description is open gets its menu. */
export function scanOpenSheets() {
  for (const row of document.querySelectorAll('.oSp')) {
    const body = row.querySelector(':scope > .oSpBody'); if (!body || body.hidden) continue;
    const liv = row.closest('.oLiv'), win = row.closest('[data-id]');
    if (!liv || !win) continue;
    const s = sheets.find(x => x.id === win.dataset.id); if (!s) continue;
    const k = `sp${liv.dataset.liv}_${row.dataset.i}`;
    if (!String(s.f[k] || '').trim() && !String(s.f[k + '_d'] || '').trim()) continue;
    const box = mountMenuIn(body, s, k);
    if (box.dataset.sig !== String(s.f[k + '_d'] || '').length + '|' + s.f[k] && !isManual(s, k)) { box.dataset.sig = String(s.f[k + '_d'] || '').length + '|' + s.f[k]; fill(box); }
  }
}
function fill(box) {
  if (!box || !box._c) return;
  const { s, k } = box._c, c = cfgOf(s, k), manual = isManual(s, k), open = box.open;
  box.innerHTML = menuHtml(c, s); box.open = open;
  box.querySelector('.vm-state').textContent = manual ? t('menu.manual') : t('menu.auto');
}
function onChange(box, e) {
  if (!box._c || !e.target.closest('[data-m],[data-mc]')) return;
  const { s, k } = box._c;
  saveCfg(s, k, readForm(box, cfgOf(s, k)));
  box.querySelector('.vm-state').textContent = t('menu.manual');
}
export const closeMenu = () => {};
