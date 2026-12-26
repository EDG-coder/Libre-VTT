// ---------- Illuminazione dinamica ----------
// Chi conduce, nel livello «Luci» (strumento 💡), disegna i muri che fermano la luce, le porte (si
// aprono e si chiudono con un tocco) e le fonti di luce; sceglie la luce dell'ambiente e cosa resta
// di quello che il party ha già visto. Anche un segnalino può portare una luce (menu del segnalino),
// e chi ha la scurovisione sulla scheda vede al buio fin dove arriva.
// Di partenza è spenta: la accende il master, scena per scena. Le zone dove vale si segnano con la
// nebbia di guerra («💡 Zona luce»); fuori dalle zone resta la nebbia di sempre.
// La visuale dei giocatori la calcola il server (luce-calcolo.js) e arriva come poligoni: qui si
// disegna soltanto. Il master, con «Anteprima», vede la stessa cosa calcolata sul suo computer.
(function () {
  'use strict';
  const tr = window.tr || (s => s);
  const C = window.LUCE_CALCOLO;
  const NS = 'http://www.w3.org/2000/svg';
  const conduco = () => typeof can !== 'function' || can('revealFog');
  const nuovoId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let zoomSegni = null;                                // lo zoom dell'ultimo disegno dei segni (gli spessori dipendono da lui)
  const stato = { modo: 'muro', r: 4, rf: 4, col: '#ffd27a', anteprima: false, catena: null, presa: null, cursore: null };

  /** I dati della luce della scena di adesso (creati se servono). */
  function luceDi(crea) {
    if (!cur) return null;
    if (!cur.luce && crea) cur.luce = { on: false, ambiente: 'buio', ricordo: 'scuro', muri: [], luci: [] };
    const l = cur.luce;
    if (l) { l.muri = Array.isArray(l.muri) ? l.muri : []; l.luci = Array.isArray(l.luci) ? l.luci : []; l.passaggi = Array.isArray(l.passaggi) ? l.passaggi : []; }
    return l || null;
  }
  // caselle ↔ piedi o metri, come il righello
  const perCasella = () => (settings.unit === 'm' ? 1.5 : 5);
  const unita = () => (settings.unit === 'm' ? 'm' : 'ft');
  const cella = () => (typeof grid !== 'undefined' && grid.size > 0 ? grid.size : 50);

  // ======================= Quello che si vede: i canvas sulla mappa =======================
  const tela = document.createElement('canvas'); tela.id = 'luceCanvas';             // il buio (sopra i segnalini)
  const tinta = document.createElement('canvas'); tinta.id = 'luceTinta';            // il colore delle luci (sulla mappa)
  const segni = document.createElementNS(NS, 'svg'); segni.id = 'luceSegni';        // muri, porte, luci (per chi conduce)
  segni.setAttribute('overflow', 'visible');
  const ante = document.createElementNS(NS, 'svg'); ante.id = 'porteAnte';          // le porte disegnate (sotto i segnalini)
  const aggancia = () => {
    if (ante.parentNode !== world) world.prepend(ante);
    if (tela.parentNode !== world) world.appendChild(tela);
    if (segni.parentNode !== world) world.appendChild(segni);
    if (tinta.parentNode !== stage) stage.appendChild(tinta);
  };
  aggancia();
  const aiuto = document.createElement('canvas');                                    // per una visuale alla volta
  const luminoso = document.createElement('canvas'), grigio = document.createElement('canvas');   // per più visuali insieme (il massimo)
  // il filtro che trasforma il grigio in trasparenza (bianco con alfa = rosso): c'è dove il canvas sa usare i filtri SVG
  const filtroSvg = document.createElementNS(NS, 'svg');
  filtroSvg.setAttribute('width', '0'); filtroSvg.setAttribute('height', '0'); filtroSvg.setAttribute('aria-hidden', 'true');
  filtroSvg.style.position = 'absolute';
  filtroSvg.innerHTML = '<filter id="luceGrigioAlfa" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1 0 0 0 0"/></filter>';
  document.body.appendChild(filtroSvg);
  let filtroOk = null;
  function filtroAlfa() {
    if (filtroOk !== null) return filtroOk;
    try {
      const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = 2;
      const x = a.getContext('2d'); x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, 2, 2);
      const y = b.getContext('2d'); if (!('filter' in y)) return (filtroOk = false);
      y.filter = 'url(#luceGrigioAlfa)'; y.drawImage(a, 0, 0);
      const d = y.getImageData(0, 0, 1, 1).data;
      filtroOk = Math.abs(d[3] - 128) < 8 && d[0] > 240;
    } catch { filtroOk = false; }
    return filtroOk;
  }

  const zonaAttiva = f => !!(f && f.zona && f.zona.indexOf('1') >= 0);
  /** La vista da disegnare: per i giocatori quella del server, per chi conduce solo in anteprima. */
  function vistaOra() {
    const l = cur && cur.luce;
    if (!l || !l.on) return null;
    // chi gioca senza ancora la vista del server (appena aperto, o l'host non risponde): tutto buio, non la mappa intera
    if (!conduco()) return cur.vista || { amb: l.ambiente === 'luce' || l.ambiente === 'penombra' ? l.ambiente : 'buio', ricordo: l.ricordo, occhi: [], luci: [] };
    return stato.anteprima ? vistaLocale() : null;
  }
  /** In anteprima spariscono i segnalini che un giocatore non riceverebbe (stesse regole del server, nascostoA). */
  function velaAnteprima(v) {
    const f = cur && cur.fog, cella1 = (s, x, y) => { const cx = Math.floor((x - f.x) / f.cell), cy = Math.floor((y - f.y) / f.cell); return cx >= 0 && cy >= 0 && cx < f.cols && cy < f.rows && s[cy * f.cols + cx] === '1'; };
    for (const p of world.querySelectorAll('.photo')) {
      let via = false;
      if (conduco() && stato.anteprima && !delParty(p)) {
        const r = rectOf(p), x = r.x + r.w / 2, y = r.y + r.h / 2, liv = p.dataset.layer || 'tokens';
        if (liv === 'hidden') via = true;
        else if (v && liv === 'tokens' && (!zonaAttiva(f) || cella1(f.zona, x, y))) via = !C.visibile(v, x, y);
        else via = !!(f && f.on && f.cells && !cella1(f.cells, x, y));
      }
      p.classList.toggle('fuoriVista', via);
    }
  }
  /** La stessa vista del server, calcolata qui (per l'anteprima di chi conduce). */
  function vistaLocale() {
    const l = C.pulisci(luceDi(false));
    if (!l) return null;
    const b = rectOf(board), cs = cella(), occhi = [], luciT = [];
    for (const p of world.querySelectorAll('.photo')) {
      if ((p.dataset.layer || 'tokens') !== 'tokens' || p._shape) continue;
      const r = rectOf(p), x = r.x + r.w / 2, y = r.y + r.h / 2;
      const lt = luceSegnalino(p);
      if (lt && (lt.r > 0 || lt.rf > 0)) luciT.push({ x, y, r: lt.r, rf: lt.rf, col: lt.col || '#ffd27a' });
      if (delParty(p)) {
        const sh = p.dataset.sheet && sheets.find(s => s.id === p.dataset.sheet);
        occhi.push({ x, y, scuro: p.dataset.scuro != null ? +p.dataset.scuro || 0 : C.scurovisione(sh && sh.f, settings.unit) });
      }
    }
    const v = C.vista(l, b, cs, occhi, luciT);
    v.ricordo = l.ricordo;
    // il «già visto» del party: lo tiene il server, che lo manda a chi conduce (senza rete non c'è)
    if (l.ricordo === 'scuro' && l.condivisa && cur.vistoParty && cur.vistoParty.rle != null) v.visto = cur.vistoParty;
    else if (l.ricordo === 'scuro' && l.condivisa && !(typeof NET !== 'undefined' && NET.on)) v.visto = vistoQui(b, cs, v);
    return v;
  }
  // Da soli il server non c'è: il «già visto» dell'anteprima lo si tiene qui, finché il tavolo resta aperto.
  const qui = new Map();
  function vistoQui(board, cs, v) {
    const nuova = C.griglia(board, cs);
    let g = qui.get(cur.id);
    if (!g || g.x !== nuova.x || g.y !== nuova.y || g.cols !== nuova.cols || g.rows !== nuova.rows || g.q !== nuova.q) qui.set(cur.id, g = nuova);
    C.segnaVisto(g, v);
    return { x: g.x, y: g.y, q: g.q, cols: g.cols, rows: g.rows, rle: C.comprimi(g.d) };
  }
  function delParty(p) {
    if (p.dataset.party === '1') return true;
    if (p.dataset.party === '0') return false;
    if (p.dataset.owner) return true;
    const sh = p.dataset.sheet && sheets.find(s => s.id === p.dataset.sheet);
    return !!(sh && (sh.owner || (sh.f && sh.f.party)));          // anche le schede segnate «nel party»
  }
  const luceSegnalino = p => { try { return p.dataset.luce ? JSON.parse(p.dataset.luce) : null; } catch { return null; } };
  const accesa = p => { const l = luceSegnalino(p); return !!(l && (l.r > 0 || l.rf > 0)); };

  // ======================= La fiammella sul segnalino che fa luce (la vedono tutti) =======================
  function segnoLuce(el) {
    let s = el.querySelector(':scope > .tluce');
    if (!accesa(el)) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement('span'); s.className = 'tluce'; IC.put(s, 'fire'); el.appendChild(s); }
    s.title = tr('Fa luce');
  }
  if (typeof applyLook === 'function') {                             // le copie dei segnalini passano di qui
    const prima = applyLook;
    applyLook = function (el) { const r = prima.apply(this, arguments); segnoLuce(el); return r; };   // eslint-disable-line no-global-assign
  }

  // ======================= La torcia (anche di chi gioca) =======================
  const TORCIA = { r: 4, rf: 4, col: '#ffb347' };
  const giocatore = () => typeof netAs === 'function' && netAs() && !isMaster();
  /** Di chi gioca: il suo segnalino, o quello di una scheda che il master gli ha affidato (come decide il server). */
  function torciaMia(el) {
    if (!giocatore()) return true;
    const sc = NET.world && (NET.world.scenes || []).find(s => s.id === (cur && cur.id));
    const p = sc && (sc.photos || []).find(x => x.id === el.dataset.pid);
    if (!p || !NET.me) return false;
    if (p.owner && p.owner === NET.me.token) return true;
    const sh = p.sheet && sheets.find(s => s.id === p.sheet);
    return !!(sh && (sh.owner === NET.me.token || sh._access === 'rw'));
  }
  function torcia(el, on) {
    if (giocatore()) { intent('token.luce', { scene: cur.id, id: el.dataset.pid, on }); return; }   // lo stato torna dal server
    if (!on) delete el.dataset.luce;
    else if (!accesa(el)) el.dataset.luce = JSON.stringify(TORCIA);
    segnoLuce(el);
    cambiata();
  }
  window.luceDalServer = (el, v) => {
    if (v) el.dataset.luce = JSON.stringify({ r: +v.r || 0, rf: +v.rf || 0, col: v.col }); else delete el.dataset.luce;
    segnoLuce(el);
    presto();
  };
  if (typeof openSheet === 'function') {                             // il pulsante «Torcia» in cima alla scheda
    const prima = openSheet;
    openSheet = function (id) {                                      // eslint-disable-line no-global-assign
      const w = prima.apply(this, arguments);
      const bar = w && w.querySelector(':scope > .sbody > .tiroBar');
      if (bar && !bar.querySelector('.torciaBtn')) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'torciaBtn'; IC.rich(b, tr('⟦fire⟧ Torcia'));
        b.title = tr('Accendi o spegni la torcia: tutti vedono una fiammella sul segnalino');
        b.addEventListener('click', () => {
          const miei = [...world.querySelectorAll('.photo')].filter(p => p.dataset.sheet === w.dataset.id && p.dataset.pid && p.dataset.pid !== 'pending' && torciaMia(p));
          if (!miei.length) { if (typeof netSay === 'function') netSay(tr('Questa scheda non ha un segnalino nella scena.'), 'warn'); return; }
          const on = !miei.some(accesa);
          for (const p of miei) torcia(p, on);
          if (typeof netSay === 'function') netSay(on ? tr('Torcia accesa.') : tr('Luce spenta.'));
        });
        bar.insertBefore(b, bar.querySelector('.livSu') || null);
      }
      return w;
    };
  }

  function percorso(ctx, poly) {
    ctx.beginPath();
    for (let i = 0; i < poly.length; i += 2) i ? ctx.lineTo(poly[i], poly[i + 1]) : ctx.moveTo(poly[i], poly[i + 1]);
    ctx.closePath();
  }
  /** Una griglia (0/1) diventa un'immagine piccola: stirata con lo smussamento fa i bordi morbidi. */
  function immagineDi(cols, rows, val) {
    const c = document.createElement('canvas'); c.width = cols; c.height = rows;
    const x = c.getContext('2d'), im = x.createImageData(cols, rows);
    for (let i = 0; i < cols * rows; i++) if (val(i)) im.data[i * 4 + 3] = 255;
    x.putImageData(im, 0, 0);
    return c;
  }

  // la mappa sul canvas dei dispositivi touch (script.js) ci copia sopra la tinta: va ridisegnata anche lei
  function disegna() {
    disegnaLuce();
    if (typeof ridisegnaTela === 'function') ridisegnaTela();
  }
  // L'ultimo disegno: se la vista, il rettangolo e le zone sono gli stessi, il canvas è già giusto. Ai giocatori
  // il mondo arriva a ogni messaggio in chat, tiro o mossa di un altro: prima si ridisegnava tutto ogni volta.
  let ultimoDisegno = null;
  /** Il rettangolo [x0, y0, x1, y1] di un poligono. */
  function scatola(poly) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < poly.length; i += 2) {
      const x = poly[i], y = poly[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  }
  // poligono e «facce» dei muri (girate allo stesso modo: il canvas le unisce); «togli» = pezzi da lasciare fuori
  const tracciaCon = (x, poly, piu) => {
    x.beginPath();
    for (const p of [poly, ...(piu || [])]) { for (let i = 0; i < p.length; i += 2) i ? x.lineTo(p[i], p[i + 1]) : x.moveTo(p[i], p[i + 1]); x.closePath(); }
  };
  const ritaglia = (x, l) => {
    tracciaCon(x, l.poly, l.facce); x.clip();
    for (const p of l.togli || []) { tracciaCon(x, p); x.rect(-1e6, -1e6, 2e6, 2e6); x.clip('evenodd'); }
  };
  function disegnaLuce() {
    aggancia();
    const v = vistaOra();
    disegnaOmbre(v);
    if (typeof disegnaOra === 'function') disegnaOra();
    const fog = cur && cur.fog;
    velaAnteprima(v);
    if (!v) { tela.hidden = tinta.hidden = true; ultimoDisegno = null; return; }
    const b = rectOf(board);
    if (!(b.w > 0 && b.h > 0)) { tela.hidden = tinta.hidden = true; ultimoDisegno = null; return; }
    const firma = [JSON.stringify(v), b.x, b.y, b.w, b.h, cella(), conduco(), stato.anteprima, typeof graficaLeggera === 'function' && graficaLeggera(), zonaAttiva(fog) ? [fog.x, fog.y, fog.cell, fog.cols, fog.rows].join() : ''].join('|');
    const zona = zonaAttiva(fog) ? fog.zona : '';
    if (ultimoDisegno && ultimoDisegno.firma === firma && ultimoDisegno.zona === zona && !tela.hidden) return;
    ultimoDisegno = { firma, zona };
    // la risoluzione del buio: sulle mappe grandi con 2048 punti al massimo i bordi delle ombre venivano sfocati
    // (e passavano qualche pixel oltre i muri); dove la grafica è leggera, o sui dispositivi touch, resta quella di prima
    const leggera = (typeof graficaLeggera === 'function' && graficaLeggera()) || document.documentElement.classList.contains('mappaSuTela');
    const k = Math.min(1.5, (leggera ? 2048 : 4096) / Math.max(b.w, b.h), Math.sqrt((leggera ? 4.2e6 : 6e6) / (b.w * b.h)));
    const W = Math.max(1, Math.ceil(b.w * k)), H = Math.max(1, Math.ceil(b.h * k));
    for (const c of [tela, tinta, aiuto]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    for (const c of [tela, tinta]) Object.assign(c.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
    tela.hidden = tinta.hidden = false;
    tela.style.opacity = conduco() && !stato.anteprima ? '.88' : '1';
    const T = [k, 0, 0, k, -b.x * k, -b.y * k];
    const ctx = tela.getContext('2d'), a = aiuto.getContext('2d'), ct = tinta.getContext('2d');
    const cs = cella();

    // 1. tutto buio
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#05060b'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(...T);
    // 2. quello che il party ha già visto: si vede, ma scuro
    if (v.visto && v.ricordo === 'scuro') {
      const g = v.visto, d = C.espandi(g.rle, g.cols * g.rows);
      const im = immagineDi(g.cols, g.rows, i => d[i]);
      // un po' sfumato (quattro copie spostate di mezzo quadretto): niente scalini sul bordo
      a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.clearRect(0, 0, W, H);
      a.setTransform(...T); a.imageSmoothingEnabled = true; a.globalAlpha = 0.3;
      for (const [dx, dy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) a.drawImage(im, g.x + dx * g.q, g.y + dy * g.q, g.cols * g.q, g.rows * g.q);
      a.globalAlpha = 1;
      // la sfumatura resta dentro i quadretti visti: senza, sbavava di là da muri e porte (e attraverso una porta
      // chiusa si intravedeva un filo della stanza accanto)
      a.globalCompositeOperation = 'destination-in'; a.imageSmoothingEnabled = false;
      a.drawImage(im, g.x, g.y, g.cols * g.q, g.rows * g.q);
      a.globalCompositeOperation = 'source-over'; a.imageSmoothingEnabled = true;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 0.66;
      ctx.drawImage(aiuto, 0, 0);
      ctx.globalAlpha = 1; ctx.setTransform(...T);
    }
    // 3. per ogni segnalino del party: quello che vede adesso (luce, penombra, luci, scurovisione).
    // Si lavora solo nel rettangolo attorno a quello che vede (al buio, solo dove arrivano luci e scurovisione),
    // e solo con le luci che ci arrivano: il resto della mappa, lontano, non si tocca. Prima ogni segnalino
    // ripassava tutto il canvas e tutte le luci della scena.
    const vicine = (l, q) => { const R = l.r + l.rf; return R > 0 && l.x + R >= q[0] && l.x - R <= q[2] && l.y + R >= q[1] && l.y - R <= q[3]; };
    // Con più segnalini, dove le loro visuali si sovrappongono il buio si toglieva due volte (in penombra o alla luce
    // fioca si vedeva un cono più chiaro: dove guarda un compagno). Ora per ogni punto vale la visuale più chiara:
    // ogni visuale si copia, in grigio pieno, su «somma» con «lighten» (il massimo), e alla fine si toglie il buio una volta.
    // (solo se i rettangoli di almeno due visuali si toccano: se no non c'è niente da sovrapporre)
    const tutto = o => o.facce ? o.poly.concat(...o.facce) : o.poly;
    const scatole = v.occhi.filter(o => Array.isArray(o.poly) && o.poly.length >= 6).map(o => scatola(tutto(o)));
    const molti = scatole.some((p, i) => scatole.some((q, j) => j > i && p[0] <= q[2] && q[0] <= p[2] && p[1] <= q[3] && q[1] <= p[3]));
    let somma = null, unione = null;
    if (molti) {
      somma = luminoso.getContext('2d');
      if (luminoso.width !== W || luminoso.height !== H) { luminoso.width = W; luminoso.height = H; }
      if (grigio.width !== W || grigio.height !== H) { grigio.width = W; grigio.height = H; }
      somma.setTransform(1, 0, 0, 1, 0, 0); somma.globalCompositeOperation = 'source-over'; somma.clearRect(0, 0, W, H);
    }
    for (const o of v.occhi) {
      if (!Array.isArray(o.poly) || o.poly.length < 6) continue;
      const q = scatola(tutto(o));
      const luciQui = v.luci.filter(l => vicine(l, q));
      if (v.amb !== 'luce' && v.amb !== 'penombra') {            // al buio: solo dove c'è qualcosa che illumina
        let u = null;
        const unisci = (x0, y0, x1, y1) => { u = u ? [Math.min(u[0], x0), Math.min(u[1], y0), Math.max(u[2], x1), Math.max(u[3], y1)] : [x0, y0, x1, y1]; };
        for (const l of luciQui) { const R = l.r + l.rf; unisci(l.x - R, l.y - R, l.x + R, l.y + R); }
        if (o.scuro > 0) unisci(o.x - o.scuro, o.y - o.scuro, o.x + o.scuro, o.y + o.scuro);
        if (!o.v) { const r = cs * 0.75; unisci(o.x - r, o.y - r, o.x + r, o.y + r); }
        if (!u) continue;
        q[0] = Math.max(q[0], u[0]); q[1] = Math.max(q[1], u[1]); q[2] = Math.min(q[2], u[2]); q[3] = Math.min(q[3], u[3]);
      }
      // il rettangolo in pixel del canvas (un pixel in più attorno, per lo smussamento)
      const X0 = Math.max(0, Math.floor((q[0] - b.x) * k) - 2), Y0 = Math.max(0, Math.floor((q[1] - b.y) * k) - 2);
      const X1 = Math.min(W, Math.ceil((q[2] - b.x) * k) + 2), Y1 = Math.min(H, Math.ceil((q[3] - b.y) * k) + 2);
      if (X1 <= X0 || Y1 <= Y0) continue;
      a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.clearRect(X0, Y0, X1 - X0, Y1 - Y0);
      // con più visuali si disegna in grigio pieno (bianco trasparente sul nero: grigio = quanto si vede)
      if (molti) { a.fillStyle = '#000'; a.fillRect(X0, Y0, X1 - X0, Y1 - Y0); }
      a.save(); a.beginPath(); a.rect(X0, Y0, X1 - X0, Y1 - Y0); a.clip();
      a.setTransform(...T);
      if (v.amb === 'luce' || v.amb === 'penombra') { a.fillStyle = v.amb === 'luce' ? '#fff' : 'rgba(255,255,255,.62)'; tracciaCon(a, o.poly, o.facce); a.fill(); }
      for (const l of luciQui) {
        const R = l.r + l.rf; if (!(R > 0)) continue;
        a.save(); ritaglia(a, l);
        const g = a.createRadialGradient(l.x, l.y, 0, l.x, l.y, R), q = l.r / R, fine = Math.max(q, 1 - Math.min(0.5, cs * 0.6 / R));
        if (l.r > 0) { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(Math.max(0, q - 0.04), 'rgba(255,255,255,1)'); }
        else g.addColorStop(0, 'rgba(255,255,255,.62)');
        g.addColorStop(Math.min(1, q + 0.04), 'rgba(255,255,255,.62)');
        g.addColorStop(fine, 'rgba(255,255,255,.5)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        a.fillStyle = g; a.fillRect(l.x - R, l.y - R, R * 2, R * 2);
        a.restore();
      }
      if (o.scuro > 0) {                               // scurovisione: al buio si vede, ma come in penombra
        const g = a.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.scuro);
        g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.85, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        a.fillStyle = g; a.fillRect(o.x - o.scuro, o.y - o.scuro, o.scuro * 2, o.scuro * 2);
      }
      if (!o.v) {                                      // il proprio segnalino si vede sempre (non la vista dentro un passaggio)
        const r = cs * 0.75, g = a.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
        g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(0.6, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        a.fillStyle = g; a.fillRect(o.x - r, o.y - r, r * 2, r * 2);
      }
      a.globalCompositeOperation = 'destination-in'; a.fillStyle = '#fff'; tracciaCon(a, o.poly, o.facce); a.fill();
      a.restore();
      if (molti) {
        const w = X1 - X0, h = Y1 - Y0;
        somma.globalCompositeOperation = 'lighten'; somma.drawImage(aiuto, X0, Y0, w, h, X0, Y0, w, h);
        unione = unione ? [Math.min(unione[0], X0), Math.min(unione[1], Y0), Math.max(unione[2], X1), Math.max(unione[3], Y1)] : [X0, Y0, X1, Y1];
        continue;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(aiuto, X0, Y0, X1 - X0, Y1 - Y0, X0, Y0, X1 - X0, Y1 - Y0);
      ctx.setTransform(...T);
    }
    if (molti && unione) {
      // il grigio torna trasparenza (bianco con alfa = grigio) e il buio si toglie una volta sola
      const [X0, Y0, X1, Y1] = unione, w = X1 - X0, h = Y1 - Y0;
      const gr = grigio.getContext('2d');
      gr.setTransform(1, 0, 0, 1, 0, 0); gr.globalCompositeOperation = 'source-over'; gr.clearRect(X0, Y0, w, h);
      if (filtroAlfa()) {                              // col filtro SVG lo fa la scheda video
        gr.filter = 'url(#luceGrigioAlfa)'; gr.drawImage(luminoso, X0, Y0, w, h, X0, Y0, w, h); gr.filter = 'none';
      } else {                                         // senza (browser vecchi): pixel per pixel
        const im = somma.getImageData(X0, Y0, w, h), d = im.data;
        for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; }
        gr.putImageData(im, X0, Y0);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(grigio, X0, Y0, w, h, X0, Y0, w, h);
      ctx.setTransform(...T);
    }
    // 4. il colore delle luci, solo dove il party vede. Il canvas della tinta si fonde con la mappa
    // («soft-light»): mentre la mappa si sposta il browser rifà la fusione a ogni fotogramma, su tutta la mappa.
    // Senza luci colorate (o con «Grafica leggera») non serve, e si nasconde.
    ct.setTransform(1, 0, 0, 1, 0, 0); ct.globalCompositeOperation = 'source-over'; ct.clearRect(0, 0, W, H); ct.setTransform(...T);
    const colorate = typeof graficaLeggera === 'function' && graficaLeggera() ? [] : v.luci.filter(l => l.r + l.rf > 0 && !/^#fff/i.test(l.col));
    tinta.hidden = !colorate.length;
    for (const l of colorate) {
      const R = l.r + l.rf;
      ct.save(); ritaglia(ct, l);
      const g = ct.createRadialGradient(l.x, l.y, 0, l.x, l.y, R);
      g.addColorStop(0, l.col + 'b0'); g.addColorStop(0.7, l.col + '55'); g.addColorStop(1, l.col + '00');
      ct.fillStyle = g; ct.fillRect(l.x - R, l.y - R, R * 2, R * 2);
      ct.restore();
    }
    if (colorate.length && v.occhi.length) {
      ct.globalCompositeOperation = 'destination-in'; ct.fillStyle = '#fff'; ct.beginPath();
      for (const o of v.occhi) for (const p of [o.poly, ...(o.facce || [])]) for (let i = 0; i < p.length; i += 2) i ? ct.lineTo(p[i], p[i + 1]) : ct.moveTo(p[i], p[i + 1]);
      ct.fill('nonzero');
    }
    // 5. fuori dalle zone segnate nella nebbia la luce dinamica non c'è (lì c'è la nebbia di sempre)
    if (zonaAttiva(fog)) {
      const im = immagineDi(fog.cols, fog.rows, i => fog.zona[i] === '1');
      for (const x of tinta.hidden ? [ctx] : [ctx, ct]) {
        x.globalCompositeOperation = 'destination-in'; x.imageSmoothingEnabled = true;
        x.drawImage(im, fog.x, fog.y, fog.cols * fog.cell, fog.rows * fog.cell);
      }
      // la parte del rettangolo fuori dalla griglia della nebbia: niente buio
    }
    ctx.globalCompositeOperation = ct.globalCompositeOperation = 'source-over';
  }

  // ======================= Le ombre degli oggetti (mappe del map maker) fatte dalle luci che si muovono =======================
  // Ogni luce ha il suo canvas, grande quanto il suo raggio: si ridisegna solo se si muove lei (o cambia quello che ha vicino).
  const ombre = document.createElement('div'); ombre.id = 'ombreTavolo';
  const sagome = new Map();                            // file → la sua immagine
  // «s:…» è la forma di un'immagine importata, che sta in mm.sagome
  const fileDi = f => f && f.startsWith('s:') ? (cur && cur.mm && cur.mm.sagome && cur.mm.sagome[f]) || null : f;
  const sagoma = n => { const f = fileDi(n); if (!f) return null; let i = sagome.get(f); if (!i) { i = new Image(); i.onload = () => presto(); i.src = f; sagome.set(f, i); } return i.complete && i.naturalWidth ? i : null; };
  const OMBRA_FORZA = { luce: 0.22, penombra: 0.36, buio: 0.5 };
  function disegnaOmbre(v) {
    const l = luceDi(false), tutti = (cur && cur.mm && cur.mm.ombre) || (v && v.ombre);
    let luci = [], oggetti = [];
    if (l && l.on && tutti && tutti.length) {
      if (v) luci = v.luci.filter(x => x.m);
      else if (conduco()) {
        const lt = [...world.querySelectorAll('.photo[data-luce]')].filter(p => (p.dataset.layer || 'tokens') === 'tokens' && !p._shape).map(p => { const r = rectOf(p), s = luceSegnalino(p); return s && { x: r.x + r.w / 2, y: r.y + r.h / 2, r: s.r || 0, rf: s.rf || 0 }; }).filter(Boolean);
        luci = C.luciMobili(C.pulisci(l), rectOf(board), cella(), lt);
      }
      // il giocatore ha già solo quelli che vede; in anteprima si filtrano allo stesso modo
      oggetti = luci.length ? C.oggettiInLuce(luci, tutti, v && conduco() ? (x, y) => C.visibile(v, x, y) : null) : [];
    }
    const vecchi = new Map([...ombre.children].map(c => [c.chiave, c])), usati = new Set();
    if (oggetti.length) {
      if (ombre.parentNode !== world) world.prepend(ombre);
      const forza = OMBRA_FORZA[v ? v.amb : l.ambiente] || 0.5;
      for (const x of luci) {
        const R = x.r + x.rf, vicini = oggetti.filter(o => Math.hypot(o.x - x.x, o.y - x.y) < R + Math.max(o.w, o.h) / 2);
        if (!vicini.length) continue;
        const chiave = JSON.stringify([x.x, x.y, x.r, x.rf, forza, x.poly, vicini, vicini.map(o => !o.f || !!sagoma(o.f))]);
        let c = vecchi.get(chiave);
        if (!c) { c = ombraDi(x, vicini, forza); c.chiave = chiave; ombre.appendChild(c); }
        usati.add(c);
      }
    }
    for (const c of [...ombre.children]) if (!usati.has(c)) c.remove();
  }
  /** Il canvas delle ombre di una luce: ogni oggetto proiettato lontano dalla fiamma, fin dove arriva la sua luce. */
  function ombraDi(x, vicini, forza) {
    const R = x.r + x.rf, k = Math.min(1, 700 / (2 * R)), lato = Math.ceil(2 * R * k), c = document.createElement('canvas');
    c.width = c.height = lato;
    Object.assign(c.style, { left: x.x - R + 'px', top: x.y - R + 'px', width: 2 * R + 'px', height: 2 * R + 'px', opacity: forza });
    const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, -(x.x - R) * k, -(x.y - R) * k);
    const posa = (o, sx, sy, s) => {
      const im = o.f && sagoma(o.f);
      g.save(); g.translate(sx, sy); g.scale(s, s); g.rotate(o.a || 0);
      if (im) g.drawImage(im, -o.w / 2, -o.h / 2, o.w, o.h); else { g.beginPath(); g.ellipse(0, 0, o.w * 0.42, o.h * 0.42, 0, 0, Math.PI * 2); g.fill(); }
      g.restore();
    };
    for (const o of vicini) {
      const d = Math.hypot(o.x - x.x, o.y - x.y); if (d < Math.min(o.w, o.h) / 2) continue;     // la luce è sopra l'oggetto: niente ombra
      // più l'oggetto è alto e lontano, più l'ombra è lunga; la sagoma si allarga partendo dalla fiamma
      const piu = Math.min(1.2, o.alt * 2.2 / Math.max(o.alt, d) + o.alt / d), n = Math.min(60, Math.max(1, Math.ceil(piu * d * k / 2)));
      for (let i = 1; i <= n; i++) { const s = 1 + piu * i / n; posa(o, x.x + (o.x - x.x) * s, x.y + (o.y - x.y) * s, s); }
    }
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#140b08'; g.fillRect(x.x - R, x.y - R, 2 * R, 2 * R);
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    for (const o of vicini) posa(o, o.x, o.y, 1);           // sopra gli oggetti no
    g.globalCompositeOperation = 'destination-in';
    const sf = g.createRadialGradient(x.x, x.y, 0, x.x, x.y, R);
    sf.addColorStop(0, 'rgba(0,0,0,1)'); sf.addColorStop(0.6, 'rgba(0,0,0,.85)'); sf.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sf; g.fillRect(x.x - R, x.y - R, 2 * R, 2 * R);
    if (x.poly) { percorso(g, x.poly); g.fill(); }          // dietro i muri e le porte chiuse non arriva
    return c;
  }
  // un segnalino con la luce si trascina: le sue ombre lo seguono (una volta per fotogramma)
  let attOmbre = 0;
  new MutationObserver(m => {
    if (attOmbre || !(cur && cur.mm && cur.mm.ombre) || !m.some(x => x.target.dataset && x.target.dataset.luce)) return;
    attOmbre = requestAnimationFrame(() => { attOmbre = 0; disegnaOmbre(vistaOra()); });
  }).observe(world, { subtree: true, attributes: true, attributeFilter: ['style', 'data-luce'] });

  // ======================= Le porte disegnate (mappe del map maker): il battente, chiuso o aperto =======================
  function disegnaAnte(porte) {
    if (!porte.length) { ante.replaceChildren(); return; }
    const z = cella();
    ante.innerHTML = porte.map(w => {
      const x1 = +w.x1 || 0, y1 = +w.y1 || 0;
      let dx = (+w.x2 || 0) - x1, dy = (+w.y2 || 0) - y1;
      if (w.aperta && !w.chiave) [dx, dy] = [-dy, dx];          // aperta: il battente ruota di 90° sul primo estremo
      const linea = (col, sp) => `<line x1="${x1}" y1="${y1}" x2="${x1 + dx}" y2="${y1 + dy}" stroke="${col}" stroke-width="${z * sp}" stroke-linecap="butt"/>`;
      return linea('#2a2420', 0.31) + linea('#b8864b', 0.24);
    }).join('');
  }

  /** La porta è tutta sotto la nebbia? Stessi punti del server (motore-partita.js, portaScoperta). */
  function sottoNebbia(w) {
    const f = cur && cur.fog;
    if (!f || !f.on) return false;
    const x = (w.x1 + w.x2) / 2, y = (w.y1 + w.y2) / 2, nx = -(w.y2 - w.y1), ny = w.x2 - w.x1, L = Math.hypot(nx, ny) || 1, e = 3;
    return ![[x, y], [w.x1 + (x - w.x1) * 0.6, w.y1 + (y - w.y1) * 0.6], [w.x2 + (x - w.x2) * 0.6, w.y2 + (y - w.y2) * 0.6]]
      .some(([px, py]) => [[px + nx / L * e, py + ny / L * e], [px - nx / L * e, py - ny / L * e]].some(([a, b]) => {
        const cx = Math.floor((a - f.x) / f.cell), cy = Math.floor((b - f.y) / f.cell);
        return cx >= 0 && cy >= 0 && cx < f.cols && cy < f.rows && f.cells[cy * f.cols + cx] === '1';
      }));
  }

  /** La porta si vede da quella vista? Stessi punti che prova il server (motore-partita.js, porteVisibili). */
  function portaVista(v, w) {
    const x = (w.x1 + w.x2) / 2, y = (w.y1 + w.y2) / 2, nx = -(w.y2 - w.y1), ny = w.x2 - w.x1, L = Math.hypot(nx, ny) || 1, e = 3;
    return [[x, y], [w.x1 + (x - w.x1) * 0.6, w.y1 + (y - w.y1) * 0.6], [w.x2 + (x - w.x2) * 0.6, w.y2 + (y - w.y2) * 0.6]]
      .some(([px, py]) => C.visibile(v, px + nx / L * e, py + ny / L * e) || C.visibile(v, px - nx / L * e, py - ny / L * e));
  }

  // ======================= I segni per chi conduce: muri, porte e luci =======================
  function disegnaSegni() {
    aggancia();
    zoomSegni = typeof view !== 'undefined' ? view.s : 1;
    const l = luceDi(false), io = conduco();
    // nell'anteprima dei giocatori chi conduce vede quello che riceve un giocatore: niente muri, luci né porte segrete
    const anteprima = io && stato.anteprima && !!l;
    const nelLivello = io && !anteprima && typeof layer !== 'undefined' && layer === 'luce';
    segni.classList.toggle('modifica', nelLivello);
    // le porte: chi conduce le vede tutte; un giocatore solo quelle che gli manda il server (quelle che vede)
    const vede = anteprima ? vistaLocale() : null;
    const perGiocatori = w => !(w.segreta && !w.aperta) && (vede ? portaVista(vede, w) : sottoNebbia(w) === false);
    const porte = !io ? ((l && l.porte) || []) : !l ? [] : l.muri.filter(w => w.porta && (l.on || l.solidi || w.disegnata || w.segreta) && (!anteprima || perGiocatori(w)));
    // con l'anteprima, le porte che stanno sotto la nebbia spariscono come per i giocatori (al buio le copre la luce)
    const inAnteprima = w => !(io && stato.anteprima) || (vede ? portaVista(vede, w) || !sottoNebbia(w) : !sottoNebbia(w));
    disegnaAnte((l && (io ? l.muri.filter(w => w.porta && (w.disegnata || (w.segreta && w.aperta)) && inAnteprima(w)) : l.disegnate)) || []);
    if (!nelLivello && !porte.length) { segni.replaceChildren(); segni.hidden = true; return; }
    segni.hidden = false;
    const s = typeof view !== 'undefined' ? view.s : 1, px = v => v / s;           // spessori costanti a schermo
    let h = '';
    if (nelLivello && l) {
      for (const w of l.muri) {
        if (w.porta) continue;
        h += IC.h(`<line x1="${+w.x1 || 0}" y1="${+w.y1 || 0}" x2="${+w.x2 || 0}" y2="${+w.y2 || 0}" class="lMuro" stroke-width="${px(4)}"/>`);
      }
      for (const w of l.muri) for (const [x, y] of [[w.x1, w.y1], [w.x2, w.y2]]) h += IC.h(`<circle cx="${x}" cy="${y}" r="${px(4)}" class="lPunto"/>`);
      for (const x of l.luci) {
        const cs = cella(), R1 = x.r * cs, R2 = (x.r + x.rf) * cs;
        h += IC.h(`<circle cx="${x.x}" cy="${x.y}" r="${R2}" class="lAlone" stroke-width="${px(1.5)}" style="--c:${x.col}"/>`);
        if (R1 > 0) h += IC.h(`<circle cx="${x.x}" cy="${x.y}" r="${R1}" class="lAlone forte" stroke-width="${px(1.5)}" style="--c:${x.col}"/>`);
        h += IC.h(`<circle cx="${x.x}" cy="${x.y}" r="${px(11)}" class="lFonte" stroke-width="${px(2)}" style="--c:${x.col}"/>`);
      }
      const pulita = C.pulisci(l);
      (l.passaggi || []).forEach((q, i) => {
        const qp = pulita.passaggi.find(x => x.id === String(q.id == null ? '' : q.id).slice(0, 40));
        for (const [t, n, lt] of [[q.a, i + 1 + '', 'a'], [q.b, i + 1 + '′', 'b']]) {
          if (!Array.isArray(t)) continue;
          h += IC.h(`<line x1="${+t[0] || 0}" y1="${+t[1] || 0}" x2="${+t[2] || 0}" y2="${+t[3] || 0}" class="lPassaggio" stroke-width="${px(5)}" stroke-dasharray="${px(10)} ${px(5)}"/>`);
          for (const k of [0, 2]) h += IC.h(`<circle cx="${+t[k] || 0}" cy="${+t[k + 1] || 0}" r="${px(4)}" class="lPunto"/>`);
          const mx = (+t[0] + +t[2]) / 2 || 0, my = (+t[1] + +t[3]) / 2 || 0;
          // coperto da un muro: una freccia indica il lato aperto (dall'altro il passaggio è un muro)
          const aperto = qp ? C.apertoDi(pulita, qp, lt === 'a' ? qp.a : qp.b) : 0;
          if (aperto) {
            const ang = Math.atan2((t[3] - t[1]) * aperto, (t[2] - t[0]) * aperto) * 180 / Math.PI;   // la punta (0, 1) va sulla normale del lato aperto
            h += IC.h(`<g class="lPassoVerso" transform="translate(${mx} ${my}) rotate(${ang}) scale(${px(1)})"><path d="M-7 18 L0 30 L7 18 Z"/></g>`);
          }
          h += IC.h(`<g class="lPassoNum" data-i="${i}" data-l="${lt}" transform="translate(${mx} ${my}) scale(${px(1)})"><title>${tr(aperto ? 'Passaggio {n}: tocca il numero con «Passaggio» per cambiare verso e lato aperto; con «Sposta» trascinalo per ruotare il tratto' : 'Passaggio {n}: tocca il numero con «Passaggio» per invertire il verso; con «Sposta» trascinalo per ruotare il tratto', { n: i + 1 })}</title><circle r="12"/><text y="4" text-anchor="middle">${n}</text></g>`);
        }
      });
      if (stato.passo && stato.passo.a) {
        const t = stato.passo.a;
        h += IC.h(`<line x1="${t[0]}" y1="${t[1]}" x2="${t[2]}" y2="${t[3]}" class="lPassaggio" stroke-width="${px(5)}"/>`);
      }
      if (stato.stanza) {
        const { a, b } = stato.stanza;
        h += IC.h(`<rect x="${Math.min(a.x, b.x)}" y="${Math.min(a.y, b.y)}" width="${Math.abs(b.x - a.x)}" height="${Math.abs(b.y - a.y)}" class="lStanza" stroke-width="${px(3)}" stroke-dasharray="${px(8)} ${px(6)}"/>`);
      }
      const c = stato.catena, p = stato.cursore;
      if (c && p) h += IC.h(`<line x1="${c.x}" y1="${c.y}" x2="${p.x}" y2="${p.y}" class="lAnteprima ${stato.modo === 'porta' ? 'porta' : stato.modo === 'passaggio' ? 'passaggio' : ''}" stroke-width="${px(3)}" stroke-dasharray="${px(8)} ${px(6)}"/>`);
    }
    // le porte: si vedono (e si aprono) anche fuori dal livello
    for (const w of porte) {
      const chiave = !!w.chiave, aperta = !!w.aperta && !chiave, cl = aperta ? 'aperta' : chiave ? 'chiave' : '';
      h += IC.h(`<line x1="${+w.x1 || 0}" y1="${+w.y1 || 0}" x2="${+w.x2 || 0}" y2="${+w.y2 || 0}" class="lPortaL ${cl}" stroke-width="${px(5)}"${aperta ? ` stroke-dasharray="${px(6)} ${px(6)}"` : ''}/>`);
      const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
      const titolo = chiave ? (io ? 'Porta chiusa a chiave: tasto destro (o «Chiave») per toglierla, un tocco la apre' : 'Porta chiusa a chiave')
        : aperta ? 'Porta aperta: tocca per chiuderla' : io ? 'Porta chiusa: tocca per aprirla, tasto destro (o «Chiave») per chiuderla a chiave' : 'Porta chiusa: tocca per aprirla';
      h += IC.h(`<g class="lPorta" data-id="${String(w.id || '').replace(/[^\w-]/g, '')}" transform="translate(${+mx || 0} ${+my || 0}) scale(${px(1)})"><title>${tr(titolo)}</title>
        <circle r="13" class="${cl}"/>${chiave && !aperta ? IC.g('locked', -8, -8, 16, '#fff') : `<text y="5" text-anchor="middle">${io && !anteprima && w.segreta ? 'S' : aperta ? '◫' : '▮'}</text>`}</g>`);
    }
    segni.innerHTML = h;
  }
  const inRete = () => typeof NET !== 'undefined' && NET.on && typeof intent === 'function';
  /** Chi conduce chiude a chiave una porta (o toglie la chiave): chiusa a chiave è anche chiusa. */
  function chiaveAllaPorta(w) {
    w.chiave = !w.chiave;
    if (w.chiave) w.aperta = false;
    if (inRete()) intent('luce.porta', { scene: cur.id, id: w.id, aperta: !!w.aperta, chiave: w.chiave });
    if (typeof netSay === 'function') netSay(tr(w.chiave ? 'Porta chiusa a chiave: i giocatori non la possono aprire.' : 'Porta di nuovo senza chiave.'));
    cambiata();
  }
  segni.addEventListener('pointerdown', e => {
    const g = e.target.closest('.lPorta'); if (!g) return;
    e.stopPropagation(); e.preventDefault();
    if (e.button === 2) return;                        // il tasto destro è per la chiave (contextmenu, più sotto)
    const l = luceDi(false), id = g.dataset.id, rete = inRete();
    if (!conduco()) {                                  // un giocatore chiede al server, che controlla che la veda davvero
      const w = l && (l.porte || []).find(x => x.id === id);
      if (w && w.chiave) { if (typeof netSay === 'function') netSay(tr('Questa porta è chiusa a chiave: la può aprire solo il master.'), 'warn'); return; }
      if (w && rete) { w.aperta = !w.aperta; disegnaSegni(); intent('luce.porta', { scene: cur.id, id, aperta: w.aperta }); }
      return;
    }
    const w = l && l.muri.find(x => x.id === id);
    if (!w) return;
    if (luceAttiva() && stato.modo === 'chiave') { chiaveAllaPorta(w); return; }
    w.aperta = !w.aperta;
    if (w.aperta) w.chiave = false;                    // chi conduce apre anche una porta chiusa a chiave (e la chiave si toglie)
    if (rete) intent('luce.porta', { scene: cur.id, id, aperta: w.aperta, chiave: !!w.chiave });
    cambiata();
  });
  // tasto destro (o tocco lungo, dove il browser lo dà) sul simbolo della porta: chi conduce la chiude a chiave
  segni.addEventListener('contextmenu', e => {
    const g = e.target.closest('.lPorta'); if (!g) return;
    e.preventDefault(); e.stopPropagation();
    if (!conduco()) return;
    const l = luceDi(false), w = l && l.muri.find(x => x.id === g.dataset.id);
    if (w) chiaveAllaPorta(w);
  });

  // ======================= Disegnare nel livello «Luci» =======================
  window.luceAttiva = () => conduco() && typeof layer !== 'undefined' && layer === 'luce';
  const nelMondo = e => ({ x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s });
  /** Il punto si aggancia a un estremo di un muro vicino, se no (con la griglia agganciata o vicino) a un incrocio della griglia. */
  function agganciaPunto(p, e) {
    const l = luceDi(true), soglia = 12 / view.s;
    let best = null, d0 = soglia;
    for (const w of l.muri) for (const [x, y] of [[w.x1, w.y1], [w.x2, w.y2]]) {
      const d = Math.hypot(x - p.x, y - p.y); if (d < d0) { d0 = d; best = { x, y }; }
    }
    if (best) return best;
    if (e && e.altKey) return p;
    const o = typeof gridOrigin === 'function' ? gridOrigin() : rectOf(board), cs = cella();
    const gx = o.x + Math.round((p.x - o.x) / cs) * cs, gy = o.y + Math.round((p.y - o.y) / cs) * cs;
    if ((typeof grid !== 'undefined' && grid.snap) || Math.hypot(gx - p.x, gy - p.y) < 10 / view.s) return { x: gx, y: gy };
    return p;
  }
  function distSeg(p, w) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / L2));
    return Math.hypot(p.x - (w.x1 + t * dx), p.y - (w.y1 + t * dy));
  }
  /** Cosa c'è sotto il dito/il mouse: una luce, l'estremo di un muro, un muro. */
  function sotto(p) {
    const l = luceDi(true), s = view.s;
    for (const x of l.luci) if (Math.hypot(x.x - p.x, x.y - p.y) * s < 16) return { luce: x };
    const punti = [];
    for (const w of l.muri) for (const k of [1, 2]) if (Math.hypot(w['x' + k] - p.x, w['y' + k] - p.y) * s < 12) punti.push({ w, k });
    if (punti.length) return { punti };
    for (const q of l.passaggi) for (const lato of ['a', 'b']) for (const k of [0, 2]) {
      const t = q[lato];
      if (Array.isArray(t) && Math.hypot(t[k] - p.x, t[k + 1] - p.y) * s < 12) return { passo: q, lato, k };
    }
    let best = null, d0 = 10 / s;
    for (const w of l.muri) { const d = distSeg(p, w); if (d < d0) { d0 = d; best = w; } }
    // un passaggio disegnato sopra un muro: a parità di distanza vince il passaggio (se no non si prenderebbe mai)
    let pas = null, dp = 10 / s;
    for (const q of l.passaggi) for (const lato of ['a', 'b']) {
      const t = q[lato];
      const d = Array.isArray(t) ? distSeg(p, { x1: t[0], y1: t[1], x2: t[2], y2: t[3] }) : Infinity;
      if (d < dp) { dp = d; pas = { passaggio: q, lato }; }
    }
    if (pas && (!best || dp <= d0 + 2 / s)) return pas;
    if (best) return { muro: best };
    return null;
  }
  function fineCatena() { stato.catena = null; stato.passo = null; disegnaSegni(); }

  // ---------- Allineare alla griglia (tasto destro su un oggetto, o «Allinea tutto») ----------
  /** L'incrocio della griglia più vicino a (x, y). */
  function incrocio(x, y) {
    const o = typeof gridOrigin === 'function' ? gridOrigin() : rectOf(board), cs = cella();
    return { x: o.x + Math.round((x - o.x) / cs) * cs, y: o.y + Math.round((y - o.y) / cs) * cs };
  }
  /** Tutti gli estremi di muri, porte e passaggi: { x, y, metti(x, y) }. */
  function estremi(l) {
    const out = [];
    for (const w of l.muri) for (const k of [1, 2]) out.push({ x: w['x' + k], y: w['y' + k], og: w, metti: (x, y) => { w['x' + k] = x; w['y' + k] = y; } });
    for (const q of l.passaggi) for (const lt of ['a', 'b']) for (const k of [0, 2]) {
      if (!Array.isArray(q[lt])) continue;
      out.push({ x: q[lt][k], y: q[lt][k + 1], og: q[lt], metti: (x, y) => { q[lt][k] = x; q[lt][k + 1] = y; } });
    }
    return out;
  }
  /** Dove va un estremo: l'estremo di un altro muro vicino (entro un quarto di casella), se no l'incrocio della griglia. */
  function bersaglio(l, x, y, propri) {
    let best = null, d0 = cella() / 4;
    for (const e of estremi(l)) {
      if (propri.has(e.og)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < 0.5) continue;                         // è già attaccato: quello si muove insieme
      if (d < d0) { d0 = d; best = { x: e.x, y: e.y }; }
    }
    return best || incrocio(x, y);
  }
  /** Sposta i punti scelti (e quelli attaccati a loro: i muri restano uniti) sul loro bersaglio. Torna quanti ne ha mossi. */
  function allineaPunti(l, punti, propri) {
    const tutti = estremi(l);
    let n = 0;
    for (const p of punti) {
      const t = bersaglio(l, p.x, p.y, propri);
      if (Math.hypot(t.x - p.x, t.y - p.y) < 1e-6) continue;
      const x0 = p.x, y0 = p.y;
      for (const e of tutti) if (Math.hypot(e.x - x0, e.y - y0) < 0.5) { e.metti(t.x, t.y); e.x = t.x; e.y = t.y; n++; }
    }
    return n;
  }
  /** Tutta la scena: gli estremi vicinissimi (entro 3 unità) diventano uno, e ognuno va sull'incrocio più vicino. */
  function allineaTutto() {
    const l = luceDi(true), tutti = estremi(l), gruppi = [];
    for (const e of tutti) {
      const g = gruppi.find(g => g.some(f => Math.hypot(f.x - e.x, f.y - e.y) < 3));
      if (g) g.push(e); else gruppi.push([e]);
    }
    let n = 0;
    for (const g of gruppi) {
      const mx = g.reduce((s, e) => s + e.x, 0) / g.length, my = g.reduce((s, e) => s + e.y, 0) / g.length, t = incrocio(mx, my);
      for (const e of g) if (e.x !== t.x || e.y !== t.y) { e.metti(t.x, t.y); n++; }
    }
    // i pezzi ridotti a un punto (i due estremi sullo stesso incrocio) non servono più
    l.muri = l.muri.filter(w => Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 0.5);
    if (n) cambiata();
    return n;
  }
  // il menu del tasto destro, nel livello «Luci»: sopra un oggetto, la voce per allineare proprio quello
  if (typeof contextItems === 'function') {
    const prima = contextItems;
    contextItems = function (t, e) {                                            // eslint-disable-line no-global-assign
      if (!luceAttiva() || !t || !t.closest || !t.closest('#viewport') || t.closest('.lPorta')) return prima.apply(this, arguments);
      const l = luceDi(true), p = nelMondo(e);
      const num = t.closest('.lPassoNum');
      const q = num ? { passaggio: l.passaggi[+num.dataset.i], lato: num.dataset.l === 'b' ? 'b' : 'a' } : sotto(p);
      if (!q) return prima.apply(this, arguments);
      const fatto = n => { if (n) cambiata(); else if (typeof netSay === 'function') netSay(tr('È già allineato.')); };
      if (q.luce) return [{ label: '⟦triangularRuler⟧ ' + tr('Allinea la luce al centro della casella'), fn: () => {
        const c = typeof cellCenter === 'function' ? cellCenter(q.luce.x, q.luce.y) : q.luce;
        const n = c.x !== q.luce.x || c.y !== q.luce.y; if (n) delete q.luce.fissa; q.luce.x = c.x; q.luce.y = c.y; fatto(n);
      } }];
      if (q.punti) return [{ label: '⟦triangularRuler⟧ ' + tr('Allinea questo estremo alla griglia'), fn: () => {
        const w = q.punti[0].w, k = q.punti[0].k;
        fatto(allineaPunti(l, [{ x: w['x' + k], y: w['y' + k] }], new Set(q.punti.map(x => x.w))));
      } }];
      if (q.passo) return [{ label: '⟦triangularRuler⟧ ' + tr('Allinea questo estremo alla griglia'), fn: () => {
        const tt = q.passo[q.lato];
        fatto(allineaPunti(l, [{ x: tt[q.k], y: tt[q.k + 1] }], new Set([tt])));
      } }];
      if (q.muro) return [{ label: '⟦triangularRuler⟧ ' + tr(q.muro.porta ? 'Allinea questa porta alla griglia' : 'Allinea questo muro alla griglia'), fn: () => {
        const w = q.muro;
        fatto(allineaPunti(l, [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }], new Set([w])));
      } }];
      if (q.passaggio) return [{ label: '⟦triangularRuler⟧ ' + tr('Allinea questo tratto del passaggio alla griglia'), fn: () => {
        const tt = q.passaggio[q.lato];
        fatto(allineaPunti(l, [{ x: tt[0], y: tt[1] }, { x: tt[2], y: tt[3] }], new Set([tt])));
      } }];
      return prima.apply(this, arguments);
    };
  }

  // ---------- Passaggi (scale, botole…): due tratti lontani collegati, nei due sensi ----------
  /** Quanto spazio libero c'è da una parte del tratto (raggi nel mezzo piano), fino a 10 caselle. */
  function spazioDa(t, lato, segs) {
    const mx = (t[0] + t[2]) / 2, my = (t[1] + t[3]) / 2, dx = t[2] - t[0], dy = t[3] - t[1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L * lato, ny = dx / L * lato, max = cella() * 10, base = Math.atan2(ny, nx);
    let somma = 0;
    for (let i = -3; i <= 3; i++) {
      const a = base + i * Math.PI / 8, rx = Math.cos(a), ry = Math.sin(a), ox = mx + nx * 2, oy = my + ny * 2;
      let best = max;
      for (const s of segs) {
        const sx = s[2] - s[0], sy = s[3] - s[1], den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-12) continue;
        const qx = s[0] - ox, qy = s[1] - oy, k = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
        if (k > 1e-6 && u >= 0 && u <= 1 && k < best) best = k;
      }
      somma += best;
    }
    return somma / 7;
  }
  /** Il verso: entrando nel primo tratto dalla parte libera si deve uscire dall'altro nella sua parte libera. */
  function orienta(l, a, b) {
    const segs = l.muri.filter(w => !(w.porta && w.aperta)).map(w => [w.x1, w.y1, w.x2, w.y2]);
    const libero = t => { const s1 = spazioDa(t, 1, segs), s2 = spazioDa(t, -1, segs); return Math.abs(s1 - s2) < cella() * 0.5 ? 0 : s1 > s2 ? 1 : -1; };
    const la = libero(a), lb = libero(b);
    // con la trasformazione la sinistra di a va sulla sinistra di b, e chi entra da sinistra esce a destra
    return la && lb && la === lb ? [b[2], b[3], b[0], b[1]] : b;
  }
  segni.addEventListener('pointerdown', e => {
    const g = e.target.closest('.lPassoNum'); if (!g || !luceAttiva() || stato.modo !== 'passaggio') return;
    e.stopPropagation(); e.preventDefault();
    const l = luceDi(true), q = l.passaggi[+g.dataset.i]; if (!q) return;
    const pulita = C.pulisci(l), qp = pulita.passaggi.find(x => x.id === String(q.id == null ? '' : q.id).slice(0, 40));
    if (qp && (C.coperto(pulita, qp.a) || C.coperto(pulita, qp.b))) {
      // coperto da un muro: quattro combinazioni, una per tocco (lato aperto, poi verso e di nuovo i due lati)
      const lato = qp.lato || C.latoLibero(pulita, qp.a);
      if (lato > 0) q.lato = -1;
      else { q.lato = 1; q.b = [q.b[2], q.b[3], q.b[0], q.b[1]]; }
      if (typeof netSay === 'function') netSay(tr('Passaggio {n}: cambiati verso e lato aperto (la freccia indica il lato da cui si passa).', { n: +g.dataset.i + 1 }));
    } else {
      q.b = [q.b[2], q.b[3], q.b[0], q.b[1]];
      if (typeof netSay === 'function') netSay(tr('Passaggio {n}: verso invertito.', { n: +g.dataset.i + 1 }));
    }
    cambiata();
  });
  /** Una porta larga una casella dove hai cliccato sul muro: il muro resta prima e dopo. */
  function metteiPorta(l, w, p) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = Math.hypot(dx, dy) || 1;
    let t = ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / (L * L);
    const meta = Math.min(0.5, cella() / 2 / L);
    t = Math.max(meta, Math.min(1 - meta, t));
    const a = { x: w.x1 + dx * (t - meta), y: w.y1 + dy * (t - meta) }, b = { x: w.x1 + dx * (t + meta), y: w.y1 + dy * (t + meta) };
    const i = l.muri.indexOf(w), pezzi = [], sp = w.sp ? { sp: w.sp } : {};   // i pezzi tengono lo spessore del muro
    if (t - meta > 1e-3) pezzi.push({ id: nuovoId(), x1: w.x1, y1: w.y1, x2: a.x, y2: a.y, ...sp });
    pezzi.push({ id: nuovoId(), x1: a.x, y1: a.y, x2: b.x, y2: b.y, porta: true, aperta: false, ...sp });
    if (t + meta < 1 - 1e-3) pezzi.push({ id: nuovoId(), x1: b.x, y1: b.y, x2: w.x2, y2: w.y2, ...sp });
    l.muri.splice(i, 1, ...pezzi);
  }

  viewport.addEventListener('pointerdown', e => {
    if (!luceAttiva() || e.button !== 0 || e.target.closest('.lPorta') || (stato.modo === 'passaggio' && e.target.closest('.lPassoNum'))) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const l = luceDi(true), p0 = nelMondo(e);
    if (stato.modo === 'chiave') {                     // un tocco su una porta: chiusa a chiave, o di nuovo senza
      const q = sotto(p0);
      if (q && q.muro && q.muro.porta) chiaveAllaPorta(q.muro);
      return;
    }
    if (stato.modo === 'porta' && !stato.catena) {
      // clic su un muro: lì diventa una porta larga una casella (il muro si divide in due pezzi)
      const q = sotto(p0);
      if (q && q.muro && !q.muro.porta) { metteiPorta(l, q.muro, p0); cambiata(); return; }
    }
    if (stato.modo === 'passaggio') {
      // quattro clic: inizio e fine del primo tratto, poi inizio e fine del secondo
      const p = agganciaPunto(p0, e);
      if (!stato.catena) { stato.catena = p; stato.cursore = p; disegnaSegni(); return; }
      const a = stato.catena;
      if (Math.hypot(p.x - a.x, p.y - a.y) * view.s < 4) return;
      const t = [a.x, a.y, p.x, p.y];
      stato.catena = null;
      if (!stato.passo || !stato.passo.a) { stato.passo = { a: t }; disegnaSegni(); sincronizza(); return; }
      // il lato aperto (conta se sopra c'è un muro): quello del primo tratto con più spazio libero
      l.passaggi.push({ id: nuovoId(), a: stato.passo.a, b: orienta(l, stato.passo.a, t), lato: C.latoLibero(C.pulisci(l), stato.passo.a) });
      stato.passo = null;
      if (typeof netSay === 'function') netSay(tr('Passaggio {n} creato: chi lo attraversa esce dall\'altra parte.', { n: l.passaggi.length }));
      cambiata(); sincronizza();
      return;
    }
    if (stato.modo === 'stanza') {
      const p = agganciaPunto(p0, e);
      stato.stanza = { a: p, b: p, id: e.pointerId }; viewport.setPointerCapture(e.pointerId); disegnaSegni();
      return;
    }
    if (stato.modo === 'muro' || stato.modo === 'porta') {
      const p = agganciaPunto(p0, e);
      if (!stato.catena) { stato.catena = p; stato.cursore = p; disegnaSegni(); return; }
      const a = stato.catena;
      if (Math.hypot(p.x - a.x, p.y - a.y) * view.s < 4) { fineCatena(); return; }      // due tocchi sullo stesso punto: fine
      l.muri.push({ id: nuovoId(), x1: a.x, y1: a.y, x2: p.x, y2: p.y, porta: stato.modo === 'porta', aperta: false });
      stato.catena = stato.modo === 'porta' ? null : p;
      cambiata();
      return;
    }
    if (stato.modo === 'luce') {
      const q = sotto(p0);
      if (q && q.luce) { stato.presa = { luce: q.luce, id: e.pointerId }; viewport.setPointerCapture(e.pointerId); return; }
      const p = typeof grid !== 'undefined' && grid.snap && typeof cellCenter === 'function' ? cellCenter(p0.x, p0.y) : p0;
      l.luci.push({ id: nuovoId(), x: p.x, y: p.y, r: stato.r, rf: stato.rf, col: stato.col });
      cambiata();
      return;
    }
    if (stato.modo === 'gomma') {
      const q = sotto(p0);
      if (q && q.luce) l.luci = l.luci.filter(x => x !== q.luce);
      else if (q && (q.passo || q.passaggio)) { const via = q.passo || q.passaggio; l.passaggi = l.passaggi.filter(x => x !== via); }
      else if (q && q.punti) { const via = new Set(q.punti.map(x => x.w)); l.muri = l.muri.filter(w => !via.has(w)); }
      else if (q && q.muro) l.muri = l.muri.filter(w => w !== q.muro);
      else return;
      cambiata();
      return;
    }
    if (stato.modo === 'sposta') {
      // il numero di un passaggio: trascinandolo il suo tratto ruota attorno al centro (Maiusc: a scatti di 15°)
      const num = e.target.closest && e.target.closest('.lPassoNum');
      if (num) {
        const q = l.passaggi[+num.dataset.i], lt = num.dataset.l === 'b' ? 'b' : 'a';
        if (!q || !Array.isArray(q[lt])) return;
        const t = q[lt], cx = (t[0] + t[2]) / 2, cy = (t[1] + t[3]) / 2;
        stato.presa = { ruota: q, lato: lt, cx, cy, a0: Math.atan2(p0.y - cy, p0.x - cx), orig: t.slice(), id: e.pointerId };
        viewport.setPointerCapture(e.pointerId);
        return;
      }
      const q = sotto(p0);
      if (!q) return;
      stato.presa = { ...q, id: e.pointerId, da: p0, orig: q.muro ? { ...q.muro } : q.passaggio ? q.passaggio[q.lato].slice() : null };
      viewport.setPointerCapture(e.pointerId);
    }
  }, true);
  viewport.addEventListener('pointermove', e => {
    if (!luceAttiva()) return;
    const p0 = nelMondo(e);
    if (stato.catena) { stato.cursore = agganciaPunto(p0, e); disegnaSegni(); }
    if (stato.stanza && stato.stanza.id === e.pointerId) { e.stopImmediatePropagation(); stato.stanza.b = agganciaPunto(p0, e); disegnaSegni(); return; }
    const g = stato.presa;
    if (!g || g.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    if (g.luce) { g.luce.x = p0.x; g.luce.y = p0.y; delete g.luce.fissa; }
    else if (g.passo) { const p = agganciaPunto(p0, e); g.passo[g.lato][g.k] = p.x; g.passo[g.lato][g.k + 1] = p.y; }
    else if (g.passaggio) {                            // un tratto del passaggio intero, dove vuoi (senza agganci; l'altro tratto resta)
      const dx = p0.x - g.da.x, dy = p0.y - g.da.y, o = g.orig;
      g.passaggio[g.lato] = [o[0] + dx, o[1] + dy, o[2] + dx, o[3] + dy];
    }
    else if (g.ruota) {
      let a = Math.atan2(p0.y - g.cy, p0.x - g.cx) - g.a0;
      if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
      const c = Math.cos(a), sn = Math.sin(a), o = g.orig, r = (x, y) => [g.cx + (x - g.cx) * c - (y - g.cy) * sn, g.cy + (x - g.cx) * sn + (y - g.cy) * c];
      g.ruota[g.lato] = [...r(o[0], o[1]), ...r(o[2], o[3])];
    }
    else if (g.punti) { const p = agganciaPunto(p0, e); for (const { w, k } of g.punti) { w['x' + k] = p.x; w['y' + k] = p.y; } }
    else if (g.muro) { const dx = p0.x - g.da.x, dy = p0.y - g.da.y; Object.assign(g.muro, { x1: g.orig.x1 + dx, y1: g.orig.y1 + dy, x2: g.orig.x2 + dx, y2: g.orig.y2 + dy }); }
    disegnaSegni();
    // l'anteprima si ridisegna una volta per fotogramma, non a ogni movimento del mouse (con tante luci scattava)
    if (stato.anteprima && !attMossa) attMossa = requestAnimationFrame(() => { attMossa = 0; disegna(); });
  }, true);
  let attMossa = 0;
  const lascia = e => {
    if (stato.stanza && stato.stanza.id === e.pointerId) {
      const { a, b } = stato.stanza; stato.stanza = null;
      if (Math.abs(b.x - a.x) * view.s > 6 && Math.abs(b.y - a.y) * view.s > 6) {
        const l = luceDi(true), x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
        for (const [p, q, r, t] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) l.muri.push({ id: nuovoId(), x1: p, y1: q, x2: r, y2: t });
        cambiata();
      } else disegnaSegni();
      return;
    }
    if (!stato.presa || stato.presa.id !== e.pointerId) return;
    stato.presa = null; cambiata();
  };
  viewport.addEventListener('pointerup', lascia, true);
  viewport.addEventListener('pointercancel', lascia, true);
  viewport.addEventListener('dblclick', e => { if (luceAttiva() && stato.catena) { e.stopImmediatePropagation(); fineCatena(); } }, true);
  addEventListener('keydown', e => {
    if (!luceAttiva() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName)) return;
    if ((e.key === 'Escape' || e.key === 'Enter') && (stato.catena || stato.passo)) { e.preventDefault(); fineCatena(); sincronizza(); }
  });

  /** Il conteggio del movimento è cambiato (o è arrivata un'altra scena): le altre caselle che lo mostrano
   *  (pannello Turni, Impostazioni › Movimento in questa scena) si rimettono in pari. Il dato è uno solo: luce.velocita. */
  function avvisaVelocita() { document.dispatchEvent(new CustomEvent('libre:velocita')); }

  /** Qualcosa è cambiato: si ridisegna e si salva (col server acceso, il salvataggio lo manda anche ai giocatori). */
  function cambiata() {
    disegnaSegni(); disegna(); sincronizza();
    if (typeof fogApply === 'function') fogApply();
    scheduleBoardSave();
  }

  // ======================= Lo strumento nel menu: «Visibilità» (nebbia + luci in un pannello solo) =======================
  // In cima: come vedono i giocatori (tutto, nebbia, luce dinamica, entrambe), l'anteprima e una lista di
  // controllo che dice cosa manca. Sotto, quattro schede: Nebbia (gli strumenti di fog.js, spostati qui),
  // Luci, Muri e porte, Party e visione. La logica resta in fog.js e qui sopra: cambia solo il pannello.
  const ICONA = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const MODI_VISTA = [
    ['tutto', '⟦eye⟧ Tutto visibile', 'I giocatori vedono tutta la mappa.'],
    ['nebbia', '⟦cloud⟧ Nebbia', 'Vedono solo quello che scopri tu con la nebbia.'],
    ['luce', '⟦lightBulb⟧ Luce dinamica', 'Vedono quello che il party vede davvero: muri, luci e buio.'],
    ['entrambe', '⟦cloud⟧⟦lightBulb⟧ Entrambe', 'La luce dinamica dove segni le «zone luce», la nebbia altrove.']
  ];
  const AMBIENTI = [
    ['luce', '⟦sun⟧ Giorno', 'Si vede tutto quello che il party ha davanti, fin dove non ci sono muri.'],
    ['penombra', '⟦sunBehindCloud⟧ Penombra', 'Si vede tutto, ma scuro: le luci e la scurovisione fanno vedere meglio.'],
    ['buio', '⟦newMoon⟧ Buio', 'Si vede solo dove arrivano le luci o la scurovisione.']
  ];
  const box = mk('div', 'tool glass', IC.h(`<button class="tgrip" type="button" aria-label="${tr('Visibilità')}" title="${tr('Visibilità: nebbia, luci, muri')}">${ICONA}</button>
    <div class="tbody" inert>
      <div class="visTesta">
        <div class="lSeg visModi" id="visModi" role="radiogroup" aria-label="${tr('Come vedono i giocatori')}">${MODI_VISTA.map(([v, n]) => `<button type="button" role="radio" data-v="${v}">${tr(n)}</button>`).join('')}</div>
        <p class="tnote" id="visModoNota"></p>
        <label class="trow visAnte"><input id="luceAnte" type="checkbox"> ${tr('Anteprima: come la vedono i giocatori')}</label>
        <ul class="visCheck" id="visCheck"></ul>
        <div class="visPrimi" id="visPrimi" hidden>
          <b>${tr('Primi passi')}</b>
          <button type="button" data-vai="muri">1. ${tr('Disegna i muri')}</button>
          <button type="button" data-vai="luci">2. ${tr('Metti una luce')}</button>
          <button type="button" data-vai="party">3. ${tr('Scegli chi è del party')}</button>
        </div>
      </div>
      <div class="visTab" role="tablist">
        <button type="button" role="tab" data-tab="nebbia">⟦cloud⟧ ${tr('Nebbia')}</button><button type="button" role="tab" data-tab="luci">⟦lightBulb⟧ ${tr('Luci')}</button><button type="button" role="tab" data-tab="muri">⟦brick⟧ ${tr('Muri e porte')}</button><button type="button" role="tab" data-tab="party">⟦peopleHoldingHands⟧ ${tr('Party')}</button>
      </div>
      <div class="visPane" data-pane="nebbia" id="visNebbia"></div>
      <div class="visPane" data-pane="luci">
        <div class="lSeg visAmb" id="luceAmb">${AMBIENTI.map(([v, n]) => `<button type="button" data-v="${v}">${tr(n)}</button>`).join('')}</div>
        <p class="tnote" id="luceAmbNota"></p>
        <div class="trow lModi" data-modi="luci">
          <button type="button" data-m="luce" title="${tr('Un clic per mettere una luce; trascina una luce per spostarla')}">⟦lightBulb⟧ ${tr('Metti')}</button>
          <button type="button" data-m="sposta">⟦raisedHand⟧ ${tr('Sposta')}</button>
          <button type="button" data-m="gomma">⟦sponge⟧ ${tr('Gomma')}</button>
        </div>
        <div id="luceNuova">
          <label class="trow">${tr('Luce intensa')} <input id="luceR" type="number" min="0" max="200" step="5"> <span class="lU"></span></label>
          <label class="trow">${tr('Luce fioca oltre')} <input id="luceRf" type="number" min="0" max="200" step="5"> <span class="lU"></span></label>
          <label class="trow">${tr('Colore')} <input id="luceCol" type="color"></label>
        </div>
        <p class="tnote">${tr('Una torcia o una lanterna in mano a un personaggio: menu del segnalino → «Luce e visione».')}</p>
      </div>
      <div class="visPane" data-pane="muri">
        <div class="trow lModi" data-modi="muri">
          <button type="button" data-m="muro">⟦brick⟧ ${tr('Muro')}</button>
          <button type="button" data-m="stanza">▭ ${tr('Stanza')}</button>
          <button type="button" data-m="porta">⟦door⟧ ${tr('Porta')}</button>
          <button type="button" data-m="chiave" title="${tr('Chiudi a chiave una porta: i giocatori non la possono aprire')}">⟦locked⟧ ${tr('Chiave')}</button>
          <button type="button" data-m="passaggio" title="${tr('Collega due punti lontani della mappa (per esempio le scale fra due piani)')}">⟦cyclone⟧ ${tr('Passaggio')}</button>
          <button type="button" data-m="sposta">⟦raisedHand⟧ ${tr('Sposta')}</button>
          <button type="button" data-m="gomma">⟦sponge⟧ ${tr('Gomma')}</button>
        </div>
        <div class="trow"><button id="luceAllinea" type="button" title="${tr('Ogni estremo di muri, porte e passaggi va sull\'incrocio della griglia più vicino; gli estremi vicinissimi fra loro si uniscono (si annulla con ↶)')}">⟦triangularRuler⟧ ${tr('Allinea tutto alla griglia')}</button></div>
        <div class="trow"><button id="luceFine" type="button">${tr('Fine muro')}</button><button id="luceAnnulla" type="button" title="Cmd/Ctrl+Z">${tr('↶ Annulla')}</button><button id="luceRipeti" type="button" title="Cmd/Ctrl+Maiusc+Z">↷ ${tr('Ripeti')}</button></div>
        <label class="trow"><input id="luceSolidi" type="checkbox"> ${tr('I muri non si attraversano (i giocatori non ci passano)')}</label>
        <label class="trow"><input id="luceVel" type="checkbox"> ${tr('Nelle scene di battaglia il movimento dei giocatori è limitato dalla Velocità della scheda')}</label>
      </div>
      <div class="visPane" data-pane="party">
        <label class="trow"><input id="luceCond" type="checkbox"> ${tr('Visione condivisa (tutti vedono quello che vede il party)')}</label>
        <div class="trow lRiga"><span>${tr('Già visto')}</span><span class="lSeg" id="luceRic">
          <button type="button" data-v="scuro" title="${tr('Quello che il party ha già visto resta, scuro e senza i segnalini degli altri')}">${tr('Resta, scuro')}</button><button type="button" data-v="nero" title="${tr('Si vede solo quello che il party vede adesso')}">${tr('Torna nero')}</button></span></div>
        <div class="trow"><button id="luceDim" type="button">${tr('Dimentica il già visto')}</button></div>
        <p class="tnote">${tr('I segnalini della scena: spunta chi fa parte del party (vede e scopre la mappa).')}</p>
        <ul class="visParty" id="visParty"></ul>
      </div>
      <p class="tnote" id="luceTip"></p>
    </div>`));
  box.id = 'luceBox';
  document.body.appendChild(box);
  const $l = id => document.getElementById(id);
  // gli strumenti della nebbia (fog.js) vengono qui, nella loro scheda: restano gli stessi elementi, con gli stessi comandi
  if (typeof fogBox !== 'undefined' && fogBox) {
    const fb = fogBox.querySelector('.tbody');
    if (fb) $l('visNebbia').append(...fb.childNodes);
    const acceso = $l('fogOn'); if (acceso) acceso.closest('label').hidden = true;   // lo sostituisce «come vedono i giocatori»
    fogBox.remove();
  }
  const TIP = {
    muro: 'Un clic per ogni angolo del muro. Doppio clic, Invio o un altro clic sullo stesso punto per finire. Gli estremi si agganciano ai muri vicini e agli incroci della griglia (Alt: no).',
    stanza: 'Trascina da un angolo all\'altro: quattro muri. Poi le porte con «Porta», cliccando su un muro.',
    porta: 'Clicca su un muro: lì diventa una porta larga una casella. Oppure due clic: dove comincia e dove finisce. Un tocco sul simbolo la apre o la chiude, anche dagli altri livelli.',
    luce: 'Un clic dove vuoi la luce (con le misure qui sopra). Trascina una luce per spostarla.',
    passaggio: 'Collega due punti lontani, nei due sensi (per esempio le scale fra due piani sulla stessa mappa): due clic per il primo tratto (la cima delle scale), due clic per il secondo (il fondo delle scale nell\'altro piano). La luce ci passa come se fossero attaccati, e chi ci cammina attraverso esce dall\'altra parte. Se esce dal lato sbagliato, tocca il numero del passaggio per invertirlo.',
    chiave: 'Tocca una porta per chiuderla a chiave: i giocatori non la possono aprire finché non la tocchi di nuovo. Anche fuori da qui: tasto destro sul simbolo della porta.',
    sposta: 'Trascina un estremo (si spostano insieme tutti i muri che ci arrivano), un muro intero, una luce, l\'estremo di un passaggio o un suo tratto intero (dove vuoi, senza agganci). Trascina il numero di un passaggio per ruotarlo (Maiusc: a scatti di 15°). Tasto destro su un oggetto: «Allinea alla griglia».',
    gomma: 'Tocca un muro, una porta, una luce o un passaggio per toglierli.'
  };
  let scheda = 'luci';
  const MODI_TAB = { luci: ['luce', 'sposta', 'gomma'], muri: ['muro', 'stanza', 'porta', 'chiave', 'passaggio', 'sposta', 'gomma'] };
  function modoVista() {
    const l = luceDi(false), f = cur && cur.fog;
    const n = !!(f && f.on), lu = !!(l && l.on);
    return n && lu ? 'entrambe' : lu ? 'luce' : n ? 'nebbia' : 'tutto';
  }
  window.luceSincronizza = () => sincronizza();
  function partyDiScena() {
    return [...world.querySelectorAll('.photo')].filter(p => (p.dataset.layer || 'tokens') === 'tokens' && !p._shape);
  }
  function sincronizza() {
    const l = luceDi(false), mv = modoVista(), aperto = box.classList.contains('open');
    box.querySelectorAll('#visModi button').forEach(b => { const on = b.dataset.v === mv; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    $l('visModoNota').textContent = tr(MODI_VISTA.find(x => x[0] === mv)[2]);
    const amb = (l && l.ambiente) || 'buio';
    box.querySelectorAll('#luceAmb button').forEach(b => b.classList.toggle('on', b.dataset.v === amb));
    $l('luceAmbNota').textContent = tr(AMBIENTI.find(x => x[0] === amb)[2]);
    box.querySelectorAll('.visTab button').forEach(b => { const on = b.dataset.tab === scheda; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    box.querySelectorAll('.visPane').forEach(p => { p.hidden = p.dataset.pane !== scheda; });
    $l('luceCond').checked = !(l && l.condivisa === false);
    $l('luceSolidi').checked = !!(l && l.solidi);
    $l('luceVel').checked = !(l && l.velocita === false);
    box.querySelectorAll('#luceRic button').forEach(b => b.classList.toggle('on', b.dataset.v === ((l && l.ricordo) || 'scuro')));
    box.querySelectorAll('[data-modi] button').forEach(b => b.classList.toggle('on', b.dataset.m === stato.modo));
    $l('luceTip').textContent = scheda === 'luci' || scheda === 'muri' ? tr(TIP[stato.modo] || '') + (stato.modo === 'passaggio' && stato.passo ? ' ' + tr('Ora il secondo tratto.') : '') : '';
    $l('luceNuova').hidden = stato.modo !== 'luce';
    $l('luceFine').hidden = !(stato.modo === 'muro' || stato.modo === 'porta');
    if (document.activeElement !== $l('luceR')) $l('luceR').value = +(stato.r * perCasella()).toFixed(1);
    if (document.activeElement !== $l('luceRf')) $l('luceRf').value = +(stato.rf * perCasella()).toFixed(1);
    $l('luceR').step = $l('luceRf').step = perCasella();
    $l('luceCol').value = stato.col;
    box.querySelectorAll('.lU').forEach(s => { s.textContent = unita(); });
    $l('luceAnte').checked = stato.anteprima;
    // la lista di controllo: con la luce dinamica accesa, cosa c'è e cosa manca (così un'anteprima nera ha sempre una spiegazione)
    const muri = l ? l.muri.filter(w => !w.porta).length : 0, porte = l ? l.muri.filter(w => w.porta).length : 0;
    const tokens = partyDiScena(), party = tokens.filter(delParty);
    const luciT = tokens.filter(p => { const x = luceSegnalino(p); return x && (x.r > 0 || x.rf > 0); }).length, luci = (l ? l.luci.length : 0) + luciT;
    const scuro = party.some(p => (p.dataset.scuro != null ? +p.dataset.scuro : C.scurovisione((sheets.find(s => s.id === p.dataset.sheet) || {}).f, settings.unit)) > 0);
    const voci = [];
    if (l && l.on) {
      voci.push([true, tr('Luce dinamica accesa')]);
      voci.push([muri + porte > 0, muri + porte ? tr('{n} muri, {p} porte', { n: muri, p: porte }) : tr('nessun muro: si vede fino al bordo della mappa'), 'muri', true]);
      if (l.passaggi.length) voci.push([true, tr('{n} passaggi', { n: l.passaggi.length }), 'muri', true]);
      voci.push([amb !== 'buio' || luci > 0 || scuro, amb !== 'buio' ? tr('è giorno o penombra: le luci non servono') : luci ? tr('{n} luci', { n: luci }) : scuro ? tr('nessuna luce, ma c\'è la scurovisione') : tr('al buio e senza luci: il party non vede niente'), 'luci']);
      voci.push([party.length > 0, party.length ? tr('{n} segnalini nel party', { n: party.length }) : tr('nessun segnalino del party (tocca per sceglierlo)'), 'party']);
    }
    $l('visCheck').replaceChildren(...voci.map(([ok, t, vai, solo]) => {
      const li = document.createElement('li'); li.className = ok ? 'ok' : (solo ? 'info' : 'no');
      li.textContent = (ok ? '✓ ' : solo ? '· ' : '✗ ') + t;
      if (vai) { li.dataset.vai = vai; li.tabIndex = 0; li.setAttribute('role', 'button'); }
      return li;
    }));
    $l('visPrimi').hidden = !(l && l.on && !l.muri.length && !l.luci.length);
    // i segnalini della scena, per scegliere il party
    $l('visParty').replaceChildren(...tokens.map(p => {
      const li = document.createElement('li'), c = document.createElement('input'), sh = sheets.find(s => s.id === p.dataset.sheet);
      c.type = 'checkbox'; c.checked = delParty(p);
      c.addEventListener('change', () => { p.dataset.party = c.checked ? '1' : '0'; cambiata(); });
      const sc = p.dataset.scuro != null ? +p.dataset.scuro : C.scurovisione(sh && sh.f, settings.unit), lt = luceSegnalino(p);
      const info = [sc > 0 ? '⟦waxingCrescentMoon⟧ ' + +(sc * perCasella()).toFixed(1) + ' ' + unita() : '', lt && (lt.r || lt.rf) ? '⟦lightBulb⟧' : ''].filter(Boolean).join(' ');
      const lab = document.createElement('label'); lab.append(c, ' ' + (p.dataset.name || (sh && sh.name) || tr('Segnalino')), info ? IC.rich(document.createElement('small'), ' ' + info) : '');
      li.append(lab);
      return li;
    }));
    if (!tokens.length) $l('visParty').innerHTML = IC.h(`<li class="vuoto">${tr('Nessun segnalino in questa scena.')}</li>`);
    box.classList.toggle('toolOn', aperto || !!(l && l.on) || !!(cur && cur.fog && cur.fog.on));
    if (aperto && typeof misuraPannello === 'function') misuraPannello(box);
  }
  /** La scheda aperta decide che cosa fa il mouse sulla mappa: dipingere la nebbia, mettere luci, muri… */
  function applicaScheda() {
    const aperto = box.classList.contains('open');
    if (typeof fogTool !== 'undefined') fogTool.on = aperto && scheda === 'nebbia';
    if (aperto && (scheda === 'luci' || scheda === 'muri')) {
      if (!MODI_TAB[scheda].includes(stato.modo)) stato.modo = MODI_TAB[scheda][0];
      if (layer !== 'luce') setLayer('luce');
    } else if (layer === 'luce') setLayer('tokens');
    stato.catena = null;
    if (typeof fogSync === 'function') fogSync();
    if (typeof fogApply === 'function') fogApply();
    disegnaSegni(); sincronizza();
  }
  function vaiScheda(t) { scheda = t; applicaScheda(); }
  box.querySelector('.visTab').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) vaiScheda(b.dataset.tab); });
  box.addEventListener('click', e => { const v = e.target.closest('[data-vai]'); if (v) vaiScheda(v.dataset.vai); });
  box.addEventListener('keydown', e => { const v = e.target.closest('li[data-vai]'); if (v && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); vaiScheda(v.dataset.vai); } });
  $l('visModi').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const v = b.dataset.v, l = luceDi(true);
    l.on = v === 'luce' || v === 'entrambe';
    const conNebbia = v === 'nebbia' || v === 'entrambe';
    if (conNebbia || (cur && cur.fog)) { const f = fogOf(true); f.on = conNebbia; if (typeof fogPush === 'function') fogPush(); }
    if (conNebbia && !l.on) scheda = 'nebbia'; else if (l.on && scheda === 'nebbia' && !conNebbia) scheda = 'luci';
    applicaScheda(); cambiata();
  });
  $l('luceCond').addEventListener('input', e => { luceDi(true).condivisa = e.target.checked; cambiata(); });
  $l('luceSolidi').addEventListener('input', e => { luceDi(true).solidi = e.target.checked; cambiata(); });
  $l('luceVel').addEventListener('input', e => { luceDi(true).velocita = e.target.checked; cambiata(); avvisaVelocita(); });
  $l('luceAmb').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { luceDi(true).ambiente = b.dataset.v; cambiata(); } });
  $l('luceRic').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { luceDi(true).ricordo = b.dataset.v; cambiata(); } });
  box.querySelectorAll('[data-modi]').forEach(g => g.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    stato.modo = b.dataset.m; stato.catena = null; stato.stanza = null; stato.passo = null;
    if (typeof layer !== 'undefined' && layer !== 'luce') setLayer('luce');
    sincronizza(); disegnaSegni();
  }));
  $l('luceR').addEventListener('input', e => { stato.r = Math.max(0, +e.target.value || 0) / perCasella(); });
  $l('luceRf').addEventListener('input', e => { stato.rf = Math.max(0, +e.target.value || 0) / perCasella(); });
  $l('luceCol').addEventListener('input', e => { stato.col = e.target.value; });
  $l('luceAnte').addEventListener('input', e => { stato.anteprima = e.target.checked; disegna(); disegnaSegni(); if (typeof fogApply === 'function') fogApply(); });
  $l('luceFine').addEventListener('click', fineCatena);
  $l('luceAllinea').addEventListener('click', () => {
    const n = allineaTutto();
    if (typeof netSay === 'function') netSay(n ? tr('Allineati alla griglia {n} estremi di muri, porte e passaggi (↶ per annullare).', { n }) : tr('Era già tutto allineato alla griglia.'));
  });
  $l('luceAnnulla').addEventListener('click', () => { if (typeof annullaMappa === 'function') annullaMappa().then(() => { disegnaSegni(); sincronizza(); }); });
  $l('luceRipeti').addEventListener('click', () => { if (typeof ripetiMappa === 'function') ripetiMappa().then(() => { disegnaSegni(); sincronizza(); }); });
  $l('luceDim').addEventListener('click', () => {
    if (!cur) return;
    qui.delete(cur.id);
    if (typeof NET !== 'undefined' && NET.on && typeof intent === 'function') intent('luce.dimentica', { scene: cur.id });
    else disegna();
    if (typeof netSay === 'function') netSay(tr('Il party ha dimenticato quello che aveva visto in questa scena.'));
  });
  box.querySelector('.tgrip').addEventListener('click', () => {
    const open = !box.classList.contains('open');
    toggleOpen(box, open);
    if (open && typeof setPen === 'function') setPen(false);
    applicaScheda();
  });
  registerTool('luce', box, box.querySelector('.tgrip'), 'Visibilità');
  window.visibilitaScheda = vaiScheda;
  window.anteprimaGiocatori = () => stato.anteprima;

  // ======================= Il livello «Luci» =======================
  if (typeof setLayer === 'function') {
    const prima = setLayer;
    setLayer = function (l) {                                         // eslint-disable-line no-global-assign
      if (l === 'luce' && !conduco()) l = 'tokens';
      prima.call(this, l);
      viewport.classList.toggle('layer-luce', l === 'luce');
      if (l !== 'luce') stato.catena = null;
      disegnaSegni(); sincronizza();
      if (typeof fogApply === 'function') fogApply();
    };
    const b = document.querySelector('#layerSwitch [data-layer="luce"]');
    if (b) { b.replaceWith(b.cloneNode(true)); document.querySelector('#layerSwitch [data-layer="luce"]').addEventListener('click', () => setLayer('luce')); }
  }

  // ======================= Il menu del segnalino (solo chi conduce) =======================
  if (typeof tokenMenu === 'function') {
    const prima = tokenMenu;
    tokenMenu = function (el) {                                      // eslint-disable-line no-global-assign
      const items = prima.apply(this, arguments);
      if (el._shape || (el.dataset.layer || 'tokens') !== 'tokens') return items;
      if (!conduco()) {                                              // chi gioca: solo la torcia del proprio personaggio
        if (el.dataset.pid && el.dataset.pid !== 'pending' && torciaMia(el)) {
          const i = items.indexOf('-'), on = accesa(el);
          items.splice(i >= 0 ? i : 0, 0, { label: on ? tr('⟦fire⟧ Spegni la torcia') : tr('⟦fire⟧ Accendi la torcia'), fn: () => torcia(el, !on) });
        }
        return items;
      }
      const pc = perCasella(), u = unita(), lt = luceSegnalino(el);
      const metti = v => { if (v) el.dataset.luce = JSON.stringify(v); else delete el.dataset.luce; segnoLuce(el); cambiata(); };
      const tipi = [['Candela', 1, 1, '#ffb347'], ['Torcia', 4, 4, '#ffb347'], ['Lanterna', 6, 6, '#ffd27a'], ['Luce (incantesimo)', 4, 4, '#ffffff']];
      const sh = el.dataset.sheet && sheets.find(s => s.id === el.dataset.sheet), scSch = C.scurovisione(sh && sh.f, settings.unit);
      const scuro = el.dataset.scuro;
      const party = delParty(el);
      const voce = {
        label: '⟦lightBulb⟧ ' + tr('Luce e visione'), items: [
          { label: (!lt ? '✓ ' : '') + tr('Nessuna luce'), fn: () => metti(null) },
          ...tipi.map(([n, r, rf, col]) => ({ label: (lt && lt.r === r && lt.rf === rf ? '✓ ' : '') + `${tr(n)} (${r * pc}/${(r + rf) * pc} ${u})`, fn: () => metti({ r, rf, col }) })),
          { label: tr('Luce su misura…'), fn: () => {
            const v = prompt(tr('Luce intensa e fioca oltre, in') + ' ' + u + ' (' + tr('es.') + ' 20 20)', lt ? `${lt.r * pc} ${lt.rf * pc}` : `${4 * pc} ${4 * pc}`);
            if (v == null) return;
            const [a, b] = String(v).split(/[\s,;/]+/).map(x => Math.max(0, parseFloat(String(x).replace(',', '.')) || 0));
            metti(a || b ? { r: (a || 0) / pc, rf: (b || 0) / pc, col: (lt && lt.col) || '#ffd27a' } : null);
          } },
          '-',
          { label: (party ? '✓ ' : '') + tr('Fa parte del party (vede e scopre la mappa)'), fn: () => { el.dataset.party = party ? '0' : '1'; cambiata(); } },
          { label: tr('Scurovisione'), items: [
            { label: (scuro == null ? '✓ ' : '') + tr('Dalla scheda') + (scSch ? ` (${+(scSch * pc).toFixed(1)} ${u})` : ` (${tr('nessuna')})`), fn: () => { delete el.dataset.scuro; cambiata(); } },
            ...[0, 12, 24].map(c => ({ label: (scuro != null && +scuro === c ? '✓ ' : '') + (c ? `${c * pc} ${u}` : tr('Nessuna')), fn: () => { el.dataset.scuro = String(c); cambiata(); } })),
            { label: (scuro != null && ![0, 12, 24].includes(+scuro) ? '✓ ' : '') + tr('Su misura…'), fn: () => {
              const v = prompt(tr('Scurovisione: per esempio 60 ft, 18 m, no'), scuro != null ? `${+(+scuro * pc).toFixed(1)} ${u}` : '');
              if (v == null) return;
              const r = C.leggiDistanza(v, settings.unit);
              if (!r.ok) { alert(tr('Non capisco: scrivi per esempio 60 ft')); return; }
              el.dataset.scuro = String(+r.caselle.toFixed(2)); cambiata();
            } }
          ] }
        ]
      };
      const i = items.lastIndexOf('-');
      items.splice(i >= 0 ? i : items.length, 0, voce);
      return items;
    };
  }

  // dai dati salvati (o arrivati dal server) al segnalino, e ritorno
  if (typeof window.fxDaDati === 'function') {
    const prima = window.fxDaDati;
    window.fxDaDati = function (el, p) {
      prima.apply(this, arguments);
      if (p.luce && typeof p.luce === 'object') el.dataset.luce = JSON.stringify({ r: +p.luce.r || 0, rf: +p.luce.rf || 0, col: p.luce.col }); else delete el.dataset.luce;
      segnoLuce(el);
      if (p.party === true) el.dataset.party = '1'; else if (p.party === false) el.dataset.party = '0'; else delete el.dataset.party;
      if (p.scuro != null && Number.isFinite(+p.scuro)) el.dataset.scuro = String(+p.scuro); else delete el.dataset.scuro;
    };
  }
  window.luceDatiSegnalino = p => ({
    luce: luceSegnalino(p) || undefined,
    party: p.dataset.party === '1' ? true : p.dataset.party === '0' ? false : undefined,
    scuro: p.dataset.scuro != null ? +p.dataset.scuro : undefined
  });

  // ======================= Quando ridisegnare =======================
  let att = 0;
  const presto = () => { if (att) return; att = requestAnimationFrame(() => { att = 0; disegna(); disegnaSegni(); }); };
  if (typeof showScene === 'function') {
    const prima = showScene;
    showScene = async function () {                                 // eslint-disable-line no-global-assign
      const r = await prima.apply(this, arguments);
      stato.catena = null; aggancia(); disegna(); disegnaSegni(); sincronizza();
      // i segnalini e lo sfondo della scena nuova possono arrivare un attimo dopo: senza un secondo
      // disegno l'anteprima restava tutta buia (senza nessuno che vede) finché non si spostava la mappa
      setTimeout(presto, 250); setTimeout(presto, 1000);
      return r;
    };
  }
  if (typeof scheduleBoardSave === 'function') {
    const prima = scheduleBoardSave;
    scheduleBoardSave = function () { const r = prima.apply(this, arguments); if (stato.anteprima || luceAttiva()) presto(); return r; };   // eslint-disable-line no-global-assign
  }
  if (typeof applyView === 'function') {
    const prima = applyView;
    // spostando o ingrandendo la mappa il buio e le luci restano come sono (il canvas sta nella mappa e si muove
    // con lei): cambia solo lo spessore dei segni, e solo se cambia lo zoom. Prima, per un giocatore con una porta
    // in vista, ogni movimento della mappa ridisegnava tutta la luce dinamica (era il grosso degli scatti).
    let attS = 0;
    applyView = function () {                                                   // eslint-disable-line no-global-assign
      const r = prima.apply(this, arguments);
      if (!segni.hidden && view.s !== zoomSegni && !attS) attS = requestAnimationFrame(() => { attS = 0; disegnaSegni(); });
      return r;
    };
  }
  if (typeof afterBoardLoad === 'function') {
    const prima = afterBoardLoad;
    afterBoardLoad = function () { const r = prima.apply(this, arguments); disegna(); disegnaSegni(); sincronizza(); avvisaVelocita(); return r; };   // eslint-disable-line no-global-assign
  }
  if (typeof map !== 'undefined' && map) map.addEventListener('load', () => { if (luceDi(false)) presto(); });
  if (typeof mapVideo !== 'undefined' && mapVideo) mapVideo.addEventListener('loadedmetadata', () => { if (luceDi(false)) presto(); });
  window.luceRidisegna = () => { disegna(); disegnaSegni(); };
  /** Il movimento dei giocatori limitato dalla Velocità nella scena di adesso: senza argomento dice se è acceso,
   *  con true/false lo cambia (lo usa anche il pannello dei turni). */
  window.luceVelocita = function (on) {
    if (on === undefined) { const l = luceDi(false); return !(l && l.velocita === false); }
    if (!conduco()) return;
    luceDi(true).velocita = !!on; cambiata(); avvisaVelocita();
  };

  // ======================= Attraversare un passaggio =======================
  // Il master (o chi gioca da solo) sposta i segnalini qui: se il tragitto taglia un passaggio, il segnalino
  // esce dall'altra parte. Per i giocatori in rete lo decide il server (i passaggi, come i muri, restano suoi).
  window.dopoSpostamento = function (lista) {
    if (typeof NET !== 'undefined' && NET.on && typeof isMaster === 'function' && !isMaster()) return;
    const l = luceDi(false);
    if (!l || !l.passaggi.length) return;
    const pass = C.pulisci(l);                                     // anche i muri: un passaggio coperto si attraversa solo dal lato aperto
    let ultimo = null;
    for (const [el, x0, y0] of lista) {
      if (!el || el._shape || (el.dataset.layer || 'tokens') !== 'tokens') continue;
      const w = num(el, 'width'), h = num(el, 'height');
      const s = C.salto(pass, x0 + w / 2, y0 + h / 2, num(el, 'left') + w / 2, num(el, 'top') + h / 2);
      if (!s) continue;
      el.style.left = s.x - w / 2 + 'px'; el.style.top = s.y - h / 2 + 'px';
      ultimo = s;
    }
    if (ultimo) { disegna(); seguiSalto(ultimo.x, ultimo.y); }
  };
  /** Dopo un salto la vista va dove è uscito il segnalino, se è fuori dallo schermo. */
  window.seguiSalto = function (x, y) {
    if (typeof view === 'undefined' || typeof setView !== 'function') return;
    const sx = x * view.s + view.x, sy = y * view.s + view.y, m = 60;
    if (sx > m && sy > m && sx < innerWidth - m && sy < innerHeight - m) return;
    setView({ x: innerWidth / 2 - x * view.s, y: innerHeight / 2 - y * view.s, s: view.s }, true);
  };
  sincronizza();
})();
