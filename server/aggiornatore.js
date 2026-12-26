#!/usr/bin/env node
'use strict';
// Gli aggiornamenti automatici di LIBRE VTT, anche con l'app chiusa (⚙ › Aggiornamenti).
//
//   node server/aggiornatore.js             un controllo (è quello che lancia il sistema ogni ora)
//   node server/aggiornatore.js --ora       un controllo subito, senza aspettare la frequenza scelta
//   node server/aggiornatore.js --registra  lo mette tra le attività del sistema (si fa dalle impostazioni)
//   node server/aggiornatore.js --togli     lo toglie
//
// Tre modi (conf.aggiornamentoAuto.modo in launcher.json):
//   mai     nessun controllo in background: l'app controlla solo quando la apri (come sempre)
//   chiedi  una notifica «è uscita la versione X: clicca per scegliere»; il clic apre LIBRE VTT, che
//           propone «Aggiorna ora» o «Aggiorna stanotte»
//   sempre  con LIBRE VTT chiuso scarica, controlla e installa da solo, senza dire niente
//
// Regole che non si toccano:
//   - se LIBRE VTT è aperto qui non si fa niente: una partita non si interrompe mai;
//   - l'installazione silenziosa parte solo se l'elenco delle impronte (SHA256SUMS.txt) ha una firma
//     valida (chiave pubblica in server/chiave-aggiornamenti.pub); senza, si ricade su «chiedi»;
//   - il programma di prima si tiene da parte (cartella «precedente») e torna a posto se l'installazione fallisce.
// Niente dipendenze: solo i moduli di Node.

const fs = require('fs'), path = require('path'), os = require('os'), https = require('https'), http = require('http');
const crypto = require('crypto');
const { spawn, spawnSync, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const amb = k => { const v = process.env['LIBRE_' + k]; return v !== undefined && v !== '' ? v : process.env['MYVTT_' + k]; };
const USERDIR = amb('USERDIR') || (WIN
  ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'LIBRE VTT')
  : MAC ? path.join(os.homedir(), 'Library', 'Application Support', 'LIBRE VTT')
  : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'libre-vtt'));
const CONF_FILE = path.join(USERDIR, 'launcher.json');
const STATO_FILE = path.join(USERDIR, 'aggiornatore.json');
const SCARICHI = path.join(USERDIR, 'aggiornamenti-sfondo');
const PRECEDENTE = path.join(USERDIR, 'precedente');
const LOG_FILE = path.join(USERDIR, 'aggiornatore.log');
const CHIAVE_FILE = path.join(__dirname, 'chiave-aggiornamenti.pub');

const leggiJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
function log(m) {
  const riga = `${new Date().toISOString()} ${m}`;
  if (process.stdout.isTTY) console.log(riga);
  try {
    fs.mkdirSync(USERDIR, { recursive: true });
    let t = ''; try { t = fs.readFileSync(LOG_FILE, 'utf8'); } catch {}
    fs.writeFileSync(LOG_FILE, (t + riga + '\n').split('\n').slice(-300).join('\n'));
  } catch {}
}

// ---------- le impostazioni e lo stato ----------
const MODI = ['mai', 'chiedi', 'sempre'];
const ORE_MIN = 1, ORE_MAX = 24 * 365;
/** Le impostazioni come le scrive la home, rimesse in ordine (predefinito: chiedi, ogni 24 ore, alle 3). */
function normalizza(a) {
  a = a && typeof a === 'object' ? a : {};
  const ore = Number(a.ore);
  return {
    modo: MODI.includes(a.modo) ? a.modo : 'chiedi',
    ore: Number.isFinite(ore) ? Math.min(ORE_MAX, Math.max(ORE_MIN, Math.round(ore))) : 24,
    notte: /^([01]\d|2[0-3]):[0-5]\d$/.test(a.notte || '') ? a.notte : '03:00',
    registrato: a.registrato === true
  };
}
const leggiImpostazioni = () => normalizza((leggiJson(CONF_FILE) || {}).aggiornamentoAuto);
const leggiStato = () => leggiJson(STATO_FILE) || {};
function salvaStato(s) {
  try { fs.mkdirSync(USERDIR, { recursive: true }); fs.writeFileSync(STATO_FILE + '.tmp', JSON.stringify(s, null, 2)); fs.renameSync(STATO_FILE + '.tmp', STATO_FILE); }
  catch (e) { log('Non riesco a salvare lo stato: ' + e.message); }
}
const VERSIONE = String((leggiJson(path.join(ROOT, 'package.json')) || {}).version || '');
const lingua = () => { const p = (leggiJson(CONF_FILE) || {}).pref || {}; return p.lingua === 'en' ? 'en' : 'it'; };

