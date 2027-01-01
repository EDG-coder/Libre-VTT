// ---------- Crea musichette a 8 bit (beta): una griglia di quadratini, come un sequencer ----------
// Si apre dallo strumento Musica. Le musichette si salvano da sole: quelle di chi conduce nella campagna
// (settings.musichette), quelle dei giocatori nel loro browser. «Metti tra le musiche» ne fa un file WAV nella
// scaletta; un giocatore col permesso «createMusic» manda solo le note (op 'tune') e il file lo fa il master.
(() => {
  const S = window.MusicaSuoni;
  const CHIAVE = 'libre-musichette';
  const MAX_BATTUTE = 400, MAX_NOTE = 6000, MAX_SALVATE = 200;
  const PARTI = [['mel', 'Melodia', 24, 108, 84], ['mel2', 'Melodia 2', 24, 108, 84], ['acc', 'Accompagnamento', 24, 108, 72], ['bas', 'Bassi', 24, 108, 52], ['bat', 'Batteria']];
  const NOMI_IT = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
  const NOMI_EN = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  settings.musichette = settings.musichette || [];
  const T = s => (typeof tr === 'function' ? tr(s) : s);
  const master = () => typeof isMaster !== 'function' || isMaster();
  const rid = () => Math.random().toString(36).slice(2, 10);

  // ---------- I dati ----------
  const vuota = () => ({ id: rid(), name: '', bpm: 112, ripeti: true, str: { ...S.PREDEFINITI }, vol: {}, t: { mel: [], mel2: [], acc: [], bas: [], bat: [] } });
  // Qualunque cosa arrivi (un file della campagna, un giocatore) torna una musichetta sana.
  function pulita(c) {
    if (!c || typeof c !== 'object' || !c.t) return null;
    const out = vuota(), intero = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    const mezzo = (v, a, b) => Number.isInteger(v * 2) && v >= a && v <= b;    // i sedicesimi sono mezzi passi
    if (typeof c.id === 'string' && /^[\w:-]{1,60}$/.test(c.id)) out.id = c.id;
    out.name = String(c.name || '').slice(0, 60);
    out.bpm = Math.max(60, Math.min(220, Math.round(+c.bpm) || 112));
    out.ripeti = c.ripeti !== false;
    if (c.da) out.da = String(c.da).slice(0, 40);
    for (const [k] of PARTI) {
      if (k !== 'bat') out.str[k] = c.str && /^mio:[a-z0-9]{1,12}$/.test(c.str[k]) ? c.str[k] : S.scelto(c, k);
      if (c.vol && intero(c.vol[k], 0, 150)) out.vol[k] = c.vol[k];
    }
    let tot = 0;
    for (const [k, , min, max] of PARTI) {
      for (const n of Array.isArray(c.t[k]) ? c.t[k] : []) {
        if (tot >= MAX_NOTE || !Array.isArray(n) || !mezzo(n[1], 0, MAX_BATTUTE * 8 - 0.5)) continue;
        if (k === 'bat') { if (!intero(n[0], 0, S.BATTERIA.length - 1)) continue; out.t[k].push([n[0], n[1]]); }
        else { if (!intero(n[0], min, max) || !mezzo(n[2], 0.5, 64)) continue; out.t[k].push([n[0], n[1], Math.min(n[2], MAX_BATTUTE * 8 - n[1])]); }
        tot++;
      }
    }
    return out;
  }
  const locali = () => { try { return (JSON.parse(localStorage.getItem(CHIAVE)) || []).map(pulita).filter(Boolean); } catch { return []; } };
  const salvate = () => (master() ? settings.musichette : locali());
  function scrivi(lista) {
    lista = lista.slice(-MAX_SALVATE);
    if (master()) { settings.musichette = lista; if (typeof scheduleBoardSave === 'function') scheduleBoardSave(); }
    else { try { localStorage.setItem(CHIAVE, JSON.stringify(lista)); } catch {} }
  }
  const haNote = c => PARTI.some(([k]) => c.t[k].length);
  // prima di ogni modifica alle note si tiene com'erano: ↶ torna indietro, ↷ rifà
  const indietro = [], avanti = [];
  const ricorda = () => { indietro.push(JSON.stringify(st.c.t)); if (indietro.length > 100) indietro.shift(); avanti.length = 0; frecce(); };
  function sposta(da, a) {
    if (!da.length) return;
    a.push(JSON.stringify(st.c.t));
    st.c.t = JSON.parse(da.pop());
    cambiato(); comandiBattuta(); frecce();
  }
  const annulla = () => sposta(indietro, avanti), rifai = () => sposta(avanti, indietro);
  function frecce() { q('muIndietro').disabled = !indietro.length; q('muAvanti').disabled = !avanti.length; }

  const st = { c: vuota(), parte: 0, lung: 1, bat: 0, appunti: null, fitta: false, audio: null, gain: null, src: null, buf: null, dal: 0, raf: 0, timer: 0, extra: 0 };
  function salva() {
    const lista = [...salvate()], i = lista.findIndex(x => x.id === st.c.id);
    const copia = JSON.parse(JSON.stringify(st.c));
    if (i >= 0) lista[i] = copia; else if (haNote(st.c)) lista.push(copia); else return;
    scrivi(lista);
    elenco();
  }

  // ---------- La finestra ----------
  const box = document.createElement('div');
  box.id = 'musichette'; box.className = 'glass'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Crea musichetta');
  box.innerHTML = IC.h(`
    <div class="muTesta"><b>Crea musichetta</b><em>beta</em><button id="muChiudi" type="button" title="Chiudi" aria-label="Chiudi">✕</button></div>
    <div class="muCorpo">
      <div class="muRiga"><input id="muNome" type="text" maxlength="60" placeholder="Nome della musichetta" aria-label="Nome della musichetta" autocomplete="off">
        <select id="muElenco" aria-label="Le mie musichette"></select><button id="muNuova" type="button">Nuova</button>
        <button id="muMidi" type="button" title="Carica un file MIDI">Carica MIDI</button><input id="muFile" type="file" accept=".mid,.midi,audio/midi" hidden>
        <button id="muElimina" type="button" title="Elimina questa musichetta" aria-label="Elimina questa musichetta">⟦wastebasket⟧</button></div>
      <div class="muParti" role="tablist">${PARTI.map(([k, n], i) => `<button type="button" role="tab" data-parte="${i}">${n}</button>`).join('')}</div>
      <div class="muRiga"><label class="muStr"><span id="muStrNome" data-noi18n>Strumento</span> <select id="muStrumento"></select></label>
        <button id="muImporta" type="button" title="Importa uno strumento dai tuoi file audio">Importa</button>
        <button id="muTogliStr" type="button" title="Elimina questo strumento" aria-label="Elimina questo strumento">⟦wastebasket⟧</button>
        <input id="muCampioni" type="file" accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a" multiple hidden>
        <label class="muVel"><span class="muEti">Volume</span><input id="muVol" type="range" min="0" max="150" step="5" aria-label="Volume della parte"></label></div>
      <div id="muScorri" class="muScorri"><div id="muArea"><canvas id="muTela" aria-label="Griglia delle note"></canvas></div></div>
      <div class="muRiga"><span id="muLunghezze" class="muRiga"><button type="button" data-lung="1">Nota corta</button><button type="button" data-lung="2">Nota media</button><button type="button" data-lung="4">Nota lunga</button></span></div>
      <div class="muRiga"><button id="muCopia" type="button" data-noi18n></button><button id="muIncolla" type="button" data-noi18n></button>
        <span class="muFrecce"><button id="muIndietro" type="button" title="Annulla l'ultima modifica (Ctrl+Z)" aria-label="Annulla l'ultima modifica (Ctrl+Z)">↶</button>
        <button id="muAvanti" type="button" title="Rifai (Ctrl+Maiusc+Z)" aria-label="Rifai (Ctrl+Maiusc+Z)">↷</button></span>
        <span id="muOttave" class="muOttave"><button type="button" data-ottava="1" title="Un'ottava più su" aria-label="Un'ottava più su">▲</button><button type="button" data-ottava="-1" title="Un'ottava più giù" aria-label="Un'ottava più giù">▼</button></span></div>
      <div class="muRiga"><button id="muAscolta" type="button" class="muVia">⟦playButton⟧ Ascolta</button>
        <button id="muFerma" type="button" title="Ferma" aria-label="Ferma">⟦stopButton⟧</button>
        <button id="muRipeti" type="button">⟦repeatButton⟧ In ciclo</button>
        <button id="muFitta" type="button">Griglia fitta</button>
        <label class="muVel"><span class="muEti">Velocità</span><input id="muBpm" type="range" min="60" max="220" step="2" aria-label="Velocità"></label></div>
      <button id="muMetti" type="button" class="muVia muGrande">Metti tra le musiche</button>
      <p id="muAvviso" class="muAvviso" role="status" hidden></p>
    </div>`);
  document.body.appendChild(box);
  const q = id => box.querySelector('#' + id);
  const scorri = q('muScorri'), area = q('muArea'), tela = q('muTela');
  const avviso = t => { const el = q('muAvviso'); el.textContent = t || ''; el.hidden = !t; };
  // qui «Strumento» è quello musicale: in inglese non è il «Tool» del tavolo
  if (tr('Strumento musicale') !== 'Strumento musicale') q('muStrNome').textContent = tr('Strumento musicale');

  function elenco() {
    const sel = q('muElenco'), lista = salvate();
    const primo = document.createElement('option'); primo.value = ''; primo.textContent = T('Le mie musichette');
    sel.replaceChildren(primo, ...[...lista].reverse().map(c => {
      const o = document.createElement('option'); o.value = c.id;
      o.textContent = (c.name || T('Senza nome')) + (c.da ? ' (' + c.da + ')' : ''); o.setAttribute('data-noi18n', '');
      return o;
    }));
    sel.value = lista.some(c => c.id === st.c.id) ? st.c.id : '';
    q('muElimina').disabled = !sel.value;
  }

  // ---------- La griglia (una tela grande quanto si vede: la canzone può essere lunga quanto si vuole) ----------
  const RIGHELLO = 24;          // alto abbastanza da toccarci il numero di una battuta
  const misure = () => {
    const [k] = PARTI[st.parte], bat = k === 'bat', W = scorri.clientWidth || 320, stretta = W < 500;
    const et = bat ? (stretta ? 104 : 124) : 40, ch = stretta ? 24 : 21;
    const cw = Math.max(stretta ? 34 : 20, (W - et) / (stretta ? 8 : 32));
    const righe = bat ? S.BATTERIA.length : PARTI[st.parte][3] - PARTI[st.parte][2] + 1;
    const u = st.fitta ? 0.5 : 1, massime = MAX_BATTUTE * 8 / u;          // quanti passi vale una casella
    const colonne = Math.min(massime, Math.max(32 / u, (S.passi(st.c) + 16) / u, st.extra));
    return { k, bat, W, et, ch, cw, righe, colonne, u, massime, perBattuta: 8 / u };
  };
  const valore = (m, riga) => (m.bat ? riga : PARTI[st.parte][3] - riga);   // riga sullo schermo -> nota o pezzo
  function disegna() {
    if (box.hidden) return;
    const m = misure(), H = RIGHELLO + (m.W < 500 && innerHeight < 900 ? 10 : 13) * m.ch;    // sui telefoni ci sta tutto
    scorri.style.height = H + 'px';
    area.style.width = (m.et + m.colonne * m.cw) + 'px';
    area.style.height = (RIGHELLO + m.righe * m.ch) + 'px';
    const d = window.devicePixelRatio || 1;
    const w = scorri.clientWidth, h = scorri.clientHeight;
    if (tela.width !== Math.round(w * d) || tela.height !== Math.round(h * d)) {
      tela.width = Math.round(w * d); tela.height = Math.round(h * d); tela.style.width = w + 'px'; tela.style.height = h + 'px';
    }
    const g = tela.getContext('2d'), css = getComputedStyle(box);
    const col = n => css.getPropertyValue(n).trim();
    const sfondo = col('--panel'), casella = col('--panel-3'), casella2 = col('--line'), scura = col('--panel-2');
    const acceso = col('--accent'), testo = col('--text-soft'), tenue = col('--muted');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = sfondo; g.fillRect(0, 0, w, h);
    const sx = scorri.scrollLeft, sy = scorri.scrollTop;
    const c0 = Math.floor(sx / m.cw), c1 = Math.min(m.colonne, Math.ceil((sx + w) / m.cw));
    const r0 = Math.floor(sy / m.ch), r1 = Math.min(m.righe, Math.ceil((sy + h) / m.ch));
    const X = c => m.et + c * m.cw - sx, Y = r => RIGHELLO + r * m.ch - sy;
    const riquadro = (x, y, larg, alt, colore) => { g.fillStyle = colore; g.beginPath(); if (g.roundRect) g.roundRect(x, y, larg, alt, 4); else g.rect(x, y, larg, alt); g.fill(); };
    const nera = r => !m.bat && NOMI_IT[valore(m, r) % 12].includes('♯');
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
      g.globalAlpha = nera(r) ? 0.55 : 1;
      const stacco = c % m.perBattuta === 0 ? 2 : 0;
      riquadro(X(c) + 1 + stacco, Y(r) + 1, m.cw - 2 - stacco, m.ch - 2,
        nera(r) ? scura : Math.floor(c * m.u) % 2 ? casella : casella2);
    }
    g.globalAlpha = 1;
    g.fillStyle = acceso; g.globalAlpha = 0.14; g.fillRect(X(st.bat * m.perBattuta), 0, m.perBattuta * m.cw, h); g.globalAlpha = 1;
    const suono = st.src ? posizione() / S.passo(st.c.bpm) / m.u : -1;
    if (suono >= 0) { g.fillStyle = acceso; g.globalAlpha = 0.25; g.fillRect(X(Math.floor(suono)), 0, m.cw, h); g.globalAlpha = 1; }
    for (const n of st.c.t[m.k]) {
      const r = m.bat ? n[0] : PARTI[st.parte][3] - n[0], da = n[1] / m.u, l = (m.bat ? largo(n[1]) : n[2]) / m.u;
      if (r < r0 - 1 || r > r1 || da + l < c0 || da > c1) continue;
      riquadro(X(da) + 2, Y(r) + 1, l * m.cw - 3, m.ch - 2, acceso);
    }
    // nomi a sinistra e numeri di battuta in alto, sempre in vista
    g.fillStyle = sfondo; g.fillRect(0, 0, m.et, h); g.fillRect(0, 0, w, RIGHELLO);
    g.font = '11px system-ui, sans-serif'; g.textBaseline = 'middle';
    const nomi = T('Musica') === 'Musica' ? NOMI_IT : NOMI_EN;
    g.save(); g.beginPath(); g.rect(0, RIGHELLO, m.et, h - RIGHELLO); g.clip();
    for (let r = r0; r < r1; r++) {
      const v = valore(m, r);
      g.fillStyle = nera(r) ? tenue : testo;
      g.fillText(m.bat ? T(S.BATTERIA[v]) : nomi[v % 12] + (v % 12 === 0 ? ' ' + (Math.floor(v / 12) - 1) : ''), 2, Y(r) + m.ch / 2);
    }
    g.restore();
    g.save(); g.beginPath(); g.rect(m.et, 0, w - m.et, RIGHELLO); g.clip();
    for (let c = c0 - (c0 % m.perBattuta); c < c1; c += m.perBattuta) {
      const scelta = c === st.bat * m.perBattuta;
      if (scelta) riquadro(X(c) + 2, 2, m.perBattuta * m.cw - 4, RIGHELLO - 4, acceso);
      g.fillStyle = scelta ? '#fff' : tenue; g.fillText(String(c / m.perBattuta + 1), X(c) + 8, RIGHELLO / 2);
    }
    g.restore();
  }
  const largo = passo => (st.fitta || passo % 1 ? 0.5 : 1);
  // Ogni parte si apre sulle note già scritte, o sull'ottava più usata.
  function centra() {
    const m = misure();
    if (m.bat) { scorri.scrollTop = 0; return; }
    const [k, , , max, alto] = PARTI[st.parte], note = st.c.t[k];
    disegna();
    const su = note.length ? Math.max(...note.map(n => n[0])) : alto, giu = note.length ? Math.min(...note.map(n => n[0])) : alto;
    scorri.scrollTop = (max - (su > alto || giu < alto - 12 ? Math.min(max, su + 1) : alto)) * m.ch;
  }
  scorri.addEventListener('scroll', () => {
    const m = misure();
    // si arriva in fondo: la griglia si allunga
    if (scorri.scrollLeft + scorri.clientWidth > scorri.scrollWidth - 4 * m.cw && m.colonne < m.massime) st.extra = m.colonne + 4 * m.perBattuta;
    disegna();
  });
  if (window.ResizeObserver) new ResizeObserver(() => disegna()).observe(scorri);

  // ---------- Toccare i quadratini ----------
  let giu = null;
  function punto(e) {
    const m = misure(), r = scorri.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x >= scorri.clientWidth || y >= scorri.clientHeight) return null;
    const riga = Math.floor((y - RIGHELLO + scorri.scrollTop) / m.ch);
    if (y < RIGHELLO) return x < m.et ? null : { m, righello: Math.floor((x - m.et + scorri.scrollLeft) / m.cw / m.perBattuta) };
    if (riga < 0 || riga >= m.righe) return null;
    if (x < m.et) return { m, nome: true, v: valore(m, riga) };
    const c = Math.floor((x - m.et + scorri.scrollLeft) / m.cw);
    return c >= 0 && c < m.colonne ? { m, c, v: valore(m, riga) } : null;
  }
  // la nota che sta (anche in parte) nella casella che parte dal passo «da» e ne dura «u»
  const trova = (k, v, da, u) => st.c.t[k].findIndex(n => n[0] === v && (k === 'bat' ? n[1] >= da && n[1] < da + u : n[1] < da + u && da < n[1] + n[2]));
  function tocca(p) {
    const k = p.m.k, da = p.c * p.m.u, i = trova(k, p.v, da, p.m.u);
    if (i >= 0) { ricorda(); st.c.t[k].splice(i, 1); cambiato(); return null; }
    if (PARTI.reduce((n, [x]) => n + st.c.t[x].length, 0) >= MAX_NOTE) { avviso('La musichetta è piena.'); return null; }
    let n;
    if (k === 'bat') n = [p.v, da];
    else {
      let l = Math.min(st.lung * p.m.u, MAX_BATTUTE * 8 - da);
      for (const x of st.c.t[k]) if (x[0] === p.v && x[1] > da) l = Math.min(l, x[1] - da);
      n = [p.v, da, l];
    }
    ricorda(); st.c.t[k].push(n); assaggia(k, p.v); cambiato();
    return n;
  }
  tela.addEventListener('pointerdown', e => {
    const p = punto(e);
    if (!p || e.button > 0) return;
    if (p.righello !== undefined) { st.bat = Math.min(MAX_BATTUTE - 1, p.righello); comandiBattuta(); disegna(); return; }
    if (p.nome) { assaggia(p.m.k, p.v); return; }
    giu = { p, x: e.clientX, y: e.clientY, tocco: e.pointerType === 'touch', n: null };
    if (giu.tocco) return;                 // col dito si aspetta: potrebbe voler solo scorrere
    e.preventDefault();
    giu.n = tocca(p);
    try { tela.setPointerCapture(e.pointerId); } catch {}
  });
  tela.addEventListener('pointermove', e => {
    if (!giu || giu.tocco || !giu.n || giu.p.m.bat) return;
    const p = punto(e);
    if (!p || p.c === undefined) return;
    const u = p.m.u, base = st.lung * u;
    let l = Math.max(base, (p.c + 1) * u - giu.n[1]);
    for (const x of st.c.t[p.m.k]) if (x !== giu.n && x[0] === giu.n[0] && x[1] > giu.n[1]) l = Math.min(l, x[1] - giu.n[1]);
    l = Math.min(64, l);
    if (l !== giu.n[2] && (p.c > giu.p.c || giu.n[2] > base)) { giu.n[2] = l; cambiato(); }
  });
  tela.addEventListener('pointerup', e => {
    if (giu && giu.tocco && Math.hypot(e.clientX - giu.x, e.clientY - giu.y) < 10) tocca(giu.p);
    giu = null;
  });
  tela.addEventListener('pointercancel', () => { giu = null; });

  function cambiato() {
    avviso('');
    salva(); disegna();
    if (st.src) { clearTimeout(st.timer); st.timer = setTimeout(() => suona(posizione() / S.passo(st.c.bpm)), 150); }
  }

  // ---------- Copiare una battuta ----------
  // Si copia la parte che si sta guardando; si può incollare anche in un'altra parte a note (non nella batteria).
  function copiaBattuta() {
    const k = PARTI[st.parte][0], da = st.bat * 8;
    const note = st.c.t[k].filter(n => n[1] >= da && n[1] < da + 8).map(n => (k === 'bat' ? [n[0], n[1] - da] : [n[0], n[1] - da, n[2]]));
    if (!note.length) { avviso('Questa battuta è vuota: tocca il numero di un\'altra in alto.'); return; }
    st.appunti = { batteria: k === 'bat', note };
    avviso('Copiata. Tocca in alto il numero della battuta dove incollarla.');
    if (st.bat < MAX_BATTUTE - 1) st.bat++;          // di solito si incolla subito dopo
    comandiBattuta(); mostraBattuta(); disegna();
  }
  // La battuta di arrivo viene sostituita.
  function incollaBattuta() {
    const k = PARTI[st.parte][0], da = st.bat * 8, ap = st.appunti;
    if (!ap || ap.batteria !== (k === 'bat')) return;
    const restano = st.c.t[k].filter(n => n[1] < da || n[1] >= da + 8);
    if (PARTI.reduce((t, [x]) => t + (x === k ? 0 : st.c.t[x].length), 0) + restano.length + ap.note.length > MAX_NOTE) { avviso('La musichetta è piena.'); return; }
    ricorda();
    // le note lunghe non si sovrappongono a quelle della stessa altezza
    if (k !== 'bat') for (const x of restano) if (x[1] < da && ap.note.some(n => n[0] === x[0] && da + n[1] < x[1] + x[2])) x[2] = da + Math.min(...ap.note.filter(n => n[0] === x[0]).map(n => n[1])) - x[1];
    const nuove = ap.note.map(n => {
      if (k === 'bat') return [n[0], da + n[1]];
      let l = Math.min(n[2], MAX_BATTUTE * 8 - da - n[1]);
      for (const x of restano) if (x[0] === n[0] && x[1] > da + n[1]) l = Math.min(l, x[1] - da - n[1]);
      return [n[0], da + n[1], l];
    });
    st.c.t[k] = restano.concat(nuove);
    if (st.bat < MAX_BATTUTE - 1) st.bat++;          // premendo di nuovo si riempie quella dopo
    cambiato(); comandiBattuta(); mostraBattuta(); disegna();
  }
  function comandiBattuta() {
    const n = st.bat + 1, bat = PARTI[st.parte][0] === 'bat';
    q('muCopia').textContent = tr('Copia batt. {n}', { n });
    q('muIncolla').textContent = tr('Incolla in {n}', { n });
    q('muIncolla').disabled = !st.appunti || st.appunti.batteria !== bat;
  }
  function mostraBattuta() {
    const m = misure(), x = st.bat * m.perBattuta * m.cw, vista = scorri.clientWidth - m.et;
    if (x < scorri.scrollLeft || x + m.perBattuta * m.cw > scorri.scrollLeft + vista) scorri.scrollLeft = x;
  }

  // ---------- Ascolto (solo per chi sta componendo) ----------
  function audio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!st.audio) { st.audio = new AC(); st.gain = st.audio.createGain(); st.gain.connect(st.audio.destination); }
    if (st.audio.state === 'suspended') st.audio.resume().catch(() => {});
    const muto = typeof music !== 'undefined' && music.muted;
    st.gain.gain.value = muto ? 0 : typeof music !== 'undefined' ? music.vol / 100 : 0.6;
    if (muto) avviso('La musica è silenziata: riattivala nello strumento Musica.');
    return st.audio;
  }
  function tampone(a, dati) { const b = a.createBuffer(1, Math.max(1, dati.length), S.SR); b.getChannelData(0).set(dati); return b; }
  function assaggia(k, v) {
    const a = audio();
    if (!a) return;
    const s = a.createBufferSource(); s.buffer = tampone(a, S.assaggio(st.c, k, v)); s.connect(st.gain); s.start();
  }
  function posizione() {
    if (!st.src) return 0;
    const t = st.audio.currentTime - st.dal, d = st.buf.duration;
    return st.src.loop ? t % d : Math.min(t, d);
  }
  function ferma() {
    clearTimeout(st.timer); cancelAnimationFrame(st.raf);
    if (st.src) { st.src.onended = null; try { st.src.stop(); } catch {} st.src = null; }
    disegna();
  }
  function suona(daPasso = 0) {
    const a = audio();
    ferma();
    if (!a || !haNote(st.c)) return;
    st.buf = tampone(a, S.rendi(st.c));
    const da = (daPasso * S.passo(st.c.bpm)) % st.buf.duration;
    const s = a.createBufferSource(); s.buffer = st.buf; s.loop = st.c.ripeti; s.connect(st.gain);
    s.onended = () => { if (st.src === s) ferma(); };
    s.start(0, da); st.src = s; st.dal = a.currentTime - da;
    let ultimo = -1;
    const giro = () => {
      if (st.src !== s) return;
      const m = misure(), c = Math.floor(posizione() / S.passo(st.c.bpm) / m.u);
      if (c !== ultimo) {
        ultimo = c;
        const x = c * m.cw, vista = scorri.clientWidth - m.et;
        if (!giu && (x < scorri.scrollLeft || x + m.cw > scorri.scrollLeft + vista)) scorri.scrollLeft = x;
        disegna();
      }
      st.raf = requestAnimationFrame(giro);
    };
    giro();
  }

  // ---------- Nella scaletta ----------
  const nomeFile = n => (n.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'musichetta') + '.wav';
  // Il WAV entra nella scaletta; se la musichetta c'era già, prende il posto di quella vecchia (anche nelle scene).
  async function mettiInScaletta(c) {
    await window.MusichetteStrumenti.pronti;
    const dati = S.wav(S.rendi(c));
    if (dati.length > MUSIC_MAX) throw new Error(T('La musichetta è troppo lunga: supera i 40 MB.'));
    const titolo = c.name || T('Musichetta'), chiave = (c.da ? c.da + '/' : '') + c.id;
    await musLib.init();
    const lista = settings.music.list;
    const vecchia = lista.find(x => x.tune === chiave);
    let base = nomeFile(titolo);
    // senza server il nome è la chiave: non si scrive sopra una canzone che non è questa musichetta
    for (let i = 1; !musLib.srv && musLib.has(base) && !(vecchia && vecchia.file === base); i++) base = nomeFile(titolo).replace(/\.wav$/, ' ' + i + '.wav');
    const file = await musLib.add(new File([dati], base, { type: 'audio/wav' }));
    musicGid.delete(file);
    const it = { id: 'f:' + file, title: titolo, src: 'file', file, tune: chiave, ripeti: c.ripeti };
    const i = lista.findIndex(x => x.tune === chiave);
    if (i >= 0) lista[i] = it; else lista.push(it);
    // due musichette identiche danno lo stesso file: nella scaletta ne resta una voce sola
    for (let j = lista.length - 1; j >= 0; j--) if (lista[j] !== it && lista[j].file === file) lista.splice(j, 1);
    if (vecchia) {
      if (typeof scenes !== 'undefined') for (const sc of scenes) if (sc.musica && sc.musica.file === vecchia.file) Object.assign(sc.musica, { id: it.id, title: it.title, file, gid: '' });
      if (vecchia.file !== file && !lista.some(x => x.file === vecchia.file)) { try { await musLib.remove(vecchia.file); } catch {} }
      if (settings.music.id === vecchia.id) {
        if (settings.music.playing) await musicPlayItem(it); else musicSet({ id: it.id, title: it.title, file, gid: '', at: 0 });
      }
    }
    scheduleBoardSave(); musicRenderList(); musicScenaForm(); musicRefresh();
    return it;
  }
  q('muMetti').addEventListener('click', async () => {
    if (!haNote(st.c)) { avviso('Prima tocca qualche quadratino.'); return; }
    if (!st.c.name) { st.c.name = T('Musichetta') + ' ' + (salvate().findIndex(x => x.id === st.c.id) + 1 || 1); q('muNome').value = st.c.name; salva(); }
    if (!master()) {
      if (typeof can === 'function' && !can('createMusic')) { avviso('Non hai il permesso di creare musica.'); return; }
      intent('tune', { song: st.c }); avviso('Mando la musichetta al master…');
      return;
    }
    const b = q('muMetti'); b.disabled = true; avviso('Preparo la musica…');
    await new Promise(r => setTimeout(r, 30));          // si lascia disegnare l'avviso prima del calcolo
    try { await mettiInScaletta(st.c); avviso('Fatto: è nella scaletta dello strumento Musica.'); }
    catch (e) { avviso(T('Non riesco a salvare la musichetta.') + ' ' + (e.message || e)); }
    b.disabled = false;
  });
  // Dalla rete: al master la musichetta di un giocatore, al giocatore la risposta.
  let coda = Promise.resolve();
  window.musichetteDaRete = m => {
    if (m.ok) { avviso('Fatto: il master l\'ha ricevuta e sta nella scaletta.'); return; }
    if (m.no) { avviso('Il master non è collegato: riprova più tardi.'); return; }
    const c = pulita(m.song);
    if (!c || !haNote(c) || !master()) return;
    c.da = String(m.by || '?').slice(0, 40);
    coda = coda.then(async () => {
      const i = settings.musichette.findIndex(x => x.id === c.id && x.da === c.da);
      if (i >= 0) settings.musichette[i] = c; else settings.musichette.push(c);
      await mettiInScaletta(c);
      if (!box.hidden) elenco();
      if (typeof netEvento === 'function') netEvento(tr('{n} ha aggiunto alla scaletta la musichetta «{t}».', { n: c.da, t: c.name }), 'live');
    }).catch(e => { if (typeof musicWarn === 'function') musicWarn(T('Non riesco a salvare la musichetta.') + ' ' + (e.message || e)); });
  };

  // ---------- Comandi della finestra ----------
  function mostra() {
    q('muNome').value = st.c.name; q('muBpm').value = st.c.bpm;
    q('muRipeti').classList.toggle('on', st.c.ripeti); q('muRipeti').setAttribute('aria-pressed', st.c.ripeti);
    for (const b of box.querySelectorAll('[data-parte]')) { const si = +b.dataset.parte === st.parte; b.classList.toggle('on', si); b.setAttribute('aria-selected', si); }
    for (const b of box.querySelectorAll('[data-lung]')) { const si = +b.dataset.lung === st.lung; b.classList.toggle('on', si); b.setAttribute('aria-pressed', si); }
    for (const id of ['muLunghezze', 'muOttave']) q(id).style.visibility = PARTI[st.parte][0] === 'bat' ? 'hidden' : '';
    comandiBattuta();
    const k = PARTI[st.parte][0], sel = q('muStrumento');
    sel.closest('label').style.display = q('muImporta').style.display = k === 'bat' ? 'none' : '';
    q('muTogliStr').style.display = k !== 'bat' && S.scelto(st.c, k).startsWith('mio:') ? '' : 'none';
    if (k !== 'bat') {
      sel.replaceChildren(...S.STRUMENTI.filter(x => S.adatto(k, x[0])).map(([id, nome]) => { const o = document.createElement('option'); o.value = id; o.textContent = nome || T('Strumento importato');
        if (id.startsWith('mio:')) o.setAttribute('data-noi18n', ''); return o; }));
      sel.value = S.scelto(st.c, k);
    }
    q('muVol').value = st.c.vol && st.c.vol[k] >= 0 ? st.c.vol[k] : 100;
    q('muFitta').classList.toggle('on', st.fitta); q('muFitta').setAttribute('aria-pressed', st.fitta);
    elenco(); disegna();
  }
  function apriBrano(c) { ferma(); avviso(''); st.c = c; st.extra = 0; st.bat = 0; indietro.length = avanti.length = 0; frecce();
    st.fitta = PARTI.some(([k]) => c.t[k].some(n => n[1] % 1 || (k !== 'bat' && n[2] % 1)));   // ha dei sedicesimi: si apre fitta
    scorri.scrollLeft = 0; mostra(); centra(); disegna(); }
  q('muNome').addEventListener('input', e => { st.c.name = e.target.value.slice(0, 60); salva(); });
  q('muElenco').addEventListener('change', e => { const c = pulita(salvate().find(x => x.id === e.target.value)); if (c) apriBrano(c); });
  q('muNuova').addEventListener('click', () => apriBrano(vuota()));
  q('muElimina').addEventListener('click', () => {
    if (!confirm(T('Eliminare questa musichetta? Quella già messa nella scaletta resta.'))) return;
    scrivi(salvate().filter(x => x.id !== st.c.id)); apriBrano(vuota());
  });
  for (const b of box.querySelectorAll('[data-parte]')) b.addEventListener('click', () => { st.parte = +b.dataset.parte; mostra(); centra(); disegna(); });
  for (const b of box.querySelectorAll('[data-lung]')) b.addEventListener('click', () => { st.lung = +b.dataset.lung; mostra(); });
  for (const b of box.querySelectorAll('[data-ottava]')) b.addEventListener('click', () => { scorri.scrollTop -= +b.dataset.ottava * 12 * misure().ch; });
  // si resta sullo stesso punto della musica
  q('muFitta').addEventListener('click', () => {
    const x = scorri.scrollLeft;
    st.fitta = !st.fitta; st.extra = 0; mostra();
    scorri.scrollLeft = st.fitta ? x * 2 : x / 2; disegna();
  });
  q('muStrumento').addEventListener('change', e => {
    const k = PARTI[st.parte][0];
    st.c.str = { ...S.PREDEFINITI, ...st.c.str, [k]: e.target.value };
    const note = st.c.t[k];
    assaggia(k, note.length ? note[0][0] : PARTI[st.parte][4] - 12);
    cambiato(); mostra();
  });
  q('muImporta').addEventListener('click', () => q('muCampioni').click());
  q('muCampioni').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    const k = PARTI[st.parte][0];
    avviso('Leggo i file…');
    try {
      const id = await window.MusichetteStrumenti.importa(files);
      st.c.str = { ...S.PREDEFINITI, ...st.c.str, [k]: id };
      cambiato(); mostra(); assaggia(k, PARTI[st.parte][4] - 12);
      avviso(master() ? 'Strumento importato. Resta in questo browser.' : 'Strumento importato: lo senti tu, ma il master userà uno di quelli di serie.');
    } catch (err) {
      avviso(err.message === 'troppi' ? 'Troppi file: al massimo 100, e 30 MB in tutto.' : 'Non riesco a leggere questi file audio.');
    }
  });
  q('muTogliStr').addEventListener('click', async () => {
    const k = PARTI[st.parte][0], id = S.scelto(st.c, k);
    if (!confirm(T('Eliminare questo strumento? Le musichette che lo usano torneranno a quello di serie.'))) return;
    await window.MusichetteStrumenti.togli(id);
    for (const x of S.NOTE) if (st.c.str && st.c.str[x] === id) st.c.str[x] = S.PREDEFINITI[x];
    cambiato(); mostra();
  });
  window.MusichetteStrumenti.pronti.then(() => { if (!box.hidden) mostra(); });
  q('muVol').addEventListener('input', e => { st.c.vol = { ...st.c.vol, [PARTI[st.parte][0]]: +e.target.value }; cambiato(); });
  q('muIndietro').addEventListener('click', annulla);
  q('muAvanti').addEventListener('click', rifai);
  // Ctrl+Z (⌘Z) vale per la musichetta solo se si sta lavorando nella finestra, se no resta al tavolo
  let qui = false;
  document.addEventListener('pointerdown', e => { qui = box.contains(e.target); }, true);
  window.addEventListener('keydown', e => {
    const t = e.key.toLowerCase();
    if (box.hidden || !qui || !(e.ctrlKey || e.metaKey) || (t !== 'z' && t !== 'y') || e.target.id === 'muNome') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (t === 'y' || e.shiftKey) rifai(); else annulla();
  }, true);
  q('muMidi').addEventListener('click', () => q('muFile').click());
  q('muFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 1024 * 1024) throw new Error(T('Il file è troppo grande (al massimo 1 MB).'));
      const letto = window.MusichetteMidi.leggi(await f.arrayBuffer());
      const c = pulita({ ...letto, name: f.name.replace(/\.midi?$/i, ''), ripeti: true });
      if (!c || !haNote(c)) throw new Error(T('Nel file non ci sono note.'));
      apriBrano(c); salva();
      avviso(letto.tagliate ? 'Caricato, ma il file è troppo lungo: ne è entrata solo una parte.' : 'File MIDI caricato come nuova musichetta.');
    } catch (err) { avviso(T('Non riesco a leggere il file MIDI.') + ' ' + (err.message || err)); }
  });
  q('muCopia').addEventListener('click', copiaBattuta);
  q('muIncolla').addEventListener('click', incollaBattuta);
  q('muAscolta').addEventListener('click', () => { if (!haNote(st.c)) { avviso('Prima tocca qualche quadratino.'); return; } avviso(''); suona(0); });
  q('muFerma').addEventListener('click', ferma);
  q('muRipeti').addEventListener('click', () => { st.c.ripeti = !st.c.ripeti; if (st.src) st.src.loop = st.c.ripeti; salva(); mostra(); });
  q('muBpm').addEventListener('input', e => {
    const passoOra = st.src ? posizione() / S.passo(st.c.bpm) : 0;
    st.c.bpm = +e.target.value; salva();
    if (st.src) { clearTimeout(st.timer); st.timer = setTimeout(() => suona(passoOra), 150); }
  });
  // i tasti dentro la finestra non arrivano al tavolo (Canc cancellerebbe un segnalino)
  box.addEventListener('keydown', e => { if (e.key === 'Escape') chiudi(); e.stopPropagation(); });

  // ---------- Aprire, chiudere, spostare ----------
  // Sta nel livello superiore come le finestre degli strumenti; durante il tutorial no, se no lo coprirebbe.
  function livello() {
    if (box.hidden || typeof box.showPopover !== 'function') return;
    if (document.getElementById('tutGuida')) { if (box.hasAttribute('popover')) { try { box.hidePopover(); } catch {} box.removeAttribute('popover'); } }
    else if (!box.hasAttribute('popover')) { box.setAttribute('popover', 'manual'); try { box.showPopover(); } catch { box.removeAttribute('popover'); } }
  }
  new MutationObserver(livello).observe(document.body, { childList: true });
  // permesso tolto mentre è aperta: si chiude
  new MutationObserver(() => { if (!box.hidden && document.body.classList.contains('no-createMusic')) chiudi(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  function apri() {
    box.hidden = false; box.classList.add('open'); livello();
    if (box.hasAttribute('popover')) { try { box.hidePopover(); box.showPopover(); } catch {} }
    mostra(); centra(); disegna();
  }
  function chiudi() {
    ferma();
    if (box.hasAttribute('popover')) { try { box.hidePopover(); } catch {} box.removeAttribute('popover'); }
    box.hidden = true; box.classList.remove('open');
  }
  q('muChiudi').addEventListener('click', chiudi);
  window.musichetteChiudi = chiudi;
  const testa = box.querySelector('.muTesta');
  testa.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || matchMedia('(max-width: 700px), (max-height: 500px)').matches) return;
    const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const muovi = ev => Object.assign(box.style, {
      left: Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx)) + 'px',
      top: Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px', transform: 'none'
    });
    const fine = () => { removeEventListener('pointermove', muovi); removeEventListener('pointerup', fine); };
    addEventListener('pointermove', muovi); addEventListener('pointerup', fine);
  });

  // il pulsante nello strumento Musica
  const riga = document.createElement('div');
  riga.className = 'trow muRigaApri';
  riga.innerHTML = IC.h('<button type="button" id="muApri" class="mPc">⟦musicalNote⟧ Crea musichetta (beta)</button>');
  document.getElementById('musicMaster').before(riga);
  riga.querySelector('button').addEventListener('click', apri);
})();
