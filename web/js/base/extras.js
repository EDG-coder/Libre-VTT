// ---------- Strumenti, menu del clic destro, scena per i giocatori, guida ----------
// Si appoggia a script.js e sheets.js (variabili globali condivise).

const SVGNS = 'http://www.w3.org/2000/svg';
const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = IC.h(html); return e; };

// ======================= Menu a scomparsa a sinistra =======================
const drawer = mk('div', '', '<div class="slots"></div><button class="dhandle" type="button" aria-label="Apri o chiudi il menu degli strumenti" title="Strumenti"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>');
drawer.id = 'toolDrawer';
document.body.appendChild(drawer);
const slotsEl = drawer.querySelector('.slots');
const TOOLS = [];
let drag = null;

const colCassetto = () => document.documentElement.classList.contains('ui-cassetto');   // telefono o tablet in verticale
const coricato = () => document.documentElement.classList.contains('ui-coricato');   // telefono in orizzontale: semicerchio
const aScomparsa = () => colCassetto() || coricato();
function setDrawer(open) {
  drawer.classList.toggle('closed', !open);
  if (!aScomparsa()) settings.drawerOpen = open;                 // cassetto e semicerchio partono sempre chiusi: non si salva
}
const maniglia = drawer.querySelector('.dhandle');
let tiro = null, tirato = 0;
// Semicerchio: il pulsante porta l'icona dello strumento in uso (finestra aperta, o righello acceso sulla mappa);
// tenendolo premuto lo si chiude. Con più strumenti in uso vale l'ultimo acceso.
let premuta = null;
const inUso = [];                                              // dal meno al più recente
const usato = t => t.el.classList.contains('open') || (t.id === 'ruler' && t.el.classList.contains('toolOn'));
const scelto = () => inUso.filter(t => t.slot).pop();
function segui(t) {
  const i = inUso.indexOf(t);
  if (usato(t) === (i >= 0)) return;
  if (i < 0) inUso.push(t); else inUso.splice(i, 1);
  mostraScelto();
}
function mostraScelto() {
  let ic = maniglia.querySelector('.arcoScelto');
  const t = scelto();
  maniglia.classList.toggle('scelto', !!t);
  if (!t) return;
  if (!ic) ic = maniglia.appendChild(mk('span', 'arcoScelto'));
  const svg = t.grip.querySelector('svg');
  if (svg) ic.replaceChildren(svg.cloneNode(true)); else ic.textContent = t.grip.textContent.trim().slice(0, 2);
}
const smettiPremuta = () => { if (premuta) clearTimeout(premuta.timer); premuta = null; };
maniglia.addEventListener('pointerdown', e => {
  if (!coricato() || !drawer.classList.contains('closed') || !maniglia.classList.contains('scelto') || e.button !== 0) return;
  smettiPremuta();
  premuta = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
    premuta = null; tirato = Infinity;                          // al rilascio non si apre il semicerchio
    scelto()?.grip.click();
    if (window.LibreAptico) LibreAptico.colpo(0.7, 0.5);       // la pressione lunga è scattata
  }, 350) };
});
maniglia.addEventListener('pointermove', e => { if (premuta && Math.hypot(e.clientX - premuta.x, e.clientY - premuta.y) > 12) smettiPremuta(); });
for (const tipo of ['pointerup', 'pointercancel']) maniglia.addEventListener(tipo, () => { smettiPremuta(); if (tirato === Infinity) tirato = performance.now(); });
maniglia.addEventListener('contextmenu', e => { if (coricato()) e.preventDefault(); });
maniglia.addEventListener('click', () => {
  if (performance.now() - tirato < 400) return;                 // era un trascinamento o una pressione lunga, non un tocco
  setDrawer(drawer.classList.contains('closed')); scheduleBoardSave();
});
// Telefono: il cassetto aperto segue il dito che trascina giù la linguetta, e oltre un certo punto si chiude
maniglia.addEventListener('pointerdown', e => {
  if (!colCassetto() || drawer.classList.contains('closed') || e.button !== 0) return;
  tiro = { id: e.pointerId, y: e.clientY, dy: 0 };
  try { maniglia.setPointerCapture(e.pointerId); } catch {}
});
maniglia.addEventListener('pointermove', e => {
  if (!tiro || e.pointerId !== tiro.id) return;
  tiro.dy = Math.max(0, e.clientY - tiro.y);
  drawer.classList.add('tirato'); drawer.style.bottom = -tiro.dy + 'px';
});
function fineTiro(e) {
  if (!tiro || e.pointerId !== tiro.id) return;
  const dy = tiro.dy; tiro = null;
  drawer.classList.remove('tirato'); drawer.style.bottom = '';
  if (dy < 8) return;                                           // un tocco: ci pensa il clic
  tirato = performance.now();
  if (e.type === 'pointerup' && dy > Math.min(60, drawer.offsetHeight / 3)) setDrawer(false);
}
maniglia.addEventListener('pointerup', fineTiro);
maniglia.addEventListener('pointercancel', fineTiro);
// il nome sotto ogni icona (cassetto del telefono) e sulla linguetta
const NOMI_CORTI = { luce: 'Visibilità', aree: 'Aree', folder: 'Schede', dice: 'Dadi', pen: 'Penna', token: 'Segnalino', calc: 'Calcolo', ruler: 'Righello', zoom: 'Zoom', sound: 'Suoni', note: 'Note', music: 'Musica', turni: 'Turni', salva: 'Salva' };
function nomiStrumenti() {
  maniglia.dataset.testo = tr('Strumenti');
  for (const t of TOOLS) if (t.slot) t.slot.dataset.nome = tr(NOMI_CORTI[t.id] || t.name);
}
addEventListener('lingua', nomiStrumenti);
// girato il dispositivo a partita aperta: sul telefono cassetto e semicerchio partono chiusi, altrove il menu
// a sinistra torna come era stato lasciato
addEventListener('libre-disposizione', () => {
  drawer.style.bottom = ''; drawer.classList.remove('tirato'); tiro = null;
  nascondiNome();
  if (aScomparsa()) drawer.classList.add('closed'); else setDrawer(settings.drawerOpen !== false);
});
// scelto uno strumento il cassetto (o il semicerchio) si richiude, e si richiude toccando la mappa o la barra
slotsEl.addEventListener('click', e => {
  if (!aScomparsa() || (coricato() && !window.LibreFinestre?.attivo())) return;   // nel tutorial il pannello sta nel semicerchio
  const t = TOOLS.find(x => x.slot && x.slot.contains(e.target));
  if (t && t.grip.contains(e.target)) {
    setTimeout(() => setDrawer(false), 0);
  }
});
addEventListener('pointerdown', e => {
  if (aScomparsa() && !drawer.classList.contains('closed') && e.target.closest && e.target.closest('#viewport, #dock')) setDrawer(false);
}, true);

// Nel semicerchio le icone non hanno il nome: compare tenendole premute, dalla parte opposta al pulsante
let etichetta = null;
function mostraNome(t) {
  if (!coricato() || !t.slot || t.el.parentElement !== t.slot) return;
  etichetta = etichetta || document.body.appendChild(mk('div', ''));
  etichetta.id = 'arcoNome'; etichetta.textContent = t.slot.dataset.nome || t.name; etichetta.hidden = false;
  const s = t.grip.getBoundingClientRect(), c = maniglia.getBoundingClientRect(), w = etichetta.offsetWidth, h = etichetta.offsetHeight;
  const x = s.left + s.width / 2, y = s.top + s.height / 2, ux = x - (c.left + c.width / 2), uy = y - (c.top + c.height / 2), d = Math.hypot(ux, uy) || 1;
  etichetta.style.left = clamp(x + ux / d * (30 + w / 2) - w / 2, 4, innerWidth - w - 4) + 'px';
  etichetta.style.top = clamp(y + uy / d * (30 + h / 2) - h / 2, 4, innerHeight - h - 4) + 'px';
}
function nascondiNome() { if (etichetta) etichetta.hidden = true; }

// Con il dito: uno strumento nel menu si stacca tenendolo premuto un attimo (così il menu si può
// ancora scorrere col dito); uno già fuori si trascina subito. Finché lo si trascina, il browser
// non deve scorrere la pagina: se ci prova, interrompe il gesto (pointercancel) e lo strumento si ferma.
const PRESA_DITO = 280;   // ms
function startToolDrag(e, t) {
  if (e.button !== 0) return;
  if (drag && drag.timer) clearTimeout(drag.timer);
  const r = t.el.getBoundingClientRect();
  const nelMenu = t.docked || (t.temp && !!t.slot && t.el.parentElement === t.slot);
  const d = drag = { t, id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, on: false,
    dito: e.pointerType === 'touch', presa: e.pointerType !== 'touch' || !nelMenu };
  if (!d.presa) d.timer = setTimeout(() => {
    if (drag !== d) return;
    d.presa = true; d.timer = null;
    t.el.classList.add('preso');
    mostraNome(t);
    if (window.LibreAptico) LibreAptico.colpo(0.7, 0.5);
  }, PRESA_DITO);
}
// mentre un dito tiene uno strumento, niente scorrimento della pagina
addEventListener('touchmove', e => { if (drag && drag.dito && drag.presa) e.preventDefault(); }, { passive: false });
function registerTool(id, el, grip, name) {
  el.classList.add('tool'); grip.classList.add('tgrip');
  const slot = mk('div', 'slot'); slot.dataset.tool = id;
  slotsEl.appendChild(slot); slot.appendChild(el);               // all'inizio tutti stanno nel menu
  const t = { id, el, grip, slot, name, docked: true };
  TOOLS.push(t);
  nomiStrumenti();
  if (window.LibreFinestre) LibreFinestre.registra(t);           // sul computer il pannello si apre come finestra mobile (finestre.js)
  new MutationObserver(() => segui(t)).observe(el, { attributes: true, attributeFilter: ['class'] });
  // si osserva il contenuto intero (non solo i pezzi che c'erano all'inizio): righe nuove dei turni,
  // finestre messe nella cartella, testi che vanno a capo… il pannello aperto si allunga da solo
  // (il pannello ha un'altezza massima, quindi si osservano i pezzi dentro, anche quelli aggiunti dopo)
  const body = el.querySelector('.tbody') || el.querySelector('#diceBody');
  if (body && osservaPannelli) {
    for (const c of body.children) osservaPannelli.observe(c);
    new MutationObserver(ms => {
      for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) osservaPannelli.observe(n);
      if (el.classList.contains('open')) requestAnimationFrame(() => misuraPannello(el));
    }).observe(body, { childList: true });
  }
  grip.addEventListener('pointerdown', e => startToolDrag(e, t));
  return t;
}
// una scheda ridotta a icona si comporta da strumento "temporaneo": ha una casella solo finché sta nel menu
function sheetTool(w) {
  const t = w._tool || (w._tool = { id: 'sheet:' + w.dataset.id, el: w, grip: w, slot: null, docked: false, temp: true });
  t.docked = !!t.slot && w.parentElement === t.slot;
  return t;
}
function dockTool(t) {                                           // dentro il menu
  t.docked = true; t.el.style.left = t.el.style.top = '';
  if (t.temp) {
    t.slot = t.ghost || mk('div', 'slot'); t.ghost = null;
    slotsEl.appendChild(t.slot); t.el.classList.add('tool');
  }
  t.slot.classList.remove('hole', 'hot', 'ghost');
  t.slot.appendChild(t.el);
  if (window.LibreFinestre) LibreFinestre.riapri(t);              // spostato, la finestra aperta si chiude da sola: si rimostra
  if (!t.temp) settings.tools[t.id] = { docked: true };
}
function placeTool(t, x, y) {
  const tacca = coricato() ? getComputedStyle(document.documentElement) : null;   // mai sotto la striscia nera
  const sx = tacca ? parseFloat(tacca.getPropertyValue('--sa-left')) || 0 : 0, dx = tacca ? parseFloat(tacca.getPropertyValue('--sa-right')) || 0 : 0;
  x = clamp(x, sx, Math.max(sx, innerWidth - dx - t.el.offsetWidth)); y = clamp(y, 0, Math.max(0, innerHeight - t.el.offsetHeight));
  t.el.style.left = x + 'px'; t.el.style.top = y + 'px';
  if (!t.temp) settings.tools[t.id] = { docked: false, x, y };
}
function floatTool(t, x, y) {                                    // fuori dal menu: lascia un buco (o, se temporanea, la casella sparisce)
  t.docked = false; document.body.appendChild(t.el); placeTool(t, x, y);
  if (window.LibreFinestre) LibreFinestre.riapri(t);
  if (t.temp) { if (t.slot) t.slot.remove(); t.slot = null; t.el.classList.remove('tool'); }
  else t.slot.classList.add('hole');
}
function inDrawer(x, y) {                                        // solo l'area del menu stesso (o la sua linguetta se è chiuso)
  const r = (drawer.classList.contains('closed') ? drawer.querySelector('.dhandle') : drawer).getBoundingClientRect();
  return x >= r.left - 24 && x <= r.right + 30 && y >= r.top - 24 && y <= r.bottom + 24;
}
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const { t } = drag, dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.presa) {                                             // il dito si è mosso prima di «prendere» lo strumento:
    if (Math.hypot(dx, dy) > 10) { clearTimeout(drag.timer); drag = null; }   // sta scorrendo il menu
    return;
  }
  if (!drag.on) {
    if (Math.hypot(dx, dy) < (drag.dito ? 3 : 6)) return;        // sotto i 6 px è ancora un clic
    drag.on = true; t.el.classList.add('dragging');
    nascondiNome();
    t.docked = t.docked || (t.temp && !!t.slot && t.el.parentElement === t.slot);
    if (t.docked) floatTool(t, drag.ox, drag.oy);
    if (window.LibreFinestre && !t.temp) LibreFinestre.solleva(t, true);   // sopra le finestre aperte, non sotto
  }
  placeTool(t, drag.ox + dx, drag.oy + dy);
  const hot = inDrawer(e.clientX, e.clientY);
  drawer.classList.toggle('dropping', hot);
  if (t.slot) t.slot.classList.toggle('hot', hot);
  if (t.temp) {                                                  // il menu si allarga con una casella momentanea
    if (hot && !t.ghost) { t.ghost = mk('div', 'slot hole hot ghost'); slotsEl.appendChild(t.ghost); }
    else if (!hot && t.ghost) { t.ghost.remove(); t.ghost = null; }
  }
  if (hot && drawer.classList.contains('closed')) setDrawer(true);
});
function dragEnd(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { t } = drag, was = drag.on, preso = drag.dito && drag.presa && t.el.classList.contains('preso');
  if (drag.timer) clearTimeout(drag.timer);
  drag = null;
  t.el.classList.remove('preso');
  nascondiNome();
  const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };      // il rilascio non deve contare come clic
  if (!was) {
    if (preso) { addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 400); }
    return;
  }
  t.el.classList.remove('dragging'); drawer.classList.remove('dropping');
  if (t.slot) t.slot.classList.remove('hot');
  if (e.type === 'pointerup' && inDrawer(e.clientX, e.clientY)) dockTool(t);
  else if (t.ghost) { t.ghost.remove(); t.ghost = null; }
  if (window.LibreFinestre && !t.temp) LibreFinestre.solleva(t, false);
  scheduleBoardSave();
  addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', eat, true), 0);
}
addEventListener('pointerup', dragEnd);
addEventListener('pointercancel', dragEnd);
addEventListener('resize', () => TOOLS.forEach(t => { if (!t.docked) { const r = t.el.getBoundingClientRect(); placeTool(t, r.left, r.top); } }));

