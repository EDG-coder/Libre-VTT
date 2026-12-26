// ---------- 📄 Documenti ----------
// Una scheda del menu destro per scrivere: titoli, grassetto, corsivo, font, dimensione, elenchi e le
// SEZIONI: un titolo con sotto il testo, che si chiude con la freccia a sinistra e si indenta da solo.
// L'editor è TipTap (web/lib/editor-documenti.min.js, sorgente in sviluppo/strumenti/editor-documenti/).
// Due tipi di documento: PRIVATI (di chi li scrive, nello stato della campagna: persist 'docs') e CONDIVISI
// (in una partita: li crea chi vuole, sceglie chi li vede e chi li modifica; il master vede e modifica tutto; si scrive
// insieme in tempo reale con i cursori colorati; la parte di rete è in documenti-rete.js e nel motore di partita).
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

  let sessione = null, apertoRete = null, D = { v: 1, docs: [] }, pronto = false, aperto = null, ed = null, timer = 0, sporco = false, caricamento = null;

  const nuovoId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const ICO = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  pane.innerHTML = IC.h(`
    <div id="docElenco">
      <div class="row"><button id="docNuovo" type="button" class="btn">＋ Nuovo documento</button></div>
      <input id="docCerca" type="search" placeholder="Cerca nei documenti…" autocomplete="off" aria-label="Cerca nei documenti">
      <p class="note" id="docNotaElenco"></p>
      <div id="docLista" role="list"></div>
    </div>
    <div id="docForm" hidden>
      <h3 id="docFormTit"></h3>
      <label class="docCampo">Titolo<input id="docFTitolo" type="text" maxlength="120" autocomplete="off" placeholder="Senza titolo"></label>
      <fieldset class="docCampo" id="docFTipo"><legend>Dove sta</legend>
        <label class="docScelta"><input type="radio" name="docTipo" value="p"> Solo per me, su questo dispositivo</label>
        <label class="docScelta"><input type="radio" name="docTipo" value="c" checked> Condiviso nella partita</label>
      </fieldset>
      <div id="docFCond">
        <fieldset class="docCampo"><legend>Chi può vedere</legend>
          <label class="docScelta"><input type="radio" name="docVedi" value="tutti" checked> Tutti</label>
          <label class="docScelta"><input type="radio" name="docVedi" value="alcuni"> Solo alcuni</label>
          <div class="docPersone" id="docVediP"></div>
        </fieldset>
        <fieldset class="docCampo"><legend>Chi può modificare</legend>
          <label class="docScelta"><input type="radio" name="docMod" value="nessuno" checked> Solo io</label>
          <label class="docScelta"><input type="radio" name="docMod" value="alcuni"> Solo alcuni</label>
          <label class="docScelta"><input type="radio" name="docMod" value="tutti"> Tutti</label>
          <div class="docPersone" id="docModP"></div>
        </fieldset>
        <p class="note">Il master vede e modifica sempre tutto, e può cambiare la condivisione di ogni documento come chi l'ha creato.</p>
      </div>
      <div class="row"><button id="docFOk" type="button" class="btn"></button><button id="docFAnnulla" type="button" class="btn ghost">Indietro</button></div>
    </div>
    <div id="docEditor" hidden>
      <div class="docTesta">
        <button id="docIndietro" type="button" class="btn ghost" title="Torna all'elenco" aria-label="Torna all'elenco">${ICO('<path d="M15 6l-6 6 6 6"/>')}</button>
        <input id="docTitolo" type="text" maxlength="120" placeholder="Senza titolo" aria-label="Titolo del documento" autocomplete="off">
        <button id="docCondividi" type="button" class="btn ghost" title="Chi può vedere e modificare" aria-label="Condivisione" hidden>${ICO('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 1 3 3 3 5"/>')}</button>
        <button id="docEsporta" type="button" class="btn ghost" title="Salva una copia (.html)" aria-label="Salva una copia">${ICO('<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>')}</button>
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
            <button type="button" data-c="bulletList" title="Elenco puntato" aria-label="Elenco puntato">${ICO('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>')}</button>
            <button type="button" data-c="orderedList" title="Elenco numerato" aria-label="Elenco numerato">${ICO('<path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v4M4 14c0-1 2-1 2 0s-2 2-2 3h2"/>')}</button>
          </div>
          <div class="docGruppo" role="group" aria-label="Rientro">
            <button type="button" data-c="riduci" title="Togli il rientro (Maiusc+Tab)" aria-label="Togli il rientro">${ICO('<path d="M3 5h18M13 10h8M13 15h8M3 20h18M8 9l-4 3 4 3"/>')}</button>
            <button type="button" data-c="rientra" title="Rientra di 3 spazi (Tab): la riga diventa parte di quella sopra" aria-label="Rientra la riga">${ICO('<path d="M3 5h18M13 10h8M13 15h8M3 20h18M4 9l4 3-4 3"/>')}</button>
          </div>
          <div class="docGruppo" role="group" aria-label="Righe rientrate">
            <button type="button" data-c="chiudiTutto" title="Chiudi tutte le parti con le righe rientrate" aria-label="Chiudi tutto">${ICO('<path d="M7 4l5 5 5-5M7 20l5-5 5 5"/>')}</button>
            <button type="button" data-c="apriTutto" title="Apri tutte le parti" aria-label="Apri tutto">${ICO('<path d="M7 9l5-5 5 5M7 15l5 5 5-5"/>')}</button>
          </div>
          <div class="docGruppo" role="group" aria-label="Cronologia">
            <button type="button" data-c="undo" title="Annulla (Ctrl+Z)" aria-label="Annulla (Ctrl+Z)">${ICO('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button>
            <button type="button" data-c="redo" title="Ripeti (Ctrl+Maiusc+Z)" aria-label="Ripeti">${ICO('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>')}</button>
          </div>
        </div>
      </div>
      <p class="note docInfo" id="docInfo" aria-live="polite" hidden></p>
      <p class="note docAiuto">Premi Tab a inizio riga per rientrarla: le righe rientrate stanno sotto quella sopra e si chiudono con la freccia a sinistra. Esc, poi Tab per uscire dal testo.</p>
      <div id="docPagina" data-noi18n></div>
      <p class="note" id="docStato" aria-live="polite"></p>
    </div>`);
  const lista = $('docLista'), cerca = $('docCerca'), vElenco = $('docElenco'), vEditor = $('docEditor'), pagina = $('docPagina'), titolo = $('docTitolo'), stato = $('docStato'), info = $('docInfo'), vForm = $('docForm');
  const DR = () => window.DocumentiRete || null;
  const retePronta = () => !!(DR() && DR().attivo());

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
    if (aperto && ed && !sessione) catturaAperto();
    persist.save('docs', D, flush);
    sporco = false; stato.textContent = tr('Salvato');
  };
  const programma = () => { sporco = true; stato.textContent = tr('Salvo…'); clearTimeout(timer); timer = setTimeout(() => salva(false), 700); };
  function catturaAperto() {
    const d = aperto; if (!d || !ed || sessione) return;
    d.json = ed.json(); d.chiuse = ed.chiuse(); d.testo = ed.testo().slice(0, 300); d.at = Date.now();
    d.titolo = titolo.value.trim().slice(0, 120);
  }
  addEventListener('pagehide', () => { if (sporco) salva(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && sporco) salva(true); });

  // ---- elenco ----
  const quando = t => { try { return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const mini = (svg, tit, f) => { const b = el('button', 'docMini', svg); b.type = 'button'; b.title = tr(tit); b.setAttribute('aria-label', tr(tit)); b.addEventListener('click', f); return b; };
  const ICONA_DUP = ICO('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>');
  const ICONA_DEL = ICO('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>');
  const ICONA_CON = ICO('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 1 3 3 3 5"/>');
  const chiTesto = d => {
    const f = v => v === 'tutti' ? tr('tutti') : (Array.isArray(v) ? (v.length ? tr('alcuni') : tr('nessuno')) : tr(v));
    return tr('Vede: {v} · Modifica: {m}').replace('{v}', f(d.vedi)).replace('{m}', f(d.modifica));
  };
  function disegnaElenco() {
    const q = cerca.value.trim().toLowerCase();
    const rete = retePronta();
    $('docNotaElenco').innerHTML = tr('<span class="soloMouse">Clic per aprire un documento.</span><span class="soloTocco">Tocca un documento per aprirlo.</span>') + ' ' +
      (rete ? tr('I documenti condivisi si scrivono insieme agli altri, in tempo reale; quelli privati restano su questo dispositivo.') : tr('I documenti sono tuoi e restano nella campagna. In una partita puoi anche scriverli insieme agli altri.'));
    const filtra = (t, x) => !q || (t || '').toLowerCase().includes(q) || (x || '').toLowerCase().includes(q);
    lista.innerHTML = '';
    const condivisi = rete ? DR().lista().filter(d => filtra(d.title, '')).sort((a, b) => (b.at || 0) - (a.at || 0)) : [];
    const privati = D.docs.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).filter(d => filtra(d.titolo, d.testo));
    if (condivisi.length) {
      lista.appendChild(el('h4', 'docGruppoTit', tr('Condivisi nella partita')));
      for (const d of condivisi) {
        const r = el('div', 'docRiga'); r.setAttribute('role', 'listitem');
        const chi = d.puoi === 'o' ? (d.owner === DR().io() ? tr('tuo') : tr('di {n}').replace('{n}', d.ownerName || '?')) : tr('di {n}').replace('{n}', d.ownerName || '?');
        const b = el('button', 'docApri', IC.h(`<span class="nm" data-noi18n>⟦bustsInSilhouette⟧ ${esc(d.title || tr('Senza titolo'))}</span><small data-noi18n>${esc(chi)} · ${esc(d.puoi === 'r' ? tr('solo lettura') : d.puoi === 'rw' ? tr('puoi modificare') : tr('controllo totale'))}${d.puoi === 'o' ? ' · ' + esc(chiTesto(d)) : ''}</small>`));
        b.type = 'button'; b.addEventListener('click', () => apriRete(d.id));
        r.appendChild(b);
        if (d.puoi === 'o') {
          r.appendChild(mini(ICONA_CON, 'Chi può vedere e modificare', () => apriForm({ rete: d })));
          r.appendChild(mini(ICONA_DEL, 'Elimina', () => { if (confirm(tr('Eliminare «{n}» per tutti?').replace('{n}', d.title || tr('Senza titolo')))) DR().elimina(d.id); }));
        }
        lista.appendChild(r);
      }
    }
    if (rete && (condivisi.length || privati.length)) lista.appendChild(el('h4', 'docGruppoTit', tr('Privati, solo su questo dispositivo')));
    for (const d of privati) {
      const r = el('div', 'docRiga'); r.setAttribute('role', 'listitem');
      const b = el('button', 'docApri', IC.h(`<span class="nm" data-noi18n>${esc(d.titolo || tr('Senza titolo'))}</span><small data-noi18n>${esc(quando(d.at))}${d.testo ? ' · ' + esc(d.testo.replace(/\s+/g, ' ').slice(0, 60)) : ''}</small>`));
      b.type = 'button'; b.addEventListener('click', () => apri(d.id));
      r.appendChild(b);
      if (rete) r.appendChild(mini(ICONA_CON, 'Condividi nella partita', () => apriForm({ privato: d })));
      r.append(mini(ICONA_DUP, 'Duplica', () => duplica(d)), mini(ICONA_DEL, 'Elimina', () => elimina(d)));
      lista.appendChild(r);
    }
    if (!condivisi.length && !privati.length) lista.appendChild(el('p', 'empty', q ? tr('Nessun documento trovato.') : tr('Ancora nessun documento: crea il primo con «Nuovo documento».')));
  }
  cerca.addEventListener('input', disegnaElenco);
  cerca.addEventListener('keydown', e => e.stopPropagation());

  function nuovoPrivato(titoloIniziale) {
    if (D.docs.length >= MAX_DOCS) { alert(tr('Troppi documenti: eliminane qualcuno.')); return null; }
    const d = { id: nuovoId(), titolo: titoloIniziale || '', json: null, chiuse: [], testo: '', at: Date.now() };
    D.docs.push(d); salva(false); return d;
  }
  function nuovo() {
    if (retePronta()) { apriForm({}); return; }
    const d = nuovoPrivato(); if (d) apri(d.id, true);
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
  if (window.DocumentiRete) DocumentiRete.ascolta(() => { if (!vElenco.hidden) disegnaElenco(); if (!vForm.hidden) ridisegnaPersone(); });

  // ---- modulo: nuovo documento / condivisione ----
  // ctx: {} nuovo · {privato: d} condividi un documento privato · {rete: d} cambia la condivisione di uno condiviso
  let ctxForm = null;
  const radio = n => (pane.querySelector(`input[name="${n}"]:checked`) || {}).value;
  const impostaRadio = (n, v) => { const r = pane.querySelector(`input[name="${n}"][value="${v}"]`); if (r) r.checked = true; };
  function disegnaPersone(box, scelte) {
    box.innerHTML = '';
    const io = DR().io(), v = DR().persone().filter(p => p.t !== io);
    if (!v.length) { box.appendChild(el('p', 'note', esc(tr('Non c\'è nessun altro giocatore nella partita: potrai cambiarlo dopo.')))); return; }
    for (const p of v) {
      const l = el('label', 'docScelta'), c = el('input'); c.type = 'checkbox'; c.value = p.t; c.checked = scelte.has(p.t);
      l.append(c, document.createTextNode(' ' + p.n)); l.querySelector('input').dataset.noi18n = '1'; box.appendChild(l);
    }
  }
  const spunte = box => new Set([...box.querySelectorAll('input:checked')].map(i => i.value));
  let scVedi = new Set(), scMod = new Set();
  function ridisegnaPersone() {
    if (!retePronta()) return;
    const aggiorna = () => {
      $('docVediP').hidden = radio('docVedi') !== 'alcuni'; $('docModP').hidden = radio('docMod') !== 'alcuni';
      $('docFCond').hidden = radio('docTipo') !== 'c';
    };
    disegnaPersone($('docVediP'), scVedi); disegnaPersone($('docModP'), scMod); aggiorna();
  }
  function apriForm(ctx) {
    ctxForm = ctx; chiudiEditor(); aperto = null; apertoRete = null;
    vElenco.hidden = true; vEditor.hidden = true; vForm.hidden = false;
    const rete = ctx.rete, priv = ctx.privato;
    $('docFormTit').textContent = rete ? tr('Chi può vedere e modificare') : priv ? tr('Condividi nella partita') : tr('Nuovo documento');
    $('docFOk').textContent = rete ? tr('Salva') : tr('Crea');
    $('docFTitolo').value = rete ? rete.title : priv ? (priv.titolo || '') : '';
    $('docFTipo').hidden = !!rete || !!priv;
    impostaRadio('docTipo', rete || priv ? 'c' : 'c');
    const dVedi = rete ? rete.vedi : 'tutti', dMod = rete ? rete.modifica : [];
    impostaRadio('docVedi', dVedi === 'tutti' ? 'tutti' : 'alcuni');
    impostaRadio('docMod', dMod === 'tutti' ? 'tutti' : (dMod.length ? 'alcuni' : 'nessuno'));
    scVedi = new Set(Array.isArray(dVedi) ? dVedi : []); scMod = new Set(Array.isArray(dMod) ? dMod : []);
    $('docVediP').innerHTML = ''; $('docModP').innerHTML = '';
    ridisegnaPersone();
    $('docFTitolo').focus();
  }
  pane.addEventListener('change', e => { if (e.target.name === 'docVedi' || e.target.name === 'docMod' || e.target.name === 'docTipo') { scVedi = spunte($('docVediP')); scMod = spunte($('docModP')); ridisegnaPersone(); } });
  function chiudiForm() { vForm.hidden = true; vElenco.hidden = false; ctxForm = null; disegnaElenco(); }
  $('docFAnnulla').addEventListener('click', chiudiForm);
  $('docFTitolo').addEventListener('keydown', e => e.stopPropagation());
  $('docFOk').addEventListener('click', () => {
    const ctx = ctxForm || {}, t = $('docFTitolo').value.trim().slice(0, 120);
    const privato = !ctx.rete && !ctx.privato && radio('docTipo') === 'p';
    if (privato) { const d = nuovoPrivato(t); vForm.hidden = true; if (d) apri(d.id, true); return; }
    const vedi = radio('docVedi') === 'tutti' ? 'tutti' : [...spunte($('docVediP'))];
    // «Solo alcuni» non vale più di «solo io» se non ne scegli nessuno: chi modifica vede comunque
    const modifica = radio('docMod') === 'tutti' ? 'tutti' : radio('docMod') === 'alcuni' ? [...spunte($('docModP'))] : [];
    if (ctx.rete) { DR().meta(ctx.rete.id, { title: t || ctx.rete.title, vedi, modifica }); chiudiForm(); return; }
    const id = DR().nuovoId();
    const x = { id, title: t, vedi, modifica };
    if (ctx.privato) {
      // il contenuto del documento privato diventa il documento condiviso (e il privato sparisce)
      try {
        const tmp = el('div'); tmp.style.display = 'none'; document.body.appendChild(tmp);
        const e2 = LibreEditorDoc.crea(tmp, { json: migra(ctx.privato.json) || undefined, editabile: false });
        x.u = e2.comeCondiviso(); e2.distruggi(); tmp.remove();
        if (!x.title) x.title = ctx.privato.titolo || '';
      } catch (er) { console.error(er); }
      D.docs = D.docs.filter(d => d !== ctx.privato); salva(false);
    }
    DR().crea(x);
    vForm.hidden = true; apertoPendente = id;
    // quando il server lo conferma compare nell'elenco: allora si apre
    const f = DR().ascolta(() => { if (DR().doc(id)) { f(); if (apertoPendente === id) { apertoPendente = null; apriRete(id); } } });
    setTimeout(() => { f(); if (apertoPendente === id) { apertoPendente = null; if (vEditor.hidden) { vForm.hidden = true; vElenco.hidden = false; disegnaElenco(); } } }, 8000);
  });
  let apertoPendente = null;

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
    if (ed) { if (!sessione && (sporco || aperto)) { catturaAperto(); } ed.distruggi(); ed = null; }
    if (sessione) { try { sessione.chiudi(); } catch {} sessione = null; }
    apertoRete = null; info.hidden = true; info.textContent = ''; $('docCondividi').hidden = true;
    titolo.readOnly = false; pagina.classList.remove('soloLettura');
    pagina.innerHTML = '';
  }
  function indietro() {
    if (ed && !sessione) { catturaAperto(); salva(false); }
    chiudiEditor(); aperto = null; vEditor.hidden = true; vForm.hidden = true; vElenco.hidden = false; disegnaElenco();
  }

  // ---- documento condiviso: si scrive insieme, con i cursori degli altri ----
  function apriRete(id) {
    if (!retePronta()) return;
    const meta = DR().doc(id); if (!meta) return;
    chiudiEditor(); aperto = null;
    vElenco.hidden = true; vForm.hidden = true; vEditor.hidden = false;
    apertoRete = meta; titolo.value = meta.title || ''; pagina.innerHTML = ''; stato.textContent = tr('Mi collego…');
    let puoi = meta.puoi, presenti = [];
    const mostraInfo = () => {
      const parti = [];
      if (puoi === 'r') parti.push(tr('Sola lettura: puoi guardare ma non modificare.'));
      info.textContent = parti.join(' · ');
      // chi sta scrivendo con te: ognuno col suo colore, come il suo cursore
      const visti = new Map();
      for (const x of presenti) if (x.nome && !visti.has(x.nome)) visti.set(x.nome, x.colore);
      if (visti.size) {
        if (parti.length) info.append(' · ');
        info.append(tr('Con te:') + ' ');
        for (const [nome, col] of visti) {
          const b = el('span', 'docChi'); b.textContent = nome;
          const c = DR().coloreOk(col) || DR().colore(nome); b.style.backgroundColor = c;
          info.append(b);
        }
      }
      info.hidden = !parti.length && !visti.size;
    };
    const applicaPuoi = () => {
      const m = DR().doc(id) || apertoRete;
      titolo.readOnly = puoi !== 'o'; pagina.classList.toggle('soloLettura', puoi === 'r');
      $('docCondividi').hidden = puoi !== 'o'; barra.classList.toggle('spenta', puoi === 'r');
      if (ed) ed.editabile(puoi !== 'r');
      mostraInfo(); void m;
    };
    const s = DR().apri(id, {
      stato: p => { puoi = p; stato.textContent = tr('Collegato: le modifiche arrivano subito'); applicaPuoi(); },
      puoi: p => { puoi = p; applicaPuoi(); },
      presenti: v => { presenti = v; mostraInfo(); },
      revoca: motivo => {
        sessione = null; ed && ed.distruggi(); ed = null; pagina.innerHTML = '';
        alert(tr('Il documento si è chiuso: {m}').replace('{m}', motivo ? tr(motivo) : ''));
        indietro();
      }
    });
    if (!s || !window.LibreEditorDoc) { stato.textContent = tr('L\'editor non si è caricato: riapri la pagina.'); return; }
    sessione = s;
    const mio = DR().mio && DR().mio();
    const io = (mio && mio.nome) || (typeof NET !== 'undefined' && NET.me && NET.me.name) || tr('Giocatore');
    const utente = { name: io, color: (mio && mio.colore) || DR().colore(io) };
    pagina.style.caretColor = utente.color;          // anche il tuo cursore ha il tuo colore
    // la sessione nasce con lo stato a null, e l'editor aggiorna solo dei campi (setLocalStateField non fa niente
    // su uno stato null): senza questo il proprio cursore non partirebbe mai e gli altri non ci vedrebbero
    s.awareness.setLocalState({ user: utente });
    ed = LibreEditorDoc.crea(pagina, {
      editabile: puoi !== 'r', chiuse: [], segnaposto: tr('Documento'), etichettaFreccia: tr('Apri o chiudi le righe rientrate sotto'),
      collab: { ydoc: s.ydoc, awareness: s.awareness, utente },
      alCambio: () => { aggiornaBarra(); },
      alCambioChiuse: () => {}
    });
    ed.editor.on('selectionUpdate', aggiornaBarra);
    ed.editor.on('transaction', aggiornaBarra);
    pagina.addEventListener('keydown', e => e.stopPropagation());
    applicaPuoi(); aggiornaBarra();
  }
  $('docCondividi').addEventListener('click', () => { const m = apertoRete && DR().doc(apertoRete.id); if (m) apriForm({ rete: m }); });
  // il titolo di un documento condiviso lo cambia chi lo ha creato (o il master)
  titolo.addEventListener('change', () => { if (sessione && apertoRete && !titolo.readOnly) DR().meta(apertoRete.id, { title: titolo.value.trim() || apertoRete.title }); });
  $('docIndietro').addEventListener('click', indietro);
  const inizio = () => { if (!ed) return; ed.editor.view.dom.focus(); ed.editor.commands.focus('start'); };
  titolo.addEventListener('input', () => { if (aperto && !sessione) { aperto.titolo = titolo.value.slice(0, 120); programma(); } });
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
    const nomeDoc = sessione ? titolo.value : (aperto && aperto.titolo);
    if (!ed || !(aperto || sessione)) return; if (!sessione) catturaAperto();
    const nome = (nomeDoc || 'documento').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'documento';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(nomeDoc || '')}</title></head><body>${ed.html()}</body></html>`;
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
  window.Documenti = { apri, apriRete, nuovo, elenco: () => D.docs.slice() };
})();
