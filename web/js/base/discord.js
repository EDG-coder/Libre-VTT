// ---------- Discord: «Sta giocando a Libre-VTT» ----------
// Acceso di default (si spegne da Impostazioni › Discord), dice all'app Discord aperta su questo computer che sta giocando.
// Va attraverso il server locale (/api/discord): non esce niente da qui verso altri siti. Non mostra nomi di campagne,
// di scene o di personaggi, solo se fai il master o giochi e quante persone ci sono. Acceso solo dove c'è il server locale.
(function () {
  'use strict';
  if (document.documentElement.classList.contains('vista-giocatore')) return;     // vista giocatore: solo la mappa, niente di tutto questo
  const $ = id => document.getElementById(id);
  const tr = window.tr || (s => s);
  const CH = 'libre-discord';
  const inizio = Date.now();
  let attivo = localStorage.getItem(CH) !== '0', timer = 0, ultimaChiave = '';

  function dati() {
    let master = false, n = 1;
    try { master = typeof isMaster === 'function' && isMaster(); } catch { /* ok */ }
    try { if (window.NET && Array.isArray(NET.players)) n = Math.max(1, NET.players.filter(p => p.online !== false).length); } catch { /* ok */ }
    const insieme = typeof netAs === 'function' && netAs();
    return {
      on: true, inizio,
      dettagli: master ? tr('Fa il master') : tr("Sta giocando"),
      stato: insieme && n > 1 ? tr('In partita con {n} persone', { n }) : tr('Al tavolo'),
      giocatori: insieme && n > 1 ? n : 0, max: insieme && n > 1 ? Math.max(n, 8) : 0
    };
  }
  function manda(d, sempre) {
    const chiave = JSON.stringify(d);
    if (chiave === ultimaChiave && !sempre) return;
    ultimaChiave = chiave;
    fetch('/api/discord', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: chiave }).catch(() => {});
  }
  function aggiorna() { if (attivo) manda(dati(), true); }      // ogni 20 secondi anche se non cambia niente: se Discord o il server si sono riavviati, la presenza torna
  function imposta(v) {
    attivo = !!v; localStorage.setItem(CH, v ? '1' : '0'); ultimaChiave = '';
    clearInterval(timer);
    if (attivo) { aggiorna(); timer = setInterval(aggiorna, 20000); } else manda({ on: false });
  }
  window.addEventListener('pagehide', () => { if (attivo) navigator.sendBeacon && navigator.sendBeacon('/api/discord', new Blob(['{"on":false}'], { type: 'application/json' })); });

  // la sezione delle impostazioni esiste solo se c'è il server locale (non sul sito, non sul telefono senza ponte)
  fetch('/api/discord').then(r => r.ok ? r.json() : Promise.reject()).then(() => {
    const sez = $('sezDiscord'), c = $('discordPresenza');
    if (!sez || !c) return;
    sez.hidden = false; c.checked = attivo;
    c.addEventListener('change', () => imposta(c.checked));
    if (attivo) imposta(true);
  }).catch(() => {});
})();
