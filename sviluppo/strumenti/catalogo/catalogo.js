#!/usr/bin/env node
// ---------- Plugin catalogue: checks, index, DCO ----------
// No dependencies. Used by the «Plugin catalogue» workflow on every pull request that touches
// catalogo-plugins/, and by hand:
//
//   node sviluppo/strumenti/catalogo/catalogo.js check [--root <repo>] [--base <repo>] [--json]
//   node sviluppo/strumenti/catalogo/catalogo.js indice [--root <repo>]      (rewrites indice.json)
//   node sviluppo/strumenti/catalogo/catalogo.js includi [--root <repo>] [--dest <cartella>]   (copia i plugin accettati in plugins-inclusi/, per le app per telefono)
//   node sviluppo/strumenti/catalogo/catalogo.js paths <file-with-changed-paths>
//   node sviluppo/strumenti/catalogo/catalogo.js dco <base-sha> <head-sha> [--root <repo>] [--author <github-user>]
//
// SECURITY: in a pull request from a fork this script comes from the BASE branch and only READS the
// plugin files of the pull request as data. Nothing from the plugin is ever executed here.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const TOOL_ROOT = path.resolve(__dirname, '..', '..', '..');
const { createPlugins, satisfies, ID_RE, KNOWN_PERMISSIONS } = require(path.join(TOOL_ROOT, 'server', 'plugins.js'));

const CATALOG = 'catalogo-plugins';
const FORMAT = 1;
// Licences accepted: free software that can be combined with the AGPL-3.0 of LIBRE VTT.
const LICENSES = ['AGPL-3.0-only', 'AGPL-3.0-or-later', 'GPL-3.0-only', 'GPL-3.0-or-later', 'LGPL-3.0-only', 'LGPL-3.0-or-later',
  'Apache-2.0', 'MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'MPL-2.0', 'Unlicense', 'CC0-1.0', 'CC-BY-4.0'];
const MAX_PLUGIN_BYTES = 2 * 1024 * 1024;   // the whole folder
const MAX_FILE_BYTES = 1024 * 1024;         // one file
const MAX_FILES = 60;
const GITHUB_USER = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;   // what a GitHub username can look like
const ALLOWED_EXT = ['.json', '.js', '.css', '.md', '.txt', '.png', '.webp', '.jpg', '.jpeg', '.svg', '.woff2', '.mp3', '.ogg'];
const NO_EXT_OK = ['LICENSE', 'LICENCE', 'NOTICE'];

// ---------- helpers ----------
const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const flag = name => process.argv.includes(name);
const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const appVersion = () => readJson(path.join(TOOL_ROOT, 'package.json'), {}).version || '0.0.0';
const catalogDir = root => path.join(root, CATALOG);

/** The plugins of a catalogue, read EXACTLY like the app reads them (same code: server/plugins.js). */
function readCatalog(root) {
  const dir = path.join(catalogDir(root), 'plugins');
  if (!fs.existsSync(dir)) return [];
  const stateFile = path.join(os.tmpdir(), 'catalogo-sin-stato-' + process.pid + '.json');   // never created
  const all = createPlugins({ dir, stateFile, appVersion: appVersion() }).list();
  return all;
}

/** Everything in the folder, hidden files and links included (the app's reader skips them silently). */
function rawWalk(root) {
  const out = [];
  const walk = rel => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      out.push({ rel: r, link: e.isSymbolicLink(), dir: e.isDirectory(), file: e.isFile(), hidden: e.name.startsWith('.') });
      if (e.isDirectory() && !e.isSymbolicLink()) walk(r);
    }
  };
  walk('');
  return out;
}

