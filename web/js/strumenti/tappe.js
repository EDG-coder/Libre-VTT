// Le strade di «Cosa vuoi fare?» al tavolo: «Provo subito», le 6 tappe di «Preparo una sessione» e i comandi di chi gioca.
// Un riquadro in basso a destra che non blocca niente: si va avanti FACENDO (o con «Avanti»). Testi in tutorial-passi.js.
(function () {
  'use strict';
  const P = window.LIBRE_TUTORIAL_PASSI;
  if (!P || !P.PERCORSI || window.LIBRE_TAPPE || document.documentElement.classList.contains('vista-giocatore') || document.documentElement.classList.contains('mm-finestra')) return;
  // l'indirizzo si legge subito: il tavolo lo ripulisce appena parte
  const Q = new URLSearchParams(location.search), STRADA = Q.get('tut'), DALLA_HOME = Q.has('pref');
  const tr = (s, v) => (window.LIBRE_I18N ? window.LIBRE_I18N.t(s, v) : s);
  const tocco = () => document.documentElement.classList.contains('ui-touch') || matchMedia('(pointer: coarse)').matches;
  const nodo = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  const stile = document.createElement('style');
  stile.textContent = `
  #tappe { position: fixed; right: 12px; bottom: 12px; width: min(330px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto; box-sizing: border-box; z-index: 2147482000; background: #1c2130; color: #e8eaf2; border: 1px solid #3b4460; border-radius: 14px; padding: 14px; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; box-shadow: 0 14px 40px rgba(0,0,0,.5); }
  #tappe h3 { margin: 0; font-size: 1rem; }
  #tappe .tpTesta { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
  #tappe button { font: inherit; color: inherit; background: #262c3f; border: 1px solid #3b4460; border-radius: 9px; padding: 7px 12px; cursor: pointer; }
  #tappe button.tpVai { background: #7c5cff; border-color: #7c5cff; color: #fff; }
  #tappe .tpBarre { display: flex; gap: 4px; margin: 8px 0; }
  #tappe .tpBarre i { flex: 1; height: 4px; border-radius: 2px; background: #3b4460; }
  #tappe .tpBarre i.fatta { background: #2ee6a6; }
  #tappe .tpBarre i.ora { background: #7c5cff; }
  #tappe ol { list-style: none; margin: 8px 0; padding: 0; }
  #tappe ol button { width: 100%; text-align: left; background: none; border: 0; padding: 3px 0; display: flex; gap: 8px; }
  #tappe ol small { margin-left: auto; opacity: .65; }
  #tappe ol li.ora button { color: #a995ff; font-weight: 600; }
  #tappe ol li.fatta button span:first-child { color: #2ee6a6; }
  #tappe p { margin: 8px 0; }
  #tappe .tpTempo { color: #a9b0c6; font-size: .85rem; }
  #tappe .tpAzioni { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  #tappe.tpPiccolo > :not(.tpTesta) { display: none; }
  @media (max-width: 600px) { #tappe { max-height: 45vh; } }
  #tpAnello { position: fixed; pointer-events: none; z-index: 2147481999; border-radius: 50%; box-shadow: 0 0 0 3px #7c5cff, 0 0 0 9px rgba(124,92,255,.35); }`;
  document.head.appendChild(stile);

  let box = null, anello = null, giro = null, timer = 0, piccolo = false;

  // ---------- cosa c'è sul tavolo ----------
  const stato = () => (typeof settings !== 'undefined' ? settings : {});
  const muri = () => (typeof cur !== 'undefined' && cur && cur.luce && cur.luce.muri) || [];
  const tiri = () => (typeof chat !== 'undefined' ? chat.filter(m => m && m.kind === 'roll').length : 0);
  const conSegnalino = mostro => typeof sheets !== 'undefined' && sheets.some(s => (s.tpl === 'mostro') === mostro && document.querySelector(`.photo[data-sheet="${s.id}"]`));
  const posizione = () => { const p = document.querySelector('.photo[data-pid="tk0"]'); return p ? p.style.left + p.style.top : ''; };
  const FATTO = {
    muovi: g => g.base.pos && posizione() && posizione() !== g.base.pos,
    porta: () => muri().some(w => w.porta && w.aperta),
    dado: g => tiri() > g.base.tiri,
    mappa: () => typeof cur !== 'undefined' && cur && cur.bg && cur.bg.url && typeof DEFAULT_BG !== 'undefined' && cur.bg.url !== DEFAULT_BG,
    muri: () => muri().some(w => !w.porta) && muri().some(w => w.porta),
    personaggio: () => conSegnalino(false),
    mostro: () => conSegnalino(true),
    round: g => !!(stato().turni && stato().turni.on) && tiri() > g.base.tiri,
    vedono: () => { const a = document.getElementById('luceAnte'); return !!(a && a.checked) || !!(stato().publicScene && typeof cur !== 'undefined' && cur && stato().publicScene === cur.id); },
    vista: g => g.base.vista && vista() !== g.base.vista,
    muovere: g => g.base.miei && miei() !== g.base.miei,
    chat: g => tiri() > g.base.tiri
  };
  const vista = () => { const s = document.getElementById('stage'); return s ? s.style.transform : ''; };
  const miei = () => [...document.querySelectorAll('.photo')].map(p => p.style.left + p.style.top).join();

  // ---------- le azioni dei pulsanti ----------
  const clic = sel => { const e = document.querySelector(sel); if (e) e.click(); return !!e; };
  const scheda = t => { if (!document.querySelector('#side.open')) clic('#sideToggle'); clic(`#side .tab[data-tab="${t}"]`); };
  const attrezzo = (box, grip) => { const b = document.querySelector(box); if (b && !b.classList.contains('open')) clic(grip); };
  const AZIONI = {
    immagini: () => scheda('assets'),
    schede: () => scheda('sheets'),
    compendio: () => scheda('comp'),
    mapmaker: () => { const c = document.getElementById('mapMakerCk'); if (c && !c.checked) c.click(); if (window.LibreMapMaker) window.LibreMapMaker.apri(); },
    muri: () => { if (window.visibilitaScheda) { attrezzo('#luceBox', '#luceBox .tgrip'); window.visibilitaScheda('muri'); } },
    visibilita: () => attrezzo('#luceBox', '#luceBox .tgrip'),
    turni: () => attrezzo('#turniBox', '#turniBox .tgrip')
  };

  // ---------- dove si era arrivati ----------
  const K_GIOC = 'libre-tutorial-giocatore';
  function salva() {
    if (!giro) return;
    if (giro.strada === 'tappe' && typeof settings !== 'undefined') {
      settings.tappe = { i: giro.i, fatte: giro.fatte };
      if (typeof scheduleBoardSave === 'function') scheduleBoardSave();
    }
  }
  function nuovaBase() { giro.base = { tiri: tiri(), pos: posizione(), vista: vista(), miei: miei() }; }
  function vai(i) {
    giro.i = Math.max(0, i);
    nuovaBase(); salva(); disegna();
  }
  function prossima() {
    const n = giro.passi.length;
    for (let k = 1; k <= n; k++) { const j = (giro.i + k) % n; if (!giro.fatte[giro.passi[j].id]) return vai(j); }
    giro.finito = true; salva(); disegna();
  }
  function controlla() {
    if (!giro) return;
    // accanto al pannello di destra, non sopra
    const lato = document.querySelector('#side.open');
    if (box) box.style.right = (lato && innerWidth > 900 ? Math.max(12, innerWidth - lato.getBoundingClientRect().left + 12) : 12) + 'px';
    if (giro.finito) return;
    const s = giro.passi[giro.i];
    let ok = false;
    try { ok = !!(FATTO[s.id] && FATTO[s.id](giro)); } catch {}
    // un punto di partenza preso troppo presto (tavolo non ancora disegnato) si rifà
    if (!giro.base.pos) giro.base.pos = posizione();
    if (ok) { giro.fatte[s.id] = 1; prossima(); } else disegnaAnello(s);
  }
  function disegnaAnello(s) {
    const e = s && s.anello && document.querySelector(s.anello), r = e && e.getBoundingClientRect();
    if (!r || !r.width) { if (anello) anello.hidden = true; return; }
    if (!anello) { anello = nodo('div'); anello.id = 'tpAnello'; document.body.appendChild(anello); }
    anello.hidden = false;
    Object.assign(anello.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
  }

  function chiudi() {
    clearInterval(timer);
    if (box) box.remove(); box = null;
    if (anello) anello.remove(); anello = null;
    giro = null;
  }

  // ---------- il riquadro ----------
  function disegna() {
    if (!giro) return;
    if (!box) { box = nodo('section'); box.id = 'tappe'; box.dataset.noi18n = ''; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    box.replaceChildren();
    box.classList.toggle('tpPiccolo', piccolo);
    const { strada, passi, i, fatte } = giro, s = passi[i];
    const testa = nodo('div', 'tpTesta');
    testa.appendChild(nodo('h3', '', tr(strada === 'prova' ? 'Provo subito' : strada === 'tappe' ? 'La tua sessione' : 'I comandi di chi gioca')));
    const meno = nodo('button', '', piccolo ? '▢' : '–'); meno.type = 'button';
    meno.setAttribute('aria-label', tr(piccolo ? 'Ingrandisci' : 'Riduci'));
    meno.onclick = () => { piccolo = !piccolo; disegna(); };
    testa.appendChild(meno);
    box.appendChild(testa);
    const azioni = nodo('div', 'tpAzioni');
    const bottone = (txt, fn, cls) => { const b = nodo('button', cls, tr(txt)); b.type = 'button'; b.onclick = fn; azioni.appendChild(b); };
    if (giro.finito) {
      box.appendChild(nodo('p', '', tr(strada === 'prova' ? 'Ecco fatto: hai mosso un eroe, aperto una porta e tirato un dado.' : strada === 'tappe' ? 'La sessione è pronta e resta tua: la ritrovi fra le campagne.' : 'Ecco tutto quello che ti serve. Buona partita!')));
      bottone('Chiudi', chiudi, 'tpVai');
      box.appendChild(azioni);
      if (anello) anello.hidden = true;
      return;
    }
    if (strada === 'tappe') {
      const lista = nodo('ol');
      passi.forEach((t, k) => {
        const li = nodo('li', (fatte[t.id] ? 'fatta' : '') + (k === i ? ' ora' : '')), b = nodo('button');
        b.type = 'button';
        b.append(nodo('span', '', fatte[t.id] ? '✓' : String(k + 1)), nodo('span', '', tr(t.nome)), nodo('small', '', tr('{n} min', { n: t.min })));
        b.onclick = () => vai(k);
        li.appendChild(b); lista.appendChild(li);
      });
      box.appendChild(lista);
      box.appendChild(nodo('p', 'tpTempo', tr('Mancano circa {n} minuti. Riprendi quando vuoi.', { n: passi.filter(t => !fatte[t.id]).reduce((a, t) => a + t.min, 0) })));
    } else {
      const barre = nodo('div', 'tpBarre');
      passi.forEach((t, k) => barre.appendChild(nodo('i', fatte[t.id] ? 'fatta' : k === i ? 'ora' : '')));
      box.appendChild(barre);
    }
    const tit = nodo('b', '', tr(s.nome));
    box.appendChild(tit);
    box.appendChild(nodo('p', '', tr(tocco() && s.testoTocco ? s.testoTocco : s.testo)));
    for (const [et, k] of s.azioni || []) bottone(et, () => { AZIONI[k](); }, 'tpVai');
    if (strada === 'giocatore') bottone(i === passi.length - 1 ? 'Ho capito' : 'Avanti', () => { fatte[s.id] = 1; prossima(); }, 'tpVai');
    else bottone('Salta questa', () => { fatte[s.id] = fatte[s.id] || 0; if (i === passi.length - 1) { giro.finito = true; salva(); disegna(); } else vai(i + 1); });
    bottone('Basta per ora', () => { salva(); chiudi(); });
    box.appendChild(azioni);
    disegnaAnello(s);
  }

  function avvia(strada) {
    chiudi();
    const passi = P.PERCORSI[strada];
    if (!passi) return;
    const prima = strada === 'tappe' && typeof settings !== 'undefined' && settings.tappe;
    giro = { strada, passi, i: 0, fatte: { ...((prima && prima.fatte) || {}) }, base: {} };
    if (prima) giro.i = Math.min(passi.length - 1, Math.max(0, +prima.i || 0));
    piccolo = false;
    nuovaBase(); disegna(); salva();
    timer = setInterval(controlla, 600);
  }
  window.LIBRE_TAPPE = { avvia, chiudi };

  // ---------- all'apertura ----------
  const master = () => (typeof NET !== 'undefined' && NET.on ? !!(NET.me && NET.me.role === 'master') : true);
  const prontoTavolo = () => new Promise(ok => {
    let n = 0;
    const t = setInterval(() => {
      const inRete = typeof NET !== 'undefined' && NET.on;
      const aspetta = [...document.querySelectorAll('.weBox')].some(b => !b.hidden) || document.querySelector('dialog[open]');
      if (!aspetta && (inRete ? !!NET.me : n > 6) && typeof cur !== 'undefined' && cur) { clearInterval(t); ok(); }
      if (++n > 2400) clearInterval(t);
    }, 500);
  });
  async function apertura() {
    const B = window.LIBRE_BENVENUTO;
    // aperto senza la home (`npm start`, sito, invito dal browser): il benvenuto si fa qui
    if (!DALLA_HOME && B) {
      if (window.BAMBINO) await window.BAMBINO.pronto();
      const serve = (window.LIBRE_VOCE && !window.LIBRE_VOCE.modo) && window.BAMBINO && window.BAMBINO.daChiedere();
      if (serve) await B.mostra({});
    }
    await prontoTavolo();
    if (STRADA === 'prova' || STRADA === 'tappe' || STRADA === 'giocatore') { setTimeout(() => avvia(STRADA), 800); return; }
    if (typeof settings !== 'undefined' && settings.tappe && master() && Object.keys(settings.tappe.fatte || {}).length < P.PERCORSI.tappe.length) return;
    // la proposta, una volta sola, a chi non è passato dalla home
    if (DALLA_HOME || !B || B.proposta()) return;
    const k = await B.cosaFare({ strade: master() ? ['tappe'] : ['entro'], no: 'So già come funziona' });
    if (k === 'tappe') avvia('tappe'); else if (k === 'entro') avvia('giocatore');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apertura); else apertura();
})();
