// Shared state and small helpers. Nothing here knows the rules: it only reads the sheets, the tokens and the chat.
export const ctx = {
  vtt: null,
  targets: new Set(),        // pids of the tokens marked as targets
  cards: [],                 // the automation cards (attacks, saves, damage), newest first
  subs: new Set(),           // functions called when something changes (the panel redraws)
  timers: [],
  cleanups: []
};

export const DEFAULTS = {
  autoCompare: true,         // compare an attack with the target's AC as soon as it is rolled
  autoDamage: true,          // roll the damage by itself when the attack hits
  autoApply: true,           // apply the damage by itself when it is rolled
  autoSave: true,            // roll the saving throws of the targets by itself (spells with a save)
  boxes: true,               // the three boxes of the token: damage taken (red), max HP (green), current HP (blue)
  death: true,               // death saving throws for creatures of the party at 0 HP
  deathAll: false,           // ...and for every creature
  deathVis: 'public',        // how the roll is shown: public | hidden (whisper) | secret (GM only)
  anim: true,                // small animations: slash, projectile, burst, floating numbers
  links: true,               // lines and labels on the map: who targets whom
  hideAC: true,              // the public line says «hit»/«miss», not the AC number
  publicResults: true,       // hit/miss and saves are written for everybody (else: only the GM)
  condEffects: true,         // conditions change advantage/disadvantage
  proneAdv: true,            // attacks against a prone target have advantage (melee assumption)
  autoRecharge: true,        // resources tagged «(turn)» / «(recharge 5-6)» come back at the start of the turn
  autoExpire: true,          // effects and conditions with a duration end by themselves
  ftPerCell: 5               // for the areas: how many feet (or 1.5 m) a grid square is
};

export function init(vtt) {
  ctx.vtt = vtt;
  ctx.cfg = { ...DEFAULTS, ...(vtt.storage.get('cfg') || {}) };
}
export const cfg = k => ctx.cfg[k];
export function setCfg(k, v) { ctx.cfg[k] = v; ctx.vtt.storage.set('cfg', ctx.cfg); changed(); }
export const t = (k, v) => ctx.vtt.t(k, v);
export const lang = () => ctx.vtt.lang;

export function changed() { for (const f of ctx.subs) { try { f(); } catch (e) { console.error('[automazioni]', e); } } }
export const onChange = f => { ctx.subs.add(f); return () => ctx.subs.delete(f); };
export function every(ms, fn) { const id = setInterval(() => { try { fn(); } catch (e) { console.error('[automazioni]', e); } }, ms); ctx.timers.push(id); return id; }

// ---------- who is who ----------
export const isGM = () => typeof isMaster === 'function' && isMaster();
/** On a player's table (network game, not the GM). */
export const isPlayer = () => !isGM() && typeof netAs === 'function' && !!netAs();
/** The sheets this person plays: all of them for the GM, their own for a player. */
export const mineSheet = s => !!s && (isGM() || (isPlayer() && typeof schedaMia === 'function' && schedaMia(s)));
export const sheetById = id => id ? sheets.find(s => s.id === id) : null;
export const sheetByName = n => { const k = String(n || '').trim().toLowerCase(); return k ? sheets.find(s => String(s.name).trim().toLowerCase() === k) : null; };
export const tokens = () => [...world.querySelectorAll('.photo')].filter(e => !e._shape);
/** The tokens the GM can see and act on: the «tokens» layer (not the map, not the hidden layer). */
export const visibleTokens = () => tokens().filter(e => (e.dataset.layer || 'tokens') === 'tokens');
export function pidOf(el) { if (!el.dataset.pid) el.dataset.pid = (typeof uid === 'function' ? uid() : Math.random().toString(36).slice(2, 10)); return el.dataset.pid; }
export const tokenByPid = pid => tokens().find(e => e.dataset.pid === pid) || null;
export const sheetOfToken = el => el && el.dataset.sheet ? sheetById(el.dataset.sheet) : null;
export const tokenName = el => (sheetOfToken(el) || {}).name || el.dataset.name || t('token');
export const tokenOfSheet = s => s && s.id && tokens().find(e => e.dataset.sheet === s.id) || null;
export const selectedTokens = () => (typeof selection !== 'undefined' ? selection : []).filter(e => e && e.classList && e.classList.contains('photo') && !e._shape);
const num = (el, k) => parseFloat(el.style[k]) || 0;
export const centerOf = el => ({ x: num(el, 'left') + num(el, 'width') / 2, y: num(el, 'top') + num(el, 'height') / 2 });
export const cellPx = () => (typeof grid !== 'undefined' && grid.size) || 50;

