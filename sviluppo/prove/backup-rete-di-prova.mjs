#!/usr/bin/env node
// Prova del ripristino di un backup con la partita in rete: il server di gioco (game-server.js) tiene il mondo in
// memoria; dopo il ripristino il master gli chiede «mondo.ricarica» e tutti rivedono la campagna com'era.
//   node sviluppo/prove/backup-rete-di-prova.mjs
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const B = require('../../condiviso/backup-campagna.js');
const { cartella } = require('../../server/backup-nodo.js');
const PORTA = 4600 + Math.floor(Math.random() * 300);
const CAMP = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-bk-')), DATI = path.join(CAMP, 'data');
fs.mkdirSync(DATI, { recursive: true });
fs.writeFileSync(path.join(DATI, 'invito.segreto'), 'ab'.repeat(16));
const pausa = ms => new Promise(r => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/game-server.js', 'host'], { env: { ...process.env, PORT: String(PORTA), LINK_PORT: String(PORTA + 1000), DATA_DIR: DATI, LINK_ID_FILE: path.join(DATI, 'link.id'), CAMPAGNA_NOME: 'Prova' }, stdio: ['ignore', 'pipe', 'pipe'] });
let errori = ''; srv.stderr.on('data', d => { errori += d; }); srv.stdout.on('data', () => {});
for (let i = 0; i < 50; i++) { await pausa(100); try { const r = await fetch(`http://127.0.0.1:${PORTA}/api/state`); if (r.ok) break; } catch {} }
try {
  let mondo = null;
  const ws = new WebSocket(`ws://127.0.0.1:${PORTA}/ws`); await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'world') mondo = m.world; };
  const M = m => ws.send(JSON.stringify(m));
  M({ t: 'hello', token: 'aa'.repeat(12), name: 'Master', delta: 0, client: 'prova' });
  await pausa(300);
  const scene = n => Array.from({ length: n }, (_, i) => ({ id: 'sc' + i, name: 'Scena ' + i, photos: [] }));
  M({ t: 'intent', op: 'board', board: { scenes: scene(5), sheets: [{ id: 'sh1', name: 'Eroe', f: {} }], active: 'sc0' } });
  await pausa(1200);
  assert.equal(mondo.scenes.length, 5, 'il mondo ha 5 scene');
  const C = cartella(CAMP);
  const r = await B.crea(C, { tipo: 'manuale', nome: 'Buona' });
  assert.equal(r.fatto, true); assert.equal(r.backup.scene, 5);
  // il mondo si rovina: restano 2 scene
  M({ t: 'intent', op: 'board', board: { scenes: scene(2), sheets: [], active: 'sc0' } });
  await pausa(1200);
  assert.equal(mondo.scenes.length, 2, 'il mondo si è ridotto a 2 scene');
  // ripristino + «mondo.ricarica» (lo manda la pagina del master)
  await B.ripristina(C, r.backup.id);
  M({ t: 'mondo.ricarica' });
  await pausa(800);
  assert.equal(mondo.scenes.length, 5, 'dopo il ripristino il mondo torna a 5 scene');
  await pausa(900);                                           // e il salvataggio del server non rimette la copia vecchia
  assert.equal(JSON.parse(fs.readFileSync(path.join(DATI, 'world.json'), 'utf8')).scenes.length, 5, 'world.json resta a 5 scene');
  // chi non è master non può farlo
  const g = new WebSocket(`ws://127.0.0.1:${PORTA}/ws`); await new Promise(r2 => g.onopen = r2);
  g.send(JSON.stringify({ t: 'hello', token: 'cc'.repeat(12), name: 'Pippo', invito: 'ab'.repeat(16), delta: 0, client: 'prova' })); await pausa(300);
  fs.writeFileSync(path.join(DATI, 'world.json'), JSON.stringify({ scenes: scene(1), sheets: [] }));
  g.send(JSON.stringify({ t: 'mondo.ricarica' })); await pausa(500);
  M({ t: 'intent', op: 'scene.show', id: 'sc1' }); await pausa(900);
  assert.equal(mondo.scenes.length, 5, 'un giocatore non può far ricaricare il mondo');
  console.log('ok: ripristino in rete (il mondo del server torna com\'era nel backup; solo il master può chiederlo)');
} finally { srv.kill(); fs.rmSync(CAMP, { recursive: true, force: true }); if (errori.trim()) console.error(errori.slice(0, 500)); }
