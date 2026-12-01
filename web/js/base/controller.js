// ---------- Controller (Xbox, PlayStation, Steam Deck…) per giocatore e master ----------
// Gamepad API del browser: lo stato si legge a ogni fotogramma solo mentre un controller è collegato, quindi a
// controller staccato non costa niente. Mappa dei tasti (disposizione «standard» dei browser):
//   levetta sinistra   sposta il segnalino scelto di un passo: una casella con l'aggancio, come le frecce (il server controlla muri e Velocità)
//   levetta destra     sposta la vista            LT / RT   zoom indietro / avanti
//   LB / RB            segnalino precedente / successivo (il giocatore solo i suoi, il master tutti)
//   croce              si muove tra pulsanti e caselle (prima nella finestra aperta), A preme, B torna indietro
//   X  dadi            Y  scheda del segnalino (o la propria)      Menu  impostazioni      Visualizza  chat
// Sul computer si può spegnere da Impostazioni › Controller (vale per questo dispositivo).
(function () {
  'use strict';
  const tr = window.tr || (s => s);
  const CHIAVE = 'libre-controller', CHIAVE_VEL = 'libre-controller-vel';
  const leggi = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
  const acceso = () => leggi(CHIAVE, '1') !== '0';
  const velocita = () => ({ lenta: 0.6, normale: 1, veloce: 1.6 }[leggi(CHIAVE_VEL, 'normale')] || 1);
  const MORTA = 0.25;                                   // zona morta delle levette
  const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIS = 8, MENU = 9, SU = 12, GIU = 13, SX = 14, DX = 15;

  // Edge della Xbox (e il vecchio Edge) di base fa del controller un puntatore del mouse: si chiede di lasciarci i tasti.
  function chiediTasti() {
    try { if (acceso() && 'gamepadInputEmulation' in navigator) navigator.gamepadInputEmulation = 'gamepad'; } catch {}
  }
  chiediTasti();

  let raf = 0, ultimo = 0;
  const premuti = new Map();                            // tasto o direzione → { da, prossimo }
  const collegati = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected);

  addEventListener('gamepadconnected', e => {
    if (!acceso()) return;
    if (typeof setStatus === 'function') setStatus(tr('🎮 Controller collegato: croce e A per i pulsanti, levette per segnalino e vista.'));
    avvia();
  });
  addEventListener('gamepaddisconnected', () => { if (!collegati().length) ferma(); });
  function avvia() { if (!raf && acceso()) { ultimo = performance.now(); raf = requestAnimationFrame(giro); } }
  function ferma() { cancelAnimationFrame(raf); raf = 0; premuti.clear(); document.body.classList.remove('pad'); }

  // ---------- Il giro a ogni fotogramma ----------
  function giro(ora) {
    raf = 0;
    const pads = collegati();
    if (!pads.length || !acceso()) { ferma(); return; }
    raf = requestAnimationFrame(giro);
    const dt = Math.min(0.05, (ora - ultimo) / 1000); ultimo = ora;
    if (document.visibilityState !== 'visible') return;
    const g = pads.find(p => p.mapping === 'standard') || pads[0];
    const b = i => { const t = g.buttons[i]; return t ? (typeof t === 'object' ? t.pressed || t.value > 0.5 : t > 0.5) : false; };
    const val = i => { const t = g.buttons[i]; return t ? (typeof t === 'object' ? t.value : +t) : 0; };
    const asse = i => { const v = g.axes[i] || 0; return Math.abs(v) < MORTA ? 0 : (v - Math.sign(v) * MORTA) / (1 - MORTA); };

    // tasti: un colpo alla pressione, la croce ripete se la tieni giù
    colpo('A', b(A), premiA);
    colpo('B', b(B), premiB);
    colpo('X', b(X), apriDadi);
    colpo('Y', b(Y), apriScheda);
    colpo('LB', b(LB), () => cambiaSegnalino(-1));
    colpo('RB', b(RB), () => cambiaSegnalino(1));
    colpo('MENU', b(MENU), () => apriLinguetta('settings'));
    colpo('VIS', b(VIS), () => apriLinguetta('chat'));
    colpo('SU', b(SU), () => croce(0, -1), true);
    colpo('GIU', b(GIU), () => croce(0, 1), true);
    colpo('SX', b(SX), () => croce(-1, 0), true);
    colpo('DX', b(DX), () => croce(1, 0), true);

    // levetta sinistra: un passo alla volta (una casella con l'aggancio), nella direzione più forte (anche in diagonale se tutte e due)
    const lx = asse(0), ly = asse(1);
    const dx = Math.abs(lx) > 0.5 ? Math.sign(lx) : 0, dy = Math.abs(ly) > 0.5 ? Math.sign(ly) : 0;
    colpo('LS', !!(dx || dy), () => muovi(dx, dy), true, 260, 170);
    if (!dx && !dy) premuti.delete('LS');

    // levetta destra: vista; grilletti: zoom intorno al centro dello schermo
    const rx = asse(2), ry = asse(3), zoom = val(RT) - val(LT);
    if (rx || ry) sposta(-rx * 900 * velocita() * dt, -ry * 900 * velocita() * dt);
    if (Math.abs(zoom) > 0.1) ingrandisci(Math.exp(zoom * 1.6 * velocita() * dt));
  }

  /** Chiama fn quando il tasto passa da su a giù; con ripeti, anche ogni tanto mentre resta giù. */
  function colpo(nome, giu, fn, ripeti, primo = 380, poi = 120) {
    const ora = performance.now(), s = premuti.get(nome);
    if (!giu) { premuti.delete(nome); return; }
    if (!s) { premuti.set(nome, { prossimo: ora + primo }); usa(); fn(); return; }
    if (ripeti && ora >= s.prossimo) { s.prossimo = ora + poi; fn(); }
  }
  // il riquadro spesso intorno al pulsante scelto si vede solo mentre si usa il controller; il mouse lo spegne
  function usa() { document.body.classList.add('pad'); }
  addEventListener('pointerdown', e => { if (e.isTrusted && e.pointerType === 'mouse') document.body.classList.remove('pad'); }, true);

  // ---------- Mappa ----------
  const mappaPronta = () => typeof view !== 'undefined' && typeof world !== 'undefined' && typeof boardReady !== 'undefined' && boardReady;
  const scrivendo = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
  // una finestra che blocca il resto: quelle di dialogo e, sul sito, la schermata d'ingresso (codice e nome)
  const finestraModale = () => document.querySelector('dialog[open]') || [...document.querySelectorAll('.weBox')].find(b => !b.hidden) || null;

  function sposta(dx, dy) {
    if (!mappaPronta() || finestraModale()) return;
    if (typeof stopTween === 'function') stopTween();
    view.x += dx; view.y += dy;
    richiediVista(); scheduleBoardSave();
  }
  function ingrandisci(f) {
    if (!mappaPronta() || finestraModale()) return;
    if (typeof stopTween === 'function') stopTween();
    const { minS, maxS } = limits();
    const s = Math.min(maxS, Math.max(minS, view.s * f)), k = s / view.s, cx = innerWidth / 2, cy = innerHeight / 2;
    view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.s = s;
    richiediVista(); scheduleBoardSave();
  }

  /** I segnalini che chi usa il controller può prendere: il giocatore i suoi, il master tutti quelli del livello Segnalini. */
  function segnalini() {
    if (!mappaPronta()) return [];
    const puo = typeof netSelezionabile === 'function' ? netSelezionabile : p => (p.dataset.layer || 'tokens') === 'tokens';
    return [...world.querySelectorAll('.photo')]
      .filter(p => !p._shape && !p.hidden && p.offsetParent !== null && puo(p))
      .sort((a, b) => (num(a, 'top') - num(b, 'top')) || (num(a, 'left') - num(b, 'left')));
  }
  function scegli(p) {
    if (!p) return;
    setSelection([p]);
    mostra(p);
  }
  /** Se il segnalino esce dal centro dello schermo, la vista lo segue. */
  function mostra(p) {
    const r = p.getBoundingClientRect(), m = Math.min(innerWidth, innerHeight) * 0.18;
    if (r.left > m && r.right < innerWidth - m && r.top > m && r.bottom < innerHeight - m) return;
    const cx = num(p, 'left') + num(p, 'width') / 2, cy = num(p, 'top') + num(p, 'height') / 2;
    setView({ s: view.s, x: innerWidth / 2 - cx * view.s, y: innerHeight / 2 - cy * view.s }, true);
  }
  function cambiaSegnalino(verso) {
    const tutti = segnalini();
    if (!tutti.length) { if (typeof setStatus === 'function') setStatus(tr('Nessun segnalino da scegliere in questa scena.')); return; }
    const i = tutti.indexOf(selected);
    scegli(tutti[i < 0 ? (verso > 0 ? 0 : tutti.length - 1) : (i + verso + tutti.length) % tutti.length]);
  }
  function muovi(dx, dy) {
    if (!mappaPronta() || finestraModale()) return;
    if (!selection.length) {
      const primo = segnalini()[0];
      if (!primo) return;
      scegli(primo);
    }
    spostaSelezione(dx, dy);
    if (selected) mostra(selected);
  }

  // ---------- Pulsanti ----------
  function apriDadi() {
    const t = document.getElementById('diceToggle');
    if (!t || !t.getClientRects().length) return;
    t.click();
    // la finestra dei dadi si apre al fotogramma dopo: la scelta va sul primo pulsante, non sulla ✕ del titolo
    if (t.getAttribute('aria-expanded') === 'true') setTimeout(() => {
      const d = document.getElementById('dice');
      if (d) entra(d.querySelector('.finW') || d.closest('.finW') || d);
    }, 100);
    else t.focus();
  }
  function apriScheda() {
    if (typeof openSheet !== 'function' || typeof sheets === 'undefined') return;
    let id = selected && selected.dataset.sheet;
    if (!id && typeof NET !== 'undefined' && NET.on && NET.me) { const s = sheets.find(x => x.owner === NET.me.token); id = s && s.id; }
    if (!id) { if (typeof setStatus === 'function') setStatus(tr('Scegli con LB o RB un segnalino che ha una scheda.')); return; }
    const w = openSheet(id) || (typeof wins !== 'undefined' && wins.get(id));
    if (w) setTimeout(() => entra(w), 80);
  }
  function apriLinguetta(nome) {
    const side = document.getElementById('sideToggle'), tab = document.querySelector(`.tab[data-tab="${nome}"]`);
    if (!side || !tab) return;
    const aperto = side.getAttribute('aria-expanded') === 'true';
    if (aperto && tab.classList.contains('active')) { side.click(); side.focus(); return; }   // seconda volta: si chiude
    if (!aperto) side.click();
    tab.click();
    setTimeout(() => {
      const f = nome === 'chat' ? document.getElementById('chatInput') : tab;
      if (f) f.focus();
    }, 60);
  }

  function premiA() {
    const a = document.activeElement;
    if (!a || a === document.body || !visibile(a)) { croce(0, 0); return; }        // niente di scelto: si sceglie il primo
    if (a.tagName === 'SELECT') {                                                   // il menu a tendina non si apre: A passa alla voce dopo
      const o = [...a.options], i = o.findIndex(x => x.selected);
      for (let k = 1; k <= o.length; k++) { const n = o[(i + k) % o.length]; if (!n.disabled) { a.value = n.value; break; } }
      a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|color|file|range)$/.test(a.type))) {
      if (a.tagName === 'TEXTAREA' || a.type === 'text' || a.type === 'search') {   // nella chat, A manda il messaggio
        if (a.id === 'chatInput' && a.value.trim()) { a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return; }
      }
      a.blur(); a.focus();                                                         // la tastiera sullo schermo (Xbox) si riapre
      return;
    }
    // un pulsante che apre una finestra (strumenti, cartelle…): la croce continua dentro la finestra nuova
    const prima = new Set([...document.querySelectorAll('.finW, dialog[open]')].filter(aperta));
    a.click();
    setTimeout(() => {
      const nuova = [...document.querySelectorAll('.finW, dialog[open]')].find(f => !prima.has(f) && aperta(f));
      if (nuova) entra(nuova);
    }, 150);
  }
  const aperta = f => !!f.open || f.getClientRects().length > 0;   // le finestre sono «popover» fissi: offsetParent è sempre null
  /** Porta la scelta della croce nella finestra: sul primo pulsante del contenuto, non sulla barra del titolo. */
  let ritorno = null;                                                // dove torna la croce quando B chiude la finestra
  function entra(fin) {
    const a = document.activeElement;
    if (a && a !== document.body && !fin.contains(a)) ritorno = a;
    const tutti = focusabili(fin);
    const f = tutti.find(x => !x.closest('.finBar')) || tutti[0];
    if (f) vai(f);
  }
  function premiB() {
    const a = document.activeElement;
    if (scrivendo() && a.tagName !== 'SELECT') {                                   // prima esce dal campo, restando lì vicino
      // nel pannello laterale: la sua linguetta; in una finestra: il primo pulsante della finestra (B dopo la chiude)
      const fin = a.closest('.finW, .win');
      const fuori = a.closest('#side') ? document.querySelector('.tab.active')
        : fin ? (focusabili(fin).find(x => x !== a && !x.closest('.finBar') && !/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) && !x.isContentEditable)
                 || fin.querySelector('.finBar .finX:not(.finImp)')) : null;
      a.blur(); if (fuori) vai(fuori);
      return;
    }
    const d = finestraModale();
    if (d) {
      if (d.tagName !== 'DIALOG') return;
      const ev = new Event('cancel', { cancelable: true });
      if (d.dispatchEvent(ev)) d.close();
      return;
    }
    const inFinestra = !!(a && a.closest && a.closest('.finW'));
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
    (a && a !== document.body ? a : document.body).dispatchEvent(esc);
    if (esc.defaultPrevented || inFinestra) {                                     // Esc ha chiuso un menu, il righello o la finestra
      setTimeout(() => {
        const ora = document.activeElement;
        if ((!ora || ora === document.body) && ritorno && visibile(ritorno)) vai(ritorno);
      }, 60);
      return;
    }
    // poi il pannello laterale aperto, poi la scelta del segnalino
    const side = document.getElementById('side'), st = document.getElementById('sideToggle');
    if (side && st && side.classList.contains('open') && (!a || a === document.body || side.contains(a) || a === st)) { st.click(); st.focus(); return; }
    if (mappaPronta() && selection.length) setSelection([]);
  }

  // ---------- Croce: il pulsante più vicino in quella direzione ----------
  const SCEGLIBILI = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
  function visibile(el) {
    if (!el || !el.isConnected || el.disabled || el.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || +st.opacity === 0 || st.pointerEvents === 'none') return false;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    // sotto un'altra finestra? si prova il centro
    const c = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    return !c || el.contains(c) || c.contains(el) || (c.closest && c.closest('label') && c.closest('label').contains(el)) || el.closest('label') === (c.closest && c.closest('label'));
  }
  function focusabili(dentro) { return [...dentro.querySelectorAll(SCEGLIBILI)].filter(visibile); }
  /** Dove cercare: la finestra di dialogo aperta, poi la finestra o il pannello in cui si è, altrimenti tutta la pagina. */
  function ambito() {
    const d = finestraModale();
    if (d) return d;
    const a = document.activeElement;
    const dove = a && a !== document.body && a.closest && a.closest('.finW, #side, .ctxMenu, #ctx, .menu');
    if (dove && focusabili(dove).length > 1) return dove;
    return document.body;
  }
  function croce(dx, dy) {
    const a = document.activeElement;
    // un cursore (input range) va su e giù con destra e sinistra
    if (a && a.tagName === 'INPUT' && a.type === 'range' && dx && visibile(a)) {
      dx > 0 ? a.stepUp() : a.stepDown();
      a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    let qui = ambito(), tutti = focusabili(qui);
    if (!tutti.length && qui !== document.body) { qui = document.body; tutti = focusabili(qui); }
    if (!tutti.length) return;
    const da = a && a !== document.body && tutti.includes(a) ? a : null;
    // niente di scelto: nella finestra aperta il primo pulsante; sulla mappa si parte dal centro dello schermo
    // (croce a sinistra: gli strumenti; in basso: scene e livelli; a destra: il pannello)
    if (!da) {
      const dentro = qui !== document.body ? tutti[0] : null;
      if (dentro || (!dx && !dy)) { vai(dentro || tutti.find(x => x.closest('.finW, dialog')) || tutti.find(x => x.closest('#toolDrawer')) || tutti[0]); return; }
    }
    const r0 = da ? da.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2, width: 0, height: 0 };
    const c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 };
    // prima tra quelli sulla stessa riga (o colonna): dall'ultimo di una riga la croce non salta alla ✕ in alto
    const scelta = soloAllineati => {
    let meglio = null, punti = Infinity;
    for (const el of tutti) {
      if (el === da) continue;
      const r = el.getBoundingClientRect(), c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      // davanti nella direzione giusta (bordo contro bordo, così le righe lunghe contano)
      const avanti = dx > 0 ? r.left - r0.right + r0.width / 2 : dx < 0 ? r0.left - r.right + r0.width / 2 : dy > 0 ? r.top - r0.bottom + r0.height / 2 : r0.top - r.bottom + r0.height / 2;
      if (avanti < 0 && !(dx ? Math.sign(c.x - c0.x) === dx && Math.abs(c.x - c0.x) > 4 : Math.sign(c.y - c0.y) === dy && Math.abs(c.y - c0.y) > 4)) continue;
      const lato = dx ? Math.max(0, Math.max(r.top, r0.top) - Math.min(r.bottom, r0.bottom)) : Math.max(0, Math.max(r.left, r0.left) - Math.min(r.right, r0.right));
      if (soloAllineati && lato > 0) continue;
      const p = Math.max(0, avanti) + lato * 3 + (dx ? Math.abs(c.y - c0.y) : Math.abs(c.x - c0.x)) * 0.3;
      if (p < punti) { punti = p; meglio = el; }
    }
    return meglio;
    };
    // a destra e a sinistra, se sulla riga non c'è niente, si passa solo a un'altra finestra o alla barra
    const casa = da && da.closest('.finW, .win, dialog');
    const meglio = scelta(true) || (dy ? scelta(false) : (tutti = tutti.filter(x => !casa || !casa.contains(x)), scelta(false)));
    if (meglio) vai(meglio);
  }
  function vai(el) {
    el.focus({ preventScroll: false });
    if (document.activeElement !== el && el.closest('label')) el.closest('label').focus();
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {}
  }

  // ---------- Impostazioni › Controller ----------
  function impostazioni() {
    const ck = document.getElementById('controllerCk'), seg = document.getElementById('controllerVelSeg');
    if (ck) {
      ck.checked = acceso();
      ck.addEventListener('input', () => {
        try { localStorage.setItem(CHIAVE, ck.checked ? '1' : '0'); } catch {}
        if (ck.checked) { chiediTasti(); if (collegati().length) avvia(); } else ferma();
      });
    }
    if (seg && typeof segmented === 'function') segmented(seg, () => leggi(CHIAVE_VEL, 'normale'), v => { try { localStorage.setItem(CHIAVE_VEL, v); } catch {} })();
    const stato = document.getElementById('controllerStato');
    const scrivi = () => { if (stato) { const p = collegati()[0]; stato.textContent = p ? tr('Collegato: {nome}', { nome: p.id.replace(/\s*\(.*$/, '') || 'controller' }) : tr('Nessun controller collegato. Premi un tasto del controller se è già acceso.'); } };
    scrivi();
    addEventListener('gamepadconnected', scrivi); addEventListener('gamepaddisconnected', scrivi);
  }
  impostazioni();
  if (collegati().length) avvia();                          // già collegato prima che la pagina finisse di caricare

  window.LibreController = { attivo: () => !!raf, avvia, ferma };
})();
