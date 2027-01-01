// ---------- Pezzi del busto: corna, zanne, cicatrici, pitture, occhiali e maschere, copricapi ----------
{
  const metti = (gruppo, voci) => Object.assign(BUSTO[gruppo], voci);
  const ink = BUSTO_INCHIOSTRO;

  // ===== corna ===== (si disegna la sinistra, la destra è specchiata)
  const corna = (fn, col = BUSTO_AVORIO) => k => k.largo(() => k.specchio(s => fn(k, col, s)));
  metti('corna', {
    nessuna: { n: 'Nessuna' },
    corte: { n: 'Cornini', disegna: corna((k, c) => k.pezzo('M392 232 C368 208 366 172 376 148 C398 170 424 186 434 214Z', c, { ombre: ['M392 150 h60 v100 h-60Z'], tratto: 7 })) },
    ricurve: { n: 'Ricurve', alto: true, disegna: corna((k, c) => { k.pezzo('M388 250 C310 230 270 160 300 72 C322 130 372 150 434 204Z', c, { ombre: ['M340 160 C370 190 400 210 440 210 L400 260Z'] }); k.riga('M330 196 l26 -22 M305 148 l26 -14', 5); }, '#4a3a44') },
    ariete: { n: 'Da ariete', disegna: corna((k, c) => { k.pezzo('M420 215 C340 150 220 190 222 300 C224 385 300 420 345 385 C380 355 360 305 325 312 C300 320 305 355 325 352 C305 380 262 350 264 305 C268 245 340 235 388 265Z', c, { ombre: ['M230 320 h140 v90 h-140Z'] }); k.riga('M352 188 l-14 40 M296 196 l4 42 M250 230 l26 28 M228 292 l38 10', 5); }) },
    toro: { n: 'Da toro', disegna: corna((k, c) => k.pezzo('M370 285 C270 300 185 250 190 120 C225 195 290 215 392 222Z', c, { ombre: ['M180 230 C260 290 330 290 390 250 L390 320 L180 320Z'] })) },
    cervo: { n: 'Palchi di cervo', alto: true, disegna: corna((k) => { for (const [w, c] of [[36, ink], [20, '#9a7350']]) k.riga('M412 215 C395 170 350 150 330 70 M376 152 C340 150 300 140 280 100 M345 112 C355 88 380 70 388 40', w, c); }) },
    unicorno: { n: 'Unicorno', alto: true, disegna: k => { k.pezzo('M472 235 L502 45 L530 235 C512 248 490 248 472 235Z', '#f4ede2', { ombre: ['M504 40 h40 v220 h-40Z'] }); k.riga('M478 205 l48 -14 M483 165 l38 -12 M488 125 l28 -10 M494 90 l18 -8', 5); } },
    creste: { n: 'Spuntoni', sottoIlCappello: true, disegna: k => k.largo(() => { for (const [x, y, a] of [[372, 262, -50], [418, 215, -28], [500, 192, 0], [582, 215, 28], [628, 262, 50]]) { k.g.save(); k.g.translate(x, y); k.g.rotate(a * Math.PI / 180); k.pezzo('M-24 6 L0 -66 L24 6Z', bustoScuro(k.pelle, .25), { tratto: 7 }); k.g.restore(); } }) }
  });

  // ===== zanne =====
  const zanna = (k, s, x, y, lungo, largo, giu) => {
    const v = giu ? -1 : 1;
    k.pezzo(`M${500 + s * (x + largo / 2)} ${y} C${500 + s * (x + largo)} ${y - v * lungo * .5} ${500 + s * (x + largo * .6)} ${y - v * lungo * .85} ${500 + s * (x + largo * .3)} ${y - v * lungo} C${500 + s * x} ${y - v * lungo * .6} ${500 + s * (x - largo * .2)} ${y - v * lungo * .3} ${500 + s * (x - largo / 2)} ${y}Z`, '#f4ead0', { tratto: 6 });
  };
  metti('zanne', {
    nessune: { n: 'Nessuna' },
    vampiro: { n: 'Da vampiro', disegna: k => { for (const s of [-1, 1]) zanna(k, s, k.mw * .42, k.my + 2, 30, 14, true); } },
    piccole: { n: 'Piccole', disegna: k => { for (const s of [-1, 1]) zanna(k, s, k.mw - 14, k.my + 9, 32, 20); } },
    grandi: { n: 'Grandi', disegna: k => { for (const s of [-1, 1]) zanna(k, s, k.mw - 8, k.my + 12, 66, 30); } }
  });

  // ===== cicatrici =====
  const sfregio = (k, d) => { k.riga(d, 15); k.riga(d, 6, bustoMescola(k.pelle, '#ffc8b8', .7)); };
  metti('cicatrice', {
    nessuna: { n: 'Nessuna' },
    guancia: { n: 'Sulla guancia', disegna: k => { const x = 500 - k.gap - 6; sfregio(k, `M${x + 14} 455 C${x + 6} 485 ${x - 8} 508 ${x - 26} 528`); } },
    occhio: { n: 'Sull\'occhio', disegna: k => { const x = 500 + k.gap, y = k.ey; sfregio(k, `M${x - 16} ${y - 66} L${x + 2} ${y - 26} M${x + 8} ${y + 24} L${x + 24} ${y + 66}`); } },
    labbro: { n: 'Sul labbro', disegna: k => sfregio(k, `M${500 + k.mw * .5} ${k.my - 30} L${500 + k.mw * .3} ${k.my + 36}`) },
    croce: { n: 'A croce', disegna: k => { const x = 500 + k.gap; sfregio(k, `M${x - 22} 470 L${x + 18} 516 M${x + 18} 470 L${x - 22} 516`); } },
    artigli: { n: 'Artigliata', disegna: k => { const x = 500 - k.gap; for (const d of [-26, 0, 26]) sfregio(k, `M${x + d + 34} ${k.ey - 72} C${x + d + 4} ${k.ey - 10} ${x + d - 16} ${k.ey + 50} ${x + d - 22} ${k.ey + 110}`); } }
  });

  // ===== pitture, trucco, tatuaggi ===== (si disegnano dentro la sagoma del viso)
  const tinta = (k, a) => { k.g.save(); k.g.globalAlpha = a; return k.o.colPittura; };
  metti('pittura', {
    nessuna: { n: 'Nessuna' },
    lentiggini: { n: 'Lentiggini', disegna: k => { for (const [x, y] of [[0, 0], [18, 8], [-14, 10], [6, 20], [32, -2], [-28, -4], [22, 24]]) k.specchio(() => k.cerchio(500 - k.gap + x, 470 + y, 4.5, bustoScuro(k.pelle, .35), 0)); } },
    guance: { n: 'Guance rosse', disegna: k => { k.g.save(); k.g.globalAlpha = .35; k.specchio(() => k.cerchio(500 - k.gap - 26, 490, 34, '#d0455f', 0)); k.g.restore(); } },
    ombretto: { n: 'Trucco occhi', disegna: k => { const c = tinta(k, .75); k.specchio(() => k.pezzo(`M${500 - k.gap - 54} ${k.ey - 16} C${500 - k.gap - 30} ${k.ey - 48} ${500 - k.gap + 20} ${k.ey - 46} ${500 - k.gap + 42} ${k.ey - 4} L${500 - k.gap} ${k.ey + 10}Z`, c, { tratto: 0 })); k.g.restore(); } },
    guerra: { n: 'Pittura di guerra', disegna: k => { const c = tinta(k, .9); k.specchio(() => { const x = 500 - k.gap; for (const d of [0, 30]) k.riga(`M${x - 50} ${468 + d} L${x + 30} ${484 + d}`, 17, c); }); k.g.restore(); } },
    fascia: { n: 'Fascia sugli occhi', disegna: k => { const c = tinta(k, .85); k.pezzo(`M300 ${k.ey - 34} C420 ${k.ey - 48} 580 ${k.ey - 48} 700 ${k.ey - 34} L700 ${k.ey + 30} C580 ${k.ey + 46} 520 ${k.ey + 10} 500 ${k.ey + 12} C480 ${k.ey + 10} 420 ${k.ey + 46} 300 ${k.ey + 30}Z`, c, { tratto: 0 }); k.g.restore(); } },
    tribale: { n: 'Tatuaggio tribale', disegna: k => { const c = tinta(k, .9), x = 500 + k.gap; k.riga(`M${x + 62} 300 C${x + 20} 340 ${x + 70} 380 ${x + 56} 430 C${x + 46} 480 ${x} 480 ${x + 4} 520 M${x + 66} 350 C${x + 40} 370 ${x + 46} 400 ${x + 62} 402 M${x + 52} 460 C${x + 30} 500 ${x + 44} 540 ${x + 20} 572`, 13, c); k.g.restore(); } },
    rune: { n: 'Rune', disegna: k => { const c = tinta(k, .95); k.riga('M478 262 l12 -30 l12 30 M484 250 h12 M520 232 v32 l16 -16 l-16 -16 M452 232 l16 32 M468 232 l-16 32', 7, c); k.specchio(() => k.riga(`M${500 - k.gap - 10} 468 v40 l16 -14 M${500 - k.gap - 30} 472 l12 32`, 7, c)); k.g.restore(); } },
    punti: { n: 'Puntini rituali', disegna: k => { const c = tinta(k, .95); for (let i = -3; i <= 3; i++) k.cerchio(500 + i * 26, 268 + i * i * 2, 7, c, 0); k.specchio(() => { for (let i = 0; i < 4; i++) k.cerchio(500 - k.gap - 40 + i * 20, 468 + i * 8, 6, c, 0); }); k.g.restore(); } },
    teschio: { n: 'Volto da teschio', disegna: k => { k.g.save(); k.g.globalAlpha = .85; k.g.fillStyle = '#f1ead8'; k.g.fillRect(250, 150, 500, 600); k.specchio(() => k.cerchio(500 - k.gap, k.ey, 52, '#2a2030', 0)); k.pezzo('M500 478 L520 520 L480 520Z', '#2a2030', { tratto: 0 }); k.riga(`M${500 - k.mw - 24} ${k.my + 6} H${500 + k.mw + 24} M${500 - 40} ${k.my - 14} v40 M500 ${k.my - 14} v40 M${500 + 40} ${k.my - 14} v40`, 7, '#2a2030'); k.g.restore(); } }
  });

  // ===== occhiali, bende, maschere =====
  const benda = s => k => {
    const x = 500 + s * k.gap, ey = k.ey, g = k.g;
    g.save(); if (s < 0) { g.translate(1000, 0); g.scale(-1, 1); }
    const xx = 500 + k.gap;
    for (const [w, c] of [[22, ink], [10, '#4a3a44']]) k.riga(`M${500 - k.W + 8} 320 C460 350 ${xx - 20} 385 ${500 + k.W - 4} 440`, w, c);
    k.pezzo(`M${xx - 46} ${ey - 24} C${xx - 14} ${ey - 40} ${xx + 26} ${ey - 34} ${xx + 48} ${ey - 14} C${xx + 42} ${ey + 30} ${xx + 12} ${ey + 44} ${xx - 14} ${ey + 34} C${xx - 36} ${ey + 22} ${xx - 46} ${ey} ${xx - 46} ${ey - 24}Z`, '#3a2c36', { luci: [`M${xx - 34} ${ey - 20} C${xx - 8} ${ey - 30} ${xx + 14} ${ey - 28} ${xx + 28} ${ey - 20} L${xx - 30} ${ey - 6}Z`] });
    g.restore();
  };
  const lente = (k, x, r) => { k.g.save(); k.g.globalAlpha = .22; k.cerchio(x, k.ey, r, '#bfe4ff', 0); k.g.restore(); for (const [w, c] of [[13, ink], [6, k.oro]]) { k.g.strokeStyle = c; k.g.lineWidth = w; k.g.beginPath(); k.g.arc(x, k.ey, r, 0, 7); k.g.stroke(); } k.riga(`M${x - r * .55} ${k.ey - r * .2} l${r * .35} ${-r * .35}`, 6, '#fff'); };
  metti('volto', {
    niente: { n: 'Niente' },
    occhiali: { n: 'Occhiali', disegna: k => { const r = 46 * Math.max(.85, k.es); for (const s of [-1, 1]) lente(k, 500 + s * k.gap, r); k.riga(`M${500 - k.gap + r} ${k.ey - 8} Q500 ${k.ey - 30} ${500 + k.gap - r} ${k.ey - 8}`, 8); k.specchio(() => k.riga(`M${500 - k.gap - r} ${k.ey - 6} L${500 - k.W} ${k.ey - 16}`, 8)); } },
    monocolo: { n: 'Monocolo', disegna: k => { const x = 500 + k.gap; lente(k, x, 46); k.riga(`M${x + 40} ${k.ey + 24} C${x + 70} 520 ${x + 40} 640 ${x + 66} 720`, 5, k.oro); } },
    benda: { n: 'Benda sull\'occhio', disegna: benda(1) },
    bendata: { n: 'Occhi bendati', disegna: k => { k.pezzo(`M${500 - k.W} ${k.ey - 42} C430 ${k.ey - 56} 570 ${k.ey - 56} ${500 + k.W} ${k.ey - 42} L${500 + k.W} ${k.ey + 26} C570 ${k.ey + 38} 430 ${k.ey + 38} ${500 - k.W} ${k.ey + 26}Z`, '#d8cfc0', { ombre: [`M300 ${k.ey + 6} h400 v60 h-400Z`] }); } },
    maschera: { n: 'Maschera', disegna: k => { const { ey, gap } = k, x = 500 - gap; const buco = c => `M${c - 40} ${ey} C${c - 20} ${ey - 28} ${c + 20} ${ey - 28} ${c + 40} ${ey} C${c + 20} ${ey + 22} ${c - 20} ${ey + 22} ${c - 40} ${ey}Z`;
      const p = k.P(`M${500 - k.W - 4} ${ey - 30} C${x - 40} ${ey - 80} 460 ${ey - 40} 500 ${ey - 34} C540 ${ey - 40} ${540 + gap} ${ey - 80} ${500 + k.W + 4} ${ey - 30} C${500 + k.W - 20} ${ey + 50} ${500 + gap} ${ey + 62} 530 ${ey + 30} Q500 ${ey + 4} 470 ${ey + 30} C${x} ${ey + 62} ${500 - k.W + 20} ${ey + 50} ${500 - k.W - 4} ${ey - 30}Z ${buco(x)} ${buco(500 + gap)}`);
      k.g.fillStyle = k.tinta; k.g.fill(p, 'evenodd'); k.g.strokeStyle = ink; k.g.lineWidth = 8; k.g.stroke(p); } },
    bavaglio: { n: 'Volto coperto', disegna: k => { const b = k.basso; k.pezzo(`M${500 - k.W + 2} 468 C440 500 470 462 500 458 C530 462 560 500 ${500 + k.W - 2} 468 C${500 + k.J + 14} 560 ${560} ${b + 26} 500 ${b + 30} C440 ${b + 26} ${500 - k.J - 14} 560 ${500 - k.W + 2} 468Z`, k.tinta, { ombre: [`M520 450 h200 v260 h-200Z`] }); k.riga(`M440 ${b - 74} Q500 ${b - 52} 560 ${b - 74} M452 ${b - 30} Q500 ${b - 10} 548 ${b - 30}`, 6); } }
  });

  // ===== copricapi =====
  const sotto = y => () => { const p = new Path2D(); p.rect(0, y, 1000, 1000); return p; };
  const piuma = (k, x, y, a, col) => { k.g.save(); k.g.translate(x, y); k.g.rotate(a); k.pezzo('M0 0 C-30 -60 -10 -140 40 -175 C60 -100 40 -40 12 6Z', col, { tratto: 7 }); k.riga('M4 0 Q10 -80 38 -168', 4); k.g.restore(); };
  const CUPOLA = 'M322 345 C310 190 400 118 500 118 C600 118 690 190 678 345 C620 318 560 308 500 308 C440 308 380 318 322 345Z';
  const elmo = (k, extra) => k.largo(() => {
    k.pezzo(CUPOLA, k.ferro, { ombre: ['M540 110 C640 160 690 250 690 360 L720 360 L720 100Z'], luci: ['M370 250 C385 185 430 150 480 142 C440 180 400 220 390 275Z'] });
    k.pezzo('M318 320 C380 290 440 280 500 280 C560 280 620 290 682 320 L680 352 C620 326 560 316 500 316 C440 316 380 326 320 352Z', bustoScuro(k.ferro, .2), { tratto: 7 });
    for (const x of [360, 430, 570, 640]) k.cerchio(x, x === 360 || x === 640 ? 320 : 300, 8, k.oro, 4);
    extra?.();
  });
  const elmoBase = extra => ({ taglia: sotto(345), disegna: k => elmo(k, () => extra?.(k)) });
  metti('copricapo', {
    nessuno: { n: 'Nessuno' },
    elmo: { n: 'Elmo', ...elmoBase(k => k.pezzo('M484 290 L516 290 L512 430 C505 444 495 444 488 430Z', k.ferro, { tratto: 7 })) },
    elmoCorna: { n: 'Elmo cornuto', alto: true, ...elmoBase(k => k.specchio(() => k.pezzo('M340 270 C260 270 200 200 215 95 C245 170 300 190 375 195Z', k.avorio, { ombre: ['M200 220 h200 v80 h-200Z'] }))) },
    elmoAli: { n: 'Elmo alato', ...elmoBase(k => k.specchio(() => k.pezzo('M352 285 C280 275 210 220 190 130 C230 160 255 165 270 170 C245 140 240 115 240 100 C290 150 345 190 385 240Z', '#f1ead8', { tratto: 7 }))) },
    elmoCresta: { n: 'Elmo con cresta', alto: true, ...elmoBase(k => k.pezzo('M470 130 C430 60 520 25 600 45 C680 70 700 140 690 205 C650 130 580 100 520 128Z', '#b23a3a', { luci: ['M500 70 C540 45 600 55 640 80 C590 70 540 80 510 100Z'] })) },
    elmoChiuso: { n: 'Elmo chiuso', copreOrecchie: true, copreLati: true, taglia: sotto(520), disegna: k => k.largo(() => {
      k.pezzo(`M318 560 C300 330 340 140 500 130 C660 140 700 330 682 560 C640 ${k.basso + 30} 560 ${k.basso + 40} 500 ${k.basso + 40} C440 ${k.basso + 40} 360 ${k.basso + 30} 318 560Z`, k.ferro, { ombre: ['M560 120 C650 200 690 350 670 700 L760 700 L760 110Z'], luci: ['M355 340 C360 230 410 170 480 155 C430 200 395 280 388 400Z'] });
      k.pezzo(`M350 ${k.ey - 22} L486 ${k.ey - 16} L486 ${k.basso - 30} L514 ${k.basso - 30} L514 ${k.ey - 16} L650 ${k.ey - 22} L646 ${k.ey + 20} L534 ${k.ey + 24} L530 ${k.basso - 10} L470 ${k.basso - 10} L466 ${k.ey + 24} L354 ${k.ey + 20}Z`, '#1c1620', { tratto: 7 });
      for (const s of [-1, 1]) { k.g.save(); k.g.shadowColor = k.o.colOcchi; k.g.shadowBlur = 20; k.cerchio(500 + s * k.gap, k.ey + 2, 9, bustoChiaro(k.o.colOcchi, .4), 0); k.g.restore(); }
      k.pezzo('M486 135 L514 135 L514 370 L486 370Z', bustoScuro(k.ferro, .15), { tratto: 6 }); }) },
    cappuccio: { n: 'Cappuccio', copreOrecchie: true, copreLati: true, dietro: k => k.pezzo('M500 100 C310 100 240 270 248 440 C254 580 205 690 165 790 L835 790 C795 690 746 580 752 440 C760 270 690 100 500 100Z', bustoScuro(k.tinta, .25), { tratto: 9 }),
      taglia: k => k.P('M335 200 h330 v420 h-330Z'),
      disegna: k => k.largo(() => k.pezzo('M500 108 C330 110 262 250 268 440 C272 570 245 660 215 730 C280 745 340 710 362 660 C335 560 328 450 345 360 C368 260 425 205 500 202 C575 205 632 260 655 360 C672 450 665 560 638 660 C660 710 720 745 785 730 C755 660 728 570 732 440 C738 250 670 110 500 108Z', k.tinta, { ombre: ['M600 130 C720 230 700 500 790 740 L850 740 L850 100Z'] })) },
    mago: { n: 'Cappello a punta', alto: true, copreLati: false, taglia: sotto(300), disegna: k => k.largo(() => {
      k.pezzo('M350 300 C390 200 430 110 540 30 C560 70 600 80 640 70 C590 100 590 150 650 300Z', k.tinta, { ombre: ['M520 30 C560 120 600 200 620 300 L700 300 L700 30Z'] });
      k.pezzo('M352 262 C450 232 550 232 648 262 L660 300 C550 272 450 272 340 300Z', k.oro, { tratto: 7 });
      k.pezzo('M215 330 C300 270 400 260 500 260 C600 260 700 270 785 330 C690 345 600 318 500 318 C400 318 310 345 215 330Z', bustoScuro(k.tinta, .15));
      for (const [x, y] of [[470, 170], [560, 200], [515, 105]]) k.pezzo(`M${x} ${y - 20} l6 14 l14 6 l-14 6 l-6 14 l-6 -14 l-14 -6 l14 -6Z`, k.oro, { tratto: 4 }); }) },
    tesa: { n: 'Cappello a tesa larga', taglia: sotto(300), disegna: k => k.largo(() => {
      k.pezzo('M372 290 C372 190 400 140 460 135 C480 155 520 155 540 135 C600 140 628 190 628 290Z', k.tinta, { ombre: ['M550 130 h100 v170 h-100Z'] });
      k.pezzo('M370 250 C440 232 560 232 630 250 L630 290 C560 272 440 272 370 290Z', k.cuoio, { tratto: 6 });
      piuma(k, 600, 258, .5, '#c94a4a');
      k.pezzo('M205 300 C260 255 380 262 500 262 C620 262 740 255 795 300 C740 345 620 320 500 320 C380 320 260 345 205 300Z', k.tinta, { luci: ['M240 292 C300 272 380 278 420 276 C360 290 300 292 260 302Z'] }); }) },
    tricorno: { n: 'Tricorno', taglia: sotto(300), disegna: k => k.largo(() => {
      k.pezzo('M368 290 C375 175 440 140 500 140 C560 140 625 175 632 290Z', k.tinta);
      k.pezzo('M230 190 C300 260 400 262 500 232 C600 262 700 260 770 190 C775 300 660 340 500 318 C340 340 225 300 230 190Z', bustoScuro(k.tinta, .2), { tratto: 9 });
      k.riga('M236 204 C300 268 400 272 500 242 C600 272 700 268 764 204', 9, k.oro);
      k.cerchio(400, 275, 18, k.oro, 6); }) },
    bandana: { n: 'Bandana', taglia: sotto(300), disegna: k => k.largo(() => {
      k.pezzo('M328 340 C310 200 400 138 500 138 C600 138 690 200 672 340 C620 300 560 290 500 290 C440 290 380 300 328 340Z', k.tinta, { ombre: ['M560 140 C640 180 680 250 690 340 L720 140Z'] });
      k.pezzo('M660 300 C720 320 750 380 735 440 C715 400 695 400 680 405 C690 370 678 335 655 325Z', k.tinta, { tratto: 7 });
      for (const [x, y] of [[420, 200], [500, 250], [575, 195], [380, 265], [625, 265], [490, 175]]) k.cerchio(x, y, 9, '#f1ead8', 0); }) },
    berretto: { n: 'Berretto', taglia: sotto(300), disegna: k => k.largo(() => {
      k.pezzo('M330 300 C270 230 330 130 470 135 C600 105 720 180 695 280 C680 310 650 310 640 300Z', k.tinta, { ombre: ['M520 260 C600 250 660 220 690 190 L730 330 L520 330Z'] });
      k.pezzo('M328 292 C420 268 580 268 668 292 L666 328 C580 306 420 306 330 328Z', bustoScuro(k.tinta, .2), { tratto: 7 });
      piuma(k, 380, 292, -.5, '#f1ead8'); }) },
    turbante: { n: 'Turbante', taglia: sotto(310), disegna: k => k.largo(() => {
      k.pezzo('M325 340 C285 210 380 115 500 115 C620 115 715 210 675 340 C620 310 560 300 500 300 C440 300 380 310 325 340Z', k.tinta);
      k.riga('M330 300 C420 220 520 180 650 190 M318 250 C380 180 450 140 560 135 M400 302 C480 260 580 240 682 270 M360 165 C460 185 580 240 640 315', 8, bustoScuro(k.tinta, .35));
      k.pezzo('M500 252 L524 286 L500 320 L476 286Z', '#c94a4a', { tratto: 6 }); piuma(k, 500, 250, -.25, '#f1ead8'); }) },
    corona: { n: 'Corona', disegna: k => k.largo(() => {
      k.pezzo('M352 268 L335 135 L412 205 L450 105 L500 195 L550 105 L588 205 L665 135 L648 268 C550 240 450 240 352 268Z', k.oro, { ombre: ['M520 100 h180 v200 h-180Z'], luci: ['M362 250 L355 180 L385 225Z'] });
      for (const [x, y, c] of [[500, 230, '#c94a4a'], [420, 238, '#4aa7c9'], [580, 238, '#4aa7c9']]) k.cerchio(x, y, 13, c, 5);
      for (const [x, y] of [[335, 135], [450, 105], [550, 105], [665, 135]]) k.cerchio(x, y, 11, k.oro, 5); }) },
    diadema: { n: 'Diadema', disegna: k => k.largo(() => { k.pezzo('M345 318 C420 270 470 260 500 225 C530 260 580 270 655 318 C580 296 540 300 500 300 C460 300 420 296 345 318Z', '#d9dee8', { tratto: 6 }); k.cerchio(500, 272, 16, '#8a55c4', 5); }) },
    fiori: { n: 'Corona di fiori', disegna: k => k.largo(() => {
      for (const [w, c] of [[24, ink], [14, '#3f7a3a']]) k.riga('M325 330 C380 230 620 230 675 330', w, c);
      [[335, 310, '#e8697f'], [385, 268, '#f1d25a'], [445, 248, '#f4ede2'], [505, 243, '#8a7ae0'], [565, 250, '#e8697f'], [622, 273, '#f1d25a'], [668, 313, '#f4ede2']].forEach(([x, y, c]) => { for (let i = 0; i < 5; i++) k.cerchio(x + 17 * Math.cos(i * 1.257), y + 17 * Math.sin(i * 1.257), 13, c, 4); k.cerchio(x, y, 10, k.oro, 4); }); }) }
  });
}
