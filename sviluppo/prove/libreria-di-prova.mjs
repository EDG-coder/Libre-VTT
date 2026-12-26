// Prova della libreria dei pacchetti extra: costruisce il catalogo (quello del progetto più uno di stile e uno di
// suoni fatti qui), lo serve in locale e lo scarica con server/libreria.js. Controlla anche file manomessi,
// pacchetti non ammessi e la rimozione. Con «--servi» alla fine resta acceso il finto sito, per provare a mano:
//   node sviluppo/prove/libreria-di-prova.mjs --servi
//   LIBRE_SITO=http://127.0.0.1:4555 npm run app
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync, appendFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, dirname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { deflateSync, crc32 } from 'node:zlib';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { costruisciPacchetti } from '../sito-web/catalogo-pacchetti.mjs';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '../..');
const tmp = mkdtempSync(join(tmpdir(), 'libreria-'));
const sorgenti = join(tmp, 'sorgenti'), sito = join(tmp, 'sito');
cpSync(join(RADICE, 'catalogo-pacchetti'), sorgenti, { recursive: true });

// un suono (un «bip» in WAV) e un'immagine PNG a tinta unita, fatti qui
function wav(hz, sec) {
  const n = Math.round(22050 * sec), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(22050, 24); b.writeUInt32LE(44100, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * hz * 2 * Math.PI / 22050) * 9000 * (1 - i / n)), 44 + i * 2);
  return b;
}
function png(lato, colore) {
  const pezzo = (tipo, dati) => { const d = Buffer.concat([Buffer.from(tipo), dati]), o = Buffer.alloc(12 + dati.length); o.writeUInt32BE(dati.length, 0); d.copy(o, 4); o.writeUInt32BE(crc32(d), 8 + dati.length); return o; };
  const h = Buffer.alloc(13); h.writeUInt32BE(lato, 0); h.writeUInt32BE(lato, 4); h[8] = 8; h[9] = 6;
  const righe = [];
  for (let y = 0; y < lato; y++) { righe.push(Buffer.from([0])); for (let x = 0; x < lato; x++) righe.push(Buffer.from(Math.hypot(x - lato / 2, y - lato / 2) < lato * 0.45 ? [...colore, 255] : [0, 0, 0, 0])); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo('IHDR', h), pezzo('IDAT', deflateSync(Buffer.concat(righe))), pezzo('IEND', Buffer.alloc(0))]);
}
function finto(id, scheda, file) {
  mkdirSync(join(sorgenti, id), { recursive: true });
  writeFileSync(join(sorgenti, id, 'pacchetto.json'), JSON.stringify({ id, versione: '1', autore: 'prova', licenza: 'CC0 1.0', ...scheda }));
  for (const [n, d] of Object.entries(file)) writeFileSync(join(sorgenti, id, n), d);
}
finto('prova-suoni', { tipo: 'suoni', nome: { it: 'Suoni di prova', en: 'Test sounds' }, descrizione: { it: 'Due bip fatti dal programma di prova.', en: 'Two beeps made by the test script.' },
  contenuto: [{ tipo: 'effetto', file: 'bip.wav', nome: { it: 'Bip', en: 'Beep' } }, { tipo: 'musica', file: 'nota.wav', nome: { it: 'Nota lunga', en: 'Long note' } }] },
  { 'bip.wav': wav(880, 0.3), 'nota.wav': wav(330, 3) });
finto('prova-stile', { tipo: 'stile', nome: { it: 'Stile di prova', en: 'Test style' }, descrizione: { it: 'Un oggetto e un terreno a tinta unita.', en: 'One object and one plain terrain.' }, anteprima: 'bollo.png',
  contenuto: [{ tipo: 'oggetto', file: 'bollo.png', w: 2, nome: { it: 'Bollo rosso', en: 'Red dot' } }, { tipo: 'terreno', file: 'viola.png', scala: 2, nome: { it: 'Terra viola', en: 'Purple ground' } }] },
  { 'bollo.png': png(128, [200, 40, 40]), 'viola.png': png(128, [120, 80, 170]) });

