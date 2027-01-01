// ---------- Il disegno del busto (creatore di segnalini): il telaio ----------
// Tutto è disegnato qui, a pezzi, in stile fumetto: contorni scuri, colori netti e un'ombra sola.
// I pezzi nascono dalle misure della «ricetta», così combaciano sempre anche muovendo i cursori.
// La tela di lavoro è un quadrato di 1000; `bustoDisegna` la porta alla misura chiesta.
// I pezzi stanno nel catalogo `BUSTO`, riempito da busto-testa.js, busto-segni.js e busto-corpo.js:
// ogni voce ha un nome (`n`) e una o più funzioni che disegnano il suo strato.

const BUSTO_INCHIOSTRO = '#22141c';
const BUSTO_ORO = '#e0ae40', BUSTO_FERRO = '#8d96a6', BUSTO_CUOIO = '#6b3f28', BUSTO_AVORIO = '#efe3c4';
const BUSTO = { specie: {}, capelli: {}, barba: {}, occhi: {}, sopracciglia: {}, naso: {}, bocca: {}, orecchie: {}, corna: {}, zanne: {},
  cicatrice: {}, pittura: {}, volto: {}, copricapo: {}, vestito: {}, oggetto: {}, sfondo: {}, cornice: {} };

const BUSTO_BASE = Object.freeze({
  v: 1, specie: 'umano', eta: 'adulto', spalle: 0,
  viso: 'ovale', visoLargo: 0, mento: 0,
  occhi: 'mandorla', occhiGrandi: 0, occhiDistanza: 0, occhiAltezza: 0, sopracciglia: 'normali', sopraccigli: 0,
  naso: 'dritto', nasoGrande: 0, nasoLargo: 0, nasoAltezza: 0,
  bocca: 'calma', boccaLarga: 0, boccaAltezza: 0,
  orecchie: 'tonde', corna: 'nessuna', zanne: 'nessune',
  capelli: 'corti', barba: 'nessuna', cicatrice: 'nessuna', pittura: 'nessuna', volto: 'niente',
  copricapo: 'nessuno', vestito: 'corazza', oggetto: 'nessuno',
  orecchino: false, anelloNaso: false, collana: false, cerchietto: false,
  pelle: '#d99c74', colCapelli: '#8a3f22', colOcchi: '#3f8a7a', colVestito: '#2f5a46', colCopricapo: '#3d3366',
  colPittura: '#b23a3a', sfondo: '#4a5a82', cornice: '#c9973b', motivo: 'luna', bordo: 'liscia'
});

const BUSTO_VISI = { ovale: { n: 'Ovale', mascella: 122, k: .62, punta: 46 }, squadrato: { n: 'Squadrato', mascella: 146, k: .86, punta: 72 },
  affilato: { n: 'Affilato', mascella: 100, k: .46, punta: 20 }, tondo: { n: 'Tondo', mascella: 150, k: .66, punta: 70 },
  lungo: { n: 'Lungo', mascella: 116, k: .8, punta: 52, giu: 34 }, largo: { n: 'Mascellone', mascella: 164, k: .9, punta: 88 } };