// ---------- sheet fields as JSON (so they are saved and sent like any other field) ----------
export const J = (s, k, def) => { try { const v = JSON.parse(s.f[k] || ''); return v ?? def; } catch { return def; } };
export function saveJ(s, k, v) { s.f[k] = JSON.stringify(v); touched(s); }
export function touched(s) {
  if (typeof schedaCambiata === 'function') schedaCambiata(s);
  try { dispatchEvent(new CustomEvent('libre-scheda-aggiornata', { detail: { id: s.id } })); } catch {}
  if (typeof updateTokenBars === 'function') { try { updateTokenBars(); } catch {} }
  changed();
}

// ---------- chat ----------
/** A rule line in chat. Public (everybody) or only for the GM. */
export function say(title, text, onlyGM) {
  addChat({ kind: 'rule', title, text, ...(onlyGM ? { soloMaster: true } : {}) });
}
export const sayPublic = (title, text) => say(title, text, !cfg('publicResults'));

// ---------- numbers from the sheets ----------
/** The AC without any temporary value: the AC box, or the one worked out from the sheet. */
export const baseAC = s => String(s.f.ac ?? '').trim() !== '' ? iv(s.f.ac) : (typeof caSenzaArmatura === 'function' ? caSenzaArmatura(s) : 10 + abMod(s, 'dex'));
/** The AC an attack is compared with: the «Temp. AC» box, when it is filled, is the AC in force now. */
export function armorClass(s) {
  const temp = String(s.f.actemp ?? '').trim();
  return (temp !== '' ? iv(temp) : baseAC(s)) + (typeof avanzBonus === 'function' ? avanzBonus(s, 'ac') : 0);
}
export const ABIL_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const ABIL_FULL = {
  str: /forza|strength/i, dex: /destrezza|dexterity/i, con: /costituzione|constitution/i,
  int: /intelligenza|intelligence/i, wis: /saggezza|wisdom/i, cha: /carisma|charisma/i
};
// the short forms only count when the text is a short label («DES», «Tiro salvezza SAG»): in a sentence «for», «con», «int» are just words
const ABIL_SHORT = { str: /\b(for|str)\b/i, dex: /\b(des|dex)\b/i, con: /\b(cos|con)\b/i, int: /\b(int)\b/i, wis: /\b(sag|wis)\b/i, cha: /\b(car|cha)\b/i };
export function abilityIn(text) {
  const x = String(text || '');
  let best = null;
  for (const k of ABIL_KEYS) { const m = ABIL_FULL[k].exec(x); if (m && (!best || m.index < best.i)) best = { k, i: m.index }; }
  if (best) return best.k;
  if (x.trim().length <= 24) for (const k of ABIL_KEYS) if (ABIL_SHORT[k].test(x)) return k;
  return '';
}
export const abilityName = k => { const a = ABIL.find(x => x[0] === k); return a ? (lang() === 'en' ? ({ str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' })[k] : a[2]) : k; };
export const damageType = txt => (typeof avanzTipoDanno === 'function' ? avanzTipoDanno(txt) : '');
export const rid = () => Math.random().toString(36).slice(2, 9);
export const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const turnState = () => (typeof settings !== 'undefined' && settings.turni) || null;
