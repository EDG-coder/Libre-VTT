// ---------- Il disegno del busto (creatore di segnalini) ----------
// Tutto è disegnato qui, a pezzi, in stile fumetto: contorni scuri, colori netti e un'ombra sola.
// I pezzi nascono dalle misure della «ricetta», così combaciano sempre anche muovendo i cursori.
// La tela di lavoro è un quadrato di 1000; `bustoDisegna` la porta alla misura chiesta.

const BUSTO_INCHIOSTRO = '#22141c';

const BUSTO_BASE = Object.freeze({
  v: 1, specie: 'umano',
  viso: 'ovale', visoLargo: 0, mento: 0,
  occhi: 'mandorla', occhiGrandi: 0, occhiDistanza: 0, occhiAltezza: 0, sopraccigli: 0,
  naso: 'dritto', nasoGrande: 0, nasoLargo: 0, nasoAltezza: 0,
  bocca: 'calma', boccaLarga: 0, boccaAltezza: 0,
  capelli: 'corti', barba: 'nessuna', vestito: 'corazza',
  cicatrice: false, benda: false, orecchino: false, cerchietto: false,
  pelle: '#d99c74', colCapelli: '#8a3f22', colOcchi: '#3f8a7a', colVestito: '#2f5a46', sfondo: '#4a5a82', cornice: '#c9973b'
});

// che cosa porta con sé una specie: le orecchie (quanto sono a punta), le zanne e qualche misura
const BUSTO_SPECIE = {
  umano: { punta: -38, zanne: false, dati: { pelle: '#d99c74', visoLargo: 0, mento: 0 } },
  elfo: { punta: 34, zanne: false, dati: { pelle: '#e8b894', visoLargo: -25, mento: 10, viso: 'affilato' } },
  nano: { punta: -30, zanne: false, dati: { pelle: '#c9855f', visoLargo: 55, mento: -35, viso: 'squadrato', barba: 'lunga', naso: 'largo', nasoGrande: 35 } },
  orco: { punta: 8, zanne: true, dati: { pelle: '#7d9a5a', visoLargo: 45, mento: 10, viso: 'squadrato', naso: 'largo', sopraccigli: 60, colOcchi: '#d8a02a' } }
};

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
    else if (typeof v === 'string' && /^[a-z]{1,20}$/.test(v)) o[k] = v;
  }
  if (!BUSTO_SPECIE[o.specie]) o.specie = 'umano';
  o.v = 1;
  return o;
}

