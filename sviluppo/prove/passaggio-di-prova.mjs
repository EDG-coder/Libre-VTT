#!/usr/bin/env node
// «Passa il testimone» tra due cartelle, attraverso il relay finto: andata, ritorno (solo i file cambiati),
// niente sovrascritture, codice sbagliato. Si lancia con: node sviluppo/prove/passaggio-di-prova.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const QUI = path.dirname(fileURLToPath(import.meta.url));
const P = require('../../condiviso/passaggio.js'), N = require('../../server/passaggio-nodo.js');

const porta = 8791, relay = 'ws://127.0.0.1:' + porta;
const finto = spawn(process.execPath, [path.join(QUI, 'relay-di-prova.mjs'), String(porta)], { stdio: 'ignore' });
await new Promise(ok => setTimeout(ok, 500));
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'passa-'));
const A = path.join(base, 'a'), B = path.join(base, 'b'); fs.mkdirSync(A); fs.mkdirSync(B);
const scrivi = (d, p, b) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), b); };
const nomeLibero = (c, n) => { let x = n, i = 2; while (fs.existsSync(path.join(c, x))) x = `${n} ${i++}`; return path.join(c, x); };
const cestinati = [];
const dentro = d => fs.readdirSync(d).filter(n => !n.startsWith('.')).map(n => path.join(d, n));

async function passa(da, verso, codice = P.nuovoCodice(), codiceRicevente = codice) {
  const inv = P.invia({ sorgente: N.sorgente(da, 'Prova'), relay, codice });
  const ric = P.ricevi({ relay, codice: codiceRicevente, dispositivo: 'B', apri: info => N.destinazione(info, {
    campagne: dentro(verso), nuove: verso, nomeLibero, pulisciNome: x => x, cestino: async d => { cestinati.push(d); fs.rmSync(d, { recursive: true }); } }) });
  try { const [r] = await Promise.all([ric.fine, inv.fine]); return r; } finally { inv.annulla(); ric.annulla(); }
}

try {
  const a = path.join(A, 'Prova');
  scrivi(a, 'campagna.json', JSON.stringify({ nome: 'Prova' }));
  scrivi(a, 'data/board.json', '{"scenes":[1]}');
  scrivi(a, 'data/invito.chiave', 'a'.repeat(64));
  scrivi(a, 'assets/grande.bin', crypto.randomBytes(3 * 1024 * 1024 + 123));
  scrivi(a, 'assets/vuoto.txt', '');
  scrivi(a, 'backup/vecchio/x.json', 'resta qui');
  scrivi(a, '.nascosto', 'no');

  let r = await passa(a, B);
  const b = r.path;
  assert.equal(r.confermato, true); assert.equal(r.aggiornata, false);
  assert.ok(fs.readFileSync(path.join(b, 'assets/grande.bin')).equals(fs.readFileSync(path.join(a, 'assets/grande.bin'))));
  assert.ok(!fs.existsSync(path.join(b, 'backup')) && !fs.existsSync(path.join(b, '.nascosto')));
  assert.ok(N.testimone(a).passata, 'chi manda resta bloccato'); assert.equal(N.testimone(b).passata, null);
  console.log('andata: ok', r.file, 'file,', r.byte, 'byte');

  await assert.rejects(passa(a, B), /già passata/);
  console.log('una campagna passata non si ripassa: ok');

  scrivi(b, 'data/board.json', '{"scenes":[1,2]}');
  r = await passa(b, A);
  assert.equal(r.aggiornata, true); assert.equal(r.path, a); assert.equal(r.file, 1, 'solo il file cambiato');
  assert.equal(fs.readFileSync(path.join(a, 'data/board.json'), 'utf8'), '{"scenes":[1,2]}');
  assert.equal(fs.readFileSync(path.join(a, 'backup/vecchio/x.json'), 'utf8'), 'resta qui');
  assert.equal(cestinati.length, 1); assert.equal(dentro(A).length, 1);
  console.log('ritorno, solo il file cambiato: ok');

  // B riprende a forza la sua copia vecchia e la modifica: quando torna da A, non la sovrascrive
  N.riprendi(b); scrivi(b, 'data/board.json', '{"scenes":["di B"]}');
  r = await passa(a, B);
  assert.notEqual(r.path, b);
  assert.equal(fs.readFileSync(path.join(b, 'data/board.json'), 'utf8'), '{"scenes":["di B"]}');
  console.log('versioni diverse restano tutte e due: ok');

  const sbagliato = passa(r.path, A, P.nuovoCodice(), P.nuovoCodice());
  await assert.rejects(sbagliato, /Non trovo nessuno/);
  assert.equal(N.testimone(r.path).passata, null); assert.deepEqual(fs.readdirSync(A), ['Prova']);
  console.log('codice sbagliato: ok');
} finally {
  finto.kill(); fs.rmSync(base, { recursive: true, force: true });
}
process.exit(0);
