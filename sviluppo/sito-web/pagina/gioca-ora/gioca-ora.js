// «Gioca ora»: le partite a cui ci si è uniti da questo browser, come riquadri con la foto dell'ultima scena
// (l'elenco «Mi unisco» dell'app). Le voci le scrive il tavolo (gioca-web.js) in localStorage, «libre-web-unite»:
//   { <codice di 64 cifre>: { intero, nome, scena, foto (dato immagine piccolo), ultimo } }
// Un tocco su un riquadro porta al tavolo, che entra da solo se il nome è già noto.
(function () {
  const EN = window.PAGINA_EN || {};
  const $ = id => document.getElementById(id);
  const CHIAVE = 'libre-lingua', K_UNITE = 'libre-web-unite', K_CODICE = 'libre-web-codice';
  let lingua = window.LIBRE_LINGUA === 'en' ? 'en' : 'it';
  const t = (s, v) => { let r = lingua === 'en' ? (EN[s] || s) : s; if (v) for (const k in v) r = r.replace('{' + k + '}', v[k]); return r; };
  const ls = { get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const HEX = '0123456789abcdef';

  const titoli = { it: document.title, en: 'Play now: join a game · LIBRE VTT' };
  function applica() {
    document.documentElement.lang = lingua;
    document.title = titoli[lingua];
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
    for (const el of document.querySelectorAll('[data-p]')) el.placeholder = t(el.dataset.p);
    for (const el of document.querySelectorAll('[data-a]')) { el.setAttribute('aria-label', t(el.dataset.a)); if (el.title) el.title = t(el.dataset.a); }
    const b = $('lingua');
    window.LIBRE_LINGUA_BOTTONE(b, lingua);
    disegna();
  }
  $('lingua').addEventListener('click', () => { lingua = lingua === 'en' ? 'it' : 'en'; ls.set(CHIAVE, lingua); applica(); });

  function leggi() {
    let o = {};
    try { o = JSON.parse(ls.get(K_UNITE) || '{}') || {}; } catch {}
    return Object.values(o).filter(e => e && /^[a-f0-9]{64}$/.test(String(e.codice || ''))).sort((a, b) => (b.ultimo || 0) - (a.ultimo || 0));
  }
  function togli(codice) {
    let o = {};
    try { o = JSON.parse(ls.get(K_UNITE) || '{}') || {}; } catch {}
    delete o[codice];
    ls.set(K_UNITE, JSON.stringify(o));
    disegna();
  }
  // il codice rifatto carattere per carattere da un alfabeto fisso: nell'indirizzo finiscono solo cifre esadecimali
  const pulito = s => Array.from(String(s || ''), ch => HEX[HEX.indexOf(ch)]).join('');
  // le impostazioni della rotellina arrivano al tavolo nell'indirizzo, come dalla home dell'app (prefDallaHome in script.js)
  const K_PREF = 'libre-web-pref';
  const leggiPref = () => { try { const p = JSON.parse(ls.get(K_PREF) || 'null'); return p && typeof p === 'object' ? p : null; } catch { return null; } };
  const prefIndirizzo = () => { const p = leggiPref(); return p ? 'pref=' + encodeURIComponent(JSON.stringify(p)) : ''; };
  const vai = (intero, entra) => { const q = [entra ? 'entra=1' : '', prefIndirizzo()].filter(Boolean).join('&'); location.assign(new URL('../gioca/' + (q ? '?' + q : '') + '#' + pulito(intero), location.href).href); };

  function quando(ms) {
    if (!ms) return '';
    const g = Math.floor((Date.now() - ms) / 86400000);
    if (g <= 0) return t('oggi');
    if (g === 1) return t('ieri');
    return new Date(ms).toLocaleDateString(lingua === 'en' ? 'en' : 'it', { day: 'numeric', month: 'short', year: g > 300 ? 'numeric' : undefined });
  }
  function disegna() {
    const lista = leggi();
    $('unite').replaceChildren(...lista.map(e => {
      const c = document.createElement('div'); c.className = 'unita';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'apri';
      const foto = document.createElement('span'); foto.className = 'foto';
      if (/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(e.foto || '')) foto.style.backgroundImage = 'url("' + e.foto + '")'; else foto.textContent = '🧭';
      const nome = document.createElement('span'); nome.className = 'nome';
      nome.textContent = e.nome || t('Partita') + ' ' + e.codice.slice(0, 6);
      const sotto = document.createElement('span'); sotto.className = 'stato';
      sotto.textContent = [e.scena ? t('Ultima scena: {s}', { s: e.scena }) : '', e.ultimo ? t('ultima volta {q}', { q: quando(e.ultimo) }) : ''].filter(Boolean).join(' · ');
      b.append(foto, nome, sotto);
      b.addEventListener('click', () => vai(e.intero || e.codice, true));
      const via = document.createElement('button'); via.type = 'button'; via.className = 'via'; via.textContent = '✕';
      via.title = via.ariaLabel = t('Togli dall\'elenco');
      via.addEventListener('click', () => { if (confirm(t('Togliere «{n}» dall\'elenco? Per rientrare servirà di nuovo il codice.', { n: nome.textContent }))) togli(e.codice); });
      c.append(b, via);
      return c;
    }));
    disegnaEroe();
  }


  // ---------- la home, come quella dell'app: scelte, «Mi unisco», l'ultima campagna o partita con «Continua» ----------
  const leggiMaster = () => { try { return JSON.parse(ls.get('libre-web-ultima-master') || 'null'); } catch { return null; } };
  let ultima = null;                 // quello che fa «Continua»
  const telefono = window.matchMedia('(max-width: 520px)');
  function disegnaEroe() {
    const m = leggiMaster(), g = leggi()[0];
    const conduco = m && m.nome && (!g || (m.t || 0) >= (g.ultimo || 0));
    ultima = conduco ? { master: m } : g ? { partita: g } : null;
    const aperta = !$('boxPronto').hidden, unisco = !$('boxJoin').hidden;
    // sul telefono, come nell'app: senza ancora niente il riquadro grande invita a creare la prima campagna
    $('eroe').hidden = (!ultima && !telefono.matches) || aperta || unisco;
    $('scelte').hidden = aperta || unisco;
    $('sottotitolo').hidden = aperta;
    $('eroeVai').textContent = ultima ? t('Continua') : t('Crea la campagna');
    $('eroeSopra').textContent = !ultima ? t('Nessuna campagna ancora') : !conduco ? t('Ultima partita') : m.solo ? t('Ultima campagna (da solo)') : t('Ultima campagna');
    $('eroeNome').textContent = !ultima ? t('La tua prima campagna') : conduco ? m.nome : (g.nome || t('Partita') + ' ' + g.codice.slice(0, 6));
  }
  telefono.addEventListener('change', disegnaEroe);
  function unisco(si) {
    $('boxJoin').hidden = !si; disegnaEroe();
    (si ? $('codice') : $('apriUnisco')).focus();
  }
  $('apriUnisco').addEventListener('click', () => unisco(true));
  $('indietro').addEventListener('click', () => unisco(false));
  // la cartella dell'ultima campagna: il permesso si può chiedere solo qui, dentro il clic su «Continua»
  function permessoCartella() {
    return new Promise(res => {
      const r = indexedDB.open('libre-web-master', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('cartelle');
      r.onerror = () => res();
      r.onsuccess = () => {
        const q = r.result.transaction('cartelle').objectStore('cartelle').get('ultima');
        q.onerror = () => { r.result.close(); res(); };
        q.onsuccess = () => { r.result.close(); const h = q.result; (h && h.requestPermission ? h.requestPermission({ mode: 'readwrite' }) : Promise.resolve()).then(res, res); };
      };
    });
  }
  $('eroeVai').addEventListener('click', async () => {
    if (!ultima) { window.LIBRE_MASTER.apri(); return; }
    if (ultima.partita) { vai(ultima.partita.intero || ultima.partita.codice, true); return; }
    const tipo = ultima.master.tipo === 'browser' ? 'browser' : 'disco';
    if (tipo === 'disco') await permessoCartella().catch(() => {});
    window.LIBRE_MASTER.apri('&continua=' + tipo, !!ultima.master.solo);
  });
  window.LIBRE_HOME = { disegna: disegnaEroe, unisco, pref: prefIndirizzo };

  $('entra').addEventListener('submit', ev => {
    ev.preventDefault();
    const m = $('codice').value.toLowerCase().match(/[a-f0-9]{64}(?:[a-f0-9]{32})?/);
    if (!m) { $('codiceErr').textContent = t('Il codice non va bene: un codice valido è lungo 96 caratteri (64 i vecchi), fatto di numeri e lettere da a a f; quello incollato ne ha {n}.', { n: ($('codice').value.match(/[a-f0-9]/gi) || []).length }); $('codice').focus(); return; }
    const intero = pulito(m[0]);
    ls.set(K_CODICE, intero);
    vai(intero, ls.get('uffa-name').length >= 2);     // il nome, se manca, lo chiede il tavolo (come nell'app)
  });

  // ---------- la rotellina, come nell'app (solo quello che ha senso nel browser) ----------
  const imp = $('impostazioni');
  const temaScelto = () => { const v = ls.get('libre-tema'); return v === 'light' || v === 'dark' ? v : 'system'; };
  function segna() {
    const p = leggiPref() || {};
    for (const b of $('impLingua').children) b.setAttribute('aria-pressed', String(b.dataset.v === lingua));
    for (const b of $('impTema').children) b.setAttribute('aria-pressed', String(b.dataset.v === temaScelto()));
    $('impCarat').checked = !!p.caratLibere; $('impSpareggio').checked = p.spareggioDes !== false; $('impFollia').checked = !!p.follia;
  }
  function ricorda(k, v) { const p = leggiPref() || {}; p[k] = v; p.t = Date.now(); ls.set(K_PREF, JSON.stringify(p)); }
  $('ingranaggio').addEventListener('click', () => { segna(); imp.showModal(); });
  $('impChiudi').addEventListener('click', () => imp.close());
  imp.addEventListener('click', e => { if (e.target === imp) imp.close(); });
  $('impLingua').addEventListener('click', e => { const v = e.target.dataset.v; if (v && v !== lingua) $('lingua').click(); segna(); });
  $('impTema').addEventListener('click', e => {
    const v = e.target.dataset.v; if (!v) return;
    const r = document.documentElement, b = $('tema');
    if (v === 'system') { r.removeAttribute('data-tema'); try { localStorage.removeItem('libre-tema'); } catch {} }
    else { r.setAttribute('data-tema', v); ls.set('libre-tema', v); }
    if (b) b.setAttribute('data-modo', v === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : v);
    ricorda('tema', v); segna();
  });
  $('impCarat').addEventListener('change', e => ricorda('caratLibere', e.target.checked));
  $('impSpareggio').addEventListener('change', e => ricorda('spareggioDes', e.target.checked));
  $('impFollia').addEventListener('change', e => ricorda('follia', e.target.checked));
  applica();
})();
