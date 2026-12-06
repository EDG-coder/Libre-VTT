// Libre-VTT dentro Discord (Activity). Non fa niente fuori da Discord: si accende solo se la pagina sta in un iframe
// servito da <id-app>.discordsays.com. In quel caso:
//   1. dice a Discord che la pagina è pronta (il «ciao» dell'Embedded App SDK, scritto qui a mano: il SDK è un
//      pacchetto da impacchettare, e il sito non ha bundler né dipendenze);
//   2. se si è arrivati sulla pagina di presentazione, va direttamente a «Gioca ora»;
//   3. mette window.LIBRE_DISCORD: il resto del sito lo usa per far passare il relay dal proxy di Discord
//      (wss://<host>/.proxy/relay), perché Discord blocca ogni altro indirizzo.
(function () {
  'use strict';
  if (!/\.discordsays\.com$/i.test(location.hostname)) return;
  const ID_APP = '1579182563119857736';
  const CH = 'libre-discord-attivita';
  const q = new URLSearchParams(location.search);
  let p = null;
  try { p = JSON.parse(sessionStorage.getItem(CH) || 'null'); } catch { /* ok */ }
  if (q.get('frame_id')) {
    p = { frame_id: q.get('frame_id'), instance_id: q.get('instance_id') || '', platform: q.get('platform') || '' };
    try { sessionStorage.setItem(CH, JSON.stringify(p)); } catch { /* ok */ }
  }
  window.LIBRE_DISCORD = Object.assign({ host: location.host }, p || {});
  // a chi rispondere: il sito che ci ha aperti (discord.com); dopo un cambio di pagina il «referrer» siamo noi stessi, e allora «*»
  function origineDiscord() { try { const o = new URL(document.referrer).origin; return o === location.origin ? '*' : o; } catch { return '*'; } }
  // il saluto: [0, {v, encoding, client_id, frame_id}] alla finestra di Discord; la risposta READY non serve aspettarla
  if (p && p.frame_id) {
    try { (window.parent.opener || window.parent).postMessage([0, { v: 1, encoding: 'json', client_id: ID_APP, frame_id: p.frame_id }], origineDiscord()); } catch { /* ok */ }
  }
  // la prima pagina è quella di presentazione: dentro Discord si vuole subito «Gioca ora» (con gli stessi parametri)
  if (/^\/(it\/|eng\/)?(index\.html)?$/.test(location.pathname)) location.replace('/gioca-ora/' + location.search);
})();
