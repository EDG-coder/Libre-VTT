// ---------- Strumenti come finestre mobili (con il mouse e con le dita, anche su telefono e tablet) ----------
// Quando uno strumento del menu si apre (classe «open» sul suo pulsante) il pannello non si allarga
// dentro il pulsante: compare accanto, come una finestra. Il pulsante resta dov'è (si sposta solo se
// lo trascina l'utente). La finestra si sposta tenendo la sua barra, si ridimensiona dalla maniglia ◢,
// si chiude con la X o riclicchando l'icona; posto e misura si ricordano per ogni strumento.
// Il doppio clic sulla barra la riduce alla sola barra (lo strumento resta aperto, con i suoi dati); un altro la riapre.
//
// Il pannello (.tbody, o #diceBody per i dadi) resta dov'è nel documento, quindi le regole di stile e i
// gestori di ogni strumento continuano a funzionare. Per farlo uscire dal pulsante, che è dentro il menu
// (con sfocatura e trasformazioni), si usa il livello superiore dei popover: lì il posto è sempre quello
// dello schermo. Senza popover (browser vecchi) tutto resta come prima.
(() => {
  const R = document.documentElement;
  const PREF = 'libre-finestre';
  const MIN_W = 200, MIN_H = 110, MARGINE = 6;
  const ok = typeof HTMLElement.prototype.showPopover === 'function';
  // lo strumento -> la sezione del pannello Impostazioni dove si cambiano le sue opzioni
  const SEZIONE_IMP = { luce: 'fog', turni: 'sceneMov', music: 'sceneMusic', sound: 'soundVol', ruler: 'tools', token: 'caselle', folder: 'sheets' };
  const aperte = new Map();                        // strumento -> { corpo, barra, maniglia }

  const leggi = () => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch { return {}; } };
  const salva = (id, g) => {
    try { const v = leggi(); v[id] = g; localStorage.setItem(PREF, JSON.stringify(v)); } catch {}
  };
  const permesso = () => ok && !document.getElementById('tutGuida');
  // la parte di schermo dove una finestra può stare: dentro i margini, e su telefono fuori da tacca, isola
  // dinamica, angoli arrotondati e barra della home (--sa-*, misurati da mobile.js)
  const sa = k => parseFloat(getComputedStyle(R).getPropertyValue('--sa-' + k)) || 0;
  // su telefono le finestre stanno sotto la barra di scena e livelli (in alto) e sopra la linguetta degli
  // strumenti (in basso): prima la maniglia di ridimensionamento cadeva sulla barra e non si poteva afferrare
  const limite = (sel, lato) => {
    if (!R.classList.contains('ui-tel') && !R.classList.contains('ui-cassetto')) return null;
    const d = document.querySelector(sel);
    if (!d || getComputedStyle(d).visibility === 'hidden' || getComputedStyle(d).display === 'none') return null;
    const r = d.getBoundingClientRect();
    return r.height > 0 ? r[lato] : null;
  };
  const bordi = () => {
    // la linguetta chiusa è alta quanto in mobile.css (anche mentre il cassetto è ancora aperto)
    // (col telefono in orizzontale la barra è in basso: le finestre le stanno sopra)
    const cassetto = R.classList.contains('ui-cassetto');
    const sopra = cassetto ? limite('#dock', 'bottom') : null;
    const barra = cassetto ? null : limite('#dock', 'top');
    const sotto = cassetto ? innerHeight - Math.max(40, sa('bottom') + 12) : barra !== null && barra > innerHeight * 0.4 ? barra : null;
    return { L: MARGINE + sa('left'), T: Math.max(MARGINE + sa('top'), sopra === null ? 0 : sopra + MARGINE),
      R: innerWidth - MARGINE - sa('right'), B: Math.min(innerHeight - MARGINE - sa('bottom'), sotto === null ? Infinity : sotto - MARGINE) };
  };
  const attivo = () => permesso();

  const corpoDi = t => t.el.querySelector('.tbody') || t.el.querySelector('#diceBody');
  const dentro = (v, a, b) => Math.max(a, Math.min(b, v));

  function geometria(t, corpo) {
    const salvata = leggi()[t.id], z = bordi();
    const maxW = z.R - z.L, maxH = z.B - z.T;
    let w, h, x, y;
    if (salvata && isFinite(salvata.w) && isFinite(salvata.h) && !salvata.auto) { w = salvata.w; h = salvata.h; }
    else {
      const tw = parseFloat(getComputedStyle(t.el).getPropertyValue('--tw')) || (t.id === 'dice' ? 296 : 240);
      w = tw + 4;
      h = corpo.scrollHeight + 4;                 // il pannello ha già 58 px di margine sopra: bastano per la barra e il respiro
    }
    w = dentro(w, MIN_W, maxW); h = dentro(h, MIN_H, maxH);
    if (salvata && isFinite(salvata.x) && isFinite(salvata.y)) { x = salvata.x; y = salvata.y; }
    else if (R.classList.contains('ui-cassetto')) { x = (z.L + z.R - w) / 2; y = z.B - h; }   // col cassetto: in basso, al centro
    else if (R.classList.contains('ui-coricato')) { x = z.L + (document.getElementById('toolDrawer')?.offsetWidth || 190) - 2; y = (z.T + z.B - h) / 2; }   // oltre il semicerchio, che così si riapre senza coprirsi
    else {                                           // accanto al pulsante: a destra, o a sinistra se non c'è posto
      const r = t.grip.getBoundingClientRect();   // l'icona, non il pulsante (che per un attimo può ancora essere largo)
      x = r.right + 12;
      if (x + w > z.R) x = r.left - 12 - w;
      y = r.top;
    }
    x = dentro(x, z.L, Math.max(z.L, z.R - w));
    y = dentro(y, z.T, Math.max(z.T, z.B - h));
    // finché non la si ridimensiona dalla maniglia, l'altezza segue il contenuto (auto): un testo che arriva dopo
    // (la musica che non trova YouTube, un tiro nei dadi) non resta tagliato in fondo
    const auto = !(salvata && isFinite(salvata.h) && !salvata.auto);
    return { x, y, w, h, auto };
  }
  function metti(corpo, g) {
    corpo.style.setProperty('--fx', g.x + 'px'); corpo.style.setProperty('--fy', g.y + 'px');
    corpo.style.setProperty('--fw', g.w + 'px'); corpo.style.setProperty('--fh', g.h + 'px');
    corpo.classList.toggle('finAuto', !!g.auto);
    const b = bordi().B;                             // il fondo dove la finestra può arrivare (sopra la barra dei livelli su telefono)
    if (isFinite(b)) corpo.style.setProperty('--fb', b + 'px'); else corpo.style.removeProperty('--fb');
  }
  const leggiG = corpo => ({ x: parseFloat(corpo.style.getPropertyValue('--fx')), y: parseFloat(corpo.style.getPropertyValue('--fy')),
    w: parseFloat(corpo.style.getPropertyValue('--fw')),
    // da ridotta a barra l'altezza sullo schermo non è quella della finestra: vale quella che aveva
    h: corpo.classList.contains('finAuto') && !corpo.classList.contains('finMin') ? Math.round(corpo.getBoundingClientRect().height) : parseFloat(corpo.style.getPropertyValue('--fh')),
    auto: corpo.classList.contains('finAuto') });

  // ridotta a barra: resta aperta con tutto il suo contenuto, ma occupa solo la barra
  function riduci(corpo, si) {
    if (si === corpo.classList.contains('finMin')) return;
    if (si) { corpo._scorri = corpo.scrollTop; corpo.classList.add('finMin'); return; }
    corpo.classList.remove('finMin');
    const z = bordi(), g = leggiG(corpo);             // riaperta: torna tutta dentro lo schermo
    g.x = dentro(g.x, z.L, Math.max(z.L, z.R - g.w));
    if (!g.auto) g.y = dentro(g.y, z.T, Math.max(z.T, z.B - g.h));
    metti(corpo, g);
    alza(corpo);
    corpo.scrollTop = corpo._scorri || 0;
  }

  // altezza automatica: se il contenuto cresce (un avviso, un tiro) e la finestra uscirebbe in fondo, sale
  function alza(corpo) {
    if (!corpo.classList.contains('finAuto') || corpo.classList.contains('finMin') || !corpo.matches(':popover-open') || corpo.classList.contains('finMuove')) return;
    const z = bordi(), g = leggiG(corpo), serve = Math.min(corpo.scrollHeight, z.B - z.T);
    if (g.y + serve > z.B) metti(corpo, { ...g, y: Math.max(z.T, z.B - serve) });
  }
  function portaInCima(corpo) {                      // l'ultima finestra mostrata sta sopra le altre
    try { corpo.hidePopover(); corpo.showPopover(); ultima = corpo; } catch {}   // ricordarla: sopra(w) la scambia con una scheda
    pulsantiSopra(corpo);
  }

  function aggancia(t, corpo) {
    const barra = document.createElement('div');
    barra.className = 'finBar';
    const titolo = document.createElement('span'); titolo.className = 'finTit'; titolo.textContent = t.name || '';
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'finX'; x.textContent = '✕'; x.setAttribute('aria-label', 'Chiudi'); x.title = 'Chiudi';
    const sez = SEZIONE_IMP[t.id];
    if (sez) {                                       // la rotellina porta alle impostazioni di questo strumento
      const imp = document.createElement('button');
      imp.type = 'button'; imp.className = 'finX finImp'; IC.rich(imp, '⟦gear⟧'); imp.setAttribute('aria-label', 'Impostazioni di questo strumento'); imp.title = 'Impostazioni di questo strumento';
      imp.addEventListener('click', e => { e.stopPropagation(); if (window.apriImpostazioni) window.apriImpostazioni(sez); });
      barra.append(titolo, imp, x);
    } else barra.append(titolo, x);
    const maniglia = document.createElement('div');
    maniglia.className = 'finMan'; maniglia.setAttribute('aria-hidden', 'true'); maniglia.title = 'Trascina per ridimensionare'; maniglia.textContent = '◢';
    corpo.prepend(barra); corpo.append(maniglia);

    // la ✕ chiude sempre: se lo strumento risultasse già chiuso ma la finestra è rimasta, la si toglie lo stesso
    x.addEventListener('click', e => { e.stopPropagation(); if (t.el.classList.contains('open')) t.grip.click(); else chiudiTecnico(t); });

    // sposta: si tiene la barra
    let mossa = null;
    barra.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      const g = leggiG(corpo);
      mossa = { id: e.pointerId, sx: e.clientX, sy: e.clientY, g };
      barra.setPointerCapture(e.pointerId); corpo.classList.add('finMuove');
      portaInCima(corpo);
    });
    barra.addEventListener('pointermove', e => {
      if (!mossa || e.pointerId !== mossa.id) return;
      const g = { ...mossa.g }, z = bordi();
      g.x = dentro(mossa.g.x + e.clientX - mossa.sx, z.L - corpo.offsetWidth + 80, z.R - 80);
      g.y = dentro(mossa.g.y + e.clientY - mossa.sy, z.T - MARGINE, z.B - 34);   // la barra mai sotto la tacca
      metti(corpo, g);
    });
    const fineMossa = e => {
      if (!mossa || e.pointerId !== mossa.id) return;
      mossa = null; corpo.classList.remove('finMuove');
      salva(t.id, leggiG(corpo));
    };
    barra.addEventListener('pointerup', fineMossa); barra.addEventListener('pointercancel', fineMossa);
    barra.addEventListener('dblclick', e => {        // doppio clic sulla barra: riduci / ripristina (non sui pulsanti)
      e.stopPropagation();
      if (!e.target.closest('button')) riduci(corpo, !corpo.classList.contains('finMin'));
    });

    // ridimensiona: la maniglia in basso a destra
    let largo = null;
    maniglia.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      largo = { id: e.pointerId, sx: e.clientX, sy: e.clientY, g: leggiG(corpo) };
      maniglia.setPointerCapture(e.pointerId); corpo.classList.add('finMuove');
    });
    maniglia.addEventListener('pointermove', e => {
      if (!largo || e.pointerId !== largo.id) return;
      const g = { ...largo.g, auto: false }, z = bordi();   // ridimensionata a mano: da qui in poi l'altezza è quella scelta
      g.w = dentro(largo.g.w + e.clientX - largo.sx, Math.min(MIN_W, z.R - g.x), z.R - g.x);
      g.h = dentro(largo.g.h + e.clientY - largo.sy, Math.min(MIN_H, z.B - g.y), z.B - g.y);
      metti(corpo, g);
    });
    const fineLargo = e => {
      if (!largo || e.pointerId !== largo.id) return;
      largo = null; corpo.classList.remove('finMuove');
      salva(t.id, leggiG(corpo));
    };
    maniglia.addEventListener('pointerup', fineLargo); maniglia.addEventListener('pointercancel', fineLargo);

    // un clic dentro la finestra la porta sopra le altre
    // (premendo la ✕ no: rimostrare la finestra tra la pressione e il rilascio poteva far perdere il clic)
    corpo.addEventListener('pointerdown', e => { if (corpo !== ultima && !(e.target.closest && e.target.closest('.finX'))) portaInCima(corpo); }, true);
    return { corpo, barra, maniglia };
  }
  let ultima = null;

  // Le finestre delle schede (e le altre finestre del tavolo) stanno sotto, nella pagina normale: una finestra
  // di strumento aperta, che sta nel livello superiore, le coprirebbe sempre e non si potrebbe più
  // toccarle. Finché c'è una finestra di strumento aperta, anche la finestra su cui si clicca passa nel livello
  // superiore, in cima. Chiuse tutte le finestre di strumento, tornano com'erano (menù e avvisi restano sopra).
  function sopra(w) {
    if (!w || !aperte.size || !permesso() || !w.isConnected) return;
    if (w.matches(':popover-open')) { if (w === ultima) return; }
    else w.setAttribute('popover', 'manual');
    try { if (w.matches(':popover-open')) w.hidePopover(); w.showPopover(); ultima = w; } catch {}
  }
  // Il menu del clic destro e le tendine (incantesimo, capacità) stanno nella pagina normale: con una finestra di
  // strumento aperta (la cartella delle schede, per esempio) le finestre delle schede salgono nel livello superiore e
  // li coprirebbero. Finché sono visibili, anche loro passano nel livello superiore, dopo le finestre: restano sopra.
  const MENU_SOPRA = '#ctx, #spellPop, .capPop';
  function menuSopra(el) {
    if (el.hidden) {
      if (el.hasAttribute('popover')) { try { el.hidePopover(); } catch {} el.removeAttribute('popover'); }
      return;
    }
    if (!aperte.size || !permesso()) return;
    el.setAttribute('popover', 'manual');
    try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch {}
  }
  new MutationObserver(ms => { for (const m of ms) if (m.target.matches && m.target.matches(MENU_SOPRA)) menuSopra(m.target); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['hidden'], subtree: true });

  function riportaGiu() {
    for (const w of document.querySelectorAll('.sheetWin[popover]')) { try { w.hidePopover(); } catch {} w.removeAttribute('popover'); }
    for (const m of document.querySelectorAll(MENU_SOPRA)) if (m.hasAttribute('popover')) { try { m.hidePopover(); } catch {} m.removeAttribute('popover'); }
  }

  function apri(t) {
    if (aperte.has(t) || !permesso()) return;
    const corpo = corpoDi(t);
    if (!corpo) return;
    t.el.classList.add('finAperta');                 // prima di misurare: il pulsante non si allarga né si sposta (finestre.css)
    R.classList.add('finestre');
    const g = geometria(t, corpo);
    metti(corpo, g);
    const f = corpo.querySelector(':scope > .finBar') ? { corpo } : aggancia(t, corpo);
    aperte.set(t, f);
    corpo.classList.add('finW'); R.classList.add('finestre');
    corpo.dataset.finId = t.id;
    corpo.setAttribute('popover', 'manual');
    try { corpo.showPopover(); } catch { chiudiTecnico(t); return; }
    ultima = corpo;
    if (!t.docked) ordina(t);
    pulsantiSopra(corpo);
    // altezza automatica: misurata ora, dentro la finestra vera (prima, dentro il pulsante, il testo andava a capo
    // in un altro modo), e la finestra si alza se non ci starebbe sotto
    if (g.auto) { alza(corpo); if (!corpo._alza) { corpo._alza = new MutationObserver(() => requestAnimationFrame(() => alza(corpo))); corpo._alza.observe(corpo, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] }); } }
    // se il contenuto cambia misura la finestra resta com'è: si scorre
  }
  function chiudiTecnico(t) {                        // toglie la finestra, lasciando lo strumento com'è
    const f = aperte.get(t);
    if (!f) return;
    aperte.delete(t);
    const c = f.corpo;
    try { c.hidePopover(); } catch {}
    c.removeAttribute('popover'); c.classList.remove('finW', 'finMuove', 'finAuto', 'finMin');
    t.el.classList.remove('finAperta');
    if (ultima === c) ultima = null;
    if (!aperte.size) { R.classList.remove('finestre'); riportaGiu(); }
  }

  // Spostare il pulsante nel documento (dal menu fuori, da fuori nel menu) fa chiudere la finestra aperta, che è un
  // popover dentro di lui: il pannello restava allora dentro il cerchietto da 52 px, tagliato e senza più barra.
  // riapri() la rimostra dopo ogni spostamento.
  function riapri(t) {
    const f = aperte.get(t);
    if (!f || !permesso()) return;
    if (!f.corpo.matches(':popover-open')) { try { f.corpo.showPopover(); ultima = f.corpo; } catch { chiudiTecnico(t); } }
  }
  // Un pulsante fuori dal menu sta nel livello superiore, sopra le finestre aperte (altrimenti, lasciato sotto la sua
  // finestra o quella di un altro strumento, non si potrebbe più riprendere). Il pannello è dentro il pulsante, quindi per
  // mettere il pulsante sopra bisogna prima rimostrare il pannello e poi il pulsante.
  function ordina(t) {
    if (!ok || !t || !t.el || t.docked || t.el.parentElement !== document.body) return;
    const el = t.el, f = aperte.get(t);
    try { if (el.matches(':popover-open')) el.hidePopover(); } catch {}
    el.removeAttribute('popover');                    // un popover chiuso è display:none: il pannello dentro non si vedrebbe
    if (f && permesso() && !f.corpo.matches(':popover-open')) { try { f.corpo.showPopover(); ultima = f.corpo; } catch { chiudiTecnico(t); } }
    el.setAttribute('popover', 'manual');
    try { el.showPopover(); } catch { el.removeAttribute('popover'); }
  }
  const fuori = new Set();                            // i pulsanti registrati (per riportare sopra quelli fuori dal menu)
  const sovrappone = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  function pulsantiSopra(corpo) {                     // dopo aver portato una finestra in cima: i pulsanti che copre tornano sopra
    const r = corpo.getBoundingClientRect();
    for (const t of fuori) if (!t.docked && t.el.parentElement === document.body && sovrappone(r, t.el.getBoundingClientRect())) ordina(t);
  }
  // trascinamento: su = il pulsante prende il livello superiore; giù = lasciato nel menu torna normale, fuori resta sopra
  function solleva(t, su) {
    if (!ok || !t || !t.el) return;
    if (su || !t.docked) { ordina(t); return; }
    const el = t.el;
    if (el.hasAttribute('popover')) { try { el.hidePopover(); } catch {} el.removeAttribute('popover'); }
    riapri(t);
  }

  const osservate = new WeakSet();
  function registra(t) {
    if (!ok || !t || !t.el || osservate.has(t.el)) return;
    osservate.add(t.el); fuori.add(t);
    const sync = () => {
      const open = t.el.classList.contains('open');
      if (open && !aperte.has(t)) apri(t);
      else if (!open && aperte.has(t)) chiudiTecnico(t);
    };
    new MutationObserver(sync).observe(t.el, { attributes: true, attributeFilter: ['class'] });
    sync();
  }

  // finestra del programma ridimensionata, telefono girato: le finestre restano dentro lo schermo (aspettando
  // un fotogramma, perché i margini della tacca, misurati da mobile.js, cambino anche loro)
  addEventListener('resize', () => requestAnimationFrame(() => {
    if (!permesso()) { for (const t of [...aperte.keys()]) chiudiTecnico(t); return; }
    const z = bordi();
    for (const [t, f] of aperte) {
      const g = leggiG(f.corpo);
      g.w = Math.min(g.w, z.R - z.L); g.h = Math.min(g.h, z.B - z.T);
      g.x = dentro(g.x, z.L, Math.max(z.L, z.R - g.w));
      g.y = dentro(g.y, z.T, Math.max(z.T, z.B - g.h));
      metti(f.corpo, g);
    }
  }));
  // Esc chiude la finestra su cui si sta lavorando
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const a = document.activeElement && document.activeElement.closest && document.activeElement.closest('.finW');
    if (!a) return;
    for (const [t, f] of aperte) if (f.corpo === a) { t.grip.click(); e.preventDefault(); break; }
  });

  window.LibreFinestre = { registra, riapri, solleva, attivo, sopra, aperte: () => [...aperte.keys()].map(t => t.id), ripristina: () => { try { localStorage.removeItem(PREF); } catch {} } };
})();
