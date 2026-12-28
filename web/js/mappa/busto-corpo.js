// ---------- Pezzi del busto: specie, vestiti, oggetti, sfondi, cornici, personaggi pronti ----------
const BUSTO_PRONTI = [];
{
  const metti = (gruppo, voci) => Object.assign(BUSTO[gruppo], voci);
  const ink = BUSTO_INCHIOSTRO;

  // ===== musi ===== Sostituiscono naso e bocca; i cursori del naso e della bocca valgono lo stesso.
  // Spostano `my` e `mw`, così zanne, barba e baffi si attaccano alla bocca del muso.
  const muso = (k, y, fn) => {
    const o = k.o, g = k.g, s = 1 + o.nasoGrande * .0022, l = 1 + o.nasoLargo * .0025, dy = o.nasoAltezza * .15;
    g.save(); g.translate(500, y + dy); g.scale(s * l, s); g.translate(-500, -y);
    fn();
    g.restore();
  };
  const boccaMuso = (k, y, w) => {
    const b = k.o.bocca, mw = w * (1 + k.o.boccaLarga * .003), y2 = y + k.o.boccaAltezza * .08;
    k.my = y2; k.mw = mw;
    if (b === 'urlo' || b === 'aperta') k.pezzo(`M${500 - mw * .8} ${y2} Q500 ${y2 + 16} ${500 + mw * .8} ${y2} Q500 ${y2 + (b === 'urlo' ? 92 : 56)} ${500 - mw * .8} ${y2}Z`, '#5a1f2c', { tratto: 7 });
    else {
      const su = b === 'sorriso' || b === 'sorrisetto' ? -20 : b === 'broncio' ? 14 : -2;
      k.riga(`M${500 - mw} ${y2 + su} Q${500 - mw * .4} ${y2 + 10} 500 ${y2} Q${500 + mw * .4} ${y2 + 10} ${500 + mw} ${y2 + su}`, 8);
      if (b === 'ringhio') for (let x = -mw * .6; x <= mw * .6; x += mw * .3) k.pezzo(`M${500 + x - 9} ${y2 + 3} h18 l-9 20Z`, '#f4ede2', { tratto: 4 });
    }
  };
  const narici = (k, y, d) => { for (const s of [-1, 1]) k.cerchio(500 + s * d, y, 7, ink, 0); };
  const MUSI = {
    drago: k => muso(k, 530, () => {
      k.pezzo('M452 430 C470 420 530 420 548 430 C552 470 590 490 596 540 C600 600 560 630 500 632 C440 630 400 600 404 540 C410 490 448 470 452 430Z', bustoChiaro(k.pelle, .08), { ombre: ['M520 420 C560 480 590 520 560 640 L620 640 L620 420Z'] });
      k.riga('M466 452 Q500 466 534 452 M470 480 Q500 494 530 480', 5); narici(k, 532, 30); boccaMuso(k, 586, 66); }),
    rettile: k => muso(k, 520, () => {
      k.pezzo('M440 440 C480 420 520 420 560 440 C590 500 610 560 570 610 C540 645 460 645 430 610 C390 560 410 500 440 440Z', bustoChiaro(k.pelle, .1), { ombre: ['M520 430 h120 v230 h-120Z'] });
      narici(k, 490, 18); boccaMuso(k, 562, 84); }),
    felino: k => muso(k, 530, () => {
      k.pezzo('M500 490 C460 480 420 500 420 545 C420 590 465 610 500 592 C535 610 580 590 580 545 C580 500 540 480 500 490Z', bustoChiaro(k.pelle, .4), { tratto: 6 });
      k.pezzo('M472 494 C490 486 510 486 528 494 C522 514 508 524 500 524 C492 524 478 514 472 494Z', '#b8606a', { tratto: 6 });
      k.riga('M500 524 V556', 6); boccaMuso(k, 560, 46);
      k.specchio(() => { k.riga('M448 540 L322 520 M448 556 L318 562 M452 572 L336 602', 4); for (const [x, y] of [[446, 536], [458, 552], [440, 556]]) k.cerchio(x, y, 3.5, ink, 0); }); }),
    lupo: k => muso(k, 540, () => {
      k.pezzo('M462 420 C480 412 520 412 538 420 C545 480 590 520 586 570 C580 625 540 645 500 645 C460 645 420 625 414 570 C410 520 455 480 462 420Z', bustoChiaro(k.pelle, .35), { ombre: ['M525 420 C550 500 580 560 540 660 L620 660 L620 420Z'] });
      k.pezzo('M462 512 C475 500 525 500 538 512 C538 535 515 555 500 555 C485 555 462 535 462 512Z', '#2a2026', { luci: ['M476 512 q24 -10 48 0 l-24 8Z'], tratto: 6 });
      k.riga('M500 555 V588', 6); boccaMuso(k, 594, 52); }),
    uccello: k => muso(k, 500, () => {
      const c = '#e0a23a';
      k.pezzo('M452 450 C470 428 530 428 548 450 C556 500 540 550 512 590 C505 600 495 600 488 590 C460 550 444 500 452 450Z', c, { ombre: ['M505 430 h70 v180 h-70Z'], luci: ['M468 452 q14 -14 30 -12 q-18 16 -20 50Z'] });
      narici(k, 468, 16); boccaMuso(k, 540, 40); }),
    toro: k => muso(k, 560, () => {
      k.pezzo('M500 490 C430 485 390 520 394 575 C398 635 450 650 500 645 C550 650 602 635 606 575 C610 520 570 485 500 490Z', bustoMescola(k.pelle, '#e8b8a0', .4), { ombre: ['M540 490 h90 v170 h-90Z'] });
      for (const s of [-1, 1]) { k.g.beginPath(); k.g.ellipse(500 + s * 46, 540, 16, 22, s * .4, 0, 7); k.g.fillStyle = '#3a1f26'; k.g.fill(); }
      boccaMuso(k, 604, 56);
      for (const [w, c] of [[18, ink], [9, k.oro]]) { k.g.strokeStyle = c; k.g.lineWidth = w; k.g.beginPath(); k.g.arc(500, 562, 26, .15, Math.PI - .15); if (k.o.anelloNaso) k.g.stroke(); } }),
    teschio: k => {
      const o = k.o;
      k.pezzo(`M500 ${470 + o.nasoAltezza * .2} C520 500 532 520 520 532 C512 536 506 528 500 526 C494 528 488 536 480 532 C468 520 480 500 500 ${470 + o.nasoAltezza * .2}Z`, '#2a2030', { tratto: 6 });
      const { my, mw } = k;
      k.pezzo(`M${500 - mw - 14} ${my} Q500 ${my - 22} ${500 + mw + 14} ${my} Q500 ${my + (o.bocca === 'urlo' || o.bocca === 'aperta' ? 80 : 40)} ${500 - mw - 14} ${my}Z`, '#f4ead0', { tratto: 7 });
      k.riga(`M${500 - mw - 8} ${my + 6} Q500 ${my + 10} ${500 + mw + 8} ${my + 6}`, 5); for (let x = -mw + 6; x <= mw - 6; x += (mw - 6) / 3) k.riga(`M${500 + x} ${my - 10} v34`, 5);
    }
  };

  // ===== specie =====
  const righe = k => { const c = bustoScuro(k.pelle, .22); for (let y = 225; y < 700; y += 34) for (let x = 330 + (y % 68 ? 18 : 0); x < 690; x += 36) if (y < 335 || Math.abs(x - 500) > 118) k.riga(`M${x - 13} ${y} Q${x} ${y + 17} ${x + 13} ${y}`, 4, c); };
  const chiaro = (k, d) => k.pezzo(d, bustoChiaro(k.pelle, .42), { tratto: 0 });
  const specie = (n, dati, extra = {}) => ({ n, dati, ...extra });
  metti('specie', {
    umano: specie('Umano', {}),
    mezzelfo: specie('Mezzelfo', { orecchie: 'puntine', pelle: '#e0ab82', visoLargo: -10 }),
    elfo: specie('Elfo', { orecchie: 'punta', pelle: '#e8b894', viso: 'affilato', visoLargo: -25, mento: 10 }),
    nano: specie('Nano', { pelle: '#c9855f', visoLargo: 55, mento: -35, viso: 'squadrato', barba: 'lunga', naso: 'patata', nasoGrande: 25, spalle: 45 }),
    halfling: specie('Halfling', { orecchie: 'puntine', viso: 'tondo', mento: -40, occhiGrandi: 20, capelli: 'ricci', spalle: -35 }),
    gnomo: specie('Gnomo', { orecchie: 'punta', viso: 'tondo', mento: -30, occhiGrandi: 55, naso: 'patata', nasoGrande: 45, spalle: -45 }),
    fata: specie('Fatato', { orecchie: 'lunghe', occhi: 'grandi', viso: 'affilato', pelle: '#e9c8e0', colCapelli: '#3b5a8a', naso: 'piccolo', spalle: -30 }),
    mezzorco: specie('Mezzorco', { pelle: '#a3a86f', viso: 'squadrato', visoLargo: 30, zanne: 'piccole', orecchie: 'puntine', spalle: 30 }),
    orco: specie('Orco', { pelle: '#7d9a5a', viso: 'largo', visoLargo: 30, zanne: 'grandi', orecchie: 'punta', naso: 'largo', sopraccigli: 60, colOcchi: '#d8a02a', spalle: 45 }),
    goblin: specie('Goblin', { pelle: '#86a84a', orecchie: 'goblin', viso: 'affilato', mento: -20, occhi: 'grandi', colOcchi: '#d8a02a', naso: 'lungo', nasoGrande: 30, capelli: 'nessuno', zanne: 'piccole', bocca: 'sorrisetto', spalle: -35 }),
    infernale: specie('Infernale', { pelle: '#b0505e', corna: 'ricurve', orecchie: 'punta', colCapelli: '#2a2226', colOcchi: '#d8a02a', occhi: 'luminosi', zanne: 'vampiro' }),
    celeste: specie('Celeste', { pelle: '#f0d9b0', colCapelli: '#e8d49a', occhi: 'luminosi', colOcchi: '#3f6fb0', capelli: 'ondulati' }),
    vampiro: specie('Vampiro', { pelle: '#d8d3dc', zanne: 'vampiro', orecchie: 'puntine', colOcchi: '#b23a3a', colCapelli: '#2a2226', capelli: 'stempiato', viso: 'affilato' }),
    zombie: specie('Non morto', { pelle: '#9aad8f', occhi: 'bianchi', cicatrice: 'occhio', capelli: 'spettinati', colCapelli: '#4f4a40', bocca: 'ringhio' }, {
      macchie: k => { k.g.save(); k.g.globalAlpha = .5; for (const [x, y, r] of [[400, 275, 34], [610, 500, 42], [420, 580, 24]]) k.cerchio(x, y, r, '#5f6f58', 0); k.g.restore(); k.riga('M592 262 l30 60 M588 284 l26 -12 M598 304 l26 -12', 6); } }),
    scheletro: specie('Scheletro', { pelle: '#e9e1c9', capelli: 'nessuno', orecchie: 'nessune', occhi: 'luminosi', sopracciglia: 'nessune', colOcchi: '#d8a02a', mento: -10 }, {
      muso: MUSI.teschio, collo: 40,
      sottoOcchi: k => { k.specchio(() => k.cerchio(500 - k.gap, k.ey, 48 * k.es, '#2a2030', 7)); k.riga('M560 205 l-16 44 l20 22 l-10 34', 5); },
      gola: k => { for (let y = 640; y < 740; y += 26) k.riga(`M466 ${y} h68`, 6); } }),
    drago: specie('Uomo drago', { pelle: '#b04a3a', viso: 'squadrato', corna: 'creste', orecchie: 'pinne', capelli: 'nessuno', occhi: 'felini', colOcchi: '#d8a02a', spalle: 30 }, {
      muso: MUSI.drago, macchie: righe, sopraccigliaPelle: true, gola: k => chiaro(k, 'M462 560 C470 640 455 690 440 730 C470 790 530 790 560 730 C545 690 530 640 538 560Z') }),
    lucertola: specie('Uomo lucertola', { pelle: '#4f8a5a', viso: 'ovale', corna: 'nessuna', orecchie: 'nessune', capelli: 'nessuno', occhi: 'felini', colOcchi: '#d8a02a', sopracciglia: 'nessune' }, {
      muso: MUSI.rettile, macchie: righe, collo: 96, gola: k => chiaro(k, 'M462 560 C470 640 455 690 440 730 C470 790 530 790 560 730 C545 690 530 640 538 560Z') }),
    felino: specie('Uomo gatto', { pelle: '#d99a4a', orecchie: 'felino', occhi: 'felini', colOcchi: '#4c7a3a', capelli: 'nessuno', viso: 'tondo', sopracciglia: 'nessune' }, {
      muso: MUSI.felino, macchie: k => { const c = bustoScuro(k.pelle, .45); k.riga('M500 195 v62 M462 204 l10 52 M538 204 l-10 52', 15, c); k.specchio(() => k.riga('M322 430 l66 12 M326 486 l62 -4', 14, c)); } }),
    lupo: specie('Uomo lupo', { pelle: '#8a8490', orecchie: 'lupo', occhi: 'decisi', colOcchi: '#d8a02a', capelli: 'nessuno', sopraccigli: 40, zanne: 'piccole', spalle: 30 }, {
      muso: MUSI.lupo, collo: 100, dietro: k => k.pezzo('M340 420 L270 500 L330 510 L280 590 L350 585 L330 660 L420 610 L580 610 L670 660 L650 585 L720 590 L670 510 L730 500 L660 420Z', k.pelle, { tratto: 8 }),
      macchie: k => chiaro(k, 'M300 500 C380 520 420 440 500 400 C580 440 620 520 700 500 L700 720 L300 720Z') }),
    uccello: specie('Uomo uccello', { pelle: '#5a6a8a', orecchie: 'nessune', occhi: 'tondi', colOcchi: '#d8a02a', capelli: 'nessuno', sopraccigli: 30 }, {
      muso: MUSI.uccello, dietro: k => { for (const [x, y, a] of [[390, 230, -.9], [430, 190, -.45], [500, 175, 0], [570, 190, .45], [610, 230, .9]]) { k.g.save(); k.g.translate(x, y); k.g.rotate(a); k.pezzo('M-30 40 C-40 -30 -10 -80 0 -100 C10 -80 40 -30 30 40Z', bustoScuro(k.pelle, .15), { tratto: 7 }); k.g.restore(); } },
      macchie: k => { chiaro(k, 'M300 480 C400 520 440 400 500 380 C560 400 600 520 700 480 L700 720 L300 720Z'); } }),
    toro: specie('Uomo toro', { pelle: '#7a5340', corna: 'toro', orecchie: 'sporgenti', viso: 'largo', capelli: 'nessuno', anelloNaso: true, spalle: 60 }, {
      muso: MUSI.toro, collo: 118 })
  });

  // ===== vestiti ===== (le spalle si allargano o stringono con la corporatura)
  const TORSO = 'M385 718 C440 805 560 805 615 718 C760 742 850 830 885 1100 L115 1100 C150 830 240 742 385 718Z';
  const torso = (k, col, extra = {}) => k.pezzo(TORSO, col, { ombre: ['M640 790 C700 880 730 970 740 1100 L900 1100 L880 800Z'], ...extra });
  const scollo = (k, col) => k.pezzo('M385 718 C440 805 560 805 615 718 L646 728 C578 845 422 845 354 728Z', col, { tratto: 7 });
  const tracolla = k => k.pezzo('M350 735 L398 718 L760 1100 L670 1100Z', k.cuoio, { ombre: ['M374 727 L398 718 L760 1100 L715 1100Z'], tratto: 7 });
  const mantello = (k, col) => k.pezzo('M500 600 C300 590 190 700 90 1100 L910 1100 C810 700 700 590 500 600Z', col, { ombre: ['M250 700 C220 830 190 960 160 1100 L340 1100 C300 900 320 770 385 690Z', 'M750 700 C780 830 810 960 840 1100 L660 1100 C700 900 680 770 615 690Z'] });
  const spallacci = (k, col) => k.specchio(() => {
    k.pezzo('M310 900 C250 855 165 848 108 885 L98 950 C170 912 242 920 304 968Z', bustoScuro(col, .14), { tratto: 7 });
    k.pezzo('M350 745 C268 688 138 735 108 885 C170 852 250 862 310 908 C314 840 328 782 350 745Z', col, { ombre: ['M310 908 C250 862 170 852 108 885 C138 808 230 800 318 838Z'], luci: ['M200 758 C230 745 270 750 295 768 L290 790 C260 772 225 768 180 785Z'] });
    k.cerchio(278, 778, 10, k.oro, 5); k.cerchio(214, 772, 10, k.oro, 5);
  });
  const fibbia = (k, x = 512, y = 858) => { k.cerchio(x, y, 30, k.oro, 7); k.cerchio(x - 8, y - 8, 8, bustoChiaro(k.oro, .6), 0); };
  const pelliccia = k => k.specchio(() => {
    k.pezzo('M392 712 C340 700 300 718 280 740 L250 724 L238 762 L196 756 L196 796 L150 806 L164 842 L118 870 L148 892 L112 946 L170 930 L176 970 L214 930 L238 962 L262 908 L298 928 L312 870 L352 884 L356 828 L400 832 L392 790 C420 770 420 735 392 712Z', '#8a735c', { ombre: ['M118 870 L176 970 L238 962 L298 928 L352 884 L400 832 L330 830 L250 890 L180 900Z'], luci: ['M250 750 C280 728 320 718 360 722 C330 740 300 748 270 776Z'], tratto: 8 });
    k.riga('M250 790 l-18 30 M300 770 l-14 34 M208 838 l-22 26 M340 780 l-8 28 M270 846 l-16 30', 5);
  });

  metti('vestito', {
    corazza: { n: 'Corazza', dietro: k => mantello(k, k.stoffa), disegna: k => { torso(k, bustoMescola(k.cuoio, '#3a3440', .5)); scollo(k, k.cuoio); tracolla(k); spallacci(k, k.ferro); fibbia(k); } },
    piastre: { n: 'Armatura completa', disegna: k => { torso(k, k.ferro, { luci: ['M300 800 C340 770 380 760 400 770 C350 800 310 860 290 940Z'] }); k.pezzo('M392 706 C445 775 555 775 608 706 L668 735 C600 870 400 870 332 735Z', bustoScuro(k.ferro, .12)); k.riga('M500 838 V1100', 8); spallacci(k, k.ferro); k.pezzo('M500 860 l34 40 l-34 70 l-34 -70Z', k.stoffa, { tratto: 7 }); } },
    maglia: { n: 'Cotta di maglia', disegna: k => { const c = bustoScuro(k.ferro, .05); torso(k, c); k.g.save(); k.g.clip(k.P(TORSO)); for (let y = 745; y < 1090; y += 17) for (let x = 130 + (y % 34 ? 12 : 0); x < 880; x += 24) k.riga(`M${x - 11} ${y} Q${x} ${y + 17} ${x + 11} ${y}`, 3.5, bustoScuro(c, .45)); k.g.restore(); scollo(k, k.cuoio); tracolla(k); } },
    cuoio: { n: 'Cuoio', disegna: k => { torso(k, k.cuoio); scollo(k, bustoScuro(k.cuoio, .3)); k.riga('M500 835 V1100', 7); for (const y of [870, 920, 970]) k.riga(`M470 ${y} l60 22 M530 ${y} l-60 22`, 7, k.oro); k.specchio(() => { k.pezzo('M345 745 C262 700 160 750 135 880 C200 850 260 860 315 900 C312 840 325 785 345 745Z', bustoChiaro(k.cuoio, .12)); for (const [x, y] of [[190, 830], [235, 790], [285, 775]]) k.cerchio(x, y, 9, k.ferro, 5); }); } },
    veste: { n: 'Veste da mago', dietro: k => k.pezzo('M300 760 C250 640 300 570 345 560 L420 720Z M700 760 C750 640 700 570 655 560 L580 720Z', bustoScuro(k.stoffa, .15)), disegna: k => { torso(k, k.stoffa, { ombre: ['M640 790 C700 880 730 970 740 1100 L900 1100 L880 800Z', 'M430 830 C420 900 400 1000 390 1100 L430 1100 C440 1000 455 900 470 840Z'] }); k.pezzo('M385 718 L500 880 L615 718 L662 732 L500 960 L338 732Z', k.oro, { ombre: ['M500 880 L615 718 L662 732 L500 960Z'], tratto: 7 }); k.cerchio(500, 945, 30, '#7c4fd0', 7); k.cerchio(491, 936, 8, '#e5d8ff', 0); } },
    tunica: { n: 'Tunica', disegna: k => { torso(k, k.stoffa); k.pezzo('M448 778 L500 920 L552 778 C535 788 465 788 448 778Z', k.pelle, { tratto: 7 }); for (const y of [812, 846, 880]) { const a = 52 * (920 - y) / 142; k.riga(`M${500 - a - 14} ${y} L${500 + a + 14} ${y + 16}`, 6, k.cuoio); k.riga(`M${500 + a + 14} ${y} L${500 - a - 14} ${y + 16}`, 6, k.cuoio); } scollo(k, bustoChiaro(k.stoffa, .2)); } },
    nobile: { n: 'Abito nobile', disegna: k => { torso(k, k.stoffa, { luci: ['M230 830 C260 790 300 775 330 778 C290 820 260 880 250 960Z'] }); k.pezzo('M352 705 C300 690 285 735 300 780 L385 760 C420 800 450 815 500 818 C550 815 580 800 615 760 L700 780 C715 735 700 690 648 705 C600 775 400 775 352 705Z', '#f4ede2', { ombre: ['M500 790 h220 v60 h-220Z'], tratto: 7 }); k.pezzo('M470 815 L500 800 L530 815 L540 960 L500 1000 L460 960Z', '#f4ede2', { tratto: 7 }); for (const y of [850, 900, 950]) k.cerchio(500, y, 11, k.oro, 5); k.specchio(() => k.riga('M390 800 C385 900 370 1000 365 1100', 11, k.oro)); } },
    chierico: { n: 'Paramenti sacri', disegna: k => { torso(k, k.ferro); spallacci(k, k.ferro); k.pezzo('M392 735 C445 800 555 800 608 735 L660 1100 L340 1100Z', '#f1ead8', { ombre: ['M560 760 L660 1100 L700 1100 L620 750Z'] }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.riga(`M${500 + 36 * Math.cos(a)} ${905 + 36 * Math.sin(a)} L${500 + 66 * Math.cos(a)} ${905 + 66 * Math.sin(a)}`, 12, k.oro); } k.cerchio(500, 905, 30, k.oro, 7); scollo(k, k.stoffa); } },
    druido: { n: 'Manto di foglie', disegna: k => { torso(k, '#6a5238'); const foglia = (x, y, a, c) => { k.g.save(); k.g.translate(x, y); k.g.rotate(a); k.pezzo('M0 -48 C30 -30 34 14 0 48 C-34 14 -30 -30 0 -48Z', c, { tratto: 6 }); k.riga('M0 -34 V36', 3.5); k.g.restore(); }; for (const [x, y, a] of [[200, 870, .9], [165, 950, .6], [255, 800, 1.1], [320, 760, 1.3], [385, 752, 2], [800, 870, -.9], [835, 950, -.6], [745, 800, -1.1], [680, 760, -1.3], [615, 752, -2], [250, 890, .2], [750, 890, -.2]]) foglia(x, y, a, x % 2 ? '#4c7a3a' : '#6a9a42'); k.riga('M420 800 Q500 880 580 800', 7, k.cuoio); k.pezzo('M488 850 L512 850 L500 905Z', k.avorio, { tratto: 6 }); } },
    barbaro: { n: 'Pelli da barbaro', disegna: k => { torso(k, k.pelle, { ombre: ['M640 790 C700 880 730 970 740 1100 L900 1100 L880 800Z', 'M360 880 Q430 920 492 880 L492 900 Q430 945 360 900Z', 'M640 880 Q570 920 508 880 L508 900 Q570 945 640 900Z'] }); k.pezzo('M250 760 L330 740 L760 1100 L560 1100Z', '#8a735c', { ombre: ['M290 750 L330 740 L760 1100 L660 1100Z'] }); pelliccia(k); for (const x of [430, 470, 530, 570]) k.pezzo(`M${x - 10} ${x < 500 ? 812 : 812} h20 l-10 34Z`, k.avorio, { tratto: 5 }); } },
    monaco: { n: 'Saio da monaco', disegna: k => { torso(k, k.stoffa); k.pezzo('M385 718 C420 760 440 780 470 790 L640 1100 L520 1100 L352 730Z', bustoChiaro(k.stoffa, .25), { tratto: 7 }); k.pezzo('M615 718 C590 760 560 790 520 812 L410 960 L385 920 L500 790 C550 775 580 745 615 718Z', bustoChiaro(k.stoffa, .25), { tratto: 7 }); k.pezzo('M190 990 C350 960 650 960 810 990 L820 1050 C650 1020 350 1020 180 1050Z', k.cuoio, { tratto: 7 }); } },
    ladro: { n: 'Abiti da ladro', disegna: k => { torso(k, '#3a3440'); tracolla(k); for (const [x, y] of [[470, 830], [550, 900], [630, 975]]) k.pezzo(`M${x - 10} ${y - 44} h20 l4 66 h-28Z`, k.ferro, { tratto: 6 }); k.pezzo('M330 700 C400 790 600 790 670 700 L700 745 C640 860 360 860 300 745Z', k.stoffa, { ombre: ['M520 720 h200 v150 h-200Z'] }); k.pezzo('M580 815 L690 800 L720 960 L650 930 L630 990Z', k.stoffa, { tratto: 7 }); } },
    popolano: { n: 'Grembiule', disegna: k => { torso(k, k.stoffa); scollo(k, '#f1ead8'); k.pezzo('M385 870 L615 870 L640 1100 L360 1100Z', '#b89a72', { ombre: ['M550 870 h120 v240 h-120Z'] }); k.specchio(() => k.riga('M400 875 L375 740', 22, '#8a6a4a')); } },
    marinaio: { n: 'Maglia a righe', disegna: k => { torso(k, '#f1ead8'); k.g.save(); k.g.clip(k.P(TORSO)); for (let y = 800; y < 1100; y += 62) k.riga(`M100 ${y} Q500 ${y + 34} 900 ${y}`, 28, k.stoffa); k.g.restore(); k.riga(TORSO, 9); scollo(k, k.stoffa); } },
    stracci: { n: 'Stracci', disegna: k => { torso(k, '#8a7a62'); k.pezzo('M440 775 L495 900 L520 850 L560 778Z', k.pelle, { tratto: 7 }); k.pezzo('M230 880 l80 -10 l8 76 l-84 8Z', k.stoffa, { tratto: 6 }); k.pezzo('M640 940 l70 16 l-18 70 l-66 -22Z', '#5f5a48', { tratto: 6 }); k.riga('M236 872 l4 18 M268 868 l2 18 M300 866 l0 18 M655 935 l-6 18 M690 945 l-6 18', 5); } },
    mantello: { n: 'Mantello', disegna: k => { torso(k, k.stoffa); k.riga('M500 800 V1100', 8); k.specchio(() => { k.pezzo('M390 715 C300 740 200 800 130 1100 L330 1100 C330 950 360 840 445 790Z', bustoChiaro(k.stoffa, .1), { ombre: ['M340 820 C300 900 290 1000 290 1100 L340 1100Z'] }); k.cerchio(408, 790, 24, k.oro, 7); }); k.riga('M430 796 Q500 850 570 796', 9, k.oro); } }
  });

  // ===== oggetti ===== (spuntano da dietro le spalle, o stanno davanti)
  const asta = (k, x1, y1, x2, y2, col = '#8a5a36') => { for (const [w, c] of [[40, ink], [24, col]]) k.riga(`M${x1} ${y1} L${x2} ${y2}`, w, c); };
  metti('oggetto', {
    nessuno: { n: 'Niente' },
    spada: { n: 'Spada', dietro: k => { asta(k, 330, 800, 205, 420, k.cuoio); k.pezzo('M132 446 L268 400 L276 428 L140 474Z', k.oro, { tratto: 7 }); k.cerchio(185, 358, 30, k.oro, 7); asta(k, 200, 420, 190, 385, k.cuoio); } },
    spade: { n: 'Due spade', dietro: k => k.specchio(() => { asta(k, 360, 800, 225, 450, k.cuoio); k.pezzo('M158 482 L286 424 L298 450 L170 508Z', k.oro, { tratto: 7 }); asta(k, 222, 446, 200, 390, k.cuoio); k.cerchio(195, 372, 26, k.oro, 7); }) },
    ascia: { n: 'Ascia', dietro: k => { asta(k, 700, 900, 815, 300); k.pezzo('M790 300 C850 260 930 290 935 380 C940 460 870 500 825 480 C850 430 830 390 778 372Z', k.ferro, { luci: ['M880 320 C910 340 920 390 912 420 C900 370 870 340 850 325Z'] }); k.pezzo('M792 298 C750 280 720 300 715 340 C740 330 760 345 778 372Z', k.ferro); } },
    martello: { n: 'Martello', dietro: k => { asta(k, 700, 900, 805, 340); k.g.save(); k.g.translate(812, 312); k.g.rotate(.19); k.pezzo('M-95 -55 h190 v110 h-190Z', k.ferro, { ombre: ['M20 -60 h90 v130 h-90Z'] }); k.pezzo('M-22 -60 h44 v120 h-44Z', k.oro, { tratto: 7 }); k.g.restore(); } },
    lancia: { n: 'Lancia', dietro: k => { asta(k, 140, 1000, 190, 250); k.pezzo('M194 115 C230 170 232 230 190 270 C150 228 156 168 194 115Z', k.ferro, { ombre: ['M192 100 h60 v200 h-60Z'] }); k.pezzo('M165 268 h52 v26 h-52Z', '#b23a3a', { tratto: 6 }); } },
    arco: { n: 'Arco e frecce', dietro: k => { for (const [w, c] of [[34, ink], [20, '#8a5a36']]) k.riga('M190 190 C40 400 60 700 230 900', w, c); k.riga('M190 190 L230 900', 4, '#e8e2d2'); k.pezzo('M660 800 L740 450 L830 475 L750 820Z', k.cuoio); for (const [x, y] of [[752, 390], [790, 370], [828, 400]]) { asta(k, x - 16, y + 80, x + 8, y, '#c9a26a'); k.pezzo(`M${x + 14} ${y - 46} L${x + 38} ${y + 2} L${x + 6} ${y + 14} L${x - 18} ${y - 6}Z`, '#c94a4a', { tratto: 6 }); } } },
    bastone: { n: 'Bastone magico', davanti: k => { asta(k, 170, 1100, 205, 370); for (const [w, c] of [[30, ink], [16, '#8a5a36']]) k.riga('M205 375 C130 350 130 250 205 235 C265 230 275 300 240 322', w, c); k.g.save(); k.g.shadowColor = k.o.colPittura; k.g.shadowBlur = 40; k.cerchio(208, 292, 40, bustoChiaro(k.o.colPittura, .3), 7); k.g.restore(); k.cerchio(194, 278, 11, '#fff', 0); } },
    falce: { n: 'Falce', dietro: k => { asta(k, 700, 950, 830, 260, '#4a3a44'); k.pezzo('M835 250 C720 130 560 140 470 230 C600 190 720 220 815 310Z', k.ferro, { luci: ['M790 225 C700 165 600 165 540 195 C630 180 720 190 790 225Z'] }); } },
    scudo: { n: 'Scudo', davanti: k => { k.pezzo('M660 800 C720 820 800 820 860 800 C865 920 830 990 760 1030 C690 990 655 920 660 800Z', k.stoffa, { ombre: ['M760 800 h120 v240 h-120Z'] }); k.riga('M660 800 C720 820 800 820 860 800 C865 920 830 990 760 1030 C690 990 655 920 660 800Z', 9); k.pezzo('M760 850 L790 900 L760 970 L730 900Z', k.oro, { tratto: 7 }); } },
    liuto: { n: 'Liuto', davanti: k => { asta(k, 690, 930, 840, 700); k.pezzo('M830 680 l40 -46 l30 24 l-36 48Z', k.cuoio, { tratto: 7 }); k.g.save(); k.g.translate(665, 955); k.g.rotate(.95); k.pezzo('M0 -100 C70 -90 92 40 0 90 C-92 40 -70 -90 0 -100Z', '#c98a4a', { ombre: ['M10 -110 h100 v220 h-100Z'] }); k.cerchio(0, -10, 26, '#3a1f26', 6); k.g.restore(); k.riga('M652 975 L850 690 M668 985 L862 700', 3.5, '#f4ede2'); } },
    libro: { n: 'Libro', davanti: k => { k.g.save(); k.g.translate(735, 930); k.g.rotate(-.18); k.pezzo('M-95 -110 h190 v230 h-190Z', k.tinta, { ombre: ['M-95 -110 h34 v230 h-34Z'] }); k.pezzo('M95 -102 h18 v214 h-18Z', '#f1ead8', { tratto: 6 }); k.cerchio(18, 0, 34, k.oro, 7); k.riga('M4 0 h28 M18 -14 v28', 6); k.g.restore(); } },
    corvo: { n: 'Corvo sulla spalla', davanti: k => { k.pezzo('M730 790 C700 740 710 680 755 660 C775 645 810 650 820 680 L868 695 L818 705 C830 740 840 770 900 850 C850 850 810 830 790 800 Z', '#2b2733', { luci: ['M735 720 C740 690 760 675 780 672 C760 695 752 720 752 750Z'] }); k.cerchio(788, 676, 9, '#f1d25a', 4); k.riga('M745 795 v26 M775 800 v24', 9, k.oro); } },
    civetta: { n: 'Civetta sulla spalla', davanti: k => { k.pezzo('M205 800 C160 750 170 660 195 620 L215 645 C235 630 265 630 285 645 L305 620 C330 660 340 750 295 800 C270 820 230 820 205 800Z', '#8a6a4a', { luci: ['M215 720 C225 700 275 700 285 720 C290 780 210 780 215 720Z'] }); k.specchio(s => s < 0 && [228, 272].forEach(x => { k.cerchio(x, 678, 21, '#f1d25a', 6); k.cerchio(x, 678, 9, ink, 0); })); k.pezzo('M242 694 h16 l-8 20Z', k.oro, { tratto: 5 }); k.riga('M228 812 v14 M272 812 v14', 9, k.oro); } }
  });

  // ===== sfondi =====
  const tinta = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, 1000, 1000); };
  const forma = (g, c, d) => { g.fillStyle = c; g.fill(new Path2D(d)); };
  const disco = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const sfondo = (n, fn) => ({ n, disegna: fn });
  metti('sfondo', {
    luna: sfondo('Sfumato', (g, c) => { tinta(g, bustoChiaro(c, .25)); disco(g, c, 620, 640, 520); }),
    tinta: sfondo('Tinta unita', tinta),
    raggi: sfondo('Raggi', (g, c) => { tinta(g, c); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, b = a + Math.PI / 16; forma(g, bustoChiaro(c, .2), `M500 460 L${500 + 900 * Math.cos(a)} ${460 + 900 * Math.sin(a)} L${500 + 900 * Math.cos(b)} ${460 + 900 * Math.sin(b)}Z`); } }),
    notte: sfondo('Notte stellata', (g, c) => { tinta(g, bustoScuro(c, .5)); disco(g, '#f4efd8', 770, 250, 80); disco(g, bustoScuro(c, .5), 805, 225, 70); for (const [x, y, r] of [[180, 220, 7], [260, 140, 4], [130, 420, 5], [390, 110, 6], [620, 130, 4], [880, 430, 6], [210, 610, 4], [850, 600, 4], [100, 300, 3], [690, 90, 3]]) disco(g, '#fff8df', x, y, r); }),
    bosco: sfondo('Bosco', (g, c) => { tinta(g, bustoChiaro(c, .25)); for (const [x, y, s, f] of [[100, 520, 1.1, .15], [270, 470, 1, .15], [720, 480, 1.05, .15], [890, 530, 1.1, .15], [180, 640, 1.2, .4], [830, 650, 1.2, .4]]) forma(g, bustoScuro(c, f), `M${x} ${y - 300 * s} L${x + 80 * s} ${y - 160 * s} L${x + 40 * s} ${y - 160 * s} L${x + 115 * s} ${y - 20 * s} L${x + 60 * s} ${y - 20 * s} L${x + 150 * s} ${y + 140 * s} L${x + 20} ${y + 140 * s} V1000 H${x - 20} V${y + 140 * s} L${x - 150 * s} ${y + 140 * s} L${x - 60 * s} ${y - 20 * s} L${x - 115 * s} ${y - 20 * s} L${x - 40 * s} ${y - 160 * s} L${x - 80 * s} ${y - 160 * s}Z`); }),
    monti: sfondo('Montagne', (g, c) => { tinta(g, bustoChiaro(c, .4)); disco(g, '#fff1c0', 250, 260, 70); forma(g, bustoChiaro(c, .1), 'M0 640 L220 320 L420 640 L640 300 L1000 660 V1000 H0Z'); forma(g, '#f4f1ea', 'M178 381 L220 320 L262 387 L235 375 L215 398 L198 372Z M588 372 L640 300 L700 362 L668 352 L645 378 L620 355Z'); forma(g, bustoScuro(c, .2), 'M0 760 Q250 620 500 750 T1000 720 V1000 H0Z'); }),
    pietre: sfondo('Muro di pietra', (g, c) => { tinta(g, bustoScuro(c, .45)); for (let r = 0, y = 0; y < 1000; y += 110, r++) for (let x = (r % 2) * -90; x < 1000; x += 180) { g.fillStyle = bustoMescola(c, '#777777', .15 + ((x + y) % 3) * .06); g.beginPath(); g.roundRect ? g.roundRect(x + 7, y + 7, 166, 96, 18) : g.rect(x + 7, y + 7, 166, 96); g.fill(); } }),
    fuoco: sfondo('Fiamme', (g, c) => { tinta(g, bustoScuro(c, .45)); const lingue = (h, col) => { let d = 'M0 1000'; for (let x = 0; x <= 1000; x += 125) d += ` L${x} ${h + (x % 250 ? 90 : 0)} Q${x + 100} ${h + 130} ${x + 62} ${h + 260}`; forma(g, col, d + ' V1000Z'); }; lingue(330, '#a5301f'); lingue(480, '#e0661f'); lingue(640, '#f2b134'); }),
    rombi: sfondo('Arazzo', (g, c) => { tinta(g, c); for (let y = 0; y <= 1000; y += 130) for (let x = (y % 260 ? 65 : 0); x <= 1000; x += 130) forma(g, bustoChiaro(c, .16), `M${x} ${y - 52} L${x + 36} ${y} L${x} ${y + 52} L${x - 36} ${y}Z`); }),
    magia: sfondo('Vortice magico', (g, c) => { tinta(g, bustoScuro(c, .35)); g.lineCap = 'round'; for (let i = 0; i < 7; i++) { g.strokeStyle = bustoChiaro(c, .1 + (i % 3) * .2); g.lineWidth = 26; g.beginPath(); g.arc(500, 460, 190 + i * 55, i * 1.3, i * 1.3 + 2.4); g.stroke(); } }),
    mare: sfondo('Mare', (g, c) => { tinta(g, bustoChiaro(c, .45)); for (let i = 0; i < 6; i++) { const y = 560 + i * 80; let d = `M-60 ${y}`; for (let x = -60; x < 1060; x += 160) d += ` q80 ${i % 2 ? 60 : -60} 160 0`; forma(g, bustoScuro(c, i * .08), d + ' V1000 H-60Z'); } })
  });

  // ===== cornici =====
  const anello = (g, c, largo = 70) => {
    const s = g.createLinearGradient(0, 0, 1000, 1000);
    s.addColorStop(0, bustoChiaro(c, .45)); s.addColorStop(.5, c); s.addColorStop(1, bustoScuro(c, .4));
    g.strokeStyle = s; g.lineWidth = largo; g.beginPath(); g.arc(500, 500, 497 - largo / 2, 0, 7); g.stroke();
    g.strokeStyle = ink; g.lineWidth = 9; for (const r of [494, 497 - largo]) { g.beginPath(); g.arc(500, 500, r, 0, 7); g.stroke(); }
  };
  const giro = (n, fn) => { for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n - Math.PI / 2; fn(500 + 462 * Math.cos(a), 500 + 462 * Math.sin(a), a, i); } };
  const punto = (g, x, y, r, c) => { disco(g, c, x, y, r); g.strokeStyle = ink; g.lineWidth = 6; g.stroke(); };
  const cornice = (n, fn) => ({ n, disegna: fn });
  metti('cornice', {
    liscia: cornice('Liscia', (g, c) => anello(g, c)),
    sottile: cornice('Sottile', (g, c) => anello(g, c, 36)),
    doppia: cornice('Doppia', (g, c) => { anello(g, c); g.strokeStyle = ink; g.lineWidth = 9; g.beginPath(); g.arc(500, 500, 462, 0, 7); g.stroke(); }),
    borchie: cornice('Borchie', (g, c) => { anello(g, c); giro(16, (x, y) => punto(g, x, y, 19, bustoChiaro(c, .35))); }),
    gemme: cornice('Gemme', (g, c) => { anello(g, c); giro(4, (x, y) => { punto(g, x, y, 42, bustoScuro(c, .2)); punto(g, x, y, 25, '#4aa7c9'); disco(g, '#e8f8ff', x - 8, y - 8, 7); }); }),
    rune: cornice('Rune', (g, c) => { anello(g, c); giro(14, (x, y, a, i) => { g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.strokeStyle = bustoScuro(c, .55); g.scale(1.45, 1.45); g.lineWidth = 6; g.stroke(new Path2D(['M-8 -18 V18 M-8 -18 L10 -4 L-8 8', 'M-12 18 L0 -18 L12 18 M-6 4 H8', 'M0 -18 V18 M-12 -8 L0 6 L12 -8', 'M-10 -18 L10 18 M10 -18 L-10 18'][i % 4])); g.restore(); }); }),
    corda: cornice('Corda', (g, c) => { anello(g, c); g.strokeStyle = bustoScuro(c, .5); g.lineWidth = 8; giro(44, (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.stroke(new Path2D('M-30 -16 Q4 -6 30 18')); g.restore(); }); }),
    spine: cornice('Spine', (g, c) => { giro(20, (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); forma(g, bustoScuro(c, .25), 'M10 -34 L38 8 L10 30Z'); g.restore(); }); anello(g, c, 52); giro(20, (x, y, a) => { g.save(); g.translate(500 + 452 * Math.cos(a), 500 + 452 * Math.sin(a)); g.rotate(a + .16); forma(g, bustoScuro(c, .4), 'M0 -18 L-50 4 L0 18Z'); g.restore(); }); }),
    foglie: cornice('Foglie', (g, c) => { anello(g, c, 46); giro(26, (x, y, a, i) => { g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2 + (i % 2 ? .45 : -.45)); const p = new Path2D('M-40 0 Q0 -26 40 0 Q0 26 -40 0Z'); g.fillStyle = i % 2 ? bustoChiaro(c, .2) : bustoScuro(c, .15); g.fill(p); g.strokeStyle = ink; g.lineWidth = 6; g.stroke(p); g.restore(); }); }),
    nessuna: cornice('Senza cornice', g => { g.strokeStyle = ink; g.lineWidth = 9; g.beginPath(); g.arc(500, 500, 462, 0, 7); g.stroke(); })
  });

  // ===== personaggi pronti ===== (nomi generici: sono solo punti di partenza)
  const pronto = (n, specieId, extra) => BUSTO_PRONTI.push({ n, r: { specie: specieId, ...BUSTO.specie[specieId].dati, ...extra } });
  pronto('Guerriera', 'umano', { capelli: 'treccia', vestito: 'corazza', oggetto: 'spada', cicatrice: 'guancia', occhi: 'decisi', sfondo: '#8a4638', motivo: 'monti' });
  pronto('Mago anziano', 'umano', { eta: 'anziano', barba: 'lunga', capelli: 'lunghi', colCapelli: '#d9d4dc', copricapo: 'mago', vestito: 'veste', colVestito: '#3d3366', colCopricapo: '#3d3366', oggetto: 'bastone', colPittura: '#4aa7c9', motivo: 'magia', sfondo: '#5a4a7a', sopracciglia: 'folte' });
  pronto('Ladro', 'halfling', { vestito: 'ladro', volto: 'bavaglio', copricapo: 'cappuccio', colCopricapo: '#3a3a42', colVestito: '#8a3030', occhi: 'stretti', motivo: 'pietre', sfondo: '#6a6f7a' });
  pronto('Ranger elfo', 'elfo', { capelli: 'lunghi', colCapelli: '#d9a04a', vestito: 'cuoio', oggetto: 'arco', motivo: 'bosco', sfondo: '#4a6a3a', colOcchi: '#4c7a3a' });
  pronto('Fabbro nano', 'nano', { barba: 'intrecciata', capelli: 'nessuno', vestito: 'popolano', oggetto: 'martello', colCapelli: '#b8612a', motivo: 'fuoco', sfondo: '#8a4638' });
  pronto('Sacerdotessa', 'umano', { pelle: '#8a5a41', capelli: 'chignon', colCapelli: '#2a2226', vestito: 'chierico', copricapo: 'diadema', occhi: 'ciglia', motivo: 'raggi', sfondo: '#a88a4a' });
  pronto('Cavaliere', 'umano', { vestito: 'piastre', copricapo: 'elmoChiuso', oggetto: 'spada', motivo: 'rombi', sfondo: '#2f4a7a', colVestito: '#8a3030', colOcchi: '#4aa7c9' });
  pronto('Barbaro', 'mezzorco', { vestito: 'barbaro', capelli: 'cresta', colCapelli: '#2a2226', pittura: 'guerra', oggetto: 'ascia', bocca: 'ringhio', motivo: 'monti', sfondo: '#6a6f7a' });
  pronto('Bardo', 'mezzelfo', { capelli: 'ondulati', copricapo: 'tesa', vestito: 'nobile', oggetto: 'liuto', bocca: 'sorriso', colVestito: '#6a2f55', colCopricapo: '#6a2f55', sfondo: '#2f6a6a' });
  pronto('Druida', 'umano', { capelli: 'ricci', vestito: 'druido', copricapo: 'fiori', oggetto: 'civetta', pittura: 'lentiggini', motivo: 'bosco', sfondo: '#4a6a3a', bordo: 'foglie', cornice: '#3f9b62' });
  pronto('Strega', 'umano', { capelli: 'lunghi', colCapelli: '#2a2226', copricapo: 'mago', colCopricapo: '#3a3a42', vestito: 'veste', colVestito: '#3a3a42', oggetto: 'corvo', naso: 'aquilino', bocca: 'sorrisetto', motivo: 'notte', sfondo: '#5a4a7a' });
  pronto('Re', 'umano', { eta: 'anziano', barba: 'piena', colCapelli: '#8f8f96', copricapo: 'corona', vestito: 'nobile', colVestito: '#8a3030', collana: true, motivo: 'rombi', sfondo: '#8a4638', bordo: 'gemme' });
  pronto('Bandito goblin', 'goblin', { vestito: 'stracci', oggetto: 'spade', copricapo: 'bandana', colCopricapo: '#8a3030', cornice: '#b23a3a', motivo: 'pietre', sfondo: '#4a6a3a' });
  pronto('Necromante', 'scheletro', { copricapo: 'cappuccio', colCopricapo: '#3d3366', vestito: 'veste', colVestito: '#3a3a42', oggetto: 'falce', motivo: 'magia', sfondo: '#2f6a6a', cornice: '#2b2f3a', bordo: 'spine' });
  pronto('Pirata', 'umano', { barba: 'corta', volto: 'benda', copricapo: 'tricorno', colCopricapo: '#3a3a42', vestito: 'marinaio', colVestito: '#8a3030', orecchino: true, bocca: 'sorrisetto', motivo: 'mare', sfondo: '#4a5a82' });
  pronto('Orco da guerra', 'orco', { vestito: 'maglia', copricapo: 'elmoCorna', oggetto: 'ascia', capelli: 'nessuno', cornice: '#b23a3a', motivo: 'fuoco', sfondo: '#8a4638', bordo: 'borchie' });
}
