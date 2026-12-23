// ---------- Filtro dei contenuti e modalità bambino ----------
// Il filtro nasconde parole offensive e immagini inadatte (scelte: parole, immagini, soglia). La «modalità bambino» è solo
// un lucchetto: chiude le impostazioni del filtro dietro a un codice di sicurezza. Sono due cose separate.
// È un filtro tutto LOCALE sul dispositivo di chi lo accende: agli altri giocatori non cambia niente.
// Le immagini le controlla NSFWJS (MobileNetV2, in web/lib/nsfw/): modello e codice sono nell'app, non si scarica nulla.
(function () {
  'use strict';
  if (document.documentElement.classList.contains('vista-giocatore')) return;
  const tr = window.tr || (s => s);
  const CH = 'libre-bambino';
  // Dove stanno le scelte: nella home (rotellina) si salvano nel programma, in un file dell'utente; il tavolo del
  // programma le legge da lì. Dove non c'è la home (il sito, «npm start») restano in questo browser.
  const SCR = document.currentScript, HOME = !!(SCR && SCR.dataset.pagina === 'home');
  // pagina «plugin» del sito: serve solo il controllo prima di applicare un plugin (niente filtro, niente domande)
  const SOLO_PLUGIN = !!(SCR && SCR.dataset.pagina === 'plugin');
  let GESTITO = false;
  const PREDEFINITE = [
    // italiano
    'cazzo', 'cazzi', 'minchia', 'merda', 'merdoso', 'stronzo', 'stronza', 'stronzi', 'puttana', 'puttane', 'troia', 'troie', 'zoccola',
    'vaffanculo', 'fanculo', 'culo', 'figa', 'fica', 'bastardo', 'bastarda', 'coglione', 'coglioni', 'cogliona', 'porco dio', 'porca madonna',
    'pompino', 'pompini', 'sborra', 'sborrata', 'scopare', 'scopata', 'inculare', 'incula', 'mignotta', 'frocio', 'froci', 'ricchione', 'negro',
    'rottinculo', 'testa di cazzo', 'figlio di puttana', 'segaiolo', 'sega', 'tette', 'porno', 'pornografia', 'puttanata',
    // inglese
    'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'shitty', 'bullshit', 'bitch', 'bitches', 'asshole', 'dick', 'dickhead', 'cock', 'pussy',
    'cunt', 'whore', 'slut', 'bastard', 'faggot', 'fag', 'nigger', 'nigga', 'retard', 'blowjob', 'handjob', 'cum', 'jerk off', 'wank', 'wanker',
    'porn', 'porno', 'tits', 'boobs', 'dildo', 'rape', 'rapist'
  ];
  const VUOTO = { chiesto: false, attiva: false, bambino: false, sale: '', hash: '', parole: [], predefinite: true, immagini: true, soglia: 60, eta: 0, salta: {} };
  const daLocale = () => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(CH) || '{}') || {}; } catch { /* nuova */ }
    return Object.assign({}, VUOTO, s);
  };
  let S = Object.assign({}, VUOTO);
  const salva = () => {
    if (HOME) { fetch('/api/bambino', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S) }).catch(() => {}); return; }
    try { localStorage.setItem(CH, JSON.stringify(S)); } catch { /* spazio finito: resta per questa sessione */ }
  };
  async function leggi() {
    try {
      const r = await fetch('/api/bambino', { cache: 'no-store' });
      if (r.ok) { GESTITO = !HOME; S = Object.assign({}, VUOTO, await r.json()); return; }
    } catch { /* niente home: si resta su questo browser */ }
    if (!HOME) S = daLocale();
  }

  // ---- il codice: mai in chiaro, solo un'impronta SHA-256 con sale, ripetuta ----
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(testo) {
    const dati = new TextEncoder().encode(testo), n = dati.length, tot = ((n + 9 + 63) >> 6) << 6, b = new Uint8Array(tot);
    b.set(dati); b[n] = 0x80;
    const v = new DataView(b.buffer); v.setUint32(tot - 4, n * 8 >>> 0); v.setUint32(tot - 8, Math.floor(n * 8 / 4294967296));
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
    const ror = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < tot; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = v.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const a = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3), c = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + a + w[i - 7] + c) | 0; }
      let [a, bb, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      [a, bb, c, d, e, f, g, h].forEach((x, i) => { H[i] = (H[i] + x) | 0; });
    }
    return Array.from(H, x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  function impronta(codice, sale) { let h = sha256(sale + '|' + codice); for (let i = 0; i < 20000; i++) h = sha256(h + sale); return h; }
  const saleNuovo = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  let sbagli = 0, bloccoFino = 0;
  const codiceGiusto = c => impronta(c, S.sale) === S.hash;

  // ---- piccole finestre ----
  function finestra(html) {
    // un <dialog> modale: sta sopra a tutto, anche alla guida o al tutorial aperti
    const velo = document.createElement('dialog'); velo.className = 'bambVelo';
    velo.addEventListener('cancel', e => e.preventDefault());       // Esc non lo chiude: si esce coi pulsanti
    const box = document.createElement('div'); box.className = 'bambBox'; box.innerHTML = html; velo.append(box);
    document.body.append(velo); velo.showModal();
    const q = s => box.querySelector(s);
    const f = box.querySelector('input,textarea,button'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
    return { velo, box, q, chiudi: () => velo.remove() };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const trh = (s, p) => esc(tr(s, p));

  function chiediCodiceNuovo(titolo, dopo, annulla) {
    const w = finestra(`<h3>${trh(titolo)}</h3>
      <p>${trh('Scegli un codice di sicurezza (almeno 4 caratteri). Ti servirà per cambiare queste scelte o per spegnere la modalità bambino: fallo scegliere a un genitore e non dirlo in giro. Se lo dimentichi non si può recuperare: si ripristina cancellando i dati dell\'app.')}</p>
      <input type="password" id="bC1" autocomplete="new-password" placeholder="${trh('Codice')}" aria-label="${trh('Codice')}">
      <input type="password" id="bC2" autocomplete="new-password" placeholder="${trh('Ripeti il codice')}" aria-label="${trh('Ripeti il codice')}">
      <div class="bambErr" id="bErr" role="alert"></div>
      <div class="bambAzioni"><button class="bambBtn" id="bNo" type="button">${trh('Annulla')}</button><button class="bambBtn bambGo" id="bOk" type="button">${trh('Salva il codice')}</button></div>`);
    w.q('#bNo').onclick = () => { w.chiudi(); if (annulla) annulla(); };
    const ok = () => {
      const a = w.q('#bC1').value, b = w.q('#bC2').value;
      if (a.length < 4) { w.q('#bErr').textContent = tr('Il codice deve avere almeno 4 caratteri.'); return; }
      if (a !== b) { w.q('#bErr').textContent = tr('I due codici non sono uguali.'); return; }
      S.sale = saleNuovo(); S.hash = impronta(a, S.sale); salva(); w.chiudi(); dopo();
    };
    w.q('#bOk').onclick = ok;
    w.box.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
  }
  // il codice si controlla qui; nel tavolo del programma l'impronta resta nel programma e lo chiede al suo server
  async function codiceOk(c) {
    if (GESTITO) {
      try {
        const r = await fetch('/api/bambino/codice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codice: c }) });
        const j = await r.json().catch(() => ({}));
        return r.status === 429 ? { attesa: j.attesa || 30 } : { ok: !!j.ok };
      } catch { return { ok: false }; }
    }
    const t = Date.now();
    if (t < bloccoFino) return { attesa: Math.ceil((bloccoFino - t) / 1000) };
    if (codiceGiusto(c)) { sbagli = 0; return { ok: true }; }
    if (++sbagli >= 3) { bloccoFino = t + 30000; sbagli = 0; }
    return { ok: false };
  }
  function chiediCodice(dopo, annulla, titolo, testo) {
    const w = finestra(`<h3>${trh(titolo || 'Codice di sicurezza')}</h3>${testo ? `<p>${trh(testo)}</p>` : ''}
      <input type="password" id="bC" autocomplete="current-password" placeholder="${trh('Codice')}" aria-label="${trh('Codice')}">
      <div class="bambErr" id="bErr" role="alert"></div>
      <div class="bambAzioni"><button class="bambBtn" id="bNo" type="button">${trh('Annulla')}</button><button class="bambBtn bambGo" id="bOk" type="button">${trh('Entra')}</button></div>`);
    w.q('#bNo').onclick = () => { w.chiudi(); if (annulla) annulla(); };
    let attesa = false;
    const ok = async () => {
      if (attesa) return; attesa = true;
      const r = await codiceOk(w.q('#bC').value); attesa = false;
      if (r.attesa) { w.q('#bErr').textContent = tr('Troppi tentativi: riprova tra {s} secondi.', { s: r.attesa }); return; }
      if (r.ok) { w.chiudi(); dopo(); return; }
      w.q('#bErr').textContent = tr('Codice sbagliato.'); w.q('#bC').value = '';
    };
    w.q('#bOk').onclick = ok;
    w.box.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
  }

  function domandaEta() {
    const w = finestra(`<h3>${trh('Benvenuto! Vuoi attivare il filtro dei contenuti?')}</h3>
      <p>${trh('Se sì, le parole offensive e le immagini inadatte vengono nascoste su questo dispositivo. Le scelte del filtro si cambiano quando vuoi dalle impostazioni.')}</p>
      <div class="bambAzioni"><button class="bambBtn" id="bNo" type="button">${trh('No, grazie')}</button><button class="bambBtn bambGo" id="bSi" type="button">${trh('Sì, attiva il filtro')}</button></div>`);
    w.q('#bNo').onclick = () => { S.chiesto = true; S.attiva = false; salva(); w.chiudi(); aggiornaPulsante(); };
    w.q('#bSi').onclick = () => { S.chiesto = true; S.attiva = true; salva(); w.chiudi(); applica(); aggiornaPulsante(); domandaBambino(); };
  }
  // la modalità bambino è solo il lucchetto: chiude le impostazioni del filtro dietro a un codice
  function domandaBambino() {
    const w = finestra(`<h3>${trh('Vuoi chiudere le impostazioni del filtro con un codice?')}</h3>
      <p>${trh('È la modalità bambino, consigliata per i minorenni: chi gioca non può cambiare o spegnere il filtro senza il codice (lo sceglie un adulto). Puoi attivarla anche dopo, dalle impostazioni.')}</p>
      <div class="bambAzioni"><button class="bambBtn" id="bNo" type="button">${trh('No, lascia libere')}</button><button class="bambBtn bambGo" id="bSi" type="button">${trh('Sì, scegli un codice')}</button></div>`);
    w.q('#bNo').onclick = w.chiudi;
    w.q('#bSi').onclick = () => { w.chiudi(); proteggi(); };
  }
  function proteggi(dopo) {
    chiediCodiceNuovo('Attiva la modalità bambino', () => { S.bambino = true; salva(); aggiornaPulsante(); domandaEtaBambino(dopo); }, dopo);
  }
  // l'età del bambino è FACOLTATIVA: se c'è, aggiungere un plugin chiede il codice e un plugin per un'età maggiore avvisa
  function domandaEtaBambino(dopo) {
    const w = finestra(`<h3>${trh('Quanti anni ha il bambino? (facoltativo)')}</h3>
      <p>${trh('Puoi saltare questa domanda. Se scrivi l\'età, per aggiungere un plugin serve il codice di sicurezza e, se il plugin è consigliato per un\'età maggiore, compare un avviso con i motivi. Se non la scrivi, i plugin non chiedono mai il codice. Il dato resta su questo dispositivo e non viene mandato a nessuno.')}</p>
      <input type="number" id="bEta" min="3" max="17" inputmode="numeric" placeholder="${trh('Età (da 3 a 17 anni)')}" aria-label="${trh('Età del bambino')}">
      <div class="bambAzioni"><button class="bambBtn" id="bNo" type="button">${trh('Non la dico')}</button><button class="bambBtn bambGo" id="bOk" type="button">${trh('Salva l\'età')}</button></div>`);
    if (S.eta) w.q('#bEta').value = S.eta;
    const fine = e => { S.eta = e; salva(); w.chiudi(); aggiornaPulsante(); if (dopo) dopo(); };
    w.q('#bNo').onclick = () => fine(0);
    w.q('#bOk').onclick = () => { const e = Math.round(+w.q('#bEta').value); fine(e >= 3 && e <= 17 ? e : 0); };
  }

  function paginaFiltro() {
    const w = finestra(`<h3>${trh('Filtro dei contenuti')}</h3>
      <label class="bambRiga"><input type="checkbox" id="bAtt"> ${trh('Filtro acceso')}</label>
      <label class="bambRiga"><input type="checkbox" id="bPre"> ${trh('Censura le parole dell\'elenco predefinito (italiano e inglese)')}</label>
      <label for="bPar">${trh('Altre parole da censurare (una per riga)')}</label>
      <textarea id="bPar" spellcheck="false" autocapitalize="off"></textarea>
      <label class="bambRiga"><input type="checkbox" id="bImm"> ${trh('Censura le immagini inadatte')}</label>
      <label for="bSog">${trh('Quanto deve essere sicuro prima di censurare un\'immagine')}: <b id="bN"></b>%</label>
      <input type="range" id="bSog" min="20" max="95" step="5">
      <small>${trh('Più basso = censura di più (anche immagini dubbie). Più alto = censura solo quelle quasi certe.')}</small>
      <p><small>${trh('Il controllo avviene solo su questo dispositivo: niente esce e agli altri giocatori non cambia nulla.')}</small></p>
      <h3>${trh('Modalità bambino')}</h3>
      <p id="bBamb"></p>
      <div class="bambAzioni" id="bAzBamb"></div>
      <div class="bambAzioni"><button class="bambBtn bambGo" id="bFine" type="button">${trh('Salva e chiudi')}</button></div>`);
    w.q('#bAtt').checked = S.attiva; w.q('#bPre').checked = S.predefinite; w.q('#bPar').value = S.parole.join('\n'); w.q('#bImm').checked = S.immagini; w.q('#bSog').value = S.soglia;
    const agg = () => { w.q('#bN').textContent = w.q('#bSog').value; w.q('#bN').dataset.noi18n = ''; };
    w.q('#bSog').oninput = agg; agg();
    const salvaScelte = () => {
      S.attiva = w.q('#bAtt').checked; S.predefinite = w.q('#bPre').checked; S.immagini = w.q('#bImm').checked; S.soglia = +w.q('#bSog').value;
      S.parole = w.q('#bPar').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0, 150);
      salva(); applica(); aggiornaPulsante();
    };
    w.q('#bFine').onclick = () => { salvaScelte(); w.chiudi(); };
    // il lucchetto: acceso, per entrare qui serve il codice; spento, queste scelte le cambia chiunque
    const disegnaBamb = () => {
      const az = w.q('#bAzBamb'); az.textContent = '';
      const btn = (testo, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'bambBtn ' + cls; b.textContent = tr(testo); b.onclick = fn; az.append(b); };
      if (S.bambino) {
        w.q('#bBamb').textContent = tr('Accesa: per cambiare queste scelte serve il codice di sicurezza.') + ' ' + (S.eta ? tr('Età del bambino: {n} anni. Aggiungere un plugin chiede il codice.', { n: S.eta }) : tr('Età del bambino: non indicata (i plugin non chiedono il codice).'));
        btn('Età del bambino…', '', () => { salvaScelte(); w.chiudi(); domandaEtaBambino(paginaFiltro); });
        btn('Cambia codice', '', () => { salvaScelte(); w.chiudi(); chiediCodiceNuovo('Cambia il codice di sicurezza', paginaFiltro, paginaFiltro); });
        btn('Spegni la modalità bambino', 'bambPericolo', () => { S.bambino = false; S.sale = ''; S.hash = ''; salva(); aggiornaPulsante(); disegnaBamb(); });
      } else {
        w.q('#bBamb').textContent = tr('Spenta: chiunque può cambiare queste scelte. Accendila per chiuderle dietro a un codice di sicurezza.');
        btn('Accendi la modalità bambino…', 'bambGo', () => { salvaScelte(); w.chiudi(); proteggi(paginaFiltro); });
      }
      const nSalta = Object.keys(S.salta || {}).length;
      if (nSalta) btn(tr('Rimetti il filtro ai plugin ({n})', { n: nSalta }), '', () => { S.salta = {}; salva(); disegnaBamb(); });
      for (const e of az.querySelectorAll('button')) e.dataset.noi18n = '';
    };
    disegnaBamb();
  }
  function apriImpostazioni() {
    if (S.bambino) chiediCodice(paginaFiltro); else paginaFiltro();
  }

  // ---- le parole ----
  let reParole = null;
  const piega = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function costruisciRegex() {
    const lista = [...(S.predefinite ? PREDEFINITE : []), ...S.parole].map(x => piega(x).trim()).filter(Boolean);
    if (!lista.length) { reParole = null; return; }
    lista.sort((a, b) => b.length - a.length);
    const parti = lista.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
    // niente «lookbehind» (non c'è su iPhone con iOS 15): il carattere prima si cattura e si rimette
    reParole = new RegExp('(^|[^\\p{L}\\p{N}])(' + parti.join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
  }
  function censuraTesto(t, sost) {
    if (!reParole || !t) return t;
    // il confronto è senza accenti; la normalizzazione toglie solo segni combinati, quindi le lunghezze tornano
    const p = piega(t);
    if (p.length !== t.length) return t;
    let out = '', da = 0, m; reParole.lastIndex = 0;
    while ((m = reParole.exec(p))) {
      const ini = m.index + m[1].length, fine = ini + m[2].length;
      out += t.slice(da, ini) + (sost || '•'.repeat(Math.min(m[2].length, 8))); da = fine;
      if (m[0].length === 0) reParole.lastIndex++;
    }
    return da ? out + t.slice(da) : t;
  }
  function censuraNodo(radice) {
    if (!reParole || (radice.closest && radice.closest('[data-bamb-ok]'))) return;       // un messaggio di un plugin 16+ a cui l'utente ha tolto il filtro dei testi
    const it = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT);
    let n; const lista = [];
    while ((n = it.nextNode())) lista.push(n);
    for (const t of lista) { const v = censuraTesto(t.nodeValue); if (v !== t.nodeValue) t.nodeValue = v; }
  }
  const daCensurare = el => el.nodeType === 1 && (el.matches('.msg, .chatMsg') ? [el] : Array.from(el.querySelectorAll('.msg, .chatMsg')));

  // ---- le immagini (NSFWJS in locale) ----
  const CLASSI = ['Drawing', 'Hentai', 'Neutral', 'Porn', 'Sexy'];
  let modello = null, caricamento = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('script')); document.head.append(s); });
  function caricaModello() {
    if (caricamento) return caricamento;
    return caricamento = (async () => {
      await script('lib/nsfw/tf.min.js');
      // WebGL dove c'è (iPhone/iPad con iOS 15 o più); altrimenti il processore, più lento ma funziona
      try { await tf.setBackend('webgl'); } catch { await tf.setBackend('cpu'); }
      await tf.ready();
      modello = await tf.loadGraphModel('lib/nsfw/model.json');
      tf.tidy(() => modello.predict(tf.zeros([1, 224, 224, 3])).dataSync());       // primo giro a vuoto: scalda il modello
      return modello;
    })().catch(e => { caricamento = null; throw e; });
  }
  async function punteggio(img) {
    const m = await caricaModello();
    const c = document.createElement('canvas'); c.width = c.height = 224;
    c.getContext('2d').drawImage(img, 0, 0, 224, 224);
    const p = tf.tidy(() => m.predict(tf.browser.fromPixels(c).toFloat().div(255).expandDims(0))).dataSync();
    // le due classi esplicite pesano per intero, «Sexy» a metà
    return Math.min(1, p[CLASSI.indexOf('Porn')] + p[CLASSI.indexOf('Hentai')] + p[CLASSI.indexOf('Sexy')] * 0.5);
  }
  const esiti = new Map();           // src → punteggio (0..1) o 'x' se non si è potuto controllare
  let coda = Promise.resolve();
  // non si salta niente (nemmeno SVG o file del programma): le immagini troppo piccole le scarta giudica()
  const daControllare = im => !!(im.currentSrc || im.src);
  function giudica(im) {
    const s = im.currentSrc || im.src;
    const decidi = v => {
      im.classList.remove('bamb-attesa');
      const blocca = v === 'x' ? !!im.dataset.bambEsterna : v >= S.soglia / 100;
      im.classList.toggle('bamb-bloccata', blocca);
      im.dataset.bambSrc = s;
    };
    if (esiti.has(s)) return decidi(esiti.get(s));
    coda = coda.then(async () => {
      if (!S.attiva || !S.immagini) { im.classList.remove('bamb-attesa'); return; }
      let v;
      try {
        if (!im.complete) await new Promise(r => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); });
        if (!im.naturalWidth) { im.classList.remove('bamb-attesa'); return; }
        if (im.naturalWidth < 48 && im.naturalHeight < 48) v = 0;          // icone e puntini: niente da controllare
        else { try { new URL(s).origin !== location.origin && (im.dataset.bambEsterna = '1'); } catch { /* relativo */ } v = await punteggio(im); }
      } catch { v = 'x'; if (/^https?:/.test(s) && new URL(s).origin !== location.origin) im.dataset.bambEsterna = '1'; }
      esiti.set(s, v); decidi(v);
    });
  }
  function controllaImg(im) {
    if (!S.attiva || !S.immagini || im.tagName !== 'IMG') { im.classList.remove('bamb-attesa', 'bamb-bloccata'); return; }
    const s = im.currentSrc || im.src;
    if (!s || !daControllare(im)) { im.classList.remove('bamb-attesa'); return; }
    if (im.dataset.bambSrc === s) return;
    im.classList.add('bamb-attesa'); im.classList.remove('bamb-bloccata');
    giudica(im);
  }

  // ---- osservare la pagina ----
  let oss = null;
  function applica() {
    costruisciRegex();
    document.querySelectorAll('img').forEach(im => { delete im.dataset.bambSrc; controllaImg(im); });
    if (S.attiva) document.querySelectorAll('.msg, .chatMsg').forEach(e => censuraNodo(e));
    if (!S.attiva) { if (oss) { oss.disconnect(); oss = null; } return; }
    if (S.attiva && S.immagini) caricaModello().catch(() => {});
    if (oss) return;
    oss = new MutationObserver(lista => {
      for (const r of lista) {
        if (r.type === 'attributes') { if (r.target.tagName === 'IMG') controllaImg(r.target); continue; }
        if (r.type === 'characterData') { const e = r.target.parentElement && r.target.parentElement.closest('.msg, .chatMsg'); if (e && !e.closest('[data-bamb-ok]')) { const v = censuraTesto(r.target.nodeValue); if (v !== r.target.nodeValue) r.target.nodeValue = v; } continue; }
        r.addedNodes.forEach(n => {
          if (n.nodeType === 3) { const e = n.parentElement && n.parentElement.closest('.msg, .chatMsg'); if (e && !e.closest('[data-bamb-ok]')) { const v = censuraTesto(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; } return; }
          if (n.nodeType !== 1) return;
          if (n.tagName === 'IMG') controllaImg(n); else n.querySelectorAll && n.querySelectorAll('img').forEach(controllaImg);
          if (n.closest && n.closest('.msg, .chatMsg')) censuraNodo(n);
          else (daCensurare(n) || []).forEach(e => censuraNodo(e));
        });
      }
    });
    oss.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src', 'srcset'] });
  }

  // ---- il pulsante nelle impostazioni ----
  function aggiornaPulsante() {
    const b = document.getElementById('bambinoBtn'), st = document.getElementById('bambinoStato');
    if (st) st.textContent = (S.attiva ? tr('Filtro dei contenuti: acceso') : tr('Filtro dei contenuti: spento')) + ' · ' + (S.bambino ? tr('modalità bambino: accesa') : tr('modalità bambino: spenta'));
    if (b) b.textContent = tr('Impostazioni del filtro…');
  }
  async function avvia() {
    await leggi();
    if (SOLO_PLUGIN) return;
    const b = document.getElementById('bambinoBtn');
    if (b) { b.addEventListener('click', apriImpostazioni); if (GESTITO) b.hidden = true; }
    const nota = document.getElementById('bambinoNota');
    if (nota && GESTITO) nota.textContent = tr('Le scelte (parole, immagini, codice) si cambiano dalla rotellina della home.');
    aggiornaPulsante(); if (!HOME) applica();         // la home non ha parole né immagini da filtrare: solo le scelte
    // la domanda si fa una volta sola: nella home, o dove non c'è la home
    if (!S.chiesto && !GESTITO) {
      // nella home prima si sceglie l'ID (finestra sua): la domanda viene dopo, non sopra
      const prova = () => { if (HOME && document.querySelector('dialog[open]:not(.bambVelo)')) return setTimeout(prova, 800); domandaEta(); };
      setTimeout(prova, 600);
    }
  }

  // ---- i plugin: controllo prima di applicarli, e filtro sui loro testi ----
  // info: { id, hash, nome, eta (0 = non dichiarata), motivi (testo), saltaFiltro, saltaFiltroMotivo }
  let SALTA_ORA = 0;
  const salta = (id, hash) => !!(id && S.salta && S.salta[id] === hash);
  function gatePlugin(info, procedi, annulla) {
    annulla = annulla || (() => {});
    PRONTO.then(() => {
      let adulto = false;
      const nome = info.nome || info.id;
      // 2. un plugin 16+ può chiedere di non filtrare i suoi testi: lo si dice a chi gioca (con il codice, se c'è la modalità bambino)
      const passo2 = () => {
        if (!(info.saltaFiltro && info.eta >= 16) || salta(info.id, info.hash)) return procedi();
        const w = finestra(`<h3>${esc(tr('«{nome}» chiede di non controllare i suoi testi con il filtro', { nome }))}</h3>
          <p>${trh('Il filtro dei contenuti nasconde le parole offensive. Questo plugin dice che, per funzionare, ha bisogno che i testi che scrive non vengano censurati.')}</p>
          <p><b>${trh('Il motivo scritto dall\'autore:')}</b> ${esc(info.saltaFiltroMotivo || tr('non indicato'))}</p>
          <p><small>${trh('Le immagini restano sempre controllate. Puoi tornare indietro dalle impostazioni del filtro.')}</small></p>
          <div class="bambAzioni"><button class="bambBtn" id="bNo" type="button">${trh('No, usa il filtro')}</button><button class="bambBtn bambGo" id="bSi" type="button">${trh('Sì, non controllare i suoi testi')}</button></div>`);
        w.q('#bNo').onclick = () => { w.chiudi(); procedi(); };
        w.q('#bSi').onclick = () => {
          w.chiudi();
          const fatto = () => { S.salta = Object.assign({}, S.salta, { [info.id]: info.hash }); salva(); procedi(); };
          if (S.bambino && !adulto) chiediCodice(fatto, procedi, 'Serve il codice di sicurezza', 'Togliere il filtro ai testi di un plugin la può fare solo un adulto.');
          else fatto();
        };
      };
      // 1. modalità bambino con l'età indicata: aggiungere un plugin chiede il codice; se è per un'età maggiore, prima l'avviso
      if (!(S.bambino && S.eta)) return passo2();
      const dopoCodice = () => { adulto = true; passo2(); };
      if (!info.eta || info.eta > S.eta) {
        const w = finestra(`<h3>${esc(tr('«{nome}» non è consigliato per questa età', { nome }))}</h3>
          <p>${esc(info.eta ? tr('L\'autore lo consiglia da {n} anni in su; il bambino ne ha {e}.', { n: info.eta, e: S.eta }) : tr('L\'autore non ha indicato un\'età consigliata.'))}</p>
          <p><b>${trh('Perché:')}</b> ${esc(info.motivi || tr('motivi non indicati'))}</p>
          <div class="bambAzioni"><button class="bambBtn" id="bNo" type="button">${trh('Non applicare')}</button><button class="bambBtn bambPericolo" id="bSi" type="button">${trh('Applica comunque (serve il codice)')}</button></div>`);
        w.q('#bNo').onclick = () => { w.chiudi(); annulla(); };
        w.q('#bSi').onclick = () => { w.chiudi(); chiediCodice(dopoCodice, annulla, 'Codice di sicurezza', 'Per applicare questo plugin serve il codice scelto da un adulto.'); };
      } else chiediCodice(dopoCodice, annulla, 'Serve un adulto', 'Per aggiungere un plugin serve il codice di sicurezza.');
    });
  }
  /** Un testo che arriva da un plugin (avvisi, pulsanti): passa dal filtro delle parole, salvo i plugin 16+ a cui l'utente l'ha tolto. */
  function testoPlugin(id, hash, t) {
    if (!S.attiva || HOME || salta(id, hash)) return t;
    if (!reParole) costruisciRegex();
    return censuraTesto(String(t));
  }
  /** Esegue `fn` (che scrive in chat per conto del plugin): se all'utente ha tolto il filtro a quel plugin, il messaggio resta com'è. */
  function saltaChat(id, hash, fn) {
    if (!salta(id, hash)) return fn();
    SALTA_ORA++; try { return fn(); } finally { SALTA_ORA--; }
  }
  // Il messaggio si censura PRIMA di entrare nella chat (non dopo): così anche il lettore dello schermo e gli aiuti del sistema
  // (che leggono appena il messaggio compare) trovano già il testo pulito.
  if (!SOLO_PLUGIN && typeof window.msgEl === 'function' && !window.msgEl.__bambino) {
    const prima = window.msgEl;
    window.msgEl = function (m) { const d = prima.apply(this, arguments); if (SALTA_ORA) { if (d && d.setAttribute) d.setAttribute('data-bamb-ok', '1'); } else if (S.attiva && !HOME) { if (!reParole) costruisciRegex(); censuraNodo(d); } return d; };
    window.msgEl.__bambino = true;
  }
  window.BAMBINO = { plugin: gatePlugin, testoPlugin, saltaChat, gestito: () => GESTITO, parlato: t => S.attiva && !HOME ? (reParole || costruisciRegex(), censuraTesto(t, ' ' + tr('(censurato)') + ' ').replace(/•{2,}/g, ' ' + tr('(censurato)') + ' ')) : t, attiva: () => S.attiva, censuraTesto, punteggio, impostazioni: apriImpostazioni };
  const PRONTO = new Promise(ok => { const via = () => avvia().then(ok, ok); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', via); else via(); });
  addEventListener('lingua', aggiornaPulsante);
})();
