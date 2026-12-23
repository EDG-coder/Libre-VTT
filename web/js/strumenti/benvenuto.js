// La prima volta: una sola finestra di benvenuto (lingua, voce, ID, filtro) e poi «Cosa vuoi fare?».
// Lo stesso file gira nella home (launcher.html) e al tavolo (index.html: `npm start`, sito, invito senza home).
(function () {
  'use strict';
  if (window.LIBRE_BENVENUTO || document.documentElement.classList.contains('vista-giocatore')) return;
  const tr = (s, v) => (window.LIBRE_I18N ? window.LIBRE_I18N.t(s, v) : s);
  const CHIAVE = 'libre-proposta';             // ricorda che la proposta del tutorial è già stata fatta (e la risposta)
  const proposta = () => { try { return localStorage.getItem(CHIAVE); } catch { return null; } };
  const segnaProposta = v => { try { localStorage.setItem(CHIAVE, v); } catch {} };

  const CSS = `
  .bvVelo { border: 0; padding: 0; background: transparent; max-width: min(560px, calc(100vw - 24px)); max-height: calc(100vh - 24px); width: 100%; color: #e8eaf2; }
  .bvVelo::backdrop { background: #12151c; }
  .bvVelo.bvSopra::backdrop { background: rgba(10, 12, 18, .8); }
  .bvCarta { background: #1c2130; border: 1px solid #3b4460; border-radius: 18px; padding: 24px; box-sizing: border-box; max-height: calc(100vh - 24px); overflow: auto; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .bvCarta h2 { margin: 0 0 4px; font-size: 1.5rem; }
  .bvCarta p { margin: 0 0 12px; }
  .bvSotto { color: #a9b0c6; }
  .bvTesta { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
  .bvCarta button { font: inherit; color: inherit; background: #262c3f; border: 1px solid #3b4460; border-radius: 10px; padding: 8px 14px; cursor: pointer; min-height: 40px; }
  .bvCarta button:focus-visible, .bvCarta input:focus-visible { outline: 3px solid #a995ff; outline-offset: 2px; }
  .bvLingue { display: flex; gap: 4px; }
  .bvLingue button[aria-pressed="true"], .bvCarta button.bvVai { background: #7c5cff; border-color: #7c5cff; color: #fff; font-weight: 600; }
  .bvRiga { display: flex; gap: 12px; align-items: center; justify-content: space-between; border: 1px solid #3b4460; border-radius: 12px; padding: 12px 14px; margin: 12px 0; cursor: pointer; }
  .bvRiga small { display: block; color: #a9b0c6; }
  .bvRiga input { appearance: none; -webkit-appearance: none; flex: none; width: 46px; height: 26px; border-radius: 13px; background: #3b4460; position: relative; cursor: pointer; }
  .bvRiga input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left .15s; }
  .bvRiga input:checked { background: #7c5cff; }
  .bvRiga input:checked::after { left: 23px; }
  .bvCarta input[type=text] { width: 100%; box-sizing: border-box; font: inherit; color: inherit; background: #12151c; border: 1px solid #3b4460; border-radius: 10px; padding: 10px 12px; margin: 4px 0; }
  .bvCarta .bvGrande { width: 100%; margin-top: 8px; min-height: 52px; font-size: 1.1rem; }
  .bvStrade { display: flex; flex-direction: column; gap: 10px; margin: 14px 0; }
  .bvStrade button { text-align: left; padding: 14px 16px; }
  .bvStrade button:first-child { border: 2px solid #7c5cff; }
  .bvStrade b { display: block; font-size: 1.1rem; }
  .bvStrade span { display: block; color: #a9b0c6; }
  .bvStrade em { display: block; color: #2ee6a6; font-style: normal; font-size: .9rem; margin-top: 4px; }
  .bvErr { color: #ff9a9a; }`;
  function stile() {
    if (document.getElementById('bvStile')) return;
    const s = document.createElement('style'); s.id = 'bvStile'; s.textContent = CSS; document.head.appendChild(s);
  }
  function finestra(id) {
    stile();
    const d = document.createElement('dialog');
    d.id = id; d.className = 'bvVelo'; d.dataset.noi18n = '';
    d.innerHTML = '<div class="bvCarta"></div>';
    document.body.appendChild(d);
    return d;
  }
  const apri = d => { try { d.showModal(); } catch { d.setAttribute('open', ''); } };
  const nodo = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const voce = () => window.LIBRE_VOCE;

  // opts: { id: ID proposto o null (non si chiede), salvaId(v) → Promise<bool>, errore(), lingua(l) }
  function mostra(opts) {
    opts = opts || {};
    return new Promise(fatto => {
      const I = window.LIBRE_I18N;
      const d = finestra('benvenuto');
      const c = d.firstElementChild;
      let parlo = !!(voce() && voce().disponibile && !voce().modo) || !!(voce() && voce().modo === 'schermo');
      const scelgoVoce = !!(voce() && !voce().modo);
      let idScritto = opts.id == null ? null : opts.id, filtro = false;

      function testo() {
        return [tr('Benvenuto!'), tr('Una cosa sola, poi si comincia.'), scelgoVoce ? tr('Ti sto leggendo la finestra. Per spegnere la voce premi Esc.') : '',
          idScritto != null ? tr('Come ti chiami qui?') + ' ' + idScritto : '', tr('Filtra i contenuti inadatti') + ': ' + tr(filtro ? 'acceso' : 'spento'), tr('Comincia')].filter(Boolean).join(' ');
      }
      function voceAccesa(on) {
        parlo = on;
        if (!voce()) return;
        voce().imposta(on ? 'schermo' : 'no');
        if (on) voce().parla(testo(), { interrompi: true }); else voce().zitto();
      }
      function disegna() {
        c.replaceChildren();
        const testa = nodo('div', 'bvTesta'), tit = nodo('div');
        tit.append(nodo('h2', '', tr('Benvenuto!')), nodo('p', 'bvSotto', tr('Una cosa sola, poi si comincia.')));
        const lingue = nodo('div', 'bvLingue');
        for (const [k, nome] of Object.entries(I ? I.lingue : {})) {
          const b = nodo('button', '', nome); b.type = 'button'; b.lang = k; b.setAttribute('aria-pressed', String(k === I.lingua));
          b.onclick = () => { I.imposta(k); if (opts.lingua) opts.lingua(k); disegna(); if (parlo) voce().parla(testo(), { interrompi: true }); };
          lingue.appendChild(b);
        }
        testa.append(tit, lingue);
        c.appendChild(testa);
        if (scelgoVoce) c.appendChild(riga(tr('Ti sto leggendo la finestra'), tr('Per spegnere la voce premi Esc.'), parlo, voceAccesa, 'bvVoce'));
        if (idScritto != null) {
          const l = nodo('label', '', tr('Come ti chiami qui?')); l.htmlFor = 'bvId';
          const i = nodo('input'); i.type = 'text'; i.id = 'bvId'; i.maxLength = 24; i.value = idScritto; i.autocomplete = 'off'; i.spellcheck = false;
          i.oninput = () => { idScritto = i.value; };
          i.onkeydown = e => { if (e.key === 'Enter') comincia(); };
          c.append(l, i, nodo('p', 'bvSotto', tr('È il tuo ID: te ne ho proposto uno, puoi cambiarlo ora o più avanti.')));
        }
        if (window.BAMBINO && window.BAMBINO.daChiedere()) c.appendChild(riga(tr('Filtra i contenuti inadatti'), tr('Nasconde parole offensive e immagini inadatte.'), filtro, v => { filtro = v; }, 'bvFiltro'));
        const err = nodo('p', 'bvErr'); err.id = 'bvErr'; err.setAttribute('role', 'alert'); c.appendChild(err);
        const vai = nodo('button', 'bvVai bvGrande', tr('Comincia')); vai.type = 'button'; vai.onclick = comincia; c.appendChild(vai);
      }
      function riga(titolo, sotto, acceso, cambia, id) {
        const l = nodo('label', 'bvRiga'), t = nodo('span', '', titolo), i = nodo('input');
        t.appendChild(nodo('small', '', sotto));
        i.type = 'checkbox'; i.id = id; i.checked = acceso; i.setAttribute('role', 'switch'); i.onchange = () => cambia(i.checked);
        l.append(t, i);
        return l;
      }
      async function comincia() {
        if (idScritto != null && opts.salvaId && !await opts.salvaId(idScritto, c.querySelector('#bvErr'))) return;
        if (scelgoVoce && voce()) voce().imposta(parlo ? 'schermo' : 'no');
        if (voce()) voce().zitto();
        d.close(); d.remove();
        if (window.BAMBINO && window.BAMBINO.daChiedere()) window.BAMBINO.scegli(filtro);
        fatto();
      }
      // Esc: spegne la voce, la finestra resta
      d.addEventListener('cancel', e => { e.preventDefault(); if (parlo) { voceAccesa(false); disegna(); } });
      d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); if (parlo) { voceAccesa(false); disegna(); } } });
      disegna();
      apri(d);
      (c.querySelector('.bvVai')).focus();
      if (scelgoVoce && parlo) voceAccesa(true);
    });
  }

  // «Cosa vuoi fare?». strade: sottoinsieme di ['prova','tappe','entro']. Risponde con la strada scelta o 'home'.
  const STRADE = {
    prova: ['Provo subito', 'Una cripta già pronta: muovi un eroe, apri una porta, tira un dado.', 'Circa 2 minuti'],
    tappe: ['Preparo una sessione', 'Mappa, personaggi e mostri, una tappa alla volta. Ti fermi quando vuoi, resta salvata.', 'Circa 30 minuti, in 6 tappe'],
    entro: ['Entro in una partita', 'Ho il codice di chi conduce: mostrami solo quello che serve a chi gioca.', 'Meno di un minuto']
  };
  function cosaFare(opts) {
    opts = opts || {};
    return new Promise(fatto => {
      const d = finestra('cosaFare'); d.classList.add('bvSopra');
      const c = d.firstElementChild;
      const scegli = k => { segnaProposta(k === 'home' ? 'no' : 'si'); d.close(); d.remove(); fatto(k); };
      c.appendChild(nodo('h2', '', opts.nome ? tr('Ciao {nome}, cosa vuoi fare?', { nome: opts.nome }) : tr('Cosa vuoi fare?')));
      const l = nodo('div', 'bvStrade');
      for (const k of opts.strade || Object.keys(STRADE)) {
        const [t, s, q] = STRADE[k];
        const b = nodo('button'); b.type = 'button'; b.dataset.strada = k;
        b.append(nodo('b', '', tr(t)), nodo('span', '', tr(s)), nodo('em', '', tr(q)));
        b.onclick = () => scegli(k);
        l.appendChild(b);
      }
      c.appendChild(l);
      const via = nodo('button', 'bvVai bvGrande', tr(opts.no || 'So già come funziona: vai alla home')); via.type = 'button'; via.onclick = () => scegli('home'); c.appendChild(via);
      d.addEventListener('cancel', e => { e.preventDefault(); scegli('home'); });
      apri(d);
      l.firstElementChild.focus();
    });
  }
  window.LIBRE_BENVENUTO = { mostra, cosaFare, proposta, segnaProposta };
})();
