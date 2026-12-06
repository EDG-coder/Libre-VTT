// ---------- Plugins: stable events and data of the game ----------
// A plugin should not hook internal functions (their names change). Here are the events with a fixed name and
// a small read/write API on sheets, tokens and turns, both with a stable shape. The table's code is only
// listened to (never changed): if an internal name disappears, the event stops and a notice is logged once.
//
// Events (all but chat.message / scene.changed need the permission «game.read» in a sandbox):
//   spell.cast      { sheet, name, level? }              a spell line is rolled or sent to the chat
//   attack.rolled   { by, label, total, rolls, mod, crit }  a roll whose label is an attack
//   damage.rolled   { by, label, total, rolls, mod, types } a damage roll (types: [{ type, total }])
//   sheet.changed   { id, name, fields: [names] }          a field of a sheet changed (here, or from the network)
//   hp.changed      { id, name, hp, hpMax, hpTemp, before } the hit points of a sheet changed
//   slot.changed    { id, name, level, used, total }        a spell slot was spent or recovered
//   turn.changed    { on, round, current: {id,name}|null, order: [{id,name}] }
//   token.moved     { id, name, x, y, sheet }               a token stopped somewhere new
(function () {
  'use strict';
  const L = window.LIBRE = window.LIBRE || {};
  const emit = (name, data) => { try { if (L.plugEmit) L.plugEmit(name, data); } catch (e) { console.error('[plugin events]', name, e); } };
  const iv = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; };
  const plain = v => JSON.parse(JSON.stringify(v));
  const have = n => typeof window[n] === 'function';
  const warned = new Set();
  const warnOnce = what => { if (!warned.has(what)) { warned.add(what); console.warn('[LIBRE VTT plugin events] cannot follow «' + what + '»: this version of the table changed it'); } };

  // ---------- sheets: a stable view ----------
  const allSheets = () => (typeof sheets !== 'undefined' && Array.isArray(sheets)) ? sheets : [];
  const sheetById = id => allSheets().find(s => s.id === id);
  function slotsOf(s) {
    const out = {};
    for (let n = 1; n <= 9; n++) { const total = iv(s.f['sl' + n + 't']); if (total > 0) out[n] = { total, used: Math.min(total, iv(s.f['sl' + n + 'u'])) }; }
    return out;
  }
  function spellsOf(s) {
    const out = [];
    for (const k of Object.keys(s.f)) {
      const m = /^sp(\d)_(\d+)$/.exec(k);
      if (!m || !String(s.f[k] || '').trim()) continue;
      const body = typeof bodyKey === 'function' ? String(s.f[bodyKey(k)] || '') : '';
      out.push({ level: +m[1], key: k, name: String(s.f[k]).trim(), description: body, concentration: !!s.f[k + '_conc'] });
    }
    return out.sort((a, b) => a.level - b.level || a.key.localeCompare(b.key, undefined, { numeric: true }));
  }
  function sheetView(s) {
    return { id: s.id, name: s.name || '', hp: iv(s.f.hp), hpMax: iv(s.f.hpmax), hpTemp: iv(s.f.hpt), slots: slotsOf(s) };
  }
  // after a change made from here: save, send to the network and redraw the open sheet
  function touched(s) {
    if (typeof schedaCambiata === 'function') schedaCambiata(s); else if (typeof scheduleSheets === 'function') scheduleSheets();
    const w = typeof wins !== 'undefined' && wins.get && wins.get(s.id);
    if (w && w._body) {
      if (typeof recalc === 'function') { try { recalc(w._body, s); } catch {} }
      for (const el of w._body.querySelectorAll('[data-f]')) {
        if (el === document.activeElement) continue;
        if (el.type === 'checkbox') el.checked = !!s.f[el.dataset.f]; else el.value = s.f[el.dataset.f] ?? '';
      }
    }
    if (typeof updateTokenBars === 'function') updateTokenBars();
    schedule();
  }
  const mine = s => { if (typeof isMaster !== 'function' || isMaster()) return true; return !!(s && (s._access === 'rw' || (typeof NET !== 'undefined' && NET.me && s.owner === NET.me.token) || s._mia)); };

  // The plugin's own space inside a sheet: one field per plugin, «plg:<id>», JSON. It travels with the sheet
  // (save, export, network) like any other field, and no other plugin touches it.
  const SPACE = id => 'plg:' + id;
  function spaceGet(sheetId, pid, key) {
    const s = sheetById(sheetId); if (!s) return undefined;
    let o = {}; try { o = JSON.parse(s.f[SPACE(pid)] || '{}') || {}; } catch {}
    return key === undefined ? plain(o) : (o[key] === undefined ? undefined : plain(o[key]));
  }
  function spaceSet(sheetId, pid, key, value) {
    const s = sheetById(sheetId); if (!s) throw new Error('no sheet ' + sheetId);
    if (!mine(s)) throw new Error('this sheet is not yours');
    let o = {}; try { o = JSON.parse(s.f[SPACE(pid)] || '{}') || {}; } catch {}
    if (value === undefined) delete o[key]; else o[String(key)] = plain(value);
    const t = JSON.stringify(o);
    if (t.length > 20000) throw new Error('too much data for a sheet (20 KB per plugin)');
    if (Object.keys(o).length) s.f[SPACE(pid)] = t; else delete s.f[SPACE(pid)];
    touched(s);
  }

  // ---------- tokens and turns ----------
  const tokenEls = () => (typeof world !== 'undefined' && world) ? [...world.querySelectorAll('.photo')].filter(el => !el._shape && (el.dataset.layer || 'tokens') === 'tokens') : [];
  const tokenView = el => ({
    id: el.dataset.pid || '', name: el.dataset.name || (el.dataset.sheet && (sheetById(el.dataset.sheet) || {}).name) || '',
    x: Math.round(parseFloat(el.style.left) || 0), y: Math.round(parseFloat(el.style.top) || 0), sheet: el.dataset.sheet || null
  });
  function turnState() {
    let t = null;
    try { t = (typeof settings !== 'undefined' && settings.turni && (typeof isMaster !== 'function' || isMaster())) ? settings.turni : (window.__turniVisti || null); } catch {}
    if (!t || !t.on) return { on: false, round: t && t.round || 1, current: null, order: [] };
    const order = (t.righe || []).map(r => ({ id: r.id, name: r.nome }));
    const c = (t.righe || [])[t.cur];
    return { on: true, round: t.round, current: c ? { id: c.id, name: c.nome } : null, order };
  }

  // ---------- following the game ----------
  // sheets: compare with the last view after a short pause (a field typed, a slot clicked, a network update)
  let snap = new Map(), timer = 0, firstDone = false;
  const snapOf = s => JSON.stringify(s.f || {});
  function tick() {
    timer = 0;
    const now = new Map();
    for (const s of allSheets()) {
      const j = snapOf(s); now.set(s.id, j);
      const before = snap.get(s.id);
      if (before === undefined || before === j || !firstDone) continue;
      let a = {}, b = s.f;
      try { a = JSON.parse(before); } catch {}
      const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => String(a[k] ?? '') !== String(b[k] ?? '') && !k.startsWith('plg:'));
      const own = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => k.startsWith('plg:') && String(a[k] ?? '') !== String(b[k] ?? ''));
      if (!fields.length && !own.length) continue;
      const v = sheetView(s);
      if (fields.length) emit('sheet.changed', { id: s.id, name: s.name || '', fields });
      if (fields.some(k => k === 'hp' || k === 'hpmax' || k === 'hpt')) emit('hp.changed', { ...v, before: iv(a.hp) });
      for (const k of fields) {
        const m = /^sl(\d)[tu]$/.exec(k);
        if (m && v.slots[+m[1]]) emit('slot.changed', { id: s.id, name: s.name || '', level: +m[1], used: v.slots[+m[1]].used, total: v.slots[+m[1]].total });
      }
    }
    snap = now; firstDone = true;
  }
  function schedule() { if (!timer) timer = setTimeout(tick, 250); }

  // tokens: the style of the world changes while dragging; one event when it stops
  let tokPos = new Map(), tokTimer = 0, tokFirst = false;
  function tokTick() {
    tokTimer = 0;
    const now = new Map();
    for (const el of tokenEls()) {
      const v = tokenView(el); if (!v.id) continue;
      now.set(v.id, v.x + ',' + v.y);
      const was = tokPos.get(v.id);
      if (tokFirst && was !== undefined && was !== v.x + ',' + v.y) emit('token.moved', v);
    }
    tokPos = now; tokFirst = true;
  }

  // turns: remember the last turn state and compare
  let lastTurn = '';
  function turnTick() {
    const t = turnState(), j = JSON.stringify([t.on, t.round, t.current && t.current.id]);
    if (lastTurn && j !== lastTurn) emit('turn.changed', t);
    lastTurn = j;
  }

  function follow() {
    const REG = L.registry;
    const after = (name, fn) => {
      if (!REG || !have(name)) return warnOnce(name);
      try { REG.hook(name, '__libre-events', { after: fn }); } catch { warnOnce(name); }
    };
    // spells: the two functions every spell line goes through
    const cast = (s, k) => { try { const m = /^sp(\d)_/.exec(k || ''); emit('spell.cast', { sheet: s.id, name: String(s.f[k] || '').trim(), level: m ? +m[1] : null }); } catch {} };
    after('stdFire', (r, a) => cast(a[0], a[1]));
    // sends only (a roll already counted by stdFire has its own event through the chat)
    // chat: attack and damage rolls
    after('addChat', (r, a) => {
      const m = a[0]; if (!m || m.kind !== 'roll' || m.provvisorio) return;
      const label = String(m.label || '');
      const base = { by: m.by || '', label, total: m.total, rolls: Array.isArray(m.rolls) ? m.rolls.slice() : [], mod: m.mod || 0 };
      if (Array.isArray(m.parti) && m.parti.length || /(^|·\s*)(danni|damage|critical damage)\b/i.test(label)) emit('damage.rolled', { ...base, types: (m.parti || []).map(p => ({ type: p.tipo || '', total: p.total })) });
      else if (/(^|·\s*)(attacco|attack|per colpire|to hit)\b/i.test(label) || m.rif) emit('attack.rolled', { ...base, crit: !!m.crit || (m.rolls || []).includes(20) && m.sides === 20 });
    });
    // turns (master saves, players receive)
    after('scheduleBoardSave', turnTick);
    if (have('turniDaMondo')) after('turniDaMondo', (r, a) => { window.__turniVisti = a[0] || null; turnTick(); });
    // tokens and sheets: observe, never hook
    try {
      if (typeof world !== 'undefined' && world) new MutationObserver(() => { clearTimeout(tokTimer); tokTimer = setTimeout(tokTick, 200); }).observe(world, { attributes: true, attributeFilter: ['style'], subtree: true, childList: true });
    } catch { warnOnce('world'); }
    document.addEventListener('input', schedule, true);
    document.addEventListener('change', schedule, true);
    document.addEventListener('click', schedule, true);
    after('schedaCambiata', schedule);
    if (have('loadSheets')) after('loadSheets', () => { snap = new Map(); firstDone = false; schedule(); });
    setTimeout(() => { snap = new Map(allSheets().map(s => [s.id, snapOf(s)])); firstDone = true; tokTick(); turnTick(); }, 1500);
    setInterval(() => { if (document.hidden) return; schedule(); turnTick(); }, 3000);   // network updates that touch no event of the page
  }

  // ---------- the data API a plugin gets (full access: direct; sandbox: through the loader) ----------
  // Returns plain data only. Writers refuse on a sheet that is not the player's.
  function dataApi(pid) {
    return {
      sheets: {
        list: () => allSheets().map(sheetView),
        get: id => { const s = sheetById(id); return s ? { ...sheetView(s), spells: spellsOf(s), fields: plain(s.f) } : null; },
        spells: id => { const s = sheetById(id); return s ? spellsOf(s) : []; },
        spendSlot: (id, level) => {
          const s = sheetById(id); if (!s) throw new Error('no sheet ' + id);
          if (!mine(s)) throw new Error('this sheet is not yours');
          level = iv(level); const tot = iv(s.f['sl' + level + 't']), used = iv(s.f['sl' + level + 'u']);
          if (level < 1 || level > 9 || used >= tot) return false;
          s.f['sl' + level + 'u'] = String(used + 1); touched(s); return true;
        },
        recoverSlot: (id, level) => {
          const s = sheetById(id); if (!s) throw new Error('no sheet ' + id);
          if (!mine(s)) throw new Error('this sheet is not yours');
          level = iv(level); const used = iv(s.f['sl' + level + 'u']);
          if (level < 1 || level > 9 || used <= 0) return false;
          s.f['sl' + level + 'u'] = String(used - 1); touched(s); return true;
        },
        setHp: (id, hp) => {
          const s = sheetById(id); if (!s) throw new Error('no sheet ' + id);
          if (!mine(s)) throw new Error('this sheet is not yours');
          const max = iv(s.f.hpmax); let v = iv(hp); if (max > 0) v = Math.min(v, max); s.f.hp = String(Math.max(0, v)); touched(s); return true;
        },
        data: { get: (id, key) => spaceGet(id, pid, key), set: (id, key, value) => spaceSet(id, pid, key, value) }
      },
      tokens: { list: () => tokenEls().map(tokenView).filter(t => t.id) },
      turns: { get: turnState }
    };
  }

  L.plugData = { dataApi, events: ['spell.cast', 'attack.rolled', 'damage.rolled', 'sheet.changed', 'hp.changed', 'slot.changed', 'turn.changed', 'token.moved'] };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', follow); else follow();
})();
