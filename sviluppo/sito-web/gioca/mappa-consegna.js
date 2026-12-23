// ---------- La mappa arrivata dalla pagina del map maker (/mapmaker/) ----------
// La pagina la mette da parte in questo browser; quando il master è al tavolo si chiede se farne una scena.
(function () {
  if (!window.LIBRE_WEB_MASTER) return;
  const T = window.tr || (s => s);
  const DB = 'libre-map-maker-consegna', SCADE = 24 * 3600 * 1000;
  const db = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function fai(modo, fn) {
    const d = await db();
    try { return await new Promise((ok, no) => { const t = d.transaction('m', modo), r = fn(t.objectStore('m')); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); }
    finally { d.close(); }
  }
  const aspetta = ms => new Promise(ok => setTimeout(ok, ms));
  let inCorso = false;

  async function controlla() {
    if (inCorso) return; inCorso = true;
    try {
      const c = await fai('readonly', s => s.get('mappa'));
      if (!c || Date.now() - c.quando > SCADE) return;
      // il tavolo deve aver finito di caricare la campagna, se no la scena nuova andrebbe persa
      for (let i = 0; i < 100 && !(typeof online !== 'undefined' && online && typeof cur !== 'undefined' && cur && typeof isMaster === 'function' && isMaster()); i++) await aspetta(200);
      await aspetta(600);
      if (!confirm(T('Dal map maker è arrivata la mappa «{n}». Ne faccio una scena nuova in questa campagna?', { n: c.nome }))) { await fai('readwrite', s => s.delete('mappa')); return; }
      const id = await window.LibreMapMaker.applica(c.testo, { nome: c.nome, mostra: true });
      await fai('readwrite', s => s.delete('mappa'));
      // la mappa resta modificabile: il suo progetto va con la scena, e il map maker si accende
      try { const p = JSON.parse(c.progetto); p.scena = p.di = id; localStorage.setItem('libre-map-maker:' + id, JSON.stringify(p)); localStorage.setItem('libre-map-maker', JSON.stringify(p)); } catch { }
      const ck = document.getElementById('mapMakerCk'); if (ck && !ck.checked) ck.click();
    } catch (err) { console.error(err); if (window.netSay) netSay(err.message, 'warn'); }
    finally { inCorso = false; }
  }

  window.LibreMapConsegna = { controlla };
})();
