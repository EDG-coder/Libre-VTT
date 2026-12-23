// La prima volta: una sola finestra di benvenuto (lingua, voce, ID, filtro) e poi «Cosa vuoi fare?».
// Lo stesso file gira nella home (launcher.html) e al tavolo (index.html: `npm start`, sito, invito senza home).
(function () {
  'use strict';
  if (window.LIBRE_BENVENUTO || document.documentElement.classList.contains('vista-giocatore')) return;
  const tr = (s, v) => (window.LIBRE_I18N ? window.LIBRE_I18N.t(s, v) : s);
  const CHIAVE = 'libre-proposta';             // ricorda che la proposta del tutorial è già stata fatta (e la risposta)
  const proposta = () => { try { return localStorage.getItem(CHIAVE); } catch { return null; } };
  const segnaProposta = v => { try { localStorage.setItem(CHIAVE, v); } catch {} };

  // misure dei disegni approvati: niente sotto i 16 px, chi vede male deve leggere
  const CSS = `
  .bvVelo { border: 0; padding: 0; background: transparent; max-width: min(600px, calc(100vw - 20px)); max-height: calc(100vh - 16px); width: 100%; color: #e9edf5; font: 16px/1.5 Inter, system-ui, "Segoe UI", sans-serif; overflow: auto; }
  .bvVelo#cosaFare { max-width: min(1100px, calc(100vw - 20px)); }
  .bvVelo::backdrop { background: #12151c; }
  .bvLogo { font-size: 36px; font-weight: 800; letter-spacing: -.02em; text-align: center; margin: 0 0 18px; }
  .bvLogo span { color: #7c5cff; }
  .bvCarta { background: #1c2130; border: 1px solid #3b4460; border-radius: 16px; padding: 24px 26px; box-sizing: border-box; box-shadow: 0 18px 50px rgba(0,0,0,.55); }
  #cosaFare .bvCarta { background: none; border: 0; box-shadow: none; padding: 0 4px 4px; text-align: center; }
  .bvCarta h2 { margin: 0 0 4px; font-size: 22px; color: #fff; }
  #cosaFare h2 { font-size: 24px; font-weight: 400; margin-bottom: 26px; }
  .bvCarta p { margin: 6px 0 0; }
  .bvSotto { color: #98a2b5; font-size: 16px; }
  .bvTesta { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
  .bvCarta button { font: inherit; color: #eef1f7; background: #262d40; border: 1px solid #3b4460; border-radius: 10px; padding: 9px 16px; cursor: pointer; font-weight: 600; }
  .bvCarta button:focus-visible, .bvCarta input:focus-visible { outline: 3px solid #a995ff; outline-offset: 2px; }
  .bvLingue { display: flex; }
  .bvCarta .bvLingue button { border-radius: 0; min-height: 40px; padding: 5px 12px; }
  .bvLingue button:first-child { border-radius: 9px 0 0 9px; } .bvLingue button:last-child { border-radius: 0 9px 9px 0; }
  .bvCarta .bvLingue button[aria-pressed="true"], .bvCarta button.bvVai { background: #7c5cff; border-color: #7c5cff; color: #fff; }
  .bvRiga { display: flex; gap: 15px; align-items: center; border-radius: 11px; background: #222836; padding: 14px 16px; margin: 18px 0; cursor: pointer; font-size: 18px; font-weight: 600; }
  .bvRiga small { display: block; color: #c3cad8; font-size: 16px; font-weight: 400; }
  .bvRiga svg { flex: none; color: #a995ff; }
  .bvRiga input { appearance: none; -webkit-appearance: none; flex: none; margin-left: auto; width: 50px; height: 28px; border-radius: 14px; background: #3b4460; position: relative; cursor: pointer; }
  .bvRiga input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: left .15s; }
  .bvRiga input:checked { background: #7c5cff; }
  .bvRiga input:checked::after { left: 25px; }
  .bvCarta label.bvDomanda { display: block; font-weight: 600; font-size: 18px; }
  .bvCarta input[type=text] { width: 100%; box-sizing: border-box; font: inherit; font-size: 19px; color: inherit; background: #12151c; border: 1px solid #3b4460; border-radius: 10px; padding: 11px 14px; margin-top: 7px; }
  .bvCarta .bvGrande { width: 100%; margin-top: 4px; padding: 14px; font-size: 20px; }
  .bvStrade { display: flex; gap: 16px; text-align: left; }
  .bvCarta .bvStrade button { flex: 1; display: flex; flex-direction: column; align-items: flex-start; text-align: left; background: #1c2130; border-radius: 16px; padding: 22px 20px; font-weight: 400; box-shadow: 0 18px 50px rgba(0,0,0,.55); }
  .bvCarta .bvStrade button:first-child { border: 2px solid #7c5cff; }
  .bvStrade svg { color: #a995ff; }
  .bvStrade b { font-size: 22px; margin-top: 10px; }
  .bvStrade span { color: #c3cad8; font-size: 17px; margin-top: 6px; flex: 1; min-height: 80px; }
  .bvStrade em { color: #2ee6a6; font-style: normal; font-size: 18px; font-weight: 700; margin-top: 12px; }
  .bvCarta button.bvCasa { margin-top: 30px; font-size: 20px; padding: 14px 28px; }
  .bvErr { color: #ff9a9a; }
  @media (max-width: 760px) { .bvStrade { flex-direction: column; } .bvStrade span { min-height: 0; } .bvLogo { font-size: 30px; margin-bottom: 10px; } .bvCarta { padding: 18px; } .bvCarta button.bvCasa { margin-top: 18px; } }`;
  const svg = (s, d) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONE = {
    voce: svg(30, '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>'),
    prova: svg(26, '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 2l-5 11h10zM7 13l5 9 5-9"/>'),
    tappe: svg(26, '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'),
    entro: svg(26, '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6"/><path d="M16 5a3.5 3.5 0 010 6.5M18 14.5c2.2.8 3.5 2.6 3.5 5.5"/>')
  };
  function stile() {
    if (document.getElementById('bvStile')) return;
    const s = document.createElement('style'); s.id = 'bvStile'; s.textContent = CSS; document.head.appendChild(s);
  }
  function finestra(id) {
    stile();
    const d = document.createElement('dialog');
    d.id = id; d.className = 'bvVelo'; d.dataset.noi18n = '';
    d.innerHTML = '<div class="bvLogo">LIBRE <span>VTT</span></div><div class="bvCarta"></div>';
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
      const c = d.querySelector('.bvCarta');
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
          const l = nodo('label', 'bvDomanda', tr('Come ti chiami qui?')); l.htmlFor = 'bvId';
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
        if (id === 'bvVoce') l.innerHTML = ICONE.voce;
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
      const d = finestra('cosaFare');
      const c = d.querySelector('.bvCarta');
      const scegli = k => { segnaProposta(k === 'home' ? 'no' : 'si'); d.close(); d.remove(); fatto(k); };
      c.appendChild(nodo('h2', '', opts.nome ? tr('Ciao {nome}, cosa vuoi fare?', { nome: opts.nome }) : tr('Cosa vuoi fare?')));
      const l = nodo('div', 'bvStrade');
      for (const k of opts.strade || Object.keys(STRADE)) {
        const [t, s, q] = STRADE[k];
        const b = nodo('button'); b.type = 'button'; b.dataset.strada = k;
        b.innerHTML = ICONE[k];
        b.append(nodo('b', '', tr(t)), nodo('span', '', tr(s)), nodo('em', '', tr(q)));
        b.onclick = () => scegli(k);
        l.appendChild(b);
      }
      c.appendChild(l);
      const via = nodo('button', 'bvVai bvCasa', tr(opts.no || 'So già come funziona: vai alla home')); via.type = 'button'; via.onclick = () => scegli('home'); c.appendChild(via);
      d.addEventListener('cancel', e => { e.preventDefault(); scegli('home'); });
      apri(d);
      l.firstElementChild.focus();
    });
  }
  window.LIBRE_BENVENUTO = { mostra, cosaFare, proposta, segnaProposta };
})();
