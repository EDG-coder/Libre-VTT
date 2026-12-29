// ---------- Schede (personaggi) ----------
// Si appoggia a script.js (stesse variabili globali): addChat, rnd, createPhoto, persist, settings, ecc.
let sheets = [], sheetsReady = false, sheetsTimer = 0;

const scheduleSheets = () => {
  if (!sheetsReady) return;
  clearTimeout(sheetsTimer);
  sheetsTimer = setTimeout(() => { sheetsTimer = 0; persist.save('sheets', sheets); }, 400);
};
addEventListener('pagehide', () => { if (sheetsTimer) { clearTimeout(sheetsTimer); persist.save('sheets', sheets, true); } });

async function loadSheets() {
  const saved = await persist.load('sheets');
  sheets = Array.isArray(saved) ? saved : [];
  sheetsReady = true;
  renderSheetList();
}

// ---------- Tiri rapidi: "2d6+3", "1d20-1", "1d8+1d6+2", "2d20kh1" ----------
// Stessa grammatica del server di gioco (game-server.js): quando si gioca in rete tira lui,
// da soli tira questa. «khN»/«klN» = tieni i N più alti / più bassi (vantaggio, svantaggio, 4d6kh3).
const DTERM = '(?:\\d*d\\d+(?:k[hl]\\d+)?|\\d+)';
const DEXPR_RE = new RegExp('^[+-]?' + DTERM + '(?:[+-]' + DTERM + ')*$');
function parseExpr(str) {
  const s = String(str || '').replace(/\s+/g, '').toLowerCase();
  if (s.length > 80 || !DEXPR_RE.test(s)) return null;
  const rolls = [], drop = []; let mod = 0, sides = 0, mixed = false, count = 0, adv = ''; const fc = [];
  for (const tkn of s.match(new RegExp('[+-]?' + DTERM, 'g'))) {
    const neg = tkn[0] === '-', body = tkn.replace(/^[+-]/, '');
    const dm = body.match(/^(\d*)d(\d+)(?:k([hl])(\d+))?$/);
    if (dm) {
      const cnt = parseInt(dm[1] || '1', 10), faces = parseInt(dm[2], 10);
      if (!(cnt >= 1 && cnt <= 100) || !(faces >= 2 && faces <= 1000)) return null;
      if ((count += cnt) > 200) return null;
      if (sides && sides !== faces) mixed = true;
      sides = faces;
      const start = rolls.length, vals = [];
      for (let i = 0; i < cnt; i++) { const v = rnd(faces); vals.push(v); rolls.push((neg ? -1 : 1) * v); fc.push(faces); }
      if (dm[3]) {
        const k = parseInt(dm[4], 10);
        if (!(k >= 1 && k <= cnt)) return null;
        const hi = dm[3] === 'h';
        const order = vals.map((_, i) => i).sort((a, b) => (hi ? vals[b] - vals[a] : vals[a] - vals[b]) || a - b);
        for (const i of order.slice(k)) drop.push(start + i);
        if (faces === 20 && cnt === 2 && k === 1 && !adv) adv = hi ? 'adv' : 'dis';
      }
    } else {
      const v = parseInt(body, 10);
      if (!(v >= 0 && v <= 10000)) return null;
      mod += (neg ? -1 : 1) * v;
    }
  }
  if (!rolls.length || Math.abs(mod) > 10000) return null;
  const total = rolls.reduce((a, b, i) => drop.includes(i) ? a : a + b, 0) + mod;
  const out = { rolls, mod, sides: mixed ? 0 : sides, total };
  if (mixed) out.fc = fc;                                           // le facce di ogni dado (servono ai dadi 3D)
  if (drop.length) out.drop = drop.sort((a, b) => a - b);
  if (adv) out.adv = adv;
  return out;
}
/** Tira e scrive in chat. Vantaggio/svantaggio e «segreto» vengono dai pulsanti dei dadi. */
function rollExpr(expr, label) {
  const d = diceApply(expr);
  const r = parseExpr(d.expr);
  if (!r) return false;
  const m = { kind: 'roll', label: label || String(expr).replace(/\s+/g, ''), ...r };
  if (d.secret) m.secret = true;
  if (d.cieco) m.cieco = true;
  if (window.tiroDoppio && r.rolls && r.rolls.length === 2) m.doppio = true;
  if (window.tiroCritico >= 15 && window.tiroCritico <= 19) m.crit = window.tiroCritico;
  if (window.tiroRif) m.rif = { ...window.tiroRif };
  if (d.d3) m.d3 = true;                                  // dadi 3D: solo l'animazione, il risultato è già in m
  addChat(m);
  diceShowLast(m);
  if (m.d3 && window.Dadi3D) Dadi3D.mostra(m, true);
  return m;
}
// in chat: /r 2d6+3  (oppure /roll ...)
// «/w Nome testo» (o /w "Nome con spazi" testo): un sussurro. Lo vedono solo chi lo riceve e chi
// conduce; il nome si cerca fra chi è nella sessione (anche con gli spazi: vince il più lungo).
function sussurro(text) {
  const m = /^\/(?:w|whisper|s|sussurra)\s+([\s\S]+)$/i.exec(text);
  if (!m) return false;
  const inRete = typeof NET !== 'undefined' && NET.on;
  if (!inRete) { addChat({ kind: 'text', text: tr('I sussurri servono quando giochi in rete: da solo non c\'è nessuno a cui sussurrare.') }); return true; }
  let resto = m[1].trim(), a = '';
  const q = /^["«]([^"»]+)["»]\s*([\s\S]*)$/.exec(resto);
  if (q) { a = q[1].trim(); resto = q[2]; }
  else {
    const nomi = (NET.players || []).map(p => String(p.name || '').trim()).filter(Boolean).concat('master', 'gm')
      .sort((x, y) => y.length - x.length);
    const low = resto.toLowerCase();
    a = nomi.find(n => low.startsWith(n.toLowerCase()) && /^(\s|$)/.test(resto.slice(n.length))) || resto.split(/\s+/)[0];
    resto = resto.slice(a.length);
  }
  resto = resto.trim();
  if (!a || !resto) { addChat({ kind: 'text', text: tr('Per sussurrare scrivi: /w Nome messaggio') }); return true; }
  addChat({ kind: 'text', text: resto, to: a });
  return true;
}
function chatCommand(text) {
  if (window.COMANDI_CHAT && COMANDI_CHAT.esegui(text)) return true;
  if (sussurro(text)) return true;
  const m = text.match(/^\/(?:r|roll)\s+(.+)$/i);
  if (!m) return false;
  // «/r 1d20+3 3d»: l'attributo «3d» in fondo fa rotolare i dadi 3D solo per questo tiro
  const t3 = /^(.*\S)\s+(?:-{0,2}3d)$/i.exec(m[1]);
  const espr = t3 ? t3[1] : m[1];
  window.tiro3dUna = !!t3;
  try { if (!rollExpr(espr)) addChat({ kind: 'text', text: 'Tiro non valido: ' + espr }); }
  finally { window.tiro3dUna = false; }
  return true;
}

// ---------- Aspetto delle schede (impostazioni) ----------
const SH_PRESETS = {
  parchment: { bg: '#f2e6c9', fg: '#3b2a14', line: '#c9b385', soft: '#e6d6ad', accent: '#8b1e1e', font: 'serif' },
  dark:      { bg: '#1a1d26', fg: '#e8ecf3', line: '#2e3446', soft: '#242a38', accent: '#7c5cff', font: 'sans' },
  light:     { bg: '#ffffff', fg: '#1b2230', line: '#cbd3e1', soft: '#eef1f6', accent: '#2f6fdc', font: 'sans' },
  night:     { bg: '#0e1a2b', fg: '#d6e4ff', line: '#24405f', soft: '#16293f', accent: '#3ad0ff', font: 'sans' }
};
const SH_FONTS = { serif: 'Georgia, "Times New Roman", serif', sans: 'system-ui, -apple-system, "Segoe UI", sans-serif' };
const onColor = hex => {            // testo chiaro o scuro sopra il colore principale
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#14110a' : '#ffffff';
};
function applySheetStyle() {
  const st = settings.sheetStyle, p = SH_PRESETS[st.preset] || SH_PRESETS.parchment, r = document.documentElement.style;
  const accent = /^#[0-9a-f]{6}$/i.test(st.accent) ? st.accent : p.accent;
  r.setProperty('--sh-bg', p.bg); r.setProperty('--sh-fg', p.fg); r.setProperty('--sh-line', p.line); r.setProperty('--sh-soft', p.soft);
  r.setProperty('--sh-accent', accent); r.setProperty('--sh-on', onColor(accent));
  const scura = onColor(p.bg) === '#ffffff';
  r.setProperty('--sh-scheme', scura ? 'dark' : 'light');   // campi, tendine e barre di scorrimento del colore della scheda
  r.setProperty('--sh-field', scura ? 'rgba(0, 0, 0, .25)' : 'rgba(255, 255, 255, .35)');   // il fondo dei campi: più chiaro sulla carta, più scuro sugli stili scuri
  r.setProperty('--sh-font', SH_FONTS[st.font] || SH_FONTS[p.font]);
  r.setProperty('--sh-scale', (st.scale || 100) / 100);
}
function syncSheetForm() {
  const st = settings.sheetStyle, p = SH_PRESETS[st.preset] || SH_PRESETS.parchment;
  $('shPreset').value = st.preset; $('shFont').value = st.font;
  $('shAccent').value = /^#[0-9a-f]{6}$/i.test(st.accent) ? st.accent : p.accent;
  $('shScale').value = st.scale; $('shScaleOut').textContent = st.scale;
  $('shClose').value = settings.sheetClose; $('unitSel').value = settings.unit;
}
const styleChanged = () => { applySheetStyle(); syncSheetForm(); scheduleBoardSave(); };
$('shPreset').addEventListener('change', e => { const st = settings.sheetStyle; st.preset = e.target.value; st.font = SH_PRESETS[st.preset].font; st.accent = ''; styleChanged(); });
$('shFont').addEventListener('change', e => { settings.sheetStyle.font = e.target.value; styleChanged(); });
$('shAccent').addEventListener('input', e => { settings.sheetStyle.accent = e.target.value; styleChanged(); });
$('shAccentReset').addEventListener('click', () => { settings.sheetStyle.accent = ''; styleChanged(); });
$('shScale').addEventListener('input', e => { settings.sheetStyle.scale = +e.target.value; styleChanged(); });
$('shClose').addEventListener('change', e => { settings.sheetClose = e.target.value === 'dot' ? 'dot' : 'x'; refreshControls(); scheduleBoardSave(); });
$('unitSel').addEventListener('change', e => { settings.unit = e.target.value; scheduleBoardSave(); });

