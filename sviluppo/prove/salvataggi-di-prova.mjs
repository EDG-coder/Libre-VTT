#!/usr/bin/env node
// I salvataggi e i limiti del server di gioco, contro quello vero (tutto su questo computer):
//   - con modifiche continue il mondo arriva e si salva lo stesso, senza aspettare una pausa
//   - quello che aspettava di essere salvato si scrive anche se il server viene spento subito dopo
//   - un file rovinato si mette da parte e il master lo viene a sapere
//   - una lettera accentata spezzata in due pacchetti arriva intera
//   - un giocatore non può riempire la campagna di schede, disegni o segnalini
//
//   node sviluppo/prove/salvataggi-di-prova.mjs [server/game-server.js]
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FILE = path.resolve(process.argv[2] || 'server/game-server.js');
const PORTA = 4600 + Math.floor(Math.random() * 300), LINK = PORTA + 1000;
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-salva-')), MONDO = path.join(DATI, 'world.json');
const INVITO = 'ab'.repeat(16);
fs.writeFileSync(path.join(DATI, 'invito.segreto'), INVITO);
fs.writeFileSync(path.join(DATI, 'session.json'), '{"approval":false}');
const pausa = ms => new Promise(r => setTimeout(r, ms));
let male = 0;
const esito = (ok, cosa, extra = '') => { if (!ok) male++; console.log((ok ? 'OK    ' : 'MALE  ') + cosa + (ok ? '' : ' ' + extra)); };

let srv;
async function accendi() {
  srv = spawn(process.execPath, [FILE, 'host'], { stdio: 'ignore', env: { ...process.env, PORT: String(PORTA), LINK_PORT: String(LINK), DATA_DIR: DATI, LINK_ID_FILE: path.join(DATI, 'link.id') } });
  for (let i = 0; i < 50; i++) { await pausa(100); try { const r = await fetch(`http://127.0.0.1:${PORTA}/api/state`); if (r.ok) return; } catch {} }
}
const spegni = () => new Promise(r => { srv.once('exit', r); srv.kill('SIGTERM'); });
async function master() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORTA}/ws`), M = { m: [], fa: (op, o = {}) => ws.send(JSON.stringify({ t: 'intent', op, ...o })), chiudi: () => ws.close() };
  await new Promise(r => { ws.onopen = r; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'beat') ws.send('{"t":"pong"}'); else M.m.push(m); };
  ws.send(JSON.stringify({ t: 'hello', token: 'aa'.repeat(12), name: 'Master', delta: 1 }));
  await pausa(300);
  return M;
}
async function giocatore() {
  const G = { m: [] }; let resto = '';
  const s = G.s = net.connect(LINK, '127.0.0.1'); s.setEncoding('utf8'); s.on('error', () => {});
  s.on('data', d => { resto += d; for (let i; (i = resto.indexOf('\n')) >= 0; resto = resto.slice(i + 1)) { const m = JSON.parse(resto.slice(0, i)); if (m.t === 'beat') s.write('{"t":"pong"}\n'); else G.m.push(m); } });
  G.fa = (op, o = {}) => s.write(JSON.stringify({ t: 'intent', op, ...o }) + '\n');
  G.no = () => G.m.filter(x => x.t === 'denied');
  await pausa(100);
  s.write(JSON.stringify({ t: 'hello', name: 'Bruna', invito: INVITO, client: 'prova' }) + '\n');
  await pausa(300);
  return G;
}
const mondo = () => JSON.parse(fs.readFileSync(MONDO, 'utf8'));

await accendi();
let M = await master();
M.fa('board', { board: { scenes: [{ id: 's1', name: 'Prova', photos: [{ id: 'tk1', name: 'Orco', l: 0, t: 0, w: 50, h: 50 }] }], active: 's1', publicScene: 's1' } });
const G = await giocatore();
await pausa(700);

// modifiche una dietro l'altra, per 6 secondi: né gli altri né il disco devono aspettare la fine
G.m.length = 0; const prima = fs.statSync(MONDO).mtimeMs, da = Date.now();
for (let i = 0; Date.now() - da < 6000; i++) { M.fa('token.move', { scene: 's1', id: 'tk1', pos: { l: i, t: 5 } }); await pausa(20); }
const arrivati = G.m.filter(x => x.t === 'world' || x.t === 'delta').length;
esito(arrivati >= 20, 'con modifiche continue il giocatore vede il movimento', 'aggiornamenti: ' + arrivati);
esito(fs.statSync(MONDO).mtimeMs > prima, 'e la campagna si salva');

// una «é» divisa fra due pacchetti
const riga = Buffer.from(JSON.stringify({ t: 'intent', op: 'chat', text: 'perché no' }) + '\n'), k = riga.indexOf(Buffer.from('é')) + 1;
G.s.write(riga.subarray(0, k)); await pausa(80); G.s.write(riga.subarray(k)); await pausa(300);
esito(M.m.some(x => x.t === 'chat' && x.msg.text === 'perché no'), 'una lettera accentata spezzata arriva intera', JSON.stringify(M.m.at(-1)).slice(0, 200));

// i limiti di un giocatore; il master non ne ha
for (let i = 0; i < 70; i++) G.fa('sheet.add', { sheet: { id: 'g' + i, name: 'S' + i, f: { x: 'a' } } });
await pausa(500);
esito(G.no().length === 10, 'un giocatore si ferma a 60 schede', 'no ricevuti: ' + G.no().length);
G.m.length = 0;
for (let i = 0; i < 20; i++) { G.fa('sheet.save', { id: 'g' + i, f: { x: 'a'.repeat(290000) } }); await pausa(20); }
await pausa(800);
const peso = JSON.stringify(mondo().sheets).length;
esito(G.no().length > 0 && peso < 4.5 * 1024 * 1024, 'e a un peso totale', 'peso ' + peso);
G.m.length = 0;
G.fa('sheet.save', { id: 'g0', f: { x: 'corto' } }); await pausa(300);
esito(!G.no().length, 'ma può sempre alleggerirle');
for (let i = 0; i < 70; i++) M.fa('sheet.add', { sheet: { id: 'm' + i, name: 'M' + i, f: {} } });
await pausa(300);
G.m.length = 0;
for (let i = 0; i < 20; i++) { G.fa('token.add', { scene: 's1', token: { l: 0, t: 0, w: 9, h: 9, shape: { t: 'path', d: 'M0 0' + 'L1 1'.repeat(49000) } } }); await pausa(20); }
await pausa(800);
esito(G.no().length > 0 && G.no().length < 10, 'i disegni di un giocatore hanno un tetto', 'no ricevuti: ' + G.no().length);
esito(mondo().sheets.filter(s => s.id[0] === 'm').length === 70, 'il master non ha limiti di schede');

// spento subito dopo una modifica
M.fa('notes.save', { text: 'ultima cosa' }); await pausa(60);
await spegni();
esito((mondo().notes || {}).text === 'ultima cosa', 'spegnendo si salva quello che era in attesa');

// il file rovinato
const intero = fs.readFileSync(MONDO), meta = intero.subarray(0, intero.length >> 1);
fs.writeFileSync(MONDO, meta);
await accendi(); M = await master();
const copia = fs.readdirSync(DATI).find(f => f.startsWith('world.rovinato-'));
esito(!!copia && fs.readFileSync(path.join(DATI, copia)).equals(meta), 'un file rovinato si mette da parte com\'è');
esito(M.m.some(x => x.t === 'notice' && /rovinato/.test(x.text)), 'e il master lo viene a sapere');
await spegni();

console.log(male ? `${male} cose non vanno` : 'tutto a posto');
process.exit(male ? 1 : 0);
