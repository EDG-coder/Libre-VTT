// Prova dei backup della campagna (condiviso/backup-campagna.js), con la cartella vera (fs) e con una «in memoria»
// fatta come quella del sito. Si lancia con: node sviluppo/prove/backup-di-prova.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const B = require('../../condiviso/backup-campagna.js');
const { cartella } = require('../../server/backup-nodo.js');

const enc = new TextEncoder();
const scrivi = (C, f, o) => C.scrivi(f, enc.encode(typeof o === 'string' ? o : JSON.stringify(o)));
const scene = n => ({ v: 2, scenes: Array.from({ length: n }, (_, i) => ({ id: 's' + i, name: 'Scena ' + i })) });

/** Una cartella in memoria, con la stessa interfaccia di cartella.js. */
function inMemoria() {
  const f = new Map();
  return {
    f,
    async leggi(p) { return f.has(p) ? f.get(p) : null; },
    async scrivi(p, b) { f.set(p, b instanceof Uint8Array ? b : enc.encode(b)); },
    async togli(p) { f.delete(p); },
    async elenca(d) {
      const pre = d ? d + '/' : '', out = new Map();
      for (const [k, v] of f) if (k.startsWith(pre)) { const r = k.slice(pre.length), n = r.split('/')[0]; if (r.includes('/')) out.set(n, { name: n, dir: true, size: 0 }); else out.set(n, { name: n, dir: false, size: v.length }); }
      return [...out.values()];
    },
    async togliDir(d) { for (const k of f.keys()) if (k.startsWith(d + '/')) return; }
  };
}

