// ---------- Creatore di segnalini a busto ----------
// Una finestra dove il personaggio si compone a pezzi (come un identikit) e si aggiusta con i cursori.
// Il risultato è un'immagine tonda già pronta. La «ricetta» del busto viaggia in fondo al file
// dell'immagine, così il segnalino si può riaprire e modificare anche dopo.

const BUSTO_MARCA = '\nLIBRE-BUSTO:';
const BUSTO_NOME = /\.busto(-\d+)?\.(webp|png)$/i;     // così si riconosce tra le immagini, senza aprirle

const BUSTO_PELLI = ['#f2cdb0', '#e8b894', '#d99c74', '#c9855f', '#a86b48', '#8a5a41', '#5e3b2e', '#7d9a5a', '#4f8a5a', '#8d93a8', '#b0505e', '#e9e1c9'];
const BUSTO_PELI = ['#2a2226', '#4f3326', '#8a3f22', '#b8612a', '#d9a04a', '#e8d49a', '#d9d4dc', '#8f8f96', '#7a2f3a', '#3b5a8a', '#4c7a4a', '#8a55c4'];
const BUSTO_IRIDI = ['#3f8a7a', '#3f6fb0', '#6b4a2a', '#4c7a3a', '#d8a02a', '#8a4fc0', '#b23a3a', '#7a8088'];
const BUSTO_STOFFE = ['#2f5a46', '#2f4a7a', '#6a2f55', '#8a3030', '#3d3366', '#59403c', '#3a3a42', '#8a6a2a', '#d8cfc0', '#2f6a6a'];
const BUSTO_FONDI = ['#4a5a82', '#2f6a6a', '#8a4638', '#5a4a7a', '#4a6a3a', '#6a6f7a', '#2b2f3a', '#a88a4a'];
const BUSTO_CORNICI = ['#c9973b', '#3f9b62', '#b23a3a', '#3f76c4', '#8a55c4', '#9aa3ad', '#2b2f3a', '#e8e2d2'];
const BUSTO_TINTE = ['#b23a3a', '#2a2226', '#f1ead8', '#3f76c4', '#3f9b62', '#e0ae40', '#8a55c4'];

// una linguetta: le scelte (con miniatura), i cursori, i colori, le caselle. `vedi` = il pezzo di tela
// mostrato nella miniatura: [x, y, lato] su 1000
const scelta = (chiave, gruppo, vedi, titolo) => ({ chiave, gruppo, vedi, titolo });
const BUSTO_SCHEDE = [
  { nome: 'Pronti', pronti: true },
  { nome: 'Specie', scelte: [scelta('specie', 'specie', [130, 80, 740])],
    colori: [['pelle', 'Pelle', BUSTO_PELLI]],
    cursori: [['spalle', 'Corporatura']],
    eta: true },
  { nome: 'Viso', scelte: [scelta('viso', null, [230, 160, 540])], cursori: [['visoLargo', 'Larghezza'], ['mento', 'Mento']] },
  { nome: 'Occhi', scelte: [scelta('occhi', 'occhi', [340, 230, 320]), scelta('sopracciglia', 'sopracciglia', [340, 220, 320], 'Sopracciglia')],
    cursori: [['occhiGrandi', 'Grandezza'], ['occhiDistanza', 'Distanza'], ['occhiAltezza', 'Altezza'], ['sopraccigli', 'Inclinazione sopracciglia']],
    colori: [['colOcchi', 'Colore', BUSTO_IRIDI]] },
  { nome: 'Naso', scelte: [scelta('naso', 'naso', [395, 350, 210])], cursori: [['nasoGrande', 'Grandezza'], ['nasoLargo', 'Larghezza'], ['nasoAltezza', 'Altezza']] },
  { nome: 'Bocca', scelte: [scelta('bocca', 'bocca', [390, 410, 220]), scelta('zanne', 'zanne', [390, 400, 220], 'Zanne')],
    cursori: [['boccaLarga', 'Larghezza'], ['boccaAltezza', 'Altezza']] },
  { nome: 'Capelli', scelte: [scelta('capelli', 'capelli', [150, 70, 700])], colori: [['colCapelli', 'Colore', BUSTO_PELI]] },
  { nome: 'Barba', scelte: [scelta('barba', 'barba', [270, 300, 460])], colori: [['colCapelli', 'Colore', BUSTO_PELI]] },
  { nome: 'Orecchie e corna', scelte: [scelta('orecchie', 'orecchie', [110, 60, 780], 'Orecchie'), scelta('corna', 'corna', [110, 40, 780], 'Corna')] },
  { nome: 'Segni', scelte: [scelta('cicatrice', 'cicatrice', [290, 230, 420], 'Cicatrici'), scelta('pittura', 'pittura', [290, 230, 420], 'Trucco e tatuaggi')],
    colori: [['colPittura', 'Colore di trucco e tatuaggi', BUSTO_TINTE]] },
  { nome: 'In testa', scelte: [scelta('copricapo', 'copricapo', [110, 40, 780], 'Copricapo'), scelta('volto', 'volto', [260, 220, 480], 'Sul volto')],
    colori: [['colCopricapo', 'Colore', BUSTO_STOFFE]] },
  { nome: 'Vestiti', scelte: [scelta('vestito', 'vestito', [150, 420, 700])],
    colori: [['colVestito', 'Colore', BUSTO_STOFFE]],
    caselle: [['orecchino', 'Orecchino'], ['anelloNaso', 'Anello al naso'], ['collana', 'Collana'], ['cerchietto', 'Cerchietto']] },
  { nome: 'Oggetti', scelte: [scelta('oggetto', 'oggetto', [40, 40, 920])] },
  { nome: 'Cornice e sfondo', scelte: [scelta('bordo', 'cornice', [0, 0, 1000], 'Cornice'), scelta('motivo', 'sfondo', [0, 0, 1000], 'Sfondo')],
    colori: [['cornice', 'Colore della cornice', BUSTO_CORNICI], ['sfondo', 'Colore dello sfondo', BUSTO_FONDI]] }
];
const bustoVoci = c => Object.entries(c.gruppo ? BUSTO[c.gruppo] : BUSTO_VISI);

