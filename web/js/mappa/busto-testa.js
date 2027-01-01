// ---------- Pezzi del busto: capelli, barbe, occhi, sopracciglia, nasi, bocche, orecchie ----------
{
  const metti = (gruppo, voci) => Object.assign(BUSTO[gruppo], voci);
  const LUCE = ['M372 232 C410 180 470 164 530 172 C475 190 420 220 385 280Z'];

  // ===== capelli ===== (le coordinate sono per una testa larga 162: `largo` le adatta)
  const calotta = (k, d, extra = {}) => k.largo(() => k.pezzo(d, k.pelo, { luci: LUCE, ...extra }));
  const CORTI = 'M335 405 C310 250 380 145 500 142 C625 140 695 240 665 405 C655 360 645 335 628 318 C610 300 585 282 570 250 C520 292 440 305 372 300 C352 330 345 365 335 405Z';
  const CORTI_OMBRA = ['M570 250 C585 282 610 300 628 318 C645 335 655 360 665 405 L700 300 L640 180Z'];
  const LUNGHI = 'M322 500 C300 380 292 260 370 188 C440 125 570 125 635 190 C712 265 705 385 678 500 C668 440 660 400 648 360 C632 315 590 285 560 232 C515 300 440 325 372 320 C352 370 345 430 322 500Z';
  const lunghiDavanti = k => { calotta(k, LUNGHI, { ombre: ['M560 232 C590 285 632 315 648 360 C660 400 668 440 678 500 L730 350 L650 170Z'] }); k.largo(() => k.riga('M560 232 C540 200 520 180 495 165', 6)); };
  const chioma = (k, d, ombre) => k.largo(() => k.pezzo(d, bustoScuro(k.pelo, .22), { ombre }));
  const DIETRO = 'M500 140 C330 140 285 285 300 420 C310 520 285 620 240 710 C300 735 360 715 395 660 C440 625 560 625 605 660 C640 715 700 735 760 710 C715 620 690 520 700 420 C715 285 670 140 500 140Z';
  const DIETRO_OMBRA = ['M395 660 C385 560 360 500 330 470 C340 580 310 660 240 710 C300 735 360 715 395 660Z', 'M605 660 C615 560 640 500 670 470 C660 580 690 660 760 710 C700 735 640 715 605 660Z'];
  const treccia = (k, x0, verso) => {
    let y = 470;
    for (let i = 0; i < 6; i++) {
      const w = 32 - i * 3, x = x0 + verso * i * 5;
      k.pezzo(`M${x - w} ${y} C${x - w} ${y + 46} ${x + w * .3} ${y + 62} ${x + w} ${y + 40} C${x + w} ${y + 4} ${x} ${y - 8} ${x - w} ${y}Z`, k.pelo, { ombre: [`M${x + 2} ${y - 10} h70 v90 h-70Z`], tratto: 7 });
      y += 40;
    }
    const x = x0 + verso * 30;
    k.pezzo(`M${x - 17} ${y - 4} h34 l4 22 h-42Z`, k.oro, { tratto: 6 });
    k.pezzo(`M${x - 15} ${y + 18} C${x - 18} ${y + 40} ${x - 22} ${y + 52} ${x - 26} ${y + 66} C${x - 6} ${y + 58} ${x + 14} ${y + 56} ${x + 24} ${y + 62} C${x + 20} ${y + 48} ${x + 16} ${y + 32} ${x + 14} ${y + 18}Z`, k.pelo, { tratto: 6 });
  };
  // sotto un cappello restano solo i ricci ai lati: quelli più in alto spunterebbero tagliati a metà
  const ciuffi = (k, punti, r) => punti.filter(([, y]) => !k.coperto || y >= 340).forEach(([x, y, q]) => { k.cerchio(x, y, q || r, k.pelo, 7); k.riga(`M${x - 14} ${y + 4} q4 -20 24 -16`, 5, bustoChiaro(k.pelo, .3)); });

  metti('capelli', {
    nessuno: { n: 'Calvo', davanti: k => k.riga(`M438 232 C470 208 510 204 534 210`, 12, bustoChiaro(k.pelle, .5)) },
    rasati: { n: 'Rasati', davanti: k => { k.g.save(); k.g.globalAlpha = .55; calotta(k, 'M345 385 C325 250 390 188 500 186 C610 188 675 250 655 385 C640 300 600 270 500 268 C400 270 360 300 345 385Z', { luci: [], tratto: 0 }); k.g.restore(); } },
    corti: { n: 'Corti', davanti: k => calotta(k, CORTI, { ombre: CORTI_OMBRA }) },
    stempiato: { n: 'Stempiato', davanti: k => k.largo(() => k.specchio(() => k.pezzo('M340 420 C300 330 320 230 400 195 C385 225 388 250 400 265 C368 290 350 340 340 420Z', k.pelo, { luci: ['M340 290 C345 245 365 222 392 208 C372 240 360 270 354 300Z'] }))) },
    spettinati: { n: 'Spettinati', davanti: k => calotta(k, 'M330 420 L300 330 L345 335 L312 240 L372 255 L370 165 L432 196 L468 112 L520 172 L588 122 L592 196 L668 170 L642 245 L712 268 L660 312 L702 372 L668 420 C660 340 630 300 580 270 L560 312 L530 268 L495 305 L470 270 L420 312 L415 280 C370 300 345 350 330 420Z', { ombre: CORTI_OMBRA }) },
    ricci: { n: 'Ricci', davanti: k => k.largo(() => ciuffi(k, [[345, 350], [335, 290], [362, 232], [412, 190], [470, 165], [535, 165], [594, 188], [640, 232], [665, 290], [655, 350], [412, 248], [468, 232], [530, 232], [588, 248], [385, 290], [615, 290]], 44)) },
    afro: { n: 'Voluminosi', dietro: k => k.largo(() => k.pezzo('M500 95 C310 95 215 230 225 370 C232 480 300 560 380 545 L620 545 C700 560 768 480 775 370 C785 230 690 95 500 95Z', bustoScuro(k.pelo, .15), { luci: ['M300 250 C330 160 420 120 500 118 C420 150 350 200 330 290Z'] })),
      davanti: k => k.largo(() => ciuffi(k, [[352, 318], [372, 258], [418, 222], [478, 206], [540, 208], [592, 228], [632, 266], [650, 322]], 42)) },
    caschetto: { n: 'Caschetto', dietro: k => chioma(k, 'M500 145 C335 145 280 280 288 430 C292 520 285 580 290 612 C340 640 400 630 420 600 L580 600 C600 630 660 640 710 612 C715 580 708 520 712 430 C720 280 665 145 500 145Z', []),
      davanti: k => calotta(k, 'M305 590 C285 420 290 250 370 185 C440 125 560 125 630 185 C710 250 715 420 695 590 C672 600 660 590 652 570 C668 470 660 380 640 320 C580 345 420 345 360 320 C340 380 332 470 348 570 C340 590 328 600 305 590Z') },
    ondulati: { n: 'Ondulati', dietro: k => chioma(k, 'M500 140 C330 140 280 280 300 400 C260 450 310 500 275 560 C240 620 300 650 260 705 C300 740 370 730 400 680 C440 650 560 650 600 680 C630 730 700 740 740 705 C700 650 760 620 725 560 C690 500 740 450 700 400 C720 280 670 140 500 140Z', DIETRO_OMBRA), davanti: lunghiDavanti },
    lunghi: { n: 'Lunghi', dietro: k => chioma(k, DIETRO, DIETRO_OMBRA), davanti: lunghiDavanti },
    frangia: { n: 'Con frangia', dietro: k => chioma(k, DIETRO, DIETRO_OMBRA),
      davanti: k => calotta(k, 'M322 500 C300 380 292 260 370 188 C440 125 570 125 635 190 C712 265 705 385 678 500 C668 440 664 390 650 350 L628 318 L600 352 L566 322 L532 355 L498 325 L462 355 L428 322 L396 352 L370 320 C350 370 345 430 322 500Z') },
    treccia: { n: 'Con treccia', dietro: k => chioma(k, DIETRO, DIETRO_OMBRA), davanti: k => { lunghiDavanti(k); k.largo(() => treccia(k, 334, -1)); } },
    trecce: { n: 'Due trecce', davanti: k => { calotta(k, 'M330 440 C300 260 385 148 500 146 C620 148 700 260 670 440 C658 360 620 300 500 232 C380 300 342 360 330 440Z'); k.largo(() => { k.riga('M500 150 L500 232', 7); k.specchio(() => treccia(k, 330, -1)); }); } },
    coda: { n: 'Coda alta', dietro: k => chioma(k, 'M560 150 C660 60 790 120 790 250 C792 380 740 420 770 520 C690 500 650 420 668 330 C680 250 640 190 560 185Z', []),
      davanti: k => { calotta(k, 'M338 410 C305 240 390 145 500 143 C615 145 700 240 662 410 C645 320 620 275 500 262 C380 275 355 320 338 410Z'); k.largo(() => k.pezzo('M578 148 l40 22 l-18 30 l-40 -22Z', k.oro, { tratto: 6 })); } },
    chignon: { n: 'Chignon', sottoIlCappello: true, dietro: k => k.largo(() => { k.cerchio(500, 138, 62, bustoScuro(k.pelo, .15), 8); k.riga('M462 130 q38 -40 76 0', 6); }),
      davanti: k => calotta(k, 'M338 410 C305 240 390 160 500 158 C615 160 700 240 662 410 C645 320 620 275 500 255 C380 275 355 320 338 410Z') },
    cresta: { n: 'Cresta', davanti: k => k.largo(() => { k.g.save(); k.g.globalAlpha = .4; k.pezzo('M345 385 C325 250 390 188 500 186 C610 188 675 250 655 385 C640 300 600 270 500 268 C400 270 360 300 345 385Z', k.pelo, { tratto: 0 }); k.g.restore();
      k.pezzo('M462 280 L440 210 L458 205 L432 130 L478 160 L480 80 L512 135 L545 85 L540 162 L588 132 L555 205 L572 210 L538 280 C515 262 485 262 462 280Z', k.pelo, { ombre: ['M500 80 h120 v220 h-120Z'] }); }) },
    ciuffo: { n: 'Rasati ai lati', davanti: k => k.largo(() => { k.g.save(); k.g.globalAlpha = .4; k.pezzo('M345 385 C325 250 390 188 500 186 C610 188 675 250 655 385 C640 300 600 270 500 268 C400 270 360 300 345 385Z', k.pelo, { tratto: 0 }); k.g.restore();
      k.pezzo('M385 262 C370 170 450 105 540 122 C620 135 660 195 640 278 C600 230 540 220 500 240 C460 262 420 262 385 262Z', k.pelo, { luci: LUCE }); k.riga('M430 230 C470 170 540 150 605 190', 6); }) },
    rasta: { n: 'A cordoni', dietro: k => k.largo(() => { for (const x of [300, 335, 372, 628, 665, 700]) k.pezzo(`M${x - 20} 260 C${x - 32} 420 ${x - 14} 560 ${x - 26 + (x < 500 ? -22 : 22)} 690 a22 22 0 0 0 44 4 C${x + 16} 560 ${x + 34} 420 ${x + 20} 260Z`, bustoScuro(k.pelo, .18), { tratto: 7 }); }),
      davanti: k => { calotta(k, CORTI, { ombre: CORTI_OMBRA }); k.largo(() => { for (const [a, b] of [[420, 160], [465, 148], [515, 146], [565, 158], [610, 190]]) k.riga(`M${a} ${b} q-20 60 -52 130`, 6); k.specchio(() => k.pezzo('M352 270 C318 340 318 450 300 540 a20 20 0 0 0 40 6 C352 450 358 360 388 285Z', k.pelo, { tratto: 7 })); }); } }
  });

  // ===== barbe e baffi =====
  const baffi = (k, giu = 30, lungo = 34) => k.pezzo(`M500 ${k.my - 26} C462 ${k.my - 40} ${500 - k.mw} ${k.my - 16} ${500 - k.mw - lungo} ${k.my + giu} C${500 - k.mw} ${k.my} 466 ${k.my + 2} 500 ${k.my - 8} C534 ${k.my + 2} ${500 + k.mw} ${k.my} ${500 + k.mw + lungo} ${k.my + giu} C${500 + k.mw} ${k.my - 16} 538 ${k.my - 40} 500 ${k.my - 26}Z`, bustoChiaro(k.pelo, .08), { tratto: 8 });
  const guance = (k, lunga, soloSagoma) => {
    const { J, basso, mw, my } = k, jb = J + 12, fine = basso + lunga;
    const su = `M${500 - jb} 468 C${500 - jb + 6} 540 430 540 ${500 - mw - 4} ${my - 16} C480 ${my - 30} 520 ${my - 30} ${500 + mw + 4} ${my - 16} C570 540 ${500 + jb - 6} 540 ${500 + jb} 468`;
    const giu = lunga > 80
      ? `C${500 + jb + 22} 600 ${500 + jb - 20} ${fine - 80} 566 ${fine - 46} L540 ${fine - 62} C536 ${fine - 30} 516 ${fine - 8} 500 ${fine} C484 ${fine - 8} 464 ${fine - 30} 460 ${fine - 62} L434 ${fine - 46} C${500 - jb + 20} ${fine - 80} ${500 - jb - 22} 600 ${500 - jb} 468Z`
      : `C${500 + jb + 6} 560 590 ${fine} 500 ${fine} C410 ${fine} ${500 - jb - 6} 560 ${500 - jb} 468Z`;
    const d = `${su} ${giu} M${500 - mw - 4} ${my + 6} C${500 - mw} ${my + 46} ${500 + mw} ${my + 46} ${500 + mw + 4} ${my + 6} C524 ${my - 14} 476 ${my - 14} ${500 - mw - 4} ${my + 6}Z`;
    if (soloSagoma) return d;
    k.pezzo(d, k.pelo, { ombre: [`M520 ${my + 40} C580 ${my + 40} ${500 + jb} 540 ${500 + jb + 20} 460 L${500 + jb + 30} ${fine + 20} L500 ${fine + 20}Z`], tratto: 8 });
    return d;
  };
  metti('barba', {
    nessuna: { n: 'Nessuna' },
    incolta: { n: 'Incolta', disegna: k => { const { g } = k; g.save(); g.clip(k.P(guance(k, 8, true)), 'evenodd'); g.fillStyle = bustoScuro(k.pelo, .25); for (let y = 470; y < k.basso + 14; y += 17) for (let x = 340 + (y % 34 ? 8 : 0); x < 660; x += 17) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } g.restore(); } },
    baffi: { n: 'Baffi', disegna: k => baffi(k) },
    baffoni: { n: 'Baffoni lunghi', disegna: k => baffi(k, 118, 40) },
    mosca: { n: 'Mosca', disegna: k => k.pezzo(`M482 ${k.my + 34} C492 ${k.my + 28} 508 ${k.my + 28} 518 ${k.my + 34} L500 ${k.my + 66}Z`, k.pelo, { tratto: 6 }) },
    pizzetto: { n: 'Pizzetto', disegna: k => { k.pezzo(`M460 ${k.my + 32} C480 ${k.my + 22} 520 ${k.my + 22} 540 ${k.my + 32} C540 ${k.basso} 520 ${k.basso + 30} 500 ${k.basso + 52} C480 ${k.basso + 30} 460 ${k.basso} 460 ${k.my + 32}Z`, k.pelo, { ombre: [`M500 ${k.my} h60 v200 h-60Z`], tratto: 7 }); baffi(k, 34, 6); } },
    basette: { n: 'Basettoni', disegna: k => k.specchio(() => k.pezzo(`M${500 - k.W - 2} 380 C${500 - k.W + 22} 400 ${500 - k.W + 30} 450 ${500 - k.J + 62} 540 C${500 - k.J + 70} 570 ${500 - k.J + 40} 600 ${500 - k.J + 14} 590 C${500 - k.J - 16} 530 ${500 - k.W - 4} 470 ${500 - k.W - 2} 380Z`, k.pelo, { tratto: 7 })) },
    corta: { n: 'Corta', disegna: k => { guance(k, 34); baffi(k); } },
    piena: { n: 'Folta', disegna: k => { guance(k, 80); baffi(k, 44, 40); } },
    lunga: { n: 'Lunga', disegna: k => { guance(k, 150); baffi(k); for (const x of [-52, 0, 52]) k.riga(`M${500 + x} ${k.my + 66} C${500 + x * 1.1} ${k.basso + 40} ${500 + x * .8} ${k.basso + 70} ${500 + x * .6} ${k.basso + 94}`, 6); } },
    intrecciata: { n: 'A treccine', disegna: k => { guance(k, 60);
      for (const x of [-48, 48]) { let y = k.basso + 40; for (let i = 0; i < 3; i++) { k.cerchio(500 + x, y, 23 - i * 3, k.pelo, 7); y += 34 - i * 4; } k.pezzo(`M${500 + x - 15} ${y - 8} h30 v16 h-30Z`, k.oro, { tratto: 6 }); }
      baffi(k); } }
  });

  // ===== occhi =====
  const occhio = (tipo, extra = {}) => k => {
    const { g, ey, gap, es, pelle } = k;
    for (const s of [-1, 1]) {
      if (k.o.volto === 'benda' && s > 0) continue;
      const x = 500 + s * gap, w = tipo.w * es, su = tipo.su * es, giu = tipo.giu * es;
      const dentro = x - s * w, fuori = x + s * w, yf = ey - tipo.alza * es;
      if (extra.chiuso === s) { k.riga(`M${dentro} ${ey} C${x - s * w / 2} ${ey + giu} ${x + s * w / 2} ${ey + giu} ${fuori} ${yf}`, 10); continue; }
      const taglio = `M${dentro} ${ey} C${x - s * w / 2} ${ey - su} ${x + s * w / 2} ${ey - su} ${fuori} ${yf} C${x + s * w / 2} ${ey + giu} ${x - s * w / 2} ${ey + giu} ${dentro} ${ey}Z`;
      const bianco = extra.fondo || k.sp.sclera || '#f4ede2';
      if (extra.alone) { g.save(); g.shadowColor = k.o.colOcchi; g.shadowBlur = 30; k.pezzo(taglio, bustoChiaro(k.o.colOcchi, .5), { tratto: 0 }); g.restore(); }
      else {
        k.pezzo(taglio, bianco, { tratto: 0 });
        g.save(); g.clip(k.P(taglio));
        if (!extra.vuoto) {
          const r = (extra.iride || 15) * es;
          k.cerchio(x, ey - 2, r, k.o.colOcchi, 4);
          if (extra.felino || k.sp.pupille) { g.fillStyle = '#140d12'; g.beginPath(); g.ellipse(x, ey - 2, 4 * es, r * .95, 0, 0, 7); g.fill(); }
          else k.cerchio(x, ey - 2, r * .47, '#140d12', 0);
          k.cerchio(x - 5 * es, ey - 8 * es, 4.5 * es, '#fff', 0);
        }
        if (extra.palpebra) { g.fillStyle = bustoScuro(pelle, .12); g.fillRect(x - w - 4, ey - su - 6, 2 * w + 8, su * .78); k.riga(`M${x - w} ${ey - su * .26} h${2 * w}`, 5); }
        g.restore();
      }
      k.riga(`M${dentro} ${ey} C${x - s * w / 2} ${ey - su} ${x + s * w / 2} ${ey - su} ${fuori + s * 4} ${yf - 2}`, 10);
      k.riga(`M${fuori} ${yf} C${x + s * w / 2} ${ey + giu} ${x - s * w / 2} ${ey + giu} ${dentro} ${ey}`, 3.5);
      if (extra.ciglia) k.riga(`M${fuori - s * 2} ${yf - 4} l${s * 18} -12 M${fuori - s * 12} ${yf - 14} l${s * 12} -16`, 7);
      if (extra.borse) k.riga(`M${dentro + s * 8} ${ey + giu + 6} Q${x} ${ey + giu + 20} ${fuori} ${ey + giu}`, 4, bustoScuro(pelle, .45));
    }
  };
  const MANDORLA = { w: 37, su: 25, giu: 16, alza: 4 };
  metti('occhi', {
    mandorla: { n: 'A mandorla', disegna: occhio(MANDORLA) },
    tondi: { n: 'Tondi', disegna: occhio({ w: 34, su: 33, giu: 25, alza: 0 }) },
    stretti: { n: 'Stretti', disegna: occhio({ w: 39, su: 13, giu: 9, alza: 7 }) },
    grandi: { n: 'Grandi', disegna: occhio({ w: 41, su: 38, giu: 27, alza: 2 }, { iride: 20 }) },
    ciglia: { n: 'Ciglia lunghe', disegna: occhio(MANDORLA, { ciglia: true }) },
    stanchi: { n: 'Stanchi', disegna: occhio({ w: 37, su: 22, giu: 18, alza: -5 }, { palpebra: true, borse: true }) },
    decisi: { n: 'Decisi', disegna: occhio({ w: 39, su: 17, giu: 15, alza: 14 }) },
    felini: { n: 'Da felino', disegna: occhio({ w: 38, su: 27, giu: 18, alza: 9 }, { felino: true, iride: 18, fondo: '#f1e6b8' }) },
    luminosi: { n: 'Luminosi', disegna: occhio(MANDORLA, { alone: true }) },
    bianchi: { n: 'Senza pupille', disegna: occhio(MANDORLA, { vuoto: true }) },
    occhiolino: { n: 'Occhiolino', disegna: occhio({ w: 36, su: 26, giu: 18, alza: 2 }, { chiuso: 1 }) }
  });

  // ===== sopracciglia ===== (il cursore le porta da distese a corrucciate)
  const ciglio = fn => k => {
    const by = k.ey - 40 * k.es - (k.o.occhi === 'tondi' || k.o.occhi === 'grandi' ? 12 : 0), cr = k.o.sopraccigli * .2;
    const col = bustoScuro(k.sp.sopraccigliaPelle ? k.pelle : k.pelo, .25);
    for (const s of [-1, 1]) fn(k, x => 500 + s * (k.gap + x), by, cr, col);
  };
  metti('sopracciglia', {
    normali: { n: 'Normali', disegna: ciglio((k, X, by, cr, col) => k.pezzo(`M${X(-42)} ${by + 4 + cr} C${X(-12)} ${by - 14 + cr * .4} ${X(20)} ${by - 18 - cr * .4} ${X(52)} ${by - cr} C${X(20)} ${by - 6 - cr * .3} ${X(-10)} ${by + cr * .4} ${X(-40)} ${by + 18 + cr}Z`, col, { tratto: 4 })) },
    folte: { n: 'Folte', disegna: ciglio((k, X, by, cr, col) => k.pezzo(`M${X(-44)} ${by - 2 + cr} C${X(-12)} ${by - 24 + cr * .4} ${X(24)} ${by - 30 - cr * .4} ${X(58)} ${by - 6 - cr} L${X(48)} ${by + 4 - cr} C${X(18)} ${by + 2} ${X(-10)} ${by + 8 + cr * .4} ${X(-42)} ${by + 24 + cr}Z`, col, { tratto: 5 })) },
    sottili: { n: 'Sottili', disegna: ciglio((k, X, by, cr, col) => k.riga(`M${X(-36)} ${by + 8 + cr} C${X(-8)} ${by - 8 + cr * .4} ${X(20)} ${by - 12 - cr * .4} ${X(48)} ${by - cr}`, 7, col)) },
    arcuate: { n: 'Arcuate', disegna: ciglio((k, X, by, cr, col) => k.riga(`M${X(-38)} ${by + 6 + cr} C${X(-10)} ${by - 34 + cr * .4} ${X(26)} ${by - 36 - cr * .4} ${X(52)} ${by - 4 - cr}`, 11, col)) },
    nessune: { n: 'Nessuna' }
  });

  // ===== nasi ===== (il telaio li ingrandisce e sposta con i cursori)
  const naso = (ombra, linea, extra) => k => { if (ombra) k.pezzo(ombra, bustoScuro(k.pelle, .3), { tratto: 0 }); if (linea) k.riga(linea, 7); extra?.(k); };
  metti('naso', {
    dritto: { n: 'Dritto', disegna: naso('M507 432 C512 466 528 486 530 502 L500 522 C510 500 505 460 500 432Z', 'M510 430 C514 466 532 488 532 502 C528 514 512 510 502 520 C494 522 484 516 480 508') },
    piccolo: { n: 'Piccolo', disegna: naso('M488 490 C492 476 508 476 512 490 C505 500 495 500 488 490Z', 'M482 492 C488 506 512 506 518 492') },
    insu: { n: 'All\'insù', disegna: naso('M506 456 C508 476 524 484 522 494 L508 500Z', 'M508 450 C508 470 530 478 524 492 C514 504 486 504 476 492', k => { k.cerchio(488, 497, 4, BUSTO_INCHIOSTRO, 0); k.cerchio(512, 497, 4, BUSTO_INCHIOSTRO, 0); }) },
    largo: { n: 'Largo', disegna: naso('M462 500 C472 520 488 508 500 522 C512 508 528 520 538 500 C530 516 470 516 462 500Z', 'M478 476 C456 484 454 514 478 512 C486 506 494 522 500 522 C506 522 514 506 522 512 C546 514 544 484 522 476') },
    patata: { n: 'A patata', disegna: k => { k.pezzo('M482 450 C482 470 462 478 460 498 C458 524 484 530 500 524 C516 530 542 524 540 498 C538 478 518 470 518 450', bustoMescola(k.pelle, '#c2525a', .18), { ombre: ['M505 450 h60 v90 h-60Z'], tratto: 6 }); k.cerchio(486, 488, 7, bustoChiaro(k.pelle, .45), 0); } },
    lungo: { n: 'Lungo', disegna: naso('M506 420 C514 470 536 520 534 540 L504 548 C516 520 504 470 500 420Z', 'M508 418 C512 470 540 520 534 538 C526 554 500 552 488 538') },
    aquilino: { n: 'Aquilino', disegna: naso('M504 424 C540 452 530 470 530 508 L498 524 C516 500 508 456 504 424Z', 'M506 424 C538 450 530 476 532 500 C530 522 510 524 500 514 C492 516 484 512 482 504') },
    rotto: { n: 'Rotto', disegna: naso('M506 428 L530 458 L510 478 L528 500 L500 522 L506 494 L494 470Z', 'M508 424 L530 456 L510 478 L532 502 C528 520 494 524 480 508', k => k.riga('M486 446 L530 440', 6, bustoMescola(k.pelle, '#ffc8b8', .7))) }
  });

  // ===== bocche =====
  const labbro = k => bustoMescola(k.pelle, '#b8405a', .5);
  const chiusa = (angoli, spessore = 24, linea = 8) => k => {
    const { mw, my } = k;
    if (spessore) k.pezzo(`M${500 - mw + 12} ${my + 6} C480 ${my + 2} 520 ${my + 2} ${500 + mw - 12} ${my + 6} C520 ${my + 6 + spessore} 480 ${my + 6 + spessore} ${500 - mw + 12} ${my + 6}Z`, labbro(k), { tratto: 0 });
    k.riga(`M${500 - mw} ${my + angoli} C${500 - mw * .5} ${my - 6} 490 ${my + 6} 500 ${my + 2} C510 ${my + 6} ${500 + mw * .5} ${my - 6} ${500 + mw} ${my + angoli}`, linea);
  };
  const aperta = (su, fondo, denti) => k => {
    const { mw, my } = k;
    k.pezzo(`M${500 - mw} ${my - su} C${500 - mw * .4} ${my} ${500 + mw * .4} ${my} ${500 + mw} ${my - su} C${500 + mw * .6} ${my + fondo} ${500 - mw * .6} ${my + fondo} ${500 - mw} ${my - su}Z`, '#5a1f2c', { tratto: 7 });
    if (denti) k.pezzo(`M${500 - mw * .74} ${my - su * .3} C${500 - mw * .3} ${my + 2} ${500 + mw * .3} ${my + 2} ${500 + mw * .74} ${my - su * .3} L${500 + mw * .6} ${my + 8} C${500 + mw * .2} ${my + 12} ${500 - mw * .2} ${my + 12} ${500 - mw * .6} ${my + 8}Z`, '#f4ede2', { tratto: 0 });
  };
  metti('bocca', {
    calma: { n: 'Calma', disegna: chiusa(-3) },
    sorriso: { n: 'Sorriso', disegna: aperta(10, 34, true) },
    sorrisetto: { n: 'Sorrisetto', disegna: k => { const { mw, my } = k; k.riga(`M${500 - mw} ${my + 8} C470 ${my + 14} 520 ${my + 12} ${500 + mw} ${my - 14} M${500 + mw - 10} ${my - 22} q16 4 18 18`, 8); } },
    broncio: { n: 'Broncio', disegna: chiusa(16) },
    piena: { n: 'Carnosa', disegna: k => { const { mw, my } = k; k.pezzo(`M${500 - mw + 4} ${my + 2} C${500 - mw * .4} ${my - 20} 488 ${my - 16} 500 ${my - 8} C512 ${my - 16} ${500 + mw * .4} ${my - 20} ${500 + mw - 4} ${my + 2} C${500 + mw * .5} ${my + 40} ${500 - mw * .5} ${my + 40} ${500 - mw + 4} ${my + 2}Z`, labbro(k), { luci: [`M478 ${my + 14} C490 ${my + 10} 510 ${my + 10} 522 ${my + 14} C508 ${my + 24} 492 ${my + 24} 478 ${my + 14}Z`], tratto: 6 }); k.riga(`M${500 - mw + 4} ${my + 2} Q500 ${my + 12} ${500 + mw - 4} ${my + 2}`, 6); } },
    sottile: { n: 'Sottile', disegna: chiusa(0, 0, 6) },
    aperta: { n: 'Stupita', disegna: k => { k.g.beginPath(); k.g.ellipse(500, k.my + 10, k.mw * .45, 30, 0, 0, 7); k.g.fillStyle = '#5a1f2c'; k.g.fill(); k.g.strokeStyle = labbro(k); k.g.lineWidth = 14; k.g.stroke(); k.g.strokeStyle = BUSTO_INCHIOSTRO; k.g.lineWidth = 5; k.g.stroke(); } },
    urlo: { n: 'Urlo', disegna: aperta(16, 82, true) },
    ringhio: { n: 'Ringhio', disegna: k => { const { mw, my } = k; const d = `M${500 - mw} ${my + 14} C${500 - mw * .5} ${my - 18} ${500 + mw * .5} ${my - 18} ${500 + mw} ${my + 14} C${500 + mw * .4} ${my + 30} ${500 - mw * .4} ${my + 30} ${500 - mw} ${my + 14}Z`; k.pezzo(d, '#f4ede2', { tratto: 8 }); k.g.save(); k.g.clip(k.P(d)); k.riga(`M${500 - mw} ${my + 12} Q500 ${my + 2} ${500 + mw} ${my + 12}`, 5); for (let x = -36; x <= 36; x += 18) k.riga(`M${500 + x} ${my - 20} v60`, 4); k.g.restore(); } }
  });

  // ===== orecchie =====
  const coppia = (d, dentro, col) => k => {
    const c = col ? col(k) : k.pelle;
    k.g.save(); k.g.translate(-(k.W - 162), 0); k.pezzo(d, c); if (dentro) k.riga(dentro, 6); k.g.restore();
    k.g.save(); k.g.translate(1000 + (k.W - 162), 0); k.g.scale(-1, 1); k.pezzo(d, c, { ombre: ['M0 420 h400 v200 h-400Z'] }); if (dentro) k.riga(dentro, 6); k.g.restore();
  };
  const punta = t => coppia(`M350 395 C315 370 ${300 - t * .7} ${378 - t} ${285 - t} ${350 - t * 1.4} C${285 - t * .4} 430 305 488 352 480Z`, 'M334 412 C310 400 298 420 314 448');
  const cima = (d, d2) => k => k.largo(() => k.specchio(() => { k.pezzo(d, k.pelle, { ombre: ['M290 100 h70 v200 h-70Z'] }); k.pezzo(d2, bustoMescola(k.pelle, '#e27d86', .55), { tratto: 5 }); }));
  metti('orecchie', {
    tonde: { n: 'Tonde', disegna: coppia('M350 395 C295 350 272 420 310 470 C322 488 338 486 352 476Z', 'M334 412 C310 400 298 420 314 448') },
    sporgenti: { n: 'A sventola', largo: 36, disegna: coppia('M352 385 C270 300 232 420 292 478 C312 496 336 488 354 476Z', 'M330 390 C290 370 274 430 310 458') },
    puntine: { n: 'Un po\' a punta', disegna: punta(10) },
    punta: { n: 'A punta', disegna: punta(36) },
    lunghe: { n: 'Lunghe', largo: 22, disegna: coppia('M352 390 C310 385 230 320 176 268 C210 370 262 466 352 478Z', 'M326 414 C290 400 250 360 224 328') },
    goblin: { n: 'Grandi a punta', largo: 30, disegna: coppia('M354 390 C300 360 220 370 140 320 C170 420 230 470 290 462 C300 490 330 494 354 478Z', 'M324 412 C270 408 220 390 190 368') },
    pinne: { n: 'A pinna', largo: 30, disegna: coppia('M354 375 L232 320 L272 388 L220 420 L278 438 L246 500 L354 478Z', 'M340 405 L262 368 M340 432 L256 424 M340 458 L272 476', k => bustoMescola(k.pelle, '#3f9bb0', .35)) },
    felino: { n: 'Da gatto', sopra: true, alto: true, disegna: cima('M352 300 C330 210 335 130 350 98 C400 125 450 165 470 205 C420 215 380 250 352 300Z', 'M366 252 C356 195 356 155 362 134 C395 155 425 182 440 205 C408 215 385 230 366 252Z') },
    lupo: { n: 'Da lupo', sopra: true, alto: true, disegna: cima('M346 320 C320 220 318 120 330 70 C395 110 445 165 468 212 C420 222 372 262 346 320Z', 'M362 262 C345 200 340 140 345 118 C385 145 420 180 436 212 C405 222 380 240 362 262Z') },
    coniglio: { n: 'Da coniglio', sopra: true, alto: true, disegna: cima('M410 220 C350 160 330 40 372 22 C425 30 468 130 470 206 C450 205 428 210 410 220Z', 'M416 196 C376 140 362 72 380 56 C414 76 440 136 446 192Z') },
    nessune: { n: 'Nessuna' }
  });
}
