// Attacks against the AC, damage in one click, saving throws of spells. Runs on the GM's table:
// the players roll as always, the GM sees what it means and applies it to everybody's sheets.
import { ctx, cfg, t, lang, say, sayPublic, changed, isGM, isPlayer, mineSheet, sheetById, sheetByName, sheetOfToken, tokens, tokenByPid, tokenName, tokenOfSheet, pidOf, visibleTokens, centerOf, cellPx, armorClass, abilityIn, abilityName, damageType, rid, touched } from './core.js';
import { read as readSpell, times } from './leggi.js';
import { spellInfo, payCast, chooseTargets, weaponRows, weaponRange, ecoOf } from './actions.js';
import { pointsOf, askMeta, applyMeta, pickProtected, closeMeta } from './metamagic.js';
import { addEffect } from './conds.js';
import { fx, colorFor } from './fx.js';
import { isDeathRoll, onDeathRoll, damageAtZero, isDown, applies } from './death.js';
import { onceOf, addOnce, useOnce, addCond, rollModifiers, applyAdvantage, autoFail, autoCritAgainst, hasCond, condLabel, keysOf, AUTO_CRIT } from './conds.js';

const MAX_CARDS = 25;
const RE_DAMAGE = /(^|·\s*)(danni|damage|critical damage)\b/i;
const RE_SAVE_ROLL = /·\s*(tiro salvezza|saving throw)\b/i;
const RE_CRIT = /critic/i;
const RE_HEAL_L = /·\s*(cura|healing|heal)\b/i;
const RE_SPELL_ATK = /·\s*(attacco con incantesimo|spell attack)\s*$/i;
const seen = new Set();
let lastNote = null;           // advantage/disadvantage from conditions on the roll that is going out

export const cards = () => ctx.cards;
function push(card) { ctx.cards.unshift(card); if (ctx.cards.length > MAX_CARDS) ctx.cards.length = MAX_CARDS; changed(); return card; }
const kept = m => { const d = new Set(m.drop || []); return (m.rolls || []).filter((_, i) => !d.has(i)); };
const parts = label => String(label || '').split(/\s+·\s+/);

// ---------- targets ----------
export function targetList() {
  return [...ctx.targets].map(pid => tokenByPid(pid)).filter(Boolean).map(el => ({ pid: el.dataset.pid, name: tokenName(el), sheetId: el.dataset.sheet || null }));
}
export function toggleTarget(el, on) {
  const pid = pidOf(el), has = ctx.targets.has(pid);
  if (on === undefined) on = !has;
  if (on) ctx.targets.add(pid); else ctx.targets.delete(pid);
  paintTargets(); changed();
}
export function setTargets(els) { ctx.targets = new Set(els.map(pidOf)); paintTargets(); changed(); }
export function clearTargets() { ctx.targets.clear(); paintTargets(); changed(); }
export function paintTargets() { /* targets are no longer kept on the map: lines and labels show who targets whom (links.js) */ }
/** The targets chosen for the action that is starting; they are used once. */
export function takeTargets() { const l = targetList(); ctx.targets.clear(); return l; }
export const unpaintTargets = () => document.querySelectorAll('.vauto-target').forEach(e => e.classList.remove('vauto-target'));

// ---------- before the roll: conditions give advantage / disadvantage ----------
/** `rollExpr` before-hook. Returns new arguments when conditions change the d20. */
export function beforeRoll(expr, label) {
  lastNote = null;
  if (!cfg('condEffects') || isDeathRoll(label)) return;
  const p = parts(label), who = sheetByName(p[0]);
  if (!who || !keysOf(who).length && !onceOf(who).length && !ctx.targets.size) return;
  let kind = null, ability = '';
  if (window.tiroCritico) kind = 'attack';
  else if (RE_SAVE_ROLL.test(label)) { kind = 'save'; ability = abilityIn(p[1] || ''); }
  else if (/·\s*(prova di|check)\b/i.test(label)) kind = 'check';
  if (!kind) return;
  const tg = targetList();
  const target = kind === 'attack' && tg.length === 1 ? sheetById(tg[0].sheetId) : null;
  const mods = rollModifiers(kind, who, target, ability);
  if (kind === 'attack') useOnce(who, 'disAtk');                      // the one-shot effect is used up by this attack roll
  if (!mods.adv.length && !mods.dis.length) return;
  const ne = applyAdvantage(expr, mods);
  lastNote = { who: who.name, adv: mods.adv, dis: mods.dis };
  if (ne !== expr) return [ne, label];
}