// ---------- La ricetta dentro l'immagine ----------
/** Il busto come file immagine (WebP, o PNG dove il WebP non c'è) con la ricetta in coda. */
async function bustoFile(ricetta, lato) {
  const c = bustoDisegna(ricetta, lato);
  let blob = await new Promise(r => c.toBlob(r, 'image/webp', .92));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error(tr('questo browser non sa salvare l\'immagine'));
  return new Blob([blob, BUSTO_MARCA + JSON.stringify(bustoPulisci(ricetta))], { type: blob.type });
}

/** La ricetta scritta in coda a un'immagine, o `null` se non è un busto. */
async function bustoLeggi(url) {
  try {
    const b = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const coda = new TextDecoder().decode(b.subarray(Math.max(0, b.length - 4000)));
    const i = coda.lastIndexOf(BUSTO_MARCA);
    return i < 0 ? null : bustoPulisci(JSON.parse(coda.slice(i + BUSTO_MARCA.length)));
  } catch { return null; }
}

// In rete (e a volte dopo un ricaricamento) sulla mappa l'immagine ha un indirizzo senza nome: per sapere se
// è un busto va letta. Lo si fa quando compare il segnalino, così il menu ha già la risposta.
const bustoNoti = new Map();      // indirizzo -> vero/falso
function bustoGuarda(url) {
  if (!url || url.startsWith('data:') || bustoNoti.has(url)) return;
  bustoNoti.set(url, false);
  bustoLeggi(url).then(r => bustoNoti.set(url, !!r));
}
$('world').addEventListener('load', e => { if (e.target.matches('.photo > img')) bustoGuarda(e.target.getAttribute('src')); }, true);

/** Vero se quel segnalino (o quell'immagine) è nato qui: serve per offrire «Modifica il busto». */
function bustoE({ url, name, id }) {
  if (name && BUSTO_NOME.test(name)) return true;
  if (url && !url.startsWith('data:') && BUSTO_NOME.test(url.split('?')[0])) return true;   // sulla mappa resta l'indirizzo dell'immagine
  if (id != null && id !== '') { const it = data.items.find(x => String(x.id) === String(id)); if (it && BUSTO_NOME.test(it.name)) return true; }
  if (url && url.startsWith('data:image/')) {
    try { return atob(url.slice(url.indexOf(',') + 1)).includes(BUSTO_MARCA); } catch { return false; }
  }
  bustoGuarda(url);
  return !!bustoNoti.get(url);
}

