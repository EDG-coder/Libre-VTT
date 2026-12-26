// Conditions (labels on the token, with real effects on rolls) and effects with a duration.
// Stored in the sheet (fields vautoCond / vautoFx) so they are saved and sent like any other field.
import { baseAC, ctx, cfg, t, lang, J, saveJ, touched, say, sheetById, sheetByName, sheetOfToken, tokens, tokenName, tokenOfSheet, every, rid, turnState, centerOf, cellPx } from './core.js';

// The 15 conditions of the table. key = the name the table uses (Italian), en = English, icon on the token.
export const CONDITIONS = [
  ['Accecato', 'Blinded', '🙈'], ['Affascinato', 'Charmed', '💞'], ['Afferrato', 'Grappled', '✊'], ['Assordato', 'Deafened', '🔇'],
  ['Avvelenato', 'Poisoned', '☠️'], ['Incapacitato', 'Incapacitated', '💫'], ['Indebolimento', 'Exhaustion', '😮‍💨'], ['Invisibile', 'Invisible', '👻'],
  ['Paralizzato', 'Paralyzed', '⚡'], ['Pietrificato', 'Petrified', '🗿'], ['Prono', 'Prone', '🛌'], ['Spaventato', 'Frightened', '😱'],
  ['Stordito', 'Stunned', '😵'], ['Svenuto', 'Unconscious', '💤'], ['Trattenuto', 'Restrained', '⛓️']
];
export const condLabel = key => { const c = CONDITIONS.find(x => x[0] === key); return c ? (lang() === 'en' ? c[1] : c[0]) : key; };
export const condIcon = key => (CONDITIONS.find(x => x[0] === key) || [0, 0, '●'])[2];

// What each condition does to d20 rolls. Mechanics only (no book text).
const ATTACKER_DIS = ['Accecato', 'Avvelenato', 'Prono', 'Spaventato', 'Trattenuto'];
const ATTACKER_ADV = ['Invisibile'];
const AGAINST_ADV = ['Accecato', 'Paralizzato', 'Stordito', 'Svenuto', 'Trattenuto', 'Pietrificato'];
const AGAINST_DIS = ['Invisibile'];
const CHECK_DIS = ['Avvelenato', 'Spaventato'];
const SAVE_FAIL = { str: ['Paralizzato', 'Stordito', 'Svenuto', 'Pietrificato'], dex: ['Paralizzato', 'Stordito', 'Svenuto', 'Pietrificato'] };
const SAVE_DIS = { dex: ['Trattenuto'] };
export const AUTO_CRIT = ['Paralizzato', 'Svenuto'];

// ---------- read / write ----------
export const condsOf = s => (s ? J(s, 'vautoCond', []) : []).filter(c => c && c.c);
export const hasCond = (s, key) => condsOf(s).some(c => c.c === key);
export const keysOf = s => condsOf(s).map(c => c.c);
export const roundNow = () => { const T = turnState(); return T && T.on ? +T.round || 1 : null; };

// one-shot effects («disadvantage on the next attack roll»): they are used by the first roll that they touch
export const onceOf = s => (s ? J(s, 'vautoOnce', []) : []).filter(o => o && o.k && (o.fine == null || roundNow() == null || roundNow() <= o.fine));
export function addOnce(s, k, name, rounds) {
  if (!s) return;
  const r = roundNow(), list = onceOf(s).filter(o => !(o.k === k && o.n === name));
  list.push({ k, n: name, ...(rounds > 0 && r != null ? { fine: r + Math.floor(rounds) } : {}) });
  saveJ(s, 'vautoOnce', list);
  say(`🎯 ${s.name}`, t('once.dis', { n: name }), !cfg('publicResults'));
}
export function useOnce(s, k) { const l = onceOf(s); if (l.some(o => o.k === k)) saveJ(s, 'vautoOnce', l.filter(o => o.k !== k)); }
export function immuneTo(s, key) { return (J(s, 'avDif', {}).cond || []).some(x => String(x).toLowerCase() === key.toLowerCase() || String(x).toLowerCase() === condLabel(key).toLowerCase()); }

export function addCond(s, key, rounds) {
  if (!s) return false;
  if (immuneTo(s, key)) { say(s.name, t('immune.cond', { c: condLabel(key) }), true); return false; }
  const list = condsOf(s).filter(c => c.c !== key);
  const r = roundNow();
  list.push({ c: key, ...(rounds > 0 && r != null ? { fine: r + Math.floor(rounds) } : {}) });
  saveJ(s, 'vautoCond', list);
  say(`${condIcon(key)} ${s.name}`, t('cond.on', { c: condLabel(key) }) + (rounds > 0 ? ' ' + t('cond.rounds', { n: Math.floor(rounds) }) : ''), !cfg('publicResults'));
  return true;
}
export function removeCond(s, key, why) {
  if (!s || !hasCond(s, key)) return;
  saveJ(s, 'vautoCond', condsOf(s).filter(c => c.c !== key));
  say(`${condIcon(key)} ${s.name}`, t(why === 'expired' ? 'cond.expired' : 'cond.off', { c: condLabel(key) }), !cfg('publicResults'));
}

