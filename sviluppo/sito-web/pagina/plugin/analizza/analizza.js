// «Analizza un plugin»: apre un .zip (o un plugin del catalogo) e mostra manifest, permessi, impronta (SHA-256 come
// server/plugins.js), i punti da guardare nel codice e i file con il loro testo. Non esegue niente e non invia niente:
// il .zip si legge qui (DecompressionStream) e tutto il testo entra nella pagina solo con textContent.
(function () {
  const $ = id => document.getElementById(id);
  const t = (s, v) => window.PLG.t(s, v);
  const LIM = { voci: 200, totale: 8 * 1024 * 1024, file: 4 * 1024 * 1024 };
  const TESTO = /(\.(json|js|mjs|css|md|txt|svg|html?)|(^|\/)(LICENSE|LICENCE|NOTICE|COPYING)[^/]*)$/i;
  const PERMESSI = { 'chat.read': 'Leggere la chat', 'chat.write': 'Scrivere in chat', 'chat.commands': 'Comandi con /', 'ui.buttons': 'Pulsanti sul tavolo', 'ui.notify': 'Avvisi', 'game.read': 'Leggere schede, segnalini e turni', 'game.write': 'Cambiare le schede', 'plugin.net': 'Parlare con i plugin degli altri giocatori' };
  // le stesse regole di sviluppo/strumenti/catalogo/catalogo.js (USES, REMOTE_CODE, NEEDS_EYES)
  const USI = [
    [/\bvtt\s*\.\s*on\s*\(\s*['"`]chat\.message['"`]/, 'chat.read'], [/\bvtt\s*\.\s*chat\s*\.\s*write\b/, 'chat.write'],
    [/\bvtt\s*\.\s*commands\s*\.\s*add\b/, 'chat.commands'], [/\bvtt\s*\.\s*ui\s*\.\s*button\b/, 'ui.buttons'], [/\bvtt\s*\.\s*ui\s*\.\s*notify\b/, 'ui.notify'],
  [/\bvtt\s*\.\s*on\s*\(\s*['"`](?:spell|attack|damage|sheet|hp|slot|turn|token)\.\w+['"`]/, 'game.read'],
  [/\bvtt\s*\.\s*(?:tokens|turns)\b|\bvtt\s*\.\s*sheets\s*\.\s*(?:list|get|spells)\b|\bvtt\s*\.\s*sheets\s*\.\s*data\s*\.\s*get\b/, 'game.read'],
  [/\bvtt\s*\.\s*sheets\s*\.\s*(?:spendSlot|recoverSlot|setHp)\b|\bvtt\s*\.\s*sheets\s*\.\s*data\s*\.\s*set\b/, 'game.write'],
  [/\bvtt\s*\.\s*net\s*\.\s*(?:send|on)\b/, 'plugin.net']];
  const REMOTO = [
    [/\beval\s*\(/, 'Usa eval()'], [/\bnew\s+Function\s*\(/, 'Usa new Function()'], [/\bimportScripts\s*\(/, 'Usa importScripts()'],
    [/\bimport\s*\(\s*(?!['"`]\.{1,2}\/)/, 'Usa un import() dinamico che non è un file del plugin'],
    [/\bimport\s*(?:[\w*{}\s,]+\s+from\s*)?['"`](?:https?:)?\/\//, 'Importa codice da internet'],
    [/createElement\s*\(\s*['"`]script['"`]\s*\)/, 'Crea elementi <script>'], [/\.src\s*=\s*['"`](?:https?:)?\/\//, 'Imposta una sorgente da internet'],
    [/<script[^>]+src\s*=/i, 'Scrive un <script src>']];
  const OCCHI = [
    [/\bfetch\s*\(/, 'Chiama fetch()'], [/\bXMLHttpRequest\b/, 'Usa XMLHttpRequest'], [/\bWebSocket\b/, 'Usa WebSocket'], [/\bsendBeacon\b/, 'Usa sendBeacon'],
    [/\bdocument\s*\.\s*cookie\b/, 'Legge i cookie'], [/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/, 'Usa direttamente la memoria del browser'],
    [/https?:\/\/[^\s'"`)]+/, 'Ha un indirizzo web nel codice'], [/\bwindow\s*\.\s*open\b|\blocation\s*(?:\.\s*href)?\s*=/, 'Apre o cambia pagina'],
    [/\bnavigator\s*\.\s*(?:clipboard|geolocation|mediaDevices)\b/, 'Usa appunti, posizione, fotocamera o microfono'],
    [/\batob\s*\(|\\x[0-9a-f]{2}.*\\x[0-9a-f]{2}.*\\x[0-9a-f]{2}|String\s*\.\s*fromCharCode\s*\([^)]{40,}\)/i, 'Ha testo nascosto o codificato']];
  const dimensione = b => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  const errore = m => { $('errore').hidden = !m; $('errore').textContent = m ? t(m) : ''; };

  // ---------- lettura del .zip ----------
  async function gonfia(dati) {
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter(); w.write(dati).catch(() => {}); w.close().catch(() => {});
    const parti = []; let n = 0; const r = ds.readable.getReader();
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > LIM.file) { r.cancel(); throw new Error('grande'); } parti.push(value); }
    const out = new Uint8Array(n); let o = 0; for (const p of parti) { out.set(p, o); o += p.length; } return out;
  }
  async function leggiZip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf);
    let fine = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fine = i; break; }
    if (fine < 0) throw new Error('zip');
    const n = v.getUint16(fine + 10, true); let p = v.getUint32(fine + 16, true);
    if (n > LIM.voci) throw new Error('voci');
    const voci = []; let totale = 0;
    for (let i = 0; i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
      const metodo = v.getUint16(p + 10, true), csz = v.getUint32(p + 20, true), usz = v.getUint32(p + 24, true), ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const nome = new TextDecoder().decode(u.subarray(p + 46, p + 46 + ln));
      p += 46 + ln + le + lc;
      if (nome.endsWith('/')) continue;
      if (nome.includes('\\') || nome.startsWith('/') || nome.split('/').includes('..')) throw new Error('percorso');
      totale += usz; if (totale > LIM.totale || usz > LIM.file) throw new Error('grande');
      const lnl = v.getUint16(off + 26, true), lel = v.getUint16(off + 28, true), ini = off + 30 + lnl + lel;
      const crudo = u.subarray(ini, ini + csz);
      voci.push({ nome, dati: metodo === 0 ? crudo.slice() : metodo === 8 ? await gonfia(crudo) : (() => { throw new Error('metodo'); })() });
    }
    return voci;
  }
  // un .zip di un plugin ha di solito una cartella sola in cima: la tolgo, come fa l'app
  function senzaRadice(voci) {
    const prime = new Set(voci.map(x => x.nome.split('/')[0]));
    if (prime.size === 1 && voci.every(x => x.nome.includes('/'))) return voci.map(x => ({ nome: x.nome.slice(x.nome.indexOf('/') + 1), dati: x.dati }));
    return voci;
  }
  async function impronta(voci) {
    const ord = [...voci].sort((a, b) => a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0), enc = new TextEncoder(), parti = [];
    for (const f of ord) parti.push(enc.encode(f.nome + '\0'), f.dati, enc.encode('\0'));
    const tot = parti.reduce((s, p) => s + p.length, 0), all = new Uint8Array(tot); let o = 0; for (const p of parti) { all.set(p, o); o += p.length; }
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', all))].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // ---------- analisi ----------
  const cercaRighe = (testo, re) => { const out = []; testo.split('\n').forEach((r, i) => { if (re.test(r)) out.push(i + 1); }); return out; };
  let stato = null;
  async function analizza(originali, nota) {
    const voci = senzaRadice(originali);
    const dec = new TextDecoder('utf-8', { fatal: false });
    const files = voci.map(f => ({ nome: f.nome, dati: f.dati, testo: TESTO.test(f.nome) ? dec.decode(f.dati) : null })).sort((a, b) => a.nome < b.nome ? -1 : 1);
    const man = files.find(f => f.nome === 'plugin.json');
    if (!man) throw new Error('manifest');
    let m; try { m = JSON.parse(man.testo); } catch { throw new Error('manifest'); }
    const rilievi = [];   // { livello: 'rosso'|'giallo'|'verde', testo, dove: [{file, righe}] }
    const codiceJs = files.filter(f => f.testo != null && /\.m?js$/i.test(f.nome));
    for (const [re, why] of REMOTO) { const dove = codiceJs.map(f => ({ file: f.nome, righe: cercaRighe(f.testo, re) })).filter(x => x.righe.length); if (dove.length) rilievi.push({ livello: 'rosso', testo: t(why) + '. ' + t('Il catalogo lo rifiuta: il plugin deve portare tutto il suo codice.'), dove }); }
    const accesso = m.access === 'full' ? 'full' : m.access === 'none' ? 'none' : 'sandbox';
    const dichiarati = new Set(Array.isArray(m.permissions) ? m.permissions : []);
    const usati = new Set();
    for (const f of codiceJs) for (const [re, p] of USI) if (re.test(f.testo)) usati.add(p);
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(String(m.author || ''))) rilievi.push({ livello: 'rosso', testo: t('«author» deve essere il nome utente GitHub di chi risponde del plugin, e nient\'altro.'), dove: [] });
    if (accesso !== 'full') {
      for (const p of usati) if (!dichiarati.has(p)) rilievi.push({ livello: 'rosso', testo: t('Il codice usa «{p}» ma il manifest non lo dichiara.', { p }), dove: [] });
      for (const p of dichiarati) if (!usati.has(p) && PERMESSI[p]) rilievi.push({ livello: 'giallo', testo: t('Il manifest dichiara «{p}» ma il codice non sembra usarlo.', { p }), dove: [] });
    } else rilievi.push({ livello: 'giallo', testo: t('Accesso completo: il plugin ha gli stessi poteri di LIBRE VTT.') + (m.fullAccessReason ? ' ' + t('Motivo dichiarato:') + ' ' + m.fullAccessReason : ''), dove: [] });
    for (const [re, why] of OCCHI) { const dove = codiceJs.map(f => ({ file: f.nome, righe: cercaRighe(f.testo, re) })).filter(x => x.righe.length); if (dove.length) rilievi.push({ livello: 'giallo', testo: t(why) + (accesso !== 'full' ? ' ' + t('(in sandbox non funziona)') : ''), dove }); }
    for (const f of files) {
      if (f.testo == null && !/\.(png|webp|jpe?g|woff2|mp3|ogg)$/i.test(f.nome)) rilievi.push({ livello: 'rosso', testo: t('Tipo di file non ammesso nel catalogo: {f}', { f: f.nome }), dove: [] });
      if (/\.svg$/i.test(f.nome) && f.testo && /<script|\son\w+\s*=/i.test(f.testo)) rilievi.push({ livello: 'rosso', testo: t('Un SVG contiene script: {f}', { f: f.nome }), dove: [{ file: f.nome, righe: cercaRighe(f.testo, /<script|\son\w+\s*=/i) }] });
      if (f.nome.split('/').some(p => p.startsWith('.'))) rilievi.push({ livello: 'rosso', testo: t('File nascosto: {f}', { f: f.nome }), dove: [] });
    }
    const tot = files.reduce((s, f) => s + f.dati.length, 0);
    if (files.length > 60) rilievi.push({ livello: 'rosso', testo: t('{n} file: il massimo del catalogo è 60.', { n: files.length }), dove: [] });
    if (tot > 2 * 1048576) rilievi.push({ livello: 'rosso', testo: t('Il plugin pesa {s}: il massimo del catalogo è 2 MB.', { s: dimensione(tot) }), dove: [] });
    if (!files.some(f => /^LICENSE/i.test(f.nome))) rilievi.push({ livello: 'giallo', testo: t('Manca il file LICENSE.'), dove: [] });
    if (!rilievi.some(r => r.livello === 'rosso')) rilievi.unshift({ livello: 'verde', testo: t('Nessun problema bloccante trovato in questa analisi.'), dove: [] });
    stato = { voci: originali, m, files, hash: await impronta(files), tot, accesso, nota, rilievi };
    mostra();
  }

  // ---------- schermo ----------
  const testoDi = v => typeof v === 'string' ? v : (v && (v[window.PLG.lingua] || v.en || v.it || Object.values(v)[0])) || '';
  function mostra() {
    if (!stato) return;
    const { m, files, hash, tot, accesso, nota, rilievi } = stato;
    $('risultato').hidden = false;
    const r = $('riepilogo'); r.textContent = '';
    const testa = el('div', 'plugin-testa'); testa.append(el('h3', '', testoDi(m.name) || m.id || '?'), el('span', 'etichetta ' + (accesso === 'full' ? 'rossa' : 'verde'), accesso === 'full' ? t('Accesso completo') : accesso === 'none' ? t('Tema o dati') : t('Sandbox')));
    r.append(testa, el('p', 'descr', testoDi(m.description)), el('p', 'dati', [m.id, m.author, m.version && 'v' + m.version, m.license, files.length + ' ' + t('file'), dimensione(tot)].filter(Boolean).join(' · ')));
    if (Array.isArray(m.permissions) && m.permissions.length) r.append(el('p', 'piccolo', t('Permessi:') + ' ' + m.permissions.map(x => t(PERMESSI[x] || x)).join(', ')));
    const resp = el('p', 'dati'); resp.append(document.createTextNode(t('Chi risponde del plugin:') + ' '));
    if (/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(String(m.author || ''))) { const a = el('a', '', '@' + m.author); a.href = 'https://github.com/' + encodeURIComponent(m.author); a.rel = 'noopener'; resp.append(a); }
    else resp.append(el('span', 'rosso', String(m.author || '?')));
    if (typeof m.source === 'string' && /^https:\/\//.test(m.source)) { const g = el('a', '', t('Codice sorgente su GitHub')); g.href = m.source; g.rel = 'noopener'; resp.append(document.createTextNode(' · '), g); }
    r.append(resp);
    r.append(el('p', 'dati hash', t('Impronta SHA-256:') + ' ' + hash));
    if (nota) r.append(el('p', 'piccolo ' + nota.classe, t(nota.testo)));
    const ul = $('rilievi'); ul.textContent = '';
    for (const x of rilievi) {
      const li = el('li', 'rilievo ' + x.livello);
      li.append(el('span', 'pallino', x.livello === 'verde' ? '✓' : x.livello === 'rosso' ? '✕' : '!'), el('span', 'testo', x.testo));
      for (const d of x.dove) { const b = el('button', 'vai', d.file + ':' + d.righe.slice(0, 6).join(',') + (d.righe.length > 6 ? '…' : '')); b.type = 'button'; b.addEventListener('click', () => apri(d.file, d.righe[0], x.livello)); li.append(b); }
      ul.append(li);
    }
    const alb = $('albero'); alb.textContent = '';
    for (const f of files) {
      const li = el('li', 'voce', ''); li.setAttribute('role', 'option'); li.tabIndex = 0; li.dataset.nome = f.nome;
      li.append(el('span', '', f.nome), el('span', 'peso', dimensione(f.dati.length)));
      li.addEventListener('click', () => apri(f.nome)); li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apri(f.nome); } });
      alb.append(li);
    }
    const prima = files.find(f => /^(client|main|index)\.m?js$/.test(f.nome)) || files.find(f => f.nome === 'plugin.json') || files[0];
    if (new URLSearchParams(location.search).get('id')) apriTutti(); else apri(prima.nome);
  }
  function apri(nome, riga, livello) {
    const f = stato.files.find(x => x.nome === nome); if (!f) return;
    for (const li of $('albero').children) li.classList.toggle('attivo', li.dataset.nome === nome);
    $('nomeFile').textContent = nome; $('infoFile').textContent = ' · ' + dimensione(f.dati.length);
    const pre = $('codice'); pre.textContent = ''; pre.scrollLeft = 0;
    if (f.testo == null) { pre.append(el('span', 'binario', t('File non di testo: non si può leggere qui.'))); $('copia').hidden = true; return; }
    $('copia').hidden = false;
    // le righe da guardare dei rilievi, per questo file
    const segnate = new Map();
    for (const x of stato.rilievi) for (const d of x.dove) if (d.file === nome) for (const n of d.righe) if (segnate.get(n) !== 'rosso') segnate.set(n, x.livello);
    const righe = f.testo.split('\n'), frag = document.createDocumentFragment();
    righe.forEach((tx, i) => { const r = el('span', 'riga' + (segnate.has(i + 1) ? ' ' + segnate.get(i + 1) : '')); r.id = 'r' + (i + 1); r.dataset.n = i + 1; r.append(document.createTextNode(tx + '\n')); frag.append(r); });
    pre.append(frag);
    if (riga) { const r = $('r' + riga); if (r) r.scrollIntoView({ block: 'center' }); }
  }
  function apriTutti() {
    for (const li of $('albero').children) li.classList.remove('attivo');
    $('nomeFile').textContent = t('Tutti i file'); $('infoFile').textContent = ' · ' + stato.files.length + ' ' + t('file'); $('copia').hidden = true;
    const pre = $('codice'); pre.textContent = '';
    for (const f of stato.files) {
      const tit = el('span', 'riga-titolo', '── ' + f.nome + ' (' + dimensione(f.dati.length) + ') ──\n'); pre.append(tit);
      if (f.testo == null) { pre.append(el('span', 'binario', t('File non di testo: non si può leggere qui.') + '\n\n')); continue; }
      const segnate = new Map(); for (const x of stato.rilievi) for (const d of x.dove) if (d.file === f.nome) for (const n of d.righe) if (segnate.get(n) !== 'rosso') segnate.set(n, x.livello);
      f.testo.split('\n').forEach((tx, i) => { const r = el('span', 'riga' + (segnate.has(i + 1) ? ' ' + segnate.get(i + 1) : '')); r.dataset.n = i + 1; r.append(document.createTextNode(tx + '\n')); pre.append(r); });
      pre.append(document.createTextNode('\n'));
    }
    pre.scrollTop = 0; pre.scrollLeft = 0;
  }
  $('tutti').addEventListener('click', apriTutti);
  $('copia').addEventListener('click', () => { const f = stato && stato.files.find(x => x.nome === $('nomeFile').textContent); if (f && f.testo != null && navigator.clipboard) navigator.clipboard.writeText(f.testo).catch(() => {}); });

  // ---------- entrate ----------
  async function daFile(file) {
    errore('');
    try { if (file.size > 4 * 1048576) throw new Error('grande'); await analizza(await leggiZip(await file.arrayBuffer()), null); }
    catch (e) { stato = null; $('risultato').hidden = true; errore(MSG[e.message] || MSG.zip); }
  }
  const MSG = { zip: 'Non riesco a leggere questo file: è un .zip di un plugin?', manifest: 'Nel .zip non trovo un plugin.json valido.', grande: 'Il file è troppo grande per essere analizzato qui.', voci: 'Troppi file nel .zip.', percorso: 'Il .zip contiene percorsi non validi.', metodo: 'Il .zip usa una compressione che non so leggere.' };
  const zona = $('rilascia'), campo = $('file');
  zona.addEventListener('click', () => campo.click());
  zona.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); campo.click(); } });
  campo.addEventListener('change', () => { if (campo.files[0]) daFile(campo.files[0]); campo.value = ''; });
  for (const ev of ['dragenter', 'dragover']) zona.addEventListener(ev, e => { e.preventDefault(); zona.classList.add('sopra'); });
  for (const ev of ['dragleave', 'drop']) zona.addEventListener(ev, e => { e.preventDefault(); zona.classList.remove('sopra'); });
  zona.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) daFile(f); });

  // i plugin del catalogo (lo stesso catalogo.json della pagina Plugin): si scarica il loro .zip e si analizza uguale
  let catalogo = [], BASE = '';
  async function carica() {
    const prove = [];
    try { const j = await fetch('../../plugin-base.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null); if (j && /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/i.test(String(j.url || ''))) prove.push(j.url.replace(/\/+$/, '') + '/'); } catch {}
    prove.push('../');
    for (const b of prove) { try { const c = await fetch(b + 'catalogo.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject()); catalogo = c.plugins || []; BASE = b; break; } catch {} }
    riempi();
    const id = new URLSearchParams(location.search).get('id');
    if (id && catalogo.some(x => x.id === id)) { $('dalCatalogo').value = id; $('dalCatalogo').dispatchEvent(new Event('change')); }
  }
  function riempi() {
    const s = $('dalCatalogo'), v = s.value;
    while (s.options.length > 1) s.remove(1);
    for (const p of catalogo) { const o = document.createElement('option'); o.value = p.id; o.textContent = (testoDi(p.name) || p.id) + ' · v' + p.version; s.append(o); }
    s.value = v;
  }
  $('dalCatalogo').addEventListener('change', async () => {
    const p = catalogo.find(x => x.id === $('dalCatalogo').value); if (!p) return;
    errore('');
    try {
      const buf = await fetch(BASE + p.zip, { cache: 'no-cache' }).then(r => r.ok ? r.arrayBuffer() : Promise.reject());
      await analizza(await leggiZip(buf), null);
      const uguale = stato.hash === p.hash;
      stato.nota = { classe: uguale ? 'ok' : 'rosso', testo: uguale ? 'L\'impronta è quella fissata dal catalogo: è il codice che l\'amministratore ha accettato.' : 'Attenzione: l\'impronta NON è quella fissata dal catalogo.' };
      mostra();
    } catch { stato = null; $('risultato').hidden = true; errore('Non riesco a leggere il plugin dal catalogo: riprova fra poco.'); }
  });
  window.PLG.su(() => { riempi(); if (stato) { const { voci, nota } = stato; analizza(voci, nota).catch(() => {}); } });
  carica();
})();