// ---------- Icone ----------
const iconCache = new Map();
function makeIcon(s) {                       // pallino colorato con l'iniziale, se la scheda non ha un'immagine
  const key = s.id + ([...s.name.trim()][0] || '?');
  if (!iconCache.has(key)) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), hue = [...s.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360;
    x.fillStyle = `hsl(${hue} 55% 42%)`; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.font = '700 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText((s.name.trim()[0] || '?').toUpperCase(), 64, 68);
    iconCache.set(key, c.toDataURL('image/webp', 0.8));
  }
  return iconCache.get(key);
}
const iconOf = s => resolveUrl(s.icon) || makeIcon(s);

function pickAsset(cb) {                     // finestra con le immagini degli assets
  const dlg = $('pickDialog'), pg = $('pickGrid');
  if (!data.items.length) pg.textContent = 'Nessuna immagine: caricane una nella scheda Immagini.';
  else pg.replaceChildren(...data.items.map(a => {
    const b = document.createElement('button'), im = new Image();
    b.type = 'button'; b.title = a.name; im.src = a.url; im.alt = a.name; b.append(im);
    b.addEventListener('click', () => { dlg.close(); cb(a); });
    return b;
  }));
  dlg.showModal();
}
function setSheetIcon(s, a) {
  s.icon = a.gid ? { url: a.url, gid: a.gid } : { url: a.url, aid: a.id };
  renderSheetList(); wins.get(s.id) && refreshWinIcon(wins.get(s.id));
  scheduleSheets();
  if (typeof onSheetIcon === 'function') onSheetIcon(s);     // in partita l'icona nuova va anche agli altri
}

// ---------- Nuova scheda ----------
document.body.insertAdjacentHTML('beforeend', IC.h(`
<dialog id="sheetDialog"><form method="dialog" id="sheetForm">
  <h3>Nuova scheda</h3>
  <label class="field">Nome <input id="sheetNameIn" type="text" maxlength="40" autocomplete="off"></label>
  <fieldset class="types"><legend>Modello</legend>
    <label class="opt"><input type="radio" name="tpl" value="standard" checked> Standard · scheda 5e a tre pagine (SRD)</label>
    <label class="opt"><input type="radio" name="tpl" value="dnd5e"> Open · 5ª edizione (SRD)</label>
    <label class="opt"><input type="radio" name="tpl" value="simple"> Open · Semplice (solo testo)</label>
  </fieldset>
  <div class="dialogBtns"><button type="button" id="sheetImport" class="btn ghost" title="Una scheda salvata prima in un file (anche da un'altra partita)">⟦openFileFolder⟧ Importa da un file…</button><span style="flex:1"></span><button type="button" id="sheetCancel" class="btn ghost">Annulla</button><button type="submit" class="btn">Crea</button></div>
</form></dialog>
<dialog id="pickDialog"><h3>Scegli l'icona (il segnalino)</h3><div id="pickGrid"></div>
  <div class="dialogBtns"><button type="button" id="pickCancel" class="btn ghost">Annulla</button></div></dialog>`));

function newSheet(name, tpl) {
  const f = {};
  if (tpl === 'dnd5e' || tpl === 'standard') Object.assign(f, { level: '1', str: '10', dex: '10', con: '10', int: '10', wis: '10', cha: '10', speed: settings.unit === 'm' ? '9 m' : '30 ft' });
  if (tpl === 'generica' && typeof SISTEMA !== 'undefined' && SISTEMA.dati) { f.level = '1'; for (const c of SISTEMA.dati.caratteristiche || []) f[c.id] = '10'; }
  return { id: uid(), name, tpl, icon: null, f };
}
$('sheetNew').addEventListener('click', () => {
  $('sheetNameIn').value = tr('Personaggio') + ' ' + (sheets.length + 1);
  $('sheetNameIn').dataset.proposto = $('sheetNameIn').value;       // per capire se chi importa un PDF ha scritto un nome suo
  $('sheetDialog').showModal(); $('sheetNameIn').select();
});
$('sheetForm').addEventListener('submit', e => {
  e.preventDefault();
  const s = newSheet($('sheetNameIn').value.trim().slice(0, 40) || tr('Personaggio'), $('sheetForm').elements.tpl.value);
  if (typeof schedaNelLato === 'function') schedaNelLato(s);
  sheets.push(s);
  if (typeof cartellaNuovaScheda === 'function') cartellaNuovaScheda(s);
  renderSheetList(); scheduleSheets();
  if (typeof onSheetCreated === 'function') onSheetCreated(s);
  $('sheetDialog').close(); openSheet(s.id);
});
$('sheetCancel').addEventListener('click', () => $('sheetDialog').close());
$('pickCancel').addEventListener('click', () => $('pickDialog').close());

// ---------- Elenco ----------
// Le schede che un giocatore ha tolto dalla sua lista (quelle del master o di altri: non le può cancellare).
// Restano solo su questo dispositivo; «Mostra le nascoste» le rimette.
const schedeNascoste = {
  leggi() { try { return new Set(JSON.parse(localStorage.getItem('libre-schede-nascoste') || '[]')); } catch { return new Set(); } },
  scrivi(set) { try { localStorage.setItem('libre-schede-nascoste', JSON.stringify([...set].slice(-500))); } catch {} }
};
function renderSheetList() {
  const list = $('sheetList');
  if (typeof disegnaLato === 'function') disegnaLato();
  // «Tutte le scene» o «Questa scena» (schede-scena.js)
  const qui = typeof nelLato === 'function' ? sheets.filter(nelLato) : sheets;
  if (!qui.length && !(typeof figlieCartella === 'function' && figlieCartella(null).length)) {
    list.innerHTML = typeof latoAttuale === 'function' && latoAttuale()
      ? '<div class="empty">Nessuna scheda in questa scena. Creane una con «Nuova scheda», o portane una da «Tutte le scene» dal suo menu.</div>'
      : '<div class="empty">Nessuna scheda. Creane una con «Nuova scheda».</div>';
    return;
  }
  const nascoste = schedeNascoste.leggi(), viste = qui.filter(s => !nascoste.has(s.id)), quante = qui.length - viste.length;
  const mostra = document.createElement('button');
  mostra.type = 'button'; mostra.className = 'btn ghost mostraNascoste'; IC.rich(mostra, tr('⟦eye⟧ Mostra le schede nascoste ({n})', { n: quante }));
  mostra.addEventListener('click', () => { schedeNascoste.scrivi(new Set()); renderSheetList(); });
  const riga = s => {
    const d = document.createElement('div'), im = new Image(), nm = document.createElement('span'), sm = document.createElement('small');
    d.className = 'sheetItem'; d.dataset.id = s.id; d.draggable = true; d.title = document.documentElement.classList.contains('ui-touch') ? 'Tocca per aprire, tieni premuto per le altre opzioni' : 'Doppio clic per aprire, trascina sulla mappa per il segnalino';
    im.className = 'sicon'; im.src = iconOf(s); im.alt = ''; im.draggable = false;
    nm.className = 'nm'; nm.textContent = s.name; IC.rich(sm, (nelParty(s) ? '⟦peopleHoldingHands⟧ ' : '') + ({ standard: 'Standard', dnd5e: 'Open 5e', simple: 'Open semplice', mostro: 'Mostro' }[s.tpl] || ''));
    d.append(im, nm, sm);
    d.addEventListener('dblclick', () => openSheet(s.id));
    // copia = segnalino sulla mappa; sposta = in una cartella dell'elenco
    d.addEventListener('dragstart', e => { e.dataTransfer.setData('application/x-sheet', s.id); e.dataTransfer.effectAllowed = 'copyMove'; });
    return d;
  };
  list.replaceChildren(...(typeof alberoSchede === 'function' ? alberoSchede(viste, riga) : viste.map(riga)), ...(quante ? [mostra] : []));
}
function nascondiScheda(id) {
  const n = schedeNascoste.leggi(); n.add(id); schedeNascoste.scrivi(n);
  wins.get(id) && closeWin(wins.get(id));
  renderSheetList();
}
function deleteSheet(id) {
  const s = sheets.find(x => x.id === id);
  if (!s || !confirm(`Eliminare la scheda «${s.name}»?`)) return;
  wins.get(id) && closeWin(wins.get(id));
  sheets = sheets.filter(x => x.id !== id);
  world.querySelectorAll('.photo').forEach(p => { if (p.dataset.sheet === id) delete p.dataset.sheet; });
  if (typeof onSheetDeleted === 'function') onSheetDeleted(id);
  if (typeof cartellaSchedaTolta === 'function') cartellaSchedaTolta(id);
  renderSheetList(); scheduleSheets(); scheduleBoardSave();
}
function duplicateSheet(id) {
  const s = sheets.find(x => x.id === id); if (!s) return;
  const c = JSON.parse(JSON.stringify(s)); c.id = uid(); c.name = (s.name + ' (copia)').slice(0, 40);
  delete c.owner; delete c._access;
  sheets.push(c);
  if (typeof cartellaSchedaCopiata === 'function') cartellaSchedaCopiata(id, c.id); renderSheetList(); scheduleSheets();
  if (typeof onSheetCreated === 'function') onSheetCreated(c);
}
// ---------- Il party ----------
// Una scheda «nel party» (campo f.party, così si salva, si esporta e in partita arriva a tutti come gli
// altri campi): il master la mette in campo con «Piazza il party» (clic destro sulla mappa), e il suo
// segnalino vede e scopre la mappa con la luce dinamica. La segna il master o chi ha la scheda.
const nelParty = s => !!(s && s.f && s.f.party);
const avvisaMappa = (t, k) => (typeof netSay === 'function' ? netSay(t, k) : setStatus(t));
function impostaParty(s, si) {
  if (!s) return;
  s.f = s.f || {};
  if (si) s.f.party = '1'; else delete s.f.party;
  if (typeof schedaCambiata === 'function') schedaCambiata(s); else scheduleSheets();
  renderSheetList();
  if (typeof luceRidisegna === 'function') luceRidisegna();
}
/** Mette in campo i personaggi del party attorno al punto (wx, wy), una casella ciascuno. Chi ha già il
 *  suo segnalino in questa scena (livello Segnalini) lo vede spostato lì; agli altri se ne crea uno. */