// ---------- every message of the chat ----------
export function onMessage(m) {
  if (!isGM() || !m || m.provvisorio || m.hidden) return;
  if (m.id) { if (seen.has(m.id)) return; seen.add(m.id); if (seen.size > 600) seen.delete(seen.values().next().value); }
  if (m.kind === 'roll' && Array.isArray(m.rolls)) {
    const label = String(m.label || '');
    if (m.parti && m.parti.length || RE_DAMAGE.test(label)) return onDamage(m);
    if (isDeathRoll(label)) return onDeathRoll(m);
    if (RE_SAVE_ROLL.test(label)) return onSaveRoll(m);
    if (RE_HEAL_L.test(label)) return onHeal(m);
    if (m.sides === 20 && (m.rif || RE_SPELL_ATK.test(label))) return onAttack(m);
  } else if (m.kind === 'rule') {
    if (m.title === REQ) return fromPlayer(m);
    const text = `${m.title || ''}\n${m.text || ''}`;
    const k = /(?:tiro salvezza|saving throw)\s*(?:CD|DC)\s*:?\s*(\d+)/i.exec(text);
    if (k) onSaveSpell(m, +k[1]);
  }
}

// ---------- attack → AC ----------
export function targetEntry(tg, card) {
  const s = sheetById(tg.sheetId);
  return { pid: tg.pid, name: tg.name, sheetId: tg.sheetId, hasSheet: !!s, ac: s ? armorClass(s) : null, result: null, save: null, applied: null };
}
function judge(card, e) {
  const a = card.atk, s = sheetById(e.sheetId);
  if (!s || a.total == null) { e.result = null; return; }
  const nat = a.nat;
  let res;
  if (nat === 1 && a.fumbleRule !== false) res = 'fumble';
  else if (nat != null && nat >= a.critMin) res = 'crit';
  else res = a.total >= e.ac ? 'hit' : 'miss';
  // a hit on a paralyzed / unconscious creature from close by is a critical
  if (res === 'hit' && autoCritAgainst(s)) {
    const at = tokenOfSheet(sheetById(card.src.sheetId)), tg = tokenByPid(e.pid);
    if (at && tg) { const A = centerOf(at), B = centerOf(tg); if (Math.hypot(A.x - B.x, A.y - B.y) <= cellPx() * 1.5) { res = 'crit'; e.autoCrit = true; } }
  }
  e.result = res;
}
export function judgeAll(card) { for (const e of card.targets) judge(card, e); announce(card); changed(); }

function onAttack(m) {
  const p = parts(m.label), src = m.rif ? sheetById(m.rif.sh) : sheetByName(p[0]);
  const k = kept(m), nat = m.sides === 20 && k.length === 1 ? k[0] : null;
  const launch = ctx.launch && src && ctx.launch.sheetId === src.id && Date.now() - ctx.launch.t < 8000 ? ctx.launch : null;
  if (launch) ctx.launch = null;
  const decl = src && ctx.declared && ctx.declared.get(src.id);
  if (decl && Date.now() - decl.t < 30000) ctx.declared.delete(src.id);
  const useDecl = decl && Date.now() - decl.t < 30000;
  const pre = useDecl ? decl.pids.map(tokenByPid).filter(Boolean).map(toTg) : takeTargets();
  const card = push({
    id: rid(), type: 'attack', src: { name: src ? src.name : p[0], sheetId: src ? src.id : null }, title: p.slice(1).join(' · ') || t('attack'),
    atk: { total: Math.round(m.total), nat, critMin: m.crit || 20, rif: m.rif || null, secret: !!m.secret, cieco: !!m.cieco, adv: m.adv || null }, note: lastNote && lastNote.who === (src && src.name) ? lastNote : null,
    range: useDecl && decl.launch ? decl.launch.range : launch && launch.range !== undefined ? launch.range : (src && m.rif ? weaponRange(src, m.rif.at, `${src.f['an' + m.rif.at] || ''} ${src.f['ab' + m.rif.at] || ''}`) : null),
    targets: pre.map(tg => targetEntry(tg)), dmg: null, awaiting: 'damage', launch: useDecl && decl.launch ? { dmg: decl.launch.dmg, name: decl.launch.name, spell: !!decl.launch.spell } : launch ? { dmg: launch.dmg, name: launch.name, spell: !!launch.spell } : null, t: Date.now()
  });
  lastNote = null;
  if (card.targets.length) { if (cfg('autoCompare')) judgeAll(card); } else askTargets(card);
}
/** The targets are asked now, when the action has been made. */
export function askTargets(card) {
  const who = sheetById(card.src.sheetId) || { name: card.src.name, f: {} };
  chooseTargets(who, { title: `${card.src.name} · ${card.title}`, multi: card.type !== 'attack', range: card.range ?? (card.spell && card.spell.range), who: card.whoSide, area: card.type === 'save' && card.spell && card.spell.area }, els => {
    card.targets = els.map(e => targetEntry({ pid: pidOf(e), name: tokenName(e), sheetId: e.dataset.sheet || null }));
    if (card.type === 'attack' && card.atk.total != null && cfg('autoCompare')) return judgeAll(card);
    if (card.type === 'save') startSaves(card);
    changed();
  });
}
function announce(card) {
  const lines = card.targets.filter(e => e.result).map(e => {
    const word = { hit: t('res.hit'), miss: t('res.miss'), crit: t('res.crit'), fumble: t('res.fumble') }[e.result];
    return `${e.name}: ${word}` + (cfg('hideAC') ? '' : ` (${card.atk.total} ${t('vs')} ${t('ac')} ${e.ac})`);
  });
  if (!lines.length) return;
  sayPublic(`⚔ ${card.src.name} · ${card.title}`, lines.join('\n'));
  if (!card.fxDone) {
    card.fxDone = true;
    const from = tokenOfSheet(sheetById(card.src.sheetId));
    fx.attack(from, card.targets.filter(e => e.result).map(e => ({ el: tokenByPid(e.pid), result: e.result })),
      { color: colorFor(card.launch && card.launch.dmg || (card.atk.rif && sheetById(card.src.sheetId) ? sheetById(card.src.sheetId).f['ad' + card.atk.rif.at] : '')), ranged: (card.range || 5) > 10, spell: !!(card.launch && card.launch.spell), t: { miss: t('res.miss'), crit: t('res.crit'), fumble: t('res.fumble') } });
  }
  const anyHit = card.targets.some(e => e.result === 'hit' || e.result === 'crit');
  if (anyHit && cfg('autoDamage') && !card.dmg && !card.damageStarted) rollAttackDamage(card);
}
const doubleDice = e => String(e).replace(/(^|[^\w])(\d*)d(\d+)/gi, (_, pre, n, f) => `${pre}${(parseInt(n || '1', 10)) * 2}d${f}`);
export function rollAttackDamage(card) {
  const crit = card.targets.some(e => e.result === 'crit');
  if (card.atk.rif && typeof tiraDanni === 'function') {
    card.awaiting = 'damage'; card.damageStarted = true;
    return tiraDanni(card.atk.rif, crit, card.atk.cieco ? 'cieco' : !!card.atk.secret);
  }
  const s = sheetById(card.src.sheetId), expr = card.launch && card.launch.dmg;
  if (!s || !expr) return say(t('damage.manual.title'), t('damage.manual'), true);
  card.awaiting = 'damage'; card.damageStarted = true;
  const e = typeof conCaratteristiche === 'function' ? conCaratteristiche(s, expr) : expr;
  const label = `${card.src.name} · ${crit ? t('damage.crit') : t('damage')} ${card.title}`.trim();
  if (!rollExpr(crit ? doubleDice(e) : e, label)) { card.awaiting = null; say(t('damage'), t('expr.bad', { e: expr }), true); }
}

