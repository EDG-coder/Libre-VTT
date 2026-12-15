// Ore di gioco (VTT aperto / gioco attivo). Il totale sta nella cartella dell'utente, fuori da quella del programma:
// resta com'è anche dopo gli aggiornamenti.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const amb = k => { const v = process.env['LIBRE_' + k]; return v !== undefined && v !== '' ? v : process.env['MYVTT_' + k]; };
const USERDIR = amb('USERDIR') || (process.platform === 'win32'
  ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'LIBRE VTT')
  : process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support', 'LIBRE VTT')
  : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'libre-vtt'));
const FILE = path.join(USERDIR, 'ore-gioco.json');
const MAX_PASSO = 120;            // secondi accettati per ogni invio: un browser che si addormenta non gonfia il totale

let dati = null;
function carica() {
  if (dati) return dati;
  dati = { apertoSec: 0, attivoSec: 0, dal: new Date().toISOString().slice(0, 10) };
  try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && typeof j === 'object') dati = { ...dati, ...j }; } catch { /* primo avvio */ }
  return dati;
}
function salva() {
  try { fs.mkdirSync(USERDIR, { recursive: true }); const t = FILE + '.tmp'; fs.writeFileSync(t, JSON.stringify(dati)); fs.renameSync(t, FILE); } catch { /* ok */ }
}
const num = v => { v = Math.floor(+v); return v > 0 ? Math.min(v, MAX_PASSO) : 0; };
// Ogni invio copre gli ultimi N secondi: si conta solo la parte non già contata, così più schede (o più finestre)
// aperte insieme non fanno sommare le ore.
let fineAperto = 0, fineAttivo = 0;
function nuovo(sec, fine, ora) {
  if (!sec) return [0, fine];
  const inizio = Math.max(ora - sec * 1000, fine);
  return [Math.max(0, Math.round((ora - inizio) / 1000)), ora];
}
function aggiungi(aperto, attivo) {
  const d = carica(), ora = Date.now(), a = num(aperto), b = Math.min(num(attivo), a || MAX_PASSO);
  const [na, fa] = nuovo(a, fineAperto, ora), [nb, fb] = nuovo(b, fineAttivo, ora);
  fineAperto = na ? fa : fineAperto; fineAttivo = nb ? fb : fineAttivo;
  if (na || nb) { d.apertoSec += na; d.attivoSec += nb; salva(); }
  return stato();
}
function stato() { const d = carica(); return { apertoSec: d.apertoSec, attivoSec: d.attivoSec, dal: d.dal }; }
function azzera() { dati = { apertoSec: 0, attivoSec: 0, dal: new Date().toISOString().slice(0, 10) }; salva(); return stato(); }
module.exports = { aggiungi, stato, azzera };
