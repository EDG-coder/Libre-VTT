// Effetti sui segnalini (pallini colorati, stati, X rossa) e le tre caselle che compaiono sopra il
// segnalino (dal clic destro del master: «✨ Effetti e caselle»). Li tocca solo chi conduce; i giocatori vedono pallini, stati e X.
//   dataset.fx      = "rosso,prono" pallini e stati (stati.js) accesi, nell'ordine in cui sono stati accesi
//   dataset.crossed = "1"           la X rossa
//   dataset.vals    = "12|3|"       le tre caselle (verde, rossa, blu); vuoto = niente
(function () {
  // ogni effetto ha anche una forma, così si distinguono pure senza i colori
  const EFFETTI = [
    ['rosso', 'Rosso', '#ff4d4d', 'cerchio'], ['giallo', 'Giallo', '#ffd23f', 'quadrato'],
    ['blu', 'Blu', '#3d7bff', 'rombo'], ['verde', 'Verde', '#2ee66b', 'triangolo'],
    ['magenta', 'Magenta', '#ff3df2', 'esagono'], ['ciano', 'Ciano', '#2fe0ff', 'stella']
  ];
  const STATI = window.STATI_SEGNALINO || [];
  const eStato = new Set(STATI.map(s => s[0]));
  const PER_NOME = new Map(EFFETTI.concat(STATI).map(e => [e[0], e]));
  const MAX_PALLINI = 4;                       // pallini e stati insieme; oltre: «+N»
  const CASELLE = [['g', 'Verde'], ['r', 'Rossa'], ['b', 'Blu']];
  const tr = window.tr || (s => s);
  const $ = id => document.getElementById(id);
  const conduco = () => typeof isMaster !== 'function' || isMaster();
  const eSegnalino = el => el && el.classList.contains('photo') && !el._shape && (el.dataset.layer || 'tokens') !== 'map';

  const leggiFx = el => (el.dataset.fx || '').split(',').filter(k => PER_NOME.has(k));
  const leggiVals = el => { const v = (el.dataset.vals || '').split('|'); return [0, 1, 2].map(i => v[i] === undefined || v[i] === '' ? null : +v[i]); };

  // ---------- il bordo del segnalino ----------
  // Pallini e X stanno sul bordo di quello che si vede (tondo, quadrato, sagoma ritagliata), non sull'angolo del riquadro.
  // Si legge la trasparenza dell'immagine lungo la diagonale verso l'alto a destra: 0 = centro, 1 = angolo del riquadro.
  const LATO = 96, TONDO = Math.SQRT1_2;
  const sagome = new Map();                    // immagine → trasparenze (o null se non si può leggere)
  function sagoma(img) {
    const url = img.currentSrc || img.src;
    if (sagome.has(url)) return sagome.get(url);
    let dati = null;
    try {
      const c = document.createElement('canvas'); c.width = c.height = LATO;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, LATO, LATO);
      dati = g.getImageData(0, 0, LATO, LATO).data;
    } catch {}
    if (sagome.size > 300) sagome.clear();
    sagome.set(url, dati);
    return dati;
  }
  function bordo(el) {
    const img = el.querySelector(':scope > img');
    if (!img || !img.complete || !img.naturalWidth) return el.dataset.round ? TONDO : null;
    const dati = sagoma(img);
    if (!dati) return TONDO;
    const a = (-45 - (+el.dataset.rot || 0)) * Math.PI / 180;   // l'immagine gira, i pallini no
    const dx = Math.cos(a) * Math.SQRT2, dy = Math.sin(a) * Math.SQRT2;
    const limite = el.dataset.round ? TONDO : 1;
    for (let k = limite; k > 0.3; k -= 1 / LATO) {
      const x = Math.floor((dx * k + 1) * LATO / 2), y = Math.floor((dy * k + 1) * LATO / 2);
      if (x >= 0 && y >= 0 && x < LATO && y < LATO && dati[(y * LATO + x) * 4 + 3] > 128) return k;
    }
    return TONDO;
  }
  // --lk: a mappa rimpicciolita le icone smettono di restare uguali sullo schermo e seguono il segnalino
  // (14 px di stato = al massimo il 18% del suo lato, cioè lato / 78)
  const misura = el => el.style.setProperty('--lk', (Math.min(el.offsetWidth, el.offsetHeight) / 78).toFixed(3));
  const misure = new ResizeObserver(l => l.forEach(e => misura(e.target)));
  function posaFx(el) {
    if (!eSegnalino(el)) return;               // anche senza effetti: --fx-bordo serve ad altre icone sul bordo
    misure.observe(el);                        // anche quando lo si ridimensiona
    const k = bordo(el);
    if (k == null) return;                     // immagine non ancora arrivata: ci pensa il suo «load»
    el.style.setProperty('--fx-bordo', (50 - 50 * k).toFixed(1) + '%');                    // dal lato del riquadro al bordo
    el.style.setProperty('--fx-x', Math.min(130, 100 * Math.SQRT2 * k).toFixed(1) + '%');  // lunghezza dei bracci della X
  }

  // ---------- sul segnalino ----------
  function disegnaFx(el) {
    let box = el.querySelector(':scope > .tfx'), x = el.querySelector(':scope > .tcross');
    const fx = leggiFx(el);
    if (fx.length) {
      if (!box) { box = document.createElement('div'); box.className = 'tfx'; el.appendChild(box); }
      const vis = fx.length > MAX_PALLINI ? fx.slice(0, MAX_PALLINI - 1) : fx;
      box.replaceChildren(...vis.map(k => {
        const [, nome, col, forma] = PER_NOME.get(k), d = document.createElement('span');
        if (eStato.has(k)) { d.className = 'tfxS'; d.dataset.stato = k; d.innerHTML = statoIcona(k); }
        else { d.className = 'tfxD ' + forma; d.style.setProperty('--c', col); }
        d.title = tr(nome);
        return d;
      }));
      if (vis.length < fx.length) {
        const piu = document.createElement('span');
        piu.className = 'tfxPiu'; piu.textContent = '+' + (fx.length - vis.length);
        piu.title = fx.slice(vis.length).map(k => tr(PER_NOME.get(k)[1])).join(', ');
        box.append(piu);
      }
      // metà dell'ultimo elemento: è quello che sta centrato sul bordo
      box.style.setProperty('--meta', box.lastElementChild.classList.contains('tfxS') ? '7px' : '4.5px');
      box.title = fx.map(k => tr(PER_NOME.get(k)[1])).join(', ');
    } else if (box) box.remove();
    if (el.dataset.crossed) { if (!x) { x = document.createElement('div'); x.className = 'tcross'; el.appendChild(x); } }
    else if (x) x.remove();
    posaFx(el);
  }
  // tutto quello che il segnalino ha addosso, col nome: lo mostra in grande la vista ingrandita (anteprima-segnalino.js)
  window.fxElenco = function (el) {
    const voci = leggiFx(el).map(k => {
      const [, nome, col, forma] = PER_NOME.get(k);
      return { nome, html: eStato.has(k) ? statoIcona(k) : `<i class="tfxD ${forma}" style="--c:${col}"></i>` };
    });
    if (el.dataset.crossed) voci.unshift({ nome: 'Fuori combattimento', html: '<b class="thX">✕</b>' });
    return voci.map(v => ({ nome: tr(v.nome), html: v.html }));
  };
  // dai dati salvati (o arrivati dal server) al segnalino
  window.fxDaDati = function (el, p) {
    if (p.fx) el.dataset.fx = p.fx; else delete el.dataset.fx;
    if (p.crossed) el.dataset.crossed = '1'; else delete el.dataset.crossed;
    if (p.vals) el.dataset.vals = p.vals; else delete el.dataset.vals;
    disegnaFx(el);
    if (hud.el === el) hudDisegna();
  };

  // ---------- le caselle sopra il segnalino ----------
  // «+5» «-3» «*2» «/2» cambiano il valore che c'era, un numero lo sostituisce; il resto non vale.
  // La divisione arrotonda per difetto, dividere per zero non fa niente, sotto lo zero non si va.
  window.calcolaCasella = function (prima, testo) {
    const s = String(testo).trim().replace(',', '.').replace(/[×x]/i, '*').replace('÷', '/').replace('−', '-');
    if (s === '') return { vuoto: true };
    const op = /^([+\-*/])\s*(\d+(?:\.\d+)?)$/.exec(s);
    if (op) {
      const n = +op[2], v = prima == null ? 0 : prima;
      let r;
      if (op[1] === '+') r = v + n;
      else if (op[1] === '-') r = v - n;
      else if (op[1] === '*') r = v * n;
      else { if (n === 0) return null; r = Math.floor(v / n); }
      return { valore: Math.max(0, Math.round(r)) };
    }
    if (/^\d+(?:\.\d+)?$/.test(s)) return { valore: Math.round(+s) };
    return null;
  };

  const hud = { el: null, box: null, raf: 0 };
  function creaHud() {
    const d = document.createElement('div');
    d.id = 'tokHud'; d.hidden = true;
    d.innerHTML = `<div class="thCaselle">${CASELLE.map(([k], i) => `<label class="thCas ${k}"><span class="thLab"></span>` +
      `<input type="text" inputmode="text" enterkeyhint="done" autocomplete="off" spellcheck="false" data-i="${i}"></label>`).join('')}</div>` +
      `<div class="thFx" role="group" aria-label="Effetti">${EFFETTI.map(([k, nome, col, forma]) =>
        `<button type="button" data-fx="${k}" title="${nome}" aria-label="${nome}" aria-pressed="false"><span class="tfxD ${forma}" style="--c:${col}"></span></button>`).join('')}` +
      `<button type="button" data-x="1" title="X rossa sul segnalino" aria-label="X rossa sul segnalino" aria-pressed="false"><span class="thX">✕</span></button>` +
      `<button type="button" data-cas="1" class="thCasBtn" aria-pressed="true"><span class="thTre"><i class="g"></i><i class="r"></i><i class="b"></i></span></button></div>` +
      `<div class="thStati" role="group" aria-label="Stati">${STATI.map(([k, nome]) =>
        `<button type="button" data-fx="${k}" aria-pressed="false">${statoIcona(k)}<span>${nome}</span></button>`).join('')}</div>`;
    document.body.appendChild(d);
    d.addEventListener('pointerdown', e => e.stopPropagation());
    d.addEventListener('mousedown', e => e.stopPropagation());
    d.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !hud.el) return;
      const el = hud.el;
      if (b.dataset.fx) {
        const fx = leggiFx(el), k = b.dataset.fx;
        const nuovi = fx.includes(k) ? fx.filter(x => x !== k) : fx.concat(k);
        if (nuovi.length) el.dataset.fx = nuovi.join(','); else delete el.dataset.fx;
      } else if (b.dataset.x) {
        if (el.dataset.crossed) delete el.dataset.crossed; else el.dataset.crossed = '1';
      } else if (b.dataset.cas) {                     // le tre caselle: si mostrano o no (preferenza di chi conduce, su questo dispositivo)
        casellePref(!casellePref());
        hudDisegna(); return;
      }
      disegnaFx(el); hudDisegna(); scheduleBoardSave();
    });
    for (const inp of d.querySelectorAll('input')) {
      inp.addEventListener('focus', () => inp.select());
      inp.addEventListener('keydown', e => {
        e.stopPropagation();                       // Canc, frecce e lettere non devono muovere o cancellare il segnalino
        if (e.key === 'Enter') { e.preventDefault(); applica(inp); inp.blur(); }
        else if (e.key === 'Escape') { e.preventDefault(); hudDisegna(true); inp.blur(); }
      });
      inp.addEventListener('blur', () => applica(inp));
    }
    return d;
  }
  function applica(inp) {
    const el = hud.el; if (!el) return;
    const i = +inp.dataset.i, vals = leggiVals(el), prima = vals[i];
    const shown = prima == null ? '' : String(prima);
    if (inp.value === shown) return;
    const r = calcolaCasella(prima, inp.value);
    if (!r) { inp.value = shown; inp.classList.add('no'); setTimeout(() => inp.classList.remove('no'), 600); return; }   // non valido: resta com'era
    vals[i] = r.vuoto ? null : r.valore;
    if (vals.every(v => v == null)) delete el.dataset.vals; else el.dataset.vals = vals.map(v => v == null ? '' : v).join('|');
    inp.value = vals[i] == null ? '' : String(vals[i]);
    scheduleBoardSave();
  }
  // le tre caselle verde, rossa e blu sopra il segnalino: chi conduce le può nascondere (resta la riga degli effetti)
  function casellePref(v) {
    try {
      if (v === undefined) return localStorage.getItem('libre-tre-caselle') !== '0';
      localStorage.setItem('libre-tre-caselle', v ? '1' : '0');
    } catch {}
    return v !== false;
  }
  window.hudDisegna = function (forza) {
    const d = hud.box, el = hud.el;
    if (!d || !el) return;
    const conCaselle = casellePref();
    d.classList.toggle('senzaCaselle', !conCaselle);
    const cb = d.querySelector('[data-cas]'), t = tr(conCaselle ? 'Nascondi le tre caselle' : 'Mostra le tre caselle');
    cb.setAttribute('aria-pressed', String(conCaselle)); cb.title = t; cb.setAttribute('aria-label', t);
    const vals = leggiVals(el), fx = leggiFx(el), lab = (typeof settings !== 'undefined' && settings.boxLabels) || [];
    d.querySelectorAll('.thCas').forEach((c, i) => {
      const nome = lab[i] || '', inp = c.querySelector('input');
      c.querySelector('.thLab').textContent = nome;
      c.classList.toggle('senzaNome', !nome);
      inp.setAttribute('aria-label', nome || tr(CASELLE[i][1]));
      inp.title = nome || tr(CASELLE[i][1]);
      if (forza || document.activeElement !== inp) inp.value = vals[i] == null ? '' : String(vals[i]);
    });
    d.querySelectorAll('[data-fx]').forEach(b => b.setAttribute('aria-pressed', String(fx.includes(b.dataset.fx))));
    d.querySelector('[data-x]').setAttribute('aria-pressed', String(!!el.dataset.crossed));
  };
  // sopra il segnalino; se è vicino al bordo di sopra, sotto
  function posiziona() {
    hud.raf = 0;
    const d = hud.box, el = hud.el;
    if (!d || !el || d.hidden) return;
    if (!el.isConnected) { nascondi(); return; }
    const r = el.getBoundingClientRect(), h = d.offsetHeight, w = d.offsetWidth;
    let top = r.top - h - 10;
    const nome = el.dataset.name && el.dataset.nomevis ? 22 : 0;
    let left = r.left + r.width / 2 - w / 2;
    if (top < 56) {
      top = r.bottom + 12 + nome + (el.dataset.hp ? 8 : 0);
      if (top + h > innerHeight - 8) {               // non ci sta né sopra né sotto: di fianco
        top = Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2));
        left = r.right + 16 + w <= innerWidth - 8 ? r.right + 16 : r.left - w - 16;
      }
    }
    left = Math.max(8, Math.min(innerWidth - w - 8, left));
    d.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    hud.raf = requestAnimationFrame(posiziona);       // segue il segnalino mentre lo sposti o fai zoom
  }
  function mostra(el) {
    if (!hud.box) hud.box = creaHud();
    if (hud.el !== el && document.activeElement && hud.box.contains(document.activeElement)) document.activeElement.blur();
    hud.el = el; hud.box.hidden = false;
    hudDisegna(true);
    if (!hud.raf) hud.raf = requestAnimationFrame(posiziona);
  }
  function nascondi() {
    if (hud.box) {
      if (document.activeElement && hud.box.contains(document.activeElement)) document.activeElement.blur();   // salva quello che stavi scrivendo
      hud.box.hidden = true;
    }
    hud.el = null;
    if (hud.raf) { cancelAnimationFrame(hud.raf); hud.raf = 0; }
  }
  // Non si apre più selezionando il segnalino: solo chi conduce, dal clic destro («✨ Effetti e caselle»).
  // Si chiude quando il segnalino non è più selezionato.
  function aggiorna() {
    const sel = typeof selection !== 'undefined' ? selection : [];
    if (hud.el && !(sel.length === 1 && sel[0] === hud.el)) nascondi();
  }
  window.tokenHudApri = function (el) {
    if (!el || !eSegnalino(el) || !conduco()) return;
    if (typeof select === 'function') select(el);
    mostra(el);
  };
  // la selezione cambia sempre da qui
  if (typeof setSelection === 'function') {
    const prima = setSelection;
    window.setSelection = function (list) { const r = prima(list); aggiorna(); return r; };
  }

  if (typeof world !== 'undefined') {
    // il bordo cambia se arriva o cambia l'immagine, se il segnalino diventa tondo o se gira
    world.addEventListener('load', e => { const el = e.target.parentElement; if (el && el.classList.contains('photo')) posaFx(el); }, true);
    new MutationObserver(l => l.forEach(m => posaFx(m.target))).observe(world, { subtree: true, attributeFilter: ['data-round', 'data-rot'] });
    // i segnalini già sulla mappa (campagna caricata prima di questo file)
    world.querySelectorAll('.photo').forEach(disegnaFx);
  }
})();
