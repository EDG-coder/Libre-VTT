// ---------- Telefoni, tablet e DeX: tocco, mouse e schermi di ogni misura ----------
// Si appoggia a script.js, extras.js, sheets.js, net.js (variabili globali condivise) e non
// cambia niente di come funziona con il mouse. Due cose decide da solo:
//
//   come si comanda   «ui-mouse»: come sul computer (anche con Samsung DeX, un Chromebook, un
//                     iPad con il trackpad); «ui-touch»: comandi più grandi e i gesti qui sotto.
//                     Si passa dall'uno all'altro appena si usa l'altro modo (tocchi lo schermo,
//                     muovi il mouse).
//   quanto è grande   «ui-tel» su un telefono (o una finestra stretta): pannelli a tutto
//                     schermo, strumenti che si aprono dal basso.
//
// Gesti sulla mappa (con le dita):
//   un dito su un punto libero      sposta la vista            due dita     zoom e spostamento
//   un dito su un segnalino         lo sposta (come il mouse)  tocco lungo  il menu del clic destro
//   tieni premuto su un punto libero: menu della mappa (la prima voce è il ping)
//   tocco con due dita: menu della mappa (scorciatoia)
//   doppio tocco = doppio clic (apre la scheda del segnalino, modifica un testo…)
//   doppio tocco su un punto libero: porta al centro il proprio segnalino (master: quello di turno, o tutta la mappa)
//   (i due doppi tocchi sulla mappa si spengono da Impostazioni › Accessibilità)
// Solo nell'app per iPhone (lì il bordo di lato non serve al sistema), in più ai pulsanti:
//   dal bordo sinistro verso dentro: strumenti    dal bordo destro: chat e schede (da sinistra si richiude)