/** Il prossimo «stanotte»: la prossima volta che sull'orologio sono le HH:MM. */
function prossimaNotte(notte, adesso = new Date()) {
  const [h, m] = normalizza({ notte }).notte.split(':').map(Number);
  const d = new Date(adesso); d.setHours(h, m, 0, 0);
  if (d <= adesso) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** «Aggiorna stanotte»: ricorda la scelta; ci pensa il controllo orario dopo l'ora scelta. */
function programmaStanotte(versione) {
  const s = leggiStato();
  s.stanotte = { versione: String(versione), dopo: prossimaNotte(leggiImpostazioni().notte) };
  salvaStato(s);
  return s.stanotte;
}
function annullaStanotte() { const s = leggiStato(); delete s.stanotte; salvaStato(s); }

// ---------- rete ----------
function prendi(url, { binario = false, dest = null, tentativi = 0 } = {}) {
  return new Promise((res, rej) => {
    const req = (url.startsWith('http:') ? http : https).get(url, { headers: { 'User-Agent': 'LIBRE-VTT-aggiornatore', Accept: '*/*' } }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && tentativi < 6) {
        r.resume();
        const dopo = new URL(r.headers.location, url);
        if (url.startsWith('https:') && dopo.protocol !== 'https:') return rej(new Error('rimando non sicuro'));     // da https non si scende mai a http
        return prendi(dopo.href, { binario, dest, tentativi: tentativi + 1 }).then(res, rej);
      }
      if (r.statusCode !== 200) { r.resume(); return rej(new Error(`HTTP ${r.statusCode} da ${new URL(url).host}`)); }
      if (dest) {
        const f = fs.createWriteStream(dest);
        r.pipe(f); f.on('finish', () => f.close(() => res(dest))); f.on('error', rej); r.on('error', rej);
        return;
      }
      const pezzi = []; let n = 0;
      r.on('data', d => { n += d.length; if (n > 16 * 1024 * 1024) { r.destroy(); rej(new Error('troppo grande')); } else pezzi.push(d); });
      r.on('end', () => res(binario ? Buffer.concat(pezzi) : Buffer.concat(pezzi).toString('utf8')));
      r.on('error', rej);
    });
    req.on('error', rej);
    req.setTimeout(60000, () => req.destroy(new Error('tempo scaduto')));
  });
}
const sha256File = f => new Promise((res, rej) => {
  const h = crypto.createHash('sha256');
  fs.createReadStream(f).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
});
/** >0 se a è più nuova di b. Anche «26.12.4» contro «26.12.4-2» (la seconda uscita dello stesso giorno: quarto numero). */
function confrontaVersioni(a, b) {
  const pa = String(a).replace(/^v/, '').split(/[.-]/), pb = String(b).replace(/^v/, '').split(/[.-]/);
  for (let i = 0; i < 4; i++) { const d = (parseInt(pa[i], 10) || 0) - (parseInt(pb[i], 10) || 0); if (d) return d; }
  return 0;
}
function repoGitHub() {
  const r = leggiJson(path.join(ROOT, 'rilascio.json')) || {};
  const repo = String(amb('REPO') || r.repo || 'EDG-coder/Libre-VTT').trim();
  return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null;
}
/** La release più nuova (senza bozze né anteprime): { versione, assets, pagina } oppure null. */
async function ultimaRelease() {
  const repo = repoGitHub();
  if (!repo) return null;
  const lista = JSON.parse(await prendi(amb('API_RILASCI') || `https://api.github.com/repos/${repo}/releases?per_page=30`));
  const buone = (Array.isArray(lista) ? lista : [lista]).filter(j => j && j.tag_name && !j.draft && !j.prerelease)
    .map(j => ({ j, v: String(j.tag_name).replace(/^v/, '') })).sort((a, b) => confrontaVersioni(b.v, a.v));
  if (!buone.length) return null;
  const { j, v } = buone[0];
  // «raw»: la release com'è (ridotta), che l'app usa per mostrare subito le novità quando si clicca la notifica
  const raw = { tag_name: j.tag_name, html_url: j.html_url, body: String(j.body || '').slice(0, 20000), draft: false, prerelease: false,
    assets: (Array.isArray(j.assets) ? j.assets : []).map(x => ({ name: x.name, size: x.size, browser_download_url: x.browser_download_url })) };
  return { versione: v, assets: raw.assets, pagina: j.html_url || `https://github.com/${repo}/releases/latest`, raw };
}