function piazzaParty(wx, wy) {
  const party = sheets.filter(nelParty);
  if (!party.length) return avvisaMappa(tr('Nessuna scheda nel party: aggiungile con il clic destro su una scheda o da Avanzate (l\'ingranaggio).'));
  if (layer !== 'tokens') setLayer('tokens');
  const size = grid.show || grid.snap ? grid.size : 60;
  // i posti: il centro e poi in cerchi sempre più larghi, una casella di distanza (con l'aggancio, al centro delle caselle)
  const posti = [], occupato = (x, y) => posti.some(p => Math.hypot(p.x - x, p.y - y) < size * 0.6);
  for (let anello = 0; posti.length < party.length && anello < 12; anello++) {
    const n = anello ? Math.max(6, Math.round(2 * Math.PI * anello)) : 1;
    for (let k = 0; k < n && posti.length < party.length; k++) {
      const a = k / n * 2 * Math.PI;
      let x = wx + Math.cos(a) * anello * size, y = wy + Math.sin(a) * anello * size;
      if (grid.snap) ({ x, y } = cellCentre(x, y));
      if (!occupato(x, y)) posti.push({ x, y });
    }
  }
  const esistenti = [...world.querySelectorAll('.photo')].filter(p => !p._shape && (p.dataset.layer || 'tokens') === 'tokens');
  const messi = [];
  party.forEach((sh, i) => {
    const pos = posti[i] || posti[posti.length - 1];
    let el = esistenti.find(p => p.dataset.sheet === sh.id);
    if (el) {
      el.style.left = pos.x - num(el, 'width') / 2 + 'px'; el.style.top = pos.y - num(el, 'height') / 2 + 'px';
      el.style.zIndex = ++zTop;
    } else {
      el = createPhoto(iconOf(sh), size, size, pos.x - size / 2, pos.y - size / 2, sh.icon && sh.icon.aid, true, 'tokens');
      el.dataset.sheet = sh.id; el.dataset.name = sh.name;
      if (typeof applyLook === 'function') applyLook(el);
    }
    messi.push(el);
  });
  setSelection(messi);
  updateTokenBars(); scheduleBoardSave();
  avvisaMappa(tr('Party piazzato: {n} personaggi.', { n: messi.length }));
}

// In partita un giocatore cancella solo le schede sue; quelle degli altri le può nascondere dalla sua lista.
const sheetItemMenu = id => {
  const s = sheets.find(x => x.id === id), mia = !s || typeof schedaMia !== 'function' || schedaMia(s);
  return [
    { label: '⟦scroll⟧ Apri', fn: () => openSheet(id) },
    ...(s && mia ? [{ label: (nelParty(s) ? '✓ ' : '') + '⟦peopleHoldingHands⟧ Nel party', fn: () => impostaParty(s, !nelParty(s)) }] : []),
    // Standard e Open 5e hanno gli stessi campi: da qui si sceglie come si apre sempre (anche per gli altri);
    // «Vedi come…» nel menu della finestra invece la mostra nell'altro formato solo questa volta
    ...(s && mia && (s.tpl === 'standard' || s.tpl === 'dnd5e') ? [
      { label: (s.tpl === 'standard' ? '✓ ' : '') + '⟦scroll⟧ Mostra come scheda Standard', fn: () => cambiaTipoScheda(s, 'standard') },
      { label: (s.tpl === 'dnd5e' ? '✓ ' : '') + '⟦clipboard⟧ Mostra come scheda Open', fn: () => cambiaTipoScheda(s, 'dnd5e') }
    ] : []),
    { label: '⟦framedPicture⟧ Cambia icona…', fn: () => (typeof scegliIconaScheda === 'function' ? scegliIconaScheda(s) : pickAsset(a => setSheetIcon(s, a))) },
    ...(s && mia && (s.tpl === 'standard' || s.tpl === 'dnd5e') && typeof creaCompleta === 'function' ? [{ label: '⟦compass⟧ Completa con la creazione guidata…', fn: () => creaCompleta(id) }] : []),
    { label: 'Duplica', fn: () => duplicateSheet(id) },
    ...(typeof menuLatoScheda === 'function' ? menuLatoScheda(id) : []),
    ...(typeof menuCartellaPerScheda === 'function' ? menuCartellaPerScheda(id) : []),
    '-', mia ? { label: 'Elimina', danger: true, fn: () => deleteSheet(id) } : { label: '⟦seeNoEvilMonkey⟧ Nascondi dalla mia lista', fn: () => nascondiScheda(id) }
  ];
};

