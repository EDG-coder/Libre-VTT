'use strict';
// Le righe lunghe del collegamento (mondo, nebbia, compendio, plugin…) sono testo molto ripetitivo: si
// mandano compresse. Una riga compressa comincia con «~» (un JSON comincia sempre con «{»), poi il testo
// compresso (deflate) in base64, che passa dappertutto dove passa del testo (tubo, relay, WebSocket).
// Si comprime solo per chi l'ha chiesto con «z: 1» nel saluto: chi non lo sa fare riceve le righe di sempre.
const zlib = require('zlib');

const SOGLIA = 1024;                       // sotto, il guadagno non vale il lavoro
let ultimoT = '', ultimoZ = '';            // lo stesso messaggio a più giocatori si comprime una volta sola

/** La riga com'è, o compressa se si guadagna davvero. */
function impacchetta(testo) {
  if (typeof testo !== 'string' || testo.length < SOGLIA) return testo;
  if (testo === ultimoT) return ultimoZ;
  let out = testo;
  try {
    const z = zlib.deflateRawSync(testo, { level: 1 }).toString('base64');
    if (z.length + 1 < testo.length * 0.9) out = '~' + z;
  } catch {}
  ultimoT = testo; ultimoZ = out;
  return out;
}
/** Il contrario: una riga compressa torna testo, il resto non si tocca. Dà errore se la riga è rovinata. */
function spacchetta(riga) {
  if (typeof riga !== 'string' || riga.charCodeAt(0) !== 126) return riga;
  return zlib.inflateRawSync(Buffer.from(riga.slice(1), 'base64'), { maxOutputLength: 64 * 1024 * 1024 }).toString('utf8');
}
module.exports = { impacchetta, spacchetta, SOGLIA };