// ---------- the effect of conditions on a roll ----------
/** { adv: [reasons], dis: [reasons] } for a d20 roll of `kind` ('attack' | 'save' | 'check') by `who` against `target` (sheets or null). */
export function rollModifiers(kind, who, target, ability) {
  const adv = [], dis = [];
  if (!cfg('condEffects')) return { adv, dis };
  const mine = keysOf(who), theirs = target ? keysOf(target) : [];
  if (kind === 'attack') {
    for (const c of mine) { if (ATTACKER_DIS.includes(c)) dis.push(condLabel(c)); if (ATTACKER_ADV.includes(c)) adv.push(condLabel(c)); }
    for (const o of onceOf(who)) if (o.k === 'disAtk') dis.push(o.n);
    for (const c of theirs) {
      if (AGAINST_ADV.includes(c)) adv.push(condLabel(c) + ' ›');
      if (AGAINST_DIS.includes(c)) dis.push(condLabel(c) + ' ›');
      if (c === 'Prono' && cfg('proneAdv')) adv.push(condLabel(c) + ' ›');
    }
  } else if (kind === 'check') {
    for (const c of mine) if (CHECK_DIS.includes(c)) dis.push(condLabel(c));
  } else if (kind === 'save') {
    for (const c of mine) if ((SAVE_DIS[ability] || []).includes(c)) dis.push(condLabel(c));
  }
  return { adv, dis };
}
/** Does the creature fail this saving throw without rolling? */
export function autoFail(s, ability) { return cfg('condEffects') && keysOf(s).some(c => (SAVE_FAIL[ability] || []).includes(c)); }
/** Is a hit on this creature a critical (from a short distance)? */
export const autoCritAgainst = s => cfg('condEffects') && keysOf(s).some(c => AUTO_CRIT.includes(c));

/** Rewrite the first d20 of an expression to advantage/disadvantage, cancelling against what is already there. */
export function applyAdvantage(expr, mods) {
  const m = /(^|[+-])(1?d20|2d20kh1|2d20kl1)(?![\dk])/i.exec(String(expr).replace(/\s+/g, ''));
  if (!m) return expr;
  const src = String(expr).replace(/\s+/g, '');
  const cur = /kh1/i.test(m[2]) ? 'adv' : /kl1/i.test(m[2]) ? 'dis' : 'none';
  const advAny = mods.adv.length > 0 || cur === 'adv', disAny = mods.dis.length > 0 || cur === 'dis';
  const final = advAny && disAny ? 'none' : advAny ? 'adv' : disAny ? 'dis' : 'none';
  if (final === cur) return expr;
  const rep = final === 'adv' ? '2d20kh1' : final === 'dis' ? '2d20kl1' : '1d20';
  return src.replace(/(^|[+-])(1?d20|2d20kh1|2d20kl1)(?![\dk])/i, (_, sign) => sign + rep);
}

