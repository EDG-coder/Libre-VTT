// Solo sul sito, per il master che conduce dal browser. Fa quello che nell'app fa il server del tavolo
// (server/server.js), ma sulla cartella della campagna scelta nel browser (cartella.js): l'elenco e il caricamento
// delle immagini, la musica e i suoni, il salvataggio della mappa e della chat, le miniature delle scene, il sistema
// di gioco, il compendio della campagna. Le stesse richieste (api/…, assets/…, musica/…), le stesse risposte.
//
//   const T = LibreTavoloLocale(cartella, { deposito })
//     deposito(hash) → Promise<{ byte, mime } | null>: il deposito della partita lo tiene il motore (master-web.js)
//   T.gestisce(url) → true se la richiesta è sua        T.rispondi(Request) → Promise<Response>
//
// Le richieste arrivano da fetch (versione-web.js) e dalle immagini e dai suoni della pagina (sw-asset.js le gira qui).
(function () {
  'use strict';
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf'
  };
  const IMG = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp', '.svg', '.mp4', '.webm']);
  const TYPE_EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/avif': '.avif', 'image/bmp': '.bmp', 'image/svg+xml': '.svg', 'video/mp4': '.mp4', 'video/webm': '.webm' };
  const AUDIO = { '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.weba': 'audio/webm' };
  const AUDIO_TYPE_EXT = { 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/ogg': '.ogg', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/wave': '.wav', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac', 'audio/flac': '.flac', 'audio/x-flac': '.flac', 'audio/webm': '.weba' };
  const ASSET_MIME = new Set([...Object.keys(TYPE_EXT), 'application/json', ...new Set(Object.values(AUDIO))]);
  const MAP_FILE = 'foto.webp', MAX_BYTES = 30 * 1024 * 1024, MAX_MUSICA = 40 * 1024 * 1024, MAX_SUONO = 10 * 1024 * 1024;
  const STATE_KEYS = new Set(['board', 'chat', 'sheets', 'chats', 'notes', 'docs', 'mapmaker']);
  const CSP_SVG = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
  const BOOT = Date.now();
  const ID_PACK = /^[\w.-]{1,60}$/;
  const CHIAVE_PREDEFINITE = 'libre-web-predefinite';
  const CHIAVI_COMUNI = ['theme', 'autoBg', 'resToken', 'resBg', 'gridDefault', 'border', 'ping', 'unit', 'sheetClose', 'rulerCenter', 'diag5', 'misuraTrascina', 'fogColor', 'fogVeil',
    'caratLibere', 'spareggioDes', 'follia', 'dadiProvvisori', 'boxLabels', 'sheetStyle', 'pen', 'hiddenLayer', 'chatTabs', 'modelliScheda'];
  const soloComuni = s => Object.fromEntries(CHIAVI_COMUNI.filter(k => s && s[k] !== undefined).map(k => [k, s[k]]));
  const decod = new TextDecoder(), cod = new TextEncoder();
  const NON_NOME = (() => { try { return new RegExp('[^\\p{L}\\p{N}._-]+', 'gu'); } catch { return /[^A-Za-z0-9À-ɏ._-]+/g; } })();
  const basename = s => String(s || '').split(/[\\/]/).pop();
  const estensione = n => { const m = /\.[^./]+$/.exec(n); return m ? m[0].toLowerCase() : ''; };
  const senzaEst = n => n.slice(0, n.length - estensione(n).length);
  const clean = s => basename(s).replace(NON_NOME, '_').replace(/^[._]+/, '').slice(0, 60);
  const isMap = (folder, name) => !folder && name.toLowerCase() === MAP_FILE;
  const okFile = n => n && n === basename(n) && !n.startsWith('.') && IMG.has(estensione(n));
  const okBrano = n => n && n === basename(n) && !n.startsWith('.') && !!AUDIO[estensione(n)];
  const enc = encodeURIComponent;
  const urlOf = (folder, name) => 'assets/' + (folder ? enc(folder) + '/' : '') + enc(name);

  const risposta = (corpo, stato = 200, tipo = 'text/plain; charset=utf-8', extra = {}) =>
    new Response(stato === 204 ? null : corpo, { status: stato, headers: { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(tipo === 'image/svg+xml' ? { 'Content-Security-Policy': CSP_SVG } : {}), ...extra } });
  const json = (stato, o) => risposta(JSON.stringify(o), stato, 'application/json');
  const testo = b => decod.decode(b);
  const leggiJ = async (c, f, d = null) => { const b = await c.leggi(f); if (!b) return d; try { return JSON.parse(testo(b)); } catch { return d; } };
  /** Un file intero o il pezzo chiesto con Range (Safari e iPhone senza non suonano audio e video). */
  function aPezzi(b, tipo, range, extra = {}) {
    const base = { 'Content-Type': tipo, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ...extra };
    const r = /^bytes=(\d*)-(\d*)$/.exec(String(range || '').trim());
    if (r && (r[1] || r[2])) {
      const n = b.length, da = r[1] ? +r[1] : Math.max(0, n - +r[2]), a = r[1] && r[2] ? Math.min(+r[2], n - 1) : n - 1;
      if (da >= n || da > a) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + n } });
      return new Response(b.slice(da, a + 1), { status: 206, headers: { ...base, 'Content-Range': `bytes ${da}-${a}/${n}`, 'Content-Length': String(a - da + 1) } });
    }
    return new Response(b, { status: 200, headers: { ...base, 'Content-Length': String(b.length) } });
  }
  function sembraAudio(d) {
    if (!d || d.length < 12) return false;
    const t = (a, z) => String.fromCharCode(...d.subarray(a, z));
    const t4 = t(0, 4);
    if (t(0, 3) === 'ID3') return true;
    if (d[0] === 0xFF && (d[1] & 0xE0) === 0xE0) return true;
    if (t4 === 'OggS' || t4 === 'fLaC' || t4 === 'RIFF' || t4 === 'FORM' || t4 === 'caff') return true;
    if (t(4, 8) === 'ftyp') return true;
    if (d[0] === 0x1A && d[1] === 0x45 && d[2] === 0xDF && d[3] === 0xA3) return true;
    return false;
  }
  const tipoMini = b => b.length >= 12 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP' ? 'image/webp'
    : b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'image/png' : null;

  window.LibreTavoloLocale = function (C, opz = {}) {
    // l'indice dei sistemi di gioco che vengono col programma (lo scrive costruisci.mjs): i loro file stanno sul sito
    let indiceSistemi = null;
    const sistemiDelSito = async () => indiceSistemi || (indiceSistemi = fetch('sistemi/indice.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({})));
    const dalSito = async p => { try { const r = await ((window.LIBRE_LOCALE && window.LIBRE_LOCALE.fetchSito) || fetch)(p); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch { return null; } };

    // ---------- le immagini (assets/) ----------
    async function cartellaOk(f) {
      if (!f) return true;
      if (f !== clean(f)) return false;
      return (await C.elenca('assets')).some(x => x.dir && x.name === f);
    }
    async function nomeLibero(dir, folder, name) {
      const nomi = new Set((await C.elenca(dir)).map(x => x.name));
      const ext = estensione(name), stem = senzaEst(name);
      for (let i = 0; ; i++) { const n = i ? `${stem}-${i}${ext}` : name; if (!isMap(folder, n) && !nomi.has(n)) return n; }
    }
    async function elencoAssets() {
      const folders = [], items = [];
      const giro = async (d, folder) => {
        for (const x of await C.elenca(d)) {
          if (x.dir && !folder && !x.name.startsWith('.')) { folders.push({ name: x.name, count: 0 }); await giro(d + '/' + x.name, x.name); }
          else if (!x.dir && okFile(x.name) && !isMap(folder, x.name)) {
            const it = { name: x.name, folder, url: urlOf(folder, x.name), t: x.mtime || 0 };
            if (/\.(mp4|webm)$/i.test(x.name)) it.anim = 'video';
            else if (/\.(gif|webp|png)$/i.test(x.name) && window.ANIMAZIONE && x.size < 40 * 1024 * 1024) {
              try { const b = await C.leggi(d + '/' + x.name); if (b && window.ANIMAZIONE.animata(b)) it.anim = 'img'; } catch {}
            }
            items.push(it);
          }
        }
      };
      await giro('assets', '');
      items.sort((a, b) => b.t - a.t);
      for (const f of folders) f.count = items.filter(i => i.folder === f.name).length;
      folders.sort((a, b) => a.name.localeCompare(b.name));
      return { folders, items: items.map(({ t, ...i }) => i) };
    }
    async function caricaAsset(req, q) {
      const folder = q.get('folder') || '';
      if (!await cartellaOk(folder)) return risposta('Cartella non trovata', 404);
      let name = clean(q.get('name')) || 'foto';
      if (!IMG.has(estensione(name))) { const ext = TYPE_EXT[String(req.headers.get('content-type') || '').split(';')[0].trim()]; if (!ext) return risposta('Formato non supportato', 415); name = senzaEst(name) + ext; }
      let dati = new Uint8Array(await req.arrayBuffer());
      if (dati.length > MAX_BYTES) return risposta('File troppo grande (max 30 MB)', 413);
      if (!dati.length) return risposta('File vuoto', 400);
      const dir = 'assets' + (folder ? '/' + folder : '');
      const finale = await nomeLibero(dir, folder, name);
      if (estensione(finale) === '.svg') {
        const p = window.SVG_PULITO ? window.SVG_PULITO.pulisci(testo(dati)) : { errore: 'SVG non disponibile' };
        if (p.errore) return risposta(p.errore, 415);
        dati = cod.encode(p.svg);
      }
      try { await C.scrivi(dir + '/' + finale, dati); return json(201, { name: finale, folder, url: urlOf(folder, finale) }); }
      catch { return risposta('Errore di salvataggio', 500); }
    }
    async function eliminaAsset(q) {
      const folder = q.get('folder') || '', name = q.get('name');
      if (!await cartellaOk(folder) || !okFile(name) || isMap(folder, name)) return risposta('Richiesta non valida', 400);
      return await C.togli('assets/' + (folder ? folder + '/' : '') + name) ? json(200, { ok: true }) : risposta('File non trovato', 404);
    }
    async function spostaAsset(q) {
      const fromF = q.get('from') || '', toF = q.get('to') || '', name = q.get('name');
      if (!await cartellaOk(fromF) || !await cartellaOk(toF) || !okFile(name) || isMap(fromF, name)) return risposta('Richiesta non valida', 400);
      const da = 'assets/' + (fromF ? fromF + '/' : '') + name;
      if (!await C.esiste(da)) return risposta('File non trovato', 404);
      const finale = await nomeLibero('assets' + (toF ? '/' + toF : ''), toF, name);
      await C.rinomina(da, 'assets/' + (toF ? toF + '/' : '') + finale);
      return json(200, { name: finale, folder: toF, url: urlOf(toF, finale) });
    }
    async function creaCartella(q) {
      const name = clean(q.get('name'));
      if (!name) return risposta('Nome non valido', 400);
      if (await C.esiste('assets/' + name) || (await C.elenca('assets')).some(x => x.name === name)) return risposta('Esiste già una cartella con questo nome', 409);
      await C.creaDir('assets/' + name);
      return json(201, { name });
    }
    async function togliCartella(q) {
      const f = q.get('name');
      if (!f || !await cartellaOk(f)) return risposta('Cartella non trovata', 404);
      try { await C.togli('assets/' + f + '/.DS_Store'); } catch {}
      return await C.togliDir('assets/' + f) ? json(200, { ok: true }) : risposta('La cartella non è vuota', 409);
    }

    // ---------- musica e suoni ----------
    async function elencoBrani(dir) {
      const brani = (await C.elenca(dir)).filter(x => !x.dir && okBrano(x.name)).map(x => ({ name: x.name, bytes: x.size || 0 })).sort((a, b) => a.name.localeCompare(b.name));
      return json(200, { brani });
    }
    async function salvaBrano(req, q, dir, massimo) {
      let base = clean(q.get('name')) || 'canzone';
      if (!AUDIO[estensione(base)]) {
        const ext = AUDIO_TYPE_EXT[String(req.headers.get('content-type') || '').toLowerCase().split(';')[0].trim()];
        if (!ext) return risposta('Formato non supportato (mp3, ogg, wav, m4a, aac, flac)', 415);
        base = senzaEst(base) + ext;
      }
      const dati = new Uint8Array(await req.arrayBuffer());
      if (dati.length > massimo) return risposta('File troppo grande (max ' + Math.round(massimo / 1048576) + ' MB)', 413);
      if (!dati.length) return risposta('File vuoto', 400);
      if (!sembraAudio(dati)) return risposta('Il file non è un audio valido', 415);
      const ext = estensione(base), stem = senzaEst(base);
      for (let i = 0; ; i++) {
        const n = i ? `${stem}-${i}${ext}` : base, f = dir + '/' + n;
        const c = await C.leggi(f);
        if (c) { if (c.length === dati.length && c.every((v, k) => v === dati[k])) return json(200, { name: n, bytes: dati.length }); continue; }
        try { await C.scrivi(f, dati); return json(201, { name: n, bytes: dati.length }); } catch { return risposta('Errore di salvataggio', 500); }
      }
    }
    async function eliminaBrano(q, dir) {
      const n = q.get('name');
      if (!okBrano(n)) return risposta('Richiesta non valida', 400);
      return await C.togli(dir + '/' + n) ? json(200, { ok: true }) : risposta('File non trovato', 404);
    }

    // ---------- mappa, chat, schede (data/) ----------
    async function leggiStato(q) {
      const key = q.get('key');
      if (!STATE_KEYS.has(key)) return risposta('Chiave non valida', 400);
      const b = await C.leggi('data/' + key + '.json');
      return b ? risposta(b, 200, 'application/json') : json(200, null);
    }
    async function salvaStato(req, q) {
      const key = q.get('key');
      if (!STATE_KEYS.has(key)) return risposta('Chiave non valida', 400);
      const t = await req.text();
      if (t.length > 5 * 1024 * 1024) return risposta('Dati troppo grandi', 413);
      try { JSON.parse(t); } catch { return risposta('Dati non validi', 400); }
      await C.scrivi('data/' + key + '.json', t);
      return json(200, { ok: true });
    }


    // ---------- i backup della campagna (condiviso/backup-campagna.js, lo stesso dell'app) ----------
    // I backup stanno in backup/ della campagna: nella cartella scelta sul computer, o nel browser (e allora si
    // perdono con i dati del browser: per questo si può scaricare un .zip di un backup).
    const BK = () => window.LibreBackup;
    const ID_BK = /^[\w-]{1,40}$/;
    const scritto = async () => { if (opz.sync) await opz.sync(); };      // quello ancora in attesa di arrivare nella cartella
    if (window.LibreTavoloLocale.automatico) window.LibreTavoloLocale.automatico.ferma();      // una campagna alla volta
    window.LibreTavoloLocale.automatico = window.LibreBackup ? window.LibreBackup.avvia(C, { prima: scritto }) : null;
    async function apiBackup(route, req, q) {
      const B = BK(); if (!B) return risposta('Backup non disponibile', 501);
      const id = q.get('id') || '';
      const conId = () => ID_BK.test(id);
      switch (route) {
        case 'GET /api/backup': return json(200, { ...(await B.stato(C)), cartella: '', puoAprire: false, chiusura: false, zip: true, aggiorna: 'mondo', dove: C.tipo });
        case 'POST /api/backup': { await scritto(); const r = await B.crea(C, { tipo: q.get('tipo') === 'auto' ? 'auto' : 'manuale', nome: q.get('nome') || '', forza: q.get('forza') === '1' }); return json(200, { ...r, ok: r.fatto }); }
        case 'GET /api/backup/usata': return json(200, { usata: await B.usata(C, q.get('nome') || '') });
        case 'PUT /api/backup/impostazioni': { let j; try { j = JSON.parse(await req.text()); } catch { return risposta('JSON non valido', 400); } return json(200, { ok: true, impostazioni: await B.salvaImpostazioni(C, j) }); }
        case 'DELETE /api/backup': return conId() ? json(200, { ok: await B.elimina(C, id) }) : risposta('Richiesta non valida', 400);
        case 'POST /api/backup/blocca': return conId() ? json(200, { ok: await B.blocca(C, id, q.get('si') === '1') }) : risposta('Richiesta non valida', 400);
        case 'POST /api/backup/nome': return conId() ? json(200, { ok: await B.rinomina(C, id, q.get('nome') || '') }) : risposta('Richiesta non valida', 400);
        case 'POST /api/backup/ripristina': {
          if (!conId()) return risposta('Richiesta non valida', 400);
          try { await scritto(); const r = await B.ripristina(C, id); if (opz.ricarica) await opz.ricarica(); return json(200, r); }
          catch (e) { return json(409, { ok: false, errore: (e && e.message) || 'errore sconosciuto' }); }
        }
        case 'GET /api/backup/zip': {
          if (!conId()) return risposta('Richiesta non valida', 400);
          try {
            const { voci } = await B.leggiPerRipristino(C, id);
            const zip = window.LibreCartella.creaZip(voci.map(([f, b]) => [f, b, Date.now()]));
            return new Response(zip, { status: 200, headers: { 'Content-Type': 'application/zip', 'Cache-Control': 'no-store' } });
          } catch (e) { return risposta((e && e.message) || 'errore sconosciuto', 409); }
        }
      }
      return risposta('Richiesta non consentita', 405);
    }

    // ---------- il sistema di gioco ----------
    const leggiMeta = async () => (await leggiJ(C, 'campagna.json', {})) || {};
    async function cartellaSistema() {
      const m = await leggiMeta(), id = m.sistema && m.sistema.id;
      if (id === 'personalizzato' && await C.esiste('sistema/sistema.json')) return { id, mio: true };
      const idx = await sistemiDelSito();
      const nome = /^[\w.-]+$/.test(id || '') && idx[id] ? id : 'dnd5e-2014';
      return { id: nome, mio: false, scelto: !!id };
    }
    const fileSistema = async (s, f) => s.mio ? C.leggi('sistema/' + f) : dalSito('sistemi/' + s.id + '/' + f);
    async function infoSistema() {
      const s = await cartellaSistema();
      let j = {}; try { j = JSON.parse(testo(await fileSistema(s, 'sistema.json'))); } catch {}
      return json(200, { id: s.id, nome: j.nome || s.id, personalizzato: s.mio, scelto: s.scelto !== false });
    }
    async function salvaSistema(req, q) {
      const s = await cartellaSistema();
      if (!s.mio) return risposta('Il sistema della campagna non è personalizzato', 409);
      const nome = String(q.get('file') || '');
      if (!/^(sistema|formule)\.json$|^lingue\/[a-z]{2}\.json$/.test(nome)) return risposta('File non valido', 400);
      let j; try { j = JSON.parse(await req.text()); } catch { return risposta('Non è JSON valido', 400); }
      if (nome === 'sistema.json') { if (j.formato !== 'libre-vtt-sistema') return risposta('Manca «formato»', 400); j.id = 'personalizzato'; }
      if (nome === 'formule.json' && j.formato !== 'libre-vtt-formule') return risposta('Manca «formato»', 400);
      await C.scrivi('sistema/' + nome, JSON.stringify(j, null, 2));
      if (nome === 'sistema.json') { const m = await leggiMeta(); m.sistema = { id: 'personalizzato', nome: String(j.nome || 'Sistema personalizzato').slice(0, 60) }; await C.scrivi('campagna.json', JSON.stringify(m, null, 2)); }
      return json(200, { ok: true });
    }
    async function personalizzaSistema() {
      const s = await cartellaSistema();
      if (s.mio) return json(200, { ok: true });
      const idx = await sistemiDelSito(), file = (idx[s.id] && idx[s.id].file) || [];
      if (!file.length) return risposta('Non trovo i file del sistema sul sito', 500);
      if ((await C.elenca('sistema')).length) {                          // quello di prima resta, con un altro nome
        const via = 'sistema-precedente-' + Date.now().toString(36);
        const sposta = async (d) => { for (const x of await C.elenca(d)) { const f = d + '/' + x.name; if (x.dir) await sposta(f); else await C.rinomina(f, via + f.slice('sistema'.length)); } };
        await sposta('sistema');
      }
      for (const f of file) { const b = await dalSito('sistemi/' + s.id + '/' + f); if (b) await C.scrivi('sistema/' + f, b); }
      const j = JSON.parse(testo(await C.leggi('sistema/sistema.json')));
      j.id = 'personalizzato'; j.nome = j.nome + ' (personalizzato)';
      await C.scrivi('sistema/sistema.json', JSON.stringify(j, null, 2));
      const m = await leggiMeta(); m.sistema = { id: 'personalizzato', nome: j.nome }; await C.scrivi('campagna.json', JSON.stringify(m, null, 2));
      return json(200, { ok: true });
    }
    async function esportaSistema() {
      const s = await cartellaSistema();
      const voci = [];
      if (s.mio) { const giro = async d => { for (const x of await C.elenca(d)) { const f = d + '/' + x.name; if (x.dir) await giro(f); else voci.push([f.slice('sistema/'.length), await C.leggi(f), x.mtime]); } }; await giro('sistema'); }
      else { const idx = await sistemiDelSito(); for (const f of (idx[s.id] && idx[s.id].file) || []) voci.push([f, await dalSito('sistemi/' + s.id + '/' + f), Date.now()]); }
      let nome = 'sistema'; try { nome = JSON.parse(testo(voci.find(v => v[0] === 'sistema.json')[1])).nome || nome; } catch {}
      return new Response(window.LibreCartella.creaZip(voci.filter(v => v[1])), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename*=UTF-8''${enc(nome.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.libresistema')}` } });
    }

    // ---------- il compendio ----------
    // Quelli di base vengono col sistema (sul sito, o nella cartella sistema/ se personalizzato); quelli della campagna
    // stanno in compendio/. I manuali importati restano nel browser (compendio.js), mai nella cartella.
    const MV = () => window.ManualiVoci || { èManuale: () => false };
    async function elencoCompendio() {
      const out = [], visti = new Set();
      const s = await cartellaSistema();
      if (s.mio) {
        for (const x of await C.elenca('sistema/compendio')) {
          if (!x.dir || !ID_PACK.test(x.name) || visti.has(x.name)) continue;
          const j = await leggiJ(C, `sistema/compendio/${x.name}/pacchetto.json`);
          if (!j || j.formato !== 'libre-vtt-pacchetto') continue;
          const tipi = (await C.elenca(`sistema/compendio/${x.name}/voci`)).filter(v => v.name.endsWith('.json')).map(v => v.name.slice(0, -5));
          visti.add(x.name); out.push({ ...j, id: x.name, base: true, url: `sistema/compendio/${x.name}/`, tipi });
        }
      } else {
        const idx = await sistemiDelSito(), file = (idx[s.id] && idx[s.id].file) || [];
        for (const f of file) {
          const m = /^compendio\/([\w.-]+)\/pacchetto\.json$/.exec(f);
          if (!m || visti.has(m[1])) continue;
          let j = null; try { j = JSON.parse(testo(await dalSito(`sistemi/${s.id}/${f}`))); } catch {}
          if (!j || j.formato !== 'libre-vtt-pacchetto') continue;
          const pre = 'compendio/' + m[1] + '/voci/';
          const tipi = file.filter(x => x.startsWith(pre)).map(x => /^([a-z]+)\.json$/.exec(x.slice(pre.length))).filter(Boolean).map(x => x[1]);
          visti.add(m[1]); out.push({ ...j, id: m[1], base: true, url: `sistemi/${s.id}/compendio/${m[1]}/`, tipi });
        }
      }
      for (const x of await C.elenca('compendio')) {
        if (!x.dir || !ID_PACK.test(x.name) || x.name.startsWith('.') || visti.has(x.name)) continue;
        const j = await leggiJ(C, `compendio/${x.name}/pacchetto.json`);
        if (!j || j.formato !== 'libre-vtt-pacchetto') continue;
        const tipi = (await C.elenca(`compendio/${x.name}/voci`)).filter(v => v.name.endsWith('.json')).map(v => v.name.slice(0, -5));
        const p = { ...j, id: x.name, base: false, url: 'compendio/' + x.name + '/', tipi };
        if (MV().èManuale(p)) p.privato = true; else delete p.privato;
        visti.add(x.name); out.push(p);
      }
      return json(200, { pacchetti: out, visibilita: await leggiJ(C, 'compendio/visibilita.json', { pacchetti: {}, voci: {} }) });
    }
    async function idLibero(base) {
      const id = String(base || 'pacchetto').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'pacchetto';
      const ci = new Set((await C.elenca('compendio')).map(x => x.name));
      let x = id, i = 2; while (ci.has(x)) x = id + '-' + i++;
      return x;
    }
    async function salvaPacchetto(req) {
      let m; try { m = JSON.parse(await req.text()); } catch { return risposta('JSON non valido', 400); }
      const p = m.pacchetto || {};
      // i manuali restano nel browser di chi li ha importati (compendio.js): nella cartella della campagna mai
      if (MV().èManuale(p)) return risposta('Le voci di un manuale restano in questo browser, non nella campagna.', 409);
      const unisci = m.unisci && ID_PACK.test(String(m.unisci)) && await C.esiste(`compendio/${m.unisci}/pacchetto.json`) ? String(m.unisci) : null;
      const id = unisci || await idLibero(p.id || p.nome);
      const dir = 'compendio/' + id;
      const vecchio = await leggiJ(C, dir + '/pacchetto.json', {}) || {};
      const pk = { ...vecchio, ...p, formato: 'libre-vtt-pacchetto', versione: 1, id };
      delete pk.base;
      const conta = { ...(vecchio.voci || {}) };
      for (const [tipo, arr] of Object.entries(m.voci || {})) {
        if (!/^[a-z]{2,20}$/.test(tipo) || !Array.isArray(arr)) continue;
        const f = `${dir}/voci/${tipo}.json`;
        const prima = new Map(((await leggiJ(C, f, [])) || []).map(v => [v.id, v]));
        for (const v of arr) { if (!v || !v.nome) continue; v.tipo = tipo; v.id = v.id || tipo + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); if (v._via) prima.delete(v.id); else prima.set(v.id, v); }
        const tutte = [...prima.values()].filter(v => !v._via).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'it'));
        await C.scrivi(f, JSON.stringify(tutte));
        conta[tipo] = tutte.length;
      }
      pk.voci = conta;
      await C.scrivi(dir + '/pacchetto.json', JSON.stringify(pk, null, 2));
      return json(200, { ok: true, id });
    }
    async function copiaDir(da, a, togli) {
      for (const x of await C.elenca(da)) {
        const f = da + '/' + x.name, g = a + '/' + x.name;
        if (x.dir) await copiaDir(f, g, togli);
        else { const b = await C.leggi(f); if (b) await C.scrivi(g, b); if (togli) await C.togli(f); }
      }
      if (togli) await C.togliDir(da);
    }
    async function importaPacchetto(req) {
      const b = new Uint8Array(await req.arrayBuffer());
      if (b.length < 4 || !(b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4)) return risposta('Non è un file .librepack (zip)', 400);
      let voci; try { voci = await window.LibreCartella.leggiZip(b); } catch (e) { return risposta('Non riesco a importarlo: ' + e.message, 400); }
      let pre = '';
      if (!voci.some(v => v[0] === 'pacchetto.json')) { const x = voci.find(v => /^[^/]+\/pacchetto\.json$/.test(v[0])); if (x) pre = x[0].split('/')[0] + '/'; }
      const pj = voci.find(v => v[0] === pre + 'pacchetto.json');
      let j = null; try { j = JSON.parse(testo(pj[1])); } catch {}
      if (!j || j.formato !== 'libre-vtt-pacchetto') return risposta('Manca pacchetto.json: non è un pacchetto di LIBRE VTT', 400);
      if (MV().èManuale(j)) return risposta('Questo pacchetto viene da un manuale: aprilo dal compendio come manuale, resta solo in questo browser.', 409);
      const id = await idLibero(j.id || j.nome);
      for (const [n, dati] of voci) {
        if (!dati || !n.startsWith(pre) || n === pre + 'pacchetto.json') continue;
        const r = n.slice(pre.length);
        if (!r || r.split('/').some(x => !x || x === '..' || x.startsWith('.'))) continue;
        await C.scrivi(`compendio/${id}/${r}`, dati);
      }
      j.id = id; delete j.base;
      await C.scrivi(`compendio/${id}/pacchetto.json`, JSON.stringify(j, null, 2));
      return json(200, { ok: true, id, nome: j.nome });
    }
    async function eliminaPacchetto(q) {
      const id = String(q.get('id') || '');
      if (!ID_PACK.test(id) || !await C.esiste(`compendio/${id}/pacchetto.json`)) return risposta('Pacchetto sconosciuto', 404);
      await copiaDir('compendio/' + id, 'compendio/.eliminati/' + id + '-' + Date.now().toString(36), true);     // si può recuperare a mano
      return json(200, { ok: true });
    }
    async function esportaPacchetto(q) {
      const id = String(q.get('id') || '');
      if (!ID_PACK.test(id)) return risposta('no', 400);
      const voci = [];
      let j = null;
      if (await C.esiste(`compendio/${id}/pacchetto.json`)) {
        const giro = async d => { for (const x of await C.elenca(d)) { const f = d + '/' + x.name; if (x.dir) await giro(f); else voci.push([f.slice(`compendio/${id}/`.length), await C.leggi(f), x.mtime]); } };
        await giro('compendio/' + id);
        j = await leggiJ(C, `compendio/${id}/pacchetto.json`, {});
        if (MV().èManuale({ ...j, id })) return risposta('Le voci importate da un manuale restano solo su questo dispositivo: non si esportano.', 403);
      } else {
        const s = await cartellaSistema(), idx = await sistemiDelSito();
        for (const f of ((idx[s.id] && idx[s.id].file) || []).filter(f => f.startsWith(`compendio/${id}/`))) voci.push([f.slice(`compendio/${id}/`.length), await dalSito(`sistemi/${s.id}/${f}`), Date.now()]);
        try { j = JSON.parse(testo(voci.find(v => v[0] === 'pacchetto.json')[1])); } catch { return risposta('Pacchetto sconosciuto', 404); }
      }
      return new Response(window.LibreCartella.creaZip(voci.filter(v => v[1])), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename*=UTF-8''${enc(String((j && j.nome) || id).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.librepack')}` } });
    }
    async function salvaVisibilita(req) {
      let j; try { j = JSON.parse(await req.text()); } catch { return risposta('JSON non valido', 400); }
      await C.scrivi('compendio/visibilita.json', JSON.stringify({ pacchetti: j.pacchetti || {}, voci: j.voci || {}, giocatoriImportano: !!j.giocatoriImportano }, null, 1));
      return json(200, { ok: true });
    }
    async function salvaTraduzioni(req) {
      let j; try { j = JSON.parse(await req.text()); } catch { return risposta('JSON non valido', 400); }
      const voci = j && typeof j === 'object' ? (j.voci && typeof j.voci === 'object' ? j.voci : j) : null;
      if (!voci || Array.isArray(voci)) return risposta('Il file deve essere { "id della voce": { "nome": …, "testo": … } }', 400);
      const out = {};
      for (const [id, t] of Object.entries(voci)) {
        if (!t || typeof t !== 'object' || id.length > 200) continue;
        const r = {};
        if (typeof t.nome === 'string' && t.nome.trim()) r.nome = t.nome.trim().slice(0, 200);
        if (typeof t.testo === 'string' && t.testo.trim()) r.testo = t.testo.slice(0, 200000);
        if (Object.keys(r).length) out[id] = r;
      }
      await C.scrivi('compendio/traduzioni-it.json', JSON.stringify({ formato: 'libre-vtt-traduzioni', lingua: 'it', voci: out }, null, 1));
      return json(200, { ok: true, voci: Object.keys(out).length });
    }
    const OPEN5E_OK = new Set(['documents/', 'creatures/', 'spells/', 'items/', 'magicitems/', 'weapons/', 'armor/', 'feats/', 'species/', 'backgrounds/', 'conditions/', 'classes/', 'rules/']);
    async function open5e(q) {
      const percorso = String(q.get('percorso') || '');
      if (!OPEN5E_OK.has(percorso)) return risposta('Elenco non permesso', 400);
      const u = new URL('https://api.open5e.com/v2/' + percorso);
      for (const [k, v] of q) if (k !== 'percorso' && /^[\w_]{1,40}$/.test(k)) u.searchParams.set(k, String(v).slice(0, 200));
      u.searchParams.set('format', 'json');
      try { const r = await fetch(u, { credentials: 'omit' }); if (!r.ok) return risposta('Open5e ha risposto ' + r.status, 502); return risposta(await r.arrayBuffer(), 200, 'application/json'); }
      catch (e) { return risposta('Open5e non risponde dal browser (' + e.message + ').', 502); }
    }

    // ---------- le predefinite (per le campagne nuove): nel browser; quelle della campagna in data/ ----------
    async function leggiPredefinite(q) {
      if (q.get('campagna')) { const j = await leggiJ(C, 'data/predefinite.json'); return json(200, { settings: (j && j.settings) || null, quando: (j && j.quando) || null, disponibile: true }); }
      let j = null; try { j = JSON.parse(localStorage.getItem(CHIAVE_PREDEFINITE) || 'null'); } catch {}
      return json(200, { settings: (j && j.settings) || null, quando: (j && j.quando) || null, disponibile: true });
    }
    async function salvaPredefinite(req) {
      let j; try { j = JSON.parse(await req.text()); } catch { return risposta('JSON non valido', 400); }
      try { localStorage.setItem(CHIAVE_PREDEFINITE, JSON.stringify({ quando: Date.now(), settings: soloComuni(j.settings || {}) })); } catch { return risposta('Il browser non ha posto', 507); }
      return json(200, { ok: true });
    }

    // ---------- le miniature delle scene ----------
    const miniFile = q => { const id = String(q.get('id') || ''); return /^[\w-]{1,80}$/.test(id) ? 'data/miniature/' + id + '.webp' : null; };
    async function leggiMini(q) {
      const f = miniFile(q); if (!f) return risposta('Scena non valida', 400);
      const b = await C.leggi(f);
      return b ? new Response(b, { headers: { 'Content-Type': tipoMini(b) || 'image/webp', 'Cache-Control': 'no-cache' } }) : new Response(null, { status: 204 });
    }
    async function salvaMini(req, q) {
      const f = miniFile(q); if (!f) return risposta('Scena non valida', 400);
      const b = new Uint8Array(await req.arrayBuffer());
      if (b.length > 400 * 1024) return risposta('Troppo grande', 413);
      if (!tipoMini(b)) return risposta('Non è un\'immagine webp o png', 400);
      await C.scrivi(f, b);
      return json(200, { ok: true });
    }

    // ---------- i file ----------
    async function file(rel, req) {
      const range = req.headers.get('range');
      // il deposito della partita (data/assets): le immagini e i suoni caricati in rete
      const dep = /^asset\/([a-f0-9]{64})$/.exec(rel);
      if (dep) {
        let b = null, mime = '';
        if (opz.deposito) { const x = await opz.deposito(dep[1]); if (x) { b = x.byte; mime = x.mime; } }
        else {
          const idx = await leggiJ(C, 'data/assets.json', {}) || {}, info = idx[dep[1]];
          if (info) { b = await C.leggi('data/assets/' + dep[1] + (info.ext || '')); mime = info.mime; }
        }
        if (!b) return risposta('Non trovato', 404);
        const tipo = ASSET_MIME.has(String(mime || '').toLowerCase()) ? String(mime).toLowerCase() : 'application/octet-stream';
        return aPezzi(b, tipo, range, { 'Content-Security-Policy': CSP_SVG, 'Cache-Control': 'public, max-age=31536000, immutable' });
      }
      const m = /^(musica|suoni)\/(.+)$/.exec(rel);
      if (m) {
        if (!okBrano(m[2])) return risposta('Non trovato', 404);
        const b = await C.leggi(m[1] + '/' + m[2]);
        return b ? aPezzi(b, AUDIO[estensione(m[2])], range) : risposta('Non trovato', 404);
      }
      if (/^compendio\//.test(rel)) {
        const tipo = MIME[estensione(rel)];
        if (!tipo || rel.includes('/.')) return risposta('Non trovato', 404);
        const b = await C.leggi(rel);
        return b ? risposta(b, 200, tipo) : risposta('Non trovato', 404);
      }
      if (/^sistema\//.test(rel)) {
        const tipo = MIME[estensione(rel)];
        if (!tipo || rel.includes('/.')) return risposta('Non trovato', 404);
        const s = await cartellaSistema();
        const b = await fileSistema(s, rel.slice('sistema/'.length));
        return b ? risposta(b, 200, tipo) : risposta('Non trovato', 404);
      }
      if (/^assets\//.test(rel)) {
        const ext = estensione(rel), tipo = MIME[ext];
        if (!IMG.has(ext) || !tipo) return risposta('Non trovato', 404);   // dalla campagna escono solo immagini
        let b = await C.leggi(rel);
        // gli sfondi che vengono col programma (quello di benvenuto): se la campagna non li ha, quelli del sito
        if (!b && /^assets\/Sfondi\/[\w.-]+$/.test(rel)) b = await dalSito(rel.split('/').map(enc).join('/') + '?dal-sito=1');
        if (!b) return risposta('Non trovato', 404);
        return /^video\//.test(tipo) ? aPezzi(b, tipo, range, { 'Content-Security-Policy': CSP_SVG }) : risposta(b, 200, tipo, { 'Cache-Control': 'no-cache' });
      }
      return null;
    }

    const SUE = /^(api\/|asset\/[a-f0-9]{64}$|assets\/|musica\/|suoni\/|compendio\/|sistema\/)/;
    const base = () => new URL('./', location.href);
    /** La parte dopo /gioca/ di un indirizzo di questo sito, o null. */
    function relativo(url) {
      try {
        const u = new URL(url, location.href), b = base();
        if (u.origin !== b.origin || !u.pathname.startsWith(b.pathname)) return null;
        return decodeURIComponent(u.pathname.slice(b.pathname.length));
      } catch { return null; }
    }
    return {
      gestisce: url => { const r = relativo(url); return r != null && SUE.test(r); },
      async rispondi(req) {
        const rel = relativo(req.url), q = new URL(req.url, location.href).searchParams, metodo = req.method.toUpperCase();
        try {
          if (rel.startsWith('api/')) {
            const route = metodo + ' /' + rel;
            if (rel === 'api/backup' || rel.startsWith('api/backup/')) return apiBackup(route, req, q);
            switch (route) {
              case 'GET /api/assets': return json(200, await elencoAssets());
              case 'POST /api/assets': return caricaAsset(req, q);
              case 'DELETE /api/assets': return eliminaAsset(q);
              case 'POST /api/move': return spostaAsset(q);
              case 'GET /api/musica': return elencoBrani('musica');
              case 'POST /api/musica': return salvaBrano(req, q, 'musica', MAX_MUSICA);
              case 'DELETE /api/musica': return eliminaBrano(q, 'musica');
              case 'GET /api/suoni': return elencoBrani('suoni');
              case 'POST /api/suoni': return salvaBrano(req, q, 'suoni', MAX_SUONO);
              case 'DELETE /api/suoni': return eliminaBrano(q, 'suoni');
              case 'POST /api/folders': return creaCartella(q);
              case 'DELETE /api/folders': return togliCartella(q);
              case 'GET /api/boot': return json(200, { boot: BOOT });
              case 'GET /api/state': return leggiStato(q);
              case 'PUT /api/state': return salvaStato(req, q);
              case 'GET /api/miniatura': return leggiMini(q);
              case 'PUT /api/miniatura': return salvaMini(req, q);
              case 'DELETE /api/miniatura': { const f = miniFile(q); if (!f) return risposta('Scena non valida', 400); await C.togli(f); return json(200, { ok: true }); }
              case 'GET /api/sistema': return infoSistema();
              case 'PUT /api/sistema': return salvaSistema(req, q);
              case 'POST /api/sistema/personalizza': return personalizzaSistema();
              case 'GET /api/sistema/esporta': return esportaSistema();
              case 'GET /api/plugins': return json(200, { plugins: [], disponibili: false, ricevutiPieni: false });
              case 'POST /api/plugins/ricevuti': return risposta('Qui i plugin con accesso completo del master non si possono usare.', 403);
              case 'GET /api/compendio': return elencoCompendio();
              case 'GET /api/open5e': return open5e(q);
              case 'POST /api/compendio/importa': return importaPacchetto(req);
              case 'POST /api/compendio/pacchetto': return salvaPacchetto(req);
              case 'DELETE /api/compendio': return eliminaPacchetto(q);
              case 'GET /api/compendio/esporta': return esportaPacchetto(q);
              case 'PUT /api/compendio/visibilita': return salvaVisibilita(req);
              case 'PUT /api/compendio/traduzioni': return salvaTraduzioni(req);
              case 'GET /api/predefinite': return leggiPredefinite(q);
              case 'PUT /api/predefinite': return salvaPredefinite(req);
              case 'DELETE /api/predefinite': try { localStorage.removeItem(CHIAVE_PREDEFINITE); } catch {} return json(200, { ok: true });
              case 'GET /api/campagne-vicine': return json(200, { campagne: [], disponibile: false });
              case 'POST /api/applica-impostazioni': return risposta('Dal sito si apre una campagna alla volta: le altre non le vedo.', 409);
            }
            return risposta('Richiesta non consentita', 405);
          }
          if (metodo !== 'GET' && metodo !== 'HEAD') return risposta('Metodo non consentito', 405);
          return (await file(rel, req)) || risposta('Non trovato', 404);
        } catch (e) {
          console.error('tavolo locale', rel, e);
          return risposta('Errore: ' + (e && e.message || e), 500);
        }
      }
    };
  };
})();
