// ---------- Map maker: generatori ----------
// Oggetti a caso in un'area, sentiero casuale (evita acqua e ostacoli, se serve fa un ponte) e villaggio con strade e case.
// Ogni generatore lavora su una COPIA del progetto e la mostra come anteprima: solo «Applica» la rende vera (annullabile).
// Le regole (densità, distanze, scala, angolazione…) stanno nel menu; il «seme» fa ripetere lo stesso risultato.
(function () {
  let rng = seed => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  let hash = (x, y, s) => { let h = Math.imul(x * 374761393 + y * 668265263 + s * 2246822519, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 8) & 65535) / 65535; };
  let rumore = (x, y, s) => { const k = 4, gx = x / k, gy = y / k, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  let clona = o => JSON.parse(JSON.stringify(o));
  let ACQ = (Q, v) => v === 6;                                                           // acqua: il colore Acqua o una texture «blocca» del catalogo
  let EDIFC = {};                                                                        // gli edifici (casa, taverna…), dal map maker
  let terA = (Q, x, y) => Q.ter[Math.floor(y) * Q.w + Math.floor(x)], scopri = () => { };       // con la griglia esagonale: anche ciò che è dipinto a esagoni

  // ---- un rettangolo (casa, campo) con rotazione: angoli e sovrapposizione ----
  function angoli(o, marg) {
    const w = (o.cw || 1) * (o.s || 1) / 2 + marg, h = (o.ch || 1) * (o.s || 1) / 2 + marg, a = (o.r || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => ({ x: o.x + x * c - y * s, y: o.y + x * s + y * c }));
  }
  function sovrapposti(a, b, marg) {
    const A = angoli(a, marg), B = angoli(b, 0);
    for (const poly of [A, B]) for (let i = 0; i < 4; i++) {
      const p = poly[i], q = poly[(i + 1) % 4], nx = q.y - p.y, ny = p.x - q.x;
      const proj = pts => { let mn = 1e9, mx = -1e9; for (const t of pts) { const v = t.x * nx + t.y * ny; if (v < mn) mn = v; if (v > mx) mx = v; } return [mn, mx]; };
      const [a0, a1] = proj(A), [b0, b1] = proj(B);
      if (a1 < b0 || b1 < a0) return false;
    }
    return true;
  }
  function dentro(o, x, y) {
    const a = -(o.r || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = x - o.x, dy = y - o.y, lx = dx * c - dy * s, ly = dx * s + dy * c;
    return Math.abs(lx) <= (o.cw || 1) * (o.s || 1) / 2 && Math.abs(ly) <= (o.ch || 1) * (o.s || 1) / 2;
  }

  // ---- il percorso più naturale tra due caselle (A*): sceglie le strade facili, evita acqua e ostacoli, e fa un ponte se conviene ----
  class Mucchio { constructor() { this.a = []; } push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a, t = a[0], u = a.pop(); if (a.length) { a[0] = u; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return t; } get n() { return this.a.length; } }
  // dentro una stanza: un muro (o una porta) entro 12 caselle in tutte e quattro le direzioni; dentro mura grandi si costruisce
  let chiuso = function (lim, x, y) {
    return lim.length >= 3 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => lim.some(m => { const ex = m.x2 - m.x1, ey = m.y2 - m.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return false; const t = ((m.x1 - x) * ey - (m.y1 - y) * ex) / den, u = ((m.x1 - x) * dy - (m.y1 - y) * dx) / den; return t > 0 && t <= 12 && u >= 0 && u <= 1; }));
  };
  // le caselle coperte da un fiume di «Tracciato»: valgono come acqua
  let caselleFiume = function (Q) {
    const out = new Set();
    for (const a of Q.vie || []) if (a.tipo !== 'strada') for (let y = Math.floor(a.y - a.r); y <= a.y + a.r; y++) for (let x = Math.floor(a.x - a.r); x <= a.x + a.r; x++) if (x >= 0 && y >= 0 && x < Q.w && y < Q.h && Math.hypot(x + 0.5 - a.x, y + 0.5 - a.y) <= a.r + 0.2) out.add(y * Q.w + x);
    return out;
  };
  // le caselle delle stanze già disegnate: zone chiuse da muri e porte, non più grandi di 400 caselle e che non
  // arrivano al bordo della mappa (le mura di una città sono più grandi, e dentro si costruisce)
  let stanzeDi = function (Q) {
    const w = Q.w, h = Q.h, est = new Uint8Array(w * h), sud = new Uint8Array(w * h), out = new Set(), visto = new Uint8Array(w * h),
      taglia = (m, ax, ay, bx, by) => { const ex = m.x2 - m.x1, ey = m.y2 - m.y1, dx = bx - ax, dy = by - ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return false; const t = ((m.x1 - ax) * ey - (m.y1 - ay) * ex) / den, u = ((m.x1 - ax) * dy - (m.y1 - ay) * dx) / den; return t >= 0 && t <= 1 && u >= -0.01 && u <= 1.01; };
    for (const m of [...Q.muri, ...Q.porte]) for (let y = Math.max(0, Math.floor(Math.min(m.y1, m.y2)) - 1); y <= Math.min(h - 1, Math.ceil(Math.max(m.y1, m.y2))); y++) for (let x = Math.max(0, Math.floor(Math.min(m.x1, m.x2)) - 1); x <= Math.min(w - 1, Math.ceil(Math.max(m.x1, m.x2))); x++) {
      if (taglia(m, x + 0.5, y + 0.5, x + 1.5, y + 0.5)) est[y * w + x] = 1;
      if (taglia(m, x + 0.5, y + 0.5, x + 0.5, y + 1.5)) sud[y * w + x] = 1;
    }
    for (let i0 = 0; i0 < w * h; i0++) {
      if (visto[i0]) continue;
      const zona = [i0]; visto[i0] = 1; let bordo = false;
      for (let n = 0; n < zona.length; n++) {
        const i = zona[n], x = i % w, y = (i / w) | 0, vai = j => { if (!visto[j]) { visto[j] = 1; zona.push(j); } };
        if (!x || !y || x === w - 1 || y === h - 1) bordo = true;
        if (x + 1 < w && !est[i]) vai(i + 1);
        if (x && !est[i - 1]) vai(i - 1);
        if (y + 1 < h && !sud[i]) vai(i + w);
        if (y && !sud[i - w]) vai(i - w);
      }
      if (!bordo && zona.length <= 400) for (const i of zona) out.add(i);
    }
    return out;
  };
  // dopo il villaggio: dentro le stanze tornano il terreno di prima, e niente luci o oggetti nuovi
  let fuoriDalleStanze = function (Q, genera) {
    const st = stanzeDi(Q), ter = Q.ter.slice(), luci = new Set(Q.luci), ogg = new Set(Q.ogg), dentroSt = o => st.has(Math.floor(o.y) * Q.w + Math.floor(o.x));
    genera();
    for (const i of st) Q.ter[i] = ter[i];
    Q.luci = Q.luci.filter(l => luci.has(l) || !dentroSt(l));
    Q.ogg = Q.ogg.filter(o => ogg.has(o) || !dentroSt(o));
  };
  function costi(Q, g, A, seme) {
    const w = Q.w, h = Q.h, c = new Float32Array(w * h);
    const fiume = caselleFiume(Q), lim = [...Q.muri, ...Q.porte];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let k = 1 + rumore(x, y, seme) * g.serp * 0.6;
      if (ACQ(Q, terA(Q, x + 0.5, y + 0.5)) || fiume.has(i)) k += g.ponte ? g.pena : 1e4;
      if (chiuso(lim, x + 0.5, y + 0.5)) k += 500;                              // le stanze già disegnate si aggirano
      if (x < A.x0 || x >= A.x1 || y < A.y0 || y >= A.y1) k += 1e5;
      c[i] = k;
    }
    for (const o of Q.ogg) {                                                      // alberi, rocce, case: meglio girarci intorno
      const cx = Math.floor(o.x), cy = Math.floor(o.y);
      if (cx >= 0 && cy >= 0 && cx < w && cy < h) c[cy * w + cx] += EDIFC[o.t] ? 60 : 9;
      if (EDIFC[o.t]) for (let y = Math.floor(o.y - (o.ch || 3)); y <= Math.ceil(o.y + (o.ch || 3)); y++) for (let x = Math.floor(o.x - (o.cw || 4)); x <= Math.ceil(o.x + (o.cw || 4)); x++) if (x >= 0 && y >= 0 && x < w && y < h && dentro(o, x + 0.5, y + 0.5)) c[y * w + x] += 60;
    }
    for (const m of [...Q.muri, ...Q.porte]) {                                    // un muro non si attraversa volentieri
      const n = Math.ceil(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * 2);
      for (let i = 0; i <= n; i++) { const x = Math.floor(m.x1 + (m.x2 - m.x1) * i / n), y = Math.floor(m.y1 + (m.y2 - m.y1) * i / n); if (x >= 0 && y >= 0 && x < w && y < h) c[y * w + x] += 25; }
    }
    return c;
  }
  function cammino(Q, c, a, b) {
    const w = Q.w, h = Q.h, N = w * h, g = new Float32Array(N).fill(1e12), da = new Int32Array(N).fill(-1);
    const ia = a.y * w + a.x, ib = b.y * w + b.x, m = new Mucchio(); g[ia] = 0; m.push(0, ia);
    const hh = i => Math.hypot((i % w) - b.x, ((i / w) | 0) - b.y);
    while (m.n) {
      const [, i] = m.pop(); if (i === ib) break;
      const x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx, t = g[i] + c[j] * (dx && dy ? 1.414 : 1);
        if (t < g[j]) { g[j] = t; da[j] = i; m.push(t + hh(j), j); }
      }
    }
    if (da[ib] < 0 && ia !== ib) return null;
    const out = []; for (let i = ib; i >= 0; i = da[i]) { out.push({ x: i % w, y: (i / w) | 0 }); if (i === ia) break; }
    return out.reverse();
  }
  let cella = (Q, p) => ({ x: Math.max(0, Math.min(Q.w - 1, Math.floor(p[0]))), y: Math.max(0, Math.min(Q.h - 1, Math.floor(p[1]))) });
  // dipinge una strada lungo i punti; restituisce le caselle del percorso con la direzione in ogni punto
  function strada(Q, punti, g, seme, A) {
    const costo = costi(Q, g, A, seme), tutto = [];
    for (let i = 0; i + 1 < punti.length; i++) { const p = cammino(Q, costo, cella(Q, punti[i]), cella(Q, punti[i + 1])); if (!p) return null; tutto.push(...(i ? p.slice(1) : p)); }
    const rr = g.largh / 2, k = Math.ceil(rr), fatte = new Set(), fiume = caselleFiume(Q), lim = [...Q.muri, ...Q.porte];
    for (const p of tutto) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
      const x = p.x + dx, y = p.y + dy; if (x < 0 || y < 0 || x >= Q.w || y >= Q.h || Math.hypot(dx, dy) > rr + 0.01) continue;
      const i = y * Q.w + x; if (fatte.has(i) || chiuso(lim, x + 0.5, y + 0.5)) continue; fatte.add(i);
      if (fiume.has(i)) continue;
      Q.ter[i] = ACQ(Q, terA(Q, x + 0.5, y + 0.5)) ? 4 : g.ter;                  // sull'acqua: ponte di legno
      scopri(Q, i);
    }
    Q.ogg = Q.ogg.filter(o => EDIFC[o.t] || !fatte.has(Math.floor(o.y) * Q.w + Math.floor(o.x)));
    // dove attraversa un fiume di «Tracciato»: un pezzo di strada disegnata, che porta con sé il ponte
    for (let i = 0; i < tutto.length; i++) {
      if (!fiume.has(tutto[i].y * Q.w + tutto[i].x)) continue;
      let j = i; while (j + 1 < tutto.length && fiume.has(tutto[j + 1].y * Q.w + tutto[j + 1].x)) j++;
      const pts = [tutto[Math.max(0, i - 1)], tutto[(i + j) >> 1], tutto[Math.min(tutto.length - 1, j + 1)]].map(p => [p.x + 0.5, p.y + 0.5]);
      const gia = (Q.tracciati || []).some(q => q.tipo === 'strada' && q.pts.some(([x, y]) => Math.hypot(x - pts[1][0], y - pts[1][1]) < 2));
      if (g.ponte && !gia) Q.tracciati = [...(Q.tracciati || []), { tipo: 'strada', finitura: 'dipinta', largo: g.largh, chiusa: false, pts }];
      i = j;
    }
    const dir = tutto.map((p, i) => { const a = tutto[Math.max(0, i - 3)], b = tutto[Math.min(tutto.length - 1, i + 3)]; return { x: p.x + 0.5, y: p.y + 0.5, ang: Math.atan2(b.y - a.y, b.x - a.x) }; });
    return { dir, fatte };
  }

  window.LibreMapMakerGen = function (api, radice) {
    const T = api.T, el = api.el; EDIFC = api.EDIF; if (api.eAcqua) ACQ = api.eAcqua; if (api.terA) { terA = api.terA; scopri = api.esaScopri; }
    const G = {
      aperto: false, tab: 'oggetti', seed: 7, area: null, sceglie: null, drag: null,
      ogg: { tipi: ['albero', 'cespuglio', 'roccia'], dens: 6, dist: 1.6, smin: 0.8, smax: 1.3, rot: true, acqua: true, muri: 0.8, esist: true },
      dun: { stanze: 8, smin: 4, smax: 9, corr: 1, stile: true, ter: 't:pietra-liscia', muri: true, porte: true, luci: true },
      sent: { punti: [], largh: 2, serp: 5, ter: 2, ponte: true, pena: 12 },
      vill: { ab: 40, ang: 15, dmin: 3, dmax: 6, spaz: 1.5, ter: 2, campi: true, piazza: true, alberi: true, taverna: true, chiesa: true, mercato: true, fontana: true, mulino: true, fattorie: true, orti: true, cimitero: true, falo: true, torri: true, mura: false, luci: true }
    };
    let Q = null, info = '', tm = 0;
    let area = P => { const a = G.area; return a ? { x0: Math.max(0, a.x0), y0: Math.max(0, a.y0), x1: Math.min(P.w, a.x1), y1: Math.min(P.h, a.y1) } : { x0: 0, y0: 0, x1: P.w, y1: P.h }; };

    // ---- 1. oggetti a caso ----
    function genOggetti(P, r) {
      const g = G.ogg, A = area(P), tipi = g.tipi.filter(Boolean).map(api.dipinto);
      if (!tipi.length) { info = T('Scegli almeno un oggetto.'); return; }
      const n = Math.round(g.dens * (A.x1 - A.x0) * (A.y1 - A.y0) / 100), nuovi = [];
      const lim = [...P.muri, ...P.porte], vie = api.vie(P), fiumi = vie.filter(a => a.tipo !== 'strada'), strade = vie.filter(a => a.tipo === 'strada');
      const stanze = G.area ? new Set() : stanzeDi(P);      // su tutta la mappa le stanze si saltano; in un'area scelta no
      for (let prove = n * 40; nuovi.length < n && prove > 0; prove--) {
        const x = A.x0 + r() * (A.x1 - A.x0), y = A.y0 + r() * (A.y1 - A.y0), cx = Math.floor(x), cy = Math.floor(y);
        if (g.acqua && (ACQ(P, terA(P, x, y)) || api.suVia(fiumi, x, y))) continue;
        if (stanze.has(cy * P.w + cx)) continue;
        if (api.suVia(strade, x, y)) continue;                                    // in mezzo alla strada mai
        if (lim.some(m => api.distSeg({ x, y }, m) < g.muri)) continue;
        if (nuovi.concat(g.esist ? P.ogg : []).some(o => Math.hypot(o.x - x, o.y - y) < g.dist + (EDIFC[o.t] ? Math.max(o.cw, o.ch) / 2 : 0))) continue;
        nuovi.push({ t: tipi[Math.floor(r() * tipi.length)], x: +x.toFixed(2), y: +y.toFixed(2), s: +(g.smin + r() * (g.smax - g.smin)).toFixed(2), r: g.rot ? Math.round(r() * 360) : 0 });
      }
      P.ogg.push(...nuovi); info = T('{n} oggetti', { n: nuovi.length }) + (nuovi.length < n ? ' ' + T('(non c\'era posto per tutti: abbassa la distanza o la densità)') : '');
    }
    // ---- 2. sentiero ----
    function genSentiero(P, r) {
      const g = { ...G.sent, ter: api.idTer(P, G.sent.ter) }, A = area(P);
      let pt = g.punti.slice();
      P.vie = api.vie(P);
      if (pt.length < 2) pt = [[A.x0 + 1, (A.y0 + A.y1) / 2], [A.x1 - 2, (A.y0 + A.y1) / 2]];
      const s = strada(P, pt, g, G.seed, A);
      delete P.vie;
      info = s ? T('Sentiero di {n} caselle', { n: s.dir.length }) + (s.fatte && [...s.fatte].some(i => P.ter[i] === 4) ? ' ' + T('con un ponte') : '') : T('Non trovo un passaggio: sposta i punti o togli un ostacolo.');
    }
    // un edificio disegnato diventa l'immagine k, dentro la sua impronta: niente tetti sulla strada
    function impronta(o, k) {
      o.s = +(Math.min(o.cw, (o.ch || o.cw) / (k.hw || 1)) / k.w).toFixed(2); o.t = k.id; o.ombra = true; delete o.cw; delete o.ch; delete o.col;
    }
    // un disegno con la versione dipinta prende l'immagine, alla stessa grandezza (senza catalogo resta il disegno)
    function vesti(o) {
      const id = api.dipinto(o.t), k = id !== o.t && api.catalogo.find(q => q.id === id);
      if (!k) return;
      if (o.cw) impronta(o, k); else if (k.cat === 'Interni di casa') o.t = id;     // gli interni hanno la loro misura nel catalogo
      else { o.s = +((o.s || 1) * api.OGG[o.t].w / k.w).toFixed(2); o.t = id; }
    }
    // ---- 3. villaggio ----
    // Strade, poi gli edifici speciali (in ordine di importanza), le case, gli orti, le fattorie, i campi, il cimitero e le mura.
    // Ogni elemento ha la sua regola di posizione e compare solo se ci sono abbastanza abitanti.
    // Se l'area è piccola per gli abitanti scelti, il villaggio si disegna su una copia più grande e poi si rimpicciolisce tutto:
    // case, alberi, strade, piazza, campi e mura restano in proporzione invece di restare tagliati.
    function genVillaggio(P, r) {
      const v = G.vill, A = area(P), lato = (v.dmin + v.dmax) / 2 + v.spaz / 2, serve = Math.max(1, Math.round(v.ab / 4)) * lato * lato * 2.5 + 900;
      const k = Math.max(0.25, Math.min(1, Math.sqrt((A.x1 - A.x0) * (A.y1 - A.y0) / serve)));
      if (k > 0.95) { P.vie = api.vie(P); villaggioIn(P, r, A, 1); delete P.vie; return; }
      const x0 = Math.floor(A.x0), y0 = Math.floor(A.y0), w = Math.ceil((A.x1 - x0) / k), h = Math.ceil((A.y1 - y0) / k);
      const linea = m => ({ ...m, x1: (m.x1 - x0) / k, y1: (m.y1 - y0) / k, x2: (m.x2 - x0) / k, y2: (m.y2 - y0) / k, orig: m });
      const torna = m => m.orig || { ...m, x1: +(x0 + m.x1 * k).toFixed(2), y1: +(y0 + m.y1 * k).toFixed(2), x2: +(x0 + m.x2 * k).toFixed(2), y2: +(y0 + m.y2 * k).toFixed(2) };
      const ter = new Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ter[y * w + x] = P.ter[Math.min(P.h - 1, Math.floor(y0 + (y + 0.5) * k)) * P.w + Math.min(P.w - 1, Math.floor(x0 + (x + 0.5) * k))];
      const luci = P.luci.map(l => ({ ...l, x: (l.x - x0) / k, y: (l.y - y0) / k, r: l.r / k, orig: l }));
      const V = { ...P, esa: undefined, luci, w, h, ter: ter.slice(), tex: { ...P.tex }, muri: P.muri.map(linea), porte: P.porte.map(linea), ogg: P.ogg.map(o => ({ ...o, x: (o.x - x0) / k, y: (o.y - y0) / k, s: (o.s || 1) / k, orig: o })) };
      V.vie = api.vie(P).map(a => ({ ...a, x: (a.x - x0) / k, y: (a.y - y0) / k, r: a.r / k }));
      V.tracciati = (P.tracciati || []).map(q => ({ ...q, pts: q.pts.map(([x, y]) => [(x - x0) / k, (y - y0) / k]), largo: q.largo / k, orig: q }));
      villaggioIn(V, r, { x0: 0, y0: 0, x1: (A.x1 - x0) / k, y1: (A.y1 - y0) / k }, k);
      for (let y = y0; y < A.y1; y++) for (let x = x0; x < A.x1; x++) {
        const i = Math.min(h - 1, Math.floor((y + 0.5 - y0) / k)) * w + Math.min(w - 1, Math.floor((x + 0.5 - x0) / k));
        if (V.ter[i] !== ter[i]) { P.ter[y * P.w + x] = V.ter[i]; scopri(P, y * P.w + x); }
      }
      P.luci = V.luci.map(l => l.orig || { ...l, x: +(x0 + l.x * k).toFixed(2), y: +(y0 + l.y * k).toFixed(2), r: Math.max(1, Math.round(l.r * k)) });
      if (V.tracciati.some(q => !q.orig)) P.tracciati = V.tracciati.map(q => q.orig || { ...q, largo: Math.max(0.5, q.largo * k), pts: q.pts.map(([x, y]) => [+(x0 + x * k).toFixed(2), +(y0 + y * k).toFixed(2)]) });
      P.tex = V.tex; P.muri = V.muri.map(torna); P.porte = V.porte.map(torna);
      P.ogg = V.ogg.map(o => o.orig || { ...o, x: +(x0 + o.x * k).toFixed(2), y: +(y0 + o.y * k).toFixed(2), s: +((o.s || 1) * k).toFixed(3) });
      info += ' ' + T('(rimpicciolito al {n}% per starci)', { n: Math.round(k * 100) });
    }
    function villaggioIn(P, r, A, k) {
      const v = G.vill, W = A.x1 - A.x0, H = A.y1 - A.y0, cx = (A.x0 + A.x1) / 2 + (r() - 0.5) * W * 0.16, cy = (A.y0 + A.y1) / 2 + (r() - 0.5) * H * 0.16;
      const Ai = v.mura ? { x0: A.x0 + 2, y0: A.y0 + 2, x1: A.x1 - 2, y1: A.y1 - 2 } : A;          // dove stanno gli edifici
      const sg = { largh: Math.max(2, Math.ceil(1.2 / k)), serp: G.sent.serp, ter: api.idTer(P, v.ter), ponte: true, pena: G.sent.pena }, bloccate = new Set(), rotta = [];
      const traccia = pt => { const s = strada(P, pt, sg, G.seed, A); if (!s) return false; rotta.push(...s.dir); for (const i of s.fatte) bloccate.add(i); return true; };
      const nx = x => Math.max(Ai.x0 + 1, Math.min(Ai.x1 - 2, x)), ny = y => Math.max(Ai.y0 + 1, Math.min(Ai.y1 - 2, y));
      // la via principale passa dal centro, da una parte all'altra (da ovest a est quando ci sono le mura, per le porte)
      const gl = cy + (r() - 0.5) * H * 0.6, gr = cy + (r() - 0.5) * H * 0.6, traVerso = !v.mura && r() < 0.5;
      const capi = traVerso ? [[cx + (r() - 0.5) * W * 0.6, A.y0 + 1], [cx + (r() - 0.5) * W * 0.6, A.y1 - 2]] : [[A.x0 + 1, gl], [A.x1 - 2, gr]];
      const svolta = ([x, y]) => [nx((x + cx) / 2 + (r() - 0.5) * W * 0.25), ny((y + cy) / 2 + (r() - 0.5) * H * 0.25)];
      if (!traccia([capi[0], svolta(capi[0]), [cx, cy], svolta(capi[1]), capi[1]])) { info = T('Non trovo un passaggio per le strade: allarga l\'area o togli ostacoli.'); return; }
      // poi vicoli a caso: partono da un punto qualsiasi di una strada già fatta, di traverso, lunghi più o meno
      for (let i = 0, n = Math.max(1, Math.round(Math.min(18, v.ab / 18) * (k < 1 ? Math.max(0.5, k) : 1))), prove = n * 3; i < n && prove > 0; prove--) {
        const da = rotta[Math.floor(r() * rotta.length)], an = da.ang + (r() < 0.5 ? -1 : 1) * (Math.PI / 2 + (r() - 0.5) * 1.4), l = 6 + (0.1 + r() * 0.3) * Math.min(W, H);
        const fine = [nx(da.x + Math.cos(an) * l), ny(da.y + Math.sin(an) * l)];
        if (Math.hypot(fine[0] - da.x, fine[1] - da.y) < 5) continue;
        if (traccia([[da.x, da.y], [nx((da.x + fine[0]) / 2 + (r() - 0.5) * l * 0.5), ny((da.y + fine[1]) / 2 + (r() - 0.5) * l * 0.5)], fine])) i++;
      }
      const prima = P.ogg.slice(), nuovi = [], ed = [], conta = {}, EDIF = api.EDIF;
      const ac = (t, n = 1) => { conta[t] = (conta[t] || 0) + n; };
      const acqua = (x, y) => ACQ(P, P.ter[Math.floor(y) * P.w + Math.floor(x)]);
      const dentroA = (t, B) => t.x >= B.x0 && t.y >= B.y0 && t.x < B.x1 && t.y < B.y1;
      // quello che c'era già (stanze, muri, porte, edifici messi a mano) non si copre
      const lim = [...P.muri, ...P.porte], fissi = P.ogg.filter(o => EDIFC[o.t]).map(o => ({ ...o, cw: o.cw || EDIFC[o.t].cw, ch: o.ch || EDIFC[o.t].ch }));
      const tagliaMuro = (o, m) => { const n = Math.max(2, Math.ceil(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * 3)), g = { ...o, cw: (o.cw || 1) + 0.8, ch: (o.ch || 1) + 0.8 }; for (let i = 0; i <= n; i++) if (dentro(g, m.x1 + (m.x2 - m.x1) * i / n, m.y1 + (m.y2 - m.y1) * i / n)) return true; return false; };
      const vie = P.vie || [], inStanza = (x, y) => chiuso(lim, x, y);
      const sullaVia = o => vie.some(a => dentro({ ...o, cw: (o.cw || 1) + 2 * a.r / (o.s || 1), ch: (o.ch || 1) + 2 * a.r / (o.s || 1) }, a.x, a.y));
      const libero = (o, anche) => {
        for (const t of angoli(o, 0.3).concat([{ x: o.x, y: o.y }])) { if (!dentroA(t, Ai) || acqua(t.x, t.y) || (!anche && bloccate.has(Math.floor(t.y) * P.w + Math.floor(t.x)))) return false; }
        return !fissi.some(c => sovrapposti(c, o, 0.3)) && !lim.some(m => tagliaMuro(o, m)) && !inStanza(o.x, o.y) && !sullaVia(o);
      };
      const prova = (mk, ok, n = 60, marg = 0.5) => { for (let i = 0; i < n; i++) { const o = mk(); if (o && ok(o) && !ed.some(c => sovrapposti(c, o, marg))) { ed.push(o); nuovi.push(o); return o; } } return null; };
      const piazza = v.piazza && v.ab >= 50, raggioP = 2 + Math.min(3, v.ab / 80), raggio = Math.max(raggioP + 4, Math.min(W, H) * 0.28);
      const punto = (t, s, cw, x, y) => { const o = { t, x: +x.toFixed(2), y: +y.toFixed(2), s, r: Math.round(r() * 360) }; return [o, { t: 'x', x: o.x, y: o.y, cw, ch: cw, s: 1, r: 0 }]; };
      const mettiPunto = (t, s, cw, x, y, anche) => { const [o, rc] = punto(t, s, cw, x, y); if (!libero(rc, anche) || ed.some(c => sovrapposti(c, rc, 0.3))) return false; ed.push(rc); nuovi.push(o); return true; };
      const candidato = (cw, ch, t, filtro, gap = 0, jit = v.ang) => {
        const rc = rotta[Math.floor(r() * rotta.length)]; if (filtro && !filtro(rc)) return null;
        const lato = r() < 0.5 ? -1 : 1, dist = 1.6 + gap + r() * v.spaz + ch / 2;
        return { t, x: +(rc.x - Math.sin(rc.ang) * lato * dist).toFixed(2), y: +(rc.y + Math.cos(rc.ang) * lato * dist).toFixed(2), cw: +cw.toFixed(1), ch: +ch.toFixed(1), s: 1, r: Math.round(rc.ang * 180 / Math.PI + (r() - 0.5) * 2 * jit), col: api.TETTI[Math.floor(r() * api.TETTI.length)], rc };
      };
      const vicino = rc => Math.hypot(rc.x - cx, rc.y - cy) < raggio;
      const margine = () => { const x = Ai.x0 + 2 + r() * (Ai.x1 - Ai.x0 - 4), y = Ai.y0 + 2 + r() * (Ai.y1 - Ai.y0 - 4); return Math.hypot(x - cx, y - cy) < Math.min(W, H) * 0.3 ? null : { x, y }; };
      // piazza di pietra
      if (piazza) for (let y = Math.floor(cy - raggioP); y <= Math.ceil(cy + raggioP); y++) for (let x = Math.floor(cx - raggioP); x <= Math.ceil(cx + raggioP); x++) if (x >= 0 && y >= 0 && x < P.w && y < P.h && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= raggioP) { if (!ACQ(P, P.ter[y * P.w + x])) P.ter[y * P.w + x] = 3; bloccate.add(y * P.w + x); }
      // fontana (grandi villaggi) o pozzo al centro, e l'altro accanto
      if (piazza && v.fontana && v.ab >= 80) { ed.push({ t: 'fontana', x: cx, y: cy, cw: 3, ch: 3, s: 1, r: 0 }); nuovi.push({ t: 'fontana', x: +cx.toFixed(2), y: +cy.toFixed(2), cw: 3, ch: 3, s: 1, r: 0 }); ac('fontana'); }
      if (v.ab >= 15) { const px = piazza && v.fontana && v.ab >= 80 ? cx + raggioP * 0.75 : cx, py = piazza && v.fontana && v.ab >= 80 ? cy + raggioP * 0.75 : (piazza ? cy : cy - 2.5); for (let k = 0; k < 30; k++) { const an = k * 0.9, ra = k ? raggioP * 0.75 + k * 0.15 : 0; if (mettiPunto('pozzo', 0.9, 1.6, px + Math.cos(an) * ra, py + Math.sin(an) * ra, true)) { ac('pozzo'); break; } } }
      // mercato: bancarelle in cerchio attorno alla piazza
      if (v.mercato && v.ab >= 50) for (let i = 0, n = Math.min(8, Math.floor(v.ab / 15)), a0 = r() * 6.28; i < n; i++) {
        const an = a0 + i * 6.283 / n + (r() - 0.5) * 0.2, ra = (piazza ? raggioP : 3) + 1.2;
        if (prova(() => ({ t: 'bancarella', x: +(cx + Math.cos(an) * ra).toFixed(2), y: +(cy + Math.sin(an) * ra).toFixed(2), cw: +(2 + r() * 0.6).toFixed(1), ch: 1.5, s: 1, r: Math.round(an * 180 / Math.PI + 90), col: ['#b9473f', '#3f6fb9', '#4fa05a', '#c9a23a'][Math.floor(r() * 4)] }), o => libero(o, true), 1)) ac('bancarella');
      }
      if (v.taverna && v.ab >= 20 && prova(() => candidato(6 + r() * 2, 4 + r() * 1.5, 'taverna', vicino, 0, v.ang / 2), libero, 300)) ac('taverna');
      if (v.chiesa && v.ab >= 60 && prova(() => candidato(7 + r(), 5 + r(), 'chiesa', vicino, 0.5, v.ang / 2), libero, 300)) ac('chiesa');
      if (v.mulino && v.ab >= 40) {                                                                       // sulla riva se c'è acqua, altrimenti al margine
        const rive = []; for (let y = Math.ceil(Ai.y0) + 1; y < Ai.y1 - 1; y++) for (let x = Math.ceil(Ai.x0) + 1; x < Ai.x1 - 1; x++) if (!ACQ(P, terA(P, x + 0.5, y + 0.5))) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (ACQ(P, terA(P, x + dx + 0.5, y + dy + 0.5))) { rive.push([x + 0.5 - dx * 2.2, y + 0.5 - dy * 2.2]); break; }
        const m = prova(() => { const q = rive.length ? rive[Math.floor(r() * rive.length)] : margine(); return q && { t: 'mulino', x: +(q.x !== undefined ? q.x : q[0]).toFixed(2), y: +(q.y !== undefined ? q.y : q[1]).toFixed(2), cw: 5, ch: 5, s: 1, r: Math.round(r() * 40 - 20), col: '#8a7a5a' }; }, libero, 300); if (m) ac('mulino');
      }
      // case: lungo le strade, di misure e angoli diversi
      const nCase = Math.max(1, Math.round(v.ab / 4)), case_ = [];
      for (let prove = nCase * 80; case_.length < nCase && prove > 0; prove--) {
        const o = prova(() => candidato(v.dmin + r() * (v.dmax - v.dmin), Math.max(2, v.dmin * 0.8 + r() * (v.dmax - v.dmin) * 0.8), 'casa'), x => libero(x), 1, v.spaz * 0.4);
        if (o) case_.push(o);
      }
      // orti dietro alcune case, sul lato opposto alla strada
      if (v.orti && v.ab >= 20) for (let i = 0, n = Math.min(6, Math.floor(v.ab / 20)); i < n && case_.length; i++) {
        const h = case_[Math.floor(r() * case_.length)], rc = h.rc; if (!rc) continue;
        const dx = h.x - rc.x, dy = h.y - rc.y, l = Math.hypot(dx, dy) || 1, d = h.ch / 2 + 1.6;
        if (prova(() => ({ t: 'orto', x: +(h.x + dx / l * d).toFixed(2), y: +(h.y + dy / l * d).toFixed(2), cw: +(h.cw * 0.8).toFixed(1), ch: 2.5, s: 1, r: h.r }), o => libero(o), 1, 0.3)) ac('orto');
      }
      // fattorie: fienile, stalla accanto e recinto davanti, ai margini
      if (v.fattorie && v.ab >= 25) for (let i = 0, n = Math.min(3, 1 + Math.floor(v.ab / 60)); i < n; i++) {
        const f = prova(() => { const q = margine(); return q && { t: 'fienile', x: +q.x.toFixed(2), y: +q.y.toFixed(2), cw: 6, ch: 5, s: 1, r: Math.round(r() * 30 - 15) }; }, libero, 80);
        if (!f) continue; ac('fienile');
        const an = f.r * Math.PI / 180, ux = Math.cos(an), uy = Math.sin(an);
        if (prova(() => ({ t: 'stalla', x: +(f.x + ux * 6).toFixed(2), y: +(f.y + uy * 6).toFixed(2), cw: 6, ch: 4, s: 1, r: f.r }), o => libero(o), 1, 0.2)) ac('stalla');
        if (v.fattorie && prova(() => ({ t: 'recinto', x: +(f.x + ux * 3 - uy * 5.5).toFixed(2), y: +(f.y + uy * 3 + ux * 5.5).toFixed(2), cw: 12, ch: 5, s: 1, r: f.r }), o => libero(o), 1, 0.1)) ac('recinto');
      }
      // campi coltivati ai margini
      if (v.campi && v.ab >= 30) for (let i = 0, n = Math.min(5, Math.floor(v.ab / 30)); i < n; i++) {
        const o = prova(() => { const q = margine(); return q && { t: 'campo', x: q.x, y: q.y, cw: 5 + Math.round(r() * 3), ch: 3 + Math.round(r() * 2), s: 1, r: 0 }; }, libero, 60, 0.8);
        if (!o) continue; nuovi.pop(); ac('campo');
        for (let y = Math.floor(o.y - o.ch / 2); y < Math.ceil(o.y + o.ch / 2); y++) for (let x = Math.floor(o.x - o.cw / 2); x < Math.ceil(o.x + o.cw / 2); x++) if (x >= 0 && y >= 0 && x < P.w && y < P.h) P.ter[y * P.w + x] = 11;
      }
      if (v.cimitero && v.ab >= 60 && prova(() => { const q = margine(); return q && { t: 'cimitero', x: +q.x.toFixed(2), y: +q.y.toFixed(2), cw: 8, ch: 6, s: 1, r: 0 }; }, libero, 80)) ac('cimitero');
      // falò: in piazza o accanto al centro
      if (v.falo && v.ab >= 10) for (let i = 0, n = 1 + Math.floor(v.ab / 60); i < n; i++) for (let k = 0; k < 40; k++) { const an = r() * 6.28, ra = 1.5 + r() * (raggioP + 2); if (mettiPunto('falo', 1, 1.2, cx + Math.cos(an) * ra, cy + Math.sin(an) * ra, true)) { ac('falo'); break; } }
      // mura con porta e torri
      const muri = [];
      if (v.mura) {
        const xL = Math.round(A.x0) + 1, xR = Math.round(A.x1) - 1, yT = Math.round(A.y0) + 1, yB = Math.round(A.y1) - 1, gy1 = Math.floor(gl), gy2 = Math.floor(gr);
        const seg = (x1, y1, x2, y2) => { if (Math.hypot(x2 - x1, y2 - y1) > 0.4) muri.push({ x1, y1, x2, y2 }); };
        seg(xL, yT, xR, yT); seg(xL, yB, xR, yB);
        seg(xL, yT, xL, gy1 - 1); seg(xL, gy1 + 2, xL, yB); P.porte.push({ x1: xL, y1: gy1 - 1, x2: xL, y2: gy1 + 2 });
        seg(xR, yT, xR, gy2 - 1); seg(xR, gy2 + 2, xR, yB); P.porte.push({ x1: xR, y1: gy2 - 1, x2: xR, y2: gy2 + 2 });
        P.muri.push(...muri); ac('mura');
        if (v.torri) for (const [x, y, d] of [[xL, yT, 3], [xR, yT, 3], [xL, yB, 3], [xR, yB, 3], [xL, gy1 - 1.6, 2.2], [xL, gy1 + 2.6, 2.2], [xR, gy2 - 1.6, 2.2], [xR, gy2 + 2.6, 2.2]]) { ed.push({ t: 'torre', x, y, cw: d, ch: d, s: 1, r: 0 }); nuovi.push({ t: 'torre', x, y, cw: d, ch: d, s: 1, r: 0 }); ac('torre'); }
      } else if (v.torri && v.ab >= 80) for (let i = 0; i < 2; i++) if (prova(() => { const q = margine(); return q && { t: 'torre', x: +q.x.toFixed(2), y: +q.y.toFixed(2), cw: 3, ch: 3, s: 1, r: 0 }; }, libero, 60)) ac('torre');
      // quello che c'era già sotto agli edifici o sulle mura sparisce; poi alberi attorno
      const fuori = o => !ed.some(c => dentro({ ...c, cw: (c.cw || 1) + 0.6, ch: (c.ch || 1) + 0.6 }, o.x, o.y)) && !muri.some(m => api.distSeg(o, m) < 0.7);
      // luci: falò, porta di taverna e chiesa, qualche casa, pozzo o fontana e torri. Al tavolo diventano luci vere, coi muri che fanno ombra
      if (v.luci) {
        const PORTATA = { falo: 6, taverna: 5, chiesa: 4, casa: 3, fontana: 5, pozzo: 4, torre: 5 };
        for (const o of nuovi) {
          const portata = PORTATA[o.t]; if (!portata || (o.t === 'casa' && r() > 0.3)) continue;
          let { x, y } = o;
          if (o.rc) { const d = Math.hypot(o.rc.x - x, o.rc.y - y) || 1, q = o.ch / 2 + 0.5; x += (o.rc.x - o.x) / d * q; y += (o.rc.y - o.y) / d * q; }          // davanti alla porta, verso la strada
          P.luci.push({ x: +x.toFixed(2), y: +y.toFixed(2), r: portata, col: '#ffb45a' }); ac('luce');
        }
      }
      // edifici dipinti: i tetti del catalogo con la forma più simile alle case, l'immagine corrispondente agli altri (con ombra portata)
      {
        const im = id => api.catalogo.find(k => k.id === id && k.hw), tetti = ['piccolo', 'medio', 'lungo'].map(n => im('edificio:tetto-ardesia-' + n)).concat([im('edificio:tetto-due-camini'), im('edificio:tetto-in-legno')]).filter(Boolean);
        const fissi = { taverna: im('edificio:tetto-due-camini'), chiesa: im('edificio:chiesa-a-croce'), torre: im('edificio:torre-rotonda') };
        for (const o of nuovi) {
          let k = fissi[o.t];
          if (o.t === 'casa' && tetti.length) { const f = (o.ch || o.cw) / o.cw, ord = tetti.slice(0, 4).sort((a, b) => Math.abs(a.hw - f) - Math.abs(b.hw - f)); k = r() < 0.15 && tetti[4] ? tetti[4] : ord[Math.floor(r() * Math.min(2, ord.length))]; }
          if (!k) { vesti(o); continue; }
          impronta(o, k);
        }
      }
      P.ogg = prima.filter(fuori).concat(nuovi.map(o => { const { rc, ...q } = o; return q; }));
      if (v.alberi) for (let i = 0, n = Math.round(W * H / 80); i < n; i++) {
        const x = Ai.x0 + r() * (Ai.x1 - Ai.x0), y = Ai.y0 + r() * (Ai.y1 - Ai.y0), ix = Math.floor(y) * P.w + Math.floor(x);
        if (ACQ(P, terA(P, x, y)) || bloccate.has(ix) || P.ter[ix] === 11 || lim.some(m => api.distSeg({ x, y }, m) < 1) || inStanza(x, y) || api.suVia(vie, x, y, 0.5) || ed.some(c => dentro({ ...c, cw: (c.cw || 1) + 2, ch: (c.ch || 1) + 2 }, x, y)) || P.ogg.some(o => Math.hypot(o.x - x, o.y - y) < 1.8)) continue;
        const pianta = { t: r() < 0.7 ? 'albero' : 'cespuglio', x: +x.toFixed(2), y: +y.toFixed(2), s: +(0.8 + r() * 0.5).toFixed(2), r: Math.round(r() * 360) };
        vesti(pianta); P.ogg.push(pianta);
      }
      const NOMI = { taverna: ['taverna'], chiesa: ['chiesa'], fontana: ['fontana'], pozzo: ['pozzo'], mulino: ['mulino'], fienile: ['fienile', 'fienili'], stalla: ['stalla', 'stalle'], recinto: ['recinto', 'recinti'], orto: ['orto', 'orti'], campo: ['campo', 'campi'], cimitero: ['cimitero'], falo: ['falò', 'falò'], torre: ['torre', 'torri'], bancarella: ['bancarella', 'bancarelle'], mura: ['mura'], luce: ['luce', 'luci'] };
      const nome = (k, n) => { const v = NOMI[k] || [k]; return n > 1 ? n + ' ' + T(v[1] || v[0]) : T(v[0]); };
      info = (case_.length === 1 ? T('1 casa') : T('{n} case', { n: case_.length })) + (case_.length < nCase ? ' ' + T('(su {tot}: non c\'era più posto lungo le strade)', { tot: nCase }) : '') + Object.entries(conta).map(([k, n]) => ', ' + nome(k, n)).join('');
    }

    // ---- 4. dungeon: stanze rettangolari non sovrapposte, collegate da corridoi, con muri, porte e luci ----
    function genDungeon(P, r) {
      const g = G.dun, A = area(P), x0 = Math.ceil(A.x0) + 1, y0 = Math.ceil(A.y0) + 1, x1 = Math.floor(A.x1) - 1, y1 = Math.floor(A.y1) - 1;   // un bordo libero per i muri esterni
      const smax = Math.max(g.smin, g.smax), larg = Math.max(1, g.corr), stanze = [];
      if (x1 - x0 < g.smin || y1 - y0 < g.smin) { info = T('L\'area è troppo piccola per le stanze: allargala o riduci la loro dimensione.'); return; }
      for (let prove = g.stanze * 80; stanze.length < g.stanze && prove > 0; prove--) {
        const w = g.smin + Math.floor(r() * (smax - g.smin + 1)), h = g.smin + Math.floor(r() * (smax - g.smin + 1));
        if (w > x1 - x0 || h > y1 - y0) continue;
        const x = x0 + Math.floor(r() * (x1 - x0 - w + 1)), y = y0 + Math.floor(r() * (y1 - y0 - h + 1));
        if (stanze.some(s => x < s.x + s.w + 2 && x + w + 2 > s.x && y < s.y + s.h + 2 && y + h + 2 > s.y)) continue;         // almeno 2 caselle tra due stanze
        stanze.push({ x, y, w, h });
      }
      if (!stanze.length) { info = T('Non c\'è posto per nessuna stanza: allarga l\'area o riduci le stanze.'); return; }
      const W = P.w, H = P.h, tipo = new Int16Array(W * H).fill(-2);                       // -2 vuoto, -1 corridoio, 0.. numero della stanza
      for (let k = 0; k < stanze.length; k++) { const s = stanze[k]; for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) tipo[y * W + x] = k; }
      const centro = s => ({ x: Math.floor(s.x + s.w / 2), y: Math.floor(s.y + s.h / 2) });
      const scava = (x, y) => { for (let dy = 0; dy < larg; dy++) for (let dx = 0; dx < larg; dx++) { const xx = x + dx, yy = y + dy; if (xx >= x0 - 1 && yy >= y0 - 1 && xx < x1 + 1 && yy < y1 + 1 && tipo[yy * W + xx] === -2) tipo[yy * W + xx] = -1; } };
      const passaggi = [], rett = (x, y, x2, y2) => ({ tipo: 'stanza', chiusa: true, largo: 1, pts: [[x, y], [x2, y], [x2, y2], [x, y2]] });
      const corridoio = (a, b) => {
        let { x, y } = a; const orizz = r() < 0.5;
        const tratto = (tx, ty) => { if (x !== tx || y !== ty) passaggi.push(rett(Math.min(x, tx), Math.min(y, ty), Math.max(x, tx) + larg, Math.max(y, ty) + larg)); while (x !== tx || y !== ty) { scava(x, y); if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y); } };
        if (orizz) { tratto(b.x, y); tratto(b.x, b.y); } else { tratto(x, b.y); tratto(b.x, b.y); }
        scava(b.x, b.y);
      };
      // collegamento: ogni stanza alla più vicina già collegata (albero minimo), più qualche anello in più
      const dentro = [0], fuori = stanze.map((_, i) => i).slice(1), coppie = [];
      while (fuori.length) {
        let mig = null;
        for (const i of dentro) for (const j of fuori) { const d = Math.hypot(centro(stanze[i]).x - centro(stanze[j]).x, centro(stanze[i]).y - centro(stanze[j]).y); if (!mig || d < mig.d) mig = { i, j, d }; }
        coppie.push([mig.i, mig.j]); dentro.push(mig.j); fuori.splice(fuori.indexOf(mig.j), 1);
      }
      for (let k = 0; k < Math.floor(stanze.length / 4); k++) { const i = Math.floor(r() * stanze.length), j = Math.floor(r() * stanze.length); if (i !== j && !coppie.some(c => (c[0] === i && c[1] === j) || (c[0] === j && c[1] === i))) coppie.push([i, j]); }
      for (const [i, j] of coppie) corridoio(centro(stanze[i]), centro(stanze[j]));
      // terreno: l'area diventa vuota, tranne pavimento di stanze e corridoi
      const pav = api.idTer(P, g.ter);
      for (let y = Math.max(0, Math.floor(A.y0)); y < Math.min(H, Math.ceil(A.y1)); y++) for (let x = Math.max(0, Math.floor(A.x0)); x < Math.min(W, Math.ceil(A.x1)); x++) { P.ter[y * W + x] = tipo[y * W + x] === -2 || g.stile ? 0 : pav; scopri(P, y * W + x); }
      // muri e porte: i lati dove il pavimento confina con il vuoto sono muri; dove una stanza incontra un corridoio, una porta
      const orizzM = new Map(), vertM = new Map(), orizzP = new Map(), vertP = new Map();           // linea → caselle lungo la linea
      const aggiungi = (m, linea, pos) => { if (!m.has(linea)) m.set(linea, []); m.get(linea).push(pos); };
      const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -2 : tipo[y * W + x];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const a = at(x, y); if (a === -2) continue;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const b = at(x + dx, y + dy), porta = g.porte && b !== -2 && ((a >= 0 && b === -1) || (a === -1 && b >= 0));
          if (b !== -2 && !porta) continue;
          if (b === -2 && !g.muri) continue;
          if (porta && a === -1) continue;                                                         // la porta si registra una volta sola, dal lato della stanza
          if (dy === 0) { const lx = dx > 0 ? x + 1 : x; aggiungi(porta ? vertP : vertM, lx, y); } else { const ly = dy > 0 ? y + 1 : y; aggiungi(porta ? orizzP : orizzM, ly, x); }
        }
      }
      const unisci = (m, vert, dest) => { for (const [linea, v] of m) { v.sort((a, b) => a - b); let s = v[0], p = v[0]; const fine = e => dest.push(vert ? { x1: linea, y1: s, x2: linea, y2: e + 1 } : { x1: s, y1: linea, x2: e + 1, y2: linea }); for (let i = 1; i < v.length; i++) { if (v[i] === p + 1) { p = v[i]; continue; } if (v[i] !== p) { fine(p); s = v[i]; p = v[i]; } } fine(p); } };
      const muri = [], porte = []; unisci(orizzM, false, muri); unisci(vertM, true, muri); unisci(orizzP, false, porte); unisci(vertP, true, porte);
      // quello che c'era già nell'area (muri, porte, luci, oggetti) viene tolto: il dungeon prende il suo posto
      const inA = (x, y) => x >= A.x0 && x < A.x1 && y >= A.y0 && y < A.y1;
      P.muri = P.muri.filter(m => !(inA(m.x1, m.y1) && inA(m.x2, m.y2))).concat(muri); P.porte = P.porte.filter(m => !(inA(m.x1, m.y1) && inA(m.x2, m.y2))).concat(porte);
      const prima = P.ogg.length + P.luci.length; P.ogg = P.ogg.filter(o => !inA(o.x, o.y)); P.luci = P.luci.filter(l => !inA(l.x, l.y)); const tolti = prima - P.ogg.length - P.luci.length;
      // quello che era dipinto a pergamena nell'area lascia il posto alle stanze nuove
      P.pavimenti = (P.pavimenti || []).filter(q => !q.pts.every(([x, y]) => inA(x, y)));
      P.dungeon = !!g.stile;
      if (g.stile) {
        P.pavimenti.push(...stanze.map(s => rett(s.x, s.y, s.x + s.w, s.y + s.h)), ...passaggi);
        stanze.forEach((s, i) => {
          const cosa = (tipo, x, y, x2, y2) => P.pavimenti.push({ tipo, chiusa: true, largo: 1, pts: [[x, y], [x2, y], [x2, y2], [x, y2]] });
          if (!i && s.w >= 3 && s.h >= 3) cosa('gradini', s.x + 0.2, s.y + 0.2, s.x + 2.2, s.y + 1.4);                      // la scala d'ingresso
          else if (s.w >= 6 && s.h >= 6 && r() < 0.7) for (const x of [s.x + 1.5, s.x + s.w - 1.5]) for (const y of [s.y + 1.5, s.y + s.h - 1.5]) cosa('colonna', x - 0.28, y - 0.28, x + 0.28, y + 0.28);
        });
      }
      if (g.luci) for (const s of stanze) P.luci.push({ x: +(s.x + s.w / 2).toFixed(1), y: +(s.y + s.h / 2).toFixed(1), r: Math.max(4, Math.round(Math.max(s.w, s.h) * 0.8)), col: '#ffb347' });
      info = T('{n} stanze', { n: stanze.length }) + (stanze.length < g.stanze ? ' ' + T('(su {tot}: non c\'era più posto)', { tot: g.stanze }) : '') + ', ' + T('{n} corridoi', { n: coppie.length }) + (g.porte ? ', ' + T('{n} porte', { n: porte.length }) : '') + (tolti ? '. ' + (tolti === 1 ? T('Toglie un oggetto o una luce già presente nell\'area.') : T('Toglie {n} oggetti e luci già presenti nell\'area.', { n: tolti })) : '');
    }

    function rigenera() {
      clearTimeout(tm);
      tm = setTimeout(() => {
        if (!G.aperto) return;
        Q = clona(api.P); info = '';
        try { ({ oggetti: genOggetti, sentiero: genSentiero, villaggio: (P, r) => fuoriDalleStanze(P, () => genVillaggio(P, r)), dungeon: genDungeon })[G.tab](Q, rng(G.seed * 7919 + 13)); }
        catch (e) { info = e.message; }
        api.anteprima(Q); radice.querySelector('.mmGenInfo').textContent = info; api.ridisegna();
      }, 120);
    }

    // ---- interfaccia ----
    const CAMPI = {
      oggetti: [['dens', 'Densità (ogni 100 caselle)', 'range', 1, 40, 1], ['dist', 'Distanza minima', 'range', 0.5, 6, 0.1], ['smin', 'Dimensione minima', 'range', 0.3, 2, 0.1], ['smax', 'Dimensione massima', 'range', 0.3, 3, 0.1], ['muri', 'Distanza dai muri', 'range', 0, 3, 0.1], ['rot', 'Rotazione casuale', 'check'], ['acqua', 'Evita l\'acqua', 'check'], ['esist', 'Evita gli oggetti già messi', 'check']],
      dungeon: [['stanze', 'Numero di stanze', 'range', 2, 30, 1], ['smin', 'Stanza più piccola (caselle)', 'range', 3, 12, 1], ['smax', 'Stanza più grande (caselle)', 'range', 4, 20, 1], ['corr', 'Larghezza dei corridoi', 'range', 1, 3, 1], ['ter', 'Pavimento', 'terr'], ['muri', 'Disegna i muri', 'check'], ['porte', 'Metti le porte tra stanze e corridoi', 'check'], ['stile', 'Stile pergamena, con colonne e scale', 'check'], ['luci', 'Una luce in ogni stanza', 'check']],
      sentiero: [['largh', 'Larghezza', 'range', 1, 4, 1], ['serp', 'Quanto serpeggia', 'range', 0, 12, 1], ['ter', 'Terreno del sentiero', 'terr'], ['ponte', 'Ponte sull\'acqua se serve', 'check'], ['pena', 'Preferisci aggirare l\'acqua fino a (caselle)', 'range', 2, 40, 1]],
      villaggio: [['ab', 'Abitanti', 'range', 4, 300, 1], ['ang', 'Angolazione delle case (±°)', 'range', 0, 45, 1], ['dmin', 'Casa più piccola (caselle)', 'range', 2, 8, 1], ['dmax', 'Casa più grande (caselle)', 'range', 3, 12, 1], ['spaz', 'Spazio tra le case', 'range', 0, 5, 0.5], ['ter', 'Terreno delle strade', 'terr'], ['piazza', 'Piazza centrale (da 50 abitanti)', 'check'], ['campi', 'Campi coltivati (da 30 abitanti)', 'check'], ['alberi', 'Alberi attorno', 'check'], ['taverna', 'Taverna (da 20)', 'check'], ['chiesa', 'Chiesa (da 60)', 'check'], ['mercato', 'Mercato con bancarelle (da 50)', 'check'], ['fontana', 'Fontana in piazza (da 80)', 'check'], ['mulino', 'Mulino (da 40)', 'check'], ['fattorie', 'Fienili, stalle e recinti (da 25)', 'check'], ['orti', 'Orti dietro le case (da 20)', 'check'], ['cimitero', 'Cimitero (da 60)', 'check'], ['falo', 'Falò (da 10)', 'check'], ['luci', 'Luci accese (falò, taverna, case, torri)', 'check'], ['torri', 'Torri di guardia (con le mura, o da 80)', 'check'], ['mura', 'Mura con porta (consigliate da 100)', 'check']]
    };
    const GR = { oggetti: 'ogg', sentiero: 'sent', villaggio: 'vill', dungeon: 'dun' };
    function campo([k, nome, tipo, mn, mx, st]) {
      const g = G[GR[G.tab]];
      if (tipo === 'check') return el('label', { class: 'mmPic' }, el('input', { type: 'checkbox', ...(g[k] ? { checked: '' } : {}), onchange: e => { g[k] = e.target.checked; rigenera(); } }), T(nome));
      if (tipo === 'terr') return el('label', {}, T(nome), el('select', { onchange: e => { const x = e.target.value; g[k] = /^\d+$/.test(x) ? +x : x; rigenera(); } }, [[2, 'Terra'], [3, 'Pietra'], [5, 'Sabbia'], [1, 'Erba'], ...api.texBase().map(t => ['t:' + t.id, t.nome])].map(([id, n]) => el('option', { value: id, text: T(n), ...(String(g[k]) === String(id) ? { selected: '' } : {}) }))));
      const out = el('output', { text: g[k] });
      return el('label', {}, T(nome), out, el('input', { type: 'range', min: mn, max: mx, step: st, value: g[k], oninput: e => { g[k] = +e.target.value; out.textContent = g[k]; rigenera(); } }));
    }
    function disegnaPannello() {
      const box = radice.querySelector('.mmGenCampi'); box.textContent = '';
      radice.querySelectorAll('.mmGenTab button').forEach(b => b.classList.toggle('attivo', b.dataset.tab === G.tab));
      if (G.tab === 'oggetti') {
        const gr = new Map([['Disegnati', Object.entries(api.OGG).filter(([id]) => api.dipinto(id) === id).map(([id, o]) => [id, o.nome])]]);            // a gruppi, come nel pannello degli oggetti
        for (const k of api.catalogo) { const g = k.mio ? 'Miei' : k.cat || 'Altri oggetti'; if (!gr.has(g)) gr.set(g, []); gr.get(g).push([k.id, k.nome]); }
        const voci = [...gr].flatMap(([titolo, lista]) => [el('h5', { text: T(titolo) }), ...lista.map(([id, nome]) => el('label', { class: 'mmPic' }, el('input', { type: 'checkbox', ...(G.ogg.tipi.map(api.dipinto).includes(id) ? { checked: '' } : {}), onchange: e => { const ora = G.ogg.tipi.map(api.dipinto); G.ogg.tipi = e.target.checked ? [...ora, id] : ora.filter(x => x !== id); rigenera(); } }), el('span', { text: T(nome), title: T(nome) })))]);
        box.append(el('div', { class: 'mmGenTipi' }, voci));
      }
      if (G.tab === 'sentiero') box.append(el('div', { class: 'mmGenBt' }, el('button', { type: 'button', class: G.sceglie === 'punti' ? 'attivo' : '', title: T('Clicca sulla mappa per mettere partenza, tappe e arrivo'), onclick: () => { G.sceglie = G.sceglie === 'punti' ? null : 'punti'; disegnaPannello(); }, text: T('Metti i punti') + ' (' + G.sent.punti.length + ')' }), el('button', { type: 'button', onclick: () => { G.sent.punti = []; rigenera(); disegnaPannello(); }, text: T('Cancella i punti') })));
      CAMPI[G.tab].forEach(f => box.append(campo(f)));
      radice.querySelector('.mmGenArea').textContent = G.area ? T('Area: {w}×{h} caselle', { w: Math.round(G.area.x1 - G.area.x0), h: Math.round(G.area.y1 - G.area.y0) }) : T('Area: tutta la mappa');
      radice.querySelector('.mmGenAreaBt').classList.toggle('attivo', G.sceglie === 'area');
      radice.querySelector('.mmGenSeme input').value = G.seed;
    }
    const pannello = el('div', { class: 'mmGen', hidden: '' },
      el('h4', { text: T('Generatori') }),
      el('div', { class: 'mmGenTab' }, [['oggetti', 'Oggetti'], ['sentiero', 'Sentiero'], ['villaggio', 'Villaggio'], ['dungeon', 'Dungeon']].map(([id, n]) => el('button', { type: 'button', 'data-tab': id, onclick: () => { G.tab = id; G.sceglie = null; disegnaPannello(); rigenera(); }, text: T(n) }))),
      el('div', { class: 'mmGenBt' }, el('button', { type: 'button', class: 'mmGenAreaBt', title: T('Trascina sulla mappa per scegliere dove generare'), onclick: () => { G.sceglie = G.sceglie === 'area' ? null : 'area'; disegnaPannello(); }, text: T('Scegli area') }), el('button', { type: 'button', onclick: () => { G.area = null; G.sceglie = null; disegnaPannello(); rigenera(); api.ridisegna(); }, text: T('Tutta la mappa') })),
      el('p', { class: 'mmNota mmGenArea' }),
      el('div', { class: 'mmGenSeme' }, el('label', {}, T('Seme'), el('input', { type: 'number', min: '1', onchange: e => { G.seed = Math.max(1, +e.target.value | 0); rigenera(); } })), el('button', { type: 'button', title: T('Prova un altro risultato con le stesse regole'), onclick: () => { G.seed = 1 + Math.floor(Math.random() * 99999); disegnaPannello(); rigenera(); }, text: T('Rigenera') })),
      el('div', { class: 'mmGenCampi' }),
      el('p', { class: 'mmNota mmGenInfo' }),
      el('div', { class: 'mmGenBt' }, el('button', { type: 'button', class: 'mmPrimario', onclick: () => applica(), text: T('Applica') }), el('button', { type: 'button', onclick: () => chiudi(), text: T('Annulla') })));
    radice.querySelector('.mmPannello').prepend(pannello);

    function genera(tab) { G.tab = tab; G.sceglie = null; if (G.aperto) { disegnaPannello(); rigenera(); } else apri(); }
    function applica() { if (!Q) return; const q = Q; chiudi(); api.imposta(q); }
    function chiudi() { G.aperto = false; G.sceglie = null; G.drag = null; Q = null; pannello.hidden = true; api.hook(null); api.sopra(null); api.anteprima(null); api.aggiornaUI(); }
    function apri() {
      if (G.aperto) return chiudi();
      G.aperto = true; pannello.hidden = false; disegnaPannello();
      api.hook({
        giu(p) {
          if (G.sceglie === 'area') { G.drag = { a: { x: Math.round(p.x), y: Math.round(p.y) } }; G.area = { x0: G.drag.a.x, y0: G.drag.a.y, x1: G.drag.a.x + 1, y1: G.drag.a.y + 1 }; return true; }
          if (G.sceglie === 'punti' && G.tab === 'sentiero') { G.sent.punti.push([Math.floor(p.x) + 0.5, Math.floor(p.y) + 0.5]); disegnaPannello(); rigenera(); return true; }
          return false;
        },
        muovi(p) { if (!G.drag) return false; const a = G.drag.a, b = { x: Math.round(p.x), y: Math.round(p.y) }; G.area = { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x) || 1, y1: Math.max(a.y, b.y) || 1 }; return true; },
        su() { if (!G.drag) return false; G.drag = null; const a = G.area; if (a.x1 - a.x0 < 2 || a.y1 - a.y0 < 2) G.area = null; G.sceglie = null; disegnaPannello(); rigenera(); return true; }
      });
      api.sopra((c, v) => {
        if (G.area) { c.save(); c.strokeStyle = '#ffd24a'; c.lineWidth = 2; c.setLineDash([8, 5]); c.strokeRect(v.x + G.area.x0 * v.z, v.y + G.area.y0 * v.z, (G.area.x1 - G.area.x0) * v.z, (G.area.y1 - G.area.y0) * v.z); c.restore(); }
        if (G.tab === 'sentiero') G.sent.punti.forEach((p, i) => { const x = v.x + p[0] * v.z, y = v.y + p[1] * v.z; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = '#ffd24a'; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#000'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, x, y + 0.5); });
      });
      rigenera();
    }
    if (api.esponi) api.esponi({
      angoli: [() => angoli, v => { angoli = v; }], sovrapposti: [() => sovrapposti, v => { sovrapposti = v; }], dentro: [() => dentro, v => { dentro = v; }], costi: [() => costi, v => { costi = v; }],
      cammino: [() => cammino, v => { cammino = v; }], strada: [() => strada, v => { strada = v; }], rng: [() => rng, v => { rng = v; }], hash: [() => hash, v => { hash = v; }],
      rumore: [() => rumore, v => { rumore = v; }], clona: [() => clona, v => { clona = v; }], ACQ: [() => ACQ, v => { ACQ = v; }], terA: [() => terA, v => { terA = v; }], scopri: [() => scopri, v => { scopri = v; }], cella: [() => cella, v => { cella = v; }], impronta: [() => impronta, v => { impronta = v; }], vesti: [() => vesti, v => { vesti = v; }],
      chiuso: [() => chiuso, v => { chiuso = v; }], caselleFiume: [() => caselleFiume, v => { caselleFiume = v; }], stanzeDi: [() => stanzeDi, v => { stanzeDi = v; }], fuoriDalleStanze: [() => fuoriDalleStanze, v => { fuoriDalleStanze = v; }], genOggetti: [() => genOggetti, v => { genOggetti = v; }], genSentiero: [() => genSentiero, v => { genSentiero = v; }], genVillaggio: [() => genVillaggio, v => { genVillaggio = v; }], villaggioIn: [() => villaggioIn, v => { villaggioIn = v; }], genDungeon: [() => genDungeon, v => { genDungeon = v; }], genera: [() => genera, v => { genera = v; }],
      rigenera: [() => rigenera, v => { rigenera = v; }], campo: [() => campo, v => { campo = v; }], disegnaPannello: [() => disegnaPannello, v => { disegnaPannello = v; }], applica: [() => applica, v => { applica = v; }],
      chiudi: [() => chiudi, v => { chiudi = v; }], apri: [() => apri, v => { apri = v; }], area: [() => area, v => { area = v; }],
    }, G);
    return { apri, genera, chiudi };
  };
})();
