// The panel: targets, areas, rests, the cards of attacks / saves / damage, the settings.
import { abilityName as abilName, ctx, cfg, setCfg, t, lang, esc, onChange, changed, sheetById, selectedTokens, tokenByPid, tokenName, sheetOfToken, tokens, isGM, mineSheet, J, rid, say, pidOf } from './core.js';
import { cards, targetEntry, startSaves, judgeAll, rollAttackDamage, rollCardDamage, rollSave, flipSave, applyTo, applyCard, applyConds, defaultMode, reloadTargets, removeCard, useAsAttack, runWeapon } from './combat.js';
import { weaponRows, spellList, ecoOf, setEco, setWeaponRange, concOf, endConc } from './actions.js';
import { damageOf, resetDamage } from './boxes.js';
import { colorOf } from './links.js';
import { CONDITIONS, condLabel, condIcon, condsOf, addCond, removeCond, addEffect, removeEffect, fxOf, MOD_TARGETS } from './conds.js';
import { startArea, cancelArea, picking } from './areas.js';
import { rest } from './turns.js';
import { aurasOf, addAura, removeAura } from './aura.js';

let box = null, body = null, dirty = false, area = { shape: 'circle', size: 20 }, lastD20 = null;
const POS_KEY = 'pos';
export const setLastRoll = m => { lastD20 = m; };

export function build() {
  box = document.createElement('div');
  box.id = 'vautoPanel'; box.hidden = true; box.dataset.noi18n = '';
  box.innerHTML = `<div class="va-head"><b>⚔ ${esc(t('panel.title'))}</b><span class="va-sp"></span><button type="button" data-a="settings" title="${esc(t('settings'))}">⚙</button><button type="button" data-a="close" title="${esc(t('close'))}">✕</button></div><div class="va-body"></div>`;
  document.body.appendChild(box);
  body = box.querySelector('.va-body');
  const p = ctx.vtt.storage.get(POS_KEY);
  if (p) { box.style.left = p.x + 'px'; box.style.top = p.y + 'px'; box.style.right = 'auto'; }
  drag(box.querySelector('.va-head'));
  box.addEventListener('click', onClick);
  box.addEventListener('change', onInput);
  box.addEventListener('input', onInput);
  box.addEventListener('focusout', () => setTimeout(() => { if (dirty && !box.contains(document.activeElement)) render(); }, 0));
  onChange(render);
  render();
}
export function destroy() { if (box) box.remove(); box = null; }
export const toggle = on => { if (!box) return; box.hidden = on === undefined ? !box.hidden : !on; if (!box.hidden) render(); };
export const isOpen = () => box && !box.hidden;

function drag(h) {
  h.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = ev => { box.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px'; box.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px'; box.style.right = 'auto'; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); ctx.vtt.storage.set(POS_KEY, { x: parseInt(box.style.left), y: parseInt(box.style.top) }); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
}

// ---------- drawing ----------
const resWord = r => ({ hit: t('res.hit'), miss: t('res.miss'), crit: t('res.crit'), fumble: t('res.fumble') }[r] || '—');
const modeWord = m => ({ full: t('m.full'), half: t('m.half'), double: t('m.double'), none: t('m.none') }[m]);
const dmgText = d => d ? d.parts.map(p => `${p.n}${p.tipo ? ' ' + p.tipo : ''}`).join(' + ') + (d.parts.length > 1 ? ` = ${d.total}` : '') : '';

