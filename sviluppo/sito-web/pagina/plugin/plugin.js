// La pagina «Plugin»: l'elenco dei plugin del catalogo (catalogo.json, scritto da costruisci.mjs solo con i
// plugin accettati e fissati dal loro hash) con «Scarica» (il .zip per il computer) e «Applica» (la scelta resta
// in questo browser, in localStorage «libre-web-plugin»: { <id>: { hash, access, t } }; il tavolo del sito la
// leggerà e caricherà il plugin dal catalogo a ogni apertura). La lista nera (lista-nera.json) li toglie anche da qui.
(function () {
  const EN = window.PAGINA_EN || {};
  const $ = id => document.getElementById(id);
  const K_LINGUA = 'libre-lingua', K_APPLICATI = 'libre-web-plugin';
  let lingua = window.LIBRE_LINGUA === 'en' ? 'en' : 'it';
  const t = (s, v) => { let r = lingua === 'en' ? (EN[s] || s) : s; if (v) for (const k in v) r = r.split('{' + k + '}').join(v[k]); return r; };
  const ls = { get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const testo = v => typeof v === 'string' ? v : (v && (v[lingua] || v.en || v.it || Object.values(v)[0])) || '';
  let catalogo = [], lista = [], applicati = {}, ricerca = '', conArchiviati = false;
  const leggi = () => { try { applicati = JSON.parse(ls.get(K_APPLICATI) || '{}') || {}; } catch { applicati = {}; } };
  const scrivi = () => ls.set(K_APPLICATI, JSON.stringify(applicati));
  const PERMESSI = { 'chat.read': 'Leggere la chat', 'chat.write': 'Scrivere in chat', 'chat.commands': 'Comandi con /', 'ui.buttons': 'Pulsanti sul tavolo', 'ui.notify': 'Avvisi', 'game.read': 'Leggere schede, segnalini e turni', 'game.write': 'Cambiare le schede', 'plugin.net': 'Parlare con i plugin degli altri giocatori' };
  const dimensione = b => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

  window.tr = (s, v) => t(s, v);               // le finestre della modalità bambino (gioca/js/base/modalita-bambino.js) usano la lingua di questa pagina
  const titoli = { it: document.title, en: 'LIBRE VTT plugins: catalog, install and apply' };
  function applica() {
    document.documentElement.lang = lingua;
    document.title = titoli[lingua];
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
    for (const el of document.querySelectorAll('[data-p]')) el.placeholder = t(el.dataset.p);
    const b = $('lingua');
    window.LIBRE_LINGUA_BOTTONE(b, lingua);
    disegna();
  }
  $('mostraArch').addEventListener('change', e => { conArchiviati = e.target.checked; disegna(); });
  $('lingua').addEventListener('click', () => { lingua = lingua === 'en' ? 'it' : 'en'; ls.set(K_LINGUA, lingua); applica(); });

  const bloccato = p => lista.some(b => b && b.id === p.id && (!b.hash || b.hash === p.hash));
  function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function disegna() {
    const box = $('elenco');
    box.textContent = '';
    const mostrati = catalogo.filter(p => !bloccato(p) && (conArchiviati || !p.archived) && trova(p, ricerca));
    for (const p of mostrati) {
      const pieno = p.access === 'full';
      const scheda = el('article', 'plugin-scheda' + (pieno ? ' pieno' : '') + (p.beta ? ' beta' : '') + (p.archived ? ' archiviato' : ''));
      const testa = el('div', 'plugin-testa');
      const et = el('div', 'etichette');
      if (p.archived) et.append(el('span', 'etichetta grigia', t('Archiviato')));
      else if (p.beta) et.append(el('span', 'etichetta gialla', 'Beta'));
      if (p.eta) { const pg = el('span', 'etichetta eta', p.eta + '+'); pg.title = t('Età consigliata, dichiarata dall\'autore') + (p.etaMotivi && testo(p.etaMotivi) ? ': ' + testo(p.etaMotivi) : ''); et.append(pg); }
      et.append(el('span', 'etichetta ' + (pieno ? 'rossa' : 'verde'), pieno ? t('Accesso completo') : p.access === 'none' ? t('Tema o dati') : t('Sandbox')));
      testa.append(el('h3', '', testo(p.name) || p.id), et);
      scheda.append(testa, el('p', 'descr', testo(p.description)));
      const dati = el('p', 'dati', ''); const chi = el('a', '', '@' + p.author); chi.href = 'https://github.com/' + encodeURIComponent(p.author); chi.rel = 'noopener'; chi.title = t('Chi risponde del plugin');
      dati.append(chi, document.createTextNode(' · ' + ['v' + p.version, p.license, dimensione(p.bytes)].filter(Boolean).join(' · ')));
      scheda.append(dati);
      if (p.archived) scheda.append(el('p', 'piccolo', '🗄 ' + t('Archiviato: non è più mantenuto e potrebbe non funzionare. Non si può più installare né applicare.')));
      else if (p.beta) scheda.append(el('p', 'giallo piccolo', '🧪 ' + t('Fase beta: può avere errori. Aiutaci con i tuoi pareri.')));
      if (pieno) scheda.append(el('p', 'rosso piccolo', '⚠ ' + t('Ha gli stessi poteri di LIBRE VTT.') + (p.fullAccessReason ? ' ' + p.fullAccessReason : '')));
      else if (p.permissions && p.permissions.length) scheda.append(el('p', 'piccolo', t('Permessi:') + ' ' + p.permissions.map(x => t(PERMESSI[x] || x)).join(', ')));
      const a = applicati[p.id];
      const vecchio = a && a.hash !== p.hash;
      const azioni = el('div', 'bottoni');
      const sc = el('a', 'btn', '⬇ ' + t('Installa'));
      sc.href = BASE + p.zip; sc.setAttribute('download', '');
      if (p.beta) sc.addEventListener('click', e => { if (sc.dataset.ok) { delete sc.dataset.ok; return; } e.preventDefault(); chiediBeta(p, () => { sc.dataset.ok = '1'; sc.click(); }); });
      const ap = el('button', 'btn' + (a && !vecchio ? '' : ' primo'), a && !vecchio ? '✓ ' + t('Applicato: toglilo') : vecchio ? t('Aggiornato: applica di nuovo') : t('Applica'));
      ap.type = 'button';
      ap.addEventListener('click', () => a && !vecchio ? togli(p) : chiedi(p));
      const cod = el('a', 'btn', '👁 ' + t('Guarda')); cod.href = 'analizza/?id=' + encodeURIComponent(p.id);
      if (p.archived) azioni.append(cod); else azioni.append(sc, ap, cod);
      if (p.forum) { const fo = el('a', 'btn', '💬 ' + t('Feedback')); fo.href = p.forum; fo.target = '_blank'; fo.rel = 'noopener'; fo.title = t('Aggiornamenti e pareri nel forum Discord del plugin'); azioni.append(fo); }
      const co = el('a', 'btn discreto', t('Contribuire')); co.href = REPO + '/' + encodeURIComponent(p.id) + '/CONTRIBUTING.md'; co.target = '_blank'; co.rel = 'noopener'; co.title = t('Come segnalare errori e contribuire'); azioni.append(co); sc.title = t('Scarica il .zip e installalo nell\'app'); cod.title = t('Leggi tutto il codice del plugin prima di usarlo');
      scheda.append(azioni);
      box.append(scheda);
    }
    const visibili = catalogo.filter(p => !bloccato(p) && (conArchiviati || !p.archived)).length;
    $('vuoto').hidden = !!visibili || !!$('errore').dataset.si;
    $('nessuno').hidden = !(visibili && !mostrati.length);
    $('nessuno').textContent = t('Nessun plugin per «{q}». Prova con un\'altra parola.', { q: ricerca });
    // un plugin che era applicato e poi è stato tolto dal catalogo o dalla lista nera: sparisce anche da qui
    let cambiato = false;
    for (const id of Object.keys(applicati)) if (!catalogo.some(p => p.id === id && !bloccato(p)) && catalogo.length) { delete applicati[id]; cambiato = true; }
    if (cambiato) scrivi();
  }
  function togli(p) { delete applicati[p.id]; scrivi(); disegna(); }
  function metti(p) { applicati[p.id] = { hash: p.hash, access: p.access, t: Date.now() }; scrivi(); disegna(); }


  // ---------- ricerca con suggerimenti ----------
  const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // tutto quello che si può cercare in un plugin: nomi e descrizioni nelle due lingue, autore, id, permessi, tipo
  const paglia = p => norma([p.id, testoDi(p.name, 'it'), testoDi(p.name, 'en'), testoDi(p.description, 'it'), testoDi(p.description, 'en'), p.author, p.license,
    p.access === 'full' ? 'accesso completo full access' : p.access === 'none' ? 'tema dati theme data' : 'sandbox',
    ...(p.permissions || []).flatMap(x => [x, PERMESSI[x], EN[PERMESSI[x]]]), ...(p.kinds || []).map(k => ({ theme: 'tema theme', data: 'dati data compendio', code: 'codice code' }[k] || k))].join(' '));
  const testoDi = (v, l) => typeof v === 'string' ? v : (v && (v[l] || '')) || '';
  const trova = (p, q) => { const parole = norma(q).split(/\s+/).filter(Boolean); if (!parole.length) return true; const h = paglia(p); return parole.every(w => h.includes(w)); };

  // i consigliati: prima i plugin il cui nome (o id) comincia con quello che scrivi o lo contiene, poi le parole
  // utili (permessi, tipi, autori) che compaiono nei plugin che rispondono. Senza testo: le categorie più comuni.
  function consigli(q) {
    const n = norma(q).trim(), vivi = catalogo.filter(p => !bloccato(p)), out = [];
    if (!n) {
      const base = [[t('Sandbox'), 'sandbox'], [t('Accesso completo'), 'accesso completo'], [t('Tema o dati'), 'tema']];
      for (const [e, v] of base) out.push({ tipo: 'cat', etichetta: e, valore: v, n: vivi.filter(p => trova(p, v)).length });
      for (const p of vivi.slice(0, 3)) out.push({ tipo: 'plugin', etichetta: testo(p.name) || p.id, valore: testo(p.name) || p.id });
      return out.filter(o => o.tipo === 'plugin' || o.n);
    }
    const nome = p => norma(testoDi(p.name, 'it') + ' ' + testoDi(p.name, 'en') + ' ' + p.id);
    const giu = [...vivi.filter(p => nome(p).split(/[\s._-]+/).some(w => w.startsWith(n))), ...vivi.filter(p => nome(p).includes(n) && !nome(p).split(/[\s._-]+/).some(w => w.startsWith(n)))];
    for (const p of giu.slice(0, 4)) out.push({ tipo: 'plugin', etichetta: testo(p.name) || p.id, valore: testo(p.name) || p.id });
    const parole = new Map();
    const aggiungi = (et, v) => { if (et && norma(et).includes(n) && !parole.has(norma(et))) parole.set(norma(et), { tipo: 'parola', etichetta: et, valore: et }); };
    for (const p of vivi) {
      aggiungi(p.author, p.author);
      for (const x of p.permissions || []) aggiungi(t(PERMESSI[x] || x));
      aggiungi(p.access === 'full' ? t('Accesso completo') : p.access === 'none' ? t('Tema o dati') : t('Sandbox'));
      for (const w of norma(testo(p.description)).match(/[a-z0-9\/]{4,}/g) || []) if (w.startsWith(n) && w !== n) aggiungi(w);
    }
    for (const x of parole.values()) { if (!out.some(o => norma(o.etichetta) === norma(x.etichetta))) out.push(x); if (out.length >= 7) break; }
    return out.slice(0, 7);
  }
  const box = $('suggerimenti'), campo = $('cerca');
  let attivo = -1, lista_s = [];
  function mostraSuggerimenti() {
    lista_s = consigli(campo.value);
    box.textContent = ''; attivo = -1;
    lista_s.forEach((c, i) => {
      const li = el('li', 'sug', ''); li.setAttribute('role', 'option'); li.id = 'sug' + i;
      li.append(el('span', 'ico', c.tipo === 'plugin' ? '🧩' : c.tipo === 'cat' ? '🏷' : '🔎'), el('span', '', c.etichetta));
      if (c.tipo === 'cat') li.append(el('span', 'num2', String(c.n)));
      li.addEventListener('mousedown', e => { e.preventDefault(); scegli(c); });
      box.append(li);
    });
    const apri = !!lista_s.length && document.activeElement === campo;
    box.hidden = !apri; campo.setAttribute('aria-expanded', String(apri));
  }
  function scegli(c) { campo.value = c.valore; ricerca = c.valore; box.hidden = true; campo.setAttribute('aria-expanded', 'false'); disegna(); }
  function evidenzia(i) {
    const li = box.children; if (!li.length) return;
    attivo = (i + li.length) % li.length;
    for (const x of li) x.classList.remove('attivo');
    li[attivo].classList.add('attivo'); campo.setAttribute('aria-activedescendant', li[attivo].id);
  }
  // autocompletamento: il resto della prima parola o del primo nome consigliato appare già scritto, selezionato;
  // Invio, Tab o → lo accettano, continuare a scrivere (o Canc) lo toglie
  campo.addEventListener('input', e => {
    ricerca = campo.value; disegna(); mostraSuggerimenti();
    const cancella = e.inputType && e.inputType.startsWith('delete');
    const scritto = campo.value, primo = lista_s.find(c => c.etichetta.toLowerCase().startsWith(scritto.toLowerCase()) && c.etichetta.length > scritto.length);
    if (!cancella && scritto && primo && campo.selectionStart === scritto.length) {
      campo.value = scritto + primo.etichetta.slice(scritto.length);
      campo.setSelectionRange(scritto.length, campo.value.length);
    }
  });
  campo.addEventListener('focus', mostraSuggerimenti);
  campo.addEventListener('blur', () => { box.hidden = true; campo.setAttribute('aria-expanded', 'false'); });
  campo.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (box.hidden) mostraSuggerimenti(); evidenzia(attivo + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); evidenzia(attivo - 1); }
    else if ((e.key === 'Tab' || e.key === 'ArrowRight' || e.key === 'Enter') && campo.selectionEnd > campo.selectionStart && campo.selectionEnd === campo.value.length) {
      // accetta il completamento mostrato
      e.preventDefault();
      ricerca = campo.value; campo.setSelectionRange(campo.value.length, campo.value.length); box.hidden = true; disegna();
    }
    else if (e.key === 'Enter' && attivo >= 0 && !box.hidden) { e.preventDefault(); scegli(lista_s[attivo]); }
    else if (e.key === 'Escape') { if (!box.hidden) box.hidden = true; else if (campo.value) { campo.value = ''; ricerca = ''; disegna(); } }
  });

  const dlg = $('avviso');
  let inAttesa = null;
  const REPO = 'https://github.com/EDG-coder/Libre-VTT/blob/main/catalogo-plugins/plugins';
  // avviso in più per i plugin in beta (prima di scaricarli o applicarli): consiglio su come segnalare gli errori
  const dlgB = $('avvisoBeta');
  let dopoBeta = null;
  function chiediBeta(p, vai) {
    dopoBeta = vai;
    $('betaTitolo').textContent = (testo(p.name) || p.id) + ' · Beta';
    const f = $('betaForum'); f.textContent = '';
    if (p.forum) { const a = el('a', '', t('Forum Discord del plugin')); a.href = p.forum; a.target = '_blank'; a.rel = 'noopener'; f.append(a); } else f.textContent = t('Il forum di questo plugin non c\'è ancora: scrivi nel canale dei plugin del server Discord o apri una segnalazione su GitHub.');
    if (typeof dlgB.showModal === 'function') dlgB.showModal(); else dlgB.setAttribute('open', '');
  }
  dlgB.addEventListener('close', () => { const f = dopoBeta; dopoBeta = null; const si = dlgB.returnValue === 'si'; dlgB.returnValue = ''; if (si && f) f(); });
  // modalità bambino (impostata dal tavolo, stesso browser): codice se c'è l'età, avviso se il plugin è per un'età maggiore
  function chiedi(p) {
    const via = () => p.beta ? chiediBeta(p, () => chiedi2(p)) : chiedi2(p);
    if (window.BAMBINO && window.BAMBINO.plugin) window.BAMBINO.plugin({ id: p.id, hash: p.hash, nome: testo(p.name) || p.id, eta: p.eta || 0, motivi: testo(p.etaMotivi), saltaFiltro: !!p.saltaFiltro, saltaFiltroMotivo: testo(p.saltaFiltroMotivo) }, via, () => {});
    else via();
  }
  function chiedi2(p) {
    if (p.access !== 'full') return metti(p);
    inAttesa = p;
    $('avvisoTitolo').textContent = testo(p.name) || p.id;
    $('avvisoMotivo').textContent = p.fullAccessReason ? t('Perché ha bisogno dell\'accesso completo:') + ' ' + p.fullAccessReason : '';
    $('avvisoNome').value = ''; $('avvisoOk').disabled = true;
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    $('avvisoNome').focus();
  }
  $('avvisoNome').addEventListener('input', () => { $('avvisoOk').disabled = !inAttesa || $('avvisoNome').value.trim().toLowerCase() !== (testo(inAttesa.name) || inAttesa.id).toLowerCase(); });
  dlg.addEventListener('close', () => { if (dlg.returnValue === 'si' && inAttesa) metti(inAttesa); inAttesa = null; dlg.returnValue = ''; });

  // dove sta il catalogo: in un progetto a parte se il sito lo dice (plugin-base.json), altrimenti qui accanto
  let BASE = '';
  async function basi() {
    const out = [];
    try { const j = await fetch('../plugin-base.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null); if (j && /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/i.test(String(j.url || ''))) out.push(j.url.replace(/\/+$/, '') + '/'); } catch {}
    out.push('');
    return out;
  }
  async function carica() {
    leggi();
    let ok = false;
    for (const b of await basi()) {
      try {
        const [c, n] = await Promise.all([
          fetch(b + 'catalogo.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject()),
          fetch(b + 'lista-nera.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { blocked: [] }).catch(() => ({ blocked: [] }))
        ]);
        catalogo = Array.isArray(c.plugins) ? c.plugins : [];
        lista = Array.isArray(n.blocked) ? n.blocked : [];
        BASE = b; ok = true; break;
      } catch {}
    }
    if (!ok) { $('errore').hidden = false; $('errore').dataset.si = '1'; }
    applica();
  }
  carica();
})();
