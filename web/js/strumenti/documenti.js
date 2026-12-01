// ---------- 📄 Documenti ----------
// Una scheda del menu destro per scrivere: titoli, grassetto, corsivo, font, dimensione, elenchi e le
// SEZIONI: un titolo con sotto il testo, che si chiude con la freccia a sinistra e si indenta da solo.
// L'editor è TipTap (web/lib/editor-documenti.min.js, sorgente in sviluppo/strumenti/editor-documenti/).
// Per ora i documenti sono di chi li scrive: stanno nello stato della campagna (persist 'docs') e non
// si condividono in rete.
(function () {
  const tr = window.tr || (s => s);
  const $ = id => document.getElementById(id);
  const pane = $('tab-docs');
  if (!pane) return;

  const MAX_DOCS = 300, MAX_BYTES = 2 * 1024 * 1024;       // per documento
  const FONT = [['', 'Font'], ['Georgia, "Times New Roman", serif', 'Serif'], ['system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', 'Sans'],
    ['ui-monospace, Menlo, Consolas, monospace', 'Macchina da scrivere'], ['"Palatino Linotype", Palatino, "Book Antiqua", serif', 'Palatino'],
    ['"Brush Script MT", "Segoe Script", "Apple Chancery", cursive', 'Calligrafico']];
  const DIM = [12, 14, 16, 18, 20, 24, 28, 32, 40];

  let D = { v: 1, docs: [] }, pronto = false, aperto = null, ed = null, timer = 0, sporco = false, caricamento = null;

  const nuovoId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const IC = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  pane.innerHTML = `
    <div id="docElenco">
      <div class="row"><button id="docNuovo" type="button" class="btn">＋ Nuovo documento</button></div>
      <input id="docCerca" type="search" placeholder="Cerca nei documenti…" autocomplete="off" aria-label="Cerca nei documenti">
      <p class="note"><span class="soloMouse">Clic per aprire un documento.</span><span class="soloTocco">Tocca un documento per aprirlo.</span> I documenti sono tuoi e restano nella campagna: per ora non si condividono con gli altri.</p>
      <div id="docLista" role="list"></div>
    </div>
    <div id="docEditor" hidden>
      <div class="docTesta">
        <button id="docIndietro" type="button" class="btn ghost" title="Torna all'elenco" aria-label="Torna all'elenco">${IC('<path d="M15 6l-6 6 6 6"/>')}</button>
        <input id="docTitolo" type="text" maxlength="120" placeholder="Senza titolo" aria-label="Titolo del documento" autocomplete="off">
        <button id="docEsporta" type="button" class="btn ghost" title="Salva una copia (.html)" aria-label="Salva una copia">${IC('<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>')}</button>
      </div>
      <div id="docBarra" role="toolbar" aria-label="Formato del testo">
        <div class="docRiga1">
          <select id="docStile" aria-label="Stile del paragrafo" title="Stile del paragrafo"><option value="p">Testo</option><option value="1">Titolo 1</option><option value="2">Titolo 2</option><option value="3">Titolo 3</option></select>
          <select id="docFont" aria-label="Font" title="Font">${FONT.map(([v, n]) => `<option value="${esc(v)}">${tr(n)}</option>`).join('')}</select>
          <select id="docDim" aria-label="Dimensione" title="Dimensione del testo"><option value="">Dim.</option>${DIM.map(n => `<option value="${n}px">${n}</option>`).join('')}</select>
        </div>
        <div class="docRiga2">
          <div class="docGruppo" role="group" aria-label="Carattere">
            <button type="button" data-c="bold" title="Grassetto (Ctrl+B)" aria-label="Grassetto"><b>B</b></button>
            <button type="button" data-c="italic" title="Corsivo (Ctrl+I)" aria-label="Corsivo"><i>I</i></button>
            <button type="button" data-c="underline" title="Sottolineato (Ctrl+U)" aria-label="Sottolineato"><u>U</u></button>
          </div>
          <div class="docGruppo" role="group" aria-label="Elenchi">
            <button type="button" data-c="bulletList" title="Elenco puntato" aria-label="Elenco puntato">${IC('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>')}</button>
            <button type="button" data-c="orderedList" title="Elenco numerato" aria-label="Elenco numerato">${IC('<path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v4M4 14c0-1 2-1 2 0s-2 2-2 3h2"/>')}</button>
          </div>
          <div class="docGruppo" role="group" aria-label="Rientro">
            <button type="button" data-c="riduci" title="Togli il rientro (Maiusc+Tab)" aria-label="Togli il rientro">${IC('<path d="M3 5h18M13 10h8M13 15h8M3 20h18M8 9l-4 3 4 3"/>')}</button>
            <button type="button" data-c="rientra" title="Rientra di 3 spazi (Tab): la riga diventa parte di quella sopra" aria-label="Rientra la riga">${IC('<path d="M3 5h18M13 10h8M13 15h8M3 20h18M4 9l4 3-4 3"/>')}</button>
          </div>
          <div class="docGruppo" role="group" aria-label="Righe rientrate">
            <button type="button" data-c="chiudiTutto" title="Chiudi tutte le parti con le righe rientrate" aria-label="Chiudi tutto">${IC('<path d="M7 4l5 5 5-5M7 20l5-5 5 5"/>')}</button>
            <button type="button" data-c="apriTutto" title="Apri tutte le parti" aria-label="Apri tutto">${IC('<path d="M7 9l5-5 5 5M7 15l5 5 5-5"/>')}</button>
          </div>
          <div class="docGruppo" role="group" aria-label="Cronologia">
            <button type="button" data-c="undo" title="Annulla (Ctrl+Z)" aria-label="Annulla">${IC('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button>
            <button type="button" data-c="redo" title="Ripeti (Ctrl+Maiusc+Z)" aria-label="Ripeti">${IC('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>')}</button>
          </div>
        </div>
      </div>
      <p class="note docAiuto">Premi Tab a inizio riga per rientrarla: le righe rientrate stanno sotto quella sopra e si chiudono con la freccia a sinistra. Esc, poi Tab per uscire dal testo.</p>
      <div id="docPagina" data-noi18n></div>
      <p class="note" id="docStato" aria-live="polite"></p>
    </div>`;
  const lista = $('docLista'), cerca = $('docCerca'), vElenco = $('docElenco'), vEditor = $('docEditor'), pagina = $('docPagina'), titolo = $('docTitolo'), stato = $('docStato');

  // i documenti fatti con la prima versione avevano blocchi «sezione»: diventano righe rientrate
  function migra(json) {
    if (!json || typeof json !== 'object') return json;
    const righe = (nodi, lv) => {
      const out = [];
      for (const n of nodi || []) {
        if (n.type === 'sezione') {
          const [t, c] = n.content || [];
          const tit = { type: 'paragraph', content: [{ type: 'text', text: ' '.repeat(3 * lv) }, ...((t && t.content) || [])] };
          if (!tit.content[0].text) tit.content.shift();
          out.push(tit, ...righe((c && c.content) || [], lv + 1));
        } else if (lv && n.type === 'paragraph') {
          out.push({ ...n, attrs: undefined, content: [{ type: 'text', text: ' '.repeat(3 * lv) }, ...(n.content || [])] });
        } else out.push(n);
      }
      return out;
    };
    return JSON.stringify(json).includes('"sezione"') ? { ...json, content: righe(json.content, 0) } : json;
  }

  // ---- salvataggio ----
  const salva = (flush) => {
    clearTimeout(timer); timer = 0;
    if (!pronto) return;
    if (aperto && ed) catturaAperto();
    persist.save('docs', D, flush);
    sporco = false; stato.textContent = tr('Salvato');
  };
  const programma = () => { sporco = true; stato.textContent = tr('Salvo…'); clearTimeout(timer); timer = setTimeout(() => salva(false), 700); };
  function catturaAperto() {
    const d = aperto; if (!d || !ed) return;
    d.json = ed.json(); d.chiuse = ed.chiuse(); d.testo = ed.testo().slice(0, 300); d.at = Date.now();
    d.titolo = titolo.value.trim().slice(0, 120);
  }
  addEventListener('pagehide', () => { if (sporco) salva(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && sporco) salva(true); });

  // ---- elenco ----
  const quando = t => { try { return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  function disegnaElenco() {
    const q = cerca.value.trim().toLowerCase();
    const v = D.docs.slice().sort((a, b) => (b.at || 0) - (a.at || 0))
      .filter(d => !q || (d.titolo || '').toLowerCase().includes(q) || (d.testo || '').toLowerCase().includes(q));
    lista.innerHTML = '';
    if (!v.length) { lista.appendChild(el('p', 'empty', q ? tr('Nessun documento trovato.') : tr('Ancora nessun documento: crea il primo con «Nuovo documento».'))); return; }
    for (const d of v) {
      const r = el('div', 'docRiga'); r.setAttribute('role', 'listitem');
      const b = el('button', 'docApri', `<span class="nm" data-noi18n>${esc(d.titolo || tr('Senza titolo'))}</span><small data-noi18n>${esc(quando(d.at))}${d.testo ? ' · ' + esc(d.testo.replace(/\s+/g, ' ').slice(0, 60)) : ''}</small>`);
      b.type = 'button'; b.addEventListener('click', () => apri(d.id));
      const dup = el('button', 'docMini', IC('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'));
      dup.type = 'button'; dup.title = tr('Duplica'); dup.setAttribute('aria-label', tr('Duplica'));
      dup.addEventListener('click', () => duplica(d));
      const del = el('button', 'docMini', IC('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'));
      del.type = 'button'; del.title = tr('Elimina'); del.setAttribute('aria-label', tr('Elimina'));
      del.addEventListener('click', () => elimina(d));
      r.append(b, dup, del); lista.appendChild(r);
    }
  }
  cerca.addEventListener('input', disegnaElenco);
  cerca.addEventListener('keydown', e => e.stopPropagation());

  function nuovo() {
    if (D.docs.length >= MAX_DOCS) { alert(tr('Troppi documenti: eliminane qualcuno.')); return; }
    const d = { id: nuovoId(), titolo: '', json: null, chiuse: [], testo: '', at: Date.now() };
    D.docs.push(d); salva(false); apri(d.id, true);
  }
  function duplica(d) {
    if (D.docs.length >= MAX_DOCS) return;
    const c = JSON.parse(JSON.stringify(d));
    c.id = nuovoId(); c.titolo = ((d.titolo || tr('Senza titolo')) + ' ' + tr('(copia)')).slice(0, 120); c.at = Date.now();
    D.docs.push(c); salva(false); disegnaElenco();
  }
  function elimina(d) {
    if (!confirm(tr('Eliminare «{n}»?').replace('{n}', d.titolo || tr('Senza titolo')))) return;
    D.docs = D.docs.filter(x => x !== d); salva(false); disegnaElenco();
  }
  $('docNuovo').addEventListener('click', nuovo);

  // ---- editor ----
  const barra = $('docBarra');
  function aggiornaBarra() {
    if (!ed) return;
    const e = ed.editor, attivo = n => e.isActive(n);
    barra.querySelectorAll('button[data-c]').forEach(b => {
      const c = b.dataset.c;
      if (['bold', 'italic', 'underline', 'bulletList', 'orderedList'].includes(c)) { const on = attivo(c); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
      if (c === 'undo') b.disabled = !e.can().undo();
      if (c === 'redo') b.disabled = !e.can().redo();
    });
    const lv = [1, 2, 3].find(n => e.isActive('heading', { level: n }));
    if (document.activeElement !== $('docStile')) $('docStile').value = lv ? String(lv) : 'p';
    const a = e.getAttributes('textStyle');
    if (document.activeElement !== $('docFont')) { const f = a.fontFamily || ''; $('docFont').value = [...$('docFont').options].some(o => o.value === f) ? f : ''; }
    if (document.activeElement !== $('docDim')) { const s = a.fontSize || ''; $('docDim').value = [...$('docDim').options].some(o => o.value === s) ? s : ''; }
  }
  function apri(id, nuovoDoc) {
    const d = D.docs.find(x => x.id === id); if (!d) return;
    chiudiEditor();
    if (!window.LibreEditorDoc) { stato.textContent = tr('L\'editor non si è caricato: riapri la pagina.'); }
    aperto = d; vElenco.hidden = true; vEditor.hidden = false;
    titolo.value = d.titolo || '';
    pagina.innerHTML = '';
    if (!window.LibreEditorDoc) return;
    ed = LibreEditorDoc.crea(pagina, {
      json: migra(d.json) || undefined, chiuse: d.chiuse || [], editabile: true, segnaposto: tr('Documento'), etichettaFreccia: tr('Apri o chiudi le righe rientrate sotto'),
      alCambio: () => { programma(); aggiornaBarra(); },
      alCambioChiuse: programma
    });
    ed.editor.on('selectionUpdate', aggiornaBarra);
    ed.editor.on('transaction', aggiornaBarra);
    pagina.addEventListener('keydown', e => e.stopPropagation());     // Canc, frecce, Ctrl+Z restano del testo
    aggiornaBarra(); stato.textContent = '';
    if (nuovoDoc) titolo.focus(); else setTimeout(inizio, 0);
  }
  function chiudiEditor() {
    if (ed) { if (sporco || aperto) { catturaAperto(); } ed.distruggi(); ed = null; }
    pagina.innerHTML = '';
  }
  function indietro() {
    if (ed) { catturaAperto(); salva(false); }
    chiudiEditor(); aperto = null; vEditor.hidden = true; vElenco.hidden = false; disegnaElenco();
  }
  $('docIndietro').addEventListener('click', indietro);
  const inizio = () => { if (!ed) return; ed.editor.view.dom.focus(); ed.editor.commands.focus('start'); };
  titolo.addEventListener('input', () => { if (aperto) { aperto.titolo = titolo.value.slice(0, 120); programma(); } });
  titolo.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); inizio(); } });

  barra.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });   // il testo non perde il cursore
  barra.addEventListener('click', e => {
    const b = e.target.closest('button[data-c]'); if (!b || !ed) return;
    const c = ed.editor.chain().focus();
    switch (b.dataset.c) {
      case 'bold': c.toggleBold().run(); break;
      case 'italic': c.toggleItalic().run(); break;
      case 'underline': c.toggleUnderline().run(); break;
      case 'bulletList': c.toggleBulletList().run(); break;
      case 'orderedList': c.toggleOrderedList().run(); break;
      case 'rientra': c.rientra().run(); break;
      case 'riduci': c.riduci().run(); break;
      case 'chiudiTutto': c.chiudiTutto().run(); break;
      case 'apriTutto': c.apriTutto().run(); break;
      case 'undo': c.undo().run(); break;
      case 'redo': c.redo().run(); break;
    }
  });
  $('docStile').addEventListener('change', e => {
    if (!ed) return; const v = e.target.value, c = ed.editor.chain().focus();
    if (v === 'p') c.setParagraph().run(); else c.setHeading({ level: +v }).run();
  });
  $('docFont').addEventListener('change', e => { if (!ed) return; const c = ed.editor.chain().focus(); if (e.target.value) c.setFontFamily(e.target.value).run(); else c.unsetFontFamily().run(); });
  $('docDim').addEventListener('change', e => { if (!ed) return; const c = ed.editor.chain().focus(); if (e.target.value) c.setFontSize(e.target.value).run(); else c.unsetFontSize().run(); });

  $('docEsporta').addEventListener('click', () => {
    if (!ed || !aperto) return; catturaAperto();
    const nome = (aperto.titolo || 'documento').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'documento';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(aperto.titolo || '')}</title></head><body>${ed.html()}</body></html>`;
    const a = el('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = nome + '.html';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  // ---- caricamento (quando la mappa è pronta si sa se c'è il server) ----
  const primaDopo = window.afterBoardLoad;
  window.afterBoardLoad = function () { const r = primaDopo && primaDopo.apply(this, arguments); carica(); return r; };
  function carica() {
    if (caricamento) return; caricamento = persist.load('docs').then(v => {
      if (v && Array.isArray(v.docs)) D = { v: 1, docs: v.docs.filter(d => d && typeof d.id === 'string').slice(0, MAX_DOCS) };
      pronto = true; disegnaElenco();
    });
  }
  disegnaElenco();
  window.Documenti = { apri, nuovo, elenco: () => D.docs.slice() };
})();
