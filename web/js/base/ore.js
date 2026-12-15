// ---------- Ore di gioco: «VTT aperto» e «gioco attivo» ----------
// Il conteggio sta nel server locale (cartella dell'utente, fuori dal programma): resta anche dopo gli aggiornamenti.
// «Aperto» = tavolo aperto; «attivo» = tavolo in primo piano e usato negli ultimi 60 secondi. Si vede in Impostazioni.
(function () {
  'use strict';
  if (document.documentElement.classList.contains('vista-giocatore')) return;
  const $ = id => document.getElementById(id);
  const tr = window.tr || (s => s);
  let ultimoMov = Date.now(), prima = Date.now(), inviando = false, fine = false;
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(e => addEventListener(e, () => { ultimoMov = Date.now(); }, { passive: true, capture: true }));
  const fmt = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? tr('{h} h {m} min', { h, m }) : tr('{m} min', { m }); };
  function mostra(j) {
    const sez = $('sezOre'); if (!sez || !j) return;
    sez.hidden = false;
    $('oreAperto').textContent = fmt(j.apertoSec); $('oreAttivo').textContent = fmt(j.attivoSec);
    $('oreDal').textContent = j.dal ? tr('Conteggio dal {data}', { data: j.dal }) : '';
  }
  function giro() {
    if (inviando || fine) return;
    const ora = Date.now(), dt = Math.min(120, Math.round((ora - prima) / 1000)); prima = ora;
    const attivo = !document.hidden && ora - ultimoMov < 60000 ? dt : 0;
    inviando = true;
    fetch('/api/ore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aperto: dt, attivo }) })
      .then(r => r.ok ? r.json() : null).then(mostra).catch(() => {}).finally(() => { inviando = false; });
  }
  fetch('/api/ore').then(r => r.ok ? r.json() : Promise.reject()).then(j => {
    mostra(j);
    const b = $('oreAzzera');
    if (b) b.addEventListener('click', () => { if (confirm(tr('Azzerare il conteggio delle ore di gioco?'))) fetch('/api/ore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"azzera":true}' }).then(r => r.json()).then(mostra).catch(() => {}); });
    setInterval(giro, 20000);
    addEventListener('pagehide', () => { fine = true; const dt = Math.min(120, Math.round((Date.now() - prima) / 1000)); try { navigator.sendBeacon('/api/ore', new Blob([JSON.stringify({ aperto: dt, attivo: !document.hidden && Date.now() - ultimoMov < 60000 ? dt : 0 })], { type: 'application/json' })); } catch { /* ok */ } });
  }).catch(() => {});
})();
