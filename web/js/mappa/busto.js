// ---------- Creatore di segnalini a busto ----------
// Una finestra dove il personaggio si compone a pezzi (come un identikit) e si aggiusta con i cursori.
// Il risultato è un'immagine tonda già pronta. La «ricetta» del busto viaggia in fondo al file
// dell'immagine, così il segnalino si può riaprire e modificare anche dopo.

const BUSTO_MARCA = '\nLIBRE-BUSTO:';
const BUSTO_NOME = /\.busto(-\d+)?\.(webp|png)$/i;     // così si riconosce tra le immagini, senza aprirle

const BUSTO_PELLI = ['#f2cdb0', '#e8b894', '#d99c74', '#c9855f', '#a86b48', '#8a5a41', '#5e3b2e', '#7d9a5a', '#5f7f6a', '#8d93a8', '#b06a7a'];
const BUSTO_PELI = ['#2a2226', '#4f3326', '#8a3f22', '#b8612a', '#d9a04a', '#e8d49a', '#d9d4dc', '#8f8f96', '#7a2f3a', '#3b5a8a', '#4c7a4a'];
const BUSTO_IRIDI = ['#3f8a7a', '#3f6fb0', '#6b4a2a', '#4c7a3a', '#d8a02a', '#8a4fc0', '#b23a3a', '#7a8088'];
const BUSTO_STOFFE = ['#2f5a46', '#2f4a7a', '#6a2f55', '#8a3030', '#3d3366', '#59403c', '#3a3a42', '#8a6a2a'];
const BUSTO_FONDI = ['#4a5a82', '#2f6a6a', '#8a4638', '#5a4a7a', '#4a6a3a', '#6a6f7a', '#2b2f3a', '#a88a4a'];
const BUSTO_CORNICI = ['#c9973b', '#3f9b62', '#b23a3a', '#3f76c4', '#8a55c4', '#9aa3ad', '#2b2f3a', '#e8e2d2'];

// una linguetta: le scelte (con miniatura), i cursori, i colori, le caselle
const BUSTO_SCHEDE = [
  { nome: 'Specie', scelte: { chiave: 'specie', vedi: [170, 90, 660], voci: [['umano', 'Umano'], ['elfo', 'Elfo'], ['nano', 'Nano'], ['orco', 'Orco']] },
    colori: [['pelle', 'Pelle', BUSTO_PELLI]] },
  { nome: 'Viso', scelte: { chiave: 'viso', vedi: [230, 150, 540], voci: [['ovale', 'Ovale'], ['squadrato', 'Squadrato'], ['affilato', 'Affilato']] },
    cursori: [['visoLargo', 'Larghezza'], ['mento', 'Mento']] },
  { nome: 'Occhi', scelte: { chiave: 'occhi', vedi: [340, 305, 320], voci: [['mandorla', 'A mandorla'], ['tondi', 'Tondi'], ['stretti', 'Stretti']] },
    cursori: [['occhiGrandi', 'Grandezza'], ['occhiDistanza', 'Distanza'], ['occhiAltezza', 'Altezza'], ['sopraccigli', 'Sopracciglia']],
    colori: [['colOcchi', 'Colore', BUSTO_IRIDI]] },
  { nome: 'Naso', scelte: { chiave: 'naso', vedi: [395, 370, 210], voci: [['dritto', 'Dritto'], ['piccolo', 'Piccolo'], ['largo', 'Largo'], ['aquilino', 'Aquilino']] },
    cursori: [['nasoGrande', 'Grandezza'], ['nasoLargo', 'Larghezza'], ['nasoAltezza', 'Altezza']] },
  { nome: 'Bocca', scelte: { chiave: 'bocca', vedi: [395, 440, 210], voci: [['calma', 'Calma'], ['sorriso', 'Sorriso'], ['broncio', 'Broncio']] },
    cursori: [['boccaLarga', 'Larghezza'], ['boccaAltezza', 'Altezza']] },
  { nome: 'Capelli', scelte: { chiave: 'capelli', vedi: [170, 90, 660], voci: [['nessuno', 'Rasato'], ['corti', 'Corti'], ['lunghi', 'Lunghi'], ['treccia', 'Con treccia']] },
    colori: [['colCapelli', 'Colore', BUSTO_PELI]] },
  { nome: 'Barba', scelte: { chiave: 'barba', vedi: [280, 320, 440], voci: [['nessuna', 'Nessuna'], ['baffi', 'Baffi'], ['corta', 'Corta'], ['lunga', 'Lunga']] },
    colori: [['colCapelli', 'Colore', BUSTO_PELI]] },
  { nome: 'Vestiti', scelte: { chiave: 'vestito', vedi: [150, 420, 700], voci: [['corazza', 'Corazza'], ['veste', 'Veste da mago'], ['tunica', 'Tunica']] },
    colori: [['colVestito', 'Colore', BUSTO_STOFFE]] },
  { nome: 'Accessori', caselle: [['cicatrice', 'Cicatrice'], ['benda', 'Benda sull\'occhio'], ['orecchino', 'Orecchino'], ['cerchietto', 'Cerchietto']] },
  { nome: 'Cornice', colori: [['cornice', 'Cornice', BUSTO_CORNICI], ['sfondo', 'Sfondo', BUSTO_FONDI]] }
];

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
    const coda = new TextDecoder().decode(b.subarray(Math.max(0, b.length - 2000)));
    const i = coda.lastIndexOf(BUSTO_MARCA);
    return i < 0 ? null : bustoPulisci(JSON.parse(coda.slice(i + BUSTO_MARCA.length)));
  } catch { return null; }
}