// ---------- quale file, e se è firmato ----------
/** Il processore vero (Node per Intel con Rosetta/emulazione dice «x64» anche su ARM). */
function processore() {
  let a = process.arch;
  try {
    if (MAC && a === 'x64' && String(execFileSync('sysctl', ['-in', 'sysctl.proc_translated'], { encoding: 'utf8', timeout: 3000 })).trim() === '1') a = 'arm64';
    else if (WIN && a === 'x64' && (/ARM64/i.test(process.env.PROCESSOR_ARCHITEW6432 || '') || /ARM/i.test(process.env.PROCESSOR_IDENTIFIER || ''))) a = 'arm64';
  } catch {}
  return a;
}
/** Il file da scaricare per l'installazione senza finestre, tra quelli della release. */
function fileSilenzioso(assets) {
  const cpu = processore();
  const nomi = WIN ? [cpu === 'arm64' ? 'LIBRE-VTT-Setup-ARM64.exe' : 'LIBRE-VTT-Setup-x64.exe', 'LIBRE-VTT-Setup.exe']
    : MAC ? [cpu === 'arm64' ? 'LIBRE-VTT-Mac-AppleSilicon.dmg' : 'LIBRE-VTT-Mac-Intel.dmg', 'LIBRE-VTT.dmg']
    : [`Installa-LIBRE-VTT-Linux-${cpu}.sh`, 'Installa-LIBRE-VTT-Linux.sh'];
  for (const n of nomi) { const a = assets.find(x => x && x.name === n); if (a && a.browser_download_url) return { nome: a.name, url: a.browser_download_url, byte: a.size || 0 }; }
  return null;
}
const chiavePubblica = () => {
  try { const t = fs.readFileSync(CHIAVE_FILE, 'utf8'); return /BEGIN PUBLIC KEY/.test(t) ? crypto.createPublicKey(t) : null; } catch { return null; }
};
/** Il testo di SHA256SUMS.txt, se la sua firma è giusta (ed25519 con la chiave dentro l'app); altrimenti null. */
async function sommeFirmate(assets) {
  const chiave = chiavePubblica();
  const somme = assets.find(x => x && x.name === 'SHA256SUMS.txt'), firma = assets.find(x => x && x.name === 'SHA256SUMS.txt.sig');
  if (!chiave || !somme || !firma) return null;
  const testo = await prendi(somme.browser_download_url, { binario: true });
  const sig = Buffer.from((await prendi(firma.browser_download_url)).trim(), 'base64');
  return crypto.verify(null, testo, chiave, sig) ? testo.toString('utf8') : null;
}
/** La firma c'è e questo computer la sa controllare? Da qui dipende «sempre». */
const firmaPossibile = () => !!chiavePubblica();

// ---------- è aperto LIBRE VTT? ----------
function appAperta() {
  const porta = +(((leggiJson(CONF_FILE) || {}).porte || {}).ui || 4100);
  const prova = p => new Promise(res => {
    const r = http.get({ host: '127.0.0.1', port: p, path: '/api/stato', timeout: 1500 }, x => {
      let b = ''; x.on('data', d => { b += d; }); x.on('end', () => res(x.statusCode === 200 && b.includes('"piattaforma"')));
    });
    r.on('error', () => res(false)); r.on('timeout', () => { r.destroy(); res(false); });
  });
  return prova(porta);
}

// ---------- come si riapre LIBRE VTT (clic sulla notifica) ----------
function comandoAvvio() {
  const sopra = path.join(ROOT, '..');
  if (MAC) { const m = /^(.*?\.app)[\/\\]Contents[\/\\]/.exec(ROOT); if (m) return ['open', [m[1]]]; }
  if (WIN && fs.existsSync(path.join(sopra, 'avvia.ps1'))) return ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', path.join(sopra, 'avvia.ps1')]];
  if (!WIN && !MAC && fs.existsSync(path.join(sopra, 'avvia'))) return [path.join(sopra, 'avvia'), []];
  return [process.execPath, [path.join(__dirname, 'launcher.js')]];      // da un clone: lo stesso Node, lo stesso programma
}
function apriApp() {
  const [cmd, args] = comandoAvvio();
  try { const p = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true, env: process.env }); p.on('error', e => log('Non riesco ad aprire LIBRE VTT: ' + e.message)); p.unref(); }
  catch (e) { log('Non riesco ad aprire LIBRE VTT: ' + e.message); }
}

