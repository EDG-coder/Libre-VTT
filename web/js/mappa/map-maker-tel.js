// ---------- Map maker su telefono e tablet ----------
// Come il tavolo: in verticale (telefono e iPad) la mappa è a tutto schermo, con gli strumenti e le opzioni in
// fogli che salgono dal basso; sul telefono coricato gli strumenti stanno in un semicerchio al bordo e le
// opzioni in un foglio a destra. Sul computer e sull'iPad in orizzontale non cambia niente.
// I comandi sono quelli di sempre (map-maker.js): qui si spostano e si aprono, non se ne creano di paralleli.
window.LibreMapMakerTel = function (api, radice) {
  const T = api.T, el = api.el;
  const q = s => radice.querySelector(s);
  const VICINI = ['pennello', 'rettangolo', 'gomma', 'seleziona', 'oggetto', 'muro'];   // nell'arco interno del semicerchio
  const RAGGI = [76, 134], PIENO = 159;                                               // PIENO = arco esterno + mezza fascia
  let modo = '', aperto = '', posti = [], tAiuto = 0, ultimoAiuto = '';

  const svg = d => { const s = el('span', { class: 'mmIco', 'aria-hidden': 'true' }); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; return s; };
  const GRIGLIA = '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" fill="currentColor"/>';
  const PUNTINI = '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>';
  const bottone = (cls, nome, fn, ...dentro) => el('button', { type: 'button', class: cls, title: nome, 'aria-label': nome, onclick: fn }, ...dentro);

  const altro = bottone('mmIcona mmTelAltro', T('Mappa: misure, file e altro'), () => apri(aperto === 'menu' ? '' : 'menu'), svg(PUNTINI));
  const nomeAttrezzo = el('span'), icoAttrezzo = el('span', { class: 'mmTelIco' }), tinta = el('i', { class: 'mmTelTinta' });
  const linguette = el('div', { class: 'mmTelLinguette' },
    bottone('mmTelStrumenti', T('Strumenti'), () => apri('strumenti'), svg(GRIGLIA), el('span', { text: T('Strumenti') })),
    el('button', { type: 'button', class: 'mmTelOpzioni', onclick: () => apri('opzioni') }, icoAttrezzo, nomeAttrezzo, tinta));
  const manico = el('button', { type: 'button', class: 'mmTelManico', onclick: () => apri(aperto === 'strumenti' ? '' : 'strumenti') });
  const orecchia = bottone('mmTelOrecchia', T('Opzioni dello strumento'), () => apri('opzioni'), svg('<path d="M15 5l-7 7 7 7"/>'));
  const titolo = el('b');
  const testa = el('div', { class: 'mmTelTesta' }, el('i', { class: 'mmTelBarretta' }), titolo, bottone('mmIcona mmTelX', T('Chiudi'), () => chiudi(), api.ico('chiudi')));
  const corpoMenu = el('div', { class: 'mmTelCorpo' });
  const menu = el('div', { class: 'mmTelMenu' }, corpoMenu);
  const intero = bottone('mmTelIntero', T('Mostra tutta la mappa'), () => { const b = q('.mmHint button:not(.mmAiutoBt)'); if (b) b.click(); },
    svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'));
  const archi = el('div', { class: 'mmTelArchi', 'aria-hidden': 'true' });
  const tacca = el('div', { class: 'mmTelTacca' });
  const sonda = el('div', { class: 'mmTelSonda' });
  radice.append(sonda, archi, tacca, linguette, manico, orecchia, intero, menu, testa);
  q('.mmBarra').append(altro);

  // i comandi che nel menu «⋯» hanno il loro posto, spostati lì e rimessi dov'erano quando si torna alla vista larga
  function sposta(dentro) {
    if (dentro) {
      for (const s of ['.mmMisure', '.mmGenBtn', '.mmMenuBox', '.mmGuida', '.mmVivo']) {
        const n = q(s); if (!n) continue;
        const segno = document.createComment(s); n.before(segno); posti.push([segno, n]); corpoMenu.append(n);
      }
    } else { for (const [segno, n] of posti.splice(0)) segno.replaceWith(n); }
  }

  function apri(cosa) {
    if (!modo) cosa = '';
    if (cosa && cosa === aperto) cosa = '';
    // lasciato il foglio dell'area per un altro, il menu si toglie ma l'area resta scelta (serve a Pennello e Gomma)
    if (aperto === 'area' && cosa !== 'area') { aperto = ''; api.lasciaArea(true); }
    // chiuse le opzioni si chiudono anche i generatori: un'anteprima rimasta sotto non lascerebbe disegnare
    const gen = q('.mmGen');
    if (aperto === 'opzioni' && cosa !== 'opzioni' && api.gen && gen && !gen.hidden) api.gen.chiudi();
    aperto = cosa;
    for (const n of ['strumenti', 'opzioni', 'menu', 'area']) radice.classList.toggle('mmAperto-' + n, aperto === n);
    if (aperto === 'menu') {                              // il menu File si riempie (spunta della griglia) col suo pulsante
      const m = q('.mmMenu'); if (m && m.hidden) q('.mmBtFile').click();
    }
    aggiorna();
    if (modo === 'cor') disponi();
    if (modo === 'vert' && aperto) alza(salvate()[aperto]);
  }
  // chiudere davvero (X, barretta, trascinato in basso): l'area scelta si lascia
  function chiudi() { if (aperto === 'area') { aperto = 'menu'; api.lasciaArea(); } apri(''); }

  // ---- in verticale ogni foglio resta all'altezza dove lo si lascia ----
  const CHIAVE = 'libre-map-maker-fogli', TESTA = 56, MINIMA = 140;
  const salvate = () => { try { return JSON.parse(localStorage.getItem(CHIAVE)) || {}; } catch { return {}; } };
  const corpo = () => q(aperto === 'strumenti' ? '.mmStrumenti' : aperto === 'opzioni' ? '.mmPannello' : '.mmTelMenu');
  // il contenuto intero, ma mai oltre i tre quarti dello schermo
  function massima() {
    const c = corpo(); c.style.height = 'auto';
    const intera = c.getBoundingClientRect().height + TESTA; c.style.height = '';
    return Math.max(MINIMA, Math.round(Math.min(intera, innerHeight * 0.75)));
  }
  const DI_PARTENZA = { opzioni: h => h * 0.46 + TESTA, menu: h => h * 0.62 + TESTA, area: h => h * 0.4 + TESTA };
  function alza(voluta) {
    const max = massima(), parte = DI_PARTENZA[aperto];
    radice.style.setProperty('--mm-h', Math.round(Math.max(MINIMA, Math.min(max, voluta || (parte ? parte(innerHeight) : max)))) + 'px');
  }

  function aggiorna() {
    if (!modo) return;
    const b = q('.mmStrumenti button.attivo'), scelto = q('.mmScelto'), ha = scelto && !scelto.hidden && scelto.querySelector('h4');
    const gen = q('.mmGen'), nome = gen && !gen.hidden ? T('Generatori') : ha ? ha.textContent : b ? b.textContent : T('Opzioni');
    if (aperto !== 'area') titolo.textContent = aperto === 'menu' ? T('Mappa') : aperto === 'strumenti' ? T('Strumenti') : nome;
    nomeAttrezzo.textContent = nome;
    if (b) {
      icoAttrezzo.replaceChildren(b.querySelector('.mmIco').cloneNode(true));
      if (aperto === 'strumenti') manico.replaceChildren(api.ico('chiudi')); else manico.replaceChildren(b.querySelector('.mmIco').cloneNode(true));
    }
    const terr = q('.mmGriglieTerr button.attivo i');
    tinta.hidden = !terr || q('.mmTerr').hidden || ha; if (!tinta.hidden) tinta.style.cssText = terr.style.cssText;
    manico.title = T('Strumenti'); manico.setAttribute('aria-label', T('Strumenti')); manico.setAttribute('aria-expanded', String(aperto === 'strumenti'));
    // il suggerimento compare quando cambia e poi si toglie, per non stare sopra la mappa
    const a = q('.mmAiuto').textContent;
    if (a !== ultimoAiuto) { ultimoAiuto = a; radice.classList.add('mmAiutoVisto'); clearTimeout(tAiuto); tAiuto = setTimeout(() => radice.classList.remove('mmAiutoVisto'), 4000); }
  }

  // telefono coricato: gli strumenti su due archi attorno al manico
  function disponi() {
    const cs = getComputedStyle(sonda), n = v => parseFloat(v) || 0;
    const su = n(cs.paddingTop), giu = n(cs.paddingBottom);
    let sx = n(cs.paddingLeft), dx = n(cs.paddingRight);
    // iOS dà lo stesso margine ai due lati, ma la tacca sta da una parte sola: la dice l'angolo di rotazione
    let ang = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : window.orientation;
    if (typeof ang === 'number') ang = (ang + 360) % 360;
    const lati = sx > 0 || dx > 0, taccaSx = lati && (ang === 90 || (ang !== 270 && sx > 0)), taccaDx = lati && (ang === 270 || (ang !== 90 && dx > 0));
    if (taccaSx !== taccaDx) { if (taccaSx) dx = 0; else sx = 0; }
    radice.style.setProperty('--mm-sx', sx + 'px'); radice.style.setProperty('--mm-dx', dx + 'px');
    radice.classList.toggle('mmTaccaSx', taccaSx && !taccaDx); radice.classList.toggle('mmTaccaDx', taccaDx && !taccaSx);
    const alto = radice.clientHeight || innerHeight, cy = Math.round((su + alto - giu) / 2);
    const k = Math.min(1, (Math.min(cy, alto - cy) - 4) / PIENO), cx = Math.round(31 * k), mezza = 25 * k;
    radice.style.setProperty('--cy', cy + 'px'); radice.style.setProperty('--cx', (sx + cx) + 'px');
    const tutti = [...radice.querySelectorAll('.mmStrumenti button')];
    const dentro = tutti.filter(b => VICINI.includes(b.dataset.strum)).sort((a, b) => VICINI.indexOf(a.dataset.strum) - VICINI.indexOf(b.dataset.strum));
    [dentro, tutti.filter(b => !dentro.includes(b))].forEach((fila, i) => {
      const r = RAGGI[i] * k, passo = fila.length > 1 ? 180 / (fila.length - 1) : 0;
      const d = Math.min(44 * k, passo ? 2 * r * Math.sin(passo * Math.PI / 360) - 2 : 44 * k);
      fila.forEach((b, j) => {
        const a = (-90 + passo * j) * Math.PI / 180;
        b.style.setProperty('--x', Math.round(sx + cx + r * Math.cos(a) - d / 2) + 'px');
        b.style.setProperty('--y', Math.round(cy + r * Math.sin(a) - d / 2) + 'px');
        b.style.setProperty('--d', Math.round(d) + 'px');
      });
    });
    const fascia = raggio => {
      const r = raggio * k, e = r + mezza, i = r - mezza, x = sx + cx;
      return `<path d="M${sx - 2} ${cy - e}H${x}A${e} ${e} 0 0 1 ${x} ${cy + e}H${sx - 2}V${cy + i}H${x}A${i} ${i} 0 0 0 ${x} ${cy - i}H${sx - 2}Z"/>`;
    };
    archi.innerHTML = `<svg width="${Math.ceil(sx + cx + PIENO * k + 2)}" height="${alto}">${[...RAGGI].reverse().map(fascia).join('')}</svg>`;
  }

  function misura() {
    if (!radice.isConnected) { removeEventListener('resize', misura); return; }
    const w = innerWidth, h = innerHeight, desktop = !!(window.LIBRE_NATIVO && window.LIBRE_NATIVO.info && window.LIBRE_NATIVO.info.desktop);
    const tocco = !desktop && matchMedia('(pointer: coarse)').matches;
    // scrivendo, la tastiera di Android accorcia la finestra: non vuol dire che il telefono è stato girato
    const a = document.activeElement, scrive = !!a && a.matches('input, textarea') && radice.contains(a) && modo === 'vert';
    const nuovo = !tocco ? '' : scrive || (h >= w && w <= 1100) ? 'vert' : h < 500 && w < 1000 ? 'cor' : '';
    if (nuovo !== modo) {
      if (!modo !== !nuovo) sposta(!!nuovo);
      if (!nuovo) { const m = q('.mmMenu'); if (m) m.hidden = true; }
      modo = nuovo;
      radice.classList.toggle('mmTel', !!modo); radice.classList.toggle('mmVert', modo === 'vert'); radice.classList.toggle('mmCor', modo === 'cor');
      for (const b of radice.querySelectorAll('.mmStrumenti button')) b.style.cssText = '';
      apri('');
      // con la disposizione nuova la mappa va reinquadrata
      requestAnimationFrame(() => { const b = q('.mmHint button:not(.mmAiutoBt)'); if (b && !radice.hidden) b.click(); });
    }
    if (modo === 'cor') disponi();
    aggiorna();
  }

  // la testata si trascina per alzare o abbassare il foglio; sotto il minimo si chiude, e un tocco sulla barretta lo chiude
  let presa = null;
  testa.addEventListener('pointerdown', e => {
    if (modo !== 'vert' || e.target.closest('button')) return;
    // l'altezza di adesso va letta prima di massima(), che per misurare il contenuto chiude il foglio un istante
    const ora = Math.round(TESTA + corpo().getBoundingClientRect().height), barretta = e.clientY - testa.getBoundingClientRect().top < 26, max = massima();
    presa = { y: e.clientY, h: Math.min(max, ora), max, mosso: false, barretta };
    radice.style.setProperty('--mm-h', presa.h + 'px');
    testa.setPointerCapture(e.pointerId);
  });
  testa.addEventListener('pointermove', e => {
    if (!presa) return;
    if (Math.abs(e.clientY - presa.y) > 6) presa.mosso = true;
    if (presa.mosso) { presa.ora = presa.h + presa.y - e.clientY; radice.style.setProperty('--mm-h', Math.round(Math.max(TESTA, Math.min(presa.max, presa.ora))) + 'px'); }
  });
  testa.addEventListener('pointerup', () => {
    const p = presa; presa = null; if (!p) return;
    if (!p.mosso) { if (p.barretta) chiudi(); else alza(salvate()[aperto]); return; }
    if (p.ora < MINIMA) return chiudi();
    try { localStorage.setItem(CHIAVE, JSON.stringify({ ...salvate(), [aperto]: Math.round(Math.min(p.max, p.ora)) })); } catch { /* memoria piena o negata */ }
  });
  testa.addEventListener('pointercancel', () => { if (presa) { presa = null; alza(salvate()[aperto]); } });
  // scelto uno strumento il cassetto si chiude; ritoccando quello già scelto si aprono le sue opzioni
  let primaStrum = '';
  q('.mmStrumenti').addEventListener('pointerdown', () => { const b = q('.mmStrumenti button.attivo'); primaStrum = b ? b.dataset.strum : ''; }, true);
  q('.mmStrumenti').addEventListener('click', e => { const b = e.target.closest('button'); if (!modo || !b) return; apri(''); if (b.dataset.strum === primaStrum) apri('opzioni'); });
  // una voce del menu «⋯» lo chiude; «Generatori» apre le opzioni, dove sta il suo riquadro
  menu.addEventListener('click', e => {
    if (e.target.closest('.mmGenBtn button')) { apri('opzioni'); q('.mmPannello').scrollTop = 0; }
    else if (e.target.closest('.mmVoce:not(.mmInterr), .mmGuida')) setTimeout(() => apri(''), 0);
  });
  // il map maker chiude il menu File a ogni clic fuori: qui nel «⋯» l'elenco resta sempre in vista
  radice.addEventListener('click', () => { const m = q('.mmMenu'); if (aperto === 'menu' && m) m.hidden = false; });
  addEventListener('resize', misura);
  addEventListener('load', misura);
  misura();

  return {
    aggiorna,
    // col telefono coricato un tocco sulla mappa chiude soltanto il semicerchio o il menu, senza disegnare.
    // In verticale la mappa sopra il foglio si usa normalmente
    chiudiSopra() { if (modo !== 'cor' || (aperto !== 'strumenti' && aperto !== 'menu')) return false; apri(''); return true; },
    // il menu dell'area scelta sta in un foglio come gli altri, non sopra i comandi. Falso = vista larga, resta il menu di sempre
    foglioArea(m, nome) {
      if (!modo) return false;
      menu.append(m); if (aperto !== 'area') apri('area'); else alza(salvate().area);
      titolo.textContent = nome; return true;
    },
    chiudiArea() { if (aperto === 'area') { aperto = 'menu'; apri(''); } },
    // quanta mappa resta libera (in pixel della finestra) col foglio aperto
    libera() {
      const barra = q('.mmBarra').getBoundingClientRect(), f = menu.getBoundingClientRect(), r = radice.getBoundingClientRect();
      return modo === 'cor' ? { x0: r.left + (parseFloat(radice.style.getPropertyValue('--mm-sx')) || 0) + 46, y0: barra.bottom + 8, x1: f.left - 8, y1: r.bottom - 8 }
        : { x0: r.left + 8, y0: barra.bottom + 8, x1: r.right - 8, y1: testa.getBoundingClientRect().top - 8 };
    }
  };
};
