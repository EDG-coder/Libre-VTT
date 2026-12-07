// ---------- Controller (Xbox, PlayStation, Steam Deck…) per giocatore e master ----------
// Gamepad API del browser: lo stato si legge a ogni fotogramma solo mentre un controller è collegato, quindi a
// controller staccato non costa niente. Mappa dei tasti (disposizione «standard» dei browser):
//   levetta destra     sposta la mappa (sempre, anche mentre si scrive in chat)      LT / RT   zoom (con zona morta regolabile)
//   levetta sinistra   sceglie il segnalino nella direzione in cui si spinge (il giocatore solo i suoi, il master tutti);
//                      A lo «afferra»: allora levetta e croce lo muovono di una casella (aggancio, muri e Velocità li controlla il server);
//                      B lo lascia (resta scelto), un altro B toglie la scelta
//   LB / RB            scelgono il menu: strumenti (sinistra), scena (in basso), pannello (destra). Un menu compresso si apre;
//                      se non ci si fa niente e si passa oltre, si richiude. B in un menu lo comprime e torna al menu di prima
//   (con due controller valgono tutti e due: i tasti si sommano)
//   croce              si muove solo dentro il menu scelto (e tra le finestre degli strumenti), il menu scorre da solo
//   A  conferma / interagisce      B  annulla, chiude un menu      X  tasto destro      Y  modalità cursore
//   Menu  impostazioni      Visualizza  chat
//   (A, B, X, Y, LB, RB, Menu e Visualizza si possono cambiare da Impostazioni › Controller: vedi AZIONI)
//   modalità cursore (Y): una freccia come quella del mouse. La levetta sinistra (o la croce, più piano) la muove,
//     A fa clic (tenuto giù trascina), X è il tasto destro, B chiude i menu, la levetta destra scorre quello che ha
//     sotto (o la vista), i grilletti fanno lo zoom intorno alla freccia. Y di nuovo torna alla croce.
//   Nei campi di testo si apre la tastiera sullo schermo (tastiera.js); mentre è aperta i tasti servono a lei.
// Sul computer si può spegnere da Impostazioni › Controller (vale per questo dispositivo).
(function () {
  'use strict';
  const tr = window.tr || (s => s);
  const CHIAVE = 'libre-controller', CHIAVE_VEL = 'libre-controller-vel';
  // I tasti scelti si tengono anche in un cookie: il localStorage è separato per ogni porta (3000, 3001, 4100…),
  // i cookie di localhost no, e così il menu principale e il tavolo vedono la stessa scelta.
  const CONDIVISE = ['libre-controller-tasti', 'libre-controller-grill'];
  const cookie = k => { const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; } };
  const leggi = (k, d) => { try { return (CONDIVISE.includes(k) && cookie(k)) || localStorage.getItem(k) || d; } catch { return d; } };
  const scrivi = (k, v) => {
    try { localStorage.setItem(k, v); } catch {}
    if (CONDIVISE.includes(k)) try { document.cookie = k + '=' + encodeURIComponent(v) + '; path=/; max-age=31536000; SameSite=Lax'; } catch {}
  };
  const togli = k => { try { localStorage.removeItem(k); } catch {} try { document.cookie = k + '=; path=/; max-age=0; SameSite=Lax'; } catch {} };
  const acceso = () => leggi(CHIAVE, '1') !== '0';
  const velocita = () => ({ lenta: 0.6, normale: 1, veloce: 1.6 }[leggi(CHIAVE_VEL, 'normale')] || 1);
  const MORTA = 0.25;                                   // zona morta delle levette (rotonda: in diagonale non corre di più)
  const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIS = 8, MENU = 9, L3 = 10, SU = 12, GIU = 13, SX = 14, DX = 15;
  // Le azioni i cui tasti si possono cambiare (nome, descrizione, tasto di fabbrica). Levette, croce, grilletti e
  // pressione delle levette hanno un compito fisso.
  const AZIONI = [
    ['conferma', 'Conferma e interagisci', A], ['indietro', 'Annulla e chiudi', B], ['destro', 'Tasto destro', X],
    ['cursore', 'Modalità cursore', Y], ['prec', 'Menu precedente', LB], ['succ', 'Menu successivo', RB],
    ['impostazioni', 'Impostazioni', MENU], ['chat', 'Chat', VIS],
  ];
  const CHIAVE_TASTI = 'libre-controller-tasti', CHIAVE_GRILL = 'libre-controller-grill';
  const TASTI_LIBERI = [A, B, X, Y, LB, RB, VIS, MENU];       // gli altri (grilletti, croce, levette) hanno un compito fisso
  function tastiScelti() {
    let o = {};
    try { o = JSON.parse(leggi(CHIAVE_TASTI, '{}')) || {}; } catch {}
    const r = {}, usati = new Set();
    for (const [n, , d] of AZIONI) { const v = o[n]; r[n] = TASTI_LIBERI.includes(v) && !usati.has(v) ? v : d; usati.add(r[n]); }
    // se una scelta salvata cade su un tasto di un'altra, si torna ai tasti di fabbrica
    return new Set(Object.values(r)).size === AZIONI.length ? r : Object.fromEntries(AZIONI.map(([n, , d]) => [n, d]));
  }
  const T = nome => tastiScelti()[nome];
  const salvaTasti = o => scrivi(CHIAVE_TASTI, JSON.stringify(o));
  /** Zona morta dei grilletti (0–0,5): sotto, niente; poi da 0 a 1 senza scatti. */
  const zonaGrilletti = () => { const v = parseFloat(leggi(CHIAVE_GRILL, '0.2')); return isFinite(v) ? Math.min(0.5, Math.max(0, v)) : 0.2; };
  const grillo = v => { const z = zonaGrilletti(); return v <= z ? 0 : (v - z) / (1 - z); };
  const tastiera = () => window.LibreTastiera || null;
  const CHIAVE_VIBRA = 'libre-controller-vibra';
  const vibraAcceso = () => leggi(CHIAVE_VIBRA, '1') !== '0';

  // ---------- Nomi dei tasti: si scrivono come sono stampati sul controller che si ha in mano ----------
  // (la disposizione «standard» dice dove sta un tasto, non come si chiama: quello in basso è A su Xbox, ✕ su
  // PlayStation, B su Nintendo)
  const NOMI = {
    xbox: { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: '⧉', 9: '☰', 10: 'LS', 11: 'RS', ls: 'L', rs: 'R', croce: '✜' },
    ps: { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Create', 9: 'Options', 10: 'L3', 11: 'R3', ls: 'L', rs: 'R', croce: '✜' },
    nintendo: { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR', 8: '−', 9: '+', 10: 'L⟦joystick⟧', 11: 'R⟦joystick⟧', ls: 'L', rs: 'R', croce: '✜' },
  };
  function famiglia() {
    const p = daLeggere()[0], id = p ? p.id : '';
    if (/054c|playstation|dualsense|dualshock/i.test(id)) return 'ps';
    if (/057e|nintendo|pro controller|joy-con/i.test(id)) return 'nintendo';
    return 'xbox';
  }
  const nomeTasto = i => NOMI[famiglia()][i];

  /** Una vibrazione breve, dove il controller la sa fare (Chrome, Edge; non Safari né Firefox). */
  function vibra(forte = 0.3, ms = 40) {
    if (!vibraAcceso()) return;
    for (const p of daLeggere()) {
      const v = p.vibrationActuator;
      try { if (v && typeof v.playEffect === 'function') v.playEffect('dual-rumble', { duration: ms, strongMagnitude: forte, weakMagnitude: Math.min(1, forte + 0.2) }).catch(() => {}); } catch {}
    }
  }

  // Edge della Xbox (e il vecchio Edge) di base fa del controller un puntatore del mouse: si chiede di lasciarci i tasti.
  // Spento da Impostazioni › Controller, gli si ridà il puntatore, se no sulla Xbox il controller non farebbe più niente.
  function chiediTasti() {
    try { if ('gamepadInputEmulation' in navigator) navigator.gamepadInputEmulation = acceso() ? 'gamepad' : 'mouse'; } catch {}
  }
  chiediTasti();

  let raf = 0, ultimo = 0;
  const COMBO_TASTI = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15];   // tutti tranne le levette e il tasto centrale
  let combo = null, catturaCb = null;                   // azione rapida in corso: { strato, seq, prima }
  function catturaCombo(cb) { catturaCb = cb; }
  function annullaCattura() { catturaCb = null; }
  let seminando = true;                                 // al prossimo giro i tasti già giù non contano (vedi colpo)
  const premuti = new Map();                            // tasto o direzione → { prossimo }
  const collegati = () => { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected); } catch { return []; } };
  /** I controller da leggere: quelli con la disposizione «standard». Gli altri (mapping vuoto: Firefox con certi
   *  controller, cuffie o volanti che il sistema presenta come controller) hanno i tasti e gli assi in un altro
   *  ordine, e spesso un grilletto fermo a -1 che farebbe scorrere la vista da sola: si usano solo se non c'è altro. */
  function daLeggere() {
    const tutti = collegati(), std = tutti.filter(p => p.mapping === 'standard');
    return std.length ? std : tutti;
  }
  // Un asse conta solo dopo che lo si è visto a riposo almeno una volta: un grilletto fermo a -1, una levetta
  // storta o un dispositivo che non è un controller non spostano niente da soli.
  const riposo = new Map();                             // controller → per ogni asse: già visto a riposo?
  function asseVero(p, i) {
    const v = +p.axes[i] || 0, k = p.index + '|' + p.id;
    let r = riposo.get(k);
    if (!r) riposo.set(k, r = []);
    if (Math.abs(v) < MORTA) r[i] = true;
    return r[i] ? v : 0;
  }

  addEventListener('gamepadconnected', e => {
    if (!acceso()) return;
    if (typeof setStatus === 'function') setStatus(tr('⟦videoGame⟧ Controller collegato: croce e A per i pulsanti, levette per segnalino e vista.'));
    avvia();
  });
  addEventListener('gamepaddisconnected', e => {
    if (e.gamepad) riposo.delete(e.gamepad.index + '|' + e.gamepad.id);
    if (!collegati().length) {
      ferma();
      if (acceso() && typeof setStatus === 'function') setStatus(tr('⟦videoGame⟧ Controller scollegato.'));
    }
  });
  // Chrome annuncia il controller alla prima pressione di un tasto: quel tasto sveglia il controller e basta,
  // non deve anche premere il pulsante scelto (vale anche quando lo si riaccende dalle impostazioni).
  function avvia() { if (!raf && acceso()) { seminando = true; ultimo = performance.now(); raf = requestAnimationFrame(giro); } }
  function ferma() { cancelAnimationFrame(raf); raf = 0; premuti.clear(); afferrato = false; zona = null; storia = []; toccato = 'mappa'; spegniCursore(); chiudiTendina(); document.body.classList.remove('pad'); aggiornaAiuti(); }

  // ---------- Il giro a ogni fotogramma ----------
  function giro(ora) {
    raf = 0;
    const pads = collegati();
    if (!pads.length || !acceso()) { ferma(); return; }
    raf = requestAnimationFrame(giro);
    const dt = Math.min(0.05, (ora - ultimo) / 1000); ultimo = ora;
    // Pagina nascosta o un'altra finestra davanti (per esempio master e giocatore aperti sullo stesso computer):
    // il controller lo usa l'altra. Al ritorno i tasti tenuti giù non scattano.
    if (document.visibilityState !== 'visible' || !document.hasFocus()) { seminando = true; return; }
    const usati = daLeggere();
    const tasto = (g, i) => { const t = g.buttons[i]; return t ? (typeof t === 'object' ? { giu: !!t.pressed || t.value > 0.5, v: +t.value || 0 } : { giu: t > 0.5, v: +t }) : { giu: false, v: 0 }; };
    const b = i => usati.some(g => tasto(g, i).giu);
    const val = i => Math.max(0, ...usati.map(g => tasto(g, i).v));
    // con più controller, per ogni asse vale quello spinto di più
    const assi = i => usati.reduce((m, g) => { const v = asseVero(g, i); return Math.abs(v) > Math.abs(m) ? v : m; }, 0);

    if (imparando) { impara(usati, tasto); seminando = !imparando; return; }   // finito: i tasti ancora giù aspettano di essere lasciati
    if (ora - aiutiOra > 200) { aiutiOra = ora; aggiornaAiuti(); }

    const Kc = tastiScelti();
    // menu «@ask» di un'azione rapida aperto: su e giù, A conferma, B annulla il comando; gli altri tasti non servono
    const AZ = window.LibreAzioni;
    if (AZ && AZ.askAperto()) {
      colpo('A', b(Kc.conferma), () => AZ.askConferma());
      colpo('B', b(Kc.indietro), () => AZ.askAnnulla());
      colpo('SU', b(SU), () => AZ.askMuovi(-1), true);
      colpo('GIU', b(GIU), () => AZ.askMuovi(1), true);
      const [, ay] = otto(assi(0), assi(1));
      colpo('LS', !!ay, () => AZ.askMuovi(ay), true, 260, 140);
      seminando = false;
      return;
    }
    // menu a tendina aperto (la lista del controller): su e giù, A sceglie, B annulla
    if (tendina) {
      colpo('A', b(Kc.conferma), () => chiudiTendina(true));
      colpo('B', b(Kc.indietro), () => chiudiTendina(false));
      colpo('SU', b(SU), () => muoviTendina(-1), true);
      colpo('GIU', b(GIU), () => muoviTendina(1), true);
      colpo('SX', b(SX), () => muoviTendina(-5), true);
      colpo('DX', b(DX), () => muoviTendina(5), true);
      const [, ty] = otto(assi(0), assi(1));
      colpo('LS', !!ty, () => muoviTendina(ty), true, 260, 140);
      seminando = false;
      return;
    }

    // tastiera sullo schermo aperta: i tasti scrivono
    const ts = tastiera();
    if (ts && ts.aperta()) {
      colpo('A', b(Kc.conferma), ts.premi);
      colpo('B', b(Kc.indietro), ts.chiudi);
      colpo('X', b(X), () => ts.comando('canc'), true);
      colpo('Y', b(Y), () => ts.comando('spazio'), true);
      colpo('LB', b(LB), () => ts.comando('sx'), true);
      colpo('RB', b(RB), () => ts.comando('dx'), true);
      colpo('LT', val(LT) > 0.5, () => ts.comando('maiu'));
      colpo('RT', val(RT) > 0.5, () => ts.comando('simboli'));
      colpo('MENU', b(MENU), () => ts.comando('invio'));
      colpo('SU', b(SU), () => ts.muovi(0, -1), true);
      colpo('GIU', b(GIU), () => ts.muovi(0, 1), true);
      colpo('SX', b(SX), () => ts.muovi(-1, 0), true);
      colpo('DX', b(DX), () => ts.muovi(1, 0), true);
      const [kx, ky] = otto(assi(0), assi(1));
      colpo('LS', !!(kx || ky), () => ts.muovi(kx, ky), true, 260, 170);
      seminando = false;
      return;
    }

    // azioni rapide: si tiene giù una levetta (L3 o R3) e si premono altri tasti; al rilascio parte l'azione registrata
    {
      const strato = b(10) ? 'L' : b(11) ? 'R' : '';
      if (strato || combo) {
        if (strato) {
          const ora_ = {};
          for (const i of COMBO_TASTI) ora_[i] = i === LT || i === RT ? val(i) > 0.5 : b(i);
          if (!combo || combo.strato !== strato) { combo = { strato, seq: [], prima: ora_ }; }
          else {
            for (const i of COMBO_TASTI) if (ora_[i] && !combo.prima[i] && combo.seq.length < 4) { combo.seq.push(i); vibra(0.2, 25); }
            combo.prima = ora_;
          }
          if (AZ) AZ.hud(combo.strato, combo.seq, !!catturaCb);
        } else {
          const c = combo; combo = null;
          if (AZ) AZ.hudChiudi();
          if (c && c.seq.length) {
            const cb = catturaCb; catturaCb = null;
            if (cb) cb(c.strato, c.seq); else if (AZ) AZ.esegui(c.strato, c.seq);
          }
        }
        seminando = true;
        return;
      }
    }

    if (cursore) { giroCursore(dt, b, val, assi); seminando = false; return; }

    // tasti: un colpo alla pressione, la croce ripete se la tieni giù
    const K = tastiScelti();
    colpo('A', b(K.conferma), premiA);
    colpo('B', b(K.indietro), premiB);
    colpo('X', b(K.destro), destroDa);
    colpo('Y', b(K.cursore), () => { vibra(0.35, 50); accendiCursore(); });
    colpo('LB', b(K.prec), () => cambiaZona(-1));
    colpo('RB', b(K.succ), () => cambiaZona(1));
    colpo('MENU', b(K.impostazioni), () => { toccato = 'menu'; apriLinguetta('settings'); });
    colpo('VIS', b(K.chat), () => { toccato = 'menu'; apriLinguetta('chat'); });
    // croce: col segnalino afferrato lo muove, altrimenti va solo dentro il menu scelto
    const croceVerso = (dx, dy) => {
      if (afferrato && !finestraModale()) { muovi(dx, dy); return; }
      if (!zona && !finestraModale() && !document.querySelector('#ctx:not([hidden])') && !document.activeElement.closest('.finW, dialog')) {
        if (typeof setStatus === 'function') setStatus(tr('Scegli un menu con {l} e {r}.', { l: nomeTasto(T('prec')), r: nomeTasto(T('succ')) }));
        vibra(0.2, 30); return;
      }
      toccato = 'menu'; zonaToccata = true; croce(dx, dy);
    };
    colpo('SU', b(SU), () => croceVerso(0, -1), true);
    colpo('GIU', b(GIU), () => croceVerso(0, 1), true);
    colpo('SX', b(SX), () => croceVerso(-1, 0), true);
    colpo('DX', b(DX), () => croceVerso(1, 0), true);

    // levetta sinistra: un passo alla volta (una casella con l'aggancio) in 8 direzioni. La diagonale vale solo
    // tra 30° e 60°: spingendo «quasi a destra» si va a destra, non di sbieco.
    const [dx, dy] = otto(assi(0), assi(1));
    colpo('LS', !!(dx || dy), () => { toccato = 'mappa'; if (afferrato) muovi(dx, dy); else selezionaVerso(dx, dy); }, true, 260, 170);

    // levetta destra: sempre la mappa (anche mentre si scrive in chat: i menu si scorrono con la croce);
    // grilletti: zoom intorno al centro dello schermo
    const [rx, ry] = levetta(assi(2), assi(3)), zoom = grillo(val(RT)) - grillo(val(LT));
    if (rx || ry) { toccato = 'mappa'; sposta(-rx * 900 * velocita() * dt, -ry * 900 * velocita() * dt); }
    if (Math.abs(zoom) > 0.001) ingrandisci(Math.exp(zoom * 1.6 * velocita() * dt));
    seminando = false;
  }
  /** Zona morta rotonda: sotto MORTA niente, poi da 0 a 1 senza scatti, e in diagonale non più veloce. */
  function levetta(x, y) {
    const m = Math.hypot(x, y);
    if (m < MORTA) return [0, 0];
    const k = Math.min(1, (m - MORTA) / (1 - MORTA)) / m;
    return [x * k, y * k];
  }
  function otto(x, y) {
    if (Math.hypot(x, y) < 0.5) return [0, 0];
    const ax = Math.abs(x), ay = Math.abs(y), t = Math.tan(Math.PI / 6);   // 30°
    if (ay < ax * t) return [Math.sign(x), 0];
    if (ax < ay * t) return [0, Math.sign(y)];
    return [Math.sign(x), Math.sign(y)];
  }

  /** Chiama fn quando il tasto passa da su a giù; con ripeti, anche ogni tanto mentre resta giù (e, tenuto a
   *  lungo, più spesso: le liste lunghe si scorrono in fretta).
   *  Un tasto già giù quando il controller si sveglia (o la pagina torna davanti) aspetta di essere lasciato. */
  function colpo(nome, giu, fn, ripeti, primo = 380, poi = 120) {
    const ora = performance.now(), s = premuti.get(nome);
    if (!giu) { premuti.delete(nome); return; }
    if (!s && seminando) { premuti.set(nome, { prossimo: Infinity }); return; }
    if (!s) { premuti.set(nome, { prossimo: ora + primo, da: ora }); usa(); fn(); return; }
    if (ripeti && ora >= s.prossimo) { s.prossimo = ora + (ora - s.da > 1500 ? Math.min(poi, 55) : poi); fn(); }
  }
  // il riquadro spesso intorno al pulsante scelto si vede solo mentre si usa il controller, e la freccia del mouse
  // sparisce (come nei giochi); il mouse vero, appena si muove davvero, riprende tutto
  function usa() { if (!document.body.classList.contains('pad')) { document.body.classList.add('pad'); aggiornaAiuti(); } }
  function lasciaAlMouse() {
    if (!document.body.classList.contains('pad')) return;
    document.body.classList.remove('pad'); spegniCursore(); aggiornaAiuti();
  }
  addEventListener('pointerdown', e => { if (e.isTrusted && e.pointerType === 'mouse') lasciaAlMouse(); }, true);
  let mossa = 0;
  addEventListener('mousemove', e => {
    if (!e.isTrusted || !document.body.classList.contains('pad')) return;
    mossa += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);     // qualche pixel per sbaglio non conta
    if (mossa > 24) { mossa = 0; lasciaAlMouse(); }
  }, true);

  // ---------- Menu scelti con LB / RB, segnalino afferrato ----------
  const ZONE = ['strumenti', 'scena', 'pannello'];
  let zona = null;                    // il menu scelto (null: si sta usando la mappa)
  let storia = [];                    // i menu scelti prima: B torna all'ultimo
  let zonaToccata = false;            // in questo menu si è fatto qualcosa? (se no, passando oltre si ricomprime)
  let zonaAuto = false;               // lo ha aperto il passaggio con LB / RB (era compresso)
  let toccato = 'mappa';               // l'ultima cosa toccata: 'mappa' (levette) o 'menu' (croce, bumper, A nel menu)
  let afferrato = false;              // un segnalino afferrato con A: levetta e croce lo muovono
  const elZona = {
    strumenti: () => document.getElementById('toolDrawer'),
    scena: () => document.getElementById('dock'),
    pannello: () => document.getElementById('side'),
  };
  const maniglia = {
    strumenti: () => document.querySelector('#toolDrawer .dhandle'),
    scena: () => document.getElementById('dockHandle'),
    pannello: () => document.getElementById('sideToggle'),
  };
  function zonaAperta(z) {
    const e = elZona[z]();
    if (!e) return false;
    if (z === 'strumenti') return !e.classList.contains('closed');
    if (z === 'scena') return !e.classList.contains('collapsed');
    return e.classList.contains('open') || document.body.classList.contains('menu-open');
  }
  function apriZona(z, aperta) {
    if (zonaAperta(z) === aperta) return;
    const m = maniglia[z]();
    if (m) m.click();
  }
  /** I pulsanti dove la croce può andare nel menu scelto: gli strumenti sono anche le loro finestre aperte. */
  function elementiZona() {
    const r = elZona[zona] && elZona[zona]();
    if (!r) return [];
    let l = focusabili(r);
    if (zona === 'strumenti') for (const f of document.querySelectorAll('.finW')) if (aperta(f)) l = l.concat(focusabili(f));
    return l;
  }
  function fuocoZona(z) {
    const r = elZona[z] && elZona[z]();
    if (!r) return;
    const f = z === 'pannello' ? (r.querySelector('.tab.active') || focusabili(r)[0])
      : z === 'scena' ? (document.getElementById('sceneBtn') || focusabili(r)[0])
      : (focusabili(r).find(x => !x.classList.contains('dhandle')) || focusabili(r)[0]);
    if (f) { ritorno = null; vai(f); }
  }
  function entraZona(n) {
    if (zona === n) return;
    if (zona) {
      if (zonaAuto && !zonaToccata) apriZona(zona, false);        // passato oltre senza fare niente: si richiude
      storia = storia.filter(x => x !== zona && x !== n).concat(zona).slice(-3);
    }
    storia = storia.filter(x => x !== n);
    zona = n; toccato = 'menu'; zonaToccata = false;
    zonaAuto = !zonaAperta(n);
    if (zonaAuto) apriZona(n, true);
    vibra(0.15, 25);
    setTimeout(() => { if (zona === n) fuocoZona(n); }, zonaAuto ? 120 : 0);
    aggiornaAiuti();
  }
  function cambiaZona(verso) {
    if (finestraModale()) return;
    const i = ZONE.indexOf(zona);
    entraZona(ZONE[i < 0 ? (verso > 0 ? 0 : ZONE.length - 1) : (i + verso + ZONE.length) % ZONE.length]);
  }
  /** B nel menu: lo comprime e la scelta torna al menu di prima (o alla mappa). */
  function esciZona() {
    const z = zona;
    if (!z) return;
    apriZona(z, false);
    zona = storia.pop() || null; zonaAuto = false; zonaToccata = true;
    const a = document.activeElement;
    if (zona) { toccato = 'menu'; setTimeout(() => { if (zona) fuocoZona(zona); }, 120); }
    else { toccato = 'mappa'; if (a && a !== document.body && a.blur) a.blur(); }
    aggiornaAiuti();
  }
  function afferra() {
    if (!mappaPronta() || !selected || !selected.isConnected) return false;
    afferrato = true; selected.classList.add('padPreso'); vibra(0.3, 40);
    if (typeof setStatus === 'function') setStatus(tr('Segnalino afferrato: levetta sinistra o croce lo muovono, {b} lo lascia.', { b: nomeTasto(T('indietro')) }));
    aggiornaAiuti();
    return true;
  }
  function lascia() {
    afferrato = false;
    for (const e of document.querySelectorAll('.padPreso')) e.classList.remove('padPreso');
    vibra(0.15, 25); aggiornaAiuti();
  }
  /** Levetta sinistra: sceglie il segnalino più vicino nella direzione in cui si spinge (in diagonale, il più vicino alla diagonale). */
  function selezionaVerso(dx, dy) {
    if (!mappaPronta() || finestraModale()) return;
    const tutti = segnalini();
    if (!tutti.length) { vibra(0.5, 90); if (typeof setStatus === 'function') setStatus(tr('Nessun segnalino da scegliere in questa scena.')); return; }
    const centro = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const cur = selected && tutti.includes(selected) ? centro(selected) : null;
    if (!cur || (!dx && !dy)) {                                   // niente di scelto: il più vicino al centro dello schermo
      const o = { x: innerWidth / 2, y: innerHeight / 2 };
      let m = null, md = Infinity;
      for (const p of tutti) { const c = centro(p), d = Math.hypot(c.x - o.x, c.y - o.y); if (d < md) { md = d; m = p; } }
      scegli(m); return;
    }
    const k = Math.hypot(dx, dy), ux = dx / k, uy = dy / k;
    let best = null, bp = Infinity;
    for (const p of tutti) {
      if (p === selected) continue;
      const c = centro(p), vx = c.x - cur.x, vy = c.y - cur.y, d = Math.hypot(vx, vy);
      if (!d) continue;
      const cos = (vx * ux + vy * uy) / d;
      if (cos < 0.3) continue;                                    // entro circa 70° dalla direzione
      const punti = d * (1 + Math.acos(Math.min(1, cos)) * 1.5);   // vicino e ben allineato
      if (punti < bp) { bp = punti; best = p; }
    }
    if (best) scegli(best); else vibra(0.2, 30);
  }

  // ---------- Mappa ----------
  const mappaPronta = () => typeof view !== 'undefined' && typeof world !== 'undefined' && typeof boardReady !== 'undefined' && boardReady;
  const scrivendo = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
  // una finestra che blocca il resto: quelle di dialogo e, sul sito, la schermata d'ingresso (codice e nome)
  const finestraModale = () => document.querySelector('dialog[open]') || [...document.querySelectorAll('.weBox')].find(b => !b.hidden) || null;

  function sposta(dx, dy) {
    if (!mappaPronta() || finestraModale()) return;
    if (typeof stopTween === 'function') stopTween();
    view.x += dx; view.y += dy;
    richiediVista(); scheduleBoardSave();
  }
  function ingrandisci(f, cx = innerWidth / 2, cy = innerHeight / 2) {
    if (!mappaPronta() || finestraModale()) return;
    if (typeof stopTween === 'function') stopTween();
    const { minS, maxS } = limits();
    const s = Math.min(maxS, Math.max(minS, view.s * f)), k = s / view.s;
    view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.s = s;
    richiediVista(); scheduleBoardSave();
  }

  /** I segnalini che chi usa il controller può prendere: il giocatore i suoi, il master tutti quelli del livello Segnalini. */
  function segnalini() {
    if (!mappaPronta()) return [];
    const puo = typeof netSelezionabile === 'function' ? netSelezionabile : p => (p.dataset.layer || 'tokens') === 'tokens';
    return [...world.querySelectorAll('.photo')]
      .filter(p => !p._shape && !p.hidden && p.offsetParent !== null && puo(p))
      .sort((a, b) => (num(a, 'top') - num(b, 'top')) || (num(a, 'left') - num(b, 'left')));
  }
  function scegli(p) {
    if (!p) return;
    vibra(0.15, 20);
    setSelection([p]);
    mostra(p);
  }
  /** Se il segnalino esce dal centro dello schermo, la vista lo segue. */
  function mostra(p) {
    const r = p.getBoundingClientRect(), m = Math.min(innerWidth, innerHeight) * 0.18;
    if (r.left > m && r.right < innerWidth - m && r.top > m && r.bottom < innerHeight - m) return;
    const cx = num(p, 'left') + num(p, 'width') / 2, cy = num(p, 'top') + num(p, 'height') / 2;
    setView({ s: view.s, x: innerWidth / 2 - cx * view.s, y: innerHeight / 2 - cy * view.s }, true);
  }
  function cambiaSegnalino(verso) {
    const tutti = segnalini();
    if (!tutti.length) { vibra(0.5, 90); if (typeof setStatus === 'function') setStatus(tr('Nessun segnalino da scegliere in questa scena.')); return; }
    const i = tutti.indexOf(selected);
    scegli(tutti[i < 0 ? (verso > 0 ? 0 : tutti.length - 1) : (i + verso + tutti.length) % tutti.length]);
  }
  function muovi(dx, dy) {
    if (!mappaPronta() || finestraModale()) return;
    if (!selection.length) {
      const primo = segnalini()[0];
      if (!primo) return;
      scegli(primo);
    }
    spostaSelezione(dx, dy);
    if (selected) mostra(selected);
  }

  /** A col segnalino scelto e nessun pulsante: il suo menu (quello del tasto destro), con la croce sulla prima voce. */
  function menuSegnalino() {
    if (!mappaPronta() || !selected || !selected.isConnected || finestraModale()) return false;
    const r = selected.getBoundingClientRect();
    if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return false;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    tastoDestro(selected, x, y);
    const m = document.getElementById('ctx');
    if (!m || m.hidden) return false;
    const f = focusabili(m)[0];
    if (f) { ritorno = null; vai(f); }
    toccato = 'menu';
    return true;
  }

  // ---------- Pulsanti ----------
  /** X: il tasto destro sul pulsante scelto con la croce, o (se non c'è niente di scelto) sul segnalino scelto. */
  function destroDa() {
    const a = document.activeElement;
    if (toccato === 'mappa' && !finestraModale()) { if (menuSegnalino()) toccato = 'menu'; return; }   // il menu del segnalino scelto
    if (!a || a === document.body || !visibile(a)) { if (menuSegnalino()) toccato = 'menu'; return; }
    const r = a.getBoundingClientRect();
    tastoDestro(a, r.left + r.width / 2, r.top + r.height / 2);
  }
  function apriLinguetta(nome) {
    const side = document.getElementById('sideToggle'), tab = document.querySelector(`.tab[data-tab="${nome}"]`);
    if (!side || !tab) return;
    const aperto = side.getAttribute('aria-expanded') === 'true';
    if (aperto && tab.classList.contains('active')) { side.click(); side.focus(); return; }   // seconda volta: si chiude
    if (!aperto) side.click();
    tab.click();
    setTimeout(() => {
      const f = nome === 'chat' ? document.getElementById('chatInput') : tab;
      if (f) f.focus();
      if (nome === 'chat' && f) tastieraAuto(f);
    }, 60);
  }

  function premiA() {
    // l'ultima cosa toccata è la mappa: A afferra il segnalino scelto (o ne sceglie uno)
    if (toccato === 'mappa' && !finestraModale() && !tendina && mappaPronta()) {
      if (afferrato) return;
      if (selection.length && selected && selected.isConnected) afferra(); else selezionaVerso(0, 0);
      return;
    }
    toccato = 'menu'; zonaToccata = true;
    const a = document.activeElement;
    if (!a || a === document.body || !visibile(a)) {
      if (menuSegnalino()) return;                                                 // un segnalino scelto (LB/RB): il suo menu
      croce(0, 0); return;                                                         // niente di scelto: si sceglie il primo
    }
    if (a.tagName === 'SELECT') { apriTendina(a); return; }
    if (a.closest('#ctx')) {                                                       // menu del tasto destro: i sottomenu si ridisegnano
      a.click();
      setTimeout(() => { const m = document.getElementById('ctx'); if (m && !m.hidden && !m.contains(document.activeElement)) { const f = focusabili(m)[0]; if (f) vai(f); } }, 30);
      return;
    }
    if (tastieraAuto(a)) return;                                                   // un campo di testo: la tastiera sullo schermo
    if (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|color|file|range)$/.test(a.type))) {
      if (a.tagName === 'TEXTAREA' || a.type === 'text' || a.type === 'search') {   // nella chat, A manda il messaggio
        if (a.id === 'chatInput' && a.value.trim()) { a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return; }
      }
      a.blur(); a.focus();                                                         // la tastiera sullo schermo (Xbox) si riapre
      return;
    }
    // un pulsante che apre una finestra (strumenti, cartelle…): la croce continua dentro la finestra nuova
    const prima = new Set([...document.querySelectorAll('.finW, dialog[open]')].filter(aperta));
    a.click();
    setTimeout(() => {
      const nuova = [...document.querySelectorAll('.finW, dialog[open]')].find(f => !prima.has(f) && aperta(f));
      if (nuova) entra(nuova);
    }, 150);
  }
  /** Col controller la tastiera sullo schermo si apre sempre su un campo di testo (l'interruttore in Impostazioni riguarda mouse e dito). */
  function tastieraAuto(el) {
    const ts = tastiera();
    return !!(ts && ts.scrivibile(el) && ts.apri(el));
  }
  const aperta = f => !!f.open || f.getClientRects().length > 0;   // le finestre sono «popover» fissi: offsetParent è sempre null
  /** Porta la scelta della croce nella finestra: sul primo pulsante del contenuto, non sulla barra del titolo. */
  let ritorno = null;                                                // dove torna la croce quando B chiude la finestra
  function entra(fin, da) {
    const a = document.activeElement;
    if (a && a !== document.body && !fin.contains(a)) ritorno = a;
    else if (da) ritorno = da;
    const tutti = focusabili(fin);
    const f = tutti.find(x => !x.closest('.finBar')) || tutti[0];
    if (f) vai(f);
  }
  function premiB() {
    if (afferrato) { lascia(); return; }                                             // il segnalino resta scelto
    const a = document.activeElement;
    const ctxAperto = document.getElementById('ctx') && !document.getElementById('ctx').hidden;
    if (toccato === 'mappa' && !finestraModale() && !ctxAperto) {                      // la mappa: toglie la scelta del segnalino
      if (mappaPronta() && selection.length) setSelection([]);
      return;
    }
    toccato = 'menu';
    // nel menu del tasto destro, da un sottomenu si torna su di uno
    const ctx = document.getElementById('ctx');
    if (ctx && !ctx.hidden && a && ctx.contains(a)) {
      const su = ctx.querySelector('button');
      if (su && /←/.test(su.textContent)) { su.click(); setTimeout(() => { const f = focusabili(ctx)[0]; if (f) vai(f); }, 30); return; }
    }
    if (scrivendo() && a.tagName !== 'SELECT') {                                   // prima esce dal campo, restando lì vicino
      // nel pannello laterale: la sua linguetta; in una finestra: il primo pulsante della finestra (B dopo la chiude)
      const fin = a.closest('.finW, .win');
      const fuori = a.closest('#side') ? document.querySelector('.tab.active')
        : fin ? (focusabili(fin).find(x => x !== a && !x.closest('.finBar') && !/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) && !x.isContentEditable)
                 || fin.querySelector('.finBar .finX:not(.finImp)')) : null;
      a.blur(); if (fuori) vai(fuori);
      return;
    }
    const d = finestraModale();
    if (d) {
      if (d.tagName !== 'DIALOG') return;
      const ev = new Event('cancel', { cancelable: true });
      if (d.dispatchEvent(ev)) d.close();
      return;
    }
    const inFinestra = !!(a && a.closest && a.closest('.finW'));
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
    (a && a !== document.body ? a : document.body).dispatchEvent(esc);
    if (esc.defaultPrevented || inFinestra) {                                     // Esc ha chiuso un menu, il righello o la finestra
      setTimeout(() => {
        const ora = document.activeElement;
        if ((!ora || ora === document.body) && ritorno && visibile(ritorno)) vai(ritorno);
      }, 60);
      return;
    }
    // il menu scelto con LB / RB: si comprime e la scelta torna a quello di prima
    if (zona) { esciZona(); return; }
    toccato = 'mappa';
    if (mappaPronta() && selection.length) setSelection([]);
  }

  // ---------- Croce: il pulsante più vicino in quella direzione ----------
  const SCEGLIBILI = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
  function visibile(el) {
    if (!el || !el.isConnected || el.disabled || el.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    const fuori = r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth;
    // nel menu scelto contano anche le caselle più in basso dello schermo, se stanno in un elenco che scorre
    if (r.width < 2 || r.height < 2 || (fuori && !(zona && scorribile(el)))) return false;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || +st.opacity === 0 || st.pointerEvents === 'none') return false;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    if (tagliato(el, r)) return false;
    if (fuori) return true;
    // sotto un'altra finestra? si prova il centro
    const c = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    return !c || el.contains(c) || c.contains(el) || (c.closest && c.closest('label') && c.closest('label').contains(el)) || el.closest('label') === (c.closest && c.closest('label'));
  }
  /** Tagliato da un contenitore che nasconde quello che esce (sezioni chiuse, barre strette)? Dove il contenitore
   *  scorre, uscire in verticale non conta: scorrendo si vede. */
  function tagliato(el, r) {
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const st = getComputedStyle(p);
      const ox = st.overflowX !== 'visible', oy = /(hidden|clip)/.test(st.overflowY);
      if (!ox && !oy) continue;
      const q = p.getBoundingClientRect();
      if (ox && (r.right < q.left + 1 || r.left > q.right - 1)) return true;
      if (oy && (r.bottom < q.top + 1 || r.top > q.bottom - 1)) return true;
    }
    return false;
  }
  function focusabili(dentro) { return [...dentro.querySelectorAll(SCEGLIBILI)].filter(visibile); }
  /** Dove cercare: la finestra di dialogo aperta, poi la finestra o il pannello in cui si è, altrimenti tutta la pagina. */
  function ambito() {
    const d = finestraModale();
    if (d) return d;
    const a = document.activeElement;
    const dove = a && a !== document.body && a.closest && a.closest('.finW, #side, .ctxMenu, #ctx, .menu');
    if (dove && focusabili(dove).length > 1) return dove;
    return document.body;
  }
  /** Navigazione per righe (pannello destro e menu in basso): su e giù vanno alla riga più vicina, sinistra e destra restano nella riga. */
  function croceRighe(da, elenco, dx, dy) {
    const mid = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; };
    const c0 = mid(da);
    const stessa = c => Math.abs(c.y - c0.y) <= Math.min(c.h, c0.h) * 0.5 + 1;
    const altri = elenco.filter(e => e !== da).map(e => ({ e, c: mid(e) }));
    if (dx) {
      const riga = altri.filter(o => stessa(o.c) && Math.sign(o.c.x - c0.x) === dx).sort((p, q) => Math.abs(p.c.x - c0.x) - Math.abs(q.c.x - c0.x));
      return riga[0] ? riga[0].e : null;
    }
    const verso = altri.filter(o => !stessa(o.c) && Math.sign(o.c.y - c0.y) === dy);
    if (!verso.length) return null;
    const dmin = Math.min(...verso.map(o => Math.abs(o.c.y - c0.y)));
    const riga = verso.filter(o => Math.abs(Math.abs(o.c.y - c0.y) - dmin) <= Math.min(o.c.h, c0.h) * 0.5 + 1).sort((p, q) => Math.abs(p.c.x - c0.x) - Math.abs(q.c.x - c0.x));
    return riga[0].e;
  }
  /** Nel pannello a destra sinistra e destra cambiano scheda (una alla volta, subito); nel pannello e nel menu in basso la croce segue le righe. */
  function croceZonaRighe(a, tutti, dx, dy) {
    const schede = [...document.querySelectorAll('#side .tab')].filter(visibile);
    const nelPannello = zona === 'pannello';
    const lista = nelPannello ? tutti.filter(e => !e.classList.contains('tab') && e.id !== 'sideToggle') : tutti;
    if (nelPannello && a && a.classList.contains('tab')) {
      if (dx) { const n = schede[schede.indexOf(a) + dx]; if (n) { n.click(); vai(n); } else vibra(0.15, 20); return; }
      if (dy > 0) { const r = croceRighe(a, lista, 0, 1); if (r) vai(r); }
      return;                                                                     // su: niente, non si esce dal pannello
    }
    if (!a || !tutti.includes(a)) { fuocoZona(zona); return; }
    const r = croceRighe(a, lista, dx, dy);
    if (r) vai(r);
    else if (nelPannello && dy < 0) { const t = document.querySelector('#side .tab.active'); if (t) vai(t); }
  }
  function croce(dx, dy) {
    const a = document.activeElement;
    // un cursore (input range) va su e giù con destra e sinistra
    if (a && a.tagName === 'INPUT' && a.type === 'range' && dx && visibile(a)) {
      dx > 0 ? a.stepUp() : a.stepDown();
      a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const inZona = zona && !finestraModale() && !(a && a.closest && a.closest('#ctx'));
    let qui = inZona ? document.body : ambito(), tutti = inZona ? elementiZona() : focusabili(qui);
    if (!tutti.length && !inZona && qui !== document.body) { qui = document.body; tutti = focusabili(qui); }
    if (!tutti.length) return;
    if (inZona && (zona === 'pannello' || zona === 'scena') && (dx || dy)) { croceZonaRighe(a, tutti, dx, dy); return; }
    const da = a && a !== document.body && tutti.includes(a) ? a : null;
    // niente di scelto: nella finestra aperta il primo pulsante; sulla mappa si parte dal centro dello schermo
    // (croce a sinistra: gli strumenti; in basso: scene e livelli; a destra: il pannello)
    if (!da) {
      const dentro = qui !== document.body ? tutti[0] : inZona ? tutti[0] : null;
      if (dentro || (!dx && !dy)) { vai(dentro || tutti.find(x => x.closest('.finW, dialog')) || tutti.find(x => x.closest('#toolDrawer')) || tutti[0]); return; }
    }
    const r0 = da ? da.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2, width: 0, height: 0 };
    const c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 };
    // prima tra quelli sulla stessa riga (o colonna): dall'ultimo di una riga la croce non salta alla ✕ in alto
    const scelta = soloAllineati => {
    let meglio = null, punti = Infinity;
    for (const el of tutti) {
      if (el === da) continue;
      const r = el.getBoundingClientRect(), c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      // davanti nella direzione giusta (bordo contro bordo, così le righe lunghe contano)
      const avanti = dx > 0 ? r.left - r0.right + r0.width / 2 : dx < 0 ? r0.left - r.right + r0.width / 2 : dy > 0 ? r.top - r0.bottom + r0.height / 2 : r0.top - r.bottom + r0.height / 2;
      if (avanti < 0 && !(dx ? Math.sign(c.x - c0.x) === dx && Math.abs(c.x - c0.x) > 4 : Math.sign(c.y - c0.y) === dy && Math.abs(c.y - c0.y) > 4)) continue;
      const lato = dx ? Math.max(0, Math.max(r.top, r0.top) - Math.min(r.bottom, r0.bottom)) : Math.max(0, Math.max(r.left, r0.left) - Math.min(r.right, r0.right));
      if (soloAllineati && lato > 0) continue;
      const p = Math.max(0, avanti) + lato * 3 + (dx ? Math.abs(c.y - c0.y) : Math.abs(c.x - c0.x)) * 0.3;
      if (p < punti) { punti = p; meglio = el; }
    }
    return meglio;
    };
    let meglio = scelta(true) || (dy ? scelta(false) : null);
    // a destra e a sinistra, se sulla riga non c'è niente, si esce dalla finestra (o dal pannello) verso quello
    // che c'è accanto: un'altra finestra, la barra degli strumenti, il pannello. Su e giù restano dentro, e da una
    // finestra di dialogo non si esce (si chiude con B).
    if (!meglio && dx && !finestraModale() && !inZona) {
      const casa = (da && da.closest('.finW, .win, #side, .ctxMenu, #ctx, .menu')) || (qui !== document.body ? qui : null);
      tutti = focusabili(document.body).filter(x => !casa || !casa.contains(x));
      meglio = scelta(true) || scelta(false);
    }
    if (meglio) vai(meglio);
  }
  function vai(el) {
    el.focus({ preventScroll: false });
    if (document.activeElement !== el && el.closest('label')) el.closest('label').focus();
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {}
  }

  // ---------- Menu a tendina col controller ----------
  // Il menu a tendina del browser non si apre da programma: al suo posto una lista grande, nello stile del tavolo,
  // che si scorre con la croce. Si usa anche col mouse.
  let tendina = null;                 // { sel, el, i }
  function apriTendina(sel) {
    chiudiTendina();
    const opz = [...sel.options];
    if (!opz.length) return;
    const el = document.createElement('div');
    el.id = 'padTendina'; el.className = 'glass'; el.setAttribute('popover', 'manual'); el.setAttribute('role', 'listbox');
    const casa = sel.closest('dialog[open]') || document.body;
    for (const [i, o] of opz.entries()) {
      const b = document.createElement('button');
      b.type = 'button'; b.tabIndex = -1; b.textContent = o.textContent; b.disabled = o.disabled; b.dataset.i = i;
      b.setAttribute('data-noi18n', '');
      if (o.selected) b.classList.add('scelta');
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('click', () => { if (!tendina) return; tendina.i = i; chiudiTendina(true); });
      el.append(b);
    }
    casa.append(el);
    try { el.showPopover(); } catch {}
    // sotto (o sopra) il menu, largo almeno quanto lui
    const r = sel.getBoundingClientRect();
    el.style.minWidth = Math.max(180, r.width) + 'px';
    const h = el.offsetHeight, sotto = innerHeight - r.bottom - 8;
    el.style.left = Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8)) + 'px';
    el.style.top = (h <= sotto || sotto > r.top ? Math.min(r.bottom + 4, innerHeight - h - 8) : Math.max(8, r.top - h - 4)) + 'px';
    tendina = { sel, el, i: Math.max(0, sel.selectedIndex) };
    segnaTendina();
    vibra(0.2, 25);
  }
  function segnaTendina() {
    const bs = tendina.el.children;
    for (const b of bs) b.classList.toggle('su', +b.dataset.i === tendina.i);
    const b = bs[tendina.i];
    if (b) try { b.scrollIntoView({ block: 'nearest' }); } catch {}
  }
  function muoviTendina(d) {
    const o = tendina.sel.options, n = o.length;
    let i = tendina.i;
    for (let k = 0; k < Math.abs(d); k++) {
      let j = i + Math.sign(d);
      while (j >= 0 && j < n && o[j].disabled) j += Math.sign(d);
      if (j < 0 || j >= n) break;
      i = j;
    }
    tendina.i = i; segnaTendina();
  }
  function chiudiTendina(scegli) {
    if (!tendina) return;
    const { sel, el, i } = tendina;
    tendina = null;
    try { el.hidePopover(); } catch {}
    el.remove();
    if (scegli && sel.selectedIndex !== i && !sel.options[i].disabled) {
      sel.selectedIndex = i;
      sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (sel.isConnected && document.activeElement !== sel) sel.focus({ preventScroll: true });
  }
  addEventListener('pointerdown', e => { if (tendina && e.isTrusted && !tendina.el.contains(e.target)) chiudiTendina(false); }, true);

  // ---------- Barra degli aiuti: cosa fanno i tasti adesso ----------
  // Come nei giochi: in basso, solo mentre si usa il controller, i tasti utili in quel momento con i nomi stampati
  // sul controller (Xbox, PlayStation, Nintendo). Con la tastiera sullo schermo aperta gli aiuti sono i suoi.
  let aiutiEl = null, aiutiOra = 0, aiutiPrima = '';
  function aiutiDiAdesso() {
    const ts = tastiera();
    if (ts && ts.aperta()) return [[[0], 'Scrivi'], [[1], 'Chiudi'], [[2], 'Cancella'], [[3], 'Spazio'], [[4, 5], 'Sposta'], [[6], 'Maiuscole'], [[7], 'Simboli'], [[9], 'Invio']];
    if (window.LibreAzioni && window.LibreAzioni.askAperto()) return [['croce', 'Scorri'], [[0], 'Scegli'], [[1], 'Annulla']];
    if (tendina) return [['croce', 'Scorri'], [[0], 'Scegli'], [[1], 'Annulla']];
    const K = tastiScelti();
    if (cursore) return [['ls', 'Freccia'], [[K.conferma], 'Clic'], [[K.destro], 'Tasto destro'], [[K.indietro], 'Indietro'], ['rs', 'Scorri'], [[6, 7], 'Zoom'], [[K.cursore], 'Croce']];
    const a = document.activeElement, nulla = !a || a === document.body;
    const conSegnalino = mappaPronta() && selected && selected.isConnected;
    const out = [];
    if (afferrato) return [['ls', 'Muovi'], ['croce', 'Muovi'], [[K.indietro], 'Lascia']];
    if (toccato === 'mappa' && !finestraModale()) {
      out.push(['ls', 'Scegli segnalino'], [[K.conferma], conSegnalino ? 'Afferra' : 'Scegli'], [[K.indietro], 'Toglie la scelta'], [[K.destro], 'Menu del segnalino'], ['rs', 'Sposta mappa'], [[6, 7], 'Zoom'], [[K.prec, K.succ], 'Menu'], [[K.cursore], 'Cursore'], [[10, 11], 'Azioni rapide']);
      return out;
    }
    if (nulla && conSegnalino) out.push([[K.conferma], 'Azioni']);
    else if (a && a.tagName === 'SELECT') out.push([[K.conferma], 'Apri']);
    else if (a && ts && ts.scrivibile(a)) out.push([[K.conferma], 'Scrivi']);
    else out.push([[K.conferma], 'Premi']);
    out.push([[K.indietro], 'Indietro']);
    out.push(['croce', 'Muovi'], ['rs', 'Sposta mappa'], [[K.prec, K.succ], 'Menu'], [[K.destro], 'Tasto destro'], [[K.cursore], 'Cursore']);
    return out;
  }
  function aggiornaAiuti() {
    const vedi = document.body.classList.contains('pad') && !!raf && leggi('libre-controller-aiuti', '1') !== '0';
    if (!vedi) { if (aiutiEl) aiutiEl.hidden = true; aiutiPrima = ''; return; }
    const ts = tastiera(), fam = famiglia();
    const voci = aiutiDiAdesso(), chiave = fam + JSON.stringify(voci) + (ts && ts.aperta() ? 'T' : '');
    if (!aiutiEl) {
      aiutiEl = document.createElement('div');
      aiutiEl.id = 'padAiuti'; aiutiEl.className = 'glass'; aiutiEl.setAttribute('aria-hidden', 'true');
      document.body.append(aiutiEl);
    }
    aiutiEl.hidden = false;
    const tsEl = ts && ts.aperta() && document.getElementById('tastieraSchermo');
    aiutiEl.style.bottom = tsEl ? (innerHeight - tsEl.getBoundingClientRect().top + 8) + 'px' : '';
    if (chiave === aiutiPrima) return;
    aiutiPrima = chiave;
    const N = NOMI[fam];
    const tasto = k => {
      const t = document.createElement('span');
      t.className = 'padT ' + (typeof k === 'number' ? 'b' + k + ' ' + fam : 'stick');
      IC.rich(t, N[k]);
      return t;
    };
    aiutiEl.replaceChildren(...voci.map(([ks, testo]) => {
      const v = document.createElement('span'); v.className = 'padV';
      for (const k of (Array.isArray(ks) ? ks : [ks])) v.append(tasto(k));
      const l = document.createElement('span'); l.textContent = tr(testo); v.append(l);
      return v;
    }));
  }

  // ---------- Modalità cursore (L3) ----------
  // Una freccia mossa dalla levetta, che fa quello che farebbe il mouse: passa sopra (e illumina quello che ha sotto),
  // fa clic, trascina, tasto destro. Gli eventi sono finti (il browser non li segna come veri), ma i gestori del
  // tavolo non fanno differenza; il fuoco e i menu a tendina li sistema questo file come farebbe il browser.
  let cursore = null;                 // { el, x, y, sotto, sopra, giu, clic, alzato }
  const FRECCIA = '<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><path d="M3 2 L3 24 L9 18.5 L13.2 27.5 L17.4 25.6 L13.3 16.8 L21 16.8 Z" fill="#fff" stroke="#111" stroke-width="2" stroke-linejoin="round"/></svg>';
  function accendiCursore() {
    if (cursore) return;
    const el = document.createElement('div');
    el.id = 'padCursore'; el.innerHTML = FRECCIA; el.setAttribute('aria-hidden', 'true');
    el.setAttribute('popover', 'manual');           // sopra le finestre del tavolo, che sono popover anche loro
    document.body.append(el);
    // parte dal pulsante scelto con la croce, o dal centro
    const a = document.activeElement, r = a && a !== document.body ? a.getBoundingClientRect() : null;
    cursore = { el, x: r ? r.left + r.width / 2 : innerWidth / 2, y: r ? r.top + r.height / 2 : innerHeight / 2, sotto: null, sopra: null, giu: null, clic: null, alzato: 0 };
    alza();
    vaiCursore(cursore.x, cursore.y);
    usa();
    if (typeof setStatus === 'function') setStatus(tr('⟦videoGame⟧ Modalità cursore: levetta sinistra muove la freccia, {a} clic, {x} tasto destro. Premi {y} per tornare alla croce.', { a: nomeTasto(T('conferma')), x: nomeTasto(T('destro')), y: nomeTasto(T('cursore')) }));
  }
  function spegniCursore(avvisa) {
    if (!cursore) return;
    if (cursore.giu) cursoreSu();
    segnaSopra(null);
    try { cursore.el.hidePopover(); } catch {}
    cursore.el.remove();
    cursore = null;
    if (avvisa && typeof setStatus === 'function') setStatus(tr('⟦videoGame⟧ Modalità croce: la croce si muove tra i pulsanti, {a} preme. Premi {y} per il cursore.', { a: nomeTasto(T('conferma')), y: nomeTasto(T('cursore')) }));
  }
  // un'altra finestra aperta dopo starebbe sopra la freccia: ogni tanto la si rimette in cima
  function alza() {
    if (!cursore) return;
    cursore.alzato = performance.now();
    try { if (cursore.el.matches(':popover-open')) cursore.el.hidePopover(); cursore.el.showPopover(); } catch {}
  }

  function giroCursore(dt, b, val, assi) {
    if (performance.now() - cursore.alzato > 400) alza();
    // A giù e su: clic e trascinamenti
    const K = tastiScelti();
    colpo('A', b(K.conferma), cursoreGiu);
    if (!b(K.conferma) && cursore.giu) cursoreSu();
    colpo('X', b(K.destro), cursoreDestro);
    colpo('B', b(K.indietro), premiB);
    colpo('Y', b(K.cursore), () => { vibra(0.35, 50); spegniCursore(true); });
    colpo('LB', b(K.prec), () => cambiaZona(-1));
    colpo('RB', b(K.succ), () => cambiaZona(1));
    colpo('MENU', b(K.impostazioni), () => apriLinguetta('settings'));
    colpo('VIS', b(K.chat), () => apriLinguetta('chat'));
    // levetta sinistra: veloce se spinta tutta, precisa se appena toccata; croce: piano, per i pulsanti piccoli
    const [lx, ly] = levetta(assi(0), assi(1)), m = Math.hypot(lx, ly);
    let vx = lx * m * 1500, vy = ly * m * 1500;
    const cx = (b(DX) ? 1 : 0) - (b(SX) ? 1 : 0), cy = (b(GIU) ? 1 : 0) - (b(SU) ? 1 : 0);
    vx += cx * 220; vy += cy * 220;
    if (vx || vy) { usa(); vaiCursore(cursore.x + vx * velocita() * dt, cursore.y + vy * velocita() * dt); }
    // levetta destra: scorre la lista o la finestra sotto la freccia; sulla mappa sposta la vista
    const [rx, ry] = levetta(assi(2), assi(3));
    if (rx || ry) {
      const sc = scorribile(cursore.sotto);
      if (sc) { sc.scrollLeft += rx * 900 * dt; sc.scrollTop += ry * 900 * dt; }
      else sposta(-rx * 900 * velocita() * dt, -ry * 900 * velocita() * dt);
    }
    const zoom = grillo(val(RT)) - grillo(val(LT));
    if (Math.abs(zoom) > 0.001 && sullaMappa(cursore.sotto)) ingrandisci(Math.exp(zoom * 1.6 * velocita() * dt), cursore.x, cursore.y);
  }
  const sullaMappa = el => !!el && (el === document.body || !!el.closest('#viewport'));
  function scorribile(el) {
    for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const st = getComputedStyle(e);
      if ((e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(st.overflowY)) || (e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(st.overflowX))) return e;
    }
    return null;
  }

  // Eventi finti del mouse. Il tavolo a volte chiede di «catturare» il puntatore: con un puntatore finto il browser
  // può rifiutarsi (eccezione), e il trascinamento si fermerebbe. Mentre li si manda, quel rifiuto si ignora.
  let finto = false;
  for (const nome of ['setPointerCapture', 'releasePointerCapture']) {
    const orig = Element.prototype[nome];
    if (typeof orig !== 'function') continue;
    Element.prototype[nome] = function (id) { try { return orig.call(this, id); } catch (e) { if (!finto) throw e; } };
  }
  function manda(tipo, el, x, y, tasto = 0, tenuti = 0, extra = {}) {
    if (!el) return true;
    const init = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: tasto, buttons: tenuti, detail: extra.detail || 0, relatedTarget: extra.relatedTarget || null };
    let ev;
    if (tipo.startsWith('pointer')) ev = new PointerEvent(tipo, { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true, width: 1, height: 1, pressure: tenuti ? 0.5 : 0 });
    else ev = new MouseEvent(tipo, init);
    if (/(enter|leave)$/.test(tipo)) ev = tipo.startsWith('pointer') ? new PointerEvent(tipo, { ...init, bubbles: false, pointerId: 1, pointerType: 'mouse', isPrimary: true }) : new MouseEvent(tipo, { ...init, bubbles: false });
    finto = true;
    try { return el.dispatchEvent(ev); } finally { finto = false; }
  }
  const sottoA = (x, y) => document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, x)), Math.min(innerHeight - 1, Math.max(0, y)));

  function vaiCursore(x, y) {
    const c = cursore;
    c.x = Math.min(innerWidth - 2, Math.max(0, x)); c.y = Math.min(innerHeight - 2, Math.max(0, y));
    c.el.style.transform = `translate(${c.x}px, ${c.y}px)`;
    const t = sottoA(c.x, c.y);
    const tenuti = c.giu ? 1 : 0;
    if (t !== c.sotto) {
      if (c.sotto && c.sotto.isConnected) { manda('pointerout', c.sotto, c.x, c.y, 0, tenuti, { relatedTarget: t }); manda('mouseout', c.sotto, c.x, c.y, 0, tenuti, { relatedTarget: t }); }
      if (t) { manda('pointerover', t, c.x, c.y, 0, tenuti, { relatedTarget: c.sotto }); manda('mouseover', t, c.x, c.y, 0, tenuti, { relatedTarget: c.sotto }); }
      c.sotto = t;
    }
    if (t) { manda('pointermove', t, c.x, c.y, -1, tenuti); manda('mousemove', t, c.x, c.y, 0, tenuti); }
    if (!c.giu) segnaSopra(t && (t.closest('#tastieraSchermo .tsTasto') || t.closest(SCEGLIBILI) || t.closest('.photo')));
  }
  /** Illumina il pulsante (o il segnalino) sotto la freccia, come fa il mouse col passaggio sopra. */
  function segnaSopra(el) {
    if (cursore && cursore.sopra === el) return;
    if (cursore && cursore.sopra) cursore.sopra.classList.remove('padSopra');
    if (el && (el === document.body || el.id === 'world')) el = null;
    if (el) el.classList.add('padSopra');
    if (cursore) cursore.sopra = el;
  }

  function cursoreGiu() {
    const c = cursore, t = sottoA(c.x, c.y);
    if (!t) return;
    c.el.classList.add('giu');
    c.giu = { t, x: c.x, y: c.y };
    const ok = manda('pointerdown', t, c.x, c.y, 0, 1) && manda('mousedown', t, c.x, c.y, 0, 1, { detail: 1 });
    // come il browser: il clic sposta il fuoco su quello che si può scegliere (o lo toglie dal campo di testo)
    if (ok && !t.closest('#tastieraSchermo')) {
      const f = t.closest(SCEGLIBILI);
      if (f && !f.disabled) { if (document.activeElement !== f) f.focus({ preventScroll: true }); }
      else if (scrivendo()) document.activeElement.blur();
    }
  }
  function cursoreSu() {
    const c = cursore, g = c.giu;
    c.giu = null; c.el.classList.remove('giu');
    const t = sottoA(c.x, c.y) || g.t;
    manda('pointerup', t, c.x, c.y, 0, 0); manda('mouseup', t, c.x, c.y, 0, 0, { detail: 1 });
    // il clic va al primo elemento che contiene sia dove si è premuto sia dove si è lasciato
    let su = g.t;
    while (su && !su.contains(t)) su = su.parentElement;
    if (!su || !su.isConnected) return;
    const ora = performance.now(), doppio = c.clic && ora - c.clic.t < 450 && Math.hypot(c.x - c.clic.x, c.y - c.clic.y) < 12;
    if (su.tagName === 'SELECT' || su.closest('select')) { apriTendina(su.closest('select')); c.clic = null; return; }
    manda('click', su, c.x, c.y, 0, 0, { detail: doppio ? 2 : 1 });
    if (doppio) { manda('dblclick', su, c.x, c.y, 0, 0, { detail: 2 }); c.clic = null; }
    else c.clic = { t: ora, x: c.x, y: c.y };
    const a = document.activeElement;
    if (a && a !== document.body && (a === su || a.contains(su) || su.contains(a))) tastieraAuto(a);
    vaiCursore(c.x, c.y);
  }
  function cursoreDestro() {
    const c = cursore, t = sottoA(c.x, c.y);
    if (t) tastoDestro(t, c.x, c.y);
  }
  /** Un clic col tasto destro finto: il tavolo apre il menu del segnalino quando il tasto si alza senza trascinare. */
  function tastoDestro(t, x, y) {
    manda('pointerdown', t, x, y, 2, 2); manda('mousedown', t, x, y, 2, 2, { detail: 1 });
    manda('pointerup', t, x, y, 2, 0); manda('mouseup', t, x, y, 2, 0, { detail: 1 });
    manda('contextmenu', t, x, y, 2, 0, { detail: 1 });
  }

  // ---------- Cambiare i tasti ----------
  // «Cambia» accanto a un'azione: si preme il tasto del controller che la deve fare. Se era già di un'altra azione,
  // i due tasti si scambiano. Esc (o «Cambia» di nuovo) annulla.
  let imparando = null;               // { nome, pronto, fine }
  function impara(usati, tasto) {
    const giu = TASTI_PROVATI.filter(i => usati.some(g => tasto(g, i).giu));
    const tutti = usati.some(g => g.buttons.some((_, i) => tasto(g, i).giu));
    if (!imparando.pronto) { if (!tutti) imparando.pronto = true; return; }   // prima si lasciano tutti i tasti
    if (!tutti) return;
    if (!giu.length) { imparando.fine(tr('Quel tasto ha già un compito fisso (grilletti, croce, levette). Scegline un altro.')); return; }
    const nuovo = giu[0], K = tastiScelti(), n = imparando.nome;
    const altro = Object.keys(K).find(k => K[k] === nuovo);
    if (altro && altro !== n) K[altro] = K[n];
    K[n] = nuovo;
    salvaTasti(K);
    vibra(0.3, 40);
    imparando.fine();
  }
  const TASTI_PROVATI = TASTI_LIBERI;

  // ---------- Impostazioni › Controller ----------
  function impostazioni() {
    const elenco = document.getElementById('controllerTasti');
    if (elenco) {
      const avviso = document.createElement('p'); avviso.className = 'note'; avviso.hidden = true;
      const righe = new Map();
      const disegna = () => {
        const K = tastiScelti();
        for (const [n, , d] of AZIONI) {
          const r = righe.get(n);
          r.nome.replaceChildren(); IC.rich(r.nome, nomeTasto(K[n]));
          r.btn.textContent = imparando && imparando.nome === n ? tr('Premi un tasto…') : tr('Cambia');
          r.btn.classList.toggle('on', !!imparando && imparando.nome === n);
        }
        aggiornaAiuti();
      };
      const fine = msg => { imparando = null; avviso.hidden = !msg; avviso.textContent = msg || ''; disegna(); };
      for (const [n, testo] of AZIONI) {
        const riga = document.createElement('div'); riga.className = 'row padRiga';
        const l = document.createElement('span'); l.textContent = tr(testo);
        const nome = document.createElement('b'); nome.className = 'padTastoNome'; nome.setAttribute('data-noi18n', '');
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn small';
        btn.addEventListener('click', () => {
          if (imparando && imparando.nome === n) { fine(); return; }
          if (!collegati().length) { fine(tr('Collega un controller (e premi un suo tasto) per cambiare i tasti.')); return; }
          imparando = { nome: n, pronto: false, fine };
          avviso.hidden = false; avviso.textContent = tr('Premi sul controller il tasto che vuoi usare. Esc annulla.');
          disegna(); avvia();
        });
        riga.append(l, nome, btn);
        elenco.append(riga);
        righe.set(n, { nome, btn });
      }
      const rip = document.createElement('button'); rip.type = 'button'; rip.className = 'btn small'; rip.textContent = tr('Ripristina i tasti');
      rip.addEventListener('click', () => { togli(CHIAVE_TASTI); fine(); });
      elenco.append(avviso, rip);
      addEventListener('keydown', e => { if (e.key === 'Escape' && imparando) { e.stopPropagation(); fine(); } }, true);
      addEventListener('gamepadconnected', disegna); addEventListener('gamepaddisconnected', disegna);
      disegna();
    }
    const gr = document.getElementById('controllerGrillRng'), grv = document.getElementById('controllerGrillVal');
    if (gr) {
      gr.value = Math.round(zonaGrilletti() * 100);
      const m = () => { if (grv) grv.textContent = gr.value + '%'; };
      gr.addEventListener('input', () => { scrivi(CHIAVE_GRILL, String(gr.value / 100)); m(); });
      m();
    }
    const ck = document.getElementById('controllerCk'), seg = document.getElementById('controllerVelSeg');
    if (ck) {
      ck.checked = acceso();
      ck.addEventListener('input', () => {
        try { localStorage.setItem(CHIAVE, ck.checked ? '1' : '0'); } catch {}
        chiediTasti();
        if (ck.checked) { if (collegati().length) avvia(); } else ferma();
      });
    }
    for (const [id, k] of [['controllerVibraCk', CHIAVE_VIBRA], ['controllerAiutiCk', 'libre-controller-aiuti']]) {
      const c = document.getElementById(id);
      if (!c) continue;
      c.checked = leggi(k, '1') !== '0';
      c.addEventListener('change', () => { try { localStorage.setItem(k, c.checked ? '1' : '0'); } catch {} aggiornaAiuti(); if (c.checked && k === CHIAVE_VIBRA) vibra(0.4, 120); });
    }
    if (seg && typeof segmented === 'function') segmented(seg, () => leggi(CHIAVE_VEL, 'normale'), v => { try { localStorage.setItem(CHIAVE_VEL, v); } catch {} })();
    const stato = document.getElementById('controllerStato');
    const scrivi = () => {
      if (!stato) return;
      const nomi = collegati().map(p => p.id.replace(/\s*\(.*$/, '').trim() || 'controller');
      stato.textContent = !nomi.length ? tr('Nessun controller collegato. Premi un tasto del controller se è già acceso.')
        : nomi.length === 1 ? tr('Collegato: {nome}', { nome: nomi[0] }) : tr('Collegati: {nomi}', { nomi: nomi.join(', ') });
    };
    scrivi();
    addEventListener('gamepadconnected', scrivi); addEventListener('gamepaddisconnected', scrivi);
  }
  impostazioni();
  if (collegati().length) avvia();                          // già collegato prima che la pagina finisse di caricare

  window.LibreController = { attivo: () => !!raf, avvia, ferma, cursore: () => !!cursore, accendiCursore, spegniCursore, nomeTasto, vibra, catturaCombo, annullaCattura };
})();
