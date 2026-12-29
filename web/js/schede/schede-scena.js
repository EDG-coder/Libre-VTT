// ---------- Schede di tutte le scene e schede della scena ----------
// La scheda «Schede» ha due lati: «Tutte le scene» (le schede di sempre) e «Questa scena». Le schede
// restano tutte nello stesso elenco `sheets`: quelle di una scena hanno in più `scena` (l'id della scena),
// così salvataggio, segnalini, rete ed esportazione non cambiano e passare da un lato all'altro non tocca
// i dati. Anche le cartelle delle schede stanno ciascuna sul suo lato (`scena` sulla cartella).
// Una scena eliminata non porta via niente: le sue schede e cartelle tornano in «Tutte le scene»
// (e con «Annulla» tornano alla scena).
// Il lato c'è solo per chi conduce o gioca da solo: un giocatore vede le sue schede come sempre.
const CHIAVE_LATO = 'libre-schede-lato';
let latoScelto = '';
try { latoScelto = localStorage.getItem(CHIAVE_LATO) === 'scena' ? 'scena' : ''; } catch {}
const latiAttivi = () => typeof isMaster !== 'function' || isMaster();
/** L'id della scena di una scheda (o di una cartella); '' se è di tutte le scene. */
const latoDi = x => (x && x.scena && scenes.some(s => s.id === x.scena) ? x.scena : '');
/** Il lato che si sta guardando: l'id della scena aperta, oppure '' (tutte le scene). */
const latoAttuale = () => (latoScelto && latiAttivi() && cur ? cur.id : '');
const nelLato = x => !latiAttivi() || latoDi(x) === latoAttuale();
/** Una scheda appena creata (o importata) va sul lato che si sta guardando. */
function schedaNelLato(s) {
  const l = latoAttuale();
  if (l) s.scena = l; else delete s.scena;
  return s;
}
function mostraLato(v) {
  latoScelto = v ? 'scena' : '';
  try { localStorage.setItem(CHIAVE_LATO, latoScelto); } catch {}
  renderSheetList();
}
function salvaLato() { renderSheetList(); scheduleSheets(); scheduleBoardSave(); }
/** Sposta una scheda sull'altro lato: i dati e i segnalini collegati restano quelli. */
function spostaSchedaLato(id, inScena) {
  const s = sheets.find(x => x.id === id); if (!s || !latiAttivi()) return;
  const dove = inScena ? cur.id : '';
  if (latoDi(s) === dove) return;
  if (typeof cartellaSchedaTolta === 'function') cartellaSchedaTolta(id);
  if (dove) s.scena = dove; else delete s.scena;
  salvaLato();
  setStatus(dove ? tr('«{n}» ora è tra le schede di questa scena.', { n: s.name }) : tr('«{n}» ora è in «Tutte le scene».', { n: s.name }));
}
/** Una copia sull'altro lato, con i dati di adesso: da lì in poi le due schede vanno ognuna per conto suo. */
function copiaSchedaLato(id, inScena) {
  const s = sheets.find(x => x.id === id); if (!s || !latiAttivi()) return;
  const c = JSON.parse(JSON.stringify(s));
  c.id = uid(); delete c.owner; delete c._access;
  if (c.f) delete c.f.party;                       // due copie nel party metterebbero due volte il personaggio
  if (inScena) c.scena = cur.id; else delete c.scena;
  sheets.push(c); salvaLato();
  if (typeof onSheetCreated === 'function') onSheetCreated(c);
  setStatus(inScena ? tr('Copia di «{n}» tra le schede di questa scena.', { n: s.name }) : tr('Copia di «{n}» in «Tutte le scene».', { n: s.name }));
}
/** Le voci per il menu di una scheda. */
function menuLatoScheda(id) {
  const s = sheets.find(x => x.id === id);
  if (!s || !latiAttivi()) return [];
  return latoDi(s)
    ? [{ label: tr('⟦clapperBoard⟧ Sposta in «Tutte le scene»'), fn: () => spostaSchedaLato(id, false) }, { label: tr('Copia in «Tutte le scene»'), fn: () => copiaSchedaLato(id, false) }]
    : [{ label: tr('⟦clapperBoard⟧ Sposta in questa scena'), fn: () => spostaSchedaLato(id, true) }, { label: tr('Copia in questa scena'), fn: () => copiaSchedaLato(id, true) }];
}
/** Scena duplicata: la copia ha le sue schede e cartelle, e i suoi segnalini puntano a quelle. */
function schedeScenaCopia(da, nuova) {
  const mappa = new Map(), fatte = [];
  for (const s of sheets.filter(x => x.scena === da && !x.owner)) {   // quelle di un giocatore restano una sola
    const c = JSON.parse(JSON.stringify(s));
    c.id = uid(); c.scena = nuova.id; delete c._access;
    if (c.f) delete c.f.party;
    mappa.set(s.id, c.id); fatte.push(c);
  }
  const st = cartelleSchede(), cartelle = st.cartelle.filter(c => c.scena === da), idC = new Map(cartelle.map(c => [c.id, uid()]));
  for (const c of cartelle) st.cartelle.push({ ...c, id: idC.get(c.id), padre: idC.get(c.padre) || null, scena: nuova.id });
  for (const [vecchia, copia] of mappa) { const d = idC.get(st.dove[vecchia]); if (d) st.dove[copia] = d; }
  for (const p of nuova.photos || []) if (mappa.has(p.sheet)) p.sheet = mappa.get(p.sheet);
  if (!fatte.length && !cartelle.length) return;
  sheets.push(...fatte); salvaLato();
  if (typeof onSheetCreated === 'function') fatte.forEach(onSheetCreated);
}

// ---------- La levetta ----------
$('sheetNew').closest('.row').insertAdjacentHTML('beforebegin',
  '<div id="schedeLato" class="seg" role="group" aria-label="Quali schede vedere"><button type="button" data-lato="">Tutte le scene</button><button type="button" data-lato="scena">Questa scena</button></div><p class="note" id="schedeLatoNota" hidden></p>');
for (const b of $('schedeLato').querySelectorAll('button')) {
  b.addEventListener('click', () => mostraLato(b.dataset.lato));
  // col mouse: una scheda lasciata sull'altro lato ci si sposta
  b.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('application/x-sheet')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; b.classList.add('sopra'); } });
  b.addEventListener('dragleave', () => b.classList.remove('sopra'));
  b.addEventListener('drop', e => {
    e.preventDefault(); b.classList.remove('sopra');
    const id = e.dataTransfer.getData('application/x-sheet');
    if (id) spostaSchedaLato(id, !!b.dataset.lato);
  });
}
function disegnaLato() {
  const si = latiAttivi(), l = latoAttuale(), bar = $('schedeLato'), nota = $('schedeLatoNota');
  bar.hidden = !si;
  bar.classList.toggle('scena', !!l);
  for (const b of bar.querySelectorAll('button')) {
    const on = !!b.dataset.lato === !!l;
    b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
  }
  nota.hidden = !l;
  if (l) nota.textContent = tr('Schede di «{n}»: cambiando scena vedi quelle dell\'altra.', { n: cur.name });
}
let latoChiave = '';
/** Chiamata quando cambia la scena (o il suo nome, o quante sono). */
function schedeLatoAggiorna() {
  const k = cur ? cur.id + '|' + cur.name + '|' + scenes.length : '';
  if (k === latoChiave) return;
  latoChiave = k;
  if (sheetsReady) renderSheetList();
}
if (sheetsReady) renderSheetList(); else disegnaLato();