let actor = null, lastSel = null;
const creatures = () => { const out = []; for (const el of tokens()) { const sh = sheetOfToken(el); if (sh && mineSheet(sh) && !out.includes(sh) && (el.dataset.layer || 'tokens') === 'tokens') out.push(sh); } return out; };
const actorSheet = () => { const list = creatures(); return list.find(x => x.id === actor) || list[0] || null; };
/** Follows the selection on the map: select a token and its actions appear. */
export function follow() {
  if (!box || box.hidden) return;
  const sel = selectedTokens().map(sheetOfToken).filter(Boolean);
  const id = sel[0] && sel[0].id || null;
  if (id && id !== lastSel) { lastSel = id; actor = id; render(); }
  if (!id) lastSel = null;
}
const sgn = n => (n >= 0 ? '+' : '') + n;
function actionsBar() {
  const list = creatures(), s = actorSheet();
  if (!s) return `<section class="va-sec"><b>⚔ ${esc(t('actions'))}</b> <span class="va-muted">${esc(t('actions.none'))}</span></section>`;
  const eco = ecoOf(s), words = { a: t('eco.a'), b: t('eco.b'), r: t('eco.r') };
  const w = weaponRows(s).filter(r => !r.spellRow), sp = spellList(s);
  const cd = typeof cdIncantesimi === 'function' ? cdIncantesimi(s) : null, atk = typeof atkIncantesimi === 'function' ? atkIncantesimi(s) : null;
  const wRows = w.map(r => `<div class="va-wrow"><button type="button" class="va-actb" data-a="act-w" data-n="${r.n}" title="${esc(t('act.go'))}">▶ <b>${esc(r.name)}</b> <small>${r.kind === 'save' ? '🛡 ' + esc(r.bonus) : '⚔ ' + esc(r.bonus || '—')}${r.dmg ? ' · 💥 ' + esc(r.dmg) : ''}</small></button><label class="va-rng" title="${esc(t('weapon.range.tip'))}">📏 <input type="number" min="0" step="5" data-i="wrange" data-n="${r.n}" value="${r.range}"> ft</label></div>`).join('');
  const levels = [...new Set(sp.map(x => x.level))];
  const sRows = levels.map(L => {
    const tot = parseInt(s.f['sl' + L + 't'], 10) || 0, used = parseInt(s.f['sl' + L + 'u'], 10) || 0;
    return `<div class="va-lvl">${L ? esc(t('lvl', { n: L })) : esc(t('lvl.0'))}${L && tot ? ` <span class="va-muted">${esc(t('slots', { n: Math.max(0, tot - used), m: tot }))}</span>` : ''}</div>` +
      sp.filter(x => x.level === L).map(x => {
        const badge = x.kind === 'save' ? `🛡 ${esc(abilName(x.ability || 'dex'))}${cd != null ? ' ' + esc(t('cd')) + ' ' + cd : ''}` : x.kind === 'attack' ? `⚔ ${atk != null ? sgn(atk) : ''}` : '✨';
        const extra = (x.area ? ' 📐' + x.area.size + 'ft' : '') + (x.time === 'r' ? ' ↩' : x.time === 'b' ? ' ➕' : '') + (x.concentration ? ' 🧠' : '') + (x.dmg ? ' · 💥 ' + esc(x.dmg) : '');
        return `<button type="button" class="va-actb va-sp-${x.kind}" data-a="act-s" data-k="${esc(x.key)}" title="${esc(t('act.go'))}">▶ <b>${esc(x.name)}</b> <small>${badge}${extra}</small></button>`;
      }).join('');
  }).join('');
  return `<section class="va-sec va-actions"><div class="va-row"><b style="color:${colorOf(s.name)}">⚔ ${esc(t('actions'))}</b>
      <select data-i="actor">${list.map(x => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <span class="va-sp"></span>${['a', 'b', 'r'].map(k => `<button type="button" class="va-eco ${eco[k] ? 'va-used' : ''}" data-a="eco" data-k="${k}" title="${esc(t('eco.tip'))}">${eco[k] ? '○' : '●'} ${esc(words[k])}</button>`).join('')}</div>
    <div class="va-row ${concOf(s) ? 'va-conc' : 'va-muted'}">🧠 ${esc(t('conc.label'))}: <b>${concOf(s) ? esc(concOf(s)) : esc(t('conc.none'))}</b>${concOf(s) ? `<button type="button" data-a="conc-end" title="${esc(t('conc.end'))}">✕ ${esc(t('conc.end'))}</button>` : ''}</div>
    <div class="va-row va-muted">${esc(t('dmg.taken'))}: <b>${damageOf(s)}</b> · ${esc(t('hp.max'))}: <b>${esc(s.f.hpmax ?? '')}</b> · ${esc(t('hp.cur'))}: <b>${esc(s.f.hp ?? '')}</b> <button type="button" data-a="dmg-reset" title="${esc(t('dmg.reset'))}">↺</button></div>
    <div class="va-actlist">${wRows || ''}${sRows || ''}${!wRows && !sRows ? `<span class="va-muted">${esc(t('actions.empty'))}</span>` : ''}</div></section>`;
}
function toolsBar() {
  const shapes = [['circle', '◯', t('a.circle')], ['square', '▢', t('a.square')], ['cone', '◣', t('a.cone')], ['line', '▬', t('a.line')]];
  return `<section class="va-sec"><div class="va-row"><b>📐 ${esc(t('areas'))}</b>
    ${shapes.map(([k, ic, tip]) => `<button type="button" class="${area.shape === k ? 'va-on' : ''}" data-a="shape" data-k="${k}" title="${esc(tip)}">${ic}</button>`).join('')}
    <input type="number" min="1" step="5" value="${area.size}" data-i="area-size" title="${esc(t('a.size'))}"> <span class="va-muted">${esc(ctx.cfg.ftPerCell === 5 ? 'ft' : '')}</span>
    <button type="button" data-a="area-go" class="${picking() ? 'va-on' : ''}">${picking() ? esc(t('a.cancel')) : esc(t('a.pick'))}</button></div>
    <div class="va-row"><b>🛏 ${esc(t('rests'))}</b> <button type="button" data-a="rest-short">☕ ${esc(t('rest.short.btn'))}</button><button type="button" data-a="rest-long">🌙 ${esc(t('rest.long.btn'))}</button>
    <span class="va-sp"></span><button type="button" data-a="cond" title="${esc(t('cond.btn.tip'))}">🩹 ${esc(t('cond.btn'))}</button><button type="button" data-a="aura" title="${esc(t('aura.btn.tip'))}">◌ ${esc(t('aura.btn'))}</button><button type="button" data-a="fx" title="${esc(t('fx.btn.tip'))}">✨ ${esc(t('fx.btn'))}</button></div></section>`;
}
function targetRows(c, extra) {
  if (!c.targets.length) return `<div class="va-muted">${esc(t('card.notargets'))} <button type="button" data-a="reload" data-c="${c.id}">🎯 ${esc(t('card.reload'))}</button></div>`;
  return `<table class="va-tt">` + c.targets.map(e => {
    const s = sheetById(e.sheetId);
    const mode = defaultMode(c, e);
    const left = c.type === 'attack'
      ? `<span class="va-res va-${e.result || 'none'}">${esc(resWord(e.result))}</span> <span class="va-muted">${e.ac != null ? esc(t('ac')) + ' ' + e.ac : ''}${e.autoCrit ? ' ⚡' : ''}</span>`
      : c.type === 'save'
        ? (e.save ? `<button type="button" class="va-res va-${e.save.ok ? 'hit' : 'miss'}" data-a="flip" data-c="${c.id}" data-p="${e.pid}" title="${esc(t('flip.tip'))}">${e.save.ok ? esc(t('save.ok')) : esc(t('save.fail'))}${e.save.total != null ? ' ' + e.save.total : ''}${e.save.auto ? ' ⚡' : ''}</button>`
          : `<button type="button" data-a="roll-save" data-c="${c.id}" data-p="${e.pid}" ${e.rolling || !s ? 'disabled' : ''}>🎲 ${esc(t('save.roll'))}</button>`)
        : '';
    const hp = s ? `<span class="va-muted">❤ ${esc(s.f.hp ?? '')}${s.f.hpmax ? '/' + esc(s.f.hpmax) : ''}</span>` : '';
    const can = c.dmg && s;
    const act = e.applied ? `<span class="va-done">✓ ${esc(modeWord(e.applied))}</span>`
      : can ? `<button type="button" data-a="apply-one" data-c="${c.id}" data-p="${e.pid}" data-m="${mode || 'full'}" ${mode === null ? 'disabled' : ''}>${esc(t('apply'))} ${mode ? '(' + esc(modeWord(mode)) + ')' : ''}</button><button type="button" data-a="apply-one" data-c="${c.id}" data-p="${e.pid}" data-m="half" title="${esc(t('m.half'))}">½</button><button type="button" data-a="apply-one" data-c="${c.id}" data-p="${e.pid}" data-m="double" title="${esc(t('m.double'))}">×2</button>` : '';
    return `<tr><td class="va-n">${esc(e.name)}${s ? '' : ' <i title="' + esc(t('no.sheet.tip')) + '">⚠</i>'}</td><td>${left}</td><td>${hp}</td><td class="va-act">${act}</td></tr>`;
  }).join('') + `</table>`;
}
function cardHtml(c) {
  const age = c.type === 'attack' ? '⚔' : c.type === 'save' ? '🛡' : '💥';
  let head = `<div class="va-ch"><b>${age} ${esc(c.src.name)}</b> · ${esc(c.title)}`;
  if (c.type === 'attack') head += ` <span class="va-roll">${c.atk.total}${c.atk.nat != null ? ' <small>(d20: ' + c.atk.nat + ')</small>' : ''}</span>`;
  if (c.type === 'save') head += ` <span class="va-roll">${esc(t('cd'))} ${c.save.cd}</span>`;
  head += `<span class="va-sp"></span><button type="button" data-a="del" data-c="${c.id}" title="${esc(t('card.del'))}">✕</button></div>`;
  let mid = '';
  if (c.note && (c.note.adv.length || c.note.dis.length)) mid += `<div class="va-muted">⚖ ${c.note.adv.length ? esc(t('adv')) + ': ' + esc(c.note.adv.join(', ')) : ''} ${c.note.dis.length ? esc(t('dis')) + ': ' + esc(c.note.dis.join(', ')) : ''}</div>`;
  if (c.type === 'save') {
    mid += `<div class="va-row"><label>${esc(t('save.ab'))} <select data-i="save-ab" data-c="${c.id}">${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => `<option value="${k}" ${c.save.ab === k ? 'selected' : ''}>${esc(abilName(k))}</option>`).join('')}</select></label>
      <label><input type="checkbox" data-i="save-half" data-c="${c.id}" ${c.save.half ? 'checked' : ''}> ${esc(t('save.half'))}</label></div>
      <div class="va-row"><label>${esc(t('damage'))} <input type="text" class="va-expr" data-i="save-expr" data-c="${c.id}" value="${esc(c.save.expr)}" placeholder="8d6 fuoco"></label><button type="button" data-a="roll-dmg" data-c="${c.id}" ${c.save.expr ? '' : 'disabled'}>🎲 ${esc(t('damage'))}</button></div>`;
  }
  if (c.type === 'save' && c.spell) {
    const sp = c.spell, a = sp.area;
    const shapeName = { circle: t('a.circle'), square: t('a.square'), cone: t('a.cone'), line: t('a.line') };
    mid += `<div class="va-row"><button type="button" data-a="card-area" data-c="${c.id}">📐 ${esc(t('card.area'))}${a ? ' · ' + esc((shapeName[a.shape] || '').split(' ')[0]) + ' ' + a.size + ' ft' : ''}</button>${sp.concentration ? `<span class="va-muted">🧠 ${esc(t('spell.conc'))}</span>` : ''}</div>`;
    mid += `<div class="va-row"><b>${esc(t('spell.conds'))}</b>${sp.conds.concat(sp.pick.filter(k => !sp.conds.includes(k))).map(k => `<label class="va-chk"><input type="checkbox" data-i="spell-cond" data-c="${c.id}" data-k="${k}" ${sp.pick.includes(k) ? 'checked' : ''}> ${condIcon(k)} ${esc(condLabel(k))}</label>`).join('')}
      <select data-i="spell-add" data-c="${c.id}"><option value="">＋</option>${CONDITIONS.filter(x => !sp.conds.includes(x[0]) && !sp.pick.includes(x[0])).map(x => `<option value="${x[0]}">${esc(condLabel(x[0]))}</option>`).join('')}</select>
      <label class="va-chk">${esc(t('dlg.rounds.short'))} <input type="number" min="0" data-i="spell-rounds" data-c="${c.id}" value="${sp.rounds || 0}"></label></div>`;
  }
  if (c.dmg) mid += `<div class="va-dmg">💥 ${esc(dmgText(c.dmg))}</div>`;
  else if (c.type === 'attack') mid += `<div class="va-row">${c.atk.rif ? `<button type="button" data-a="roll-atk-dmg" data-c="${c.id}">🗡 ${esc(t('damage.roll'))}</button>` : `<span class="va-muted">${esc(t('damage.waiting'))}</span>`}</div>`;
  const foot = [];
  foot.push(`<button type="button" data-a="reload" data-c="${c.id}" title="${esc(t('card.reload.tip'))}">🎯 ${esc(t('card.reload'))}</button>`);
  if (c.type === 'attack' && c.targets.length && !c.targets.some(e => e.result)) foot.push(`<button type="button" data-a="judge" data-c="${c.id}">${esc(t('card.judge'))}</button>`);
  if (c.type === 'save' && c.targets.some(e => !e.save && sheetById(e.sheetId))) foot.push(`<button type="button" data-a="roll-all" data-c="${c.id}">🎲 ${esc(t('save.rollall'))}</button>`);
  if ((c.dmg && c.targets.some(e => !e.applied)) || (c.type === 'save' && c.spell && c.spell.pick.length && c.targets.some(e => !e.condsDone && e.save && !e.save.ok))) foot.push(`<button type="button" class="va-go" data-a="apply-all" data-c="${c.id}">💥 ${esc(t('apply.all'))}</button>`);
  return `<article class="va-card va-${c.type}" data-c="${c.id}" style="border-left:4px solid ${colorOf(c.src.name)}">${head}${c.targets.length ? `<div class="va-who"><span style="color:${colorOf(c.src.name)}">●</span> ${esc(c.src.name)} ➜ ${c.targets.map(e => esc(e.name)).join(', ')}</div>` : ''}${mid}${targetRows(c)}<div class="va-row va-foot">${foot.join('')}</div></article>`;
}

