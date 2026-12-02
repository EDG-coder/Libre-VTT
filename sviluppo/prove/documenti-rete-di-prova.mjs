#!/usr/bin/env node
// Prova dei documenti condivisi contro il server di gioco: un master (WebSocket) e tre giocatori (tubo TCP, come uffa-link).
// Controlla chi vede cosa, chi può scrivere, gli aggiornamenti in tempo reale tra chi ha il documento aperto, i cursori,
// il cambio di condivisione, l'eliminazione e che dopo un riavvio del server i documenti ci siano ancora.
//   (prima:  cd sviluppo/strumenti/editor-documenti && npm install)      node sviluppo/prove/documenti-rete-di-prova.mjs
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const RADICE = path.resolve(QUI, '..', '..');
const req = createRequire(path.join(RADICE, 'sviluppo/strumenti/editor-documenti/package.json'));
let Y; try { Y = req('yjs'); } catch { console.error('Manca yjs: cd sviluppo/strumenti/editor-documenti && npm install'); process.exit(2); }
const PORTA = 4600 + Math.floor(Math.random() * 300), LINK = PORTA + 1000;
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-doc-'));
fs.writeFileSync(path.join(DATI, 'invito.segreto'), 'ab'.repeat(16));
const pausa = ms => new Promise(r => setTimeout(r, ms));
let esito = 0;
const ok = (c, m) => { if (!c) { console.error('✗', m); esito = 1; } else console.log('✓', m); };
let srv;
async function avvia() {
  srv = spawn(process.execPath, [path.join(RADICE, 'server/game-server.js'), 'host'], { env: { ...process.env, PORT: String(PORTA), LINK_PORT: String(LINK), DATA_DIR: DATI, LINK_ID_FILE: path.join(DATI, 'link.id'), CAMPAGNA_NOME: 'Prova' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', d => process.stderr.write(d));
  srv.stdout.on('data', () => {});
  for (let i = 0; i < 50; i++) { await pausa(100); try { const r = await fetch(`http://127.0.0.1:${PORTA}/api/state`); if (r.ok) return; } catch {} }
  throw new Error('il server non parte');
}
const api = (p, corpo) => fetch(`http://127.0.0.1:${PORTA}${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) }).then(r => r.json());

/** Un partecipante: tiene gli ultimi mondi e i messaggi «doc» ricevuti. */
function partecipante(nome, token, comeMaster) {
  const p = { nome, token, docs: { lista: [], persone: [] }, msg: [], mondo: null };
  const dentro = m => {
    if (m.t === 'world') { p.mondo = m.world; p.docs = m.world.docs || p.docs; }
    if (m.t === 'doc') p.msg.push(m);
    if (m.t === 'denied') p.msg.push(m);
  };
  p.connetti = async () => {
    if (comeMaster) {
      const ws = new WebSocket(`ws://127.0.0.1:${PORTA}/ws`);
      await new Promise(r => ws.onopen = r);
      ws.onmessage = e => dentro(JSON.parse(e.data));
      p.manda = m => ws.send(JSON.stringify(m));
      p.chiudi = () => ws.close();
      p.manda({ t: 'hello', token, name: nome, client: 'prova' });
    } else {
      const g = net.connect(LINK, '127.0.0.1');
      await new Promise(r => g.on('connect', r));
      let buf = '';
      g.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) dentro(JSON.parse(l)); } });
      p.manda = m => g.write(JSON.stringify(m) + '\n');
      p.chiudi = () => g.destroy();
      p.manda({ t: 'peer', id: 'peer' + nome.toLowerCase() });
      p.manda({ t: 'hello', token, name: nome, invito: 'ab'.repeat(16), client: 'prova' });
      await pausa(400);
      const stato = await (await fetch(`http://127.0.0.1:${PORTA}/api/state`)).json();
      const rec = stato.roster.find(r => r.name === nome);
      p.token = rec.token;                           // il gettone vero lo dà il server
      await api('/api/mod', { token: rec.token, action: 'approve' });
    }
    await pausa(500);
  };
  p.ultimo = (op, id) => [...p.msg].reverse().find(m => m.t === 'doc' && m.op === op && (!id || m.id === id));
  p.vede = id => !!p.docs.lista.find(d => d.id === id);
  p.dettaglio = id => p.docs.lista.find(d => d.id === id);
  return p;
}
const tok = n => n.repeat(12);
const M = partecipante('Master', tok('aa'), true), A = partecipante('Anna', tok('b1')), B = partecipante('Bruno', tok('b2')), C = partecipante('Carla', tok('b3'));