// ---------- Finestra ----------
document.body.insertAdjacentHTML('beforeend', `
<dialog id="bustoDialog" aria-label="Crea un segnalino">
  <header class="buHead">
    <h3>Crea un segnalino</h3>
    <button type="button" id="buChiudi" class="buX" title="Chiudi" aria-label="Chiudi">✕</button>
  </header>
  <div class="buMain">
    <div class="buSin">
      <canvas id="buTela" width="720" height="720" role="img" aria-label="Anteprima del segnalino"></canvas>
      <div class="buRiga buTasti">
        <button type="button" id="buCaso" class="btn ghost">Tutto a caso</button>
        <button type="button" id="buAnnulla" class="btn ghost" disabled>Annulla ultima modifica</button>
      </div>
      <div class="buRiga buMappa"><span>Sulla mappa:</span><canvas id="buMini" width="136" height="136" aria-hidden="true"></canvas></div>
    </div>
    <div class="buDes">
      <div class="buLinguette" id="buLinguette" role="tablist"></div>
      <div class="buPannello" id="buPannello" role="tabpanel"></div>
    </div>
  </div>
  <footer class="buPiede">
    <label class="buNome">Nome <input type="text" id="buNome" maxlength="24" placeholder="Es. Goblin" autocomplete="off"></label>
    <p id="buErrore" role="alert"></p>
    <button type="button" id="buLascia" class="btn ghost">Annulla</button>
    <button type="button" id="buSalva" class="btn">Salva il segnalino</button>
  </footer>
</dialog>`);

const busto = { ricetta: { ...BUSTO_BASE }, scheda: 0, prima: [], trascina: false, onDone: null, attesa: 0 };
const buDlg = $('bustoDialog');

function bustoRicorda() {
  busto.prima.push({ ...busto.ricetta });
  if (busto.prima.length > 40) busto.prima.shift();
  $('buAnnulla').disabled = false;
}

function bustoDipingi() {
  busto.attesa = 0;
  for (const id of ['buTela', 'buMini']) {
    const c = $(id), x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(bustoDisegna(busto.ricetta, c.width), 0, 0);
  }
}
const bustoRidipingi = () => { busto.attesa ||= requestAnimationFrame(bustoDipingi); };

function bustoCambia(cambi) {
  bustoRicorda();
  Object.assign(busto.ricetta, cambi);
  bustoDipingi(); bustoPannello();
}

// Una specie porta con sé le sue misure. Quelle che aveva portato la specie di prima tornano normali
// (se nel frattempo non le si è cambiate); il resto (vestiti, colori…) resta com'è.
function bustoSpecie(specie, da = busto.ricetta) {
  const r = { ...da, specie }, prima = BUSTO.specie[da.specie].dati;
  for (const [k, v] of Object.entries(prima)) if (r[k] === v) r[k] = BUSTO_BASE[k];
  return Object.assign(r, BUSTO.specie[specie].dati);
}