// ---------- damage ----------
function damageParts(m) {
  const p = parts(m.label);
  if (m.parti && m.parti.length) return m.parti.map(x => ({ tipo: damageType(x.tipo), n: Math.round(x.total) }));
  let tipo = '';
  for (const seg of p.slice(1)) { for (const w of seg.split(/\s+/)) { tipo = damageType(w) || tipo; } }
  return [{ tipo, n: Math.round(m.total) }];
}
/** «Empowered»: the lowest damage dice (up to the Charisma modifier, only the low ones) are rolled again and the new numbers are kept. */
function empowered(m) {
  const em = ctx.empower; if (!em || Date.now() - em.t > 60000 || !Array.isArray(m.rolls)) return;
  if (String(parts(m.label)[0]).toLowerCase() !== String(em.src).toLowerCase()) return;
  const dice = []; let part = 0;
  for (const comp of String(em.expr || '').split(/\s+\+\s+/)) { for (const d of comp.matchAll(/(\d*)d(\d+)/gi)) for (let i = 0; i < (+d[1] || 1); i++) dice.push({ sides: +d[2], part }); part++; }
  if (!dice.length) return;
  let list = dice;
  if (m.rolls.length !== dice.length) { if (m.rolls.length % dice.length) return; list = Array.from({ length: m.rolls.length }, (_, i) => dice[i % dice.length]); }
  const low = list.map((d, i) => ({ i, d, v: m.rolls[i] })).filter(x => x.v <= x.d.sides / 2).sort((a, b) => a.v - b.v).slice(0, Math.max(1, em.n || 1));
  if (!low.length) return;
  const was = [], now = []; let delta = 0;
  for (const x of low) {
    const nv = 1 + Math.floor(Math.random() * x.d.sides);
    was.push(x.v); now.push(nv); delta += nv - x.v; m.rolls[x.i] = nv;
    if (m.parti && m.parti[x.d.part]) m.parti[x.d.part].total += nv - x.v;
  }
  m.total += delta;
  if (m.parti && m.parti.length === 1) m.parti[0].total = m.total;
  say(`✨ ${em.src}`, t('meta.emp.done', { was: was.join(', '), now: now.join(', '), n: m.total }), !cfg('publicResults'));
}
function onDamage(m) {
  try { empowered(m); } catch (e) { console.error('[automazioni]', e); }
  const p = parts(m.label), name = p[0], what = (p[1] || '').replace(/^(danni critici|danni|critical damage|damage)\s*/i, '').trim();
  const dmg = { total: Math.round(m.total), parts: damageParts(m), label: m.label, crit: RE_CRIT.test(p[1] || '') };
  const open = ctx.cards.find(c => c.awaiting === 'damage' && c.src.name.toLowerCase() === String(name).toLowerCase() && Date.now() - c.t < 15 * 60 * 1000);
  if (open) { open.dmg = dmg; open.awaiting = null; if (cfg('autoApply') && open.targets.length) applyCard(open); changed(); return; }
  const card = push({ id: rid(), type: 'damage', src: { name, sheetId: (sheetByName(name) || {}).id || null }, title: what || t('damage'), targets: targetList().map(tg => targetEntry(tg)), dmg, t: Date.now() });
  if (cfg('autoApply') && card.targets.length) applyCard(card);
}
const amountFor = (n, mode) => mode === 'none' ? 0 : mode === 'half' ? Math.floor(n / 2) : mode === 'double' ? n * 2 : n;
/** Apply the damage of a card to one target (mode: full | half | double | none). */
export function applyTo(card, e, mode) {
  const s = sheetById(e.sheetId);
  if (!s) return say(card.src.name, t('no.sheet', { n: e.name }), true);
  if (!card.dmg) return;
  if (typeof avanzSubisci !== 'function') return say(card.src.name, t('no.damage.fn'), true);
  const down = isDown(s) && applies(s), total0 = card.dmg.parts.reduce((a, p) => a + amountFor(p.n, mode), 0);
  for (const p of card.dmg.parts) { const n = amountFor(p.n, mode); if (n > 0) { avanzSubisci(s, n, p.tipo); fx.damage(tokenByPid(e.pid), n, colorFor(p.tipo + ' ' + (card.save && card.save.expr || ''))); } }
  if (down && total0 > 0) damageAtZero(s, !!card.dmg.crit);
  e.applied = mode;
  applyConds(card, e);
  changed();
}
/** The mode a target deserves by the card's own result. */
export function defaultMode(card, e) {
  if (e.protected) return 'none';
  if (card.type === 'attack') return e.result === 'hit' || e.result === 'crit' ? 'full' : 'none';
  if (card.type === 'save') return !e.save ? null : e.save.ok ? (card.save.half ? 'half' : 'none') : 'full';
  return 'full';
}
/** The conditions chosen on the card go on the targets that failed the save (once). */
export function applyConds(card, e) {
  if (card.type !== 'save' || !card.spell || (!card.spell.pick.length && !card.spell.dis) || e.condsDone || !e.save || e.save.ok) return;
  const s = sheetById(e.sheetId); if (!s) return;
  e.condsDone = true;
  for (const k of card.spell.pick) addCond(s, k, card.spell.rounds || 0);
  if (card.spell.dis) addOnce(s, 'disAtk', card.spell.name || card.title, 2);
}
export function applyCard(card, forcedMode) {
  for (const e of card.targets) {
    if (!e.applied && card.dmg) { const mode = forcedMode || defaultMode(card, e); if (mode) applyTo(card, e, mode); }
    applyConds(card, e);
  }
  changed();
}
export function reloadTargets(card) { card.targets = []; askTargets(card); }