async function prova(nome, C, apri) {
  console.log('== ' + nome);
  await B.salvaImpostazioni(C, { quanti: 3 });
  await scrivi(C, 'campagna.json', { nome: 'Prova' });
  await scrivi(C, 'data/board.json', scene(5));
  await scrivi(C, 'data/world.json', { scenes: scene(5).scenes, sheets: [{ id: 'a' }, { id: 'b' }] });
  await scrivi(C, 'data/identita.chiave', 'segreta');
  await scrivi(C, 'data/assets/xx.png', 'immagine');
  await scrivi(C, 'data/assets.json', { x: 1 });

  // primo backup manuale
  let r = await B.crea(C, { tipo: 'manuale', nome: 'Inizio' });
  assert.equal(r.fatto, true); assert.equal(r.backup.scene, 5); assert.equal(r.backup.nome, 'Inizio');
  let st = await B.stato(C);
  assert.equal(st.backup.length, 1);
  const m = (await B.elenca(C))[0];
  assert.ok(m.file.some(([f]) => f === 'data/board.json'));
  assert.ok(!m.file.some(([f]) => /chiave|assets/.test(f)), 'niente chiavi, immagini né indice delle immagini');
  console.log('  ok: backup manuale, senza chiavi né immagini');

  // automatico uguale: niente
  r = await B.crea(C, { tipo: 'auto' });
  assert.deepEqual([r.fatto, r.motivo], [false, 'uguale']); console.log('  ok: se non è cambiato niente non copia');

  // cambia → copia
  await scrivi(C, 'data/board.json', scene(6));
  r = await B.crea(C, { tipo: 'auto' }); assert.equal(r.fatto, true); assert.equal(r.backup.scene, 6);
  console.log('  ok: se è cambiato copia');

  // la campagna si rovina: JSON illeggibile
  await scrivi(C, 'data/board.json', '{rotto');
  r = await B.crea(C, { tipo: 'auto' }); assert.equal(r.motivo, 'sospetto'); assert.match(r.sospetto, /non si legge/);
  assert.ok((await B.stato(C)).avviso, 'l\'avviso resta');
  console.log('  ok: JSON rovinato → non copia, avvisa');

  // copia da giocatore (il bug della Vista giocatore)
  await scrivi(C, 'data/board.json', { ...scene(1), giocatore: true });
  r = await B.crea(C, { tipo: 'auto' }); assert.equal(r.motivo, 'sospetto'); assert.match(r.sospetto, /giocatore/);
  console.log('  ok: copia da giocatore → non copia');

  // scene sparite di colpo (da 6 a 1) anche senza la bandiera
  await scrivi(C, 'data/board.json', scene(1));
  r = await B.crea(C, { tipo: 'auto' }); assert.equal(r.motivo, 'sospetto'); assert.match(r.sospetto, /da 6 a 1/);
  assert.equal((await B.elenca(C)).length, 2, 'nessun backup nuovo');
  console.log('  ok: scene sparite → non copia');

  // chiusura: stessa regola
  r = await B.allaChiusura(C); assert.equal(r.motivo, 'sospetto'); console.log('  ok: anche alla chiusura');

  // forzato a mano
  r = await B.crea(C, { tipo: 'manuale', nome: 'Voluto', forza: true }); assert.equal(r.fatto, true);
  assert.equal((await B.stato(C)).avviso, null, 'l\'avviso sparisce');
  console.log('  ok: «salva lo stesso» funziona');

  // ripristino del backup buono (con 6 scene)
  const buono = (await B.elenca(C)).find(x => x.conteggi.sceneTavolo === 6 && x.tipo === 'auto');
  const ri = await B.ripristina(C, buono.id);
  assert.equal(ri.ok, true); assert.ok(ri.sicurezza, 'fa il backup di sicurezza');
  const board = JSON.parse(new TextDecoder().decode(await C.leggi('data/board.json')));
  assert.equal(board.scenes.length, 6);
  console.log('  ok: ripristino (con backup di sicurezza di com\'era prima)');

  // un file nato dopo il backup (world.json) sparisce col ripristino; l'indice delle immagini no
  const senzaMondo = (await B.crea(C, { tipo: 'manuale', nome: 'Senza mondo', forza: true })).backup;
  await C.togli('data/world.json');
  const solo = (await B.crea(C, { tipo: 'manuale', nome: 'Solo tavolo', forza: true })).backup;
  await scrivi(C, 'data/world.json', { scenes: [], sheets: [] });
  await scrivi(C, 'data/assets.json', { x: 2 });
  await B.ripristina(C, solo.id);
  assert.equal(await C.leggi('data/world.json'), null, 'world.json tolto');
  assert.equal(new TextDecoder().decode(await C.leggi('data/assets.json')), '{"x":2}', 'indice immagini com\'era');
  await B.ripristina(C, senzaMondo.id);
  console.log('  ok: ripristino toglie i file nati dopo e non tocca l\'indice delle immagini');

  // un backup rovinato non si ripristina e non tocca niente
  const altro = (await B.elenca(C)).find(x => x.tipo === 'manuale' && x.nome === 'Inizio');
  await scrivi(C, 'backup/' + altro.id + '/data/board.json', '{rotto');
  const prima = new TextDecoder().decode(await C.leggi('data/board.json'));
  await assert.rejects(() => B.ripristina(C, altro.id), /rovinato/);
  assert.equal(new TextDecoder().decode(await C.leggi('data/board.json')), prima);
  console.log('  ok: backup rovinato → rifiutato, campagna intatta');

  // backup lasciato a metà (niente manifest): si ignora e si pulisce
  await scrivi(C, 'backup/2026-01-01_00-00-00/data/board.json', '{}');
  assert.ok(!(await B.elenca(C)).some(x => x.id === '2026-01-01_00-00-00'));
  await scrivi(C, 'data/board.json', scene(7));
  await B.crea(C, { tipo: 'auto' });
  assert.equal(await C.leggi('backup/2026-01-01_00-00-00/data/board.json'), null);
  console.log('  ok: copia a metà ignorata e ripulita');

  // potatura: tiene 3 automatici, mai i manuali né i bloccati
  for (let i = 8; i < 16; i++) { await scrivi(C, 'data/board.json', scene(i)); await B.crea(C, { tipo: 'auto' }); await new Promise(r => setTimeout(r, 1100)); }
  const tutti = await B.elenca(C);
  const auto = tutti.filter(x => x.tipo === 'auto' || x.tipo === 'chiusura');
  assert.equal(auto.length, 3, 'automatici: ' + auto.length);
  assert.ok(tutti.filter(x => x.tipo === 'manuale').length >= 2, 'i manuali restano');
  assert.ok(tutti.filter(x => x.tipo === 'sicurezza').length <= 3);
  // bloccare uno
  const daTenere = auto[auto.length - 1];
  assert.equal(await B.blocca(C, daTenere.id, true), true);
  for (let i = 20; i < 25; i++) { await scrivi(C, 'data/board.json', scene(i)); await B.crea(C, { tipo: 'auto' }); await new Promise(r => setTimeout(r, 1100)); }
  const dopo = await B.elenca(C);
  assert.ok(dopo.some(x => x.id === daTenere.id && x.bloccato), 'quello bloccato resta');
  assert.equal(dopo.filter(x => x.tipo === 'auto' && !x.bloccato).length, 3);
  console.log('  ok: pota gli automatici, i manuali e i bloccati restano');

  // elimina
  assert.equal(await B.elimina(C, daTenere.id), true);
  assert.ok(!(await B.elenca(C)).some(x => x.id === daTenere.id));
  console.log('  ok: elimina');

  // impostazioni
  const imp = await B.salvaImpostazioni(C, { ogniMin: 1, quanti: 9999, attivo: false });
  assert.deepEqual(imp, { attivo: false, ogniMin: 5, quanti: 100, allaChiusura: true });
  console.log('  ok: impostazioni nei limiti');
  if (apri) apri();
}