// ---------- notifica ----------
const TESTI = {
  it: { titolo: v => `È uscita LIBRE VTT ${v}`, corpo: 'Clicca questa notifica per scegliere come aggiornare: subito o stanotte.', corpoMac: 'Clicca «Scegli come aggiornare» per decidere: subito o stanotte.', scegli: 'Scegli come aggiornare', dopo: 'Più tardi' },
  en: { titolo: v => `LIBRE VTT ${v} is out`, corpo: 'Click this notification to choose how to update: now or tonight.', corpoMac: 'Click “Choose how to update” to decide: now or tonight.', scegli: 'Choose how to update', dopo: 'Later' }
};
const xml = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
/** Mostra l'avviso; se si clicca si apre LIBRE VTT. Non fa mai fallire il controllo: al peggio l'avviso non compare. */
async function notifica(versione) {
  const T = TESTI[lingua()];
  if (amb('NOTIFICA_PROVA')) { log(`[prova] notifica: ${T.titolo(versione)} — ${T.corpo}`); return 'prova'; }
  try {
    if (MAC) {
      // su Mac una notifica non dice se ci si clicca (serve un programma firmato): si usa una finestra con il pulsante
      const esc = s => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const r = spawnSync('osascript', ['-e', `display dialog "${esc(T.titolo(versione) + '\n\n' + T.corpoMac)}" buttons {"${esc(T.dopo)}", "${esc(T.scegli)}"} default button 2 with title "LIBRE VTT" giving up after 900`], { encoding: 'utf8', timeout: 920000 });
      if (/button returned:\s*Scegli|button returned:\s*Choose/.test(String(r.stdout))) apriApp();
      return 'mac';
    }
    if (WIN) {
      const lancio = 'libre-vtt-aggiorna:scegli';
      const ps = `[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast activationType="protocol" launch="${lancio}"><visual><binding template="ToastGeneric"><text>${xml(T.titolo(versione))}</text><text>${xml(T.corpo)}</text></binding></visual></toast>')
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))`;
      spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', ps], { timeout: 20000, windowsHide: true });
      return 'win';
    }
    // Linux: notify-send con il pulsante, se la sua versione lo sa fare; il clic apre l'app
    const base = ['--app-name=LIBRE VTT', '--icon=' + path.join(ROOT, 'web', 'icona.png'), '--expire-time=600000'];
    const conAzione = spawnSync('notify-send', [...base, '--action=scegli=' + T.scegli, '--wait', T.titolo(versione), T.corpo], { encoding: 'utf8', timeout: 600000 });
    if (conAzione.error && conAzione.error.code === 'ENOENT') { log('notify-send non c\'è: nessuna notifica (l\'app avvisa quando la apri).'); return 'nessuna'; }
    if (conAzione.status === 0) { if (/scegli/.test(conAzione.stdout || '')) apriApp(); return 'linux'; }
    spawnSync('notify-send', [...base, T.titolo(versione), T.corpo], { timeout: 20000 });     // notify-send vecchio: senza pulsante
    return 'linux-semplice';
  } catch (e) { log('Notifica non riuscita: ' + e.message); return 'errore'; }
}

