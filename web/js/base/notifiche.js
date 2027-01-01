// ---------- Notifiche di sistema (solo nelle app per telefono e tablet) ----------
// Gli avvisi che arrivano dalla partita (tocca a te, qualcuno chiede di entrare, messaggi del master…) escono come
// notifiche del telefono. I messaggi in chat solo quando l'app è dietro (aperta ma non davanti): lo decide l'app.
// Nel browser e nelle app vecchie (senza «notifiche» in info) resta tutto com'era: avviso dentro il tavolo.
(function () {
  'use strict';
  const K = 'libre-notifiche';
  const acceso = () => { try { return localStorage.getItem(K) !== '0'; } catch { return true; } };
  const disponibile = () => !!(window.LIBRE_NATIVO && LIBRE_NATIVO.disponibile && LIBRE_NATIVO.info.notifiche);

  /** Il testo come lo mostra il telefono: tradotto, senza icone e, con la modalità bambino, censurato. */
  function pulito(t, max) {
    let s = String(t || '');
    if (window.IC) s = IC.piano(s);
    if (window.BAMBINO && BAMBINO.attiva()) s = BAMBINO.censuraTesto(s);
    s = s.replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }

  /** Manda una notifica. Risponde true se il telefono l'ha mostrata, false se l'avviso va dato nel tavolo.
   *  opz: { titolo, chiave (una nuova con la stessa chiave prende il posto della vecchia), soloDietro } */
  function manda(testo, opz) {
    opz = opz || {};
    if (!acceso() || !disponibile()) return Promise.resolve(false);
    return LIBRE_NATIVO.notifica({
      titolo: pulito(opz.titolo || 'LIBRE VTT', 80), testo: pulito(testo, 240),
      chiave: opz.chiave || 'avviso', soloDietro: !!opz.soloDietro,
    }).then(r => r === true, () => false);
  }

  /** Un messaggio di chat appena arrivato da un altro. */
  function chat(m) {
    if (!m || m.kind !== 'text' || m.bloccato || (typeof NET !== 'undefined' && NET.me && m.byId === NET.me.token)) return;
    const chi = m.by || 'LIBRE VTT';
    manda(m.text, { titolo: m.whisper ? tr('{n} (in privato)', { n: chi }) : chi, chiave: 'chat', soloDietro: true });
  }

  /** La casella nelle impostazioni (compare solo nell'app che sa mandare notifiche). */
  function impostazioni() {
    const box = document.getElementById('notificheBox');
    if (!box) return;
    box.hidden = !disponibile();
    const c = document.getElementById('notificheCk');
    c.checked = acceso();
    c.addEventListener('change', () => {
      try { localStorage.setItem(K, c.checked ? '1' : '0'); } catch {}
      if (c.checked && disponibile()) LIBRE_NATIVO.chiediNotifiche();
    });
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', impostazioni); else impostazioni();

  window.LibreNotifiche = { disponibile, manda, chat };
})();