function toggleOpen(box, open) {                                 // pannello che si allarga (penna, calcolatrice)
  const body = box.querySelector('.tbody');
  if (open) misuraPannello(box);
  box.classList.toggle('open', open); body.inert = !open;
  if (!open) box.scrollTop = 0;                                  // chiuso, l'icona torna in cima al suo cerchio
  if (open) chiudiSovrapposti(box);
}
// Alto quanto il contenuto, ma mai oltre il fondo della finestra: quello che non ci sta si scorre.
function misuraPannello(box) {
  const body = box.querySelector('.tbody') || box.querySelector('#diceBody');
  if (!body) return;
  // Il pannello parte dalla sua casella: se sotto non c'è posto per tutto il contenuto, sale (e, se sta nel menu,
  // si sposta di lato, per non coprire le altre icone) invece di restare un francobollo da scorrere con l'icona
  // sopra il testo.
  box.style.setProperty('--dx', '0px'); box.style.setProperty('--dy', '0px');
  const r = box.getBoundingClientRect(), top = Math.max(0, r.top), tetto = Math.max(120, innerHeight - 20);
  const voluto = Math.min(body.scrollHeight, tetto);
  let dy = 0, dx = 0;
  if (top + voluto > innerHeight - 10) dy = Math.max(10 - top, innerHeight - 10 - top - voluto);
  if (dy < -8) {
    const menu = box.closest('#toolDrawer');
    if (menu) { const m = menu.getBoundingClientRect(); dx = Math.max(0, Math.round(m.right + 8 - r.left)); }
  }
  box.style.setProperty('--dx', dx + 'px'); box.style.setProperty('--dy', Math.round(dy) + 'px');
  const spazio = innerHeight - (top + dy) - 10;
  box.style.setProperty('--dh', Math.max(120, Math.min(body.scrollHeight, spazio)) + 'px');
}
// Il contenuto può crescere mentre è aperto (una scaletta, un testo che va a capo): si rimisura.
const osservaPannelli = typeof ResizeObserver === 'function'
  ? new ResizeObserver(es => es.forEach(e => { const b = e.target.closest('.tool'); if (b && b.classList.contains('open')) requestAnimationFrame(() => misuraPannello(b)); }))
  : null;
addEventListener('resize', () => document.querySelectorAll('.tool.glass.open').forEach(misuraPannello));
// Aprendo un pannello, quelli già aperti che gli finirebbero sotto si chiudono.
function chiudiSovrapposti(box) {
  if (window.LibreFinestre && LibreFinestre.attivo()) return;   // le finestre mobili si sovrappongono come vuole l'utente
  const r = box.getBoundingClientRect(), body = box.querySelector('.tbody, #diceBody, #zoomBody');
  const w = Math.max(r.width, parseFloat(getComputedStyle(box).getPropertyValue('--tw')) || 0, body ? body.scrollWidth : 0);
  const h = Math.max(r.height, parseFloat(box.style.getPropertyValue('--dh')) || 0);
  const mio = { l: r.left, t: r.top, r: r.left + w, b: r.top + h };
  for (const t of TOOLS) {
    if (t.el === box || !t.el.classList.contains('open')) continue;
    if (t.id === 'turni' && t.el.classList.contains('toolOn')) continue;   // l'ordine dei turni acceso dal master resta aperto
    const q = t.el.getBoundingClientRect();
    if (q.left < mio.r && q.right > mio.l && q.top < mio.b && q.bottom > mio.t) t.grip.click();
  }
}

// ======================= Penna, forme e testo =======================
// Tutto ciò che disegni è un oggetto come un segnalino (ma non sta negli assets): si seleziona, si sposta, si ridimensiona,
// si copia, si cambia di livello. Ogni oggetto appartiene a un livello: mappa, segnalini o nascosto.
const ICON = (d) => IC.h(`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);
const PEN_TOOLS = [['select', '⬚', 'Selezione: clic sugli oggetti disegnati'], ['pen', '⟦pencil⟧', 'Penna'], ['line', '╱', 'Linea'], ['rect', '▭', 'Rettangolo'],
  ['ellipse', '◯', 'Ellisse'], ['tri', '△', 'Triangolo'], ['text', 'T', 'Testo: scrivi con la tastiera, Invio per confermare'], ['erase', '⟦sponge⟧', 'Gomma']];
const penBox = mk('div', 'tool glass',
  IC.h(`<button class="tgrip" type="button" aria-label="Penna" title="Penna e forme">${ICON('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>')}</button>
   <div class="tbody" inert>
     <div class="tnote" id="penLayer"></div>
     <div class="trow" id="penTools"></div>
     <div class="trow" id="penSw"></div>
     <label class="trow">Spessore <input id="penW" type="range" min="1" max="24" step="1"> <output id="penWOut"></output> px</label>
     <label class="trow"><input id="penFill" type="checkbox"> Riempi le forme</label>
     <div class="trow"><button id="penUndo" type="button">⟦rightArrowCurvingLeft⟧ Annulla&#8288;</button><button id="penClear" type="button">⟦wastebasket⟧ Cancella livello</button></div>
   </div>`));
penBox.id = 'penBox'; document.body.appendChild(penBox);        // serve nel documento per trovare i suoi elementi
const penGrip = penBox.querySelector('.tgrip');

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pathOf = p => { let d = `M${p[0]} ${p[1]}`; if (p.length === 2) d += 'l.01 0'; for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`; return d; };
const mctx = document.createElement('canvas').getContext('2d');
function textBox(txt, fs) {
  if (mctx) mctx.font = `600 ${fs}px system-ui, sans-serif`;
  const lines = txt.split('\n');
  const wd = l => (mctx && mctx.measureText(l) && mctx.measureText(l).width) || l.length * fs * 0.6;
  return { vw: Math.max(fs, Math.max(...lines.map(wd)) + fs * 0.15), vh: lines.length * fs * 1.25 };
}
function shapeSvg(sh) {                                          // disegno vettoriale dentro il riquadro dell'oggetto
  const { vw, vh, sw } = sh, p = sw / 2, c = sh.c;
  if (sh.t === 'pin') return PIN_SVG(c);
  if (sh.t === 'sagoma') {                                         // un'area d'incantesimo fissata (mappa/aree.js)
    const ns = 'vector-effect="non-scaling-stroke" stroke-linejoin="round"';
    return IC.h(`<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none">${sh.nome ? `<title>${esc(sh.nome)}</title>` : ''}`) +
      (sh.dc ? IC.h(`<path d="${sh.dc}" fill="${c}" fill-opacity=".22" stroke="${c}" stroke-opacity=".35" stroke-width="1" ${ns}/>`) : '') +
      IC.h(`<path d="${sh.d}" fill="${c}" fill-opacity=".18" stroke="#000" stroke-opacity=".5" stroke-width="5" ${ns}/>`) +
      IC.h(`<path d="${sh.d}" fill="none" stroke="${c}" stroke-width="2.5" ${ns}/></svg>`);
  }
  if (sh.t === 'text') {
    const lh = sh.fs * 1.25, tx = sh.txt.split('\n').map((l, i) => IC.h(`<tspan x="0" y="${+(sh.fs * 0.95 + i * lh).toFixed(1)}">${esc(l) || ' '}</tspan>`)).join('');
    return IC.h(`<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none"><rect width="${vw}" height="${vh}" fill="transparent"/><text font-family="system-ui, sans-serif" font-size="${sh.fs}" font-weight="600" fill="${c}" stroke="rgba(0,0,0,.45)" stroke-width="${+(sh.fs * 0.05).toFixed(2)}" paint-order="stroke" xml:space="preserve">${tx}</text></svg>`);
  }
  const geo = {
    rect: a => IC.h(`<rect x="${p}" y="${p}" width="${Math.max(0, vw - sw)}" height="${Math.max(0, vh - sw)}" ${a}/>`),
    ellipse: a => IC.h(`<ellipse cx="${vw / 2}" cy="${vh / 2}" rx="${Math.max(0, (vw - sw) / 2)}" ry="${Math.max(0, (vh - sw) / 2)}" ${a}/>`),
    tri: a => IC.h(`<polygon points="${vw / 2},${p} ${p},${vh - p} ${vw - p},${vh - p}" ${a}/>`),
    line: a => IC.h(`<line x1="${sh.fx ? vw - p : p}" y1="${sh.fy ? vh - p : p}" x2="${sh.fx ? p : vw - p}" y2="${sh.fy ? p : vh - p}" ${a}/>`),
    path: a => IC.h(`<path d="${sh.d}" ${a}/>`)
  }[sh.t];
  const open = sh.t === 'line' || sh.t === 'path';
  const fill = open || !sh.fill ? 'none' : `color-mix(in srgb, ${c} 35%, transparent)`;
  const st = 'stroke-linecap="round" stroke-linejoin="round"';
  // sotto: stessa figura con tratto trasparente più largo, così si clicca facilmente
  return IC.h(`<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none">${geo(`fill="none" stroke="transparent" stroke-width="${Math.max(sw, 12)}" ${st}`)}${geo(`fill="${fill}" stroke="${c}" stroke-width="${sw}" ${st}`)}</svg>`);
}
// La puntina del master: un segnaposto a goccia, con la punta sul punto scelto. Si cambia solo il colore.
const PIN_SVG = c => IC.h(`<svg viewBox="0 0 24 32"><path d="M12 31C12 31 2.5 19.6 2.5 11.5a9.5 9.5 0 0 1 19 0C21.5 19.6 12 31 12 31z" fill="${c}" stroke="rgba(0,0,0,.6)" stroke-width="1.4" stroke-linejoin="round"/>`) +
  `<path d="M12 27.4C9.6 24.4 5 17.6 5 11.6a7 7 0 0 1 14 0c0 6-4.6 12.8-7 15.8z" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.2" stroke-dasharray="2.2 1.8"/>` +
  `<circle cx="12" cy="11.5" r="3.2" fill="#fff"/></svg>`;
