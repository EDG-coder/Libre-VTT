// Costruisce web/lib/editor-documenti.min.js. Da lanciare in questa cartella: npm install && npm run build
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const aqui = path.dirname(fileURLToPath(import.meta.url));
const fuori = path.join(aqui, '..', '..', '..', 'web', 'lib', 'editor-documenti.min.js');
await build({
  entryPoints: [path.join(aqui, 'entrata.js')], bundle: true, minify: true, format: 'iife', target: 'es2020',
  outfile: fuori, legalComments: 'none',
  banner: { js: '/* Editor dei Documenti: TipTap + ProseMirror (MIT). Le note di copyright sono in THIRD-PARTY.md. Sorgente: sviluppo/strumenti/editor-documenti/ */' }
});
console.log('scritto', fuori);
const server = path.join(aqui, '..', '..', '..', 'condiviso', 'yjs-server.js');
await build({
  entryPoints: [path.join(aqui, 'entrata-server.js')], bundle: true, minify: true, format: 'cjs', platform: 'node', target: 'es2019',
  outfile: server, legalComments: 'none',
  banner: { js: '/* Yjs (MIT, Kevin Jahns) ridotto alle funzioni che servono al server dei documenti condivisi. Note di copyright in THIRD-PARTY.md. Sorgente: sviluppo/strumenti/editor-documenti/ */' }
});
console.log('scritto', server);
