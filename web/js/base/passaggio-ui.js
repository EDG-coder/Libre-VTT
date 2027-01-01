/* La finestrella di «Passa il testimone» (vedi condiviso/passaggio.js), uguale nella home dell'app e sul sito.
     const ui = LibrePassaUI({ ricevi(codice), annulla(), finito(stato) });
     ui.chiedi()        chiede il codice (chi riceve)
     ui.mostra(stato)   { verso: 'invio'|'arrivo', fase, codice, nome, a, byte, totale, errore, confermato }; null = chiudi */
(function () {
  'use strict';
  const t = (s, v) => window.tr ? window.tr(s, v) : s.replace(/\{(\w+)\}/g, (m, k) => v && k in v ? v[k] : m);
  const CSS = `
  dialog.passa { width: min(440px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto; border: 1px solid var(--line, #3a3550);
    border-radius: 16px; background: var(--panel, #1d1a29); color: var(--text, #eee); padding: 20px; font: inherit; text-align: left; }
  dialog.passa::backdrop { background: rgb(0 0 0 / .55); }
  dialog.passa h2 { margin: 0 0 10px; font-size: 1.1rem; }
  dialog.passa p { margin: 8px 0; font-size: .9rem; line-height: 1.45; }
  dialog.passa .muto { color: var(--muted, #a7a1bd); font-size: .8rem; }
  dialog.passa .codicePassa { font: 700 1.6rem ui-monospace, Menlo, monospace; letter-spacing: .06em; text-align: center; padding: 14px 6px; margin: 12px 0;
    border: 1px dashed var(--accent, #8b6cff); border-radius: 12px; user-select: all; -webkit-user-select: all; }
  dialog.passa input { width: 100%; box-sizing: border-box; font: 700 1.3rem ui-monospace, Menlo, monospace; text-align: center; text-transform: uppercase;
    padding: 10px; border-radius: 10px; border: 1px solid var(--line, #3a3550); background: var(--panel-2, #26223a); color: inherit; }
  dialog.passa progress { width: 100%; accent-color: var(--accent, #8b6cff); }
  dialog.passa .male { color: #ef6b62; }
  dialog.passa .bene { color: #57c785; }
  dialog.passa .piedePassa { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }
  dialog.passa button { font: inherit; font-size: .9rem; padding: 9px 16px; border-radius: 10px; border: 1px solid var(--line, #3a3550); background: var(--panel-2, #26223a); color: inherit; cursor: pointer; }
  dialog.passa button.si { background: var(--accent, #8b6cff); border-color: transparent; color: #fff; }`;
  const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo !== undefined) e.textContent = testo; return e; };
  const peso = b => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' MB';

  window.LibrePassaUI = function ({ ricevi, annulla, finito }) {
    let d = null, corpo, piede, stato = null, chiaveVista = '';
    function finestra() {
      if (d) return;
      const s = el('style'); s.textContent = CSS; document.head.append(s);
      d = el('dialog', 'passa'); d.setAttribute('data-noi18n', ''); d.setAttribute('aria-labelledby', 'passaTit');
      corpo = el('div'); corpo.setAttribute('aria-live', 'polite'); piede = el('div', 'piedePassa');
      d.append(corpo, piede);
      d.addEventListener('cancel', e => { e.preventDefault(); chiudi(); });
      document.body.append(d);
    }
    function chiudi() {
      const s = stato; stato = null; chiaveVista = '';
      d.close();
      if (s && s.fase === 'fatto') { annulla(); if (finito) finito(s); } else annulla();
    }
    const bottone = (testo, fai, si) => { const b = el('button', si ? 'si' : '', t(testo)); b.type = 'button'; b.onclick = fai; return b; };
    const titolo = testo => { const h = el('h2', '', testo); h.id = 'passaTit'; return h; };
    const riga = (testo, cls) => el('p', cls || '', testo);
    function apri() { if (!d.open) d.showModal(); }

    function chiedi() {
      finestra();
      stato = { fase: 'chiedo' }; chiaveVista = 'chiedo';
      const form = el('form'), campo = el('input'), male = riga('', 'male');
      campo.autocomplete = 'off'; campo.spellcheck = false; campo.maxLength = 20; campo.placeholder = 'XXXX-XXXX-XXXX';
      campo.setAttribute('aria-label', t('Codice di passaggio'));
      const manda = async () => {
        male.textContent = '';
        const r = await ricevi(campo.value);
        if (r && r.errore) male.textContent = t(r.errore);
      };
      form.onsubmit = e => { e.preventDefault(); manda(); };
      form.append(campo);
      corpo.replaceChildren(titolo(t('Ricevi da un altro dispositivo')),
        riga(t('Sull\'altro dispositivo premi «Passa a un altro dispositivo» accanto alla campagna, poi scrivi qui il codice che compare.')), form, male);
      piede.replaceChildren(bottone('Annulla', chiudi), bottone('Ricevi', manda, true));
      apri(); campo.focus();
    }

    function mostra(s) {
      if (!s) { if (d && d.open && stato && stato.fase !== 'chiedo') { stato = null; chiaveVista = ''; d.close(); } return; }
      finestra();
      stato = s;
      const chiave = s.verso + s.fase + (s.codice || '') + (s.errore || '');
      if (chiave === chiaveVista) { avanzamento(s); return; }
      chiaveVista = chiave;
      const invio = s.verso === 'invio';
      const pezzi = [titolo(invio ? t('Passa «{nome}»', { nome: s.nome }) : t('Ricevi da un altro dispositivo'))];
      if (s.fase === 'errore') pezzi.push(riga(t(s.errore), 'male'), riga(t('La campagna di partenza non è cambiata.'), 'muto'));
      else if (s.fase === 'fatto') {
        if (invio) pezzi.push(riga(t('Passata a {a}.', { a: s.a }), 'bene'), riga(t('Qui resta una copia, bloccata. Per tornare a modificarla falla ripassare da quel dispositivo, oppure premi «Riprendi il testimone».')));
        else {
          pezzi.push(riga(t('«{nome}» è arrivata: ora la conduci da qui.', { nome: s.nome }), 'bene'));
          if (s.confermato === false) pezzi.push(riga(t('L\'altro dispositivo non ha confermato, quindi qui resta bloccata. Controlla che di là risulti passata, poi premi «Riprendi il testimone».'), 'male'));
          else if (s.aggiornata) pezzi.push(riga(t('È la stessa campagna di prima, aggiornata.'), 'muto'));
        }
      } else if (invio) {
        pezzi.push(riga(t('Sull\'altro dispositivo premi «Ricevi da un altro dispositivo» e scrivi questo codice:')),
          el('div', 'codicePassa', s.codice), riga('', 'statoPassa'),
          riga(t('Tieni aperta questa schermata su tutti e due. Il codice vale 15 minuti e apre tutta la campagna: non darlo ad altri.'), 'muto'));
      } else pezzi.push(riga('', 'statoPassa'), riga(t('Tieni aperta questa schermata su tutti e due.'), 'muto'));
      corpo.replaceChildren(...pezzi);
      const fine = s.fase === 'fatto' || s.fase === 'errore';
      piede.replaceChildren(bottone(fine ? 'Chiudi' : 'Annulla', chiudi, fine));
      avanzamento(s);
      apri();
    }
    function avanzamento(s) {
      const p = corpo.querySelector('.statoPassa');
      if (!p) return;
      if (s.fase === 'preparo') p.textContent = t('Preparo la campagna…');
      else if (s.fase === 'attesa') p.textContent = t('In attesa dell\'altro dispositivo…');
      else if (s.fase === 'cerco') p.textContent = t('Cerco l\'altro dispositivo…');
      else if (s.fase === 'invio') p.textContent = t('Invio a {a}: {quanto}', { a: s.a, quanto: peso(s.byte || 0) });
      else if (s.fase === 'arrivo') {
        const barra = el('progress'); barra.max = s.totale || 1; barra.value = s.totale ? s.byte : 1;
        p.replaceChildren(el('span', '', t('Ricevo: {quanto} di {totale}', { quanto: peso(s.byte || 0), totale: peso(s.totale || 0) })), barra);
      }
    }
    return { chiedi, mostra };
  };
})();