await avvia();
await M.connetti(); await A.connetti(); await B.connetti(); await C.connetti();
await pausa(300);

// ---- creazione e visibilità ----
M.manda({ t: 'intent', op: 'doc.create', id: 'dmaster001', title: 'Mappa del regno', vedi: 'tutti', modifica: [] });
A.manda({ t: 'intent', op: 'doc.create', id: 'danna00001', title: 'Diario di Anna', vedi: [B.token], modifica: [B.token] });
await pausa(600);
ok(A.vede('dmaster001') && B.vede('dmaster001') && C.vede('dmaster001'), 'un documento «per tutti» lo vedono tutti');
ok(A.dettaglio('dmaster001').puoi === 'r', 'ma nessuno lo può scrivere se il master non l\'ha deciso');
ok(A.vede('danna00001') && B.vede('danna00001'), 'Anna e il giocatore scelto vedono il documento di Anna');
ok(!C.vede('danna00001'), 'Carla, che non è stata scelta, non lo vede nemmeno nell\'elenco');
ok(M.vede('danna00001') && M.dettaglio('danna00001').puoi === 'o', 'il master vede tutto e ha i poteri del creatore');
ok(B.dettaglio('danna00001').puoi === 'rw', 'chi è tra quelli che modificano può scrivere');
ok(A.dettaglio('danna00001').puoi === 'o', 'Anna, che l\'ha creato, ha i poteri del creatore');
ok(typeof B.dettaglio('danna00001').vedi === 'string', 'chi non è il creatore non riceve l\'elenco dei gettoni scelti');
ok(Array.isArray(A.dettaglio('danna00001').vedi), 'il creatore riceve chi è stato scelto');
ok(JSON.stringify(C.mondo).indexOf('"u":') === -1, 'il testo dei documenti non finisce mai nel mondo');

