// La libreria dei pacchetti extra (catalogo-pacchetti/<id>/) come file da pubblicare in /pacchetti/:
// catalogo.json (con peso e impronta di ogni file) e i file di ogni pacchetto. Entra solo un pacchetto che
// passa le regole di condiviso/pacchetti-regole.js; il programma e il sito lo ricontrollano scaricando.
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, cpSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';

export function costruisciPacchetti(RADICE, OUT, base = join(RADICE, 'catalogo-pacchetti')) {
  const REGOLE = createRequire(import.meta.url)(join(RADICE, 'condiviso/pacchetti-regole.js'));
  const voci = [];
  mkdirSync(OUT, { recursive: true });
  for (const x of existsSync(base) ? readdirSync(base, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)) : []) {
    if (!x.isDirectory()) continue;
    const cartella = join(base, x.name);
    const j = JSON.parse(readFileSync(join(cartella, 'pacchetto.json'), 'utf8'));
    if (j.id !== x.name) throw new Error(`catalogo-pacchetti/${x.name}: l'id è «${j.id}»`);
    const files = [];
    (function giro(d, r) { for (const f of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (f.name.startsWith('.') || f.isSymbolicLink() || (!r && f.name === 'pacchetto.json')) continue;
      if (f.isDirectory()) giro(join(d, f.name), r + f.name + '/');
      else { const dati = readFileSync(join(d, f.name)); files.push({ path: r + f.name, bytes: dati.length, sha256: createHash('sha256').update(dati).digest('hex') }); }
    } })(cartella, '');
    const v = REGOLE.voce({ ...j, files });                     // un pacchetto sbagliato ferma la costruzione
    for (const f of v.files) { mkdirSync(dirname(join(OUT, v.id, f.path)), { recursive: true }); cpSync(join(cartella, f.path), join(OUT, v.id, f.path)); }
    voci.push(v);
  }
  writeFileSync(join(OUT, 'catalogo.json'), JSON.stringify({ format: 1, pacchetti: voci }) + '\n');
  console.log(`Libreria dei pacchetti: ${voci.length} pubblicati.`);
  return voci;
}