// ---------- saving throws of spells ----------
function onSaveSpell(m, cd) {
  if (Date.now() < (ctx.noRuleUntil || 0)) return;            // the cast of this table is handled by castSpell
  const p = String(m.title || '').split(/\s+·\s+/), src = sheetByName(p[0]);
  const text = `${m.title || ''}\n${m.text || ''}`;
  const info = readSpell(text);
  const dmgM = /(?:tiro salvezza|saving throw)\s*(?:CD|DC)\s*:?\s*\d+\s*·\s*([^\n]+)/i.exec(m.text || '') || /\[\[\s*([^\]|]+?)\s*(?:\|[^\]]*)?\]\]/.exec(text);
  const card = newSaveCard({ name: src ? src.name : p[0], sheetId: src ? src.id : null }, p.slice(1).join(' · ') || t('save'),
    { cd, ab: info.ability || 'dex', half: info.half, expr: dmgM ? dmgM[1].trim() : '' }, info, takeTargets());
  if (!card.targets.length) askTargets(card); else startSaves(card);
}
export function newSaveCard(src, title, save, info, pre) {
  return push({
    id: rid(), type: 'save', src, title, save,
    spell: { area: info.area, conds: info.conds || [], pick: (info.conds || []).slice(0, 1), rounds: info.rounds, concentration: info.concentration, dis: !!info.dis, name: title },
    targets: pre.map(tg => targetEntry(tg)), dmg: null, awaiting: null, t: Date.now()
  });
}
function castFx(card) {
  const from = tokenOfSheet(sheetById(card.src.sheetId)), color = colorFor(card.save.expr + ' ' + card.title);
  for (const e of card.targets) { const el = tokenByPid(e.pid); if (el) fx.cast(from, el, color); }
}
/** Saving throws of all the targets that have a sheet, by themselves; then the damage. */
export function startSaves(card) {
  if (!card.targets.length) return changed();
  castFx(card);
  if (!cfg('autoSave')) return changed();
  const todo = card.targets.filter(e => !e.save && sheetById(e.sheetId));
  if (!todo.length) return afterSaves(card);
  for (const e of todo) rollSave(card, e);
}
function afterSaves(card) {
  const need = card.targets.filter(e => sheetById(e.sheetId));
  if (!need.length || need.some(e => !e.save) || card.damageStarted) return;
  if (card.save.expr && cfg('autoDamage') && !card.dmg) { card.damageStarted = true; return rollCardDamage(card); }
  if (!card.save.expr && cfg('autoApply')) applyCard(card);
}
export function rollCardDamage(card) {
  const expr = (card.save && card.save.expr || '').trim();
  if (!expr) return;
  card.awaiting = 'damage';
  const label = `${card.src.name} · ${t('damage')} ${card.title}`.trim();
  if (!rollExpr(typeof conCaratteristiche === 'function' && card.src.sheetId ? conCaratteristiche(sheetById(card.src.sheetId), expr) : expr, label)) { card.awaiting = null; say(t('damage'), t('expr.bad', { e: expr }), true); }
}
export function rollSave(card, e) {
  const s = sheetById(e.sheetId); if (!s) return;
  const ab = card.save.ab;
  if (autoFail(s, ab)) { e.save = { total: null, ok: false, auto: true }; changed(); return say(`🛡 ${s.name}`, t('save.autofail', { a: abilityName(ab) }), !(cfg('publicResults'))); }
  const adv = card.heightened && card.targets.indexOf(e) === 0 ? 'dis' : typeof avanzVantaggio === 'function' ? avanzVantaggio(s, 'save:' + ab) : '';
  const base = adv === 'adv' ? '2d20kh1' : adv === 'dis' ? '2d20kl1' : '1d20';
  const label = `${s.name} · ${t('save.label')} ${abilityName(ab)}`;
  e.rolling = true; card.rollingSave = true;
  const expr = base + sgnE(calcValue(s, 'save:' + ab));
  if (!rollExpr(expr, label)) e.rolling = false;
  changed();
}
function onSaveRoll(m) {
  const p = parts(m.label), s = sheetByName(p[0]); if (!s) return;
  const card = ctx.cards.find(c => c.type === 'save' && c.targets.some(e => e.sheetId === s.id && !e.save));
  if (!card) return;
  const e = card.targets.find(x => x.sheetId === s.id && !x.save);
  e.rolling = false; e.save = { total: Math.round(m.total), ok: m.total >= card.save.cd };
  const mode = defaultMode(card, e);
  sayPublic(`🛡 ${s.name}`, `${e.save.ok ? t('save.ok') : t('save.fail')}` + (cfg('hideAC') ? '' : ` (${e.save.total} ${t('vs')} ${t('cd')} ${card.save.cd})`));
  void mode;
  changed();
  afterSaves(card);
}
export function flipSave(card, e) { e.save = { ...(e.save || { total: null }), ok: !(e.save && e.save.ok), manual: true }; changed(); }

