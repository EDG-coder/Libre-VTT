#!/usr/bin/env node
// Controlla che ogni funzione del map maker sia nell'elenco «funzioni» che i plugin possono agganciare.
//   node sviluppo/prove/map-maker-plugin-di-prova.mjs
import fs from 'node:fs';
const js = f => fs.readFileSync(new URL('../../web/js/mappa/' + f, import.meta.url), 'utf8');
const nomi = (s, rientro) => [...s.matchAll(new RegExp('^(?:' + rientro + ')(?:(?:async )?function (\\w+)\\(|(?:let|const) (\\w+) = (?:async )?(?:\\([^\\n]*?\\)|\\w+) =>)', 'gm'))].map(m => m[1] || m[2]);
const main = js('map-maker.js'), gen = js('map-maker-generatori.js');
const SOLO_LOCALI = ['vivo', 'hh'];                  // un valore calcolato e una funzione interna a un'altra
const elenco = main.slice(main.indexOf('let funzioni = {'), main.indexOf('let stato = {'));
const elencoGen = gen.slice(gen.indexOf('api.esponi({'), gen.indexOf('}, G);'));
const mancano = [...nomi(main, '  ').filter(n => !elenco.includes(' ' + n + ': [')), ...nomi(gen, '  |    ').filter(n => !elencoGen.includes(' ' + n + ': ['))].filter(n => !SOLO_LOCALI.includes(n));
if (mancano.length) { console.error('Mancano dall\'elenco per i plugin: ' + mancano.join(', ')); process.exit(1); }
console.log('Tutto ok: ' + nomi(main, '  ').length + ' + ' + nomi(gen, '  |    ').length + ' funzioni agganciabili.');