function bustoPannello() {
  const s = BUSTO_SCHEDE[busto.scheda], box = $('buPannello'), su = box.scrollTop;
  const fuoco = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  box.replaceChildren();
  const titolo = t => box.append(mk('h4', '', esc(tr(t))));
  const miniatura = (griglia, k, nome, immagine, acceso, fai) => {
    const b = mk('button', acceso ? 'on' : ''); b.type = 'button'; b.dataset.k = k;
    b.setAttribute('aria-pressed', acceso);
    const scritta = mk('span'); scritta.textContent = tr(nome);
    b.append(immagine, scritta);
    b.addEventListener('click', fai);
    griglia.append(b);
  };
  if (s.pronti) {
    const griglia = mk('div', 'buScelte');
    BUSTO_PRONTI.forEach((p, n) => miniatura(griglia, 'pronto' + n, p.n, bustoDisegna(p.r, 144), false,
      () => bustoCambia({ ...BUSTO_BASE, ...p.r })));
    box.append(griglia);
  } else {
    const caso = mk('button', 'btn ghost buSolo'); caso.type = 'button'; caso.dataset.k = 'caso';
    caso.textContent = tr('A caso solo questa parte');
    caso.addEventListener('click', () => bustoCaso(s));
    box.append(caso);
  }
  for (const c of s.scelte || []) {
    // un muso (drago, gatto, teschio…) prende il posto del naso: restano i cursori
    if (c.chiave === 'naso' && BUSTO.specie[busto.ricetta.specie].muso) {
      const p = mk('p', 'buNota'); p.textContent = tr('Questa specie ha il muso: lo aggiusti con i cursori.'); box.append(p);
      continue;
    }
    if (c.titolo) titolo(c.titolo);
    const griglia = mk('div', 'buScelte');
    for (const [val, voce] of bustoVoci(c)) {
      const r = c.chiave === 'specie' ? bustoSpecie(val) : { ...busto.ricetta, [c.chiave]: val };
      const acceso = busto.ricetta[c.chiave] === val;
      miniatura(griglia, c.chiave + val, voce.n, bustoDisegna(r, 144, { ritaglio: c.gruppo === 'cornice' ? null : c.vedi }), acceso,
        () => { if (!acceso) bustoCambia(r); });
    }
    box.append(griglia);
  }
  if (s.eta) {
    titolo('Età');
    const riga = mk('div', 'buRiga buEta');
    for (const [val, nome] of [['giovane', 'Giovane'], ['adulto', 'Adulto'], ['anziano', 'Anziano']]) {
      const b = mk('button', busto.ricetta.eta === val ? 'on' : ''); b.type = 'button'; b.dataset.k = 'eta' + val;
      b.textContent = tr(nome); b.setAttribute('aria-pressed', busto.ricetta.eta === val);
      b.addEventListener('click', () => bustoCambia({ eta: val }));
      riga.append(b);
    }
    box.append(riga);
  }
  for (const [chiave, nome] of s.cursori || []) {
    const riga = mk('label', 'buCursore'), t = mk('span'), i = mk('input');
    t.textContent = tr(nome); i.type = 'range'; i.min = -100; i.max = 100; i.value = busto.ricetta[chiave]; i.dataset.k = chiave;
    i.addEventListener('input', () => {
      if (!busto.trascina) { bustoRicorda(); busto.trascina = true; }
      busto.ricetta[chiave] = +i.value; bustoRidipingi();
    });
    i.addEventListener('change', () => { busto.trascina = false; bustoPannello(); });
    riga.append(t, i); box.append(riga);
  }
  if (s.caselle) {
    const griglia = mk('div', 'buCaselle');
    for (const [chiave, nome] of s.caselle) {
      const riga = mk('label'), i = mk('input'), t = mk('span');
      i.type = 'checkbox'; i.checked = busto.ricetta[chiave]; i.dataset.k = chiave; t.textContent = tr(nome);
      i.addEventListener('change', () => bustoCambia({ [chiave]: i.checked }));
      riga.append(i, t); griglia.append(riga);
    }
    box.append(griglia);
  }
  for (const [chiave, nome, lista] of s.colori || []) {
    titolo(nome);
    const riga = mk('div', 'buColori');
    lista.forEach((c, n) => {
      const b = mk('button', busto.ricetta[chiave] === c ? 'on' : ''); b.type = 'button'; b.style.background = c; b.dataset.k = chiave + c;
      b.title = tr('Colore {n}', { n: n + 1 }); b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', busto.ricetta[chiave] === c);
      b.addEventListener('click', () => bustoCambia({ [chiave]: c }));
      riga.append(b);
    });
    const altro = mk('input'); altro.type = 'color'; altro.value = busto.ricetta[chiave]; altro.title = tr('Altro colore'); altro.setAttribute('aria-label', altro.title);
    altro.addEventListener('change', () => bustoCambia({ [chiave]: altro.value }));
    riga.append(altro); box.append(riga);
  }
  box.scrollTop = su;
  if (fuoco) box.querySelector(`[data-k="${fuoco}"]`)?.focus({ preventScroll: true });
}

