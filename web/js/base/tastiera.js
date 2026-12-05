// ---------- Tastiera sullo schermo (per chi gioca col controller) ----------
// Si apre quando col controller si «entra» in un campo di testo: A sul campo, un clic in modalità cursore, la chat
// con Visualizza. Il campo resta quello di prima (i tasti non prendono il fuoco), quindi il testo va dove andrebbe
// con una tastiera vera. Si usa con la croce (o la levetta) e A, oppure con mouse, dito o cursore del controller.
// Impostazioni › Tastiera sullo schermo › «Apri da sola la tastiera sullo schermo» la accende e la spegne (per questo dispositivo).
(function () {
  'use strict';
  const tr = window.tr || (s => s);
  const CHIAVE = 'libre-tastiera-auto';
  const automatica = () => { try { return localStorage.getItem(CHIAVE) !== '0'; } catch { return true; } };

  // Ogni tasto: un carattere, oppure [etichetta, azione, larghezza]
  const RIGHE = {
    lettere: [
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', "'"],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'è'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ò', 'à'],
      [['⇧', 'maiu', 1.5], 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'ù', 'ì', ['⌫', 'canc', 1.5]],
      [['?123', 'simboli', 1.5], ',', ['Spazio', 'spazio', 4.5], '.', ['⟦reverseButton⟧', 'sx', 1], ['⟦playButton⟧', 'dx', 1], ['Invio', 'invio', 2]],
    ],
    simboli: [
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'],
      ['!', '?', '@', '#', '€', '%', '&', '*', '(', ')', '/'],
      [':', ';', '"', '+', '=', '_', '<', '>', '[', ']', '\\'],
      [['abc', 'simboli', 1.5], '~', '^', '$', '£', '|', '{', '}', '°', '§', ['⌫', 'canc', 1.5]],
      [['abc', 'simboli', 1.5], ',', ['Spazio', 'spazio', 4.5], '.', ['⟦reverseButton⟧', 'sx', 1], ['⟦playButton⟧', 'dx', 1], ['Invio', 'invio', 2]],
    ],
  };

  let box = null, campo = null, valoreAllApertura = '', strato = 'lettere', maiu = false, scelto = null;

  function costruisci() {
    box = document.createElement('div');
    box.id = 'tastieraSchermo';
    box.className = 'glass';
    box.setAttribute('popover', 'manual');   // le finestre del tavolo sono «popover»: così la tastiera sta sopra di loro
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', tr('Tastiera sullo schermo'));
    box.innerHTML = '<div class="tsTesta"><span class="tsNome" data-noi18n></span><span class="tsTesto" data-noi18n></span>'
      + '<button type="button" tabindex="-1" class="tsChiudi" data-azione="chiudi" aria-label="' + tr('Chiudi la tastiera') + '">✕</button></div>'
      + '<div class="tsTasti"></div>';   // cosa fanno i tasti del controller lo dice la barra degli aiuti (controller.js)
    // mouse e dita: il campo non deve perdere il fuoco
    box.addEventListener('pointerdown', e => e.preventDefault());
    box.addEventListener('mousedown', e => e.preventDefault());
    box.addEventListener('click', e => {
      const t = e.target.closest('[data-azione], [data-car]');
      if (!t || !box.contains(t)) return;
      scegli(t);
      premi(t);
    });
    document.body.append(box);
    disegna();
  }

  function disegna() {
    const tasti = box.querySelector('.tsTasti');
    tasti.replaceChildren(...RIGHE[strato].map(riga => {
      const r = document.createElement('div');
      r.className = 'tsRiga';
      for (const k of riga) {
        const b = document.createElement('button');
        b.type = 'button'; b.tabIndex = -1; b.className = 'tsTasto';
        b.setAttribute('data-noi18n', '');
        if (Array.isArray(k)) {
          const [et, az, w] = k;
          b.dataset.azione = az; b.style.flexGrow = w;
          b.textContent = az === 'spazio' ? tr('Spazio') : az === 'invio' ? tr('Invio') : et;
          b.setAttribute('aria-label', { maiu: tr('Maiuscole'), canc: tr('Cancella'), simboli: tr('Simboli'), spazio: tr('Spazio'), sx: tr('Sinistra'), dx: tr('Destra'), invio: tr('Invio') }[az] || et);
          if (az === 'maiu' && maiu) b.classList.add('attivo');
        } else {
          const c = maiu ? k.toLocaleUpperCase('it') : k;
          b.dataset.car = c; b.textContent = c;
        }
        r.append(b);
      }
      return r;
    }));
  }

  /** Apre la tastiera per il campo (il fuoco resta lì). */
  function apri(el) {
    if (!el || !scrivibile(el)) return false;
    if (!box) costruisci();
    campo = el; valoreAllApertura = valore();
    // dentro una finestra di dialogo (che rende inerte il resto) la tastiera va dentro di lei
    const casa = el.closest('dialog[open]') || document.body;
    if (box.parentElement !== casa) { try { box.hidePopover(); } catch {} casa.append(box); }
    box.hidden = false;
    try { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); } catch {}   // in cima
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    if (selezionabile()) try { const n = el.value.length; el.setSelectionRange(n, n); } catch {}   // si scrive in fondo
    document.body.classList.add('tastieraSu');
    if (!scelto || !box.contains(scelto)) scelto = box.querySelector('.tsRiga:nth-child(2) .tsTasto');
    scegli(scelto);
    anteprima();
    // il campo, se possibile, sopra la tastiera
    requestAnimationFrame(() => {
      if (!campo) return;
      const r = campo.getBoundingClientRect(), alto = box.getBoundingClientRect().top;
      if (r.bottom > alto - 8) try { campo.scrollIntoView({ block: 'center' }); } catch {}
    });
    return true;
  }
  function chiudi() {
    if (!aperta()) return;
    try { box.hidePopover(); } catch {} box.hidden = true;
    document.body.classList.remove('tastieraSu');
    if (campo && campo.isConnected && valore() !== valoreAllApertura) campo.dispatchEvent(new Event('change', { bubbles: true }));
    campo = null;
  }
  const aperta = () => !!box && !!campo;

  function scrivibile(el) {
    if (!el || el.disabled || el.readOnly) return false;
    if (el.isContentEditable) return true;
    if (el.tagName === 'TEXTAREA') return true;
    return el.tagName === 'INPUT' && /^(text|search|email|url|tel|password|number)$/.test(el.type || 'text');
  }
  // numeri ed email non hanno il cursore del testo (selectionStart è null): lì si scrive e si cancella in fondo
  const selezionabile = () => { try { return !!campo && !campo.isContentEditable && typeof campo.selectionStart === 'number'; } catch { return false; } };
  const valore = () => campo ? (campo.isContentEditable ? campo.textContent : campo.value) : '';

  function anteprima() {
    if (!campo) return;
    const nome = campo.getAttribute('aria-label') || campo.placeholder || (campo.labels && campo.labels[0] && campo.labels[0].textContent.trim()) || '';
    box.querySelector('.tsNome').textContent = nome;
    const v = valore();
    box.querySelector('.tsTesto').textContent = campo.type === 'password' ? '•'.repeat(v.length) : v;
  }
  document.addEventListener('input', e => { if (aperta() && e.target === campo) anteprima(); }, true);
  // il fuoco va altrove (un clic fuori, la croce, la finestra che si chiude): la tastiera si chiude
  document.addEventListener('focusout', () => setTimeout(() => { if (aperta() && document.activeElement !== campo) chiudi(); }, 0), true);
  addEventListener('pointerdown', e => { if (e.isTrusted && aperta() && !box.contains(e.target) && e.target !== campo) chiudi(); }, true);

  // ---------- scrivere ----------
  function inserisci(testo) {
    if (!campo) return;
    if (document.activeElement !== campo) campo.focus({ preventScroll: true });
    let ok = false;
    if (selezionabile() || campo.isContentEditable) try { ok = document.execCommand('insertText', false, testo); } catch {}
    if (!ok) {
      try { if (!selezionabile()) throw 0; const s = campo.selectionStart, f = campo.selectionEnd; campo.setRangeText(testo, s, f, 'end'); }
      catch { campo.value += testo; }
      campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: testo }));
    }
    anteprima();
  }
  function cancella() {
    if (!campo) return;
    let ok = false;
    if (selezionabile() || campo.isContentEditable) try { ok = document.execCommand('delete', false); } catch {}
    if (!ok) {
      try {
        if (!selezionabile()) throw 0;
        const s = campo.selectionStart, f = campo.selectionEnd;
        if (s === f && s > 0) campo.setRangeText('', s - 1, f, 'end'); else campo.setRangeText('', s, f, 'end');
      } catch { campo.value = campo.value.slice(0, -1); }
      campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
    }
    anteprima();
  }
  function sposta(verso) {
    if (!campo || campo.isContentEditable) return;
    try {
      const p = Math.max(0, Math.min(campo.value.length, (verso < 0 ? campo.selectionStart : campo.selectionEnd) + verso));
      campo.setSelectionRange(p, p);
    } catch {}                                       // i campi numerici non hanno il cursore del testo
  }
  function invio() {
    if (!campo) return;
    const c = campo;
    const giu = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true });
    c.dispatchEvent(giu);
    c.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    if (giu.defaultPrevented) { anteprima(); return; }          // l'ha già usato il programma (la chat manda il messaggio)
    if (c.tagName === 'TEXTAREA' || c.isContentEditable) { inserisci('\n'); return; }
    chiudi();
    if (c.form && typeof c.form.requestSubmit === 'function') try { c.form.requestSubmit(); } catch {}
    else c.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function premi(t) {
    t = t || scelto;
    if (!t || !aperta()) return;
    t.classList.add('premuto'); setTimeout(() => t.classList.remove('premuto'), 120);
    esegui(t.dataset.azione, t.dataset.car);
  }
  function esegui(az, car) {
    if (!aperta()) return;
    if (!az) {
      inserisci(car);
      if (maiu) { maiu = false; ridisegna(); }        // maiuscola per una lettera sola, come sui telefoni
      return;
    }
    if (az === 'canc') cancella();
    else if (az === 'spazio') inserisci(' ');
    else if (az === 'sx') sposta(-1);
    else if (az === 'dx') sposta(1);
    else if (az === 'invio') invio();
    else if (az === 'chiudi') chiudi();
    else if (az === 'maiu') { maiu = !maiu; ridisegna(); }
    else if (az === 'simboli') { strato = strato === 'lettere' ? 'simboli' : 'lettere'; maiu = false; ridisegna(); }
  }
  /** Ridisegna i tasti tenendo la scelta sullo stesso posto. */
  function ridisegna() {
    const tutti = [...box.querySelectorAll('.tsTasti .tsTasto')], i = tutti.indexOf(scelto);
    const riga = scelto && scelto.parentElement ? [...box.querySelectorAll('.tsRiga')].indexOf(scelto.parentElement) : 1;
    const col = scelto && scelto.parentElement ? [...scelto.parentElement.children].indexOf(scelto) : 0;
    disegna();
    const r = box.querySelectorAll('.tsRiga')[Math.max(0, riga)];
    scegli((r && r.children[Math.min(col, r.children.length - 1)]) || box.querySelectorAll('.tsTasti .tsTasto')[Math.max(0, i)]);
  }
  function scegli(t) {
    if (!t) return;
    if (scelto) scelto.classList.remove('su');
    scelto = t; t.classList.add('su');
  }
  /** Croce o levetta: il tasto accanto in quella direzione (su e giù: il più vicino in orizzontale; ai bordi si gira). */
  function muovi(dx, dy) {
    if (!aperta()) return;
    const righe = [...box.querySelectorAll('.tsRiga')];
    let r = righe.indexOf(scelto.parentElement), c = [...scelto.parentElement.children].indexOf(scelto);
    if (dx) {
      const n = righe[r].children.length;
      c = (c + dx + n) % n;
      scegli(righe[r].children[c]);
    }
    if (dy) {
      const x = (() => { const q = scelto.getBoundingClientRect(); return q.left + q.width / 2; })();
      r = (r + dy + righe.length) % righe.length;
      let meglio = null, d = Infinity;
      for (const t of righe[r].children) { const q = t.getBoundingClientRect(), dd = Math.abs(q.left + q.width / 2 - x); if (dd < d) { d = dd; meglio = t; } }
      scegli(meglio);
    }
  }
  // Col mouse la tastiera si apre su un clic in un campo di testo solo se l'interruttore è stato acceso a mano
  // (di base è acceso solo per il controller, così chi ha mouse e tastiera vera non la vede comparire).
  const accesaAMano = () => { try { return localStorage.getItem(CHIAVE) === '1'; } catch { return false; } };
  document.addEventListener('click', e => {
    if (!e.isTrusted || e.pointerType !== 'mouse' || !accesaAMano()) return;
    const el = e.target.closest && e.target.closest('input, textarea, [contenteditable]');
    if (el && el !== campo && scrivibile(el)) apri(el);
  }, true);
  window.LibreTastiera = { apri, chiudi, aperta, muovi, premi: () => premi(), comando: az => esegui(az), automatica, scrivibile, campo: () => campo };

  // ---------- Impostazioni › Tastiera sullo schermo ----------
  const ck = document.getElementById('tastieraAutoCk');
  if (ck) {
    ck.checked = automatica();
    ck.addEventListener('change', () => {
      try { localStorage.setItem(CHIAVE, ck.checked ? '1' : '0'); } catch {}
      if (!ck.checked) chiudi();
    });
  }
})();
