// Il master dentro «Gioca ora»: il tavolo di chi conduce dal browser (/gioca/?master) si apre qui sopra, a tutta
// pagina e senza barre. «Torna alla home», dal tavolo, lo nasconde: la partita resta accesa e la home mostra il codice,
// «Apri il tavolo» e «Chiudi la partita», come nell'app.
(function () {
  const $ = id => document.getElementById(id);
  const fin = $('masterFin'), frame = $('masterFrame');
  if (!fin || !frame) return;
  let acceso = false, solo = false, aperta = false, tavolo = false;
  const lingua = () => document.documentElement.lang === 'en' ? 'en' : 'it';
  // prima del tavolo (scelta della campagna, codice) la testata del sito resta in alto; al tavolo è a tutta pagina
  const misura = () => { const t = document.querySelector('.testa'); fin.style.top = tavolo || !t ? '0px' : t.offsetTop + t.offsetHeight + 'px'; };
  const mostra = si => { if (si) window.scrollTo({ top: 0, behavior: 'instant' }); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); fin.hidden = !si; document.body.classList.toggle('master-aperto', si); if (si) misura(); };
  addEventListener('resize', () => { if (!fin.hidden) misura(); });
  function spegni() { frame.src = 'about:blank'; acceso = aperta = tavolo = false; }
  function apri(extra, daSolo) {
    daSolo = !!daSolo;
    if (acceso && solo !== daSolo) {
      if (!solo && aperta && !window.confirm(lingua() === 'en' ? 'Close the open game? Players will be disconnected.' : 'Chiudere la partita aperta? I giocatori verranno scollegati.')) return;
      spegni(); $('boxPronto').hidden = true;
    }
    if (!acceso) {
      const pref = window.LIBRE_HOME.pref();
      solo = daSolo;
      frame.src = '../gioca/?master&incorniciato=1' + (solo ? '&solo=1' : '') + (pref ? '&' + pref : '') + (typeof extra === 'string' ? extra : '');
      acceso = true;
    }
    mostra(true); frame.focus();
  }
  function chiudi() {
    mostra(false); spegni();
    $('boxPronto').hidden = true; window.LIBRE_HOME.disegna();
  }
  window.LIBRE_MASTER = { apri };
  $('apriSolo').addEventListener('click', () => apri('', true));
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
    if (d.libre === 'master-aperta') { aperta = true; $('prontoNome').textContent = String(d.nome || ''); $('prontoCodice').value = String(d.codice || ''); }
    else if (d.libre === 'master-fase') { tavolo = !!d.tavolo; if (tavolo) aperta = true; if (!fin.hidden) misura(); }
    else if (d.libre === 'master-home') {
      if (!d.aperta) { chiudi(); return; }
      // da solo non c'è un codice da mostrare: il tavolo resta com'è, nascosto, e si riprende con «Continua»
      mostra(false); $('boxPronto').hidden = solo; window.LIBRE_HOME.disegna(); if (!solo) $('prontoVai').focus();
    } else if (d.libre === 'master-unisciti') { chiudi(); window.LIBRE_HOME.unisco(true); }
  });
  addEventListener('beforeunload', e => { if (aperta) { e.preventDefault(); e.returnValue = ''; } });
  if (/[?&]master\b/.test(location.search) || location.hash === '#master') setTimeout(() => apri(), 0);
})();
