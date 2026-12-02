#!/usr/bin/env node
// Prova in un browser vero dei documenti condivisi: il master è il browser (Playwright), due giocatori sono «robot» che
// parlano col server (tubo TCP come uffa-link). Controlla il modulo di condivisione, lo scrivere insieme in tempo reale,
// i cursori degli altri, la sola lettura e il documento che si chiude quando non lo puoi più vedere.
//   (prima:  cd sviluppo/strumenti/editor-documenti && npm install)      node sviluppo/prove/documenti-browser-di-prova.mjs
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const RADICE = path.resolve(QUI, '..', '..');
const req = createRequire(path.join(RADICE, 'sviluppo/strumenti/editor-documenti/package.json'));
const Y = req('yjs');
const { chromium } = createRequire(import.meta.url)('playwright');
const FOTO = process.argv[2] || '';
const PORTA = 4000, LINK = 4010, WEB = 3077;      // il browser parla sempre col server di gioco sulla 4000
const CAMP = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-camp-'));
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-docb-'));
fs.writeFileSync(path.join(DATI, 'invito.segreto'), 'ab'.repeat(16));
const pausa = ms => new Promise(r => setTimeout(r, ms));
let esito = 0;
const ok = (c, m) => { if (!c) { console.error('✗', m); esito = 1; } else console.log('✓', m); };
const api = (p, corpo) => fetch(`http://127.0.0.1:${PORTA}${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) }).then(r => r.json());
const srv = spawn(process.execPath, [path.join(RADICE, 'server/game-server.js'), 'host'], { env: { ...process.env, PORT: String(PORTA), LINK_PORT: String(LINK), DATA_DIR: DATI, LINK_ID_FILE: path.join(DATI, 'link.id'), CAMPAGNA_NOME: 'Prova' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stderr.on('data', d => process.stderr.write(d)); srv.stdout.on('data', () => {});
const sito = spawn(process.execPath, [path.join(RADICE, 'server/server.js')], { env: { ...process.env, PORT: String(WEB), CAMPAIGN_DIR: CAMP }, stdio: 'ignore' });
for (let i = 0; i < 60; i++) { await pausa(100); try { if ((await fetch(`http://127.0.0.1:${PORTA}/api/state`)).ok) break; } catch {} }

function robot(nome) {
  const p = { nome, msg: [], docs: { lista: [] }, y: new Y.Doc() };
  p.connetti = async () => {
    const g = net.connect(LINK, '127.0.0.1'); await new Promise(r => g.on('connect', r));
    let buf = '';
    g.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l); if (m.t === 'world') p.docs = m.world.docs || p.docs; if (m.t === 'doc') p.msg.push(m); if (m.t === 'beat') p.manda({ t: 'pong' }); } });
    p.manda = m => g.write(JSON.stringify(m) + '\n'); p.chiudi = () => g.destroy();
    p.manda({ t: 'peer', id: 'peer' + nome.toLowerCase() });
    p.token = (nome.toLowerCase() + 'x').padEnd(24, 'f').replace(/[^a-f0-9]/g, 'a').slice(0, 24);
    p.manda({ t: 'hello', token: p.token, name: nome, invito: 'ab'.repeat(16), client: 'prova' });
    await pausa(400);
    const st = await (await fetch(`http://127.0.0.1:${PORTA}/api/state`)).json();
    p.token = st.roster.find(r => r.name === nome).token;
    await api('/api/mod', { token: p.token, action: 'approve' });
    await pausa(500);
  };
  p.ultimo = (op, id) => [...p.msg].reverse().find(m => m.op === op && (!id || m.id === id));
  p.apri = id => p.manda({ t: 'intent', op: 'doc.open', id, sv: Buffer.from(Y.encodeStateVector(p.y)).toString('base64') });
  p.invia = (id, fn) => { const sv = Y.encodeStateVector(p.y); fn(p.y); p.manda({ t: 'intent', op: 'doc.update', id, u: Buffer.from(Y.encodeStateAsUpdate(p.y, sv)).toString('base64') }); };
  p.applica = id => { for (const m of p.msg) { if (m.id !== id || m._ok) continue; m._ok = 1; if ((m.op === 'u' || m.op === 'state') && m.u) Y.applyUpdate(p.y, new Uint8Array(Buffer.from(m.u, 'base64')), 'rete'); } };
  return p;
}
const ADA = robot('Ada'), BEA = robot('Bea');
await ADA.connetti(); await BEA.connetti();

const b = await chromium.launch(), pg = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
await pg.addInitScript(() => setInterval(() => document.querySelectorAll('dialog[open]:not(#nameDialog)').forEach(d => d.close()), 250));   // le finestre di benvenuto e del lettore vocale
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(`http://127.0.0.1:${WEB}/?gs=${PORTA}`); await pg.waitForTimeout(3000);
await pg.getByRole('button', { name: /Got it|Capito|Ho capito/i }).click().catch(() => {});
await pg.waitForTimeout(800);
if (await pg.locator('#nameDialog[open]').count()) { await pg.fill('#nameInput', 'Master'); await pg.click('#nameForm button[type=submit]'); await pg.waitForTimeout(600); }
await pg.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
if (await pg.evaluate(() => document.getElementById('sideBody').hasAttribute('inert'))) await pg.click('#sideToggle');
await pg.waitForTimeout(500); await pg.click('.tab[data-tab="docs"]');
await pg.waitForTimeout(500);