/** What a sandbox plugin's code uses, and the permission each use needs. */
const USES = [
  [/\bvtt\s*\.\s*on\s*\(\s*['"`]chat\.message['"`]/, 'chat.read'],
  [/\bvtt\s*\.\s*chat\s*\.\s*write\b/, 'chat.write'],
  [/\bvtt\s*\.\s*commands\s*\.\s*add\b/, 'chat.commands'],
  [/\bvtt\s*\.\s*ui\s*\.\s*button\b/, 'ui.buttons'],
  [/\bvtt\s*\.\s*ui\s*\.\s*notify\b/, 'ui.notify'],
  [/\bvtt\s*\.\s*on\s*\(\s*['"`](?:spell|attack|damage|sheet|hp|slot|turn|token)\.\w+['"`]/, 'game.read'],
  [/\bvtt\s*\.\s*(?:tokens|turns)\b|\bvtt\s*\.\s*sheets\s*\.\s*(?:list|get|spells)\b|\bvtt\s*\.\s*sheets\s*\.\s*data\s*\.\s*get\b/, 'game.read'],
  [/\bvtt\s*\.\s*sheets\s*\.\s*(?:spendSlot|recoverSlot|setHp)\b|\bvtt\s*\.\s*sheets\s*\.\s*data\s*\.\s*set\b/, 'game.write'],
  [/\bvtt\s*\.\s*net\s*\.\s*(?:send|on)\b/, 'plugin.net']
];
// The code cannot be pinned by a hash if it can load more code later: these are errors for everybody.
const REMOTE_CODE = [
  [/\beval\s*\(/, 'uses eval()'],
  [/\bnew\s+Function\s*\(/, 'uses new Function()'],
  [/\bimportScripts\s*\(/, 'uses importScripts()'],
  [/\bimport\s*\(\s*(?!['"`]\.{1,2}\/)/, 'uses a dynamic import() that is not a fixed file of the plugin'],
  [/\bimport\s*(?:[\w*{}\s,]+\s+from\s*)?['"`](?:https?:)?\/\//, 'imports code from the internet'],
  [/createElement\s*\(\s*['"`]script['"`]\s*\)/, 'creates <script> elements'],
  [/\.src\s*=\s*['"`](?:https?:)?\/\//, 'sets a source from the internet'],
  [/<script[^>]+src\s*=/i, 'writes a <script src>']
];
// Not forbidden, but the reviewer must look at them (full access only: a sandbox has no internet anyway).
const NEEDS_EYES = [
  [/\bfetch\s*\(/, 'calls fetch()'], [/\bXMLHttpRequest\b/, 'uses XMLHttpRequest'], [/\bWebSocket\b/, 'uses WebSocket'],
  [/\bsendBeacon\b/, 'uses sendBeacon'], [/\bdocument\s*\.\s*cookie\b/, 'reads cookies'], [/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/, 'uses browser storage directly'],
  [/https?:\/\/[^\s'"`)]+/, 'has a web address in the code'], [/\bwindow\s*\.\s*open\b|\blocation\s*(?:\.\s*href)?\s*=/, 'opens or changes pages'],
  [/\bnavigator\s*\.\s*(?:clipboard|geolocation|mediaDevices)\b/, 'uses clipboard / location / camera / microphone'],
  [/\batob\s*\(|\\x[0-9a-f]{2}.*\\x[0-9a-f]{2}.*\\x[0-9a-f]{2}|String\s*\.\s*fromCharCode\s*\([^)]{40,}\)/i, 'has hidden or encoded text']
];

/** The problems of one plugin: { errors: [], notes: [] } (notes = «look here» for the reviewer). */
function checkPlugin(p, root) {
  const errors = [], notes = [];
  const folder = path.join(catalogDir(root), 'plugins', p.folder);
  for (const e of p.errors) errors.push(e);
  if (p.id !== p.folder) errors.push(`the folder is called «${p.folder}» but the plugin id is «${p.id}»: they must be the same`);

  // manifest
  const m = readJson(path.join(folder, 'plugin.json'), {});
  if (!/^\d+\.\d+\.\d+$/.test(m.version || '')) errors.push('«version» must be like 1.0.0');
  // the author is the person who answers for the plugin: their GitHub username, and nothing else
  if (typeof m.author !== 'string' || !GITHUB_USER.test(m.author)) errors.push('«author» must be the GitHub username of the person who answers for the plugin, and nothing else (no real name, no email, no team name)');
  const hasText = v => typeof v === 'string' ? v.trim().length >= 5 : v && typeof v === 'object' && Object.values(v).some(s => typeof s === 'string' && s.trim().length >= 5);
  if (!hasText(m.name)) errors.push('«name» is missing');
  if (!hasText(m.description)) errors.push('«description» is missing');
  if (!(m.description && typeof m.description === 'object' && m.description.en) && typeof m.description !== 'string') errors.push('«description» needs an English text: {"en": "…"}');
  if (!LICENSES.includes(m.license)) errors.push(`«license» is «${m.license || 'missing'}»: use an SPDX name of free software compatible with the AGPL-3.0 (${LICENSES.join(', ')})`);
  if (!(typeof m.source === 'string' && /^https:\/\//.test(m.source))) errors.push('«source» must be the https address of the repository where the plugin lives');
  if (typeof m.libreVtt !== 'string' || !m.libreVtt.trim() || m.libreVtt.trim() === '*') errors.push('«libreVtt» is missing: say which versions it works with, e.g. ">=3.8"');
  else if (!satisfies(appVersion(), m.libreVtt)) errors.push(`«libreVtt» (${m.libreVtt}) does not include the current version ${appVersion()}`);
  if (m.eta === 18 || (typeof m.eta === 'number' && m.eta > 16)) errors.push('«eta»: content for adults (18+) is not accepted in the catalogue; the highest age is 16');
  else if (![3, 7, 12, 16].includes(m.eta)) errors.push('«eta» is missing: the age you recommend, 3, 7, 12 or 16 (criteria: docs/plugin-contributing-template.md)');
  else if (m.eta >= 7 && !(m.etaMotivi && typeof m.etaMotivi === 'object' && typeof m.etaMotivi.en === 'string' && m.etaMotivi.en.trim().length >= 10)) errors.push('«etaMotivi» is missing: from 7+ up say why in a few words, e.g. {"it": "…", "en": "mild fantasy violence"}');
  if (m.filtro !== undefined) {
    if (!(m.filtro && typeof m.filtro === 'object' && typeof m.filtro.salta === 'boolean')) errors.push('«filtro» is {"salta": true, "motivo": {…}} or missing');
    else if (m.filtro.salta && m.eta !== 16) errors.push('«filtro.salta» (asking the player not to filter the plugin\'s texts) is only allowed for 16+ plugins');
    else if (m.filtro.salta && !(m.filtro.motivo && typeof m.filtro.motivo === 'object' && typeof m.filtro.motivo.en === 'string' && m.filtro.motivo.en.trim().length >= 20)) errors.push('«filtro.motivo» is missing: say why the plugin needs its texts not to be filtered (it, en)');
  }
  if (m.archived !== undefined && typeof m.archived !== 'boolean') errors.push('«archived» is true or false');
  // beta phase and Discord forum (both optional): «beta» shows an extra warning before the download; «forum» is the plugin's post in the Discord forum
  if (m.beta !== undefined && typeof m.beta !== 'boolean') errors.push('«beta» is true or false');
  if (m.forum !== undefined && !(typeof m.forum === 'string' && /^https:\/\/(discord\.com\/channels\/\d+\/\d+(\/\d+)?|discord\.gg\/[\w-]+)$/.test(m.forum))) errors.push('«forum» must be the address of the plugin\'s post in the Discord forum (https://discord.com/channels/…)');
  if (m.beta === true && !m.forum) notes.push('BETA without «forum»: create the plugin\'s post in the Discord forum and put its address in «forum» before merging');
  if (m.access !== undefined && !['sandbox', 'full'].includes(m.access)) errors.push('«access» is «sandbox» or «full»');
  for (const x of p.warnings) notes.push(x);

  // files
  const walk = rawWalk(folder);
  const files = walk.filter(w => w.file);
  if (!walk.some(w => w.rel === 'README.md')) errors.push('README.md is missing: say what the plugin does and how to use it');
  if (!walk.some(w => w.rel === 'CONTRIBUTING.md')) errors.push('CONTRIBUTING.md is missing: how to report bugs and contribute (template: docs/plugin-contributing-template.md)');
  if (!walk.some(w => /^(LICENSE|LICENCE|COPYING)(\.md|\.txt)?$/.test(w.rel))) errors.push('LICENSE is missing: put the text of the licence in the plugin folder');
  if (files.length > MAX_FILES) errors.push(`${files.length} files: the maximum is ${MAX_FILES}`);
  let total = 0;
  for (const w of walk) {
    if (w.link) { errors.push(`${w.rel} is a link: links are not allowed`); continue; }
    if (w.hidden) { errors.push(`${w.rel} is a hidden file: remove it`); continue; }
    if (!w.file) continue;
    const size = fs.statSync(path.join(folder, w.rel)).size;
    total += size;
    const ext = path.extname(w.rel).toLowerCase();
    if (!ALLOWED_EXT.includes(ext) && !(ext === '' && NO_EXT_OK.includes(path.basename(w.rel)))) errors.push(`${w.rel}: «${ext || 'no extension'}» files are not allowed in the catalogue`);
    if (size > MAX_FILE_BYTES) errors.push(`${w.rel} is ${(size / 1024).toFixed(0)} KB: the maximum for a file is ${MAX_FILE_BYTES / 1024} KB`);
    // executables in disguise
    const head = fs.readFileSync(path.join(folder, w.rel)).subarray(0, 4);
    if ((head[0] === 0x4d && head[1] === 0x5a) || (head[0] === 0x7f && head[1] === 0x45) || (head[0] === 0x50 && head[1] === 0x4b) || (head[0] === 0x23 && head[1] === 0x21))
      errors.push(`${w.rel} looks like a program or an archive`);
    if (ext === '.json') { try { JSON.parse(fs.readFileSync(path.join(folder, w.rel), 'utf8')); } catch { errors.push(`${w.rel} is not valid JSON`); } }
    if (ext === '.svg' && /<script|on\w+\s*=|javascript:/i.test(fs.readFileSync(path.join(folder, w.rel), 'utf8'))) errors.push(`${w.rel}: an SVG cannot contain scripts`);
  }
  if (total > MAX_PLUGIN_BYTES) errors.push(`the plugin is ${(total / 1024).toFixed(0)} KB: the maximum is ${MAX_PLUGIN_BYTES / 1024} KB`);
  if (!p.style && !p.client && !p.compendium) errors.push('it has nothing to apply: add style.css, client.js or data/compendium/<pack>/pacchetto.json');

  // code
  const jsFiles = files.filter(w => w.rel.endsWith('.js'));
  const code = jsFiles.map(w => fs.readFileSync(path.join(folder, w.rel), 'utf8')).join('\n');
  if (typeof m.eta === 'number' && m.eta < 12 && /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bsendBeacon\b/.test(code)) errors.push('the code connects to the internet: «eta» must be at least 12');
  for (const [re, why] of REMOTE_CODE) if (re.test(code)) errors.push(`the code ${why}: the plugin must carry all its code, or the fingerprint (hash) means nothing`);
  if (p.access === 'sandbox') {
    const used = USES.filter(([re]) => re.test(code)).map(u => u[1]);
    for (const u of used) if (!p.permissions.includes(u)) errors.push(`the code uses «${u}» but plugin.json does not declare it in «permissions»`);
    for (const d of p.permissions) if (KNOWN_PERMISSIONS.includes(d) && !used.includes(d)) notes.push(`it declares «${d}» but the code does not seem to use it`);
    if (/^\s*(import|export\s+\{[^}]*\}\s+from)\b/m.test(code.replace(/export\s+(async\s+)?function/g, ''))) errors.push('a sandbox plugin is a single file: no «import»');
    if (jsFiles.length > 1) errors.push('a sandbox plugin has just one JavaScript file (client.js)');
    for (const [re, why] of NEEDS_EYES.slice(0, 3)) if (re.test(code)) notes.push(`the code ${why}: it does not work in a sandbox`);
  } else if (p.access === 'full') {
    if (typeof m.fullAccessReason !== 'string' || m.fullAccessReason.trim().length < 30) errors.push('a full-access plugin needs «fullAccessReason» in plugin.json: at least a sentence on why the sandbox is not enough');
    notes.push('FULL ACCESS: it runs with the same powers as LIBRE VTT itself: read the whole code');
    for (const [re, why] of NEEDS_EYES) if (re.test(code)) notes.push(`the code ${why}`);
    if (p.permissions.length) notes.push('«permissions» is ignored for full access');
  }
  if (p.scope === 'network') notes.push('scope «network»: it changes what or how the table communicates');
  return { errors, notes };
}

/** The pinned record of one plugin: what goes in indice.json. */
const entryOf = p => ({
  id: p.id, version: p.version, hash: p.hash, access: p.access, permissions: p.access === 'sandbox' ? p.permissions.slice().sort() : [],
  kinds: p.kinds, license: p.license, author: p.author, files: p.files, bytes: p.bytes
});
const indexOf = list => ({ format: FORMAT, plugins: list.filter(p => !p.errors.length).map(entryOf).sort((a, b) => a.id.localeCompare(b.id)) });

function readBlocklist(root) {
  const b = readJson(path.join(catalogDir(root), 'lista-nera.json'), null);
  if (!b || b.format !== FORMAT || !Array.isArray(b.blocked)) return { ok: false, blocked: [] };
  return { ok: true, blocked: b.blocked };
}

// ---------- commands ----------
function cmdCheck() {
  const WHO = arg('--author', '');
  const root = path.resolve(arg('--root', TOOL_ROOT));
  const baseRoot = arg('--base') && path.resolve(arg('--base'));
  const list = readCatalog(root);
  const out = { plugins: [], global: [] };
  const err = m => out.global.push(m);

  // loose files in the plugins folder
  const pdir = path.join(catalogDir(root), 'plugins');
  if (fs.existsSync(pdir)) for (const e of fs.readdirSync(pdir, { withFileTypes: true })) {
    if (e.name === '.gitkeep') continue;
    if (!e.isDirectory()) err(`${CATALOG}/plugins/${e.name} is not a folder: each plugin is a folder`);
    else if (e.name.startsWith('.')) err(`${CATALOG}/plugins/${e.name}: hidden folders are not allowed`);
    else if (!ID_RE.test(e.name)) err(`${CATALOG}/plugins/${e.name}: the folder name must be the plugin id (a-z, 0-9, . _ -)`);
  }

  const bl = readBlocklist(root);
  if (!bl.ok) err(`${CATALOG}/lista-nera.json is missing or not valid (format ${FORMAT}, «blocked» list)`);
  const blockedHash = new Set(bl.blocked.map(b => b.hash).filter(Boolean)), blockedId = new Set(bl.blocked.filter(b => !b.hash).map(b => b.id));

  const baseIndex = baseRoot ? readJson(path.join(catalogDir(baseRoot), 'indice.json'), { plugins: [] }) : null;
  const baseById = new Map(((baseIndex && baseIndex.plugins) || []).map(e => [e.id, e]));
  const index = readJson(path.join(catalogDir(root), 'indice.json'), null);
  if (!index || index.format !== FORMAT || !Array.isArray(index.plugins)) err(`${CATALOG}/indice.json is missing or not valid: run  node sviluppo/strumenti/catalogo/catalogo.js indice`);
  const inIndex = new Map(((index && index.plugins) || []).map(e => [e.id, e]));

  for (const p of list) {
    const r = checkPlugin(p, root);
    if (blockedId.has(p.id)) r.errors.push('this id is in the blocklist (lista-nera.json): it cannot be in the catalogue');
    if (blockedHash.has(p.hash)) r.errors.push('these exact files are in the blocklist (lista-nera.json)');
    const pinned = inIndex.get(p.id);
    if (!p.errors.length) {
      if (!pinned) r.errors.push('it is not in indice.json: run  node sviluppo/strumenti/catalogo/catalogo.js indice  and commit the result');
      else if (JSON.stringify(pinned) !== JSON.stringify(entryOf(p))) r.errors.push(`indice.json does not match the files (the hash is ${p.hash.slice(0, 12)}…): run  node sviluppo/strumenti/catalogo/catalogo.js indice  and commit the result`);
      const before = baseById.get(p.id);
      // a new or changed plugin must be signed with the username of the person who sends it
      if (WHO && (!before || before.hash !== p.hash) && String(p.author).toLowerCase() !== WHO.toLowerCase()) r.errors.push(`«author» is «${p.author}» but the pull request is sent by «${WHO}»: the author must be the GitHub username of whoever sends the plugin and takes responsibility for it`);
      if (before && before.hash !== p.hash) {
        if (!satisfies(p.version, '>' + before.version)) r.errors.push(`the files changed but the version is still ${p.version} (it was ${before.version}): raise «version»`);
        else r.notes.push(`UPDATE of an accepted plugin: ${before.version} → ${p.version}. Review the whole difference`);
        if (before.access !== p.access) r.notes.push(`ACCESS CHANGED: ${before.access} → ${p.access}`);
        const added = p.permissions.filter(x => !before.permissions.includes(x));
        if (added.length) r.notes.push(`NEW PERMISSIONS: ${added.join(', ')}`);
      } else if (!before && baseIndex) r.notes.push('NEW plugin in the catalogue');
    }
    out.plugins.push({ id: p.id, folder: p.folder, version: p.version, access: p.access, permissions: p.permissions, hash: p.hash, bytes: p.bytes, files: p.files, ...r });
  }
  for (const id of inIndex.keys()) if (!list.some(p => p.id === id)) err(`indice.json lists «${id}» but there is no such plugin folder: run the «indice» command`);

  const errors = out.global.length + out.plugins.reduce((n, p) => n + p.errors.length, 0);
  if (flag('--json')) console.log(JSON.stringify(out, null, 2));
  else {
    for (const g of out.global) console.log(`✗ ${g}`);
    for (const p of out.plugins) {
      console.log(`\n${p.errors.length ? '✗' : '✓'} ${p.id} ${p.version} (${p.access}, ${p.files} files, ${(p.bytes / 1024).toFixed(0)} KB)`);
      for (const e of p.errors) console.log(`   ✗ ${e}`);
      for (const n of p.notes) console.log(`   • ${n}`);
    }
    console.log(`\n${out.plugins.length} plugin(s) checked, ${errors} problem(s).`);
  }
  process.exit(errors ? 1 : 0);
}

function cmdIndice() {
  const root = path.resolve(arg('--root', TOOL_ROOT));
  const list = readCatalog(root);
  const bad = list.filter(p => p.errors.length);
  if (bad.length) { for (const p of bad) console.error(`✗ ${p.folder}: ${p.errors.join('; ')}`); process.exit(1); }
  const f = path.join(catalogDir(root), 'indice.json');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(indexOf(list), null, 2) + '\n');
  console.log(`${f}: ${list.length} plugin(s)`);
}


/** For the phone and tablet apps: the plugins of the catalogue are copied into plugins-inclusi/ at build time, so
 *  they ship inside the app (code downloaded after review is not allowed by the stores). They stay off until the
 *  person switches them on in ⚙ › Plugin. Only plugins that pass every check are copied. */
function cmdIncludi() {
  const root = path.resolve(arg('--root', TOOL_ROOT));
  const dest = path.resolve(arg('--dest', path.join(root, 'plugins-inclusi')));
  const list = readCatalog(root);
  const bl = readBlocklist(root);
  const index = readJson(path.join(catalogDir(root), 'indice.json'), { plugins: [] });
  const pinned = new Map((index.plugins || []).map(e => [e.id, e]));
  const bad = [], ok = [];
  for (const p of list) {
    const r = checkPlugin(p, root);
    const e = pinned.get(p.id);
    if (r.errors.length || !e || e.hash !== p.hash || bl.blocked.some(b => b.id === p.id && (!b.hash || b.hash === p.hash))) bad.push(p.folder); else ok.push(p);
  }
  if (bad.length) { console.error('Plugins that do not pass the checks (not included): ' + bad.join(', ')); process.exit(1); }
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(dest, { withFileTypes: true })) if (e.isDirectory() && !e.name.startsWith('.')) fs.rmSync(path.join(dest, e.name), { recursive: true, force: true });
  for (const p of ok) fs.cpSync(path.join(catalogDir(root), 'plugins', p.folder), path.join(dest, p.folder), { recursive: true });
  console.log(`${ok.length} plugin(s) copied into ${dest}`);
}

/** A pull request from a fork may touch ONE plugin folder and indice.json, nothing else. */
function cmdPaths() {
  const files = fs.readFileSync(process.argv[3], 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
  const ids = new Set(), bad = [];
  for (const f of files) {
    const m = new RegExp('^' + CATALOG + '/plugins/([a-z0-9][a-z0-9._-]{0,63})/[^\\0]+$').exec(f);
    if (m && !f.includes('..')) ids.add(m[1]);
    else if (f !== CATALOG + '/indice.json') bad.push(f);
  }
  if (bad.length) { console.log('A plugin pull request may only change files inside its own folder catalogo-plugins/plugins/<id>/ and catalogo-plugins/indice.json. Not allowed:'); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(1); }
  if (ids.size > 1) { console.log(`One plugin per pull request: this one touches ${[...ids].join(', ')}.`); process.exit(1); }
  console.log(ids.size ? `OK: only the plugin «${[...ids][0]}» and the index.` : 'OK: nothing to check.');
}

/** Every commit of the pull request needs «Signed-off-by: Name <email>» (the Developer Certificate of Origin). */
function cmdDco() {
  const [base, head] = [process.argv[3], process.argv[4]];
  if (!/^[0-9a-f]{7,40}$/.test(base || '') || !/^[0-9a-f]{7,40}$/.test(head || '')) { console.error('usage: dco <base-sha> <head-sha>'); process.exit(2); }
  const cwd = path.resolve(arg('--root', process.cwd()));
  const r = spawnSync('git', ['log', '--no-merges', '--format=%H%x1f%an%x1f%ae%x1f%B%x1e', `${base}..${head}`], { cwd, encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr); process.exit(2); }
  const bad = [], WHO = arg('--author', '');
  let n = 0;
  for (const rec of r.stdout.split('\x1e').map(s => s.trim()).filter(Boolean)) {
    const [sha, an, ae, body] = rec.split('\x1f');
    n++;
    const sign = [...String(body || '').matchAll(/^Signed-off-by: (.+) <[^<>\s]+@[^<>\s]+>\s*$/gm)].map(x => x[1].trim());
    // signed off with the GitHub username of the person who sends the plugin, and nothing else
    const ok = WHO ? sign.some(x => x.toLowerCase() === WHO.toLowerCase()) : sign.length > 0;
    if (!ok) bad.push(`${sha.slice(0, 10)} (${an})`);
  }
  if (bad.length) {
    console.log(WHO ? `These commits are not signed off with your GitHub username «${WHO}» (Developer Certificate of Origin, https://developercertificate.org): the line must be  Signed-off-by: ${WHO} <your email>` : 'These commits have no «Signed-off-by» line (Developer Certificate of Origin, https://developercertificate.org):');
    bad.forEach(b => console.log('  ✗ ' + b));
    console.log('\nFix: set  git config user.name "<your GitHub username>"  then  git rebase --signoff <base>  and  git push --force-with-lease   (or commit with  git commit -s )');
    process.exit(1);
  }
  console.log(`OK: ${n} commit(s), all signed off.`);
}

const cmd = process.argv[2];
({ check: cmdCheck, indice: cmdIndice, includi: cmdIncludi, paths: cmdPaths, dco: cmdDco }[cmd] || (() => { console.error('commands: check | indice | includi | paths | dco'); process.exit(2); }))();
