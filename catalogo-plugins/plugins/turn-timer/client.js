// Turn timer — LIBRE VTT plugin (full access).
// Draws a small box under the turn bar (#turniBarra) and under the plugin buttons (#pluginDock),
// moving it down whenever they grow (for example when the turn list is opened), so it never covers them.
// Chat: /timer shows or hides the box; /timer 1:30 sets that time and starts it.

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
  let loop = null, placeLoop = null, audio = null, closed = false, lastTop = '';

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

  const root = el('div', '', { id: 'plgTurnTimer', role: 'timer', 'aria-label': t('title') });
  root.dataset.noi18n = '';                                    // texts are already in the table's language
  root.hidden = hidden;

  const row = el('div', 'ttRow');
  const timeEl = el('span', 'ttTime');
  const playBtn = button('▶', 'ttPlay', () => (running ? pause() : start()));
  const restartBtn = button('↻', 'ttRestart', restart);
  const setBtn = button('⏱', 'ttSetBtn', () => openSetter());
  const soundBtn = button('🔔', 'ttSound', () => { muted = !muted; vtt.storage.set('muted', muted); render(); });
  row.append(timeEl, playBtn, restartBtn, setBtn, soundBtn);
  label(restartBtn, t('restart'));
  label(setBtn, t('set'));

  const msgEl = el('div', 'ttMsg', { role: 'status' });

  const setBox = el('div', 'ttSetBox'); setBox.hidden = true;
  const form = el('form', 'ttSet', { novalidate: '' });
  const input = el('input', 'ttInput', { type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('timeLabel'), placeholder: t('timeLabel') });
  const okBtn = button(t('ok'), 'ttOk'); okBtn.type = 'submit';
  const cancelBtn = button('✕', 'ttCancel', () => closeSetter());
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
    playBtn.textContent = running ? '⏸' : '▶';
    label(playBtn, running ? t('pause') : t('start'));
    const done = finished ? t('done') : '';
    if (msgEl.textContent !== done) msgEl.textContent = done;
    soundBtn.textContent = muted ? '🔕' : '🔔';
    label(soundBtn, muted ? t('soundOff') : t('soundOn'));
  }
  function stopLoop() { if (loop) { clearInterval(loop); loop = null; } }
  function step() {
    if (running && Date.now() >= endAt) { running = false; remMs = 0; finished = true; stopLoop(); beep(); }
    render();
  }
  function start() {
    if (finished || remMs <= 0) { remMs = duration * 1000; finished = false; }
    wakeAudio();
    endAt = Date.now() + remMs; running = true;
    stopLoop(); loop = setInterval(step, 200);
    render();
  }
  function pause() {
    if (!running) return;
    remMs = Math.max(0, endAt - Date.now()); running = false; stopLoop(); render();
  }
  function restart() { remMs = duration * 1000; finished = false; running = false; start(); }
  function setDuration(sec) {
    duration = sec; vtt.storage.set('duration', sec);
    running = false; finished = false; remMs = sec * 1000; stopLoop(); render();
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
  placeLoop = setInterval(place, 250);
  addEventListener('resize', place);
  place();

  // ---------- chat command ----------
  vtt.commands.add('timer', args => {
    const a = String(args || '').trim();
    if (!a) { setHidden(!hidden); return; }
    const sec = parse(a);
    if (sec == null) { vtt.ui.notify(t('invalid')); return; }
    setHidden(false); setDuration(sec); start();
  });

  render();

  cleanupNow = () => {
    if (closed) return;
    closed = true;
    stopLoop(); clearInterval(placeLoop);
    removeEventListener('resize', place);
    root.remove(); style.remove();
    if (audio) { try { audio.close(); } catch { /* ignore */ } audio = null; }
  };
  vtt.onCleanup(cleanupNow);
}

export function deactivate() { if (cleanupNow) { cleanupNow(); cleanupNow = null; } }