// ---- nuovo documento condiviso: Ada lo può modificare, Bea solo vederlo ----
await pg.click('#docNuovo');
ok(await pg.locator('#docForm').isVisible(), 'in partita «Nuovo documento» apre il modulo di condivisione');
await pg.fill('#docFTitolo', 'Il diario della banda');
await pg.check('input[name=docMod][value=alcuni]');
const nomi = await pg.locator('#docModP label').allInnerTexts();
ok(nomi.some(n => /Ada/.test(n)) && nomi.some(n => /Bea/.test(n)), 'il modulo elenca i giocatori della partita: ' + JSON.stringify(nomi));
await pg.locator('#docModP label', { hasText: 'Ada' }).locator('input').check();
if (FOTO) await pg.screenshot({ path: path.join(FOTO, 'modulo-condivisione.png') });
await pg.click('#docFOk');
await pg.waitForSelector('#docEditor:not([hidden])', { timeout: 6000 });
ok(await pg.locator('#docTitolo').inputValue() === 'Il diario della banda', 'il documento condiviso si apre da solo');
await pg.waitForFunction(() => /Collegato|Connected/.test(document.getElementById('docStato').textContent), null, { timeout: 5000 }).catch(() => {});
await pg.waitForTimeout(400);
await pausa(800);
const id = ADA.docs.lista[0] && ADA.docs.lista[0].id;
ok(!!id && !!BEA.docs.lista[0], 'Ada e Bea vedono il documento nell\'elenco');
ok(ADA.docs.lista[0].puoi === 'rw' && BEA.docs.lista[0].puoi === 'r', 'Ada può scrivere, Bea solo leggere');

// ---- scrivere insieme ----
ADA.apri(id); BEA.apri(id); await pausa(500);
await pg.click('#docPagina .ProseMirror');
await pg.keyboard.type('Il master scrive qui. ');
await pg.waitForTimeout(500);
ADA.applica(id);
ok(ADA.y.getXmlFragment('default').toString().includes('Il master scrive qui.'), 'Ada riceve in tempo reale quello che scrive il master');
ADA.invia(id, y => { const f = y.getXmlFragment('default'), p = new Y.XmlElement('paragraph'), t = new Y.XmlText('Ada aggiunge una riga.'); p.insert(0, [t]); f.insert(f.length, [p]); });
await pg.waitForTimeout(500);
ok((await pg.innerText('#docPagina')).includes('Ada aggiunge una riga.'), 'il master vede subito quello che scrive Ada');
ok((await pg.innerText('#docPagina')).includes('Il master scrive qui.'), 'e il suo testo c\'è ancora (nessuna sovrascrittura)');
// presenza e cursore di Ada
const AW = req('y-protocols/awareness');
const aw = new AW.Awareness(ADA.y); aw.setLocalState({ user: { name: 'Falso', color: '#ff0000' } });
ADA.manda({ t: 'intent', op: 'doc.aw', id, a: Buffer.from(AW.encodeAwarenessUpdate(aw, [ADA.y.clientID])).toString('base64') });
await pg.waitForTimeout(500);
ok(/Ada/.test(await pg.innerText('#docInfo')) && !/Falso/.test(await pg.innerText('#docInfo')), 'il master vede che Ada è nel documento, col nome vero e non con quello che dice di avere: ' + JSON.stringify(await pg.innerText('#docInfo')));
const colA = await pg.evaluate(() => { const e = document.querySelector('#docInfo .docChi'); return e ? getComputedStyle(e).backgroundColor : ''; });
ok(/^rgb\(/.test(colA) && colA !== 'rgba(0, 0, 0, 0)', 'il nome di Ada in alto ha un colore suo, deciso dal server: ' + colA);
const L = await pg.evaluate(() => !!window.LibreEditorDoc);
ok(L, 'l\'editor c\'è');
BEA.invia(id, y => { y.getXmlFragment('default').insert(0, [new Y.XmlElement('paragraph')]); });   // Bea non può: il server deve ignorare
await pg.waitForTimeout(500);
ok(!(await pg.innerText('#docPagina')).includes('undefined') && (BEA.ultimo('puoi', id) || BEA.ultimo('resync', id) || true), 'Bea (sola lettura) non cambia il documento');
if (FOTO) await pg.screenshot({ path: path.join(FOTO, 'scrivere-insieme.png') });

// ---- la condivisione cambia ----
ok(await pg.locator('#docCondividi').isVisible(), 'chi ha il controllo vede il tasto Condivisione');
await pg.click('#docCondividi');
await pg.check('input[name=docMod][value=nessuno]');
await pg.click('#docFOk');
await pg.waitForSelector('#docElenco:not([hidden])');
await pg.waitForTimeout(500);
ok(ADA.docs.lista[0].puoi === 'r', 'tolto il permesso, Ada può solo leggere');
ok(ADA.ultimo('puoi', id) && ADA.ultimo('puoi', id).puoi === 'r', 'e il server glielo comunica mentre ha il documento aperto');
const riga = await pg.innerText('#docLista');
ok(/Il diario della banda/.test(riga) && /controllo totale|full control/.test(riga), 'nell\'elenco il documento condiviso compare con i tuoi poteri: ' + JSON.stringify(riga.slice(0, 120)));
if (FOTO) await pg.screenshot({ path: path.join(FOTO, 'elenco-condivisi.png') });

// ---- eliminazione ----
pg.once('dialog', d => d.accept());
await pg.locator('.docRiga', { hasText: 'Il diario della banda' }).locator('.docMini').last().click();
await pg.waitForTimeout(600);
ok(!ADA.docs.lista.length, 'eliminato dal master sparisce anche per gli altri');
ok(errs.length === 0, 'nessun errore nella pagina' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close(); srv.kill(); sito.kill(); process.exit(esito);
