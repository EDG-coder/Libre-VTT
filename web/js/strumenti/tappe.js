// Le strade di «Cosa vuoi fare?» al tavolo: «Provo subito», le 6 tappe di «Preparo una sessione» e i comandi di chi gioca.
// Un riquadro in basso a destra che non blocca niente: si va avanti FACENDO (o con «Avanti»). Testi in tutorial-passi.js.
(function () {
  'use strict';
  const P = window.LIBRE_TUTORIAL_PASSI;
  if (!P || !P.PERCORSI || window.LIBRE_TAPPE || document.documentElement.classList.contains('vista-giocatore') || document.documentElement.classList.contains('mm-finestra')) return;
  // l'indirizzo si legge subito: il tavolo lo ripulisce appena parte
  const Q = new URLSearchParams(location.search), STRADA = Q.get('tut'), DALLA_HOME = Q.has('pref');
  const tr = (s, v) => (window.LIBRE_I18N ? window.LIBRE_I18N.t(s, v) : s);
  const tocco = () => document.documentElement.classList.contains('ui-touch') || matchMedia('(pointer: coarse)').matches;
  // telefono (in verticale o coricato): riquadro piccolo, che si mette dove non copre quello che va toccato
  const classe = c => document.documentElement.classList.contains(c);
  const telefono = () => classe('ui-tel') || classe('ui-cassetto');
  const nodo = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  const stile = document.createElement('style');
  stile.textContent = `
  #tappe { position: fixed; right: 30px; top: 110px; width: min(350px, calc(100vw - 24px)); max-height: calc(100vh - 130px); overflow: auto; box-sizing: border-box; z-index: 2147482000; background: #1c2130; color: #e9edf5; border: 1px solid #3b4460; border-radius: 16px; padding: 18px 20px; font: 17px/1.5 Inter, system-ui, "Segoe UI", sans-serif; box-shadow: 0 18px 50px rgba(0,0,0,.55); }
  #tappe.tpBasso { top: auto; right: auto; left: max(12px, calc(46% - 60px)); bottom: 90px; width: min(400px, calc(100vw - 24px)); }
  #tappe h3 { margin: 0; font-size: 21px; color: #fff; }
  #tappe .tpTesta { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
  #tappe .tpDove { margin-left: auto; color: #98a2b5; font-size: 16px; }
  #tappe button { font: inherit; font-weight: 600; color: #eef1f7; background: #262d40; border: 1px solid #3b4460; border-radius: 10px; padding: 9px 12px; cursor: pointer; }
  #tappe button.tpVai { background: #7c5cff; border-color: #7c5cff; color: #fff; }
  #tappe .tpMeno { padding: 2px 11px; }
  #tappe .tpBarre { display: flex; gap: 6px; margin-top: 13px; }
  #tappe .tpBarre i { flex: 1; height: 5px; border-radius: 3px; background: #3b4460; }
  #tappe .tpBarre i.fatta { background: #2ee6a6; }
  #tappe .tpBarre i.ora { background: #7c5cff; }
  #tappe ol { list-style: none; margin: 10px 0 0; padding: 0; }
  #tappe ol button { width: 100%; text-align: left; background: none; border: 0; padding: 4px 0; display: flex; gap: 10px; font-weight: 400; color: #98a2b5; }
  #tappe ol small { margin-left: auto; font-size: 16px; color: #c3cad8; }
  #tappe ol li.ora button { color: #fff; font-weight: 600; }
  #tappe ol li.ora button span:first-child { color: #a995ff; }
  #tappe ol li.fatta button { color: #2ee6a6; }
  #tappe p { margin: 6px 0 0; font-size: 18px; }
  #tappe .tpTempo { color: #c3cad8; font-size: 16px; }
  #tappe .tpSpiega { margin-top: 14px; padding: 12px 13px; border-radius: 11px; background: rgba(46,230,166,.12); border: 1px solid rgba(46,230,166,.45); color: #c9fbe8; font-size: 17px; }
  #tappe .tpAzioni { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  #tappe .tpAzioni button { flex: 1; }
  #tappe.tpPiccolo > :not(.tpTesta) { display: none; }
  #tpAnello { position: fixed; pointer-events: none; z-index: 2147481999; border-radius: 50%; box-shadow: 0 0 0 3px #7c5cff, 0 0 0 9px rgba(124,92,255,.35); }
  #tpFreccia { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 2147481998; overflow: visible; }
  #tpFreccia path { fill: none; stroke: #7c5cff; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 2px #fff); }
  @media (max-height: 820px) and (min-width: 601px) { #tappe:not(.tpBasso) { top: 60px; max-height: calc(100vh - 72px); width: min(390px, calc(100vw - 24px)); padding: 12px 18px; line-height: 1.4; } #tappe:not(.tpBasso) ol { margin-top: 6px; } #tappe:not(.tpBasso) ol button { padding: 1px 0; } #tappe:not(.tpBasso) .tpSpiega { margin-top: 8px; padding: 8px 11px; } #tappe:not(.tpBasso) .tpAzioni { margin-top: 8px; gap: 6px; } #tappe:not(.tpBasso) .tpAzioni button { padding: 6px 10px; line-height: 1.25; } }
  @media (max-width: 600px) { #tappe, #tappe.tpBasso { top: auto; left: 12px; right: 12px; bottom: 12px; width: auto; max-height: 45vh; } }`;
  stile.textContent += `
  #tappe.tpTel, #tappe.tpTel.tpBasso { right: auto; bottom: auto; width: min(370px, calc(100vw - 20px)); max-height: 60vh; padding: 10px 12px; border-radius: 14px; font-size: 15px; line-height: 1.35; overscroll-behavior: contain; }
  html.ui-coricato #tappe.tpTel { width: 270px; max-height: calc(100vh - 20px); }
  #tappe.tpTel h3 { font-size: 16px; margin-right: auto; }
  #tappe.tpTel .tpTesta { gap: 6px; }
  #tappe.tpTel .tpTesta button { min-width: 36px; min-height: 32px; padding: 2px 8px; font-size: 14px; }
  #tappe.tpTel p { font-size: 15px; margin-top: 4px; }
  #tappe.tpTel .tpAzioni { margin-top: 8px; gap: 6px; }
  #tappe.tpTel .tpAzioni button { padding: 7px 8px; font-size: 14px; line-height: 1.2; }
  #tappe.tpTel ol { font-size: 15px; }
  #tappe.tpTel ol small, #tappe.tpTel .tpDove { font-size: 14px; }
  #tappe.tpTel.tpPiccolo { width: auto; max-width: min(300px, calc(100vw - 20px)); padding: 6px 8px 6px 12px; }
  #tappe.tpTel.tpPiccolo .tpBasta, #tappe.tpTel.tpPiccolo .tpDove { display: none; }
  body:has(#tutGuida) :is(#tappe, #tpAnello, #tpFreccia) { visibility: hidden; }`;
  document.head.appendChild(stile);

  let box = null, anello = null, giro = null, timer = 0, piccolo = false;
  // sul telefono: aperto un pannello o una finestra il riquadro si riduce al titolo; aMano = scelta col pulsante
  let aMano = null, coperto = false, elenco = false;

  // ---------- cosa c'è sul tavolo ----------
  const stato = () => (typeof settings !== 'undefined' ? settings : {});
  const muri = () => (typeof cur !== 'undefined' && cur && cur.luce && cur.luce.muri) || [];
  const tiri = () => (typeof chat !== 'undefined' ? chat.filter(m => m && m.kind === 'roll').length : 0);
  const conSegnalino = mostro => typeof sheets !== 'undefined' && sheets.some(s => (s.tpl === 'mostro') === mostro && document.querySelector(`.photo[data-sheet="${s.id}"]`));
  const danni = () => (typeof chat !== 'undefined' && typeof eDanno === 'function' ? chat.filter(eDanno).length : 0);
  // i PF dei mostri, uno per uno: quelli della scheda e le caselle sui loro segnalini
  const pfMostri = () => new Map(typeof sheets === 'undefined' ? [] : sheets.filter(s => s.tpl === 'mostro').flatMap(s =>
    [['s' + s.id, String(s.f.hp)], ...[...document.querySelectorAll(`.photo[data-sheet="${s.id}"]`)].map(p => ['t' + p.dataset.pid, p.dataset.vals || ''])]));
  // cambiati rispetto a quando è iniziata la tappa; un mostro aggiunto dopo conta da quando compare
  const pfCambiati = base => [...pfMostri()].some(([k, v]) => { if (!base.has(k)) base.set(k, v); return base.get(k) !== v; });
  const disegnoMuri = () => muri().map(w => [w.id, w.x1, w.y1, w.x2, w.y2, !!w.porta].join()).sort().join(';');
  const posizione = () => { const p = document.querySelector('.photo[data-pid="tk0"]'); return p ? p.style.left + p.style.top : ''; };
  const FATTO = {
    muovi: g => g.base.pos && posizione() && posizione() !== g.base.pos,
    porta: () => muri().some(w => w.porta && w.aperta),
    dado: g => tiri() > g.base.tiri,
    // un'immagine caricata (lo sfondo di partenza non lo è) oppure una mappa applicata dal map maker
    mappa: () => (typeof scenes !== 'undefined' && scenes.some(s => s.mm)) || (typeof cur !== 'undefined' && cur && cur.bg && cur.bg.url && cur.bg.aid != null),
    // muri e una porta, e disegnati o cambiati adesso: una mappa che li ha già non salta la spiegazione
    muri: g => muri().some(w => !w.porta) && muri().some(w => w.porta) && disegnoMuri() !== g.base.muri,
    personaggio: () => conSegnalino(false),
    mostro: () => conSegnalino(true),
    // turni accesi, un tiro di danni e i PF di un mostro cambiati: prima la spiegazione resta lì
    round: g => !!(stato().turni && stato().turni.on) && pfCambiati(g.base.pf) && danni() > g.base.danni,
    vedono: () => { const a = document.getElementById('luceAnte'); return !!(a && a.checked) || !!(stato().publicScene && typeof cur !== 'undefined' && cur && stato().publicScene === cur.id); },
    vista: g => g.base.vista && vista() !== g.base.vista,
    muovere: g => g.base.miei && miei() !== g.base.miei,
    chat: g => tiri() > g.base.tiri
  };
  const vista = () => { const s = document.getElementById('stage'); return s ? s.style.transform : ''; };
  const miei = () => [...document.querySelectorAll('.photo')].map(p => p.style.left + p.style.top).join();

  // ---------- le azioni dei pulsanti ----------
  const clic = sel => { const e = document.querySelector(sel); if (e) e.click(); return !!e; };
  const scheda = t => { if (!document.querySelector('#side.open')) clic('#sideToggle'); clic(`#side .tab[data-tab="${t}"]`); };
  const attrezzo = (box, grip) => { const b = document.querySelector(box); if (b && !b.classList.contains('open')) clic(grip); };
  const AZIONI = {
    immagini: () => scheda('assets'),
    schede: () => scheda('sheets'),
    compendio: () => scheda('comp'),
    mapmaker: () => { const c = document.getElementById('mapMakerCk'); if (c && !c.checked) c.click(); if (window.LibreMapMaker) window.LibreMapMaker.apri(); },
    muri: () => { if (window.visibilitaScheda) { attrezzo('#luceBox', '#luceBox .tgrip'); window.visibilitaScheda('muri'); } },
    visibilita: () => attrezzo('#luceBox', '#luceBox .tgrip'),
    turni: () => attrezzo('#turniBox', '#turniBox .tgrip')
  };

  // ---------- dove si era arrivati ----------
  const K_GIOC = 'libre-tutorial-giocatore';
  function salva() {
    if (!giro) return;
    if (giro.strada === 'tappe' && typeof settings !== 'undefined') {
      settings.tappe = { i: giro.i, fatte: giro.fatte };
      if (typeof scheduleBoardSave === 'function') scheduleBoardSave();
    }
  }
  function nuovaBase() { giro.base = { tiri: tiri(), pos: posizione(), vista: vista(), miei: miei(), danni: danni(), pf: pfMostri(), muri: disegnoMuri() }; }
  function vai(i) {
    giro.i = Math.max(0, i);
    nuovaBase(); salva(); disegna();
  }
  function prossima() {
    const n = giro.passi.length;
    for (let k = 1; k <= n; k++) { const j = (giro.i + k) % n; if (!giro.fatte[giro.passi[j].id]) return vai(j); }
    giro.finito = true; salva(); disegna();
  }
  // Aprendo una scheda che finirebbe sotto «La tua sessione», il riquadro si fa piccolo; chiuse le schede torna.
  // Una volta per scheda: se lo si riapre a mano, resta aperto.
  const viste = new WeakSet();
  let fattoPiccolo = false;
  function scansaSchede() {
    if (!box || giro.strada !== 'tappe' || telefono()) return;
    const schede = [...document.querySelectorAll('.sheetWin')].filter(w => w.getClientRects().length);
    const nuove = schede.filter(w => !viste.has(w));
    nuove.forEach(w => viste.add(w));
    if (!piccolo) {
      const r = box.getBoundingClientRect();
      if (nuove.some(w => { const q = w.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; })) { piccolo = fattoPiccolo = true; disegna(); }
    } else if (fattoPiccolo && !schede.length) { piccolo = fattoPiccolo = false; disegna(); }
  }
  // ---------- telefono: dove mettere il riquadro ----------
  const rett = sel => [...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect())
    .filter((r, k) => r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth);
  const APERTI = '#side.open, .sheetWin, .finW, #toolDrawer .tool.open .tbody, #sceneMenu, #ctx';
  function posiziona() {
    if (!box || !giro) return;
    const tel = telefono();
    box.classList.toggle('tpTel', tel);
    if (!tel) { box.style.left = box.style.top = ''; return; }
    box.style.right = '';
    const aperti = rett(APERTI).filter(r => r.width > 90 && r.height > 60);
    if (!!aperti.length !== coperto) { coperto = !!aperti.length; aMano = null; }
    const ridotto = aMano !== null ? aMano : coperto;
    box.classList.toggle('tpPiccolo', ridotto);
    const meno = box.querySelector('.tpMeno');
    if (meno) { meno.textContent = ridotto ? '▢' : '–'; meno.setAttribute('aria-label', tr(ridotto ? 'Ingrandisci' : 'Riduci')); }

    const radice = getComputedStyle(document.documentElement), sa = l => parseFloat(radice.getPropertyValue('--sa-' + l)) || 0;
    const W = innerWidth, H = innerHeight, w = box.offsetWidth, h = box.offsetHeight;
    const s = giro.finito ? null : giro.passi[giro.i];
    // cosa non coprire, dal più importante: il bersaglio del passo, il pulsante degli strumenti, ciò che è aperto, le barre
    const pesi = [];
    const evita = (rr, peso) => rr.forEach(r => pesi.push([r, peso]));
    if (s && !coperto) { const e = bersaglio(s); if (e) evita([e.getBoundingClientRect()], 100); if (s.freccia) evita(rett(s.freccia), 100); }
    // il pulsante degli strumenti conta solo se si vede (col pannello aperto sta lì sotto)
    if (!rett('#side.open, .sheetWin').length) evita(rett('#toolDrawer.closed > .dhandle'), 80);
    evita(rett('#side.open .tabs, .sheetWin .stitle'), 20);
    evita(aperti, 30);
    evita(rett('#sceneBtn, #layerSwitch, #sideToggle'), 10);
    const alto = sa('top') + 6, basso = H - sa('bottom') - h - 6;
    const posti = [];
    if (classe('ui-coricato')) {
      const dx = W - sa('right') - 46 - w, sx = sa('left') + 52;
      for (const y of [8, H - h - 8, H - h - 70]) posti.push([dx, y], [sx, y]);
    } else {
      const barra = rett('#sceneBtn')[0], maniglia = rett('#toolDrawer.closed > .dhandle')[0];
      const x = Math.max(10, (W - w) / 2);
      posti.push([x, barra && barra.top < H / 2 ? barra.bottom + 8 : alto], [x, (maniglia ? maniglia.top - h - 8 : basso)], [x, basso], [x, alto]);
    }
    // con qualcosa di aperto, a parità si va in basso: in alto ci sono i titoli e le linguette
    if (coperto && !classe('ui-coricato')) posti.unshift([posti[0][0], basso]);
    let meglio = null, minimo = Infinity;
    for (const [x, y] of posti) {
      const q = { l: x, t: Math.max(2, Math.min(y, H - h - 2)), r: x + w };
      q.b = q.t + h;
      const costo = pesi.reduce((t, [r, p]) => t + p * Math.max(0, Math.min(q.r, r.right) - Math.max(q.l, r.left)) * Math.max(0, Math.min(q.b, r.bottom) - Math.max(q.t, r.top)), 0);
      if (costo < minimo) { minimo = costo; meglio = q; }
    }
    box.style.left = meglio.l + 'px'; box.style.top = meglio.t + 'px';
  }
  // il bersaglio del passo; se è uno strumento nel cassetto chiuso, il pulsante che lo apre
  function bersaglio(s) {
    const e = s.anello && document.querySelector(s.anello);
    if (e && telefono() && e.closest('#toolDrawer.closed')) return document.querySelector('#toolDrawer > .dhandle');
    return e;
  }
  function controlla() {
    if (!giro) return;
    scansaSchede();
    // accanto al pannello di destra, non sopra
    const lato = document.querySelector('#side.open');
    if (box && !telefono()) box.style.right = (lato && innerWidth > 900 ? Math.max(12, innerWidth - lato.getBoundingClientRect().left + 12) : 12) + 'px';
    if (giro.finito) return posiziona();
    const s = giro.passi[giro.i];
    let ok = false;
    try { ok = !!(FATTO[s.id] && FATTO[s.id](giro)); } catch {}
    // un punto di partenza preso troppo presto (tavolo non ancora disegnato) si rifà
    if (!giro.base.pos) giro.base.pos = posizione();
    if (ok) { giro.fatte[s.id] = 1; prossima(); } else { posiziona(); disegnaAnello(s); }
  }
  // la freccia tratteggiata da Ilda alla porta (primo passo di «Provo subito»)
  let freccia = null;
  function disegnaFreccia(s) {
    const da = s && s.freccia && document.querySelector(s.anello), a = s && s.freccia && document.querySelector(s.freccia);
    if (!da || !a) { if (freccia) freccia.remove(); freccia = null; return; }
    const p = da.getBoundingClientRect(), q = a.getBoundingClientRect();
    const x1 = p.right + 6, y1 = p.top + p.height / 3, x2 = q.left - 8, y2 = q.top + q.height / 2;
    if (x2 - x1 < 40) { if (freccia) freccia.remove(); freccia = null; return; }
    if (!freccia) {
      freccia = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); freccia.id = 'tpFreccia';
      freccia.innerHTML = '<path stroke-dasharray="3 12"/><path/>';
      document.body.appendChild(freccia);
    }
    const cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - 40, ang = Math.atan2(y2 - cy, x2 - cx);
    const punta = d => `${x2 - 18 * Math.cos(ang + d)} ${y2 - 18 * Math.sin(ang + d)}`;
    freccia.firstChild.setAttribute('d', `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`);
    freccia.lastChild.setAttribute('d', `M${punta(.5)} L${x2} ${y2} L${punta(-.5)}`);
  }
  function disegnaAnello(s) {
    disegnaFreccia(s);
    const e = s && bersaglio(s), r = e && e.getBoundingClientRect();
    if (!r || !r.width) { if (anello) anello.hidden = true; return; }
    if (!anello) { anello = nodo('div'); anello.id = 'tpAnello'; document.body.appendChild(anello); }
    anello.hidden = false;
    anello.style.borderRadius = r.width > r.height * 2 ? '18px' : '50%';
    Object.assign(anello.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
  }

  function chiudi() {
    clearInterval(timer);
    if (box) box.remove(); box = null;
    if (anello) anello.remove(); anello = null;
    if (freccia) freccia.remove(); freccia = null;
    giro = null;
  }

  // ---------- il riquadro ----------
  function disegna() {
    if (!giro) return;
    if (!box) { box = nodo('section'); box.id = 'tappe'; box.dataset.noi18n = ''; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    box.replaceChildren();
    const tel = telefono();
    box.classList.toggle('tpTel', tel);
    box.classList.toggle('tpPiccolo', piccolo);
    box.classList.toggle('tpBasso', giro.strada !== 'tappe');
    const { strada, passi, i, fatte } = giro, s = passi[i];
    const testa = nodo('div', 'tpTesta');
    const nomeStrada = tr(strada === 'prova' ? 'Provo subito' : strada === 'tappe' ? 'La tua sessione' : 'I comandi di chi gioca');
    // nelle tappe il titolo è la strada; altrove il titolo è il passo e la strada sta in alto a destra
    // sul telefono il titolo è sempre il passo; nelle tappe accanto c'è «3/6», che apre l'elenco
    testa.appendChild(nodo('h3', '', giro.finito || (strada === 'tappe' && !tel) ? nomeStrada : tr(s.nome)));
    if (strada !== 'tappe' && !giro.finito && !tel) testa.appendChild(nodo('span', 'tpDove', nomeStrada));
    if (tel && strada === 'tappe' && !giro.finito) {
      const n = nodo('button', 'tpDove', (i + 1) + '/' + passi.length); n.type = 'button';
      n.setAttribute('aria-label', tr('La tua sessione')); n.setAttribute('aria-expanded', String(elenco));
      n.onclick = () => { elenco = !elenco; disegna(); };
      testa.appendChild(n);
    }
    const meno = nodo('button', 'tpMeno', piccolo ? '▢' : '–'); meno.type = 'button';
    meno.setAttribute('aria-label', tr(piccolo ? 'Ingrandisci' : 'Riduci'));
    meno.onclick = () => {
      if (telefono()) aMano = !box.classList.contains('tpPiccolo'); else { piccolo = !piccolo; fattoPiccolo = false; }
      disegna();
    };
    testa.appendChild(meno);
    if (tel && !giro.finito) {
      const via = nodo('button', 'tpBasta', '✕'); via.type = 'button'; via.setAttribute('aria-label', tr('Basta per ora'));
      via.onclick = () => { salva(); chiudi(); };
      testa.appendChild(via);
    }
    box.appendChild(testa);
    const azioni = nodo('div', 'tpAzioni');
    const bottone = (txt, fn, cls) => { const b = nodo('button', cls, tr(txt)); b.type = 'button'; b.onclick = fn; azioni.appendChild(b); };
    if (giro.finito) {
      box.appendChild(nodo('p', '', tr(strada === 'prova' ? 'Ecco fatto: hai mosso un eroe, aperto una porta e tirato un dado.' : strada === 'tappe' ? 'La sessione è pronta e resta tua: la ritrovi fra le campagne.' : 'Ecco tutto quello che ti serve. Buona partita!')));
      bottone('Chiudi', chiudi, strada === 'prova' ? '' : 'tpVai');
      if (strada === 'prova') bottone('Preparo una sessione', preparo, 'tpVai');
      box.appendChild(azioni);
      if (anello) anello.hidden = true;
      disegnaFreccia(null);
      posiziona();
      return;
    }
    const testo = tr((classe('ui-coricato') && s.testoCoricato) || (tocco() && s.testoTocco) || s.testo);
    if (strada === 'tappe' && (!tel || elenco)) {
      box.appendChild(nodo('p', 'tpTempo', tr('Mancano circa {n} minuti. Riprendi quando vuoi.', { n: passi.filter(t => !fatte[t.id]).reduce((a, t) => a + t.min, 0) })));
      const lista = nodo('ol');
      passi.forEach((t, k) => {
        const li = nodo('li', (fatte[t.id] ? 'fatta' : '') + (k === i ? ' ora' : '')), b = nodo('button');
        b.type = 'button';
        b.append(nodo('span', '', fatte[t.id] ? '✓' : k === i ? '●' : '○'), nodo('span', '', tr(t.nome)), nodo('small', '', fatte[t.id] ? '' : tr('{n} min', { n: t.min })));
        b.onclick = () => { elenco = false; vai(k); };
        li.appendChild(b); lista.appendChild(li);
      });
      box.appendChild(lista);
      box.appendChild(nodo('div', 'tpSpiega', testo));
    } else {
      box.appendChild(nodo('p', '', testo));
      const barre = nodo('div', 'tpBarre');
      passi.forEach((t, k) => barre.appendChild(nodo('i', fatte[t.id] ? 'fatta' : k === i ? 'ora' : '')));
      if (!tel) box.appendChild(barre);
    }
    if (!tel) bottone('Basta per ora', () => { salva(); chiudi(); });
    if (strada === 'giocatore') bottone(i === passi.length - 1 ? 'Ho capito' : 'Avanti', () => { fatte[s.id] = 1; prossima(); }, 'tpVai');
    else if (s.id === 'round' || s.id === 'muri') bottone('Ho capito', () => { fatte[s.id] = 1; prossima(); });
    if (strada !== 'giocatore') bottone('Salta questa', () => { fatte[s.id] = fatte[s.id] || 0; if (i === passi.length - 1) { giro.finito = true; salva(); disegna(); } else vai(i + 1); });
    for (const [et, k] of s.azioni || []) bottone(et, () => { AZIONI[k](); }, 'tpVai');
    box.appendChild(azioni);
    posiziona();
    disegnaAnello(s);
  }

  // dalla cripta di prova si passa alla propria sessione: la campagna la crea la home (sul sito, la pagina di chi conduce)
  function preparo() {
    if (window.LIBRE_WEB) { location.href = location.pathname + '?master&strada=tappe' + (Q.get('relay') ? '&relay=' + encodeURIComponent(Q.get('relay')) : ''); return; }
    try { fetch('http://127.0.0.1:' + NET.uiPort + '/api/passaggio', { keepalive: true, mode: 'no-cors' }).catch(() => {}); } catch {}
    location.href = 'http://127.0.0.1:' + NET.uiPort + '/?strada=tappe';
  }
  function avvia(strada) {
    chiudi();
    const passi = P.PERCORSI[strada];
    if (!passi) return;
    const prima = strada === 'tappe' && typeof settings !== 'undefined' && settings.tappe;
    giro = { strada, passi, i: 0, fatte: { ...((prima && prima.fatte) || {}) }, base: {} };
    if (prima) giro.i = Math.min(passi.length - 1, Math.max(0, +prima.i || 0));
    piccolo = false; aMano = null; coperto = false; elenco = false;
    nuovaBase(); disegna(); salva();
    timer = setInterval(controlla, 600);
  }
  window.LIBRE_TAPPE = { avvia, chiudi };
  // girando il telefono cambiano testi e posto
  addEventListener('resize', () => setTimeout(disegna, 250));

  // Trascinando un mostro o una scheda il riquadro si fa piccolo: lasciati lì sotto non finivano sulla mappa
  // (e se poi il segnalino sta dove c'era il riquadro, resta piccolo per farlo vedere).
  document.addEventListener('dragstart', e => {
    const tipi = [...((e.dataTransfer && e.dataTransfer.types) || [])];
    if (!box || piccolo || box.contains(e.target) || !tipi.some(t => /^application\/x-(voce|sheet|asset|token)$/.test(t))) return;
    const r = box.getBoundingClientRect();
    let sotto = false;
    const lasciato = d => { sotto = d.clientX >= r.left && d.clientX <= r.right && d.clientY >= r.top && d.clientY <= r.bottom; };
    const fine = () => {
      document.removeEventListener('drop', lasciato, true); document.removeEventListener('dragend', fine, true);
      if (!sotto && piccolo) { piccolo = false; disegna(); }
    };
    document.addEventListener('drop', lasciato, true); document.addEventListener('dragend', fine, true);
    setTimeout(() => { piccolo = true; disegna(); }, 0);   // cambiare la pagina dentro «dragstart» annullerebbe il trascinamento
  });

  // ---------- all'apertura ----------
  const master = () => (typeof NET !== 'undefined' && NET.on ? !!(NET.me && NET.me.role === 'master') : true);
  const prontoTavolo = () => new Promise(ok => {
    let n = 0;
    const t = setInterval(() => {
      const inRete = typeof NET !== 'undefined' && NET.on;
      // le schermate d'ingresso del sito (giocatore e master)
      const aspetta = [...document.querySelectorAll('.weBox, .mwBox')].some(b => b.getClientRects().length) || document.querySelector('dialog[open]');
      if (!aspetta && (inRete ? !!NET.me : n > 6) && typeof cur !== 'undefined' && cur) { clearInterval(t); ok(); }
      if (++n > 2400) clearInterval(t);
    }, 500);
  });
  let sceltaSito = null;
  async function apertura() {
    const B = window.LIBRE_BENVENUTO;
    // aperto senza la home (`npm start`, sito, invito dal browser): il benvenuto si fa qui
    if (!DALLA_HOME && B) {
      if (window.BAMBINO) await window.BAMBINO.pronto();
      const serve = (window.LIBRE_VOCE && !window.LIBRE_VOCE.modo) && window.BAMBINO && window.BAMBINO.daChiedere();
      if (serve) await B.mostra({});
    }
    // sul sito, chi conduce sceglie già dalla schermata d'ingresso (master-web.js apre poi quello che serve)
    if (window.LIBRE_WEB && window.LIBRE_WEB_MASTER && B && (Q.get('strada') || !B.proposta())) {
      for (let n = 0; n < 200 && !window.LIBRE_APRI_STRADA; n++) await new Promise(r => setTimeout(r, 100));
      if (window.LIBRE_APRI_STRADA) {
        const q = Q.get('strada');           // «scegli» (da «Gioca ora»): si fa la domanda
        const k = q && q !== 'scegli' ? q : await B.cosaFare({ no: 'So già come funziona' });
        if (k !== 'home') { sceltaSito = k; window.LIBRE_APRI_STRADA(k); }
      }
    }
    await prontoTavolo();
    if (sceltaSito === 'prova' || sceltaSito === 'tappe') { setTimeout(() => avvia(sceltaSito), 800); return; }
    if (STRADA === 'prova' || STRADA === 'tappe' || STRADA === 'giocatore') { setTimeout(() => avvia(STRADA), 800); return; }
    if (typeof settings !== 'undefined' && settings.tappe && master() && Object.keys(settings.tappe.fatte || {}).length < P.PERCORSI.tappe.length) return;
    // la proposta, una volta sola, a chi non è passato dalla home
    if (DALLA_HOME || !B || B.proposta()) return;
    const k = await B.cosaFare({ strade: master() ? ['tappe'] : ['entro'], no: 'So già come funziona' });
    if (k === 'tappe') avvia('tappe'); else if (k === 'entro') avvia('giocatore');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apertura); else apertura();
})();
