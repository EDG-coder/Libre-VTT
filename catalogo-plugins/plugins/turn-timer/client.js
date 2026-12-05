// Turn timer — LIBRE VTT plugin (full access).
// Draws a small box under the turn bar (#turniBarra) and under the plugin buttons (#pluginDock),
// moving it down whenever they grow (for example when the turn list is opened), so it never covers them.
// Chat: /timer shows or hides the box; /timer 1:30 sets that time and starts it.
// Sync (optional): in a network game the master has a link button. While it is on, the timer of everybody who has
// the plugin follows the master's (only the master can touch it); switched off, every timer is local again.
// The messages travel as invisible chat lines (zero-width characters) that the plugin hides.

let cleanupNow = null;

export function activate(vtt) {
  const MAX = 24 * 3600 - 1;
  const GAP = 8;
  const clamp = n => Math.min(MAX, Math.max(1, Math.round(n)));
  const pad = n => String(n).padStart(2, '0');
  const t = key => vtt.t(key);

  // ---------- saved settings ----------
  const savedTime = Number(vtt.storage.get('duration'));
  let duration = savedTime >= 1 ? clamp(savedTime) : 60;      // preset, in seconds
  let muted = vtt.storage.get('muted') === true;
  let hidden = vtt.storage.get('hidden') === true;

  // ---------- state ----------
  let remMs = duration * 1000, endAt = 0, running = false, finished = false;
  let loop = null, audio = null, closed = false, lastTop = '';
  let synced = false;        // master: sharing the timer with the players
  let follow = false;        // player: following the master's timer

  // ---------- time text ----------
  function fmt(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
  }
  const fmtShort = sec => (sec >= 60 ? Math.floor(sec / 60) + ':' + pad(sec % 60) : String(sec));
  // accepts 90 (seconds), 1:30, 2m, 1m30, 1m 30s, 45s
  function parse(txt) {
    const s = String(txt || '').trim().toLowerCase();
    let m = s.match(/^(\d+):([0-5]?\d)$/);
    if (m) { const sec = +m[1] * 60 + +m[2]; return sec >= 1 ? clamp(sec) : null; }
    m = s.match(/^(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*(?:s(?:ec)?)?)?$/);
    if (!m || (m[1] == null && m[2] == null)) return null;
    const sec = (+m[1] || 0) * 60 + (+m[2] || 0);
    return sec >= 1 ? clamp(sec) : null;
  }

  // ---------- the box ----------
  const style = document.createElement('style');
  style.id = 'plgTurnTimerStyle';
  style.textContent = `
#plgTurnTimer { position: fixed; left: 50%; transform: translateX(-50%); top: calc(10px + env(safe-area-inset-top)); z-index: 100002;
  display: flex; flex-direction: column; gap: 6px; width: max-content; max-width: min(420px, calc(100vw - 32px));
  padding: 6px 8px; border-radius: 10px; font-size: .9rem; line-height: 1.35;
  background: var(--panel, #1b1f27); color: var(--text, #f2f2f2); border: 1px solid var(--line, #3a4150);
  box-shadow: 0 4px 16px rgb(0 0 0 / .25); transition: top .15s ease; }
#plgTurnTimer[hidden] { display: none; }
#plgTurnTimer .ttRow { display: flex; align-items: center; justify-content: center; gap: 6px; }
#plgTurnTimer .ttTime { min-width: 4.4ch; padding: 0 6px; text-align: center; font-size: 1.4rem; font-weight: 700; font-variant-numeric: tabular-nums; }
#plgTurnTimer .ttBtn { min-height: 36px; min-width: 36px; padding: 4px 8px; border-radius: 10px; font: inherit; cursor: pointer;
  border: 1px solid var(--line, #3a4150); background: transparent; color: inherit; }
#plgTurnTimer .ttBtn[hidden] { display: none; }
#plgTurnTimer .ttBtn:disabled { opacity: .45; cursor: default; }
#plgTurnTimer .ttBtn:disabled:hover { border-color: var(--line, #3a4150); }
#plgTurnTimer .ttBtn.on { border-color: var(--accent, #ffd23f); background: rgb(255 210 63 / .18); }
#plgTurnTimer .ttBtn:hover { border-color: var(--accent, #ffd23f); }
#plgTurnTimer .ttBtn:focus-visible, #plgTurnTimer .ttInput:focus-visible { outline: 2px solid var(--accent, #ffd23f); outline-offset: 2px; }
#plgTurnTimer.run { border-color: var(--accent, #ffd23f); }
#plgTurnTimer.low { border-color: #e0261b; }
#plgTurnTimer.fine { border-color: #e0261b; box-shadow: 0 0 0 2px rgb(224 38 27 / .45), 0 4px 16px rgb(0 0 0 / .25); }
#plgTurnTimer .ttMsg { text-align: center; font-weight: 600; }
#plgTurnTimer .ttMsg:empty { display: none; }
#plgTurnTimer .ttSetBox { display: flex; flex-direction: column; gap: 4px; }
#plgTurnTimer .ttSetBox[hidden] { display: none; }
#plgTurnTimer .ttSet { display: flex; gap: 6px; }
#plgTurnTimer .ttInput { flex: 1; min-width: 0; min-height: 36px; padding: 4px 8px; border-radius: 10px; font: inherit;
  border: 1px solid var(--line, #3a4150); background: transparent; color: inherit; }
#plgTurnTimer .ttInput[aria-invalid="true"] { border-color: #e0261b; }
#plgTurnTimer .ttErr { font-size: .85rem; }
#plgTurnTimer .ttErr:empty { display: none; }
@media (prefers-reduced-motion: no-preference) {
  #plgTurnTimer.fine { animation: ttPulse .6s ease-in-out 3; }
  @keyframes ttPulse { 50% { box-shadow: 0 0 0 6px rgb(224 38 27 / .6), 0 4px 16px rgb(0 0 0 / .25); } }
}
@media (prefers-reduced-motion: reduce) { #plgTurnTimer { transition: none; } }
`;
  document.head.appendChild(style);

  const el = (tag, cls, attrs) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    for (const k in (attrs || {})) e.setAttribute(k, attrs[k]);
    return e;
  };
  const button = (txt, cls, onClick) => {
    const b = el('button', 'ttBtn ' + cls, { type: 'button' });
    b.textContent = txt;
    if (onClick) b.addEventListener('click', onClick);
    return b;
  };
  const label = (b, text) => { b.title = text; b.setAttribute('aria-label', text); };
  const IC = window.IC;
  const icon = (b, name, fallback) => { if (IC && IC[name]) IC.put(b, name); else b.textContent = fallback; };

  const root = el('div', '', { id: 'plgTurnTimer', role: 'timer', 'aria-label': t('title') });
  root.dataset.noi18n = '';                                    // texts are already in the table's language
  root.hidden = hidden;

  const row = el('div', 'ttRow');
  const timeEl = el('span', 'ttTime');
  const playBtn = button('', 'ttPlay', () => (running ? pause() : start()));
  const restartBtn = button('', 'ttRestart', restart);
  const setBtn = button('', 'ttSetBtn', () => openSetter());
  const soundBtn = button('', 'ttSound', () => { muted = !muted; vtt.storage.set('muted', muted); render(); });
  const syncBtn = button('', 'ttSync', toggleSync);
  syncBtn.hidden = true;
  icon(restartBtn, 'repeatButton', '↻'); icon(setBtn, 'hourglassNotDone', '⏱'); icon(syncBtn, 'link', '⇄');
  row.append(timeEl, playBtn, restartBtn, setBtn, soundBtn, syncBtn);
  label(restartBtn, t('restart'));
  label(setBtn, t('set'));

  const msgEl = el('div', 'ttMsg', { role: 'status' });

  const setBox = el('div', 'ttSetBox'); setBox.hidden = true;
  const form = el('form', 'ttSet', { novalidate: '' });
  const input = el('input', 'ttInput', { type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('timeLabel'), placeholder: t('timeLabel') });
  const okBtn = button(t('ok'), 'ttOk'); okBtn.type = 'submit';
  const cancelBtn = button('', 'ttCancel', () => closeSetter());
  icon(cancelBtn, 'crossMark', '✕');
  label(cancelBtn, t('cancel'));
  const errEl = el('div', 'ttErr', { role: 'alert' });
  form.append(input, okBtn, cancelBtn);
  setBox.append(form, errEl);
  root.append(row, msgEl, setBox);
  document.body.appendChild(root);

  // no map shortcuts while typing here (same as the table's own boxes)
  root.addEventListener('keydown', e => e.stopPropagation());

  function openSetter() {
    errEl.textContent = ''; input.removeAttribute('aria-invalid');
    input.value = fmtShort(duration);
    setBox.hidden = false; input.focus(); input.select();
  }
  function closeSetter() { setBox.hidden = true; setBtn.focus(); }
  form.addEventListener('submit', e => {
    e.preventDefault();
    const sec = parse(input.value);
    if (sec == null) { input.setAttribute('aria-invalid', 'true'); errEl.textContent = t('invalid'); input.focus(); return; }
    setDuration(sec); closeSetter();
  });
  input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closeSetter(); } });
  input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); errEl.textContent = ''; });

  // ---------- counting ----------
  const left = () => (running ? Math.max(0, endAt - Date.now()) : remMs);
  function render() {
    const sec = Math.ceil(left() / 1000);
    const txt = fmt(sec);
    if (timeEl.textContent !== txt) timeEl.textContent = txt;
    root.classList.toggle('run', running);
    root.classList.toggle('low', running && sec <= 10);
    root.classList.toggle('fine', finished);
    icon(playBtn, running ? 'pauseButton' : 'playButton', running ? '⏸' : '▶');
    label(playBtn, running ? t('pause') : t('start'));
    for (const b of [playBtn, restartBtn, setBtn]) b.disabled = follow;
    const done = finished ? t('done') : follow ? t('following') : '';
    if (msgEl.textContent !== done) msgEl.textContent = done;
    icon(soundBtn, muted ? 'bellWithSlash' : 'bell', muted ? '🔕' : '🔔');
    syncBtn.classList.toggle('on', synced);
    syncBtn.setAttribute('aria-pressed', String(synced));
    label(syncBtn, synced ? t('syncOn') : t('syncOff'));
    label(soundBtn, muted ? t('soundOff') : t('soundOn'));
  }
  function stopLoop() { if (loop) { clearInterval(loop); loop = null; } }
  function step() {
    if (running && Date.now() >= endAt) { running = false; remMs = 0; finished = true; stopLoop(); beep(); if (!follow) share(); }
    render();
  }
  function start() {
    if (finished || remMs <= 0) { remMs = duration * 1000; finished = false; }
    wakeAudio();
    endAt = Date.now() + remMs; running = true;
    stopLoop(); loop = setInterval(step, 200);
    render(); share();
  }
  function pause() {
    if (!running) return;
    remMs = Math.max(0, endAt - Date.now()); running = false; stopLoop(); render(); share();
  }
  function restart() { remMs = duration * 1000; finished = false; running = false; start(); }
  function setDuration(sec) {
    duration = sec; vtt.storage.set('duration', sec);
    running = false; finished = false; remMs = sec * 1000; stopLoop(); render(); share();
  }
  function setHidden(h) {
    hidden = h; root.hidden = h; vtt.storage.set('hidden', h);
    if (!h) place();
  }

  // ---------- sound (a short beep when the time is up) ----------
  function wakeAudio() {            // called from a click or a key: browsers only allow sound after one
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch { /* no sound available */ }
  }
  function beep() {
    if (muted || !audio) return;
    try {
      const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime;
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      o.connect(g); g.connect(audio.destination);
      o.start(t0); o.stop(t0 + 0.65);
    } catch { /* ignore */ }
  }

  // ---------- sync with the players (invisible chat lines) ----------
  const PREFIX = '⁣⁣⁣', ZERO = '​', ONE = '‌';
  const encode = o => PREFIX + [...new TextEncoder().encode(JSON.stringify(o))]
    .map(b => b.toString(2).padStart(8, '0').replace(/0/g, ZERO).replace(/1/g, ONE)).join('');
  function decode(text) {
    if (typeof text !== 'string' || !text.startsWith(PREFIX)) return undefined;     // not ours
    try {
      const bits = text.slice(PREFIX.length).replace(new RegExp(ZERO, 'g'), '0').replace(new RegExp(ONE, 'g'), '1');
      const bytes = new Uint8Array(bits.length >> 3);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
      const o = JSON.parse(new TextDecoder().decode(bytes));
      return o && typeof o === 'object' ? o : null;
    } catch { return null; }
  }
  const online = () => typeof netAs === 'function' && netAs() && typeof NET === 'object' && NET.on;
  const isGM = () => online() && typeof isMaster === 'function' && isMaster();
  const myToken = () => (typeof NET === 'object' && NET.me && NET.me.token) || '';
  // internal globals of the table (not public API): every use is guarded, and without them the sync is just off
  const chatList = () => (typeof chat !== 'undefined' && Array.isArray(chat) ? chat : []);
  const canChat = () => typeof addChat === 'function';
  const fromMaster = m => !!(m && m.byId && typeof NET === 'object' && (NET.players || []).some(p => p.token === m.byId && p.role === 'master'));
  let sending = false, asked = false;
  function sendLine(o) {
    if (!online() || !canChat()) return;
    sending = true;
    try { addChat({ kind: 'text', text: encode(o) }); } catch { /* ignore */ } finally { sending = false; }
  }
  function share() {                                 // the master tells everybody the state of the timer
    if (!synced || !isGM()) return;
    sendLine({ a: 's', r: Math.round(left()), u: running ? 1 : 0, d: duration, f: finished ? 1 : 0 });
  }
  function toggleSync() {
    if (!isGM()) return;
    synced = !synced;
    if (synced) share(); else sendLine({ a: 'off' });
    render();
  }
  function applyState(o) {                           // a player follows the master
    if (!follow) { hidden = false; root.hidden = false; place(); }      // shown the first time only: hiding it afterwards is respected
    follow = true;
    duration = clamp(+o.d || duration);
    finished = !!o.f; running = !!o.u && !finished;
    remMs = Math.max(0, +o.r || 0); endAt = Date.now() + remMs;
    stopLoop(); if (running) loop = setInterval(step, 200);
    if (running) wakeAudio();
    render();
  }
  function unfollow() {
    if (!follow) return;
    follow = false; running = false; finished = false; remMs = duration * 1000; stopLoop(); render();
  }
  function onLine(m, o) {
    if (!o || typeof o.a !== 'string') return;
    if (m.byId && m.byId === myToken()) return;       // my own line coming back
    if (o.a === 'ask') { if (isGM() && synced) setTimeout(share, 50); return; }   // after this line has been handled (the table is still delivering it)
    if (isGM() || !fromMaster(m)) return;             // only the master's lines are obeyed
    if (o.a === 's') applyState(o); else if (o.a === 'off') unfollow();
  }
  // The master tidies the chat: a line that is no longer relevant (an older state, a question already answered,
  // everything once the sync is off) is deleted a few seconds after, like any message of the chat.
  const junk = new Set();
  let keepId = '', tidyT = 0;
  function tidy() {
    clearTimeout(tidyT);
    tidyT = setTimeout(() => {
      for (const id of [...junk]) {
        if (synced && id === keepId) continue;
        junk.delete(id);
        try { if (typeof deleteChat === 'function') deleteChat(id); } catch { /* ignore */ }
      }
    }, 4000);
  }
  function noteLine(m, o) {
    if (!online() || !m.id || !m.byId || m.byId !== myToken()) return;     // only my own lines: each one tidies up its own
    junk.add(m.id);
    if (o && o.a === 's') { if (keepId) junk.add(keepId); keepId = m.id; }   // the newest state stays, the older ones go
    tidy();
  }
  // lines are never drawn or stored here; the ones that arrive in the saved history are drawn empty
  const hookSafe = (name, h) => { try { vtt.hook(name, h); } catch { /* this table has no such function: no sync */ } };
  hookSafe('chat.add', { before: m => {
    const o = !sending && m && m.kind === 'text' ? decode(m.text) : undefined;
    if (o === undefined) return;
    noteLine(m, o);
    onLine(m, o);
    return { cancel: true, value: undefined };
  } });
  hookSafe('msgEl', { replace: (original, m) => {
    if (m && m.kind === 'text' && decode(m.text) !== undefined) { const d = document.createElement('div'); d.hidden = true; return d; }
    return original(m);
  } });
  function netState() {                              // shows the sync button to the master only, in a network game
    const gm = isGM();
    if (syncBtn.hidden === gm) syncBtn.hidden = !gm;
    if (!gm && synced) { synced = false; render(); }
    if (!online()) { asked = false; if (follow) unfollow(); }
    else if (!asked && gm) { asked = true; for (const x of chatList()) if (x && x.kind === 'text' && x.id && x.byId === myToken() && decode(x.text) !== undefined) junk.add(x.id); tidy(); }   // leftovers of earlier sessions
    else if (!gm && !asked) { asked = true; sendLine({ a: 'ask' }); }   // joined (or came back): ask the master for the state
  }
  hookSafe('net.receive', { after: netState });

  // ---------- position: under the turn bar and the plugin buttons, never over them ----------
  function blockersBottom() {
    let bottom = 0;
    for (const id of ['turniBarra', 'pluginDock']) {
      const e = document.getElementById(id);
      if (!e || e.hidden) continue;
      const r = e.getBoundingClientRect();
      if (r.height > 0) bottom = Math.max(bottom, r.bottom);
    }
    return bottom;
  }
  function place() {
    if (root.hidden) return;
    const b = blockersBottom();
    const top = b > 0 ? Math.round(b + GAP) + 'px' : 'calc(10px + env(safe-area-inset-top))';
    if (top !== lastTop) { root.style.top = top; lastTop = top; }
  }
  // no polling: the two blocks are watched (size and visibility) as soon as they exist
  const watched = new Set();
  const sizeWatch = new ResizeObserver(place);
  const attrWatch = new MutationObserver(place);
  function watchBlocks() {
    for (const id of ['turniBarra', 'pluginDock']) {
      const e = document.getElementById(id);
      if (!e || watched.has(e)) continue;
      watched.add(e); sizeWatch.observe(e); attrWatch.observe(e, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    }
    place();
  }
  const bodyWatch = new MutationObserver(watchBlocks);          // only the direct children of <body>: the blocks are created there
  bodyWatch.observe(document.body, { childList: true });
  addEventListener('resize', place);
  watchBlocks();

  // ---------- chat command ----------
  vtt.commands.add('timer', args => {
    const a = String(args || '').trim();
    if (!a) { setHidden(!hidden); return; }
    const sec = parse(a);
    if (sec == null) { vtt.ui.notify(t('invalid')); return; }
    if (follow) return;                                   // the master drives it
    setHidden(false); setDuration(sec); start();
  });

  render(); netState();

  cleanupNow = () => {
    if (closed) return;
    closed = true;
    if (synced) { try { sendLine({ a: 'off' }); } catch { /* ignore */ } }
    stopLoop(); clearTimeout(tidyT); sizeWatch.disconnect(); attrWatch.disconnect(); bodyWatch.disconnect();
    removeEventListener('resize', place);
    root.remove(); style.remove();
    if (audio) { try { audio.close(); } catch { /* ignore */ } audio = null; }
  };
  vtt.onCleanup(cleanupNow);
}

export function deactivate() { if (cleanupNow) { cleanupNow(); cleanupNow = null; } }