/** A d20 already rolled (the last one in chat) used as an attack against the targets. */
export function useAsAttack(m) { return onAttackFrom(m); }
function onAttackFrom(m) {
  const k = kept(m), nat = m.sides === 20 && k.length === 1 ? k[0] : null, p = parts(m.label);
  const src = sheetByName(p[0]);
  const card = push({ id: rid(), type: 'attack', src: { name: src ? src.name : p[0], sheetId: src ? src.id : null }, title: p.slice(1).join(' · ') || t('attack'), atk: { total: Math.round(m.total), nat, critMin: m.crit || 20, rif: m.rif || null }, targets: takeTargets().map(tg => targetEntry(tg)), dmg: null, awaiting: 'damage', t: Date.now() });
  if (card.targets.length) judgeAll(card); else askTargets(card);
}
export const removeCard = id => { ctx.cards = ctx.cards.filter(c => c.id !== id); changed(); };

// ---------- casting and attacking from the list of actions (or from the sheet) ----------
let casting = 0;
const toTg = e => ({ pid: pidOf(e), name: tokenName(e), sheetId: e.dataset.sheet || null });
const cdOf = (s, text) => { const m = /\b(?:CD|DC)\s*:?\s*(\d+)/i.exec(text || ''); return m ? +m[1] : typeof cdIncantesimi === 'function' && cdIncantesimi(s) != null ? cdIncantesimi(s) : 10; };

