// Giorno e notte dal tavolo, sulla scena aperta. Due casi:
// - la mappa viene dal map maker: la notte è dipinta nell'immagine, quindi la si ridipinge (LibreMapMaker.ora);
// - qualsiasi altra immagine: di notte ci si stende sopra un velo blu (sc.ora), bucato attorno a fiamme e torce.
// Un'immagine disegnata di notte non si può far tornare giorno: lo si dice a chi conduce.
(function () {
  const velo = document.createElement('canvas'); velo.id = 'oraVelo'; velo.hidden = true;
  const conduce = () => typeof isMaster !== 'function' || isMaster();
  const delMapMaker = sc => !!(sc && sc.mm && sc.mm.img);
  // la notte dipinta nell'immagine: le scene applicate prima non se la segnavano, la si chiede al documento
  const dipinta = sc => delMapMaker(sc) && (sc.mm.notte ?? (window.LibreMapMaker && LibreMapMaker.notteDoc(sc.id))) === true;
  const adesso = () => (cur && (cur.ora === 'notte' || dipinta(cur)) ? 'notte' : 'giorno');

  // un'immagine tanto scura che sembra disegnata di notte
  const scure = new Map();
  function scura() {
    if (typeof map === 'undefined' || !map.complete || !map.naturalWidth || bgBox.hidden) return false;
    let v = scure.get(map.src);
    if (v === undefined) {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 32;
        const x = c.getContext('2d'); x.drawImage(map, 0, 0, 32, 32);
        const d = x.getImageData(0, 0, 32, 32).data;
        let s = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
        v = n > 0 && s / n < 80;
      } catch { v = false; }
      scure.set(map.src, v);
    }
    return v;
  }
  const NON_SI_PUO = 'Questa immagine è scura di suo: se è stata disegnata di notte, il buio è dentro l\'immagine e da qui non si toglie. Serve la versione di giorno.';

  let occupato = false;
  async function metti(quando) {
    if (!cur || !conduce() || occupato) return;
    const sc = cur, notte = quando === 'notte';
    occupato = true; aggiorna();
    try {
      let dipingo = false;
      // mappa del map maker: se la notte dipinta non è quella voluta, si ridipinge
      if (delMapMaker(sc) && window.LibreMapMaker && LibreMapMaker.notteDoc(sc.id) !== null && dipinta(sc) !== notte) {
        if (typeof netSay === 'function') netSay(tr('Ridipingo la mappa, un momento…'));
        delete sc.ora;
        dipingo = await LibreMapMaker.ora(sc.id, notte);
      }
      if (!dipingo) {
        if (notte && !dipinta(sc)) sc.ora = 'notte';
        else delete sc.ora;
        if (!notte && dipinta(sc)) netSay(tr('La notte è dipinta in questa mappa e il suo progetto del map maker non è su questo dispositivo: fai giorno dal computer dove l\'hai fatta.'), 'warn');
        else if (!notte && !delMapMaker(sc) && scura()) netSay(tr(NON_SI_PUO), 'warn');
      }
      // con la luce dinamica, di notte si vede solo dove arrivano fiamme e scurovisione
      if (sc.luce) sc.luce.ambiente = notte ? 'buio' : 'luce';
      if (typeof fogApply === 'function') fogApply();
      scheduleBoardSave();
    } catch (err) { if (typeof netSay === 'function') netSay(err.message, 'warn'); }
    occupato = false;
    disegna();
    if (window.luceSincronizza) luceSincronizza();
  }

  // ---- il velo della notte, per tutti ----
  let firma = '';
  function disegna() {
    const b = typeof board !== 'undefined' && cur && cur.ora === 'notte' ? rectOf(board) : null;
    if (!b || !(b.w > 0 && b.h > 0)) { velo.hidden = true; firma = ''; aggiorna(); return; }
    if (velo.parentNode !== world) world.appendChild(velo);
    const cella = grid.size > 0 ? grid.size : 50, fonti = [];
    for (const l of (conduce() ? cur.luce && cur.luce.luci : cur.luciNotte) || []) fonti.push({ x: l.x, y: l.y, r: (+l.r || 0) + (+l.rf || 0), col: l.col });
    for (const p of world.querySelectorAll('.photo[data-luce]')) {
      if (p.classList.contains('fuoriVista') || p.dataset.layer === 'hidden') continue;
      try { const l = JSON.parse(p.dataset.luce), q = rectOf(p); fonti.push({ x: q.x + q.w / 2, y: q.y + q.h / 2, r: (+l.r || 0) + (+l.rf || 0), col: l.col }); } catch { }
    }
    velo.hidden = false;
    Object.assign(velo.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
    const nuova = JSON.stringify([b, cella, fonti]);
    if (nuova !== firma) {
      firma = nuova;
      const k = Math.min(1, 1024 / Math.max(b.w, b.h));
      velo.width = Math.max(1, Math.round(b.w * k)); velo.height = Math.max(1, Math.round(b.h * k));
      const c = velo.getContext('2d');
      c.fillStyle = 'rgba(10,18,52,.62)'; c.fillRect(0, 0, velo.width, velo.height);
      const alone = (f, col0, col1) => {
        const x = (f.x - b.x) * k, y = (f.y - b.y) * k, r = f.r * cella * k; if (!(r > 0)) return;
        const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col0); g.addColorStop(0.5, col1); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      };
      c.globalCompositeOperation = 'destination-out';
      for (const f of fonti) alone(f, 'rgba(0,0,0,.9)', 'rgba(0,0,0,.6)');
      c.globalCompositeOperation = 'source-over';
      for (const f of fonti) { const col = /^#[0-9a-f]{6}$/i.test(f.col || '') ? f.col : '#ffb347'; alone(f, col + '24', col + '10'); }
    }
    aggiorna();
  }
  window.disegnaOra = disegna;
  // i segnalini che si muovono con la torcia: l'alone li segue
  new MutationObserver(m => { if (cur && cur.ora === 'notte' && m.some(x => x.target.classList && x.target.classList.contains('photo'))) requestAnimationFrame(disegna); })
    .observe(world, { subtree: true, attributes: true, attributeFilter: ['style', 'data-luce'] });

  // ---- il comando, in cima a «Visibilità» ----
  const riga = document.createElement('div'); riga.id = 'oraRiga';
  riga.innerHTML = IC.h(`<div class="trow"><b>${tr('Ora sulla mappa')}</b><span class="lSeg" role="radiogroup" aria-label="${tr('Ora sulla mappa')}"><button type="button" role="radio" data-ora="giorno">${tr('⟦sun⟧ Giorno')}</button><button type="button" role="radio" data-ora="notte">${tr('⟦newMoon⟧ Notte')}</button></span></div><p class="tnote" hidden></p>`);
  const testa = document.querySelector('#luceBox .visTesta');
  if (testa) testa.prepend(riga);
  riga.addEventListener('click', e => { const b = e.target.closest('[data-ora]'); if (b && b.dataset.ora !== adesso()) metti(b.dataset.ora); });
  function aggiorna() {
    if (!cur) return;
    const q = adesso();
    riga.querySelectorAll('[data-ora]').forEach(b => { const on = b.dataset.ora === q; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.disabled = occupato; });
    const nota = riga.querySelector('.tnote'), t = q === 'giorno' && !delMapMaker(cur) && scura() ? tr(NON_SI_PUO) : '';
    nota.textContent = t; nota.hidden = !t;
  }
  map.addEventListener('load', () => { aggiorna(); disegna(); });
  window.OraScena = { adesso, metti };
})();
