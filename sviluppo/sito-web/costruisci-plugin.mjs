#!/usr/bin/env node
// Il catalogo dei plugin da solo, pronto per un progetto Cloudflare Pages a parte (workflow «Plugin del sito»):
// così un plugin unito in main si pubblica senza ridistribuire il resto del sito né il relay.
//
//   node sviluppo/sito-web/costruisci-plugin.mjs [cartella]      (di base _plugin/)
//
// catalogo.json, lista-nera.json, zip/ e archivio/<id>/… , più _headers: raggiungibile da altre origini (il sito, le
// app) e mai in cache, perché un plugin tolto o bloccato deve smettere di arrivare subito.
import { mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { costruisciCatalogo } from './catalogo-plugin.mjs';

const RADICE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolve(process.argv[2] || join(RADICE, '_plugin'));
const rel = relative(OUT, RADICE);
if (rel === '' || !rel.startsWith('..')) { console.error('Cartella di uscita non valida: ' + OUT); process.exit(1); }
if (existsSync(OUT) && readdirSync(OUT).length && !existsSync(join(OUT, 'catalogo.json'))) { console.error('La cartella ' + OUT + ' non è vuota e non è un catalogo già costruito: non la tocco.'); process.exit(1); }
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const versione = JSON.parse(readFileSync(join(RADICE, 'package.json'), 'utf8')).version;
costruisciCatalogo(RADICE, versione, OUT);
writeFileSync(join(OUT, '_headers'), [
  '/*',
  '  Access-Control-Allow-Origin: *',
  '  Cache-Control: no-cache',
  '  X-Content-Type-Options: nosniff',
  '  X-Robots-Tag: noindex',
  ''
].join('\n'));
writeFileSync(join(OUT, 'index.html'), '<!doctype html><meta charset="utf-8"><title>LIBRE VTT · catalogo plugin</title><p>Catalogo dei plugin di LIBRE VTT (dati). Guarda i plugin su <a href="https://libre-vtt.pages.dev/plugin/">libre-vtt.pages.dev/plugin/</a>.\n');
console.log('Catalogo in ' + OUT);