/** Wrapper for the sheet's own `stdFire` / `stdSend`: every cast costs a slot and an action; the rest follows the spell's automation menu. */
export function handleCast(orig, s, k) {
  if (!mineSheet(s) || casting || !s || !k || !/^sp\d_\d+$/.test(k)) return orig(s, k);
  const sp = spellInfo(s, k), pts = pointsOf(s);
  const go = meta => proceed(orig, s, k, meta ? applyMeta(sp, meta.picked) : sp);
  if (pts && pts.cur > 0) return askMeta(s, sp, pts, r => r && go(r));
  go(null);
}
function proceed(orig, s, k, sp) {
  casting++;
  ctx.empower = sp.meta && sp.meta.includes('empowered') ? { src: s.name, n: Math.max(1, typeof abMod === 'function' ? abMod(s, 'cha') : 1), expr: sp.dmg, t: Date.now() } : null;
  try {
    const note = sp.meta && sp.meta.length ? sp.meta.join(', ') : '';
    payCast(s, sp, { time: sp.time, note });
    if (sp.kind === 'other') return orig(s, k);
    if (isPlayer()) { chat_(s, sp, k); } else {
      ctx.noRuleUntil = Date.now() + 700;
      if (typeof window.stdSend === 'function') window.stdSend(s, k);        // the description in chat (the [[ ]] are not rolled by themselves)
    }
  } finally { casting--; }
  if (isPlayer()) return runSpellPlayer(s, sp);
  runSpell(s, sp);
}
const targetOpts = (s, sp, extra) => ({ title: sp.name, multi: sp.kind !== 'attack' || (sp.max || 0) > 1, max: sp.max || 0, range: sp.range, who: sp.who, ...extra });
function runSpell(s, sp) {
  const text = `${s.f[sp.key] || ''}\n${s.f[sp.key + '_d'] || ''}`;
  const src = { name: s.name, sheetId: s.id };
  const me = tokenOfSheet(s);
  if (sp.kind === 'save') {
    return chooseTargets(s, targetOpts(s, sp, { area: sp.area }), els => {
      const card = newSaveCard(src, sp.name, { cd: cdOf(s, text), ab: sp.ability || 'dex', half: sp.half, expr: sp.dmg }, sp, els.map(toTg));
      card.whoSide = sp.who; card.range = sp.range; card.heightened = !!(sp.meta && sp.meta.includes('heightened'));
      const n = sp.meta && sp.meta.includes('careful') ? Math.max(1, typeof abMod === 'function' ? abMod(s, 'cha') : 1) : 0;
      const run = () => startSaves(card);
      if (n && card.targets.length) pickProtected(card, n, ids => { for (const e of card.targets) if (ids.includes(e.pid)) { e.protected = true; e.save = { total: null, ok: true, auto: true }; } changed(); run(); });
      else run();
    });
  }
  if (sp.kind === 'attack') {
    return chooseTargets(s, targetOpts(s, sp, {}), els => rays(els, sp.proj).forEach((el, i) => setTimeout(() => rollSpellAttack(s, sp, [el]), i * 700)));
  }
  if (sp.kind === 'auto') return chooseTargets(s, targetOpts(s, sp, {}), els => castAuto(s, sp, els));
  if (sp.kind === 'heal' || sp.kind === 'effect') {
    const apply = els => sp.kind === 'heal' ? castHeal(s, sp, els) : castEffect(s, sp, els);
    if (sp.who === 'self' || sp.range === 0) return apply(me ? [me] : []);
    return chooseTargets(s, targetOpts(s, sp, {}), apply);
  }
}
/** One attack per ray: the rays go round the chosen targets («three rays» at one target = three attacks at it). */
/** Empowered on a player's cast: how many dice may be rolled again (0 = not empowered). */
const empOf = (s, sp) => sp.meta && sp.meta.includes('empowered') ? Math.max(1, typeof abMod === 'function' ? abMod(s, 'cha') : 1) : 0;
const rays = (els, n) => els.length ? Array.from({ length: Math.max(1, n || 1) }, (_, i) => els[i % els.length]) : [];
/** A spell that hits by itself (Magic Missile): the darts are shared out among the targets, one damage roll for each. */
export function castAuto(s, sp, els) {
  if (!els.length || !sp.dmg) return;
  const n = Math.max(1, sp.proj || 1), k = els.length;
  els.forEach((el, i) => {
    const cnt = Math.floor(n / k) + (i < n % k ? 1 : 0); if (!cnt) return;
    setTimeout(() => {
      ctx.targets = new Set([pidOf(el)]);
      const e = typeof conCaratteristiche === 'function' ? conCaratteristiche(s, times(sp.dmg, cnt)) : times(sp.dmg, cnt);
      fx.cast(me_(s), el, '#b48cff');
      if (!rollExpr(e, `${s.name} · ${t('damage')} ${sp.name}`)) say(sp.name, t('expr.bad', { e: sp.dmg }), true);
    }, i * 700);
  });
}
function castEffect(s, sp, els) {
  const fxd = sp.fx;
  for (const el of els) {
    const rs = sheetOfToken(el); if (!rs) { say(sp.name, t('no.sheet', { n: tokenName(el) }), true); continue; }
    if (fxd && fxd.a && fxd.v) addEffect(rs, { name: sp.name, a: fxd.a, v: fxd.v, rounds: sp.rounds });
    for (const c of sp.conds || []) addCond(rs, c, sp.rounds || 0);
    fx.cast(me_(s), el, 'buff');
  }
}
const me_ = s => tokenOfSheet(s);
function castHeal(s, sp, els) {
  const targets = els.map(sheetOfToken).filter(Boolean);
  if (!targets.length || !sp.dmg) return;
  ctx.pendingHeal = { ids: targets.map(x => x.id), caster: s.name, t: Date.now(), els };
  const mod = (typeof cdIncantesimi === 'function' && typeof profB === 'function' && cdIncantesimi(s) != null) ? cdIncantesimi(s) - 8 - profB(s) : 0;
  const ex = String(sp.dmg).replace(/\bMOD\b/g, mod < 0 ? String(mod) : '+' + mod).replace(/\++/g, '+').replace(/^\+/, '').replace(/\+-/g, '-');
  const e = typeof conCaratteristiche === 'function' ? conCaratteristiche(s, ex) : ex;
  if (!rollExpr(e, `${s.name} · ${t('heal')} ${sp.name}`)) { ctx.pendingHeal = null; say(sp.name, t('expr.bad', { e: sp.dmg }), true); }
}
/** The healing roll arrived: it goes to the chosen creatures. */
function onHeal(m) {
  const p = ctx.pendingHeal; if (!p || Date.now() - p.t > 15000) return;
  ctx.pendingHeal = null;
  const n = Math.max(0, Math.round(m.total));
  for (const id of p.ids) { const rs = sheetById(id); if (rs && window._avanzate && window._avanzate.cura) window._avanzate.cura(rs, n); }
  for (const el of p.els) fx.heal(el, n);
}
function rollSpellAttack(s, sp, els) {
  ctx.targets = new Set(els.map(pidOf));
  ctx.launch = { sheetId: s.id, dmg: sp.dmg, name: sp.name, range: sp.range, spell: true, t: Date.now() };
  if (sp.row != null && typeof doRoll === 'function') return doRoll(s, 'atk:' + sp.row);
  const bonus = typeof atkIncantesimi === 'function' ? atkIncantesimi(s) : 0;
  window.tiroCritico = typeof criticoDa === 'function' ? criticoDa(s, null) : 20;
  try { rollExpr('1d20' + sgnE(bonus ?? 0), `${s.name} · ${sp.name} · Attacco con incantesimo`); } finally { window.tiroCritico = 0; }
}
/** A weapon row of the sheet: targets (within its reach), then the attack roll (damage follows by itself when it hits). */
export function runWeapon(s, row) {
  if (!mineSheet(s)) return;
  if (isPlayer()) return runWeaponPlayer(s, row);
  const title = `${s.name} · ${row.name}`;
  if (row.kind === 'save') {
    const cd = /(?:CD|DC)\s*:?\s*(\d+)/i.exec(row.bonus);
    const info = readSpell(`${row.name}\n${row.dmg}`);
    return chooseTargets(s, { title, multi: true, range: row.range, area: info.area }, els => startSaves(newSaveCard({ name: s.name, sheetId: s.id }, row.name, { cd: cd ? +cd[1] : cdOf(s, ''), ab: abilityIn(row.name) || 'dex', half: true, expr: row.dmg }, info, els.map(toTg))));
  }
  chooseTargets(s, { title, multi: false, range: row.range }, els => {
    ctx.targets = new Set(els.map(pidOf));
    ctx.launch = { sheetId: s.id, dmg: row.dmg, name: row.name, range: row.range, t: Date.now() };
    doRoll(s, 'atk:' + row.n);
  });
}
export const closeAll = () => { closeMeta(); };

