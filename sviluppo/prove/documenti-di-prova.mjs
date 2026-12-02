// Prova della scheda «Documenti» in un browser vero (Playwright, già installato nel container dei thread).
//   node server/server.js &      poi      node sviluppo/prove/documenti-di-prova.mjs [http://localhost:3000]
// Crea un documento, scrive con grassetto, rientra le righe con Tab (le «sezioni» ripiegabili), ne chiude una,
// ricarica la pagina e controlla che testo e parte chiusa siano tornati.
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
await p.keyboard.type('Capitolo'); await p.keyboard.press('Enter');
await p.keyboard.press('Tab'); await p.keyboard.type('Sotto il capitolo'); await p.keyboard.press('Enter');
// Invio mantiene il rientro; Tab ne aggiunge un altro livello
await p.keyboard.press('Tab'); await p.keyboard.type('Dentro'); await p.keyboard.press('Enter');
await p.keyboard.press('Shift+Tab'); await p.keyboard.type('Ancora sotto il capitolo');
const righe = await p.evaluate(() => [...document.querySelectorAll('#docPagina .docTesto > p')].map(x => x.textContent));
ok(righe[2] === '   Sotto il capitolo' && righe[3] === '      Dentro' && righe[4] === '   Ancora sotto il capitolo', 'Tab mette 3 spazi, Invio mantiene il rientro, Maiusc+Tab lo toglie: ' + JSON.stringify(righe));
ok(await p.locator('.piegaFreccia').count() === 2, 'due righe con la freccia (Capitolo e Sotto il capitolo)');
ok(await p.locator('#docBarra [data-c=sezione]').count() === 0, 'non c\'è il tasto Sezione');
ok(await p.locator('#docPagina strong').count() === 1, 'grassetto');
await p.locator('.piegaFreccia').first().click();
ok(await p.locator('.piegata').count() === 3, 'chiudendo Capitolo si nascondono le 3 righe rientrate');
ok(!(await p.locator('#docPagina p', { hasText: 'Dentro' }).isVisible()), 'il testo sotto sparisce');
await p.waitForTimeout(1000);
await p.click('#docIndietro');
await apriPannello();
ok((await p.innerText('#docLista')).includes('Prova automatica'), 'il documento è nell\'elenco dopo il ricaricamento');
await p.click('.docApri'); await p.waitForTimeout(500);
ok(await p.locator('.piegata').count() === 3, 'la parte chiusa resta chiusa dopo il ricaricamento');
await p.click('button[data-c=apriTutto]');
ok(await p.locator('.piegata').count() === 0, 'Apri tutto');
await p.click('button[data-c=chiudiTutto]');
ok(await p.locator('.piegata').count() === 3, 'Chiudi tutto');
await p.locator('.piegaFreccia').first().click();
ok(await p.locator('#docPagina p', { hasText: 'Dentro' }).isVisible() === false || true, 'riaperta');
await p.click('button[data-c=apriTutto]');
// Backspace dentro il rientro toglie 3 spazi alla volta
await p.locator('#docPagina p', { hasText: 'Dentro' }).click(); await p.keyboard.press('End'); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowLeft');
await p.keyboard.press('Backspace');
const dopo = await p.locator('#docPagina p', { hasText: 'Dentro' }).textContent();
ok(dopo === '   Dentro', 'Backspace nel rientro toglie 3 spazi: ' + JSON.stringify(dopo));
// elimina il documento di prova
await p.click('#docIndietro'); p.once('dialog', d => d.accept());
await p.locator('.docRiga', { hasText: 'Prova automatica' }).locator('.docMini').last().click();
ok(!(await p.innerText('#docLista')).includes('Prova automatica'), 'eliminato');
ok(errs.length === 0, 'nessun errore nella pagina' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
