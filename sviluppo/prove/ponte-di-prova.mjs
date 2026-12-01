#!/usr/bin/env node
// Come partita-di-prova.mjs, ma il giocatore passa dal ponte («join»), collegato direttamente alla porta del tubo
// dell'host (senza uffa-link): il browser del giocatore parla con il suo ponte, il ponte con l'host.
//
//   node sviluppo/prove/ponte-di-prova.mjs server/game-server.js
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const FILE = path.resolve(process.argv[2]);
const P = 5000 + Math.floor(Math.random() * 300), L = P + 1000, PJ = P + 400;
const D1 = fs.mkdtempSync(path.join(os.tmpdir(), 'h-')), D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'j-'));
const pausa = ms => new Promise(r => setTimeout(r, ms));
const avvia = (modo, env) => { const p = spawn(process.execPath, [FILE, modo], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); p.err = ''; p.stderr.on('data', d => p.err += d); p.stdout.on('data', () => {}); return p; };
const h = avvia('host', { PORT: String(P), LINK_PORT: String(L), DATA_DIR: D1, LINK_ID_FILE: path.join(D1, 'id') });
for (let i = 0; i < 50; i++) { await pausa(100); try { if ((await fetch(`http://127.0.0.1:${P}/api/state`)).ok) break; } catch {} }
const log = [];
const apri = async (porta, chi) => { const w = new WebSocket(`ws://127.0.0.1:${porta}/ws`); await new Promise(r => w.onopen = r); w.onmessage = e => log.push(chi + ' ' + e.data); return m => w.send(JSON.stringify(m)); };
const M = await apri(P, 'M');
M({ t: 'hello', token: 'aa'.repeat(12), name: 'Master', delta: 1 });
await pausa(300);
M({ t: 'intent', op: 'board', board: { scenes: [{ id: 's', name: 'S', photos: [{ id: 't', l: 1, t: 1, w: 9, h: 9 }] }], active: 's' } });
await pausa(300);
// il ponte si accende dopo il master: così l'ordine dei collegamenti è sempre lo stesso
const j = avvia('join', { PORT: String(PJ), LINK_PORT: String(L), DATA_DIR: D2, LINK_ID_FILE: path.join(D2, 'id') });
for (let i = 0; i < 50; i++) { await pausa(100); try { if ((await fetch(`http://127.0.0.1:${PJ}/api/state`)).ok) break; } catch {} }
await pausa(1500);
const G = await apri(PJ, 'G');
G({ t: 'hello', token: 'cc'.repeat(12), name: 'Gino', delta: 1 });
await pausa(800);
const st = await (await fetch(`http://127.0.0.1:${P}/api/state`)).json();
const gi = st.roster.find(r => r.name === 'Gino');
await fetch(`http://127.0.0.1:${P}/api/mod`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: gi.token, action: 'approve' }) });
await pausa(800);
G({ t: 'intent', op: 'chat', text: 'dal ponte' });
await pausa(500);
const sj = await (await fetch(`http://127.0.0.1:${PJ}/api/state`)).json();
log.push('J ' + JSON.stringify({ mode: sj.mode, players: sj.players.length }));
h.kill(); j.kill();
const g = new Map();
log.sort((x, y) => 'MGJ'.indexOf(x[0]) - 'MGJ'.indexOf(y[0]));
console.log(log.join('\n').replace(/\b1[789]\d{11}\b/g, 'T').replace(/"(id|q|d|firma|ora|onFor|rtt|since)":("[^"]*"|-?\d+|null)/g, '"$1":X').replace(/\b[a-f0-9]{24}\b/g, x => { if (!g.has(x)) g.set(x, 'TOK' + g.size); return g.get(x); }));
if (h.err || j.err) console.log('STDERR', h.err, j.err);
