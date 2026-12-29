// Solo sul sito (costruisci.mjs lo mette dopo tutti gli altri script del tavolo).
// Qui si entra da giocatore, nella partita di un master che ha l'app (con «Partita pubblica») o conduce dal sito
// (/gioca/?master, vedi master-web.js):
//   - la schermata d'ingresso: il codice della partita (quello che il master manda a tutti) e il nome
//   - il collegamento passa dal relay (relay/src/index.js), nella stanza del codice (vedi NET.relay in net.js)
//   - le immagini arrivano dal master a pezzi dentro il collegamento: qui si rimettono insieme, si controlla
//     l'impronta e si mettono nella cache del browser, da dove le dà sw-asset.js agli indirizzi «asset/<hash>»
(function () {
  if (!window.LIBRE_WEB || typeof NET === 'undefined') return;
  // le schermate d'ingresso seguono il tema scelto nel sito (o quello del sistema); una campagna aperta porta poi il suo
  try { settings.theme = localStorage.getItem('libre-tema') || 'system'; } catch { settings.theme = 'system'; }
  applyTheme();
  const tr = window.tr || (s => s);
  const $ = id => document.getElementById(id);
  const CACHE = 'libre-asset-v1', K_CODICE = 'libre-web-codice', K_ACCOUNT = 'libre-web-account';
  const MIME_OK = /^(image\/(webp|png|jpeg|gif|avif|bmp|svg\+xml)|video\/(mp4|webm)|application\/json)$/;
  // gli sfondi animati (video) possono essere più grandi delle immagini: come nel deposito del master
  const massimo = mime => (/^video\//.test(mime) ? 25 : 12) * 1024 * 1024;
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const ls = { get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  NET.port = 0;                                  // sul sito non c'è nessun programma su questo computer

  // ---------- il service worker delle immagini ----------
  let swPronto = Promise.resolve(false);
  if ('serviceWorker' in navigator) {
    swPronto = navigator.serviceWorker.register('sw-asset.js').then(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 3000); });
      return !!navigator.serviceWorker.controller;
    }).catch(() => false);
    navigator.serviceWorker.addEventListener('message', e => {
      if (!e.data || e.data.t !== 'libre-asset' || !e.ports[0]) return;
      prendi(String(e.data.hash || '')).then(ok => e.ports[0].postMessage(ok), () => e.ports[0].postMessage(false));
    });
  }

  // chi conduce dal sito (?master) non entra con un codice: ci pensa master-web.js
  if (window.LIBRE_WEB_MASTER) return;

  // ---------- le immagini chieste al master ----------
  const attese = new Map();                       // hash → { parti, byte, mime, prove, timer, done, promise }
  function prendi(hash) {
    if (!/^[a-f0-9]{64}$/.test(hash)) return Promise.resolve(false);
    let w = attese.get(hash);
    if (w) return w.promise;
    w = { parti: [], byte: 0, mime: '', prove: 0 };
    w.promise = new Promise(res => { w.done = res; });
    attese.set(hash, w);
    chiedi(hash, w);
    return w.promise;
  }
  function chiedi(hash, w) {
    clearTimeout(w.timer);
    if (!NET.on) { w.timer = setTimeout(() => chiedi(hash, w), 2000); return; }   // scollegati: si aspetta il ritorno
    if (++w.prove > 4) { attese.delete(hash); w.done(false); return; }
    netSend({ t: 'intent', op: 'asset.get', hash, da: w.byte, conferma: 1 });
    w.timer = setTimeout(() => chiedi(hash, w), 30000);
  }
  function fine(hash, w, ok) { clearTimeout(w.timer); attese.delete(hash); w.done(ok); }
  window.libreWebAsset = async m => {
    const w = attese.get(m.hash);
    if (!w) return;
    if (m.t === 'asset.miss') return fine(m.hash, w, false);
    if (typeof m.off === 'number' && m.off !== w.byte) return;              // doppio o fuori posto
    let bin;
    try { bin = Uint8Array.from(atob(String(m.data || '')), c => c.charCodeAt(0)); } catch { return fine(m.hash, w, false); }
    w.parti.push(bin); w.byte += bin.length; w.mime = w.mime || String(m.mime || '').toLowerCase();
    if (m.conferma) netSend({ t: 'intent', op: 'asset.preso', hash: m.hash, byte: w.byte });   // il master manda il prossimo pezzo
    w.prove = 0; clearTimeout(w.timer); w.timer = setTimeout(() => chiedi(m.hash, w), 30000);
    if (w.byte > massimo(w.mime) || (w.mime && !MIME_OK.test(w.mime))) return fine(m.hash, w, false);
    if (!m.last) return;
    clearTimeout(w.timer);
    const blob = new Blob(w.parti, { type: w.mime });
    try {
      if (hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())) !== m.hash) return fine(m.hash, w, false);
      const c = await caches.open(CACHE);
      await c.put(new URL('asset/' + m.hash, location.href).href, new Response(blob, { headers: {
        'Content-Type': w.mime || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
        // aperta da sola in una scheda, non può eseguire niente
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"
      } }));
      fine(m.hash, w, true);
    } catch { fine(m.hash, w, false); }
  };

  // ---------- dove sta il relay ----------
  async function indirizzoRelay() {
    // dentro Discord (Activity) l'unico indirizzo permesso è il proxy dell'app, che porta al relay (mappatura «/relay»)
    if (window.LIBRE_DISCORD) return 'wss://' + location.host + '/.proxy/relay';
    const q = new URLSearchParams(location.search).get('relay');
    if (q && (/^wss:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/i.test(q) || /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[\w./-]*)?$/i.test(q))) return q.replace(/\/+$/, '');
    try {
      const j = await (await fetch('../relay.json', { cache: 'no-cache' })).json();
      if (j && /^wss:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/i.test(String(j.relay || ''))) return j.relay.replace(/\/+$/, '');
    } catch {}
    return null;
  }
  const stanzaDi = async codice => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('libre-vtt-stanza|' + codice)));
  // Il codice intero è l'ID della partita (64 cifre) più la parola d'invito (32): la stanza si trova con l'ID, la
  // parola va al master nel saluto (serve finché il tavolo non ci conosce). Un codice di prima ha solo l'ID.
  const interoDa = testo => { const m = String(testo || '').toLowerCase().match(/[a-f0-9]{64}(?:[a-f0-9]{32})?/); return m ? m[0] : null; };
  const codiceDa = testo => { const m = interoDa(testo); return m ? m.slice(0, 64) : null; };

  // ---------- l'account (codice dal master + password) ----------
  // La password non esce mai da qui così com'è: se ne manda un'impronta (PBKDF2-SHA256 con il codice come sale),
  // che il master ripassa con scrypt e un sale suo. L'impronta resta solo in memoria (NET.account): ricaricando
  // la pagina la password si riscrive.
  const codiceAcc = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const leggibile = k => (k.match(/.{1,4}/g) || []).join('-');
  async function chiaveDa(codice, password) {
    const enc = new TextEncoder();
    const k = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('libre-vtt-account|' + codice), iterations: 200000 }, k, 256));
  }

  // ---------- la schermata d'ingresso ----------
  const st = document.createElement('style');
  st.textContent = `
  .weBox { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; padding: 16px;
    background: radial-gradient(circle at 30% 20%, #2a2350, #12151c 60%); color: #e8ecf3; font: 16px/1.5 system-ui, sans-serif;
    padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
  .weBox[hidden] { display: none; }
  .weBox form { box-sizing: border-box; width: min(440px, 100%); background: #1a1f2b; border-radius: 28px; padding: 28px; box-shadow: 0 10px 30px rgba(0,0,0,.25); }
  .weBox h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: .04em; }
  .weBox h1 span { color: #9b82ff; }
  .weBox p { margin: 0 0 14px; color: #c3cad8; font-size: 15px; }
  .weBox label { display: block; font-size: 14px; color: #c3cad8; margin: 12px 0 5px; }
  .weBox input { width: 100%; box-sizing: border-box; padding: 12px 16px; border-radius: 16px; border: 0; background: rgba(255,255,255,.055); color: #e8ecf3; font: inherit; font-size: 16px; }
  .weBox input:focus { outline: 2px solid #7c5cff; outline-offset: 1px; }
  .weBox button { width: 100%; margin-top: 18px; padding: 12px; border: 0; border-radius: 999px; background: #7c5cff; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  .weBox button:disabled { opacity: .6; cursor: default; }
  .weBox .err { color: #ff8a80; font-size: 14px; margin: 12px 0 0; min-height: 1em; }
  .weBox .piccolo { font-size: 13px; color: #9aa3b5; margin: 14px 0 0; }
  .weBox a { color: #b9a8ff; }
  .weBox details { margin-top: 14px; border-top: 1px solid rgba(255,255,255,.08); padding-top: 10px; }
  .weBox summary { cursor: pointer; color: #b9a8ff; font-size: 15px; }
  .weBox .codice { font: 700 20px/1.3 ui-monospace, Menlo, monospace; letter-spacing: .08em; text-align: center; background: rgba(255,255,255,.055); border-radius: 16px; padding: 10px; margin: 6px 0 4px; user-select: all; }
  .weBox .due { display: flex; gap: 10px; }
  .weBox .due button { margin-top: 18px; }
  .weBox button.secondo { background: #2a3040; }
  .weBox button[hidden] { display: none; }
  .weBox .stato { margin: 14px 0 0; color: #c3cad8; font-size: 15px; display: flex; gap: 10px; align-items: center; }
  .weBox .stato[hidden] { display: none; }
  .weBox .stato::before { content: ''; flex: none; width: 10px; height: 10px; border-radius: 50%; background: #9b82ff; animation: wePulsa 1.2s ease-in-out infinite; }
  @keyframes wePulsa { 50% { opacity: .25; } }
  @media (prefers-reduced-motion: reduce) { .weBox .stato::before { animation: none; } }
  :root[data-theme="light"] .weBox { background: radial-gradient(120% 70% at 50% 0%, #eeebfd, #f6f7fa 70%); color: #2a3142; }
  :root[data-theme="light"] .weBox form { background: #fff; box-shadow: 0 8px 28px rgba(40,35,90,.1); }
  :root[data-theme="light"] .weBox :is(p, label, .stato) { color: #4b5468; }
  :root[data-theme="light"] .weBox :is(input, .codice) { background: #f0f1f7; color: #171c29; }
  :root[data-theme="light"] .weBox :is(a, summary) { color: #5a3fd6; }
  :root[data-theme="light"] .weBox details { border-color: #e7e9f1; }
  :root[data-theme="light"] .weBox button.secondo { background: #e8eaf2; color: #2a3142; }
  :root[data-theme="light"] .weBox .err { color: #b3261e; }
  .weSess { width: min(420px, calc(100vw - 32px)); background: #1a1f2b; color: #e8ecf3; border: 1px solid #2a3040; border-radius: 14px; padding: 20px; font: 15px/1.5 system-ui, sans-serif; }
  .weSess::backdrop { background: rgba(0,0,0,.55); }
  .weSess h2 { margin: 0 0 8px; font-size: 19px; }
  .weSess p { margin: 0 0 10px; color: #c3cad8; }
  .weSess ul { list-style: none; margin: 0 0 12px; padding: 0; max-height: 40vh; overflow: auto; }
  .weSess li { padding: 6px 0; border-bottom: 1px solid #2a3040; display: flex; gap: 8px; align-items: center; }
  .weSess li .tu { color: #9aa3b5; font-size: 13px; }
  .weSess .bottoni { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  .weSess button { flex: 1 1 auto; padding: 10px 12px; border: 0; border-radius: 9px; background: #2a3040; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
  .weSess button.forte { background: #7c5cff; }`;
  document.head.append(st);
  const box = document.createElement('div');
  box.id = 'webEntra'; box.className = 'weBox';
  box.innerHTML = `<form autocomplete="off" novalidate>
    <h1>LIBRE <span>VTT</span></h1>
    <p data-t="Entra nella partita del tuo master: ti serve il codice che ti ha mandato.">Entra nella partita del tuo master: ti serve il codice che ti ha mandato.</p>
    <label for="weCodice" data-t="Codice della partita">Codice della partita</label>
    <input id="weCodice" spellcheck="false" autocapitalize="off" inputmode="text" data-p="Incolla qui il codice (o il link)">
    <label for="weNome" data-t="Il tuo nome">Il tuo nome</label>
    <input id="weNome" maxlength="40" autocomplete="nickname" data-p="Come ti vedranno gli altri">
    <details id="weAcc">
      <summary data-t="Ho un account (codice dal master)">Ho un account (codice dal master)</summary>
      <label for="weAccCodice" data-t="Codice dell'account">Codice dell'account</label>
      <input id="weAccCodice" autocomplete="username" spellcheck="false" autocapitalize="characters" data-p="Per esempio K7QM-2XPA-9RTD">
      <label for="wePass" data-t="Password">Password</label>
      <input id="wePass" type="password" autocomplete="current-password">
      <p class="piccolo" data-t="Con l'account rientri con lo stesso personaggio da qualsiasi browser. La prima volta la password la scegli tu, poi va scritta a ogni ingresso. Il master non la vede: se la dimentichi, può solo bloccare l'account e fartene uno nuovo.">Con l'account rientri con lo stesso personaggio da qualsiasi browser. La prima volta la password la scegli tu, poi va scritta a ogni ingresso. Il master non la vede: se la dimentichi, può solo bloccare l'account e fartene uno nuovo.</p>
    </details>
    <div class="due"><button type="button" class="secondo" id="weAnnulla" data-t="Annulla" hidden>Annulla</button><button type="submit" id="weVai" data-t="Entra">Entra</button></div>
    <p class="stato" id="weStato" role="status" hidden></p>
    <p class="err" id="weErr" role="alert"></p>
    <p class="piccolo"><span data-t="Sei il master?">Sei il master?</span> <a href="./?master" data-t="Conduci la partita dal browser">Conduci la partita dal browser</a> <span data-t="o">o</span> <a href="../scarica/" data-t="scarica l'app">scarica l'app</a>.</p>
  </form>`;
  document.body.append(box);
  for (const el of box.querySelectorAll('[data-t]')) el.textContent = tr(el.dataset.t);
  for (const el of box.querySelectorAll('[data-p]')) el.placeholder = tr(el.dataset.p);
  $('weCodice').value = interoDa(location.hash) || ls.get(K_CODICE);
  $('weNome').value = ls.get('uffa-name');
  $('weAccCodice').value = ls.get(K_ACCOUNT);
  if (ls.get(K_ACCOUNT)) $('weAcc').open = true;
  const errore = t => { $('weErr').textContent = t || ''; };
  // le finestre del tavolo (per esempio il benvenuto) stanno sopra a tutto: finché si è qui, restano chiuse
  // (tranne la porta dei plugin del master, che arriva proprio mentre si entra: vedi js/plugins/condivisi.js)
  const chiudiDialoghi = () => { if (!box.hidden) document.querySelectorAll('dialog[open]:not(.plgPorta):not(#benvenuto):not(#cosaFare):not(#guidaHome)').forEach(d => { try { d.close(); } catch {} }); };
  new MutationObserver(chiudiDialoghi).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  chiudiDialoghi();
  // Si resta su questa schermata finché il master non fa entrare davvero («welcome»): sotto c'è il tavolo
  // salvato in questo browser l'ultima volta, che non va mostrato finché non si è nella partita.
  //   modulo     si scrive il codice (all'inizio, o tornati qui)
  //   attesa     ci si sta collegando, o si è in sala d'attesa
  //   dentro     si gioca (la schermata è nascosta)
  let entrato = false, dentro = false, cadute = 0;
  const stato = t => { $('weStato').textContent = t || ''; $('weStato').hidden = !t; };
  function mostra(modo, msg) {
    const attesa = modo === 'attesa';
    for (const el of box.querySelectorAll('input, summary')) { el.disabled = attesa; el.style.pointerEvents = attesa ? 'none' : ''; }
    $('weVai').hidden = attesa; $('weAnnulla').hidden = !attesa;
    stato(attesa ? msg : '');
    if (modo === 'modulo') { entrato = false; dentro = false; if (msg != null) errore(msg); }
    box.hidden = modo === 'dentro';
    if (!box.hidden) { chiudiDialoghi(); if (typeof netSayHide === 'function') netSayHide(); }
  }
  window.libreWebEntrato = () => { dentro = true; cadute = 0; errore(''); mostra('dentro'); setTimeout(ricordaPartita, 0); };

  // ---------- le partite a cui ci si è uniti, per la pagina «Gioca ora» (../gioca-ora/) ----------
  // Come l'elenco «Mi unisco» dell'app: per ogni partita il codice, il nome della campagna, l'ultima scena e una
  // foto piccola. Sta solo in questo browser (localStorage, «libre-web-unite»), non va a nessuno.
  const K_UNITE = 'libre-web-unite';
  const leggiUnite = () => { try { return JSON.parse(ls.get(K_UNITE) || '{}') || {}; } catch { return {}; } };
  function ricordaPartita(extra) {
    const intero = ls.get(K_CODICE), codice = intero.slice(0, 64);
    if (!/^[a-f0-9]{64}$/.test(codice) || !dentro) return;
    const o = leggiUnite(), e = o[codice] || {};
    const nome = String((NET.me && NET.me.campagna) || e.nome || '').slice(0, 80);
    o[codice] = { ...e, codice, intero: /^[a-f0-9]{96}$/.test(intero) ? intero : (e.intero || codice), nome, ultimo: Date.now(), ...(extra || {}) };
    // senza posto nel browser (le foto pesano) si tengono solo le ultime partite
    const salva = () => ls.set(K_UNITE, JSON.stringify(o));
    salva();
    if (ls.get(K_UNITE) !== JSON.stringify(o)) { for (const k of Object.keys(o).filter(k => k !== codice)) delete o[k].foto; salva(); }
  }
  // la foto dell'ultima scena (la manda scene-mini.js): piccola, per il riquadro
  window.libreWebMiniatura = (data, scena) => {
    const im = new Image();
    im.onload = () => {
      try {
        const L = 480, r = Math.min(1, L / im.width), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * r)); c.height = Math.max(1, Math.round(im.height * r));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        ricordaPartita({ scena: String(scena || '').slice(0, 80), foto: c.toDataURL('image/jpeg', 0.7) });
      } catch {}
    };
    im.src = data;
  };
  window.libreWebAttesa = () => { if (!dentro) mostra('attesa', tr('Sei in sala d\'attesa: il master deve farti entrare.')); };
  // Il relay ha chiuso il collegamento: true = non si insiste e si torna qui (net.js smette di riprovare).
  window.libreWebChiuso = (codice, motivo) => {
    if (!entrato) return true;
    if (codice === 4001 || codice === 4008) return false;            // il master si è ricollegato / troppa fretta: si rientra da soli
    // il master ha appena cambiato codice: per qualche secondo la stanza nuova può essere ancora vuota (il master ci
    // arriva dopo aver avvisato tutti), e la vecchia si chiude. Si insiste, senza tornare alla schermata d'ingresso.
    if (dentro && Date.now() - cambioCodice < 30000) return false;
    let msg = '';
    if (codice === 4004) msg = dentro ? tr('Il master si è scollegato: la partita è chiusa. Potrai rientrare quando la riapre.')
      : tr('Il master non ha aperto la partita (o non ha acceso «Partita pubblica»). Riprova quando ti dice che è pronta.');
    else if (codice === 4029) msg = tr('La partita è piena: non c\'è posto per altri giocatori.');
    else if (codice >= 4000 && codice < 4100) msg = motivo ? tr(motivo) : tr('Il collegamento è stato chiuso.');
    else if (!dentro && ++cadute >= 3) msg = tr('Non riesco a raggiungere il server della partita: controlla la connessione e riprova.');
    if (!msg) return false;                                           // dentro la partita, la rete che va e viene: si riprova
    mostra('modulo', msg);
    return true;
  };
  $('weAnnulla').onclick = () => { netDisconnect(); mostra('modulo', ''); };

  async function entra(intero) {
    const codice = intero.slice(0, 64);
    NET.parolaInvito = intero.length === 96 ? intero.slice(64) : '';
    const relay = await indirizzoRelay();
    if (!relay) { errore(tr('Questo sito non ha ancora un relay: per ora si gioca solo con l\'app.')); return false; }
    if (!(await swPronto)) errore(tr('Questo browser non lascia arrivare le immagini della partita: prova con un altro (Chrome, Edge, Firefox o Safari aggiornati).'));
    NET.relay = relay + '/v1/stanza/' + await stanzaDi(codice);
    ls.set(K_CODICE, intero);
    entrato = true; dentro = false; cadute = 0;
    mostra('attesa', tr('Mi collego alla partita…'));
    netReconnectNow();
    return true;
  }
  box.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault();
    const codice = interoDa($('weCodice').value), nome = $('weNome').value.trim().replace(/\s+/g, ' ').slice(0, 40);
    const acc = codiceAcc($('weAccCodice').value), pw = $('wePass').value;
    if (!codice) { errore(tr('Il codice non va bene: un codice valido è lungo 96 caratteri (64 i vecchi), fatto di numeri e lettere da a a f; quello incollato ne ha {n}.', { n: ($('weCodice').value.match(/[a-f0-9]/gi) || []).length })); $('weCodice').focus(); return; }
    if (acc || pw) {
      $('weAcc').open = true;
      if (acc.length !== 12) { errore(tr('Il codice dell\'account è di 12 caratteri, lettere e numeri (i trattini non contano).')); $('weAccCodice').focus(); return; }
      if (pw.length < 6) { errore(tr('Scrivi la password dell\'account (almeno 6 caratteri).')); $('wePass').focus(); return; }
    } else if (nome.length < 2) { errore(tr('Scrivi un nome di almeno due lettere.')); $('weNome').focus(); return; }
    errore('');
    $('weVai').disabled = true;
    try {
      if (acc) {
        NET.account = { codice: acc, chiave: await chiaveDa(acc, pw) };
        ls.set(K_ACCOUNT, leggibile(acc));
        $('wePass').value = '';
      } else {
        NET.account = null;
        // si era entrati con un account e adesso no: questo browser diventa una persona nuova (il profilo
        // dell'account, dal sito, si prende solo con la password)
        if (ls.get(K_ACCOUNT)) { try { localStorage.removeItem(K_ACCOUNT); localStorage.removeItem('uffa-token'); localStorage.removeItem('uffa-firma'); } catch {} }
      }
      if (nome.length >= 2) ls.set('uffa-name', nome);
      await entra(codice);
    } finally { $('weVai').disabled = false; }
  });

  // Il master ti ha dato un account mentre giochi: si sceglie la password da qui (due volte, per non sbagliarla).
  const acBox = document.createElement('div');
  acBox.id = 'webAccount'; acBox.className = 'weBox'; acBox.hidden = true;
  acBox.innerHTML = `<form autocomplete="on" novalidate>
    <h1 data-t="Il tuo account">Il tuo account</h1>
    <p data-t="Il master ti ha dato un account per questa campagna. Con il codice e una password rientri con questo personaggio da qualsiasi browser.">Il master ti ha dato un account per questa campagna. Con il codice e una password rientri con questo personaggio da qualsiasi browser.</p>
    <div class="codice" id="waCodice"></div>
    <input id="waUtente" autocomplete="username" hidden>
    <label for="waPass" data-t="Scegli una password">Scegli una password</label>
    <input id="waPass" type="password" autocomplete="new-password">
    <label for="waPass2" data-t="Scrivila di nuovo">Scrivila di nuovo</label>
    <input id="waPass2" type="password" autocomplete="new-password">
    <div class="due"><button type="button" class="secondo" id="waDopo" data-t="Più tardi">Più tardi</button><button type="submit" id="waVai" data-t="Salva la password">Salva la password</button></div>
    <p class="err" id="waErr" role="alert"></p>
    <p class="piccolo" data-t="Segnati il codice. Il master non vede la password: se la dimentichi, può solo bloccare l'account e fartene uno nuovo.">Segnati il codice. Il master non vede la password: se la dimentichi, può solo bloccare l'account e fartene uno nuovo.</p>
  </form>`;
  document.body.append(acBox);
  for (const el of acBox.querySelectorAll('[data-t]')) el.textContent = tr(el.dataset.t);
  let inAttesa = null;                             // { codice, chiave } mandata, in attesa della conferma
  window.libreWebAccount = m => {
    const acc = codiceAcc(m.codice);
    if (acc.length !== 12) return;
    ls.set(K_ACCOUNT, leggibile(acc));
    $('weAccCodice').value = leggibile(acc);
    if (m.password) {
      if (inAttesa && inAttesa.codice === acc) NET.account = inAttesa;
      inAttesa = null;
      if (!acBox.hidden) { acBox.hidden = true; netSay(tr('Password salvata: d\'ora in poi entri con il codice dell\'account e la password.'), 'live'); }
      return;
    }
    $('waCodice').textContent = leggibile(acc);
    $('waUtente').value = leggibile(acc);
    $('waErr').textContent = '';
    acBox.hidden = false;
  };
  $('waDopo').onclick = () => { acBox.hidden = true; };
  acBox.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault();
    const acc = codiceAcc($('waCodice').textContent), p1 = $('waPass').value, p2 = $('waPass2').value;
    if (p1.length < 6) { $('waErr').textContent = tr('La password deve avere almeno 6 caratteri.'); return; }
    if (p1 !== p2) { $('waErr').textContent = tr('Le due password non sono uguali.'); return; }
    if (!NET.on) { $('waErr').textContent = tr('Non sei collegato: riprova appena torna il collegamento.'); return; }
    $('waVai').disabled = true;
    try {
      inAttesa = { codice: acc, chiave: await chiaveDa(acc, p1) };
      netSend({ t: 'account.password', chiave: inAttesa.chiave });
      $('waPass').value = $('waPass2').value = '';
    } finally { $('waVai').disabled = false; }
  });

  // Il master ha cambiato codice: si passa alla stanza nuova (il codice vecchio non vale più).
  let cambioCodice = 0;
  window.libreWebNuovoCodice = async codice => {
    cambioCodice = Date.now();
    const vecchio = ls.get(K_CODICE).slice(0, 64), unite = leggiUnite();    // l'elenco di «Gioca ora» passa al codice nuovo
    if (unite[vecchio] && vecchio !== codice) { unite[codice] = { ...unite[vecchio], codice, intero: codice }; delete unite[vecchio]; ls.set(K_UNITE, JSON.stringify(unite)); }
    ls.set(K_CODICE, codice); NET.parolaInvito = '';      // (chi è dentro è già conosciuto: la parola non gli serve più)
    netSay(tr('Il master ha cambiato il codice: passo a quello nuovo…'), 'retry');
    NET.relay = NET.relay.replace(/[a-f0-9]{64}$/, await stanzaDi(codice));
    setTimeout(netReconnectNow, 3000);
  };

  // Scollegati a mano o allontanati (anche dalla porta dei plugin): si torna alla schermata d'ingresso.
  setInterval(() => {
    if (!entrato || NET.on || !(NET.manual || NET.stopped)) return;
    mostra('modulo', netBar && !netBar.hidden && !NET.manual ? netBar.querySelector('.nbTxt').textContent : '');
  }, 500);

  // ---------- il riquadro «Sessione» delle impostazioni, per chi gioca dal sito ----------
  // Sul sito non c'è il programma: niente porta del server, niente pannello su 127.0.0.1. Il pannello qui è una
  // finestra con chi c'è nella partita; «Torna alla home» esce dalla partita e va a «Gioca ora».
  const porta = $('netPortIn'); if (porta && porta.closest('label')) porta.closest('label').hidden = true;
  function allaHome(e) {
    if (e) e.preventDefault();
    if (NET.on || NET.ws) netDisconnect();
    setTimeout(() => { location.href = '../gioca-ora/'; }, 250);               // il tempo di salutare il master
  }
  for (const a of [$('netHome'), $('sceneHome')]) {
    if (!a) continue;
    a.href = '../gioca-ora/'; a.hidden = false; a.removeAttribute('target');
    a.addEventListener('click', allaHome);
  }
  const rc = $('netReconnect');
  if (rc) rc.addEventListener('click', e => {                      // sul sito si rientra dalla schermata d'ingresso
    e.stopImmediatePropagation();
    if (NET.on) return;
    netDisconnect(); mostra('modulo', '');
  }, true);
  const sess = document.createElement('dialog');
  sess.className = 'weSess';
  sess.innerHTML = `<h2 data-t="Sessione">Sessione</h2><p id="wsStato"></p><ul id="wsChi"></ul>
    <div class="bottoni"><button type="button" id="wsEsci" data-t="Esci dalla partita">Esci dalla partita</button><button type="button" id="wsHome" data-t="Torna alla home">Torna alla home</button><button type="button" class="forte" id="wsChiudi" data-t="Chiudi">Chiudi</button></div>`;
  document.body.append(sess);
  for (const el of sess.querySelectorAll('[data-t]')) el.textContent = tr(el.dataset.t);
  let sessTimer = 0;
  function riempi() {
    const io = NET.me;
    $('wsStato').textContent = NET.on && io ? tr('Sei nella partita come «{n}».', { n: io.name }) : tr('Non sei collegato alla partita.');
    const chi = NET.on ? (NET.players || []).filter(p => p.token && !p.pending) : [];
    const html = chi.map(p => IC.h(`<li><span>${p.role === 'master' ? '⟦crown⟧' : '⟦gameDie⟧'}</span><span class="n" data-noi18n></span>${io && p.token === io.token ? '<span class="tu"></span>' : ''}</li>`)).join('');
    const ul = $('wsChi');
    if (ul._html !== html || ul._nomi !== chi.map(p => p.name).join('\n')) {
      ul._html = html; ul._nomi = chi.map(p => p.name).join('\n'); ul.innerHTML = html;
      ul.querySelectorAll('li').forEach((li, i) => { li.querySelector('.n').textContent = chi[i].name; const t = li.querySelector('.tu'); if (t) t.textContent = tr('(tu)'); });
    }
    ul.hidden = !chi.length;
    $('wsEsci').hidden = !(NET.on || NET.retrying);
  }
  const pn = $('netPanel');
  if (pn) {
    pn.removeAttribute('target'); pn.href = '#';
    pn.addEventListener('click', e => {
      e.preventDefault(); e.stopImmediatePropagation();
      riempi(); clearInterval(sessTimer); sessTimer = setInterval(riempi, 1000);
      try { sess.showModal(); } catch { sess.setAttribute('open', ''); }
    }, true);
  }
  sess.addEventListener('close', () => clearInterval(sessTimer));
  $('wsChiudi').onclick = () => sess.close();
  $('wsEsci').onclick = () => { sess.close(); netDisconnect(); mostra('modulo', tr('Sei uscito dalla partita.')); };
  $('wsHome').onclick = () => { sess.close(); allaHome(); };

  // Dal riquadro di «Gioca ora» (?entra=1#codice) si entra da soli, se il nome è già noto e non serve la password di un account.
  if (/[?&]entra=1\b/.test(location.search) && interoDa(location.hash)) {
    try { history.replaceState(null, '', location.pathname + location.hash); } catch {}
    if (!ls.get(K_ACCOUNT) && ls.get('uffa-name').trim().length >= 2) setTimeout(() => box.querySelector('form').requestSubmit(), 0);
  }
})();