// ---------- installare senza finestre ----------
function copiaPrecedente() {
  try {
    fs.rmSync(PRECEDENTE, { recursive: true, force: true });
    fs.mkdirSync(PRECEDENTE, { recursive: true });
    fs.cpSync(ROOT, path.join(PRECEDENTE, 'app'), { recursive: true, filter: s => !/[\/\\](\.git|node_modules)([\/\\]|$)/.test(s) });
    fs.writeFileSync(path.join(PRECEDENTE, 'versione.txt'), VERSIONE);
    return true;
  } catch (e) { log('Non riesco a tenere da parte la versione di prima: ' + e.message); return false; }
}
function rimettiPrecedente() {
  try {
    const da = path.join(PRECEDENTE, 'app');
    if (!fs.existsSync(path.join(da, 'package.json'))) return false;
    fs.rmSync(ROOT, { recursive: true, force: true });
    fs.cpSync(da, ROOT, { recursive: true });
    log('Rimessa la versione di prima: l\'installazione non era riuscita.');
    return true;
  } catch (e) { log('Non riesco a rimettere la versione di prima: ' + e.message); return false; }
}
const aspetta = (cmd, args, opz = {}) => new Promise(res => {
  const p = spawn(cmd, args, { stdio: 'ignore', windowsHide: true, ...opz });
  p.on('error', e => { log(`${cmd}: ${e.message}`); res(-1); });
  p.on('exit', c => res(c === null ? -1 : c));
});
/** Installa il file scaricato senza una finestra. Vero se è andata. */
async function installaSilenzioso(file) {
  if (WIN) return (await aspetta(file, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CLOSEAPPLICATIONS'])) === 0;
  if (MAC) {
    const m = /^(.*?\.app)[\/\\]Contents[\/\\]/.exec(ROOT);
    if (!m) { log('Su Mac l\'installazione senza finestre serve l\'app in Applicazioni: questa gira da un\'altra parte.'); return false; }
    const app = m[1], mont = fs.mkdtempSync(path.join(os.tmpdir(), 'libre-vtt-dmg-'));
    let montato = false;
    try {
      if (await aspetta('hdiutil', ['attach', '-nobrowse', '-readonly', '-noverify', '-mountpoint', mont, file]) !== 0) return false;
      montato = true;
      const nuova = fs.readdirSync(mont).find(n => n.endsWith('.app'));
      if (!nuova) { log('Nel .dmg non c\'è nessuna app.'); return false; }
      const accanto = app + '.nuova', vecchia = app + '.vecchia';
      fs.rmSync(accanto, { recursive: true, force: true }); fs.rmSync(vecchia, { recursive: true, force: true });
      if (await aspetta('ditto', [path.join(mont, nuova), accanto]) !== 0) { fs.rmSync(accanto, { recursive: true, force: true }); return false; }
      await aspetta('xattr', ['-dr', 'com.apple.quarantine', accanto]);
      fs.renameSync(app, vecchia);
      try { fs.renameSync(accanto, app); }
      catch (e) { fs.renameSync(vecchia, app); throw e; }      // com'era
      fs.rmSync(vecchia, { recursive: true, force: true });
      return true;
    } catch (e) { log('Installazione su Mac non riuscita: ' + e.message); return false; }
    finally { if (montato) await aspetta('hdiutil', ['detach', mont, '-force']); try { fs.rmSync(mont, { recursive: true, force: true }); } catch {} }
  }
  fs.chmodSync(file, 0o755);
  const dest = path.basename(ROOT) === 'app' ? path.join(ROOT, '..') : null;
  if (!dest || !fs.existsSync(path.join(dest, 'avvia'))) { log('Su Linux l\'installazione senza finestre serve l\'installazione fatta dall\'installatore: questa gira da un clone.'); return false; }
  return (await aspetta('bash', [file, '--si'], { env: { ...process.env, LIBRE_DEST: dest, LIBRE_UI: 'testo', LIBRE_NON_APRIRE: '1' } })) === 0;
}
// ---------- aggiornare solo i file cambiati ----------
// La release pubblica «app-files.json»: per ogni file del programma la sua impronta (SHA-256). L'elenco è tra i
// file di SHA256SUMS.txt, che è firmato: quindi si fida dell'elenco solo se la firma è giusta. I file cambiati
// si scaricano uno per uno dal tag della release e si accettano solo se l'impronta torna con l'elenco firmato.
// Se qualcosa non va (firma, rete, impronta, cartella non scrivibile, una versione troppo vecchia) si ricade
// sull'installatore intero; se la sostituzione si interrompe a metà, torna la versione di prima.
const MAX_BYTE_FILE = 80 * 1024 * 1024;
function percorsoSicuro(rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 300 || /[\\\0:]/.test(rel) || rel.startsWith('/')) return null;
  const pezzi = rel.split('/');
  if (pezzi.some(x => !x || x === '.' || x === '..')) return null;
  const dest = path.join(ROOT, ...pezzi);
  return dest.startsWith(ROOT + path.sep) ? dest : null;
}
async function elencoFile(rel) {
  const somme = await sommeFirmate(rel.assets);
  if (!somme) return { motivo: 'manca la firma' };
  const asset = rel.assets.find(x => x && x.name === 'app-files.json');
  if (!asset) return { motivo: 'questa release non ha l\'elenco dei file' };
  const riga = somme.split(/\r?\n/).find(r => r.trim().endsWith(' app-files.json') || r.trim().endsWith('*app-files.json'));
  const atteso = ((riga || '').match(/\b[a-f0-9]{64}\b/i) || [])[0];
  if (!atteso) return { motivo: 'l\'elenco dei file non è tra quelli firmati' };
  const dati = await prendi(asset.browser_download_url, { binario: true });
  if (crypto.createHash('sha256').update(dati).digest('hex') !== atteso.toLowerCase()) return { motivo: 'l\'elenco dei file non corrisponde alla firma' };
  let e; try { e = JSON.parse(dati.toString('utf8')); } catch { return { motivo: 'elenco illeggibile' }; }
  if (!e || typeof e.files !== 'object' || String(e.versione || '') !== rel.versione) return { motivo: 'l\'elenco non è di questa versione' };
  return { elenco: e };
}
/** Aggiorna i file del programma che sono cambiati. { fatto: true, cambiati, byte } oppure { fatto: false, motivo }. */
async function aggiornaSoloFile(rel) {
  const no = motivo => ({ fatto: false, motivo });
  if (amb('SOLO_INSTALLATORE')) return no('disattivato');
  if (fs.existsSync(path.join(ROOT, '.git'))) return no('questo è un clone di sviluppo');
  const repo = repoGitHub();
  if (!repo) return no('repository sconosciuto');
  const { elenco, motivo } = await elencoFile(rel);
  if (!elenco) return no(motivo);
  if (elenco.minimo && confrontaVersioni(VERSIONE, elenco.minimo) < 0) return no(`da una versione così vecchia serve l'installatore (minimo ${elenco.minimo})`);
  const cambiati = [];
  for (const [nome, d] of Object.entries(elenco.files)) {
    const dest = percorsoSicuro(nome);
    if (!dest || !d || !/^[a-f0-9]{64}$/i.test(String(d.sha256 || ''))) return no('elenco non valido');
    let uguale = false;
    try { uguale = fs.statSync(dest).isFile() && await sha256File(dest) === d.sha256.toLowerCase(); } catch {}
    if (!uguale) cambiati.push({ nome, dest, sha: d.sha256.toLowerCase(), byte: +d.byte || 0, exe: !!d.exe });
  }
  const totale = cambiati.reduce((n, f) => n + f.byte, 0);
  if (totale > MAX_BYTE_FILE) return no('i file cambiati sono troppi: meglio l\'installatore');
  if (!cambiati.length) return { fatto: true, cambiati: 0, byte: 0 };
  try { fs.accessSync(ROOT, fs.constants.W_OK); } catch { return no('la cartella del programma non è scrivibile'); }
  const base = amb('URL_FILE') || `https://raw.githubusercontent.com/${repo}/${rel.raw && rel.raw.tag_name || 'v' + rel.versione}`;
  const area = path.join(SCARICHI, 'file-' + rel.versione);
  fs.rmSync(SCARICHI, { recursive: true, force: true }); fs.mkdirSync(area, { recursive: true });
  log(`Scarico ${cambiati.length} file cambiati (${Math.round(totale / 1024)} KB)…`);
  const coda = cambiati.map((f, i) => { f.tmp = path.join(area, String(i)); return f; });
  let errore = null;
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let f; !errore && (f = coda.shift());) {
      try {
        await prendi(base + '/' + f.nome.split('/').map(encodeURIComponent).join('/'), { dest: f.tmp });
        if (await sha256File(f.tmp) !== f.sha) throw new Error(`${f.nome}: l'impronta non torna`);
      } catch (e) { errore = e; }
    }
  }));
  if (errore) { fs.rmSync(SCARICHI, { recursive: true, force: true }); return no(errore.message); }
  if (!copiaPrecedente()) return no('non riesco a tenere da parte la versione di prima');
  try {
    for (const f of cambiati) {
      fs.mkdirSync(path.dirname(f.dest), { recursive: true });
      let modo = f.exe ? 0o755 : 0o644; try { modo = fs.statSync(f.dest).mode & 0o777; } catch {}
      const nuovo = f.dest + '.nuovo';
      fs.copyFileSync(f.tmp, nuovo); fs.chmodSync(nuovo, modo); fs.renameSync(nuovo, f.dest);
    }
    if (String((leggiJson(path.join(ROOT, 'package.json')) || {}).version) !== rel.versione) throw new Error('la versione scritta non è quella attesa');
  } catch (e) { rimettiPrecedente(); fs.rmSync(SCARICHI, { recursive: true, force: true }); return no('sostituzione non riuscita: ' + e.message); }
  fs.rmSync(SCARICHI, { recursive: true, force: true });
  log(`Installata la ${rel.versione} (solo ${cambiati.length} file).`);
  return { fatto: true, cambiati: cambiati.length, byte: totale };
}
/** Fra un attimo riapre LIBRE VTT (da chiamare poco prima di chiudere): serve dopo un aggiornamento fatto dall'app aperta. */
function riapriFraPoco() {
  const [cmd, args] = comandoAvvio();
  // il programma da riaprire passa come argomenti (non dentro il testo del codice)
  const codice = "setTimeout(()=>{try{require('child_process').spawn(process.argv[1],process.argv.slice(2),{detached:true,stdio:'ignore',windowsHide:true}).unref()}catch{}},3500)";
  try { spawn(process.execPath, ['-e', codice, cmd, ...args], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); return true; } catch { return false; }
}
/** Scarica, controlla e installa la versione della release. Vero se la nuova versione è al suo posto. */
async function aggiorna(rel) {
  // prima la via leggera: solo i file del programma che sono cambiati (pochi MB, niente installatore)
  const leggero = await aggiornaSoloFile(rel).catch(e => ({ fatto: false, motivo: e.message }));
  if (leggero.fatto) return true;
  log('Aggiornamento dei soli file non possibile (' + leggero.motivo + '): uso l\'installatore intero.');
  const file = fileSilenzioso(rel.assets);
  if (!file) { log(`La ${rel.versione} non ha il file per questo computer.`); return false; }
  const somme = await sommeFirmate(rel.assets).catch(e => { log('Controllo della firma: ' + e.message); return null; });
  if (!somme) { log('Senza una firma valida non installo da solo.'); return false; }
  const riga = somme.split(/\r?\n/).find(r => r.trim().endsWith(' ' + file.nome) || r.trim().endsWith('*' + file.nome));
  const atteso = ((riga || '').match(/\b[a-f0-9]{64}\b/i) || [])[0];
  if (!atteso) { log(`${file.nome} non è nell'elenco firmato.`); return false; }
  fs.mkdirSync(SCARICHI, { recursive: true });
  for (const f of fs.readdirSync(SCARICHI)) { try { fs.rmSync(path.join(SCARICHI, f), { recursive: true, force: true }); } catch {} }
  const dest = path.join(SCARICHI, file.nome);
  log(`Scarico ${file.nome}…`);
  await prendi(file.url, { dest: dest + '.part' });
  if (await sha256File(dest + '.part') !== atteso.toLowerCase()) { fs.rmSync(dest + '.part', { force: true }); log('Il file scaricato non corrisponde all\'impronta firmata: non lo apro.'); return false; }
  fs.renameSync(dest + '.part', dest);
  if (await appAperta()) { log('Nel frattempo LIBRE VTT è stato aperto: rimando.'); return false; }
  copiaPrecedente();
  const fatto = await installaSilenzioso(dest);
  if (!fatto) { if (!MAC) rimettiPrecedente(); log(`L'installazione della ${rel.versione} non è riuscita.`); return false; }
  log(`Installata la ${rel.versione}.`);
  try { fs.rmSync(SCARICHI, { recursive: true, force: true }); } catch {}
  return true;
}

