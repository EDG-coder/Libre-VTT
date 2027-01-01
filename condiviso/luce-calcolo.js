// ---------- Illuminazione dinamica: i conti (gli stessi sul server e nel browser del master) ----------
// La scena ha  sc.luce = { on, ambiente: 'luce'|'penombra'|'buio', ricordo: 'scuro'|'nero',
//                          muri: [{ id, x1, y1, x2, y2, porta, aperta, chiave }], luci: [{ id, x, y, r, rf, col }],
//                          passaggi: [{ id, a: [x1, y1, x2, y2], b: [x1, y1, x2, y2] }] }
// Un passaggio collega due tratti della mappa anche lontani (le scale tra due piani disegnati sulla stessa
// mappa): la vista ci passa attraverso come se fossero attaccati, e un segnalino che attraversa un tratto
// esce dall'altro. Vale nei due sensi.
// Le distanze delle luci (r = luce intensa, rf = luce fioca oltre quella intensa) sono in caselle;
// tutto il resto in unità della mappa. La visuale è un poligono esatto (i suoi vertici, [x, y, x, y…]):
// la calcola il server e la manda ai giocatori, che non ricevono mai muri e luci della scena.
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else radice.LUCE_CALCOLO = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EPS = 1e-4;
  const num = (v, d = 0) => { const k = +v; return Number.isFinite(k) ? k : d; };
  const arrot = v => Math.round(v * 10) / 10;

  /** Quello che arriva dal master, ripulito: numeri veri, colori validi, liste non infinite. */
  function pulisci(l) {
    if (!l || typeof l !== 'object') return null;
    const s = (v, n) => String(v == null ? '' : v).slice(0, n);
    const col = c => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c) : '#ffd27a';
    return {
      on: !!l.on,
      ambiente: ['luce', 'penombra', 'buio'].includes(l.ambiente) ? l.ambiente : 'buio',
      ricordo: l.ricordo === 'nero' ? 'nero' : 'scuro',
      solidi: !!l.solidi,                          // i muri (e le porte chiuse) fermano i segnalini dei giocatori
      condivisa: l.condivisa !== false,            // tutti vedono quello che vede il party (o ognuno il suo)
      muri: (Array.isArray(l.muri) ? l.muri : []).slice(0, 4000).map(w => ({
        // una porta chiusa a chiave (dal master) resta chiusa
        id: s(w.id, 40), x1: num(w.x1), y1: num(w.y1), x2: num(w.x2), y2: num(w.y2), porta: !!w.porta, aperta: !!w.aperta && !(w.porta && w.chiave), chiave: !!(w.porta && w.chiave), disegnata: !!(w.porta && w.disegnata) || undefined, segreta: !!(w.porta && w.segreta) || undefined,
        sp: w.sp > 0 && w.sp <= 2 ? num(w.sp) : undefined   // spessore disegnato, in caselle (mappe del map maker)
      })).filter(w => Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 0.5),
      luci: (Array.isArray(l.luci) ? l.luci : []).slice(0, 500).map(x => ({
        id: s(x.id, 40), x: num(x.x), y: num(x.y), r: Math.max(0, Math.min(200, num(x.r, 4))), rf: Math.max(0, Math.min(200, num(x.rf, 4))), col: col(x.col), fissa: !!x.fissa || undefined
      })),
      passaggi: passaggiPuliti(l.passaggi)
    };
  }
  function passaggiPuliti(lista) {
    const tratto = t => Array.isArray(t) && t.length === 4 ? t.map(v => num(v)) : null;
    const lungo = t => t && Math.hypot(t[2] - t[0], t[3] - t[1]) > 0.5;
    // lato: il lato aperto del tratto a (+1 o -1, come il segno di latoDi), quello di b è l'opposto; conta solo
    // se sopra uno dei due tratti c'è un muro (vedi coperto): senza, il passaggio si attraversa dai due lati
    return (Array.isArray(lista) ? lista : []).slice(0, 200).map(p => p && typeof p === 'object' ? { id: String(p.id == null ? '' : p.id).slice(0, 40), a: tratto(p.a), b: tratto(p.b), lato: +p.lato === -1 ? -1 : +p.lato === 1 ? 1 : 0 } : null)
      .filter(p => p && lungo(p.a) && lungo(p.b));
  }

  // ---------- Passaggi coperti da un muro: un lato è il collegamento, l'altro è un muro ----------
  /** Da che parte del tratto t sta il punto (x, y): +1, -1 o 0 (sulla linea). */
  function latoDi(t, x, y) {
    const v = (t[2] - t[0]) * (y - t[1]) - (t[3] - t[1]) * (x - t[0]);
    return Math.abs(v) < 1e-9 ? 0 : Math.sign(v);
  }
  /** Il muro w sta sopra il tratto t? (parallelo, a meno di 2 unità, e lungo almeno quanto il tratto: anche più lungo) */
  function copre(w, t) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = Math.hypot(dx, dy);
    if (!(L > 0.5)) return false;
    const vicino = (x, y) => {
      const k = ((x - w.x1) * dx + (y - w.y1) * dy) / (L * L);
      if (k < -2 / L || k > 1 + 2 / L) return false;
      return Math.abs((x - w.x1) * dy - (y - w.y1) * dx) / L <= 2;
    };
    return vicino(t[0], t[1]) && vicino(t[2], t[3]);
  }
  /** Sopra il tratto t c'è un muro (o una porta chiusa)? */
  const coperto = (luce, t) => ((luce && luce.muri) || []).some(w => !(w.porta && w.aperta) && copre(w, t));
  /** Il lato aperto del tratto «ing» di un passaggio (ing è p.a o p.b), oppure 0 se nessuno dei due tratti è coperto. */
  function apertoDi(luce, p, ing) {
    if (!coperto(luce, p.a) && !coperto(luce, p.b)) return 0;
    const lato = p.lato || latoLibero(luce, p.a);
    return ing === p.a ? lato : -lato;
  }
  /** Quanto spazio libero c'è da una parte del tratto (raggi nel mezzo piano, fino a 10 caselle di 50). */
  function spazioDa(t, lato, segs) {
    const mx = (t[0] + t[2]) / 2, my = (t[1] + t[3]) / 2, dx = t[2] - t[0], dy = t[3] - t[1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L * lato, ny = dx / L * lato, base = Math.atan2(ny, nx);
    let somma = 0;
    for (let i = -3; i <= 3; i++) {
      const a = base + i * Math.PI / 8, k = piuVicino(segs, mx + nx * 3, my + ny * 3, Math.cos(a), Math.sin(a));
      somma += Math.min(500, k);
    }
    return somma / 7;
  }
  /** Per i passaggi senza un lato scelto: quello con più spazio libero (come latoDi: +1 è a sinistra del verso). */
  function latoLibero(luce, t) {
    const segs = ((luce && luce.muri) || []).filter(w => !(w.porta && w.aperta) && !copre(w, t)).map(w => [w.x1, w.y1, w.x2, w.y2]);
    // la normale (-dy, dx) punta dalla parte dove latoDi è positivo
    return spazioDa(t, 1, segs) >= spazioDa(t, -1, segs) ? 1 : -1;
  }

  /** I segmenti che fermano la vista: i muri, le porte chiuse e il bordo della mappa. */
  function segmenti(luce, b) {
    const out = [];
    for (const w of (luce && luce.muri) || []) if (!(w.porta && w.aperta)) out.push([w.x1, w.y1, w.x2, w.y2]);
    // i due tratti di un passaggio fermano la vista diretta: attraverso si vede l'altra parte (vista, più sotto)
    for (const p of (luce && luce.passaggi) || []) out.push(p.a.slice(), p.b.slice());
    if (b) {
      const { x, y, w, h } = b;
      out.push([x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]);
    }
    return out;
  }

  /** Dove il raggio (ox,oy)+t·(dx,dy) incontra il segmento: t, oppure Infinity. */
  function incrocio(ox, oy, dx, dy, s) {
    const sx = s[2] - s[0], sy = s[3] - s[1];
    const den = dx * sy - dy * sx;
    if (Math.abs(den) < 1e-12) return Infinity;
    const qx = s[0] - ox, qy = s[1] - oy;
    const t = (qx * sy - qy * sx) / den, u = (qx * dy - qy * dx) / den;
    return t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? t : Infinity;
  }

  function piuVicino(segs, ox, oy, dx, dy) {
    let t = Infinity;
    for (const s of segs) { const k = incrocio(ox, oy, dx, dy, s); if (k < t) t = k; }
    return t;
  }
  // ---------- Indice a blocchi dei muri (per le mappe con tanti muri) ----------
  // Una griglia di blocchi quadrati: ogni muro sta nei blocchi che il suo rettangolo tocca. Un raggio
  // attraversa i blocchi in ordine (come si traccia una linea su una griglia) e si ferma al primo blocco
  // dove ha già trovato il muro più vicino. L'indice si fa una volta per elenco di muri.
  const indici = new WeakMap();
  function indiceDi(segs) {
    let ix = indici.get(segs);
    if (ix) return ix;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of segs) { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); }
    const W = Math.max(1, x1 - x0), H = Math.max(1, y1 - y0);
    const lato = Math.max(24, Math.min(600, Math.sqrt(W * H * 3 / segs.length)));
    const cols = Math.max(1, Math.ceil(W / lato) + 1), rows = Math.max(1, Math.ceil(H / lato) + 1);
    const celle = Array.from({ length: cols * rows }, () => []);
    segs.forEach((s, i) => {
      const c0 = Math.floor((Math.min(s[0], s[2]) - x0) / lato), c1 = Math.floor((Math.max(s[0], s[2]) - x0) / lato);
      const r0 = Math.floor((Math.min(s[1], s[3]) - y0) / lato), r1 = Math.floor((Math.max(s[1], s[3]) - y0) / lato);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) celle[r * cols + c].push(i);
    });
    ix = { segs, x0, y0, lato, cols, rows, celle, visto: new Uint32Array(segs.length), giro: 0 };
    indici.set(segs, ix);
    return ix;
  }
  function primoIncrocio(ix, ox, oy, dx, dy) {
    const { segs, x0, y0, lato, cols, rows, celle, visto } = ix;
    const giro = ++ix.giro;
    if (giro > 4e9) { visto.fill(0); ix.giro = 1; }
    // il punto di partenza dentro la griglia (se è fuori, si entra dal bordo)
    let t0 = 0;
    const fx = (ox - x0) / lato, fy = (oy - y0) / lato;
    if (fx < 0 || fy < 0 || fx >= cols || fy >= rows) {
      let te = 0, tu = Infinity;
      for (const [o, d, n] of [[fx, dx / lato, cols], [fy, dy / lato, rows]]) {
        if (Math.abs(d) < 1e-12) { if (o < 0 || o >= n) return Infinity; continue; }
        const a = (0 - o) / d, b = (n - o) / d;
        te = Math.max(te, Math.min(a, b)); tu = Math.min(tu, Math.max(a, b));
      }
      if (te > tu) return Infinity;
      t0 = te + 1e-9;
    }
    let cx = Math.floor(fx + dx / lato * t0), cy = Math.floor(fy + dy / lato * t0);
    cx = Math.min(cols - 1, Math.max(0, cx)); cy = Math.min(rows - 1, Math.max(0, cy));
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const ddx = Math.abs(dx) < 1e-12 ? Infinity : lato / Math.abs(dx), ddy = Math.abs(dy) < 1e-12 ? Infinity : lato / Math.abs(dy);
    let tx = Math.abs(dx) < 1e-12 ? Infinity : ((cx + (dx > 0 ? 1 : 0)) * lato + x0 - ox) / dx;
    let ty = Math.abs(dy) < 1e-12 ? Infinity : ((cy + (dy > 0 ? 1 : 0)) * lato + y0 - oy) / dy;
    let migliore = Infinity;
    for (let passi = 0; passi < cols + rows + 2; passi++) {
      for (const i of celle[cy * cols + cx]) {
        if (visto[i] === giro) continue;
        visto[i] = giro;
        const k = incrocio(ox, oy, dx, dy, segs[i]);
        if (k < migliore) migliore = k;
      }
      const uscita = Math.min(tx, ty);
      if (migliore <= uscita) return migliore;
      if (tx < ty) { cx += sx; tx += ddx; } else { cy += sy; ty += ddy; }
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) break;
    }
    return migliore;
  }

  /** Dove il muro attraversa il bordo del quadrato, come «muri» lunghi zero: [x, y, x, y]. */
  function traversate(s, x0, y0, x1, y1) {
    const out = [], dx = s[2] - s[0], dy = s[3] - s[1];
    for (const [d, da, a] of [[dx, s[0], x0], [dx, s[0], x1], [dy, s[1], y0], [dy, s[1], y1]]) {
      if (!d) continue;
      const t = (a - da) / d;
      if (t <= 0 || t >= 1) continue;
      const x = s[0] + dx * t, y = s[1] + dy * t;
      if (x >= x0 - 0.01 && x <= x1 + 0.01 && y >= y0 - 0.01 && y <= y1 + 0.01) out.push([x, y, x, y]);
    }
    return out;
  }

  /**
   * Il poligono di quello che si vede da (ox, oy): un raggio verso ogni estremo di ogni segmento
   * (e appena a destra e a sinistra), fermato dal segmento più vicino. Con «raggio» si guarda solo
   * dentro un quadrato attorno al punto (per le luci: tutto quello che c'è oltre non conta).
   */
  function visuale(ox, oy, segs, raggio) {
    let usati = segs;
    if (raggio > 0) {
      const x0 = ox - raggio, x1 = ox + raggio, y0 = oy - raggio, y1 = oy + raggio;
      usati = segs.filter(s => !(Math.max(s[0], s[2]) < x0 || Math.min(s[0], s[2]) > x1 || Math.max(s[1], s[3]) < y0 || Math.min(s[1], s[3]) > y1));
      usati.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
    }
    // con tanti muri, ogni raggio guarda solo i blocchi che attraversa (indice a griglia), non tutti i muri
    const indice = usati.length > 48 ? indiceDi(usati) : null;
    const tira = a => { const dx = Math.cos(a), dy = Math.sin(a); return indice ? primoIncrocio(indice, ox, oy, dx, dy) : piuVicino(usati, ox, oy, dx, dy); };
    // un raggio verso ogni estremo (una volta sola: i muri spezzati in tanti pezzi ne hanno tanti in comune);
    // i due raggi appena a destra e a sinistra solo se l'estremo si vede: uno nascosto dietro un altro muro
    // non cambia il contorno (con tanti muri sono quasi tutti nascosti, ed erano due terzi del lavoro)
    const estremi = new Set(), raggi = [];
    // con un raggio limitato, anche i punti dove i muri escono dal quadrato valgono come estremi: senza, il
    // contorno tagliava di sbieco un muro lungo (l'estremo lontano sta oltre il bordo e non dà un angolo)
    const tagli = raggio > 0 ? usati.slice(0, -4).flatMap(s => traversate(s, ox - raggio, oy - raggio, ox + raggio, oy + raggio)) : [];
    for (const s of tagli.length ? usati.concat(tagli) : usati) for (let k = 0; k < 4; k += 2) {
      const px = s[k], py = s[k + 1], chiave = px + ',' + py;
      if (estremi.has(chiave)) continue;
      estremi.add(chiave);
      const a = Math.atan2(py - oy, px - ox), t = tira(a);
      raggi.push(a, t);
      if (t >= Math.hypot(px - ox, py - oy) - 0.05) raggi.push(a - EPS, tira(a - EPS), a + EPS, tira(a + EPS));
    }
    const ordine = [];
    for (let i = 0; i < raggi.length; i += 2) ordine.push(i);
    ordine.sort((i, j) => raggi[i] - raggi[j]);
    const pts = [];
    let ultimo = null;
    for (const i of ordine) {
      const a = raggi[i], t = raggi[i + 1];
      if (ultimo !== null && a - ultimo < 1e-7) continue;
      ultimo = a;
      if (t === Infinity) continue;
      pts.push(arrot(ox + Math.cos(a) * t), arrot(oy + Math.sin(a) * t));
    }
    return semplifica(pts);
  }
  /**
   * Come visuale(), ma per chi sta proprio sopra un muro o una porta chiusa (il centro del segnalino sulla linea):
   * da lì i raggi passerebbero dai due lati e si vedrebbe anche la stanza di là. Si guarda da un pelo più in qua
   * e da un pelo più in là, e vale il lato da cui si vede meno (meglio poco che la stanza dietro la porta).
   */
  function visuaSicura(ox, oy, segs, raggio) {
    const normali = [];                                   // le direzioni per staccarsi dalle linee qui sotto
    for (const s of segs) {
      // prima la prova veloce: il punto non sta nemmeno nel rettangolo del segmento (quasi sempre)
      if (ox < Math.min(s[0], s[2]) - 0.5 || ox > Math.max(s[0], s[2]) + 0.5 || oy < Math.min(s[1], s[3]) - 0.5 || oy > Math.max(s[1], s[3]) + 0.5) continue;
      const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy;
      if (!(L2 > 0)) continue;
      const t = Math.max(0, Math.min(1, ((ox - s[0]) * dx + (oy - s[1]) * dy) / L2));
      if (Math.hypot(ox - s[0] - dx * t, oy - s[1] - dy * t) >= 0.5) continue;
      const L = Math.sqrt(L2), nx = -dy / L, ny = dx / L;
      if (!normali.some(([ax, ay]) => Math.abs(ax * ny - ay * nx) < 0.02)) normali.push([nx, ny]);   // le parallele valgono una
      if (normali.length >= 3) break;
    }
    if (!normali.length) return visuale(ox, oy, segs, raggio);
    // da un'unità più in qua e più in là di ogni linea (sopra un angolo: i quattro spicchi attorno)
    let prove = [[ox, oy]];
    for (const [nx, ny] of normali) prove = prove.flatMap(([x, y]) => [[x + nx, y + ny], [x - nx, y - ny]]);
    let migliore = null, area0 = Infinity;
    for (const [x, y] of prove) {
      const poly = visuale(x, y, segs, raggio), a = area(poly);
      if (poly.length >= 6 && a < area0) { area0 = a; migliore = poly; }
    }
    return migliore || visuale(ox, oy, segs, raggio);
  }
  function area(poly) {
    let a = 0;
    for (let i = 0, n = poly.length / 2, j = n - 1; i < n; j = i++) a += poly[j * 2] * poly[i * 2 + 1] - poly[i * 2] * poly[j * 2 + 1];
    return Math.abs(a / 2);
  }
  /** Toglie i punti che stanno in linea con i vicini (sono tanti, e non servono). */
  function semplifica(q) {
    const p = [];                                   // prima via i doppioni uno dopo l'altro
    for (let i = 0; i < q.length; i += 2) {
      const k = p.length;
      if (k && Math.abs(p[k - 2] - q[i]) < 0.15 && Math.abs(p[k - 1] - q[i + 1]) < 0.15) continue;
      p.push(q[i], q[i + 1]);
    }
    while (p.length > 6 && Math.abs(p[0] - p[p.length - 2]) < 0.15 && Math.abs(p[1] - p[p.length - 1]) < 0.15) p.length -= 2;
    const n = p.length / 2;
    if (n < 4) return p;
    // un punto si toglie solo se lui e tutti quelli già tolti dopo l'ultimo tenuto stanno sulla linea fra
    // l'ultimo tenuto e il prossimo. Prima ognuno si confrontava con i vicini di partenza: due punti quasi
    // uguali (l'estremo di un muro e il raggio appena accanto) si toglievano tutti e due, e il contorno
    // tagliava l'angolo: oltre lo spigolo restava un triangolino di vista (e con un buco fra due muri, uno spicchio enorme).
    const fuori = (ax, ay, cx, cy, bx, by) => Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) > 0.05 * Math.hypot(cx - ax, cy - ay);
    // si parte dal punto più lontano dalla media (un vero angolo: quello resta di sicuro)
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += p[i * 2]; my += p[i * 2 + 1]; }
    mx /= n; my /= n;
    let s0 = 0, d0 = -1;
    for (let i = 0; i < n; i++) { const d = Math.hypot(p[i * 2] - mx, p[i * 2 + 1] - my); if (d > d0) { d0 = d; s0 = i; } }
    const out = [p[s0 * 2], p[s0 * 2 + 1]];
    let tolti = [];
    for (let j = 1; j < n; j++) {
      const i = (s0 + j) % n, c = (s0 + j + 1) % n;
      const ax = out[out.length - 2], ay = out[out.length - 1], cx = p[c * 2], cy = p[c * 2 + 1];
      const cand = [...tolti, i];
      if (tolti.length > 64 || cand.some(k => fuori(ax, ay, cx, cy, p[k * 2], p[k * 2 + 1]))) { out.push(p[i * 2], p[i * 2 + 1]); tolti = []; }
      else tolti.push(i);
    }
    return out.length >= 6 ? out : p;
  }

  function dentro(poly, x, y) {
    let on = false;
    for (let i = 0, n = poly.length / 2, j = n - 1; i < n; j = i++) {
      const xi = poly[i * 2], yi = poly[i * 2 + 1], xj = poly[j * 2], yj = poly[j * 2 + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) on = !on;
    }
    return on;
  }

  /**
   * Una distanza scritta come viene: «60», «60 ft», «18 m», «scurovisione 120», «12 caselle», «no».
   * Senza unità vale quella della campagna (unita: 'ft' o 'm', come il righello). → { caselle, ok }
   * (ok = false se non si capisce: chi scrive vede un avviso sotto il campo).
   */
  function leggiDistanza(testo, unita) {
    const t = String(testo == null ? '' : testo).trim().toLowerCase();
    if (!t || /^(no|nessuna|niente|none|-|—|0)$/.test(t)) return { caselle: 0, ok: true };
    const m = t.match(/(\d+(?:[.,]\d+)?)\s*(m\b|mt\b|metri|metres?|meters?|ft\b|feet|foot|piedi|'|caselle|quadretti|squares?)?/);
    if (!m) return { caselle: 0, ok: false };
    const v = parseFloat(m[1].replace(',', '.'));
    const u = m[2] ? (/^(m|mt|metri|metre|meter)/.test(m[2]) ? 'm' : /^(caselle|quadretti|square)/.test(m[2]) ? 'c' : 'ft') : (unita === 'm' ? 'm' : 'ft');
    const caselle = u === 'c' ? v : u === 'm' ? v / 1.5 : v / 5;
    return { caselle: Math.max(0, Math.min(200, caselle)), ok: true };
  }

  /**
   * Scurovisione dalla scheda, in caselle (0 = niente). Prima il campo «Scurovisione» (scuroV), poi le
   * parole «scurovisione / darkvision» in Visione, tratti e sensi (anche i mostri importati), poi la
   * vecchia casella (= 60 ft).
   */
  function scurovisione(f, unita) {
    if (!f || typeof f !== 'object') return 0;
    if (f.scuroV != null && String(f.scuroV).trim() !== '') return leggiDistanza(f.scuroV, unita).caselle;
    const testi = [f.vision, f.racial, f.traits, f.features, f.sensi].filter(Boolean).map(String);
    for (const t of testi) {
      const m = t.match(/(?:scurovisione|darkvision|vista\s+nel\s+buio)[^\d\n]{0,12}(\d+(?:[.,]\d+)?\s*(?:m\b|metri|ft\b|feet|piedi|')?)/i);
      if (m) return leggiDistanza(m[1], /m\b|metri/i.test(m[1]) ? 'm' : 'ft').caselle;
    }
    return f.darkv === true || f.darkv === 'true' || f.darkv === 1 || f.darkv === '1' ? 12 : 0;     // 60 ft
  }

  // ---------- Passaggi: due tratti lontani che si comportano come se fossero attaccati ----------
  /** La trasformazione che porta il tratto «da» sul tratto «a» (spostamento, rotazione, scala): (x, y) → [x, y]. */
  function trasforma(da, a) {
    const ux = da[2] - da[0], uy = da[3] - da[1], vx = a[2] - a[0], vy = a[3] - a[1];
    const L = ux * ux + uy * uy || 1;
    const c = (ux * vx + uy * vy) / L, s = (ux * vy - uy * vx) / L;           // rotazione per scala
    return (x, y) => { const dx = x - da[0], dy = y - da[1]; return [a[0] + c * dx - s * dy, a[1] + s * dx + c * dy]; };
  }
  /** I due versi di un passaggio: entrando da a si esce da b, e viceversa. */
  const versi = p => [[p.a, p.b], [p.b, p.a]];
  /**
   * Quanto del tratto t si vede da (ox, oy), che ha davanti il poligono poly: [t0, t1] (da 0 a 1), oppure null.
   * Si provano dei punti lungo il tratto, appena dalla parte di chi guarda.
   */
  function trattoVisto(t, ox, oy, poly) {
    const dx = t[2] - t[0], dy = t[3] - t[1], L = Math.hypot(dx, dy) || 1;
    const lato = Math.sign(dx * (oy - t[1]) - dy * (ox - t[0]));
    if (!lato) return null;
    const nx = -dy / L * lato * 1.5, ny = dx / L * lato * 1.5, N = 24;
    let t0 = Infinity, t1 = -Infinity;
    for (let i = 0; i <= N; i++) {
      const k = i / N, kk = Math.min(1 - 0.02, Math.max(0.02, k));
      if (dentro(poly, t[0] + dx * kk + nx, t[1] + dy * kk + ny)) { t0 = Math.min(t0, k); t1 = Math.max(t1, k); }
    }
    return t1 > t0 ? [t0, t1] : null;
  }
  /**
   * Quello che si vede guardando dentro il tratto «uscita» da (ex, ey), che sta dalla parte opposta: solo i raggi
   * che passano per il tratto, e solo da lì in poi (quello che c'è fra chi guarda e il tratto non conta).
   */
  // i segmenti senza il tratto d'uscita e i muri che ci stanno sopra (i raggi partono proprio da lì)
  const senzaUscita = new WeakMap();
  function segsOltre(segs, usc) {
    let m = senzaUscita.get(segs);
    if (!m) { m = new Map(); senzaUscita.set(segs, m); }
    const chiave = usc.join(',');
    let out = m.get(chiave);
    if (!out) { out = segs.filter(s => !copre({ x1: s[0], y1: s[1], x2: s[2], y2: s[3] }, usc)); m.set(chiave, out); }
    return out;
  }
  function oltre(ex, ey, uscita, segs, usc, passa, tagli) {
    const [x1, y1, x2, y2] = uscita;
    const a1 = Math.atan2(y1 - ey, x1 - ex);
    let ampio = Math.atan2(y2 - ey, x2 - ex) - a1;
    while (ampio > Math.PI) ampio -= 2 * Math.PI;
    while (ampio <= -Math.PI) ampio += 2 * Math.PI;
    let da = a1;
    if (ampio < 0) { da = a1 + ampio; ampio = -ampio; }
    if (ampio < 1e-5 || ampio > Math.PI - 1e-5) return null;
    const usati = usc ? segsOltre(segs, usc) : segs;
    const angoli = [da + 1e-6, da + ampio - 1e-6];
    const aggiungi = (px, py) => {
      let k = Math.atan2(py - ey, px - ex) - da;
      while (k < 0) k += 2 * Math.PI;
      while (k >= 2 * Math.PI) k -= 2 * Math.PI;
      if (k > 0 && k < ampio) for (const e of [-EPS, 0, EPS]) if (k + e > 0 && k + e < ampio) angoli.push(da + k + e);
    };
    for (const s of usati) { aggiungi(s[0], s[1]); aggiungi(s[2], s[3]); }
    for (const [px, py] of tagli || []) aggiungi(px, py);        // dove, sul tratto d'ingresso, la vista comincia o finisce
    angoli.sort((p, q) => p - q);
    const indice = usati.length > 48 ? indiceDi(usati) : null;
    const sx = x2 - x1, sy = y2 - y1, pts = [];
    const ux = usc ? usc[2] - usc[0] : sx, uy = usc ? usc[3] - usc[1] : sy, uL2 = ux * ux + uy * uy || 1;
    let primo = null, ultimo = null;
    for (const a of angoli) {
      const dx = Math.cos(a), dy = Math.sin(a);
      const den = dx * sy - dy * sx;
      if (Math.abs(den) < 1e-12) continue;
      const tb = ((x1 - ex) * sy - (y1 - ey) * sx) / den;              // dove il raggio passa il tratto
      if (!(tb > 0)) continue;
      const sul = [ex + dx * tb, ey + dy * tb];
      if (!primo) primo = sul;
      ultimo = sul;
      // da quel punto del tratto chi guarda vede davvero? (una colonna davanti al passaggio ne copre un pezzo)
      if (passa && usc && !passa(((sul[0] - usc[0]) * ux + (sul[1] - usc[1]) * uy) / uL2)) { pts.push(arrot(sul[0]), arrot(sul[1])); continue; }
      // il raggio riparte dal tratto stesso (non mezza unità più in là: sull'angolo con un muro partiva già oltre il muro)
      const t = indice ? primoIncrocio(indice, sul[0], sul[1], dx, dy) : piuVicino(usati, sul[0], sul[1], dx, dy);
      if (t === Infinity) continue;
      pts.push(arrot(sul[0] + dx * t), arrot(sul[1] + dy * t));
    }
    if (!primo || pts.length < 2) return null;
    return semplifica([arrot(primo[0]), arrot(primo[1]), ...pts, arrot(ultimo[0]), arrot(ultimo[1])]);
  }
  /**
   * Per chi guarda da (ox, oy) con davanti poly: le viste attraverso i passaggi che ha davanti.
   * → [{ x, y, poly }] dove (x, y) è il punto «di là» che corrisponde a chi guarda (serve per le distanze).
   * Un tratto coperto da un muro si attraversa solo dal suo lato aperto: dall'altro è un muro.
   */
  function attraverso(luce, ox, oy, poly, segs, maxD) {
    const out = [];
    for (const p of (luce && luce.passaggi) || []) for (const [ing, usc] of versi(p)) {
      if (maxD > 0) {
        const dx = ing[2] - ing[0], dy = ing[3] - ing[1], L2 = dx * dx + dy * dy || 1;
        const k = Math.max(0, Math.min(1, ((ox - ing[0]) * dx + (oy - ing[1]) * dy) / L2));
        if (Math.hypot(ox - (ing[0] + k * dx), oy - (ing[1] + k * dy)) > maxD) continue;
      }
      const lato = latoDi(ing, ox, oy), aperto = apertoDi(luce, p, ing);
      if (!lato || (aperto && lato !== aperto)) continue;
      const tv = trattoVisto(ing, ox, oy, poly);
      if (!tv) continue;
      const T = trasforma(ing, usc), pt = k => T(ing[0] + (ing[2] - ing[0]) * k, ing[1] + (ing[3] - ing[1]) * k);
      const [ex, ey] = T(ox, oy);
      // i punti del tratto d'ingresso, appena dalla parte di chi guarda: si vedono?
      const dx = ing[2] - ing[0], dy = ing[3] - ing[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * lato * 1.5, ny = dx / L * lato * 1.5;
      const passa = k => { const kk = Math.min(1, Math.max(0, k)); return dentro(poly, ing[0] + dx * kk + nx, ing[1] + dy * kk + ny); };
      // dove il contorno della vista taglia il tratto: lì la vista di là comincia o finisce
      const tagli = [];
      for (let i = 0, n = poly.length / 2, j = n - 1; i < n; j = i++) {
        const s = [poly[j * 2], poly[j * 2 + 1], poly[i * 2], poly[i * 2 + 1]];
        const qx = ing[0] + nx, qy = ing[1] + ny, ex2 = s[2] - s[0], ey2 = s[3] - s[1], den = dx * ey2 - dy * ex2;
        if (Math.abs(den) < 1e-12) continue;
        const k = ((s[0] - qx) * ey2 - (s[1] - qy) * ex2) / den, u = ((s[0] - qx) * dy - (s[1] - qy) * dx) / den;
        if (k > tv[0] - 0.05 && k < tv[1] + 0.05 && u >= 0 && u <= 1) tagli.push(pt(k));
      }
      const poli = oltre(ex, ey, [...pt(tv[0]), ...pt(tv[1])], segs, usc, passa, tagli);
      if (poli && poli.length >= 6) out.push({ x: arrot(ex), y: arrot(ey), poly: poli });
    }
    return out;
  }
  /** C'è un tratto di passaggio entro la distanza R da (x, y)? */
  function vicinoAPassaggio(luce, x, y, R) {
    for (const p of (luce && luce.passaggi) || []) for (const t of [p.a, p.b]) {
      const dx = t[2] - t[0], dy = t[3] - t[1], L2 = dx * dx + dy * dy || 1;
      const k = Math.max(0, Math.min(1, ((x - t[0]) * dx + (y - t[1]) * dy) / L2));
      if (Math.hypot(x - (t[0] + k * dx), y - (t[1] + k * dy)) <= R) return true;
    }
    return false;
  }
  /**
   * Il tratto da (ax, ay) a (bx, by) attraversa un passaggio? → { t, x, y, uscita } con (x, y) dove si
   * arriva dall'altra parte (il punto b portato oltre), oppure null. Conta il primo che si incontra.
   */
  function salto(luce, ax, ay, bx, by) {
    let best = null;
    for (const p of (luce && luce.passaggi) || []) for (const [ing, usc] of versi(p)) {
      const w = { x1: ing[0], y1: ing[1], x2: ing[2], y2: ing[3] };
      if (!taglia(w, ax, ay, bx, by)) continue;
      const aperto = apertoDi(luce, p, ing);                         // coperto da un muro: dal lato chiuso non si passa
      if (aperto && latoDi(ing, ax, ay) !== aperto) continue;
      const d = (bx - ax) * (w.y2 - w.y1) - (by - ay) * (w.x2 - w.x1);
      const t = ((w.x1 - ax) * (w.y2 - w.y1) - (w.y1 - ay) * (w.x2 - w.x1)) / d;
      if (best && best.t <= t) continue;
      const T = trasforma(ing, usc), [x, y] = T(bx, by);
      best = { t, x, y, id: p.id, prima: [ax + (bx - ax) * t, ay + (by - ay) * t], dopo: T(ax + (bx - ax) * t, ay + (by - ay) * t), T };
    }
    return best;
  }

  // ---------- I muri disegnati si vedono in tutto il loro spessore ----------
  // La linea che ferma vista e luce sta in mezzo al muro disegnato: se ne vedrebbe solo metà. Dove un muro con
  // uno spessore si vede, si aggiungono al poligono delle «facce»: i pezzetti fino alla sua faccia di là (solo
  // lo spessore del muro, mai oltre la sua fine, e solo nei tratti in vista). Valgono per il disegno: quali
  // segnalini e porte si vedono lo decide sempre il poligono fino alla linea di mezzo.
  const ORLO = 0.045;                                        // il contorno disegnato attorno al muro
  const ANTA = 0.155;                                        // metà dello spessore del battente disegnato (luce.js)
  function muriSpessi(luce, cs) {
    return (luce.muri || []).filter(w => w.sp > 0 && !(w.porta && w.aperta))
      .map(w => {
      // di una porta disegnata dal tavolo, chiusa, si scopre solo il battente: oltre c'è il vano, che è «dietro»
      const h = w.porta && w.disegnata ? Math.min(w.sp / 2 + ORLO, ANTA) : w.sp / 2 + ORLO;
      return { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, h: h * cs };
    });
  }
  const giro = q => { let a = 0; for (let i = 0, n = q.length / 2, j = n - 1; i < n; j = i++) a += q[j * 2] * q[i * 2 + 1] - q[i * 2] * q[j * 2 + 1]; return a; };
  // le facce di un poligono: «su» oltre la linea (dalla parte opposta a chi guarda), «giu» di qua (quando vale()
  // dice di no: per le luci, vedi vista). Girate tutte come il poligono, così il canvas le unisce senza buchi
  function facce(poly, ox, oy, muri, vale) {
    const out = { su: [], giu: [] };
    if (!muri.length) return out;
    const lati = [];                                       // i lati del poligono, spezzati dove comincia e finisce un muro
    for (let i = 0, n = poly.length; i < n; i += 2) {
      const ax = poly[i], ay = poly[i + 1], bx = poly[(i + 2) % n], by = poly[(i + 3) % n];
      const L = Math.hypot(bx - ax, by - ay);
      if (L < 0.2) continue;
      const ux = (bx - ax) / L, uy = (by - ay) / L, occhio = ux * (oy - ay) - uy * (ox - ax);
      const tratti = [];
      if (Math.abs(occhio) > 1.5) for (const w of muri) {
        if (Math.abs(ux * (w.y1 - ay) - uy * (w.x1 - ax)) > 1 || Math.abs(ux * (w.y2 - ay) - uy * (w.x2 - ax)) > 1) continue;
        const s = (w.x1 - ax) * ux + (w.y1 - ay) * uy, e = (w.x2 - ax) * ux + (w.y2 - ay) * uy;
        const da = Math.max(0, Math.min(s, e)), a = Math.min(L, Math.max(s, e));
        if (a - da > 0.2) tratti.push([da, a, w.h]);
      }
      const tagli = [...new Set([0, L, ...tratti.flatMap(t => [t[0], t[1]])])].sort((p, q) => p - q);
      for (let k = 0; k + 1 < tagli.length; k++) {
        const s = tagli[k], e = tagli[k + 1], m = (s + e) / 2;
        if (e - s < 0.2) continue;
        let h = 0;
        for (const t of tratti) if (m > t[0] && m < t[1]) h = Math.max(h, t[2]);
        const lato = occhio > 0 ? 1 : -1;
        const nx = uy * lato, ny = -ux * lato;            // dalla parte opposta a chi guarda
        const giu = !!(h && vale && !vale(ax + ux * s, ay + uy * s, ux * (e - s), uy * (e - s), nx, ny));
        if (giu) h = Math.min(h, Math.abs(occhio));
        lati.push({ x: ax + ux * s, y: ay + uy * s, x2: ax + ux * e, y2: ay + uy * e, ux, uy, h, giu, dx: nx * (giu ? -h : h), dy: ny * (giu ? -h : h) });
      }
    }
    const verso = giro(poly) < 0 ? -1 : 1;
    // c'è un muro che da (x, y) va avanti nella direzione (ux, uy)?
    const prosegue = (x, y, ux, uy) => muri.some(w => {
      const px = x + ux * 3, py = y + uy * 3, ex = w.x2 - w.x1, ey = w.y2 - w.y1, t = ((px - w.x1) * ex + (py - w.y1) * ey) / (ex * ex + ey * ey);
      return t >= 0 && t <= 1 && Math.hypot(px - w.x1 - ex * t, py - w.y1 - ey * t) < 1;
    });
    const metti = (l, q) => {
      if (giro(q) * verso < 0) for (let i = 0, j = q.length - 2; i < j; i += 2, j -= 2) [q[i], q[i + 1], q[j], q[j + 1]] = [q[j], q[j + 1], q[i], q[i + 1]];
      (l.giu ? out.giu : out.su).push(q.map(arrot));
    };
    for (let i = 0; i < lati.length; i++) {
      const p = lati[(i + lati.length - 1) % lati.length], q = lati[i];
      if (!q.h) continue;
      metti(q, [q.x, q.y, q.x2, q.y2, q.x2 + q.dx, q.y2 + q.dy, q.x + q.dx, q.y + q.dy]);
      // l'angolo fra due muri: lo spicchio fra le due facce, tondo come è disegnato il muro (quadrato dove uno
      // dei due prosegue dritto oltre l'incrocio: lì il muro disegnato non ha l'angolo tondo)
      const den = p.ux * q.uy - p.uy * q.ux;
      if (!p.h || p.giu !== q.giu || Math.abs(den) < 0.3 || Math.hypot(p.x2 - q.x, p.y2 - q.y) > 0.5) continue;
      if (prosegue(q.x, q.y, -q.ux, -q.uy) || prosegue(q.x, q.y, p.ux, p.uy)) { metti(q, [q.x, q.y, q.x + p.dx, q.y + p.dy, q.x + p.dx + q.dx, q.y + p.dy + q.dy, q.x + q.dx, q.y + q.dy]); continue; }
      const da = Math.atan2(p.dy, p.dx), r0 = Math.hypot(p.dx, p.dy), r1 = Math.hypot(q.dx, q.dy);
      const ampio = Math.atan2(p.dx * q.dy - p.dy * q.dx, p.dx * q.dx + p.dy * q.dy), arco = [q.x, q.y];
      for (let k = 0; k <= 6; k++) { const g = da + ampio * k / 6, r = r0 + (r1 - r0) * k / 6; arco.push(q.x + Math.cos(g) * r, q.y + Math.sin(g) * r); }
      metti(q, arco);
    }
    return out;
  }

  /**
   * La vista del party: per ogni segnalino del party (occhi = [{x, y, scuro}], scuro in caselle)
   * il suo poligono; per ogni luce (anche quelle portate dai segnalini) il suo poligono, ma solo se
   * può illuminare qualcosa che il party vede.
   */
  function vista(luce, board, cella, occhi, luciSegnalini) {
    const segs = segmenti(luce, board);
    const cs = cella > 0 ? cella : 50;
    const out = { amb: luce.ambiente, occhi: [], luci: [] };
    const scatola = poly => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); y0 = Math.min(y0, poly[i + 1]); y1 = Math.max(y1, poly[i + 1]); }
      return [x0, y0, x1, y1];
    };
    const conPassaggi = !!(luce.passaggi && luce.passaggi.length);
    const spessi = muriSpessi(luce, cs);
    for (const o of occhi) {
      const poly = visuaSicura(o.x, o.y, segs), scuro = arrot((o.scuro || 0) * cs), su = facce(poly, o.x, o.y, spessi).su;
      out.occhi.push({ x: arrot(o.x), y: arrot(o.y), scuro, poly, ...(su.length ? { facce: su } : {}), box: scatola(su.length ? poly.concat(...su) : poly) });
      // attraverso i passaggi: un «occhio» in più dall'altra parte (v = non è un segnalino vero)
      if (conPassaggi) for (const q of attraverso(luce, o.x, o.y, poly, segs)) out.occhi.push({ x: q.x, y: q.y, scuro, poly: q.poly, box: scatola(q.poly), v: 1 });
    }
    const tutte = [...(luce.luci || []), ...(luciSegnalini || [])];
    const utile = (x, y, R) => out.occhi.some(o => x + R >= o.box[0] && x - R <= o.box[2] && y + R >= o.box[1] && y - R <= o.box[3]);
    for (const l of tutte) {
      const R = (l.r + l.rf) * cs;
      if (!(R > 0)) continue;
      // m = luce che fa ombre nuove (di un segnalino, aggiunta al tavolo o spostata): quelle del map maker le hanno già dipinte
      const luce1 = { r: arrot(l.r * cs), rf: arrot(l.rf * cs), col: l.col, ...(l.fissa ? {} : { m: 1 }) };
      // la luce si calcola solo se illumina qualcosa che il party vede, o se arriva a un passaggio
      // (attraverso() guarda solo i passaggi entro R): le altre, lontane, non costano niente
      const poly = utile(l.x, l.y, R) || (conPassaggi && vicinoAPassaggio(luce, l.x, l.y, R)) ? visuaSicura(l.x, l.y, segs, R + 1) : null;
      // un muro prende tutto la luce della faccia che si guarda: la luce di chi è dalla stessa parte di un occhio
      // arriva anche alla faccia di là; quella della stanza accanto (nessun occhio che veda quel lato) si ferma
      // alla sua faccia del muro, se no chi sta al buio capirebbe che di là c'è una luce
      const conChiGuarda = (x, y, dx, dy, nx, ny) => out.occhi.some(o => [0.1, 0.5, 0.9].some(t => dentro(o.poly, x + dx * t - nx * 2, y + dy * t - ny * 2)));
      if (poly && utile(l.x, l.y, R)) {
        const f = facce(poly, l.x, l.y, spessi, conChiGuarda);
        out.luci.push({ x: arrot(l.x), y: arrot(l.y), ...luce1, poly, ...(f.su.length ? { facce: f.su } : {}), ...(f.giu.length ? { togli: f.giu } : {}) });
      }
      // la luce che passa per un passaggio illumina anche dall'altra parte
      if (poly && conPassaggi) for (const q of attraverso(luce, l.x, l.y, poly, segs, R)) if (utile(q.x, q.y, R)) out.luci.push({ x: q.x, y: q.y, ...luce1, poly: q.poly });
    }
    return out;
  }

  /** Le stesse luci «nuove» (vedi vista) con il loro poligono, senza bisogno di chi guarda: per le ombre di chi conduce. */
  function luciMobili(luce, board, cella, luciSegnalini) {
    const segs = segmenti(luce, board), cs = cella > 0 ? cella : 50;
    return [...(luce.luci || []).filter(l => !l.fissa), ...(luciSegnalini || [])].filter(l => l.r + l.rf > 0).map(l => (
      { x: arrot(l.x), y: arrot(l.y), r: arrot(l.r * cs), rf: arrot(l.rf * cs), poly: visuaSicura(l.x, l.y, segs, (l.r + l.rf) * cs + 1), m: 1 }));
  }

  /** Gli oggetti che fanno ombra con le luci nuove: con «vedi», solo quelli che il party vede adesso. */
  function oggettiInLuce(luci, ombre, vedi) {
    const mobili = luci.filter(l => l.m);
    return (ombre || []).filter(o => {
      const q = Math.max(o.w, o.h) / 2;
      if (!mobili.some(l => Math.hypot(o.x - l.x, o.y - l.y) < l.r + l.rf + q)) return false;
      return !vedi || [[0, 0], [-q, 0], [q, 0], [0, -q], [0, q]].some(([dx, dy]) => vedi(o.x + dx, o.y + dy));
    });
  }

  /** Un punto della mappa si vede? (sta nella visuale di qualcuno, ed è illuminato o c'è la scurovisione) */
  function visibile(v, x, y) {
    for (const o of v.occhi) {
      if (!dentro(o.poly, x, y)) continue;
      if (v.amb !== 'buio') return true;
      if (o.scuro > 0 && Math.hypot(x - o.x, y - o.y) <= o.scuro) return true;
      for (const l of v.luci) if (Math.hypot(x - l.x, y - l.y) <= l.r + l.rf && dentro(l.poly, x, y)) return true;
    }
    return false;
  }

  // ---------- Il «già visto»: una griglia fine sopra la mappa (4 quadretti per casella) ----------
  /** Colora nella griglia (Uint8Array) i quadretti il cui centro sta nel poligono: per righe, senza provare punto per punto. */
  function riempi(g, poly, val, circ, senza) {
    const { x, y, q, cols, rows, d } = g, n = poly.length / 2;
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { y0 = Math.min(y0, poly[i * 2 + 1]); y1 = Math.max(y1, poly[i * 2 + 1]); }
    const r0 = Math.max(0, Math.floor((y0 - y) / q)), r1 = Math.min(rows - 1, Math.ceil((y1 - y) / q));
    for (let r = r0; r <= r1; r++) {
      const cy = y + (r + 0.5) * q, xs = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const yi = poly[i * 2 + 1], yj = poly[j * 2 + 1];
        if ((yi > cy) !== (yj > cy)) xs.push(poly[i * 2] + (cy - yi) * (poly[j * 2] - poly[i * 2]) / (yj - yi));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - x) / q - 0.5)), c1 = Math.min(cols - 1, Math.floor((xs[k + 1] - x) / q - 0.5));
        for (let c = c0; c <= c1; c++) {
          if (circ && Math.hypot(x + (c + 0.5) * q - circ[0], cy - circ[1]) > circ[2]) continue;
          if (senza && senza.some(q2 => dentro(q2, x + (c + 0.5) * q, cy))) continue;
          d[r * cols + c] = val;
        }
      }
    }
  }
  // 8 quadretti per lato di casella (erano 4: il «già visto» veniva a scalini ben visibili)
  function griglia(board, cella) {
    const q = Math.max(4, (cella > 0 ? cella : 50) / 8);
    const cols = Math.max(1, Math.min(2400, Math.ceil(board.w / q))), rows = Math.max(1, Math.min(2400, Math.ceil(board.h / q)));
    return { x: board.x, y: board.y, q, cols, rows, d: new Uint8Array(cols * rows) };
  }
  /** Un «già visto» salvato con un'altra griglia (le campagne di prima, o la mappa ridimensionata) portato su g. */
  function ricampiona(salvato, g) {
    const { x, y, q, cols, rows } = salvato || {};
    if (!(q > 0 && cols > 0 && rows > 0)) return false;
    const vecchio = espandi(salvato.rle, cols * rows);
    let qualcosa = false;
    for (let r = 0; r < g.rows; r++) {
      const vr = Math.floor((g.y + (r + 0.5) * g.q - y) / q);
      if (vr < 0 || vr >= rows) continue;
      for (let c = 0; c < g.cols; c++) {
        const vc = Math.floor((g.x + (c + 0.5) * g.q - x) / q);
        if (vc >= 0 && vc < cols && vecchio[vr * cols + vc]) { g.d[r * g.cols + c] = 1; qualcosa = true; }
      }
    }
    return qualcosa;
  }
  /** Aggiunge al «già visto» quello che il party vede adesso. */
  function segnaVisto(g, v) {
    const t = griglia({ x: g.x, y: g.y, w: g.cols * g.q, h: g.rows * g.q }, g.q * 8);
    for (const o of v.occhi) {
      const vede = (g2, circ) => { for (const p of [o.poly, ...(o.facce || [])]) riempi(g2, p, 1, circ); };
      if (v.amb !== 'buio') { vede(t); continue; }
      const tmp = { ...t, d: new Uint8Array(t.d.length) };
      if (o.scuro > 0) vede(tmp, [o.x, o.y, o.scuro]);
      for (const l of v.luci) for (const p of [l.poly, ...(l.facce || [])]) riempi(tmp, p, 1, [l.x, l.y, l.r + l.rf], l.togli);
      // solo quello che sta anche nella visuale di questo segnalino
      const vis = { ...t, d: new Uint8Array(t.d.length) };
      vede(vis);
      for (let i = 0; i < t.d.length; i++) if (tmp.d[i] && vis.d[i]) t.d[i] = 1;
    }
    let cambiato = false;
    for (let i = 0; i < g.d.length; i++) if (t.d[i] && !g.d[i]) { g.d[i] = 1; cambiato = true; }
    return cambiato;
  }
  /** Griglia → testo corto: le lunghezze delle file di 0 e di 1, alternate, partendo dagli 0. */
  function comprimi(d) {
    const out = []; let cur = 0, n = 0;
    for (let i = 0; i < d.length; i++) { const v = d[i] ? 1 : 0; if (v === cur) n++; else { out.push(n); cur = v; n = 1; } }
    out.push(n);
    return out.join('.');
  }
  function espandi(s, len) {
    const d = new Uint8Array(len); let i = 0, v = 0;
    for (const k of String(s || '').split('.')) { const n = +k || 0; if (v) d.fill(1, i, Math.min(len, i + n)); i += n; v ^= 1; }
    return d;
  }

  /** Il tratto da (ax,ay) a (bx,by) attraversa un muro o una porta chiusa? */
  /** Il tratto da (ax,ay) a (bx,by) taglia il muro w? */
  function taglia(w, ax, ay, bx, by) {
    const d = (bx - ax) * (w.y2 - w.y1) - (by - ay) * (w.x2 - w.x1);
    if (Math.abs(d) < 1e-9) return false;
    const t = ((w.x1 - ax) * (w.y2 - w.y1) - (w.y1 - ay) * (w.x2 - w.x1)) / d;
    const u = ((w.x1 - ax) * (by - ay) - (w.y1 - ay) * (bx - ax)) / d;
    return t > 1e-6 && t <= 1 && u >= 0 && u <= 1;
  }

  /**
   * Il percorso più breve sulla griglia da (ax,ay) a (bx,by), girando attorno a muri e porte chiuse (le porte
   * aperte si passano). Si va anche in diagonale, e ogni passo vale una casella (la regola base del 5e).
   * max: oltre quante caselle non serve cercare. → { caselle, punti: [x, y, …] } oppure null (non ci si arriva).
   */
  /** Il rettangolo su cui contare le caselle: quello di gioco, allargato perché le caselle partano
   *  dall'origine della griglia (spostata di grid.ox, grid.oy per combaciare con quella della mappa). */
  function rettangoloGriglia(board, grid) {
    const b = board || { x: 0, y: 0, w: 1000, h: 1000 }, cs = grid && +grid.size > 0 ? +grid.size : 50;
    const ox = ((((grid && +grid.ox) || 0) % cs) + cs) % cs, oy = ((((grid && +grid.oy) || 0) % cs) + cs) % cs;
    if (!ox && !oy) return b;
    return { x: b.x + ox - (ox ? cs : 0), y: b.y + oy - (oy ? cs : 0), w: b.w + (ox ? cs : 0), h: b.h + (oy ? cs : 0) };
  }
  function percorso(luce, board, cella, ax, ay, bx, by, max) {
    const cs = cella > 0 ? cella : 50, lim = max >= 0 ? max : Infinity;
    const muri = ((luce && luce.muri) || []).filter(w => !(w.porta && w.aperta));
    const b = board || { x: 0, y: 0, w: 1000, h: 1000 };
    const cols = Math.max(1, Math.ceil(b.w / cs)), rows = Math.max(1, Math.ceil(b.h / cs));
    const fuori = (x, y) => x < b.x || y < b.y || x > b.x + b.w || y > b.y + b.h;
    const cheb = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / cs;
    if (fuori(ax, ay) || fuori(bx, by) || cols * rows > 250000) {          // fuori dalla griglia: la linea retta
      // (anche qui conta il massimo: altrimenti bastava portarlo fuori dalla mappa per andare lontano quanto si vuole)
      return muri.some(w => taglia(w, ax, ay, bx, by)) || Math.round(cheb) > lim ? null : { caselle: Math.round(cheb), punti: [ax, ay, bx, by] };
    }
    const cella0 = (x, y) => [Math.min(cols - 1, Math.floor((x - b.x) / cs)), Math.min(rows - 1, Math.floor((y - b.y) / cs))];
    const [c0, r0] = cella0(ax, ay), [c1, r1] = cella0(bx, by);
    if (c0 === c1 && r0 === r1) return muri.some(w => taglia(w, ax, ay, bx, by)) ? null : { caselle: 0, punti: [ax, ay, bx, by] };
    // i muri divisi per casella (ognuno in quelle che il suo rettangolo tocca)
    const perCella = new Map();
    for (const w of muri) {
      const x0 = Math.floor((Math.min(w.x1, w.x2) - b.x) / cs) - 1, x1 = Math.floor((Math.max(w.x1, w.x2) - b.x) / cs) + 1;
      const y0 = Math.floor((Math.min(w.y1, w.y2) - b.y) / cs) - 1, y1 = Math.floor((Math.max(w.y1, w.y2) - b.y) / cs) + 1;
      for (let r = Math.max(0, y0); r <= Math.min(rows - 1, y1); r++) for (let c = Math.max(0, x0); c <= Math.min(cols - 1, x1); c++) {
        const k = r * cols + c; (perCella.get(k) || perCella.set(k, []).get(k)).push(w);
      }
    }
    const centro = (c, r) => [b.x + (c + 0.5) * cs, b.y + (r + 0.5) * cs];
    const bloccato = (c, r, c2, r2, pa, pb) => {
      const [x1, y1] = pa || centro(c, r), [x2, y2] = pb || centro(c2, r2);
      for (const k of new Set([r * cols + c, r2 * cols + c2, r * cols + c2, r2 * cols + c])) for (const w of perCella.get(k) || []) if (taglia(w, x1, y1, x2, y2)) return true;
      return false;
    };
    // dal punto vero di partenza al centro della sua casella (e così all'arrivo): anche lì non si passa un muro
    if (bloccato(c0, r0, c0, r0, [ax, ay], centro(c0, r0)) || bloccato(c1, r1, c1, r1, centro(c1, r1), [bx, by])) return null;
    const N = cols * rows, g = new Float64Array(N).fill(Infinity), da = new Int32Array(N).fill(-1), chiuso = new Uint8Array(N);
    const h = k => Math.max(Math.abs((k % cols) - c1), Math.abs(Math.floor(k / cols) - r1));
    const coda = [];                                                        // mucchio binario su f = g + h
    const metti = (k, f) => { coda.push([f, k]); let i = coda.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (coda[p][0] <= coda[i][0]) break; [coda[p], coda[i]] = [coda[i], coda[p]]; i = p; } };
    const togli = () => { const top = coda[0], last = coda.pop(); if (coda.length) { coda[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < coda.length && coda[l][0] < coda[m][0]) m = l; if (r < coda.length && coda[r][0] < coda[m][0]) m = r; if (m === i) break; [coda[m], coda[i]] = [coda[i], coda[m]]; i = m; } } return top; };
    const s0 = r0 * cols + c0, s1 = r1 * cols + c1;
    g[s0] = 0; metti(s0, h(s0));
    while (coda.length) {
      const [, k] = togli();
      if (chiuso[k]) continue;
      chiuso[k] = 1;
      if (k === s1) break;
      if (g[k] + h(k) > lim) break;                                         // oltre il massimo: inutile continuare
      const c = k % cols, r = Math.floor(k / cols);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const cn = c + dx, rn = r + dy;
        if (cn < 0 || rn < 0 || cn >= cols || rn >= rows) continue;
        const kn = rn * cols + cn;
        if (chiuso[kn] || g[k] + 1 >= g[kn]) continue;
        if (bloccato(c, r, cn, rn)) continue;
        g[kn] = g[k] + 1; da[kn] = k; metti(kn, g[kn] + h(kn));
      }
    }
    if (!Number.isFinite(g[s1]) || g[s1] > lim) return null;
    const punti = [bx, by];
    for (let k = da[s1]; k >= 0 && k !== s0; k = da[k]) { const [x, y] = centro(k % cols, Math.floor(k / cols)); punti.unshift(x, y); }
    punti.unshift(ax, ay);
    return { caselle: g[s1], punti };
  }

  function attraversa(luce, ax, ay, bx, by) {
    for (const w of (luce && luce.muri) || []) {
      if (w.porta && w.aperta) continue;
      const d = (bx - ax) * (w.y2 - w.y1) - (by - ay) * (w.x2 - w.x1);
      if (Math.abs(d) < 1e-9) continue;
      const t = ((w.x1 - ax) * (w.y2 - w.y1) - (w.y1 - ay) * (w.x2 - w.x1)) / d;
      const u = ((w.x1 - ax) * (by - ay) - (w.y1 - ay) * (bx - ax)) / d;
      if (t > 1e-6 && t <= 1 && u >= 0 && u <= 1) return true;
    }
    return false;
  }

  return { ricampiona, latoDi, copre, coperto, apertoDi, latoLibero, spazioDa, leggiDistanza, percorso, salto, trasforma, attraverso, rettangoloGriglia, attraversa, pulisci, segmenti, luciMobili, oggettiInLuce, visuale, dentro, scurovisione, vista, visibile, griglia, riempi, segnaVisto, comprimi, espandi };
});