(() => {
  'use strict';
  const R = document.documentElement;
  const NAT = window.LIBRE_NATIVO || { disponibile: false, info: {} };
  const LUNGO = 500;          // ms per il tocco lungo
  const SOGLIA = 9;           // px: oltre, non è più un tocco ma un trascinamento

  // ======================= Che dispositivo è =======================
  const mqGrosso = matchMedia('(pointer: coarse)');
  let ultimo = null;          // l'ultimo modo usato davvero: 'touch' | 'mouse'
  const desktop = () => !!(NAT.info && (NAT.info.desktop || NAT.info.dex));

  let largo = 0;
  function aggiorna() {
    const info = NAT.info || {};
    const tocco = ultimo ? ultimo === 'touch' : desktop() ? false : (mqGrosso.matches && !info.mouse);
    R.classList.toggle('ui-touch', tocco);
    R.classList.toggle('ui-mouse', !tocco);
    R.classList.toggle('ui-dex', !!info.dex);
    R.classList.toggle('ui-desktop', desktop());
    // la misura la decide la finestra (in DeX le finestre si ridimensionano come sul computer)
    const w = innerWidth, h = innerHeight;
    R.classList.toggle('ui-tel', w < 600 || (h < 500 && w < 1000));
    R.classList.toggle('ui-vert', h >= w);
    // telefono o tablet tenuto in verticale: barra di scena in alto e strumenti in un cassetto in basso. In
    // orizzontale, e sul computer anche con la finestra stretta, resta la disposizione di sempre.
    // Scrivendo, la tastiera di Android accorcia la finestra: non vuol dire che il dispositivo è stato girato
    const a = document.activeElement, scrive = !!a && a.matches('input, textarea, [contenteditable="true"]') && w === largo;
    const cassetto = !desktop() && mqGrosso.matches && h >= w && w <= 1100;
    const gira = !scrive && cassetto !== R.classList.contains('ui-cassetto');
    if (gira) R.classList.toggle('ui-cassetto', cassetto);
    // telefono coricato: come il computer, ma con gli strumenti in un semicerchio al bordo (mobile.css) e la
    // striscia della tacca lasciata nera
    R.classList.toggle('ui-coricato', !desktop() && mqGrosso.matches && !R.classList.contains('ui-cassetto') && R.classList.contains('ui-tel'));
    if (gira) dispatchEvent(new Event('libre-disposizione'));
    largo = w;
    if (typeof netSyncForm === 'function') netSyncForm();        // «su questo computer» / «dispositivo»
  }
  aggiorna();
  addEventListener('resize', aggiorna);
  addEventListener('libre-nativo', () => { ultimo = desktop() ? 'mouse' : ultimo; aggiorna(); });
  mqGrosso.addEventListener && mqGrosso.addEventListener('change', aggiorna);
  addEventListener('pointerdown', e => {
    const t = e.pointerType === 'touch' ? 'touch' : e.pointerType === 'mouse' ? 'mouse' : null;   // la penna non cambia niente
    if (t && t !== ultimo) { ultimo = t; aggiorna(); }
  }, true);
  // ======================= Strumenti a sinistra sul telefono =======================
  // Devono starci tutti senza scorrere (vedi mobile.css), in una sola colonna: se non entrano si
  // rimpiccioliscono (fino a 32 px; solo sotto si va su più colonne). Le caselle degli strumenti che chi
  // gioca non può usare (penna, nebbia… nascosti dai permessi) spariscono anche loro, senza lasciare buchi.
  // I margini dello schermo che non si possono usare (tacca, isola dinamica, barra della home, bordi
  // arrotondati): env(safe-area-inset-*) letti da un elemento invisibile, in pixel. Vanno anche in
  // --sa-top/-right/-bottom/-left sulla radice, per chi li deve usare da script.
  let sonda = null;
  function margini() {
    if (!sonda && document.body) {
      sonda = document.createElement('div');
      sonda.setAttribute('aria-hidden', 'true');
      sonda.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.appendChild(sonda);
    }
    if (!sonda) return { t: 0, r: 0, b: 0, l: 0 };
    const cs = getComputedStyle(sonda), n = v => parseFloat(v) || 0;
    const m = { t: n(cs.paddingTop), r: n(cs.paddingRight), b: n(cs.paddingBottom), l: n(cs.paddingLeft) };
    R.style.setProperty('--sa-top', m.t + 'px'); R.style.setProperty('--sa-right', m.r + 'px');
    R.style.setProperty('--sa-bottom', m.b + 'px'); R.style.setProperty('--sa-left', m.l + 'px');
    // Telefono in orizzontale: iOS dà lo stesso margine a destra e a sinistra, ma la tacca sta da una parte
    // sola. Dall'angolo di rotazione si sa quale: girato a sinistra (90°) la tacca è a sinistra, girato a
    // destra (270° o -90°) è a destra. Solo la linguetta da quel lato si stacca dal bordo; se non si sa, tutte e due.
    const lati = m.l > 0 || m.r > 0;
    let ang = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : null);
    if (ang != null) ang = ((ang % 360) + 360) % 360;
    const sx = lati && (ang === 90 || (ang !== 270 && m.l > 0)), dx = lati && (ang === 270 || (ang !== 90 && m.r > 0));
    R.classList.toggle('tacca-sx', sx); R.classList.toggle('tacca-dx', dx);
    // coricato e con la tacca da una parte sola: dall'altra si arriva fino al bordo
    if (R.classList.contains('ui-coricato') && sx !== dx) {
      if (sx) { m.r = 0; R.style.setProperty('--sa-right', '0px'); } else { m.l = 0; R.style.setProperty('--sa-left', '0px'); }
    }
    return m;
  }
  // Telefono coricato: gli strumenti su archi intorno al pulsante attaccato al bordo. Gli archi sono quanti ne
  // servono: con pochi strumenti (chi gioca) uno solo, con tanti (plugin, schede messe nel menu) anche tre.
  // Dentro i più usati, fuori gli altri; l'apertura la fa mobile.css partendo da queste misure.
  const VICINI = ['dice', 'turni', 'token', 'pen', 'ruler'];
  const RAGGI = [76, 134, 192];
  let arco = '';
  function file(vivi) {
    if (vivi.length <= 6) return [vivi];
    const vicini = vivi.filter(c => VICINI.includes(c.dataset.tool));
    const dentro = vicini.length >= 3 ? vicini : vivi.slice(0, 5);
    const altri = vivi.filter(c => !dentro.includes(c));
    // oltre dieci, il secondo arco non basta: se ne apre un terzo e li si divide in proporzione
    if (altri.length <= 10) return [dentro, altri];
    const due = Math.min(10, Math.round(altri.length * 0.42));
    return [dentro, altri.slice(0, due), altri.slice(due)];
  }
  function disponiArco(dr, sl, m) {
    const man = dr.querySelector('.dhandle');
    if (!man.querySelector('.arcoGriglia')) man.insertAdjacentHTML('beforeend',
      '<svg class="arcoGriglia" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>' +
      '<svg class="arcoX" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>');
    const righe = file([...sl.children].filter(c => !c.classList.contains('hole') && !c.classList.contains('spento')));
    const cy = Math.round((m.t + innerHeight - m.b) / 2);
    const grande = RAGGI[righe.length - 1] + 25;
    const k = Math.min(1, (Math.min(cy, innerHeight - cy) - 4) / grande);
    const cx = Math.round(31 * k), mezza = 25 * k, H = grande * k;
    dr.style.setProperty('--cx', cx + 'px'); dr.style.setProperty('--cy', cy + 'px'); dr.style.setProperty('--mezzo', H + 'px');
    righe.forEach((fila, n) => {
      const r = RAGGI[n] * k, passo = fila.length > 1 ? 180 / (fila.length - 1) : 0;
      const d = Math.min(44 * k, passo ? 2 * r * Math.sin(passo * Math.PI / 360) - 2 : 44 * k);
      fila.forEach((c, j) => {
        c.style.setProperty('--a', (passo ? -90 + passo * j : 0) + 'deg');
        c.style.setProperty('--r', r + 'px'); c.style.setProperty('--s', (d / 52).toFixed(3)); c.style.setProperty('--n', n); c.style.setProperty('--j', j);
      });
    });
    const firma = [cx, k, H, righe.length].join();
    if (firma === arco && dr.querySelector('.arcoFasce')) return;
    arco = firma;
    dr.querySelector('.arcoFasce')?.remove();
    const fascia = (raggio, n) => {
      const r = raggio * k, e = r + mezza, q = r - mezza, y = H;
      // le fasce cominciano ben oltre il bordo: rimpicciolite durante l'apertura, non lasciano la mappa scoperta lì
      return `<path class="arcoFascia" style="--n:${n}" d="M-300 ${y - e} H${cx} A${e} ${e} 0 0 1 ${cx} ${y + e} H-300 V${y + q} H${cx} A${q} ${q} 0 0 0 ${cx} ${y - q} H-300 Z"/>`;
    };
    dr.insertAdjacentHTML('afterbegin', `<svg class="arcoFasce" width="${cx + H + 2}" height="${H * 2}" aria-hidden="true">${RAGGI.slice(0, righe.length).map(fascia).reverse().join('')}</svg>`);
  }
  function dimensionaStrumenti() {
    const dr = document.getElementById('toolDrawer'), sl = dr && dr.querySelector('.slots');
    if (!sl) return;
    const m = margini();
    for (const c of sl.children) {
      const el = c.firstElementChild;
      c.classList.toggle('spento', !c.classList.contains('hole') && !!el && getComputedStyle(el).display === 'none');
    }
    if (R.classList.contains('ui-coricato')) {
      dr.classList.remove('colonne', 'scalato');
      dr.style.removeProperty('--k'); dr.style.removeProperty('--righe'); R.style.removeProperty('--dr-c');
      disponiArco(dr, sl, m);
      return;
    }
    if (!R.classList.contains('ui-cassetto')) {
      const tel = R.classList.contains('ui-tel');             // telefono in orizzontale: tasti da almeno 40 px
      R.style.removeProperty('--dr-c');
      // sul computer: una sola colonna, con i tasti rimpiccioliti (fino a 28 px) se la finestra è bassa. Chi vuole
      // sceglie la dimensione dei tasti (Impostazioni › Aspetto): se non entrano tutti in una colonna vanno su più file
      dr.style.removeProperty('--k');
      const n = Math.max(1, [...sl.children].filter(c => getComputedStyle(c).display !== 'none').length);
      let pref = 'auto'; if (!tel) try { pref = localStorage.getItem('libre-tasti-strumenti') || 'auto'; } catch {}
      const alto = innerHeight - 24 - 22 - (tel ? m.t + m.b : 0);                              // sopra e sotto 12 px liberi, 22 il bordo e il padding del menu
      const MIN = (tel ? 40 : 28) / 52;
      let k, righe = n;
      if (pref === 'auto') {
        k = Math.min(1, (alto - (n - 1) * 10) / (52 * n));
        if (k < MIN) { k = MIN; righe = Math.max(1, Math.floor((alto + 10) / (52 * k + 10))); }
      } else {
        k = Math.max(MIN, Math.min(1, (parseFloat(pref) || 52) / 52));
        righe = Math.max(1, Math.floor((alto + 10) / (52 * k + 10)));
      }
      righe = Math.min(n, righe);
      dr.classList.toggle('scalato', k < 0.999);
      dr.style.setProperty('--k', k.toFixed(3));
      dr.style.setProperty('--righe', Math.ceil(n / Math.ceil(n / righe)));
      return;
    }
    // telefono: il menu è un cassetto in basso (mobile.css). La linguetta della chat a destra sta al centro
    // della parte di schermo libera dalla tacca e dalla barra della home
    dr.classList.remove('colonne', 'scalato');
    dr.style.removeProperty('--k'); dr.style.removeProperty('--righe');
    R.style.setProperty('--dr-c', Math.round((m.t + innerHeight - m.b) / 2) + 'px');
  }
  addEventListener('resize', () => requestAnimationFrame(dimensionaStrumenti));
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', () => requestAnimationFrame(dimensionaStrumenti));
  addEventListener('load', dimensionaStrumenti);
  document.addEventListener('DOMContentLoaded', () => {
    const sl = document.querySelector('#toolDrawer .slots');
    // anche quando uno strumento esce dalla sua casella o ci torna (nel semicerchio i posti cambiano)
    if (sl) new MutationObserver(ms => { if (ms.some(x => x.target === sl || x.target.classList.contains('slot'))) dimensionaStrumenti(); }).observe(sl, { childList: true, subtree: true });
    // la barra in basso cambia larghezza (nome della scena, livelli del master): si ricontrolla se tocca il menu
    const dk = document.getElementById('dock');
    if (dk && typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => requestAnimationFrame(dimensionaStrumenti));
      ro.observe(dk); for (const c of dk.children) ro.observe(c);
    }
    // i permessi (classi «no-…») cambiano mentre si gioca: le caselle nascoste si ricontano
    const mo = new MutationObserver(() => requestAnimationFrame(dimensionaStrumenti));
    mo.observe(R, { attributes: true, attributeFilter: ['class'] });
    if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    dimensionaStrumenti();
  });
  requestAnimationFrame(dimensionaStrumenti);

  // il pulsante «Filtri ▾» del compendio ora sta in compendio.js (si usa anche quando l'elenco scorre)

  const toccoOra = () => R.classList.contains('ui-touch');
  const telefono = () => R.classList.contains('ui-tel');
  // chiuso da subito, così la mappa si centra su tutto lo schermo (extras.js, afterBoardLoad)
  if (R.classList.contains('ui-cassetto') || R.classList.contains('ui-coricato')) document.getElementById('toolDrawer')?.classList.add('closed');

  // ======================= Utilità =======================
  const vibra = () => { if (window.LibreAptico) LibreAptico.colpo(0.6, 0.4); };
  const NATIVI = 'input, textarea, select, [contenteditable="true"]';
  let mangiaClick = 0;                         // dopo un tocco lungo il «clic» che segue non conta
  addEventListener('click', e => {
    if (performance.now() < mangiaClick) { e.stopImmediatePropagation(); e.preventDefault(); mangiaClick = 0; }
  }, true);
  addEventListener('pointerdown', () => { mangiaClick = 0; }, true);   // un tocco nuovo: quel clic non arriverà più
  const ferma = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  function menuIn(x, y, el) {
    if (typeof contextItems !== 'function' || typeof showMenu !== 'function') return false;
    const items = contextItems(el || document.elementFromPoint(x, y) || viewport, { clientX: x, clientY: y });
    if (!items || !items.length) return false;
    showMenu(x, y, items);
    vibra();
    mangiaClick = performance.now() + 700;
    return true;
  }

  /** Annulla quello che la mappa stava facendo con il primo dito (arriva il secondo: è uno zoom). */
  function annullaGesto() {
    try {
      if (typeof mode !== 'undefined' && mode && activeEl) {
        if (mode === 'photo') {
          activeEl.style.left = origX + 'px'; activeEl.style.top = origY + 'px';
          for (const g of group) { g.el.style.left = g.x + 'px'; g.el.style.top = g.y + 'px'; }
        } else if (mode === 'resize') {
          Object.assign(activeEl.style, { left: origX + 'px', top: origY + 'px', width: origW + 'px', height: origH + 'px' });
        } else if (mode === 'rotate') {
          ruotaSegnalino(activeEl, origRot);
        } else if (mode === 'frame') {
          activeEl.style.left = origX + 'px'; activeEl.style.top = origY + 'px';
          if (companion && activeEl === board) { bgBox.style.left = companion.x + 'px'; bgBox.style.top = companion.y + 'px'; }
        }
      }
      if (typeof mode !== 'undefined' && mode) stop();
      if (typeof shp !== 'undefined' && shp) { if (shp.el) shp.el.remove(); live.remove(); shp = null; }
      if (typeof erasing !== 'undefined') erasing = null;
      if (typeof ruler !== 'undefined' && ruler && ruler.id !== -1) clearRuler();
      if (typeof fogDrag !== 'undefined' && fogDrag !== null) { fogDrag = null; fogRect = null; if (typeof clearDraw === 'function') clearDraw(); }
    } catch (err) { console.warn('annullaGesto', err); }
  }

  // ======================= Le dita sulla mappa =======================
  const dita = new Map();     // pointerId -> { x, y, x0, y0, t0 }
  let pan = null;             // un dito su un punto libero: { id, vx, vy, menuTimer, menu }
  let pz = null;              // due dita: lo zoom
  let lungo = null;           // tocco lungo (segnalino, o punto libero con «selezione» accesa): { id, timer }
  const ignora = new Set();   // dita già usate da un gesto: i loro eventi non vanno alla mappa
  let selezioneArea = false;  // il pulsante «selezione»: un dito disegna il rettangolo invece di spostare

  const nodo = e => e.target instanceof Node;
  const sullaMappa = e => e.pointerType === 'touch' && nodo(e) && viewport.contains(e.target);
  const strumentoAttivo = () =>
    (typeof penOn !== 'undefined' && penOn) || (typeof rulerOn !== 'undefined' && rulerOn) ||
    (typeof fogAllowed === 'function' && fogAllowed()) || (typeof luceAttiva === 'function' && luceAttiva()) ||
    (typeof areaAttiva === 'function' && areaAttiva());
  function suCornice(e) {                       // livello «Mappa»: si sta spostando il rettangolo o lo sfondo
    if (typeof layer === 'undefined' || layer !== 'map') return false;
    if (e.target.closest('.handle')) return true;
    const el = editTarget(), r = rectOf(el);
    const wx = (e.clientX - view.x) / view.s, wy = (e.clientY - view.y) / view.s;
    return wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h;
  }

  // ======================= Scorrere dal bordo (solo app per iPhone) =======================
  const K_BORDI = 'libre-swipe-bordi';          // '0' = spento (vale per questo dispositivo)
  const bordiAccesi = () => { try { return localStorage.getItem(K_BORDI) !== '0'; } catch { return true; } };
  const BORDO = 24, CORSA = 50;                 // px: la striscia da cui si parte, e quanto si scorre
  /** 'sx' o 'dx' se il dito è partito da un bordo di lato (in orizzontale conta anche la striscia della tacca). */
  function daBordo(x) {
    if (NAT.piattaforma !== 'ios' || !bordiAccesi()) return null;
    const st = getComputedStyle(R), sa = k => parseFloat(st.getPropertyValue('--sa-' + k)) || 0;
    return x <= sa('left') + BORDO ? 'sx' : x >= innerWidth - sa('right') - BORDO ? 'dx' : null;
  }
  const versoDentro = (b, dx, dy) => (b === 'sx' ? dx : -dx) > Math.abs(dy) * 1.5;
  function apriDalBordo(b) {
    if (b === 'sx') setDrawer(true);
    else if (!side.classList.contains('open')) sideToggle.click();
    vibra();
  }
  // Fuori dalla mappa: le due linguette (stanno proprio sul bordo, a metà altezza: il dito parte spesso da lì) e il
  // pannello a tutto schermo, che si richiude scorrendo da sinistra come il «indietro» dell'iPhone
  // Con gli eventi «touch» e non con i «pointer»: preventDefault ferma lo scorrimento del browser solo quando il
  // dito va davvero verso dentro (altrimenti il pannello scorre come sempre).
  let suUi = null;
  addEventListener('touchstart', e => {
    suUi = null;
    const t = e.touches[0], el = e.target;
    if (e.touches.length !== 1 || !nodo(e) || !el.closest) return;
    const b = daBordo(t.clientX);
    const apre = (b === 'sx' && el.closest('#toolDrawer.closed > .dhandle')) || (b === 'dx' && el.closest('#sideToggle') && !side.classList.contains('open'));
    const chiude = b === 'sx' && telefono() && side.contains(el);
    if (apre || chiude) suUi = { x: t.clientX, y: t.clientY, b, chiude };
  }, { capture: true, passive: true });
  addEventListener('touchmove', e => {
    if (!suUi) return;
    const t = e.touches[0], dx = t.clientX - suUi.x, dy = t.clientY - suUi.y;
    if (e.touches.length !== 1 || !versoDentro(suUi.b, dx, dy)) { if (Math.hypot(dx, dy) > SOGLIA) suUi = null; return; }
    if (e.cancelable) e.preventDefault();
    if (Math.abs(dx) < CORSA) return;
    const { b, chiude } = suUi; suUi = null;
    if (!chiude) apriDalBordo(b);
    else { if (side.classList.contains('open')) sideToggle.click(); vibra(); }
    mangiaClick = performance.now() + 700;      // dopo, o si mangerebbe anche i «click()» qui sopra
  }, { capture: true, passive: false });

  // ======================= Doppio tocco su un punto libero = trova il segnalino =======================
  // Questi «pointerup» il doppio tocco più sotto non li vede (fineDito li ferma): si contano qui.
  const K_DOPPIO = 'libre-doppio-tocco';       // '0' = spento (vale per questo dispositivo)
  const doppioAcceso = () => { try { return localStorage.getItem(K_DOPPIO) !== '0'; } catch { return true; } };
  let toccoPrima = null;
  function toccoLibero(x, y) {
    const d = toccoPrima, t = performance.now();
    toccoPrima = { t, x, y };
    if (!d || t - d.t > 330 || Math.hypot(x - d.x, y - d.y) > 26) return;
    toccoPrima = null;
    if (doppioAcceso()) centraSegnalino();
  }
  /** Chi gioca: il proprio segnalino (se ne ha più d'uno, a ogni doppio tocco il successivo). Il master, o chi
   *  non ne ha: quello di turno; senza turni, tutta la mappa. */
  function centraSegnalino() {
    const tutti = [...world.querySelectorAll('.photo')].filter(p => !p._shape && (p.dataset.layer || 'tokens') === 'tokens' &&
      !p.classList.contains('fuoriVista') && getComputedStyle(p).visibility !== 'hidden');
    let miei = [];
    if (typeof NET !== 'undefined' && NET.on && NET.me && !isMaster()) miei = tutti.filter(p =>
      p.dataset.owner === NET.me.token || sheets.some(s => s.id === p.dataset.sheet && s.owner === NET.me.token));
    if (!miei.length) {
      const st = window.turniStato ? window.turniStato() : null, r = st && st.on && st.righe[st.cur];
      const el = r && (tutti.find(p => r.pid && p.dataset.pid === r.pid) || tutti.find(p => r.sheet && p.dataset.sheet === r.sheet));
      if (el) miei = [el];
    }
    if (!miei.length) { fitView(true); scheduleBoardSave(); return; }
    const a = areaVista(), cx = (a.L + a.R) / 2, cy = (a.T + a.B) / 2;
    const punti = miei.map(p => { const q = p.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
    const qui = punti.findIndex(q => Math.hypot(q.x - cx, q.y - cy) < 12);
    const q = punti[(qui + 1) % punti.length];
    setView({ s: view.s, x: view.x + cx - q.x, y: view.y + cy - q.y }, true);
    scheduleBoardSave();
  }

  function inizioZoom() {
    const [a, b] = [...dita.values()];
    stopTween();
    pz = { d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
      s0: view.s, x0: view.x, y0: view.y, t0: performance.now(), mosso: false };
  }
  function muoviZoom() {
    const [a, b] = [...dita.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const { minS, maxS } = limits();
    const s = clamp(pz.s0 * d / pz.d0, minS, maxS), k = s / pz.s0;
    // il punto della mappa che stava sotto le dita all'inizio resta sotto le dita
    view.s = s;
    view.x = cx - (pz.cx - pz.x0) * k;
    view.y = cy - (pz.cy - pz.y0) * k;
    if (Math.abs(d - pz.d0) > SOGLIA || Math.hypot(cx - pz.cx, cy - pz.cy) > SOGLIA) pz.mosso = true;
    richiediVista();
  }

  addEventListener('pointerdown', e => {
    if (!sullaMappa(e)) return;
    dita.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });

    if (dita.size === 2) {                     // il secondo dito: zoom (quello che faceva il primo si annulla)
      if (pan) clearTimeout(pan.menuTimer);
      if (lungo) { clearTimeout(lungo.timer); lungo = null; }
      annullaGesto();
      pan = null; toccoPrima = null;
      for (const id of dita.keys()) ignora.add(id);
      inizioZoom();
      ferma(e);
      return;
    }
    if (dita.size > 2) { ignora.add(e.pointerId); ferma(e); return; }

    // un dito solo
    if (selezioneArea && !strumentoAttivo() && !suCornice(e) && !e.target.closest('.photo, .lPorta')) {
      // «selezione» accesa: trascinando si fa il rettangolo, ma tenendo fermo si apre lo stesso il menu (e non parte il ping del mouse)
      setTimeout(() => { if (typeof holdTimer !== 'undefined') { clearTimeout(holdTimer); holdTimer = 0; } }, 0);
      lungo = { id: e.pointerId, timer: setTimeout(() => {
        const d = dita.get(e.pointerId);
        if (!d || Math.hypot(d.x - d.x0, d.y - d.y0) > SOGLIA) return;
        annullaGesto();
        ignora.add(e.pointerId);
        lungo = null;
        menuIn(d.x, d.y, viewport);
      }, LUNGO) };
      return;
    }
    if (strumentoAttivo() || selezioneArea || suCornice(e) || e.target.closest('.lPorta')) return;   // penna, righello, nebbia, luci, rettangolo, porte: come col mouse
    const foto = typeof fotoDelClic === 'function' ? fotoDelClic(e) : e.target.closest('.photo');
    if (foto) {                                // un segnalino: lo muove la mappa; se resta fermo a lungo, il menu
      lungo = { id: e.pointerId, timer: setTimeout(() => {
        const d = dita.get(e.pointerId);
        if (!d || Math.hypot(d.x - d.x0, d.y - d.y0) > SOGLIA) return;
        annullaGesto();
        ignora.add(e.pointerId);
        lungo = null;
        menuIn(d.x, d.y, foto);
      }, LUNGO) };
      return;
    }
    // un punto libero: sposta la vista (o, se resta fermo, il menu della mappa lì, con il ping in cima)
    ferma(e);
    try { viewport.setPointerCapture(e.pointerId); } catch {}
    stopTween();
    if (typeof select === 'function') select(null);
    if (typeof closeCtx === 'function') closeCtx();
    pan = { id: e.pointerId, vx: view.x, vy: view.y, mosso: false, menu: false, bordo: daBordo(e.clientX), aperto: false };
    const x = e.clientX, y = e.clientY;
    pan.menuTimer = setTimeout(() => {
      if (!pan || pan.mosso || pan.id !== e.pointerId) return;
      pan.menu = true;
      menuIn(x, y, viewport);                  // viewport: anche sopra un segnalino altrui (per chi gioca) è la mappa
    }, LUNGO);
  }, true);

  addEventListener('pointermove', e => {
    const d = dita.get(e.pointerId);
    if (!d) return;
    d.x = e.clientX; d.y = e.clientY;
    if (pz && dita.size >= 2 && ignora.has(e.pointerId)) { muoviZoom(); ferma(e); return; }
    if (ignora.has(e.pointerId)) { ferma(e); return; }
    if (lungo && lungo.id === e.pointerId && Math.hypot(d.x - d.x0, d.y - d.y0) > SOGLIA) { clearTimeout(lungo.timer); lungo = null; }
    if (pan && pan.id === e.pointerId) {
      ferma(e);
      if (pan.menu) return;
      const dx = d.x - d.x0, dy = d.y - d.y0;
      if (!pan.mosso && Math.hypot(dx, dy) <= SOGLIA) return;
      pan.mosso = true; clearTimeout(pan.menuTimer);
      if (pan.bordo) {                          // partito dal bordo verso dentro: apre il pannello, la mappa sta ferma
        if (versoDentro(pan.bordo, dx, dy)) {
          if (!pan.aperto && Math.abs(dx) >= CORSA) { pan.aperto = true; apriDalBordo(pan.bordo); }
          return;
        }
        if (pan.aperto) return;
        pan.bordo = null;                       // ha preso un'altra direzione: si sposta la vista
      }
      view.x = pan.vx + dx; view.y = pan.vy + dy;
      richiediVista();
    }
  }, true);

  function fineDito(e) {
    const d = dita.get(e.pointerId);
    if (!d) return;
    dita.delete(e.pointerId);
    if (lungo && lungo.id === e.pointerId) { clearTimeout(lungo.timer); lungo = null; }
    if (pan && pan.id === e.pointerId) {
      ferma(e);
      clearTimeout(pan.menuTimer);
      if (pan.mosso) { if (!pan.aperto) scheduleBoardSave(); }
      else if (!pan.menu && e.type === 'pointerup') toccoLibero(e.clientX, e.clientY);
      if (pan.mosso || pan.menu) toccoPrima = null;
      pan = null;
      return;
    }
    if (ignora.has(e.pointerId)) {
      ignora.delete(e.pointerId);
      ferma(e);
      if (pz && dita.size < 2) {
        const breve = performance.now() - pz.t0 < 320;
        if (breve && !pz.mosso && e.type === 'pointerup') menuIn(pz.cx, pz.cy);   // tocco con due dita: il menu della mappa
        else scheduleBoardSave();
        pz = null;
      }
    }
  }
  addEventListener('pointerup', fineDito, true);
  addEventListener('pointercancel', fineDito, true);

  // ======================= Tocco lungo fuori dalla mappa = clic destro =======================
  let lungoUi = null;
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !nodo(e) || !e.target.closest || viewport.contains(e.target) || e.target.closest(NATIVI)) return;
    clearTimeout(lungoUi && lungoUi.timer);
    const x = e.clientX, y = e.clientY, el = e.target;
    lungoUi = { id: e.pointerId, x, y, timer: setTimeout(() => {
      lungoUi = null;
      if (typeof drag !== 'undefined' && drag && drag.dito) return;   // sta tenendo uno strumento per spostarlo
      if (menuIn(x, y, el)) { if (typeof drag !== 'undefined') drag = null; }
    }, LUNGO + 50) };
  }, true);
  addEventListener('pointermove', e => {
    if (lungoUi && e.pointerId === lungoUi.id && Math.hypot(e.clientX - lungoUi.x, e.clientY - lungoUi.y) > SOGLIA) { clearTimeout(lungoUi.timer); lungoUi = null; }
  }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => {
    if (lungoUi && e.pointerId === lungoUi.id) { clearTimeout(lungoUi.timer); lungoUi = null; }
  }, true);
  // il menu del sistema (Android lo apre con il tocco lungo) non serve: c'è il nostro
  addEventListener('contextmenu', e => { if (toccoOra() && e.target.closest && !e.target.closest(NATIVI)) e.preventDefault(); }, true);

  // ======================= Doppio tocco = doppio clic =======================
  // I browser dei telefoni il doppio clic a volte lo mandano e a volte no: lo facciamo noi,
  // e scartiamo il loro, così arriva sempre una volta sola.
  let tap = null, ultimoTocco = 0;
  addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch') return;
    ultimoTocco = performance.now();
    const d0 = tap;
    const ora = { t: performance.now(), x: e.clientX, y: e.clientY };
    tap = ora;
    if (!d0 || ora.t - d0.t > 330 || Math.hypot(ora.x - d0.x, ora.y - d0.y) > 26) return;
    tap = null;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el) return;
    // spento: il doppio tocco su un segnalino non apre la scheda (la maniglia per girarlo e i testi restano)
    if (!doppioAcceso() && viewport.contains(el) && el.closest('.photo[data-sheet]:not(.shape)') && !el.closest('.handle')) return;
    const ev = new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, view: window });
    ev._libre = true;
    setTimeout(() => el.dispatchEvent(ev), 0);
  }, true);
  addEventListener('dblclick', e => {
    if (!e._libre && performance.now() - ultimoTocco < 700) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  const doppioCk = document.getElementById('doppioToccoCk');
  if (doppioCk) {
    doppioCk.checked = doppioAcceso();
    doppioCk.addEventListener('change', () => { try { localStorage.setItem(K_DOPPIO, doppioCk.checked ? '1' : '0'); } catch {} });
  }

  const bordiCk = document.getElementById('swipeBordiCk');
  if (bordiCk) {
    bordiCk.checked = bordiAccesi();
    bordiCk.addEventListener('change', () => { try { localStorage.setItem(K_BORDI, bordiCk.checked ? '1' : '0'); } catch {} });
  }

  // ======================= Le cose che col mouse si trascinano =======================
  // Assets e schede sulla mappa si portano trascinando: con le dita basta un tocco.
  document.addEventListener('click', e => {
    if (!toccoOra() || !e.target.closest || e.target.closest('button, input, select, textarea')) return;
    const a = e.target.closest('.asset');
    if (a && a._asset) {
      addPhotoToMap(a._asset.url, null, a._asset.id);
      if (telefono() && side.classList.contains('open')) sideToggle.click();
      if (typeof netSay === 'function') netSay('«' + a._asset.name + '» è sulla mappa.');
      return;
    }
    const s = e.target.closest('.sheetItem');
    if (s) openSheet(s.dataset.id);
  });
  // una scheda si mette sulla mappa anche dal suo menu
  if (typeof contextItems === 'function') {
    const prima = contextItems;
    contextItems = function (t, e) {                // eslint-disable-line no-global-assign
      const items = prima(t, e);
      const s = t && t.closest && t.closest('.sheetItem');
      if (items && s) {
        const sh = sheets.find(x => x.id === s.dataset.id);
        if (sh) items.splice(1, 0, { label: '⟦bullseye⟧ Metti sulla mappa', fn: () => {
          tokenFromSheet(sh, (innerWidth / 2 - view.x) / view.s, (innerHeight / 2 - view.y) / view.s);
          if (telefono() && side.classList.contains('open')) sideToggle.click();
        } });
      }
      return items;
    };
  }
  // sul telefono una scheda aperta copre tutto: il menu laterale si chiude
  if (typeof openSheet === 'function') {
    const prima = openSheet;
    openSheet = function (id) {                     // eslint-disable-line no-global-assign
      const w = prima(id);
      if (w && telefono() && side.classList.contains('open')) sideToggle.click();
      return w;
    };
  }

  // ======================= Pulsante «selezione» (solo col tocco) =======================
  const selBtn = document.createElement('button');
  selBtn.type = 'button'; selBtn.id = 'selArea'; selBtn.className = 'soloTocco';
  selBtn.title = 'Selezione: con un dito disegni il rettangolo per scegliere più segnalini (lo spostamento resta a due dita)';
  selBtn.setAttribute('aria-pressed', 'false');
  selBtn.textContent = '⬚';
  selBtn.addEventListener('click', () => {
    selezioneArea = !selezioneArea;
    selBtn.classList.toggle('on', selezioneArea);
    selBtn.setAttribute('aria-pressed', String(selezioneArea));
  });
  $('dock').insertBefore(selBtn, $('dock').firstChild);

  // ======================= Tasto «indietro» del telefono =======================
  // Chiude la cosa più in alto. false = non c'era niente da chiudere (l'app decide cosa fare).
  window.LIBRE_INDIETRO = () => {
    if (typeof ctx !== 'undefined' && !ctx.hidden) { closeCtx(); return true; }
    const dlg = [...document.querySelectorAll('dialog[open]')].pop();
    if (dlg) { dlg.close(); return true; }
    if (typeof textEd !== 'undefined' && textEd) { textEd.commit(); return true; }
    if (!$('sceneMenu').hidden) { closeSceneMenu(); return true; }
    const strumento = [...document.querySelectorAll('.tool.open, #dice.open')].pop();
    if (strumento) {
      const grip = strumento.id === 'dice' ? $('diceToggle') : strumento.id === 'zoomBox' ? $('zoomToggle') : strumento.querySelector('.tgrip');
      if (grip) { grip.click(); return true; }
    }
    const fin = [...document.querySelectorAll('.sheetWin')].filter(w => w._state === 'open').sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0))[0];
    if (fin) { closeWin(fin); return true; }
    if (side.classList.contains('open')) { sideToggle.click(); return true; }
    if (selection && selection.length) { select(null); return true; }
    return false;
  };

  // ======================= Mentre si gioca in compagnia, lo schermo non si spegne =======================
  if (NAT.disponibile) {
    let acceso = null;
    setInterval(() => {
      const ora = !!(typeof NET !== 'undefined' && (NET.on || NET.retrying));
      if (ora !== acceso) { acceso = ora; NAT.schermoAcceso(ora); }
    }, 3000);
  }

  // ======================= Tastiera sullo schermo =======================
  // Quando esce la tastiera (iPad, iPhone) la pagina scorre in su e il pannello di destra finiva
  // sotto la barra di stato: il pannello segue la parte di schermo che si vede davvero.
  const vv = window.visualViewport;
  if (vv) {
    const segui = () => {
      const st = R.style;
      if (!toccoOra()) { st.removeProperty('--vv-top'); st.removeProperty('--vv-h'); return; }
      st.setProperty('--vv-top', Math.max(0, vv.offsetTop) + 'px');
      st.setProperty('--vv-h', vv.height + 'px');
    };
    vv.addEventListener('resize', segui);
    vv.addEventListener('scroll', segui);
    segui();
  }

  // ======================= La guida: anche i gesti =======================
  const guida = document.querySelector('#helpDialog .helpList');
  if (guida) {
    const li = document.createElement('li');
    li.className = 'soloTocco';
    li.innerHTML = '<b>Con le dita</b>: un dito su un punto libero sposta la mappa, due dita la ingrandiscono. ' +
      '<b>Tocco lungo</b> su qualsiasi cosa = clic destro (il menu). Su un punto libero apre il menu della mappa, con il ping in cima. ' +
      'Doppio tocco = doppio clic. Il pallino sopra il segnalino selezionato lo ruota (doppio tocco: dritto). ⬚ in basso: selezione di più segnalini. ' +
      'In Immagini e nelle Schede basta un tocco per mettere l\'immagine o il personaggio sulla mappa. ' +
      'Per spostare un pulsante del menu a sinistra <b>tienilo premuto</b> un attimo (si ingrandisce) e poi trascinalo; fuori dal menu si trascina subito.';
    guida.prepend(li);
  }
})();