function piazzaPuntina(wx, wy) {
  const s = (grid.show || grid.snap ? grid.size : 50) * 0.8, w = s * 0.75, h = s;
  const c = /^#[0-9a-f]{6}$/i.test(settings.colorePuntina || '') ? settings.colorePuntina : '#e53935';
  if (layer === 'map') setLayer('tokens');
  createShape({ t: 'pin', c, vw: 24, vh: 32, sw: 0 }, w, h, wx - w / 2, wy - h, layer === 'hidden' ? 'hidden' : 'tokens');
}
function colorePuntina(el, c) {
  if (!/^#[0-9a-f]{6}$/i.test(c)) return;
  el._shape = { ...el._shape, c }; refreshShape(el);
  settings.colorePuntina = c;                        // la prossima puntina nasce di questo colore
  scheduleBoardSave();
}
function scegliColorePuntina(el) {
  const i = document.createElement('input');
  i.type = 'color'; i.value = el._shape.c; i.style.cssText = 'position:fixed;left:-50px;top:0;opacity:0;width:1px;height:1px';
  document.body.appendChild(i);
  i.addEventListener('input', () => colorePuntina(el, i.value));
  i.addEventListener('change', () => { colorePuntina(el, i.value); i.remove(); });
  i.addEventListener('blur', () => setTimeout(() => i.remove(), 500));
  i.click();
}
function createShape(sh, w, h, l, t, lay, silent) {
  const el = document.createElement('div');
  el.className = 'photo shape' + (sh.t === 'pin' ? ' pin' : ''); el.dataset.layer = lay || 'tokens'; el._shape = sh;
  Object.assign(el.style, { width: w + 'px', height: h + 'px', left: l + 'px', top: t + 'px', zIndex: el.dataset.layer === 'map' ? 1 : ++zTop });
  el.innerHTML = shapeSvg(sh);
  addHandles(el);
  world.appendChild(el);
  if (!silent) { select(el); scheduleBoardSave(); }
  return el;
}
function refreshShape(el) {
  const old = el.querySelector('svg');
  if (old) old.remove();
  el.insertAdjacentHTML('afterbegin', shapeSvg(el._shape));
}

const curLay = () => layer === 'map' ? 'map' : layer === 'hidden' ? 'hidden' : 'tokens';
const LAYER_NAMES = { map: 'Mappa (sotto i segnalini)', tokens: 'Segnalini', hidden: 'Nascosto' };
const refreshPenLabel = () => { $('penLayer').textContent = 'Disegni sul livello: ' + LAYER_NAMES[curLay()]; };
new MutationObserver(refreshPenLabel).observe(viewport, { attributes: true, attributeFilter: ['class'] });

let penPanel = false, penOn = false, shp = null, erasing = null, lastPtr = null;
const penStack = [];
function refreshPen() {
  penOn = penPanel && settings.pen.tool !== 'select';
  penBox.classList.toggle('toolOn', penPanel);
  viewport.classList.toggle('pen-on', penOn && settings.pen.tool !== 'erase');
  viewport.classList.toggle('pen-erase', penOn && settings.pen.tool === 'erase');
  $('penTools').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tool === settings.pen.tool));
}
function setPen(on) {
  penPanel = on;
  if (on) { setRuler(false); refreshPenLabel(); }
  if (penBox.classList.contains('open') !== on) toggleOpen(penBox, on);
  refreshPen();
}
penGrip.addEventListener('click', () => setPen(!penPanel));
for (const [id, ico, tip] of PEN_TOOLS) {
  const b = mk('button'); b.type = 'button'; b.dataset.tool = id; IC.rich(b, ico); b.title = tip; b.setAttribute('aria-label', tip);
  b.addEventListener('click', () => { settings.pen.tool = id; refreshPen(); scheduleBoardSave(); });
  $('penTools').appendChild(b);
}
const penSw = $('penSw');
for (const [c, n] of SWATCHES) {
  const b = mk('button', 'sw'); b.type = 'button'; b.dataset.color = c; b.title = n; b.style.background = c; b.setAttribute('aria-label', n);
  b.addEventListener('click', () => { settings.pen.color = c; syncPen(); scheduleBoardSave(); });
  penSw.appendChild(b);
}
const penColor = mk('input'); penColor.type = 'color'; penColor.title = 'Altro colore';
penColor.addEventListener('input', () => { settings.pen.color = penColor.value; syncPen(); scheduleBoardSave(); });
penSw.appendChild(penColor);
$('penW').addEventListener('input', e => { settings.pen.width = +e.target.value; syncPen(); scheduleBoardSave(); });
$('penFill').addEventListener('input', e => { settings.pen.fill = e.target.checked; scheduleBoardSave(); });
function syncPen() {
  penSw.querySelectorAll('.sw').forEach(b => b.classList.toggle('active', b.dataset.color === settings.pen.color));
  penColor.value = /^#[0-9a-f]{6}$/i.test(settings.pen.color) ? settings.pen.color : '#ff4d4d';
  $('penW').value = settings.pen.width; $('penWOut').textContent = settings.pen.width; $('penFill').checked = !!settings.pen.fill;
}
$('penUndo').addEventListener('click', () => {
  while (penStack.length) {
    const el = penStack.pop();
    if (el.isConnected) { el.remove(); setSelection(selection); scheduleBoardSave(); break; }
  }
});
$('penClear').addEventListener('click', () => {
  const lay = curLay(), list = [...world.querySelectorAll('.photo.shape')].filter(p => p.dataset.layer === lay);
  if (!list.length || !confirm('Cancellare tutti i disegni di questo livello nella scena?')) return;
  list.forEach(p => p.remove()); setSelection([]); scheduleBoardSave();
});

// vecchi tratti salvati dalla versione precedente: diventano oggetti normali (una volta sola)
function drawLoad(d) {
  if (!d || !(d.map || d.tokens)) return;
  for (const key of ['map', 'tokens']) for (const st of (d[key] || [])) {
    const xs = st.p.filter((_, i) => i % 2 === 0), ys = st.p.filter((_, i) => i % 2), pad = st.w / 2;
    const l = Math.min(...xs) - pad, t = Math.min(...ys) - pad, vw = Math.max(...xs) - Math.min(...xs) + st.w, vh = Math.max(...ys) - Math.min(...ys) + st.w;
    createShape({ t: 'path', c: st.c, sw: st.w, vw, vh, d: pathOf(st.p.map((v, i) => +(v - (i % 2 ? t : l)).toFixed(1))) }, vw, vh, l, t, key, true);
  }
}
function drawSnapshot() { return undefined; }

// ---- disegno con il mouse ----
const wpt = e => ({ x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s });
const live = document.createElementNS(SVGNS, 'svg');             // anteprima del tratto a mano libera
live.setAttribute('class', 'drawSvg'); live.style.zIndex = 99999;
function startShape(e) {
  const tool = settings.pen.tool, w = wpt(e), p0 = tool === 'pen' ? w : snapPoint(w.x, w.y);
  shp = { id: e.pointerId, tool, p0, pts: [+p0.x.toFixed(1), +p0.y.toFixed(1)], start: [e.clientX, e.clientY], lay: curLay(), el: null,
    sw: +Math.max(0.5, settings.pen.width / view.s).toFixed(2) };
  if (tool === 'pen') {
    const p = document.createElementNS(SVGNS, 'path');
    for (const [k, v] of Object.entries({ fill: 'none', stroke: settings.pen.color, 'stroke-width': shp.sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
    shp.path = p; live.replaceChildren(p); world.appendChild(live);
  }
  viewport.setPointerCapture(e.pointerId);
}
function moveShape(e) {
  const w = wpt(e);
  if (shp.tool === 'pen') { shp.pts.push(+w.x.toFixed(1), +w.y.toFixed(1)); shp.path.setAttribute('d', pathOf(shp.pts)); return; }
  const q = snapPoint(w.x, w.y), a = shp.p0;
  const l = Math.min(a.x, q.x), t = Math.min(a.y, q.y), bw = Math.max(Math.abs(q.x - a.x), shp.sw), bh = Math.max(Math.abs(q.y - a.y), shp.sw);
  const sh = { t: shp.tool, c: settings.pen.color, sw: shp.sw, fill: settings.pen.fill, vw: bw, vh: bh, fx: q.x < a.x, fy: q.y < a.y };
  if (!shp.el) shp.el = createShape(sh, bw, bh, l, t, shp.lay, true);
  else {
    shp.el._shape = sh;
    Object.assign(shp.el.style, { left: l + 'px', top: t + 'px', width: bw + 'px', height: bh + 'px' });
    refreshShape(shp.el);
  }
}
function endShape(e) {
  const s = shp; shp = null; live.remove();
  if (s.tool === 'pen') {
    const xs = s.pts.filter((_, i) => i % 2 === 0), ys = s.pts.filter((_, i) => i % 2), pad = s.sw / 2;
    const l = Math.min(...xs) - pad, t = Math.min(...ys) - pad, vw = Math.max(...xs) - Math.min(...xs) + s.sw, vh = Math.max(...ys) - Math.min(...ys) + s.sw;
    const rel = s.pts.map((v, i) => +(v - (i % 2 ? t : l)).toFixed(1));
    penStack.push(createShape({ t: 'path', c: settings.pen.color, sw: s.sw, vw, vh, d: pathOf(rel) }, vw, vh, l, t, s.lay, true));
    scheduleBoardSave();
  } else if (s.el) {
    if (Math.hypot(e.clientX - s.start[0], e.clientY - s.start[1]) < 4) s.el.remove();     // un semplice clic non crea nulla
    else { penStack.push(s.el); scheduleBoardSave(); }
  }
}
function eraseAt(x, y) {                                          // la gomma cancella i disegni del livello selezionato
  for (const n of document.elementsFromPoint(x, y)) {
    const o = n.closest && n.closest('.photo.shape');
    if (o && o.dataset.layer === curLay()) { o.remove(); setSelection(selection); scheduleBoardSave(); }
  }
}

// ---- testo con la tastiera ----
let textEd = null;
function openTextEditor(cx, cy, existing) {
  if (textEd) textEd.commit();
  const sh0 = existing ? existing._shape : null;
  const fs = sh0 ? sh0.fs : +((settings.pen.width * 3 + 12) / view.s).toFixed(1);
  const ta = document.createElement('textarea');
  ta.className = 'textEdit'; ta.rows = 1; ta.value = sh0 ? sh0.txt : '';
  Object.assign(ta.style, { left: cx + 'px', top: cy + 'px', fontSize: fs * view.s + 'px', color: sh0 ? sh0.c : settings.pen.color });
  document.body.appendChild(ta);
  const lay = curLay(), at = snapPoint((cx - view.x) / view.s, (cy - view.y) / view.s), color = settings.pen.color;
  let done = false;
  const commit = () => {
    if (done) return;
    done = true; textEd = null;
    const txt = ta.value.replace(/\s+$/, '');
    ta.remove();
    if (!txt) { if (existing) { existing.remove(); setSelection([]); scheduleBoardSave(); } return; }
    const tb = textBox(txt, fs);
    if (existing) {
      Object.assign(existing._shape, { txt, vw: tb.vw, vh: tb.vh });
      Object.assign(existing.style, { width: tb.vw + 'px', height: tb.vh + 'px' });
      refreshShape(existing);
    } else {
      penStack.push(createShape({ t: 'text', c: color, fs, txt, vw: tb.vw, vh: tb.vh, sw: 0 }, tb.vw, tb.vh, at.x, at.y, lay, true));
    }
    scheduleBoardSave();
  };
  ta.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { done = true; textEd = null; ta.remove(); }
    else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); commit(); }   // Maiusc+Invio: a capo
  });
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; });
  ta.addEventListener('blur', commit);
  textEd = { commit };
  setTimeout(() => ta.focus(), 0);
}
function editText(el) { const r = el.getBoundingClientRect(); openTextEditor(r.left, r.top, el); }
viewport.addEventListener('dblclick', e => {
  const sotto = document.elementFromPoint(e.clientX, e.clientY) || e.target;   // il puntatore è «catturato» dalla mappa
  const p = sotto.closest && sotto.closest('.photo.shape');
  if (p && p._shape.t === 'text') editText(p);
});