// ---- apertura, scrittura in tempo reale, cursori ----
const docA = new Y.Doc(), docB = new Y.Doc();
A.manda({ t: 'intent', op: 'doc.open', id: 'danna00001', sv: Buffer.from(Y.encodeStateVector(docA)).toString('base64') });
B.manda({ t: 'intent', op: 'doc.open', id: 'danna00001', sv: Buffer.from(Y.encodeStateVector(docB)).toString('base64') });
await pausa(400);
ok(A.ultimo('state', 'danna00001') && B.ultimo('state', 'danna00001'), 'chi apre il documento riceve il suo stato');
docA.getText('t').insert(0, 'Caro diario, ');
const agg1 = Y.encodeStateAsUpdate(docA);
A.manda({ t: 'intent', op: 'doc.update', id: 'danna00001', u: Buffer.from(agg1).toString('base64') });
await pausa(300);
const uB = B.ultimo('u', 'danna00001');
ok(!!uB, 'chi ha il documento aperto riceve subito l\'aggiornamento');
if (uB) Y.applyUpdate(docB, new Uint8Array(Buffer.from(uB.u, 'base64')));
ok(docB.getText('t').toString() === 'Caro diario, ', 'e il testo è uguale');
// Bruno scrive nello stesso momento in un altro punto
docB.getText('t').insert(docB.getText('t').length, 'oggi...');
B.manda({ t: 'intent', op: 'doc.update', id: 'danna00001', u: Buffer.from(Y.encodeStateAsUpdate(docB, Y.encodeStateVector(docA))).toString('base64') });
await pausa(300);
const uA = A.ultimo('u', 'danna00001');
if (uA) Y.applyUpdate(docA, new Uint8Array(Buffer.from(uA.u, 'base64')));
ok(docA.getText('t').toString() === 'Caro diario, oggi...', 'la scrittura dell\'altro arriva anche a chi l\'aveva aperto per primo');
B.manda({ t: 'intent', op: 'doc.aw', id: 'danna00001', a: 'AAEC' });
await pausa(200);
ok(!!A.ultimo('aw', 'danna00001') && A.ultimo('aw', 'danna00001').from, 'il cursore di Bruno arriva ad Anna con il suo numero (non è lui a dire chi è)');
{
  const aw = A.ultimo('aw', 'danna00001') || {};
  ok(/^#[0-9a-f]{6}$/i.test(aw.colore || '') && aw.nome === 'Bruno', 'il cursore di Bruno porta il nome e il colore che gli dà il master');
  const mioA = A.docs.io || {}, mioB = B.docs.io || {};
  ok(/^#[0-9a-f]{6}$/i.test(mioA.colore || '') && mioA.colore !== mioB.colore, 'ognuno ha il suo colore, diverso dagli altri');
  ok(mioB.colore === aw.colore, 'e il colore del cursore è quello che Bruno vede come suo');
}

// ---- chi non può scrivere ----
const docM = new Y.Doc();
A.manda({ t: 'intent', op: 'doc.open', id: 'dmaster001' });
await pausa(300);
docM.getText('t').insert(0, 'Anna prova a scrivere');
A.manda({ t: 'intent', op: 'doc.update', id: 'dmaster001', u: Buffer.from(Y.encodeStateAsUpdate(docM)).toString('base64') });
await pausa(300);
ok(A.ultimo('puoi', 'dmaster001') && A.ultimo('puoi', 'dmaster001').puoi === 'r', 'Anna prova a scrivere nel documento del master: il server dice che può solo leggere');
M.manda({ t: 'intent', op: 'doc.open', id: 'dmaster001' }); await pausa(300);
const stM = M.ultimo('state', 'dmaster001');
ok(stM && !stM.u, 'e il documento del master è rimasto vuoto');

// ---- chi non lo vede non lo apre ----
C.manda({ t: 'intent', op: 'doc.open', id: 'danna00001' });
await pausa(300);
ok(C.ultimo('revoca', 'danna00001') && !C.ultimo('state', 'danna00001'), 'Carla non può aprire un documento che non vede');
C.manda({ t: 'intent', op: 'doc.update', id: 'danna00001', u: 'AAEC' });
await pausa(200);
ok(!A.ultimo('u', 'danna00001') || A.ultimo('u', 'danna00001').from !== 0, 'e nemmeno scrivere (niente arriva agli altri)');

// ---- titoli, condivisione ----
B.manda({ t: 'intent', op: 'doc.meta', id: 'danna00001', title: 'Rubato' });
await pausa(300);
ok(B.msg.some(m => m.t === 'denied' && m.op === 'doc.meta'), 'chi non è il creatore (né il master) non può cambiare titolo o condivisione');
M.manda({ t: 'intent', op: 'doc.meta', id: 'danna00001', title: 'Diario di Anna (letto dal master)', vedi: [B.token, C.token], modifica: [] });
await pausa(500);
ok(C.vede('danna00001') && C.dettaglio('danna00001').puoi === 'r', 'il master può cambiare la condivisione: Carla ora lo vede, in sola lettura');
ok(B.ultimo('puoi', 'danna00001') && B.ultimo('puoi', 'danna00001').puoi === 'r', 'chi stava scrivendo e perde il diritto, lo sa subito');
A.manda({ t: 'intent', op: 'doc.meta', id: 'danna00001', vedi: [], modifica: [] });
await pausa(500);
ok(!B.vede('danna00001') && !C.vede('danna00001'), 'il creatore lo ritira: gli altri non lo vedono più');
ok(!!B.ultimo('revoca', 'danna00001'), 'e a chi l\'aveva aperto il documento si chiude');

// ---- riavvio: i documenti restano ----
M.chiudi(); A.chiudi(); B.chiudi(); C.chiudi();
await pausa(300);
srv.kill('SIGTERM'); await pausa(800);
await avvia();
const M2 = partecipante('Master', tok('aa'), true);
await M2.connetti(); M2.manda({ t: 'sync' }); await pausa(600);
ok(M2.vede('danna00001') && M2.vede('dmaster001'), 'dopo il riavvio i documenti ci sono ancora');
M2.manda({ t: 'intent', op: 'doc.open', id: 'danna00001' }); await pausa(400);
const st = M2.ultimo('state', 'danna00001');
const letto = new Y.Doc(); if (st && st.u) Y.applyUpdate(letto, new Uint8Array(Buffer.from(st.u, 'base64')));
ok(letto.getText('t').toString() === 'Caro diario, oggi...', 'e il testo scritto è ancora lì');
M2.manda({ t: 'intent', op: 'doc.del', id: 'danna00001' }); await pausa(400);
ok(!M2.vede('danna00001'), 'il master elimina un documento');
M2.chiudi();
srv.kill('SIGTERM');
fs.rmSync(DATI, { recursive: true, force: true });
process.exit(esito);
