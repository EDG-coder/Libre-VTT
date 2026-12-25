// ---------- Backup della campagna nell'app: la cartella vera, le richieste del tavolo e i tempi ----------
// Il lavoro vero sta in condiviso/backup-campagna.js (lo stesso del sito). Qui: la campagna come «cartella» (fs),
// le richieste api/backup…, il backup automatico ogni tot e quello alla chiusura.
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const B = require('../condiviso/backup-campagna.js');

/** La cartella della campagna, con l'interfaccia di condiviso/backup-campagna.js. */
function cartella(radice) {
  radice = path.resolve(radice);
  const abs = f => {
    const p = path.resolve(radice, String(f));
    if (p !== radice && !p.startsWith(radice + path.sep)) throw new Error('percorso fuori dalla campagna: ' + f);
    return p;
  };
  return {
    radice,
    async leggi(f) { try { return await fs.promises.readFile(abs(f)); } catch { return null; } },
    async scrivi(f, byte) {
      const p = abs(f);
      await fs.promises.mkdir(path.dirname(p), { recursive: true });
      await fs.promises.writeFile(p + '.tmp', byte);
      await fs.promises.rename(p + '.tmp', p);                 // scrittura atomica: mai un file a metà
    },
    async togli(f) { await fs.promises.rm(abs(f), { force: true }); },
    async elenca(d) {
      let voci; try { voci = await fs.promises.readdir(abs(d), { withFileTypes: true }); } catch { return []; }
      const out = [];
      for (const e of voci) {
        if (e.name.endsWith('.tmp')) continue;
        if (e.isDirectory()) out.push({ name: e.name, dir: true, size: 0 });
        else if (e.isFile()) { let size = 0; try { size = (await fs.promises.stat(path.join(abs(d), e.name))).size; } catch {} out.push({ name: e.name, dir: false, size }); }
      }
      return out;
    },
    async togliDir(d) { try { await fs.promises.rmdir(abs(d)); } catch {} }
  };
}

const ID = /^[\w-]{1,40}$/;
function corpo(req, res, max, fn) {
  const parti = []; let n = 0, troppo = false;
  req.on('data', d => { n += d.length; if (n > max) { troppo = true; res.writeHead(413); res.end(); req.destroy(); } else parti.push(d); });
  req.on('end', () => { if (!troppo) fn(Buffer.concat(parti).toString('utf8')); });
}
/** Il comando che apre una cartella nel Finder / Esplora file. */
function apriCartella(dir) {
  const cmd = process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  try { const p = spawn(cmd, [dir], { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); return true; } catch { return false; }
}

/** radice: la cartella della campagna. send/json: quelli di server.js. */
function crea(radice, { send, json }) {
  const C = cartella(radice);
  let automatico = null;
  const errore = (res, e) => json(res, 409, { ok: false, errore: (e && e.message) || 'errore sconosciuto' });
  async function gestisci(req, res, route, q) {
    try {
      switch (route) {
        case 'GET /api/backup': return json(res, 200, { ...(await B.stato(C)), cartella: path.join(C.radice, B.CART), puoAprire: ['win32', 'darwin', 'linux'].includes(process.platform), chiusura: true, zip: false, aggiorna: 'pagina' });
        case 'POST /api/backup': {
          const r = await B.crea(C, { tipo: q.get('tipo') === 'auto' ? 'auto' : 'manuale', nome: q.get('nome') || '', forza: q.get('forza') === '1' });
          return json(res, 200, { ...r, ok: r.fatto });
        }
        case 'GET /api/backup/usata': return json(res, 200, { usata: await B.usata(C, q.get('nome') || '') });
        case 'PUT /api/backup/impostazioni':
          return corpo(req, res, 4096, async t => { let j; try { j = JSON.parse(t); } catch { return send(res, 400, 'JSON non valido'); } json(res, 200, { ok: true, impostazioni: await B.salvaImpostazioni(C, j) }); });
        case 'DELETE /api/backup': { const id = q.get('id'); if (!ID.test(id || '')) return send(res, 400, 'Richiesta non valida'); return json(res, 200, { ok: await B.elimina(C, id) }); }
        case 'POST /api/backup/blocca': { const id = q.get('id'); if (!ID.test(id || '')) return send(res, 400, 'Richiesta non valida'); return json(res, 200, { ok: await B.blocca(C, id, q.get('si') === '1') }); }
        case 'POST /api/backup/nome': { const id = q.get('id'); if (!ID.test(id || '')) return send(res, 400, 'Richiesta non valida'); return json(res, 200, { ok: await B.rinomina(C, id, q.get('nome') || '') }); }
        case 'POST /api/backup/ripristina': {
          const id = q.get('id'); if (!ID.test(id || '')) return send(res, 400, 'Richiesta non valida');
          try { return json(res, 200, await B.ripristina(C, id)); } catch (e) { return errore(res, e); }
        }
        case 'POST /api/backup/apri': {
          await fs.promises.mkdir(path.join(C.radice, B.CART), { recursive: true });
          return json(res, 200, { ok: apriCartella(path.join(C.radice, B.CART)) });
        }
      }
    } catch (e) { return errore(res, e); }
    return send(res, 405, 'Richiesta non consentita');
  }
  /** Il backup automatico ogni tot (e quello alla chiusura, quando il programma riceve l'ordine di fermarsi). */
  function avvia() {
    if (automatico) return;
    automatico = B.avvia(C);
    let chiudendo = false;
    for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => {
      if (chiudendo) return; chiudendo = true;
      const fine = () => process.exit(0);
      setTimeout(fine, 8000).unref();                            // se ci mette troppo si esce lo stesso
      B.allaChiusura(C).catch(() => {}).finally(fine);
    });
  }
  return { gestisci, avvia, C };
}

module.exports = { crea, cartella };