/** Vero se quel segnalino (o quell'immagine) è nato qui: serve per offrire «Modifica il busto». */
function bustoE({ url, name, id }) {
  if (name && BUSTO_NOME.test(name)) return true;
  if (url && !url.startsWith('data:') && BUSTO_NOME.test(url.split('?')[0])) return true;   // sulla mappa resta l'indirizzo dell'immagine
  if (id != null && id !== '') { const it = data.items.find(x => String(x.id) === String(id)); if (it) return BUSTO_NOME.test(it.name); }
  if (url && url.startsWith('data:image/')) {
    try { return atob(url.slice(url.indexOf(',') + 1)).includes(BUSTO_MARCA); } catch { return false; }
  }
  return false;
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
        <button type="button" id="buCaso" class="btn ghost">A caso</button>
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

// una specie porta con sé le sue misure; il resto (capelli, vestiti, colori…) resta com'è
function bustoSpecie(specie) {
  const b = BUSTO_BASE;
  return { specie, pelle: b.pelle, viso: b.viso, visoLargo: 0, mento: 0, naso: b.naso, nasoGrande: 0, sopraccigli: 0, ...BUSTO_SPECIE[specie].dati };
}

function bustoPannello() {
  const s = BUSTO_SCHEDE[busto.scheda], box = $('buPannello'), su = box.scrollTop;
  const fuoco = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  box.replaceChildren();
  const titolo = t => box.append(mk('h4', '', esc(tr(t))));
  if (s.scelte) {
    const { chiave, voci, vedi } = s.scelte, griglia = mk('div', 'buScelte');
    for (const [val, nome] of voci) {
      const b = mk('button', busto.ricetta[chiave] === val ? 'on' : ''); b.type = 'button'; b.dataset.k = chiave + val;
      b.setAttribute('aria-pressed', busto.ricetta[chiave] === val);
      const cambi = chiave === 'specie' ? bustoSpecie(val) : { [chiave]: val };
      const img = bustoDisegna({ ...busto.ricetta, ...cambi }, 144, { ritaglio: vedi });
      const scritta = mk('span'); scritta.textContent = tr(nome);
      b.append(img, scritta);
      b.addEventListener('click', () => { if (busto.ricetta[chiave] !== val) bustoCambia(cambi); });
      griglia.append(b);
    }
    box.append(griglia);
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

/** Un personaggio a caso: la cornice resta quella scelta (di solito dice chi è amico e chi no). */
function bustoCaso() {
  const uno = l => l[Math.floor(Math.random() * l.length)];
  const scelte = k => uno(BUSTO_SCHEDE.find(s => s.scelte?.chiave === k).scelte.voci)[0];
  const po = () => Math.round((Math.random() - .5) * 90);
  const specie = scelte('specie');
  const r = { ...busto.ricetta, ...bustoSpecie(specie) };
  for (const k of ['viso', 'occhi', 'naso', 'bocca', 'capelli', 'barba', 'vestito']) r[k] = scelte(k);
  for (const k of ['visoLargo', 'mento', 'nasoGrande', 'sopraccigli']) r[k] = Math.max(-100, Math.min(100, r[k] + po()));
  for (const k of ['occhiGrandi', 'occhiDistanza', 'occhiAltezza', 'nasoLargo', 'nasoAltezza', 'boccaLarga', 'boccaAltezza']) r[k] = po();
  if (specie !== 'orco') r.pelle = uno(BUSTO_PELLI.slice(0, 7));
  r.colCapelli = uno(BUSTO_PELI); r.colOcchi = uno(BUSTO_IRIDI); r.colVestito = uno(BUSTO_STOFFE); r.sfondo = uno(BUSTO_FONDI);
  for (const k of ['cicatrice', 'benda', 'orecchino', 'cerchietto']) r[k] = Math.random() < .15;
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

$('buCaso').addEventListener('click', bustoCaso);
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

// Dal menu di un segnalino sulla mappa.
function bustoModifica(el) {
  const img = el.querySelector(':scope > img');
  if (!img) return;
  openBusto({
    url: img.getAttribute('src'), name: el.dataset.name || '',
    onDone: rec => {
      img.src = rec.url;
      el.dataset.aid = rec.id ?? '';
      delete el.dataset.gid;
      delete el.dataset.round; delete el.dataset.ring;
      applyLook(el); scheduleBoardSave();
    }
  });
}