// ======================= Righello =======================
const rulerBox = mk('div', 'tool glass', IC.h(`<button class="tgrip" type="button" aria-label="Righello">${ICON('<rect x="1.5" y="6.5" width="21" height="11" rx="2"/><path d="M6 6.5v4M10 6.5v6M14 6.5v4M18 6.5v6"/>')}</button>`));
rulerBox.id = 'rulerBox'; document.body.appendChild(rulerBox);
const rulerGrip = rulerBox.querySelector('.tgrip');
const rulerSvg = document.createElementNS(SVGNS, 'svg'); rulerSvg.id = 'rulerSvg'; document.body.appendChild(rulerSvg);
let rulerOn = false, ruler = null, rulerFade = 0;
// quanto vale una casella: 5 ft, 1,5 m o 1 miglio (per le mappe di viaggio)
const UNITA_CASELLA = { ft: { per: 5, u: 'ft' }, m: { per: 1.5, u: 'm' }, mi: { per: 1, u: 'mi' } };
const unitaCasella = () => UNITA_CASELLA[settings.unit] || UNITA_CASELLA.ft;
const unitTxt = () => { const c = unitaCasella(); return `${String(c.per).replace('.', ',')} ${c.u === 'mi' ? tr('miglio') : c.u}`; };
const rulerTitle = () => { rulerGrip.title = `Righello: ${unitTxt()} per ogni casella della griglia`; };
function setRuler(on) {
  rulerOn = on; rulerBox.classList.toggle('toolOn', on); viewport.classList.toggle('ruler-on', on);
  if (on) { if (penPanel) setPen(false); select(null); } else clearRuler();
}
// Sul tocco non c'è il tasto destro: «+» fissa il segmento (lo si tocca con un altro dito mentre si misura)
const rulerPlus = mk('button', 'glass', '+'); rulerPlus.id = 'rulerPlus'; rulerPlus.type = 'button';
rulerPlus.title = 'Fissa il segmento e continua da qui'; document.body.appendChild(rulerPlus);
const syncRulerPlus = () => rulerPlus.classList.toggle('on', !!(ruler && ruler.touch && ruler.id !== -1));
rulerPlus.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); rulerJoint(); });
rulerGrip.addEventListener('click', () => setRuler(!rulerOn));
$('unitSel').addEventListener('change', rulerTitle);
function clearRuler() { clearTimeout(rulerFade); const cera = !!ruler; rulerSvg.replaceChildren(); ruler = null; syncRulerPlus(); if (cera && typeof netRighello === 'function') netRighello(null, true); }
const cellCenter = (x, y) => cellCentre(x, y);
const rp = e => { const x = (e.clientX - view.x) / view.s, y = (e.clientY - view.y) / view.s; return settings.rulerCenter ? cellCenter(x, y) : snapPoint(x, y); };
// Il righello è un percorso: ruler.pts sono i punti fissati (il primo è la partenza, gli altri le
// giunzioni) e ruler.b è la fine, che segue il puntatore. Il tasto destro (o «+») fissa la fine e
// ne parte un altro segmento; Backspace toglie l'ultima giunzione, Esc cancella. Il totale è la somma.
/** Quante caselle fra due punti del mondo. Con «diagonale = 5 ft» (settings.diag5, la regola base del 5e)
 *  un passo in diagonale vale una casella come uno dritto: conta il lato più lungo, non Pitagora. */
const distanzaCaselle = (a, b) => {
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  return (settings.diag5 && GRIGLIA_FORME.semplice(grid) ? Math.max(dx, dy) : Math.hypot(dx, dy)) / grid.size;
};
const misura = cells => { const c = unitaCasella(), n = +(cells * c.per).toFixed(c.u === 'mi' ? 2 : 1); return `${n} ${c.u === 'mi' ? (n === 1 ? tr('miglio') : tr('miglia')) : c.u}`; };
/** Il disegno di un righello (punti nel mondo) per l'SVG sopra la mappa. Con «nome» è quello di un altro:
 *  ha un colore suo e il nome sopra la misura. */
