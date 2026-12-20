// Il catalogo dei plugin (catalogo-plugins/) come file da pubblicare: catalogo.json, lista-nera.json, un .zip per
// plugin e i file di ognuno (archivio/<id>/…, per «Applica»). Entrano solo i plugin che i controlli accettano, che
// sono nell'indice con l'hash giusto (il «fissato») e che non sono nella lista nera.
// Lo usano costruisci.mjs (dentro il sito, in /plugin/) e costruisci-plugin.mjs (il catalogo da solo).
import { cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';

export function costruisciCatalogo(RADICE, versione, PL) {
  const da = p => join(RADICE, p);
  const richiedi = createRequire(import.meta.url);
  const { createPlugins } = richiedi(da('server/plugins.js'));
  const { creaZipDaVoci } = richiedi(da('server/zip.js'));
  const base = join(RADICE, 'catalogo-plugins');
  const leggiJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
  const indice = new Map((leggiJson(join(base, 'indice.json'), { plugins: [] }).plugins || []).map(e => [e.id, e]));
  const nera = (leggiJson(join(base, 'lista-nera.json'), { blocked: [] }).blocked || []).filter(b => b && typeof b.id === 'string');
  const dirPlugin = join(base, 'plugins');
  mkdirSync(join(PL, 'zip'), { recursive: true });
  const voci = [];
  if (existsSync(dirPlugin)) {
    const tutti = createPlugins({ dir: dirPlugin, stateFile: join(PL, '.senza-stato.json'), appVersion: versione }).list();
    for (const p of tutti) {
      const fissato = indice.get(p.id);
      const motivo = p.errors.length ? p.errors[0] : !fissato ? 'non è nell\'indice' : fissato.hash !== p.hash ? 'l\'hash non corrisponde all\'indice' :
        nera.some(b => b.id === p.id && (!b.hash || b.hash === p.hash)) ? 'è nella lista nera' : '';
      if (motivo) { console.warn(`Plugin «${p.folder}» non pubblicato: ${motivo}`); continue; }
      const cartella = join(dirPlugin, p.folder);
      const file = [];
      (function giro(d, r) { for (const x of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (x.name.startsWith('.') || x.isSymbolicLink()) continue;
        if (x.isDirectory()) giro(join(d, x.name), r + x.name + '/'); else if (x.isFile()) file.push(r + x.name);
      } })(cartella, '');
      file.sort();                                                           // lo stesso ordine con cui server/plugins.js calcola l'hash
      const zip = `zip/${p.id}-${p.version}.zip`;
      const fisso = new Date('2024-01-01T00:00:00Z');                       // lo stesso .zip a ogni costruzione
      creaZipDaVoci(join(PL, zip), file.map(rel => ({ rel, dati: () => readFileSync(join(cartella, rel)), mtime: fisso })), { radice: p.id, livello: 9 });
      for (const rel of file) { mkdirSync(dirname(join(PL, 'archivio', p.id, rel)), { recursive: true }); cpSync(join(cartella, rel), join(PL, 'archivio', p.id, rel)); }
      const m = leggiJson(join(cartella, 'plugin.json'), {});
      voci.push({ id: p.id, name: p.name, description: p.description, version: p.version, author: p.author, license: p.license,
        source: typeof m.source === 'string' ? m.source : '', access: p.access, permissions: p.access === 'sandbox' ? p.permissions : [],
        fullAccessReason: p.access === 'full' && typeof m.fullAccessReason === 'string' ? m.fullAccessReason.slice(0, 400) : '',
        beta: m.beta === true, forum: typeof m.forum === 'string' && /^https:\/\/discord\.(com|gg)\//.test(m.forum) ? m.forum : '',
        saltaFiltro: m.eta === 16 && !!m.filtro && m.filtro.salta === true, saltaFiltroMotivo: m.eta === 16 && m.filtro && m.filtro.motivo ? m.filtro.motivo : null,
        eta: [3, 7, 12, 16].includes(m.eta) ? m.eta : 0, etaMotivi: m.etaMotivi && typeof m.etaMotivi === 'object' ? { it: String(m.etaMotivi.it || '').slice(0, 200), en: String(m.etaMotivi.en || '').slice(0, 200) } : null, archived: m.archived === true,
        kinds: p.kinds, hash: p.hash, files: p.files, bytes: p.bytes, zip,
        // per il tavolo del sito (js/plugins/loader.js): i file, in ordine, per ricalcolare l'hash prima di usarli
        style: p.style, client: p.client, locales: p.locales, fileList: file });
    }
  }
  writeFileSync(join(PL, 'catalogo.json'), JSON.stringify({ format: 1, plugins: voci }, null, 2) + '\n');
  writeFileSync(join(PL, 'lista-nera.json'), JSON.stringify({ format: 1, blocked: nera.map(b => ({ id: b.id, hash: b.hash || undefined, reason: b.reason })) }) + '\n');
  console.log(`Catalogo dei plugin: ${voci.length} pubblicati.`);
  return voci;
}