function settingsHtml() {
  const row = (k, key) => `<label class="va-set"><input type="checkbox" data-i="cfg" data-k="${k}" ${cfg(k) ? 'checked' : ''}> ${esc(t('set.' + k))}</label>`;
  return `<section class="va-sec va-settings"><b>⚙ ${esc(t('settings'))}</b>${['autoCompare', 'autoDamage', 'autoApply', 'autoSave', 'boxes', 'links', 'anim', 'death', 'deathAll', 'hideAC', 'publicResults', 'condEffects', 'proneAdv', 'autoRecharge', 'autoExpire'].map(k => row(k)).join('')}
    <label class="va-set">${esc(t('set.deathVis'))} <select data-i="cfg-sel" data-k="deathVis">${['public', 'hidden', 'secret'].map(v => `<option value="${v}" ${cfg('deathVis') === v ? 'selected' : ''}>${esc(t('vis.' + v))}</option>`).join('')}</select></label>
    <label class="va-set">${esc(t('set.ftPerCell'))} <input type="number" min="1" step="0.5" value="${cfg('ftPerCell')}" data-i="cfg-num" data-k="ftPerCell"></label></section>`;
}
let showSettings = false;
export function render() {
  if (!box || box.hidden) return;
  if (box.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { dirty = true; return; }
  dirty = false;
  if (!isGM()) { body.innerHTML = actionsBar() + `<p class="va-muted">${esc(t('player.note'))}</p>`; return; }
  const last = lastD20 ? `<button type="button" data-a="use-last" title="${esc(t('use.last.tip'))}">${esc(t('use.last'))}</button>` : '';
  body.innerHTML = actionsBar() + toolsBar() + (showSettings ? settingsHtml() : '') +
    `<div class="va-list">${cards().length ? cards().map(cardHtml).join('') : `<p class="va-muted">${esc(t('empty'))}</p>`}</div><div class="va-row">${last}</div>`;
}

// ---------- clicks ----------
const card = id => cards().find(c => c.id === id);
function onClick(e) {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, c = card(b.dataset.c), en = c && c.targets.find(x => x.pid === b.dataset.p);
  switch (a) {
    case 'close': return toggle(false);
    case 'settings': showSettings = !showSettings; return render();
    case 'act-w': { const sh = actorSheet(), row = sh && weaponRows(sh).find(r => r.n === b.dataset.n); return row && runWeapon(sh, row); }
    case 'act-s': { const sh = actorSheet(); return sh && typeof window.stdFire === 'function' && window.stdFire(sh, b.dataset.k); }
    case 'eco': { const sh = actorSheet(); if (sh) { setEco(sh, b.dataset.k, !ecoOf(sh)[b.dataset.k]); render(); } return; }
    case 'conc-end': { const sh = actorSheet(); if (sh) { endConc(sh); render(); } return; }
    case 'dmg-reset': { const sh = actorSheet(); if (sh) { resetDamage(sh); render(); } return; }
    case 'shape': area.shape = b.dataset.k; return render();
    case 'area-go': return picking() ? cancelArea() : startArea(area.shape, area.size, els => say(t('area.title'), els.length ? els.map(e => tokenName(e)).join(', ') : t('area.found', { n: 0 }), true));
    case 'rest-short': return rest(false);
    case 'rest-long': return rest(true);
    case 'cond': return conditionDialog();
    case 'fx': return effectDialog();
    case 'aura': return auraDialog();
    case 'del': return removeCard(c.id);
    case 'reload': return reloadTargets(c);
    case 'judge': return judgeAll(c);
    case 'roll-atk-dmg': return rollAttackDamage(c);
    case 'roll-dmg': return rollCardDamage(c);
    case 'roll-save': return rollSave(c, en);
    case 'roll-all': c.targets.forEach(x => { if (!x.save && !x.rolling && sheetById(x.sheetId)) rollSave(c, x); }); return;
    case 'flip': return flipSave(c, en);
    case 'apply-one': return applyTo(c, en, b.dataset.m);
    case 'apply-all': return applyCard(c);
    case 'card-area': { const a = c.spell && c.spell.area || area; return startArea(a.shape, a.size, els => { c.targets = els.map(e => ({ pid: pidOf(e), name: tokenName(e), sheetId: e.dataset.sheet || null })).map(tg => targetEntry(tg)); if (c.type === 'attack' && c.atk.total != null && cfg('autoCompare')) judgeAll(c); else if (c.type === 'save') startSaves(c); changed(); }); }
    case 'use-last': return lastD20 && useAsAttack(lastD20);
  }
}
function onInput(e) {
  const el = e.target, i = el.dataset.i; if (!i) return;
  const c = card(el.dataset.c);
  if (i === 'wrange') { const sh = actorSheet(); if (sh) setWeaponRange(sh, el.dataset.n, el.value); return; }
  if (i === 'actor') { actor = el.value; el.blur(); return render(); }
  if (i === 'area-size') area.size = Math.max(1, +el.value || 20);
  else if (i === 'save-expr') c.save.expr = el.value;
  else if (i === 'save-ab' && e.type === 'change') { c.save.ab = el.value; c.targets.forEach(x => { x.save = null; }); changed(); }
  else if (i === 'save-half' && e.type === 'change') { c.save.half = el.checked; changed(); }
  else if (i === 'spell-cond' && e.type === 'change') { const k = el.dataset.k, pk = c.spell.pick; if (el.checked) { if (!pk.includes(k)) pk.push(k); } else c.spell.pick = pk.filter(x => x !== k); changed(); }
  else if (i === 'spell-add' && e.type === 'change' && el.value) { c.spell.pick.push(el.value); changed(); }
  else if (i === 'spell-rounds') c.spell.rounds = Math.max(0, +el.value || 0);
  else if (i === 'cfg' && e.type === 'change') setCfg(el.dataset.k, el.checked);
  else if (i === 'cfg-sel' && e.type === 'change') setCfg(el.dataset.k, el.value);
  else if (i === 'cfg-num' && e.type === 'change') setCfg(el.dataset.k, Math.max(1, +el.value || 5));
  else if (i === 'save-expr') { /* typing: no redraw */ }
  if (i === 'save-expr') { const b = box.querySelector(`[data-a="roll-dmg"][data-c="${c.id}"]`); if (b) b.disabled = !el.value.trim(); }
}

// ---------- dialogs: conditions and effects, for the selected (or targeted) tokens ----------
function groupSheets() {
  const els = selectedTokens().length ? selectedTokens() : [...ctx.targets].map(tokenByPid).filter(Boolean);
  const out = []; for (const el of els) { const s = sheetOfToken(el); if (s && !out.includes(s)) out.push(s); }
  return out;
}
export function conditionDialog(group) {
  const list = group || groupSheets();
  if (!list.length) return alert(t('dlg.nosel'));
  const d = document.createElement('dialog'); d.className = 'compDlg temaScheda vautoDlg'; d.dataset.noi18n = '';
  const has = k => list.length === 1 && condsOf(list[0]).some(c => c.c === k);
  d.innerHTML = `<h3>🩹 ${esc(t('cond.btn'))} · ${esc(list.map(s => s.name).join(', '))}</h3>
    <div class="va-conds">${CONDITIONS.map(([k]) => `<label><input type="checkbox" data-k="${k}" ${has(k) ? 'checked' : ''}> ${condIcon(k)} ${esc(condLabel(k))}</label>`).join('')}</div>
    <label>${esc(t('dlg.rounds'))} <input type="number" min="0" value="0" id="vaRounds" style="width:4em"> <small>${esc(t('dlg.rounds.tip'))}</small></label>
    <div class="dialogBtns"><button type="button" class="btn ghost" data-r="no">${esc(t('close'))}</button><button type="button" class="btn" data-r="ok">${esc(t('dlg.apply'))}</button></div>`;
  document.body.appendChild(d);
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === 'ok') {
      const rounds = +d.querySelector('#vaRounds').value || 0;
      for (const s of list) for (const cb of d.querySelectorAll('input[data-k]')) {
        const k = cb.dataset.k, now = condsOf(s).some(c => c.c === k);
        if (cb.checked && !now) addCond(s, k, rounds); else if (!cb.checked && now && list.length === 1) removeCond(s, k);
      }
    }
    try { d.close(); } catch {} d.remove();
  });
  d.addEventListener('cancel', () => d.remove());
  try { d.showModal(); } catch { d.remove(); }
}
export function effectDialog(group) {
  const list = group || groupSheets();
  if (!list.length) return alert(t('dlg.nosel'));
  const d = document.createElement('dialog'); d.className = 'compDlg temaScheda vautoDlg'; d.dataset.noi18n = '';
  const current = list.length === 1 ? fxOf(list[0]) : [];
  d.innerHTML = `<h3>✨ ${esc(t('fx.btn'))} · ${esc(list.map(s => s.name).join(', '))}</h3>
    <p class="va-muted">${esc(t('fx.help'))}</p>
    <div class="va-row"><label>${esc(t('fx.name'))} <input id="vaFxN" type="text" value=""></label></div>
    <div class="va-row"><label>${esc(t('fx.on.what'))} <select id="vaFxA">${MOD_TARGETS.map(([k, n]) => `<option value="${k}">${esc(t('mod.' + k))}</option>`).join('')}</select></label>
      <label>${esc(t('fx.value'))} <input id="vaFxV" type="text" value="+1" style="width:5em"></label>
      <label>${esc(t('dlg.rounds'))} <input id="vaFxR" type="number" min="0" value="10" style="width:4em"></label></div>
    ${current.length ? `<div class="va-fxlist"><b>${esc(t('fx.active'))}</b> ${current.map(f => `<button type="button" data-rm="${f.id}">${esc(f.nome)} ✕</button>`).join(' ')}</div>` : ''}
    <div class="dialogBtns"><button type="button" class="btn ghost" data-r="no">${esc(t('close'))}</button><button type="button" class="btn" data-r="ok">${esc(t('dlg.apply'))}</button></div>`;
  document.body.appendChild(d);
  d.addEventListener('click', ev => {
    const rm = ev.target.closest('[data-rm]');
    if (rm) { removeEffect(list[0], rm.dataset.rm); rm.remove(); return; }
    const b = ev.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === 'ok') {
      const name = d.querySelector('#vaFxN').value.trim();
      if (!name) { d.querySelector('#vaFxN').focus(); return; }
      for (const s of list) addEffect(s, { name, a: d.querySelector('#vaFxA').value, v: d.querySelector('#vaFxV').value.trim() || '+1', rounds: +d.querySelector('#vaFxR').value || 0 });
    }
    try { d.close(); } catch {} d.remove();
  });
  d.addEventListener('cancel', () => d.remove());
  try { d.showModal(); } catch { d.remove(); }
}