function bustoMescola(a, b, t) {
  const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const x = h(a), y = h(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const bustoScuro = (c, t) => bustoMescola(c, '#2a1140', t), bustoChiaro = (c, t) => bustoMescola(c, '#fff1d8', t);

/** Tiene della ricetta solo le voci conosciute e del tipo giusto (può arrivare da un file altrui). */
function bustoPulisci(r) {
  const o = { ...BUSTO_BASE };
  for (const k of Object.keys(BUSTO_BASE)) {
    const v = r ? r[k] : undefined, b = BUSTO_BASE[k];
    if (typeof b === 'number') { if (Number.isFinite(v)) o[k] = Math.max(-100, Math.min(100, v)); }
    else if (typeof b === 'boolean') { if (typeof v === 'boolean') o[k] = v; }
    else if (b[0] === '#') { if (/^#[0-9a-f]{6}$/i.test(v)) o[k] = v; }
    else if (typeof v === 'string' && /^[a-zA-Z]{1,20}$/.test(v)) o[k] = v;
  }
  for (const k of Object.keys(BUSTO)) if (k in o && b0(k) && !Object.hasOwn(BUSTO[k], o[k])) o[k] = BUSTO_BASE[k];
  if (!Object.hasOwn(BUSTO_VISI, o.viso)) o.viso = 'ovale';
  o.v = 1;
  return o;
  function b0(k) { return typeof BUSTO_BASE[k] === 'string' && BUSTO_BASE[k][0] !== '#'; }
}

/** La tela e le misure che i pezzi usano. */
function bustoAttrezzi(g, o) {
  const P = d => new Path2D(d), ink = BUSTO_INCHIOSTRO, cx = 500;
  /** Un pezzo: riempimento, ombre e luci ritagliate dentro, contorno. */
  const pezzo = (d, col, { ombre = [], luci = [], tratto = 9 } = {}) => {
    const p = typeof d === 'string' ? P(d) : d;
    g.fillStyle = col; g.fill(p);
    if (ombre.length || luci.length) {
      g.save(); g.clip(p);
      g.fillStyle = bustoScuro(col, .3); for (const s of ombre) g.fill(P(s));
      g.fillStyle = bustoChiaro(col, .32); for (const s of luci) g.fill(P(s));
      g.restore();
    }
    if (tratto) { g.strokeStyle = ink; g.lineWidth = tratto; g.stroke(p); }
  };
  const riga = (d, largo = 7, col = ink) => { g.strokeStyle = col; g.lineWidth = largo; g.stroke(P(d)); };
  const cerchio = (x, y, r, col, tratto = 6) => {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = col; g.fill();
    if (tratto) { g.strokeStyle = ink; g.lineWidth = tratto; g.stroke(); }
  };
  /** Disegna due volte, a sinistra e specchiato a destra (con le coordinate di sinistra). */
  const specchio = fn => { fn(-1); g.save(); g.translate(1000, 0); g.scale(-1, 1); fn(1); g.restore(); };

  const sp = BUSTO.specie[o.specie];
  const forma = BUSTO_VISI[o.viso];
  const giovane = o.eta === 'giovane';
  const W = 162 + o.visoLargo * .28, J = forma.mascella + o.visoLargo * .22;
  const basso = 650 + (forma.giu || 0) + o.mento * .42 - (giovane ? 12 : 0);
  const F = W / 162;                               // capelli, cappelli e orecchie seguono la larghezza della testa
  const largo = (fn, k = F) => { g.save(); g.translate(cx, 0); g.scale(k, 1); g.translate(-cx, 0); fn(); g.restore(); };
  const ey = 420 + o.occhiAltezza * .24, gap = 74 + o.occhiDistanza * .2, es = 1 + o.occhiGrandi * .0028 + (giovane ? .1 : 0) + (sp.occhi || 0);
  const mw = 52 + o.boccaLarga * .24, my = Math.min(basso - 58, 562 + o.boccaAltezza * .2);
  const B = (1 + o.spalle * .0022) * (sp.spalle || 1);       // la corporatura: spalle e collo
  const collo = (sp.collo || 74) * Math.sqrt(B);
  return { g, o, sp, P, cx, pezzo, riga, cerchio, specchio, largo, W, J, F, B, basso, collo, forma, ey, gap, es, mw, my,
    muso: !!sp.muso, pelle: o.pelle, pelo: o.colCapelli, stoffa: o.colVestito, tinta: o.colCopricapo,
    ferro: BUSTO_FERRO, cuoio: BUSTO_CUOIO, oro: BUSTO_ORO, avorio: BUSTO_AVORIO };
}

/** Gli strati del busto, dal fondo al davanti. */
function bustoStrati(g, o) {
  const k = bustoAttrezzi(g, o);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const { pezzo, riga, P, cx, W, J, basso, collo, B, pelle } = k;
  const voce = gruppo => BUSTO[gruppo][o[gruppo]] || {};
  const vest = voce('vestito'), cap = voce('copricapo'), capelli = voce('capelli'), ogg = voce('oggetto');
  const largoCorpo = fn => k.largo(fn, B);

  k.coperto = !!cap.taglia;                 // il copricapo copre la cima della testa
  // ---- dietro a tutto ----
  ogg.dietro?.(k);
  largoCorpo(() => vest.dietro?.(k));
  cap.dietro?.(k);
  if (!(k.coperto && capelli.sottoIlCappello)) capelli.dietro?.(k);
  k.sp.dietro?.(k);

  // ---- collo e vestiti ----
  pezzo(`M${cx - collo} 540 C${cx - collo + 6} 630 ${cx - collo - 10} 680 ${cx - collo - 45} 730 C440 810 560 810 ${cx + collo + 45} 730 C${cx + collo + 10} 680 ${cx + collo - 6} 630 ${cx + collo} 540Z`, k.sp.pellicciaCollo || pelle,
    { ombre: [`M300 540 L700 540 L700 ${basso - 40} C600 ${basso + 70} 400 ${basso + 70} 300 ${basso - 40}Z`] });
  k.sp.gola?.(k);
  largoCorpo(() => vest.disegna?.(k));
  if (o.collana) {
    riga(`M${cx - collo - 30} 726 C${cx - 50} 850 ${cx + 50} 850 ${cx + collo + 30} 726`, 12);
    riga(`M${cx - collo - 30} 726 C${cx - 50} 850 ${cx + 50} 850 ${cx + collo + 30} 726`, 6, k.oro);
    pezzo('M500 800 L528 836 L500 878 L472 836Z', '#4aa7c9', { luci: ['M500 806 L476 836 L500 836Z'], tratto: 6 });
  }

  // ---- orecchie, testa, viso ----
  const orecchie = voce('orecchie');
  if (!orecchie.sopra && !cap.copreOrecchie) orecchie.disegna?.(k);
  const viso = k.sp.viso ? k.sp.viso(k) : `M500 185 C${cx - W * .7} 185 ${cx - W} 270 ${cx - W} 390 C${cx - W} 462 ${cx - J - 14} 512 ${cx - J} 560 C${cx - J * k.forma.k} ${basso - 36} ${cx - k.forma.punta} ${basso} 500 ${basso} C${cx + k.forma.punta} ${basso} ${cx + J * k.forma.k} ${basso - 36} ${cx + J} 560 C${cx + J + 14} 512 ${cx + W} 462 ${cx + W} 390 C${cx + W} 270 ${cx + W * .7} 185 500 185Z`;
  k.sagoma = viso;
  pezzo(viso, pelle, {
    ombre: [`M${cx + W} 300 C${cx + W - 26} 390 ${cx + W - 2} 470 ${cx + J - 26} 545 C${cx + J * .55} ${basso - 45} 545 ${basso - 8} 490 ${basso + 6} L760 ${basso + 30} L760 300Z`,
      'M300 255 C420 318 580 318 700 255 L700 180 L300 180Z'],
    luci: [`M${cx - W + 34} 455 C${cx - W + 50} 438 ${cx - W + 78} 440 ${cx - W + 92} 462 C${cx - W + 72} 478 ${cx - W + 46} 478 ${cx - W + 34} 455Z`]
  });
  g.save(); g.clip(P(viso));
  k.sp.macchie?.(k);
  voce('pittura').disegna?.(k);
  g.restore();
  if (o.eta === 'anziano') {
    const r = bustoScuro(pelle, .45);
    for (const [x, y] of [[62, 268], [74, 292]]) riga(`M${cx - x} ${y} C${cx - 30} ${y - 10} ${cx + 30} ${y - 10} ${cx + x} ${y}`, 5, r);
    k.specchio(() => {
      riga(`M${cx - k.gap - 46} ${k.ey + 6} l-20 -10 M${cx - k.gap - 44} ${k.ey + 20} l-20 4`, 5, r);
      riga(`M${cx - k.gap - 24} ${k.ey + 34} C${cx - k.gap - 4} ${k.ey + 46} ${cx - k.gap + 16} ${k.ey + 42} ${cx - k.gap + 26} ${k.ey + 34}`, 5, r);
      if (!k.muso) riga(`M${cx - 48} 508 C${cx - 74} 530 ${cx - 82} 552 ${cx - 80} 578`, 5, r);
    });
  }

  // ---- occhi, naso, bocca ----
  k.sp.sottoOcchi?.(k);
  voce('occhi').disegna?.(k);
  voce('sopracciglia').disegna?.(k);
  if (k.muso) k.sp.muso(k);
  else {
    g.save();
    const ng = 1 + o.nasoGrande * .0035, nl = 1 + o.nasoLargo * .004;
    g.translate(cx, 500 + o.nasoAltezza * .2); g.scale(ng * nl, ng); g.translate(-cx, -500);
    (k.sp.naso || voce('naso').disegna)?.(k);
    g.restore();
    (k.sp.bocca || voce('bocca').disegna)?.(k);
  }
  voce('zanne').disegna?.(k);
  voce('cicatrice').disegna?.(k);
  if (o.anelloNaso) {
    const y = (k.muso ? 548 : 514) + o.nasoAltezza * .2;
    for (const [w, c] of [[14, BUSTO_INCHIOSTRO], [7, k.oro]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(cx, y, 17, -.35, Math.PI + .35); g.stroke(); }
  }

  // ---- davanti al viso ----
  voce('barba').disegna?.(k);
  voce('volto').disegna?.(k);
  // sotto un copricapo i capelli che lo bucherebbero restano coperti
  g.save();
  if (cap.taglia) g.clip(cap.taglia(k));
  capelli.davanti?.(k);
  g.restore();
  if (orecchie.sopra && !cap.copreOrecchie) orecchie.disegna?.(k);
  if (o.cerchietto) {
    pezzo(`M${cx - W + 4} 322 C${cx - 70} 292 ${cx + 70} 292 ${cx + W - 4} 322 L${cx + W - 2} 342 C${cx + 70} 314 ${cx - 70} 314 ${cx - W + 2} 342Z`, k.oro, { tratto: 6 });
    pezzo('M500 282 L522 308 L500 336 L478 308Z', '#4aa7c9', { luci: ['M500 290 L478 308 L500 308Z'], tratto: 6 });
  }
  cap.disegna?.(k);
  if (!(k.coperto && voce('corna').sottoIlCappello)) voce('corna').disegna?.(k);
  if (orecchie.sopra && cap.copreOrecchie) orecchie.disegna?.(k);        // le orecchie in cima bucano il cappello
  if (o.orecchino && !cap.copreLati) {
    const x = cx - W - (orecchie.largo || 16);
    for (const [w, c] of [[16, BUSTO_INCHIOSTRO], [8, k.oro]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, 498, 20, 0, Math.PI * 2); g.stroke(); }
  }
  largoCorpo(() => vest.davanti?.(k));
  ogg.davanti?.(k);
}

/** Disegna il busto della ricetta in un canvas nuovo di lato `lato`: tondo, con la sua cornice. */
function bustoDisegna(ricetta, lato, { cornice = true, ritaglio = null } = {}) {
  const o = bustoPulisci(ricetta);
  const c = document.createElement('canvas');
  c.width = c.height = lato;
  const g = c.getContext('2d');
  // `ritaglio` = [x, y, l] sulla tela da 1000: serve alle miniature (solo il naso, solo la bocca…)
  if (ritaglio) { const k = lato / ritaglio[2]; g.scale(k, k); g.translate(-ritaglio[0], -ritaglio[1]); }
  else {
    g.scale(lato / 1000, lato / 1000);
    if (cornice) { g.save(); g.beginPath(); g.arc(500, 500, 462, 0, Math.PI * 2); g.clip(); }
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  BUSTO.sfondo[o.motivo].disegna(g, o.sfondo);
  // con un cappello alto il busto si fa un poco più piccolo, così ci sta tutto
  const alto = BUSTO.copricapo[o.copricapo].alto || BUSTO.corna[o.corna].alto || BUSTO.orecchie[o.orecchie].alto || BUSTO.specie[o.specie].alto;
  const s = alto ? .8 : .9;
  g.save(); g.translate(500, 1000); g.scale(s, s); g.translate(-500, alto ? -990 : -1103); bustoStrati(g, o); g.restore();
  if (cornice && !ritaglio) {
    g.restore();                                   // via il cerchio interno: la cornice sta sopra
    BUSTO.cornice[o.bordo].disegna(g, o.cornice);
  }
  return c;
}
