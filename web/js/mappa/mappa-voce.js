// ---------- Mappa a voce: cosa c'è intorno, un segnalino alla volta, di chi è il turno ----------
// Legge solo quello che si vede sullo schermo di chi ascolta: a un giocatore il server non manda ciò che è
// nascosto da nebbia, buio o livello nascosto, e i nomi si dicono solo se sono già visibili a tutti
// (sul segnalino o nella barra dei turni), se il segnalino è suo o se ascolta chi conduce.
(function () {
  const tr = window.tr || (s => s);
  const conduco = () => typeof isMaster !== 'function' || isMaster();
  const turni = () => (window.turniStato ? window.turniStato() : null);
  const io = () => (typeof NET !== 'undefined' && NET.on && NET.me && NET.me.token) || '';

  const segnalini = () => [...world.querySelectorAll('.photo')].filter(p =>
    !p._shape && (p.dataset.layer || 'tokens') === 'tokens' && !p.classList.contains('fuoriVista') && getComputedStyle(p).visibility !== 'hidden');
  function mio(p) {
    const t = io();
    if (!t) return false;
    if (p.dataset.owner === t) return true;
    const sh = p.dataset.sheet && sheets.find(s => s.id === p.dataset.sheet);
    return !!(sh && sh.owner === t);
  }
  function nome(p) {
    const t = turni(), riga = t && t.on && t.righe.find(r => r.pid && r.pid === p.dataset.pid);
    if (riga) return riga.nome;
    if (p.dataset.name && (conduco() || p.dataset.nomevis || mio(p))) return p.dataset.name;
    return tr('un segnalino');
  }
  const centro = p => ({ x: num(p, 'left') + num(p, 'width') / 2, y: num(p, 'top') + num(p, 'height') / 2 });
  const caselle = (a, b) => {
    const A = centro(a), B = centro(b), dx = Math.abs(B.x - A.x) / grid.size, dy = Math.abs(B.y - A.y) / grid.size;
    return settings.diag5 ? Math.max(dx, dy) : Math.hypot(dx, dy);
  };
  function distanza(c) {
    const n = Math.max(1, Math.round(c));
    if (settings.unit === 'm') return tr('{n} metri', { n: (n * 1.5).toLocaleString((window.LIBRE_I18N && LIBRE_I18N.lingua) || 'it') });
    if (settings.unit === 'mi') return tr('{n} miglia', { n });
    return tr('{n} piedi', { n: n * 5 });
  }
  const VERSI = ['a est', 'a sud-est', 'a sud', 'a sud-ovest', 'a ovest', 'a nord-ovest', 'a nord', 'a nord-est'];
  const verso = (a, b) => { const A = centro(a), B = centro(b); return tr(VERSI[(Math.round(Math.atan2(B.y - A.y, B.x - A.x) / (Math.PI / 4)) + 8) % 8]); };
  // lo stato dei punti ferita si dice solo dove la barra si vede
  function salute(p) {
    if (!p.dataset.hp) return '';
    const v = parseFloat(p.style.getPropertyValue('--hpv'));
    return v <= 0 ? tr('a terra') : v <= 25 ? tr('ferito gravemente') : v <= 50 ? tr('ferito') : '';
  }
  const segnalinoDelTurno = () => {
    const t = turni(), r = t && t.on && t.righe[t.cur];
    return r ? segnalini().find(p => r.pid && p.dataset.pid === r.pid) || segnalini().find(p => r.sheet && p.dataset.sheet === r.sheet) || null : null;
  };
  // da dove si guarda: il segnalino scelto, altrimenti il proprio, altrimenti (chi conduce) quello di turno
  function partenza(tutti) {
    const scelto = typeof selection !== 'undefined' && selection.length === 1 && tutti.includes(selection[0]) ? selection[0] : null;
    return scelto || tutti.find(mio) || (conduco() ? segnalinoDelTurno() : null) || tutti[0] || null;
  }
  const vicini = (da, tutti) => tutti.filter(p => p !== da).map(p => ({ p, c: caselle(da, p) })).sort((a, b) => a.c - b.c);
  const voce = ({ p, c }, da) => [nome(p), distanza(c) + ' ' + verso(da, p), salute(p)].filter(Boolean).join(', ') + '.';

  // ---------- dire ----------
  // con la voce del programma accesa parla lei; altrimenti il testo va in una zona annunciata, che leggono
  // VoiceOver, TalkBack e NVDA
  const zona = document.createElement('div');
  zona.id = 'axAnnuncio'; zona.setAttribute('aria-live', 'assertive'); zona.setAttribute('data-noi18n', '');
  zona.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;overflow:hidden';
  document.body.appendChild(zona);
  let usata = false;
  function di(testo) {
    const v = window.LIBRE_VOCE;
    if (v && v.disponibile && v.modo && v.modo !== 'no') v.parla(testo, { interrompi: true });
    else { zona.textContent = ''; setTimeout(() => { zona.textContent = testo; }, 60); }
  }

  function intorno() {
    usata = true;
    const tutti = segnalini(), da = partenza(tutti);
    if (!da) return di(tr('Sulla mappa non vedi segnalini.'));
    const frasi = [mio(da) ? tr('Sei {n}.', { n: nome(da) }) : tr('Guardi da {n}.', { n: nome(da) })];
    if (salute(da)) frasi.push(salute(da) + '.');
    if (segnalinoDelTurno() === da) frasi.push(mio(da) ? tr('È il tuo turno.') : tr('È il suo turno.'));
    const l = vicini(da, tutti);
    if (!l.length) frasi.push(tr('Non vedi altri segnalini.'));
    else {
      frasi.push(tr('Vicino:'), ...l.slice(0, 8).map(x => voce(x, da)));
      if (l.length > 8) frasi.push(tr('E altri {n} più lontani.', { n: l.length - 8 }));
    }
    di(frasi.join(' '));
  }
  let giro = -1, giroDa = null;
  function prossimo() {
    usata = true;
    const tutti = segnalini(), da = partenza(tutti), l = da ? vicini(da, tutti) : [];
    if (!l.length) return di(tr('Non vedi altri segnalini.'));
    if (da !== giroDa) { giro = -1; giroDa = da; }
    giro = (giro + 1) % l.length;
    di(tr('{i} di {n}:', { i: giro + 1, n: l.length }) + ' ' + voce(l[giro], da));
  }
  function turno() {
    usata = true;
    const t = turni();
    if (!t || !t.on || !t.righe.length) return di(tr('I turni non sono attivi.'));
    // cur -1: tocca a un segnalino che questo giocatore non vede
    const ora = t.cur >= 0 && t.righe[t.cur];
    const poi = ora ? (t.righe.length > 1 ? t.righe[(t.cur + 1) % t.righe.length] : null) : t.righe[t.dopo || 0];
    di([tr('Round {n}', { n: t.round }) + '.', ora ? tr('Tocca a: {n}', { n: ora.nome }) + '.' : '', poi ? tr('Poi: {n}', { n: poi.nome }) + '.' : ''].filter(Boolean).join(' '));
  }

  // dopo uno spostamento con le frecce: dove sei andato e chi hai accanto. Solo per chi ascolta
  let timer = 0, prima = null;
  addEventListener('keydown', e => {
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const f = { KeyM: intorno, KeyN: prossimo, KeyT: turno }[e.code];
      if (f) { e.preventDefault(); f(); }
      return;
    }
    const ascolta = usata || (window.LIBRE_VOCE && LIBRE_VOCE.modo === 'schermo');
    if (!ascolta || !/^Arrow/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"], dialog')) return;
    const p = typeof selection !== 'undefined' && selection.length === 1 && segnalini().includes(selection[0]) ? selection[0] : null;
    if (!p) return;
    if (!timer) prima = { p, ...centro(p) };
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      const ora = prima && prima.p.isConnected ? centro(prima.p) : null;
      if (!ora) return;
      if (Math.hypot(ora.x - prima.x, ora.y - prima.y) < 1) return di(tr('Non ti sei spostato.'));
      const accanto = vicini(prima.p, segnalini()).filter(x => x.c < 1.5 + (num(prima.p, 'width') + num(x.p, 'width')) / grid.size / 2 - 1);
      const dove = tr(VERSI[(Math.round(Math.atan2(ora.y - prima.y, ora.x - prima.x) / (Math.PI / 4)) + 8) % 8]);
      di([tr('Spostato {d}.', { d: dove }), ...accanto.slice(0, 4).map(x => tr('Accanto: {n}.', { n: nome(x.p) }))].join(' '));
    }, 350);
  }, true);

  const bottone = document.getElementById('axMappa');
  if (bottone) bottone.addEventListener('click', intorno);
  if (typeof window.chatCommand === 'function') {
    const comando = window.chatCommand;
    window.chatCommand = (raw, ...r) => (/^\/mappa\s*$/i.test(String(raw).trim()) ? (intorno(), true) : comando(raw, ...r));
  }
  window.LIBRE_MAPPA_VOCE = { intorno, prossimo, turno };
})();
