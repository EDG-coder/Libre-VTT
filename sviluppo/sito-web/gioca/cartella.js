// Solo sul sito, per il master che conduce dal browser. La cartella della campagna, vista dal browser:
//   - sul computer (Chrome, Edge: File System Access API): si legge e si scrive direttamente lì, mentre si gioca
//   - in memoria (Safari, Firefox, telefoni, o Brave con l'API spenta): la campagna arriva da un file .zip e si
//     riscarica come .zip quando si vuole tenerla (il browser non può scrivere nelle cartelle)
// Il sito non tiene niente per sé: la campagna è sempre e solo quella cartella (o quel .zip).
//
//   const c = await LibreCartella.scegli()          la finestra del sistema per scegliere una cartella
//   const c = await LibreCartella.daZip(file)       un .zip (anche con una cartella sola dentro)
//   const c = LibreCartella.vuota('Nuova campagna') una campagna nuova, in memoria
//   c.leggi(f) → Uint8Array | null     c.scrivi(f, byte o testo)     c.togli(f)     c.esiste(f)
//   c.elenca(cartella) → [{ name, dir, size, mtime }]                 c.creaDir(d)   c.togliDir(d) (solo se vuota)
//   c.rinomina(da, a)    c.zip() → Blob    c.tipo: 'disco' | 'memoria'    c.nome
// I percorsi sono relativi alla cartella della campagna, con «/» (per esempio «data/world.json»).
(function () {
  'use strict';
  const codifica = new TextEncoder();
  const aByte = x => typeof x === 'string' ? codifica.encode(x) : x instanceof Uint8Array ? x : new Uint8Array(x);

  /** Un percorso pulito: niente «..», niente cartelle o file nascosti, niente barre all'inizio. */
  function pezzi(f) {
    const p = String(f || '').replace(/\\/g, '/').split('/').filter(Boolean);
    if (p.some(x => x === '..' || x === '.' || x.startsWith('.') && x !== '.DS_Store')) throw new Error('percorso non valido: ' + f);
    return p;
  }

  // ======================= sul computer (File System Access API) =======================
  function daHandle(radice) {
    const cartelle = new Map();                 // percorso → handle della cartella (si cercano una volta)
    async function dir(p, crea) {
      const k = p.join('/');
      if (cartelle.has(k)) return cartelle.get(k);
      let h = radice;
      for (const x of p) h = await h.getDirectoryHandle(x, { create: !!crea });
      cartelle.set(k, h);
      return h;
    }
    const dimentica = k => { for (const x of [...cartelle.keys()]) if (x === k || x.startsWith(k + '/')) cartelle.delete(x); };
    async function fileH(f, crea) { const p = pezzi(f); return (await dir(p.slice(0, -1), crea)).getFileHandle(p[p.length - 1], { create: !!crea }); }
    // una scrittura alla volta per file (due scritture insieme sullo stesso file si pestano i piedi)
    const code = new Map();
    const inFila = (f, fn) => { const prima = code.get(f) || Promise.resolve(); const p = prima.catch(() => {}).then(fn); code.set(f, p); p.finally(() => { if (code.get(f) === p) code.delete(f); }).catch(() => {}); return p; };
    return {
      tipo: 'disco', nome: radice.name, handle: radice,
      async leggi(f) { try { return new Uint8Array(await (await (await fileH(f)).getFile()).arrayBuffer()); } catch { return null; } },
      async file(f) { try { return await (await fileH(f)).getFile(); } catch { return null; } },
      async info(f) { try { const x = await (await fileH(f)).getFile(); return { size: x.size, mtime: x.lastModified }; } catch { return null; } },
      async esiste(f) { try { await fileH(f); return true; } catch { return false; } },
      scrivi(f, dati) {
        return inFila(String(f), async () => {
          const h = await fileH(f, true);
          const w = await h.createWritable();
          try { await w.write(aByte(dati)); await w.close(); } catch (e) { try { await w.abort(); } catch {} throw e; }
        });
      },
      async togli(f) { const p = pezzi(f); try { await (await dir(p.slice(0, -1))).removeEntry(p[p.length - 1]); return true; } catch { return false; } },
      async creaDir(d) { const p = pezzi(d); try { await (await dir(p.slice(0, -1))).getDirectoryHandle(p[p.length - 1]); return false; } catch {} await dir(p, true); return true; },
      async togliDir(d) {
        const p = pezzi(d);
        try { const h = await dir(p); for await (const [n] of h.entries()) if (n !== '.DS_Store') return false; } catch { return false; }
        try { await (await dir(p.slice(0, -1))).removeEntry(p[p.length - 1], { recursive: true }); dimentica(p.join('/')); return true; } catch { return false; }
      },
      async elenca(d) {
        const out = [];
        let h; try { h = await dir(pezzi(d)); } catch { return out; }
        for await (const [n, x] of h.entries()) {
          if (x.kind === 'directory') out.push({ name: n, dir: true });
          else { let st = null; try { st = await x.getFile(); } catch {} out.push({ name: n, dir: false, size: st ? st.size : 0, mtime: st ? st.lastModified : 0 }); }
        }
        return out;
      },
      async rinomina(da, a) {
        const b = await this.leggi(da);
        if (!b) return false;
        await this.scrivi(a, b);
        await this.togli(da);
        return true;
      },
      async zip() { return creaZip(await tuttiIFile(this)); },
      modificata: false
    };
  }

  // ======================= in memoria (da un .zip, o nuova) =======================
  function inMemoria(nome, file, P) {   // P: dove tenere una copia (nel browser), se serve
    const F = new Map(file || []);             // percorso → { b: Uint8Array, t: data }
    const D = new Set();                        // le cartelle vuote fatte a mano
    for (const k of F.keys()) { const p = k.split('/'); for (let i = 1; i < p.length; i++) D.add(p.slice(0, i).join('/')); }
    const c = {
      tipo: P ? 'browser' : 'memoria', nome, id: P && P.id,
      modificata: false,
      async leggi(f) { const x = F.get(pezzi(f).join('/')); return x ? x.b : null; },
      async file(f) { const x = F.get(pezzi(f).join('/')); return x ? new File([x.b], f.split('/').pop(), { lastModified: x.t }) : null; },
      async info(f) { const x = F.get(pezzi(f).join('/')); return x ? { size: x.b.length, mtime: x.t } : null; },
      async esiste(f) { return F.has(pezzi(f).join('/')); },
      async scrivi(f, dati) {
        const p = pezzi(f);
        for (let i = 1; i < p.length; i++) D.add(p.slice(0, i).join('/'));
        const v = { b: aByte(dati).slice(), t: Date.now() };
        F.set(p.join('/'), v);
        if (P) await P.metti(p.join('/'), v);
        c.modificata = true;
      },
      async togli(f) { const k = pezzi(f).join('/'), ok = F.delete(k); if (ok) { c.modificata = true; if (P) await P.togli(k); } return ok; },
      async creaDir(d) { const k = pezzi(d).join('/'); if (D.has(k)) return false; const p = k.split('/'); for (let i = 1; i <= p.length; i++) D.add(p.slice(0, i).join('/')); if (P) await P.metti(k + '/', { b: null, t: Date.now() }); c.modificata = true; return true; },
      async togliDir(d) {
        const k = pezzi(d).join('/');
        if (!D.has(k) || [...F.keys()].some(x => x.startsWith(k + '/') && !x.endsWith('/.DS_Store')) || [...D].some(x => x.startsWith(k + '/'))) return false;
        D.delete(k); for (const x of [...F.keys()]) if (x.startsWith(k + '/')) F.delete(x);
        if (P) await P.togli(k + '/');
        c.modificata = true; return true;
      },
      async elenca(d) {
        const k = pezzi(d).join('/'), pre = k ? k + '/' : '', out = [], visti = new Set();
        for (const x of D) if (x.startsWith(pre) && x.length > pre.length && !x.slice(pre.length).includes('/')) { visti.add(x.slice(pre.length)); out.push({ name: x.slice(pre.length), dir: true }); }
        for (const [x, v] of F) if (x.startsWith(pre) && !x.slice(pre.length).includes('/')) out.push({ name: x.slice(pre.length), dir: false, size: v.b.length, mtime: v.t });
        return out;
      },
      async rinomina(da, a) {
        const x = F.get(pezzi(da).join('/'));
        if (!x) return false;
        F.delete(pezzi(da).join('/')); if (P) await P.togli(pezzi(da).join('/')); await c.scrivi(a, x.b); return true;
      },
      async zip() { return creaZip([...F].map(([k, v]) => [k, v.b, v.t])); }
    };
    return c;
  }


  // ======================= nel browser (IndexedDB) =======================
  // Per chi non può toccare le cartelle (Xbox, telefoni, Safari…): la campagna resta nella memoria del browser del
  // master, sul suo dispositivo. Il sito non la vede: sta dove sta il resto dei dati del sito per quel browser.
  const BD = 'libre-web-campagne';
  const apriBD = () => new Promise((ok, no) => {
    if (!window.indexedDB) return no(new Error('Questo browser non può salvare dati.'));
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('campagne', { keyPath: 'id' }); r.result.createObjectStore('file'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  let _bd = null;
  const bd = () => _bd || (_bd = apriBD().catch(e => { _bd = null; throw e; }));
  const tx = async (negozi, modo, fn) => { const db = await bd(); return new Promise((ok, no) => { const t = db.transaction(negozi, modo); let r; try { r = fn(t); } catch (e) { return no(e); } t.oncomplete = () => ok(r && 'result' in r ? r.result : r); t.onerror = t.onabort = () => no(t.error || new Error('Salvataggio non riuscito')); }); };
  const intervallo = id => IDBKeyRange.bound(id + '/', id + '/￿');
  function persistenza(id, nome) {
    const tocca = () => tx('campagne', 'readwrite', t => t.objectStore('campagne').put({ id, nome, mtime: Date.now() }));
    return {
      id,
      metti: (k, v) => tx(['file', 'campagne'], 'readwrite', t => { t.objectStore('file').put(v, id + '/' + k); t.objectStore('campagne').put({ id, nome, mtime: Date.now() }); }),
      togli: k => tx('file', 'readwrite', t => { t.objectStore('file').delete(id + '/' + k); }),
      tocca
    };
  }
  const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  async function nelBrowser(nome, file) {
    const id = nuovoId(), P = persistenza(id, nome);
    await P.tocca();
    if (file && file.length) await tx(['file', 'campagne'], 'readwrite', t => { for (const [k, v] of file) t.objectStore('file').put(v, id + '/' + k); });
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch {}
    return inMemoria(nome, (file || []).filter(([k, v]) => v.b), P);
  }

  async function tuttiIFile(c, d = '', out = []) {
    for (const x of await c.elenca(d)) {
      if (x.name === '.DS_Store') continue;
      const f = d ? d + '/' + x.name : x.name;
      if (x.dir) await tuttiIFile(c, f, out);
      else { const b = await c.leggi(f); if (b) out.push([f, b, x.mtime || Date.now()]); }
    }
    return out;
  }

  // ======================= zip =======================
  // Si scrive senza comprimere (le immagini e i suoni lo sono già; così è veloce e semplice). Si legge «stored» e
  // «deflate» (quello dei programmi di tutti i giorni e dell'esportazione dell'app), con DecompressionStream.
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function dataDos(t) {
    const d = new Date(t || Date.now());
    return { ora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), giorno: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
  }
  function creaZip(voci) {
    const parti = [], centrale = [];
    let pos = 0;
    for (const [nome, b, t] of voci) {
      const n = codifica.encode(nome), crc = crc32(b), dd = dataDos(t);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dd.ora, true); h.setUint16(12, dd.giorno, true); h.setUint32(14, crc, true); h.setUint32(18, b.length, true); h.setUint32(22, b.length, true);
      h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
      parti.push(h.buffer, n, b);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dd.ora, true); c.setUint16(14, dd.giorno, true); c.setUint32(16, crc, true); c.setUint32(20, b.length, true); c.setUint32(24, b.length, true);
      c.setUint16(28, n.length, true); c.setUint32(42, pos, true);
      centrale.push(c.buffer, n);
      pos += 30 + n.length + b.length;
    }
    const lc = centrale.reduce((s, x) => s + (x.byteLength || x.length), 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, voci.length, true); e.setUint16(10, voci.length, true); e.setUint32(12, lc, true); e.setUint32(16, pos, true);
    return new Blob([...parti, ...centrale, e.buffer], { type: 'application/zip' });
  }
  async function leggiZip(buf) {
    const u = new Uint8Array(buf), v = new DataView(u.buffer, u.byteOffset, u.byteLength);
    let fine = -1;
    for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fine = i; break; }
    if (fine < 0) throw new Error('Non è un file .zip');
    const quante = v.getUint16(fine + 10, true);
    let p = v.getUint32(fine + 16, true);
    const out = [];
    const decod = new TextDecoder();
    let totale = 0;
    for (let k = 0; k < quante; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Il .zip è rovinato');
      const metodo = v.getUint16(p + 10, true), ora = v.getUint16(p + 12, true), giorno = v.getUint16(p + 14, true);
      const comp = v.getUint32(p + 20, true), lung = v.getUint32(p + 24, true);
      const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true);
      const nome = decod.decode(u.subarray(p + 46, p + 46 + ln)).replace(/\\/g, '/');
      p += 46 + ln + le + lc;
      if (nome.endsWith('/')) { out.push([nome.replace(/\/+$/, ''), null]); continue; }
      if (comp === 0xFFFFFFFF || lung === 0xFFFFFFFF) throw new Error('Il .zip è troppo grande (zip64): esportalo in più parti');
      totale += lung;
      if (totale > 2 * 1024 * 1024 * 1024) throw new Error('La campagna è troppo grande per aprirla nel browser');
      const dati = u.subarray(loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true)).subarray(0, comp);
      let b;
      if (metodo === 0) b = dati.slice();
      else if (metodo === 8) b = new Uint8Array(await new Response(new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else throw new Error('Il .zip usa una compressione che il browser non conosce (' + metodo + ')');
      const t = new Date(1980 + (giorno >> 9), ((giorno >> 5) & 15) - 1, giorno & 31, ora >> 11, (ora >> 5) & 63, (ora & 31) * 2).getTime();
      out.push([nome, b, t]);
    }
    return out;
  }

  // ======================= come si apre =======================
  // Le console (Xbox…) hanno il comando, ma il browser rifiuta ogni accesso ai file («Non è possibile accedere ai file
  // locali»): lì si salva nel browser, come dove il comando manca del tutto.
  const disponibile = () => typeof window.showDirectoryPicker === 'function' && !/\b(Xbox|PlayStation|Nintendo)\b/i.test(navigator.userAgent || '');
  window.LibreCartella = {
    disponibile,
    async scegli() {
      const h = await window.showDirectoryPicker({ id: 'libre-vtt-campagna', mode: 'readwrite' });
      if (h.requestPermission && (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('Il browser non ha dato il permesso di scrivere nella cartella.');
      return daHandle(h);
    },
    daHandle,
    async daZip(file) {
      const voci = await leggiZip(await file.arrayBuffer());
      // un .zip con dentro una sola cartella (quella della campagna): si parte da lì
      const nomi = voci.filter(x => x[1]).map(x => x[0]).filter(n => !/(^|\/)(__MACOSX|\.DS_Store)(\/|$)/.test(n));
      const primo = nomi.length && nomi.every(n => n.includes('/')) ? nomi[0].split('/')[0] : '';
      const tolto = primo && nomi.every(n => n.startsWith(primo + '/')) && !/^(data|assets|musica|suoni|compendio|sistema)$/.test(primo) ? primo + '/' : '';
      const file2 = [];
      for (const [n, b, t] of voci) {
        if (!b || /(^|\/)(__MACOSX|\.DS_Store)(\/|$)/.test(n)) continue;
        const r = tolto && n.startsWith(tolto) ? n.slice(tolto.length) : n;
        try { pezzi(r); } catch { continue; }
        if (r) file2.push([r, { b, t: t || Date.now() }]);
      }
      return inMemoria(String(file.name || 'Campagna').replace(/\.zip$/i, ''), file2);
    },
    /** Le campagne tenute in questo browser: [{ id, nome, mtime }], le più recenti prima. */
    async salvate() { try { return (await tx('campagne', 'readonly', t => t.objectStore('campagne').getAll())).sort((a, b) => b.mtime - a.mtime); } catch { return []; } },
    async apriSalvata(id) {
      const rec = await tx('campagne', 'readonly', t => t.objectStore('campagne').get(id));
      if (!rec) throw new Error('Campagna non trovata in questo browser');
      const file = [];
      await tx('file', 'readonly', t => { const q = t.objectStore('file').openCursor(intervallo(id)); q.onsuccess = () => { const c = q.result; if (!c) return; const k = String(c.key).slice(id.length + 1); if (k.endsWith('/')) file.push([k.slice(0, -1), { b: null, t: c.value.t }]); else file.push([k, c.value]); c.continue(); }; });
      const c = inMemoria(rec.nome, file.filter(x => x[1].b), persistenza(id, rec.nome));
      for (const [k, v] of file) if (!v.b) await c.creaDir(k);
      return c;
    },
    async nomiSalvati(id) { try { return (await tx('file', 'readonly', t => t.objectStore('file').getAllKeys(intervallo(id)))).map(k => String(k).slice(id.length + 1)); } catch { return []; } },
    async eliminaSalvata(id) { await tx(['file', 'campagne'], 'readwrite', t => { t.objectStore('file').delete(intervallo(id)); t.objectStore('campagne').delete(id); }); },
    /** Una campagna nuova, che si salva da sola nel browser. */
    nuovaNelBrowser: nome => nelBrowser(nome || 'Nuova campagna', []),
    /** Un .zip aperto e tenuto nel browser. */
    async daZipNelBrowser(file) {
      const c = await this.daZip(file);
      const voci = await tuttiIFile(c);
      return nelBrowser(c.nome, voci.map(([k, b, t]) => [k, { b, t }]));
    },
    nelBrowserDisponibile: () => !!window.indexedDB,
    /** Per «passa il testimone»: un file solo di una campagna tenuta nel browser, e una campagna nuova con tutti i suoi. */
    async leggiSalvato(id, f) { const v = await tx('file', 'readonly', t => t.objectStore('file').get(id + '/' + f)); return v && v.b || null; },
    salvaNelBrowser: (nome, file) => nelBrowser(nome, file),
    vuota(nome) { return inMemoria(nome || 'Nuova campagna', []); },
    creaZip, leggiZip, crc32
  };
})();
