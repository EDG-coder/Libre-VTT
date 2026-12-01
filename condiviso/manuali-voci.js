// ---------- Riconoscere le voci lette da un manuale importato ----------
// Le voci che l'utente ha letto da un manuale che possiede restano solo sul suo dispositivo (vedi
// server/manuali-privati.js): il server di gioco non le mette nel deposito e non le manda ai giocatori.
// Qui c'è solo il riconoscimento, uguale nell'app e nel browser del master che conduce dal sito.
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else radice.ManualiVoci = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // la licenza che il lettore dei manuali scrive nel pacchetto, in italiano o in inglese
  const LICENZA_MANUALE = /^\s*(Copiato da un manuale che possiedi|Copied from a book you own|Copied from a manual you own)/i;

  /** Il pacchetto (il suo pacchetto.json, o la testa che il master manda) viene da un manuale importato? */
  function èManuale(j) {
    if (!j || typeof j !== 'object') return false;
    if (j.privato === true) return true;
    if (LICENZA_MANUALE.test(String(j.licenza || ''))) return true;
    return !!(j.usoPersonale && /^manuale-/.test(String(j.id || '')));
  }

  /** Un JSON del deposito (il file di un pacchetto che il master manda ai giocatori) contiene un manuale? */
  function jsonConManuale(testo) {
    let j; try { j = JSON.parse(testo); } catch { return false; }
    return !!(j && typeof j === 'object' && j.pacchetto && èManuale(j.pacchetto));
  }

  return { LICENZA_MANUALE, èManuale, jsonConManuale };
});
