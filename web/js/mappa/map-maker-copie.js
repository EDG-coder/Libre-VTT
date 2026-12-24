// ---------- Copie di sicurezza del map maker ----------
// Come i backup della campagna (stessi tempi: ogni tot, quante tenerne, alla chiusura). Stanno nella campagna, in
// data/mapmaker.json (così finiscono anche nei backup della campagna); senza server, in questo browser.
// Le legge e scrive SOLO la finestra del tavolo: il map maker in una finestra a parte passa da lì.
(function () {
  const T = window.tr || (s => s);
  const CHIAVE = 'mapmaker', SICUREZZA_MAX = 3, PESO_MAX = 4.5 * 1024 * 1024;     // il server accetta fino a 5 MB
  const inRete = () => typeof online !== 'undefined' && online;
  const vietato = () => document.documentElement.classList.contains('vista-giocatore') || (typeof netAs === 'function' && netAs() && typeof isMaster === 'function' && !isMaster());

  async function leggiTutto() {
    if (vietato()) throw new Error(T('Qui non si possono creare scene.'));
    let j;
    if (inRete()) { const r = await fetch('api/state?key=' + CHIAVE, { cache: 'no-store' }); if (!r.ok) throw new Error(T('Non riesco a leggere le copie di sicurezza.')); j = await r.json(); }   // se è rovinato si ferma qui: non si sovrascrive
    else j = JSON.parse(localStorage.getItem('uffa-' + CHIAVE) || 'null');
    return j && Array.isArray(j.copie) ? j.copie : [];
  }
  // di quale scena è la mappa di una copia: ogni scena ha le sue, e una non scaccia quelle di un'altra
  const chi = p => p.di || '';
  async function scriviTutto(copie) {
    let corpo = JSON.stringify({ v: 1, copie });
    while (new Blob([corpo]).size > PESO_MAX) {                                       // troppo grande: via le automatiche più vecchie
      const viste = new Set(), ultima = copie.map(c => !viste.has(chi(c.p)) && !!viste.add(chi(c.p)));
      let i = copie.map((c, n) => c.tipo !== 'manuale' && !ultima[n]).lastIndexOf(true);   // l'ultima copia di ogni scena per ultima
      if (i < 0) i = copie.map(c => c.tipo !== 'manuale').lastIndexOf(true);
      if (i < 1) break;
      copie.splice(i, 1); corpo = JSON.stringify({ v: 1, copie });
    }
    if (inRete()) { const r = await fetch('api/state?key=' + CHIAVE, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: corpo }); if (!r.ok) throw new Error(T('Non riesco a salvare la copia di sicurezza.')); }
    else localStorage.setItem('uffa-' + CHIAVE, corpo);
  }
  async function impostazioni() {
    const base = { attivo: true, ogniMin: 60, quanti: 10, allaChiusura: true };
    if (document.documentElement.classList.contains('mm-pagina')) return base;        // la pagina a sé non ha un server
    try { const r = await fetch('api/backup', { cache: 'no-store' }); if (r.ok) return { ...base, ...(await r.json()).impostazioni }; } catch { }
    return base;
  }
  let coda = Promise.resolve();
  const inFila = fn => { const p = coda.then(fn); coda = p.catch(() => { }); return p; };

  /** tipo: 'auto' | 'chiusura' | 'manuale' | 'sicurezza'. testo: il progetto in JSON. → true se la copia è stata fatta */
  const crea = (testo, tipo) => inFila(async () => {
    const p = JSON.parse(testo), copie = await leggiTutto(), imp = await impostazioni();
    delete p.scena;
    const uguale = c => JSON.stringify(c.p) === JSON.stringify(p), prima = copie.find(c => chi(c.p) === chi(p));
    if (tipo !== 'manuale' && prima && uguale(prima)) return false;       // niente di nuovo
    if (tipo === 'auto' || tipo === 'chiusura') {
      if (!imp.attivo || tipo === 'chiusura' && !imp.allaChiusura) return false;
    }
    if (tipo !== 'manuale' && !['ogg', 'muri', 'porte', 'luci', 'pavimenti', 'tracciati', 'scogliere', 'zone'].some(k => (p[k] || []).length) && !(p.ter || []).some(Boolean) && !Object.keys((p.esa || {}).c || {}).length) return false;   // mappa vuota
    const quando = Math.max(Date.now(), copie.length ? copie[0].quando + 1 : 0);
    copie.unshift({ id: quando.toString(36), quando, tipo, p });
    const contate = new Map(), conta = (c, k) => { const n = (contate.get(k + chi(c.p)) || 0) + 1; contate.set(k + chi(c.p), n); return n; };
    await scriviTutto(copie.filter(c => c.tipo === 'manuale' || (c.tipo === 'sicurezza' ? conta(c, 's') <= SICUREZZA_MAX : conta(c, 'a') <= imp.quanti)));
    return true;
  });
  const elenca = () => inFila(async () => ({ copie: (await leggiTutto()).map(c => ({ id: c.id, quando: c.quando, tipo: c.tipo, nome: c.p.nome, w: c.p.w, h: c.p.h, oggetti: (c.p.ogg || []).length, muri: (c.p.muri || []).length })), impostazioni: await impostazioni() }));
  const leggi = id => inFila(async () => { const c = (await leggiTutto()).find(x => x.id === id); return c ? JSON.stringify(c.p) : null; });
  const elimina = id => inFila(async () => scriviTutto((await leggiTutto()).filter(x => x.id !== id)));

  window.LibreMapCopie = { crea, elenca, leggi, elimina, impostazioni };
})();