// ---------- Segnalini collegati ----------
// quante caselle di lato occupa un mostro, dalla sua taglia (Grande 2, Enorme 3, Mastodontico 4); gli altri 1
function latoTaglia(s) {
  let t = '';
  try { t = String(JSON.parse(s.f.mz).taglia || '').toLowerCase(); } catch {}
  return /^(mastodont|gargantu)/.test(t) ? 4 : /^(enorme|huge)/.test(t) ? 3 : /^(grande|large)/.test(t) ? 2 : 1;
}
function tokenFromSheet(s, wx, wy) {
  if (!s) return;
  if (layer === 'map') setLayer('tokens');
  const fit = grid.show && grid.fitToken, size = (fit ? grid.size : 60) * latoTaglia(s);
  let l = wx - size / 2, t = wy - size / 2;
  if (fit && grid.snap) ({ x: l, y: t } = cellFit(wx, wy, size, size));
  else { const p = snapPoint(l, t, size, size); l = p.x; t = p.y; }
  const el = createPhoto(iconOf(s), size, size, l, t, s.icon && s.icon.aid, false, layer === 'hidden' ? 'hidden' : 'tokens');
  el.dataset.sheet = s.id; el.dataset.name = s.name;
  updateTokenBars(); scheduleBoardSave();
}
viewport.addEventListener('dragover', e => {
  if (e.dataTransfer.types.includes('application/x-sheet')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
});
viewport.addEventListener('drop', e => {
  const id = e.dataTransfer.getData('application/x-sheet');
  if (!id) return;
  e.preventDefault();
  tokenFromSheet(sheets.find(s => s.id === id), (e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s);
});
viewport.addEventListener('dblclick', e => {
  // con il puntatore «catturato» dalla mappa il bersaglio del doppio clic è la mappa stessa: conta il punto
  const sotto = document.elementFromPoint(e.clientX, e.clientY) || e.target;
  const p = sotto.closest && sotto.closest('.photo');
  if (p && p.dataset.sheet && layer === 'tokens') openSheet(p.dataset.sheet);
});
function linkToken(el, id) {
  el.dataset.sheet = id;
  const s = sheets.find(x => x.id === id);
  if (s) el.dataset.name = s.name;
  if (s && !s.icon) {                          // la scheda prende come icona l'immagine di questo segnalino
    s.icon = { url: rifImmagine(el.querySelector('img').getAttribute('src'), el.dataset.gid), aid: el.dataset.aid === undefined ? undefined : +el.dataset.aid };
    renderSheetList(); scheduleSheets();
  }
  updateTokenBars(); scheduleBoardSave();
}
function moveLayer(list, lay) {
  for (const p of list) p.dataset.layer = lay;
  setSelection([]); scheduleBoardSave();
}
function tokenMenu(el) {
  const s = el.dataset.sheet && sheets.find(x => x.id === el.dataset.sheet);
  const group = selection.length > 1 && selection.includes(el) ? selection : [el], many = group.length > 1;
  const lay = el.dataset.layer || 'tokens';
  // le schede delle altre scene non si propongono
  const scelte = typeof latoDi === 'function' && cur ? sheets.filter(x => !latoDi(x) || latoDi(x) === cur.id) : sheets;
  const pickSheet = fn => scelte.length ? scelte.map(x => ({ label: x.name, fn: () => fn(x) })) : [{ label: 'Nessuna scheda: creane una', off: true }];
  const items = [];
  if (!el._shape) {
    if (typeof anteprimaSegnalino === 'function' && el.querySelector(':scope > img')) items.push({ label: '⟦eye⟧ Guarda da vicino', fn: () => anteprimaSegnalino(el) });
    items.push(s ? { label: `⟦scroll⟧ Apri la scheda «${s.name}»`, fn: () => openSheet(s.id) }
      : { label: '⟦scroll⟧ Apri una scheda…', items: pickSheet(x => { linkToken(el, x.id); openSheet(x.id); }) });
    items.push({ label: '⟦link⟧ Collega a una scheda', items: pickSheet(x => linkToken(el, x.id)) });
    const faccia = el.querySelector(':scope > img');
    if (faccia && typeof bustoE === 'function' && (typeof NET === 'undefined' || !NET.on || isMaster()) && bustoE({ url: faccia.getAttribute('src'), id: el.dataset.aid }))
      items.push({ label: '⟦artistPalette⟧ Modifica il busto…', fn: () => bustoModifica(el) });
    items.push({ label: '⟦scissors⟧ Ritaglia la sagoma…', fn: () => cropExistingToken(el) });
    if (typeof tokenHudApri === 'function' && (typeof isMaster !== 'function' || isMaster()) && (el.dataset.layer || 'tokens') !== 'map') items.push({ label: '⟦sparkles⟧ Effetti e caselle', fn: () => tokenHudApri(el) });
    if (s) items.push({ label: 'Scollega dalla scheda', fn: () => { delete el.dataset.sheet; scheduleBoardSave(); } });
    items.push('-');
  } else if (el._shape.t === 'text') items.push({ label: '✎ Modifica il testo', fn: () => editText(el) }, '-');
  else if (el._shape.t === 'pin') items.push({ label: '⟦artistPalette⟧ Colore della puntina', items: [
    ...[['#e53935', 'Rosso'], ['#fb8c00', 'Arancione'], ['#fdd835', 'Giallo'], ['#43a047', 'Verde'], ['#1e88e5', 'Azzurro'], ['#8e24aa', 'Viola'], ['#212121', 'Nero'], ['#ffffff', 'Bianco']]
      .map(([c, n]) => ({ label: (el._shape.c === c ? '✓ ' : '') + n, fn: () => colorePuntina(el, c) })),
    { label: '⟦artistPalette⟧ Altro colore…', fn: () => scegliColorePuntina(el) }
  ] }, '-');
  items.push(
    { label: many ? `Copia (${group.length})` : 'Copia', fn: () => copySel() },
    { label: many ? `Duplica (${group.length})` : 'Duplica', fn: () => setSelection(group.map(p => duplicatePhoto(p))) },
    ...(+grid.size > 0 && lay !== 'map' ? [{ label: '⌖ Centra nella casella', fn: () => { for (const p of group) centraNellaCasella(p); scheduleBoardSave(); } }] : []),
    { label: 'Porta in primo piano', fn: () => { for (const p of group) if (p.dataset.layer !== 'map') p.style.zIndex = ++zTop; scheduleBoardSave(); } },
    { label: 'Cambia livello', items: [
      { label: (lay === 'tokens' ? '✓ ' : '') + 'Segnalini', fn: () => moveLayer(group, 'tokens') },
      { label: (lay === 'hidden' ? '✓ ' : '') + 'Nascosto', fn: () => moveLayer(group, 'hidden') }
    ] },
    ...(typeof turniVoceMenu === 'function' ? turniVoceMenu(group) : []),
    '-', { label: many ? `Elimina i ${group.length} oggetti` : 'Elimina', danger: true, fn: () => { for (const p of group) p.remove(); setSelection([]); scheduleBoardSave(); } }
  );
  return items;
}

// ---------- Finestre (schede e chat) ----------
// Tre stati: aperta, barra (solo il titolo, piccola) e icona (solo il segnalino, trascinabile nel menu a sinistra).
const wins = new Map();          // schede aperte
const allWins = new Set();       // tutte le finestre
let winZ = 150000;
const bringWin = w => { w.style.zIndex = ++winZ; if (window.LibreFinestre) LibreFinestre.sopra(w); };   // sopra anche alle finestre degli strumenti (finestre.js)
function closeWin(w) {
  if (w._tool && w._tool.slot) w._tool.slot.remove();      // la casella temporanea del menu sparisce
  w.remove(); allWins.delete(w); wins.delete(w.dataset.id);
  if (w._onClose) w._onClose();
}
function refreshWinIcon(w) { w._ic.src = iconOf(w._sheet); }
function winControls(w) {                                  // pallino rosso a sinistra OPPURE X a destra, mai insieme
  const dot = settings.sheetClose === 'dot';
  const b = document.createElement('button');
  b.type = 'button'; b.className = dot ? 'sdot' : 'sx'; b.textContent = dot ? '' : '✕'; b.title = 'Chiudi'; b.setAttribute('aria-label', 'Chiudi');
  b.addEventListener('click', () => closeWin(w));
  w._left.replaceChildren(...(dot ? [b] : []));
  w._right.replaceChildren(...(dot ? [] : [b]));
}
const refreshControls = () => allWins.forEach(winControls);

function setWinState(w, st) {
  if (st === w._state) return;
  if (st !== 'icon' && w._tool && w._tool.slot && w.parentElement === w._tool.slot) {   // era nel menu a sinistra: la tolgo
    const r = w.getBoundingClientRect(); floatTool(w._tool, r.left + 80, r.top);
  }
  if (w._state === 'open') w._full = { w: w.style.width, h: w.style.height };
  // la larghezza della barra si ricorda solo se era ancora comoda: una barra stretta fino a diventare icona
  // non deve tornare tale e quale (rientrerebbe subito in icona)
  if (w._state === 'min') w._barW = parseFloat(w.style.width) >= barraMinima(w) ? w.style.width : '';
  w.classList.remove('min', 'icon');
  w.style.minWidth = '';
  w._state = st;
  if (st === 'open') { w.style.width = w._full ? w._full.w : ''; w.style.height = w._full ? w._full.h : ''; }
  else if (st === 'min') {
    w.classList.add('min'); w.style.width = w._barW || ''; w.style.height = '';
    if (!w._sheet) w.style.minWidth = barraMinima(w) + 'px';   // la chat non diventa icona: si ferma prima
  }
  else { w.classList.add('icon'); w.style.width = w.style.height = ''; }
}
// Larghezza sotto cui una finestra ridotta a barra non si può più prendere bene: tutto ciò che sta nella barra
// (pallino o ×, segnalino, altri pulsanti) più uno spazio libero di SPAZIO_DOPPIO_CLIC per il doppio clic.
const SPAZIO_DOPPIO_CLIC = 44;
function barraMinima(w) {
  const bar = w.querySelector('.stitle');
  if (!bar) return 120;
  const cs = getComputedStyle(bar), gap = parseFloat(cs.columnGap) || 0;
  const pezzi = [...bar.children].filter(el => getComputedStyle(el).display !== 'none');
  let l = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + gap * Math.max(0, pezzi.length - 1);
  for (const el of pezzi) if (el !== w._name) l += el.offsetWidth;
  const bordi = w.offsetWidth - w.clientWidth;
  return Math.ceil(l + SPAZIO_DOPPIO_CLIC + bordi);
}
// Dall'icona si torna alla barra tirando la linguetta a destra: oltre la larghezza minima diventa una barra
// e si continua ad allargarla finché non si lascia.
function linguettaIcona(w) {
  const g = document.createElement('span');
  g.className = 'sgrow'; g.title = typeof tr === 'function' ? tr('Tira per allargare in barra') : 'Tira per allargare in barra'; g.setAttribute('aria-hidden', 'true');
  g.addEventListener('pointerdown', e => {
    if (e.button !== 0 || w._state !== 'icon') return;
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, base = w.offsetWidth, min = barraMinimaIcona(w), bordi = () => w.offsetWidth - w.clientWidth;
    try { g.setPointerCapture(e.pointerId); } catch {}
    w.classList.add('allarga');
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const larga = Math.min(Math.max(base, base + ev.clientX - sx), innerWidth - w.getBoundingClientRect().left - 8);
      if (w._state === 'icon') {
        if (larga >= min) { w.style.removeProperty('--allarga'); setWinState(w, 'min'); w.style.width = (larga - bordi()) + 'px'; }
        else w.style.setProperty('--allarga', (larga - base) + 'px');
      } else w.style.width = (Math.max(min, larga) - bordi()) + 'px';
    };
    const up = ev => {
      if (ev.pointerId !== e.pointerId) return;
      g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      w.classList.remove('allarga'); w.style.removeProperty('--allarga');
      if (w._state === 'min') dentroLoSchermo(w);
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
  g.addEventListener('dblclick', e => e.stopPropagation());
  return g;
}
// in forma d'icona la barra è nascosta: per misurarla la si rimette un attimo a barra (senza che si veda)
function barraMinimaIcona(w) {
  w.classList.replace('icon', 'min');
  const l = barraMinima(w);
  w.classList.replace('min', 'icon');
  return l;
}
const toggleMin = w => setWinState(w, w._state === 'open' ? 'min' : 'open');

function makeFrame(id, cls) {
  const w = document.createElement('div'), n = allWins.size;
  w.className = 'sheetWin ' + (cls || ''); w.dataset.id = id;
  Object.assign(w.style, {
    left: Math.max(8, Math.min(innerWidth - 340, 90 + n * 28)) + 'px', top: 70 + n * 28 + 'px',
    width: Math.min(640, innerWidth - 20) + 'px', height: Math.min(560, innerHeight - 90) + 'px'
  });
  const mkEl = (tag, c) => { const e = document.createElement(tag); e.className = c; return e; };
  const bar = mkEl('div', 'stitle'), left = mkEl('span', 'sdotSlot'), right = mkEl('span', 'sxSlot'), nm = mkEl('span', 'sname'), ic = new Image(), body = mkEl('div', 'sbody');
  ic.className = 'sicon'; ic.alt = ''; ic.draggable = false;
  bar.append(left, ic, nm, right); w.append(bar, body, linguettaIcona(w));
  Object.assign(w, { _left: left, _right: right, _ic: ic, _name: nm, _body: body, _state: 'open' });
  document.body.appendChild(w); allWins.add(w); bringWin(w); winControls(w);
  w.addEventListener('pointerdown', () => bringWin(w), true);
  w.addEventListener('dblclick', e => {                    // doppio clic su una zona vuota o sulla barra: riduci / ripristina
    if (e.target.closest('input, textarea, select, button, label, .rb, .chipRoll')) return;
    toggleMin(w);
  });
  bar.addEventListener('pointerdown', e => {               // la barra sposta la finestra (in forma d'icona la porta nel menu)
    if (e.button !== 0 || e.target.closest('button')) return;
    if (w._state === 'icon') { if (w._sheet) startToolDrag(e, sheetTool(w)); return; }
    e.preventDefault();
    const r = w.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    const move = ev => {
      w.style.left = clamp(r.left + ev.clientX - sx, 80 - w.offsetWidth, innerWidth - 80) + 'px';
      w.style.top = clamp(r.top + ev.clientY - sy, 0, innerHeight - 40) + 'px';
      if (typeof winDragOver === 'function') winDragOver(ev);          // la cartella delle schede si illumina
    };
    const up = ev => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      if (ev && typeof winDragDrop === 'function') winDragDrop(ev, w);  // rilasciata sulla cartella: la mette via
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  if (typeof ResizeObserver === 'function') {              // barra stretta al punto di non lasciare spazio per il doppio clic: diventa subito un'icona
    new ResizeObserver(() => { if (w._state === 'min' && w._sheet && w.offsetWidth < barraMinima(w)) setWinState(w, 'icon'); }).observe(w);
  }
  return w;
}
const sheetWinMenu = w => {
  const st = w._state;
  return [
    st === 'open' ? { label: 'Riduci a barra', fn: () => setWinState(w, 'min') } : { label: 'Ripristina', fn: () => setWinState(w, 'open') },
    ...(w._sheet && st !== 'icon' ? [{ label: 'Riduci a icona', fn: () => setWinState(w, 'icon') }] : []),
    ...(w._sheet ? [{ label: '⟦framedPicture⟧ Cambia icona…', fn: () => (typeof scegliIconaScheda === 'function' ? scegliIconaScheda(w._sheet) : pickAsset(a => setSheetIcon(w._sheet, a))) }] : []),
    ...(w._sheet && w._sheet.tpl !== 'simple' && w._sheet.tpl !== 'generica' && w._sheet.tpl !== 'mostro' ? [{ label: (vistaScheda.get(w._sheet.id) || w._sheet.tpl) === 'standard' ? '⟦clipboard⟧ Vedi come scheda Open (solo ora)' : '⟦scroll⟧ Vedi come scheda Standard (solo ora)', fn: () => cambiaVista(w) }] : []),
    ...(w._sheet && typeof vociFileScheda === 'function' ? vociFileScheda(w) : []),
    ...(w._sheet && typeof vociSaliLivello === 'function' ? vociSaliLivello(w) : []),
    '-', { label: 'Chiudi', fn: () => closeWin(w) }
  ];
};

function openSheet(id) {
  const s = sheets.find(x => x.id === id);
  if (!s) return;
  const old = wins.get(id);
  if (old) { if (old._state !== 'open') setWinState(old, 'open'); bringWin(old); return old; }
  const w = makeFrame(id, '');
  w._sheet = s; wins.set(id, w);
  w._name.textContent = s.name;
  refreshWinIcon(w);
  w._ic.addEventListener('click', () => { if (w._state !== 'icon') pickAsset(a => setSheetIcon(s, a)); });
  const tpl = vistaScheda.get(id) || s.tpl;       // si può guardare la stessa scheda nell'altro formato
  const std = tpl === 'standard', mz = tpl === 'mostro';
  if (mz) {
    w.classList.add('mzWin');
    Object.assign(w.style, { width: Math.min(1020, innerWidth - 20) + 'px', height: Math.min(780, innerHeight - 80) + 'px' });
  }
  if (std) {
    stdMigrate(s);
    w.classList.add('stdWin');
    Object.assign(w.style, { width: Math.min(880, innerWidth - 20) + 'px', height: Math.min(900, innerHeight - 80) + 'px' });
  }
  const body = w._body;
  body.innerHTML = (std || mz ? '' : '<div class="box nameBox"><label class="lab">Nome del personaggio<input type="text" data-name maxlength="40"></label></div>') +
    (std ? standardHtml() : mz ? mostroHtml(s) : tpl === 'dnd5e' ? dndHtml() : tpl === 'generica' && typeof genericaHtml === 'function' ? genericaHtml() : simpleHtml());
  const ni = body.querySelector('[data-name]');
  if (ni) {
    ni.value = s.name;
    ni.addEventListener('input', () => { s.name = ni.value; w._name.textContent = s.name; renderSheetList(); scheduleSheets(); });
  }
  bindSheet(body, s);
  if (std) stdSetup(w, body, s);
  if (tpl === 'dnd5e') openSetup(w, body, s);
  if (mz) mostroSetup(w, body, s);
  if (tpl === 'generica' && typeof genericaSetup === 'function') genericaSetup(w, body, s);
  dentroLoSchermo(w);
  return w;
}
// Una finestra appena aperta sta tutta nello schermo (con la × raggiungibile), anche se la finestra del programma è stretta.
function dentroLoSchermo(w) {
  if (!w.isConnected || w.classList.contains('icon')) return;
  const maxW = innerWidth - 16, maxH = innerHeight - 16;
  if (w.offsetWidth > maxW) w.style.width = maxW + 'px';
  if (w.offsetHeight > maxH) w.style.height = maxH + 'px';
  const r = w.getBoundingClientRect();
  if (r.right > innerWidth - 8) w.style.left = Math.max(8, innerWidth - 8 - r.width) + 'px';
  if (r.bottom > innerHeight - 8) w.style.top = Math.max(8, innerHeight - 8 - r.height) + 'px';
}
addEventListener('resize', () => wins.forEach(w => w._state === 'open' && dentroLoSchermo(w)));
// Esc chiude la finestra della scheda in primo piano (se non stai scrivendo in un campo)
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (document.querySelector('dialog[open], #viewport.fog-on, #viewport.pen-on, #viewport.pen-erase') || (typeof ctx !== 'undefined' && !ctx.hidden)) return;
  const t = e.target;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) { t.blur(); return; }   // il primo Esc esce dal campo
  const aperte = [...wins.values()].filter(w => w._state === 'open' && w.isConnected);
  if (!aperte.length) return;
  const sopra = aperte.sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0))[0];
  closeWin(sopra);
});
// Standard e Open 5e usano gli stessi campi: la stessa scheda si può vedere nei due formati.
// La scelta vale per questo dispositivo e finché il programma resta aperto.
const vistaScheda = new Map();
function cambiaVista(w) {
  const s = w._sheet, ora = vistaScheda.get(s.id) || s.tpl;
  vistaScheda.set(s.id, ora === 'standard' ? 'dnd5e' : 'standard');
  const r = w.getBoundingClientRect();
  closeWin(w);
  const n = openSheet(s.id);
  if (n) { n.style.left = r.left + 'px'; n.style.top = r.top + 'px'; }
}

// Il formato di base della scheda (clic destro nell'elenco › Mostra come): resta salvato nella scheda.
function cambiaTipoScheda(s, tpl) {
  if (!s || s.tpl === tpl) return;
  s.tpl = tpl;
  vistaScheda.delete(s.id);                       // la vista «solo questa volta» non serve più
  const w = wins.get(s.id);
  if (w) {
    const r = w.getBoundingClientRect(), stato = w._state;
    closeWin(w);
    const n = openSheet(s.id);
    if (n) { n.style.left = r.left + 'px'; n.style.top = r.top + 'px'; if (stato !== 'open') setWinState(n, stato); }
  }
  renderSheetList();
  if (typeof schedaCambiata === 'function') schedaCambiata(s); else scheduleSheets();
}

// ---------- Contenuto: calcoli e tiri ----------
const ABIL = [['str', 'FOR', 'Forza'], ['dex', 'DES', 'Destrezza'], ['con', 'COS', 'Costituzione'], ['int', 'INT', 'Intelligenza'], ['wis', 'SAG', 'Saggezza'], ['cha', 'CAR', 'Carisma']];
const SKILLS = [
  ['acro', 'Acrobazia', 'dex'], ['anim', 'Addestrare animali', 'wis'], ['arca', 'Arcano', 'int'], ['athl', 'Atletica', 'str'],
  ['dece', 'Inganno', 'cha'], ['hist', 'Storia', 'int'], ['insi', 'Intuizione', 'wis'], ['inti', 'Intimidire', 'cha'],
  ['inve', 'Indagare', 'int'], ['medi', 'Medicina', 'wis'], ['natu', 'Natura', 'int'], ['perception', 'Percezione', 'wis'],
  ['perf', 'Intrattenere', 'cha'], ['pers', 'Persuasione', 'cha'], ['reli', 'Religione', 'int'], ['slei', 'Rapidità di mano', 'dex'],
  ['stea', 'Furtività', 'dex'], ['surv', 'Sopravvivenza', 'wis']
];
const iv = v => parseInt(v, 10) || 0;
const sgn = n => (n >= 0 ? '+' : '−') + Math.abs(n);        // per mostrarlo
const sgnE = n => (n >= 0 ? '+' : '') + n;                  // per l'espressione del tiro
// I calcoli delle regole passano da formule.json (formule.js); la riserva è lo stesso calcolo scritto qui.
const regola = (nome, v, riserva) => typeof FORMULE !== 'undefined' ? FORMULE.usa(nome, v, riserva) : riserva();
// una caratteristica vuota (scheda importata da un PDF senza valori) vale 10, cioè modificatore 0: prima valeva 0 e dava −5
const puntiCar = (s, a) => { const v = s.f[a]; return v === '' || v == null ? 10 : iv(v); };
const abMod = (s, a) => regola('modificatore', { punteggio: puntiCar(s, a) }, () => Math.floor((puntiCar(s, a) - 10) / 2));
const profB = s => {
  const scritta = s.f.profb !== undefined && s.f.profb !== '';
  return regola('competenza', { livello: iv(s.f.level), manuale: iv(s.f.profb), scritta: scritta ? 1 : 0 },
    () => scritta ? iv(s.f.profb) : 2 + Math.floor((Math.max(1, iv(s.f.level)) - 1) / 4));
};
// Tuttofare (Jack of All Trades) e «mezza competenza» per una sola abilità: metà del bonus di competenza,
// per difetto, alle prove di abilità senza competenza (e, con Tuttofare, all'iniziativa). Stanno in
// «⚙ Avanzate» nella barra della scheda (avanzate.js).
const mezzaCompetenza = (s, k) => {
  if (k && (s.f['kp_' + k] || s.f['ke_' + k])) return 0;
  return (k ? s.f.tuttofare || s.f['kh_' + k] : s.f.tuttofare) ? Math.floor(profB(s) / 2) : 0;
};
const skillB = (s, k) => {
  const mod = abMod(s, SKILLS.find(x => x[0] === k)[2]), comp = profB(s), ke = !!s.f['ke_' + k], kp = !!s.f['kp_' + k];
  return regola('abilita', { mod, competente: kp ? 1 : 0, maestria: ke ? 1 : 0, competenza: comp }, () => mod + (ke ? comp * 2 : kp ? comp : 0)) + mezzaCompetenza(s, k);
};
const cdDa = (s, a) => { const competenza = profB(s), mod = abMod(s, a); return regola('cdIncantesimi', { competenza, mod }, () => 8 + competenza + mod); };
const atkDa = (s, a) => { const competenza = profB(s), mod = abMod(s, a); return regola('attaccoIncantesimi', { competenza, mod }, () => competenza + mod); };
const caSenzaArmatura = s => { const modDes = abMod(s, 'dex'); return regola('caSenzaArmatura', { modDes }, () => 10 + modDes); };
// la caratteristica da incantatore scritta nella scheda («Saggezza», «SAG», «Wisdom»…) → chiave
function abIncantatore(s) {
  const t = String(s.f.sc_ab || '').trim().toLowerCase().slice(0, 3);
  return { for: 'str', str: 'str', des: 'dex', dex: 'dex', cos: 'con', con: 'con', int: 'int', sag: 'wis', wis: 'wis', car: 'cha', cha: 'cha' }[t] || null;
}
// CD e attacco degli incantesimi: calcolati (8 + competenza + mod., competenza + mod.) se la casella è vuota
const vuotoF = v => v === undefined || v === null || String(v).trim() === '';
// i modificatori di «⚙ Avanzate» (avanzate.js): bonus e malus per bersaglio, accesi o spenti
const avB = (s, k) => typeof avanzBonus === 'function' ? avanzBonus(s, k) : 0;
function cdIncantesimi(s) { const a = abIncantatore(s); const v = vuotoF(s.f.spcd) ? (a ? cdDa(s, a) : null) : iv(s.f.spcd); return v == null ? v : v + avB(s, 'spcd'); }
function atkIncantesimi(s) { const a = abIncantatore(s); const v = vuotoF(s.f.spatk) ? (a ? atkDa(s, a) : null) : iv(s.f.spatk); return v == null ? v : v + avB(s, 'spatk') + avB(s, 'atk'); }
const abilName = a => ABIL.find(x => x[0] === a)[2];
function calcValue(s, key) {
  const [t, a] = key.split(':'), v = calcBase(s, key);
  if (t === 'mod') return v + avB(s, 'mod') + avB(s, 'mod:' + a);
  if (t === 'save') return v + avB(s, 'save') + avB(s, 'save:' + a);
  if (t === 'skill') return v + avB(s, 'skill') + avB(s, 'skill:' + a);
  if (t === 'init') return v + avB(s, 'init');
  if (t === 'pp') return v + avB(s, 'skill') + avB(s, 'skill:perception') + avB(s, 'pp');
  return v;
}
function calcBase(s, key) {
  const [t, a] = key.split(':');
  if (t === 'mod') return abMod(s, a);
  if (t === 'save') { const mod = abMod(s, a), competenza = profB(s), c = !!s.f['sp_' + a]; return regola('tiroSalvezza', { mod, competente: c ? 1 : 0, competenza }, () => mod + (c ? competenza : 0)); }
  if (t === 'skill') return skillB(s, a);
  if (t === 'prof') return profB(s);
  if (t === 'init') { const modDes = abMod(s, 'dex'), bonus = iv(s.f.initb); return regola('iniziativa', { modDes, bonus }, () => modDes + bonus) + mezzaCompetenza(s, null); }
  if (t === 'pp') { const percezione = skillB(s, 'perception'); return regola('percezionePassiva', { percezione }, () => 10 + percezione); }
  if (t === 'wsum') return +Object.keys(s.f).filter(k => /^iv\d+w$/.test(k)).reduce((a, k) => a + (parseFloat(String(s.f[k]).replace(',', '.')) || 0), 0).toFixed(2);
  if (t === 'wmax') return +regola('caricoMassimo', { forza: iv(s.f.str) }, () => iv(s.f.str) * 7.5).toFixed(1);
  if (t === 'spcd') return cdIncantesimi(s) ?? 0;
  if (t === 'spatk') return atkIncantesimi(s) ?? 0;
  return 0;
}
function recalc(root, s) {
  root.querySelectorAll('[data-c]').forEach(o => { const v = calcValue(s, o.dataset.c); o.textContent = ['pp', 'wsum', 'wmax'].includes(o.dataset.c) ? v : sgn(v); });
  // la percezione passiva dice da dove viene il numero (per confrontarlo con altre schede)
  const sag = abMod(s, 'wis'), comp = s.f.ke_perception ? profB(s) * 2 : s.f.kp_perception ? profB(s) : 0, mezza = mezzaCompetenza(s, 'perception');
  const perche = `10 + Saggezza (${sgn(sag)})` + (comp ? ` + ${s.f.ke_perception ? 'maestria' : 'competenza'} in Percezione (${sgn(comp)})` : mezza ? ` + mezza competenza (${sgn(mezza)})` : ' — senza competenza in Percezione: spunta la casella di Percezione se il personaggio ce l\'ha');
  root.querySelectorAll('[data-c="pp"]').forEach(o => { o.title = perche; });
  // CD e attacco degli incantesimi: il valore calcolato si vede in grigio finché non ne scrivi uno tuo
  // CA senza armatura: 10 + Destrezza, in grigio finché non scrivi quella della tua armatura
  if (s.tpl === 'generica') return;                   // la scheda del sistema fa i suoi conti (sheet-gen.js)
  const ca = caSenzaArmatura(s);
  root.querySelectorAll('[data-f="ac"]').forEach(i => { i.placeholder = String(ca); i.title = `Senza armatura: 10 + Destrezza (${sgn(abMod(s, 'dex'))}) = ${ca}. Con un'armatura scrivi qui la tua CA.`; });
  const a = abIncantatore(s);
  root.querySelectorAll('[data-f="spcd"]').forEach(i => { i.placeholder = a ? String(cdDa(s, a)) : ''; i.title = a ? 'Calcolata: 8 + competenza + modificatore (scrivi un numero per cambiarla)' : 'Scrivi la caratteristica da incantatore per calcolarla'; });
  root.querySelectorAll('[data-f="spatk"]').forEach(i => { i.placeholder = a ? sgnE(atkDa(s, a)) : ''; i.title = a ? 'Calcolato: competenza + modificatore (scrivi un numero per cambiarlo)' : 'Scrivi la caratteristica da incantatore per calcolarlo'; });
}
// «1d8 + FOR perforanti»: FOR, DES, COS, INT, SAG, CAR (o STR, DEX, CON, WIS, CHA) diventano il
// modificatore della scheda, COMP (o BC, PROF) il bonus di competenza. Solo in maiuscolo e dopo un segno
// (o all'inizio), così le parole della descrizione («con la spada») restano come sono.
const SIGLE_CAR = { FOR: 'str', DES: 'dex', COS: 'con', INT: 'int', SAG: 'wis', CAR: 'cha', STR: 'str', DEX: 'dex', CON: 'con', WIS: 'wis', CHA: 'cha' };
function conCaratteristiche(s, expr) {
  if (!s || !s.f) return expr;
  return String(expr ?? '').replace(/(^\s*|[+\-−–]\s*)(FOR|DES|COS|INT|SAG|CAR|STR|DEX|CON|WIS|CHA|COMP|BC|PROF)(?![\wÀ-ÖØ-öø-ÿ])/g, (_, pre, k) => {
    const v = SIGLE_CAR[k] ? abMod(s, SIGLE_CAR[k]) : profB(s);
    const meno = /[-−–]/.test(pre), tot = meno ? -v : v;
    return (/^\s*$/.test(pre) ? (tot < 0 ? '-' : '') : (tot < 0 ? '-' : '+')) + Math.abs(tot);
  });
}
// il bonus per colpire: un numero, oppure «FOR+COMP» / «DES + COMP + 1» (sommati)
function bonusAttacco(s, v) {
  const t = conCaratteristiche(s, v).replace(/\s+/g, '');
  return (/^[+-]?\d+(?:[+-]\d+)+$/.test(t) ? t.match(/[+-]?\d+/g).reduce((x, n) => x + parseInt(n, 10), 0) : iv(t)) + avB(s, 'atk');
}
// i danni con il bonus dei modificatori (es. Ira +2): «1d8+3» → «1d8+3+2»
const conBonusDanni = (s, expr) => { const b = avB(s, 'dmg'); return b ? `${expr}${sgnE(b)}` : expr; };
// ---------- Concentrazione: la casella si spunta da sola usando un incantesimo a concentrazione ----------
// Un incantesimo è a concentrazione se le prime righe della descrizione (o il nome) lo dicono nella durata:
// «Concentrazione, fino a 1 minuto» (dal compendio) o «Concentration, up to 1 minute». Togliere la spunta resta a mano.
function spellAConcentrazione(s, k) {
  // solo l'intestazione (nome e prime righe, dove stanno tempo, gittata e durata): nel testo «perde la concentrazione» non conta
  const t = String(s.f[k] || '') + '\n' + String(s.f[k + '_d'] || '').split('\n').slice(0, 4).join('\n');
  return /\bconcentra(?:zione|tion)\b\s*(?:,|\(|:|$)/im.test(t) || /\bdurata\s*:?\s*concentrazione|\bduration\s*:?\s*concentration/i.test(t);
}
function segnaConcentrazione(s, k) {
  if (!s || !k || s.f.conc || !spellAConcentrazione(s, k)) return;
  s.f.conc = '1';
  const w = typeof wins !== 'undefined' && wins.get(s.id);
  if (w) w.querySelectorAll('[data-f="conc"]').forEach(el => { el.checked = true; });
  if (typeof schedaCambiata === 'function') schedaCambiata(s); else scheduleSheets();
}
// la riga degli attacchi collegata a un incantesimo (spunta «tiro per colpire»): la chiave dell'incantesimo
function spellDiAttacco(s, a) {
  for (const f of Object.keys(s.f)) if (f.endsWith('_atk') && s.f[f] === String(a) && s.f[f.slice(0, -4) + '_att']) return f.slice(0, -4);
  return null;
}
function doRoll(s, key) {
  const [t, a] = key.split(':');
  if (t === 'atk') segnaConcentrazione(s, spellDiAttacco(s, a));
  let expr, label;
  if (t === 'spatk') { expr = '1d20' + sgnE(atkIncantesimi(s) ?? 0); label = `${s.name} · Attacco con incantesimo`; }
  else if (t === 'atk') {
    // un incantesimo a tiro salvezza («CD 13», «DC13»): non si tira per colpire, si dice la CD
    // (senza il numero, «CD» o «TS» nel bonus usa la CD incantesimi della scheda)
    const cd = /^\s*(?:CD|DC|TS)\b\s*:?\s*(\d+)?/i.exec(String(s.f['ab' + a] || '')), cdN = cd && (cd[1] ?? cdIncantesimi(s));
    if (cd && cdN != null) { addChat({ kind: 'rule', title: `${s.name} · ${s.f['an' + a] || 'Attacco'}`, text: `Tiro salvezza CD ${cdN}` + (s.f['ad' + a] ? ` · ${s.f['ad' + a]}` : '') }); return; }
    expr = '1d20' + sgnE(bonusAttacco(s, s.f['ab' + a])); label = `${s.name} · ${s.f['an' + a] || 'Attacco'}`;
  }
  else if (t === 'dmg') { expr = conBonusDanni(s, conCaratteristiche(s, s.f['ad' + a] || '')); label = `${s.name} · Danni ${s.f['an' + a] || ''}`.trim(); }
  else {
    // vantaggio o svantaggio fisso sull'iniziativa (⚙ Avanzate): due d20 qualunque sia la barra della scheda
    // e quelli fissi per un'abilità, un tiro salvezza o una caratteristica (⚙ Avanzate › Modificatori)
    const fisso = t === 'init' ? s.f.iniVant : typeof avanzVantaggio === 'function' ? avanzVantaggio(s, key) : '';
    const d20 = fisso === 'adv' ? '2d20kh1' : fisso === 'dis' ? '2d20kl1' : '1d20';
    expr = d20 + sgnE(calcValue(s, key));
    const nm = t === 'mod' ? 'Prova di ' + abilName(a) : t === 'save' ? 'Tiro salvezza ' + abilName(a) : t === 'skill' ? SKILLS.find(x => x[0] === a)[1] : 'Iniziativa';
    label = `${s.name} · ${nm}`;
  }
  window.tiroCritico = t === 'atk' || t === 'spatk' ? criticoDa(s, t === 'atk' ? a : null) : 0;
  window.tiroRif = t === 'atk' && s.f['ad' + a] ? { sh: s.id, at: +a } : null;    // per i pulsanti «Danni» nel messaggio
  try { if (!rollExpr(expr, label)) addChat({ kind: 'text', text: `${s.name}: tiro non valido («${expr}»)` }); }
  finally { window.tiroCritico = 0; window.tiroRif = null; }
}
// I danni di un attacco, dal pulsante nel messaggio del tiro per colpire. Col critico si raddoppiano i dadi
// (non i bonus: 1d8+3 → 2d8+3), anche quelli in più scritti nella formula. Segreto se lo era l'attacco.
const raddoppiaDadi = expr => String(expr).replace(/(^|[^\w])(\d*)d(\d+)/gi, (_, pre, n, f) => `${pre}${(parseInt(n || '1', 10)) * 2}d${f}`);
function tiraDanni(rif, critico, segreto) {
  const s = sheets.find(x => x.id === rif.sh), expr = s && s.f['ad' + rif.at];
  if (!s || !expr) { addChat({ kind: 'text', text: tr('Non trovo più quell\'attacco nella scheda.') }); return; }
  const label = `${s.name} · ${critico ? tr('Danni critici') : tr('Danni')} ${s.f['an' + rif.at] || ''}`.trim();
  const prima = diceMode.secret, primaCieco = diceMode.cieco;
  if (segreto === 'cieco') diceMode.cieco = true; else if (segreto) diceMode.secret = true;
  const e = conCaratteristiche(s, expr);
  try { if (!rollExpr(conBonusDanni(s, critico ? raddoppiaDadi(e) : e), label)) addChat({ kind: 'text', text: `${s.name}: tiro non valido («${expr}»)` }); }
  finally { diceMode.secret = prima; diceMode.cieco = primaCieco; }
}
// Da che numero il d20 dell'attacco è un critico: «19-20» scritto nel nome o nel bonus di quell'attacco
// (armi speciali), altrimenti «Critico da» della scheda, altrimenti 20.
function criticoDa(s, i) {
  if (i != null) {
    const m = /(?:^|[^\d])(1[5-9])\s*[-–]\s*20(?!\d)/.exec(String(s.f['an' + i] || '') + ' ' + String(s.f['ab' + i] || ''));
    if (m) return +m[1];
  }
  const v = parseInt(s.f.critDa, 10);
  return v >= 15 && v <= 19 ? v : 20;
}
// sotto ogni area di testo: un pulsante per ogni [[espressione | nome]] scritta dentro
function chipsFor(ta, s) {
  let box = ta.nextElementSibling;
  if (!box || !box.classList.contains('chips')) { box = document.createElement('div'); box.className = 'chips'; ta.after(box); }
  const out = [];
  for (const m of ta.value.matchAll(/\[\[\s*([^\]|]+?)\s*(?:\|\s*([^\]]+?)\s*)?\]\]/g)) {
    const b = document.createElement('button'), expr = m[1], name = m[2] || m[1];
    b.type = 'button'; b.className = 'chipRoll'; IC.rich(b, '⟦gameDie⟧ ' + name); b.title = expr;
    b.addEventListener('click', () => { if (!rollExpr(conCaratteristiche(s, expr), `${s.name} · ${name}`)) addChat({ kind: 'text', text: `${s.name}: tiro non valido («${expr}»)` }); });
    out.push(b);
  }
  box.replaceChildren(...out);
}
/** Collega un campo (data-f) al valore della scheda: lo mostra e lo salva quando cambia. */
// Le sei caratteristiche stanno tra 1 e 30 (si può togliere il limite nelle impostazioni).
const CARATTERISTICHE = new Set(['str', 'dex', 'con', 'int', 'wis', 'cha']);
function limitaCaratteristica(el) {
  if (settings.caratLibere || el.value === '') return;
  const v = parseInt(el.value, 10);
  if (!Number.isFinite(v)) { el.value = ''; return; }
  const c = Math.max(1, Math.min(30, v));
  if (String(c) !== el.value) el.value = String(c);
}
function bindField(el, root, s) {
  const k = el.dataset.f;
  if (el.type === 'checkbox') el.checked = !!s.f[k]; else el.value = s.f[k] ?? '';
  if (CARATTERISTICHE.has(k) && el.type === 'number') {
    if (!settings.caratLibere) { el.min = 1; el.max = 30; }
    el.step = 1;
  }
  el.addEventListener('input', () => {
    if (CARATTERISTICHE.has(k)) limitaCaratteristica(el);
    s.f[k] = el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value;
    recalc(root, s);
    if (el.tagName === 'TEXTAREA') chipsFor(el, s);
    if (k === 'hp' || k === 'hpmax') updateTokenBars();
    scheduleSheets();
  });
  if (el.tagName === 'TEXTAREA') chipsFor(el, s);
}
function bindSheet(root, s) {
  root.querySelectorAll('[data-f]').forEach(el => bindField(el, root, s));
  root.addEventListener('click', e => {
    const sr = e.target.closest('.sendRule');          // trascrive il testo (regole, privilegi...) in chat
    if (sr) {
      const txt = (s.f[sr.dataset.send] || '').trim();
      if (txt) addChat({ kind: 'rule', title: `${s.name} · ${sr.parentElement.firstChild.textContent.trim()}`, text: txt });
      return;
    }
    const pg = e.target.closest('.stabs button[data-pg]');            // pagine (non i pulsanti − + dello zoom)
    if (pg) {
      root.querySelectorAll('.stabs button[data-pg]').forEach(b => b.classList.toggle('on', b === pg));
      root.querySelectorAll('.spage').forEach(p => { p.hidden = p.dataset.pg !== pg.dataset.pg; });
      return;
    }
    const b = e.target.closest('[data-r]'); if (b) doRoll(s, b.dataset.r);
  });
  recalc(root, s);
}

