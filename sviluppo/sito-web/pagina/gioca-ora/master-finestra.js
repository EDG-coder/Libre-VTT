// Il master dentro «Gioca ora»: il tavolo di chi conduce dal browser (/gioca/?master) si apre qui sopra, a tutta
// pagina e senza barre. «Torna alla home», dal tavolo, lo nasconde: la partita resta accesa e la home mostra il codice,
// «Apri il tavolo» e «Chiudi la partita», come nell'app.
(function () {
  const $ = id => document.getElementById(id);
  const fin = $('masterFin'), frame = $('masterFrame');
  if (!fin || !frame) return;
  let acceso = false;
  const lingua = () => document.documentElement.lang === 'en' ? 'en' : 'it';
  const mostra = si => { fin.hidden = !si; document.body.classList.toggle('master-aperto', si); };
  function apri(extra) {
    if (!acceso) { frame.src = '../gioca/?master&incorniciato=1' + (typeof extra === 'string' ? extra : ''); acceso = true; }
    mostra(true); frame.focus();
  }
  function chiudi() {
    mostra(false); frame.src = 'about:blank'; acceso = false;
    $('boxPronto').hidden = true; window.LIBRE_HOME.disegna();
  }
  window.LIBRE_MASTER = { apri };
  $('apriMaster').addEventListener('click', () => apri());
  $('apriStrada').addEventListener('click', () => apri('&strada=scegli'));
  $('prontoVai').addEventListener('click', () => apri());
  $('prontoChiudi').addEventListener('click', () => {
    const msg = lingua() === 'en' ? 'Close the game? Players will be disconnected. Unsaved changes could be lost.' : 'Chiudere la partita? I giocatori verranno scollegati e le modifiche non salvate potrebbero andare perse.';
    if (window.confirm(msg)) chiudi();
  });
  $('prontoCopia').addEventListener('click', async () => {
    const b = $('prontoCopia'), i = $('prontoCodice');
    try { await navigator.clipboard.writeText(i.value); b.textContent = lingua() === 'en' ? 'Copied' : 'Copiato'; setTimeout(() => { b.textContent = lingua() === 'en' ? 'Copy' : 'Copia'; }, 1400); }
    catch { i.select(); }
  });
  // quello che il tavolo dentro la finestra racconta alla home
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return;
    const d = e.data;
    if (d.libre === 'master-aperta') { $('prontoNome').textContent = String(d.nome || ''); $('prontoCodice').value = String(d.codice || ''); }
    else if (d.libre === 'master-home') {
      if (!d.aperta) { chiudi(); return; }
      mostra(false); $('boxPronto').hidden = false; window.LIBRE_HOME.disegna(); $('prontoVai').focus();
    } else if (d.libre === 'master-unisciti') { chiudi(); window.LIBRE_HOME.unisco(true); }
  });
  addEventListener('beforeunload', e => { if (acceso) { e.preventDefault(); e.returnValue = ''; } });
  if (/[?&]master\b/.test(location.search) || location.hash === '#master') apri();
})();
