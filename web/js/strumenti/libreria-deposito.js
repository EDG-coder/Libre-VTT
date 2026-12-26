// ---------- Libreria dei pacchetti extra: dove stanno i file ----------
// Nel programma li scarica e li tiene il computer (server/libreria.js). Nella versione sito web restano in
// questo browser (IndexedDB), con gli stessi controlli di peso e impronta. Lo usano il tavolo e il map maker.
(function () {
  const WEB = !!window.LIBRE_WEB || document.documentElement.classList.contains('mm-sito');     // il tavolo del sito o /mapmaker/
  const cambiato = () => {
    window.dispatchEvent(new CustomEvent('libreria'));
    try { const c = new BroadcastChannel('libre-libreria'); c.postMessage(1); c.close(); } catch {}     // il map maker in un'altra finestra
  };
  try { new BroadcastChannel('libre-libreria').onmessage = () => window.dispatchEvent(new CustomEvent('libreria')); } catch {}

  const url = (id, rel) => 'libreria/' + id + '/' + rel.split('/').map(encodeURIComponent).join('/');
  async function ok(r) { if (!r.ok) throw new Error(await r.text() || 'HTTP ' + r.status); return r; }

  const programma = {
    async stato() { return (await ok(await fetch('api/libreria'))).json(); },
    async installati() { const r = await fetch('api/libreria/installati'); return r.ok ? (await r.json()).installati || [] : []; },
    async scarica(id, avanti) {
      const t = setInterval(async () => {
        try { const p = (await (await fetch('api/libreria/progresso')).json())[id]; if (p && p[1] && avanti) avanti(p[0] / p[1]); } catch {}
      }, 400);
      try { await ok(await fetch('api/libreria?id=' + encodeURIComponent(id), { method: 'POST' })); } finally { clearInterval(t); }
      cambiato();
    },
    async rimuovi(id) { await ok(await fetch('api/libreria?id=' + encodeURIComponent(id), { method: 'DELETE' })); cambiato(); },
    async leggi(id, rel) { return (await ok(await fetch(url(id, rel)))).blob(); },
    anteprima: (p, rel, base, installato) => installato ? url(p.id, rel) : base + p.id + '/' + rel
  };

  // ---- sito web ----
  const BASE = '../pacchetti/';
  function idb(modo, fn) {
    return new Promise((si, no) => {
      const r = indexedDB.open('libre-libreria', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('pacchetti', { keyPath: 'id' }); r.result.createObjectStore('file'); };
      r.onerror = () => no(r.error);
      r.onsuccess = () => {
        const d = r.result, t = d.transaction(['pacchetti', 'file'], modo), q = fn(t.objectStore('pacchetti'), t.objectStore('file'));
        t.oncomplete = () => { d.close(); si(q && q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); };
      };
    });
  }
  const chiavi = id => IDBKeyRange.bound(id + '/', id + '/￿');
  async function catalogo() {
    const r = await ok(await fetch(BASE + 'catalogo.json', { cache: 'no-store' }));
    return PACCHETTI.catalogo(await r.json());
  }
  const sha256 = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  const sito = {
    async installati() { try { return ((await idb('readonly', p => p.getAll())) || []); } catch { return []; } },
    async stato() {
      let c = null, errore = '';
      try { c = await catalogo(); } catch (e) { errore = e.message || String(e); }
      return { installati: await this.installati(), catalogo: c, errore, base: BASE };
    },
    async scarica(id, avanti) {
      const p = (await catalogo()).find(x => x.id === id);
      if (!p) throw new Error(tr('Non è nel catalogo'));
      const file = []; let fatti = 0;
      for (const f of p.files) {
        const r = await ok(await fetch(BASE + id + '/' + f.path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }));
        const dati = await r.arrayBuffer();
        if (dati.byteLength !== f.bytes || await sha256(dati) !== f.sha256) throw new Error(tr('«{f}» non corrisponde al catalogo: non lo tengo', { f: f.path }));
        file.push([id + '/' + f.path, new Blob([dati])]);
        fatti += f.bytes; if (avanti) avanti(fatti / p.bytes);
      }
      await idb('readwrite', (pk, fl) => { fl.delete(chiavi(id)); for (const [k, b] of file) fl.put(b, k); pk.put(p); });
      try { await navigator.storage.persist(); } catch {}            // che il browser non li butti per fare spazio
      cambiato();
    },
    async rimuovi(id) { await idb('readwrite', (pk, fl) => { pk.delete(id); fl.delete(chiavi(id)); }); cambiato(); },
    async leggi(id, rel) {
      const b = await idb('readonly', (pk, fl) => fl.get(id + '/' + rel));
      if (!b) throw new Error(tr('File non trovato'));
      return b;
    },
    anteprima: (p, rel) => BASE + p.id + '/' + rel
  };
  window.LibreLibreria = WEB ? sito : programma;
})();
