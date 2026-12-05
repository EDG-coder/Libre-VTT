// La finestra del master dentro «Gioca ora»: il tavolo di chi conduce dal browser (/gioca/?master) si apre qui sopra,
// in una finestra della pagina e non più in un'altra pagina. «Riduci» la nasconde ma la partita resta aperta (si riapre
// dalla pillola in basso); «Chiudi la partita» la termina. Il tavolo, se chiede «Torna alla home», manda un messaggio.
(function () {
  const $ = id => document.getElementById(id);
  const fin = $('masterFin'), frame = $('masterFrame'), pillola = $('masterPillola');
  if (!fin || !frame) return;
  let acceso = false;
  const lingua = () => document.documentElement.lang === 'en' ? 'en' : 'it';
  function apri() {
    if (!acceso) { frame.src = '../gioca/?master&incorniciato=1'; acceso = true; }
    fin.hidden = false; pillola.hidden = true; document.body.classList.add('master-aperto');
    $('masterRiduci').focus();
  }
  function riduci() { fin.hidden = true; pillola.hidden = !acceso; document.body.classList.remove('master-aperto'); $('apriMaster').focus(); }
  function chiudi() {
    fin.hidden = true; pillola.hidden = true; document.body.classList.remove('master-aperto');
    frame.src = 'about:blank'; acceso = false;
  }
  $('apriMaster').addEventListener('click', apri);
  pillola.addEventListener('click', apri);
  $('masterRiduci').addEventListener('click', riduci);
  $('masterChiudi').addEventListener('click', () => {
    const msg = lingua() === 'en' ? 'Close the game? Players will be disconnected. Unsaved changes could be lost.' : 'Chiudere la partita? I giocatori verranno scollegati e le modifiche non salvate potrebbero andare perse.';
    if (!acceso || window.confirm(msg)) chiudi();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !fin.hidden && !document.querySelector('dialog[open]')) riduci(); });
  // il tavolo dentro la finestra dice «torna alla home»: si esce dalla partita (nessun avviso, l'ha chiesto lui)
  addEventListener('message', e => { if (e.origin === location.origin && e.source === frame.contentWindow && e.data && e.data.libre === 'chiudi-master') chiudi(); });
  addEventListener('beforeunload', e => { if (acceso) { e.preventDefault(); e.returnValue = ''; } });
  if (/[?&]master\b/.test(location.search) || location.hash === '#master') apri();
})();