// ---------- Modelli ----------
const fld = (label, k, type = 'text') => IC.h(`<label class="lab">${label}<input type="${type}" data-f="${k}"></label>`);
const area = (label, k, ph = '') => IC.h(`<div class="box"><h5>${label}<button type="button" class="sendRule" data-send="${k}" title="Invia questo testo in chat">⟦speechBalloon⟧</button></h5><textarea data-f="${k}" placeholder="${ph}"></textarea></div>`);
// dndHtml(): il modello «Open 5e» sta in sheet-open.js
const simpleHtml = () => IC.h(`<div class="sgrid">
  ${area('Descrizione', 'desc')}
  ${area('Tiri rapidi', 'quick', 'Scrivi [[1d20+5 | Attacco]] o [[2d6+3 | Danni]]: sotto compare un pulsante per tirare')}
  <div class="box full"><h5>Appunti</h5><textarea data-f="notes" style="min-height:160px"></textarea></div>
</div>`);

// ---------- Modello Standard: la scheda 5e in italiano (3 pagine) ----------
const STD_SKILLS = ['acro', 'anim', 'arca', 'athl', 'stea', 'inve', 'dece', 'inti', 'perf', 'insi', 'medi', 'natu', 'perception', 'pers', 'slei', 'reli', 'surv', 'hist'];
const ck = (k, title) => IC.h(`<input type="checkbox" data-f="${k}" title="${title || ''}">`);
const rows = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
function standardHtml() {
  const abil = ABIL.map(([k, , nm]) => IC.h(`<div class="ab"><b>${nm.toUpperCase()}</b><input type="number" data-f="${k}" aria-label="Punteggio di ${nm}"><button type="button" class="rb" data-r="mod:${k}" data-c="mod:${k}" title="Prova di ${nm}"></button></div>`)).join('');
  const saves = ABIL.map(([k, , nm]) => IC.h(`<div class="rl2">${ck('sp_' + k, 'Competenza')}<button type="button" class="rb" data-r="save:${k}" data-c="save:${k}"></button><span>${nm}</span></div>`)).join('');
  const skills = STD_SKILLS.map(k => { const [, nm, a] = SKILLS.find(x => x[0] === k), sh = ABIL.find(x => x[0] === a)[1]; return IC.h(`<div class="rl2">${ck('kp_' + k, 'Competenza')}<button type="button" class="rb" data-r="skill:${k}" data-c="skill:${k}"></button><span>${nm} <small>(${sh[0] + sh.slice(1).toLowerCase()})</small></span></div>`); }).join('');
  const lim = rows(6, i => IC.h(`<div class="lf"><input type="text" data-f="lf${i}n" placeholder="Nome"><span class="rest">${ck('lf' + i + 'b', 'Riposo breve')}${ck('lf' + i + 'l', 'Riposo lungo')}${ck('lf' + i + 'a', 'Alba')}</span><input type="number" data-f="lf${i}t" placeholder="Tot"><input type="number" data-f="lf${i}u" placeholder="Usi"></div>`));
  const atk = rows(8, i => IC.h(`<div class="atk"><input type="text" data-f="an${i}" placeholder="Arma"><input type="text" inputmode="text" data-f="ab${i}" placeholder="Bonus att." title="Bonus per colpire (es. +5), oppure la CD di un incantesimo a tiro salvezza (es. CD 13)"><input type="text" data-f="ad${i}" placeholder="Danni / tipo (1d8+3)"><div class="bt"><button type="button" class="rb" data-r="atk:${i}">Colpire</button><button type="button" class="rb" data-r="dmg:${i}">Danni</button></div></div>`));
  const spl = rows(9, i => IC.h(`<div class="box"><h5>Livello ${i + 1}<button type="button" class="sendRule" data-send="sp${i + 1}" title="Invia in chat">⟦speechBalloon⟧</button></h5>
      <div class="row2">${fld('Slot totali', 'sl' + (i + 1) + 't', 'number')}${fld('Slot spesi', 'sl' + (i + 1) + 'u', 'number')}</div><textarea data-f="sp${i + 1}" placeholder="Es. Palla di fuoco [[8d6 | Danni]]"></textarea></div>`));
  const inv = Array.from({ length: 20 }, (_, i) => IC.h(`<div class="iv"><input type="text" data-f="iv${i}n" placeholder="Oggetto"><input type="text" inputmode="decimal" data-f="iv${i}w" placeholder="kg"></div>`));
  return IC.h(`<div class="stabs"><button type="button" class="on" data-pg="1">Scheda</button><button type="button" data-pg="2">Personaggio</button><button type="button" data-pg="3">Incantesimi</button></div>
  <div class="spage" data-pg="1"><div class="sgrid">
    <div class="box full"><div class="hdr">${fld('Classe', 'class')}${fld('Livello', 'level', 'number')}${fld('Nome giocatore', 'player')}${fld('Razza', 'race')}${fld('Background', 'bg')}${fld('Allineamento / sesso', 'align')}</div></div>
    <div class="box"><h5>Caratteristiche</h5><div class="abil">${abil}</div>
      <div class="hdr" style="margin-top:8px"><label class="rl2">${ck('insp')}<span>Ispirazione</span></label><label class="rl2" title="Spunta: hai la reazione. Si toglie e si rimette a mano">${ck('reaz')}<span>Reazione</span></label><label class="rl2" title="Si spunta da sola quando usi un incantesimo a concentrazione, un clic la toglie. Se è spuntata, dopo i danni ti chiede il tiro salvezza">${ck('conc')}<span>Concentrazione</span></label>
        <div class="stat"><span class="lab">Bonus di competenza</span><output data-c="prof"></output></div>${fld('Competenza (manuale)', 'profb', 'number')}</div></div>
    <div class="box"><h5>Tiri salvezza</h5>${saves}</div>
    <div class="box"><h5>Abilità</h5>${skills}<div class="stat" style="margin-top:6px"><span class="lab">Saggezza (Percezione) passiva</span><output data-c="pp"></output></div></div>
    <div class="box"><h5>Combattimento</h5>
      <div class="hdr">${fld('CA', 'ac', 'number')}${fld('CA temporanea', 'actemp', 'number')}<div class="stat"><span class="lab">Iniziativa</span><button type="button" class="rb" data-r="init" data-c="init"></button></div></div>
      <div class="hp" style="margin-top:8px">${fld('PF max', 'hpmax', 'number')}${fld('PF attuali', 'hp', 'number')}${fld('PF temporanei', 'hpt', 'number')}</div>
      <div class="hdr" style="margin-top:8px">${fld('Affaticamento', 'fatigue')}${fld('Visione', 'vision')}${fld('Velocità', 'speed')}<label class="lab scuroLab">Scurovisione<input type="text" data-f="scuroV" placeholder="es. 60 ft, 18 m, no"><small class="scuroNota" aria-live="polite"></small></label></div>
      <div class="hp" style="margin-top:8px">${fld('Dadi vita (DV)', 'hd')}${fld('Totali', 'hdt', 'number')}${fld('Usati', 'hdu', 'number')}</div>
      <div class="ds"><span>Successi</span>${ck('ds1')}${ck('ds2')}${ck('ds3')}<span>Fallimenti</span>${ck('df1')}${ck('df2')}${ck('df3')}<small>TS contro morte</small></div></div>
    <div class="box"><h5>Livello di follia</h5><div class="row2">${fld('Livello', 'madness')}${fld('CD prova abilità', 'madcd', 'number')}</div></div>
    <div class="box full"><h5>Privilegi &amp; tratti limitati <small>(rb breve · rl lungo · al alba)</small></h5>${lim}</div>
    <div class="box">${'<h5>Tratti razziali &amp; privilegi da background<button type="button" class="sendRule" data-send="racial" title="Invia in chat">⟦speechBalloon⟧</button></h5><textarea data-f="racial"></textarea>'}</div>
    <div class="box full"><h5>Attacchi &amp; incantesimi</h5>${atk}
      <div class="hdr" style="margin-top:6px">${fld('CD TS incantesimi', 'spcd', 'number')}<div class="stat"><span class="lab">Bonus att. incantesimi</span><input type="number" data-f="spatk"><button type="button" class="rb" data-r="spatk">Tira</button></div></div>
      <h5 style="margin-top:8px">Munizioni</h5>${rows(3, i => `<div class="am"><input type="text" data-f="am${i}n" placeholder="Munizione"><input type="number" data-f="am${i}q" placeholder="Q.tà"></div>`)}</div>
    <div class="box full"><h5>Armatura</h5><div class="hdr">${fld('Armatura', 'ar_name')}${fld('CA', 'ar_ca', 'number')}${fld('Des max', 'ar_dexmax')}${fld('For', 'ar_for')}${fld('Scudo', 'ar_shield')}<label class="rl2">${ck('ar_dis')}<span>Svantaggio furtività</span></label></div></div>
    <div class="box"><h5>Consumabili</h5>${rows(5, i => `<div class="am"><input type="text" data-f="cn${i}n" placeholder="Consumabile"><input type="number" data-f="cn${i}u" placeholder="Nr. usi"></div>`)}
      <h5 style="margin-top:8px">Monete</h5><div class="coins">${[['mr', 'MR'], ['ma', 'MA'], ['me', 'ME'], ['mo', 'MO'], ['mp', 'MP']].map(([k, l]) => fld(l, k, 'number')).join('')}</div></div>
    <div class="box"><h5>Oggetti magici armonizzati <small>(max 3)</small></h5>${rows(3, i => `<input type="text" data-f="mi${i}" style="margin-bottom:4px">`)}</div>
    <div class="box"><h5>Competenze</h5>
      <div class="rl2"><span>Armature:</span>${ck('pa_l')} leggere ${ck('pa_m')} medie ${ck('pa_p')} pesanti ${ck('pa_s')} scudi</div>
      <div class="rl2"><span>Armi:</span>${ck('pw_s')} semplici ${ck('pw_g')} da guerra ${ck('pw_a')} altro</div>
      <textarea data-f="prof_text" placeholder="Altre competenze e strumenti"></textarea></div>
    ${area('Linguaggi', 'langs')}${area('Talenti', 'feats')}${area('Equipaggiamento', 'equip')}${area('Privilegi di classe', 'classf', 'Es. Ira [[1d12 | Dado ira]]')}
  </div></div>
  <div class="spage" data-pg="2" hidden><div class="sgrid">
    <div class="box full"><div class="hdr">${fld('Età', 'age')}${fld('Altezza', 'height')}${fld('Peso', 'weight')}${fld('Occhi', 'eyes')}${fld('Carnagione', 'skin')}${fld('Capelli', 'hair')}</div></div>
    ${area('Aspetto del personaggio', 'look')}
    <div class="box"><h5>Fazione</h5>${fld('Nome', 'faction')}<textarea data-f="symbol" placeholder="Simbolo"></textarea></div>
    ${area('Tratti caratteriali', 'traits')}${area('Ideali', 'ideals')}${area('Legami', 'bonds')}${area('Difetti', 'flaws')}${area('Nemici', 'enemies')}${area('Tratti &amp; privilegi aggiuntivi', 'extra')}
    <div class="box full"><h5>Inventario</h5><div class="invgrid"><div>${inv.slice(0, 10).join('')}</div><div>${inv.slice(10).join('')}</div></div>
      <div class="hdr" style="margin-top:8px"><div class="stat"><span class="lab">Peso trasportato (kg)</span><output data-c="wsum"></output></div><div class="stat"><span class="lab">Peso massimo trasportabile (kg)</span><output data-c="wmax"></output></div></div></div>
  </div></div>
  <div class="spage" data-pg="3" hidden><div class="sgrid">
    <div class="box full"><div class="hdr">${fld('Classe da incantatore', 'sc_class')}${fld('Caratteristica', 'sc_ab')}${fld('Bonus attacco', 'spatk', 'number')}${fld('CD tiro salvezza', 'spcd', 'number')}</div></div>
    ${area('Trucchetti', 'cantrips', 'Es. Dardo di fuoco [[1d10 | Danni]]')}${area('Incantesimi conosciuti', 'known')}${spl}
  </div></div>`);
}

// ---------- Integrazione scheda ↔ segnalino (in lavorazione): barra dei PF ----------
function updateTokenBars() {
  world.querySelectorAll('.photo[data-sheet]').forEach(p => {
    const sh = sheets.find(x => x.id === p.dataset.sheet), mx = sh ? iv(sh.f.hpmax) : 0;
    if (sh && sh.name) { p.dataset.name = sh.name; const im = p.querySelector(':scope > img'); if (im) im.alt = sh.name; }
    if (sh && sh.f && sh.f.nomeSuToken) p.dataset.nomevis = '1'; else delete p.dataset.nomevis;   // il nome si vede solo col segno di spunta
    if (mx > 0) { p.dataset.hp = '1'; p.style.setProperty('--hpv', Math.max(0, Math.min(100, Math.round(iv(sh.f.hp) / mx * 100)))); }
    else { delete p.dataset.hp; p.style.removeProperty('--hpv'); }
  });
}
