// ---------- Backup della campagna: la sezione «Backup della campagna» delle impostazioni ----------
// Solo per chi conduce (da solo o come master). Il lavoro vero lo fa il server dell'app (server/backup-nodo.js) o,
// sul sito, il tavolo locale (sviluppo/sito-web/gioca/tavolo-locale.js): qui si mostrano scelte e copie.
(function () {
  'use strict';
  const tr = window.tr || (s => s);
  const $ = id => document.getElementById(id);
  const sect = $('backupSect'); if (!sect) return;
  const OGNI = [5, 10, 15, 30, 60, 120, 240, 720, 1440], QUANTI = [3, 5, 10, 20, 50];
  const etichettaOgni = n => n < 60 ? tr('{n} minuti', { n }) : n === 60 ? tr('1 ora') : n < 1440 ? tr('{n} ore', { n: n / 60 }) : tr('1 giorno');
  const TIPI = { auto: 'Automatico', manuale: 'A mano', chiusura: 'Alla chiusura', sicurezza: 'Prima di un ripristino' };
  const chiamo = async (metodo, url, corpo) => {
    const r = await fetch(url, { method: metodo, headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined });
    let j = null; try { j = await r.json(); } catch {}
    if (!r.ok) throw new Error((j && j.errore) || tr('Non è andata: riprova.'));
    return j;
  };
  const lingua = () => window.LIBRE_I18N ? LIBRE_I18N.lingua : 'it';
  const quando = t => new Date(t).toLocaleString(lingua(), { dateStyle: 'short', timeStyle: 'short' });
  const peso = b => b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1024 / 1024).toFixed(1) + ' MB';
  const dichiara = (...v) => v.join(' · ');
  const status = m => { if (typeof setStatus === 'function') setStatus(m); };
  let ultimo = null, occupato = false;
  /** Perché una copia non è stata fatta, nella lingua di chi legge. */
  function perche(a) {
    if (!a) return '';
    if (a.codice === 'illeggibile') return tr('Il file «{f}» non si legge: sembra rovinato.', { f: a.file });
    if (a.codice === 'giocatore') return tr('La mappa salvata è una copia da giocatore (ridotta), non quella del master.');
    if (a.codice === 'sparite') return a.cosa === 'schede' ? tr('Mancano di colpo delle schede: da {da} a {a}.', { da: a.da, a: a.a }) : tr('Mancano di colpo delle scene: da {da} a {a}.', { da: a.da, a: a.a });
    return a.motivo || '';
  }

  function senzaCartella() { return typeof netAs === 'function' && netAs() && typeof isMaster === 'function' && !isMaster(); }   // un giocatore non ha la campagna

  function riempiSelect(sel, valori, etichetta, corrente) {
    const v = valori.includes(corrente) ? valori : [...valori, corrente].sort((a, b) => a - b);
    sel.replaceChildren(...v.map(n => { const o = document.createElement('option'); o.value = n; o.textContent = etichetta(n); return o; }));
    sel.value = String(corrente);
  }
  const bottone = (testo, fn, titolo) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost';
    if (window.IC) IC.rich(b, testo); else b.textContent = testo;
    if (titolo) b.title = titolo;
    b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } finally { b.disabled = false; } });
    return b;
  };

  function disegna(s) {
    ultimo = s;
    const imp = s.impostazioni;
    $('bkAttivo').checked = imp.attivo;
    riempiSelect($('bkOgni'), OGNI, etichettaOgni, imp.ogniMin);
    riempiSelect($('bkQuanti'), QUANTI, n => String(n), imp.quanti);
    $('bkChiusura').checked = imp.allaChiusura;
    $('bkChiusuraRiga').hidden = !s.chiusura;
    for (const id of ['bkOgni', 'bkQuanti', 'bkChiusura']) $(id).disabled = !imp.attivo;
    $('bkApri').hidden = !s.puoAprire;
    // il promemoria è solo sul sito, per chi tiene la campagna nel browser (non nella cartella del computer)
    const pm = $('bkPromemoria');
    pm.hidden = !(s.zip && s.dove && s.dove !== 'disco');
    if (!pm.hidden) pm.textContent = tr('I backup stanno nella memoria di questo browser: se i dati del browser si cancellano, spariscono insieme alla campagna. Ogni tanto scarica un .zip: da un backup (pulsante «.zip») o dal pulsante «Salva» della partita.');
    const av = $('bkAvviso');
    av.hidden = !s.avviso;
    if (s.avviso) {
      av.replaceChildren();
      const t = document.createElement('span');
      t.textContent = tr('Il backup automatico è sospeso: {m} Non l\'ho copiato per non sostituire le copie buone. Se è giusto così, salva lo stesso.', { m: perche(s.avviso) });
      av.append(t, document.createElement('br'), bottone(tr('Salva lo stesso'), () => fai(true)));
    }
    const l = s.backup;
    $('bkStato').textContent = l.length === 1 ? tr('Una copia: {d}.', { d: quando(l[0].quando) }) : l.length ? tr('{n} copie. L\'ultima: {d}.', { n: l.length, d: quando(l[0].quando) }) : tr('Ancora nessuna copia.');
    $('bkLista').replaceChildren(...l.map(riga));
  }

  function riga(b) {
    const r = document.createElement('div'); r.className = 'bkRiga';
    const info = document.createElement('div'); info.className = 'bkInfo';
    const t = document.createElement('b'); t.textContent = quando(b.quando); t.setAttribute('data-noi18n', '');
    const sotto = document.createElement('small');
    sotto.textContent = dichiara(b.nome ? '«' + b.nome + '»' : '', tr('{n} scene', { n: b.scene }), tr('{n} schede', { n: b.schede }), peso(b.byte)).replace(/^ · /, '');
    sotto.setAttribute('data-noi18n', '');
    info.append(t, sotto);
    const tipo = document.createElement('span'); tipo.className = 'bkTipo'; tipo.textContent = tr(TIPI[b.tipo] || b.tipo);
    r.append(info, tipo);
    r.append(bottone(tr('Ripristina'), () => ripristina(b)));
    r.append(bottone(b.bloccato ? '⟦locked⟧ ' + tr('Bloccata') : '⟦unlocked⟧ ' + tr('Blocca'), async () => { await chiamo('POST', 'api/backup/blocca?id=' + encodeURIComponent(b.id) + '&si=' + (b.bloccato ? '0' : '1')); await aggiorna(); },
      b.bloccato ? tr('Non si cancella mai da sola: clicca per sbloccarla') : tr('Blocca: non si cancella mai da sola')));
    if (ultimo && ultimo.zip) {
      const a = document.createElement('a'); a.className = 'btn ghost'; a.textContent = '.zip'; a.href = 'api/backup/zip?id=' + encodeURIComponent(b.id); a.download = 'backup-' + b.id + '.zip';
      a.title = tr('Scarica questa copia in un file .zip'); r.append(a);
    }
    r.append(bottone(tr('Elimina'), async () => {
      if (!confirm(tr('Eliminare il backup del {d}?', { d: quando(b.quando) }))) return;
      await chiamo('DELETE', 'api/backup?id=' + encodeURIComponent(b.id)); await aggiorna();
    }));
    return r;
  }

  async function aggiorna() {
    if (senzaCartella()) { sect.hidden = true; return; }
    try { disegna(await chiamo('GET', 'api/backup')); sect.hidden = false; }
    catch { sect.hidden = true; }                // qui non ci sono backup (per esempio chi gioca dal sito)
  }

  async function fai(forza) {
    if (occupato) return; occupato = true;
    try {
      const r = await chiamo('POST', 'api/backup?nome=' + encodeURIComponent($('bkNome').value.trim()) + (forza ? '&forza=1' : ''));
      if (r.fatto) { $('bkNome').value = ''; status(tr('⟦floppyDisk⟧ Backup fatto.')); }
      else if (r.motivo === 'sospetto') {
        if (confirm(tr('Attenzione: {m}\n\nSembra che la campagna sia rovinata. Salvare lo stesso questa copia? (Le copie buone precedenti restano.)', { m: perche(r.avviso) }))) { occupato = false; return fai(true); }
      } else status(tr('Niente da salvare.'));
    } catch (e) { alert(e.message); }
    finally { occupato = false; }
    await aggiorna();
  }

  async function ripristina(b) {
    if (!confirm(tr('Ripristinare il backup del {d} ({s} scene, {k} schede)?\n\nLa campagna torna com\'era allora. Prima salvo com\'è adesso in una copia «Prima di un ripristino», così puoi tornare indietro.', { d: quando(b.quando), s: b.scene, k: b.schede }))) return;
    window.libreBackupInCorso = true;                     // niente va salvato mentre si ripristina
    try {
      const r = await chiamo('POST', 'api/backup/ripristina?id=' + encodeURIComponent(b.id));
      const inRete = typeof netAs === 'function' && netAs() && typeof NET !== 'undefined' && NET.ws && NET.ws.readyState === 1;
      if (inRete && ultimo && ultimo.aggiorna !== 'mondo') netSend({ t: 'mondo.ricarica' });      // chi gioca vede subito la campagna ripristinata
      if (ultimo && ultimo.aggiorna === 'mondo') {
        // sul sito la pagina non si può ricaricare (la campagna sarebbe persa): schede, chat e note tornano col mondo che
        // il tavolo locale ha rimandato; le scene il master le tiene sue, quindi si rileggono dalla campagna ripristinata
        if (typeof loadBoard === 'function') await loadBoard();
        window.libreBackupInCorso = false;
        status(tr('⟦floppyDisk⟧ Ripristinato: la campagna è tornata com\'era.'));
      }
      else { status(tr('⟦floppyDisk⟧ Ripristinato. Ricarico il tavolo…')); setTimeout(() => location.reload(), 900); }
      void r;
    } catch (e) { window.libreBackupInCorso = false; alert(e.message); }
    await aggiorna();
  }

  async function salvaScelte() {
    try {
      await chiamo('PUT', 'api/backup/impostazioni', { attivo: $('bkAttivo').checked, ogniMin: +$('bkOgni').value, quanti: +$('bkQuanti').value, allaChiusura: $('bkChiusura').checked });
    } catch (e) { alert(e.message); }
    await aggiorna();
  }
  for (const id of ['bkAttivo', 'bkOgni', 'bkQuanti', 'bkChiusura']) $(id).addEventListener('change', salvaScelte);
  $('bkOra').addEventListener('click', () => fai(false));
  $('bkApri').addEventListener('click', async () => { try { const r = await chiamo('POST', 'api/backup/apri'); if (!r.ok) alert(tr('Non riesco ad aprire la cartella: la trovi dentro la campagna, in «backup».')); } catch (e) { alert(e.message); } });
  document.querySelector('.tab[data-tab=settings]')?.addEventListener('click', aggiorna);
  addEventListener('lingua', () => { if (ultimo) disegna(ultimo); });          // i testi composti qui si rifanno nella lingua nuova
  sect.addEventListener('click', e => { if (e.target.closest('.sectHead')) aggiorna(); });
  setTimeout(aggiorna, 2500);
  setInterval(() => { if (!sect.hidden && sect.classList.contains('open')) aggiorna(); }, 60000);     // l'elenco si aggiorna da solo quando arrivano copie automatiche
})();
