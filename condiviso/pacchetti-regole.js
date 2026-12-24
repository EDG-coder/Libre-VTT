// ---------- Libreria dei pacchetti extra: cosa può contenere un pacchetto ----------
// Un pacchetto è solo dati (immagini, audio, scene): niente codice, niente pagine, niente SVG. Le stesse regole
// valgono quando il sito costruisce il catalogo, quando il programma scarica e quando lo fa il browser.
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else radice.PACCHETTI = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MB = 1024 * 1024;
  const MAX_FILE = 25 * MB;               // il limite di un file sul sito (Cloudflare Pages)
  const MAX_PACCHETTO = 200 * MB;
  const MAX_FILE_PER_PACCHETTO = 500;
  const TIPI = ['stile', 'mappe', 'suoni'];
  // per tipo di voce: le estensioni ammesse e il peso massimo (i limiti sono quelli di soundboard e musica)
  const VOCI = {
    oggetto: { pacchetto: 'stile', est: /\.(png|webp|jpg|jpeg)$/i, max: 2 * MB },
    terreno: { pacchetto: 'stile', est: /\.(png|webp|jpg|jpeg)$/i, max: 2 * MB },
    mappa: { pacchetto: 'mappe', est: /\.(libre-scena\.zip|dd2vtt)$/i, max: MAX_FILE },
    effetto: { pacchetto: 'suoni', est: /\.(mp3|ogg|wav|m4a)$/i, max: 10 * MB },
    musica: { pacchetto: 'suoni', est: /\.(mp3|ogg|wav|m4a)$/i, max: MAX_FILE }
  };
  const IMMAGINE = /\.(png|webp|jpg|jpeg)$/i;

  const idValido = id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,40}$/.test(id);
  const percorsoValido = p => typeof p === 'string' && p.length <= 120 && p.split('/').every(s => /^[a-z0-9_][a-z0-9._-]*$/i.test(s));
  const testo = (v, max) => String(v == null ? '' : v).slice(0, max);
  const lingue = (v, max) => typeof v === 'string' ? { it: testo(v, max), en: testo(v, max) }
    : { it: testo(v && v.it, max), en: testo(v && (v.en || v.it), max) };
  const numero = (v, da, a, d) => Number.isFinite(+v) && +v > 0 ? Math.min(a, Math.max(da, +v)) : d;

  /** La voce di catalogo ripulita (con l'elenco dei file, peso e impronta). Lancia se qualcosa non va. */
  function voce(j) {
    const no = m => { throw new Error('Pacchetto «' + testo(j && j.id, 40) + '»: ' + m); };
    if (!j || !idValido(j.id)) no('nome (id) non valido');
    if (!TIPI.includes(j.tipo)) no('tipo sconosciuto');
    if (!testo(j.licenza, 80).trim()) no('manca la licenza');
    if (!Array.isArray(j.files) || !j.files.length || j.files.length > MAX_FILE_PER_PACCHETTO) no('elenco dei file non valido');
    const files = new Map(); let totale = 0;
    for (const f of j.files) {
      if (!f || !percorsoValido(f.path) || files.has(f.path)) no('percorso non valido');
      if (!IMMAGINE.test(f.path) && !Object.values(VOCI).some(v => v.est.test(f.path))) no('tipo di file non ammesso: ' + f.path);
      if (!Number.isInteger(f.bytes) || f.bytes <= 0 || f.bytes > MAX_FILE) no('file troppo grande: ' + f.path);
      if (!/^[a-f0-9]{64}$/.test(f.sha256)) no('impronta non valida: ' + f.path);
      totale += f.bytes;
      files.set(f.path, { path: f.path, bytes: f.bytes, sha256: f.sha256 });
    }
    if (totale > MAX_PACCHETTO) no('pacchetto troppo grande');
    const contenuto = (Array.isArray(j.contenuto) ? j.contenuto : []).map(c => {
      const r = c && VOCI[c.tipo];
      if (!r || r.pacchetto !== j.tipo) no('voce non valida');
      const f = files.get(c.file);
      if (!f || !r.est.test(c.file) || f.bytes > r.max) no('file non valido per la voce: ' + c.file);
      const out = { tipo: c.tipo, file: c.file, nome: lingue(c.nome, 60) };
      if (c.autore) out.autore = testo(c.autore, 80);             // chi l'ha fatta, se non è chi firma il pacchetto
      if (c.licenza) out.licenza = testo(c.licenza, 80);
      if (c.anteprima) { if (!files.has(c.anteprima) || !IMMAGINE.test(c.anteprima)) no('anteprima non valida'); out.anteprima = c.anteprima; }
      if (c.tipo === 'oggetto') out.w = numero(c.w, 0.2, 30, 1);
      if (c.tipo === 'terreno') { out.scala = Math.round(numero(c.scala, 1, 8, 3)); out.base = c.base === 'carta' ? 'carta' : 'base'; if (c.blocca === true) out.blocca = true; }
      return out;
    });
    if (!contenuto.length) no('è vuoto');
    if (j.anteprima && !(files.has(j.anteprima) && IMMAGINE.test(j.anteprima))) no('anteprima non valida');
    return {
      id: j.id, tipo: j.tipo, versione: testo(j.versione, 20) || '1', nome: lingue(j.nome, 60), descrizione: lingue(j.descrizione, 300),
      autore: testo(j.autore, 80), licenza: testo(j.licenza, 80), anteprima: j.anteprima || '', bytes: totale, files: [...files.values()], contenuto
    };
  }

  /** Il catalogo pubblicato: le voci buone (quelle sbagliate si saltano). */
  function catalogo(j) {
    const visti = new Set();
    return (j && Array.isArray(j.pacchetti) ? j.pacchetti : []).map(p => { try { return voce(p); } catch { return null; } })
      .filter(p => p && !visti.has(p.id) && visti.add(p.id));
  }

  return { voce, catalogo, idValido, percorsoValido, TIPI, MAX_FILE };
});