function bustoStrati(g, o) {
  const P = d => new Path2D(d), cx = 500, ink = BUSTO_INCHIOSTRO;
  /** Un pezzo: riempimento, ombre e luci ritagliate dentro, contorno. */
  const pezzo = (d, col, { ombre = [], luci = [], tratto = 9 } = {}) => {
    const p = P(d);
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
  g.lineJoin = 'round'; g.lineCap = 'round';

  const sp = BUSTO_SPECIE[o.specie];
  const forma = { ovale: { mascella: 122, k: .62, punta: 46 }, squadrato: { mascella: 146, k: .86, punta: 72 }, affilato: { mascella: 100, k: .46, punta: 20 } }[o.viso] || { mascella: 122, k: .62, punta: 46 };
  const W = 162 + o.visoLargo * .28, J = forma.mascella + o.visoLargo * .22, basso = 650 + o.mento * .42;
  const F = W / 162;                               // i capelli e le orecchie seguono la larghezza della testa
  const largo = fn => { g.save(); g.translate(cx, 0); g.scale(F, 1); g.translate(-cx, 0); fn(); g.restore(); };
  const pelo = o.colCapelli, pelle = o.pelle, stoffa = o.colVestito;
  const ferro = '#8d96a6', cuoio = '#6b3f28', oro = '#e0ae40';

  // ---- dietro la testa ----
  if (o.vestito === 'corazza') pezzo('M500 600 C300 590 190 700 90 1100 L910 1100 C810 700 700 590 500 600Z', stoffa,
    { ombre: ['M250 700 C220 830 190 960 160 1100 L340 1100 C300 900 320 770 385 690Z', 'M750 700 C780 830 810 960 840 1100 L660 1100 C700 900 680 770 615 690Z'] });
  if (o.vestito === 'veste') pezzo('M500 120 C320 120 255 280 262 440 C268 580 220 690 175 790 L825 790 C780 690 732 580 738 440 C745 280 680 120 500 120Z', bustoScuro(stoffa, .12),
    { ombre: ['M500 160 C370 160 310 280 315 430 C320 560 290 660 250 760 L750 760 C710 660 680 560 685 430 C690 280 630 160 500 160Z'] });
  largo(() => {
    if (o.capelli === 'lunghi' || o.capelli === 'treccia') pezzo('M500 140 C330 140 285 285 300 420 C310 520 285 620 240 710 C300 735 360 715 395 660 C440 625 560 625 605 660 C640 715 700 735 760 710 C715 620 690 520 700 420 C715 285 670 140 500 140Z', bustoScuro(pelo, .22),
      { ombre: ['M395 660 C385 560 360 500 330 470 C340 580 310 660 240 710 C300 735 360 715 395 660Z', 'M605 660 C615 560 640 500 670 470 C660 580 690 660 760 710 C700 735 640 715 605 660Z'] });
  });

  // ---- collo e vestiti ----
  const collo = o.specie === 'orco' || o.specie === 'nano' ? 98 : 74;
  pezzo(`M${cx - collo} 540 C${cx - collo + 6} 630 ${cx - collo - 10} 680 ${cx - collo - 45} 730 C440 810 560 810 ${cx + collo + 45} 730 C${cx + collo + 10} 680 ${cx + collo - 6} 630 ${cx + collo} 540Z`, pelle,
    { ombre: [`M300 540 L700 540 L700 ${basso - 40} C600 ${basso + 70} 400 ${basso + 70} 300 ${basso - 40}Z`] });
  const busto = 'M385 718 C440 805 560 805 615 718 C760 742 850 830 885 1100 L115 1100 C150 830 240 742 385 718Z';
  if (o.vestito === 'corazza') {
    pezzo(busto, bustoMescola(cuoio, '#3a3440', .5), { ombre: ['M640 790 C700 880 730 970 740 1100 L900 1100 L880 800Z'] });
    pezzo('M385 718 C440 805 560 805 615 718 L646 728 C578 845 422 845 354 728Z', cuoio, { tratto: 7 });
    pezzo('M350 735 L398 718 L760 1100 L670 1100Z', cuoio, { ombre: ['M374 727 L398 718 L760 1100 L715 1100Z'], tratto: 7 });
    for (const s of [-1, 1]) {
      const X = x => cx + s * x;
      pezzo(`M${X(190)} 900 C${X(250)} 855 ${X(335)} 848 ${X(392)} 885 L${X(402)} 950 C${X(330)} 912 ${X(258)} 920 ${X(196)} 968Z`, bustoScuro(ferro, .14), { tratto: 7 });
      pezzo(`M${X(150)} 745 C${X(232)} 688 ${X(362)} 735 ${X(392)} 885 C${X(330)} 852 ${X(250)} 862 ${X(190)} 908 C${X(186)} 840 ${X(172)} 782 ${X(150)} 745Z`, ferro,
        { ombre: [`M${X(190)} 908 C${X(250)} 862 ${X(330)} 852 ${X(392)} 885 C${X(362)} 808 ${X(270)} 800 ${X(182)} 838Z`], luci: s < 0 ? ['M300 758 C270 745 230 750 205 768 L210 790 C240 772 275 768 320 785Z'] : [] });
      cerchio(X(222), 778, 10, oro, 5); cerchio(X(286), 772, 10, oro, 5);
    }
    cerchio(512, 858, 30, oro, 7); cerchio(504, 850, 8, bustoChiaro(oro, .6), 0);
  } else if (o.vestito === 'veste') {
    pezzo(busto, stoffa, { ombre: ['M640 790 C700 880 730 970 740 1100 L900 1100 L880 800Z', 'M430 830 C420 900 400 1000 390 1100 L430 1100 C440 1000 455 900 470 840Z'] });
    pezzo('M385 718 L500 880 L615 718 L662 732 L500 960 L338 732Z', oro, { ombre: ['M500 880 L615 718 L662 732 L500 960Z'], tratto: 7 });
    cerchio(500, 945, 30, '#7c4fd0', 7); cerchio(491, 936, 8, '#e5d8ff', 0);
  } else {
    pezzo(busto, stoffa, { ombre: ['M640 790 C700 880 730 970 740 1100 L900 1100 L880 800Z'] });
    pezzo('M448 778 L500 920 L552 778 C535 788 465 788 448 778Z', pelle, { tratto: 7 });
    for (const y of [812, 846, 880]) { const a = 52 * (920 - y) / 142; riga(`M${cx - a - 14} ${y} L${cx + a + 14} ${y + 16}`, 6, cuoio); riga(`M${cx + a + 14} ${y} L${cx - a - 14} ${y + 16}`, 6, cuoio); }
    pezzo('M385 718 C440 805 560 805 615 718 L640 728 C580 838 420 838 360 728Z', bustoChiaro(stoffa, .2), { tratto: 7 });
  }

  // ---- orecchie e viso ----
  const t = sp.punta;
  for (const s of [-1, 1]) {
    const X = x => cx + s * (x + W - 162);
    pezzo(t > 0
      ? `M${X(150)} 395 C${X(185)} 370 ${X(200 + t * .7)} ${378 - t} ${X(215 + t)} ${350 - t * 1.4} C${X(215 + t * .4)} 430 ${X(195)} 488 ${X(148)} 480Z`
      : `M${X(150)} 395 C${X(205)} ${350 - (t + 38) * .5} ${X(228 + (t + 38) * .2)} 420 ${X(190)} 470 C${X(178)} 488 ${X(162)} 486 ${X(148)} 476Z`, pelle);
    riga(`M${X(166)} 412 C${X(190)} 400 ${X(202)} 420 ${X(186)} 448`, 6);
  }
  const viso = `M500 185 C${cx - W * .7} 185 ${cx - W} 270 ${cx - W} 390 C${cx - W} 462 ${cx - J - 14} 512 ${cx - J} 560 C${cx - J * forma.k} ${basso - 36} ${cx - forma.punta} ${basso} 500 ${basso} C${cx + forma.punta} ${basso} ${cx + J * forma.k} ${basso - 36} ${cx + J} 560 C${cx + J + 14} 512 ${cx + W} 462 ${cx + W} 390 C${cx + W} 270 ${cx + W * .7} 185 500 185Z`;
  pezzo(viso, pelle, {
    ombre: [`M${cx + W} 300 C${cx + W - 26} 390 ${cx + W - 2} 470 ${cx + J - 26} 545 C${cx + J * .55} ${basso - 45} 545 ${basso - 8} 490 ${basso + 6} L760 ${basso + 30} L760 300Z`,
      'M300 255 C420 318 580 318 700 255 L700 180 L300 180Z'],
    luci: [`M${cx - W + 34} 455 C${cx - W + 50} 438 ${cx - W + 78} 440 ${cx - W + 92} 462 C${cx - W + 72} 478 ${cx - W + 46} 478 ${cx - W + 34} 455Z`]
  });

  // ---- occhi e sopracciglia ----
  const ey = 420 + o.occhiAltezza * .24, gap = 74 + o.occhiDistanza * .2, es = 1 + o.occhiGrandi * .0028;
  const tipo = { mandorla: { w: 37, su: 25, giu: 16, alza: 4 }, tondi: { w: 34, su: 33, giu: 25, alza: 0 }, stretti: { w: 39, su: 13, giu: 9, alza: 7 } }[o.occhi] || { w: 37, su: 25, giu: 16, alza: 4 };
  for (const s of [-1, 1]) {
    const x = cx + s * gap, w = tipo.w * es, su = tipo.su * es, giu = tipo.giu * es;
    const dentro = x - s * w, fuori = x + s * w, yf = ey - tipo.alza * es;
    const taglio = `M${dentro} ${ey} C${x - s * w / 2} ${ey - su} ${x + s * w / 2} ${ey - su} ${fuori} ${yf} C${x + s * w / 2} ${ey + giu} ${x - s * w / 2} ${ey + giu} ${dentro} ${ey}Z`;
    if (o.benda && s > 0) continue;
    pezzo(taglio, '#f4ede2', { tratto: 0 });
    g.save(); g.clip(P(taglio));
    cerchio(x, ey - 2, 15 * es, o.colOcchi, 4); cerchio(x, ey - 2, 7 * es, '#140d12', 0); cerchio(x - 5 * es, ey - 8 * es, 4.5 * es, '#fff', 0);
    g.restore();
    riga(`M${dentro} ${ey} C${x - s * w / 2} ${ey - su} ${x + s * w / 2} ${ey - su} ${fuori + s * 4} ${yf - 2}`, 10);
    riga(`M${fuori} ${yf} C${x + s * w / 2} ${ey + giu} ${x - s * w / 2} ${ey + giu} ${dentro} ${ey}`, 3.5);
  }
  // sopracciglia: il cursore le porta da distese (negativo) a corrucciate (positivo)
  const by = ey - 40 * es - (o.occhi === 'tondi' ? 10 : 0), cr = o.sopraccigli * .2;
  for (const s of [-1, 1]) {
    const X = x => cx + s * (gap + x);
    pezzo(`M${X(-42)} ${by + 4 + cr} C${X(-12)} ${by - 14 + cr * .4} ${X(20)} ${by - 18 - cr * .4} ${X(52)} ${by - cr} C${X(20)} ${by - 6 - cr * .3} ${X(-10)} ${by + cr * .4} ${X(-40)} ${by + 18 + cr}Z`,
      bustoScuro(pelo, .25), { tratto: 4 });
  }

  // ---- naso ----
  g.save();
  const ng = 1 + o.nasoGrande * .0035, nl = 1 + o.nasoLargo * .004;
  g.translate(cx, 500 + o.nasoAltezza * .2); g.scale(ng * nl, ng); g.translate(-cx, -500);
  const ombraNaso = bustoScuro(pelle, .3);
  if (o.naso === 'piccolo') {
    pezzo('M488 490 C492 476 508 476 512 490 C505 500 495 500 488 490Z', ombraNaso, { tratto: 0 });
    riga('M482 492 C488 506 512 506 518 492', 6);
  } else if (o.naso === 'largo') {
    pezzo('M462 500 C472 520 488 508 500 522 C512 508 528 520 538 500 C530 516 470 516 462 500Z', ombraNaso, { tratto: 0 });
    riga('M478 476 C456 484 454 514 478 512 C486 506 494 522 500 522 C506 522 514 506 522 512 C546 514 544 484 522 476', 7);
  } else if (o.naso === 'aquilino') {
    pezzo('M504 424 C540 452 530 470 530 508 L498 524 C516 500 508 456 504 424Z', ombraNaso, { tratto: 0 });
    riga('M506 424 C538 450 530 476 532 500 C530 522 510 524 500 514 C492 516 484 512 482 504', 7);
  } else {
    pezzo('M507 432 C512 466 528 486 530 502 L500 522 C510 500 505 460 500 432Z', ombraNaso, { tratto: 0 });
    riga('M510 430 C514 466 532 488 532 502 C528 514 512 510 502 520 C494 522 484 516 480 508', 7);
  }
  g.restore();

  // ---- bocca, zanne ----
  const mw = 52 + o.boccaLarga * .24, my = Math.min(basso - 58, 562 + o.boccaAltezza * .2);
  const labbro = bustoMescola(pelle, '#b8405a', .5);
  if (o.bocca === 'sorriso') {
    pezzo(`M${cx - mw} ${my - 10} C${cx - mw * .4} ${my} ${cx + mw * .4} ${my} ${cx + mw} ${my - 10} C${cx + mw * .6} ${my + 34} ${cx - mw * .6} ${my + 34} ${cx - mw} ${my - 10}Z`, '#5a1f2c', { tratto: 7 });
    pezzo(`M${cx - mw * .74} ${my - 3} C${cx - mw * .3} ${my + 2} ${cx + mw * .3} ${my + 2} ${cx + mw * .74} ${my - 3} L${cx + mw * .6} ${my + 8} C${cx + mw * .2} ${my + 12} ${cx - mw * .2} ${my + 12} ${cx - mw * .6} ${my + 8}Z`, '#f4ede2', { tratto: 0 });
  } else {
    const giu = o.bocca === 'broncio' ? 14 : -3;
    pezzo(`M${cx - mw + 12} ${my + 6} C${cx - 20} ${my + 2} ${cx + 20} ${my + 2} ${cx + mw - 12} ${my + 6} C${cx + 20} ${my + 30} ${cx - 20} ${my + 30} ${cx - mw + 12} ${my + 6}Z`, labbro, { tratto: 0 });
    riga(`M${cx - mw} ${my + giu} C${cx - mw * .5} ${my - 6} ${cx - 10} ${my + 6} ${cx} ${my + 2} C${cx + 10} ${my + 6} ${cx + mw * .5} ${my - 6} ${cx + mw} ${my + giu}`, 8);
  }
  if (sp.zanne) for (const s of [-1, 1]) pezzo(`M${cx + s * (mw - 2)} ${my + 8} C${cx + s * (mw + 12)} ${my - 14} ${cx + s * (mw + 8)} ${my - 34} ${cx + s * (mw + 2)} ${my - 48} C${cx + s * (mw - 6)} ${my - 22} ${cx + s * (mw - 16)} ${my - 6} ${cx + s * (mw - 26)} ${my + 8}Z`, '#efe3c4', { tratto: 6 });

  if (o.cicatrice) {
    const x = cx - gap - 6;
    riga(`M${x + 14} 455 C${x + 6} 485 ${x - 8} 508 ${x - 26} 528`, 15);
    riga(`M${x + 14} 455 C${x + 6} 485 ${x - 8} 508 ${x - 26} 528`, 6, bustoMescola(pelle, '#ffc8b8', .7));
  }

  // ---- barba e baffi ----
  const jb = J + 12;
  if (o.barba === 'corta' || o.barba === 'lunga') {
    const fine = basso + (o.barba === 'lunga' ? 150 : 34);
    const su = `M${cx - jb} 468 C${cx - jb + 6} 540 ${cx - 70} 540 ${cx - mw - 4} ${my - 16} C${cx - 20} ${my - 30} ${cx + 20} ${my - 30} ${cx + mw + 4} ${my - 16} C${cx + 70} 540 ${cx + jb - 6} 540 ${cx + jb} 468`;
    const giu = o.barba === 'lunga'
      ? `C${cx + jb + 22} 600 ${cx + jb - 20} ${fine - 80} ${cx + 66} ${fine - 46} L${cx + 40} ${fine - 62} C${cx + 36} ${fine - 30} ${cx + 16} ${fine - 8} 500 ${fine} C${cx - 16} ${fine - 8} ${cx - 36} ${fine - 30} ${cx - 40} ${fine - 62} L${cx - 66} ${fine - 46} C${cx - jb + 20} ${fine - 80} ${cx - jb - 22} 600 ${cx - jb} 468Z`
      : `C${cx + jb + 6} 560 ${cx + 90} ${fine} 500 ${fine} C${cx - 90} ${fine} ${cx - jb - 6} 560 ${cx - jb} 468Z`;
    // il buco della bocca: la barba le gira intorno
    pezzo(`${su} ${giu} M${cx - mw - 4} ${my + 6} C${cx - mw} ${my + 46} ${cx + mw} ${my + 46} ${cx + mw + 4} ${my + 6} C${cx + 24} ${my - 14} ${cx - 24} ${my - 14} ${cx - mw - 4} ${my + 6}Z`, pelo,
      { ombre: [`M${cx + 20} ${my + 40} C${cx + 80} ${my + 40} ${cx + jb} 540 ${cx + jb + 20} 460 L${cx + jb + 30} ${fine + 20} L${cx} ${fine + 20}Z`], tratto: 8 });
    if (o.barba === 'lunga') for (const x of [-52, 0, 52]) riga(`M${cx + x} ${my + 66} C${cx + x * 1.1} ${fine - 110} ${cx + x * .8} ${fine - 80} ${cx + x * .6} ${fine - 56}`, 6);
  }
  if (o.barba !== 'nessuna') pezzo(`M500 ${my - 26} C462 ${my - 40} ${cx - mw} ${my - 16} ${cx - mw - 34} ${my + 30} C${cx - mw} ${my} ${cx - 34} ${my + 2} 500 ${my - 8} C${cx + 34} ${my + 2} ${cx + mw} ${my} ${cx + mw + 34} ${my + 30} C${cx + mw} ${my - 16} 538 ${my - 40} 500 ${my - 26}Z`,
    bustoChiaro(pelo, .08), { tratto: 8 });

  if (o.benda) {
    const x = cx + gap;
    riga(`M${cx - W + 8} 320 C${cx - 40} 350 ${x - 20} 385 ${cx + W - 4} 440`, 22);
    riga(`M${cx - W + 8} 320 C${cx - 40} 350 ${x - 20} 385 ${cx + W - 4} 440`, 10, '#4a3a44');
    pezzo(`M${x - 46} ${ey - 24} C${x - 14} ${ey - 40} ${x + 26} ${ey - 34} ${x + 48} ${ey - 14} C${x + 42} ${ey + 30} ${x + 12} ${ey + 44} ${x - 14} ${ey + 34} C${x - 36} ${ey + 22} ${x - 46} ${ey} ${x - 46} ${ey - 24}Z`, '#3a2c36', { luci: [`M${x - 34} ${ey - 20} C${x - 8} ${ey - 30} ${x + 14} ${ey - 28} ${x + 28} ${ey - 20} L${x - 30} ${ey - 6}Z`] });
  }

  // ---- capelli davanti ----
  largo(() => {
    const luce = ['M372 232 C410 180 470 164 530 172 C475 190 420 220 385 280Z'];
    if (o.capelli === 'corti') pezzo('M335 405 C310 250 380 145 500 142 C625 140 695 240 665 405 C655 360 645 335 628 318 C610 300 585 282 570 250 C520 292 440 305 372 300 C352 330 345 365 335 405Z', pelo,
      { ombre: ['M570 250 C585 282 610 300 628 318 C645 335 655 360 665 405 L700 300 L640 180Z'], luci: luce });
    if (o.capelli === 'lunghi' || o.capelli === 'treccia') {
      pezzo('M322 500 C300 380 292 260 370 188 C440 125 570 125 635 190 C712 265 705 385 678 500 C668 440 660 400 648 360 C632 315 590 285 560 232 C515 300 440 325 372 320 C352 370 345 430 322 500Z', pelo,
        { ombre: ['M560 232 C590 285 632 315 648 360 C660 400 668 440 678 500 L730 350 L650 170Z'], luci: luce });
      riga('M560 232 C540 200 520 180 495 165', 6);
    }
    if (o.capelli === 'treccia') {
      let y = 470;
      for (let i = 0; i < 6; i++) {
        const w = 32 - i * 3, x = 334 - i * 5;
        pezzo(`M${x - w} ${y} C${x - w} ${y + 46} ${x + w * .3} ${y + 62} ${x + w} ${y + 40} C${x + w} ${y + 4} ${x} ${y - 8} ${x - w} ${y}Z`, pelo, { ombre: [`M${x + 2} ${y - 10} h70 v90 h-70Z`], tratto: 7 });
        y += 40;
      }
      pezzo(`M290 ${y - 4} l34 0 l4 22 l-40 0Z`, oro, { tratto: 6 });
      pezzo(`M292 ${y + 18} C288 ${y + 40} 284 ${y + 52} 280 ${y + 66} C300 ${y + 58} 320 ${y + 56} 330 ${y + 62} C326 ${y + 48} 322 ${y + 32} 320 ${y + 18}Z`, pelo, { tratto: 6 });
    }
  });
  if (o.capelli === 'nessuno') riga(`M${cx - 62} 232 C${cx - 30} 208 ${cx + 10} 204 ${cx + 34} 210`, 12, bustoChiaro(pelle, .5));

  if (o.cerchietto) {
    pezzo(`M${cx - W + 4} 322 C${cx - 70} 292 ${cx + 70} 292 ${cx + W - 4} 322 L${cx + W - 2} 342 C${cx + 70} 314 ${cx - 70} 314 ${cx - W + 2} 342Z`, oro, { tratto: 6 });
    pezzo('M500 282 L522 308 L500 336 L478 308Z', '#4aa7c9', { luci: ['M500 290 L478 308 L500 308Z'], tratto: 6 });
  }
  if (o.orecchino) {
    const x = cx - W - 16;
    g.strokeStyle = ink; g.lineWidth = 16; g.beginPath(); g.arc(x, 498, 20, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = oro; g.lineWidth = 8; g.stroke();
  }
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
  g.fillStyle = bustoChiaro(o.sfondo, .25); g.fillRect(0, 0, 1000, 1000);
  g.fillStyle = o.sfondo; g.beginPath(); g.arc(620, 640, 520, 0, Math.PI * 2); g.fill();
  g.save(); g.translate(500, 0); g.scale(.9, .9); g.translate(-500, 8); bustoStrati(g, o); g.restore();
  if (cornice && !ritaglio) {
    g.restore();                                   // via il cerchio interno: la cornice sta sopra
    const sfuma = g.createLinearGradient(0, 0, 1000, 1000);
    sfuma.addColorStop(0, bustoChiaro(o.cornice, .45)); sfuma.addColorStop(.5, o.cornice); sfuma.addColorStop(1, bustoScuro(o.cornice, .4));
    g.strokeStyle = sfuma; g.lineWidth = 70; g.beginPath(); g.arc(500, 500, 462, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = BUSTO_INCHIOSTRO; g.lineWidth = 9;
    for (const r of [494, 427]) { g.beginPath(); g.arc(500, 500, r, 0, Math.PI * 2); g.stroke(); }
  }
  return c;
}
