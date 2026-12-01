// Prova della scheda «Documenti» in un browser vero (Playwright, già installato nel container dei thread).
//   node server/server.js &      poi      node sviluppo/prove/documenti-di-prova.mjs [http://localhost:3000]
// Crea un documento, scrive con grassetto/corsivo, fa due sezioni una dentro l'altra, ne chiude una,
// ricarica la pagina e controlla che testo e sezione chiusa siano tornati.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = process.argv[2] || 'http://localhost:3000/';
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exitCode = 1; } else console.log('✓', m); };

const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
async function apriPannello() {
  await p.goto(URL_); await p.waitForTimeout(2500);
  await p.getByRole('button', { name: /Got it|Capito|Ho capito/i }).click().catch(() => {});
  await p.waitForTimeout(900);
  await p.evaluate(() => { const d = document.getElementById('voceScelta'); if (d && d.open) d.close(); });
  if (await p.evaluate(() => document.getElementById('sideBody').hasAttribute('inert'))) await p.click('#sideToggle');
  await p.waitForTimeout(500); await p.click('.tab[data-tab="docs"]');
}
await apriPannello();
await p.click('#docNuovo');
await p.fill('#docTitolo', 'Prova automatica'); await p.keyboard.press('Enter');
await p.keyboard.type('Inizio ');
await p.keyboard.press('Control+b'); await p.keyboard.type('forte'); await p.keyboard.press('Control+b');
await p.keyboard.press('Enter');
await p.click('button[data-c=sezione]'); await p.keyboard.type('Capitolo'); await p.keyboard.press('Enter');
await p.keyboard.type('Sotto il capitolo'); await p.keyboard.press('Enter');
await p.click('button[data-c=sezione]'); await p.keyboard.type('Dentro'); await p.keyboard.press('Enter');
await p.keyboard.type('Testo interno');
ok(await p.locator('.sez').count() === 2, 'due sezioni (una dentro l\'altra)');
ok(await p.locator('#docPagina strong').count() === 1, 'grassetto');
await p.locator('.sezFreccia').first().click();
ok(await p.locator('.sez.chiusa').count() === 1, 'la sezione si chiude');
ok(!(await p.locator('#docPagina p', { hasText: 'Sotto il capitolo' }).isVisible()), 'il testo sotto sparisce');
await p.waitForTimeout(1000);
await p.click('#docIndietro');
await apriPannello();
ok((await p.innerText('#docLista')).includes('Prova automatica'), 'il documento è nell\'elenco dopo il ricaricamento');
await p.click('.docApri'); await p.waitForTimeout(500);
ok(await p.locator('.sez.chiusa').count() === 1, 'la sezione chiusa resta chiusa');
await p.locator('.sezFreccia').first().click();
ok(await p.locator('#docPagina p', { hasText: 'Sotto il capitolo' }).isVisible(), 'riaperta, il testo torna');
// Backspace all'inizio del titolo: la sezione si scioglie
await p.locator('[data-sez-titolo]').first().click(); await p.keyboard.press('Home'); await p.keyboard.press('Backspace');
ok(await p.locator('.sez').count() === 1, 'Backspace nel titolo scioglie la sezione');
// elimina il documento di prova
await p.click('#docIndietro'); p.once('dialog', d => d.accept());
await p.locator('.docRiga', { hasText: 'Prova automatica' }).locator('.docMini').last().click();
ok(!(await p.innerText('#docLista')).includes('Prova automatica'), 'eliminato');
ok(errs.length === 0, 'nessun errore nella pagina' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
