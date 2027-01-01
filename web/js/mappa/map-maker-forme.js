// ---------- Map maker: casa su misura, colori, strati, composizioni e pennelli d'ambiente ----------
// Tutto quello che moltiplica gli oggetti senza immagini nuove. Qui solo disegno ed elenchi: lo stato è di map-maker.js.
(function () {
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const leggi = c => c.getContext('2d', { willReadFrequently: true });
  const pronta = im => !!im && (im.width > 0) && im.complete !== false && (im.naturalWidth === undefined || im.naturalWidth > 0);

  // ---- colori: si ridipinge solo la parte di una certa tinta (stoffa, legno, tegole); contorni e metallo restano ----
  const COLORI = {
    stoffa: [['blu', 'Blu', [62, 92, 150]], ['verde', 'Verde', [78, 120, 66]], ['viola', 'Viola', [112, 74, 138]], ['giallo', 'Giallo', [196, 150, 52]], ['rosso', 'Rosso', [160, 52, 44]]],
    legno: [['scuro', 'Legno scuro', [96, 62, 40]], ['chiaro', 'Legno chiaro', [206, 166, 112]], ['grigio', 'Legno grigio', [128, 122, 116]]],
    tetto: [['blu', 'Blu', [62, 92, 150]], ['verde', 'Verde', [78, 120, 66]], ['bruno', 'Bruno', [120, 92, 70]]]
  };
  // quali oggetti si possono ridipingere: [gruppo, tinta da, tinta a] (gradi; «da» maggiore di «a» passa per lo zero)
  const COLORABILI = {
    'oggetto:tappeto': ['stoffa', 340, 18], 'oggetto:bancarella': ['stoffa', 340, 18], 'accampamento:tenda-verde': ['stoffa', 55, 170],
    'arredo:sedia': ['stoffa', 340, 14], 'interno:poltrona': ['stoffa', 340, 14], 'interno:divano': ['stoffa', 340, 14],
    'arredo:tavolo': ['legno', 10, 50], 'arredo:tavolo-rotondo': ['legno', 10, 50], 'arredo:panca': ['legno', 10, 50], 'arredo:armadio': ['legno', 10, 50],
    'oggetto:cassa': ['legno', 10, 50], 'oggetto:botte': ['legno', 10, 50], 'oggetto:carro': ['legno', 10, 50], 'struttura:staccionata': ['legno', 10, 50],
    'edificio:casa-tegole': ['tetto', 340, 24], 'edificio:casa-a-L': ['tetto', 340, 24], 'edificio:fienile': ['tetto', 340, 24]
  };
  const STRATI = [['neve', 'Neve'], ['muschio', 'Muschio'], ['bruciato', 'Bruciato']];
  const coloriDi = id => { const r = COLORABILI[id]; return r ? COLORI[r[0]] : []; };

  function ridipingi(d, id, tinta) {
    const r = COLORABILI[id], voce = r && COLORI[r[0]].find(c => c[0] === tinta); if (!voce) return;
    const [, da, a] = r, col = voce[2], n = d.length, lum = i => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    const scelti = [], conta = new Array(256).fill(0);
    for (let i = 0; i < n; i += 4) {
      if (d[i + 3] < 8) continue;
      const R = d[i], G = d[i + 1], B = d[i + 2], max = Math.max(R, G, B), min = Math.min(R, G, B), c = max - min;
      if (!c || max < 46 || c / max < 0.22) continue;
      let h = max === R ? ((G - B) / c) % 6 : max === G ? (B - R) / c + 2 : (R - G) / c + 4; h = (h * 60 + 360) % 360;
      if (da <= a ? h < da || h > a : h < da && h > a) continue;
      scelti.push(i); conta[Math.round(lum(i))]++;
    }
    let meta = 0, rif = 100; for (let v = 0; v < 256; v++) { meta += conta[v]; if (meta >= scelti.length / 2) { rif = Math.max(1, v); break; } }
    for (const i of scelti) {
      const k = lum(i) / rif;
      for (let j = 0; j < 3; j++) d[i + j] = k <= 1 ? col[j] * k : col[j] + (255 - col[j]) * Math.min(1, k - 1) * 0.6;
    }
  }

  // ---- strati: neve, muschio, bruciature sopra qualsiasi immagine, dentro la sua sagoma ----
  const hash = (x, y, s) => { let h = Math.imul(x * 374761393 + y * 668265263 + s * 982451653, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 8) & 1023) / 1023; };
  const rumore = (x, y, passo, s) => {
    const gx = x / passo, gy = y / passo, x0 = Math.floor(gx), y0 = Math.floor(gy), sfuma = t => t * t * (3 - 2 * t), fx = sfuma(gx - x0), fy = sfuma(gy - y0);
    const a = hash(x0, y0, s) + (hash(x0 + 1, y0, s) - hash(x0, y0, s)) * fx, b = hash(x0, y0 + 1, s) + (hash(x0 + 1, y0 + 1, s) - hash(x0, y0 + 1, s)) * fx;
    return a + (b - a) * fy;
  };
  const stretto = v => Math.max(0, Math.min(1, v));
  function copri(d, w, h, strato, seme) {
    const lato = Math.max(w, h), grande = lato / 9, fine = lato / 34;
    let luce = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 220) { luce += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++; }
    luce = n ? luce / n : 120;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (d[i + 3] < 8) continue;
      const L = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2], q = rumore(x, y, grande, seme) * 0.68 + rumore(x, y, fine, seme + 1) * 0.32;
      const inchiostro = stretto((L - 24) / 45);              // i contorni scuri restano scuri
      if (strato === 'neve') {
        const m = (0.4 + 0.5 * stretto((q - 0.32) * 2.6)) * inchiostro, k = Math.max(0.62, Math.min(1.04, 0.62 + 0.42 * L / luce));
        d[i] += (236 * k - d[i]) * m; d[i + 1] += (242 * k - d[i + 1]) * m; d[i + 2] += (251 * k - d[i + 2]) * m;
      } else if (strato === 'muschio') {
        const m = stretto((q - 0.52) * 6) * inchiostro * 0.9, k = (0.65 + 0.6 * rumore(x, y, lato / 70, seme + 3)) * Math.max(0.6, Math.min(1.25, L / 110));
        d[i] += (92 * k - d[i]) * m; d[i + 1] += (122 * k - d[i + 1]) * m; d[i + 2] += (48 * k - d[i + 2]) * m;
      } else {
        const m = stretto((q - 0.45) * 5), brace = q > 0.44 && q < 0.52 && rumore(x, y, lato / 90, seme + 4) > 0.8;
        for (let j = 0; j < 3; j++) { d[i + j] *= 0.74; d[i + j] += (d[i + j] * 0.2 + 8 - d[i + j]) * m; }
        if (brace) { d[i] = 232; d[i + 1] = 108; d[i + 2] = 30; }
      }
    }
  }

  // l'immagine vestita (colore e strato), preparata una volta sola per combinazione
  const fatte = new Map();
  const tieni = (k, c) => { if (fatte.size > 80) fatte.delete(fatte.keys().next().value); fatte.set(k, c); return c; };
  function veste(im, id, o) {
    const tinta = o && o.tinta, strato = o && o.strato;
    if (!(tinta || strato) || !pronta(im)) return im;
    const seme = strato ? Math.abs(Math.floor((o.x || 0) * 7 + (o.y || 0) * 13)) % 3 + 1 : 0;
    const k = [im.src || id, tinta || '', strato || '', seme].join('|');
    if (fatte.has(k)) return fatte.get(k);
    const c = tela(im.naturalWidth || im.width, im.naturalHeight || im.height), g = leggi(c);
    g.drawImage(im, 0, 0);
    try {
      const dati = g.getImageData(0, 0, c.width, c.height);
      if (tinta) ridipingi(dati.data, id, tinta);
      if (strato) copri(dati.data, c.width, c.height, strato, seme * 17);
      g.putImageData(dati, 0, 0);
    } catch { return im; }
    return tieni(k, c);
  }

  // ---- casa su misura: la pianta è un poligono ad angoli retti, il tetto si ricava da solo ----
  // Ogni punto del tetto sta sulla falda del lato più vicino (distanza «a quadrati»): colmi e compluvi nascono dove
  // cambia il lato. I lati corti (testate di un'ala) restano a timpano, come nei tetti disegnati.
  const TETTI = [['ardesia', 'Ardesia', 'edificio:tetto-ardesia-medio', [0.04, 0.07, 0.46, 0.38]],
    ['tegole', 'Tegole', 'edificio:casa-tegole', [0.05, 0.09, 0.47, 0.32]],
    ['cotto', 'Cotto', 'edificio:tetto-ardesia-a-L-rame', [0.34, 0.04, 0.29, 0.2]],
    ['legno', 'Legno', 'edificio:tetto-in-legno', [0.04, 0.07, 0.48, 0.39]],
    ['paglia', 'Paglia', 'edificio:casa-paglia', [0.08, 0.13, 0.44, 0.28]]];
  const TINTE_PIATTE = { ardesia: [92, 101, 118], tegole: [176, 78, 56], cotto: [160, 92, 66], legno: [150, 108, 70], paglia: [196, 164, 96] };
  const CAMINO = ['edificio:tetto-ardesia-medio', [0.727, 0.143, 0.122, 0.186]];
  const convesso = (pts, i, area) => { const n = pts.length, a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n]; return ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) * area > 0; };
  const areaDi = pts => pts.reduce((s, [x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; return s + x * b - a * y; }, 0);
  const dentro = (pts, x, y) => { let si = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [c, d] = pts[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) si = !si; } return si; };
  // due lati non vicini che si toccano: la pianta non va bene
  function semplice(pts) {
    const n = pts.length; if (n < 4) return false;
    const tocca = (a, b, c, d) => Math.max(a[0], b[0]) >= Math.min(c[0], d[0]) && Math.max(c[0], d[0]) >= Math.min(a[0], b[0]) && Math.max(a[1], b[1]) >= Math.min(c[1], d[1]) && Math.max(c[1], d[1]) >= Math.min(a[1], b[1]);
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if ((a[0] !== b[0]) === (a[1] !== b[1])) return false;       // ogni lato è o orizzontale o verticale, e non nullo
      for (let j = i + 2; j < n; j++) if ((j + 1) % n !== i && tocca(a, b, pts[j], pts[(j + 1) % n])) return false;
    }
    return Math.abs(areaDi(pts)) > 0.5;
  }
  // chiude la spezzata disegnata: aggiunge l'angolo che manca e toglie i punti in mezzo a un lato dritto
  function chiudiPianta(pts) {
    const q = pts.map(p => [...p]), a = q[0], z = q[q.length - 1], y = q[q.length - 2];
    if (y && z[0] !== a[0] && z[1] !== a[1]) q.push(y[1] === z[1] ? [z[0], a[1]] : [a[0], z[1]]);
    let cambiato = true;
    while (cambiato && q.length > 3) {
      cambiato = false;
      for (let i = 0; i < q.length; i++) {
        const p = q[(i + q.length - 1) % q.length], c = q[i], d = q[(i + 1) % q.length];
        if ((p[0] === c[0] && c[0] === d[0]) || (p[1] === c[1] && c[1] === d[1]) || (c[0] === d[0] && c[1] === d[1])) { q.splice(i, 1); cambiato = true; break; }
      }
    }
    return semplice(q) ? q : null;
  }

  const campioni = new Map();
  function campione(tipo, immagineDi, z) {
    const t = TETTI.find(q => q[0] === tipo) || TETTI[0], im = immagineDi(t[2]);
    const k = t[0] + '|' + z + '|' + pronta(im); if (campioni.has(k)) return campioni.get(k);
    // il pezzo di tetto, alla scala che ha quando l'edificio è largo quattro caselle
    const lato = pronta(im) ? Math.max(8, Math.round(t[3][2] * z * 4.4)) : 16, alto = pronta(im) ? Math.max(8, Math.round(lato * (t[3][3] * (im.naturalHeight || im.height)) / (t[3][2] * (im.naturalWidth || im.width)))) : 16;
    const c = tela(lato, alto), g = leggi(c);
    if (pronta(im)) { const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height; g.drawImage(im, t[3][0] * W, t[3][1] * H, t[3][2] * W, t[3][3] * H, 0, 0, lato, alto); }
    else { g.fillStyle = 'rgb(' + TINTE_PIATTE[t[0]] + ')'; g.fillRect(0, 0, lato, alto); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, alto - 2, lato, 2); }
    const r = { d: g.getImageData(0, 0, lato, alto).data, w: lato, h: alto };
    campioni.set(k, r); return r;
  }

  // pts in caselle, con l'origine al centro della casa; cw×ch l'ingombro. Restituisce una tela cw*z × ch*z
  function tetto(o, immagineDi, zChiesto) {
    const z = Math.max(12, Math.min(64, Math.round(zChiesto / 8) * 8, Math.floor(1600 / Math.max(o.cw, o.ch))));
    const tipo = o.tetto || 'ardesia', t = TETTI.find(q => q[0] === tipo) || TETTI[0], cam = immagineDi(CAMINO[0]);
    const k = ['tetto', JSON.stringify(o.pts), tipo, o.camini || 0, z, pronta(immagineDi(t[2])), pronta(cam)].join('|');
    if (fatte.has(k)) return fatte.get(k);
    const W = Math.round(o.cw * z), H = Math.round(o.ch * z), pts = o.pts.map(([x, y]) => [(x + o.cw / 2) * z, (y + o.ch / 2) * z]), n = pts.length, area = areaDi(pts);
    const lati = pts.map((a, i) => { const b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L; return { a, b, L, tx, ty, nx: area > 0 ? ty : -ty, ny: area > 0 ? -tx : tx, oriz: a[1] === b[1] }; });
    // un rettangolo ha le due falde sui lati lunghi; una pianta più articolata ha il timpano in testa alle ali strette
    const timpano = n === 4 ? lati.map(l => l.oriz === H > W) : lati.map((l, i) => convesso(pts, i, area) && convesso(pts, (i + 1) % n, area) && l.L <= 3.2 * z);
    if (timpano.every(Boolean)) lati.forEach((l, i) => { if (l.L >= Math.max(...lati.map(q => q.L)) - 0.5) timpano[i] = false; });
    const falda = new Int16Array(W * H).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x + 0.5, py = y + 0.5; if (!dentro(pts, px, py)) continue;
      let meglio = 1e9, chi = -1;
      for (let i = 0; i < n; i++) {
        if (timpano[i]) continue;
        const l = lati[i], perp = l.oriz ? Math.abs(py - l.a[1]) : Math.abs(px - l.a[0]);
        const oltre = l.oriz ? Math.max(Math.min(l.a[0], l.b[0]) - px, px - Math.max(l.a[0], l.b[0]), 0) : Math.max(Math.min(l.a[1], l.b[1]) - py, py - Math.max(l.a[1], l.b[1]), 0);
        const d = Math.max(perp, oltre) - perp * 1e-3;
        if (d < meglio) { meglio = d; chi = i; }
      }
      falda[y * W + x] = chi;
    }
    // sulle diagonali di parità restano righe larghe un pixel, che diventerebbero colmi finti: vince la maggioranza attorno
    const liscia = falda.slice();
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x, v = falda[i]; if (v < 0 || (falda[i - 1] === v && falda[i + 1] === v)) continue;
      const voti = new Map(); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = falda[i + dy * W + dx]; if (q >= 0) voti.set(q, (voti.get(q) || 0) + 1); }
      let max = 0; for (const [q, m] of voti) if (m > max) { max = m; liscia[i] = q; }
    }
    const c = tela(W, H), g = leggi(c), dati = g.createImageData(W, H), d = dati.data, s = campione(tipo, immagineDi, z), bordo = tela(W, H), gb = leggi(bordo), orlo = gb.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, f = liscia[i]; if (f < 0) continue;
      const l = lati[f], u = x * l.tx + y * l.ty, v = -((x - l.a[0]) * l.nx + (y - l.a[1]) * l.ny);
      const sx = ((Math.round(u) % s.w) + s.w) % s.w, sy = ((Math.round(v) % s.h) + s.h) % s.h, j = (sy * s.w + sx) * 4, lum = 1 + 0.2 * (-l.nx * 0.6 - l.ny * 0.8);
      d[i * 4] = s.d[j] * lum; d[i * 4 + 1] = s.d[j + 1] * lum; d[i * 4 + 2] = s.d[j + 2] * lum; d[i * 4 + 3] = 255;
      if ((x + 1 < W && liscia[i + 1] >= 0 && liscia[i + 1] !== f) || (y + 1 < H && liscia[i + W] >= 0 && liscia[i + W] !== f)) orlo.data[i * 4 + 3] = 255;
    }
    g.putImageData(dati, 0, 0); gb.putImageData(orlo, 0, 0);
    let media = [0, 0, 0]; for (let j = 0; j < s.d.length; j += 4) for (let q = 0; q < 3; q++) media[q] += s.d[j + q];
    media = media.map(v => v / (s.d.length / 4));
    // colmi: un bordo scuro, la trave chiara e una riga in mezzo
    const traccia = new Path2D(); pts.forEach(([x, y], i) => traccia[i ? 'lineTo' : 'moveTo'](x, y)); traccia.closePath();
    g.save(); g.clip(traccia);
    for (const [largo, col] of [[0.13, 'rgb(38,30,28)'], [0.09, 'rgb(' + media.map(v => Math.min(255, Math.round(v * 1.14))) + ')'], [0.028, 'rgb(' + media.map(v => Math.round(v * 0.78)) + ')']]) {
      const t2 = tela(W, H), q = t2.getContext('2d'), r = largo * z / 2;
      for (let a = 0; a < 16; a++) q.drawImage(bordo, Math.cos(a * Math.PI / 8) * r, Math.sin(a * Math.PI / 8) * r);
      q.drawImage(bordo, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, W, H);
      g.drawImage(t2, 0, 0);
    }
    g.restore();
    g.strokeStyle = 'rgb(38,30,28)'; g.lineWidth = Math.max(2, z * 0.12); g.stroke(traccia);
    // i camini, vicino alle ali più lunghe
    if (o.camini && pronta(cam)) {
      const W0 = cam.naturalWidth || cam.width, H0 = cam.naturalHeight || cam.height, [fx, fy, fw, fh] = CAMINO[1], cw = z * 0.6, ch = cw * (fh * H0) / (fw * W0);
      const lunghi = lati.map((l, i) => i).filter(i => !timpano[i]).sort((a, b) => lati[b].L - lati[a].L);
      for (let m = 0; m < Math.min(o.camini, lunghi.length); m++) {
        const l = lati[lunghi[m]], lungo = l.L * (m % 2 ? 0.28 : 0.72), dentroDi = z * 0.75, x = l.a[0] + l.tx * lungo - l.nx * dentroDi, y = l.a[1] + l.ty * lungo - l.ny * dentroDi;
        if (!dentro(pts, x, y)) continue;
        g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(x - cw * 0.3, y - ch * 0.3, cw, ch);
        g.drawImage(cam, fx * W0, fy * H0, fw * W0, fh * H0, x - cw / 2, y - ch / 2, cw, ch);
      }
    }
    c.chiave = k;                                          // serve a «veste» per non confondere due tetti
    return tieni(k, c);
  }

  // ---- composizioni pronte: [oggetto, dx, dy, rotazione, scala, livello] in caselle dal centro ----
  const COMPOSIZIONI = [
    ['taverna', 'Tavolo da taverna', [['oggetto:tappeto', 0, 0, 0, 1.6, 0], ['arredo:tavolo-rotondo', 0, 0, 0, 1.15], ['arredo:sedia', 0, -1.3], ['arredo:sedia', 0, 1.3, 180], ['arredo:sedia', -1.3, 0, 270], ['arredo:sedia', 1.3, 0, 90], ['luce:candela', 0, 0, 0, 0.9, 2]]],
    ['camera', 'Camera per due', [['arredo:letto-singolo', -1.5, -0.7], ['arredo:letto-singolo', 1.5, -0.7], ['interno:comodino', -0.55, -1.35], ['oggetto:tappeto', 0, 0.2, 0, 0.75, 0], ['interno:cassapanca', -1.4, 1.4], ['arredo:libreria', 1.3, 1.6]]],
    ['campo', 'Accampamento', [['accampamento:tenda-verde', -1.3, -1.5, 325], ['accampamento:tenda-grigia', 1.3, -1.5, 35], ['oggetto:falo', 0, 0.1], ['accampamento:giaciglio', -1.6, 0.9, 290], ['accampamento:giaciglio', 1.6, 0.9, 70], ['oggetto:cassa', -0.2, 1.6, 10, 0.8], ['oggetto:botte', 0.6, 1.7, 0, 0.8]]],
    ['mercato', 'Angolo del mercato', [['oggetto:bancarella', -0.9, -0.9], ['oggetto:carro', 1.3, 0.2, 340], ['oggetto:casse-impilate', -1.4, 1], ['oggetto:botte', -0.3, 1.3], ['oggetto:botte', 0.25, 1.6], ['oggetto:cassa', 1.2, -1.6, 15, 0.9], ['oggetto:balle-di-fieno', 0.9, 1.9, 8, 0.65]]]
  ];

  // ---- pennelli d'ambiente: cosa si sparge dipingendo. «grandi» non si sovrappongono, «terra» sta sotto ----
  const AMBIENTI = [
    { id: 'bosco', nome: 'Bosco', passo: 1.15, grandi: [['albero:quercia', 3, 1.7], ['albero:pino', 3, 1.8], ['albero:betulla', 2, 1.6], ['albero:cespuglio', 2, 0.9], ['albero:cespuglio-bacche', 1, 0.9], ['pianta:ceppo', 0.4, 0.8], ['roccia:roccia-muschiosa', 0.5, 0.9]], terra: [['pianta:felce', 2, 0.8], ['pianta:funghi', 1, 0.5], ['pianta:rametti', 2, 0.7], ['pianta:erba-alta', 2, 0.7]] },
    { id: 'autunno', nome: 'Bosco d\'autunno', passo: 1.15, grandi: [['albero:albero-autunnale', 5, 1.7], ['albero:albero-spoglio', 2, 1.5], ['albero:pino', 1, 1.6], ['pianta:tronco-caduto', 0.5, 1.6], ['pianta:ceppo', 0.5, 0.8]], terra: [['pianta:rametti', 3, 0.8], ['pianta:ciuffo-d-erba-secca', 3, 0.7], ['pianta:funghi', 1, 0.5], ['pianta:radici', 0.5, 1.1]] },
    { id: 'prato', nome: 'Prato fiorito', passo: 1.5, grandi: [['albero:albero-fiorito', 1, 1.7], ['albero:cespuglio-fiorito', 2, 0.9], ['roccia:pietra-piatta', 1, 0.8]], terra: [['pianta:fiori-gialli', 3, 0.7], ['pianta:fiori-rossi', 3, 0.7], ['pianta:erba-alta', 4, 0.8], ['roccia:sassolini', 1, 0.6]] },
    { id: 'rocce', nome: 'Terreno roccioso', passo: 1.3, grandi: [['roccia:roccia-grigia', 3, 1.2], ['roccia:roccia-scura', 2, 1.1], ['roccia:roccia-marrone', 2, 1.1], ['roccia:masso', 1, 1.5], ['roccia:sassi', 3, 1.2], ['albero:cespuglio', 0.6, 0.8]], terra: [['roccia:sassolini', 4, 0.8], ['pianta:ciuffo-d-erba-secca', 2, 0.6]] },
    { id: 'palude', nome: 'Palude', passo: 1.4, grandi: [['albero:salice', 2, 1.9], ['albero:albero-spoglio', 2, 1.5], ['pianta:tronco-caduto', 1, 1.6], ['roccia:roccia-muschiosa', 1, 0.9]], terra: [['pianta:canne', 4, 0.8], ['pianta:ninfee', 2, 0.9], ['pianta:ninfea', 1, 0.7], ['pianta:radici', 1, 1]] },
    { id: 'rovine', nome: 'Rovine', passo: 1.4, grandi: [['oggetto:macerie', 3, 1.2], ['oggetto:colonna', 1, 0.9], ['roccia:roccia-muschiosa', 1, 1], ['albero:cespuglio', 1, 0.9], ['oggetto:lapide', 0.4, 0.8]], terra: [['roccia:sassolini', 3, 0.8], ['roccia:lastre', 2, 1], ['pianta:erba-alta', 2, 0.7], ['oggetto:ossa', 0.4, 0.7]] }
  ];

  window.LibreForme = { COLORI, COLORABILI, STRATI, coloriDi, veste, TETTI, tetto, semplice, chiudiPianta, dentro, COMPOSIZIONI, AMBIENTI };
})();
