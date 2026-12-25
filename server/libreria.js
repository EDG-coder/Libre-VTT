// ---------- Libreria dei pacchetti extra: scaricare, tenere sul computer, togliere ----------
// I pacchetti stanno sul sito (/pacchetti/); qui si scaricano su richiesta in una cartella dell'utente
// (LIBRE_LIBRERIA, la passa l'avviatore), fuori dalle campagne: valgono per tutte e funzionano senza internet.
// Ogni file si tiene solo se peso e impronta sono quelli del catalogo. Sono dati: niente viene mai eseguito.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const REGOLE = require('../condiviso/pacchetti-regole.js');

const amb = k => { const v = process.env['LIBRE_' + k]; return v !== undefined && v !== '' ? v : process.env['MYVTT_' + k]; };
const DIR = () => path.resolve(amb('LIBRERIA') || path.join(os.homedir(), '.libre-vtt', 'libreria'));
const SITO = () => String(amb('SITO') || 'https://libre-vtt.pages.dev').replace(/\/+$/, '');
const BASE = () => SITO() + '/pacchetti/';
const SCHEDA = 'pacchetto.json';

const progresso = new Map();              // id -> [scaricati, totale] dei download in corso

/** I pacchetti già sul computer. */
function installati() {
  let nomi = []; try { nomi = fs.readdirSync(DIR()); } catch { return []; }
  return nomi.filter(REGOLE.idValido).map(id => {
    try { const p = REGOLE.voce(JSON.parse(fs.readFileSync(path.join(DIR(), id, SCHEDA), 'utf8'))); return p.id === id ? p : null; }
    catch { return null; }
  }).filter(Boolean);
}

/** Scarica al più `max` byte. Niente reindirizzamenti: i file stanno dove dice il catalogo. */
async function prendi(url, max, suPezzo) {
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10 * 60 * 1000), cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const pezzi = []; let n = 0;
  for await (const c of r.body) {
    n += c.length;
    if (n > max) throw new Error('il file è più grande di quanto dice il catalogo');
    pezzi.push(c); if (suPezzo) suPezzo(c.length);
  }
  return Buffer.concat(pezzi);
}

async function catalogoRemoto() {
  return REGOLE.catalogo(JSON.parse((await prendi(BASE() + 'catalogo.json', 2 * 1024 * 1024)).toString('utf8')));
}

async function stato() {
  let catalogo = null, errore = '';
  try { catalogo = await catalogoRemoto(); } catch (e) { errore = (e && e.message) || 'errore sconosciuto'; }
  return { installati: installati(), catalogo, errore, base: BASE() };
}

async function scarica(id) {
  if (!REGOLE.idValido(id)) throw new Error('Pacchetto non valido');
  if (progresso.has(id)) throw new Error('Lo sto già scaricando');
  progresso.set(id, [0, 0]);
  const tmp = path.join(DIR(), '.scarico-' + id);
  try {
    const p = (await catalogoRemoto()).find(x => x.id === id);
    if (!p) throw new Error('Non è nel catalogo');
    const stato = [0, p.bytes]; progresso.set(id, stato);
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const f of p.files) {
      const dati = await prendi(BASE() + id + '/' + f.path.split('/').map(encodeURIComponent).join('/'), f.bytes, n => { stato[0] += n; });
      if (dati.length !== f.bytes || crypto.createHash('sha256').update(dati).digest('hex') !== f.sha256) throw new Error('«' + f.path + '» non corrisponde al catalogo: non lo tengo');
      const dove = path.join(tmp, f.path);
      fs.mkdirSync(path.dirname(dove), { recursive: true });
      fs.writeFileSync(dove, dati);
    }
    fs.writeFileSync(path.join(tmp, SCHEDA), JSON.stringify(p));
    // al posto di quello di prima solo adesso che è tutto arrivato e controllato
    const fine = path.join(DIR(), id);
    fs.rmSync(fine, { recursive: true, force: true });
    fs.renameSync(tmp, fine);
    return p;
  } finally {
    progresso.delete(id);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function rimuovi(id) {
  if (!REGOLE.idValido(id)) throw new Error('Pacchetto non valido');
  fs.rmSync(path.join(DIR(), id), { recursive: true, force: true });
}

/** Il percorso sul disco di un file di un pacchetto installato, o null: solo quelli dell'elenco. */
function file(id, rel) {
  if (!REGOLE.idValido(id)) return null;
  const p = installati().find(x => x.id === id);
  return p && p.files.some(f => f.path === rel) ? path.join(DIR(), id, rel) : null;
}

module.exports = { installati, stato, scarica, rimuovi, file, progresso: () => Object.fromEntries(progresso) };
