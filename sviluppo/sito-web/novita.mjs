// La pagina «Novità» del sito (/novita/) e il suo feed (/novita/feed.xml): le note di tutte le release di GitHub,
// dalla più nuova, in italiano e in inglese. Si rifanno a ogni costruzione del sito, quindi a ogni rilascio.
// Senza rete (o se GitHub risponde male) resta almeno la versione di .github/novita.md, e la costruzione non si ferma.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const REPO = 'EDG-coder/Libre-VTT';
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MESI_IT = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MESI_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dataIt = d => `${d.getUTCDate()} ${MESI_IT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const dataEn = d => `${MESI_EN[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

// confronto di versioni «26.12.4» e «3.12.1» (anche «26.12.4-2»)
const num = v => String(v).replace(/^v/, '').split(/[.-]/).map(x => parseInt(x, 10) || 0);
export function confronta(a, b) { const x = num(a), y = num(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; }

// la sezione «## …» che comincia con il titolo dato, fino al «##» dopo
function sezione(testo, inizio) {
  const righe = String(testo || '').split(/\r?\n/), da = righe.findIndex(r => inizio.test(r));
  if (da < 0) return null;
  const out = [];
  for (const r of righe.slice(da + 1)) { if (/^##\s/.test(r) || /^LIBRE VTT, (the virtual tabletop|il tavolo)/.test(r)) break; out.push(r); }
  return out.join('\n').trim() || null;
}
function inline(t) {
  return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
}
// un markdown semplice (titoletti in grassetto, elenchi, paragrafi), con l'HTML sempre protetto
export function mdHtml(md) {
  const out = []; let ul = false;
  const chiudi = () => { if (ul) { out.push('</ul>'); ul = false; } };
  for (const r of String(md).split(/\r?\n/)) {
    const m = r.match(/^\s*[-*]\s+(.*)$/), t = r.match(/^\*\*([^*]+)\*\*:?\s*$/), h = r.match(/^#{3,}\s+(.*)$/);
    if (m) { if (!ul) { out.push('<ul>'); ul = true; } out.push('<li>' + inline(m[1]) + '</li>'); }
    else if (t) { chiudi(); out.push('<h4>' + inline(t[1]) + '</h4>'); }
    else if (h) { chiudi(); out.push('<h4>' + inline(h[1]) + '</h4>'); }
    else if (r.trim()) { chiudi(); out.push('<p>' + inline(r.trim()) + '</p>'); }
    else chiudi();
  }
  chiudi();
  return out.join('\n');
}
// i primi punti dell'elenco (per il riquadro «Ultima versione»)
function primiPunti(md, n) {
  const v = []; for (const r of String(md || '').split(/\r?\n/)) { const m = r.match(/^\s*[-*]\s+(.*)$/); if (m) v.push(m[1]); if (v.length >= n) break; }
  return v;
}
function breve(t) {   // il punto in una riga: toglie il grassetto e taglia
  const s = t.replace(/\*\*/g, '').replace(/`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  return s.length > 170 ? s.slice(0, 167).replace(/\s+\S*$/, '') + '…' : s;
}

async function scaricaRelease() {
  // per le prove senza rete: NOVITA_RELEASE_JSON = un file con la risposta di GitHub (gh api repos/…/releases)
  if (process.env.NOVITA_RELEASE_JSON) return JSON.parse(readFileSync(process.env.NOVITA_RELEASE_JSON, 'utf8'));
  const intest = { Accept: 'application/vnd.github+json', 'User-Agent': 'libre-vtt-sito' };
  if (process.env.GITHUB_TOKEN) intest.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const tutte = [];
  for (let p = 1; p <= 5; p++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${p}`, { headers: intest, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('GitHub: HTTP ' + r.status);
    const l = await r.json(); tutte.push(...l); if (l.length < 100) break;
  }
  return tutte;
}
function daNovitaMd(radice, versione) {
  const f = join(radice, '.github', 'novita.md');
  if (!existsSync(f)) return [];
  return [{ tag_name: 'v' + versione, published_at: new Date().toISOString(), body: readFileSync(f, 'utf8'), draft: false, prerelease: false }];
}

export async function costruisciNovita(radice, out, urlSito, versione, modelloPagina, lista) {
  let rel;
  try { rel = lista || await scaricaRelease(); }
  catch (e) { console.warn('Novità: non riesco a leggere le release (' + e.message + '): uso solo .github/novita.md.'); rel = daNovitaMd(radice, versione); }
  const versioni = [];
  for (const j of rel) {
    if (!j || !j.tag_name || j.draft || j.prerelease) continue;
    const v = String(j.tag_name).replace(/^v/, '');
    if (!/^\d+(\.\d+)*(-\d+)?$/.test(v)) continue;
    const it = sezione(j.body, /^##\s+Novit/i), en = sezione(j.body, /^##\s+What.?s new/i);
    if (!it && !en) continue;      // le prime release non hanno note
    versioni.push({ v, data: new Date(j.published_at || Date.now()), it, en });
  }
  versioni.sort((a, b) => confronta(b.v, a.v));
  if (!versioni.length) { console.warn('Novità: nessuna versione con note.'); }
  const blocco = (md, lingua, mancaEn) => md
    ? `<div class="l-${lingua}">${mancaEn ? '<p class="nota">English notes are not available for this version: here they are in Italian.</p>' : ''}${mdHtml(md)}</div>` : '';
  const art = versioni.map((x, i) => `<article class="rilascio" id="v${esc(x.v)}">
  <h2>${esc(x.v)} <span class="data"><span class="l-it">${dataIt(x.data)}</span><span class="l-en">${dataEn(x.data)}</span></span>${i === 0 ? ' <span class="ultima l-it">ultima</span><span class="ultima l-en">latest</span>' : ''}</h2>
  ${blocco(x.it || x.en, 'it', false)}
  ${blocco(x.en || x.it, 'en', !x.en)}
  <p class="nota"><a href="https://github.com/${REPO}/releases/tag/v${esc(x.v)}" rel="noopener" data-t="Pagina della versione su GitHub">Pagina della versione su GitHub</a></p>
</article>`).join('\n');
  const cartella = join(out, 'novita'); mkdirSync(cartella, { recursive: true });
  writeFileSync(join(cartella, 'index.html'), modelloPagina.replaceAll('<!--SITO_URL-->', urlSito).replace('<!--NOVITA-->', art || '<p class="nota" data-t="Non riesco a leggere le novità adesso. Le trovi su GitHub.">Non riesco a leggere le novità adesso. Le trovi su GitHub.</p>'));
  // il feed (Atom): ogni versione con le note in inglese e in italiano
  const agg = versioni.length ? versioni[0].data : new Date();
  const voci = versioni.slice(0, 30).map(x => `  <entry>
    <id>${urlSito}/novita/#v${esc(x.v)}</id>
    <title>LIBRE VTT ${esc(x.v)}</title>
    <link href="${urlSito}/novita/#v${esc(x.v)}"/>
    <updated>${x.data.toISOString()}</updated>
    <content type="html">${esc((x.en ? '<h3>English</h3>' + mdHtml(x.en) : '') + (x.it ? '<h3>Italiano</h3>' + mdHtml(x.it) : ''))}</content>
  </entry>`).join('\n');
  writeFileSync(join(cartella, 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${urlSito}/novita/</id>
  <title>LIBRE VTT · Novità / What's new</title>
  <link href="${urlSito}/novita/feed.xml" rel="self"/>
  <link href="${urlSito}/novita/"/>
  <updated>${agg.toISOString()}</updated>
${voci}
</feed>
`);
  // il riquadro «Ultima versione» di /scarica/
  let riquadro = '';
  if (versioni.length) {
    const x = versioni[0], lista = (md, l) => `<ul class="l-${l}">${primiPunti(md, 4).map(p => '<li>' + inline(breve(p)) + '</li>').join('')}</ul>`;
    riquadro = `<div class="ultima-versione">
      <h2><span data-t="Ultima versione">Ultima versione</span> ${esc(x.v)} <span class="data"><span class="l-it">${dataIt(x.data)}</span><span class="l-en">${dataEn(x.data)}</span></span></h2>
      ${lista(x.it || x.en, 'it')}${lista(x.en || x.it, 'en')}
      <p class="nota"><a class="btn" href="../novita/" data-t="Tutte le novità, versione per versione">Tutte le novità, versione per versione</a></p>
    </div>`;
  }
  return { riquadro, ultima: versioni.length ? versioni[0].v : null, quante: versioni.length };
}
