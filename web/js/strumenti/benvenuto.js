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
  .bvVelo { --bvTesto: #e9edf5; --bvTitolo: #fff; --bvSotto: #98a2b5; --bvSotto2: #c3cad8; --bvCarta: #1a1f2c; --bvTenue: rgba(255,255,255,.055); --bvFilo: rgba(255,255,255,.08); --bvInterr: #3b4460; --bvVerde: #2ee6a6; --bvViola: #a995ff; --bvOmbra: 0 3px 10px rgba(0,0,0,.25); --bvFondo: radial-gradient(120% 70% at 50% 0%, #211e3a, #12151c 70%); }
  :root[data-theme="light"] .bvVelo { --bvTesto: #2a3142; --bvTitolo: #171c29; --bvSotto: #5d667a; --bvSotto2: #4b5468; --bvCarta: #fff; --bvTenue: #f0f1f7; --bvFilo: #e7e9f1; --bvInterr: #c5cbd9; --bvVerde: #0a7450; --bvViola: #6a4cf0; --bvOmbra: 0 2px 10px rgba(40,35,90,.1); --bvFondo: radial-gradient(120% 70% at 50% 0%, #eeebfd, #f6f7fa 70%); }
  .bvVelo { border: 0; padding: 0; background: transparent; max-width: min(600px, calc(100vw - 20px)); max-height: calc(100vh - 16px); width: 100%; color: var(--bvTesto); font: 16px/1.5 Inter, system-ui, "Segoe UI", sans-serif; overflow: auto; }
  .bvVelo#cosaFare { max-width: min(1100px, calc(100vw - 20px)); }
  .bvVelo::backdrop { background: #12151c; background: var(--bvFondo, #12151c); }
  :root[data-theme="light"] .bvVelo::backdrop { background: var(--bvFondo, #f6f7fa); }
  .bvLogo { font-size: 30px; font-weight: 800; letter-spacing: -.02em; text-align: center; margin: 0 0 18px; color: var(--bvTitolo); }
  .bvLogo span { color: #7c5cff; }
  .bvCarta { background: var(--bvCarta); border-radius: 28px; padding: 28px 30px; box-sizing: border-box; box-shadow: var(--bvOmbra); }
  #benvenuto .bvCarta { margin: 0 10px 14px; }
  #cosaFare .bvCarta { background: none; box-shadow: none; padding: 0 10px 14px; text-align: center; }
  .bvCarta h2 { margin: 0 0 4px; font-size: 22px; font-weight: 700; color: var(--bvTitolo); }
  #cosaFare h2 { font-size: 23px; font-weight: 400; margin-bottom: 26px; }
  .bvCarta p { margin: 6px 0 0; }
  .bvSotto { color: var(--bvSotto); font-size: 16px; }
  .bvTesta { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
  .bvCarta button { font: inherit; color: var(--bvTesto); background: var(--bvTenue); border: 0; border-radius: 999px; padding: 10px 20px; cursor: pointer; font-weight: 600; }
  .bvCarta button:focus-visible, .bvCarta input:focus-visible { outline: 2px solid var(--bvViola); outline-offset: 2px; }
  .bvLingue { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--bvTenue); }
  .bvCarta .bvLingue button { min-height: 40px; padding: 5px 14px; background: transparent; }
  .bvCarta .bvLingue button[aria-pressed="true"], .bvCarta button.bvVai { background: #7c5cff; color: #fff; }
  .bvRiga { display: flex; gap: 15px; align-items: center; padding: 16px 2px; border-top: 1px solid var(--bvFilo); cursor: pointer; font-size: 17px; font-weight: 600; }
  .bvTesta + .bvRiga { margin-top: 20px; }
  .bvRiga small { display: block; color: var(--bvSotto); font-size: 16px; font-weight: 400; }
  .bvRiga svg { flex: none; color: var(--bvViola); }
  .bvRiga input { appearance: none; -webkit-appearance: none; flex: none; margin-left: auto; width: 50px; height: 28px; border-radius: 14px; background: var(--bvInterr); position: relative; cursor: pointer; }
  .bvRiga input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: left .15s; }
  .bvRiga input:checked { background: #7c5cff; }
  .bvRiga input:checked::after { left: 25px; }
  .bvCarta label.bvDomanda { display: block; font-weight: 600; font-size: 17px; border-top: 1px solid var(--bvFilo); padding-top: 16px; }
  .bvTesta + .bvDomanda { margin-top: 20px; }
  .bvCarta input[type=text] { width: 100%; box-sizing: border-box; font: inherit; font-size: 19px; color: inherit; background: var(--bvTenue); border: 0; border-radius: 16px; padding: 12px 16px; margin-top: 8px; }
  .bvCarta input[type=text] + .bvSotto { margin-bottom: 16px; }
  .bvCarta .bvGrande { width: 100%; margin-top: 8px; padding: 14px; font-size: 19px; }
  .bvStrade { display: flex; gap: 16px; text-align: left; }
  .bvCarta .bvStrade button { flex: 1; display: flex; flex-direction: column; align-items: flex-start; text-align: left; background: var(--bvCarta); border-radius: 26px; padding: 24px 22px; font-weight: 400; box-shadow: var(--bvOmbra); }
  .bvCarta .bvStrade button:first-child { background: color-mix(in srgb, #7c5cff 15%, var(--bvCarta)); }
  .bvCarta .bvStrade button:hover { background: color-mix(in srgb, #7c5cff 22%, var(--bvCarta)); }
  .bvStrade svg { box-sizing: content-box; padding: 11px; border-radius: 50%; background: color-mix(in srgb, #7c5cff 18%, transparent); color: var(--bvViola); }
  .bvStrade b { font-size: 20px; color: var(--bvTitolo); margin-top: 14px; }
  .bvStrade span { color: var(--bvSotto2); font-size: 16px; margin-top: 6px; flex: 1; min-height: 76px; }
  .bvStrade em { color: var(--bvVerde); font-style: normal; font-size: 16px; font-weight: 600; margin-top: 14px; }
  .bvCarta button.bvVai.bvCasa { margin-top: 26px; font-size: 17px; padding: 12px 24px; background: transparent; color: var(--bvViola); }
  .bvCarta button.bvVai.bvCasa:hover { background: var(--bvTenue); }
  .bvErr { color: #ff9a9a; }
  :root[data-theme="light"] .bvErr { color: #b3261e; }
  .bvErr:empty { margin: 0; }
  @media (max-width: 760px) {
    .bvStrade { flex-direction: column; gap: 12px; } .bvLogo { font-size: 28px; margin-bottom: 10px; } .bvCarta { padding: 20px; }
    #cosaFare h2 { font-size: 21px; margin-bottom: 18px; }
    /* sul telefono: icona a sinistra, testi accanto, così le tre scelte stanno in una schermata */
    .bvCarta .bvStrade button { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 14px; align-content: start; padding: 18px; }
    .bvStrade svg { grid-row: span 3; width: 24px; height: 24px; padding: 9px; }
    .bvStrade b { margin-top: 0; font-size: 19px; } .bvStrade span { min-height: 0; margin-top: 2px; } .bvStrade em { margin-top: 6px; }
    .bvCarta button.bvVai.bvCasa { margin-top: 12px; } }`;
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
