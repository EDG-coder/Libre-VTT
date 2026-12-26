// ---------- Backup della campagna: lo stesso codice nell'app (Node) e sul sito (browser) ----------
// Copia le parti piccole e preziose della campagna (scene, schede, chat, note, impostazioni: campagna.json e i .json
// di data/) in backup/<data-ora>/, dentro la campagna stessa. Le immagini, la musica e i suoni NON si copiano (pesano
// troppo e non cambiano): per una copia completa c'è «Esporta campagna».
//
// Lavora su una «cartella» C (la stessa interfaccia di cartella.js sul sito; sull'app la fa server/backup-nodo.js):
//   C.leggi(f) → byte | null     C.scrivi(f, byte)     C.togli(f)     C.elenca(d) → [{ name, dir, size }]
//   C.togliDir(d) (solo se vuota, facoltativa)
//
// Un backup è una cartella con i file copiati e, per ultimo, manifest.json: senza manifest la copia è rimasta a metà e
// si ignora. Prima di copiare si controlla che quello che c'è adesso non sia rovinato (JSON illeggibile, copia ridotta
// da giocatore, scene o schede sparite di colpo): in quel caso NON si copia e si avvisa, così una campagna rovinata non
// prende il posto di quelle buone. Prima di ogni ripristino si fa un backup «di sicurezza» di com'è adesso.
'use strict';
(function (radice, fabbrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabbrica();
  else radice.LibreBackup = fabbrica();
})(typeof self !== 'undefined' ? self : this, function () {
  const CART = 'backup';
  const IMPOSTAZIONI = 'backup/impostazioni.json';
  const MAX_FILE = 64 * 1024 * 1024;                 // un file più grande di così non si copia
  const PREDEFINITE = Object.freeze({ attivo: true, ogniMin: 60, quanti: 10, allaChiusura: true });
  const TIPI = ['auto', 'chiusura', 'manuale', 'sicurezza'];
  // L'indice delle immagini del deposito (assets.json) e le predefinite non si copiano: le immagini nuove le tengono i file e
  // l'indice di adesso; rimettere quello vecchio le farebbe «sparire» dalla partita.
  const ESCLUSI = new Set(['assets.json', 'predefinite.json']);
  const SICUREZZA_MAX = 3;                           // quanti backup «prima del ripristino» tenere
  const dec = new TextDecoder(), cod = new TextEncoder();

  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  function crc(b, c = 0xFFFFFFFF) { for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c >>> 0; }

  const limita = (n, a, z, d) => { n = Math.round(+n); return Number.isFinite(n) ? Math.min(z, Math.max(a, n)) : d; };
  function pulisciImpostazioni(x) {
    x = x && typeof x === 'object' ? x : {};
    return {
      attivo: x.attivo === undefined ? PREDEFINITE.attivo : !!x.attivo,
      ogniMin: limita(x.ogniMin, 5, 1440, PREDEFINITE.ogniMin),
      quanti: limita(x.quanti, 1, 100, PREDEFINITE.quanti),
      allaChiusura: x.allaChiusura === undefined ? PREDEFINITE.allaChiusura : !!x.allaChiusura
    };
  }
  async function leggiJ(C, f) { try { const b = await C.leggi(f); return b ? JSON.parse(dec.decode(b)) : null; } catch { return null; } }
  async function scriviJ(C, f, o) { await C.scrivi(f, cod.encode(JSON.stringify(o))); }

  // ---------- le impostazioni (e l'ultimo avviso, che sta nello stesso file) ----------
  async function leggiImpostazioni(C) { return pulisciImpostazioni(await leggiJ(C, IMPOSTAZIONI)); }
  async function leggiAvviso(C) { const j = await leggiJ(C, IMPOSTAZIONI); return j && j.avviso && typeof j.avviso === 'object' ? j.avviso : null; }
  async function scriviTutto(C, imp, avviso) { const o = { ...imp }; if (avviso) o.avviso = avviso; await scriviJ(C, IMPOSTAZIONI, o); }
  async function salvaImpostazioni(C, nuove) {
    const imp = pulisciImpostazioni({ ...(await leggiImpostazioni(C)), ...(nuove || {}) });
    await scriviTutto(C, imp, await leggiAvviso(C));
    return imp;
  }
  async function mettiAvviso(C, avviso) { await scriviTutto(C, await leggiImpostazioni(C), avviso); }

  // ---------- quali file ----------
  /** I file da copiare: [percorso, size]. */
  async function fileDaCopiare(C) {
    const out = [];
    const campagna = await C.leggi('campagna.json'); if (campagna) out.push(['campagna.json', campagna.length]);
    for (const x of await C.elenca('data')) {
      if (x.dir || !/\.json$/i.test(x.name) || x.name.startsWith('.') || ESCLUSI.has(x.name)) continue;
      if (x.size > MAX_FILE) continue;
      out.push(['data/' + x.name, x.size]);
    }
    // le immagini importate nel map maker (piccole): un progetto ripristinato le ritrova anche se poi eliminate
    for (const x of await C.elenca('mapmaker/miei')) if (!x.dir && /^[\w-]+\.json$/.test(x.name) && x.size <= MAX_FILE) out.push(['mapmaker/miei/' + x.name, x.size]);
    for (const f of ['sistema/sistema.json', 'sistema/formule.json']) { const b = await C.leggi(f); if (b) out.push([f, b.length]); }
    return out;
  }
  const lung = x => Array.isArray(x) ? x.length : 0;
  /** Quanti pezzi ci sono dentro: serve a vedere se di colpo ne sparisce la metà. */
  function conteggi(testi) {
    const c = {};
    const b = testi.get('data/board.json'), w = testi.get('data/world.json'), s = testi.get('data/sheets.json');
    if (b) c.sceneTavolo = lung(b.scenes);
    if (w) { c.sceneMondo = lung(w.scenes); c.schedeMondo = lung(w.sheets); }
    if (s) c.schede = lung(Array.isArray(s) ? s : s.sheets || s.schede);
    return c;
  }
  const scene = c => Math.max(c.sceneTavolo || 0, c.sceneMondo || 0);
  const schede = c => Math.max(c.schede || 0, c.schedeMondo || 0);

  /** Controlla che quello che c'è adesso sia sano rispetto all'ultimo backup. → { ok, motivo } */
  function valuta(testi, errori, prima) {
    if (errori.length) return { ok: false, codice: 'illeggibile', file: errori[0], motivo: 'Il file «' + errori[0] + '» non si legge: sembra rovinato.' };
    const b = testi.get('data/board.json');
    if (b && b.giocatore === true) return { ok: false, codice: 'giocatore', motivo: 'La mappa salvata è una copia da giocatore (ridotta), non quella del master.' };
    const ora = conteggi(testi);
    if (prima && prima.conteggi) {
      for (const [k, nome] of [['sceneTavolo', 'scene'], ['sceneMondo', 'scene'], ['schede', 'schede'], ['schedeMondo', 'schede']]) {
        const p = prima.conteggi[k], n = ora[k];
        if (typeof p === 'number' && typeof n === 'number' && p >= 2 && n < Math.ceil(p / 2)) return { ok: false, codice: 'sparite', cosa: nome, da: p, a: n, motivo: 'Mancano di colpo ' + nome + ': da ' + p + ' a ' + n + '.' };
      }
    }
    return { ok: true, conteggi: ora };
  }

  // ---------- un solo lavoro alla volta per cartella ----------
  const code = new WeakMap();
  function inFila(C, fn) {
    const prima = code.get(C) || Promise.resolve();
    const p = prima.catch(() => {}).then(fn);
    code.set(C, p);
    return p;
  }

  // ---------- elenco ----------
  async function manifest(C, id) { const m = await leggiJ(C, CART + '/' + id + '/manifest.json'); return m && m.v === 1 && m.id === id ? m : null; }
  /** I backup completi, dal più recente. */
  async function elenca(C) {
    const out = [];
    for (const x of await C.elenca(CART)) {
      if (!x.dir) continue;
      const m = await manifest(C, x.name);
      if (m) out.push(m);
    }
    return out.sort((a, b) => b.quando - a.quando);
  }
  const resumeInfo = m => ({ id: m.id, quando: m.quando, tipo: m.tipo, nome: m.nome || '', bloccato: !!m.bloccato, byte: m.byte, scene: scene(m.conteggi || {}), schede: schede(m.conteggi || {}) });

  const due = n => String(n).padStart(2, '0');
  function nomeId(t) { const d = new Date(t); return d.getFullYear() + '-' + due(d.getMonth() + 1) + '-' + due(d.getDate()) + '_' + due(d.getHours()) + '-' + due(d.getMinutes()) + '-' + due(d.getSeconds()); }

  async function togliBackup(C, m) {
    for (const [f] of m.file || []) { try { await C.togli(CART + '/' + m.id + '/' + f); } catch {} }
    try { await C.togli(CART + '/' + m.id + '/manifest.json'); } catch {}
    for (const d of ['data', 'sistema', '']) { try { if (C.togliDir) await C.togliDir(CART + '/' + m.id + (d ? '/' + d : '')); } catch {} }
  }
  /** Le cartelle rimaste a metà (senza manifest) si tolgono. */
  async function pulisciIncompleti(C) {
    for (const x of await C.elenca(CART)) {
      if (!x.dir || await manifest(C, x.name)) continue;
      const m = { id: x.name, file: [] };
      const dentro = async (d, pre) => { for (const y of await C.elenca(d)) { if (y.dir) await dentro(d + '/' + y.name, pre + y.name + '/'); else m.file.push([pre + y.name]); } };
      try { await dentro(CART + '/' + x.name, ''); await togliBackup(C, m); } catch {}
    }
  }
  /** Tiene al massimo `quanti` backup automatici (e 3 di sicurezza): i manuali e i bloccati non si toccano mai. */
  async function pota(C, quanti) {
    const tutti = await elenca(C);
    const daTogliere = [
      ...tutti.filter(m => (m.tipo === 'auto' || m.tipo === 'chiusura') && !m.bloccato).slice(quanti),
      ...tutti.filter(m => m.tipo === 'sicurezza' && !m.bloccato).slice(SICUREZZA_MAX)
    ];
    for (const m of daTogliere) await togliBackup(C, m);
    return daTogliere.length;
  }

  // ---------- fare un backup ----------
  /** opz: { tipo: 'auto'|'chiusura'|'manuale'|'sicurezza', nome, forza } → { fatto, motivo?, sospetto?, backup? } */
  function crea(C, opz = {}) {
    return inFila(C, async () => {
      const tipo = TIPI.includes(opz.tipo) ? opz.tipo : 'manuale';
      const nome = String(opz.nome || '').slice(0, 60);
      const imp = await leggiImpostazioni(C);
      await pulisciIncompleti(C);
      const lista = await elenca(C);
      const ultimo = lista.find(m => m.tipo !== 'sicurezza') || null;
      // leggere tutto
      const voci = [], testi = new Map(), errori = [];
      for (const [f] of await fileDaCopiare(C)) {
        const b = await C.leggi(f); if (!b) continue;
        voci.push([f, b]);
        if (/\.json$/i.test(f)) { try { testi.set(f, JSON.parse(dec.decode(b))); } catch { errori.push(f); } }
      }
      if (!voci.length) return { fatto: false, motivo: 'vuota' };
      let h = 0xFFFFFFFF, byte = 0;
      for (const [f, b] of voci) { h = crc(cod.encode(f + ':' + b.length + ';'), h); h = crc(b, h); byte += b.length; }
      const impronta = ((h ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0') + '-' + byte;
      // uguale all'ultimo: niente da copiare (a meno che non lo si chieda a mano)
      if (tipo !== 'manuale' && tipo !== 'sicurezza' && ultimo && ultimo.impronta === impronta) return { fatto: false, motivo: 'uguale' };
      // sana?
      const v = tipo === 'sicurezza' ? { ok: true, conteggi: conteggi(testi) } : valuta(testi, errori, ultimo);
      if (!v.ok && !opz.forza) {
        const avviso = { quando: Date.now(), motivo: v.motivo, codice: v.codice, file: v.file, cosa: v.cosa, da: v.da, a: v.a, tipo };
        await mettiAvviso(C, avviso);
        return { fatto: false, motivo: 'sospetto', sospetto: v.motivo, avviso };
      }
      const t = Math.max(Date.now(), lista.length ? lista[0].quando + 1 : 0);      // sempre dopo l'ultimo (anche nello stesso millisecondo)
      let id = nomeId(t); if (lista.some(m => m.id === id)) id += '-' + Math.random().toString(36).slice(2, 5);
      for (const [f, b] of voci) await C.scrivi(CART + '/' + id + '/' + f, b);
      const m = { v: 1, id, quando: t, tipo, nome, bloccato: false, file: voci.map(([f, b]) => [f, b.length]), byte, impronta, conteggi: v.conteggi || conteggi(testi) };
      if (!v.ok) m.forzato = true;
      await scriviJ(C, CART + '/' + id + '/manifest.json', m);     // per ultimo: da qui il backup esiste
      await mettiAvviso(C, null);
      await pota(C, imp.quanti);
      return { fatto: true, backup: resumeInfo(m) };
    });
  }

  // ---------- ripristino ----------
  /** Legge e controlla un backup senza toccare niente. → { m, voci:[[f, byte]] } oppure lancia. */
  async function leggiPerRipristino(C, id) {
    const m = await manifest(C, id);
    if (!m) throw new Error('Backup non trovato o incompleto.');
    const voci = [];
    for (const [f, n] of m.file) {
      const b = await C.leggi(CART + '/' + id + '/' + f);
      if (!b || b.length !== n) throw new Error('Il backup è rovinato: manca o è cambiato «' + f + '». Non lo ripristino.');
      if (/\.json$/i.test(f)) { try { JSON.parse(dec.decode(b)); } catch { throw new Error('Il backup è rovinato: «' + f + '» non si legge. Non lo ripristino.'); } }
      voci.push([f, b]);
    }
    if (!voci.length) throw new Error('Il backup è vuoto.');
    return { m, voci };
  }
  /** Rimette la campagna com'era nel backup. Prima salva com'è adesso (backup «di sicurezza»). */
  async function ripristina(C, id) {
    const { m, voci } = await leggiPerRipristino(C, id);      // se è rovinato ci si ferma qui, senza toccare niente
    const sic = await crea(C, { tipo: 'sicurezza', nome: 'Prima di ripristinare «' + id + '»' });
    // i file di data/ che adesso ci sono e nel backup no (per esempio un world.json nato dopo) si tolgono: la campagna deve tornare com'era
    const nelBackup = new Set(voci.map(([f]) => f));
    await inFila(C, async () => {
      const attuali = await fileDaCopiare(C);
      for (const [f, b] of voci) await C.scrivi(f, b);
      for (const [f] of attuali) if (f.startsWith('data/') && f !== 'data/mapmaker.json' && !f.startsWith('data/mm-') && !nelBackup.has(f)) await C.togli(f);   // le copie e i progetti del map maker non si cancellano mai
    });
    return { ok: true, backup: resumeInfo(m), sicurezza: sic.fatto ? sic.backup : null };
  }

  async function elimina(C, id) {
    return inFila(C, async () => { const m = await manifest(C, id); if (!m) return false; await togliBackup(C, m); return true; });
  }
  async function blocca(C, id, si) {
    return inFila(C, async () => { const m = await manifest(C, id); if (!m) return false; m.bloccato = !!si; await scriviJ(C, CART + '/' + id + '/manifest.json', m); return true; });
  }
  async function rinomina(C, id, nome) {
    return inFila(C, async () => { const m = await manifest(C, id); if (!m) return false; m.nome = String(nome || '').slice(0, 60); await scriviJ(C, CART + '/' + id + '/manifest.json', m); return true; });
  }

  /** Un file (un'immagine) è nominato in qualche backup? Serve a non buttare immagini che un ripristino rivorrebbe. */
  async function usata(C, nome) {
    const q = [JSON.stringify(String(nome)).slice(1, -1), encodeURIComponent(nome)];
    for (const m of await elenca(C)) for (const [f] of m.file || []) {
      const b = await C.leggi(CART + '/' + m.id + '/' + f); if (!b) continue;
      const t = dec.decode(b); if (q.some(x => t.includes(x))) return true;
    }
    return false;
  }

  /** Tutto quello che serve alla finestra delle impostazioni. */
  async function stato(C) {
    const imp = await leggiImpostazioni(C), lista = await elenca(C);
    return { impostazioni: imp, avviso: await leggiAvviso(C), backup: lista.map(resumeInfo), ora: Date.now() };
  }

  // ---------- backup automatici ----------
  /** Ogni mezzo minuto guarda se è ora di farne uno. → { ferma() }.  aDopo(esito) si chiama dopo ogni tentativo. */
  function avvia(C, { aDopo, prima: preparati, tick = 30000 } = {}) {
    let fermo = false, occupato = false, ultimoTentativo = 0, primo = true;
    async function giro() {
      if (fermo || occupato) return;
      occupato = true;
      try {
        const imp = await leggiImpostazioni(C);
        if (!imp.attivo) return;
        if (primo) { primo = false; const l = await elenca(C); ultimoTentativo = l.length ? l[0].quando : 0; }
        if (Date.now() - ultimoTentativo < imp.ogniMin * 60000) return;
        ultimoTentativo = Date.now();
        if (preparati) await preparati();                       // (sul sito) prima si scrive nella cartella quello che è ancora in attesa
        const r = await crea(C, { tipo: 'auto' });
        if (aDopo) aDopo(r);
      } catch (e) { console.error('backup automatico', e && e.message || e); }
      finally { occupato = false; }
    }
    const t = setInterval(giro, tick);
    if (t && t.unref) t.unref();
    const t0 = setTimeout(giro, 5000);
    if (t0 && t0.unref) t0.unref();
    return { ferma() { fermo = true; clearInterval(t); clearTimeout(t0); }, giro };
  }
  /** Il backup di quando si chiude (se acceso nelle impostazioni). */
  async function allaChiusura(C) {
    const imp = await leggiImpostazioni(C);
    if (!imp.attivo || !imp.allaChiusura) return { fatto: false, motivo: 'spento' };
    return crea(C, { tipo: 'chiusura' });
  }

  return { CART, PREDEFINITE, pulisciImpostazioni, leggiImpostazioni, salvaImpostazioni, stato, elenca, crea, ripristina, leggiPerRipristino, elimina, blocca, rinomina, pota, avvia, allaChiusura, fileDaCopiare, nomeId, usata };
});
