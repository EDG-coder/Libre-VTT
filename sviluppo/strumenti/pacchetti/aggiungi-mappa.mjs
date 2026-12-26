// Aggiunge una mappa (ricevuta sul Discord, o fatta da noi) a un pacchetto di catalogo-pacchetti/.
//
//   node sviluppo/strumenti/pacchetti/aggiungi-mappa.mjs mappa.libre-scena.zip \
//     --pacchetto mappe-della-comunita --nome "La torre" --nome-en "The tower" --autore "Nome" --accetta
//
// --accetta    l'autore ha detto che la mappa è sua (o può condividerla) e accetta la licenza
// --licenza    di norma «CC BY 4.0»          --anteprima  un'immagine sua (se manca si usa lo sfondo della scena)
// --cartella   dove stanno i pacchetti (per le prove)
// Il pacchetto si crea se non c'è, e la sua versione aumenta. Poi: guardare la mappa, commit, e «Sito web».
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(import.meta.url);
const REGOLE = require(join(RADICE, 'condiviso/pacchetti-regole.js'));
const { estraiZip, creaZipDaVoci, elenca } = require(join(RADICE, 'server/zip.js'));

const esci = t => { console.error(t); process.exit(1); };
const argomenti = process.argv.slice(2), scelte = {}, liberi = [];
for (let i = 0; i < argomenti.length; i++) {
  const a = argomenti[i];
  if (a === '--accetta') scelte.accetta = true; else if (a.startsWith('--')) scelte[a.slice(2)] = argomenti[++i]; else liberi.push(a);
}
const [sorgente] = liberi;
const { pacchetto, nome, autore } = scelte, licenza = scelte.licenza || 'CC BY 4.0';
if (!sorgente || !pacchetto || !nome || !autore) esci('Servono: il file, --pacchetto, --nome e --autore (vedi l\'inizio di questo script).');
if (!scelte.accetta) esci('Aggiungi --accetta solo se l\'autore ha confermato che la mappa è sua (o può condividerla) e accetta la licenza «' + licenza + '».');
if (!REGOLE.idValido(pacchetto)) esci('Nome del pacchetto non valido: minuscole, numeri e trattini.');
const est = /\.libre-scena\.zip$/i.test(sorgente) ? '.libre-scena.zip' : /\.dd2vtt$/i.test(sorgente) ? '.dd2vtt' : esci('Serve un .libre-scena.zip o un .dd2vtt.');

const slug = nome.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'mappa';
const cartella = join(scelte.cartella || join(RADICE, 'catalogo-pacchetti'), pacchetto);
const scheda = join(cartella, 'pacchetto.json');
const j = existsSync(scheda) ? JSON.parse(readFileSync(scheda, 'utf8')) : {
  id: pacchetto, tipo: 'mappe', versione: '0', nome: { it: 'Mappe della comunità', en: 'Community maps' },
  descrizione: { it: 'Mappe pubblicate dai giocatori sul Discord di LIBRE VTT.', en: 'Maps shared by players on the LIBRE VTT Discord.' },
  autore: 'Comunità LIBRE VTT', licenza, contenuto: []
};
if (j.tipo !== 'mappe') esci('Quel pacchetto non è di mappe.');
if (j.contenuto.some(c => c.file === slug + est)) esci('Nel pacchetto c\'è già una mappa con questo nome.');
mkdirSync(cartella, { recursive: true });

let anteprima = null, estAnteprima = '';
if (est === '.dd2vtt') {
  const d = JSON.parse(readFileSync(sorgente, 'utf8'));
  if (d.image) { anteprima = Buffer.from(d.image, 'base64'); estAnteprima = '.png'; }
  if (d.libre_segreti) delete d.libre_segreti;
  writeFileSync(join(cartella, slug + est), JSON.stringify(d));
} else {
  const tmp = mkdtempSync(join(tmpdir(), 'mappa-'));
  try {
    await estraiZip(sorgente, tmp, { maxByte: 100 * 1024 * 1024, maxVoci: 500 });
    const file = elenca(tmp).map(f => typeof f === 'string' ? f : f.rel);
    if (!file.includes('scena.json')) esci('Non è una scena di LIBRE VTT: manca scena.json.');
    const testa = JSON.parse(readFileSync(join(tmp, 'scena.json'), 'utf8'));
    const schede = existsSync(join(tmp, 'schede.json')) ? JSON.parse(readFileSync(join(tmp, 'schede.json'), 'utf8')) : [];
    // una scena può puntare a immagini in rete: chi la apre le chiederebbe a un sito sconosciuto
    (function giro(v) { if (!v || typeof v !== 'object') return; for (const [k, x] of Object.entries(v)) { if (k === 'url' && typeof x === 'string' && x && !x.startsWith('zip:')) esci('La scena usa un indirizzo esterno (' + x.slice(0, 80) + '): non la aggiungo.'); giro(x); } })([testa, schede]);
    if (file.some(f => /\.svg$/i.test(f))) esci('La scena contiene un SVG: nei pacchetti non si mettono.');
    if (schede.length) console.log('ATTENZIONE: la scena porta ' + schede.length + ' schede: controlla che non abbiano testo dei manuali ufficiali.');
    // senza schede il sistema di gioco non conta: si toglie, se no chi ne usa un altro vede un avviso
    else delete testa.sistema;
    writeFileSync(join(tmp, 'scena.json'), JSON.stringify(testa, null, 1));
    const sfondo = String(testa.scena && testa.scena.bg && testa.scena.bg.url || '').replace(/^zip:/, '');
    if (/^immagini\/[\w.-]+\.(png|webp|jpe?g)$/i.test(sfondo) && existsSync(join(tmp, sfondo))) { anteprima = readFileSync(join(tmp, sfondo)); estAnteprima = extname(sfondo).toLowerCase(); }
    const data = new Date('2024-01-01T00:00:00Z');
    creaZipDaVoci(join(cartella, slug + est), file.map(rel => ({ rel, dati: () => readFileSync(join(tmp, rel)), mtime: data })), { livello: 9 });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
if (scelte.anteprima) { anteprima = readFileSync(scelte.anteprima); estAnteprima = extname(scelte.anteprima).toLowerCase(); }

const voce = { tipo: 'mappa', file: slug + est, nome: { it: nome, en: scelte['nome-en'] || nome }, autore, licenza };
if (anteprima) { writeFileSync(join(cartella, slug + estAnteprima), anteprima); voce.anteprima = slug + estAnteprima; if (!j.anteprima) j.anteprima = voce.anteprima; }
j.contenuto.push(voce);
j.versione = String((parseInt(j.versione, 10) || 0) + 1);

// lo stesso controllo che farà il sito
const files = readdirSync(cartella).filter(f => f !== 'pacchetto.json' && !f.startsWith('.')).map(f => {
  const d = readFileSync(join(cartella, f));
  return { path: f, bytes: statSync(join(cartella, f)).size, sha256: createHash('sha256').update(d).digest('hex') };
});
try { REGOLE.voce({ ...j, files }); } catch (e) { esci(e.message); }
writeFileSync(scheda, JSON.stringify(j, null, 2) + '\n');
console.log('Aggiunta «' + nome + '» di ' + autore + ' a ' + basename(cartella) + ' (versione ' + j.versione + ').');
