// ---------- Strumenti importati: file audio dell'utente che diventano uno strumento delle musichette ----------
// Un file basta; con più file, la nota nel nome (C4, F#3, Bb2…) dice a che altezza sta ciascuno. Senza nota vale Do4.
// Restano in questo browser (IndexedDB): non vanno nella campagna né agli altri al tavolo.
(() => {
  const S = window.MusicaSuoni;
  const MAX_FILE = 100, MAX_BYTE = 30 * 1024 * 1024, SECONDI = 4;
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const NOTA = /(?<![A-Za-z])([A-G])(#|♯|s|b|♭)?(-?\d)(?!\d)/;
  function altezza(nome) {
    const m = NOTA.exec(nome.replace(/\.[^.]*$/, ''));
    if (!m) return null;
    const v = 12 * (+m[3] + 1) + NOTE[m[1]] + (!m[2] ? 0 : m[2] === 'b' || m[2] === '♭' ? -1 : 1);
    return v >= 12 && v <= 120 ? v : null;
  }
  function nomeDa(nomi) {
    let base = nomi[0].replace(/\.[^.]*$/, '');
    for (const n of nomi) while (base && !n.startsWith(base)) base = base.slice(0, -1);
    if (nomi.length === 1) base = base.replace(NOTA, '');
    return base.replace(/[\s_\-.]+$/, '').trim().slice(0, 30);
  }

  let db = null;
  const apri = () => db || (db = new Promise((ok, no) => {
    const r = indexedDB.open('libre-strumenti', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('s', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
  const transazione = async (modo, fa) => {
    const d = await apri();
    return new Promise((ok, no) => {
      const t = d.transaction('s', modo), r = fa(t.objectStore('s'));
      t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error);
    });
  };
  function registra(x) {
    S.aggiungi(x.id, x.nome, x.zone.map(z => ({ m: z.m, x: Float32Array.from(z.dati, v => v / 32767) })));
  }
  // decodifica un file in mono alla frequenza delle musichette, senza il silenzio iniziale
  async function decodifica(file) {
    const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const c = new AC(1, 1, S.SR);
    const b = await c.decodeAudioData(await file.arrayBuffer());      // ricampiona da sé alla frequenza del contesto
    const canali = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i));
    let da = 0;
    while (da < b.length && canali.every(x => Math.abs(x[da]) < 0.01)) da++;
    const n = Math.min(b.length - da, SECONDI * S.SR), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { for (const x of canali) out[i] += x[da + i] / canali.length; out[i] *= Math.min(1, (n - i) / 600); }
    return out;
  }
  async function importa(files) {
    files = [...files];
    if (!files.length) return null;
    if (files.length > MAX_FILE || files.reduce((n, f) => n + f.size, 0) > MAX_BYTE) throw new Error('troppi');
    const letti = [];
    for (const f of files) letti.push({ m: altezza(f.name), x: await decodifica(f) });
    let picco = 0;
    for (const z of letti) for (const v of z.x) picco = Math.max(picco, Math.abs(v));
    if (!picco) throw new Error('muto');
    const x = {
      id: 'mio:' + Math.random().toString(36).slice(2, 10), nome: nomeDa(files.map(f => f.name)),
      zone: letti.map(z => ({ m: z.m === null ? 60 : z.m, dati: Int16Array.from(z.x, v => v / picco * 32767) }))
    };
    await transazione('readwrite', s => s.put(x));
    registra(x);
    return x.id;
  }
  async function togli(id) { await transazione('readwrite', s => s.delete(id)); S.togli(id); }
  const pronti = typeof indexedDB === 'undefined' ? Promise.resolve()
    : transazione('readonly', s => s.getAll()).then(l => (l || []).forEach(registra)).catch(() => {});
  window.MusichetteStrumenti = { importa, togli, pronti, altezza };
})();
