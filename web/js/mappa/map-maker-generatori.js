// ---------- Map maker: generatori ----------
// Oggetti a caso in un'area, sentiero casuale (evita acqua e ostacoli, se serve fa un ponte) e villaggio con strade e case.
// Ogni generatore lavora su una COPIA del progetto e la mostra come anteprima: solo «Applica» la rende vera (annullabile).
// Le regole (densità, distanze, scala, angolazione…) stanno nel menu; il «seme» fa ripetere lo stesso risultato.
(function () {
  const rng = seed => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = (x, y, s) => { let h = Math.imul(x * 374761393 + y * 668265263 + s * 2246822519, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 8) & 65535) / 65535; };
  const rumore = (x, y, s) => { const k = 4, gx = x / k, gy = y / k, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const clona = o => JSON.parse(JSON.stringify(o));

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
  function costi(Q, g, A, seme) {
    const w = Q.w, h = Q.h, c = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let k = 1 + rumore(x, y, seme) * g.serp * 0.6;
      if (Q.ter[i] === 6) k += g.ponte ? g.pena : 1e4;
      if (x < A.x0 || x >= A.x1 || y < A.y0 || y >= A.y1) k += 1e5;
      c[i] = k;
    }
    for (const o of Q.ogg) {                                                      // alberi, rocce, case: meglio girarci intorno
      const cx = Math.floor(o.x), cy = Math.floor(o.y), r = o.t === 'casa' ? 0 : 0;
      if (cx >= 0 && cy >= 0 && cx < w && cy < h) c[cy * w + cx] += o.t === 'casa' ? 60 : 9;
      if (o.t === 'casa') for (let y = Math.floor(o.y - (o.ch || 3)); y <= Math.ceil(o.y + (o.ch || 3)); y++) for (let x = Math.floor(o.x - (o.cw || 4)); x <= Math.ceil(o.x + (o.cw || 4)); x++) if (x >= 0 && y >= 0 && x < w && y < h && dentro(o, x + 0.5, y + 0.5)) c[y * w + x] += 60;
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
  const cella = (Q, p) => ({ x: Math.max(0, Math.min(Q.w - 1, Math.floor(p[0]))), y: Math.max(0, Math.min(Q.h - 1, Math.floor(p[1]))) });
  // dipinge una strada lungo i punti; restituisce le caselle del percorso con la direzione in ogni punto
  function strada(Q, punti, g, seme, A) {
    const costo = costi(Q, g, A, seme), tutto = [];
    for (let i = 0; i + 1 < punti.length; i++) { const p = cammino(Q, costo, cella(Q, punti[i]), cella(Q, punti[i + 1])); if (!p) return null; tutto.push(...(i ? p.slice(1) : p)); }
    const rr = (g.largh - 1) / 2, k = Math.ceil(rr), fatte = new Set();
    for (const p of tutto) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
      const x = p.x + dx, y = p.y + dy; if (x < 0 || y < 0 || x >= Q.w || y >= Q.h || Math.hypot(dx, dy) > rr + 0.01) continue;
      const i = y * Q.w + x; if (fatte.has(i)) continue; fatte.add(i);
      Q.ter[i] = Q.ter[i] === 6 ? 4 : g.ter;                                       // sull'acqua: ponte di legno
    }
    Q.ogg = Q.ogg.filter(o => o.t === 'casa' || !fatte.has(Math.floor(o.y) * Q.w + Math.floor(o.x)));
    const dir = tutto.map((p, i) => { const a = tutto[Math.max(0, i - 3)], b = tutto[Math.min(tutto.length - 1, i + 3)]; return { x: p.x + 0.5, y: p.y + 0.5, ang: Math.atan2(b.y - a.y, b.x - a.x) }; });
    return { dir, fatte };
  }

  window.LibreMapMakerGen = function (api, radice) {
    const T = api.T, el = api.el;
    const G = {
      aperto: false, tab: 'oggetti', seed: 7, area: null, sceglie: null, drag: null,
      ogg: { tipi: ['albero', 'cespuglio', 'roccia'], dens: 6, dist: 1.6, smin: 0.8, smax: 1.3, rot: true, acqua: true, muri: 0.8, esist: true },
      sent: { punti: [], largh: 2, serp: 5, ter: 2, ponte: true, pena: 12 },
      vill: { ab: 40, ang: 15, dmin: 3, dmax: 6, spaz: 1.5, ter: 2, campi: true, piazza: true, alberi: true }
    };
    let Q = null, info = '', tm = 0;
    const area = P => { const a = G.area; return a ? { x0: Math.max(0, a.x0), y0: Math.max(0, a.y0), x1: Math.min(P.w, a.x1), y1: Math.min(P.h, a.y1) } : { x0: 0, y0: 0, x1: P.w, y1: P.h }; };

    // ---- 1. oggetti a caso ----
    function genOggetti(P, r) {
      const g = G.ogg, A = area(P), tipi = g.tipi.filter(Boolean);
      if (!tipi.length) { info = T('Scegli almeno un oggetto.'); return; }
      const n = Math.round(g.dens * (A.x1 - A.x0) * (A.y1 - A.y0) / 100), nuovi = [];
      const lim = [...P.muri, ...P.porte];
      for (let prove = n * 40; nuovi.length < n && prove > 0; prove--) {
        const x = A.x0 + r() * (A.x1 - A.x0), y = A.y0 + r() * (A.y1 - A.y0), cx = Math.floor(x), cy = Math.floor(y);
        if (g.acqua && P.ter[cy * P.w + cx] === 6) continue;
        if (lim.some(m => api.distSeg({ x, y }, m) < g.muri)) continue;
        if (nuovi.concat(g.esist ? P.ogg : []).some(o => Math.hypot(o.x - x, o.y - y) < g.dist + (o.t === 'casa' ? Math.max(o.cw, o.ch) / 2 : 0))) continue;
        nuovi.push({ t: tipi[Math.floor(r() * tipi.length)], x: +x.toFixed(2), y: +y.toFixed(2), s: +(g.smin + r() * (g.smax - g.smin)).toFixed(2), r: g.rot ? Math.round(r() * 360) : 0 });
      }
      P.ogg.push(...nuovi); info = T('{n} oggetti', { n: nuovi.length }) + (nuovi.length < n ? ' ' + T('(non c\'era posto per tutti: abbassa la distanza o la densità)') : '');
    }
    // ---- 2. sentiero ----
    function genSentiero(P, r) {
      const g = G.sent, A = area(P);
      let pt = g.punti.slice();
      if (pt.length < 2) pt = [[A.x0 + 1, (A.y0 + A.y1) / 2], [A.x1 - 2, (A.y0 + A.y1) / 2]];
      const s = strada(P, pt, g, G.seed, A);
      info = s ? T('Sentiero di {n} caselle', { n: s.dir.length }) + (s.fatte && [...s.fatte].some(i => P.ter[i] === 4) ? ' ' + T('con un ponte') : '') : T('Non trovo un passaggio: sposta i punti o togli un ostacolo.');
    }
    // ---- 3. villaggio ----
    function genVillaggio(P, r) {
      const v = G.vill, A = area(P), W = A.x1 - A.x0, H = A.y1 - A.y0, cx = (A.x0 + A.x1) / 2, cy = (A.y0 + A.y1) / 2;
      const sg = { largh: 2, serp: G.sent.serp, ter: v.ter, ponte: true, pena: G.sent.pena }, bloccate = new Set(), rotta = [];
      const vie = [[[A.x0 + 1, cy + (r() - 0.5) * H * 0.2], [cx, cy], [A.x1 - 2, cy + (r() - 0.5) * H * 0.2]]];
      if (v.ab >= 40) vie.push([[cx, cy], [cx + (r() - 0.5) * W * 0.3, A.y0 + 1]]);
      if (v.ab >= 100) vie.push([[cx, cy], [cx + (r() - 0.5) * W * 0.3, A.y1 - 2]]);
      for (const pt of vie) { const s = strada(P, pt, sg, G.seed, A); if (!s) { info = T('Non trovo un passaggio per le strade: allarga l\'area o togli ostacoli.'); return; } rotta.push(...s.dir); for (const i of s.fatte) bloccate.add(i); }
      // piazza e pozzo
      const piazza = v.piazza && v.ab >= 50, raggioP = 2 + Math.min(3, v.ab / 80);
      if (piazza) for (let y = Math.floor(cy - raggioP); y <= Math.ceil(cy + raggioP); y++) for (let x = Math.floor(cx - raggioP); x <= Math.ceil(cx + raggioP); x++) if (x >= 0 && y >= 0 && x < P.w && y < P.h && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= raggioP) { if (P.ter[y * P.w + x] !== 6) P.ter[y * P.w + x] = 3; bloccate.add(y * P.w + x); }
      if (v.ab >= 15) P.ogg.push({ t: 'pozzo', x: +cx.toFixed(2), y: +(piazza ? cy : cy - 2.5).toFixed(2), s: 0.9, r: 0 });
      const nCase = Math.max(1, Math.round(v.ab / 4)), case_ = [];
      const libero = o => { for (const t of angoli(o, 0.3).concat([{ x: o.x, y: o.y }])) { const x = Math.floor(t.x), y = Math.floor(t.y); if (x < A.x0 || y < A.y0 || x >= A.x1 || y >= A.y1 || P.ter[y * P.w + x] === 6 || bloccate.has(y * P.w + x)) return false; } return true; };
      for (let prove = nCase * 80; case_.length < nCase && prove > 0; prove--) {
        const rc = rotta[Math.floor(r() * rotta.length)], lato = r() < 0.5 ? -1 : 1;
        const cw = v.dmin + r() * (v.dmax - v.dmin), ch = Math.max(2, v.dmin * 0.8 + r() * (v.dmax - v.dmin) * 0.8);
        const dist = 1.6 + r() * v.spaz + ch / 2, nx = -Math.sin(rc.ang) * lato, ny = Math.cos(rc.ang) * lato;
        const o = { t: 'casa', x: +(rc.x + nx * dist).toFixed(2), y: +(rc.y + ny * dist).toFixed(2), cw: +cw.toFixed(1), ch: +ch.toFixed(1), s: 1, r: Math.round(rc.ang * 180 / Math.PI + (r() - 0.5) * 2 * v.ang), col: api.TETTI[Math.floor(r() * api.TETTI.length)] };
        if (!libero(o) || case_.some(c => sovrapposti(c, o, v.spaz * 0.4))) continue;
        case_.push(o);
      }
      // campi coltivati ai margini
      const campi = [];
      if (v.campi && v.ab >= 30) for (let prove = 200, n = Math.min(5, Math.floor(v.ab / 30)); campi.length < n && prove > 0; prove--) {
        const o = { t: 'campo', x: A.x0 + 3 + r() * (W - 6), y: A.y0 + 3 + r() * (H - 6), cw: 5 + Math.round(r() * 3), ch: 3 + Math.round(r() * 2), s: 1, r: 0 };
        if (Math.hypot(o.x - cx, o.y - cy) < Math.min(W, H) * 0.3 || !libero(o) || case_.some(c => sovrapposti(c, o, 0.8)) || campi.some(c => sovrapposti(c, o, 0.8))) continue;
        campi.push(o);
      }
      for (const f of campi) for (let y = Math.floor(f.y - f.ch / 2); y < Math.ceil(f.y + f.ch / 2); y++) for (let x = Math.floor(f.x - f.cw / 2); x < Math.ceil(f.x + f.cw / 2); x++) if (x >= 0 && y >= 0 && x < P.w && y < P.h) P.ter[y * P.w + x] = 11;
      P.ogg = P.ogg.filter(o => o.t === 'casa' || o.t === 'pozzo' || !case_.concat(campi.map(f => ({ ...f }))).some(c => dentro({ ...c, cw: c.cw + 0.6, ch: c.ch + 0.6 }, o.x, o.y)));
      P.ogg.push(...case_);
      if (v.alberi) for (let i = 0, n = Math.round(W * H / 80); i < n; i++) {                       // qualche albero attorno, lontano da case e strade
        const x = A.x0 + r() * W, y = A.y0 + r() * H, ix = Math.floor(y) * P.w + Math.floor(x);
        if (P.ter[ix] === 6 || bloccate.has(ix) || P.ter[ix] === 11 || case_.some(c => dentro({ ...c, cw: c.cw + 2, ch: c.ch + 2 }, x, y)) || P.ogg.some(o => Math.hypot(o.x - x, o.y - y) < 1.8)) continue;
        P.ogg.push({ t: r() < 0.7 ? 'albero' : 'cespuglio', x: +x.toFixed(2), y: +y.toFixed(2), s: +(0.8 + r() * 0.5).toFixed(2), r: Math.round(r() * 360) });
      }
      info = T('{n} case', { n: case_.length }) + (case_.length < nCase ? ' ' + T('(su {tot} richieste: l\'area è piccola)', { tot: nCase }) : '') + (v.ab >= 15 ? ', ' + T('pozzo') : '') + (piazza ? ', ' + T('piazza') : '') + (campi.length ? ', ' + T('{n} campi', { n: campi.length }) : '');
    }

    function rigenera() {
      clearTimeout(tm);
      tm = setTimeout(() => {
        if (!G.aperto) return;
        Q = clona(api.P); info = '';
        try { ({ oggetti: genOggetti, sentiero: genSentiero, villaggio: genVillaggio })[G.tab](Q, rng(G.seed * 7919 + 13)); }
        catch (e) { info = e.message; }
        api.anteprima(Q); radice.querySelector('.mmGenInfo').textContent = info; api.ridisegna();
      }, 120);
    }

    // ---- interfaccia ----
    const CAMPI = {
      oggetti: [['dens', 'Densità (ogni 100 caselle)', 'range', 1, 40, 1], ['dist', 'Distanza minima', 'range', 0.5, 6, 0.1], ['smin', 'Dimensione minima', 'range', 0.3, 2, 0.1], ['smax', 'Dimensione massima', 'range', 0.3, 3, 0.1], ['muri', 'Distanza dai muri', 'range', 0, 3, 0.1], ['rot', 'Rotazione casuale', 'check'], ['acqua', 'Evita l\'acqua', 'check'], ['esist', 'Evita gli oggetti già messi', 'check']],
      sentiero: [['largh', 'Larghezza', 'range', 1, 4, 1], ['serp', 'Quanto serpeggia', 'range', 0, 12, 1], ['ter', 'Terreno del sentiero', 'terr'], ['ponte', 'Ponte sull\'acqua se serve', 'check'], ['pena', 'Preferisci aggirare l\'acqua fino a (caselle)', 'range', 2, 40, 1]],
      villaggio: [['ab', 'Abitanti', 'range', 4, 300, 1], ['ang', 'Angolazione delle case (±°)', 'range', 0, 45, 1], ['dmin', 'Casa più piccola (caselle)', 'range', 2, 8, 1], ['dmax', 'Casa più grande (caselle)', 'range', 3, 12, 1], ['spaz', 'Spazio tra le case', 'range', 0, 5, 0.5], ['ter', 'Terreno delle strade', 'terr'], ['piazza', 'Piazza centrale (da 50 abitanti)', 'check'], ['campi', 'Campi coltivati (da 30 abitanti)', 'check'], ['alberi', 'Alberi attorno', 'check']]
    };
    const GR = { oggetti: 'ogg', sentiero: 'sent', villaggio: 'vill' };
    function campo([k, nome, tipo, mn, mx, st]) {
      const g = G[GR[G.tab]];
      if (tipo === 'check') return el('label', { class: 'mmPic' }, el('input', { type: 'checkbox', ...(g[k] ? { checked: '' } : {}), onchange: e => { g[k] = e.target.checked; rigenera(); } }), T(nome));
      if (tipo === 'terr') return el('label', {}, T(nome), el('select', { onchange: e => { g[k] = +e.target.value; rigenera(); } }, [[2, 'Terra'], [3, 'Pietra'], [5, 'Sabbia'], [1, 'Erba']].map(([id, n]) => el('option', { value: id, text: T(n), ...(g[k] === id ? { selected: '' } : {}) }))));
      const out = el('output', { text: g[k] });
      return el('label', {}, T(nome), out, el('input', { type: 'range', min: mn, max: mx, step: st, value: g[k], oninput: e => { g[k] = +e.target.value; out.textContent = g[k]; rigenera(); } }));
    }
    function disegnaPannello() {
      const box = radice.querySelector('.mmGenCampi'); box.textContent = '';
      radice.querySelectorAll('.mmGenTab button').forEach(b => b.classList.toggle('attivo', b.dataset.tab === G.tab));
      if (G.tab === 'oggetti') {
        const voci = [...Object.entries(api.OGG).map(([id, o]) => [id, o.nome]), ...api.catalogo.map(k => [k.id, k.nome])];
        box.append(el('div', { class: 'mmGenTipi' }, voci.map(([id, nome]) => el('label', { class: 'mmPic' }, el('input', { type: 'checkbox', ...(G.ogg.tipi.includes(id) ? { checked: '' } : {}), onchange: e => { G.ogg.tipi = e.target.checked ? [...G.ogg.tipi, id] : G.ogg.tipi.filter(x => x !== id); rigenera(); } }), T(nome)))));
      }
      if (G.tab === 'sentiero') box.append(el('div', { class: 'mmGenBt' }, el('button', { type: 'button', class: G.sceglie === 'punti' ? 'attivo' : '', title: T('Clicca sulla mappa per mettere partenza, tappe e arrivo'), onclick: () => { G.sceglie = G.sceglie === 'punti' ? null : 'punti'; disegnaPannello(); }, text: T('Metti i punti') + ' (' + G.sent.punti.length + ')' }), el('button', { type: 'button', onclick: () => { G.sent.punti = []; rigenera(); disegnaPannello(); }, text: T('Cancella i punti') })));
      CAMPI[G.tab].forEach(f => box.append(campo(f)));
      radice.querySelector('.mmGenArea').textContent = G.area ? T('Area: {w}×{h} caselle', { w: Math.round(G.area.x1 - G.area.x0), h: Math.round(G.area.y1 - G.area.y0) }) : T('Area: tutta la mappa');
      radice.querySelector('.mmGenAreaBt').classList.toggle('attivo', G.sceglie === 'area');
      radice.querySelector('.mmGenSeme input').value = G.seed;
    }
    const pannello = el('div', { class: 'mmGen', hidden: '' },
      el('h4', { text: T('Generatori') }),
      el('div', { class: 'mmGenTab' }, [['oggetti', 'Oggetti'], ['sentiero', 'Sentiero'], ['villaggio', 'Villaggio']].map(([id, n]) => el('button', { type: 'button', 'data-tab': id, onclick: () => { G.tab = id; G.sceglie = null; disegnaPannello(); rigenera(); }, text: T(n) }))),
      el('div', { class: 'mmGenBt' }, el('button', { type: 'button', class: 'mmGenAreaBt', title: T('Trascina sulla mappa per scegliere dove generare'), onclick: () => { G.sceglie = G.sceglie === 'area' ? null : 'area'; disegnaPannello(); }, text: T('Scegli area') }), el('button', { type: 'button', onclick: () => { G.area = null; G.sceglie = null; disegnaPannello(); rigenera(); api.ridisegna(); }, text: T('Tutta la mappa') })),
      el('p', { class: 'mmNota mmGenArea' }),
      el('div', { class: 'mmGenSeme' }, el('label', {}, T('Seme'), el('input', { type: 'number', min: '1', onchange: e => { G.seed = Math.max(1, +e.target.value | 0); rigenera(); } })), el('button', { type: 'button', title: T('Prova un altro risultato con le stesse regole'), onclick: () => { G.seed = 1 + Math.floor(Math.random() * 99999); disegnaPannello(); rigenera(); }, text: T('Rigenera') })),
      el('div', { class: 'mmGenCampi' }),
      el('p', { class: 'mmNota mmGenInfo' }),
      el('div', { class: 'mmGenBt' }, el('button', { type: 'button', class: 'mmPrimario', onclick: applica, text: T('Applica') }), el('button', { type: 'button', onclick: chiudi, text: T('Annulla') })));
    radice.querySelector('.mmPannello').prepend(pannello);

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
    return { apri, chiudi };
  };
})();
