#!/usr/bin/env node
// Prova le righe compresse del tubo: chi dice «z: 1» nel saluto riceve le righe lunghe come «~…» (deflate in base64),
// chi non lo dice le riceve come sempre; il ponte («join») le apre e al suo browser arriva JSON normale.
//
//   node sviluppo/prove/compressione-di-prova.mjs [server/game-server.js]
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import zlib from 'node:zlib';
const FILE = path.resolve(process.argv[2] || 'server/game-server.js');
const P = 5000 + Math.floor(Math.random() * 300), L = P + 1000, PJ = P + 400;
const D1 = fs.mkdtempSync(path.join(os.tmpdir(), 'h-')), D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'j-'));
const pausa = ms => new Promise(r => setTimeout(r, ms));
const avvia = (modo, env) => { const p = spawn(process.execPath, [FILE, modo], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); p.err = ''; p.stderr.on('data', d => p.err += d); return p; };
let falliti = 0;
const ok = (c, t) => { console.log((c ? 'OK   ' : 'FAIL ') + t); if (!c) falliti++; };

const h = avvia('host', { PORT: String(P), LINK_PORT: String(L), DATA_DIR: D1, LINK_ID_FILE: path.join(D1, 'id') });
for (let i = 0; i < 50; i++) { await pausa(100); try { if ((await fetch(`http://127.0.0.1:${P}/api/state`)).ok) break; } catch {} }
const apri = async (porta, chi, log) => { const w = new WebSocket(`ws://127.0.0.1:${porta}/ws`); await new Promise(r => w.onopen = r); w.onmessage = e => log.push(e.data); return m => w.send(JSON.stringify(m)); };
const logM = [], M = await apri(P, 'M', logM);
M({ t: 'hello', token: 'aa'.repeat(12), name: 'Master', delta: 1 });
await pausa(300);
// una scena con tanti segnalini: il mondo diventa grosso e ripetitivo
const photos = Array.from({ length: 300 }, (_, i) => ({ id: 't' + i, l: i, t: i, w: 5, h: 5, name: 'Segnalino numero ' + i }));
M({ t: 'intent', op: 'board', board: { scenes: [{ id: 's', name: 'S', photos }], active: 's' } });
await pausa(500);

// un giocatore del tubo, a mano: con e senza «z»
async function tubo(z, nome, tk) {
  const righe = []; let buf = '';
  const s = net.connect(L, '127.0.0.1'); await new Promise(r => s.on('connect', r));
  s.on('data', d => { buf += d.toString(); let i; while ((i = buf.indexOf('\n')) >= 0) { righe.push(buf.slice(0, i)); buf = buf.slice(i + 1); } });
  s.write(JSON.stringify({ t: 'hello', token: tk.repeat(12), name: nome, delta: 1, z: z ? 1 : undefined }) + '\n');
  await pausa(600);
  const st = await (await fetch(`http://127.0.0.1:${P}/api/state`)).json();
  const r = st.roster.find(x => x.name === nome);
  if (r) await fetch(`http://127.0.0.1:${P}/api/mod`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: r.token, action: 'approve' }) });
  await pausa(900);
  s.destroy();
  return righe;
}
const conZ = await tubo(true, 'ZetaUno', 'bb'), senzaZ = await tubo(false, 'Pianoo', 'cc');
const zip = conZ.filter(l => l[0] === '~'), piane = senzaZ.filter(l => l[0] === '{');
ok(zip.length > 0, `chi chiede z riceve righe compresse (${zip.length})`);
ok(senzaZ.every(l => l[0] === '{'), 'chi non lo chiede riceve solo JSON');
let aperte = 0, grezzo = 0, compresso = 0;
for (const l of zip) { try { const t = zlib.inflateRawSync(Buffer.from(l.slice(1), 'base64')).toString(); JSON.parse(t); aperte++; grezzo += t.length; compresso += l.length; } catch {} }
ok(aperte === zip.length, 'tutte le righe compresse si aprono e sono JSON');
const grosso = senzaZ.reduce((n, l) => n + l.length, 0), grossoZ = conZ.reduce((n, l) => n + l.length, 0);
console.log(`     byte ricevuti: senza z ${grosso}, con z ${grossoZ} (${(grosso / Math.max(1, grossoZ)).toFixed(1)}×)`);
ok(grossoZ < grosso * 0.6, 'con z si ricevono molti meno byte');

// il ponte: il suo browser vede JSON normale anche se il tubo è compresso
const j = avvia('join', { PORT: String(PJ), LINK_PORT: String(L), DATA_DIR: D2, LINK_ID_FILE: path.join(D2, 'id') });
for (let i = 0; i < 50; i++) { await pausa(100); try { if ((await fetch(`http://127.0.0.1:${PJ}/api/state`)).ok) break; } catch {} }
await pausa(1500);
const logG = [], G = await apri(PJ, 'G', logG);
G({ t: 'hello', token: 'dd'.repeat(12), name: 'Gino', delta: 1 });
await pausa(800);
const st = await (await fetch(`http://127.0.0.1:${P}/api/state`)).json();
const gi = st.roster.find(r => r.name === 'Gino');
await fetch(`http://127.0.0.1:${P}/api/mod`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: gi.token, action: 'approve' }) });
await pausa(1000);
const mondo = logG.map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
ok(logG.every(x => x[0] === '{'), 'al browser del ponte arriva solo JSON normale');
const tutto = logG.join('\n');
ok(tutto.includes('Segnalino numero 299'), 'il mondo arriva intero al giocatore del ponte');
h.kill(); j.kill();
if (h.err || j.err) console.log('STDERR', h.err, j.err);
console.log(falliti ? `${falliti} prove FALLITE` : 'Tutte le prove sono andate bene.');
process.exit(falliti ? 1 : 0);
