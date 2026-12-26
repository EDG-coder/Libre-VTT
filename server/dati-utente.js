// ---------- Su disco quello che il tavolo tiene nel browser (lato pagina: web/js/base/su-disco.js) ----------
// Nella campagna: i progetti del map maker (data/mm-bozza.json e data/mm-progetto-<scena>.json, così entrano da
// soli nei backup) e le immagini importate «Miei» (mapmaker/miei/). Nella cartella dell'utente (DIR, solo se
// l'app la indica): preferenze, memoria dei plugin, modello dei dadi, suonerie importate.
'use strict';
const fs = require('fs'), path = require('path');

const MAX_PROGETTO = 5 * 1024 * 1024, MAX_MIO = 4.5 * 1024 * 1024, MAX_FILE = 30 * 1024 * 1024, MAX_PREF = 8 * 1024 * 1024;
const ARCHIVI = new Set(['dadi', 'suonerie']);
const SCENA = /^[a-z0-9]{1,40}$/i, MIO = /^mio:[\w-]{1,40}$/, NOME = /^[\w-]{1,60}$/;

const leggi = f => { try { return fs.readFileSync(f); } catch { return null; } };
const leggiJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const elenco = d => { try { return fs.readdirSync(d).filter(n => n.endsWith('.json')).sort(); } catch { return []; } };
function scrivi(f, dati) {                                  // scrittura atomica
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', dati);
  fs.renameSync(f + '.tmp', f);
}
const togli = f => fs.rmSync(f, { force: true });

function crea(CAMP, DIR, { send, json }) {
  const DATA = path.join(CAMP, 'data'), MIEI = path.join(CAMP, 'mapmaker', 'miei');
  const PREF = DIR && path.join(DIR, 'preferenze.json');
  const progetto = id => id ? path.join(DATA, 'mm-progetto-' + id + '.json') : path.join(DATA, 'mm-bozza.json');
  const mio = id => path.join(MIEI, id.replace(':', '-') + '.json');
  const scene = () => new Set(['board.json', 'world.json'].flatMap(f => ((leggiJson(path.join(DATA, f)) || {}).scenes || []).map(s => s && s.id)));

  function corpo(req, res, massimo, poi) {
    const parti = []; let n = 0, troppo = false;
    req.on('data', d => { n += d.length; if (n > massimo) { troppo = true; send(res, 413, 'Dati troppo grandi'); req.destroy(); } else parti.push(d); });
    req.on('end', () => {
      if (troppo) return;
      try { poi(Buffer.concat(parti)); } catch { send(res, 400, 'Dati non validi'); }
    });
  }
  const fatto = res => json(res, 200, { ok: true });

  return function gestisci(req, res, route, q) {
    const metodo = req.method, p = route.slice(metodo.length + 1);
    if (route === 'GET /api/dati') return json(res, 200, { ls: DIR ? leggiJson(PREF) || {} : null });
    if (route === 'PUT /api/dati/ls') {
      if (!DIR) return send(res, 404, 'Non trovato');
      return corpo(req, res, MAX_PREF, b => {
        const tutto = leggiJson(PREF) || {};
        for (const [k, v] of Object.entries(JSON.parse(b))) if (typeof v === 'string') tutto[k] = v; else delete tutto[k];
        scrivi(PREF, JSON.stringify(tutto));
        fatto(res);
      });
    }
    if (p === '/api/dati/progetto') {
      const id = q.get('id') || '';
      if (id && !SCENA.test(id)) return send(res, 400, 'Richiesta non valida');
      const f = progetto(id);
      if (metodo === 'GET') return send(res, 200, leggi(f) || 'null', 'application/json');
      if (metodo === 'DELETE') { togli(f); return fatto(res); }
      if (metodo === 'PUT') return corpo(req, res, MAX_PROGETTO, b => {
        const doc = JSON.parse(b);
        if (!doc || doc.v !== 1) throw new Error('progetto');
        // passaggio dei dati di prima: riempie solo i vuoti, e solo per le scene di questa campagna
        if (q.get('migra')) {
          const s = scene(), di = id || doc.di || doc.scena;
          if (fs.existsSync(f) || di && !s.has(di)) return json(res, 200, { ok: false });
        }
        scrivi(f, b);
        fatto(res);
      });
    }
    if (route === 'GET /api/dati/miei') return json(res, 200, { miei: elenco(MIEI).map(n => leggiJson(path.join(MIEI, n))).filter(a => a && MIO.test(a.id)) });
    if (p === '/api/dati/mio') {
      const id = q.get('id') || '';
      if (!MIO.test(id)) return send(res, 400, 'Richiesta non valida');
      if (metodo === 'DELETE') { togli(mio(id)); return fatto(res); }
      if (metodo === 'PUT') return corpo(req, res, MAX_MIO, b => {
        const a = JSON.parse(b);
        if (!a || a.id !== id || !/^data:image\/(png|webp|jpeg);base64,/.test(a.src)) throw new Error('immagine');
        if (!(q.get('migra') && fs.existsSync(mio(id)))) scrivi(mio(id), b);
        fatto(res);
      });
    }
    if (p === '/api/dati/file') {
      const a = q.get('a'), k = q.get('k');
      if (!DIR || !ARCHIVI.has(a) || k !== null && !NOME.test(k)) return send(res, 404, 'Non trovato');
      const cart = path.join(DIR, a), dati = k && path.join(cart, k + '.bin'), info = k && path.join(cart, k + '.json');
      if (k === null) return json(res, 200, { voci: elenco(cart).map(n => ({ ...leggiJson(path.join(cart, n)), k: n.slice(0, -5) })) });
      if (metodo === 'GET') { const b = leggi(dati); return b ? send(res, 200, b, 'application/octet-stream') : send(res, 404, 'Non trovato'); }
      if (metodo === 'DELETE') { togli(info); togli(dati); return fatto(res); }
      if (metodo === 'PUT') return corpo(req, res, MAX_FILE, b => {
        scrivi(dati, b);
        scrivi(info, JSON.stringify({ nome: String(q.get('nome') || '').slice(0, 120), tipo: String(q.get('tipo') || '').slice(0, 80) }));
        fatto(res);
      });
    }
    return send(res, 405, 'Richiesta non consentita');
  };
}

module.exports = { crea };