// ---------- un giro di controllo ----------
async function giro({ ora = false } = {}) {
  const imp = leggiImpostazioni();
  if (imp.modo === 'mai') return 'mai';
  if (await appAperta()) return 'aperta';          // l'app avvisa da sola; una partita non si tocca
  const s = leggiStato(), adesso = Date.now();
  // un «Aggiorna stanotte» già scelto: parte dopo l'orario, alla prima occasione
  if (s.stanotte && adesso >= s.stanotte.dopo) {
    const rel = await ultimaRelease().catch(() => null);
    delete s.stanotte; salvaStato(s);
    if (rel && confrontaVersioni(rel.versione, VERSIONE) > 0) { await aggiorna(rel).catch(e => log('Aggiornamento di stanotte: ' + e.message)); return 'stanotte'; }
    return 'stanotte-niente';
  }
  if (s.stanotte) return 'aspetto-la-notte';
  if (!ora && s.ultimoControllo && adesso - s.ultimoControllo < imp.ore * 3600e3 * 0.9) return 'presto';
  let rel;
  try { rel = await ultimaRelease(); } catch (e) { log('Controllo: GitHub non risponde (' + e.message + ').'); return 'offline'; }
  s.ultimoControllo = adesso; salvaStato(s);
  if (!rel || confrontaVersioni(rel.versione, VERSIONE) <= 0) return 'aggiornato';
  if (s.saltata === rel.versione) return 'saltata';
  if (imp.modo === 'sempre' && firmaPossibile()) {
    const fatto = await aggiorna(rel).catch(e => { log('Aggiornamento: ' + e.message); return false; });
    if (fatto) return 'installata';
    // non è riuscito: si ricade sull'avviso, così non resta tutto fermo senza dirlo
  } else if (imp.modo === 'sempre') log('Manca la chiave per controllare la firma: invece di installare da solo, chiedo.');
  if (s.avvisata !== rel.versione) {
    const s2 = leggiStato(); s2.avvisata = rel.versione; s2.proposta = { versione: rel.versione, quando: adesso, release: rel.raw }; salvaStato(s2);
    await notifica(rel.versione);
  }
  return 'avvisata';
}