/** Il backup automatico ogni tot: con l'orologio finto (si fanno passare i minuti) e un controllo ogni 20 ms. */
async function provaAutomatico() {
  console.log('== backup automatico (orologio finto)');
  const C = inMemoria(), vera = Date.now;
  let adesso = vera.call(Date);
  Date.now = () => adesso;
  try {
    await scrivi(C, 'campagna.json', { nome: 'T' }); await scrivi(C, 'data/board.json', scene(3));
    await B.salvaImpostazioni(C, { ogniMin: 30 });
    const dopo = [];
    const A = B.avvia(C, { tick: 20, aDopo: r => dopo.push(r) });
    await new Promise(r => setTimeout(r, 5200));                  // parte da solo la prima volta (non c'è ancora nessun backup)
    assert.equal((await B.elenca(C)).length, 1, 'primo backup da solo');
    await scrivi(C, 'data/board.json', scene(4));
    adesso += 10 * 60000; await new Promise(r => setTimeout(r, 200));
    assert.equal((await B.elenca(C)).length, 1, 'dopo 10 minuti (ne servono 30) non ne fa');
    adesso += 25 * 60000; await new Promise(r => setTimeout(r, 200));
    assert.equal((await B.elenca(C)).length, 2, 'dopo 35 minuti ne fa uno');
    await B.salvaImpostazioni(C, { attivo: false });
    await scrivi(C, 'data/board.json', scene(5));
    adesso += 120 * 60000; await new Promise(r => setTimeout(r, 200));
    assert.equal((await B.elenca(C)).length, 2, 'spento: non ne fa');
    A.ferma();
    console.log('  ok: ogni tot minuti, non prima; spento non ne fa');
  } finally { Date.now = vera; }
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'libre-backup-'));
await prova('cartella vera (fs)', cartella(dir), () => assert.ok(fs.existsSync(path.join(dir, 'backup'))));
await prova('cartella in memoria (come il sito)', inMemoria());
await provaAutomatico();
fs.rmSync(dir, { recursive: true, force: true });
console.log('\nTutto ok.');
