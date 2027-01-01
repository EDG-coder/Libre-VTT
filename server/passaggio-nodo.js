// ---------- «Passa il testimone» nell'app: la cartella della campagna (vedi condiviso/passaggio.js) ----------
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const P = require('../condiviso/passaggio.js');
const MANUALI = require('./manuali-privati.js');

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const SEGRETI = /(^|\/)(invito\.(chiave|segreto)|identita\.chiave|master\.chiave)$/;

/** Tutti i file della campagna (percorsi con «/»): niente nascosti, niente collegamenti simbolici. */
function elenca(dir, d = '', out = []) {
  for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) elenca(dir, p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}
function testimone(dir) {
  try { return P.testimonePulito(JSON.parse(fs.readFileSync(path.join(dir, P.TESTIMONE), 'utf8'))); } catch { return null; }
}
function segna(dir, t) {
  const f = path.join(dir, P.TESTIMONE);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', JSON.stringify(t));
  fs.renameSync(f + '.tmp', f);
}
/** I manuali importati restano su ogni dispositivo. */
function privati(dir) {
  const ids = MANUALI.manualiNellaCampagna(dir);
  return p => ids.some(id => p.startsWith('compendio/' + id + '/'));
}

function sorgente(dir, nome) {
  const salta = privati(dir);
  return {
    nome,
    elenca: () => elenca(dir).filter(p => !salta(p)).sort(),
    leggi: p => { try { return new Uint8Array(fs.readFileSync(path.join(dir, p))); } catch { return null; } },
    testimone: () => testimone(dir),
    segna: t => segna(dir, t)
  };
}

/**
 * Dove scrivere una campagna che arriva. Se qui c'è già la stessa, passata via e più vecchia, la si aggiorna (e la
 * versione di prima va nel Cestino); in ogni altro caso diventa una campagna nuova: non si sovrascrive mai niente.
 *   campagne: [cartelle delle campagne che ci sono]   nuove: dove creare   nomeLibero(cartella, nome)   cestino(dir)
 */
function destinazione(info, { campagne, nuove, nomeLibero, pulisciNome, cestino }) {
  const vecchia = campagne.find(d => { const t = testimone(d); return t && t.id === info.id && t.passata && t.versione < info.versione; }) || null;
  const casa = vecchia ? path.dirname(vecchia) : nuove;
  fs.mkdirSync(casa, { recursive: true });
  const prova = path.join(casa, '.arrivo-' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'));
  fs.mkdirSync(prova);
  let finale = null;
  const scrivi = (p, b) => {
    const f = path.join(prova, p);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, b, SEGRETI.test(p) ? { mode: 0o600 } : undefined);
  };
  return {
    ho(p, h, peso) {
      if (!vecchia) return false;
      try {
        const f = path.join(vecchia, p), st = fs.lstatSync(f);
        if (!st.isFile() || st.size !== peso) return false;
        const b = fs.readFileSync(f);
        if (sha(b) !== h) return false;
        scrivi(p, b);
        return true;
      } catch { return false; }
    },
    metti: scrivi,
    async concludi(file, t) {
      if (vecchia) {
        // quello che resta di questo dispositivo: i backup e i manuali importati
        const miei = privati(vecchia);
        for (const p of elenca(vecchia)) if (p.startsWith('backup/') || miei(p)) scrivi(p, fs.readFileSync(path.join(vecchia, p)));
      }
      segna(prova, t);
      let avviso = '';
      if (vecchia) {
        const prima = nomeLibero(casa, path.basename(vecchia) + ' (prima del passaggio)');
        fs.renameSync(vecchia, prima);
        try { fs.renameSync(prova, vecchia); } catch (e) { fs.renameSync(prima, vecchia); throw e; }
        finale = vecchia;
        try { await cestino(prima); } catch { avviso = prima; }
      } else {
        finale = nomeLibero(casa, pulisciNome(info.nome) || 'Campagna');
        fs.renameSync(prova, finale);
      }
      return { path: finale, nome: path.basename(finale), aggiornata: !!vecchia, rimasta: avviso };
    },
    conferma(t) { segna(finale, t); },
    scarta() { fs.rmSync(prova, { recursive: true, force: true }); }
  };
}

module.exports = { sorgente, destinazione, testimone, segna, riprendi: dir => segna(dir, P.ripreso(testimone(dir))) };
