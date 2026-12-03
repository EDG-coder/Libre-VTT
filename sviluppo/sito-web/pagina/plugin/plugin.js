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
  let catalogo = [], lista = [], applicati = {};
  const leggi = () => { try { applicati = JSON.parse(ls.get(K_APPLICATI) || '{}') || {}; } catch { applicati = {}; } };
  const scrivi = () => ls.set(K_APPLICATI, JSON.stringify(applicati));
  const PERMESSI = { 'chat.read': 'Leggere la chat', 'chat.write': 'Scrivere in chat', 'chat.commands': 'Comandi con /', 'ui.buttons': 'Pulsanti sul tavolo', 'ui.notify': 'Avvisi' };
  const dimensione = b => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

  const titoli = { it: document.title, en: 'Plugins · LIBRE VTT' };
  function applica() {
    document.documentElement.lang = lingua;
    document.title = titoli[lingua];
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
    const b = $('lingua');
    b.textContent = lingua === 'en' ? 'IT' : 'EN';
    b.setAttribute('aria-label', lingua === 'en' ? 'Italiano' : 'English');
    disegna();
  }
  $('lingua').addEventListener('click', () => { lingua = lingua === 'en' ? 'it' : 'en'; ls.set(K_LINGUA, lingua); applica(); });

  const bloccato = p => lista.some(b => b && b.id === p.id && (!b.hash || b.hash === p.hash));
  function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function disegna() {
    const box = $('elenco');
    box.textContent = '';
    for (const p of catalogo) {
      if (bloccato(p)) continue;
      const pieno = p.access === 'full';
      const scheda = el('article', 'plugin-scheda' + (pieno ? ' pieno' : ''));
      const testa = el('div', 'plugin-testa');
      testa.append(el('h3', '', testo(p.name) || p.id), el('span', 'etichetta ' + (pieno ? 'rossa' : 'verde'), pieno ? t('Accesso completo') : p.access === 'none' ? t('Tema o dati') : t('Sandbox')));
      scheda.append(testa, el('p', 'descr', testo(p.description)));
      const dati = el('p', 'dati', [p.author, 'v' + p.version, p.license, dimensione(p.bytes)].filter(Boolean).join(' · '));
      scheda.append(dati);
      if (pieno) scheda.append(el('p', 'rosso piccolo', '⚠ ' + t('Ha gli stessi poteri di LIBRE VTT.') + (p.fullAccessReason ? ' ' + p.fullAccessReason : '')));
      else if (p.permissions && p.permissions.length) scheda.append(el('p', 'piccolo', t('Permessi:') + ' ' + p.permissions.map(x => t(PERMESSI[x] || x)).join(', ')));
      const a = applicati[p.id];
      const vecchio = a && a.hash !== p.hash;
      const azioni = el('div', 'bottoni');
      const sc = el('a', 'btn', '⬇ ' + t('Scarica'));
      sc.href = p.zip; sc.setAttribute('download', '');
      const ap = el('button', 'btn' + (a && !vecchio ? '' : ' primo'), a && !vecchio ? '✓ ' + t('Applicato: toglilo') : vecchio ? t('Aggiornato: applica di nuovo') : t('Applica'));
      ap.type = 'button';
      ap.addEventListener('click', () => a && !vecchio ? togli(p) : chiedi(p));
      azioni.append(sc, ap);
      scheda.append(azioni);
      box.append(scheda);
    }
    const visibili = catalogo.filter(p => !bloccato(p)).length;
    $('vuoto').hidden = !!visibili || !!$('errore').dataset.si;
    // un plugin che era applicato e poi è stato tolto dal catalogo o dalla lista nera: sparisce anche da qui
    let cambiato = false;
    for (const id of Object.keys(applicati)) if (!catalogo.some(p => p.id === id && !bloccato(p)) && catalogo.length) { delete applicati[id]; cambiato = true; }
    if (cambiato) scrivi();
  }
  function togli(p) { delete applicati[p.id]; scrivi(); disegna(); }
  function metti(p) { applicati[p.id] = { hash: p.hash, access: p.access, t: Date.now() }; scrivi(); disegna(); }

  const dlg = $('avviso');
  let inAttesa = null;
  function chiedi(p) {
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

  async function carica() {
    leggi();
    try {
      const [c, n] = await Promise.all([
        fetch('catalogo.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject()),
        fetch('lista-nera.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { blocked: [] }).catch(() => ({ blocked: [] }))
      ]);
      catalogo = Array.isArray(c.plugins) ? c.plugins : [];
      lista = Array.isArray(n.blocked) ? n.blocked : [];
    } catch { $('errore').hidden = false; $('errore').dataset.si = '1'; }
    applica();
  }
  carica();
})();