// ---------- a player's table: the cost and the targets are theirs; the GM's table does the rest ----------
const REQ = '«vauto-req»';
/** The player's table asks the GM's: on the plugin channel (only the GM receives it); if the channel is off, hidden in the chat. */
const sendReq = o => {
  const n = ctx.vtt && ctx.vtt.net;
  if (n && n.active && n.send('req', o, { to: 'master' })) return;
  addChat({ kind: 'rule', title: REQ, text: JSON.stringify(o), soloMaster: true });
};
/** The description of the spell in chat, without the «saving throw DC» line (the GM's table takes the numbers from the request). */
function chat_(s, sp, k) {
  const plain = x => String(x || '').replace(/\[\[\s*([^\]|]+?)\s*(?:\|\s*([^\]]+?)\s*)?\]\]/g, (_, e, n) => (n ? `${n} (${e})` : e));
  addChat({ kind: 'rule', title: `${s.name} · ${sp.name}`, text: plain(s.f[k + '_d'] || s.f[k]) });
}
function runSpellPlayer(s, sp) {
  const text = `${s.f[sp.key] || ''}\n${s.f[sp.key + '_d'] || ''}`, me = tokenOfSheet(s);
  if (sp.kind === 'auto') return chooseTargets(s, targetOpts(s, sp, {}), els => els.length && sendReq({ k: 'auto', sid: s.id, name: sp.name, expr: sp.dmg, proj: sp.proj || 1, emp: empOf(s, sp), pids: els.map(pidOf) }));
  if (sp.kind === 'attack') {
    return chooseTargets(s, targetOpts(s, sp, {}), els => rays(els, sp.proj).forEach((el, i) => setTimeout(() => {
      sendReq({ k: 'targets', sid: s.id, pids: [pidOf(el)], emp: empOf(s, sp), launch: { dmg: sp.dmg, name: sp.name, range: sp.range, spell: true } });
      rollSpellAttack(s, sp, [el]); ctx.targets.clear(); ctx.launch = null;
    }, i * 700)));
  }
  if (sp.kind === 'save') {
    return chooseTargets(s, targetOpts(s, sp, { area: sp.area }), els => {
      const base = { k: 'save', sid: s.id, name: sp.name, cd: cdOf(s, text), ab: sp.ability || 'dex', half: sp.half, expr: sp.dmg, conds: sp.conds || [], rounds: sp.rounds || 0, dis: !!sp.dis, pids: els.map(pidOf), heightened: !!(sp.meta && sp.meta.includes('heightened')), emp: empOf(s, sp) };
      const n = sp.meta && sp.meta.includes('careful') ? Math.max(1, typeof abMod === 'function' ? abMod(s, 'cha') : 1) : 0;
      if (n && els.length) return pickProtected({ targets: els.map(e => ({ pid: pidOf(e), name: tokenName(e) })) }, n, ids => sendReq({ ...base, protect: ids }));
      sendReq(base);
    });
  }
  if (sp.kind === 'heal' || sp.kind === 'effect') {
    const send = els => sendReq({ k: sp.kind, sid: s.id, name: sp.name, expr: sp.dmg, fx: sp.fx, conds: sp.conds || [], rounds: sp.rounds || 0, pids: els.map(pidOf) });
    if (sp.who === 'self' || sp.range === 0) return send(me ? [me] : []);
    return chooseTargets(s, targetOpts(s, sp, {}), send);
  }
}
function runWeaponPlayer(s, row) {
  const title = `${s.name} · ${row.name}`;
  if (row.kind === 'save') {
    const cd = /(?:CD|DC)\s*:?\s*(\d+)/i.exec(row.bonus), info = readSpell(`${row.name}\n${row.dmg}`);
    return chooseTargets(s, { title, multi: true, range: row.range, area: info.area }, els => sendReq({ k: 'save', sid: s.id, name: row.name, cd: cd ? +cd[1] : cdOf(s, ''), ab: abilityIn(row.name) || 'dex', half: true, expr: row.dmg, conds: [], rounds: 0, pids: els.map(pidOf) }));
  }
  chooseTargets(s, { title, multi: false, range: row.range }, els => {
    sendReq({ k: 'targets', sid: s.id, pids: els.map(pidOf), launch: { dmg: row.dmg, name: row.name, range: row.range } });
    doRoll(s, 'atk:' + row.n);
  });
}
/** On the GM's table: what a player's table asked. */
function fromPlayer(m) {
  let q; try { q = JSON.parse(m.text); } catch { return; }
  handleReq(q);
}
/** A request of a player (it arrives on the plugin channel, or hidden in the chat when the channel is off). */
export function handleReq(q) {
  if (!isGM() || !q || typeof q !== 'object') return;
  const s = sheetById(q && q.sid); if (!s || !Array.isArray(q.pids)) return;
  if (+q.emp > 0) ctx.empower = { src: s.name, n: Math.min(20, +q.emp), expr: q.expr || (q.launch && q.launch.dmg) || '', t: Date.now() };
  const els = q.pids.map(tokenByPid).filter(Boolean);
  if (q.k === 'targets') { (ctx.declared = ctx.declared || new Map()).set(s.id, { pids: q.pids, launch: q.launch, t: Date.now() }); return; }
  const src = { name: s.name, sheetId: s.id };
  if (q.k === 'save') {
    const card = newSaveCard(src, q.name, { cd: +q.cd || 10, ab: q.ab || 'dex', half: !!q.half, expr: q.expr || '' }, { area: null, conds: q.conds || [], rounds: q.rounds || 0, concentration: false, dis: !!q.dis }, els.map(toTg));
    card.heightened = !!q.heightened;
    for (const e of card.targets) if ((q.protect || []).includes(e.pid)) { e.protected = true; e.save = { total: null, ok: true, auto: true }; }
    return startSaves(card);
  }
  if (q.k === 'auto') return castAuto(s, { name: q.name, dmg: q.expr, proj: q.proj }, els);
  if (q.k === 'heal') return castHeal(s, { name: q.name, dmg: q.expr }, els);
  if (q.k === 'effect') return castEffect(s, { name: q.name, fx: q.fx, conds: q.conds || [], rounds: q.rounds || 0 }, els);
}
/** The requests of the players are not for reading: they are hidden in the GM's chat. */
export function hideRequests() {
  if (typeof chatLog === 'undefined') return () => {};
  const hide = n => { if (n.nodeType === 1 && n.classList && n.classList.contains('msg') && n.textContent.includes(REQ)) n.style.display = 'none'; };
  const scan = () => chatLog.querySelectorAll('.msg').forEach(hide);
  scan();
  const ob = new MutationObserver(list => { for (const r of list) r.addedNodes.forEach(n => { hide(n); if (n.querySelectorAll) n.querySelectorAll('.msg').forEach(hide); }); });
  ob.observe(chatLog, { childList: true, subtree: true });
  return () => { ob.disconnect(); chatLog.querySelectorAll('.msg').forEach(n => { if (n.style.display === 'none' && n.textContent.includes(REQ)) n.style.display = ''; }); };
}