function rulerSvgDi(mondo, nome) {
  const k = view.s, pts = mondo.map(p => ({ x: p.x * k + view.x, y: p.y * k + view.y }));
  const tratti = [];
  let cells = 0;
  for (let i = 1; i < mondo.length; i++) {
    const c = distanzaCaselle(mondo[i - 1], mondo[i]);
    cells += c; tratti.push(c);
  }
  const col = nome == null ? '#ffd93d' : coloreDiNome(nome);
  const linea = pts.map(p => `${p.x},${p.y}`).join(' '), fine = pts[pts.length - 1];
  let svg = IC.h(`<polyline points="${linea}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`) +
    IC.h(`<polyline points="${linea}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`) +
    pts.map(p => IC.h(`<circle cx="${p.x}" cy="${p.y}" r="5" fill="${col}" stroke="#000" stroke-opacity=".6"/>`)).join('');
  // con più segmenti, in piccolo la lunghezza di ognuno
  if (tratti.length > 1) tratti.forEach((c, i) => {
    if (c < .05) return;
    svg += IC.h(`<text class="pezzo" x="${(pts[i].x + pts[i + 1].x) / 2 + 8}" y="${(pts[i].y + pts[i + 1].y) / 2 + 16}">${misura(c)}</text>`);
  });
  if (nome != null) svg += IC.h(`<text class="chi" x="${fine.x + 12}" y="${fine.y - 31}" style="fill: ${col}">${esc(nome)}</text>`);
  svg += IC.h(`<text x="${fine.x + 12}" y="${fine.y - 12}">${misura(cells)} · ${+cells.toFixed(1)} ${tr('caselle')}</text>`);
  return svg;
}
// Mentre si trascina un segnalino: la distanza dal centro di dove era a quello di dove è adesso (come il
// righello, con la stessa regola per le diagonali). Sparisce quando lo si lascia. Solo per chi trascina.
const trascinaSvg = document.createElementNS(SVGNS, 'svg'); trascinaSvg.id = 'trascinaSvg'; document.body.appendChild(trascinaSvg);
function misuraTrascinamento(el, x0, y0) {
  if (!el || settings.misuraTrascina === false || el._shape || (el.dataset.layer || 'tokens') === 'map' || !(grid.size > 0)) { if (trascinaSvg.firstChild) trascinaSvg.replaceChildren(); return; }
  const w = num(el, 'width') / 2, h = num(el, 'height') / 2;
  const a = { x: x0 + w, y: y0 + h }, b = { x: num(el, 'left') + w, y: num(el, 'top') + h };
  trascinaSvg.innerHTML = rulerSvgDi([a, b]);
}
// un colore fisso per ogni nome, così due righelli insieme non si confondono
const coloreDiNome = nome => { let h = 0; for (const ch of String(nome)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return `hsl(${h % 360} 85% 62%)`; };
function drawRuler() {
  rulerSvg.innerHTML = rulerSvgDi([...ruler.pts, ruler.b]);
  if (typeof netRighello === 'function') netRighello(ruler);
}
/** Fissa la fine del segmento: diventa una giunzione e ne parte un altro, collegato. */
function rulerJoint() {
  if (!ruler || ruler.id === -1) return;
  const ultimo = ruler.pts[ruler.pts.length - 1];
  if (Math.hypot(ruler.b.x - ultimo.x, ruler.b.y - ultimo.y) < 1) return;
  ruler.pts.push({ ...ruler.b }); drawRuler();
}
/** Riprende un righello appena rilasciato: la sua fine diventa una giunzione e il nuovo tratto
 *  segue il mouse (senza tenere premuto) fino al prossimo clic. */
function rulerResume(e) {
  clearTimeout(rulerFade);
  ruler.pts.push({ ...ruler.b }); ruler.b = rp(e); ruler.id = -2; ruler.hover = true; drawRuler();
}
addEventListener('keydown', e => {
  if (!ruler || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
  if (e.key === 'Escape') { clearRuler(); e.preventDefault(); e.stopPropagation(); }
  else if (e.key === 'Backspace') {
    e.preventDefault();
    if (ruler.pts.length > 1) { ruler.pts.pop(); drawRuler(); }
    else if (ruler.id === -1) clearRuler();
  }
}, true);

// ---- puntatore per penna, gomma e righello (prima di script.js) ----
viewport.addEventListener('pointerdown', e => {
  if (e.button === 2 && rulerOn) {
    // tasto destro a righello acceso: fissa il segmento (o riprende quello appena rilasciato)
    e.stopImmediatePropagation(); e.preventDefault();
    if (ruler && ruler.id === -1) rulerResume(e); else rulerJoint();
    return;
  }
  if (e.button === 2) clearRuler();
  if (e.button !== 0) return;
  if (penOn) {
    e.stopImmediatePropagation(); e.preventDefault();
    const tool = settings.pen.tool;
    if (tool === 'text') openTextEditor(e.clientX, e.clientY);
    else if (tool === 'erase') { erasing = e.pointerId; eraseAt(e.clientX, e.clientY); viewport.setPointerCapture(e.pointerId); }
    else startShape(e);
  } else if (rulerOn) {
    e.stopImmediatePropagation(); e.preventDefault();
    if (ruler && ruler.hover) {           // il clic che chiude un righello ripreso col tasto destro
      ruler.b = rp(e); ruler.hover = false; ruler.id = -1; drawRuler(); rulerFade = setTimeout(clearRuler, 5000); return;
    }
    clearRuler(); const a = rp(e); ruler = { id: e.pointerId, pts: [a], b: a, touch: e.pointerType !== 'mouse' }; drawRuler(); viewport.setPointerCapture(e.pointerId);
    syncRulerPlus();
  }
}, true);
viewport.addEventListener('pointermove', e => {
  if (shp && e.pointerId === shp.id) { moveShape(e); e.stopImmediatePropagation(); }
  else if (erasing === e.pointerId) { eraseAt(e.clientX, e.clientY); e.stopImmediatePropagation(); }
  else if (ruler && (e.pointerId === ruler.id || (ruler.hover && e.pointerType === 'mouse'))) {
    // il tasto destro premuto mentre si tiene il sinistro arriva come movimento, non come pressione
    if (e.button === 2 && (e.buttons & 2)) rulerJoint();
    ruler.b = rp(e); drawRuler(); e.stopImmediatePropagation();
  }
}, true);
viewport.addEventListener('pointerup', e => {
  if (shp && e.pointerId === shp.id) { endShape(e); e.stopImmediatePropagation(); }
  else if (erasing === e.pointerId) { erasing = null; e.stopImmediatePropagation(); }
  else if (ruler && e.pointerId === ruler.id) { ruler.id = -1; syncRulerPlus(); rulerFade = setTimeout(clearRuler, 5000); e.stopImmediatePropagation(); }
}, true);
viewport.addEventListener('pointermove', e => { lastPtr = wpt(e); });
viewport.addEventListener('wheel', clearRuler);

// ======================= Creazione segnalini =======================
const tokBox = mk('div', 'tool glass',
  IC.h(`<button class="tgrip" type="button" aria-label="Crea segnalino" title="Crea un segnalino">${ICON('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>')}</button>
   <div class="tbody" inert>
     <label class="trow">Nome <input id="tkName" type="text" maxlength="24" placeholder="Es. Goblin 1" autocomplete="off"></label>
     <div class="trow">Forma <button id="tkRound" type="button" class="on">◯ Tondo</button><button id="tkSquare" type="button">▢ Quadrato</button></div>
     <div class="trow">Colore <span id="tkSw" class="trow"></span><input id="tkColor" type="color" value="#d9534f" title="Altro colore"></div>
     <div class="trow">Bordo <input id="tkRing" type="color" value="#ffffff"> <label><input id="tkNoRing" type="checkbox"> senza bordo</label></div>
     <div class="trow">Immagine <button id="tkImg" type="button">Scegli…</button><button id="tkImgX" type="button" hidden>Togli</button></div>
     <div class="trow">Busto <button id="tkBusto" type="button">Crea…</button></div>
     <label class="trow">Grandezza <select id="tkSize"><option value="0.5">½ casella</option><option value="1" selected>1 casella</option><option value="2">2 caselle</option><option value="3">3 caselle</option><option value="4">4 caselle</option></select></label>
     <label class="trow">Scheda <select id="tkSheet"></select></label>
     <label class="trow"><input id="tkUseIcon" type="checkbox" disabled> Usa come immagine della scheda</label>
     <div class="trow"><div id="tkPrev" draggable="true" title="Trascinalo sulla mappa"></div><button id="tkAdd" type="button">＋ Aggiungi al centro</button></div>
   </div>`));
tokBox.id = 'tokBox'; document.body.appendChild(tokBox);
const tok = { name: '', round: true, color: '#d9534f', ring: '#ffffff', noRing: false, img: null, baked: false, size: 1, sheet: '', useIcon: true };
function applyLook(el) {                                         // bordo colorato dei segnalini con immagine
  const im = el.querySelector && el.querySelector(':scope > img'); if (im) im.alt = el.dataset.name || tr('Segnalino');   // testo alternativo per i lettori di schermo
  if (el.dataset.ring) el.style.setProperty('--ring', el.dataset.ring); else el.style.removeProperty('--ring');
  if (+el.dataset.rot) el.style.setProperty('--rot', el.dataset.rot + 'deg'); else el.style.removeProperty('--rot');   // la rotazione dell'immagine
}
function tokUrl() {
  if (tok.img) return tok.img.url;
  const txt = esc(tok.name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase());
  const ring = tok.noRing ? '' : `stroke="${tok.ring}" stroke-width="8"`;
  const shape = tok.round ? `<circle cx="64" cy="64" r="60" fill="${tok.color}" ${ring}/>` : `<rect x="4" y="4" width="120" height="120" rx="14" fill="${tok.color}" ${ring}/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${shape}<text x="64" y="66" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-weight="700" font-size="${txt.length > 2 ? 40 : 52}" fill="${onColor(tok.color)}">${txt}</text></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...new TextEncoder().encode(svg)));   // la forma che il server accetta da un giocatore
}
function refreshTok() {
  $('tkRound').classList.toggle('on', tok.round); $('tkSquare').classList.toggle('on', !tok.round);
  $('tkImgX').hidden = !tok.img; $('tkImg').textContent = tok.img ? tok.img.name.replace(/\.busto(-\d+)?(?=\.\w+$)/, '').slice(0, 18) : 'Scegli…';
  $('tkBusto').textContent = tr(tok.img && typeof bustoE === 'function' && bustoE(tok.img) ? 'Modifica…' : 'Crea…');
  $('tkSw').querySelectorAll('.sw').forEach(b => b.classList.toggle('active', !tok.img && b.dataset.color === tok.color));
  const im = new Image(); im.src = tokUrl(); im.alt = '';
  if (tok.img && !tok.baked && tok.round) im.style.borderRadius = '50%';
  $('tkPrev').replaceChildren(im);
}
function refreshTokSheets() {
  const sel = $('tkSheet');
  sel.replaceChildren(new Option('— nessuna scheda —', ''), ...sheets.map(s => new Option(s.name, s.id)));
  sel.value = sheets.some(s => s.id === tok.sheet) ? tok.sheet : '';
  tok.sheet = sel.value;
  syncUseIcon();
}
// «Usa come immagine della scheda»: solo con una scheda scelta (e allora acceso, salvo scelta diversa)
function syncUseIcon() {
  const c = $('tkUseIcon');
  c.disabled = !tok.sheet; c.checked = !!tok.sheet && tok.useIcon;
}
/** Il segnalino così come si vede (forma, immagine e bordo) in un'immagine WebP di 256 px. */
async function tokenComeImmagine() {
  const L = 256, c = document.createElement('canvas'); c.width = c.height = L;
  const g = c.getContext('2d');
  const blob = await (await fetch(tokUrl())).blob();
  const im = await immagineDisegnabile(blob);
  try {
    if (tok.img && !tok.baked) {
      // un'immagine scelta: riempie la forma (tonda o quadrata), con il bordo sopra
      const k = Math.max(L / im.width, L / im.height), w = im.width * k, h = im.height * k;
      g.save(); g.beginPath();
      if (tok.round) g.arc(L / 2, L / 2, L / 2, 0, Math.PI * 2); else g.rect(0, 0, L, L);
      g.clip(); g.drawImage(im.img, (L - w) / 2, (L - h) / 2, w, h); g.restore();
      if (!tok.noRing) {
        g.lineWidth = L * .06; g.strokeStyle = tok.ring; g.beginPath();
        if (tok.round) g.arc(L / 2, L / 2, L / 2 - g.lineWidth / 2, 0, Math.PI * 2); else g.rect(g.lineWidth / 2, g.lineWidth / 2, L - g.lineWidth, L - g.lineWidth);
        g.stroke();
      }
    } else {
      const k = Math.min(L / im.width, L / im.height), w = im.width * k, h = im.height * k;
      g.drawImage(im.img, (L - w) / 2, (L - h) / 2, w, h);
    }
  } finally { im.close(); }
  return await new Promise(r => c.toBlob(r, 'image/webp', .88));
}
/** Il segnalino appena creato diventa l'icona della scheda collegata (come «Cambia icona…»). */
async function iconaDalSegnalino(sh) {
  try {
    const blob = await tokenComeImmagine();
    if (!blob) return;
    const giocatore = typeof NET !== 'undefined' && NET.on && !isMaster();
    // il giocatore la manda nel deposito della partita (onSheetIcon: 256 px, WebP, «gs:<hash>»);
    // chi conduce (o gioca da solo) la tiene tra le sue immagini
    const a = giocatore ? { url: URL.createObjectURL(blob) }
      : await store.add(((sh.name || 'segnalino').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 40) || 'segnalino') + '.webp', current, blob);
    setSheetIcon(sh, a);
    if (!giocatore && typeof reload === 'function') reload();
  } catch (e) { console.warn('icona dal segnalino', e); }
}
// «Goblin» aggiunto quando c'è già un «Goblin»: il primo diventa «Goblin 1», il nuovo «Goblin 2»
function numeraNome(nm, altri) {
  const base = nm.replace(/\s+\d+$/, ''), re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\s+(\\d+))?$');
  const stessi = altri.filter(o => re.test(o.dataset.name || ''));
  if (!stessi.length) return nm;
  let max = 0;
  for (const o of stessi) { const m = re.exec(o.dataset.name); max = Math.max(max, m[1] ? +m[1] : 0); }
  const senza = stessi.filter(o => o.dataset.name === base);
  if (senza.length === 1 && !stessi.some(o => /\s1$/.test(o.dataset.name))) { senza[0].dataset.name = base + ' 1'; max = Math.max(max, 1); }
  else if (!max) max = senza.length;
  return base + ' ' + (max + 1);
}
function makeToken(wx, wy) {
  if (layer === 'map') setLayer('tokens');
  const size = tok.size * (grid.show ? grid.size : 60), p = snapPoint(wx - size / 2, wy - size / 2, size, size);
  // se lì c'è già un segnalino, una casella più in là (così non finiscono uno sopra l'altro)
  const altri = [...world.querySelectorAll('.photo')].filter(o => !o._shape && (o.dataset.layer || 'tokens') !== 'map');
  const passo = grid.show ? grid.size : size;
  for (let n = 0; n < 40 && altri.some(o => Math.abs(num(o, 'left') - p.x) < 1 && Math.abs(num(o, 'top') - p.y) < 1); n++) p.x += passo;
  const el = createPhoto(tokUrl(), size, size, p.x, p.y, tok.img ? tok.img.id : undefined, false, layer === 'hidden' ? 'hidden' : 'tokens');
  const sh = sheets.find(s => s.id === tok.sheet), nm = tok.name.trim() || (sh ? sh.name : '');
  if (nm) el.dataset.name = numeraNome(nm, altri);
  if (tok.img && !tok.baked) { if (tok.round) el.dataset.round = '1'; if (!tok.noRing) el.dataset.ring = tok.ring; }
  if (sh) el.dataset.sheet = sh.id;
  applyLook(el); updateTokenBars(); scheduleBoardSave();
  if (sh && tok.useIcon && (!sh._access || sh._access === 'rw')) iconaDalSegnalino(sh);
}
for (const [c, n] of SWATCHES.slice(0, 7)) {
  const b = mk('button', 'sw'); b.type = 'button'; b.dataset.color = c; b.title = n; b.style.background = c; b.setAttribute('aria-label', n);
  b.addEventListener('click', () => { tok.color = c; tok.img = null; tok.baked = false; $('tkColor').value = c; refreshTok(); });
  $('tkSw').appendChild(b);
}
$('tkName').addEventListener('input', e => { tok.name = e.target.value; refreshTok(); });
$('tkRound').addEventListener('click', () => { tok.round = true; refreshTok(); });
$('tkSquare').addEventListener('click', () => { tok.round = false; refreshTok(); });
$('tkColor').addEventListener('input', e => { tok.color = e.target.value; tok.img = null; tok.baked = false; refreshTok(); });
$('tkRing').addEventListener('input', e => { tok.ring = e.target.value; refreshTok(); });
$('tkNoRing').addEventListener('input', e => { tok.noRing = e.target.checked; refreshTok(); });
$('tkImg').addEventListener('click', () => pickAsset(a => { tok.img = a; refreshTok(); }));
$('tkImgX').addEventListener('click', () => { tok.img = null; refreshTok(); });
$('tkSize').addEventListener('input', e => { tok.size = +e.target.value; });
$('tkSheet').addEventListener('input', e => { const prima = tok.sheet; tok.sheet = e.target.value; if (tok.sheet && !prima) tok.useIcon = true; syncUseIcon(); });
$('tkUseIcon').addEventListener('input', e => { tok.useIcon = e.target.checked; });
$('tkAdd').addEventListener('click', () => makeToken((innerWidth / 2 - view.x) / view.s, (innerHeight / 2 - view.y) / view.s));
$('tkPrev').addEventListener('dragstart', e => { e.dataTransfer.setData('application/x-token', '1'); e.dataTransfer.effectAllowed = 'copy'; });
viewport.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('application/x-token')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
viewport.addEventListener('drop', e => {
  if (!e.dataTransfer.getData('application/x-token')) return;
  e.preventDefault();
  makeToken((e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s);
});
tokBox.querySelector('.tgrip').addEventListener('click', () => {
  const open = !tokBox.classList.contains('open');
  if (open) { refreshTokSheets(); refreshTok(); }
  toggleOpen(tokBox, open);
});

// ======================= Frecce: muovono i segnalini selezionati =======================
addEventListener('keydown', e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d || !selection.length || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
  e.preventDefault();
  spostaSelezione(d[0], d[1], e.shiftKey);
});
/** Sposta i segnalini selezionati di un passo (dx, dy: -1, 0 o 1): con l'aggancio una casella, senza 10 punti
 *  dello schermo (fine: 1). Lo usano le frecce e il controller (controller.js). */
function spostaSelezione(dx, dy, fine) {
  if (!selection.length) return;
  const step = grid.snap ? grid.size : (fine ? 1 : 10) / view.s;
  for (const p of selection) {
    let x = num(p, 'left') + dx * step, y = num(p, 'top') + dy * step;
    if (grid.snap && !GRIGLIA_FORME.semplice(grid)) { const q = snapPoint(x, y, num(p, 'width'), num(p, 'height')); x = q.x; y = q.y; }
    p.style.left = x + 'px'; p.style.top = y + 'px'; p._mossoT = Date.now();
  }
  scheduleBoardSave();
}

// ======================= Calcolatrice =======================
const KEYS = ['C', '⌫', '(', ')', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '%', '+'];
const calcBox = mk('div', 'tool glass',
  IC.h(`<button class="tgrip" type="button" aria-label="Calcolatrice" title="Calcolatrice">${ICON('<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M8.5 6.5h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/>')}</button>
   <div class="tbody" inert>
     <input id="calcDisp" type="text" inputmode="decimal" placeholder="0" autocomplete="off" aria-label="Operazione">
     <div id="calcRes"></div>
     <div id="calcKeys"></div>
     <div class="trow"><button id="calcSend" type="button">Invia il risultato in chat</button></div>
   </div>`));
calcBox.id = 'calcBox'; document.body.appendChild(calcBox);
function calcEval(src) {                                         // piccolo calcolatore, senza eval
  const t = src.replace(/\s+/g, '').replace(/÷/g, '/').replace(/×/g, '*').replace(/[−–]/g, '-').replace(/,/g, '.');
  if (!t || !/^[0-9+\-*/().%]*$/.test(t)) return NaN;
  let i = 0;
  const expr = () => { let v = term(); while (t[i] === '+' || t[i] === '-') { const o = t[i++], r = term(); v = o === '+' ? v + r : v - r; } return v; };
  const term = () => { let v = unary(); while (t[i] === '*' || t[i] === '/') { const o = t[i++], r = unary(); v = o === '*' ? v * r : v / r; } return v; };
  const unary = () => { if (t[i] === '-') { i++; return -unary(); } if (t[i] === '+') { i++; return unary(); } return post(); };
  const post = () => { let v = atom(); while (t[i] === '%') { i++; v /= 100; } return v; };
  const atom = () => {
    if (t[i] === '(') { i++; const v = expr(); if (t[i] !== ')') throw 0; i++; return v; }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(t.slice(i)); if (!m) throw 0;
    i += m[0].length; return parseFloat(m[0]);
  };
  try { const v = expr(); return i === t.length ? v : NaN; } catch { return NaN; }
}
const fmtNum = v => String(+v.toPrecision(12));
function calcRefresh() {
  const v = calcEval($('calcDisp').value);
  $('calcRes').textContent = Number.isFinite(v) && $('calcDisp').value.trim() ? '= ' + fmtNum(v) : '';
}
// Col dito (o la penna) i tasti scrivono nel campo senza dargli il fuoco: su telefono e tablet si aprirebbe la tastiera,
// che si apre solo toccando il campo. Col mouse e con la tastiera fisica resta tutto come prima.
let calcCursore = null;                                          // dov'era il cursore quando il campo ha perso il fuoco (null = in fondo)
$('calcDisp').addEventListener('blur', e => { calcCursore = [e.target.selectionStart, e.target.selectionEnd]; });
function calcScrivi(k) {                                         // un tasto toccato: scrive nel punto del cursore
  const d = $('calcDisp'), attivo = document.activeElement === d, n = d.value.length;
  let [a, b] = attivo ? [d.selectionStart, d.selectionEnd] : calcCursore || [n, n];
  if (k === 'C') { d.value = ''; a = 0; k = ''; }
  else {
    if (k === '⌫') { k = ''; if (a === b) a = Math.max(0, a - 1); }
    d.value = d.value.slice(0, a) + k + d.value.slice(b);
    a += k.length;
  }
  calcCursore = [a, a];
  if (attivo) d.setSelectionRange(a, a);                         // solo se ha già il fuoco: su iOS lo darebbe
  else if (a === d.value.length) d.scrollLeft = d.scrollWidth;
}
{
  const keys = calcBox.querySelector('#calcKeys');
  let tocco = false;
  keys.addEventListener('pointerdown', e => { tocco = e.pointerType !== 'mouse'; });
  keys.addEventListener('mousedown', e => { if (tocco) e.preventDefault(); });      // il campo, se è attivo, non perde il fuoco
  keys.addEventListener('click', () => { tocco = false; });
  for (const k of KEYS) {
    const b = mk('button', k === '÷' || k === '×' || k === '−' || k === '+' ? 'op' : ''); b.type = 'button'; b.textContent = k;
    b.addEventListener('click', () => {
      const d = $('calcDisp');
      if (tocco) { calcScrivi(k); calcRefresh(); return; }
      if (k === 'C') d.value = ''; else if (k === '⌫') d.value = d.value.slice(0, -1); else d.value += k;
      calcCursore = null; calcRefresh(); d.focus();
    });
    keys.appendChild(b);
  }
  const eq = mk('button', 'eq'); eq.type = 'button'; eq.textContent = '='; eq.style.gridColumn = '1 / -1';
  eq.addEventListener('click', calcEquals);
  keys.appendChild(eq);
}
function calcEquals() {
  const v = calcEval($('calcDisp').value);
  if (Number.isFinite(v)) { $('calcDisp').value = fmtNum(v); $('calcRes').textContent = ''; calcCursore = null; } else $('calcRes').textContent = 'Operazione non valida';
}
$('calcDisp').addEventListener('input', calcRefresh);
$('calcDisp').addEventListener('keydown', e => { if (e.key === 'Enter') calcEquals(); });
$('calcSend').addEventListener('click', () => {
  const src = $('calcDisp').value.trim(), v = calcEval(src);
  if (src && Number.isFinite(v)) addChat({ kind: 'text', text: `${src} = ${fmtNum(v)}` });
});
calcBox.querySelector('.tgrip').addEventListener('click', () => toggleOpen(calcBox, !calcBox.classList.contains('open')));

// ======================= Registrazione degli strumenti nel menu =======================
registerTool('dice', $('dice'), $('diceToggle'), 'Dadi');
registerTool('pen', penBox, penGrip, 'Penna');
registerTool('token', tokBox, tokBox.querySelector('.tgrip'), 'Segnalini');
registerTool('calc', calcBox, calcBox.querySelector('.tgrip'), 'Calcolatrice');
registerTool('ruler', rulerBox, rulerGrip, 'Righello');
registerTool('zoom', $('zoomBox'), $('zoomToggle'), 'Zoom');
syncPen(); rulerTitle();

// ======================= Scena mostrata ai giocatori =======================
// Variabile di collegamento per il futuro server dei giocatori (Rust). Finché è spenta non parte nulla.
const PLAYER_LINK = { enabled: false, url: null };            // es. { enabled: true, url: 'ws://localhost:9000' }
function sendToPlayers(type, payload) {
  if (!PLAYER_LINK.enabled) return false;
  // TODO (Rust): inviare { type, payload } al server dei giocatori usando PLAYER_LINK.url
  return true;
}
const sceneSummary = sc => ({ id: sc.id, name: sc.name, type: sc.type });
const getPublicScene = () => scenes.find(s => s.id === settings.publicScene) || null;   // la scena che vedono i giocatori
function setPublicScene(id) {
  settings.publicScene = id;
  sendToPlayers('scene', id ? sceneSummary(scenes.find(s => s.id === id)) : null);
  renderSceneUI(); scheduleBoardSave();
}
// «Mostra ai giocatori» da un'immagine: una scena cinematografica con quello sfondo (la stessa di prima, se c'è già)
async function mostraImmagine(a) {
  captureScene();
  const url = rifImmagine(a.url);
  let sc = scenes.find(s => s.type === 'cinematic' && s.bg && (s.bg.url === url || (a.id != null && s.bg.aid === a.id)));
  if (!sc) {
    const anim = a.anim === undefined ? await SFONDO_ANIM.tipoDaUrl(a.url, a.name) : a.anim;
    const bg = await loadBg(a.url, a.id, anim);
    if (!bg) { setStatus('⟦crossMark⟧ ' + tr('Non riesco a leggere questa immagine.')); return; }
    sc = newScene(String(a.name).replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 40) || tr('Immagine'), 'cinematic');
    sc.bg = { x: bg.x, y: bg.y, w: bg.w, h: bg.h, url, aid: a.id, anim: anim || undefined };
    sc.board = { x: bg.x, y: bg.y, w: bg.w, h: bg.h };
    scenes.push(sc);
  }
  setPublicScene(sc.id);
}
const badge = mk('button', '', ''); badge.id = 'publicBadge'; badge.type = 'button';
$('dock').appendChild(badge);
badge.addEventListener('click', () => { const p = getPublicScene(); if (p && p !== cur) switchScene(p.id); });
function decorateSceneRow(row, sc) {                             // chiamata da script.js per ogni riga
  const on = settings.publicScene === sc.id, pin = mk('button', 'pin' + (on ? ' on' : ''), '⟦pushpin⟧');
  pin.type = 'button'; pin.title = on ? 'I giocatori vedono questa scena (clic per smettere)' : 'Mostra questa scena ai giocatori';
  pin.setAttribute('aria-label', pin.title);
  pin.addEventListener('click', () => setPublicScene(on ? null : sc.id));
  row.classList.toggle('public', on); row.append(pin);
}
function afterSceneUI() {
  const pub = getPublicScene();
  if (settings.publicScene && !pub) settings.publicScene = null;  // la scena è stata eliminata
  badge.classList.toggle('show', !!pub); badge.classList.toggle('other', !!pub && pub !== cur);
  if (!pub) return;
  // frase e nome stanno in pezzi separati: sul telefono la frase si nasconde (mobile.css) e la barra non cresce
  const altra = pub !== cur, frase = mk('span', 'pbFrase');
  frase.textContent = tr(altra ? 'I giocatori vedono:' : 'I giocatori vedono questa scena');
  badge.replaceChildren(IC.el('eye'), frase);
  badge.title = altra ? tr('I giocatori vedono: {x}', { x: pub.name }) : frase.textContent;
  badge.setAttribute('aria-label', badge.title);
  if (altra) { const nome = mk('span', 'pbNome'); nome.textContent = pub.name; nome.setAttribute('data-noi18n', ''); badge.append(nome); }
}

// ======================= Clic destro ovunque =======================
const copyText = t => { try { navigator.clipboard.writeText(t); } catch {} };
function toolMenu(el) {
  const t = TOOLS.find(x => x.el === el); if (!t) return null;
  const items = [t.docked
    ? { label: 'Estrai dal menu', fn: () => { const r = el.getBoundingClientRect(); floatTool(t, r.left + 80, r.top); scheduleBoardSave(); } }
    : { label: 'Rimetti nel menu a sinistra', fn: () => { dockTool(t); setDrawer(true); scheduleBoardSave(); } }];
  if (t.id === 'folder' && typeof folderToolExtra === 'function') items.push('-', ...folderToolExtra());
  if (t.id === 'music' && typeof musicMenuExtra === 'function') items.push('-', ...musicMenuExtra());
  if (t.id === 'sound' && typeof soundMenuExtra === 'function') items.push('-', ...soundMenuExtra());
  if (t.id === 'luce' && typeof fogMenuExtra === 'function') items.push('-', ...fogMenuExtra());
  if (t.id === 'pen') items.push({ label: 'Annulla l\'ultimo tratto', fn: () => $('penUndo').click() }, { label: 'Cancella i disegni del livello', danger: true, fn: () => $('penClear').click() });
  if (t.id === 'ruler') items.push({ label: settings.rulerCenter ? 'Misura liberamente (non da centro a centro)' : 'Misura da centro a centro delle caselle', fn: () => { settings.rulerCenter = !settings.rulerCenter; syncExtraForm(); scheduleBoardSave(); } },
    { label: settings.misuraTrascina === false ? 'Misura lo spostamento mentre trascini un segnalino' : 'Non misurare lo spostamento dei segnalini', fn: () => { settings.misuraTrascina = settings.misuraTrascina === false; syncExtraForm(); scheduleBoardSave(); } },
    { label: settings.diag5 ? 'Diagonali col teorema di Pitagora' : 'Diagonali: ogni casella vale 5 ft', fn: () => { settings.diag5 = !settings.diag5; syncExtraForm(); if (ruler) drawRuler(); scheduleBoardSave(); } }, ...[['ft', 'Usa 5 ft per casella'], ['m', 'Usa 1,5 m per casella'], ['mi', 'Usa 1 miglio per casella']].filter(([u]) => u !== (settings.unit || 'ft')).map(([u, label]) => ({ label, fn: () => { settings.unit = u; rulerTitle(); syncSheetForm(); scheduleBoardSave(); } })));
  return items;
}
function mapMenu(e) {
  const pub = settings.publicScene === cur.id;
  return [
    { label: '⟦roundPushpin⟧ Ping qui', fn: () => startPing(e.clientX, e.clientY, { pieno: true }) },
    ...(typeof isMaster !== 'function' || isMaster() ? [
      { label: '⟦peopleHoldingHands⟧ Piazza il party', fn: () => piazzaParty((e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s) },
      { label: '⟦pushpin⟧ Piazza la puntina', fn: () => piazzaPuntina((e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s) },
      ...(window.OraScena ? [OraScena.adesso() === 'notte' ? { label: '⟦sun⟧ Fai giorno', fn: () => OraScena.metti('giorno') } : { label: '⟦newMoon⟧ Fai notte', fn: () => OraScena.metti('notte') }] : [])
    ] : []),
    { label: 'Centra tutta la mappa', fn: () => fitView(true) },
    '-',
    { label: grid.show ? 'Nascondi la griglia' : 'Mostra la griglia', fn: () => { grid.show = !grid.show; paintGrid(); syncSceneGrid(); scheduleBoardSave(); } },
    { label: grid.snap ? 'Disattiva l\'aggancio alla griglia' : 'Attiva l\'aggancio alla griglia', fn: () => { grid.snap = !grid.snap; syncSceneGrid(); scheduleBoardSave(); } },
    { label: layer === 'map' ? 'Passa ai segnalini' : 'Modifica la mappa (rettangolo e sfondo)', fn: () => setLayer(layer === 'map' ? 'tokens' : 'map') },
    '-',
    { label: 'Seleziona tutto in questo livello', fn: () => setSelection([...world.querySelectorAll('.photo')].filter(p => (p.dataset.layer || 'tokens') === layer)) },
    { label: 'Incolla qui', off: !clip.length, fn: () => pasteClip({ x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s }) },
    { label: pub ? 'I giocatori non vedano più questa scena' : '⟦pushpin⟧ Mostra questa scena ai giocatori', fn: () => setPublicScene(pub ? null : cur.id) },
    { label: '＋ Nuova scena…', fn: () => $('sceneNew').click() }
  ];
}
function assetMenu(a) {
  if (!a) return null;
  const folders = [{ name: '' }, ...data.folders].filter(f => f.name !== a.folder);
  return [
    // un video può essere solo lo sfondo della scena
    { label: 'Aggiungi alla mappa', off: SFONDO_ANIM.eVideoNome(a.name), fn: () => addPhotoToMap(a.url, null, a.id) },
    { label: '⟦framedPicture⟧ Usa come sfondo della scena', fn: () => setBackground(a.url, a.id, { anim: a.anim, nome: a.name }) },
    { label: 'Sposta in', items: folders.map(f => ({ label: f.name || 'Principale', fn: () => act(() => store.move(a, f.name)) })) },
    '-', { label: 'Elimina', danger: true, fn: () => confirm(tr('Eliminare «{name}» dalle immagini?', { name: a.name })) && act(() => store.remove(a)) }
  ];
}
function folderMenu(name) {
  const f = data.folders.find(x => x.name === name);
  const items = [{ label: 'Apri', fn: () => { current = name; render(); } }];
  if (name) items.push('-', { label: f && f.count ? 'Elimina (non è vuota)' : 'Elimina la cartella', danger: true, off: !!(f && f.count), fn: () => act(() => store.removeFolder(name)) });
  return items;
}
function sceneRowMenu(row) {
  if (row.dataset.cartella) {                      // una cartella: gli stessi pulsanti della riga
    const btn = t => row.querySelector(`button[title="${t}"]`);
    return [
      { label: 'Rinomina la cartella', fn: () => btn('Rinomina').click() },
      ...(btn('Nuova cartella dentro') ? [{ label: 'Nuova cartella dentro', fn: () => btn('Nuova cartella dentro').click() }] : []),
      '-', { label: 'Elimina la cartella (le scene restano)', danger: true, fn: () => btn('Elimina la cartella').click() }
    ];
  }
  const sc = scenes.find(s => s.id === row.dataset.id); if (!sc) return null;
  const on = settings.publicScene === sc.id, byTitle = t => row.querySelector(`button[title="${t}"]`);
  return [
    { label: 'Vai a questa scena', fn: () => switchScene(sc.id) },
    { label: 'Rinomina', fn: () => byTitle('Rinomina') && byTitle('Rinomina').click() },
    { label: on ? 'I giocatori non vedano più questa scena' : '⟦pushpin⟧ Mostra ai giocatori', fn: () => setPublicScene(on ? null : sc.id) },
    ...(typeof scegliCartella === 'function' && cartelleAttive() ? [{ label: '⟦fileFolder⟧ Sposta in una cartella…', fn: () => scegliCartella(sc) }] : []),
    ...(scenes.length > 1 ? ['-', { label: 'Elimina', danger: true, fn: () => byTitle('Elimina') && byTitle('Elimina').click() }] : [])
  ];
}
const sideMenu = () => [
  ...[['chat', '⟦speechBalloon⟧ Chat'], ['assets', '⟦artistPalette⟧ Immagini'], ['sheets', '⟦scroll⟧ Schede'], ['settings', '⟦gear⟧ Impostazioni']].map(([k, l]) => ({ label: 'Vai a ' + l, fn: () => document.querySelector(`.tab[data-tab="${k}"]`).click() })),
  '-', { label: 'Larghezza standard del menu', fn: () => setSideW(SIDE_DEFAULT, true) }, { label: 'Chiudi il menu laterale', fn: () => sideToggle.click() }
];
function contextItems(t, e) {
  let el;
  if ((el = t.closest('.tool'))) return toolMenu(el);
  if ((el = t.closest('.sheetWin'))) return t.closest('.stitle') ? sheetWinMenu(el) : [{ label: 'Riduci a barra', fn: () => el.classList.add('min') }, { label: 'Chiudi la scheda', fn: () => closeWin(el) }];
  if ((el = t.closest('.sheetFolder'))) return menuCartellaScheda(el.dataset.cartella);
  if ((el = t.closest('.sheetItem'))) return sheetItemMenu(el.dataset.id);
  if ((el = t.closest('.photo'))) { if (!selection.includes(el)) select(el); return tokenMenu(el); }
  if ((el = t.closest('.msg'))) return msgMenu(el);
  if ((el = t.closest('.asset'))) return assetMenu(el._asset);
  if ((el = t.closest('.chip'))) return folderMenu(el.dataset.folder);
  if ((el = t.closest('.sceneRow'))) return sceneRowMenu(el);
  if (t.closest('#tab-chat')) return chatPaneMenu();
  if (t.closest('#side')) return sideMenu();
  if (t.closest('#sceneBtn, #dock, #sceneMenu')) return [{ label: '＋ Nuova scena…', fn: () => $('sceneNew').click() }, { label: 'Centra tutta la mappa', fn: () => fitView(true) }];
  if (t.closest('#viewport')) return mapMenu(e);
  return null;
}
// Il menu compare solo con un clic del tasto destro: se si tiene premuto per trascinare la vista, niente menu.
const NATIVE = 'input:not([type=checkbox]):not([type=range]), textarea, select, dialog';     // lì resta il menu normale (copia/incolla)
let rc = null;
addEventListener('pointerdown', e => { if (e.button === 2) rc = { x: e.clientX, y: e.clientY, t: e.target, at: performance.now(), moved: false }; }, true);
addEventListener('pointermove', e => { if (rc && Math.hypot(e.clientX - rc.x, e.clientY - rc.y) > 5) rc.moved = true; }, true);
addEventListener('pointerup', e => {
  if (e.button !== 2 || !rc) return;
  const r = rc; rc = null;
  if (r.moved || performance.now() - r.at > 450 || r.t.closest(NATIVE)) return;
  if (rulerOn && r.t.closest('#viewport')) return;          // a righello acceso il tasto destro fissa il segmento
  const items = contextItems(r.t, { clientX: r.x, clientY: r.y });
  if (items && items.length) showMenu(r.x, r.y, items); else closeCtx();
}, true);
addEventListener('contextmenu', e => { if (!e.target.closest(NATIVE)) e.preventDefault(); });

// ======================= Copia e incolla (Ctrl/Cmd+C, X, V e dal menu) =======================
let clip = [];
const recOf = p => ({ shape: p._shape && { ...p._shape }, url: p.querySelector('img') && rifImmagine(p.querySelector('img').getAttribute('src'), p.dataset.gid),
  l: num(p, 'left'), t: num(p, 'top'), w: num(p, 'width'), h: num(p, 'height'), data: { ...p.dataset } });
function copySel() { clip = selection.map(recOf); }
function pasteClip(at) {                                          // conserva misure, livello, collegamento alla scheda, forma...
  if (!clip.length) return;
  const minL = Math.min(...clip.map(r => r.l)), minT = Math.min(...clip.map(r => r.t));
  const off = grid.snap ? grid.size : 20 / view.s;
  const ox = at ? at.x - minL : off, oy = at ? at.y - minT : off;
  const made = clip.map(r => {
    const lay = layer === 'map' ? (r.data.layer || 'tokens') : curLay();
    const el = r.shape ? createShape({ ...r.shape }, r.w, r.h, r.l + ox, r.t + oy, lay, true)
      : createPhoto(r.url, r.w, r.h, r.l + ox, r.t + oy, r.data.aid, true, lay);
    for (const k of Object.keys(r.data)) if (k !== 'aid' && k !== 'layer' && !(k === 'pid' && world.querySelector(`.photo[data-pid="${CSS.escape(r.data.pid)}"]`))) el.dataset[k] = r.data[k];   // incollato due volte: id nuovo
    applyLook(el);
    return el;
  });
  setSelection(made); scheduleBoardSave();
}
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if ((k === 'c' || k === 'x') && selection.length) {
    copySel();
    if (k === 'x') { for (const p of selection) p.remove(); setSelection([]); scheduleBoardSave(); }
    e.preventDefault();
  } else if (k === 'v' && clip.length) { pasteClip(lastPtr); e.preventDefault(); }
});

// ======================= Pulsanti in basso contraibili =======================
const dockEl = $('dock');
const dockZone = mk('div', '', '<button type="button" id="dockHandle" aria-label="Mostra o nascondi i pulsanti in basso" title="Pulsanti in basso"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>');
dockZone.id = 'dockZone';
document.body.appendChild(dockZone);
function setDock(open) {
  dockEl.classList.toggle('collapsed', !open); dockZone.classList.toggle('collapsed', !open);
  settings.dockOpen = open;
  if (!open && typeof closeSceneMenu === 'function') closeSceneMenu();
}
$('dockHandle').addEventListener('click', () => { setDock(dockEl.classList.contains('collapsed')); scheduleBoardSave(); });
// L'altezza vera della barra in basso: sul telefono in verticale va a capo (due o tre righe) e la
// linguetta e il menu degli strumenti devono stare sopra, non in mezzo ai pulsanti (mobile.css).
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--dock-h', dockEl.offsetHeight + 'px');
    document.documentElement.style.setProperty('--dock-w', dockEl.offsetWidth + 'px');   // per tenerla centrata (style.css)
  }).observe(dockEl);
}

// ======================= Livello nascosto e altre impostazioni =======================
function applyHidden() {
  document.documentElement.style.setProperty('--hidden-op', settings.hiddenLayer.opacity / 100);
  viewport.classList.toggle('hide-hidden', !settings.hiddenLayer.show);
}
function syncExtraForm() {
  $('rulerCenter').checked = !!settings.rulerCenter;
  $('diag5').checked = !!settings.diag5;
  try { $('chatSchedaMuta').checked = localStorage.getItem('libre-chat-scheda-muta') === '1'; } catch {}
  $('misuraTrascina').checked = settings.misuraTrascina !== false;
  $('hlShow').checked = settings.hiddenLayer.show; $('hlOp').value = settings.hiddenLayer.opacity; $('hlOpOut').textContent = settings.hiddenLayer.opacity;
  $('chTabRolls').checked = settings.chatTabs.rolls; $('chTabRules').checked = settings.chatTabs.rules;
}
$('rulerCenter').addEventListener('input', e => { settings.rulerCenter = e.target.checked; scheduleBoardSave(); });
$('misuraTrascina').addEventListener('input', e => { settings.misuraTrascina = e.target.checked; scheduleBoardSave(); });
$('chatSchedaMuta').addEventListener('input', e => { try { localStorage.setItem('libre-chat-scheda-muta', e.target.checked ? '1' : '0'); } catch {} });   // solo di questo dispositivo
$('diag5').addEventListener('input', e => { settings.diag5 = e.target.checked; if (ruler) drawRuler(); scheduleBoardSave(); });
$('hlShow').addEventListener('input', e => { settings.hiddenLayer.show = e.target.checked; applyHidden(); scheduleBoardSave(); });
$('hlOp').addEventListener('input', e => { settings.hiddenLayer.opacity = +e.target.value; applyHidden(); syncExtraForm(); scheduleBoardSave(); });
$('chTabRolls').addEventListener('input', e => { settings.chatTabs.rolls = e.target.checked; renderChatTabs(); renderChat(); scheduleBoardSave(); });
$('chTabRules').addEventListener('input', e => { settings.chatTabs.rules = e.target.checked; renderChatTabs(); renderChat(); scheduleBoardSave(); });

// ======================= Chat: schede (tiri / regole) e finestre separate =======================
let chatTab = 'main';
const unread = new Set();
const CH_NAMES = { main: 'Generale', rolls: '⟦gameDie⟧ Tiri', rules: '⟦openBook⟧ Regole' };
function chatChannel(m) {                                         // in quale scheda finisce un messaggio
  if (m.kind === 'roll' && settings.chatTabs.rolls) return 'rolls';
  if (m.kind === 'rule' && settings.chatTabs.rules) return 'rules';
  return 'main';
}
const chatVisible = m => chatChannel(m) === chatTab;
function chatUnread(m) { unread.add(chatChannel(m)); renderChatTabs(); }
function renderChatTabs() {
  const bar = $('chatTabs'), ids = ['main', ...(settings.chatTabs.rolls ? ['rolls'] : []), ...(settings.chatTabs.rules ? ['rules'] : [])];
  if (!ids.includes(chatTab)) chatTab = 'main';
  bar.hidden = ids.length < 2;
  bar.replaceChildren(...ids.map(id => {
    const b = mk('button', (id === chatTab ? 'active ' : '') + (unread.has(id) ? 'dot' : ''));
    b.type = 'button'; IC.rich(b, CH_NAMES[id]);
    b.addEventListener('click', () => { chatTab = id; unread.delete(id); renderChatTabs(); renderChat.cambio = true; renderChat(); });
    return b;
  }));
}
function renderChat() {
  const giu = chatInFondo(), su = chatLog.scrollTop;
  chatLog.replaceChildren(...chat.filter(chatVisible).map(msgEl));
  sistemaChat(chatLog);
  if (giu || renderChat.cambio) chatGiu(); else { chatLog.scrollTop = su; chatPulsanteGiu(); }      // ridisegnata: resta dove stavi leggendo
  renderChat.cambio = false;
}

let channels = [], chanTimer = 0;
const chatWins = new Map();
const saveChans = () => { clearTimeout(chanTimer); chanTimer = setTimeout(() => persist.save('chats', channels), 400); };
async function loadChannels() { const s = await persist.load('chats'); channels = Array.isArray(s) ? s : []; }
function newChannel() {
  const n = prompt('Nome della nuova chat', 'Chat ' + (channels.length + 1));
  if (!n || !n.trim()) return;
  const c = { id: uid(), name: n.trim().slice(0, 40), msgs: [] };
  channels.push(c); saveChans();
  addChat({ kind: 'link', text: c.name, target: c.id });          // il link in chat apre la finestra
  openChatWin(c.id);
}
function openChatWin(id) {
  const c = channels.find(x => x.id === id);
  if (!c) return;
  const old = chatWins.get(id);
  if (old) { if (old._state !== 'open') setWinState(old, 'open'); bringWin(old); return; }
  const w = makeFrame('chat:' + id, 'chatWin');
  w._ic.style.display = 'none'; IC.rich(w._name, '⟦speechBalloon⟧ ' + c.name);
  w._chat = c; w._onClose = () => chatWins.delete(id); chatWins.set(id, w);
  Object.assign(w.style, { width: '340px', height: '380px' });
  w._body.innerHTML = '<div class="clog"></div><textarea rows="1" placeholder="Scrivi…" title="Invio manda il messaggio, Maiusc+Invio va a capo"></textarea>';
  const log = w._body.querySelector('.clog'), ta = w._body.querySelector('textarea');
  w._redraw = () => { log.replaceChildren(...c.msgs.map(msgEl)); sistemaChat(log); log.scrollTop = log.scrollHeight; };
  w._redraw();
  ta.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    const text = ta.value.trim();
    if (!text) return;
    c.msgs.push(chiScrive({ id: uid(), kind: 'text', text, come: chatCome() || undefined }, true)); ta.value = ''; w._redraw(); saveChans();
  });
}
function msgMenu(el) {
  if (el.classList.contains('cancellato')) return [{ label: 'Mostra di nuovo il messaggio', fn: () => chatNascondi(el.dataset.id, false) }];
  const win = el.closest('.chatWin');
  const msg = (win ? win._chat.msgs : chat).find(x => x.id === el.dataset.id);
  const testo = el.querySelector('.mCorpo');
  const items = [{ label: 'Copia il testo', fn: () => copyText((testo || el).innerText) }];
  if (msg && !win) items.unshift(...chatMenuAutore(msg));
  if (win) items.push('-', { label: 'Elimina il messaggio', danger: true, fn: () => { win._chat.msgs = win._chat.msgs.filter(m => m.id !== el.dataset.id); win._redraw(); saveChans(); } });
  else {
    items.push('-', { label: 'Nuova finestra di chat…', fn: newChannel });
    const m = chat.find(x => x.id === el.dataset.id);
    // in partita: i propri messaggi, e tutti per chi conduce
    // chiunque può nascondere un messaggio solo per sé; chi può (autore o master) lo toglie per tutti
    if (m) items.push({ label: 'Elimina per me', danger: true, fn: () => chatNascondi(el.dataset.id, true) });
    if (m && (typeof chatPuoCancellare !== 'function' || chatPuoCancellare(m)))
      items.push({ label: (typeof NET !== 'undefined' && NET.on) ? 'Elimina per tutti' : 'Elimina il messaggio', danger: true, fn: () => deleteChat(el.dataset.id) });
  }
  return items;
}
const chatPaneMenu = () => [
  { label: 'Nuova finestra di chat…', fn: newChannel },
  { label: 'Apri una chat', items: channels.length ? channels.map(c => ({ label: c.name, fn: () => openChatWin(c.id) })) : [{ label: 'Nessuna chat creata', off: true }] },
  '-', { label: 'Svuota questa scheda della chat', danger: true, fn: () => {
    if (!confirm('Cancellare tutti i messaggi di questa scheda?')) return;
    chat = chat.filter(m => !chatVisible(m)); persist.save('chat', chat); renderChat();
  } }
];

// ======================= Guida dei comandi =======================
// Resta sempre apribile da Impostazioni › «Mostra la guida dei comandi». «Non mostrare più» è ancora accettato.
const GUIDA_VERSIONE = 1;
const guidaNascosta = () => { try { return +localStorage.getItem('vtt-help-nascosta') || 0; } catch { return 0; } };
// (la guida non si apre più da sola: i comandi stanno anche nel tutorial di chi gioca, vedi tappe.js)
$('helpOk').addEventListener('click', () => $('helpDialog').close());
if ($('helpMai')) $('helpMai').addEventListener('click', () => { try { localStorage.setItem('vtt-help-nascosta', String(GUIDA_VERSIONE)); } catch {} $('helpDialog').close(); });
$('helpOpen').addEventListener('click', () => $('helpDialog').showModal());

// ======================= Dopo il caricamento dello stato =======================
function afterBoardLoad() {                                      // chiamata da script.js
  if (settings.sheetClose !== 'dot') settings.sheetClose = 'x';  // il pallino e la X non stanno più insieme
  if (!PEN_TOOLS.some(t => t[0] === settings.pen.tool)) settings.pen.tool = 'pen';
  applySheetStyle(); syncSheetForm(); syncExtraForm(); syncPen(); rulerTitle(); applyHidden(); refreshPen();
  for (const t of TOOLS) { const st = settings.tools[t.id]; if (st && st.docked === false && t.docked) floatTool(t, st.x, st.y); }
  // sul telefono il menu degli strumenti parte chiuso (la mappa ha tutto lo schermo): la scelta
  // salvata nella campagna resta quella del computer
  if (aScomparsa()) drawer.classList.add('closed');
  else setDrawer(settings.drawerOpen !== false);
  setDock(settings.dockOpen !== false);
  renderSceneUI(); renderChatTabs(); renderChat();
  loadSheets().then(() => { updateTokenBars(); if (typeof parkRestore === 'function') parkRestore(); });
  if (typeof musicRestore === 'function') musicRestore();
  loadChannels();
}