export function auraDialog(group) {
  const list = group || groupSheets();
  if (list.length !== 1) return alert(t('aura.one'));
  const s = list[0];
  const d = document.createElement('dialog'); d.className = 'compDlg temaScheda vautoDlg'; d.dataset.noi18n = '';
  const cur = aurasOf(s);
  d.innerHTML = `<h3>◌ ${esc(t('aura.btn'))} · ${esc(s.name)}</h3>
    <p class="va-muted">${esc(t('aura.help'))}</p>
    <div class="va-row"><label>${esc(t('fx.name'))} <input id="vaAuN" type="text"></label><label>${esc(t('aura.radius'))} <input id="vaAuR" type="number" min="1" value="10"></label></div>
    <div class="va-row"><label>${esc(t('fx.on.what'))} <select id="vaAuA"><option value="">—</option>${MOD_TARGETS.map(([k]) => `<option value="${k}">${esc(t('mod.' + k))}</option>`).join('')}</select></label>
      <label>${esc(t('fx.value'))} <input id="vaAuV" type="text" value="CAR" style="width:6em"></label></div>
    <div class="va-row"><b>${esc(t('aura.conds'))}</b></div><div class="va-conds">${CONDITIONS.map(([k]) => `<label><input type="checkbox" data-ak="${k}"> ${condIcon(k)} ${esc(condLabel(k))}</label>`).join('')}</div>
    <div class="va-row"><label>${esc(t('aura.who'))} <select id="vaAuW"><option value="allies">${esc(t('who.allies'))}</option><option value="enemies">${esc(t('who.enemies'))}</option><option value="all">${esc(t('who.any'))}</option><option value="pick">${esc(t('aura.pick'))}</option></select></label></div>
    <div class="va-conds" id="vaAuPick" hidden>${sheets.filter(x => x.id !== s.id && tokens().some(el => el.dataset.sheet === x.id)).map(x => `<label><input type="checkbox" data-ap="${x.id}"> ${esc(x.name)}</label>`).join('')}</div>
    <div class="va-row"><label><input type="checkbox" id="vaAuS" checked> ${esc(t('aura.self'))}</label><label><input type="checkbox" id="vaAuO" checked> ${esc(t('aura.others'))}</label></div>
    ${cur.length ? `<div class="va-fxlist"><b>${esc(t('aura.active'))}</b> ${cur.map(a => `<button type="button" data-rm="${a.id}">${esc(a.nome)} (${a.r} ft · ${esc(t('who.' + (a.who === 'all' || !a.who ? 'any' : a.who === 'pick' ? 'any' : a.who)))}) ✕</button>`).join(' ')}</div>` : ''}
    <div class="dialogBtns"><button type="button" class="btn ghost" data-r="no">${esc(t('close'))}</button><button type="button" class="btn" data-r="ok">${esc(t('dlg.apply'))}</button></div>`;
  document.body.appendChild(d);
  d.querySelector('#vaAuW').addEventListener('change', e => { d.querySelector('#vaAuPick').hidden = e.target.value !== 'pick'; });
  d.addEventListener('click', ev => {
    const rm = ev.target.closest('[data-rm]');
    if (rm) { removeAura(s, rm.dataset.rm); rm.remove(); return; }
    const b = ev.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === 'ok') {
      const name = d.querySelector('#vaAuN').value.trim();
      if (!name) { d.querySelector('#vaAuN').focus(); return; }
      addAura(s, { name, conds: [...d.querySelectorAll('input[data-ak]:checked')].map(x => x.dataset.ak), r: +d.querySelector('#vaAuR').value, who: d.querySelector('#vaAuW').value, pick: [...d.querySelectorAll('[data-ap]:checked')].map(x => x.dataset.ap), a: d.querySelector('#vaAuA').value, v: d.querySelector('#vaAuV').value.trim() || '+1', self: d.querySelector('#vaAuS').checked, others: d.querySelector('#vaAuO').checked });
    }
    try { d.close(); } catch {} d.remove();
  });
  d.addEventListener('cancel', () => d.remove());
  try { d.showModal(); } catch { d.remove(); }
}
