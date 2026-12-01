#!/usr/bin/env node
// Una partita di prova contro il server di gioco: il master dal browser di questo computer (WebSocket) e un
// giocatore dal tubo (TCP, come uffa-link). Scrive, una riga per messaggio, quello che ricevono, con tempi, numeri
// casuali e gettoni sostituiti: così due versioni si confrontano con diff.
//
//   node sviluppo/prove/partita-di-prova.mjs server/game-server.js > nuova.txt
//   git show main:server/game-server.js > server/vecchio.js     (accanto agli altri file, che richiede)
//   node sviluppo/prove/partita-di-prova.mjs server/vecchio.js > vecchia.txt && diff vecchia.txt nuova.txt
//
// Si usa quando si toccano le regole (condiviso/motore-partita.js) senza voler cambiare il comportamento.
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FILE = path.resolve(process.argv[2]);
const PORTA = 4600 + Math.floor(Math.random() * 300), LINK = PORTA + 1000;
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-gs-'));
fs.writeFileSync(path.join(DATI, 'invito.segreto'), 'ab'.repeat(16));
const pausa = ms => new Promise(r => setTimeout(r, ms));
const srv = spawn(process.execPath, [FILE, 'host'], { env: { ...process.env, PORT: String(PORTA), LINK_PORT: String(LINK), DATA_DIR: DATI, LINK_ID_FILE: path.join(DATI, 'link.id'), CAMPAGNA_NOME: 'Prova' }, stdio: ['ignore', 'pipe', 'pipe'] });
let errori = '';
srv.stderr.on('data', d => { errori += d; });
srv.stdout.on('data', () => {});
for (let i = 0; i < 50; i++) { await pausa(100); try { const r = await fetch(`http://127.0.0.1:${PORTA}/api/state`); if (r.ok) break; } catch {} }

const log = [];
const scrivi = (chi, m) => log.push(chi + ' ' + JSON.stringify(m));
// master
const ws = new WebSocket(`ws://127.0.0.1:${PORTA}/ws`);
await new Promise(r => ws.onopen = r);
ws.onmessage = e => scrivi('M', JSON.parse(e.data));
const M = m => ws.send(JSON.stringify(m));
M({ t: 'hello', token: 'aa'.repeat(12), name: 'Master', delta: 1, client: 'prova' });
await pausa(300);
const nebbia = { on: true, x: 0, y: 0, cell: 100, cols: 4, rows: 4, cells: '1100110000000000' };
M({ t: 'intent', op: 'board', board: {
  scenes: [{ id: 'sc1', name: 'Bosco', bg: { url: 'assets/bosco.webp' }, photos: [
    { id: 'tk1', name: 'Eroe', l: 10, t: 10, w: 50, h: 50 },
    { id: 'tk2', name: 'Lupo nella nebbia', l: 310, t: 310, w: 50, h: 50 },
    { id: 'tk3', name: 'Nascosto', l: 20, t: 20, w: 50, h: 50, layer: 'hidden' }] },
    { id: 'sc2', name: 'Cripta segreta', photos: [] }],
  sheets: [{ id: 'sh1', name: 'Eroe', f: { pf: 10 } }, { id: 'sh2', name: 'Segreta del master', f: {} }],
  active: 'sc1' } });
