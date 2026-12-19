// Prova dell'aggiornamento dei soli file cambiati (server/aggiornatore.js › aggiornaSoloFile): node sviluppo/prove/aggiornamento-file-di-prova.mjs
// Costruisce due copie del programma (installata e nuova), firma l'elenco, serve tutto da un server locale e controlla
// che si scarichino solo i file cambiati, che un file manomesso o una firma sbagliata fermino tutto e che si torni indietro.
import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http'; import crypto from 'crypto';
import { execFileSync, spawn } from 'child_process';
const QUI = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'agg-prova-'));
let errori = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) errori++; };
const copia = d => { fs.cpSync(QUI, d, { recursive: true, filter: s => !/[\/\\](\.git|node_modules|sviluppo[\/\\]sito-web[\/\\]dist)([\/\\]|$)/.test(s) }); };
const vecchia = path.join(T, 'installata'), nuova = path.join(T, 'nuova');
copia(vecchia); copia(nuova);
const verVecchia = JSON.parse(fs.readFileSync(path.join(vecchia, 'package.json'))).version, VER = '99.1.1';
// la nuova: un file cambiato, uno aggiunto, versione diversa
const pj = JSON.parse(fs.readFileSync(path.join(nuova, 'package.json'))); pj.version = VER; fs.writeFileSync(path.join(nuova, 'package.json'), JSON.stringify(pj, null, 2));
fs.appendFileSync(path.join(nuova, 'web', 'js', 'base', 'extras.js'), '\n// modificato dalla prova\n');
fs.writeFileSync(path.join(nuova, 'web', 'js', 'base', 'file-nuovo-di-prova.js'), '// nuovo\n');
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
for (const d of [vecchia, nuova]) fs.writeFileSync(path.join(d, 'server', 'chiave-aggiornamenti.pub'), publicKey.export({ type: 'spki', format: 'pem' })); // stessa chiave: non conta come file cambiato
execFileSync('python3', [path.join(nuova, 'sviluppo/strumenti/aggiornamenti/crea-elenco.py'), path.join(T, 'app-files.json'), VER]);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const elencoNuovo = JSON.parse(fs.readFileSync(path.join(T, 'app-files.json'), 'utf8')), nomi = new Map(Object.keys(elencoNuovo.files).map(n => [n, n]));
let manomesso = null, firmaGiusta = true; const richieste = [];
function preparaSomme() {
  const els = fs.readFileSync(path.join(T, 'app-files.json'));
  const somme = Buffer.from(`${sha(els)}  app-files.json\n`);
  const k = firmaGiusta ? privateKey : crypto.generateKeyPairSync('ed25519').privateKey;
  return { els, somme, sig: crypto.sign(null, somme, k).toString('base64') };
}
const srv = http.createServer((q, r) => {
  const { els, somme, sig } = preparaSomme(); richieste.push(q.url);
  if (q.url === '/els') return r.end(els);
  if (q.url === '/somme') return r.end(somme);
  if (q.url === '/sig') return r.end(sig);
  if (q.url.startsWith('/raw/')) {
    // solo i file che esistono davvero nell'elenco della copia nuova (il percorso non viene mai composto dalla richiesta)
    const nome = decodeURIComponent(q.url.slice(5)), voce = elencoNuovo.files[nome];
    if (!voce || nome !== nomi.get(nome)) { r.statusCode = 404; return r.end(); }
    return r.end(q.url.includes(manomesso || '\0') ? 'manomesso' : fs.readFileSync(path.join(nuova, nomi.get(nome))));
  }
  r.statusCode = 404; r.end();
});
await new Promise(res => srv.listen(0, '127.0.0.1', res));
const P = srv.address().port, B = `http://127.0.0.1:${P}`;
const rel = { versione: VER, raw: { tag_name: 'v' + VER }, assets: [
  { name: 'app-files.json', browser_download_url: B + '/els' }, { name: 'SHA256SUMS.txt', browser_download_url: B + '/somme' }, { name: 'SHA256SUMS.txt.sig', browser_download_url: B + '/sig' }] };
const lancia = () => new Promise(fine => {
  const f = spawn(process.execPath, ['-e', `require(${JSON.stringify(path.join(vecchia, 'server/aggiornatore.js'))}).aggiornaSoloFile(${JSON.stringify(rel)}).then(x=>console.log('RIS '+JSON.stringify(x)))`],
    { env: { ...process.env, LIBRE_USERDIR: path.join(T, 'dati'), LIBRE_URL_FILE: B + '/raw' } });
  const r = { stdout: '', stderr: '' }; f.stdout.on('data', d => r.stdout += d); f.stderr.on('data', d => r.stderr += d);
  f.on('close', () => fine(JSON.parse((/RIS (.*)/.exec(r.stdout) || [, '{"motivo":"nessun risultato: ' + JSON.stringify((r.stderr || '').slice(0, 400)).slice(1, -1) + '"}'])[1])));
});
const leggi = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
// 1. firma sbagliata
firmaGiusta = false; let x = await lancia();
ok(!x.fatto && /firma/.test(x.motivo), 'firma sbagliata: non installa (' + x.motivo + ')');
ok(JSON.parse(leggi(vecchia, 'package.json')).version === verVecchia, 'niente è cambiato');
// 2. file manomesso
firmaGiusta = true; manomesso = 'extras.js'; x = await lancia();
ok(!x.fatto && /impronta/.test(x.motivo), 'file manomesso: fermo (' + x.motivo + ')');
ok(!/modificato dalla prova/.test(leggi(vecchia, 'web/js/base/extras.js')) && JSON.parse(leggi(vecchia, 'package.json')).version === verVecchia, 'ancora la versione di prima');
// 3. tutto giusto
manomesso = null; richieste.length = 0; x = await lancia();
ok(x.fatto && x.cambiati === 3, 'aggiornati 3 file: package.json, extras.js, il nuovo (' + JSON.stringify(x) + ')');
ok(JSON.parse(leggi(vecchia, 'package.json')).version === VER, 'versione nuova');
ok(/modificato dalla prova/.test(leggi(vecchia, 'web/js/base/extras.js')) && fs.existsSync(path.join(vecchia, 'web/js/base/file-nuovo-di-prova.js')), 'file cambiato e file nuovo al loro posto');
ok(richieste.filter(u => u.startsWith('/raw/')).length === 3, 'scaricati solo 3 file dal tag');
ok(fs.existsSync(path.join(T, 'dati', 'precedente', 'versione.txt')), 'versione di prima tenuta da parte');
// 4. di nuovo: niente da fare
x = await lancia(); ok(x.fatto && x.cambiati === 0, 'seconda volta: niente da scaricare');
srv.close(); fs.rmSync(T, { recursive: true, force: true });
console.log(errori ? `\n${errori} controlli falliti` : '\nTutto a posto'); process.exit(errori ? 1 : 0);
