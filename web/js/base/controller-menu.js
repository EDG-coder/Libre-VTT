// ---------- Controller nei menu (home dell'app, «Gioca ora» del sito) ----------
// Prima di aprire una partita non c'è la mappa: qui il controller fa solo quello che serve per muoversi tra i
// pulsanti. Croce o levetta sinistra: vanno al pulsante più vicino in quella direzione. «Conferma» preme,
// «Annulla» chiude la finestra aperta, la levetta destra scorre la pagina. I tasti sono gli stessi scelti in
// Impostazioni › Controller del tavolo (localStorage). Il tavolo ha il suo controller (controller.js): qui non parte.
(function () {
  'use strict';
  if (window.LibreController || window.LibreControllerMenu) return;
  const cookie = k => { const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; } };
  // i tasti scelti nel tavolo stanno anche in un cookie (il localStorage cambia a ogni porta): qui si leggono da lì
  const leggi = (k, d) => { try { return (k === 'libre-controller-tasti' && cookie(k)) || localStorage.getItem(k) || d; } catch { return d; } };
  if (leggi('libre-controller', '1') === '0') return;
  const tasti = () => {
    let o = {};
    try { o = JSON.parse(leggi('libre-controller-tasti', '{}')) || {}; } catch {}
    const ok = v => Number.isInteger(v) && v >= 0 && v <= 9;
    return { conferma: ok(o.conferma) ? o.conferma : 0, indietro: ok(o.indietro) ? o.indietro : 1 };
  };
  const MORTA = 0.25, SU = 12, GIU = 13, SX = 14, DX = 15;
  const SCEGLIBILI = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';

  const st = document.createElement('style');
  st.textContent = `body.padMenu *, body.padMenu { cursor: none !important; }
body.padMenu :is(button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])):focus {
  outline: 3px solid #fff !important; outline-offset: -3px; box-shadow: 0 0 0 3px #7c5cff inset, 0 0 0 2px #7c5cff !important; }`;
  document.head.append(st);

  const collegati = () => { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected); } catch { return []; } };
  const daLeggere = () => { const t = collegati(), s = t.filter(p => p.mapping === 'standard'); return s.length ? s : t; };
  try { if ('gamepadInputEmulation' in navigator) navigator.gamepadInputEmulation = 'gamepad'; } catch {}

  let raf = 0, seminando = true;
  const premuti = new Map();
  const riposo = new Map();
  const asse = (p, i) => {                               // un asse conta solo dopo che lo si è visto a riposo (vedi controller.js)
    const v = +p.axes[i] || 0, k = p.index + '|' + p.id;
    let r = riposo.get(k); if (!r) riposo.set(k, r = []);
    if (Math.abs(v) < MORTA) r[i] = true;
    return r[i] ? v : 0;
  };
  function colpo(nome, giu, fn, ripeti, primo = 380, poi = 130) {
    const ora = performance.now(), s = premuti.get(nome);
    if (!giu) { premuti.delete(nome); return; }
    if (!s && seminando) { premuti.set(nome, { prossimo: Infinity }); return; }
    if (!s) { premuti.set(nome, { prossimo: ora + primo }); usa(); fn(); return; }
    if (ripeti && ora >= s.prossimo) { s.prossimo = ora + poi; fn(); }
  }
  function usa() { document.body.classList.add('padMenu'); }
  addEventListener('mousemove', e => { if (e.isTrusted && (Math.abs(e.movementX) + Math.abs(e.movementY)) > 3) document.body.classList.remove('padMenu'); }, true);
  addEventListener('pointerdown', e => { if (e.isTrusted && e.pointerType === 'mouse') document.body.classList.remove('padMenu'); }, true);

  addEventListener('gamepadconnected', avvia);
  addEventListener('gamepaddisconnected', () => { if (!collegati().length) { cancelAnimationFrame(raf); raf = 0; premuti.clear(); document.body.classList.remove('padMenu'); } });
  function avvia() { if (!raf) { seminando = true; raf = requestAnimationFrame(giro); } }

  function giro() {
    raf = 0;
    const pads = collegati();
    if (!pads.length) return;
    raf = requestAnimationFrame(giro);
    if (document.visibilityState !== 'visible' || !document.hasFocus()) { seminando = true; return; }
    const usati = daLeggere(), K = tasti();
    const b = i => usati.some(g => { const t = g.buttons[i]; return t && (typeof t === 'object' ? t.pressed || t.value > 0.5 : t > 0.5); });
    const assi = i => usati.reduce((m, g) => { const v = asse(g, i); return Math.abs(v) > Math.abs(m) ? v : m; }, 0);
    colpo('A', b(K.conferma), premi);
    colpo('B', b(K.indietro), annulla);
    colpo('SU', b(SU), () => vai(0, -1), true);
    colpo('GIU', b(GIU), () => vai(0, 1), true);
    colpo('SX', b(SX), () => vai(-1, 0), true);
    colpo('DX', b(DX), () => vai(1, 0), true);
    const x = assi(0), y = assi(1), m = Math.hypot(x, y);
    let dx = 0, dy = 0;
    if (m > 0.5) { if (Math.abs(x) > Math.abs(y)) dx = Math.sign(x); else dy = Math.sign(y); }
    colpo('LS', !!(dx || dy), () => vai(dx, dy), true, 300, 170);
    const ry = assi(3), rx = assi(2);
    if (Math.abs(ry) > MORTA || Math.abs(rx) > MORTA) { const sc = scorribile(document.activeElement) || document.scrollingElement; if (sc) { sc.scrollTop += ry * 18; sc.scrollLeft += rx * 18; } }
    seminando = false;
  }

  function scorribile(el) {
    for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      if ((e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(s.overflowY))) return e;
    }
    return null;
  }

  /** Dove si può andare: dentro la finestra aperta (se c'è) o in tutta la pagina. */
  const radice = () => [...document.querySelectorAll('dialog[open]')].pop() || document;
  function visibile(el) {
    if (!el.isConnected || el.disabled || el.closest('[inert], [hidden]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || s.pointerEvents === 'none') return false;
    return true;
  }
  const lista = () => [...radice().querySelectorAll(SCEGLIBILI)].filter(visibile);
  function vai(dx, dy) {
    const tutti = lista();
    if (!tutti.length) return;
    const a = document.activeElement;
    if (!a || a === document.body || !tutti.includes(a)) { fuoco(tutti.find(e => e.getBoundingClientRect().bottom > 0) || tutti[0]); return; }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let meglio = null, punti = Infinity;
    for (const e of tutti) {
      if (e === a) continue;
      const q = e.getBoundingClientRect(), ex = q.left + q.width / 2, ey = q.top + q.height / 2;
      const lungo = dx ? (ex - cx) * dx : (ey - cy) * dy, largo = dx ? Math.abs(ey - cy) : Math.abs(ex - cx);
      if (lungo <= 2) continue;
      const p = lungo + largo * 2.5;
      if (p < punti) { punti = p; meglio = e; }
    }
    if (meglio) fuoco(meglio);
    else if (dy) { const s = scorribile(a) || document.scrollingElement; if (s) s.scrollTop += dy * 160; }
  }
  function fuoco(el) { try { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {} }

  function premi() {
    const a = document.activeElement;
    if (!a || a === document.body || !visibile(a)) { vai(0, 0); return; }
    if (a.tagName === 'SELECT') { try { a.showPicker(); } catch { a.click(); } return; }
    if (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|color|file|range)$/.test(a.type))) { a.blur(); a.focus(); return; }
    a.click();
    // un pulsante che apre una finestra: la scelta passa dentro la finestra
    setTimeout(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d && !d.contains(document.activeElement)) { const f = [...d.querySelectorAll(SCEGLIBILI)].filter(visibile)[0]; if (f) fuoco(f); } }, 150);
  }
  function annulla() {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|submit|reset|color|file|range)$/.test(a.type || '')) { a.blur(); return; }
    const d = [...document.querySelectorAll('dialog[open]')].pop();
    if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return; }
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
    (a && a !== document.body ? a : document.body).dispatchEvent(esc);
  }

  window.LibreControllerMenu = { attivo: () => !!raf };
  if (collegati().length) avvia();
})();