M({ t: 'intent', op: 'fog.set', scene: 'sc1', fog: nebbia });
M({ t: 'intent', op: 'scene.show', id: 'sc1' });
await pausa(400);
// giocatore dal tubo
const g = net.connect(LINK, '127.0.0.1');
await new Promise(r => g.on('connect', r));
let buf = '';
g.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) scrivi('G', JSON.parse(l)); } });
const G = m => g.write(JSON.stringify(m) + '\n');
G({ t: 'peer', id: 'peer1234' });
G({ t: 'hello', token: 'bb'.repeat(12), name: 'Pippo', invito: 'ab'.repeat(16), delta: 1, client: 'prova' });
await pausa(400);
const statoP = await (await fetch(`http://127.0.0.1:${PORTA}/api/state`)).json();
const pip = statoP.roster.find(r => r.name === 'Pippo');
const api = (p, corpo) => fetch(`http://127.0.0.1:${PORTA}${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) }).then(r => r.json());
scrivi('P', await api('/api/mod', { token: pip.token, action: 'approve' }));
await pausa(400);
scrivi('P', await api('/api/perm', { token: pip.token, sheets: { sh1: 'rw' } }));
await pausa(300);
G({ t: 'intent', op: 'token.move', scene: 'sc1', id: 'tk3', pos: { l: 0, t: 0 } });
G({ t: 'intent', op: 'token.move', scene: 'sc1', id: 'tk2', pos: { l: 0, t: 0 } });
G({ t: 'intent', op: 'roll', expr: '2d6+3', label: 'Danni' });
G({ t: 'intent', op: 'chat', text: 'ciao a tutti' });
G({ t: 'intent', op: 'chat', text: 'solo per te', to: 'master' });
G({ t: 'intent', op: 'sheet.save', id: 'sh1', f: { pf: 7 } });
G({ t: 'intent', op: 'sheet.save', id: 'sh2', f: { pf: 1 } });
G({ t: 'intent', op: 'board', board: { scenes: [] } });
await pausa(300);
M({ t: 'intent', op: 'roll', expr: '1d20', label: 'Segreto', secret: true, cieco: true });
M({ t: 'intent', op: 'fog.set', scene: 'sc1', fog: { ...nebbia, cells: '1111111111111111' } });
await pausa(600);
// un'immagine caricata dal master e chiesta dal giocatore
const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
M({ t: 'intent', op: 'asset.put', id: 'up1', mime: 'image/png', name: 'x.png', data: png.toString('base64'), last: true });
await pausa(300);
const h = log.map(l => /"t":"asset.ok".*"hash":"([a-f0-9]{64})"/.exec(l)).filter(Boolean)[0];
if (h) G({ t: 'intent', op: 'asset.get', hash: h[1] });
await pausa(400);
scrivi('P', await api('/api/session', { locked: true }));
scrivi('P', await api('/api/kick', { token: pip.token }));
await pausa(300);
const stato = await (await fetch(`http://127.0.0.1:${PORTA}/api/state`)).json();
scrivi('S', { roster: stato.roster.map(r => [r.name, r.role, r.sheets]), players: stato.players.length, session: stato.session, chat: stato.chat.length, mode: stato.mode });
ws.close(); g.destroy();
await pausa(900);       // il salvataggio (500 ms)
const salvati = {};
for (const f of fs.readdirSync(DATI).sort()) { const p = path.join(DATI, f); if (fs.statSync(p).isFile()) salvati[f] = /\.json$/.test(f) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fs.readFileSync(p).length; }
salvati.assets = fs.readdirSync(path.join(DATI, 'assets')).sort();
scrivi('F', salvati);
srv.kill();
// rendere confrontabile: tempi, numeri casuali, gettoni nuovi
const gettoni = new Map();
// in ordine per chi riceve (tra due collegamenti l'ordine di arrivo può cambiare da una prova all'altra)
const chi = ['M', 'G', 'P', 'S', 'F'];
log.sort((x, y) => chi.indexOf(x[0]) - chi.indexOf(y[0]));
let testo = log.join('\n')
  .replace(/\b1[789]\d{11}\b/g, 'T')
  .replace(/"(id|q|d)":"[^"]*"/g, (m, k) => `"${k}":"X"`)
  .replace(/"(rolls|total|drop)":(\[[^\]]*\]|-?\d+)/g, '"$1":R')
  .replace(/"(firma|onFor|rtt|since|lastAt|t0)":("[^"]*"|-?\d+|null)/g, '"$1":X')
  .replace(/\b[a-f0-9]{24}\b/g, x => { if (!gettoni.has(x)) gettoni.set(x, 'TOK' + gettoni.size); return gettoni.get(x); })
  .replace(/"identita.chiave":\d+/, '"identita.chiave":64');
process.stdout.write(testo + '\n' + (errori ? '\nSTDERR:\n' + errori : ''));
fs.rmSync(DATI, { recursive: true, force: true });