// ---------- l'attività del sistema ----------
const NOME_ATTIVITA = 'LIBRE VTT aggiornamenti';
const SCRIPT = __filename;
const virgolette = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
function registraSistema() {
  if (amb('FINESTRA') === 'app') return;   // prototipo Electron: l'attività di sistema è dell'app installata, non la tocca
  fs.mkdirSync(USERDIR, { recursive: true });
  if (WIN) {
    // un piccolo .vbs lancia Node senza far comparire la finestra nera
    const vbs = path.join(USERDIR, 'aggiornatore.vbs');
    const env = amb('USERDIR') ? `CreateObject("WScript.Shell").Environment("Process")("LIBRE_USERDIR") = "${amb('USERDIR')}"\r\n` : '';
    fs.writeFileSync(vbs, `${env}CreateObject("WScript.Shell").Run """${process.execPath}"" ""${SCRIPT}""", 0, False\r\n`);
    const r = spawnSync('schtasks', ['/Create', '/TN', NOME_ATTIVITA, '/SC', 'HOURLY', '/TR', `wscript.exe "${vbs}"`, '/F'], { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) throw new Error('schtasks: ' + (r.stderr || r.stdout || r.error || '').toString().trim());
    // il clic sulla notifica riapre LIBRE VTT
    const [cmd, args] = comandoAvvio();
    const comando = [cmd, ...args].map(a => `"${a}"`).join(' ');
    for (const a of [['add', 'HKCU\\Software\\Classes\\libre-vtt-aggiorna', '/ve', '/d', 'URL:LIBRE VTT', '/f'],
                     ['add', 'HKCU\\Software\\Classes\\libre-vtt-aggiorna', '/v', 'URL Protocol', '/d', '', '/f'],
                     ['add', 'HKCU\\Software\\Classes\\libre-vtt-aggiorna\\shell\\open\\command', '/ve', '/d', comando, '/f']]) spawnSync('reg', a, { windowsHide: true });
    return;
  }
  const envUser = amb('USERDIR');
  if (MAC) {
    const plist = path.join(os.homedir(), 'Library', 'LaunchAgents', 'app.librevtt.aggiorna.plist');
    fs.mkdirSync(path.dirname(plist), { recursive: true });
    const e = s => xml(s);
    fs.writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>app.librevtt.aggiorna</string>
<key>ProgramArguments</key><array><string>${e(process.execPath)}</string><string>${e(SCRIPT)}</string></array>
${envUser ? `<key>EnvironmentVariables</key><dict><key>LIBRE_USERDIR</key><string>${e(envUser)}</string></dict>` : ''}
<key>StartInterval</key><integer>3600</integer>
<key>ProcessType</key><string>Background</string>
<key>LowPriorityIO</key><true/>
</dict></plist>
`);
    const uid = String(process.getuid ? process.getuid() : 501);
    spawnSync('launchctl', ['bootout', `gui/${uid}`, plist]);
    const r = spawnSync('launchctl', ['bootstrap', `gui/${uid}`, plist], { encoding: 'utf8' });
    if (r.status !== 0) { const l = spawnSync('launchctl', ['load', '-w', plist], { encoding: 'utf8' }); if (l.status !== 0) throw new Error('launchctl: ' + (r.stderr || l.stderr || '').trim()); }
    return;
  }
  // Linux: un timer di systemd dell'utente; senza systemd, una riga di cron
  const cartella = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'systemd', 'user');
  const haSystemd = spawnSync('systemctl', ['--user', 'show-environment'], { encoding: 'utf8' }).status === 0;
  if (haSystemd) {
    fs.mkdirSync(cartella, { recursive: true });
    fs.writeFileSync(path.join(cartella, 'libre-vtt-aggiorna.service'), `[Unit]
Description=LIBRE VTT: controllo degli aggiornamenti

[Service]
Type=oneshot
${envUser ? `Environment=LIBRE_USERDIR=${envUser}\n` : ''}ExecStart=${virgolette(process.execPath)} ${virgolette(SCRIPT)}
Nice=19
`);
    fs.writeFileSync(path.join(cartella, 'libre-vtt-aggiorna.timer'), `[Unit]
Description=LIBRE VTT: controllo degli aggiornamenti, ogni ora

[Timer]
OnCalendar=hourly
RandomizedDelaySec=300
Persistent=true

[Install]
WantedBy=timers.target
`);
    spawnSync('systemctl', ['--user', 'daemon-reload']);
    const r = spawnSync('systemctl', ['--user', 'enable', '--now', 'libre-vtt-aggiorna.timer'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('systemctl: ' + (r.stderr || '').trim().split('\n').pop());
    return;
  }
  const attuale = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  const righe = (attuale.status === 0 ? attuale.stdout : '').split('\n').filter(r => r && !r.includes('# libre-vtt-aggiorna'));
  righe.push(`17 * * * * ${envUser ? `LIBRE_USERDIR=${virgolette(envUser)} ` : ''}${virgolette(process.execPath)} ${virgolette(SCRIPT)} # libre-vtt-aggiorna`);
  const c = spawnSync('crontab', ['-'], { input: righe.join('\n') + '\n', encoding: 'utf8' });
  if (c.status !== 0) throw new Error('crontab: ' + (c.stderr || c.error || 'non disponibile'));
}
function togliSistema() {
  if (amb('FINESTRA') === 'app') return;   // prototipo Electron: l'attività di sistema è dell'app installata, non la tocca
  if (WIN) {
    spawnSync('schtasks', ['/Delete', '/TN', NOME_ATTIVITA, '/F'], { windowsHide: true });
    spawnSync('reg', ['delete', 'HKCU\\Software\\Classes\\libre-vtt-aggiorna', '/f'], { windowsHide: true });
    try { fs.rmSync(path.join(USERDIR, 'aggiornatore.vbs'), { force: true }); } catch {}
    return;
  }
  if (MAC) {
    const plist = path.join(os.homedir(), 'Library', 'LaunchAgents', 'app.librevtt.aggiorna.plist');
    spawnSync('launchctl', ['bootout', `gui/${process.getuid ? process.getuid() : 501}`, plist]);
    spawnSync('launchctl', ['unload', plist]);
    try { fs.rmSync(plist, { force: true }); } catch {}
    return;
  }
  spawnSync('systemctl', ['--user', 'disable', '--now', 'libre-vtt-aggiorna.timer']);
  const cartella = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'systemd', 'user');
  for (const f of ['libre-vtt-aggiorna.service', 'libre-vtt-aggiorna.timer']) { try { fs.rmSync(path.join(cartella, f), { force: true }); } catch {} }
  spawnSync('systemctl', ['--user', 'daemon-reload']);
  const attuale = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  if (attuale.status === 0 && attuale.stdout.includes('# libre-vtt-aggiorna')) {
    spawnSync('crontab', ['-'], { input: attuale.stdout.split('\n').filter(r => r && !r.includes('# libre-vtt-aggiorna')).join('\n') + '\n' });
  }
}

module.exports = { normalizza, leggiImpostazioni, leggiStato, programmaStanotte, annullaStanotte, prossimaNotte, registraSistema, togliSistema,
  firmaPossibile, sommeFirmate, giro, notifica, ultimaRelease, aggiornaSoloFile, riapriFraPoco, confrontaVersioni, MODI, ORE_MIN, ORE_MAX, LOG_FILE, STATO_FILE };

if (require.main === module) {
  const a = process.argv.slice(2);
  (async () => {
    if (a.includes('--registra')) { registraSistema(); return console.log('Registrato.'); }
    if (a.includes('--togli')) { togliSistema(); return console.log('Tolto.'); }
    const r = await giro({ ora: a.includes('--ora') });
    log('giro: ' + r);
  })().catch(e => { log('Errore: ' + (e && e.message)); process.exitCode = 1; });
}