costruisciPacchetti(RADICE, join(sito, 'pacchetti'), sorgenti);
const server = createServer((q, r) => {
  const f = normalize(join(sito, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
  let d; try { if (!f.startsWith(sito + sep)) throw 0; d = readFileSync(f); } catch { r.writeHead(404); return r.end('no'); }
  r.writeHead(200); r.end(d);
});
const SERVI = process.argv.includes('--servi');
await new Promise(ok => server.listen(SERVI ? 4555 : 0, '127.0.0.1', ok));
process.env.LIBRE_SITO = 'http://127.0.0.1:' + server.address().port;
process.env.LIBRE_LIBRERIA = join(tmp, 'computer');

const require = createRequire(import.meta.url);
const { creaZipDaVoci } = require('../../server/zip.js');
const L = require('../../server/libreria.js'), REGOLE = require('../../condiviso/pacchetti-regole.js');

let s = await L.stato();
assert.equal(s.errore, ''); const tutti = s.catalogo.map(p => p.id);
for (const id of ['prova-stile', 'prova-suoni']) assert.ok(tutti.includes(id));
for (const p of s.catalogo) await L.scarica(p.id);
assert.equal(L.installati().length, tutti.length);
assert.ok(L.file('prova-suoni', 'bip.wav') && existsSync(L.file('prova-suoni', 'bip.wav')));
for (const rel of ['../../etc/passwd', 'pacchetto.json', 'non-c-è.wav']) assert.equal(L.file('prova-suoni', rel), null);

// un file cambiato sul sito senza rifare il catalogo: non si tiene, e resta la copia di prima
appendFileSync(join(sito, 'pacchetti/prova-suoni/bip.wav'), Buffer.from([1]));
await assert.rejects(L.scarica('prova-suoni'));
assert.equal(L.installati().length, tutti.length);
const bip = readFileSync(join(sito, 'pacchetti/prova-suoni/bip.wav')); bip[50] ^= 1;
writeFileSync(join(sito, 'pacchetti/prova-suoni/bip.wav'), bip.subarray(0, bip.length - 1));      // stesso peso, altro contenuto
await assert.rejects(L.scarica('prova-suoni'), /non corrisponde/);

// cose che un pacchetto non può avere
const buono = s.catalogo.find(p => p.id === 'prova-suoni');
for (const male of [{ id: '../x' }, { licenza: '' }, { files: [{ ...buono.files[0], path: 'a.js' }] }, { files: [{ ...buono.files[0], path: '../a.wav' }] },
  { files: [{ ...buono.files[0], path: 'a.svg' }] }, { contenuto: [] }, { tipo: 'plugin' }]) assert.throws(() => REGOLE.voce({ ...buono, ...male }), JSON.stringify(male));

L.rimuovi('prova-stile');
assert.deepEqual(L.installati().map(p => p.id).sort(), tutti.filter(id => id !== 'prova-stile').sort());
assert.throws(() => L.rimuovi('..'));

// il comando dell'admin: aggiunge una mappa con autore e licenza, e senza --accetta o con indirizzi esterni no
const comando = join(RADICE, 'sviluppo/strumenti/pacchetti/aggiungi-mappa.mjs'), cartella = join(tmp, 'admin');
const prova = (file, altri = []) => spawnSync(process.execPath, [comando, file, '--pacchetto', 'comunita', '--nome', 'La torre', '--autore', 'Ada', '--cartella', cartella, ...altri], { encoding: 'utf8' });
const scena = url => { const f = join(tmp, 'x.libre-scena.zip'); creaZipDaVoci(f, [{ rel: 'scena.json', dati: () => Buffer.from(JSON.stringify({ formato: 'libre-vtt-scena', scena: { bg: { url } } })), mtime: new Date() }, { rel: 'immagini/a.png', dati: () => png(64, [1, 2, 3]), mtime: new Date() }]); return f; };
assert.notEqual(prova(scena('zip:immagini/a.png')).status, 0);
assert.notEqual(prova(scena('https://esempio.invalid/a.png'), ['--accetta']).status, 0);
const fatto = prova(scena('zip:immagini/a.png'), ['--accetta']);
assert.equal(fatto.status, 0, fatto.stderr);
const [nuova] = costruisciPacchetti(RADICE, join(tmp, 'sito-admin'), cartella);
assert.deepEqual([nuova.contenuto[0].autore, nuova.contenuto[0].licenza], ['Ada', 'CC BY 4.0']);
console.log('Libreria: tutto a posto.');

if (SERVI) {
  costruisciPacchetti(RADICE, join(sito, 'pacchetti'), sorgenti);      // di nuovo i file giusti
  console.log('Finto sito acceso su ' + process.env.LIBRE_SITO + ' (Ctrl+C per fermare)');
} else { server.close(); rmSync(tmp, { recursive: true, force: true }); }
