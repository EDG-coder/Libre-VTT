// ---------- Parti mobili al tavolo ----------
// Le prepara «Applica» del map maker: scena.mm = { celle, figure: { nome: immagine }, moto: [{ id, f, x, y, r, w, h, mov, … }] }
// (misure in caselle della mappa). Stanno sopra l'immagine della mappa, quindi sotto griglia, segnalini, nebbia e buio.
// Il movimento dipende solo dall'ora dell'host: tutti vedono la stessa cosa senza mandare niente in rete.
// Nella scena si scrive solo quello che fa il master: fermo (secondo a cui è bloccato), da (secondo da cui riparte),
// dx e dy (di quanto l'ha spostato). Si comandano dal livello «Mappa».
(function () {
  if (typeof bgBox === 'undefined' || !window.LibreMoto) return;
  const T = window.tr || (s => s);
  const box = document.createElement('div'); box.id = 'mossaBox'; box.setAttribute('aria-hidden', 'true');
  bgBox.append(box);
  const alone = document.createElement('div'); alone.className = 'mossaLuci';    // tagliati al bordo della mappa
  const anello = document.createElement('div'); anello.className = 'mossaAnello'; anello.hidden = true;

  let lista = [], figure = null, nodi = new Map(), giro = 0, ultimo = 0, firma = '';
  let scelta = null, sposto = null, avvisato = false;      // id con l'anello; { id, x, y, mosso, tocco } mentre lo si trascina (caselle)
  const ora = () => (Date.now() + (typeof NET !== 'undefined' && Number.isFinite(NET.orologio) ? NET.orologio : 0)) / 1000;
  const scena = () => (typeof cur !== 'undefined' && cur && cur.mm && !bgBox.hidden ? cur : null);
  const parti = () => { const sc = scena(); return sc && Array.isArray(sc.mm.moto) && sc.mm.celle > 0 ? sc.mm.moto : []; };
  const tempo = m => m.fermo ?? (LibreMoto.fermoPerScelta() ? 0 : ora() - (m.da || 0));
  // dov'è adesso (centro in caselle della mappa, gradi)
  const posto = m => LibreMoto.dove({ t: m.t, x: m.x + (m.dx || 0), y: m.y + (m.dy || 0), r: m.r, mov: m.mov }, Math.max(0, tempo(m)));
  const cella = () => (parseFloat(bgBox.style.width) || 0) / cur.mm.celle;     // pixel del tavolo per casella della mappa

  // l'alone di fuochi e lanterne che si muovono, sulle mappe scure (nell'immagine non c'è: la loro luce è qui)
  const aloni = m => (m.buio && m.luci || []).map(l => {
    const d = document.createElement('div'), col = /^#[0-9a-f]{6}$/i.test(l.col) ? l.col : '#ffb45a';
    d.className = 'mossaLuce'; d.style.background = `radial-gradient(closest-side, ${col}b3, ${col}66 45%, ${col}00)`; d.style.opacity = Math.min(1, 0.35 + m.buio * 0.65);
    return d;
  });
  // dov'è la fiamma di una parte mobile, in caselle: gira con lei
  const fiamma = (l, p) => { const a = p.r * Math.PI / 180; return { x: p.x + l.dx * Math.cos(a) - l.dy * Math.sin(a), y: p.y + l.dx * Math.sin(a) + l.dy * Math.cos(a) }; };

  function rifai() {
    nodi = new Map();
    const luci = [];
    const tutti = lista.map(m => {
      const src = figure && figure[m.f];
      if (!src || !/^data:image\//.test(src)) return null;
      const d = document.createElement('div'); d.className = 'mossa';
      const ombra = new Image(), corpo = new Image();
      ombra.className = 'mossaOmbra'; ombra.alt = corpo.alt = ''; ombra.src = corpo.src = src; ombra.draggable = corpo.draggable = false;
      d.append(ombra, corpo);
      const al = aloni(m); luci.push(...al); nodi.set(m.id, { d, ombra, corpo, aloni: al, stato: '' });
      return d;
    }).filter(Boolean);
    alone.replaceChildren(...luci);
    box.replaceChildren(...tutti, alone, anello);
  }
  function disegna() {
    if (!scena()) return;
    const k = cella(); if (!k) return;
    let cerchiato = false;
    for (const m of lista) {
      const n = nodi.get(m.id); if (!n) continue;
      let p = posto(m);
      if (sposto && sposto.id === m.id && sposto.mosso) p = { ...p, x: sposto.x, y: sposto.y };
      const w = m.w * k, h = m.h * k, x = p.x * k - w / 2, y = p.y * k - h / 2;
      if (scelta === m.id) {
        const r = Math.max(w, h, k) * 1.15;
        Object.assign(anello.style, { width: r + 'px', height: r + 'px', transform: `translate(${p.x * k - r / 2}px, ${p.y * k - r / 2}px)` });
        cerchiato = true;
      }
      const stato = `${w.toFixed(1)} ${h.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)} ${p.r.toFixed(1)}`;
      if (stato === n.stato) continue;                      // fermo: non si tocca niente
      n.stato = stato;
      n.d.style.width = w + 'px'; n.d.style.height = h + 'px'; n.d.style.transform = `translate(${x}px, ${y}px)`;
      n.corpo.style.transform = `rotate(${p.r}deg)`;
      n.ombra.style.transform = `translate(${k * 0.07}px, ${k * 0.09}px) rotate(${p.r}deg)`;
      n.aloni.forEach((d, i) => {
        const l = m.luci[i], q = fiamma(l, p), r = l.r * k;
        d.style.width = d.style.height = 2 * r + 'px'; d.style.transform = `translate(${q.x * k - r}px, ${q.y * k - r}px)`;
      });
    }
    anello.hidden = !cerchiato;
  }
  // c'è da rifare qualcosa? (altra scena, mappa aggiornata, mossa del master arrivata dalla rete)
  function controlla() {
    const sc = scena(), l = parti();
    const nuova = sc ? l.map(m => m.id + m.f).join() + Object.keys(sc.mm.figure || {}).join() : '';
    lista = l; figure = sc && sc.mm.figure;
    // cambiata scena o lasciato il livello «Mappa» a metà di uno «Sposta»: si lascia stare
    if (avvisato && (nuova !== firma || !comanda())) finisci();
    if (nuova !== firma) { firma = nuova; scelta = sposto = null; rifai(); }
    if (lista.length && !giro) {
      const passo = t => { giro = requestAnimationFrame(passo); if (t - ultimo < 30 || document.hidden) return; ultimo = t; lista = parti(); disegna(); };    // 30 al secondo: basta e consuma meno
      giro = requestAnimationFrame(passo);
    } else if (!lista.length && giro) { cancelAnimationFrame(giro); giro = 0; }
    disegna();
  }
  setInterval(controlla, 300);

  // Con la luce dinamica quello che si vede lo calcola l'host: chi conduce gli dice dove sono arrivate le luci che si
  // muovono. Non più di tre volte al secondo, e solo se si sono spostate di almeno un quarto di casella.
  const mandate = new Map();
  function seguiLuci() {
    const sc = scena(); if (!sc || !sc.luce || !Array.isArray(sc.luce.luci) || typeof isMaster !== 'function' || !isMaster()) return;
    if (document.documentElement.classList.contains('vista-giocatore')) return;
    const k = cella(), l = parti(), bx = parseFloat(bgBox.style.left) || 0, by = parseFloat(bgBox.style.top) || 0, nuove = [];
    for (const q of sc.luce.luci) {
      if (!q.mo) continue;
      const m = l.find(v => v.id === q.mo), fonte = m && m.luci && m.luci[q.moi]; if (!fonte) continue;
      const c = fiamma(fonte, posto(m)), x = +(bx + c.x * k).toFixed(1), y = +(by + c.y * k).toFixed(1);
      const prima = mandate.get(sc.id + q.id);
      if (prima && Math.hypot(x - prima.x, y - prima.y) < k * 0.25 && Math.hypot(q.x - prima.x, q.y - prima.y) < 1) continue;
      mandate.set(sc.id + q.id, { x, y }); q.x = x; q.y = y; nuove.push([q.id, x, y]);
    }
    if (!nuove.length) return;
    if (sc.luce.on && typeof intent === 'function') intent('luce.moto', { scene: sc.id, luci: nuove });
    if (typeof luceRidisegna === 'function' && (sc.luce.on || sc.ora === 'notte')) luceRidisegna();
  }
  setInterval(seguiLuci, 330);

  // ---- comandi del master, solo sul livello «Mappa» ----
  const comanda = () => typeof layer !== 'undefined' && layer === 'map' && typeof isMaster === 'function' && isMaster()
    && !document.documentElement.classList.contains('vista-giocatore');
  function cambia(id, fai) {                                // id null: tutte
    const sc = scena(); if (!sc) return;
    sc.mm = { ...sc.mm, moto: sc.mm.moto.map(m => { if (id && m.id !== id) return m; const n = { ...m }; fai(n); return n; }) };
    scheduleBoardSave(); controlla();
  }
  const ferma = m => { if (m.fermo === undefined || m.fermo === null) m.fermo = +Math.max(0, ora() - (m.da || 0)).toFixed(2); };
  const riparti = m => { if (m.fermo === undefined || m.fermo === null) return; m.da = +(ora() - m.fermo).toFixed(2); delete m.fermo; };
  const daCapo = m => { delete m.dx; delete m.dy; if (m.fermo === undefined || m.fermo === null) m.da = +ora().toFixed(2); else m.fermo = 0; };

  const inMappa = e => ({ x: ((e.clientX - view.x) / view.s - (parseFloat(bgBox.style.left) || 0)) / cella(), y: ((e.clientY - view.y) / view.s - (parseFloat(bgBox.style.top) || 0)) / cella() });
  function sotto(q) {                                       // la parte mobile sotto il punto, quella più in alto
    for (let i = lista.length - 1; i >= 0; i--) {
      const m = lista[i]; if (!nodi.has(m.id)) continue;
      const p = posto(m), a = -p.r * Math.PI / 180, dx = q.x - p.x, dy = q.y - p.y;
      const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(x) <= Math.max(0.4, m.w / 2) && Math.abs(y) <= Math.max(0.4, m.h / 2)) return m;
    }
    return null;
  }
  const lascia = () => { scelta = null; anello.hidden = true; };
  function menu(m, x, y) {
    scelta = m.id; disegna();
    const fermo = m.fermo !== undefined && m.fermo !== null, tutteFerme = lista.every(q => q.fermo !== undefined && q.fermo !== null);
    showMenu(x, y, [
      fermo ? { label: '⟦playButton⟧ ' + T('Riparti'), fn: () => cambia(m.id, riparti) } : { label: '⟦pauseButton⟧ ' + T('Ferma'), fn: () => cambia(m.id, ferma) },
      { label: '⟦raisedHand⟧ ' + T('Sposta'), fn: () => { sposto = { id: m.id, x: 0, y: 0, mosso: false, preso: true }; scelta = m.id; setTimeout(() => { scelta = sposto && sposto.id; }, 0); avvisato = true; netSay(T('Tocca il punto in cui metterlo.'), '', { label: T('Annulla'), fn: finisci }); } },
      { label: '⟦repeatButton⟧ ' + T('Ricomincia da capo'), fn: () => cambia(m.id, daCapo) },
      '-',
      tutteFerme ? { label: '⟦playButton⟧ ' + T('Riparti tutto'), fn: () => cambia(null, riparti) } : { label: '⟦pauseButton⟧ ' + T('Ferma tutto'), fn: () => cambia(null, ferma) }
    ]);
  }
  // l'anello resta finché il menu è aperto
  new MutationObserver(() => { if (ctx.hidden && !sposto) lascia(); }).observe(ctx, { attributes: true, attributeFilter: ['hidden'] });
  // il punto in cui finisce: lo spostamento si aggiunge a dx e dy, così la strada va con lui e il tempo non cambia
  function posa(id, q) {
    const m = lista.find(v => v.id === id); if (!m) return;
    const p = posto(m), k = cella();
    // non si porta fuori dalla mappa: lì nebbia e buio non arrivano
    q = { x: Math.max(0, Math.min(cur.mm.celle, q.x)), y: Math.max(0, Math.min((parseFloat(bgBox.style.height) || 0) / k, q.y)) };
    cambia(id, n => { n.dx = +((n.dx || 0) + q.x - p.x).toFixed(3); n.dy = +((n.dy || 0) + q.y - p.y).toFixed(3); });
  }
  const finisci = () => { if (avvisato) { avvisato = false; netSayHide(); } sposto = null; lascia(); disegna(); };

  viewport.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || !lista.length || !comanda() || e.target.closest('.photo, .handle')) return;
    const q = inMappa(e);
    if (!sposto) {
      const m = sotto(q); if (!m) return;
      sposto = { id: m.id, x: q.x, y: q.y, mosso: false, preso: false, sx: e.clientX, sy: e.clientY, ox: q.x, oy: q.y };
    } else Object.assign(sposto, { x: q.x, y: q.y, mosso: true, preso: true });       // «Sposta»: il tocco lo porta qui
    e.stopPropagation(); e.preventDefault();
    const id = sposto.id, inizio = posto(lista.find(v => v.id === id));
    const muovi = ev => {
      if (!sposto || ev.pointerId !== e.pointerId) return;
      if (!sposto.preso && !sposto.mosso && Math.hypot(ev.clientX - sposto.sx, ev.clientY - sposto.sy) < 6) return;
      const p = inMappa(ev);
      // trascinando si tiene dov'è stato preso; con «Sposta» il centro va sotto il dito
      sposto.mosso = true;
      sposto.x = sposto.preso ? p.x : inizio.x + p.x - sposto.ox; sposto.y = sposto.preso ? p.y : inizio.y + p.y - sposto.oy;
      disegna();
    };
    const su = ev => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', muovi, true); removeEventListener('pointerup', su, true); removeEventListener('pointercancel', su, true);
      if (!sposto) return;
      const s = sposto;
      if (ev.type === 'pointercancel') return finisci();
      if (s.mosso) { sposto = null; posa(s.id, { x: s.x, y: s.y }); if (s.preso) finisci(); else { lascia(); disegna(); } return; }
      sposto = null;
      const m = lista.find(v => v.id === s.id); if (m) menu(m, ev.clientX + 14, ev.clientY - 20);
    };
    addEventListener('pointermove', muovi, true); addEventListener('pointerup', su, true); addEventListener('pointercancel', su, true);
    disegna();
  }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && sposto) finisci(); });
})();