// ---------- effects with a duration: bonuses in the sheet's «Modifiers» that end by themselves ----------
export const MOD_TARGETS = [['ac', 'CA'], ['atk', 'atk'], ['dmg', 'dmg'], ['save', 'save'], ['skill', 'skill'], ['init', 'init'], ['spcd', 'spcd'], ['spatk', 'spatk']];
export const fxOf = s => (s ? J(s, 'vautoFx', []) : []);
/** The sheet's «Temp. AC» box holds the AC in force now: the plugin writes the new AC there (base AC + the bonus) and puts the old value back when the last effect ends. */
function setTempAc(s, v) {
  s.f.actemp = v === '' || v == null ? '' : String(v);
  touched(s);
  try { const w = typeof wins !== 'undefined' && wins.get(s.id); if (w) w.querySelectorAll('[data-f="actemp"]').forEach(el => { if (document.activeElement !== el) el.value = s.f.actemp; }); } catch {}
}
function tempAcAdd(s, delta) {
  if (!fxOf(s).some(f => f.ac != null)) s.f.vautoAcOrig = String(s.f.actemp ?? '');              // first one: remember what was there
  const cur = String(s.f.actemp ?? '').trim();
  setTempAc(s, (cur !== '' ? parseInt(cur, 10) || 0 : baseAC(s)) + delta);
}
function tempAcRemove(s, delta) {
  if (!fxOf(s).some(f => f.ac != null)) { setTempAc(s, s.f.vautoAcOrig ?? ''); s.f.vautoAcOrig = ''; return; }   // the last one: back as it was
  setTempAc(s, (parseInt(s.f.actemp, 10) || 0) - delta);
}
export function addEffect(s, { name, a, v, rounds }) {
  if (!s) return;
  for (const old of fxOf(s).filter(x => x.nome === name)) removeEffect(s, old.id, 'replaced');       // the same effect twice does not add up
  const id = rid(), r = roundNow();
  const flat = a === 'ac' && /^[+-]?\d+$/.test(String(v).trim()) ? parseInt(v, 10) : null;      // a plain number on the AC goes to «Temp. AC»
  if (flat != null) tempAcAdd(s, flat);
  const fx = fxOf(s); fx.push({ id, nome: name, ...(flat != null ? { ac: flat } : {}), ...(rounds > 0 && r != null ? { fine: r + Math.floor(rounds) } : {}) });
  s.f.vautoFx = JSON.stringify(fx);
  if (flat == null) { const mods = J(s, 'avMod', []); mods.push({ id: 'vauto-' + id, a, v: String(v), on: true, temp: true, nota: '⏱ ' + name }); saveJ(s, 'avMod', mods); }
  say(`✨ ${s.name}`, t('fx.on', { n: name, m: `${t('mod.' + a)} ${v}` }) + (flat != null ? ` (${t('fx.tempac')})` : '') + (rounds > 0 && r != null ? ' ' + t('cond.rounds', { n: Math.floor(rounds) }) : ''), !cfg('publicResults'));
}
export function removeEffect(s, id, why) {
  const fx = fxOf(s), f = fx.find(x => x.id === id); if (!f) return;
  s.f.vautoFx = JSON.stringify(fx.filter(x => x.id !== id));
  if (f.ac != null) tempAcRemove(s, f.ac);
  saveJ(s, 'avMod', J(s, 'avMod', []).filter(m => m.id !== 'vauto-' + id));
  if (why !== 'replaced') say(`✨ ${s.name}`, t(why === 'expired' ? 'fx.expired' : 'fx.off', { n: f.nome }), !cfg('publicResults'));
}

/** Called on every change of turn: what ends now. `round` and the sheet whose turn starts (or null). */
export function expire(round, turnSheetId) {
  if (!cfg('autoExpire') || round == null) return;
  for (const s of sheets) {
    for (const c of condsOf(s)) if (c.fine != null && (round > c.fine || (round === c.fine && turnSheetId === s.id))) removeCond(s, c.c, 'expired');
    for (const f of fxOf(s)) if (f.fine != null && (round > f.fine || (round === f.fine && turnSheetId === s.id))) removeEffect(s, f.id, 'expired');
  }
}

