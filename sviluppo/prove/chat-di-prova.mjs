#!/usr/bin/env node
// La chat contro il server di gioco vero (tutto su questo computer): ora e autore li mette il master, «Parla come»,
// i messaggi falsificati (bloccati: li vedono solo il master e chi li ha mandati) e le foto profilo.
//
//   node sviluppo/prove/chat-di-prova.mjs [server/game-server.js]
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FILE = path.resolve(process.argv[2] || 'server/game-server.js');
const PORTA = 4600 + Math.floor(Math.random() * 300), LINK = PORTA + 1000;
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-chat-'));
const INVITO = 'ab'.repeat(16);
fs.writeFileSync(path.join(DATI, 'invito.segreto'), INVITO);
const pausa = ms => new Promise(r => setTimeout(r, ms));
const srv = spawn(process.execPath, [FILE, 'host'], { stdio: 'ignore', env: { ...process.env, PORT: String(PORTA), LINK_PORT: String(LINK), DATA_DIR: DATI, LINK_ID_FILE: path.join(DATI, 'link.id') } });
for (let i = 0; i < 50; i++) { await pausa(100); try { const r = await fetch(`http://127.0.0.1:${PORTA}/api/state`); if (r.ok) break; } catch {} }

let male = 0;
const esito = (ok, cosa, extra = '') => { if (!ok) male++; console.log((ok ? 'OK    ' : 'MALE  ') + cosa + (ok ? '' : ' ' + extra)); };
const api = (dove, corpo) => fetch(`http://127.0.0.1:${PORTA}${dove}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });

const ws = new WebSocket(`ws://127.0.0.1:${PORTA}/ws`);
const M = { m: [], fa: (op, o = {}) => ws.send(JSON.stringify({ t: 'intent', op, ...o })) };
await new Promise(r => { ws.onopen = r; });
ws.onmessage = e => M.m.push(JSON.parse(e.data));
ws.send(JSON.stringify({ t: 'hello', token: 'aa'.repeat(12), name: 'Master' }));
await pausa(300);

async function giocatore(nome, chi = {}, nuovo = true) {
  const g = { m: [] }; let resto = '';
  const s = net.connect({ port: LINK, host: '127.0.0.1' }); s.setEncoding('utf8'); s.on('error', () => {});
  s.on('data', d => { resto += d; for (let i; (i = resto.indexOf('\n')) >= 0; resto = resto.slice(i + 1)) { const x = JSON.parse(resto.slice(0, i)); if (x.t === 'beat') g.manda({ t: 'pong' }); else g.m.push(x); } });
  g.manda = o => s.write(JSON.stringify(o) + '\n');
  g.fa = (op, o = {}) => g.manda({ t: 'intent', op, ...o });
  g.manda({ t: 'peer', id: nome });
  g.manda({ t: 'hello', name: nome, invito: INVITO, client: 'prova', ...chi });
  g.chiudi = () => s.destroy();
  if (!nuovo) { await pausa(500); g.token = chi.token; return g; }
  await pausa(300);
  const token = M.m.filter(x => x.t === 'players').at(-1).list.find(x => x.name === nome).token;
  await api('/api/mod', { token, action: 'approve' });
  await pausa(300);
  g.token = token;
  g.you = g.m.find(x => x.t === 'welcome')?.you;
  return g;
}
const ari = await giocatore('Alessia'), bruno = await giocatore('Bruno');
M.fa('board', { board: { scenes: [{ id: 's1', name: 'Prova', photos: [] }], active: 's1', publicScene: 's1', sheets: [{ id: 'sh1', name: 'Ari', f: {} }, { id: 'sh2', name: 'Oste', f: {} }] } });
await pausa(300);
M.fa('perm.set', { token: ari.token, sheet: 'sh1', access: 'rw' });
await api('/api/perm', { token: ari.token, sheets: { sh1: 'rw' } });
await pausa(300);

const chatDi = g => g.m.filter(x => x.t === 'chat').map(x => x.msg);
const ultimo = (g, testo) => chatDi(g).filter(m => m.text === testo).at(-1);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

ari.fa('chat', { text: 'normale', ts: 5 }); await pausa(250);
let m = ultimo(bruno, 'normale');
esito(m && m.by === 'Alessia' && m.byId === ari.token && m.ts > 1e12, 'ora e autore li mette il master', JSON.stringify(m));

ari.fa('chat', { text: 'da Ari', come: 'sh1', faccia: PNG }); await pausa(250);
m = ultimo(bruno, 'da Ari');
esito(m && m.by === 'Ari' && m.byId === undefined && m.vero === undefined, 'gli altri vedono la scheda e non chi c\'è dietro', JSON.stringify(m));
m = ultimo(M, 'da Ari');
esito(m && m.vero === 'Alessia' && m.byId === ari.token, 'il master vede chi è davvero', JSON.stringify(m));
m = ultimo(ari, 'da Ari');
esito(m && m.byId === ari.token && m.vero === undefined, 'chi scrive riconosce il suo messaggio', JSON.stringify(m));
esito(bruno.m.filter(x => x.t === 'facce').at(-1)?.facce['sh:sh1'] === PNG, 'la faccia della scheda arriva a tutti');

for (const [testo, extra] of [['scheda altrui', { come: 'sh2' }], ['ID falsificato', { byId: bruno.token }]]) {
  ari.fa('chat', { text: testo, ...extra }); await pausa(250);
  const mm = ultimo(M, testo);
  esito(!ultimo(bruno, testo), testo + ': non arriva agli altri');
  esito(mm && mm.bloccato && mm.by === 'Alessia' && mm.byId === ari.token, testo + ': il master lo vede con il mittente vero', JSON.stringify(mm));
  esito(ultimo(ari, testo)?.bloccato && ari.m.some(x => x.t === 'notice') && M.m.some(x => x.t === 'notice'), testo + ': avvisati chi l\'ha mandato e il master');
  ari.m = ari.m.filter(x => x.t !== 'notice'); M.m = M.m.filter(x => x.t !== 'notice');
}
ari.fa('roll', { expr: '1d20', come: 'sh2' }); await pausa(250);
esito(!chatDi(bruno).some(x => x.kind === 'roll'), 'un tiro con la scheda di un altro non arriva agli altri');

// chi rientra (o ricarica) non riceve né i bloccati né i nomi veri
bruno.m = []; bruno.fa; bruno.manda({ t: 'sync' }); await pausa(300);
const storia = bruno.m.find(x => x.t === 'world' || x.t === 'welcome')?.world.chat || [];
esito(storia.length && !storia.some(x => x.bloccato || x.vero) && !storia.some(x => x.by === 'Ari' && x.byId), 'nemmeno nel mondo intero', JSON.stringify(storia));

ari.fa('foto.set', { foto: PNG }); await pausa(250);
let f = bruno.m.filter(x => x.t === 'facce').at(-1);
const chiave = Object.keys(f?.facce || {}).find(k => k.startsWith('u:'));
esito(!!chiave, 'la foto profilo arriva agli altri');
bruno.fa('foto.del', { chiave }); await pausa(250);
esito(bruno.m.some(x => x.t === 'denied'), 'un giocatore non toglie la foto di un altro');
ari.fa('foto.set', { foto: 'data:image/svg+xml;base64,PHN2Zz4=' }); await pausa(250);
esito(ari.m.some(x => x.t === 'denied' && x.op === 'foto.set'), 'solo immagini vere e piccole');
M.fa('foto.del', { chiave }); await pausa(250);
f = bruno.m.filter(x => x.t === 'facce').at(-1);
esito((f.via || []).includes(chiave), 'il master la toglie');

// un tiro segreto del master «come» una scheda che i giocatori non hanno: né nome né faccia
ari.m = []; bruno.m = [];
M.fa('roll', { expr: '1d20', secret: true, cieco: true, come: 'sh2', faccia: PNG }); await pausa(250);
const nasc = chatDi(bruno).at(-1);
esito(nasc?.hidden && nasc.by === 'Master' && !nasc.come && !String(nasc.f).startsWith('sh:'), 'il tiro segreto non dice «come chi»', JSON.stringify(nasc));
esito(!bruno.m.some(x => x.t === 'facce' && x.facce['sh:sh2']), 'né manda la faccia di quella scheda');
M.fa('chat', { text: 'sono qui', come: 'sh2' }); await pausa(250);
esito(bruno.m.some(x => x.t === 'facce' && x.facce['sh:sh2']), 'la faccia arriva quando parla a tutti');

// un giocatore con una scheda che si chiama come il master
M.fa('board', { board: { scenes: [{ id: 's1', name: 'Prova', photos: [] }], active: 's1', publicScene: 's1', sheets: [{ id: 'sh1', name: 'Ari', f: {} }, { id: 'sh2', name: 'Oste', f: {} }, { id: 'sh3', name: 'Il  MÀSTER', f: {} }, { id: 'sh4', name: 'bruno', f: {} }, { id: 'sh5', name: 'Alessia', f: {} }, { id: 'sh6', name: 'Master' + ' '.repeat(34) + 'x', f: {} }] } });
await pausa(300);
for (const sheet of ['sh3', 'sh4', 'sh5', 'sh6']) M.fa('perm.set', { token: ari.token, sheet, access: 'rw' });
await pausa(300);
bruno.m = [];
ari.fa('chat', { text: 'finto master', come: 'sh3' }); ari.fa('chat', { text: 'finto bruno', come: 'sh4' }); ari.fa('chat', { text: 'sono io', come: 'sh5' }); ari.fa('chat', { text: 'master lungo', come: 'sh6' }); await pausa(300);
esito(!ultimo(bruno, 'finto master') && !ultimo(bruno, 'finto bruno') && !ultimo(bruno, 'master lungo'), 'i nomi del master e di un altro non passano');
esito(ultimo(ari, 'finto master')?.bloccato?.motivo === 'nome', 'e chi scrive sa perché');
esito(ultimo(bruno, 'sono io')?.by === 'Alessia', 'il personaggio può chiamarsi come il suo giocatore');

// contano gli ID: un nome scritto nel messaggio non conta, il nome lo mette il master dal collegamento
ari.fa('chat', { text: 'nome scritto', by: 'Bruno', byId: ari.token }); await pausa(250);
esito(ultimo(bruno, 'nome scritto')?.by === 'Alessia', 'il nome scritto nel messaggio non conta');

// riconnessione: stesso gettone e firma, collegamento nuovo; la scheda resta sua
const you = ari.you;
ari.chiudi(); await pausa(300);
const ari2 = await giocatore('Alessia', { token: you.token, firma: you.firma }, false);
esito(ari2.m.find(x => x.t === 'welcome')?.you.token === ari.token, 'chi rientra ha lo stesso ID');
ari2.fa('chat', { text: 'sono tornata', byId: ari.token, come: 'sh1' }); await pausa(250);
esito(ultimo(bruno, 'sono tornata')?.by === 'Ari', 'dopo la riconnessione il messaggio passa, anche con la scheda', JSON.stringify(ultimo(ari2, 'sono tornata')));
ari2.fa('chat', { text: 'programma vecchio' }); await pausa(250);
esito(ultimo(bruno, 'programma vecchio')?.by === 'Alessia', 'chi non manda l\'ID (programma vecchio) non è accusato');

// un altro dispositivo, senza gettone: è una persona nuova, e passa con il suo ID
const carla = await giocatore('Carla');
carla.fa('chat', { text: 'da un altro dispositivo', byId: carla.token }); await pausa(250);
esito(ultimo(bruno, 'da un altro dispositivo')?.by === 'Carla', 'da un altro dispositivo passa con il suo ID');
carla.fa('chat', { text: 'con l ID di prima', byId: ari.token }); await pausa(250);
esito(!ultimo(bruno, 'con l ID di prima') && ultimo(carla, 'con l ID di prima')?.bloccato?.motivo === 'persona', 'con l\'ID di un altro è bloccato');

srv.kill();
console.log(male ? `\n${male} cose non tornano.` : '\nTutto a posto.');
process.exit(male ? 1 : 0);
