// ---------- Plugins: the registry (hooks everywhere) ----------
// Every function the table declares at the top level (about 400: rollExpr, addChat, netSend, showScene…)
// can be hooked by a plugin, without changing the code of that function:
//   before(...args)          → return nothing to go on, a new array of arguments, or { cancel: true, value }
//   replace(original, ...args) → do something else, calling original(...args) if you want
//   after(result, args)      → return nothing to keep the result, or a new result
// The functions keep their (Italian) names; a few have stable English aliases too (ALIASES), which are the
// names to prefer in plugins because they will not change. A hook is put on the global binding, so it is
// seen by every caller that looks the function up by name (almost all of them).
// Only full-access plugins can hook; sandboxed plugins get events (see loader.js).
(function () {
  'use strict';
  const BASE = window.__LIBRE_BASE_GLOBALS || new Set();
  const ALIASES = {
    'chat.add': 'addChat', 'chat.send': 'sendChat', 'chat.command': 'chatCommand', 'chat.render': 'renderChat',
    'dice.roll': 'rollDice', 'dice.rollExpression': 'rollExpr',
    'net.send': 'netSend', 'net.receive': 'netHandle', 'net.applyRole': 'applyRole',
    'scene.show': 'showScene', 'scene.switch': 'switchScene', 'scene.renderList': 'renderSceneUI',
    'board.render': 'render',
    'sheet.open': 'openSheet', 'sheet.renderList': 'renderSheetList'
  };
  const hooks = new Map();          // real name -> [{ owner, before, after, replace }]
  const originals = new Map();      // real name -> the function before any hook
  const wrappers = new Map();       // real name -> the wrapper put on window
  let onError = () => {};
  const stats = new Map();          // `${name}|${owner}` -> { name, owner, calls, ms, max, errors }
  function stat(name, owner) { const k = name + '|' + owner; let s = stats.get(k); if (!s) stats.set(k, s = { name, owner, calls: 0, ms: 0, max: 0, errors: 0 }); return s; }
  const timed = (name, h, fn) => { const s = stat(name, h.owner), t0 = performance.now(); try { return fn(); } catch (e) { s.errors++; throw e; } finally { const d = performance.now() - t0; s.calls++; s.ms += d; if (d > s.max) s.max = d; } };

  const realName = n => ALIASES[n] || n;
  const hookable = n => typeof window[n] === 'function' && !BASE.has(n) && !/^[A-Z]/.test(n) && n !== 'LIBRE';

  // ---------- il map maker: le sue funzioni non stanno su window; si agganciano come «mapmaker.<nome>» ----------
  // Un bersaglio per ogni map maker (quello nel tavolo e quello nella finestra a parte): { get, set, nomi, pronti }.
  const targets = new Set(), onTargets = new Set();
  const MM = 'mapmaker.';
  function wrapTarget(t, key) {
    const n = key.slice(MM.length), fn = t.get(n);
    if (typeof fn !== 'function' || t.originali.has(key)) return;    // i generatori compaiono quando il map maker si apre
    t.originali.set(key, fn);
    t.set(n, makeWrapper(key, fn));
  }
  function addTarget(t) {
    t.originali = new Map();
    targets.add(t);
    const wrapAll = () => { for (const key of hooks.keys()) if (key.startsWith(MM)) wrapTarget(t, key); };
    t.pronti = () => { for (const key of [...t.originali.keys()]) if (key.startsWith(MM + 'gen.')) t.originali.delete(key); wrapAll(); };
    wrapAll();
    for (const f of onTargets) { try { f(t); } catch (e) { onError(f.owner, e, 'mapmaker.ready'); } }
    return () => targets.delete(t);
  }
  /** fn(mm) per ogni map maker, di adesso e di dopo. */
  function onMapMaker(owner, fn) {
    const f = t => fn(t); f.owner = owner; onTargets.add(f);
    for (const t of targets) { try { f(t); } catch (e) { onError(owner, e, 'mapmaker.ready'); } }
    return () => onTargets.delete(f);
  }

  function makeWrapper(name, fisso) {
    const w = function (...args) {
      const list = hooks.get(name) || [];
      const original = fisso || originals.get(name);
      let a = args;
      for (const h of list) {
        if (!h.before) continue;
        try {
          const r = timed(name, h, () => h.before.apply(this, a));
          if (Array.isArray(r)) a = r;
          else if (r && r.cancel) return r.value;
        } catch (e) { onError(h.owner, e, name); }
      }
      let core = original;
      for (const h of list) {
        if (!h.replace) continue;
        const prev = core, self = this;
        core = function (...x) {
          try { return timed(name, h, () => h.replace.call(self, (...y) => prev.apply(self, y), ...x)); }
          catch (e) { onError(h.owner, e, name); return prev.apply(self, x); }
        };
      }
      let result = core.apply(this, a);
      for (const h of list) {
        if (!h.after) continue;
        try { const r = timed(name, h, () => h.after.call(this, result, a)); if (r !== undefined) result = r; }
        catch (e) { onError(h.owner, e, name); }
      }
      return result;
    };
    Object.defineProperty(w, 'name', { value: name });
    w.__libreOriginal = fisso || originals.get(name);
    return w;
  }

  function hook(name, owner, spec) {
    const n = realName(String(name));
    if (n.startsWith(MM)) {
      if (!spec || !(spec.before || spec.after || spec.replace)) throw new Error('hook needs before, after or replace');
      const short = n.slice(MM.length);
      if (targets.size && !short.startsWith('gen.') && ![...targets].some(t => typeof t.get(short) === 'function')) throw new Error(`no hookable function called «${name}»`);
      const h = { owner, before: spec.before, after: spec.after, replace: spec.replace };
      hooks.set(n, [...(hooks.get(n) || []), h]);
      for (const t of targets) wrapTarget(t, n);
      return () => remove(n, h);
    }
    if (!hookable(n) && !originals.has(n)) throw new Error(`no hookable function called «${name}»`);
    if (!spec || !(spec.before || spec.after || spec.replace)) throw new Error('hook needs before, after or replace');
    if (!originals.has(n)) {
      originals.set(n, window[n]);
      const w = makeWrapper(n);
      wrappers.set(n, w);
      window[n] = w;
    }
    const h = { owner, before: spec.before, after: spec.after, replace: spec.replace };
    hooks.set(n, [...(hooks.get(n) || []), h]);
    return () => remove(n, h);
  }
  function remove(n, h) {
    const left = (hooks.get(n) || []).filter(x => x !== h);
    if (left.length) { hooks.set(n, left); return; }
    hooks.delete(n);
    if (n.startsWith(MM)) { for (const t of targets) if (t.originali.has(n)) { t.set(n.slice(MM.length), t.originali.get(n)); t.originali.delete(n); } return; }
    if (window[n] === wrappers.get(n)) window[n] = originals.get(n);   // nobody else replaced it meanwhile
    originals.delete(n); wrappers.delete(n);
  }
  function unhookAll(owner) {
    for (const [n, list] of [...hooks]) for (const h of list) if (h.owner === owner) remove(n, h);
  }
  function list() {
    const names = Object.getOwnPropertyNames(window).filter(hookable);
    const mm = [...targets].flatMap(t => t.nomi().map(n => MM + n));
    return { aliases: { ...ALIASES }, descriptions: { ...DESCRIPTIONS }, functions: [...new Set([...names, ...originals.keys(), ...mm])].sort() };
  }
  /** Who hooks what (shown in the plugin manager's details). */
  function usage() {
    const out = {};
    for (const [n, l] of hooks) for (const h of l) (out[h.owner] = out[h.owner] || []).push(n);
    return out;
  }

  /** The hooks that are active, with how often they ran and how long they took (ms): for whoever writes a plugin. */
  function log() { return [...stats.values()].map(s => ({ ...s, ms: +s.ms.toFixed(2), max: +s.max.toFixed(2), avg: s.calls ? +(s.ms / s.calls).toFixed(3) : 0 })).sort((a, b) => b.ms - a.ms); }
  /** Short descriptions of the stable names (and what the events carry). */
  const DESCRIPTIONS = {
    'chat.add': 'a message is added to the chat (the message object)', 'chat.send': 'the player sends the text typed in the chat', 'chat.command': 'a /command is typed',
    'chat.render': 'the chat is redrawn', 'dice.roll': 'one die is rolled (sides)', 'dice.rollExpression': 'an expression such as 2d6+3 is rolled (expression, label)',
    'net.send': 'a message goes out to the game connection', 'net.receive': 'a message arrives from the game connection', 'net.applyRole': 'the role (master / player) is applied',
    'scene.show': 'a scene is shown', 'scene.switch': 'the table moves to another scene', 'scene.renderList': 'the list of scenes is redrawn', 'board.render': 'the map is redrawn',
    'sheet.open': 'a sheet is opened (id)', 'sheet.renderList': 'the list of sheets is redrawn',
    'spell.cast': 'event: a spell line is rolled or sent { sheet, name, level }', 'attack.rolled': 'event: an attack roll { by, label, total, rolls, mod, crit }',
    'damage.rolled': 'event: a damage roll { by, label, total, rolls, mod, types }', 'sheet.changed': 'event: a sheet field changed { id, name, fields }',
    'hp.changed': 'event: hit points changed { id, name, hp, hpMax, hpTemp, before }', 'slot.changed': 'event: a spell slot changed { id, name, level, used, total }',
    'mapmaker.opened': 'event: the map maker is open { window }', 'mapmaker.closed': 'event: the map maker is closed { window }', 'mapmaker.changed': 'event: the map was edited { project }', 'mapmaker.applied': 'event: the map was applied to a scene { scene }',
    'turn.changed': 'event: the turn or the round changed { on, round, current, order }', 'token.moved': 'event: a token stopped { id, name, x, y, sheet }'
  };
  const describe = name => DESCRIPTIONS[name] || (ALIASES[name] ? 'alias of ' + ALIASES[name] : null);

  window.LIBRE = window.LIBRE || {};
  window.LIBRE.registry = Object.freeze({ addTarget, onMapMaker, log, describe, descriptions: DESCRIPTIONS, hook, unhookAll, list, usage, aliases: ALIASES, setErrorHandler: f => { onError = f; } });
  // il map maker del tavolo si è caricato prima di questo file
  if (window.LibreMapMaker && window.LibreMapMaker.interni) addTarget(window.LibreMapMaker.interni);
})();
