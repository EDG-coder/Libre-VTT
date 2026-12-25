// ---------- Plugins: loading and applying them on the table ----------
// Which plugins to apply is decided in the home (⚙ › Plugin); the table asks the local server every few
// seconds (api/plugins) and follows: a plugin switched on is applied, one switched off is taken away,
// without reloading the page.
//
// Three states, as in the design: «downloaded» (the folder on disk), «loaded» (its files read and kept
// in memory here: CSS, code, translations) and «applied» (running on the table). Switching a plugin off
// brings it back to «loaded»: switching it on again is instant and reads nothing from disk.
//
// Code runs in one of two ways:
//   sandbox  an invisible <iframe> with no origin and no network (plugin-sandbox.html); it can only ask
//            for what its permissions allow (chat.read, chat.write, chat.commands, ui.buttons, ui.notify)
//   full     imported into this page, like LIBRE VTT's own code: it can hook any function (registry.js)
//            and touch anything. It is applied only after the two warnings in the home.
(function () {
  'use strict';
  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (x, k) => v && v[k] != null ? v[k] : x);
  const tr = (s, v) => (window.tr ? window.tr(s, v) : fill(s, v));
  const REG = window.LIBRE && window.LIBRE.registry;
  const lang = () => (window.LIBRE_I18N && window.LIBRE_I18N.lingua) || 'it';
  const PERM = { 'chat.write': 'chat.write', 'commands.add': 'chat.commands', 'ui.button': 'ui.buttons', 'ui.notify': 'ui.notify', 'storage.set': null };
  const PLUGIN_API = 1;         // the version of the API a plugin gets (manifest field «api»)
  const GAME_EVENTS = ['spell.cast', 'attack.rolled', 'damage.rolled', 'sheet.changed', 'hp.changed', 'slot.changed', 'turn.changed', 'token.moved', 'mapmaker.opened', 'mapmaker.closed', 'mapmaker.changed', 'mapmaker.applied'];
  const EVENT_PERM = { 'chat.message': 'chat.read', 'scene.changed': null };
  for (const n of GAME_EVENTS) EVENT_PERM[n] = 'game.read';
  EVENT_PERM['net.message'] = 'plugin.net';
  // what a sandboxed plugin can call to read or write the game: method -> [permission, path in plugData.dataApi]
  const DATA_CALLS = {
    'sheets.list': 'game.read', 'sheets.get': 'game.read', 'sheets.spells': 'game.read', 'sheets.data.get': 'game.read',
    'tokens.list': 'game.read', 'turns.get': 'game.read',
    'net.send': 'plugin.net',
    'sheets.spendSlot': 'game.write', 'sheets.recoverSlot': 'game.write', 'sheets.setHp': 'game.write', 'sheets.data.set': 'game.write'
  };

  const loaded = new Map();     // `${id}@${hash}` -> { info, css: <style>, code, strings, module }
  // the plugins the master of the game shared and this player accepted (js/plugins/condivisi.js): their files
  // are only in memory, they arrived through the game connection. id -> { info (fromMaster: true), files: Map }
  const received = new Map();
  let fullFromMaster = false;   // this table can run a full-access plugin of the master (the desktop app)
  const applied = new Map();    // id -> { key, info, frame?, listeners, buttons, commands, unhooks, errors }
  let lastList = '';

  // ---------- the little dock: plugin buttons, notices, the red badge for full access ----------
  let dock = null;
  function dockEl() {
    if (dock) return dock;
    dock = document.createElement('div');
    dock.id = 'pluginDock';
    dock.innerHTML = '<div class="plgBtns"></div><div class="plgNotes" aria-live="polite"></div>';
    document.body.appendChild(dock);
    return dock;
  }
  // i testi dei plugin passano dal filtro dei contenuti (salvo i plugin 16+ a cui chi gioca l'ha tolto): vedi modalita-bambino.js
  const filtra = (info, t) => (window.BAMBINO && info ? window.BAMBINO.testoPlugin(info.id, info.hash, t) : t);
  function notify(owner, text, info) {
    const n = document.createElement('div');
    n.className = 'plgNote';
    n.dataset.noi18n = '';
    n.textContent = filtra(info, (owner ? owner + ': ' : '') + String(text).slice(0, 300));
    dockEl().querySelector('.plgNotes').appendChild(n);
    setTimeout(() => n.remove(), 5000);
  }
  // The red dot: a few pixels in the top-left corner while a full-access plugin is applied, under
  // everything else (it never covers a button). It is hidden only with «/plugin pallino» typed in the chat
  // and confirmed by a click: both must be real input (isTrusted), so a plugin cannot switch it off by
  // calling functions or faking events. Its listeners are added here, before any plugin runs.
  const DOT_KEY = 'libre.plgDot';
  let dotOff = false;
  try { dotOff = localStorage.getItem(DOT_KEY) === '0'; } catch {}
  let dot = null;
  function dotEl() {
    if (dot && dot.isConnected) return dot;
    dot = document.createElement('div');
    dot.id = 'plgDot';
    dot.hidden = true;
    dot.setAttribute('role', 'img');
    document.body.appendChild(dot);
    return dot;
  }
  function refreshBadge() {
    const full = [...applied.values()].filter(a => a.info.access === 'full');
    const d = dotEl();
    d.hidden = !full.length || dotOff;
    const t = tr('Plugin con accesso completo applicati: {nomi}. Si gestiscono dalla rotellina della home.', { nomi: full.map(a => nameOf(a.info) + (a.info.fromMaster ? ' (' + tr('dal master') + ')' : '')).join(', ') });
    d.title = t;
    d.setAttribute('aria-label', t);
  }
  const chatLine = text => notify('', text);      // only on this screen: a chat line would reach the others
  function askHideDot() {
    if (document.getElementById('plgDotAsk')) return;
    const box = document.createElement('div');
    box.id = 'plgDotAsk';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const p = document.createElement('p');
    p.textContent = tr('Nascondere il pallino rosso che segnala i plugin con accesso completo? Si rimette con lo stesso comando.');
    const no = document.createElement('button'), yes = document.createElement('button');
    no.type = yes.type = 'button';
    no.textContent = tr('Lascialo');
    yes.textContent = tr('Nascondi');
    yes.className = 'plgDotYes';
    const row = document.createElement('div');
    row.append(no, yes);
    box.append(p, row);
    document.body.appendChild(box);
    box.tabIndex = -1;
    box.focus();                                   // not on a button: the Enter of the command would press it
    const close = () => box.remove();
    no.addEventListener('click', close);
    yes.addEventListener('click', e => {
      if (!e.isTrusted) return;                    // only a real click: a plugin's .click() does nothing
      close();
      dotOff = true;
      try { localStorage.setItem(DOT_KEY, '0'); } catch {}
      refreshBadge();
      chatLine(tr('Pallino dei plugin nascosto. Per rimetterlo scrivi /plugin pallino.'));
    });
    box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  }
  function dotCommand(e) {
    const input = document.getElementById('chatInput');
    if (!e.isTrusted || !input || !/^\/plugins?\s+(pallino|dot)$/i.test(input.value.trim())) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    input.value = '';
    input.style.height = '';
    if (dotOff) {
      dotOff = false;
      try { localStorage.removeItem(DOT_KEY); } catch {}
      refreshBadge();
      chatLine(tr('Pallino dei plugin di nuovo visibile.'));
    } else askHideDot();
  }
  {
    const input = document.getElementById('chatInput'), send = document.getElementById('chatSend');
    if (input) input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) dotCommand(e); }, true);
    if (send) send.addEventListener('click', dotCommand, true);
  }
  const nameOf = info => typeof info.name === 'string' ? info.name : (info.name && (info.name[lang()] || info.name.en || info.name.it || Object.values(info.name)[0])) || info.id;

  function reportError(id, err, where) {
    const a = applied.get(id);
    const msg = String(err && (err.message || err) || err);
    console.error(`[plugin ${id}]${where ? ' ' + where : ''}`, err);
    if (a) {
      a.errors.push(msg);
      if (a.errors.length === 1) notify(nameOf(a.info), tr('errore nel plugin: {msg}', { msg: msg.split('\n')[0] }));
    }
  }
  if (REG) REG.setErrorHandler((owner, e, name) => reportError(owner, e, 'hook ' + name));

  // ---------- events from the table, for every applied plugin ----------
  function emit(name, data) {
    for (const [id, a] of applied) {
      if (!a.subscribed.has(name)) continue;
      const need = EVENT_PERM[name];
      if (a.info.access === 'sandbox' && need && !a.info.permissions.includes(need)) continue;
      if (a.frame) a.frame.contentWindow && a.frame.contentWindow.postMessage({ type: 'event', name, data }, '*');
      else for (const fn of a.listeners.get(name) || []) { try { fn(data); } catch (e) { reportError(id, e, name); } }
    }
  }
  window.LIBRE = window.LIBRE || {};
  window.LIBRE.plugEmit = emit;
  const msgData = m => ({ kind: m.kind, text: m.text, label: m.label, total: m.total, rolls: m.rolls, sides: m.sides, mod: m.mod, by: m.by, secret: !!m.secret, provisional: !!m.provvisorio, id: m.id });
  // description of a command (shown in the chat suggestions): a string, or { description, usage }
  function descCmd(a, k, info) {
    if (!info) return;
    const o = typeof info === 'string' ? { description: info } : info;
    (a.cmdInfo = a.cmdInfo || new Map()).set(k, { desc: String(o.description || '').slice(0, 120), uso: String(o.usage || '').slice(0, 60) });
  }
  window.comandiPlugin = () => { const r = []; for (const [, a] of applied) for (const k of a.commands.keys()) { const i = a.cmdInfo && a.cmdInfo.get(k) || {}; r.push({ nome: k, desc: i.desc, uso: i.uso, plugin: nameOf(a.info) }); } return r; };

  // our own hooks, always on: they only report what happens
  function coreHooks() {
    if (!REG || coreHooks.done) return;
    coreHooks.done = true;
    try { REG.hook('addChat', '__libre', { after: (r, args) => { try { emit('chat.message', JSON.parse(JSON.stringify(msgData(args[0] || {})))); } catch {} } }); } catch {}
    try { REG.hook('switchScene', '__libre', { after: (r, args) => { emit('scene.changed', { id: args[0] }); } }); } catch {}
    try {
      REG.hook('chatCommand', '__libre', {
        replace: (original, text) => {
          const m = /^\/([\w.-]+)\s*([\s\S]*)$/.exec(String(text || '').trim());
          if (m) for (const [id, a] of applied) {
            if (!a.commands.has(m[1].toLowerCase())) continue;
            const data = { name: m[1], args: m[2], text };
            if (a.frame) a.frame.contentWindow.postMessage({ type: 'event', name: 'command', data }, '*');
            else { try { a.commands.get(m[1].toLowerCase())(m[2], text); } catch (e) { reportError(id, e, '/' + m[1]); } }
            return true;
          }
          return original(text);
        }
      });
    } catch {}
  }

  // ---------- what a plugin can do (shared by both kinds) ----------
  function storageOf(id) { try { return JSON.parse(localStorage.getItem('libre-plugin:' + id) || '{}') || {}; } catch { return {}; } }
  function saveStorage(id, obj) { try { localStorage.setItem('libre-plugin:' + id, JSON.stringify(obj).slice(0, 500000)); } catch {} }
  function addButton(a, { label, title, haptic }, onClick) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'plgBtn'; b.dataset.noi18n = '';
    b.textContent = filtra(a.info, String(label || '★').slice(0, 24));
    b.title = (title ? String(title).slice(0, 120) + ' · ' : '') + tr('plugin «{nome}»', { nome: nameOf(a.info) });
    const bid = a.info.id + ':' + (a.buttons.length + 1);
    if (haptic !== undefined && window.LibreAptico) window.LibreAptico.segna(b, haptic);
    b.onclick = () => onClick(bid);
    dockEl().querySelector('.plgBtns').appendChild(b);
    a.buttons.push(b);
    return bid;
  }
  function chatWrite(text, info) {
    if (typeof addChat !== 'function') return;
    const scrivi = () => addChat({ kind: 'text', text: String(text).slice(0, 4000) });
    if (window.BAMBINO && info) window.BAMBINO.saltaChat(info.id, info.hash, scrivi); else scrivi();
  }

  // ---------- the free channel between the plugins of the GM and of the players ----------
  // Only for a plugin the GM shares (and has applied) and a player accepted: the game server checks it too and
  // never looks inside. {topic, data} is at most 8 KB, JSON only. A message does not come back to who sent it.
  function netActive(id) {
    if (typeof NET === 'undefined' || !NET.on) return false;
    const a = applied.get(id);
    return !!a && (a.info.fromMaster || (typeof isMaster === 'function' ? isMaster() : true));
  }
  function netSend(id, topic, data, opts) {
    if (!netActive(id) || typeof intent !== 'function') return false;
    const to = opts && opts.to != null ? String(opts.to) : undefined;
    intent('plugin.msg', { plugin: id, topic: String(topic || '').slice(0, 60), data: data === undefined ? null : data, to });
    return true;
  }
  window.LIBRE.plugNetRicevi = m => {
    const a = applied.get(m && m.plugin); if (!a) return;
    const data = { topic: m.topic, data: m.data, by: m.by };
    if (a.frame) { if (a.subscribed.has('net.message') && a.info.permissions.includes(EVENT_PERM['net.message'])) a.frame.contentWindow.postMessage({ type: 'event', name: 'net.message', data }, '*'); }
    else for (const fn of a.listeners.get('net.message') || []) { try { fn(data); } catch (e) { reportError(a.info.id, e, 'net.message'); } }
  };

  // the API a full-access plugin receives
  function fullApi(a, strings) {
    const id = a.info.id;
    const store = storageOf(id);
    const D = window.LIBRE && window.LIBRE.plugData ? window.LIBRE.plugData.dataApi(id) : { sheets: {}, tokens: {}, turns: {} };
    const known = new Set(['chat.message', 'scene.changed', 'net.message', ...GAME_EVENTS]);
    return Object.freeze({
      id, access: 'full', api: PLUGIN_API, events: Object.freeze([...known]), get lang() { return lang(); },
      net: Object.freeze({
        get active() { return netActive(id); },
        send: (topic, data, opts) => netSend(id, topic, data, opts),
        on(topic, fn) { if (typeof fn !== 'function') return; a.subscribed.add('net.message'); a.listeners.set('net.message', [...(a.listeners.get('net.message') || []), d => { if (d.topic === topic) fn(d.data, d.by); }]); }
      }),
      sheets: Object.freeze(D.sheets), tokens: Object.freeze(D.tokens), turns: Object.freeze(D.turns),
      t: (key, vars) => fill(strings()[key] != null ? strings()[key] : key, vars),
      on(name, fn) { if (typeof fn !== 'function') return; if (!known.has(name)) notify(nameOf(a.info), tr('evento sconosciuto «{nome}»: questa versione di LIBRE VTT non lo conosce', { nome: name })); a.subscribed.add(name); a.listeners.set(name, [...(a.listeners.get(name) || []), fn]); },
      // a hook on a function that is gone does not stop the plugin: a clear notice, and a hook that does nothing
      hook: (name, spec) => {
        try { const off = REG.hook(name, id, spec); a.unhooks.push(off); return off; }
        catch (e) { notify(nameOf(a.info), tr('«{nome}» non esiste più in questa versione di LIBRE VTT: il plugin lavora senza', { nome: name })); console.warn('[plugin ' + id + '] hook ' + name, e); return () => {}; }
      },
      registry: REG,
      mapmaker: Object.freeze({ ready(fn) { if (typeof fn === 'function' && REG) a.unhooks.push(REG.onMapMaker(id, mm => { try { fn(mm); } catch (e) { reportError(id, e, 'mapmaker.ready'); } })); } }),
      chat: Object.freeze({ write: t => chatWrite(t, a.info) }),
      ui: Object.freeze({ notify: text => notify(nameOf(a.info), text, a.info), button: ({ label, title, haptic, onClick } = {}) => addButton(a, { label, title, haptic }, () => { try { onClick && onClick(); } catch (e) { reportError(id, e, 'button'); } }) }),
      commands: Object.freeze({ add: (name, fn, info) => { const k = String(name).replace(/^\//, '').toLowerCase(); a.commands.set(k, fn); descCmd(a, k, info); } }),
      storage: Object.freeze({ get: k => store[k], set: (k, v) => { store[k] = v; saveStorage(id, store); } }),
      // tocco aptico: qualunque tasto del tavolo (anche non del plugin) e colpetti a richiesta
      haptics: Object.freeze({
        set: (selector, how) => { const off = window.LibreAptico ? window.LibreAptico.regola(selector, how) : () => {}; a.unhooks.push(off); return off; },
        tap: how => { if (window.LibreAptico) window.LibreAptico.tocca(how); }
      }),
      onCleanup: fn => a.cleanups.push(fn)
    });
  }

  // requests from a sandbox
  function onSandboxMessage(e) {
    for (const [id, a] of applied) {
      if (!a.frame || e.source !== a.frame.contentWindow) continue;
      const m = e.data || {};
      const reply = (ok, value, error) => a.frame.contentWindow.postMessage({ type: 'reply', call: m.call, ok, value, error }, '*');
      if (m.type === 'ready') a.frame.contentWindow.postMessage({ type: 'load', id, code: a.code, permissions: a.info.permissions, lang: lang(), strings: a.strings(), storage: storageOf(id) }, '*');
      else if (m.type === 'error') reportError(id, m.message);
      else if (m.type === 'subscribe') a.subscribed.add(String(m.name));
      else if (m.type === 'call') {
        if (Object.prototype.hasOwnProperty.call(DATA_CALLS, m.method)) {
          const need = DATA_CALLS[m.method];
          if (!a.info.permissions.includes(need)) return reply(false, null, `permission «${need}» not declared in plugin.json`);
          try {
            if (m.method === 'net.send') return reply(true, netSend(id, m.args[0], m.args[1], m.args[2]));
            const D = window.LIBRE.plugData.dataApi(id), path = m.method.split('.');
            const fn = path.reduce((o, k) => o && o[k], D);
            return reply(true, JSON.parse(JSON.stringify(fn(...(m.args || [])) ?? null)));
          } catch (err) { return reply(false, null, String(err && err.message || err)); }
        }
        const need = PERM[m.method];
        if (need === undefined) return reply(false, null, 'unknown method ' + m.method);
        if (need && !a.info.permissions.includes(need)) return reply(false, null, `permission «${need}» not declared in plugin.json`);
        const [x, y] = m.args || [];
        try {
          if (m.method === 'chat.write') chatWrite(x, a.info);
          else if (m.method === 'ui.notify') notify(nameOf(a.info), x, a.info);
          else if (m.method === 'ui.button') return reply(true, addButton(a, x || {}, bid => a.frame.contentWindow.postMessage({ type: 'event', name: 'ui.click', data: bid }, '*')));
          else if (m.method === 'commands.add') { const k = String(x).replace(/^\//, '').toLowerCase(); a.commands.set(k, true); descCmd(a, k, y); }
          else if (m.method === 'storage.set') { const s = storageOf(id); s[x] = y; saveStorage(id, s); }
          reply(true, null);
        } catch (err) { reply(false, null, String(err)); }
      }
      return;
    }
  }
  addEventListener('message', onSandboxMessage);

  // ---------- load (into memory) ----------
  async function load(info) {
    const key = info.id + '@' + info.hash;
    if (loaded.has(key)) return loaded.get(key);
    const base = info.fromSite ? info.siteBase + 'archivio/' + encodeURIComponent(info.id) + '/' : 'plugins/' + encodeURIComponent(info.id) + '/';
    const rec = info.fromMaster ? received.get(info.id) : null;
    if (info.fromSite) await verifySite(info, base);          // the files are the ones the catalogue pinned, or nothing runs
    const get = rec
      ? async (f, as) => {                       // from memory: what the master sent (checked against its fingerprint)
        const b = rec.files.get(f); if (!b) throw new Error(f + ': 404');
        const t = new TextDecoder().decode(b);
        return as === 'json' ? JSON.parse(t) : /\.css$/i.test(f) ? cleanCss(t) : t;
      }
      : info.fromSite
        ? async (f, as) => {                     // from the website's catalogue, already checked against the pinned hash
          const t = siteFiles.get(info.id + '@' + info.hash).get(f); if (t == null) throw new Error(f + ': 404');
          return as === 'json' ? JSON.parse(t) : /\.css$/i.test(f) ? cleanCss(t) : t;
        }
        : async (f, as) => { const r = await fetch(base + f + '?v=' + info.hash.slice(0, 12), { cache: 'no-store' }); if (!r.ok) throw new Error(f + ': ' + r.status); return as === 'json' ? r.json() : r.text(); };
    const L = { info, strings: {} };
    await Promise.all((info.locales || []).map(async l => { try { L.strings[l] = await get('locales/' + l + '.json', 'json'); } catch {} }));
    if (info.style) {
      L.css = document.createElement('style');
      L.css.dataset.plugin = info.id;
      L.css.textContent = await get(info.style);
    }
    // modelli 3D dei dadi (.glb): file binari, restano in memoria e li prende dadi3d.js se la casella è accesa
    if (Array.isArray(info.dadi) && info.dadi.length) {
      L.dadi = [];
      for (const f of info.dadi.slice(0, 3)) {
        let buf;
        if (rec) { const b = rec.files.get(f); if (!b) throw new Error(f + ': 404'); buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
        else { const r = await fetch(base + f + '?v=' + info.hash.slice(0, 12), { cache: 'no-store' }); if (!r.ok) throw new Error(f + ': ' + r.status); buf = await r.arrayBuffer(); }
        L.dadi.push({ nome: f, buf });
      }
    }
    if (info.client && info.access === 'sandbox') L.code = await get(info.client);
    if (info.client && info.access === 'full') {
      if (rec && !fullFromMaster) throw new Error(tr('qui i plugin con accesso completo del master non si possono usare'));
      // the master's: from the copy in memory that this computer's LIBRE VTT keeps for the session (server.js)
      if (info.fromSite) L.module = await import(new URL(base + info.client, location.href).href + '?v=' + info.hash.slice(0, 12));
      else L.module = await import(rec ? '/plugins-ricevuti/' + encodeURIComponent(info.id) + '/' + info.hash + '/' + info.client
        : '/' + base + info.client + '?v=' + info.hash.slice(0, 12));
    }
    for (const k of [...loaded.keys()]) if (k.startsWith(info.id + '@')) loaded.delete(k);   // older versions out of memory
    loaded.set(key, L);
    return L;
  }

  // ---------- apply / take away ----------
  async function apply(info) {
    let L;
    try { L = await load(info); } catch (e) { console.error('[plugin ' + info.id + '] load', e); notify(nameOf(info), tr('non si carica: {msg}', { msg: e.message })); return; }
    const a = { key: info.id + '@' + info.hash, info, listeners: new Map(), subscribed: new Set(), buttons: [], commands: new Map(), unhooks: [], cleanups: [], errors: [] };
    a.strings = () => L.strings[lang()] || L.strings.en || L.strings.it || Object.values(L.strings)[0] || {};
    applied.set(info.id, a);
    if (L.css) applyCss();
    if (L.dadi && window.Dadi3D) for (const d of L.dadi) window.Dadi3D.modelli.aggiungi('plugin:' + info.id + ':' + d.nome, d.buf, d.nome, { daMaster: !!info.fromMaster, obbligatorio: !!info.required, etichetta: nameOf(info) + (info.dadi.length > 1 ? ' · ' + d.nome.replace(/^dadi\//, '').replace(/\.glb$/i, '') : '') });
    if (info.access === 'sandbox' && L.code) {
      a.code = L.code;
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts');
      f.setAttribute('aria-hidden', 'true');
      f.tabIndex = -1;
      f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
      f.src = 'plugin-sandbox.html';
      a.frame = f;
      document.body.appendChild(f);
    } else if (info.access === 'full' && L.module) {
      const start = L.module.activate || L.module.default;
      try {
        if (typeof start !== 'function') throw new Error('client.js must export a function activate(vtt)');
        await start(fullApi(a, a.strings));
      } catch (e) { reportError(info.id, e, 'activate'); }
    }
    refreshBadge();
  }
  async function takeAway(id) {
    const a = applied.get(id);
    if (!a) return;
    applied.delete(id);
    const L = loaded.get(a.key);
    if (a.frame) {
      try { a.frame.contentWindow.postMessage({ type: 'deactivate' }, '*'); } catch {}
      const f = a.frame; setTimeout(() => f.remove(), 400);
    }
    if (L && L.dadi && window.Dadi3D) for (const d of L.dadi) window.Dadi3D.modelli.rimuovi('plugin:' + id + ':' + d.nome);
    if (L && L.module && typeof L.module.deactivate === 'function') { try { await L.module.deactivate(); } catch (e) { console.error(e); } }
    for (const fn of a.cleanups) { try { fn(); } catch {} }
    for (const off of a.unhooks) { try { off(); } catch {} }
    if (REG) REG.unhookAll(id);
    a.buttons.forEach(b => b.remove());
    applyCss();
    refreshBadge();
  }
  // the CSS of the applied plugins, after the table's own, in the plugins' order (the last one wins)
  let order = [];
  function applyCss() {
    for (const L of loaded.values()) if (L.css && L.css.isConnected && !applied.has(L.info.id)) L.css.remove();
    for (const id of order) {
      const a = applied.get(id); if (!a) continue;
      const L = loaded.get(a.key);
      if (L && L.css) document.head.appendChild(L.css);       // appendChild moves it: the order follows the list
    }
  }


  // ---------- the website's catalogue (site/plugin/): what this browser chose with «Apply» ----------
  // On the website the plugins are not on this computer: the page /plugin/ saved the choice in localStorage
  // («libre-web-plugin»: id -> { hash }) and every time a game is opened the table asks the catalogue again
  // (catalogo.json and lista-nera.json, never cached): a plugin that was removed, blocked or changed stops
  // here at once. The files are fetched, their SHA-256 must be the one the catalogue pinned (the same
  // fingerprint as server/plugins.js), and only then they run.
  // Full access: a player gets it as chosen on the page (two warnings and the name typed there); the GM of
  // a game run from the website must also confirm here, typing the name of the campaign folder, because the
  // plugin could read and write it. Without that confirmation only sandbox and themes are applied.
  const siteFiles = new Map();       // `${id}@${hash}` -> Map(file -> text), checked
  const K_SITE = 'libre-web-plugin', K_SITE_MASTER = 'libre-web-plugin-master';
  const isMaster = () => !!window.LIBRE_WEB_MASTER;
  const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
  const sha256 = async text => { const d = await crypto.subtle.digest('SHA-256', text); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); };
  async function verifySite(info, base) {
    const key = info.id + '@' + info.hash;
    if (siteFiles.has(key)) return;
    if (!window.isSecureContext || !crypto.subtle) throw new Error(tr('serve una connessione sicura (https) per controllare il plugin'));
    const names = Array.isArray(info.fileList) ? info.fileList : [];
    const buf = await Promise.all(names.map(async f => { const r = await fetch(base + f.split('/').map(encodeURIComponent).join('/') + '?v=' + info.hash.slice(0, 12), { cache: 'no-store' }); if (!r.ok) throw new Error(f + ': ' + r.status); return new Uint8Array(await r.arrayBuffer()); }));
    const enc = new TextEncoder(), parts = [];
    names.forEach((f, i) => { parts.push(enc.encode(f + '\0'), buf[i], enc.encode('\0')); });
    const all = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
    let o = 0; for (const x of parts) { all.set(x, o); o += x.length; }
    if (await sha256(all) !== info.hash) throw new Error(tr('i file non corrispondono all\'impronta del catalogo: non li uso'));
    const dec = new TextDecoder(), m = new Map();
    names.forEach((f, i) => { if (/\.(json|js|css|md|txt|svg)$/i.test(f)) m.set(f, dec.decode(buf[i])); });
    siteFiles.set(key, m);
  }
  // the GM's confirmation for full access: type the name of the campaign folder
  const asked = new Set();
  function askMasterFolder(info, folder) {
    const key = info.id + '@' + info.hash;
    if (asked.has(key)) return;
    asked.add(key);
    const box = document.createElement('div');
    box.id = 'plgMasterAsk';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const h = document.createElement('p'), p1 = document.createElement('p'), inp = document.createElement('input'), row = document.createElement('div');
    h.style.fontWeight = '700'; h.textContent = tr('Plugin con accesso completo: «{nome}»', { nome: nameOf(info) });
    p1.textContent = tr('Stai conducendo dal sito: questo plugin ha gli stessi poteri di LIBRE VTT e potrebbe leggere e scrivere la cartella della campagna «{cartella}». Per applicarlo scrivi il nome di quella cartella.', { cartella: folder.nome });
    inp.type = 'text'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', tr('Nome della cartella della campagna'));
    const no = document.createElement('button'), yes = document.createElement('button');
    no.type = yes.type = 'button'; no.textContent = tr('Non applicare'); yes.textContent = tr('Applica'); yes.className = 'plgDotYes'; yes.disabled = true;
    row.append(no, yes); box.append(h, p1, inp, row);
    document.body.appendChild(box); inp.focus();
    inp.addEventListener('input', () => { yes.disabled = inp.value.trim() !== folder.nome; });
    no.addEventListener('click', () => box.remove());
    yes.addEventListener('click', e => {
      if (!e.isTrusted || inp.value.trim() !== folder.nome) return;
      const c = lsGet(K_SITE_MASTER); c[info.hash] = folder.nome;
      try { localStorage.setItem(K_SITE_MASTER, JSON.stringify(c)); } catch {}
      box.remove(); asked.delete(key); lastList = ''; sync();
    });
  }
  async function siteList() {
    const chosen = lsGet(K_SITE);
    if (!Object.keys(chosen).length) return [];
    let cat = [], black = [], siteBase = null;
    const bases = [];
    try { const j = await fetch('../plugin-base.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null); if (j && /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/i.test(String(j.url || ''))) bases.push(j.url.replace(/\/+$/, '') + '/'); } catch {}
    bases.push(new URL('../plugin/', location.href).href);              // the copy inside the site itself
    for (const b of bases) {
      try {
        const [c, n] = await Promise.all([
          fetch(b + 'catalogo.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject()),
          fetch(b + 'lista-nera.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : { blocked: [] }).catch(() => ({ blocked: [] }))
        ]);
        cat = Array.isArray(c.plugins) ? c.plugins : []; black = Array.isArray(n.blocked) ? n.blocked : []; siteBase = b; break;
      } catch {}
    }
    if (siteBase === null) return null;              // no catalogue (offline): leave what runs as it is
    const out = [];
    for (const p of cat) {
      const pick = chosen[p.id];
      if (!pick || pick.hash !== p.hash) continue;                                      // not chosen, or changed since: choose again on /plugin/
      if (black.some(x => x && x.id === p.id && (!x.hash || x.hash === p.hash))) continue;
      const info = { id: p.id, name: p.name, description: p.description, version: p.version, hash: p.hash, access: p.access, permissions: p.permissions || [],
        style: p.style, client: p.client, locales: p.locales || [], fileList: p.fileList || [], fromSite: true, siteBase };
      if (info.access === 'full' && isMaster()) {
        const folder = window.LIBRE_WEB_CARTELLA && window.LIBRE_WEB_CARTELLA();
        if (!folder) continue;                                                           // the campaign is not open yet: it will be asked then
        if (lsGet(K_SITE_MASTER)[p.hash] !== folder.nome) { askMasterFolder(info, folder); continue; }
      }
      out.push(info);
    }
    return out;
  }

  // ---------- follow the home ----------
  let busy = false, again = false;
  async function sync() {
    if (busy) { again = true; return; }
    busy = true;
    try {
      // on the website there is no LIBRE VTT on this computer: the catalogue's plugins chosen in this browser, and the master's
      let list = [];
      if (window.LIBRE_WEB) {
        const s = await siteList();
        if (s === null) list = [...applied.values()].filter(a => a.info.fromSite).map(a => a.info);   // offline: keep them
        else list = s;
      } else {
        let j = null;
        try { const r = await fetch('api/plugins', { cache: 'no-store' }); if (r.ok) j = await r.json(); } catch {}
        if (!j && !received.size && ![...applied.values()].some(a => a.info.fromMaster)) return;
        if (j) { list = Array.isArray(j.plugins) ? j.plugins : []; fullFromMaster = !!j.ricevutiPieni; }
      }
      // the master's plugins come after this computer's ones; with the same id, the master's version wins
      list = list.filter(p => !received.has(p.id)).concat([...received.values()].map(x => x.info));
      const sig = JSON.stringify(list.map(p => p.id + '@' + p.hash + (p.fromMaster ? '@m' : p.fromSite ? '@s' : '')));
      if (sig === lastList) return;
      lastList = sig;
      coreHooks();
      const want = new Map(list.map(p => [p.id, p]));
      for (const [id, a] of [...applied]) if (!want.has(id) || want.get(id).hash !== a.info.hash) await takeAway(id);
      order = list.map(p => p.id);
      for (const p of list) if (!applied.has(p.id)) await apply(p);
      applyCss();
    } catch {} finally { busy = false; if (again) { again = false; sync(); } }
  }
  // CSS from the master: the same cleaning the server does for this computer's plugins (condiviso/css-pulito.js)
  const cleanCss = t => window.CSS_PULITO.pulisci(t);
  window.LIBRE = window.LIBRE || {};
  if (new URLSearchParams(location.search).has('noplugins')) { window.LIBRE.plugins = { disabled: true }; return; }
  sync();
  if (!window.LIBRE_WEB) setInterval(() => { if (!document.hidden) sync(); }, 4000);   // a scheda nascosta non si chiede niente
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  addEventListener('focus', sync);
  addEventListener('libre-cartella', () => { lastList = ''; sync(); });          // the GM opened the campaign (website)
  addEventListener('storage', e => { if (e.key === 'libre-web-plugin') sync(); });  // chosen or removed in another tab
  if (window.LIBRE_WEB) setInterval(() => { if (!document.hidden) sync(); }, 300000);  // the catalogue again every 5 minutes
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

  window.LIBRE = window.LIBRE || {};
  window.LIBRE.plugins = Object.freeze({
    applied: () => [...applied.values()].map(a => ({ id: a.info.id, version: a.info.version, access: a.info.access, errors: a.errors.slice() })),
    loaded: () => [...loaded.keys()],
    sync,
    // for js/plugins/condivisi.js: the master's plugins, accepted by this player
    get fullFromMaster() { return fullFromMaster; },
    addReceived(info, files) { received.set(info.id, { info: { ...info, fromMaster: true }, files }); lastList = ''; return sync(); },
    removeReceived(id) { if (!received.delete(id)) return; lastList = ''; return sync(); },
    received: () => [...received.values()].map(x => ({ id: x.info.id, hash: x.info.hash }))
  });
})();