function bustoLinguette() {
  $('buLinguette').replaceChildren(...BUSTO_SCHEDE.map((s, n) => {
    const b = mk('button', n === busto.scheda ? 'on' : ''); b.type = 'button'; b.textContent = tr(s.nome);
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', n === busto.scheda);
    b.addEventListener('click', () => {
      busto.scheda = n; bustoLinguette(); $('buPannello').scrollTop = 0; bustoPannello();
      $('buLinguette').children[n].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    return b;
  }));
}

// quante volte «a caso» lascia vuoto un pezzo che di solito non c'è
const BUSTO_VUOTI = { cicatrice: ['nessuna', .8], pittura: ['nessuna', .85], volto: ['niente', .85], copricapo: ['nessuno', .55], oggetto: ['nessuno', .5] };

/** A caso: tutto il personaggio, o solo le voci di una linguetta. La cornice resta quella scelta
    (di solito dice chi è amico e chi no), salvo chiederlo dalla sua linguetta. */
function bustoCaso(scheda) {
  const uno = l => l[Math.floor(Math.random() * l.length)];
  const po = () => Math.round((Math.random() - .5) * 90);
  const schede = scheda ? [scheda] : BUSTO_SCHEDE.filter(s => !s.pronti && s.nome !== 'Cornice e sfondo');
  let r = { ...busto.ricetta };
  if (!scheda) {
    r = bustoSpecie(uno(Object.keys(BUSTO.specie)), { ...BUSTO_BASE, cornice: r.cornice, bordo: r.bordo });
    r.motivo = uno(Object.keys(BUSTO.sfondo)); r.sfondo = uno(BUSTO_FONDI);
  }
  const suoi = BUSTO.specie[r.specie].dati;
  for (const s of schede) {
    for (const c of s.scelte || []) {
      const k = c.chiave;
      // nel personaggio intero quello che la specie porta con sé resta (corna, zanne, orecchie…)
      if (!scheda && (k === 'specie' || k in suoi || k === 'corna' || k === 'zanne' || k === 'orecchie')) continue;
      // tutto a caso: la barba solo ogni tanto, e mai su musi, teschi o ragazzi
      if (!scheda && k === 'barba' && (BUSTO.specie[r.specie].muso || r.eta === 'giovane' || Math.random() < .75)) { r.barba = 'nessuna'; continue; }
      const vuoto = BUSTO_VUOTI[k];
      if (k === 'specie') r = bustoSpecie(uno(Object.keys(BUSTO.specie)), r);
      else r[k] = vuoto && Math.random() < vuoto[1] ? vuoto[0] : uno(bustoVoci(c))[0];
    }
    for (const [k] of s.cursori || []) r[k] = Math.max(-100, Math.min(100, (scheda ? 0 : suoi[k] || 0) + po()));
    for (const [k, , lista] of s.colori || []) if (scheda || (!(k in suoi) && k !== 'colPittura')) r[k] = uno(k === 'pelle' && !scheda ? lista.slice(0, 7) : lista);
    for (const [k] of s.caselle || []) r[k] = suoi[k] ?? Math.random() < .15;
    if (s.eta) r.eta = uno(['giovane', 'adulto', 'adulto', 'anziano']);
  }
  bustoCambia(r);
}

/** Apre il creatore. `url`: un busto già fatto da riprendere. `onDone` riceve l'immagine salvata. */
async function openBusto({ url, name, onDone } = {}) {
  const prima = url ? await bustoLeggi(url) : null;
  if (url && !prima) { setStatus('⟦crossMark⟧ ' + tr('Questa immagine non è un busto che si possa modificare.')); return; }
  busto.ricetta = prima || { ...BUSTO_BASE };
  busto.prima = []; busto.scheda = 0; busto.trascina = false; busto.onDone = onDone || null;
  $('buAnnulla').disabled = true; $('buErrore').textContent = '';
  $('buNome').value = (name || '').replace(BUSTO_NOME, '').replace(/\.[^.]+$/, '').slice(0, 24);
  bustoLinguette(); bustoDipingi(); bustoPannello();
  buDlg.showModal();
}

$('buCaso').addEventListener('click', () => bustoCaso());
$('buAnnulla').addEventListener('click', () => {
  const r = busto.prima.pop();
  if (!r) return;
  busto.ricetta = r; $('buAnnulla').disabled = !busto.prima.length;
  bustoDipingi(); bustoPannello();
});
$('buChiudi').addEventListener('click', () => buDlg.close());
$('buLascia').addEventListener('click', () => buDlg.close());
$('buNome').addEventListener('keydown', e => { if (e.key === 'Enter') $('buSalva').click(); });

$('buSalva').addEventListener('click', async () => {
  const btn = $('buSalva'); btn.disabled = true; $('buErrore').textContent = '';
  try {
    const lato = settings.resToken ? Math.min(settings.resToken, 1024) : 512;
    const nome = $('buNome').value.trim() || tr('segnalino');
    let blob = await bustoFile(busto.ricetta, lato), rec;
    const giocatore = typeof NET !== 'undefined' && NET.on && typeof isMaster === 'function' && !isMaster();
    const file = nome + '.busto.' + (blob.type === 'image/webp' ? 'webp' : 'png');
    if (giocatore) {
      // un giocatore non scrive tra le immagini di tutti: il segnalino se lo porta dentro al dato
      if (blob.size > 220 * 1024) blob = await bustoFile(busto.ricetta, 384);
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      rec = { url, name: file, baked: true };
    } else {
      try { await store.addFolder(TOKEN_FOLDER); } catch { /* esiste già */ }
      rec = await store.add(file, TOKEN_FOLDER, blob);
      rec.baked = true;
      await reload();
    }
    buDlg.close();
    if (busto.onDone) busto.onDone(rec, nome);
  } catch (err) {
    IC.rich($('buErrore'), '⟦crossMark⟧ ' + err.message);
  } finally { btn.disabled = false; }
});

// ---------- Aggancio al resto dell'applicazione ----------
// Nello strumento segnalini: crea un busto nuovo, o riprende quello scelto.
$('tkBusto').addEventListener('click', () => {
  const suo = tok.img && bustoE(tok.img);
  openBusto({
    url: suo ? tok.img.url : null, name: suo ? tok.img.name : tok.name,
    onDone: (rec, nome) => {
      tok.img = rec; tok.baked = true;
      if (!$('tkName').value.trim() && nome !== tr('segnalino')) { tok.name = $('tkName').value = nome; }
      refreshTok();
    }
  });
});

// Un giocatore in rete cambia il busto di un suo personaggio: diventa l'immagine della scheda, e il
// server la passa a tutti i segnalini collegati a quella scheda.
async function bustoMio(s, url, nome) {
  try {
    const blob = await (await fetch(url)).blob(), buf = new Uint8Array(await blob.arrayBuffer());
    const hash = toHex(await crypto.subtle.digest('SHA-256', buf));
    if (!NET.assetKnown.has(hash) && !await netPutAsset(hash, buf, blob.type, nome)) throw new Error();
    NET.assetKnown.add(hash);
    setSheetIcon(s, { url: netAssetUrl(hash), gid: hash });
  } catch { netSay('Non sono riuscito a mandare l\'immagine: gli altri vedranno l\'icona di prima.', 'warn'); }
}

/** Chi può cambiare il busto di un segnalino: il master sempre; un giocatore in rete solo il suo personaggio. */
function bustoPuoModificare(el) {
  if (typeof NET === 'undefined' || !NET.on || isMaster()) return true;
  const s = sheets.find(x => x.id === el.dataset.sheet);
  return !!s && schedaMia(s) && can('uploadTokenImage');
}

// Dal menu di un segnalino sulla mappa.
function bustoModifica(el) {
  const img = el.querySelector(':scope > img');
  if (!img) return;
  openBusto({
    url: img.getAttribute('src'), name: el.dataset.name || '',
    onDone: rec => {
      if (typeof NET !== 'undefined' && NET.on && !isMaster()) {
        const s = sheets.find(x => x.id === el.dataset.sheet);
        if (s) bustoMio(s, rec.url, rec.name);
        return;
      }
      img.src = rec.url;
      el.dataset.aid = rec.id ?? '';
      delete el.dataset.gid;
      delete el.dataset.round; delete el.dataset.ring;
      applyLook(el); scheduleBoardSave();
    }
  });
}