// ---------- labels on the tokens (every 0.7 s: cheap, and it survives the table redrawing tokens) ----------
// Each condition / effect: an icon, and next to it the rounds left (it goes down by itself with the turns).
// A click opens a small card with the description.
const STYLE_FLAG = 'vauto-badges';
const entriesOf = s => [
  ...(s.f.conc ? [{ kind: 'conc', key: 'conc', icon: '🧠', name: `${t('conc.label')}${s.f.vautoConc ? ': ' + s.f.vautoConc : ''}`, fine: null, desc: t('conc.desc') }] : []),
  ...condsOf(s).map(c => ({ kind: 'cond', key: c.c, icon: condIcon(c.c), name: condLabel(c.c), fine: c.fine, desc: t('cd.' + c.c) })),
  ...J(s, 'avMod', []).filter(m => String(m.id || '').startsWith('vaura-')).map(m => ({ kind: 'aura', key: m.id, icon: '◌', name: String(m.nota || '').replace(/^◌\s*/, ''), fine: null, desc: t('aura.desc', { m: `${m.a} ${m.v}` }) })),
  ...fxOf(s).map(f => ({ kind: 'fx', key: f.id, icon: '✨', name: f.nome, fine: f.fine, desc: t('fx.desc', { m: (J(s, 'avMod', []).find(m => m.id === 'vauto-' + f.id) || {}).v || '' }) }))
];
export const roundsLeft = e => { const r = roundNow(); return e.fine != null && r != null ? Math.max(0, e.fine - r) : null; };
// the same icons in the turn order (the table in the turns panel and the list of the top bar)
function rowSheet(r) { if (!r) return null; if (r.sheet) return sheetById(r.sheet); const el = r.pid && tokens().find(e => e.dataset.pid === r.pid); return el ? sheetOfToken(el) : null; }
function paintRow(host, r, now) {
  const s = rowSheet(r), list = s ? entriesOf(s) : [];
  const sig = list.map(e => e.key + e.name + (e.fine ?? '')).join('|') + '@' + now + lang();
  let box = host.querySelector(':scope > .vauto-tb');
  if (!list.length) { if (box) box.remove(); return; }
  if (box && box.dataset.sig === sig) return;
  if (!box) { box = document.createElement('span'); box.className = 'vauto-tb'; box.dataset.noi18n = ''; host.appendChild(box); }
  box.dataset.sig = sig; box.textContent = '';
  for (const e of list) {
    const b = document.createElement('span'); b.className = 'vb';
    const n = roundsLeft(e);
    b.title = e.name + (n != null ? ` · ${n} ${t('round')}` : '');
    const i = document.createElement('i'); i.textContent = e.icon; b.appendChild(i);
    if (n != null) { const c = document.createElement('b'); c.textContent = n; b.appendChild(c); }
    b.addEventListener('click', ev => { ev.stopPropagation(); openInfo(s, e, b); });
    box.appendChild(b);
  }
}
function paintTurnOrder(now) {
  const T = turnState(); if (!T || !T.righe) return;
  for (const tr of document.querySelectorAll('#turniTab tbody tr')) { const r = T.righe.find(x => x.id === tr.dataset.id); const host = tr.querySelector('td.tnNome'); if (r && host) paintRow(host, r, now); }
  document.querySelectorAll('#turniBarra .tbLista li').forEach((li, i) => { if (T.righe[i]) paintRow(li, T.righe[i], now); });
}
export function paintBadges() {
  const now = roundNow();
  paintTurnOrder(now);
  for (const el of tokens()) {
    const s = sheetOfToken(el), list = s ? entriesOf(s) : [];
    let box = el.querySelector(':scope > .' + STYLE_FLAG);
    if (!list.length) { if (box) box.remove(); continue; }
    if (!box) { box = document.createElement('div'); box.className = STYLE_FLAG; box.dataset.noi18n = ''; el.appendChild(box); }
    const sig = list.map(e => e.key + e.name + (e.fine ?? '')).join('|') + '@' + now + lang();
    if (box.dataset.sig === sig) continue;
    box.dataset.sig = sig;
    box.textContent = '';
    for (const e of list) {
      const b = document.createElement('span'); b.className = 'vb';
      const n = roundsLeft(e);
      b.title = e.name + (n != null ? ` · ${n} ${t('round')}` : '');
      const i = document.createElement('i'); i.textContent = e.icon; b.appendChild(i);
      if (n != null) { const c = document.createElement('b'); c.textContent = n; b.appendChild(c); }
      b.addEventListener('pointerdown', ev => ev.stopPropagation());
      b.addEventListener('click', ev => { ev.stopPropagation(); openInfo(s, e, b); });
      box.appendChild(b);
    }
  }
}
let info = null;
export function closeInfo() { if (info) info.remove(); info = null; }
function openInfo(s, e, anchor) {
  closeInfo();
  const n = roundsLeft(e), r = anchor.getBoundingClientRect();
  info = document.createElement('div'); info.className = 'vauto-info'; info.dataset.noi18n = '';
  const h = document.createElement('b'); h.textContent = `${e.icon} ${e.name} · ${s.name}`;
  const d = document.createElement('p'); d.textContent = e.desc;
  const m = document.createElement('p'); m.className = 'va-muted';
  m.textContent = e.kind === 'aura' ? t('aura.info') : n != null ? t('info.left', { n }) : (e.fine != null ? t('info.turnsoff') : t('info.nolimit'));
  const row = document.createElement('div'); row.className = 'va-row';
  const close = document.createElement('button'); close.type = 'button'; close.textContent = t('close'); close.onclick = closeInfo;
  row.appendChild(close);
  if (e.kind !== 'aura' && (typeof isMaster !== 'function' || isMaster())) {
    const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = t('info.remove');
    rm.onclick = () => { if (e.kind === 'cond') removeCond(s, e.key); else if (e.kind === 'conc') { s.f.conc = ''; s.f.vautoConc = ''; touched(s); } else removeEffect(s, e.key); closeInfo(); paintBadges(); };
    row.appendChild(rm);
  }
  info.append(h, d, m, row);
  document.body.appendChild(info);
  info.style.left = Math.max(8, Math.min(innerWidth - 280, r.left)) + 'px';
  info.style.top = Math.min(innerHeight - 200, r.bottom + 6) + 'px';
}
export function startBadges() {
  every(700, paintBadges); paintBadges();
  const away = ev => { if (info && !info.contains(ev.target)) closeInfo(); };
  document.addEventListener('pointerdown', away, true); ctx.cleanups.push(() => document.removeEventListener('pointerdown', away, true));
}
export function clearBadges() { closeInfo(); document.querySelectorAll('.vauto-tb').forEach(x => x.remove()); document.querySelectorAll('.' + STYLE_FLAG).forEach(x => x.remove()); }
