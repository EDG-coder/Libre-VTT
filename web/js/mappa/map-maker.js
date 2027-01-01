// ---------- Map maker ----------
// Un editor di mappe a schermo intero: terreno a caselle, muri, porte, luci e oggetti. Il progetto resta
// modificabile (si salva come file .libre-mappa e in automatico in questo browser); si esporta come immagine PNG,
// come mappa .dd2vtt (con muri, porte e luci, la stessa che si importa da Dungeondraft) o si apre subito come scena.
// Gli oggetti sono disegnati dal codice; altri se ne aggiungono con risorse/mappe/catalogo.json (immagini PNG/WebP).
// Coordinate del progetto: in caselle (muri, porte, luci, oggetti); il terreno è una griglia w×h di numeri.
(function () {
  const T = window.tr || (s => s);
  let CHIAVE = 'libre-map-maker';
  const TERRENI = [
    { id: 1, nome: 'Erba', col: '#6f9a4a' }, { id: 2, nome: 'Terra', col: '#9a7650' },
    { id: 3, nome: 'Pietra', col: '#8d8d92' }, { id: 4, nome: 'Legno', col: '#a9794a' },
    { id: 5, nome: 'Sabbia', col: '#d8c590' }, { id: 6, nome: 'Acqua', col: '#4f86b8' },
    { id: 7, nome: 'Neve', col: '#e6edf2' }, { id: 8, nome: 'Palude', col: '#59693f' },
    { id: 9, nome: 'Lava', col: '#c8431f' }, { id: 10, nome: 'Pergamena', col: '#e1cfa0' }, { id: 11, nome: 'Campo', col: '#b8a24f' }, { id: 12, nome: 'Terra ocra', col: '#bd8d4a' }, { id: 13, nome: 'Erba dipinta', col: '#7c9f46' }, { id: 14, nome: 'Ocra dipinta', col: '#c69550' }
  ];
  let colTerreno = id => (TERRENI.find(t => t.id === id) || {}).col;
  // texture di terreno dal catalogo (risorse/mappe/catalogo.json, «terreni»): nel progetto un numero da 100 in su, e P.tex dice quale texture
  const terreniCat = [];
  let texDi = id => { const k = D.tex && D.tex[id]; return k ? terreniCat.find(t => t.id === k) : null; };
  function idTer(v, p = P) {                              // il valore del pennello (numero, o «t:<id>» per una texture) → il numero nel progetto
    if (typeof v === 'number') return v;
    const k = v.slice(2); p.tex = p.tex || {};
    for (const [n, x] of Object.entries(p.tex)) if (x === k) return +n;
    let n = 100; while (p.tex[n]) n++; p.tex[n] = k; return n;
  }
  const STRUMENTI = [
    ['seleziona', 'Seleziona', 'Clicca per scegliere (Cmd, Ctrl o Maiusc + clic per più elementi) o trascina da un punto vuoto attorno a più oggetti; Canc toglie'], ['area', 'Area', 'Trascina per scegliere un\'area, poi col tasto destro la riempi di oggetti a caso'],
    ['pennello', 'Pennello', 'Dipingi il terreno trascinando'], ['rettangolo', 'Rettangolo', 'Riempi un rettangolo di terreno'], ['sagoma', 'Sagoma', 'Disegna un contorno a mano libera: dentro si riempie col terreno scelto (con Maiusc si cancella)'], ['gomma', 'Gomma', 'Cancella il terreno'],
    ['tracciato', 'Tracciato', 'Trascina per tracciare un fiume o una strada con la riva netta e il bordo d\'erba'],
    ['dungeon', 'Dungeon', 'Pavimenti su pergamena: stanze, poligoni, grotte e cunicoli. Il contorno e il tratteggio vengono da soli'],
    ['ombra', 'Ombra', 'Disegna a mano una zona in ombra (sotto un bosco, in una gola)'],
    ['dislivello', 'Scogliera', 'Trascina per tracciare una scogliera; se torni al punto di partenza chiudi una zona rialzata'],
    ['stanza', 'Stanza', 'Trascina: crea una stanza con i muri attorno'], ['muro', 'Muro', 'Trascina per disegnare un muro, e poi il successivo. Esc per smettere'], ['porta', 'Porta', 'Clicca su un muro o trascina per una porta. Esc per smettere'],
    ['passaggio', 'Passaggio', 'Trascina il primo capo, poi il secondo, anche su un altro piano: chi ne attraversa uno esce dall\'altro. Esc annulla'],
    ['casa', 'Casa su misura', 'Clicca gli angoli della pianta e richiudi sul primo (o trascina per un rettangolo): il tetto viene da solo. Invio chiude, Canc toglie l\'ultimo angolo'],
    ['luce', 'Luce', 'Clicca per mettere una luce, e poi le altre. Esc per smettere'], ['oggetto', 'Oggetto', 'Clicca per mettere l\'oggetto scelto, anche più volte. Esc per smettere'],
    ['ambiente', 'Ambiente', 'Dipingi un bosco, un prato o delle rovine: alberi, sassi e piante si mescolano da soli'],
    ['mappa', 'Misure', 'Trascina i bordi della mappa per ingrandirla o ridurla, una casella alla volta']
  ];
  const AIUTO_TOCCO = {                                    // senza tastiera e tasto destro i suggerimenti sono altri
    seleziona: 'Tocca per scegliere e trascina per spostare; trascinando dal vuoto sposti la mappa', sagoma: 'Disegna un contorno col dito: dentro si riempie col terreno scelto',
    muro: 'Trascina per disegnare un muro', porta: 'Tocca un muro, o trascina, per mettere una porta', passaggio: 'Tocca o trascina il primo capo, poi il secondo, anche su un altro piano', luce: 'Tocca per mettere una luce', oggetto: 'Tocca per mettere l\'oggetto scelto',
    casa: 'Tocca gli angoli della pianta e richiudi sul primo, o trascina per un rettangolo', ambiente: 'Dipingi col dito: alberi, sassi e piante si mescolano da soli'
  };
  const GRUPPI_STRUM = { seleziona: 'Scegli', pennello: 'Terreno', stanza: 'Muri', luce: 'Metti', mappa: 'Mappa' };   // il titolo sopra il primo strumento di ogni gruppo
  // ---- oggetti disegnati dal codice: ogni disegno sta in un quadrato di 1×1 caselle centrato su (0,0) ----
  let cerchio = (c, x, y, r, f, s) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = 0.04; c.stroke(); } };
  let rett = (c, x, y, w, h, f, s) => { c.fillStyle = f; c.fillRect(x, y, w, h); if (s) { c.strokeStyle = s; c.lineWidth = 0.04; c.strokeRect(x, y, w, h); } };
  const OGG = {
    albero: { nome: 'Albero', w: 2.2, d(c) { cerchio(c, 0, 0.05, 0.5, '#2f5a2a', '#1e3a1b'); for (const [x, y, r] of [[-0.2, -0.15, 0.3], [0.2, -0.1, 0.28], [0, 0.2, 0.3], [-0.05, -0.02, 0.25]]) cerchio(c, x, y, r, '#4a8a3c', '#2b5a22'); },
    },
    cespuglio: { nome: 'Cespuglio', w: 1, d(c) { cerchio(c, -0.15, 0.05, 0.3, '#5c8c43', '#2f5a2a'); cerchio(c, 0.15, 0, 0.28, '#6ea04c', '#2f5a2a'); cerchio(c, 0, -0.12, 0.26, '#7cb255', '#2f5a2a'); } },
    roccia: { nome: 'Roccia', w: 1.2, d(c) { c.beginPath(); c.moveTo(-0.4, 0.15); c.lineTo(-0.25, -0.3); c.lineTo(0.15, -0.38); c.lineTo(0.42, -0.05); c.lineTo(0.3, 0.3); c.lineTo(-0.15, 0.38); c.closePath(); c.fillStyle = '#8a8a8f'; c.fill(); c.strokeStyle = '#444'; c.lineWidth = 0.05; c.stroke(); c.beginPath(); c.moveTo(-0.25, -0.3); c.lineTo(0, 0); c.lineTo(0.3, 0.3); c.moveTo(0, 0); c.lineTo(0.42, -0.05); c.strokeStyle = '#5c5c61'; c.lineWidth = 0.03; c.stroke(); } },
    tavolo: { nome: 'Tavolo', w: 2, d(c) { rett(c, -0.45, -0.25, 0.9, 0.5, '#9b6b3c', '#4e3118'); rett(c, -0.4, -0.2, 0.8, 0.4, '#b27d49'); } },
    sedia: { nome: 'Sedia', w: 0.7, d(c) { rett(c, -0.3, -0.3, 0.6, 0.6, '#8a5a30', '#4e3118'); rett(c, -0.3, -0.3, 0.6, 0.15, '#6e4624', '#4e3118'); } },
    cassa: { nome: 'Cassa', w: 0.9, d(c) { rett(c, -0.4, -0.3, 0.8, 0.6, '#8a5a30', '#3b2410'); c.strokeStyle = '#3b2410'; c.lineWidth = 0.04; c.beginPath(); c.moveTo(-0.4, -0.1); c.lineTo(0.4, -0.1); c.stroke(); rett(c, -0.05, -0.14, 0.1, 0.12, '#d6b04c', '#3b2410'); } },
    botte: { nome: 'Botte', w: 0.9, d(c) { cerchio(c, 0, 0, 0.4, '#8a5a30', '#3b2410'); cerchio(c, 0, 0, 0.3, '#a06c3b', '#3b2410'); cerchio(c, 0, 0, 0.12, '#5c3a1c'); } },
    letto: { nome: 'Letto', w: 1.4, d(c) { rett(c, -0.3, -0.45, 0.6, 0.9, '#7a5230', '#3b2410'); rett(c, -0.26, -0.2, 0.52, 0.62, '#b9473f', '#6e2420'); rett(c, -0.24, -0.42, 0.48, 0.2, '#efe6d2', '#8c8372'); } },
    colonna: { nome: 'Colonna', w: 1, d(c) { cerchio(c, 0, 0, 0.38, '#a8a8ad', '#4a4a50'); cerchio(c, 0, 0, 0.26, '#c4c4c9', '#6a6a70'); } },
    pozzo: { nome: 'Pozzo', w: 1.6, d(c) { cerchio(c, 0, 0, 0.45, '#8d8d92', '#444'); cerchio(c, 0, 0, 0.3, '#2c4a66', '#1c2d3f'); } },
    falo: { nome: 'Falò', w: 1, d(c) { cerchio(c, 0, 0, 0.36, '#555', '#2a2a2a'); cerchio(c, 0, 0, 0.24, '#e8782a'); cerchio(c, 0, 0, 0.14, '#ffd24a'); } },
    tappeto: { nome: 'Tappeto', w: 2, d(c) { rett(c, -0.45, -0.3, 0.9, 0.6, '#8a2f3a', '#4a141c'); rett(c, -0.36, -0.22, 0.72, 0.44, '#b84a55', '#d6b04c'); } }
  };
  // I disegni che hanno già un'immagine dipinta non si propongono più (elenco, generatori): restano solo per le mappe salvate che li usano.
  const DIPINTI = {
    albero: 'albero:quercia', cespuglio: 'albero:cespuglio', roccia: 'roccia:roccia-grigia', tavolo: 'arredo:tavolo', sedia: 'arredo:sedia', cassa: 'oggetto:cassa', botte: 'oggetto:botte', letto: 'arredo:letto-singolo', colonna: 'oggetto:colonna', pozzo: 'oggetto:pozzo', falo: 'oggetto:falo', tappeto: 'oggetto:tappeto',
    casa: 'edificio:casa-tegole', taverna: 'edificio:taverna', chiesa: 'edificio:chiesa', fienile: 'edificio:fienile', stalla: 'edificio:stalla', mulino: 'edificio:mulino', torre: 'edificio:torre', bancarella: 'oggetto:bancarella', fontana: 'oggetto:fontana', orto: 'struttura:orto',
    cucina: 'interno:stufa', poltrona: 'interno:poltrona', divano: 'interno:divano', tavolaApparecchiata: 'interno:tavola', forno: 'interno:forno', lavello: 'interno:lavello', credenza: 'interno:credenza', sgabello: 'interno:sgabello', scrivania: 'interno:scrivania', cassapanca: 'interno:cassapanca', comodino: 'interno:comodino', culla: 'interno:culla', vascaBagno: 'interno:vasca', latrina: 'interno:latrina', calderone: 'interno:calderone', vaso: 'interno:vaso', paravento: 'interno:paravento', scalaInterna: 'interno:scala', specchio: 'interno:specchio', finestra: 'interno:finestra'
  };
  let dipinto = t => catalogo.some(k => k.id === DIPINTI[t]) ? DIPINTI[t] : t;     // senza catalogo resta il disegno
  // ---- interni di una casa (disegnati dal codice, visti dall'alto) ----
  const LEGNO = '#8a5a30', CHIARO = '#b27d49', SCURO = '#3b2410', FERRO = '#4a4a50', TELA = '#efe6d2';
  const INTERNI = {
    cucina: { nome: 'Stufa da cucina', w: 1.4, d(c) { rett(c, -0.45, -0.32, 0.9, 0.64, FERRO, '#1f1f24'); for (const x of [-0.22, 0.02]) { cerchio(c, x, -0.02, 0.11, '#2a2a2f', '#8d8d92'); cerchio(c, x, -0.02, 0.05, '#e8782a'); } rett(c, 0.2, -0.24, 0.18, 0.48, '#6a6a70', '#1f1f24'); } },
    forno: { nome: 'Forno', w: 1.6, d(c) { rett(c, -0.45, -0.45, 0.9, 0.9, '#a86a4a', '#5a2f1c'); cerchio(c, 0, 0, 0.34, '#c08060', '#5a2f1c'); c.beginPath(); c.arc(0, 0.2, 0.2, 0, Math.PI); c.fillStyle = '#2a1a10'; c.fill(); cerchio(c, 0, 0.26, 0.07, '#ffb02a'); } },
    lavello: { nome: 'Lavello', w: 1.2, d(c) { rett(c, -0.45, -0.3, 0.9, 0.6, CHIARO, SCURO); rett(c, -0.3, -0.18, 0.45, 0.36, '#8d8d92', '#444'); rett(c, -0.25, -0.13, 0.35, 0.26, '#6fa0c4'); cerchio(c, 0.28, 0, 0.05, FERRO); } },
    credenza: { nome: 'Credenza', w: 1.6, d(c) { rett(c, -0.48, -0.2, 0.96, 0.4, LEGNO, SCURO); for (let i = 0; i < 3; i++) { rett(c, -0.44 + i * 0.31, -0.15, 0.27, 0.3, CHIARO, SCURO); cerchio(c, -0.305 + i * 0.31, 0.09, 0.025, '#d6b04c'); } } },
    tavolaApparecchiata: { nome: 'Tavola apparecchiata', w: 2.2, d(c) { rett(c, -0.45, -0.28, 0.9, 0.56, CHIARO, SCURO); rett(c, -0.34, -0.1, 0.68, 0.2, TELA); for (const x of [-0.26, 0, 0.26]) for (const y of [-0.17, 0.17]) { cerchio(c, x, y, 0.07, '#dcdce0', '#77777d'); cerchio(c, x + 0.09, y, 0.025, '#d6b04c'); } } },
    sgabello: { nome: 'Sgabello', w: 0.6, d(c) { cerchio(c, 0, 0, 0.38, LEGNO, SCURO); cerchio(c, 0, 0, 0.24, CHIARO); } },
    poltrona: { nome: 'Poltrona', w: 1, d(c) { rett(c, -0.4, -0.4, 0.8, 0.8, '#7a2f3a', '#3a141a'); rett(c, -0.25, -0.2, 0.5, 0.52, '#b84a55', '#5a1f27'); rett(c, -0.4, -0.4, 0.8, 0.18, '#5a1f27'); } },
    divano: { nome: 'Divano', w: 2, d(c) { rett(c, -0.48, -0.25, 0.96, 0.5, '#2f5a6e', '#172f3a'); rett(c, -0.48, -0.25, 0.96, 0.14, '#234656'); for (let i = 0; i < 3; i++) rett(c, -0.39 + i * 0.26, -0.09, 0.25, 0.3, '#47809a', '#172f3a'); } },
    scrivania: { nome: 'Scrivania', w: 1.6, d(c) { rett(c, -0.45, -0.28, 0.9, 0.56, LEGNO, SCURO); rett(c, -0.2, -0.16, 0.3, 0.3, TELA, '#8c8372'); c.strokeStyle = '#8c8372'; c.lineWidth = 0.015; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(-0.16, -0.16 + i * 0.07); c.lineTo(0.06, -0.16 + i * 0.07); c.stroke(); } cerchio(c, 0.26, -0.12, 0.06, '#222'); cerchio(c, 0.27, 0.12, 0.08, '#ffd24a', '#8a6a2f'); } },
    cassapanca: { nome: 'Cassapanca', w: 1.3, d(c) { rett(c, -0.45, -0.24, 0.9, 0.48, LEGNO, SCURO); for (const x of [-0.28, 0.2]) rett(c, x, -0.24, 0.08, 0.48, FERRO); rett(c, -0.06, 0.1, 0.12, 0.12, '#d6b04c', SCURO); } },
    comodino: { nome: 'Comodino', w: 0.7, d(c) { rett(c, -0.35, -0.35, 0.7, 0.7, LEGNO, SCURO); cerchio(c, 0, -0.04, 0.16, '#ffd24a', '#8a6a2f'); cerchio(c, 0, -0.04, 0.05, '#fff6c8'); } },
    culla: { nome: 'Culla', w: 0.9, d(c) { rett(c, -0.26, -0.42, 0.52, 0.84, LEGNO, SCURO); rett(c, -0.2, -0.36, 0.4, 0.72, TELA); rett(c, -0.2, -0.08, 0.4, 0.44, '#7fa6c9'); cerchio(c, 0, -0.22, 0.1, '#e8c29a'); } },
    vascaBagno: { nome: 'Vasca da bagno', w: 1.7, d(c) { c.beginPath(); c.ellipse(0, 0, 0.46, 0.28, 0, 0, 7); c.fillStyle = LEGNO; c.fill(); c.strokeStyle = SCURO; c.lineWidth = 0.04; c.stroke(); c.beginPath(); c.ellipse(0, 0, 0.37, 0.2, 0, 0, 7); c.fillStyle = '#6fa0c4'; c.fill(); for (const [x, y] of [[-0.14, -0.04], [0.02, 0.06], [0.16, -0.05]]) cerchio(c, x, y, 0.04, '#dbeaf5'); } },
    latrina: { nome: 'Latrina', w: 0.9, d(c) { rett(c, -0.36, -0.36, 0.72, 0.72, CHIARO, SCURO); cerchio(c, 0, 0.02, 0.2, SCURO, '#d6b04c'); cerchio(c, 0, 0.02, 0.13, '#14100c'); } },
    specchio: { nome: 'Specchio', w: 1, d(c) { rett(c, -0.34, -0.1, 0.68, 0.2, '#d6b04c', '#8a6a2f'); rett(c, -0.29, -0.05, 0.58, 0.1, '#bfe0ee'); c.strokeStyle = '#fff'; c.lineWidth = 0.025; c.beginPath(); c.moveTo(-0.2, 0.04); c.lineTo(-0.1, -0.04); c.stroke(); } },
    calderone: { nome: 'Calderone', w: 0.8, d(c) { cerchio(c, 0, 0, 0.42, '#2a2a2f', '#111'); cerchio(c, 0, 0, 0.3, '#6e8a3c'); for (const [x, y, rr] of [[-0.1, -0.08, 0.06], [0.1, 0.04, 0.08], [-0.04, 0.14, 0.04]]) cerchio(c, x, y, rr, '#9ab85a'); } },
    vaso: { nome: 'Vaso con pianta', w: 0.7, d(c) { cerchio(c, 0, 0, 0.34, '#b0603c', '#5a2f1c'); for (let i = 0; i < 6; i++) cerchio(c, Math.cos(i) * 0.19, Math.sin(i) * 0.19, 0.14, i % 2 ? '#4a8a3c' : '#6ea04c', '#2b5a22'); } },
    paravento: { nome: 'Paravento', w: 1.6, d(c) { c.lineCap = 'round'; const pt = [[-0.45, 0.08], [-0.15, -0.08], [0.15, 0.08], [0.45, -0.08]]; for (const [col, sp] of [[SCURO, 0.11], ['#b84a55', 0.06]]) { c.strokeStyle = col; c.lineWidth = sp; c.beginPath(); pt.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); } } },
    scalaInterna: { nome: 'Scala interna', w: 2, d(c) { rett(c, -0.45, -0.24, 0.9, 0.48, LEGNO, SCURO); for (let i = 1; i < 8; i++) rett(c, -0.45 + i * 0.1125, -0.24, 0.02, 0.48, SCURO); c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.moveTo(-0.45, -0.24); c.lineTo(0.45, -0.24); c.lineTo(0.45, 0.24); c.closePath(); c.fill(); } },
    finestra: { nome: 'Finestra', w: 1, liv: 2, d(c) { rett(c, -0.5, -0.09, 1, 0.18, '#d8d2c4', '#2a2420'); rett(c, -0.42, -0.04, 0.84, 0.08, '#8ec7e6'); rett(c, -0.02, -0.09, 0.04, 0.18, '#2a2420'); } }
  };
  Object.assign(OGG, INTERNI);
  // ---- rilievi morbidi: solo luce e ombra sfumate (luce da alto-sinistra anche se ruotata); sovrapposte fanno catene di colline ----
  const RILIEVI = {
    collina: { nome: 'Collina', w: 6, liv: 0, d(c, o) {
      const a = -((o && o.r) || 0) * Math.PI / 180, ux = Math.cos(a + Math.PI / 4), uy = Math.sin(a + Math.PI / 4);      // verso l'ombra
      const velo = (dx, dy, r, col, forza) => { const g = c.createRadialGradient(dx, dy, 0, dx, dy, r); g.addColorStop(0, `rgba(${col},${forza})`); g.addColorStop(0.55, `rgba(${col},${forza * 0.6})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(dx, dy, r, 0, 7); c.fill(); };
      c.save(); c.scale(1, 0.78);
      velo(ux * 0.1, uy * 0.1, 0.5, '30,35,10', 0.42); velo(-ux * 0.11, -uy * 0.11, 0.34, '255,246,200', 0.55);
      c.restore();
    } }
  };
  Object.assign(OGG, RILIEVI);
  const catalogo = [];                                    // oggetti da immagine (risorse/mappe/catalogo.json)
  const immagini = new Map();
  let immagine = (f, soloMiniatura) => { let i = immagini.get(f); if (!i) { i = new Image(); i.onload = () => { if (i.serve) { foto = null; fantasma = null; programma(); } }; i.src = f; immagini.set(f, i); } if (!soloMiniatura) i.serve = true; return i; };

  // ---- progetto ----
  let P = nuovo(30, 22);
  function nuovo(w, h) { return { v: 1, nome: T('Mappa'), w, h, cella: 70, ter: new Array(w * h).fill(0), sfondo: 0, muri: [], porte: [], scogliere: [], tracciati: [], zone: [], pavimenti: [], dungeon: false, luci: [], ogg: [], nascosti: [], ombre: 0.5, morbido: true, griglia: true, fx: { on: false, buio: 0.55, tinta: '#0a0c1e', dinamiche: true } }; }
  let clona = p => JSON.parse(JSON.stringify(p));
  let annulla = [], rifai = [];
  function punto() { annulla.push(JSON.stringify(P)); if (annulla.length > 60) annulla.shift(); rifai = []; salvaAuto(); }
  function indietro() { if (capo) { capo = null; aggiornaUI(); ridisegna(); return; } if (!annulla.length) return; rifai.push(JSON.stringify(P)); const w = P.w, h = P.h, sc = P.scena; P = JSON.parse(annulla.pop()); if (sc) P.scena = sc; sel = null; salvaAuto(); aggiornaUI(); if (P.w !== w || P.h !== h) adatta(); else ridisegna(); }
  function avanti() { if (!rifai.length) return; annulla.push(JSON.stringify(P)); const w = P.w, h = P.h, sc = P.scena; P = JSON.parse(rifai.pop()); if (sc) P.scena = sc; sel = null; salvaAuto(); aggiornaUI(); if (P.w !== w || P.h !== h) adatta(); else ridisegna(); }
  let tAuto = 0;
  let salvato = null;                                     // l'ultimo progetto scritto da questa finestra
  function scrivi() {
    clearTimeout(tAuto);
    salvato = JSON.stringify(P);
    const nelBrowser = [mettiDoc('', salvato), !P.di || mettiDoc(P.di, salvato)].every(Boolean);
    if (!nelBrowser && !window.SuDisco) { if (radice) avviso(T('Spazio del browser pieno: la mappa non si salva. Salva il progetto su file.')); return; }
    emetti('mapmaker.changed', { project: P });
  }
  // dove sta un progetto ('' = la bozza): nel browser e, con il programma, anche nella campagna (base/su-disco.js)
  let testoDi = id => { const k = id ? chiaveScena(id) : CHIAVE; return window.SuDisco ? window.SuDisco.progetto.leggi(id, k) : localStorage.getItem(k); };
  let mettiDoc = (id, testo) => {
    const k = id ? chiaveScena(id) : CHIAVE;
    let ok = true; try { localStorage.setItem(k, testo); } catch { ok = false; }
    if (window.SuDisco) window.SuDisco.progetto.salva(id, k, testo).then(fatto => { if (!fatto && radice) avviso(T('Non riesco a salvare la mappa su disco. Salva il progetto su file.')); });
    return ok;
  };
  let togliDoc = id => { const k = chiaveScena(id); localStorage.removeItem(k); if (window.SuDisco) window.SuDisco.progetto.togli(id, k); };
  // ---- un documento per scena: P.di dice di quale scena è (una bozza aperta da file non ne ha) ----
  let chiaveScena = id => CHIAVE + ':' + id;
  let leggiScena = id => { try { const p = JSON.parse(testoDi(id) || 'null'); return valido(p) ? p : null; } catch { return null; } };
  let scene = () => { const t = tavolo(); return t && t.scene ? t.scene() : null; };
  let vuota = p => Object.values(p.piani || {}).every(f => vuota({ ...f, piani: undefined, esa: { c: f.esaC } })) && !['ogg', 'muri', 'porte', 'luci', 'pavimenti', 'tracciati', 'scogliere', 'zone'].some(k => (p[k] || []).length) && !p.ter.some(Boolean) && !Object.keys((p.esa || {}).c || {}).length;
  function documentoDi(sc) {
    const salvata = leggiScena(sc.id);
    if (salvata) { salvata.di = sc.id; return salvata; }
    if (P.scena === sc.id || !P.scena && !P.di && !vuota(P)) { P.di = sc.id; return P; }     // il lavoro di prima, senza scena: va a questa
    const p = nuovo(30, 22); p.nome = String(sc.nome || T('Mappa')).slice(0, 40); p.di = p.scena = sc.id;
    return p;
  }
  function passa(id) {
    const t = scene(), sc = t && t.lista.find(s => s.id === id);
    if (!sc || P.di === id) return;
    if (inSospeso) { clearTimeout(tVivo); applica(true); }               // in tempo reale: l'ultima modifica parte prima di cambiare
    if (!P.di && P.scena) P.di = P.scena;                                // lavori salvati prima che ci fosse un documento per scena
    if (!vuota(P)) copia(P.di ? 'auto' : 'sicurezza');
    if (P.di) scrivi();
    const p = documentoDi(sc);
    if (api.gen && radice) { const g = radice.querySelector('.mmGen'); if (g && !g.hidden) api.gen.chiudi(); }
    if (p !== P) { P = p; annulla = []; rifai = []; }
    sel = null; PV = null; capo = null; scrivi();
    if (radice) { chiudiMenuArea(); aggiornaUI(); adatta(); }
    if (sc.sua) avviso(T('Questa scena ha già un\'immagine sua: «Applica» ne crea una nuova.'));
  }
  function riempiScene() {
    const s = radice.querySelector('.mmScena'); if (!s) return;
    const t = scene(); s.parentNode.hidden = !t;
    if (!t) return;
    const voci = t.lista.map(x => [x.id, x.nome]), qui = voci.some(v => v[0] === P.di) ? P.di : '';
    if (!qui) voci.unshift(['', T('Bozza non ancora in una scena')]);
    const firma = JSON.stringify(voci);
    if (s.dataset.firma !== firma) { s.dataset.firma = firma; s.replaceChildren(...voci.map(([v, n]) => el('option', { value: v, text: n }))); }
    s.value = qui;
  }
  function salvaAuto() { vecchia = true; versione++; clearTimeout(tAuto); tAuto = setTimeout(scrivi, 400); programmaVivo(); }
  function valido(p) {
    if (!p || typeof p !== 'object') return false;
    if (!validoPiano(p)) return false;
    const ora = Number.isInteger(p.piano) && p.piano >= PIANO_MIN && p.piano <= PIANO_MAX ? p.piano : 0;
    if (ora) p.piano = ora; else delete p.piano;
    const altri = {};
    for (const [k, f] of Object.entries(p.piani && typeof p.piani === 'object' ? p.piani : {})) {
      const n = +k; if (!Number.isInteger(n) || n < PIANO_MIN || n > PIANO_MAX || n === ora || !f || typeof f !== 'object') continue;
      const v = { ...p, piani: undefined, ...Object.fromEntries(DEL_PIANO.map(x => [x, f[x]])), ...(p.esa ? { esa: { ...p.esa, c: f.esaC } } : {}) };
      if (validoPiano(v)) altri[n] = prendiPiano(v);
    }
    if (Object.keys(altri).length) p.piani = altri; else delete p.piani;
    validoPassaggi(p);
    return true;
  }
  function validoPiano(p) {
    if (!p.fx || typeof p.fx !== 'object') p.fx = { on: false, buio: 0.55, tinta: '#0a0c1e', dinamiche: true };
    for (const k of ['muri', 'porte', 'scogliere', 'tracciati', 'zone', 'pavimenti', 'luci', 'ogg']) p[k] = (Array.isArray(p[k]) ? p[k] : []).filter(o => o && typeof o === 'object');
    for (const q of p.ogg) if (q.mov && q.mov.pts !== undefined && !(Array.isArray(q.mov.pts) && q.mov.pts.length > 1 && q.mov.pts.length <= 500 && q.mov.pts.every(t => Array.isArray(t) && t.length === 2 && t.every(Number.isFinite)))) delete q.mov;
    for (const q of p.ogg) if (q.mov && q.mov.punti !== undefined) q.mov.punti = (Array.isArray(q.mov.punti) ? q.mov.punti : []).filter(x => x && ['aspetta', 'accelera', 'rallenta'].includes(x.tipo) && x.u >= 0 && x.u <= 1).slice(0, 30).map(x => ({ u: +x.u, tipo: x.tipo, ...(x.tipo === 'aspetta' ? { s: Math.max(1, Math.min(60, +x.s || 2)) } : {}) }));
    p.muri = p.muri.filter(m => [m.x1, m.y1, m.x2, m.y2].every(Number.isFinite)); p.porte = p.porte.filter(m => [m.x1, m.y1, m.x2, m.y2].every(Number.isFinite));
    for (const m of p.muri) { if (m.mat !== undefined && !Object.hasOwn(MATERIALI, m.mat)) delete m.mat; if (m.mat) m.sp = Math.max(0.2, Math.min(1, +m.sp || 0.4)); else delete m.sp; }
    for (const k of LINEE) p[k] = p[k].filter(q => Array.isArray(q.pts) && q.pts.length > 1 && q.pts.length <= 2000 && q.pts.every(t => Array.isArray(t) && t.length === 2 && t.every(Number.isFinite)));
    for (const q of p.scogliere) { q.stile = STILI_SCOGLIERA.includes(q.stile) ? q.stile : 'parete'; q.largo = Math.max(0.5, Math.min(4, +q.largo || 1.4)); q.roccia = Object.hasOwn(ROCCE, q.roccia) ? q.roccia : 'grigia'; q.erba = q.erba !== false; q.pend = q.pend >= 0 ? Math.min(1, +q.pend) : 0.7; q.inv = !!q.inv; q.chiusa = !!q.chiusa; delete q.alto; }
    for (const q of p.tracciati) { q.tipo = q.tipo === 'strada' ? 'strada' : 'fiume'; q.finitura = q.finitura === 'dettagliata' ? 'dettagliata' : 'dipinta'; delete q.liscio; q.largo = Math.max(0.5, Math.min(8, +q.largo || 2)); q.chiusa = !!q.chiusa; }
    for (const q of p.zone) { q.forza = q.forza >= 0 ? Math.min(1, +q.forza) : 0.5; q.chiusa = true; }
    for (const q of p.pavimenti) { q.tipo = FORME.includes(q.tipo) ? q.tipo : 'stanza'; q.largo = Math.max(0.4, Math.min(8, +q.largo || 1)); q.chiusa = q.tipo !== 'cunicolo'; }
    p.dungeon = !!p.dungeon;
    const es = p.esa;
    if (es && typeof es === 'object') p.esa = { rot: es.rot === 30 ? 30 : 0, x: Number.isFinite(es.x) ? es.x : 0, y: Number.isFinite(es.y) ? es.y : 0, c: Object.fromEntries(Object.entries(es.c && typeof es.c === 'object' ? es.c : {}).filter(([k, v]) => /^-?\d+,-?\d+$/.test(k) && Number.isInteger(v) && v >= 0).slice(0, 80000)) };
    else delete p.esa;
    p.ombre = Math.max(0, Math.min(1, +p.ombre || 0));
    const sl = p.sole && typeof p.sole === 'object' ? p.sole : {};
    p.sole = { ang: Number.isFinite(sl.ang) ? ((sl.ang % 360) + 360) % 360 : 50, lung: sl.lung >= 0 ? Math.min(3, +sl.lung) : 1, morb: sl.morb >= 0 ? Math.min(1, +sl.morb) : 0.6 };
    const atm = p.atm && typeof p.atm === 'object' ? p.atm : {};
    p.atm = { tinta: /^#[0-9a-f]{6}$/i.test(atm.tinta) ? atm.tinta : '#ffb066', forza: Math.max(0, Math.min(0.8, +atm.forza || 0)), sat: atm.sat >= 0 ? Math.min(2, +atm.sat) : 1, vign: Math.max(0, Math.min(1, +atm.vign || 0)), notte: Math.max(0, Math.min(1, +atm.notte || 0)) };
    p.luci = p.luci.filter(l => Number.isFinite(l.x) && Number.isFinite(l.y) && l.r > 0 && /^#[0-9a-f]{6}$/i.test(l.col)); p.ogg = p.ogg.filter(o => typeof o.t === 'string' && Number.isFinite(o.x) && Number.isFinite(o.y));
    p.tex = p.tex && typeof p.tex === 'object' ? Object.fromEntries(Object.entries(p.tex).filter(([n, k]) => +n >= 100 && typeof k === 'string')) : {};
    p.ogg = p.ogg.filter(o => o.t !== 'casa-libera' || Array.isArray(o.pts) && o.pts.length <= 80 && o.pts.every(q => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite)) && window.LibreForme.semplice(o.pts) && o.cw > 0 && o.cw <= 200 && o.ch > 0 && o.ch <= 200);
    for (const o of p.ogg) { if (o.tinta !== undefined && !window.LibreForme.coloriDi(o.t).some(c => c[0] === o.tinta)) delete o.tinta; if (o.strato !== undefined && !window.LibreForme.STRATI.some(c => c[0] === o.strato)) delete o.strato; }
    for (const o of p.ogg) { if (o.liv !== undefined && ![0, 1, 2, 3].includes(o.liv)) delete o.liv; if (o.ombra !== undefined) o.ombra = !!o.ombra; }
    if (p.morbido !== undefined) p.morbido = p.morbido !== false;
    p.nascosti = Array.isArray(p.nascosti) ? [...new Set(p.nascosti.filter(n => [0, 1, 2, 3].includes(n)))] : [];
    p.nome = String(p.nome || '').slice(0, 40); p.cella = +p.cella > 0 ? +p.cella : 70;
    return p.v === 1 && p.w >= 4 && p.w <= 200 && p.h >= 4 && p.h <= 200 && Array.isArray(p.ter) && p.ter.length === p.w * p.h; }

  // ---- piani di un edificio ----
  // P è sempre il piano che si sta disegnando (P.piano: 0 = terra, 1 = primo, -1 = cantina; assente = 0); gli altri
  // aspettano in P.piani. Così tutti gli strumenti lavorano sul piano aperto senza sapere che ce ne sono altri.
  const DEL_PIANO = ['ter', 'muri', 'porte', 'scogliere', 'tracciati', 'zone', 'pavimenti', 'dungeon', 'luci', 'ogg'];
  let prendiPiano = p => ({ ...Object.fromEntries(DEL_PIANO.map(k => [k, p[k]])), ...(p.esa ? { esaC: p.esa.c } : {}) });
  let mettiPiano = (p, f) => { for (const k of DEL_PIANO) p[k] = f[k]; if (p.esa) p.esa.c = f.esaC || {}; };
  let numeriPiani = p => [...new Set([p.piano || 0, ...Object.keys(p.piani || {}).map(Number)])].sort((a, b) => a - b);
  // il progetto com'è visto da un piano: le impostazioni di tutti e il contenuto di quello
  let vistaPiano = (p, n) => { const v = { ...p, ...(p.esa ? { esa: { ...p.esa } } : {}) }; delete v.piani; delete v.piano; if (n) v.piano = n; if (n !== (p.piano || 0)) mettiPiano(v, p.piani[n]); return v; };
  let nomePiano = n => n === 0 ? T('Piano terra') : n === -1 ? T('Cantina') : n === -2 ? T('Sotterraneo') : n < 0 ? T('Sotterraneo {n}', { n: -n - 1 }) : n < 4 ? T(['Primo piano', 'Secondo piano', 'Terzo piano'][n - 1]) : T('Piano {n}', { n });
  // si cambia piano dentro P, senza toccare quello che c'è disegnato
  let scambiaPiano = n => {
    const ora = P.piano || 0; if (n === ora || !(P.piani || {})[n]) return false;
    P.piani[ora] = prendiPiano(P); mettiPiano(P, P.piani[n]); delete P.piani[n];
    if (n) P.piano = n; else delete P.piano;
    return true;
  };
  let lasciaScelte = () => { sel = null; piu = []; PV = null; trascina = null; chiudiMenuArea(); if (api.gen && radice) { const g = radice.querySelector('.mmGen'); if (g && !g.hidden) api.gen.chiudi(); } };
  let vaiPiano = n => { lasciaScelte(); if (!scambiaPiano(n)) return; salvaAuto(); aggiornaUI(); ridisegna(); };
  const PIANO_MIN = -3, PIANO_MAX = 6;
  let aggiungiPiano = verso => {
    const tutti = numeriPiani(P), n = verso > 0 ? tutti[tutti.length - 1] + 1 : tutti[0] - 1;
    if (n < PIANO_MIN || n > PIANO_MAX) { avviso(T('Non si possono aggiungere altri piani da questa parte.')); return; }
    punto();
    (P.piani || (P.piani = {}))[n] = { ...prendiPiano(nuovo(P.w, P.h)), ...(P.esa ? { esaC: {} } : {}) };
    vaiPiano(n);
  };
  // si tolgono solo il piano più alto e il più basso: in mezzo non restano buchi. Il piano terra resta sempre
  let pianoTogliibile = () => { const n = P.piano || 0, t = numeriPiani(P); return n !== 0 && (n === t[0] || n === t[t.length - 1]); };
  let eliminaPiano = () => {
    if (!pianoTogliibile()) return;
    const n = P.piano; lasciaScelte(); punto(); scambiaPiano(n > 0 ? n - 1 : n + 1); delete P.piani[n];
    if (P.passaggi) P.passaggi = P.passaggi.filter(q => q.a.p !== n && q.b.p !== n);
    if (capo && capo.p === n) capo = null;
    if (!Object.keys(P.piani).length) delete P.piani;
    salvaAuto(); aggiornaUI(); ridisegna(); avviso(T('Piano eliminato: con Annulla torna.'));
  };
  let pianiAperti = false, menuPiano = false;
  let riempiPiani = () => {
    const box = radice.querySelector('.mmPiani'); if (!box) return;
    const ora = P.piano || 0, tutti = numeriPiani(P);
    box.classList.toggle('aperto', pianiAperti);
    const nuovoBt = (testo, verso) => el('button', { type: 'button', class: 'mmPianoNuovo', onclick: () => aggiungiPiano(verso), text: '+ ' + T(testo) });
    box.replaceChildren(
      el('button', { type: 'button', class: 'mmPianoOra', 'aria-expanded': String(pianiAperti), title: T('Piani'), onclick: () => { pianiAperti = !pianiAperti; menuPiano = false; riempiPiani(); } }, ico('piani'), el('span', { text: nomePiano(ora) })),
      el('div', { class: 'mmPianiLista', role: 'group', 'aria-label': T('Piani') },
        nuovoBt('Piano sopra', 1),
        tutti.slice().reverse().map(n => el('div', { class: 'mmPianoRiga' + (n === ora ? ' attivo' : '') },
          el('button', { type: 'button', class: 'mmPianoNome', 'data-piano': String(n), 'aria-pressed': String(n === ora), onclick: () => { pianiAperti = false; menuPiano = false; if (n === ora) riempiPiani(); else vaiPiano(n); }, text: nomePiano(n) }),
          n === ora && pianoTogliibile() ? el('button', { type: 'button', class: 'mmPianoAltro', title: T('Altro'), 'aria-label': T('Altro'), 'aria-expanded': String(menuPiano), onclick: () => { menuPiano = !menuPiano; riempiPiani(); }, text: '⋯' }) : null)),
        menuPiano && pianoTogliibile() ? el('button', { type: 'button', class: 'mmPianoVia', onclick: () => { menuPiano = false; eliminaPiano(); }, text: T('Elimina questo piano') }) : null,
        nuovoBt('Piano sotto', -1),
        tutti.indexOf(ora) > 0 ? el('p', { class: 'mmNota', text: T('Il piano sotto si vede in trasparenza.') }) : null));
  };
  // ---- passaggi: collegano due tratti, anche su piani diversi (le scale). Al tavolo sono i «Passaggi» di Visibilità ----
  // P.passaggi = [{ id, a: { p: piano, t: [x1, y1, x2, y2] }, b: { … } }], uno solo per tutti i piani
  let capo = null;                                          // il primo capo, in attesa del secondo
  let trattoPassaggio = (a, b, da) => {                     // trascinato: quello; un tocco: il lato di casella più vicino
    if (a.x !== b.x || a.y !== b.y) return [a.x, a.y, b.x, b.y];
    const x = Math.max(0, Math.min(P.w - 1, Math.floor(da.x))), y = Math.max(0, Math.min(P.h - 1, Math.floor(da.y)));
    return Math.abs(da.y - Math.round(da.y)) <= Math.abs(da.x - Math.round(da.x)) ? [x, Math.round(da.y), x + 1, Math.round(da.y)] : [Math.round(da.x), y, Math.round(da.x), y + 1];
  };
  let segnaCapo = t => {
    const qui = { p: P.piano || 0, t };
    if (!capo || capo.p !== 0 && !(P.piani || {})[capo.p] && capo.p !== (P.piano || 0)) { capo = qui; aggiornaUI(); ridisegna(); return; }
    punto(); (P.passaggi || (P.passaggi = [])).push({ id: Math.random().toString(36).slice(2, 10), a: capo, b: qui });
    capo = null; salvaAuto(); aggiornaUI(); ridisegna(); avviso(T('Passaggio creato: al tavolo si può attraversare nei due sensi.'));
  };
  let togliPassaggio = id => { punto(); P.passaggi = (P.passaggi || []).filter(q => q.id !== id); salvaAuto(); aggiornaUI(); ridisegna(); };
  let validoPassaggi = p => {
    const piani = new Set([p.piano || 0, ...Object.keys(p.piani || {}).map(Number)]);
    const capoValido = c => c && piani.has(c.p) && Array.isArray(c.t) && c.t.length === 4 && c.t.every(Number.isFinite);
    const buoni = (Array.isArray(p.passaggi) ? p.passaggi : []).filter(q => q && typeof q.id === 'string' && /^\w{1,20}$/.test(q.id) && capoValido(q.a) && capoValido(q.b)).slice(0, 100);
    if (buoni.length) p.passaggi = buoni; else delete p.passaggi;
  };
  let disegnaPassaggi = (c, z, ox, oy) => {
    if (PV) return;
    const ora = P.piano || 0, segno = (t, testo) => {
      c.beginPath(); c.moveTo(ox + t[0] * z, oy + t[1] * z); c.lineTo(ox + t[2] * z, oy + t[3] * z); c.stroke();
      const x = ox + (t[0] + t[2]) / 2 * z, y = oy + (t[1] + t[3]) / 2 * z - 14, w = c.measureText(testo).width + 14;
      c.fillStyle = '#6b4cf0'; c.beginPath(); c.roundRect(x - w / 2, y - 10, w, 20, 10); c.fill(); c.fillStyle = '#fff'; c.fillText(testo, x, y);
    };
    c.save(); c.strokeStyle = '#8f74ff'; c.lineWidth = Math.max(4, z / 7); c.lineCap = 'round'; c.font = '600 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    (P.passaggi || []).forEach((q, i) => {
      for (const [qui, la] of [[q.a, q.b], [q.b, q.a]]) if (qui.p === ora) segno(qui.t, la.p === ora ? String(i + 1) : `${i + 1} ${la.p > ora ? '▲' : '▼'} ${nomePiano(la.p)}`);
    });
    if (capo && capo.p === ora) segno(capo.t, T('Primo capo'));
    c.restore();
  };
  let riempiPassaggi = () => {
    const box = radice.querySelector('.mmPass'); if (!box) return;
    box.hidden = strum !== 'passaggio';
    box.querySelector('.mmPassLista').replaceChildren(...(P.passaggi || []).map((q, i) => el('div', { class: 'mmPassRiga' },
      el('span', { text: `${i + 1}. ${nomePiano(q.a.p)} ↔ ${nomePiano(q.b.p)}` }),
      el('button', { type: 'button', class: 'mmIcona', title: T('Elimina'), 'aria-label': T('Elimina'), onclick: () => togliPassaggio(q.id) }, ico('cestino')))));
  };

  // il piano sotto, in trasparenza, per allineare i muri: si dipinge una volta e si riusa
  let fantasma = null;
  let disegnaSotto = (c, z, ox, oy) => {
    const n = (P.piano || 0) - 1, sotto = (P.piani || {})[n]; if (!sotto || PV) return;
    if (!fantasma || fantasma.di !== sotto || fantasma.w !== P.w || fantasma.h !== P.h) {
      const v = vistaPiano(P, n);
      fantasma = { di: sotto, w: P.w, h: P.h, c: conDocumento(v, () => immagineProgetto(false, 48).c) };
    }
    c.save(); c.globalAlpha = 0.28; c.drawImage(fantasma.c, ox, oy, P.w * z, P.h * z); c.restore();
  };

  // ---- stato dell'editor ----
  let radice, cv, ctx, vista = { x: 40, y: 40, z: 40 }, strum = 'pennello', terr = 3, oggId = 'albero', raggio = 6, pennelloDim = 1, luceCol = '#ffd27a';
  let D = P;                                              // il progetto che si disegna (P, o la proposta di un generatore)
  let PV = null, hook = null, sopra = null;
  let livOra = 1;                                          // il livello su cui finiscono i nuovi oggetti
  const disl = { stile: 'parete', largo: 1.4, pend: 0.7, roccia: 'grigia', erba: true };     // come si disegna la prossima scogliera
  const via = { tipo: 'fiume', largo: 2, finitura: 'dipinta', cespugli: true };
  const zona = { forza: 0.5 };
  const dun = { forma: 'stanza', lati: 8, largo: 1, tema: 'camera', trappola: 'oggetto:piastra-trappola' };      // cosa disegna lo strumento Dungeon                  // e il prossimo fiume (o strada)
  const CHIAVE_MURI = 'libre-map-maker-muri';
  const muro = { mat: 'pietra', sp: 0.5 };                   // come si disegna il prossimo muro
  try { const m = JSON.parse(localStorage.getItem(CHIAVE_MURI)); if (m && m.sp >= 0.2 && m.sp <= 1) Object.assign(muro, { mat: String(m.mat), sp: +m.sp }); } catch { }
  let muroNuovo = () => muro.mat === 'linea' || !TINTE_MURO[muro.mat] ? {} : { mat: muro.mat, sp: muro.sp };
  let sel = null, trascina = null, spazio = false, dimTerr = null, areaSel = null, quantita = 1;

  // ---- griglia esagonale ----
  // P.esa = { rot: 0 | 30, x, y, c: { 'i,j': terreno } }; senza, la mappa è a quadrati. Le caselle sono le stesse del tavolo
  // (griglia-forme.js): larghe 1 da lato a lato, con l'origine in (x, y). Il terreno di rettangoli, stanze e generatori resta
  // in P.ter (bordi dritti, come i muri); quello dipinto a esagoni sta in c, sopra (0 = esagono cancellato).
  const PASSO_ESA = { 0: [Math.sqrt(3), 1], 30: [1, Math.sqrt(3)] };     // ogni quanto il reticolo si ripete uguale
  let esaMotivo = p => window.GRIGLIA_FORME.motivo({ forma: 6, rot: p.esa.rot, size: 1 }, { x: p.esa.x || 0, y: p.esa.y || 0 });
  let esaCentro = (p, i, j, m = esaMotivo(p)) => { const c = m.celle[0].c; return { x: m.o.x + i * m.a[0] + j * m.b[0] + c[0], y: m.o.y + i * m.a[1] + j * m.b[1] + c[1] }; };
  let esaDi = (p, x, y) => {                                // l'esagono sotto il punto: { i, j, k, x, y del centro }
    const m = esaMotivo(p), q = window.GRIGLIA_FORME.centroCella({ forma: 6, rot: p.esa.rot, size: 1 }, m.o, x, y), c = m.celle[0].c, dx = q.x - m.o.x - c[0], dy = q.y - m.o.y - c[1];
    const i = Math.round(m.inv[0] * dx + m.inv[1] * dy), j = Math.round(m.inv[2] * dx + m.inv[3] * dy);
    return { i, j, k: i + ',' + j, x: q.x, y: q.y };
  };
  let esaIn = (p, x0, y0, x1, y1) => {                      // gli esagoni col centro nel rettangolo
    const m = esaMotivo(p), c = m.celle[0].c, ang = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => { const dx = x - m.o.x - c[0], dy = y - m.o.y - c[1]; return [m.inv[0] * dx + m.inv[1] * dy, m.inv[2] * dx + m.inv[3] * dy]; });
    const da = k => Math.floor(Math.min(...ang.map(a => a[k]))) - 1, a = k => Math.ceil(Math.max(...ang.map(v => v[k]))) + 1, out = [];
    for (let i = da(0); i <= a(0); i++) for (let j = da(1); j <= a(1); j++) { const q = esaCentro(p, i, j, m); if (q.x >= x0 && q.x < x1 && q.y >= y0 && q.y < y1) out.push({ i, j, k: i + ',' + j, x: q.x, y: q.y }); }
    return out;
  };
  let sottoEsa = (p, q) => q.x >= 0 && q.y >= 0 && q.x < p.w && q.y < p.h ? p.ter[Math.floor(q.y) * p.w + Math.floor(q.x)] : 0;
  let terA = (p, x, y) => {                                 // il terreno che si vede in un punto
    if (p.esa) { const v = p.esa.c[esaDi(p, x, y).k]; if (v !== undefined) return v; }
    return sottoEsa(p, { x, y });
  };
  // dipinge un esagono (col centro q): «cancella» lascia un buco solo se sotto c'è del terreno
  let esaMetti = (p, q, id) => { if (!id && !sottoEsa(p, q)) delete p.esa.c[q.k]; else p.esa.c[q.k] = id; };
  // il rettangolo (rettangoli, stanze, aree) riscrive P.ter: gli esagoni dipinti lì dentro se ne vanno
  let esaPulisci = (p, x0, y0, x1, y1) => { if (p.esa) for (const q of esaIn(p, x0, y0, x1, y1)) delete p.esa.c[q.k]; };
  let esaScopri = (p, i) => { const x = i % p.w, y = Math.floor(i / p.w); esaPulisci(p, x, y, x + 1, y + 1); };      // per i generatori, casella per casella
  // toglie gli esagoni rimasti fuori dalla mappa (dopo un cambio di misura)
  let esaRitaglia = p => { if (!p.esa) return; const m = esaMotivo(p); for (const k of Object.keys(p.esa.c)) { const [i, j] = k.split(',').map(Number), q = esaCentro(p, i, j, m); if (q.x < -0.6 || q.y < -0.6 || q.x > p.w + 0.6 || q.y > p.h + 0.6) delete p.esa.c[k]; } };
  let esaSposta = (p, dx, dy) => {                          // tutta la mappa si sposta: la griglia va con lei
    if (!p.esa) return;
    const [px, py] = PASSO_ESA[p.esa.rot], x = (p.esa.x || 0) + dx, y = (p.esa.y || 0) + dy, m = esaMotivo(p), c = {};
    const nx = +(x - Math.floor(x / px) * px).toFixed(4), ny = +(y - Math.floor(y / py) * py).toFixed(4), prima = Object.entries(p.esa.c).map(([k, v]) => { const [i, j] = k.split(',').map(Number), q = esaCentro(p, i, j, m); return [q.x + dx, q.y + dy, v]; });
    p.esa.x = nx; p.esa.y = ny;
    for (const [qx, qy, v] of prima) c[esaDi(p, qx, qy).k] = v;
    p.esa.c = c;
  };
  // Quadrati ⇄ esagoni (e fra i due versi) senza perdere il terreno dipinto
  function cambiaForma(rot) {
    for (const n of numeriPiani(P)) if (n !== (P.piano || 0)) { const v = vistaPiano(P, n); conDocumento(v, () => cambiaFormaPiano(rot)); P.piani[n] = prendiPiano(v); }
    cambiaFormaPiano(rot); fantasma = null;
  }
  function cambiaFormaPiano(rot) {
    const era = P.esa, prima = era ? JSON.parse(JSON.stringify(P)) : null;
    if (rot === null) {
      if (!era) return;
      delete P.esa;
      for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) P.ter[y * P.w + x] = terA(prima, x + 0.5, y + 0.5);
      return;
    }
    P.esa = { rot, x: 0, y: 0, c: {} };
    if (era) for (const q of esaIn(P, -0.6, -0.6, P.w + 0.6, P.h + 0.6)) { const k = esaDi(prima, q.x, q.y).k; if (prima.esa.c[k] !== undefined) P.esa.c[q.k] = prima.esa.c[k]; }
  }
  function esaPercorso(c, m, q, z, ox, oy, k = 1) {          // il contorno di un esagono (k: un filo più grande, per non lasciare fessure)
    const c0 = m.celle[0].c;
    m.celle[0].v.forEach((v, n) => c[n ? 'lineTo' : 'moveTo'](ox + (q.x + (v[0] - c0[0]) * k) * z, oy + (q.y + (v[1] - c0[1]) * k) * z));
    c.closePath();
  }
  function lineeEsa(c, p, z, ox, oy, colore, spesso) {
    const m = esaMotivo(p);
    c.save(); c.beginPath(); c.rect(ox, oy, p.w * z, p.h * z); c.clip();
    c.beginPath(); for (const q of esaIn(p, -1, -1, p.w + 1, p.h + 1)) esaPercorso(c, m, q, z, ox, oy);
    c.strokeStyle = colore; c.lineWidth = spesso; c.stroke(); c.restore();
  }
  // il terreno dipinto a esagoni, sopra quello a caselle: stessi contorni morbidi per l'aperto, esagoni netti per i pavimenti
  function disegnaEsagoni(c, z, ox, oy) {
    const voci = Object.entries(D.esa.c); if (!voci.length) return;
    const m = esaMotivo(D), per = new Map();
    for (const [k, id] of voci) { const [i, j] = k.split(',').map(Number); if (!per.has(id)) per.set(id, []); per.get(id).push(esaCentro(D, i, j, m)); }
    const bordi = q => [Math.max(0, Math.floor(q.x - 1)), Math.max(0, Math.floor(q.y - 1)), Math.min(D.w, Math.ceil(q.x + 1)), Math.min(D.h, Math.ceil(q.y + 1))];
    // la grafica di sempre del terreno, ma ritagliata sugli esagoni
    const stendiEsa = (g, id, celle) => {
      const caselle = new Set(); let xa = D.w, ya = D.h, xb = 0, yb = 0;
      for (const q of celle) { const [a, b, e, f] = bordi(q); for (let y = b; y < f; y++) for (let x = a; x < e; x++) caselle.add(y * D.w + x); xa = Math.min(xa, a); ya = Math.min(ya, b); xb = Math.max(xb, e); yb = Math.max(yb, f); }
      terrenoACaselle(g, z, ox, oy, () => id, xa, ya, xb, yb, (x, y) => caselle.has(y * D.w + x));
    };
    const netto = id => D.morbido === false || id === 0 || aCaselle(id) || (trascina && D.esa === P.esa && ['pennello', 'rett'].includes(trascina.tipo));
    const ordine = [...per.keys()].sort((a, b) => netto(a) - netto(b) || eSentiero(a) - eSentiero(b) || eLiquido(a) - eLiquido(b));
    const T0 = c.getTransform(), k = Math.hypot(T0.a, T0.b) || 1, CW = c.canvas.width, CH = c.canvas.height;
    const tela = () => { const o = document.createElement('canvas'); o.width = CW; o.height = CH; const q = o.getContext('2d'); q.setTransform(T0); return [o, q]; };
    for (const id of ordine) {
      const celle = per.get(id);
      if (netto(id)) {
        c.save(); c.beginPath(); for (const q of celle) esaPercorso(c, m, q, z, ox, oy, 1.03); c.clip();
        if (id === 0 || id === 3) {                           // cancellato: la carta di sotto. Pietra: un lastrone per esagono
          for (const q of celle) { c.fillStyle = id === 0 ? '#d9cfae' : sfumatura(colTerreno(3), (hash(Math.round(q.x * 7), Math.round(q.y * 7)) - 0.5) * 0.06); c.beginPath(); esaPercorso(c, m, q, z, ox, oy, 1.03); c.fill(); }
          if (id === 3) { c.strokeStyle = 'rgba(40,40,50,.35)'; c.lineWidth = Math.max(1, z / 28); c.beginPath(); for (const q of celle) esaPercorso(c, m, q, z, ox, oy, 0.92); c.stroke(); }
        } else stendiEsa(c, id, celle);
        c.restore(); continue;
      }
      const [strato, sq] = tela(), [maschera, mq] = tela(), acqua = eLiquido(id), raggio = f => z * k * f;
      stendiEsa(sq, id, celle);
      const mv = sfoca(mq, raggio(acqua ? 0.22 : 0.12), '#000'); mv.fillStyle = '#000'; mv.beginPath();
      for (const q of celle) esaPercorso(mv, m, q, z, ox, oy, acqua ? 1.1 : 1.04);
      mv.fill(); aFuoco(mv);
      if (eSentiero(id)) { c.save(); c.globalAlpha = 0.32; sfumaImmagine(c, maschera, raggio(0.22), '#000', '#000'); c.restore(); }
      sq.setTransform(1, 0, 0, 1, 0, 0); sq.globalCompositeOperation = 'destination-in'; sq.drawImage(maschera, 0, 0);
      if (acqua) velaAcqua(c, sq, maschera, id, tela, raggio);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(strato, 0, 0); c.restore();
    }
  }
  // l'acqua: riva bagnata attorno e orlo chiaro verso il bordo
  function velaAcqua(c, sq, maschera, id, tela, raggio) {
    const CW = c.canvas.width, CH = c.canvas.height;
    const tinta = (col, f) => { const [t, q] = tela(); q.setTransform(1, 0, 0, 1, 0, 0); sfumaImmagine(q, maschera, raggio(f), '#000'); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, CW, CH); return t; };
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.55; c.drawImage(tinta('#4d6b52', 0.45), 0, 0); c.restore();          // riva bagnata
    const [orlo, oq] = tela(); oq.setTransform(1, 0, 0, 1, 0, 0); oq.fillStyle = id === 8 ? '#8f9a5a' : '#9fd6cf'; oq.fillRect(0, 0, CW, CH);
    oq.globalCompositeOperation = 'destination-out'; sfumaImmagine(oq, maschera, raggio(0.5), '#000'); sfumaImmagine(oq, maschera, raggio(0.5), '#000');   // resta solo vicino al bordo
    sq.globalCompositeOperation = 'source-atop'; sq.globalAlpha = 0.6; sq.drawImage(orlo, 0, 0); sq.globalAlpha = 1;
  }

  // ---- sfumature anche dove il canvas non ha «filter» (Safari, iPhone e iPad) ----
  // Lì si usa l'ombra del canvas, che sfuma ovunque: si disegna fuori dal foglio e si tiene solo l'ombra, riportata
  // al suo posto. L'ombra ha un colore solo, quindi ogni sfumatura ne dichiara uno (quello che sta disegnando)
  let conFiltro = () => typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
  let velo = null, orlato = null;
  function ombrata(c, img, raggio, colore, orlo = 0) {
    const via = c.canvas.width + img.width + 4 * raggio + 10;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.shadowColor = colore; c.shadowBlur = 2 * raggio; c.shadowOffsetX = via; c.shadowOffsetY = 0; c.drawImage(img, -via - orlo, -orlo); c.restore();
  }
  // il foglio finisce ma la mappa no: prima di sfumare si tirano in fuori i pixel dell'orlo, altrimenti lungo i bordi
  // lo strato si schiarisce e sotto spunta l'altro terreno (una riga attorno a ogni pezzo disegnato)
  function conOrlo(img, m) {
    const W = img.width, H = img.height;
    if (!orlato) orlato = document.createElement('canvas');
    orlato.width = W + 2 * m; orlato.height = H + 2 * m;
    const g = orlato.getContext('2d');
    for (const [sx, sw, dx, dw] of [[0, 1, 0, m], [0, W, m, W], [W - 1, 1, W + m, m]])
      for (const [sy, sh, dy, dh] of [[0, 1, 0, m], [0, H, m, H], [H - 1, 1, H + m, m]]) g.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    return orlato;
  }
  // un'immagine (grande quanto il foglio) sfumata; con «tinta» diventa tutta di quel colore
  function sfumaImmagine(c, img, raggio, colore, tinta) {
    const m = Math.ceil(2 * raggio) + 2;
    if (!conFiltro()) return ombrata(c, conOrlo(img, m), raggio, tinta || colore, m);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'blur(' + raggio.toFixed(1) + 'px)' + (tinta ? ' brightness(0)' : ''); c.drawImage(conOrlo(img, m), -m, -m); c.restore();
  }
  // per disegni fatti di tratti e riempimenti: si disegna sul foglio che torna, poi «aFuoco» lo riporta a posto
  function sfoca(c, raggio, colore) {
    if (conFiltro()) { c.filter = 'blur(' + raggio.toFixed(1) + 'px)'; return c; }
    if (!velo) velo = document.createElement('canvas');
    const m = Math.ceil(2 * raggio) + 2, W = c.canvas.width + 2 * m, H = c.canvas.height + 2 * m;
    if (velo.width !== W || velo.height !== H) { velo.width = W; velo.height = H; }
    const g = velo.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, velo.width, velo.height);
    const t = c.getTransform(); g.setTransform(t.a, t.b, t.c, t.d, t.e + m, t.f + m);
    for (const k of ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit']) g[k] = c[k];
    g.setLineDash(c.getLineDash());
    g.sfocatura = { c, raggio, colore, m };
    return g;
  }
  function aFuoco(g) {
    if (conFiltro()) { g.filter = 'none'; return g; }
    const { c, raggio, colore, m } = g.sfocatura;
    ombrata(c, g.canvas, raggio, colore, m); return c;
  }
  // i filtri di colore (le rocce ricolorate) rifatti punto per punto, con le formule dei filtri CSS
  function filtraColori(x, w, h, filtro) {
    const im = x.getImageData(0, 0, w, h), d = im.data;
    const passi = [...filtro.matchAll(/(\w+)\(([\d.]+)\)/g)].map(([, nome, v]) => [nome, +v]);
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      let r = d[i], g = d[i + 1], b = d[i + 2];
      for (const [nome, v] of passi) {
        if (nome === 'brightness') { r *= v; g *= v; b *= v; }
        else if (nome === 'contrast') { const q = 127.5 * (1 - v); r = r * v + q; g = g * v + q; b = b * v + q; }
        else if (nome === 'saturate') { const l = (0.213 * r + 0.715 * g + 0.072 * b) * (1 - v); r = l + r * v; g = l + g * v; b = l + b * v; }
        else if (nome === 'sepia') { const n = 1 - v, R = r * (0.393 + 0.607 * n) + g * (0.769 - 0.769 * n) + b * (0.189 - 0.189 * n), G = r * (0.349 - 0.349 * n) + g * (0.686 + 0.314 * n) + b * (0.168 - 0.168 * n), B = r * (0.272 - 0.272 * n) + g * (0.534 - 0.534 * n) + b * (0.131 + 0.869 * n); r = R; g = G; b = B; }
        r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    x.putImageData(im, 0, 0);
  }

  // ---- disegno ----
  let hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 8) & 255) / 255; };
  function sfumatura(col, k) { const n = parseInt(col.slice(1), 16), f = 1 + k; const m = v => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`; }
  // bordi morbidi: il terreno più diffuso fa da fondo, gli altri ci si posano sopra con contorni arrotondati, irregolari e sfumati.
  // I sentieri (terra, sabbia, ghiaia…) hanno anche un leggero bordo scuro. I pavimenti degli interni restano a caselle nette (stanze)
  const SENTIERI = ['terra', 'terra-chiara', 'sabbia', 'fango', 'ghiaia', 'ciottoli'];
  let eSentiero = id => id === 2 || id === 5 || id === 12 || id === 14 || (id >= 100 && SENTIERI.includes((texDi(id) || {}).id));
  let aCaselle = id => id === 0 || (!D.libera && (id === 3 || id === 4 || (id >= 100 && (texDi(id) || {}).tipo === 'interni')));   // senza caselle: tutto morbido
  // l'acqua non finisce di netto: riva bagnata fuori, bassofondo più chiaro dentro, contorno più tondo e sfumato
  let eLiquido = id => id === 6 || id === 8 || (id >= 100 && ['mare', 'acqua-bassa', 'lago', 'palude'].includes((texDi(id) || {}).id));
  function disegnaTerreno(c, z, ox, oy) {
    if (!D.libera && (D.morbido === false || (trascina && D.ter === P.ter && ['pennello', 'rett'].includes(trascina.tipo)))) return terrenoACaselle(c, z, ox, oy);   // mentre si dipinge: veloce
    const w = D.w, h = D.h, T0 = c.getTransform(), k = Math.hypot(T0.a, T0.b) || 1, CW = c.canvas.width, CH = c.canvas.height;
    const x0 = Math.max(0, Math.floor((-T0.e / k - ox) / z) - 2), y0 = Math.max(0, Math.floor((-T0.f / k - oy) / z) - 2);
    const x1 = Math.min(w, Math.ceil(((CW - T0.e) / k - ox) / z) + 2), y1 = Math.min(h, Math.ceil(((CH - T0.f) / k - oy) / z) + 2);
    const qui = new Set(); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) qui.add(D.ter[y * w + x]);
    if (qui.size <= 1) return terrenoACaselle(c, z, ox, oy);
    // quale terreno fa da fondo si decide sulla mappa intera: se lo decidesse il pezzo inquadrato, lo stesso punto
    // verrebbe disegnato in due modi diversi a seconda della vista, e i pezzi accostati non combacerebbero
    const conta = new Map(); for (let i = 0; i < w * h; i++) conta.set(D.ter[i], (conta.get(D.ter[i]) || 0) + 1);
    const morbidi = [...conta.keys()].filter(id => !aCaselle(id) && id !== 14)      /* l'ocra dipinta la disegna unisciStrade, con le strade */.sort((a, b) => (eSentiero(a) - eSentiero(b)) || (eLiquido(a) - eLiquido(b)) || conta.get(b) - conta.get(a));   // prima la terra, poi l'acqua, sopra i sentieri
    const fondo = conta.has(0) ? 0 : morbidi.length && !(eLiquido(morbidi[0]) && morbidi.length > 1) ? morbidi.shift() : 0;   // il vuoto resta vuoto
    terrenoACaselle(c, z, ox, oy, () => fondo, x0, y0, x1, y1);            // il fondo dappertutto
    const tela = () => { const o = document.createElement('canvas'); o.width = CW; o.height = CH; const q = o.getContext('2d'); q.setTransform(T0); return [o, q]; };
    const [strato, sq] = tela(), [maschera, mq] = tela();
    for (const id of morbidi) {
      if (!qui.has(id)) continue;
      sq.setTransform(1, 0, 0, 1, 0, 0); sq.globalCompositeOperation = 'source-over'; sq.clearRect(0, 0, CW, CH); sq.setTransform(T0);
      mq.setTransform(1, 0, 0, 1, 0, 0); mq.clearRect(0, 0, CW, CH); mq.setTransform(T0);
      terrenoACaselle(sq, z, ox, oy, (x, y) => id, x0, y0, x1, y1, (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && D.ter[Y * w + X] === id) return true; } return false; });
      const acqua = eLiquido(id), raggio = f => z * k * f;
      const mv = sfoca(mq, raggio(acqua ? 0.3 : 0.16), '#000'); mv.fillStyle = '#000'; mv.beginPath();
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (D.ter[y * w + x] === id) {
        const r = z * (acqua ? 0.86 + 0.08 * hash(x * 7, y * 3) : 0.74 + 0.2 * hash(x * 7, y * 3)), cx = ox + (x + 0.5 + (hash(x, y * 5) - 0.5) * 0.18) * z, cy = oy + (y + 0.5 + (hash(x * 3, y) - 0.5) * 0.18) * z;
        mv.moveTo(cx + r, cy); mv.arc(cx, cy, r, 0, 7);
      }
      mv.fill();
      // tra caselle vicine dello stesso terreno (anche in diagonale) si passa una fascia: una pennellata resta una linea, non una fila di tondi
      mv.strokeStyle = '#000'; mv.lineCap = 'round'; mv.lineWidth = z * (acqua ? 1.7 : 1.46); mv.beginPath();
      const centro = (x, y) => [ox + (x + 0.5 + (hash(x, y * 5) - 0.5) * 0.18) * z, oy + (y + 0.5 + (hash(x * 3, y) - 0.5) * 0.18) * z];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (D.ter[y * w + x] === id)
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && X < x1 && Y < y1 && D.ter[Y * w + X] === id) { mv.moveTo(...centro(x, y)); mv.lineTo(...centro(X, Y)); } }
      mv.stroke(); aFuoco(mv);
      if (eSentiero(id)) {                                                  // bordo scuro e sfumato attorno al sentiero
        c.save(); c.globalAlpha = 0.32; sfumaImmagine(c, maschera, raggio(0.22), '#000', '#000'); c.restore();
      }
      sq.setTransform(1, 0, 0, 1, 0, 0); sq.globalCompositeOperation = 'destination-in'; sq.drawImage(maschera, 0, 0);
      if (acqua) velaAcqua(c, sq, maschera, id, tela, raggio);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(strato, 0, 0); c.restore();
    }
    terrenoACaselle(c, z, ox, oy, null, x0, y0, x1, y1, (x, y) => aCaselle(D.ter[y * w + x]) && D.ter[y * w + x] !== 0);   // pavimenti a caselle sopra
  }
  // terreni «dipinti»: la trama si prepara una volta, senza cuciture (8×8 caselle), e si stende allineata alla mappa
  const DIPINTA = { 15: { base: '#d3bf93', chiaro: '#e4d4ac', scuro: '#b39766', ciuffi: 0 }, 16: { base: '#ece0c0', chiaro: '#f6eed6', scuro: '#d6c394', ciuffi: 0 }, 13: { base: '#7c9f46', chiaro: '#a0bd5a', scuro: '#557d37', ciuffi: 46 }, 14: { base: '#c69550', chiaro: '#e0b56c', scuro: '#a5773c', ciuffi: 0 } };
  const trame = new Map();
  function trama(c, id, z, ox, oy) {
    let t = trame.get(id);
    if (!t) {
      if (id === 4) { t = assiDiLegno(); trame.set(id, t); }
    }
    if (!t) {
      const d = DIPINTA[id], L = 768; t = document.createElement('canvas'); t.width = t.height = L; const q = t.getContext('2d');
      q.fillStyle = d.base; q.fillRect(0, 0, L, L);
      const ripeti = (x, y, r, f) => { for (const dx of [-L, 0, L]) for (const dy of [-L, 0, L]) if (x + dx > -r && x + dx < L + r && y + dy > -r && y + dy < L + r) f(x + dx, y + dy); };
      const P = 64, piccola = document.createElement('canvas'); piccola.width = piccola.height = P; const m = piccola.getContext('2d');
      for (let i = 0; i < 150; i++) {          // chiazze irregolari, chiare e scure
        const x = hash(i, id) * P, y = hash(id, i * 3) * P, r = 2 + hash(i * 5, i) * 6;
        m.globalAlpha = 0.16 + 0.16 * hash(i, 77); m.fillStyle = i % 2 ? d.chiaro : d.scuro;
        for (const dx of [-P, 0, P]) for (const dy of [-P, 0, P]) { m.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, v = r * (0.55 + 0.8 * hash(i * 11 + k, k)); m[k ? 'lineTo' : 'moveTo'](x + dx + Math.cos(a) * v, y + dy + Math.sin(a) * v * 0.7); } m.fill(); }
      }
      q.drawImage(piccola, 0, 0, L, L);
      q.lineCap = 'round';
      for (let i = 0; i < d.ciuffi; i++) {
        const x = hash(i * 7, 3) * L, y = hash(5, i * 9) * L;
        ripeti(x, y, 14, (X, Y) => { q.globalAlpha = 0.55; q.strokeStyle = i % 3 ? d.scuro : d.chiaro; q.lineWidth = 3; for (let k = -2; k <= 2; k++) { q.beginPath(); q.moveTo(X + k * 3, Y + 5); q.lineTo(X + k * 6, Y - 5 - 4 * hash(i, k + 9)); q.stroke(); } });
      }
      trame.set(id, t);
    }
    const p = c.createPattern(t, 'repeat'); p.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(z * 8 / t.width)); return p;
  }
  // pavimento di legno: quattro assi per casella, lunghe da una a tre caselle, ognuna col suo tono e le sue venature
  function assiDiLegno() {
    const L = 768, A = 24, t = document.createElement('canvas'); t.width = t.height = L; const q = t.getContext('2d');
    const toni = ['#8d6844', '#96704a', '#87623f', '#9b7650', '#82603f'];
    for (let r = 0; r < L / A; r++) {
      const y = r * A, inizio = Math.floor(hash(r, 41) * L);
      for (let x = 0, i = 0; x < L; i++) {
        let l = Math.floor(96 + hash(r * 13 + i, 7) * 190); if (L - x - l < 96) l = L - x;
        for (const dx of [inizio + x, inizio + x - L]) {
          q.save(); q.translate(dx, y); q.beginPath(); q.rect(0, 0, l, A); q.clip();
          q.fillStyle = toni[Math.floor(hash(r + 3, i * 11) * toni.length)]; q.fillRect(0, 0, l, A);
          q.lineCap = 'round';
          for (let v = 0; v < 4; v++) {
            const vy = 4 + hash(r * 5 + v, i) * (A - 8), vx = hash(i + v, r) * l * 0.6, vl = l * (0.2 + 0.5 * hash(v, r + i));
            q.strokeStyle = v % 2 ? 'rgba(255,220,170,.13)' : 'rgba(55,30,12,.2)'; q.lineWidth = 1.5;
            q.beginPath(); q.moveTo(vx, vy); q.quadraticCurveTo(vx + vl / 2, vy + (hash(v, i) - 0.5) * 6, vx + vl, vy); q.stroke();
          }
          if (hash(r, i * 29) > 0.82) { q.fillStyle = 'rgba(60,35,15,.35)'; q.beginPath(); q.ellipse(l * (0.2 + 0.6 * hash(i, r * 7)), A / 2, 5, 2.6, 0, 0, 7); q.fill(); }
          q.fillStyle = 'rgba(255,225,180,.16)'; q.fillRect(0, 1.5, l, 1.5);
          q.fillStyle = 'rgba(45,24,10,.5)'; q.fillRect(0, 0, l, 1.5); q.fillRect(0, 0, 2, A);
          q.restore();
        }
        x += l;
      }
    }
    return t;
  }
  function miniatura(id) {
    const t = document.createElement('canvas'); t.width = t.height = 96; const m = t.getContext('2d'); m.fillStyle = trama(m, id, 24, 0, 0); m.fillRect(0, 0, 96, 96); return t.toDataURL();
  }
  // il terreno a caselle: idDi sceglie cosa disegnare in una casella (di solito il suo terreno), filtro quali caselle
  function terrenoACaselle(c, z, ox, oy, idDi, xa = 0, ya = 0, xb = D.w, yb = D.h, filtro) {
    const w = D.w, motivi = {};
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      if (filtro && !filtro(x, y)) continue;
      const id = idDi ? idDi(x, y) : D.ter[y * w + x];
      if (id >= 100) { const t = texDi(id), im = t && immagine(t.file); if (im && im.complete && im.naturalWidth) { const k = t.scala || 3, sw = im.naturalWidth / k, sh = im.naturalHeight / k; c.drawImage(im, (x % k) * sw, (y % k) * sh, sw, sh, ox + x * z, oy + y * z, z + 0.6, z + 0.6); } else { c.fillStyle = '#8c8577'; c.fillRect(ox + x * z, oy + y * z, z + 0.6, z + 0.6); } continue; }
      if (DIPINTA[id] || id === 4 && !D.libera) { c.fillStyle = motivi[id] || (motivi[id] = trama(c, id, z, ox, oy)); c.fillRect(ox + x * z, oy + y * z, z + 0.6, z + 0.6); continue; }
      const col = colTerreno(id);
      if (!col) continue;
      const px = ox + x * z, py = oy + y * z, r = hash(x, y);
      c.fillStyle = D.libera || id === 6 ? col : sfumatura(col, (r - 0.5) * 0.04); c.fillRect(px, py, z + 0.6, z + 0.6);
      c.save(); c.lineWidth = Math.max(1, z / 28);
      if (D.libera && (id === 3 || id === 4) || D.esa && id === 3) { /* niente piastrelle né assi: farebbero i quadrati */ }
      else if (id === 3) { c.strokeStyle = 'rgba(40,40,50,.35)'; c.strokeRect(px + z * 0.04, py + z * 0.04, z * 0.92, z * 0.92); }
      else if (id === 1 || id === 8) { c.strokeStyle = id === 1 ? 'rgba(30,70,20,.5)' : 'rgba(30,45,20,.5)'; for (let i = 0; i < 4; i++) { const bx = px + hash(x + i, y * 3) * z, by = py + (0.3 + hash(x * 5, y + i) * 0.6) * z; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + z * 0.05, by - z * 0.14); c.stroke(); } }
      else if (id === 6) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(px + z * (0.25 + r * 0.4), py + z * 0.55, z * 0.18, 3.4, 6); c.stroke(); }
      else if (id === 5 || id === 2) { c.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 3; i++) c.fillRect(px + hash(x + i, y) * z * 0.9, py + hash(x, y + i * 7) * z * 0.9, Math.max(1, z / 22), Math.max(1, z / 22)); }
      else if (id === 11) { c.strokeStyle = 'rgba(90,70,20,.45)'; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(px + z * i / 4, py); c.lineTo(px + z * i / 4, py + z); c.stroke(); } }
      else if (id === 10) { c.strokeStyle = 'rgba(120,90,40,.25)'; c.beginPath(); c.moveTo(px + z * r, py); c.lineTo(px + z * (1 - r), py + z); c.stroke(); }
      c.restore();
    }
  }
  const TETTI = ['#9a4a3a', '#7a5a3a', '#6a6f7a', '#8a6a2f', '#5a7a5a'];
  // edifici e recinti: disegnati dal codice, di misura libera (cw × ch caselle, ruotabili). d(c, w, h, o): w e h in pixel, centro in (0,0)
  let tetto = (c, w, h, col, z) => {
    c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(-w / 2, -h / 2, w, h / 2); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-w / 2, 0, w, h / 2);
    c.strokeStyle = 'rgba(30,20,15,.8)'; c.lineWidth = Math.max(1.5, z * 0.07); c.strokeRect(-w / 2, -h / 2, w, h); c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(w / 2, 0); c.stroke();
  };
  let tondo = (c, r, f, z) => { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = f; c.fill(); c.strokeStyle = 'rgba(30,20,15,.8)'; c.lineWidth = Math.max(1.5, z * 0.07); c.stroke(); };
  const EDIF = {
    casa: { nome: 'Abitazione', cw: 4, ch: 3, d: (c, w, h, o, z) => tetto(c, w, h, o.col || TETTI[0], z) },
    taverna: { nome: 'Taverna', cw: 7, ch: 5, d(c, w, h, o, z) { tetto(c, w, h, o.col || '#7a3f2a', z); c.fillStyle = '#3a2a22'; c.fillRect(w * 0.28, -h * 0.38, w * 0.1, h * 0.16); c.fillStyle = '#d6b04c'; c.fillRect(-w * 0.08, h * 0.5 - z * 0.05, w * 0.16, z * 0.3); } },
    chiesa: { nome: 'Chiesa', cw: 8, ch: 5, d(c, w, h, o, z) { tetto(c, w * 0.78, h * 0.55, o.col || '#7a7f8a', z); c.save(); c.translate(-w * 0.05, 0); tetto(c, w * 0.3, h, o.col || '#7a7f8a', z); c.restore(); c.save(); c.translate(-w * 0.5 + w * 0.08, 0); c.fillStyle = '#9a9aa2'; c.fillRect(-w * 0.08, -h * 0.2, w * 0.16, h * 0.4); c.strokeStyle = '#333'; c.lineWidth = Math.max(1, z * 0.05); c.strokeRect(-w * 0.08, -h * 0.2, w * 0.16, h * 0.4); c.restore(); } },
    fienile: { nome: 'Fienile', cw: 6, ch: 5, d(c, w, h, o, z) { tetto(c, w, h, o.col || '#b9984a', z); c.strokeStyle = 'rgba(70,45,10,.7)'; c.lineWidth = Math.max(1, z * 0.06); c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, h / 2); c.moveTo(w / 2, -h / 2); c.lineTo(-w / 2, h / 2); c.stroke(); } },
    stalla: { nome: 'Stalla', cw: 6, ch: 4, d(c, w, h, o, z) { tetto(c, w, h, o.col || '#6e5236', z); c.strokeStyle = 'rgba(20,10,5,.6)'; c.lineWidth = Math.max(1, z * 0.05); for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(-w / 2 + w * i / 4, -h / 2); c.lineTo(-w / 2 + w * i / 4, h / 2); c.stroke(); } } },
    mulino: { nome: 'Mulino', cw: 5, ch: 5, d(c, w, h, o, z) { tetto(c, w * 0.55, h * 0.55, o.col || '#8a7a5a', z); c.strokeStyle = '#4a3a22'; c.lineWidth = Math.max(2, z * 0.12); const L = Math.min(w, h) * 0.5; for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * L, Math.sin(a) * L); c.stroke(); } c.beginPath(); c.arc(0, 0, z * 0.12, 0, 7); c.fillStyle = '#2a1a10'; c.fill(); } },
    torre: { nome: 'Torre', cw: 3, ch: 3, d(c, w, h, o, z) { tondo(c, Math.min(w, h) / 2, '#8d8d92', z); c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.32, 0, 7); c.fillStyle = '#6a6a70'; c.fill(); c.setLineDash([z * 0.2, z * 0.15]); c.strokeStyle = '#3a3a40'; c.lineWidth = Math.max(1, z * 0.07); c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.42, 0, 7); c.stroke(); c.setLineDash([]); } },
    'casa-libera': { nome: 'Casa su misura', cw: 4, ch: 4, d(c, w, h, o, z) { if (o.pts) c.drawImage(tettoDi(o, z * (o.s || 1)), -w / 2, -h / 2, w, h); } },
    bancarella: { nome: 'Bancarella', cw: 2, ch: 1.5, d(c, w, h, o, z) { c.fillStyle = '#7a5530'; c.fillRect(-w / 2, -h / 2, w, h); const n = 4; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#f0e6d2' : o.col || '#b9473f'; c.fillRect(-w / 2 + w * i / n, -h / 2, w / n, h * 0.7); } c.strokeStyle = 'rgba(30,20,15,.8)'; c.lineWidth = Math.max(1, z * 0.05); c.strokeRect(-w / 2, -h / 2, w, h); } },
    fontana: { nome: 'Fontana', cw: 3, ch: 3, d(c, w, h, o, z) { tondo(c, Math.min(w, h) / 2, '#b5b5ba', z); c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.37, 0, 7); c.fillStyle = '#4f86b8'; c.fill(); c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.1, 0, 7); c.fillStyle = '#d8d8dc'; c.fill(); } },
    recinto: { nome: 'Recinto', cw: 6, ch: 4, d(c, w, h, o, z) { c.strokeStyle = '#6e4a26'; c.lineWidth = Math.max(2, z * 0.1); c.strokeRect(-w / 2, -h / 2, w, h); c.fillStyle = '#4e3118'; const n = Math.max(2, Math.round(w / z / 0.8)), m = Math.max(2, Math.round(h / z / 0.8)); const post = (x, y) => { c.beginPath(); c.arc(x, y, Math.max(1.5, z * 0.09), 0, 7); c.fill(); }; for (let i = 0; i <= n; i++) { post(-w / 2 + w * i / n, -h / 2); post(-w / 2 + w * i / n, h / 2); } for (let j = 1; j < m; j++) { post(-w / 2, -h / 2 + h * j / m); post(w / 2, -h / 2 + h * j / m); } } },
    cimitero: { nome: 'Cimitero', cw: 8, ch: 6, d(c, w, h, o, z) { c.fillStyle = 'rgba(70,95,60,.85)'; c.fillRect(-w / 2, -h / 2, w, h); c.strokeStyle = '#2a2a30'; c.lineWidth = Math.max(2, z * 0.09); c.strokeRect(-w / 2, -h / 2, w, h); const nx = Math.max(2, Math.floor(w / z / 1.3)), ny = Math.max(1, Math.floor(h / z / 1.5)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = -w / 2 + w * (i + 0.5) / nx, y = -h / 2 + h * (j + 0.5) / ny; c.fillStyle = '#9a9aa2'; c.fillRect(x - z * 0.17, y - z * 0.22, z * 0.34, z * 0.4); c.strokeStyle = '#3a3a40'; c.lineWidth = Math.max(1, z * 0.04); c.strokeRect(x - z * 0.17, y - z * 0.22, z * 0.34, z * 0.4); } } },
    orto: { nome: 'Orto', cw: 4, ch: 2.5, d(c, w, h, o, z) { c.fillStyle = '#6b4a2f'; c.fillRect(-w / 2, -h / 2, w, h); c.strokeStyle = '#4e8a3a'; c.lineWidth = Math.max(2, z * 0.12); c.setLineDash([z * 0.18, z * 0.16]); const n = Math.max(2, Math.round(h / z / 0.5)); for (let j = 0; j < n; j++) { const y = -h / 2 + h * (j + 0.5) / n; c.beginPath(); c.moveTo(-w / 2 + z * 0.1, y); c.lineTo(w / 2 - z * 0.1, y); c.stroke(); } c.setLineDash([]); c.strokeStyle = '#3b2410'; c.lineWidth = Math.max(1, z * 0.05); c.strokeRect(-w / 2, -h / 2, w, h); } }
  };
  function edificio(c, z, o, k) {
    const e = EDIF[o.t] || EDIF.casa, w = (o.cw || e.cw) * (o.s || 1) * z, h = (o.ch || e.ch) * (o.s || 1) * z;
    if (!o.ombra) { c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = z * 0.2 * k; c.shadowOffsetY = z * 0.08 * k; }
    e.d(c, w, h, o, z); c.shadowColor = 'transparent';
  }
  // ---- casa su misura, colori, strati, composizioni e pennelli d'ambiente (map-maker-forme.js) ----
  let immagineDi = id => { const k = catalogo.find(q => q.id === id); return k ? immagine(k.file) : null; };
  let tettoDi = (o, z) => { const t = window.LibreForme.tetto(o, immagineDi, z); return o.strato ? window.LibreForme.veste(t, t.chiave, o) : t; };
  // i muri di una casa su misura: il contorno della pianta, girato e ingrandito con lei (al tavolo fermano vista e luce)
  let muriCase = (p = P) => p.ogg.filter(o => o.t === 'casa-libera' && o.muri && !nascosto(p, o)).flatMap(o => {
    const a = (o.r || 0) * Math.PI / 180, k = o.s || 1, q = o.pts.map(([x, y]) => [+(o.x + (x * Math.cos(a) - y * Math.sin(a)) * k).toFixed(3), +(o.y + (x * Math.sin(a) + y * Math.cos(a)) * k).toFixed(3)]);
    return q.map(([x, y], i) => ({ x1: x, y1: y, x2: q[(i + 1) % q.length][0], y2: q[(i + 1) % q.length][1] }));
  });
  let nellaCasa = (o, p) => { const a = -(o.r || 0) * Math.PI / 180, k = o.s || 1, x = p.x - o.x, y = p.y - o.y; return window.LibreForme.dentro(o.pts, (x * Math.cos(a) - y * Math.sin(a)) / k, (x * Math.sin(a) + y * Math.cos(a)) / k); };
  const casaOpz = { tetto: 'ardesia', camini: 1, muri: true };
  let bozza = null;                                        // gli angoli già messi della casa che si sta disegnando
  let angoloCasa = p => { const n = P.libera ? 2 : 1; return [Math.max(0, Math.min(P.w, Math.round(p.x * n) / n)), Math.max(0, Math.min(P.h, Math.round(p.y * n) / n))]; };
  // il prossimo angolo sta sempre in orizzontale o in verticale rispetto a quello prima
  let drittoDa = (a, b) => Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]];
  function faiCasa(pts) {
    const q = window.LibreForme.chiudiPianta(pts); if (!q) { avviso(T('La pianta si incrocia o è troppo piccola: ridisegnala.')); return false; }
    const xs = q.map(v => v[0]), ys = q.map(v => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    punto(); P.ogg.push({ t: 'casa-libera', x, y, s: 1, r: 0, cw: x1 - x0, ch: y1 - y0, pts: q.map(([a, b]) => [+(a - x).toFixed(3), +(b - y).toFixed(3)]), ...casaOpz, liv: 3 });
    bozza = null; strum = 'seleziona'; piu = []; sel = { k: 'ogg', i: P.ogg.length - 1 }; salvaAuto(); aggiornaUI(); ridisegna(); return true;
  }
  function chiudiCasa() { if (bozza && bozza.length >= 3) faiCasa(bozza); else avviso(T('Servono almeno tre angoli.')); }
  function toglieAngolo() { if (!bozza) return; bozza.pop(); if (!bozza.length) bozza = null; aggiornaUI(); ridisegna(); }
  // un clic con «Casa»: aggiunge un angolo; sul primo richiude
  function puntoCasa(p) {
    const q = angoloCasa(p); if (!bozza) { bozza = [q]; return; }
    const a = bozza[bozza.length - 1];
    if (bozza.length >= 3 && Math.hypot(p.x - bozza[0][0], p.y - bozza[0][1]) <= Math.max(0.4, 14 / vista.z)) return chiudiCasa();
    const b = drittoDa(a, q); if (b[0] !== a[0] || b[1] !== a[1]) bozza.push(b);
  }
  function disegnaBozza() {
    if (strum !== 'casa') return;
    const a = trascina && trascina.tipo === 'casa' && trascina.mosso ? [trascina.da, [trascina.a[0], trascina.da[1]], trascina.a, [trascina.da[0], trascina.a[1]]] : bozza;
    if (!a) return;
    const { x: ox, y: oy, z } = vista, pts = [...a];
    if (bozza && !(trascina && trascina.mosso) && puntatore) pts.push(drittoDa(pts[pts.length - 1], angoloCasa(puntatore)));
    ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = '#8f74ff'; ctx.fillStyle = 'rgba(124,92,255,.2)';
    ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](ox + x * z, oy + y * z)); if (trascina && trascina.mosso) ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; a.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, i ? 4 : 8, 0, 7); ctx.fill(); ctx.stroke(); });
    ctx.restore();
  }
  function composizione(id, p) {
    const c = window.LibreForme.COMPOSIZIONI.find(q => q[0] === id); if (!c) return;
    const x = passo(p.x, 2), y = passo(p.y, 2), messi = c[2].filter(([t]) => catalogo.some(k => k.id === t)).map(([t, dx, dy, r = 0, s = 1, lv]) => ({ t, x: +(x + dx).toFixed(2), y: +(y + dy).toFixed(2), s, r, ...(lv === undefined ? {} : { liv: lv }) }));
    if (!messi.length) return;
    punto(); P.ogg.push(...messi); strum = 'seleziona'; sel = null; piu = messi.map(o => ({ k: 'ogg', o })); salvaAuto();
  }
  // pennello d'ambiente: una maglia fissa di posti, ognuno con la sua scelta; ripassando non si accumula
  const amb = { id: 'bosco', raggio: 2 };
  let pesca = lista => { let r = Math.random() * lista.reduce((n, q) => n + q[1], 0); for (const q of lista) if ((r -= q[1]) <= 0) return q; return lista[lista.length - 1]; };
  function spargi(t, p) {
    const A = window.LibreForme.AMBIENTI.find(q => q.id === amb.id), R = amb.raggio, vie = campioniVie(), lim = [...P.muri, ...P.porte, ...muriCase()];
    const c_e = lista => lista.filter(([id]) => catalogo.some(k => k.id === id));
    for (const [lista, passoQ, quanto, terra] of [[c_e(A.grandi), A.passo, 0.85, false], [c_e(A.terra), 0.9, 0.3, true]]) {
      if (!lista.length) continue;
      for (let j = Math.floor((p.y - R) / passoQ); j <= (p.y + R) / passoQ; j++) for (let i = Math.floor((p.x - R) / passoQ); i <= (p.x + R) / passoQ; i++) {
        const k = (terra ? 't' : 'g') + i + ',' + j; if (t.visti.has(k)) continue;
        const x = (i + 0.5 + (hash(i, j) - 0.5) * 0.8) * passoQ, y = (j + 0.5 + (hash(j + 31, i) - 0.5) * 0.8) * passoQ;
        if (Math.hypot(x - p.x, y - p.y) > R) continue;
        t.visti.add(k);
        if (Math.random() > quanto || x < 0 || y < 0 || x > P.w || y > P.h || api.eAcqua(P, terA(P, x, y)) && amb.id !== 'palude' || suVia(vie, x, y)) continue;
        const [id, , largo] = pesca(lista), cat = catalogo.find(q => q.id === id), o = { t: id, x: +x.toFixed(2), y: +y.toFixed(2), s: +(largo / cat.w * (0.8 + Math.random() * 0.4)).toFixed(2), r: Math.round(Math.random() * 360), ...(terra ? { liv: 0 } : {}) };
        if (lim.some(m => distSeg(o, m) < 0.5) || P.ogg.some(q => q.t === 'casa-libera' && nellaCasa(q, o))) continue;
        if (!terra && P.ogg.some(q => liv(q) === 1 && Math.hypot(q.x - x, q.y - y) < (larghezza(q) + larghezza(o)) * 0.3)) continue;
        P.ogg.push(o);
      }
    }
    salvaAuto();
  }
  // colori e strati dell'oggetto scelto
  function vestiOgg(k, v) { cambiaOgg(o => { if (v) o[k] = v; else delete o[k]; }); }
  function sceltaVeste(o) {
    const F = window.LibreForme, fila2 = (nome, voci, qui, fn) => el('div', { class: 'mmVeste' }, el('small', { text: T(nome) }), el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T(nome) }, voci.map(([id, n]) => el('button', { type: 'button', class: (qui || '') === id ? 'attivo' : '', 'aria-pressed': String((qui || '') === id), onclick: () => fn(id), text: T(n) }))));
    const out = [], casa = o.t === 'casa-libera', colori = F.coloriDi(o.t);
    if (casa) out.push(fila2('Tetto', F.TETTI.map(t => [t[0], t[1]]), o.tetto, v => vestiOgg('tetto', v)),
      fila2('Camini', [['0', 'Nessuno'], ['1', 'Uno'], ['2', 'Due']], String(o.camini || 0), v => cambiaOgg(q => { q.camini = +v; })),
      el('label', { class: 'mmPic', title: T('Al tavolo il contorno della casa ferma la vista e la luce') }, el('input', { type: 'checkbox', ...(o.muri ? { checked: '' } : {}), onchange: e => cambiaOgg(q => { q.muri = e.target.checked; }) }), T('Fa da muro')));
    if (colori.length) out.push(fila2('Colore', [['', 'Originale'], ...colori.map(c => [c[0], c[1]])], o.tinta, v => vestiOgg('tinta', v)));
    if (casa || catalogo.some(k => k.id === o.t)) out.push(fila2('Sopra', [['', 'Niente'], ...F.STRATI], o.strato, v => vestiOgg('strato', v)));
    return out;
  }

  // livelli di altezza: 0 Suolo, 1 Basso (quello di partenza), 2 Medio, 3 Alto. Terreno e Basso stanno sotto i muri, Medio e Alto sopra
  const LIVELLI = ['Suolo', 'Basso', 'Medio', 'Alto'];
  let liv = o => o.liv === undefined ? 1 : o.liv;
  let nascosto = (p, o) => (p.nascosti || []).includes(liv(o));
  let inOrdine = p => p.ogg.map((o, i) => i).sort((a, b) => liv(p.ogg[a]) - liv(p.ogg[b]) || a - b);   // ordine di disegno
  function ombraPortata(c, z, o, k) {                    // ombra morbida verso il basso a destra (luce da alto-sinistra), più lunga quanto più è alto
    const l = Math.max(1, liv(o)), d = z * (0.06 + 0.1 * l) * k * 1.41, so = versoOmbra(o), m = Math.hypot(so.x, so.y) || 1;
    c.shadowColor = `rgba(0,0,0,${(0.55 * (0.4 + 0.6 * so.f)).toFixed(2)})`; c.shadowBlur = z * (0.12 + 0.08 * l) * k; c.shadowOffsetX = d * so.x / m; c.shadowOffsetY = d * so.y / m;
  }
  // con le ombre accese l'oggetto si disegna due volte: l'ombra del sole, accorciata, e una stretta alla base che lo appoggia a terra
  function appoggiata(c, z, o, cat, k, disegna) {
    if (D.ombre && !o.ombra && !['Alberi', 'Piante', 'Luci'].includes(cat.cat) && !SENZA_OMBRA.includes(cat.id)) {
      if (!mobile(cat)) { c.shadowOffsetX *= 0.9; c.shadowOffsetY *= 0.9; disegna(); }
      // sotto il tetto non c'è sole: senza un'ombra d'ambiente, chi è lontano dalle fiamme sembra appoggiato sopra il disegno
      if (alChiuso(o.x, o.y)) { const d = z * (altezza(o, cat) >= 0.15 ? 0.1 : 0.07) * k; c.shadowColor = 'rgba(20,8,0,.45)'; c.shadowBlur = z * 0.06 * k; c.shadowOffsetX = d; c.shadowOffsetY = d; disegna(); }
      c.shadowColor = `rgba(25,10,0,${Math.min(0.9, D.ombre * 1.1).toFixed(2)})`; c.shadowBlur = z * 0.05 * k; c.shadowOffsetX = z * 0.015 * k; c.shadowOffsetY = z * 0.02 * k;
    }
    disegna();
  }
  function disegnaOggetti(c, z, ox, oy, livelli) {
    const t = c.getTransform(), k = Math.hypot(t.a, t.b) || 1;   // le ombre non seguono la trasformazione: vanno scalate a mano
    for (const i of inOrdine(D)) {
      const o = D.ogg[i]; if (!livelli.includes(liv(o)) || nascosto(D, o)) continue;
      const def = OGG[o.t], cat = catalogo.find(q => q.id === o.t);
      c.save(); c.translate(ox + o.x * z, oy + o.y * z); c.rotate((o.r || 0) * Math.PI / 180);
      if (o.ombra) ombraPortata(c, z, o, k); else ombraDiffusa(c, z, cat, k, o);
      if (EDIF[o.t]) { edificio(c, z, o, k); c.restore(); continue; }
      const lato = ((def ? def.w : cat ? cat.w : 1) * (o.s || 1));
      if (def) { c.scale(z * lato, z * lato); if (!o.ombra && !RILIEVI[o.t]) { c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = z * 0.12 * k; c.shadowOffsetY = z * 0.05 * k; } def.d(c, o); }
      else if (cat) { const im = immagine(cat.file); if (im.complete && im.naturalWidth) { const hh = lato * im.naturalHeight / im.naturalWidth, veste = window.LibreForme.veste(im, cat.id, o); appoggiata(c, z, o, cat, k, () => c.drawImage(veste, -lato * z / 2, -hh * z / 2, lato * z, hh * z)); } }
      c.restore();
    }
  }
  // ---- linee disegnate a mano: scogliere (dislivelli), fiumi e strade. Sono solo grafica ----
  const LINEE = ['scogliere', 'tracciati', 'zone', 'pavimenti'];
  const FORME = ['stanza', 'poligono', 'grotta', 'cunicolo', 'colonna', 'gradini'];
  const STILI_SCOGLIERA = ['massi', 'parete', 'pendio'];
  // colore della roccia: il masso di partenza, il filtro che lo schiarisce e il fondo tra un masso e l'altro
  const ROCCE = { grigia: { toni: ['#85858a', '#a9a8a8', '#55555c'], nome: 'Grigia', file: ['roccia-grigia', 'roccia-scura', 'masso'], filtro: '', fondo: '#4c4d50' }, bianca: { toni: ['#c4bcae', '#e3ddd0', '#8f877c'], nome: 'Chiara', file: ['roccia-grigia', 'masso'], filtro: 'brightness(1.5) saturate(.35) contrast(.95)', fondo: '#8d8a82' }, bruna: { toni: ['#8a6b4c', '#ac8d68', '#57402c'], nome: 'Bruna', file: ['roccia-marrone', 'masso'], filtro: 'sepia(.65) saturate(1.25) brightness(.95)', fondo: '#4a3826' }, muschio: { toni: ['#6f7462', '#919579', '#44493a'], nome: 'Muschio', file: ['roccia-muschiosa', 'roccia-grigia'], filtro: '', fondo: '#39422f' }, terra: { toni: ['#7a5a3a', '#96744c', '#4b3521'], nome: 'Terra', file: ['roccia-marrone'], filtro: 'sepia(.55) saturate(1.3) brightness(.72)', fondo: '#3b2a1a' } };
  // la linea tracciata diventa una curva morbida, a passi di «passo» caselle, col lato basso a destra del verso di percorrenza
  function curva(q, passo = 0.08) {
    let pts = q.pts.map(([x, y]) => ({ x, y }));
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
    // di base la parete guarda fuori da una zona chiusa, e verso il basso dello schermo per una linea aperta (luce dall'alto)
    const gira = q.tipo ? false : q.chiusa ? area > 0 : pts[pts.length - 1].x < pts[0].x;
    if (gira !== !!q.inv) pts.reverse();
    const n = pts.length, P2 = i => q.chiusa ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))], out = [];
    for (let i = 0; i < (q.chiusa ? n : n - 1); i++) {
      const a = P2(i - 1), b = P2(i), c = P2(i + 1), d = P2(i + 2), k = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / passo));
      for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t, f = v => q.dritto || ['stanza', 'poligono', 'gradini', 'colonna'].includes(q.tipo) ? b[v] + (c[v] - b[v]) * t : 0.5 * (2 * b[v] + (c[v] - a[v]) * t + (2 * a[v] - 5 * b[v] + 4 * c[v] - d[v]) * t2 + (3 * b[v] - a[v] - 3 * c[v] + d[v]) * t3); out.push({ x: f('x'), y: f('y') }); }
    }
    out.push(q.chiusa ? out[0] : pts[n - 1]);
    let u = 0;
    return out.map((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (i) u += Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y); return { x: p.x, y: p.y, tx: (b.x - a.x) / L, ty: (b.y - a.y) / L, u }; });
  }
  // le immagini ricolorate si preparano una volta sola (un filtro a ogni disegno sarebbe lento)
  const tinte = new Map();
  function ricolora(im, filtro) {
    if (!filtro) return im;
    const k = im.src + filtro; let t = tinte.get(k);
    if (!t) { t = document.createElement('canvas'); t.width = im.naturalWidth; t.height = im.naturalHeight; const x = t.getContext('2d'); if (conFiltro()) x.filter = filtro; x.drawImage(im, 0, 0); if (!conFiltro()) filtraColori(x, t.width, t.height, filtro); tinte.set(k, t); }
    return t;
  }
  // il punto della curva alla distanza u (in caselle) dall'inizio
  function lungoCurva(l, u, da = 0) {
    let i = da; while (i < l.length - 2 && l[i + 1].u < u) i++;
    const a = l[i], b = l[i + 1], t = (u - a.u) / (b.u - a.u || 1);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx: a.tx, ty: a.ty, i };
  }
  // un'immagine del catalogo posata in (x, y), larga d caselle
  function posa(c, z, ox, oy, im, x, y, d, ang) {
    const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height; if (!w) return;
    c.save(); c.translate(ox + x * z, oy + y * z); c.rotate(ang); c.drawImage(im, -d * z / 2, -d * z * h / w / 2, d * z, d * z * h / w); c.restore();
  }
  // scogliera a massi: rocce di misure diverse lungo il ciglio, un fondo scuro tra l'una e l'altra, l'ombra ai piedi e ciuffi d'erba sopra
  function massi(c, z, ox, oy, q, l, traccia) {
    const r = ROCCE[q.roccia] || ROCCE.grigia, w = q.largo || 1.4, lungo = l[l.length - 1].u;
    const pietre = r.file.map(n => immagine('risorse/mappe/rocce/' + n + '.webp'));
    const capo = u => q.chiusa ? 1 : Math.min(1, 0.4 + Math.min(u, lungo - u) / 1.5);
    const p01 = q.pend === undefined ? 0.7 : q.pend, faccia = w * (1.45 - 0.8 * p01);       // più è ripida, più la parete è stretta e l'ombra netta
    c = sfoca(c, z * w * (0.26 - 0.14 * p01), '#000'); traccia(faccia + w * 0.12, w * 0.6, `rgba(0,0,0,${(0.22 + 0.33 * p01).toFixed(2)})`, c); c = aFuoco(c);
    c.globalAlpha = 0.45 + 0.55 * p01; c.lineCap = 'butt'; c = sfoca(c, z * w * 0.2 * (1 - p01), r.fondo); traccia(faccia * 0.42, faccia * 0.8, r.fondo, c); c = aFuoco(c); c.globalAlpha = 1; c.lineCap = 'round';
    if (!pietre.every(im => im.complete && im.naturalWidth)) return;
    const seme = hash(Math.round(q.pts[0][0] * 7), Math.round(q.pts[0][1] * 13)) * 1000 | 0;
    const caso = (i, k) => hash(seme + i * 31 + k, i * 17 - k * 5);
    // dal piede al ciglio: in basso scure, in cima chiare, così si legge l'altezza
    for (const [giro, passo, dist, misura, luce] of [[0, 0.36, 0.82, 0.62, 0.62], [1, 0.36, 0.45, 0.68, 0.84], [2, 0.42, 0.06, 0.52, 1.08]]) {
      const tinte3 = pietre.map(im => ricolora(im, `${r.filtro} brightness(${luce})`.trim()));
      let j = 0;
      for (let u = giro * 0.17, n = 0; u < lungo && n < 3000; n++) {
        const p = lungoCurva(l, u, j); j = p.i;
        const k = capo(u), d = (faccia * dist + w * (caso(n, giro) - 0.5) * 0.2) * k, m = w * misura * (0.7 + 0.75 * caso(n, giro + 3)) * k;
        posa(c, z, ox, oy, tinte3[Math.floor(caso(n, giro + 5) * tinte3.length) % tinte3.length], p.x - p.ty * d, p.y + p.tx * d, m, (caso(n, giro + 7) - 0.5) * 0.9);
        u += w * passo * (0.75 + 0.5 * caso(n, giro + 9)) * (giro < 2 ? 1 + (1 - p01) * 1.6 : 1);
      }
    }
    if (q.erba) ciuffi(c, z, ox, oy, l, () => -0.04, 0.55, 0.62, seme);
  }
  // parete di roccia: una fascia di pietra continua, a lastroni irregolari, col ciglio frastagliato e l'ombra al piede
  function parete(c, z, ox, oy, q, l, traccia) {
    const r = ROCCE[q.roccia] || ROCCE.grigia, [base, luce, buio] = r.toni, w = q.largo || 1.4, p01 = q.pend ?? 0.7, faccia = w * (1.3 - 0.7 * p01), lungo = l[l.length - 1].u;
    const seme = hash(Math.round(q.pts[0][0] * 7), Math.round(q.pts[0][1] * 13)) * 1000 | 0;
    const onda = (u, passo, k) => { const n = Math.floor(u / passo), t = u / passo - n, a = hash(seme + k, n), b = hash(seme + k, n + 1); return a + (b - a) * t - 0.5; };
    const capo = u => q.chiusa ? 1 : Math.min(1, 0.3 + Math.min(u, lungo - u) / 1.3);
    const punto = (u, d, j = 0) => { const p = lungoCurva(l, u, j); return [ox + (p.x - p.ty * d) * z, oy + (p.y + p.tx * d) * z]; };
    // ciglio e piede a spigoli vivi: sporgenze e rientranze, non un'onda morbida
    const ciglio = u => -0.1 + onda(u, 0.7, 1) * 0.26 + onda(u, 0.23, 2) * 0.16;
    const piede = u => Math.max(0.22 * faccia, faccia * (1 + onda(u, 1.9, 3) * 0.9 + onda(u, 0.55, 4) * 0.55) + onda(u, 0.21, 5) * 0.34 * Math.min(1, w)) * capo(u);
    const sagoma = (extra) => { const su = [], giu = []; for (let u = 0; ; u += 0.11) { const v = Math.min(u, lungo); su.push(punto(v, ciglio(v))); giu.unshift(punto(v, piede(v) + extra)); if (u >= lungo) break; } c.beginPath(); [...su, ...giu].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); };
    const poli = (a, stile) => { c.beginPath(); a.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fillStyle = stile; c.fill(); };
    const segno = (a, stile, largh) => { c.beginPath(); a.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.strokeStyle = stile; c.lineWidth = largh * z; c.stroke(); };
    c = sfoca(c, z * (0.3 - 0.16 * p01), '#000'); c.save(); { const so = sole(); c.translate(so.x * z * 0.2 * w, so.y * z * 0.2 * w); } sagoma(0.25 + 0.3 * p01); c.fillStyle = `rgba(0,0,0,${(0.3 + 0.25 * p01).toFixed(2)})`; c.fill(); c.restore(); c = aFuoco(c);
    c.lineJoin = 'miter'; c.miterLimit = 3;
    sagoma(0); c.fillStyle = buio; c.fill(); c.strokeStyle = 'rgba(25,20,18,.65)'; c.lineWidth = 0.08 * z; c.stroke();
    c.save(); sagoma(0); c.clip();
    // un masso spigoloso: la faccia verso la luce è chiara, quella opposta scura, con una fessura tutt'attorno
    const scheggia = (x, y, rx, ry, ang, k) => {
      const n = 5 + (hash(k, 1) * 3 | 0), cs = Math.cos(ang), sn = Math.sin(ang);
      const v = Array.from({ length: n }, (_, i) => { const g = (i + (hash(k + i, 7) - 0.5) * 0.8) / n * 2 * Math.PI, m = 0.6 + 0.75 * hash(k, i + 3), dx = Math.cos(g) * rx * m, dy = Math.sin(g) * ry * m; return [x + (dx * cs - dy * sn) * z, y + (dx * sn + dy * cs) * z]; });
      poli(v, base);
      const cima = [x - rx * z * (0.1 + 0.3 * hash(k, 9)), y - ry * z * (0.1 + 0.3 * hash(k, 11))];
      for (let i = 0; i < n; i++) {
        const a = v[i], b = v[(i + 1) % n], lume = -((a[0] + b[0]) / 2 - x + (a[1] + b[1]) / 2 - y) / (z * (rx + ry) * 0.7);     // luce da alto-sinistra
        c.globalAlpha = Math.min(0.95, Math.abs(lume) * (0.75 + 0.5 * hash(k, i))); poli([cima, a, b], lume > 0 ? luce : buio); c.globalAlpha = 1;
      }
      segno([...v, v[0]], 'rgba(28,22,18,.38)', 0.02 + 0.02 * hash(k, 4));
      if (hash(k, 15) > 0.5) segno([v[0], cima, v[2]], 'rgba(30,24,20,.25)', 0.018);
    };
    // dal piede al ciglio: prima i massi grandi, poi quelli piccoli in cima
    for (const [fila, quota, grande, passo] of [[0, 0.85, 0.4, 0.42], [1, 0.45, 0.36, 0.36], [2, 0.1, 0.22, 0.27]]) {
      for (let u = fila * 0.13, n = 0; u < lungo && n < 2000; n++) {
        const k = seme + n * 17 + fila * 5003, m = Math.min(1.15, faccia * 0.9 + 0.1) * grande * (0.55 + 1.1 * hash(k, 2)) * capo(u);
        const p = lungoCurva(l, u), d = piede(u) * (quota + (hash(k, 5) - 0.5) * 0.35), [x, y] = punto(u, d);
        scheggia(x, y, m * (0.8 + 0.6 * hash(k, 6)), m * (0.55 + 0.45 * hash(k, 8)), Math.atan2(p.ty, p.tx) + (hash(k, 10) - 0.5) * 1.3, k);
        u += passo * (0.5 + hash(k, 12));
      }
    }
    // qualche canalone scuro che taglia la parete dall'alto in basso
    for (let u = 0.8, n = 0; u < lungo && n < 500; n++, u += 1.3 + 2.2 * hash(seme, n)) {
      const d = piede(u), t = (hash(n, seme) - 0.5) * 0.5;
      poli([punto(u, ciglio(u)), punto(u + t * 0.4 + 0.07, d * 0.5), punto(u + t + 0.16, d + 0.1), punto(u + t - 0.1, d + 0.1), punto(u + t * 0.4 - 0.03, d * 0.45)], 'rgba(22,17,14,.3)');
    }
    c = sfoca(c, z * 0.14, '#140e0a'); { const a = []; for (let u = 0; u <= lungo; u += 0.2) a.push(punto(u, piede(u))); segno(a, 'rgba(20,14,10,.45)', 0.35); } c = aFuoco(c);
    c.restore();
    const orlo = []; for (let u = 0; ; u += 0.11) { const v = Math.min(u, lungo); orlo.push(punto(v, ciglio(v))); if (u >= lungo) break; }
    segno(orlo, 'rgba(255,248,228,.6)', 0.11); segno(orlo.map(([x, y]) => [x, y - 0.05 * z]), 'rgba(40,32,24,.5)', 0.035);
    if (q.erba) ciuffi(c, z, ox, oy, l, n => -0.16, 0.5, 0.55, seme, 0.45);
  }
  // ciuffi d'erba lungo una curva, a distanza «lato(n)» dalla mezzeria
  function ciuffi(c, z, ox, oy, l, lato, passo, misura, seme, quanti = 0.7) {
    const erba = immagine('risorse/mappe/piante/erba-alta.webp'); if (!erba.complete || !erba.naturalWidth) return;
    const lungo = l[l.length - 1].u; let j = 0;
    for (let u = 0.2, n = 0; u < lungo && n < 3000; n++, u += passo) {
      if (hash(seme + n, n * 3) > quanti) continue;
      const p = lungoCurva(l, u, j); j = p.i;
      const d = lato(n) + (hash(n, seme) - 0.5) * 0.18;
      posa(c, z, ox, oy, erba, p.x - p.ty * d, p.y + p.tx * d, misura * (0.6 + 0.7 * hash(seme - n, n)), hash(n * 5, seme) * 6.28);
    }
  }
  // una linea che arriva al margine della mappa prosegue un poco oltre: niente estremità tagliate di sbieco
  function oltre(pts) {
    const piu = (a, b) => { if (!(a[0] < 0.7 || a[1] < 0.7 || a[0] > D.w - 0.7 || a[1] > D.h - 0.7)) return []; const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [[a[0] + (a[0] - b[0]) / L * 2, a[1] + (a[1] - b[1]) / L * 2]]; };
    return [...piu(pts[0], pts[1]), ...pts, ...piu(pts[pts.length - 1], pts[pts.length - 2])];
  }
  // sentiero dipinto: fondo ocra a chiazze, striature lunghe nel senso di marcia, bordo d'erba frastagliato e isolette
  function solco(c, z, ox, oy, q, l, seme) {
    const meta = q.largo / 2, lungo = l[l.length - 1].u, erba = D.ter.includes(13) ? trama(c, 13, z, ox, oy) : colTerreno(1);
    const punto = (u, d, j) => { const p = lungoCurva(l, u, j); return [ox + (p.x - p.ty * d) * z, oy + (p.y + p.tx * d) * z, p.i]; };
    // una macchia allungata e frastagliata che segue la linea (lunga «len», larga «sp»)
    const lingua = (u, d, len, sp, stile, k) => {
      const su = [], giu = []; let j = 0;
      for (let t = 0; t <= len; t += 0.09) { const m = sp * Math.sin(Math.PI * Math.min(1, t / len)) ** 0.7 * (0.6 + 0.8 * hash(k, t * 40 | 0)) / 2, a = punto(u + t, d + m, j), b = punto(u + t, d - m, j); j = a[2]; su.push(a); giu.unshift(b); }
      [...su, ...giu].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath();
    };
    const riempi = (stile, f) => { c.beginPath(); f(); c.fillStyle = stile; c.fill(); };
    for (const [giro, stile] of [[0, 'rgba(240,205,135,.3)'], [1, 'rgba(125,85,38,.22)']]) {
      c = sfoca(c, z * 0.07, giro ? '#7d5526' : '#f0cd87');
      riempi(stile, () => {
        for (let n = giro; n < lungo * q.largo * 0.9 && n < 900; n += 2) {
          const len = 0.9 + 2.6 * hash(n, seme), u = hash(seme, n * 3) * Math.max(0, lungo - len), d = (hash(n * 7, seme) - 0.5) * q.largo * 0.75;
          lingua(u, d, len, 0.07 + 0.14 * hash(n, n), seme + n);
        }
      });
      c = aFuoco(c);
    }
    riempi(erba, () => {
      if (q.largo >= 2.2) for (let u = 0.6, n = 0; u < lungo - 1 && n < 300; n++) {     // la striscia d'erba al centro, a tratti
        const len = 0.8 + 2.2 * hash(seme + n, 5); lingua(u, (hash(n, seme + 3) - 0.5) * 0.14, Math.min(len, lungo - u), 0.13 + 0.14 * hash(n, 8), seme - n);
        u += len + 0.15 + 0.9 * hash(5, n + seme);
      }
    });
    for (const dentro of [true, false]) riempi(dentro ? erba : '#c69550', () => {      // isolette staccate ai bordi
      for (let u = 0.3, n = 0; u < lungo && n < 900; n++, u += 0.45) {
        if (hash(n * 13, seme) > 0.45 || (hash(seme, n * 17) > 0.45) !== dentro) continue;
        const d = (n % 2 ? 1 : -1) * (meta + (dentro ? -0.24 - 0.2 * hash(n, 2) : 0.24 + 0.2 * hash(2, n)));
        lingua(u, d, 0.2 + 0.45 * hash(n, 31), 0.1 + 0.17 * hash(31, n), seme + n * 5);
      }
    });
  }
  // ---- dungeon su pergamena: si disegnano i pavimenti, il contorno spesso e il tratteggio vengono da soli ----
  // il percorso di un pavimento (in pixel); «giro» è quanto si allarga (per il contorno e il tratteggio)
  function forma(m, q, z, ox, oy, giro) {
    const a = !q.dritto && (q.tipo === 'grotta' || q.tipo === 'cunicolo') ? mosso(q) : q.pts;      // dritto: il corridoio tirato a mano
    m.beginPath(); a.forEach(([x, y], i) => m[i ? 'lineTo' : 'moveTo'](ox + x * z, oy + y * z));
    m.lineJoin = q.dritto ? 'miter' : 'round'; m.lineCap = q.dritto ? 'square' : 'round';
    if (q.tipo === 'cunicolo') { m.lineWidth = (q.largo + giro * 2) * z; m.stroke(); }
    else { m.closePath(); m.fill(); if (giro) { m.lineWidth = giro * 2 * z; m.stroke(); } }
  }
  // grotte e cunicoli hanno le pareti irregolari
  function mosso(q) {
    const seme = hash(Math.round(q.pts[0][0] * 5), Math.round(q.pts[0][1] * 9)) * 1000 | 0;
    return curva(q, 0.25).map((p, i) => { const d = (hash(seme, i) - 0.5) * (q.tipo === 'grotta' ? 0.5 : 0.22); return [p.x - p.ty * d, p.y + p.tx * d]; });
  }
  let eVano = q => q.tipo !== 'colonna' && q.tipo !== 'gradini';
  // la pergamena col tratteggio costa: si tiene da parte finché stanze e vista non cambiano (mentre si scarabocchia non si ridisegna ogni volta)
  let daParte = null;
  function disegnaDungeon(c, z, ox, oy) {
    if (!c.canvas.width || !c.canvas.height) return;                     // finestra chiusa: niente da disegnare
    const T0 = c.getTransform(), chiave = [c.canvas.width, c.canvas.height, T0.a, T0.e, T0.f, z, ox, oy, D.w, D.h, !!D.libera, !!D.esa, JSON.stringify(D.pavimenti || []), D.ter.map((id, i) => eLiquido(id) ? i : '').join('')].join('|');
    if (!daParte || daParte.chiave !== chiave) {
      const tela = document.createElement('canvas'); tela.width = c.canvas.width; tela.height = c.canvas.height; const q = tela.getContext('2d'); q.setTransform(T0); dipingiDungeon(q, z, ox, oy); daParte = { chiave, tela };
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(daParte.tela, 0, 0); c.restore();
  }
  function dipingiDungeon(c, z, ox, oy) {
    const T0 = c.getTransform(), W = D.w * z, H = D.h * z, vani = (D.pavimenti || []).filter(eVano);
    const tela = () => { const t = document.createElement('canvas'); t.width = c.canvas.width; t.height = c.canvas.height; const m = t.getContext('2d'); m.setTransform(T0); return [t, m]; };
    const incolla = t => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(t, 0, 0); c.restore(); };
    const riempi = (m, stile) => { m.globalCompositeOperation = 'source-in'; m.fillStyle = stile; m.fillRect(ox, oy, W, H); m.globalCompositeOperation = 'source-over'; };
    const sagome = giro => { const [t, m] = tela(); m.fillStyle = m.strokeStyle = '#000'; for (const q of vani) forma(m, q, z, ox, oy, giro); return [t, m]; };
    c.fillStyle = trama(c, 15, z, ox, oy); c.fillRect(ox, oy, W, H);
    // tratteggio: gruppetti di tre segni in direzioni diverse, solo vicino alle pareti
    const [tratti, tm] = sagome(0.62);
    tm.globalCompositeOperation = 'source-in'; tm.fillStyle = '#cdb787'; tm.fillRect(ox, oy, W, H); tm.globalCompositeOperation = 'source-atop';
    tm.strokeStyle = 'rgba(58,43,28,.75)'; tm.lineWidth = Math.max(0.7, z * 0.028); tm.lineCap = 'round'; tm.beginPath();
    for (let j = 0; j < D.h * 2.6; j++) for (let i = 0; i < D.w * 2.6; i++) {
      const x = ox + (i + 0.6 * hash(i, j * 3)) * z / 2.6, y = oy + (j + 0.6 * hash(j, i * 7)) * z / 2.6, a = hash(i * 5, j * 11) * 3.14, l = z * 0.17, cs = Math.cos(a), sn = Math.sin(a);
      for (let k = -1; k <= 1; k++) { tm.moveTo(x - cs * l - sn * k * z * 0.09, y - sn * l + cs * k * z * 0.09); tm.lineTo(x + cs * l - sn * k * z * 0.09, y + sn * l + cs * k * z * 0.09); }
    }
    tm.stroke(); incolla(tratti);
    const [orlo, om] = sagome(0.16); riempi(om, '#2c2118'); incolla(orlo);
    const [suolo, sm] = sagome(0); riempi(sm, trama(sm, 16, z, ox, oy));
    sm.globalCompositeOperation = 'source-atop';
    for (const q of (D.ter.some(eLiquido) ? [1] : [])) for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) if (eLiquido(D.ter[y * D.w + x])) { sm.fillStyle = 'rgba(78,128,150,.75)'; sm.fillRect(ox + x * z, oy + y * z, z + 0.6, z + 0.6); }
    // ombra lungo le pareti e quadretti
    const [ombra, bm] = sagome(0); riempi(bm, '#3a2c1c'); bm.globalCompositeOperation = 'destination-out'; { const bv = sfoca(bm, z * 0.22 * (Math.hypot(T0.a, T0.b) || 1), '#000'); bv.fillStyle = bv.strokeStyle = '#000'; for (const q of vani) forma(bv, q, z, ox, oy, -0.02); aFuoco(bv); }
    sm.globalAlpha = 0.45; sm.save(); sm.setTransform(1, 0, 0, 1, 0, 0); sm.drawImage(ombra, 0, 0); sm.restore(); sm.globalAlpha = 1;
    if (!D.libera && !D.esa) { sm.strokeStyle = 'rgba(90,70,45,.35)'; sm.lineWidth = 1; sm.beginPath(); for (let i = 0; i <= D.w; i++) { sm.moveTo(ox + i * z, oy); sm.lineTo(ox + i * z, oy + H); } for (let j = 0; j <= D.h; j++) { sm.moveTo(ox, oy + j * z); sm.lineTo(ox + W, oy + j * z); } sm.stroke(); }
    incolla(suolo);
    for (const q of D.pavimenti || []) {
      if (eVano(q)) continue;
      const xs = q.pts.map(p => p[0]), ys = q.pts.map(p => p[1]), x = ox + Math.min(...xs) * z, y = oy + Math.min(...ys) * z, w = (Math.max(...xs) - Math.min(...xs)) * z, h = (Math.max(...ys) - Math.min(...ys)) * z;
      c.save(); c.strokeStyle = '#2c2118';
      if (q.tipo === 'colonna') {
        c.shadowColor = 'rgba(30,20,10,.55)'; c.shadowBlur = z * 0.2; c.shadowOffsetX = c.shadowOffsetY = z * 0.12;
        c.beginPath(); c.arc(x + w / 2, y + h / 2, w / 2, 0, 7); c.fillStyle = '#8b7c62'; c.fill(); c.shadowColor = 'transparent'; c.lineWidth = z * 0.09; c.stroke();
        c.beginPath(); c.arc(x + w / 2 - w * 0.07, y + h / 2 - h * 0.07, w * 0.27, 0, 7); c.fillStyle = '#b3a485'; c.fill();
      } else {                                                                  // gradini: righe di traverso, sempre più strette
        const lungoX = w >= h, n = Math.max(3, Math.round((lungoX ? w : h) / z * 3.2));
        c.fillStyle = 'rgba(90,70,45,.18)'; c.fillRect(x, y, w, h); c.lineWidth = Math.max(1, z * 0.055);
        for (let i = 0; i <= n; i++) { const t = i / n, stretto = 0.3 * t; c.beginPath(); if (lungoX) { c.moveTo(x + w * t, y + h * stretto / 2); c.lineTo(x + w * t, y + h - h * stretto / 2); } else { c.moveTo(x + w * stretto / 2, y + h * t); c.lineTo(x + w - w * stretto / 2, y + h * t); } c.stroke(); }
      }
      c.restore();
    }
  }
  // i muri (per vista e luci nel tavolo) ricavati dal contorno dei pavimenti
  function muriDalContorno() {
    const vani = (P.pavimenti || []).filter(eVano); if (!vani.length) return avviso(T('Disegna prima un pavimento'));
    const K = 8, t = document.createElement('canvas'); t.width = P.w * K + 2; t.height = P.h * K + 2; const m = t.getContext('2d', { willReadFrequently: true });
    m.fillStyle = m.strokeStyle = '#000'; for (const q of vani) forma(m, q, K, 1, 1, 0);
    const px = m.getImageData(0, 0, t.width, t.height).data, dentro = (x, y) => x >= 0 && y >= 0 && x < t.width && y < t.height && px[(y * t.width + x) * 4 + 3] > 127;
    // i lati tra un punto dentro e uno fuori, concatenati in giri chiusi (l'interno resta sempre dalla stessa parte)
    const da = new Map(), arco = (x1, y1, x2, y2) => { const k = x1 + ',' + y1; (da.get(k) || da.set(k, []).get(k)).push([x2, y2]); };
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) if (dentro(x, y)) {
      if (!dentro(x, y - 1)) arco(x, y, x + 1, y); if (!dentro(x + 1, y)) arco(x + 1, y, x + 1, y + 1);
      if (!dentro(x, y + 1)) arco(x + 1, y + 1, x, y + 1); if (!dentro(x - 1, y)) arco(x, y + 1, x, y);
    }
    const semplifica = (a, i, j, tol, out) => { let max = 0, k = 0; for (let n = i + 1; n < j; n++) { const d = distSeg({ x: a[n][0], y: a[n][1] }, { x1: a[i][0], y1: a[i][1], x2: a[j][0], y2: a[j][1] }); if (d > max) { max = d; k = n; } } if (max > tol) { semplifica(a, i, k, tol, out); semplifica(a, k, j, tol, out); } else out.push(a[j]); };
    const nuovi = [], tondo2 = v => +((v - 1) / K).toFixed(2);
    for (const [k, usc] of da) while (usc.length) {
      const giro = [k.split(',').map(Number)]; let p = usc.pop();
      while (p) { giro.push(p); const u = da.get(p[0] + ',' + p[1]); p = u && u.pop(); }
      if (giro.length < 8) continue;
      const mezzo = giro.length >> 1, out = [giro[0]]; semplifica(giro, 0, mezzo, K * 0.14, out); semplifica(giro, mezzo, giro.length - 1, K * 0.14, out);
      for (let i = 1; i < out.length; i++) { const [a, b] = [out[i - 1], out[i]]; const w = { x1: tondo2(a[0]), y1: tondo2(a[1]), x2: tondo2(b[0]), y2: tondo2(b[1]) }; if (w.x1 !== w.x2 || w.y1 !== w.y2) nuovi.push(w); }
    }
    if (nuovi.length + P.muri.length > 6000) return avviso(T('Troppi muri: il contorno è troppo lungo'));
    punto(); P.muri = [...P.muri.filter(w => !w.contorno), ...nuovi.map(w => ({ ...w, contorno: true }))]; salvaAuto(); aggiornaUI(); ridisegna();
    avviso(T('Muri creati: {n}', { n: nuovi.length }));
  }
  // il contorno tirato a mano diventa pulito: lati dritti, angoli sulle caselle; un giro quasi tondo diventa un cerchio, un tratto aperto un corridoio
  function interpreta(pts) {
    let lungo = 0; for (let i = 1; i < pts.length; i++) lungo += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const chiuso = lungo > 4 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < Math.max(1.5, lungo * 0.18);
    if (chiuso) {
      const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length, cy = pts.reduce((n, p) => n + p[1], 0) / pts.length, raggi = pts.map(p => Math.hypot(p[0] - cx, p[1] - cy));
      const R = raggi.reduce((a, b) => a + b, 0) / raggi.length, scarto = Math.sqrt(raggi.reduce((n, v) => n + (v - R) ** 2, 0) / raggi.length);
      if (R >= 1 && scarto / R < 0.085) { const x = Math.round(cx * 2) / 2, y = Math.round(cy * 2) / 2, r = Math.round(R * 2) / 2; return { tipo: 'poligono', chiusa: true, pts: Array.from({ length: 24 }, (_, i) => { const g = (i + 0.5) / 24 * 2 * Math.PI; return [+(x + Math.cos(g) * r).toFixed(2), +(y + Math.sin(g) * r).toFixed(2)]; }) }; }
    }
    const tieni = [pts[0]], riduci = (i, j) => { let max = 0, k = 0; for (let n = i + 1; n < j; n++) { const d = distSeg({ x: pts[n][0], y: pts[n][1] }, { x1: pts[i][0], y1: pts[i][1], x2: pts[j][0], y2: pts[j][1] }); if (d > max) { max = d; k = n; } } if (max > 0.8) { riduci(i, k); riduci(k, j); } else tieni.push(pts[j]); };
    if (chiuso) { let lontano = 0; pts.forEach((p, i) => { if (Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > Math.hypot(pts[lontano][0] - pts[0][0], pts[lontano][1] - pts[0][1])) lontano = i; }); riduci(0, lontano); riduci(lontano, pts.length - 1); tieni.pop(); }
    else riduci(0, pts.length - 1);
    const passoG = chiuso ? 1 : 2, v = tieni.map(([x, y]) => chiuso ? [Math.round(x), Math.round(y)] : [Math.floor(x) + 0.5, Math.floor(y) + 0.5]), n = v.length;
    // i lati quasi orizzontali o verticali diventano esatti
    for (let giro = 0; giro < passoG; giro++) for (let i = 0; i < (chiuso ? n : n - 1); i++) {
      const a = v[i], b = v[(i + 1) % n], dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
      if (dy && dy < dx * 0.36) b[1] = a[1]; else if (dx && dx < dy * 0.36) b[0] = a[0];
    }
    // via i punti doppi e quelli in mezzo a un lato dritto
    const netti = v.filter((p, i) => { const prima = v[(i - 1 + n) % n]; return (!chiuso && !i) || p[0] !== prima[0] || p[1] !== prima[1]; });
    const fine = netti.filter((p, i) => { if (!chiuso && (!i || i === netti.length - 1)) return true; const a = netti[(i - 1 + netti.length) % netti.length], b = netti[(i + 1) % netti.length]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 0.01; });
    if (chiuso) return fine.length < 3 ? null : { tipo: 'poligono', chiusa: true, pts: fine };
    return fine.length < 2 || lungo < 1 ? null : { tipo: 'cunicolo', chiusa: false, dritto: true, pts: fine };
  }
  // ---- arredi pronti: un clic dentro una stanza la arreda. [oggetto, quanti, dove: «muro», «centro» o «sparso»] ----
  const TEMI = {
    camera: { nome: 'Camera', cose: [['arredo:letto-singolo', 2, 'muro'], ['arredo:armadio', 1, 'muro'], ['arredo:tavolo', 1, 'centro'], ['arredo:sedia', 2, 'sparso']] },
    sala: { nome: 'Sala da pranzo', cose: [['arredo:camino', 1, 'muro'], ['arredo:tavolo', 2, 'centro'], ['arredo:panca', 4, 'sparso'], ['oggetto:botte', 2, 'muro']] },
    magazzino: { nome: 'Magazzino', cose: [['oggetto:casse-impilate', 2, 'muro'], ['oggetto:cassa', 4, 'muro'], ['oggetto:botte', 4, 'muro']] },
    cripta: { nome: 'Cripta', cose: [['oggetto:sarcofago', 3, 'sparso'], ['luce:candelabro', 2, 'muro'], ['oggetto:ossa', 2, 'sparso']] },
    studio: { nome: 'Laboratorio', cose: [['oggetto:scaffale-pozioni', 2, 'muro'], ['arredo:libreria', 2, 'muro'], ['oggetto:tavolo-alchimista', 1, 'centro'], ['luce:candela', 2, 'sparso']] },
    tesoro: { nome: 'Tesoro', cose: [['oggetto:tappeto', 1, 'centro'], ['oggetto:cassa', 3, 'muro'], ['oggetto:statua', 2, 'muro'], ['luce:candelabro', 2, 'muro']] }
  };
  const TRAPPOLE = [['oggetto:piastra-trappola', 'Piastra'], ['oggetto:botola', 'Botola'], ['oggetto:ragnatela', 'Ragnatela'], ['oggetto:pozzanghera', 'Pozza']];
  function inForma(q, x, y) {
    let si = false; for (let i = 0, j = q.pts.length - 1; i < q.pts.length; j = i++) { const [ax, ay] = q.pts[i], [bx, by] = q.pts[j]; if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) si = !si; }
    return si;
  }
  function arreda(p) {
    const q = [...(P.pavimenti || [])].reverse().find(q => eVano(q) && q.tipo !== 'cunicolo' && inForma(q, p.x, p.y));
    if (!q) return avviso(T('Clicca dentro una stanza disegnata con lo strumento Dungeon'));
    const xs = q.pts.map(t => t[0]), ys = q.pts.map(t => t[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), messi = [];
    for (const [t, quanti, dove] of TEMI[dun.tema].cose) {
      const cat = catalogo.find(k => k.id === t); if (!cat) continue;
      const im = immagine(cat.file), m = cat.w * Math.max(1, im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1) / 2 + 0.15;
      for (let n = 0, prove = 0; n < quanti && prove < 60; prove++) {
        let x = x0 + m + Math.random() * Math.max(0, x1 - x0 - 2 * m), y = y0 + m + Math.random() * Math.max(0, y1 - y0 - 2 * m), r = 0;
        if (dove === 'muro') { const lato = Math.floor(Math.random() * 4); r = lato * 90; if (lato === 0) y = y0 + m; else if (lato === 1) x = x1 - m; else if (lato === 2) y = y1 - m; else x = x0 + m; }
        if (dove === 'centro') { x = (x0 + x1) / 2 + (prove ? (Math.random() - 0.5) * (x1 - x0) * 0.5 : 0); y = (y0 + y1) / 2 + (prove ? (Math.random() - 0.5) * (y1 - y0) * 0.5 : 0); }
        if (![[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => inForma(q, x + a * cat.w * 0.4, y + b * cat.w * 0.4))) continue;
        if (P.porte.some(d => distSeg({ x, y }, d) < m + 0.6) || [...P.ogg, ...messi].some(o => Math.hypot(o.x - x, o.y - y) < (larghezza(o) + cat.w) * 0.45)) continue;
        messi.push(incastra({ t, x, y, s: scalaIntera(t), r })); n++;
      }
    }
    if (!messi.length) return avviso(T('La stanza è troppo piccola per questi arredi'));
    punto(); P.ogg.push(...messi); salvaAuto(); aggiornaUI();
  }
  function mettiTrappola(p) {
    if (!catalogo.some(k => k.id === dun.trappola)) return;
    punto(); P.ogg.push({ t: dun.trappola, x: +p.x.toFixed(2), y: +p.y.toFixed(2), s: 1, r: 0, segreto: true }); sel = { k: 'ogg', i: P.ogg.length - 1 }; salvaAuto(); aggiornaUI();
  }
  function nuovoPavimento(t) {
    if (dun.forma === 'mano') { const m = t.pts && t.pts.length > 2 && interpreta(t.pts); if (!m) return; punto(); lista('pavimenti').push({ largo: dun.largo, ...m }); P.dungeon = true; sel = null; salvaAuto(); aggiornaUI(); return; }
    const q = { tipo: dun.forma, largo: dun.largo, chiusa: dun.forma !== 'cunicolo' }, r = v => +v.toFixed(2);
    if (t.pts) { if (t.pts.length < (q.tipo === 'grotta' ? 4 : 2)) return; q.pts = t.pts; }
    else {
      let { a, b } = t;
      if (q.tipo === 'colonna') { q.pts = [[r(a.x - 0.28), r(a.y - 0.28)], [r(a.x + 0.28), r(a.y + 0.28)]]; }
      else if (q.tipo === 'poligono') { const R = Math.hypot(b.x - a.x, b.y - a.y), n = dun.lati; if (R < 0.8) return; q.pts = Array.from({ length: n }, (_, i) => { const g = (i + 0.5) / n * 2 * Math.PI; return [r(a.x + Math.cos(g) * R), r(a.y + Math.sin(g) * R)]; }); }
      else { const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y); if (x1 - x0 < 0.5 || y1 - y0 < 0.5) return; q.pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
    }
    punto(); lista('pavimenti').push(q); P.dungeon = true; sel = null; salvaAuto(); aggiornaUI();
  }
  // fiumi e strade: una fascia col bordo irregolare lungo la linea
  // i punti lungo fiumi e strade di «Tracciato», con la mezza larghezza: chi mette oggetti a caso li evita
  let campioniVie = (p = P) => (p.tracciati || []).flatMap(q => curva(q.chiusa ? q : { ...q, pts: oltre(q.pts) }, 0.25).map(a => ({ x: a.x, y: a.y, r: q.largo / 2, tipo: q.tipo })));
  let suVia = (vie, x, y, marg = 0.3) => vie.some(a => (a.x - x) ** 2 + (a.y - y) ** 2 < (a.r + marg) ** 2);
  function disegnaTracciati(c, z, ox, oy) {
    const trama = (file, ripiego) => { const im = immagine('risorse/mappe/terreni/' + file + '.webp'); if (!im.complete || !im.naturalWidth) return ripiego; const t = c.createPattern(im, 'repeat'); t.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(z * 3 / im.naturalWidth)); return t; };
    // prima le acque, poi le strade: dove si incrociano la strada passa sopra
    const tutti = [...(D.tracciati || [])].sort((a, b) => (a.tipo === 'strada') - (b.tipo === 'strada'));
    // due giri: prima le rive e gli orli, poi i fondi, così agli incroci non restano righe in mezzo
    const dipinte = [];                  // le strade dipinte si disegnano alla fine, tutte insieme
    for (const [giro, q] of [0, 1].flatMap(g => tutti.map(q => [g, q]))) {
      const dipinta = q.tipo === 'strada' && q.finitura !== 'dettagliata', l = curva(q.chiusa ? q : { ...q, pts: oltre(q.pts) }, dipinta ? 0.07 : undefined), seme = hash(Math.round(q.pts[0][0] * 11), Math.round(q.pts[0][1] * 3)) * 1000 | 0, meta = q.largo / 2;
      const onda = (u, k) => { const n = Math.floor(u / 0.45), t = u / 0.45 - n, a = hash(seme + k, n), b = hash(seme + k, n + 1); return a + (b - a) * t * t * (3 - 2 * t) - 0.5; };
      const punte = (u, k) => { const n = Math.floor(u / 0.14); return (hash(seme + k * 7, n) - 0.5) * (n % 2 ? 1 : 0.4); };
      const bordo = (lato, extra, mosso, dente = 0) => l.flatMap((p, i) => {
        const d = lato * (meta + extra + onda(p.u, lato) * mosso + (dente ? punte(p.u, lato) * dente : 0)), x = p.x - p.ty * d, y = p.y + p.tx * d, m = (Math.abs(d) * 0.93) ** 2;
        for (let j = Math.max(0, i - 24); j < Math.min(l.length, i + 25); j++) if ((l[j].x - x) ** 2 + (l[j].y - y) ** 2 < m) return [];
        return [[ox + x * z, oy + y * z]];
      });
      const riva = (a, stile, largh) => { c.beginPath(); a.forEach((t, i) => c[i ? 'lineTo' : 'moveTo'](...t)); c.strokeStyle = stile; c.lineWidth = largh * z; c.stroke(); };
      const fascia = (extra, mosso, riempi, dente, m = c) => {
        const a = bordo(1, extra, mosso, dente), b = bordo(-1, extra, mosso, dente).reverse(); m.beginPath();
        a.forEach((t, i) => m[i ? 'lineTo' : 'moveTo'](...t)); if (q.chiusa) m.closePath(); b.forEach((t, i) => m[i || !q.chiusa ? 'lineTo' : 'moveTo'](...t)); m.closePath(); m.fillStyle = riempi; m.fill('evenodd');
      };
      if (dipinta) { if (giro === 0) dipinte.push({ q, l, seme, fascia }); continue; }
      c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
      if (giro === 0) { if (q.tipo === 'strada') fascia(0.12, 0.45, 'rgba(90,62,28,.45)'); else fascia(0.3, 0.35, '#7d6c48'); }        // la riva di terra bagnata
      else if (q.tipo === 'strada') {
        fascia(0, 0.4, '#bd8d4a');
        c.globalAlpha = 0.35; fascia(0, 0.4, trama('base/terra', '#a9793c')); c.globalAlpha = 1;
        c = sfoca(c, z * 0.2, '#ffe0a5'); riva(l.map(p => [ox + p.x * z, oy + p.y * z]), 'rgba(255,224,165,.3)', q.largo * 0.45); c = aFuoco(c);
        for (const lato of [1, -1]) ciuffi(c, z, ox, oy, l, n => lato * (meta + 0.04), 0.34, 0.5, seme + lato * 97, 0.75);
      } else {
        fascia(0.06, 0.25, '#4f8fae');
        c.globalAlpha = 0.85; fascia(0.06, 0.25, trama('acqua/acqua-bassa', '#4f8fae')); c.globalAlpha = 1;
        c = sfoca(c, z * Math.min(0.35, meta * 0.35), '#0a2d55'); riva(l.map(p => [ox + p.x * z, oy + p.y * z]), 'rgba(10,45,85,.45)', q.largo * 0.4); c = aFuoco(c);
        for (const lato of [1, -1]) {                             // la schiuma sulla riva, a tratti
          c = sfoca(c, z * 0.03, '#ebf8fc');
          c.setLineDash([z * 0.22, z * 0.13, z * 0.07, z * 0.19, z * 0.42, z * 0.31]); riva(bordo(lato, -0.04, 0.3), 'rgba(235,248,252,.55)', 0.06);
          c.setLineDash([z * 0.1, z * 0.47, z * 0.18, z * 0.66]); riva(bordo(lato, -0.26, 0.45), 'rgba(235,248,252,.3)', 0.04); c.setLineDash([]); c = aFuoco(c);
          if (q.cespugli !== false) ciuffi(c, z, ox, oy, l, n => lato * (meta + 0.3), 0.7, 0.6, seme + lato * 53, 0.45);
        }
      }
      c.restore();
    }
    unisciStrade(c, z, ox, oy, dipinte);
    ponti(c, z, ox, oy, tutti);
  }
  // ponti di legno: dove una strada passa sull'acqua (terreno o fiume). Si ricalcolano a ogni disegno, quindi anche l'acqua messa dopo ha il suo ponte
  function ponti(c, z, ox, oy, tutti) {
    const linea = q => curva(q.chiusa ? q : { ...q, pts: oltre(q.pts) }), fiumi = tutti.filter(q => q.tipo !== 'strada').map(q => ({ l: linea(q), r: q.largo / 2 }));
    const bagnato = p => (p.x >= 0 && p.y >= 0 && p.x < D.w && p.y < D.h && eLiquido(terA(D, p.x, p.y))) || fiumi.some(f => f.l.some(a => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 < f.r * f.r));
    for (const q of tutti.filter(q => q.tipo === 'strada')) {
      const l = linea(q), meta = q.largo / 2 + 0.2, tratti = [];
      for (let i = 0; i < l.length; i++) {
        if (!bagnato(l[i])) continue;
        let a = i, b = i; while (b + 1 < l.length && bagnato(l[b + 1])) b++; i = b;
        const da = l[a].u - 0.6, fino = l[b].u + 0.6;                       // un pezzetto di ponte appoggia sulle due rive
        while (a > 0 && l[a - 1].u >= da) a--; while (b < l.length - 1 && l[b + 1].u <= fino) b++;
        const u = tratti[tratti.length - 1]; if (u && a <= u[1]) u[1] = b; else tratti.push([a, b]);
      }
      for (const [a, b] of tratti) {
        const pz = l.slice(a, b + 1), lato = d => pz.map(p => [ox + (p.x - p.ty * d) * z, oy + (p.y + p.tx * d) * z]);
        const traccia = pts => { c.beginPath(); pts.forEach((t, i) => c[i ? 'lineTo' : 'moveTo'](...t)); };
        const tavolato = (dx, dy, stile) => { traccia([...lato(meta), ...lato(-meta).reverse()].map(([x, y]) => [x + dx, y + dy])); c.closePath(); c.fillStyle = stile; c.fill(); };
        c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
        tavolato(z * 0.14, z * 0.22, 'rgba(15,20,30,.38)'); tavolato(0, 0, '#9a7040');
        c.lineWidth = Math.max(0.6, z * 0.035); c.strokeStyle = 'rgba(55,33,14,.7)';
        let prossima = pz[0].u + 0.3;
        for (const p of pz) if (p.u >= prossima) { prossima += 0.3; traccia([meta, -meta].map(d => [ox + (p.x - p.ty * d) * z, oy + (p.y + p.tx * d) * z])); c.stroke(); }
        for (const d of [meta, -meta]) {                                     // i parapetti coi pali
          traccia(lato(d)); c.lineWidth = Math.max(1.5, z * 0.16); c.strokeStyle = '#5c3d20'; c.stroke();
          const pali = lato(d); c.fillStyle = '#3d2813';
          for (let i = 0, u = pz[0].u; i < pz.length; i++) if (pz[i].u >= u || i === pz.length - 1) { u = pz[i].u + 1; c.beginPath(); c.arc(...pali[i], Math.max(1.2, z * 0.13), 0, 7); c.fill(); }
        }
        c.restore();
      }
    }
  }
  // strade dipinte e terreno «Ocra dipinta» formano una sagoma sola: il bordo d'erba resta solo all'esterno
  function unisciStrade(c, z, ox, oy, strade) {
    const celle = [];
    if (!D.dungeon) for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) if (D.ter[y * D.w + x] === 14) celle.push([x, y]);
    if (!strade.length && !celle.length) return;
    const T0 = c.getTransform(), tela = () => { const t = document.createElement('canvas'); t.width = c.canvas.width; t.height = c.canvas.height; const m = t.getContext('2d'); m.setTransform(T0); m.lineJoin = 'round'; return [t, m]; };
    const incolla = t => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(t, 0, 0); c.restore(); };
    // le caselle d'ocra come macchie tonde dal contorno frastagliato
    const macchie = (m, extra, stile) => {
      m.beginPath();
      for (const [x, y] of celle) for (let i = 0; i <= 20; i++) { const a = i / 20 * 2 * Math.PI, r = 0.76 + extra + (hash(x * 23 + i % 20, y * 31) - 0.5) * (i % 2 ? 0.2 : 0.08); m[i ? 'lineTo' : 'moveTo'](ox + (x + 0.5 + Math.cos(a) * r) * z, oy + (y + 0.5 + Math.sin(a) * r) * z); }
      m.fillStyle = stile; m.fill();
    };
    const suolo = (m, stile, salta) => { if (salta !== 'ocra') macchie(m, 0, stile); for (const s of strade) if (s !== salta) s.fascia(-0.01, 0.34, stile, 0.3, m); };
    const [orlo, om] = tela();
    macchie(om, 0.13, 'rgba(70,90,35,.5)'); for (const s of strade) s.fascia(0.13, 0.34, 'rgba(70,90,35,.5)', 0.3, om);
    macchie(om, 0.05, '#96804a'); for (const s of strade) s.fascia(0.05, 0.34, '#96804a', 0.3, om);
    om.globalCompositeOperation = 'destination-out'; suolo(om, '#000'); incolla(orlo);
    suolo(c, trama(c, 14, z, ox, oy));
    for (const s of strade) {
      const [t, m] = tela(); solco(m, z, ox, oy, s.q, s.l, s.seme);
      m.globalCompositeOperation = 'destination-out'; suolo(m, '#000', s); incolla(t);       // strisce e isolette non tagliano le altre strade
    }
  }
  function disegnaScogliere(c, z, ox, oy) {
    for (const q of D.scogliere || []) {
      const l = curva(q), prof = q.largo || 1.4, lungo = l[l.length - 1].u;
      const traccia = (d, largh, stile, g = c) => { g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](ox + (p.x - p.ty * d) * z, oy + (p.y + p.tx * d) * z)); g.lineWidth = largh * z; g.strokeStyle = stile; g.stroke(); };
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      if (q.stile === 'pendio') {
        const p01 = q.pend ?? 0.7, largo = prof * (1.7 - p01);
        c = sfoca(c, z * largo * 0.18, '#1e160a');               // un'ombra che sfuma verso il basso, col ciglio chiaro
        traccia(largo * 0.22, largo * 0.45, `rgba(30,22,10,${(0.24 + 0.3 * p01).toFixed(2)})`); traccia(largo * 0.55, largo * 0.55, `rgba(30,22,10,${(0.1 + 0.16 * p01).toFixed(2)})`);
        c = aFuoco(c);
        c = sfoca(c, z * 0.04, '#fffadc'); traccia(-0.08, 0.14, 'rgba(255,250,220,.38)'); c = aFuoco(c);
      } else if (q.stile === 'massi') massi(c, z, ox, oy, q, l, traccia);
      else parete(c, z, ox, oy, q, l, traccia);
      c.restore();
    }
  }
  // ---- muri: la linea semplice, o con spessore e materiale (solo l'aspetto: vista e luce nel tavolo si fermano sulla mezzeria) ----
  const MATERIALI = { linea: 'Linea', pietra: 'Pietra', mattoni: 'Mattoni', legno: 'Legno', tronchi: 'Tronchi' };
  const TINTE_MURO = { pietra: ['#7d7f84', 'lastroni'], mattoni: ['#9a4f3c', 'mattoni'], legno: ['#8a5a30', 'assi-legno'], tronchi: ['#a87a4a'] };
  function disegnaMuriSpessi(c, z, ox, oy, muri) {
    const capi = new Map(), chiave = (x, y) => x.toFixed(2) + ',' + y.toFixed(2);
    for (const m of muri) for (const [x, y] of [[m.x1, m.y1], [m.x2, m.y2]]) { const k = chiave(x, y), v = capi.get(k) || { x, y, n: 0, m }; v.n++; if (m.sp > v.m.sp) v.m = m; capi.set(k, v); }
    const angoli = [...capi.values()].filter(v => v.n > 1);      // solo gli angoli si arrotondano: alle porte il muro finisce netto
    const linea = m => { c.beginPath(); c.moveTo(ox + m.x1 * z, oy + m.y1 * z); c.lineTo(ox + m.x2 * z, oy + m.y2 * z); c.stroke(); };
    const punto2 = (v, r) => { c.beginPath(); c.arc(ox + v.x * z, oy + v.y * z, r * z, 0, 7); c.fill(); };
    c.save(); c.lineCap = 'butt';
    const pieni = muri.filter(m => m.mat !== 'tronchi');
    c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = z * 0.18; c.shadowOffsetX = z * 0.06; c.shadowOffsetY = z * 0.08;
    for (const m of pieni) { c.strokeStyle = '#1d1915'; c.lineWidth = (m.sp + 0.09) * z; linea(m); }
    c.shadowColor = 'transparent'; c.fillStyle = '#1d1915';
    for (const v of angoli) if (v.m.mat !== 'tronchi') punto2(v, (v.m.sp + 0.09) / 2);
    const trama = m => {
      const [tinta, file] = TINTE_MURO[m.mat], im = immagine('risorse/mappe/terreni/interni/' + file + '.webp');
      if (!im.complete || !im.naturalWidth) return tinta;
      const t = c.createPattern(im, 'repeat'); t.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(z * 2 / im.naturalWidth)); return t;
    };
    for (const m of pieni) { c.strokeStyle = trama(m); c.lineWidth = m.sp * z; linea(m); }
    for (const v of angoli) if (v.m.mat !== 'tronchi') { c.fillStyle = trama(v.m); punto2(v, v.m.sp / 2); }
    for (const v of capi.values()) {
      const m = v.m; if (v.n > 1 || m.mat === 'tronchi') continue;
      if (D.porte.some(q => distSeg(v, q) < 0.05) || D.muri.some(q => q !== m && distSeg(v, q) < 0.05)) continue;
      const dx = m.x2 - m.x1, dy = m.y2 - m.y1, l = Math.hypot(dx, dy) || 1, verso = Math.hypot(v.x - m.x1, v.y - m.y1) < 0.01 ? -1 : 1, ux = dx / l * verso, uy = dy / l * verso, nx = -uy * (m.sp + 0.09) / 2, ny = ux * (m.sp + 0.09) / 2;
      c.strokeStyle = '#1d1915'; c.lineWidth = 0.045 * z; linea({ x1: v.x + ux * 0.02 + nx, y1: v.y + uy * 0.02 + ny, x2: v.x + ux * 0.02 - nx, y2: v.y + uy * 0.02 - ny });
    }
    // tronchi: pali tondi uno accanto all'altro, più grossi agli angoli
    const pali = immagine('risorse/mappe/strutture/palizzata.webp');
    const palo = (x, y, d, i) => {
      c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = z * 0.15; c.shadowOffsetX = z * 0.06; c.shadowOffsetY = z * 0.08;
      if (pali.complete && pali.naturalWidth) { const w = pali.naturalWidth / 10; c.drawImage(pali, (i % 10) * w, 0, w, pali.naturalHeight, ox + (x - d / 2) * z, oy + (y - d / 2) * z, d * z, d * z); }
      else { c.fillStyle = TINTE_MURO.tronchi[0]; punto2({ x, y }, d / 2); }
    };
    for (const m of muri) if (m.mat === 'tronchi') { const n = Math.max(1, Math.round(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) / m.sp)); for (let i = 0; i <= n; i++) palo(m.x1 + (m.x2 - m.x1) * i / n, m.y1 + (m.y2 - m.y1) * i / n, m.sp * 1.08, i); }
    for (const v of angoli) if (v.m.mat === 'tronchi') palo(v.x, v.y, v.m.sp * 1.5, 3);
    c.restore();
  }
  // i muri di una porta: quelli che le passano sotto; se la porta sta in un varco (i muri le finiscono accanto),
  // quelli che ne toccano i capi, a partire da quelli in fila con lei
  let muriDellaPorta = (q, muri) => {
    const sotto = muri.filter(m => distSeg({ x: (q.x1 + q.x2) / 2, y: (q.y1 + q.y2) / 2 }, m) < 0.05); if (sotto.length) return sotto;
    const accanto = muri.filter(m => distSeg({ x: q.x1, y: q.y1 }, m) < 0.05 || distSeg({ x: q.x2, y: q.y2 }, m) < 0.05);
    const inFila = accanto.filter(m => Math.abs((m.x2 - m.x1) * (q.y2 - q.y1) - (m.y2 - m.y1) * (q.x2 - q.x1)) < 0.05);
    return inFila.length ? inFila : accanto;
  };
  // lo spessore del muro di una porta, per disegnarla della stessa misura
  function spessoreSotto(q, muri = D.muri) { return Math.max(0, ...muriDellaPorta(q, muri).filter(m => m.mat).map(m => m.sp)); }
  // ombre ampie e morbide verso il basso a destra (luce da alto-sinistra): muri e oggetti; l'intensità si regola
  // il sole è uno per tutta la mappa: da che parte cadono le ombre, quanto sono lunghe e quanto sfumate
  function sole() {
    const s = D.sole || { ang: 50, lung: 1, morb: 0.6 }, a = s.ang * Math.PI / 180;
    return { x: Math.cos(a) * s.lung, y: Math.sin(a) * s.lung, morb: s.morb };
  }
  // zone d'ombra dipinte a mano (sotto un bosco, dentro una gola…)
  function disegnaZone(c, z, ox, oy) {
    for (const q of D.zone || []) {
      const l = curva(q, 0.2); c.save(); const g = sfoca(c, z * (0.1 + 0.6 * sole().morb), '#0c0a1c'); g.fillStyle = `rgba(12,10,28,${(0.75 * q.forza).toFixed(2)})`;
      g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](ox + p.x * z, oy + p.y * z)); g.closePath(); g.fill(); aFuoco(g); c.restore();
    }
  }
  // le luci della mappa (quelle messe a mano, fuochi, torce e lanterne): contano anche per le ombre
  // gli oggetti che hanno una fiamma o una luce dentro: [nome, raggio in caselle, colore, x, y della fiamma dal centro]
  const LUCI_OGGETTI = [
    [/^luce:candela$/, 2], [/^luce:candelabro$/, 3], [/^luce:cristalli$/, 2.5, '#8fd6ff'], [/^luce:sfera/, 3, '#8fd6ff'], [/^luce:/, 4],
    [/falo|torcia|fiaccol|lanterna/, 4], [/braciere|camino|fuoco/, 3.5], [/^interno:forno$/, 2, '#ffb45a', 0, 0.64], [/^interno:stufa$/, 1.5], [/^interno:tavola$/, 2],
    [/^interno:comodino$/, 2, '#ffb45a', -0.16, -0.13], [/^interno:scrivania$/, 2, '#ffb45a', 0.58, -0.22], [/^oggetto:altare$/, 2]
  ];
  let luceDi = o => LUCI_OGGETTI.find(([re]) => re.test(o.t));
  // le immagini importate: le luci le mette l'utente, in punti dell'immagine (dx e dy in frazioni della larghezza)
  let lumiDi = o => {
    const k = String(o.t).startsWith('mio:') && catalogo.find(c => c.id === o.t);
    if (k && k.luci) return k.luci.map(l => [null, l.r, l.col, l.dx * k.w, l.dy * k.w]);
    const v = luceDi(o); return v ? [v] : [];
  };
  let eFiamma = o => /^luce:|falo|torcia|braciere|fiaccol/.test(o.t);     // sono solo fiamma: non fanno ombra
  // le luci della mappa: quelle messe a mano più quelle degli oggetti (se lì non ce n'è già una a mano)
  let fuochi = (p = D) => {
    const mie = (p.luci || []).map(l => ({ x: l.x, y: l.y, r: l.r, col: l.col })), tutte = [...mie];
    for (const o of p.ogg) {
      if (o.segreto || nascosto(p, o)) continue;
      for (const [, r, col = '#ffb45a', dx = 0, dy = 0] of lumiDi(o)) {
        const a = (o.r || 0) * Math.PI / 180, s = o.s || 1;
        const x = +(o.x + (dx * Math.cos(a) - dy * Math.sin(a)) * s).toFixed(2), y = +(o.y + (dx * Math.sin(a) + dy * Math.cos(a)) * s).toFixed(2);
        if (!mie.some(l => Math.hypot(l.x - x, l.y - y) < 0.75)) tutte.push({ x, y, r: +(r * s).toFixed(2), col, di: o });
      }
    }
    return tutte;
  };
  let muroFra = (a, b, m) => {                            // il muro m sta tra a e b?
    const lato = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)), c = { x: m.x1, y: m.y1 }, d = { x: m.x2, y: m.y2 };
    return lato(a, b, c) * lato(a, b, d) < 0 && lato(c, d, a) * lato(c, d, b) < 0;
  };
  // quanto è notte, da 0 (giorno) a 1
  let quantoNotte = () => Math.min(1, ((D.atm && D.atm.notte) || 0) / 0.75);
  const FORZA_LUNA = 0.45;                                  // la luna fa ombre più deboli del sole
  let chiusi = () => [...D.muri, ...D.porte];               // muri e porte chiuse fermano la luce
  // il tetto: quello che i muri e le porte chiudono tutto attorno è al coperto, e lì sole e luna non arrivano.
  // Si allaga la mappa dal bordo a passi di un ottavo di casella: dove l'acqua non entra c'è il tetto
  const TETTO_PASSI = 8; let tetti_ = { chiave: null };
  function tetti() {
    const muri = D.tetto === false ? [] : chiusi(), chiave = D.w + 'x' + D.h + JSON.stringify(muri.map(m => [m.x1, m.y1, m.x2, m.y2]));
    if (tetti_.chiave === chiave) return tetti_;
    const w = Math.ceil(D.w * TETTO_PASSI), h = Math.ceil(D.h * TETTO_PASSI), v = new Uint8Array(w * h);   // 0 al coperto, 1 muro, 2 cielo aperto
    for (const m of muri) { const n = Math.max(1, Math.ceil(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * TETTO_PASSI * 4));
      for (let i = 0; i <= n; i++) { const x = Math.floor((m.x1 + (m.x2 - m.x1) * i / n) * TETTO_PASSI), y = Math.floor((m.y1 + (m.y2 - m.y1) * i / n) * TETTO_PASSI); if (x >= 0 && y >= 0 && x < w && y < h) v[y * w + x] = 1; } }
    const coda = [], entra = i => { if (!v[i]) { v[i] = 2; coda.push(i); } };
    if (muri.length) { for (let x = 0; x < w; x++) { entra(x); entra((h - 1) * w + x); } for (let y = 0; y < h; y++) { entra(y * w); entra(y * w + w - 1); } }
    while (coda.length) { const i = coda.pop(), x = i % w; if (x > 0) entra(i - 1); if (x < w - 1) entra(i + 1); if (i >= w) entra(i - w); if (i < w * (h - 1)) entra(i + w); }
    const righe = [];                                          // strisce al coperto, per cancellare l'ombra del sole in un colpo
    // anche i quadretti dei muri che hanno solo coperto intorno: sporgendo oltre la punta di un tramezzo restava un tassello d'ombra
    const coperto = (x, y) => { if (!v[y * w + x]) return true; if (v[y * w + x] !== 1) return false; for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) if (v[j * w + i] === 2) return false; return true; };
    if (muri.length) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (coperto(x, y)) { const da = x; while (x < w && coperto(x, y)) x++; righe.push([da, y, x - da]); }
    return (tetti_ = { chiave, v, w, h, righe, pieno: muri.length > 0 });
  }
  function alChiuso(x, y) { const c = tetti(), i = Math.floor(x * TETTO_PASSI), j = Math.floor(y * TETTO_PASSI); return c.pieno && i >= 0 && j >= 0 && i < c.w && j < c.h && !c.v[j * c.w + i]; }
  function togliIlSole(q, z, ox, oy) {
    const c = tetti(); if (!c.righe.length) return;
    const p = z / TETTO_PASSI;
    q.save(); q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000'; q.beginPath(); for (const [x, y, n] of c.righe) q.rect(ox + x * p, oy + y * p, n * p, p + 0.5); q.fill(); q.restore();
  }
  // le ombre di un oggetto. Vicino a una fiamma l'ombra la fa solo la fiamma, di giorno e di notte: parte da lì e si
  // allarga (p è il punto da cui parte, in caselle). Lontano dalle fiamme comanda il sole, o la luna, coi bordi paralleli
  function ombreDi(o) {
    const so = sole(), notte = quantoNotte(), cat = catalogo.find(k => k.id === o.t), mezzo = cat ? cat.w * (o.s || 1) / 2 : 0, luci = [];
    for (const f of fuochi()) {
      const dx = o.x - f.x, dy = o.y - f.y, d = Math.hypot(dx, dy), bordo = Math.max(0, d - mezzo);
      if (f.di === o || d < 0.3 || bordo >= f.r || chiusi().some(m => muroFra(f, o, m))) continue;   // la fiamma che un oggetto ha dentro o sopra di sé non gli fa ombra; gli oggetti grandi si misurano dal bordo
      luci.push({ w: 1 - bordo / f.r, x: dx / d, y: dy / d, l: 0.8 + 0.7 * bordo / f.r, d, p: f, da: f });
    }
    const tot = luci.reduce((t, l) => t + l.w, 0), tetto = alChiuso(o.x, o.y), out = [];
    // all'aperto il sole (o la luna) fa sempre la sua ombra: di giorno un falò la schiarisce soltanto, di notte la luna sparisce dove arriva una fiamma
    if (!tetto) out.push({ ...so, f: 1 - notte + (lumiDi(o).length ? 0 : notte * FORZA_LUNA * Math.max(0, 1 - tot * 6)) });
    // le fiamme fanno le loro ombre al coperto e di notte, ognuna con la sua parte di forza
    for (const l of luci) out.push({ x: l.x * l.l, y: l.y * l.l, d: l.d, p: l.p, da: l.da, morb: so.morb,
      f: ((tetto ? (1 - notte) * 0.6 : 0) + notte) * Math.min(1, l.w * 6) * Math.min(1, 0.35 + 0.9 * l.w) * Math.sqrt(l.w / tot) });
    return out.filter(l => l.f > 0.04);
  }
  let versoOmbra = o => ombreDi(o).reduce((a, b) => b.f > a.f ? b : a, { x: 0, y: 0, morb: sole().morb, f: 0 });   // la più forte
  // dove il sole non arriva contano le fiamme: l'ombra di sole (o di luna) si schiarisce solo dove la luce di una fiamma
  // arriva davvero, sempre di più avvicinandosi. Dove l'oggetto copre sia il sole sia la fiamma le due ombre si sommano
  // e lì resta scuro. Di giorno una fiamma non toglie mai tutta l'ombra del sole
  function schiarisciVicino(q, z, ox, oy) {
    const luce = luceFiamme(q, z, ox, oy); if (!luce) return;
    q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-out'; q.drawImage(luce, 0, 0); q.restore();
  }
  // dove arriva la luce delle fiamme, tutte insieme. Serve tre volte a ogni ridisegno: si calcola una volta e si tiene
  // finché non cambia qualcosa. Ogni fiamma si disegna solo nel suo riquadro, e solo se si vede
  let luceTenuta = { chiave: null };
  function luceFiamme(q, z, ox, oy) {
    const fiamme = fuochi(); if (!fiamme.length) return null;
    const t = q.getTransform(), W = q.canvas.width, H = q.canvas.height;
    const chiave = JSON.stringify([mieVer, z, ox, oy, t.a, t.b, t.c, t.d, t.e, t.f, W, H, quantoNotte(), D.ogg, D.luci, D.muri, D.porte, D.nascosti, fiamme.map(f => [f.x, f.y, f.r]), catalogo.length, D.ogg.filter(o => { const c = catalogo.find(k => k.id === o.t); return c && immagine(c.file).complete; }).length]);
    if (luceTenuta.chiave === chiave) return luceTenuta.su;
    const k = 0.65 + 0.35 * quantoNotte(), su = luceTenuta.su || document.createElement('canvas'), m = (su.width = W, su.height = H, su.getContext('2d'));
    const k_ = Math.hypot(t.a, t.b) || 1;
    for (const f of fiamme) {
      const cx = t.a * (ox + f.x * z) + t.c * (oy + f.y * z) + t.e, cy = t.b * (ox + f.x * z) + t.d * (oy + f.y * z) + t.f, R = Math.ceil(f.r * z * k_);
      const x0 = Math.max(0, Math.floor(cx - R)), y0 = Math.max(0, Math.floor(cy - R)), x1 = Math.min(W, Math.ceil(cx + R)), y1 = Math.min(H, Math.ceil(cy + R));
      if (x1 <= x0 || y1 <= y0) continue;
      const pezzo = document.createElement('canvas'); pezzo.width = x1 - x0; pezzo.height = y1 - y0;
      const g = pezzo.getContext('2d'); g.setTransform(t.a, t.b, t.c, t.d, t.e - x0, t.f - y0);
      conZona(g, f, z, ox, oy, () => { const x = ox + f.x * z, y = oy + f.y * z, gr = g.createRadialGradient(x, y, 0, x, y, f.r * z); gr.addColorStop(0, `rgba(0,0,0,${k})`); gr.addColorStop(0.5, `rgba(0,0,0,${k * 0.7})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, f.r * z, 0, 7); g.fill(); });
      g.globalCompositeOperation = 'destination-out'; copertiDa(g, z, ox, oy, f);
      m.drawImage(pezzo, x0, y0);
    }
    luceTenuta = { chiave, su }; return su;
  }
  // quello che gli oggetti a terra nascondono a una fiamma: le stesse sagome delle ombre che la fiamma fa di notte
  function copertiDa(g, z, ox, oy, f) {
    for (const o of D.ogg) {
      const cat = catalogo.find(k => k.id === o.t);
      if (nascosto(D, o) || !aTerra(o, cat) || f.di === o) continue;
      const dx = o.x - f.x, dy = o.y - f.y, d = Math.hypot(dx, dy), bordo = Math.max(0, d - cat.w * (o.s || 1) / 2);
      if (d < 0.3 || bordo >= f.r) continue;
      const l = 0.8 + 0.7 * bordo / f.r;
      stendiSagoma(g, z, ox, oy, o, cat, { x: dx / d * l, y: dy / d * l, d, p: f });
    }
  }
  // l'ombra di un oggetto: la sua sagoma trascinata da terra. «so» dice da che parte e quanto; con «so.p» parte da una fiamma
  // quanto è alto un oggetto, in caselle: decide la lunghezza della sua ombra
  let altezza = (o, cat) => cat.alt >= 0 ? cat.alt * (o.s || 1) : (ALTEZZE.find(([n]) => cat.id.includes(n)) || [0, { Alberi: 0.45, Edifici: 0.36, Rocce: 0.18, Strutture: 0.16 }[cat.cat] || 0.12])[1] * (o.s || 1) * 1.4;
  function stendiSagoma(g, z, ox, oy, o, cat, so) {
    const im = immagine(cat.file); if (!im.complete || !im.naturalWidth) return;
    const lato = cat.w * (o.s || 1) * z, alto = lato * im.naturalHeight / im.naturalWidth, h = altezza(o, cat) * z;
    const lunga = Math.hypot(so.x, so.y) * h, n = Math.max(1, Math.ceil(lunga / 2));
    const piu = so.p ? Math.min(0.5, lunga / (so.d * z)) : 0;    // dalla fiamma: la sagoma ingrandita a partire da lì, così i bordi si aprono
    for (let i = 1; i <= n; i++) {
      const s = 1 + piu * i / n, x = so.p ? so.p.x + (o.x - so.p.x) * s : o.x + so.x * h * i / n / z, y = so.p ? so.p.y + (o.y - so.p.y) * s : o.y + so.y * h * i / n / z;
      g.save(); g.translate(ox + x * z, oy + y * z); g.scale(s, s); g.rotate((o.r || 0) * Math.PI / 180); g.drawImage(im, -lato / 2, -alto / 2, lato, alto); g.restore(); }
  }
  // l'ombra dei muri: quella del sole, o della luna, che si schiarisce dove arriva una luce. Dietro il muro la luce non arriva: lì è già buio
  function ombraDeiMuri(q, z, ox, oy, lungo) {
    sagomaMuri(q, z, ox, oy, lungo); togliIlSole(q, z, ox, oy);
    const notte = quantoNotte();
    if (notte) { q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in'; q.fillStyle = `rgba(0,0,0,${1 - notte * (1 - FORZA_LUNA)})`; q.fillRect(0, 0, q.canvas.width, q.canvas.height); q.restore(); }
    schiarisciVicino(q, z, ox, oy);
  }
  // ombre a terra: la sagoma di muri e mobili trascinata dalla base nella direzione del sole. Si raccoglie tutto in una
  // maschera e si tinge una volta sola, così dove due ombre si toccano non diventa più scuro
  function tela(c) { const t = document.createElement('canvas'); t.width = c.canvas.width; t.height = c.canvas.height; const q = t.getContext('2d'); q.setTransform(c.getTransform()); return [t, q]; }
  function sagomaMuri(q, z, ox, oy, lungo) {
    const so = sole();
    const giro = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const guscio = pt => {                                   // inviluppo convesso, sempre nello stesso verso
      pt.sort((a, b) => a.x - b.x || a.y - b.y);
      const meta = v => { const h = []; for (const p of v) { while (h.length > 1 && giro(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
      return [...meta(pt), ...meta([...pt].reverse())];
    };
    q.fillStyle = '#000'; q.beginPath();
    for (const m of chiusi()) {
      const dx = m.x2 - m.x1, dy = m.y2 - m.y1, l = Math.hypot(dx, dy) || 1, r = (m.sp || 0.13) / 2, ux = dx / l * r, uy = dy / l * r, pt = [];
      for (const [x, y] of [[m.x1 - ux - uy, m.y1 - uy + ux], [m.x1 - ux + uy, m.y1 - uy - ux], [m.x2 + ux - uy, m.y2 + uy + ux], [m.x2 + ux + uy, m.y2 + uy - ux]]) pt.push({ x, y }, { x: x + so.x * lungo, y: y + so.y * lungo });
      guscio(pt).forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](ox + p.x * z, oy + p.y * z)); q.closePath();
    }
    q.fill();
  }
  // i mobili hanno un'ombra che parte dalla base, lunga secondo quanto sono alti (in caselle)
  const MOBILI = ['Interni di casa', 'Arredi', 'Oggetti'];
  const ALTEZZE = [['sgabello', 0.07], ['sedia', 0.08], ['panca', 0.08], ['letto', 0.09], ['culla', 0.09], ['vasca', 0.09], ['armadio', 0.26], ['libreria', 0.24], ['forno', 0.22], ['camino', 0.22], ['specchio', 0.2], ['paravento', 0.2], ['credenza', 0.14], ['lavello', 0.14]];
  let mobile = cat => !!cat && MOBILI.includes(cat.cat) && !SENZA_OMBRA.includes(cat.id);
  let aTerra = (o, cat) => !!cat && !o.ombra && cat.alt !== 0 && liv(o) <= 1 && !['Piante', 'Luci'].includes(cat.cat) && !SENZA_OMBRA.includes(cat.id) && !eFiamma(o);
  // l'ombra di una fiamma non passa sotto il mobile accanto per rispuntare di là come un tassello staccato: si ferma al suo bordo
  let fermaOmbra = (o, cat, so) => {
    const h = altezza(o, cat), dx = so.x * h, dy = so.y * h, [w, a] = ingombro(o); let k = 1;
    for (const m of D.ogg) {
      if (m === o || nascosto(D, m) || !aTerra(m, catalogo.find(c => c.id === m.t))) continue;
      const [mw, ma] = ingombro(m), vx = Math.abs(m.x - o.x) - (w + mw) / 2, vy = Math.abs(m.y - o.y) - (a + ma) / 2;   // lo spazio tra i due, sui due assi
      if (vy < 0 && vx > -0.05 && vx < 0.3 && dx * (m.x - o.x) > 0 && Math.abs(dx) > Math.max(0, vx)) k = Math.min(k, Math.max(0, vx) / Math.abs(dx));
      if (vx < 0 && vy > -0.05 && vy < 0.3 && dy * (m.y - o.y) > 0 && Math.abs(dy) > Math.max(0, vy)) k = Math.min(k, Math.max(0, vy) / Math.abs(dy));
    }
    return k < 1 ? { ...so, x: so.x * k, y: so.y * k } : so;
  };
  function sagomaMobili(q, z, ox, oy) {
    const strati = {}, fiamme = {};                          // sole e fiamme a parte, una maschera per ogni forza: dove le ombre si toccano non si sommano
    for (const o of D.ogg) {
      const cat = catalogo.find(k => k.id === o.t);
      if (nascosto(D, o) || !aTerra(o, cat)) continue;
      for (let so of ombreDi(o)) {
        if (so.p) so = fermaOmbra(o, cat, so);
        const forza = Math.max(1, Math.round(so.f * 6)), chi = so.p ? fiamme : strati, g = (chi[forza] = chi[forza] || tela(q))[1];
        const stendi = () => stendiSagoma(g, z, ox, oy, o, cat, so);
        if (so.da && D.muri.length) conZona(g, { ...so.da, r: so.da.r + 3 }, z, ox, oy, stendi); else stendi();   // l'ombra si ferma al muro come la luce
      }
    }
    const stendiSu = (su, chi) => { for (const forza in chi) { su.save(); su.setTransform(1, 0, 0, 1, 0, 0); su.globalAlpha = forza / 6; su.drawImage(chi[forza][0], 0, 0); su.restore(); } };
    const [sole_, g] = tela(q); stendiSu(g, strati); schiarisciVicino(g, z, ox, oy);
    q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(sole_, 0, 0); q.restore(); stendiSu(q, fiamme);
  }
  function stendiOmbra(c, z, maschera, q, alfa) {
    const so = sole(), t = c.getTransform(), k = Math.hypot(t.a, t.b) || 1;
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#22140e'; q.fillRect(0, 0, maschera.width, maschera.height);
    c.save(); c.globalAlpha = alfa; sfumaImmagine(c, maschera, z * k * (0.004 + 0.012 * so.morb), '#22140e'); c.restore();
  }
  // ombre e oggetti a terra cambiano solo quando cambia la scena: spostando la vista si riusano, con un po' di margine attorno.
  // Se un plugin ha sostituito una funzione si ridisegna sempre, perché non si sa da cosa dipenda
  const tenuti = {}; let toccato = false, diretto = false;   // diretto: si disegna un pezzo fuori schermo, senza toccare quello tenuto da parte
  function tieni(nome, c, z, ox, oy, disegna) {
    const t = c.getTransform(); if (toccato || diretto || t.b || t.c) return disegna(c, z, ox, oy);
    const W = c.canvas.width, H = c.canvas.height, px = t.a * ox + t.e, py = t.d * oy + t.f;   // dove cade l'angolo della mappa
    let pronte = 0; for (const i of immagini.values()) if (i.complete) pronte++;
    const chiave = JSON.stringify([mieVer, z, t.a, t.d, W, H, pronte, catalogo.length, D.w, D.h, D.ogg, D.muri, D.porte, D.luci, D.ombre, D.sole, D.atm, D.tetto, D.nascosti]);
    let e = tenuti[nome];
    if (!e || e.chiave !== chiave || Math.abs(px - e.px) > e.mx || Math.abs(py - e.py) > e.my) {
      const mossa = !!e && e.chiave === chiave, mx = mossa ? Math.round(W * 0.2) : 0, my = mossa ? Math.round(H * 0.2) : 0;   // il margine solo quando si sta spostando
      const su = document.createElement('canvas'); su.width = W + 2 * mx; su.height = H + 2 * my;
      const g = su.getContext('2d'); g.setTransform(t.a, 0, 0, t.d, t.e + mx, t.f + my); disegna(g, z, ox, oy);
      e = tenuti[nome] = { chiave, px, py, mx, my, su };
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(e.su, Math.round(px - e.px) - e.mx, Math.round(py - e.py) - e.my); c.restore();
  }
  function ombreMuri(c, z, ox, oy) {
    const f = D.ombre || 0; if (!f) return;
    const [m, q] = tela(c); ombraDeiMuri(q, z, ox, oy, 0.7); sagomaMobili(q, z, ox, oy); stendiOmbra(c, z, m, q, Math.min(0.88, 0.7 * f * (1 + 0.4 * quantoNotte())));
  }
  // gli oggetti a terra: l'ombra del muro cade anche sopra di loro, un po' più corta perché sono alti
  function oggettiATerra(c, z, ox, oy) {
    const f = D.ombre || 0; if (!f || !D.muri.length) return disegnaOggetti(c, z, ox, oy, [0, 1]);
    const [t, q] = tela(c); disegnaOggetti(q, z, ox, oy, [0, 1]);
    const [m, mq] = tela(c); ombraDeiMuri(mq, z, ox, oy, 0.45);
    q.save(); q.globalCompositeOperation = 'source-atop'; stendiOmbra(q, z, m, mq, Math.min(0.7, 0.6 * f)); q.restore();
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(t, 0, 0); c.restore();
  }
  const SENZA_OMBRA = ['oggetto:tappeto', 'oggetto:ragnatela', 'oggetto:pozzanghera', 'oggetto:botola', 'oggetto:piastra-trappola', 'oggetto:scala-chiocciola', 'oggetto:grata', 'interno:finestra'];
  function ombraDiffusa(c, z, cat, k, o) {
    const f = D.ombre || 0; if (!f || !cat || ['Piante', 'Luci'].includes(cat.cat) || SENZA_OMBRA.includes(cat.id)) return;
    const alto = cat.cat === 'Alberi' ? 0.5 : cat.cat === 'Edifici' ? 0.4 : 0.2;
    if (o && (eFiamma(o) || aTerra(o, cat))) return;
    const so = o ? versoOmbra(o) : sole(); c.shadowColor = `rgba(10,8,20,${(0.75 * f).toFixed(2)})`; c.shadowBlur = z * (0.008 + 0.024 * so.morb) * k; c.shadowOffsetX = z * alto * 1.25 * so.x * k; c.shadowOffsetY = z * alto * 1.25 * so.y * k;
  }
  // atmosfera: saturazione, tinta di luce (calda, fredda…) e bordi scuri, senza dover accendere il buio
  function atmosfera(c, z, ox, oy) {
    const a = D.atm; if (!a) return;
    const W = D.w * z, H = D.h * z, tutto = () => c.fillRect(ox, oy, W, H);
    c.save();
    if (a.sat !== undefined && a.sat !== 1) { c.globalCompositeOperation = 'saturation'; c.globalAlpha = Math.min(1, Math.abs(a.sat - 1)); c.fillStyle = a.sat < 1 ? '#808080' : '#ff0000'; tutto(); }
    if (a.forza) { c.globalCompositeOperation = 'soft-light'; c.globalAlpha = Math.min(1, a.forza * 1.6); c.fillStyle = a.tinta; tutto(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = a.forza * 0.35; tutto(); }
    if (a.notte) {
      // il buio della notte, bucato dove ci sono luci e fuochi, che scaldano quello che hanno intorno
      const T0 = c.getTransform(), velo = document.createElement('canvas'); velo.width = c.canvas.width; velo.height = c.canvas.height;
      const q = velo.getContext('2d'); q.setTransform(T0); q.fillStyle = `rgba(14,24,62,${(0.8 * a.notte).toFixed(2)})`; q.fillRect(ox, oy, W, H);
      const luci = fuochi();
      const alone = (g, f, col0, col1) => conZona(g, f, z, ox, oy, () => { const x = ox + f.x * z, y = oy + f.y * z, gr = g.createRadialGradient(x, y, 0, x, y, f.r * z); gr.addColorStop(0, col0); gr.addColorStop(0.45, col1); gr.addColorStop(1, col1.slice(0, 7) + '00'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, f.r * z, 0, 7); g.fill(); });
      const [bordo, bq] = tela(c), k = Math.hypot(T0.a, T0.b) || 1;
      const bv = sfoca(bq, z * k * 0.15, '#000'); bv.strokeStyle = '#000'; bv.lineCap = 'round';
      for (const m of D.muri) { bv.lineWidth = z * Math.max(0.2, (m.sp || 0) * 0.55); bv.beginPath(); bv.moveTo(ox + m.x1 * z, oy + m.y1 * z); bv.lineTo(ox + m.x2 * z, oy + m.y2 * z); bv.stroke(); }
      aFuoco(bv);
      const stendi = (su, modo, alfa, disegna) => {
        const [t, g] = tela(c); disegna(g);
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.drawImage(bordo, 0, 0);
        su.save(); su.setTransform(1, 0, 0, 1, 0, 0); su.globalCompositeOperation = modo; su.globalAlpha = alfa; su.drawImage(t, 0, 0); su.restore();
      };
      stendi(q, 'destination-out', 1, g => { for (const f of luci) alone(g, f, '#0000008c', '#00000054'); });
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(velo, 0, 0); c.restore();
      // la luce scalda: l'arancio del fuoco si mescola al colore della luce, più forte vicino alla fiamma
      stendi(c, 'overlay', 0.55 * a.notte, g => { for (const f of luci) alone(g, f, '#ffac3cee', '#ffa03088'); });
      stendi(c, 'lighter', 0.11 * a.notte, g => { for (const f of luci) alone(g, { ...f, r: f.r * 0.55 }, f.col + 'ff', '#ffa03088'); });
      stendi(c, 'lighter', 0.45 * a.notte, g => { for (const f of luci) alone(g, { ...f, r: 0.3 }, f.col + 'ff', f.col + '66'); });
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    if (a.vign) {
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      const g = c.createRadialGradient(ox + W / 2, oy + H / 2, Math.min(W, H) * 0.3, ox + W / 2, oy + H / 2, Math.hypot(W, H) * 0.56);
      g.addColorStop(0, 'rgba(10,6,20,0)'); g.addColorStop(1, `rgba(10,6,20,${(0.8 * a.vign).toFixed(2)})`); c.fillStyle = g; tutto();
    }
    c.restore();
  }
  function disegnaMuri(c, z, ox, oy) {
    const spessi = D.muri.filter(m => m.mat);
    if (spessi.length) disegnaMuriSpessi(c, z, ox, oy, spessi);
    c.lineCap = 'round';
    for (const m of D.muri) if (!m.mat) { c.strokeStyle = '#2a2420'; c.lineWidth = Math.max(2, z * 0.13); c.beginPath(); c.moveTo(ox + m.x1 * z, oy + m.y1 * z); c.lineTo(ox + m.x2 * z, oy + m.y2 * z); c.stroke(); }
    for (const m of D.porte) {
      const x1 = ox + m.x1 * z, y1 = oy + m.y1 * z, x2 = ox + m.x2 * z, y2 = oy + m.y2 * z, sp = m.sp || spessoreSotto(m), l = Math.max(0.13, sp * 0.4); c.lineCap = sp ? 'butt' : 'round';
      if (m.segreta) { if (m.sp) disegnaMuriSpessi(c, z, ox, oy, [{ ...m, mat: (D.muri.find(q => q.mat) || {}).mat || 'pietra', sp: m.sp }]); else { c.strokeStyle = '#2a2420'; c.lineWidth = Math.max(2, z * 0.13); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); } continue; }
      c.strokeStyle = '#2a2420'; c.lineWidth = Math.max(3, z * (l + 0.07)); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      c.strokeStyle = '#b8864b'; c.lineWidth = Math.max(2, z * l); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
  }
  // fin dove arriva una luce: muri e porte (chiuse) la fermano, come nel tavolo. Punti in caselle, in giro attorno alla luce
  function zonaLuce(l) {
    const muri = [...D.muri, ...D.porte].filter(m => { const d = distSeg(l, m); return d > 0.05 && d < l.r; });
    if (!muri.length) return null;
    const angoli = []; for (let i = 0; i < 48; i++) angoli.push(i / 48 * 2 * Math.PI - Math.PI);
    for (const m of muri) for (const [x, y] of [[m.x1, m.y1], [m.x2, m.y2]]) { const a = Math.atan2(y - l.y, x - l.x); angoli.push(a - 1e-4, a, a + 1e-4); }
    return angoli.sort((a, b) => a - b).map(a => {
      const dx = Math.cos(a), dy = Math.sin(a); let t = l.r * 1.05;
      for (const m of muri) {
        const ex = m.x2 - m.x1, ey = m.y2 - m.y1, det = ex * dy - ey * dx; if (Math.abs(det) < 1e-9) continue;
        const u = (dx * (m.y1 - l.y) - dy * (m.x1 - l.x)) / det, v = (ex * (m.y1 - l.y) - ey * (m.x1 - l.x)) / det;
        if (u >= 0 && u <= 1 && v > 0 && v < t) t = v;
      }
      return [l.x + dx * t, l.y + dy * t];
    });
  }
  function conZona(c, l, z, ox, oy, fn) {
    const zona = zonaLuce(l); c.save();
    if (zona) { c.beginPath(); zona.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](ox + x * z, oy + y * z)); c.closePath(); c.clip(); }
    fn(); c.restore();
  }
  // effetto luci: scurisce la mappa e la illumina attorno alle luci. Si applica solo qui e nell'immagine esportata
  function effettoLuci(c, z, ox, oy, W, H) {
    const fx = D.fx; if (!fx || !fx.on) return;
    const o = document.createElement('canvas'); o.width = Math.max(1, Math.ceil(W)); o.height = Math.max(1, Math.ceil(H));
    const k = o.getContext('2d'); k.fillStyle = fx.tinta || '#0a0c1e'; k.globalAlpha = Math.max(0, Math.min(0.92, fx.buio)); k.fillRect(ox, oy, D.w * z, D.h * z); k.globalAlpha = 1;
    k.globalCompositeOperation = 'destination-out';
    const luci = fuochi();
    for (const l of luci) { const x = ox + l.x * z, y = oy + l.y * z, g = k.createRadialGradient(x, y, 0, x, y, l.r * z); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); conZona(k, l, z, ox, oy, () => { k.fillStyle = g; k.beginPath(); k.arc(x, y, l.r * z, 0, 7); k.fill(); }); }
    c.drawImage(o, 0, 0);
    c.save(); c.globalCompositeOperation = 'soft-light';
    for (const l of luci) { const x = ox + l.x * z, y = oy + l.y * z, g = c.createRadialGradient(x, y, 0, x, y, l.r * z * 0.8); g.addColorStop(0, l.col + 'cc'); g.addColorStop(1, l.col + '00'); conZona(c, l, z, ox, oy, () => { c.fillStyle = g; c.beginPath(); c.arc(x, y, l.r * z * 0.8, 0, 7); c.fill(); }); }
    c.restore();
  }
  function disegnaMappa(c, z, ox, oy, W, H) {
    c.fillStyle = '#d9cfae'; c.fillRect(ox, oy, D.w * z, D.h * z);
    const dentro = fn => { c.save(); c.beginPath(); c.rect(ox, oy, D.w * z, D.h * z); c.clip(); fn(); c.restore(); };   // niente sborda dalla mappa (i muri sì, per non dimezzare quelli sul bordo)
    dentro(() => { if (D.dungeon) disegnaDungeon(c, z, ox, oy); else { disegnaTerreno(c, z, ox, oy); if (D.esa) disegnaEsagoni(c, z, ox, oy); } disegnaTracciati(c, z, ox, oy); disegnaScogliere(c, z, ox, oy); tieni('ombre', c, z, ox, oy, ombreMuri); tieni('terra', c, z, ox, oy, oggettiATerra); }); disegnaMuri(c, z, ox, oy); dentro(() => { disegnaOggetti(c, z, ox, oy, [2, 3]); disegnaZone(c, z, ox, oy); });
    atmosfera(c, z, ox, oy);
    effettoLuci(c, z, ox, oy, W || D.w * z, H || D.h * z);
  }
  // come si vedrà nel tavolo: alla porta il muro finisce, e la porta prende la misura del muro
  function conPorteAperte(p) {
    if (!p.porte.length) return p;
    return { ...p, muri: muriTagliati(p), porte: p.porte.map(m => ({ ...m, sp: spessoreSotto(m, p.muri) })) };
  }
  // ---- oggetti che si muovono (o.mov = { tipo: 'gira' | 'ondeggia' | 'percorso', vel: 1..3 }; per il percorso anche pts, giro, volta, r0 e punti [{ u: da 0 a 1 lungo la strada, tipo, s: secondi }]) ----
  // Sullo schermo non stanno nel disegno della mappa (che si tiene da parte e si riusa): vanno su una tela sopra, rifatta a ogni
  // fotogramma. Nell'immagine esportata restano fermi dove sono; al tavolo li muove mappa-moto.js. Il tempo è quello dell'orologio.
  const MOTI = ['gira', 'ondeggia', 'percorso'], GIRO = [14, 7, 3], ONDA = [4.5, 2.8, 1.5];       // secondi per un giro o un'ondata: lenta, media, veloce
  const PASSO = [0.7, 1.5, 3], VOLTATA = 0.8;                // percorso: caselle al secondo, e secondi per girarsi in fondo
  // da che parte sta il «davanti» dei disegni che ne hanno uno (gradi, 90 = in basso); per gli altri, in alto
  const FRONTE = { 'oggetto:carro': 90 };
  let motoDi = o => o.mov && MOTI.includes(o.mov.tipo) && (o.mov.tipo !== 'percorso' || Array.isArray(o.mov.pts) && o.mov.pts.length > 1) ? o.mov.tipo : '';
  let velDi = o => Math.max(1, Math.min(3, Math.round(+(o.mov && o.mov.vel) || 2)));
  let fermoPerScelta = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  // la mappa come si disegna sullo schermo: senza gli oggetti in movimento
  let senzaMossi = p => fermoPerScelta() || !p.ogg.some(motoDi) ? p : { ...p, ogg: p.ogg.filter(o => !motoDi(o)) };
  // il percorso: punti [dx, dy] rispetto all'oggetto (spostandolo, la strada lo segue). Le lunghezze si contano una volta sola
  const misure = new WeakMap();
  let stradaDi = (pts, giro) => {
    let m = misure.get(pts);
    if (!m || m.giro !== giro) {
      const q = giro ? [...pts, pts[0]] : pts, a = [0];
      for (let i = 1; i < q.length; i++) a.push(a[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
      misure.set(pts, m = { q, a, lungo: a[a.length - 1], giro });
    }
    return m;
  };
  // dove si è dopo d caselle di strada, e verso dove si guarda (gradi)
  let lungoStrada = (m, d) => {
    let lo = 0, hi = m.a.length - 2; while (lo < hi) { const n = (lo + hi + 1) >> 1; if (m.a[n] <= d) lo = n; else hi = n - 1; }
    const p = m.q[lo], q = m.q[lo + 1], k = Math.max(0, Math.min(1, (d - m.a[lo]) / (m.a[lo + 1] - m.a[lo] || 1)));
    // la direzione si prende su un tratto un po' lungo, se no il disegno a mano fa tremare l'oggetto
    const su = x => { let i = 0; while (i < m.a.length - 2 && m.a[i + 1] < x) i++; const t = (x - m.a[i]) / (m.a[i + 1] - m.a[i] || 1); return [m.q[i][0] + (m.q[i + 1][0] - m.q[i][0]) * t, m.q[i][1] + (m.q[i + 1][1] - m.q[i][1]) * t]; };
    const da = su(Math.max(0, d - 0.4)), a = su(Math.min(m.lungo, d + 0.4));
    return { x: p[0] + (q[0] - p[0]) * k, y: p[1] + (q[1] - p[1]) * k, ang: Math.atan2(a[1] - da[1], a[0] - da[0]) * 180 / Math.PI };
  };
  // i punti sulla strada: «aspetta» ferma per s secondi; «accelera» e «rallenta» cambiano passo fino al punto seguente
  const PUNTI = { aspetta: 1, accelera: 2.2, rallenta: 0.45 }, SFUMA = 0.8;          // moltiplicatore del passo; caselle per passare da un passo all'altro
  const orari = new WeakMap(), SENZA = [];
  // l'orario di un viaggio: a che secondo si è a quante caselle. Si conta una volta per strada, punti e velocità
  let orarioDi = (m, punti, passo) => {
    let perStrada = orari.get(punti); if (!perStrada) orari.set(punti, perStrada = new WeakMap());
    let per = perStrada.get(m); if (!per) perStrada.set(m, per = new Map());
    let q = per.get(passo); if (q) return q;
    const p = punti.map(x => ({ d: x.u * m.lungo, k: PUNTI[x.tipo], s: x.tipo === 'aspetta' ? x.s : 0 })).sort((a, b) => a.d - b.d);
    const t = [0], d = [0]; let ora = 0, qui = 0, i = 0, k = 1, prima = 1, cambio = 0;
    while (qui < m.lungo - 1e-6 || i < p.length) {
      if (i < p.length && p[i].d <= qui + 1e-6) { if (p[i].s) { ora += p[i].s; t.push(ora); d.push(qui); } prima = k; k = p[i].k; cambio = qui; i++; continue; }
      const fino = Math.min(m.lungo, i < p.length ? p[i].d : m.lungo, qui + 0.1), v = passo * (prima + (k - prima) * Math.min(1, ((qui + fino) / 2 - cambio) / SFUMA));
      ora += (fino - qui) / v; qui = fino; t.push(ora); d.push(qui);
    }
    per.set(passo, q = { t, d, durata: ora || 1 });
    return q;
  };
  let alSecondo = (q, t) => {
    let lo = 0, hi = q.t.length - 2; while (lo < hi) { const n = (lo + hi + 1) >> 1; if (q.t[n] <= t) lo = n; else hi = n - 1; }
    if (hi < 0) return 0;
    return q.d[lo] + (q.d[lo + 1] - q.d[lo]) * Math.max(0, Math.min(1, (t - q.t[lo]) / (q.t[lo + 1] - q.t[lo] || 1)));
  };
  let sullaStrada = (o, t) => {
    const giro = !!o.mov.giro, m = stradaDi(o.mov.pts, giro), q_ = orarioDi(m, o.mov.punti || SENZA, PASSO[velDi(o) - 1]), T1 = q_.durata;
    let d, indietro = 0;                                      // indietro: 0 = va, 1 = torna, in mezzo si sta girando
    if (giro) d = alSecondo(q_, t % T1);
    else {
      const k = t % (2 * (T1 + VOLTATA));
      if (k < T1) d = alSecondo(q_, k);
      else if (k < T1 + VOLTATA) { d = m.lungo; indietro = (k - T1) / VOLTATA; }
      else if (k < 2 * T1 + VOLTATA) { d = alSecondo(q_, 2 * T1 + VOLTATA - k); indietro = 1; }      // il ritorno è l'andata a rovescio
      else { d = 0; indietro = 1 + (k - 2 * T1 - VOLTATA) / VOLTATA; }
    }
    const q = lungoStrada(m, d), r = o.mov.volta === false ? o.r || 0 : q.ang + indietro * 180 - (FRONTE[o.t] ?? -90) + (o.r || 0) - (o.mov.r0 || 0);
    return { ...o, x: o.x + q.x, y: o.y + q.y, r };
  };
  let mossoA = (o, t) => {                                   // dov'è e come è girato l'oggetto al secondo t
    const v = velDi(o) - 1;
    if (motoDi(o) === 'percorso') return sullaStrada(o, t);
    if (motoDi(o) === 'gira') return { ...o, r: (o.r || 0) + (t / GIRO[v] % 1) * 360 };
    const a = (t / ONDA[v]) * 2 * Math.PI + o.x * 1.7 + o.y * 2.3;                     // ognuno per conto suo
    return { ...o, x: o.x + 0.05 * Math.cos(a * 0.5), y: o.y + 0.07 * Math.sin(a), r: (o.r || 0) + 3 * Math.sin(a * 0.5 + 1) };
  };
  // le parti mobili da portare al tavolo: per ognuna un'immagine piccola (dritta e senza ombra, con i colori dell'atmosfera) e come si muove
  let mosse = cella => P.ogg.filter(o => motoDi(o) && !o.segreto && !nascosto(P, o)).slice(0, 60).map(o => {
    const s = figurina(o, cella); if (!s) return null;
    // le sue luci (fuochi, torce, lanterne): al tavolo si muovono con lui. Posto rispetto al centro, come se fosse dritto
    const luci = fuochi({ ...P, ogg: [{ ...o, r: 0 }] }).filter(l => l.di).map(l => ({ dx: +(l.x - o.x).toFixed(2), dy: +(l.y - o.y).toFixed(2), r: l.r, col: l.col }));
    const buio = Math.max(quantoNotteDi(P), P.fx.on ? P.fx.buio : 0);
    return { t: o.t, x: o.x, y: o.y, r: o.r || 0, liv: liv(o), mov: o.mov, ...(luci.length ? { luci, buio: +buio.toFixed(2), din: !(P.fx.on && !P.fx.dinamiche) } : {}), ...s };
  }).filter(Boolean).sort((a, b) => a.liv - b.liv);
  let quantoNotteDi = p => Math.min(1, ((p.atm && p.atm.notte) || 0) / 0.75);
  let figurina = (o, cella) => {
    const def = OGG[o.t], cat = catalogo.find(q => q.id === o.t), ed = EDIF[o.t], k = o.s || 1;
    const im = cat && !def && !ed ? immagine(cat.file) : null;
    if (im && !(im.complete && im.naturalWidth)) return null;
    if (!def && !ed && !im) return null;
    const lato = ed ? Math.max(o.cw || ed.cw, o.ch || ed.ch) * k : (def ? def.w : cat.w) * k;
    const alta = im ? lato * im.naturalHeight / im.naturalWidth : lato;
    const spazio = Math.max(lato, alta) * (im ? 1.05 : 1.6) + 0.2, z = Math.max(8, Math.min(cella, 384 / spazio)), n = Math.ceil(spazio * z);
    const c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'), prima = D;
    try {
      D = { ...P, w: n / z, h: n / z, atm: P.atm && { ...P.atm, vign: 0 } };
      g.save(); g.translate(n / 2, n / 2);
      if (ed) edificio(g, z, { ...o, ombra: true }, 1);
      else if (def) { g.scale(z * lato, z * lato); def.d(g, o); }
      else g.drawImage(window.LibreForme.veste(im, cat.id, o), -lato * z / 2, -alta * z / 2, lato * z, alta * z);
      g.restore();
      const forma = document.createElement('canvas'); forma.width = forma.height = n; forma.getContext('2d').drawImage(c, 0, 0);
      atmosfera(g, z, 0, 0);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(forma, 0, 0);
    } finally { D = prima; }
    // si ritaglia il vuoto, lasciando il centro al centro
    const a = g.getImageData(0, 0, n, n).data; let mx = 0, my = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (a[(y * n + x) * 4 + 3] > 8) { mx = Math.max(mx, Math.abs(x + 0.5 - n / 2)); my = Math.max(my, Math.abs(y + 0.5 - n / 2)); }
    if (!mx) return null;
    const w = Math.min(n, Math.ceil(mx) * 2), h = Math.min(n, Math.ceil(my) * 2), q = document.createElement('canvas'); q.width = w; q.height = h;
    q.getContext('2d').drawImage(c, -(n - w) / 2, -(n - h) / 2);
    return { w: +(w / z).toFixed(3), h: +(h / z).toFixed(3), img: q.toDataURL('image/webp', 0.9) };
  };
  let tMoto = 0, telaMoto = null, ultimoMoto = 0;
  function muoviOggetti() {
    cancelAnimationFrame(tMoto); tMoto = 0;
    const serve = radice && !radice.hidden && cv && !fermoPerScelta() && (PV || P).ogg.some(motoDi);
    if (!serve) { if (telaMoto) telaMoto.remove(); telaMoto = null; return; }
    if (!telaMoto || !telaMoto.isConnected) { telaMoto = document.createElement('canvas'); telaMoto.className = 'mmMoto'; telaMoto.setAttribute('aria-hidden', 'true'); telaMoto.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; cv.after(telaMoto); }
    disegnaMossi();
    const giro = ora => { tMoto = requestAnimationFrame(giro); if (ora - ultimoMoto < 30 || !radice || radice.hidden) return; ultimoMoto = ora; disegnaMossi(); };   // 30 al secondo: basta e consuma meno
    tMoto = requestAnimationFrame(giro);
  }
  function disegnaMossi() {
    if (!telaMoto || !cv.width) return;
    if (telaMoto.width !== cv.width || telaMoto.height !== cv.height) { telaMoto.width = cv.width; telaMoto.height = cv.height; }
    const g = telaMoto.getContext('2d'), d = cv.width / cv.getBoundingClientRect().width || 1, { x, y, z } = vista, t = Date.now() / 1000;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, telaMoto.width, telaMoto.height); g.setTransform(d, 0, 0, d, 0, 0);
    const prima = D, tela = ctx, doc = PV || P;
    const sc = sel && sel.k === 'ogg' ? P.ogg[sel.i] : null, strade = doc.ogg.filter(o => motoDi(o) === 'percorso' && !nascosto(doc, o));
    try {
      // il posto di partenza, in trasparenza: è lì che si clicca per sceglierlo
      if (strade.length) { g.save(); g.globalAlpha = 0.35; D = { ...doc, ogg: strade }; disegnaOggetti(g, z, x, y, [0, 1, 2, 3]); g.restore(); }
      if (sc && motoDi(sc) === 'percorso') { const m = stradaDi(sc.mov.pts, !!sc.mov.giro); disegnaStrada(g, m.q.map(([a, b]) => [x + (sc.x + a) * z, y + (sc.y + b) * z])); }
      D = { ...doc, ogg: doc.ogg.filter(motoDi).map(o => mossoA(o, t)) };
      // di notte l'alone di fuochi e lanterne va con loro (nel disegno della mappa non ci sono: sono in movimento)
      if (quantoNotteDi(doc)) for (const f of fuochi({ ...D, luci: [] })) {
        const cx = x + f.x * z, cy = y + f.y * z, gr = g.createRadialGradient(cx, cy, 0, cx, cy, f.r * z);
        gr.addColorStop(0, 'rgba(255,175,80,.34)'); gr.addColorStop(0.45, 'rgba(255,160,60,.18)'); gr.addColorStop(1, 'rgba(255,160,60,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, f.r * z, 0, 7); g.fill();
      }
      disegnaOggetti(g, z, x, y, [0, 1, 2, 3]);
      D = prima;
      if (sc && motoDi(sc) === 'percorso') disegnaPuntiStrada(g, sc, stradaDi(sc.mov.pts, !!sc.mov.giro));
      // il segno di quello scelto va sopra, se no l'oggetto lo copre
      ctx = g; const scelti = [sel, ...gruppo().map(s => ({ k: nomeSel(s.k), i: P[s.k].indexOf(s.o) }))].filter(s => s && s.k === 'ogg' && P.ogg[s.i] && motoDi(P.ogg[s.i]));
      for (const s of scelti) evidenzia(s);
      if (scelti.length && sel) disegnaManiglie();
    } finally { D = prima; ctx = tela; }
  }
  let disegnaStrada = (g, punti) => {
    g.save(); g.lineCap = g.lineJoin = 'round'; g.beginPath(); punti.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b));
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.setLineDash([8, 6]); g.stroke(); g.restore();
  };
  const SEGNO = { aspetta: ['#6b4ef0', 'Aspetta'], accelera: ['#2e8b57', 'Accelera'], rallenta: ['#c4701c', 'Rallenta'] };
  // dove cade sullo schermo un punto a frazione u della strada dell'oggetto o
  let postoSu = (o, m, u) => { const q = lungoStrada(m, u * m.lungo); return [vista.x + (o.x + q.x) * vista.z, vista.y + (o.y + q.y) * vista.z]; };
  let disegnaPuntiStrada = (g, o, m) => {
    g.save(); g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of o.mov.punti || []) {
      const [x, y] = postoSu(o, m, p.u), col = SEGNO[p.tipo][0], testo = p.tipo === 'aspetta' ? '❚❚ ' + p.s + ' s' : p.tipo === 'accelera' ? '▲▲' : '▼', w = g.measureText(testo).width + 16;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
      g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = col; g.fill(); g.stroke();
      g.beginPath(); g.roundRect(x - w / 2, y - 42, w, 22, 11); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText(testo, x, y - 30);
    }
    g.restore();
  };
  // il clic sulla strada dell'oggetto scelto: un punto nuovo (menu), o uno che c'è (trascinato scorre lungo la strada, toccato riapre il menu)
  let toccaStrada = e => {
    const o = sel && sel.k === 'ogg' && P.ogg[sel.i]; if (!o || motoDi(o) !== 'percorso' || fermoPerScelta() || maniglia(e)) return false;
    const m = stradaDi(o.mov.pts, !!o.mov.giro), r = cv.getBoundingClientRect(), tol = e.pointerType === 'touch' ? 22 : 10;
    const vicino = ev => {                                  // il punto della strada più vicino al puntatore
      const px = ev.clientX - r.left, py = ev.clientY - r.top; let meglio = { dist: Infinity, u: 0 };
      for (let d = 0; d <= m.lungo; d += 0.1) { const [x, y] = postoSu(o, m, d / m.lungo), dist = Math.hypot(x - px, y - py); if (dist < meglio.dist) meglio = { dist, u: d / m.lungo }; }
      return meglio;
    };
    const punti = o.mov.punti || [], px = e.clientX - r.left, py = e.clientY - r.top;
    let i = punti.findIndex(p => { const [x, y] = postoSu(o, m, p.u); return Math.hypot(x - px, y - py) <= tol + 4 || Math.abs(px - x) <= 22 && Math.abs(py - (y - 31)) <= 13; });
    const qui = vicino(e);
    if (i < 0 && (qui.dist > tol || qui.u * m.lungo < 0.6)) return false;     // lontano dalla strada, o sull'oggetto stesso
    let mosso = false;
    const muovi_ = ev => {
      if (ev.pointerId !== e.pointerId || i < 0 || !mosso && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return;
      if (!mosso) { mosso = true; punto(); }
      o.mov = { ...o.mov, punti: o.mov.punti.map((p, n) => n === i ? { ...p, u: +vicino(ev).u.toFixed(4) } : p) }; salvaAuto(); disegnaMossi();
    };
    const su_ = ev => {
      if (ev.pointerId !== e.pointerId) return;
      cv.removeEventListener('pointermove', muovi_); cv.removeEventListener('pointerup', su_); cv.removeEventListener('pointercancel', su_);
      if (ev.type === 'pointerup' && !mosso) apriMenuPunto(ev, i, i < 0 ? qui.u : punti[i].u);
    };
    cv.addEventListener('pointermove', muovi_); cv.addEventListener('pointerup', su_); cv.addEventListener('pointercancel', su_);
    return true;
  };
  let apriMenuPunto = (ev, i, u) => {
    chiudiMenuArea(true);
    const o = sel && sel.k === 'ogg' && P.ogg[sel.i]; if (!o || motoDi(o) !== 'percorso') return;
    const punti = o.mov.punti || [], c = punti[i];
    const metti = (tipo, s) => {                             // il punto nuovo o cambiato; null = via
      const altri = punti.filter((p, n) => n !== i), nuovo = tipo ? { u: +u.toFixed(4), tipo, ...(tipo === 'aspetta' ? { s } : {}) } : null;
      cambiaMoto('percorso', 0, { punti: nuovo ? [...altri, nuovo].slice(-30) : altri });
      return nuovo ? altri.length : -1;
    };
    const voce = (tipo) => el('button', { type: 'button', role: 'menuitem', class: c && c.tipo === tipo ? 'attivo' : '', onclick: () => { const n = metti(tipo, c && c.s || 2); if (tipo === 'aspetta') apriMenuPunto(ev, n, u); else chiudiMenuArea(true); }, text: (tipo === 'aspetta' ? '❚❚  ' : tipo === 'accelera' ? '▲▲  ' : '▼  ') + T(SEGNO[tipo][1]) });
    mettiPannello(ev, el('div', { class: 'mmCtx', role: 'menu' },
      voce('aspetta'),
      c && c.tipo === 'aspetta' ? el('div', { class: 'mmCtxH', text: T('Secondi di attesa') }) : null,
      c && c.tipo === 'aspetta' ? el('div', { class: 'mmCtxQ', role: 'group', 'aria-label': T('Secondi di attesa') }, [1, 2, 5, 10].map(s => el('button', { type: 'button', class: c.s === s ? 'attivo' : '', 'aria-pressed': String(c.s === s), onclick: () => { metti('aspetta', s); chiudiMenuArea(true); }, text: s + ' s' }))) : null,
      voce('accelera'), voce('rallenta'),
      c ? el('hr') : null, c ? el('button', { type: 'button', role: 'menuitem', onclick: () => { metti(null); chiudiMenuArea(true); }, text: T('Togli il punto') }) : null));
  };
  // «Fermo» toglie il movimento; il percorso disegnato resta da parte se si passa a «Gira» o «Ondeggia»
  function cambiaMoto(tipo, vel, altro) {
    cambiaOgg(q => { if (tipo === '') delete q.mov; else q.mov = { ...q.mov, ...altro, tipo: tipo || motoDi(q), vel: vel || velDi(q) }; });
  }
  // dal tratto a mano libera ai punti del percorso: parte dal centro dell'oggetto, senza tremolii
  let lisciaStrada = (o, tratto) => {
    let pts = [[0, 0]];
    for (const p of tratto) { const q = [p.x - o.x, p.y - o.y], u = pts[pts.length - 1]; if (Math.hypot(q[0] - u[0], q[1] - u[1]) > 0.25) pts.push(q); }
    for (let n = 0; n < 3; n++) pts = pts.map((p, i) => !i || i === pts.length - 1 ? p : [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4]);
    const salto = Math.ceil(pts.length / 400);
    return pts.filter((p, i) => i % salto === 0 || i === pts.length - 1).map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]);
  };
  // il modo «disegna la strada»: un velo sopra la mappa prende il prossimo trascinamento (mouse o dito). Esc o «Annulla» lasciano tutto com'era
  let chiudiStrada = null;
  function chiediStrada() {
    if (chiudiStrada) chiudiStrada();
    const o = sel && sel.k === 'ogg' && P.ogg[sel.i]; if (!o) return;
    const velo = document.createElement('canvas'); velo.className = 'mmStradaVelo'; velo.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair;z-index:3';
    const cartello = el('div', { class: 'mmStradaCartello', role: 'status' }, el('span', { text: T('Disegna la strada trascinando, col mouse o col dito.') }), el('button', { type: 'button', text: T('Annulla'), onclick: () => chiudiStrada() }));
    cv.parentNode.append(velo, cartello);
    const d = window.devicePixelRatio || 1, r = cv.getBoundingClientRect(); velo.width = r.width * d; velo.height = r.height * d;
    const g = velo.getContext('2d'); g.scale(d, d);
    let tratto = null, dito = null;
    const punto_ = e => { const p = inCaselle(e); return { x: Math.max(0, Math.min(P.w, p.x)), y: Math.max(0, Math.min(P.h, p.y)) }; };
    const mostraTratto = () => { g.clearRect(0, 0, r.width, r.height); disegnaStrada(g, [o, ...tratto].map(p => [vista.x + p.x * vista.z, vista.y + p.y * vista.z])); };
    velo.addEventListener('pointerdown', e => { if (dito !== null || e.button > 0) return; e.preventDefault(); dito = e.pointerId; try { velo.setPointerCapture(dito); } catch { } tratto = [punto_(e)]; mostraTratto(); });
    velo.addEventListener('pointermove', e => { if (e.pointerId !== dito) return; tratto.push(punto_(e)); mostraTratto(); });
    velo.addEventListener('pointercancel', e => { if (e.pointerId !== dito) return; dito = null; tratto = null; g.clearRect(0, 0, r.width, r.height); });
    velo.addEventListener('pointerup', e => {
      if (e.pointerId !== dito) return; dito = null; tratto.push(punto_(e));
      const pts = lisciaStrada(o, tratto), lungo = pts.reduce((n, p, i) => i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0);
      if (lungo < 0.8) { tratto = null; g.clearRect(0, 0, r.width, r.height); return; }      // un clic per sbaglio: si riprova
      // finisce dove è cominciata: allora va in tondo
      const fine = pts[pts.length - 1];
      chiudiStrada(); cambiaMoto('percorso', 0, { pts, punti: [], r0: o.r || 0, giro: lungo > 3 && Math.hypot(fine[0], fine[1]) < 1 });
    });
    const esc = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); chiudiStrada(); };
    addEventListener('keydown', esc, true);
    chiudiStrada = () => { removeEventListener('keydown', esc, true); velo.remove(); cartello.remove(); chiudiStrada = null; };
  }
  let inCoda = 0;                                          // più richieste nello stesso fotogramma diventano un ridisegno solo
  function programma() { if (!inCoda) inCoda = requestAnimationFrame(() => { inCoda = 0; ridisegna(); }); }
  function ridisegna() {
    if (!cv) return;
    togliVelina();
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    if (!r.width || !r.height) return;                   // editor chiuso: non c'è niente su cui disegnare
    if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = '#26282c'; ctx.fillRect(0, 0, r.width, r.height);
    D = senzaMossi(conPorteAperte(PV || P));
    const { x: ox, y: oy, z } = vista;
    if (inMoto && foto && costo > VELOCE) disegnaInMoto(r, d);
    else { const da = performance.now(); disegnaMappa(ctx, z, ox, oy, r.width, r.height); ctx.getImageData(0, 0, 1, 1); costo = performance.now() - da; scatta(r, d); tieniSotto(r, d); if (costo > VELOCE) prepara(sotto && sotto.grezza === versione ? 250 : 60); }
    if (D.griglia && !D.libera && D.esa) lineeEsa(ctx, D, z, ox, oy, 'rgba(0,0,0,.2)', 1);
    else if (D.griglia && !D.libera) {
      ctx.strokeStyle = 'rgba(0,0,0,.17)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i <= D.w; i++) { ctx.moveTo(ox + i * z + 0.5, oy); ctx.lineTo(ox + i * z + 0.5, oy + D.h * z); }
      for (let j = 0; j <= D.h; j++) { ctx.moveTo(ox, oy + j * z + 0.5); ctx.lineTo(ox + D.w * z, oy + j * z + 0.5); }
      ctx.stroke();
    }
    disegnaSotto(ctx, z, ox, oy);
    for (const l of D.luci) {                                                  // le luci si vedono solo qui, non nell'immagine
      const x = ox + l.x * z, y = oy + l.y * z, g = ctx.createRadialGradient(x, y, 0, x, y, l.r * z);
      g.addColorStop(0, l.col + '66'); g.addColorStop(1, l.col + '00'); conZona(ctx, l, z, ox, oy, () => { ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, l.r * z, 0, 7); ctx.fill(); });
      ctx.beginPath(); ctx.arc(x, y, Math.max(5, z * 0.22), 0, 7); ctx.fillStyle = l.col; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    segniSegreti(ctx, z, ox, oy);
    disegnaPassaggi(ctx, z, ox, oy);
    if (sopra) sopra(ctx, vista);
    anelliLuce();
    if (sel) { evidenzia(sel); disegnaManiglie(); }
    disegnaBozza();
    for (const s of gruppo()) evidenzia({ k: nomeSel(s.k), i: P[s.k].indexOf(s.o) });
    if (trascina && trascina.anteprima) anteprima(trascina);
    if (strum === 'mappa' && !PV) disegnaBordi();
    if (trascina && trascina.tipo === 'riquadro' && trascina.mosso) { const { a, b } = trascina; ctx.save(); ctx.fillStyle = 'rgba(143,116,255,.14)'; ctx.strokeStyle = '#8f74ff'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.fillRect(ox + a.x * z, oy + a.y * z, (b.x - a.x) * z, (b.y - a.y) * z); ctx.strokeRect(ox + a.x * z, oy + a.y * z, (b.x - a.x) * z, (b.y - a.y) * z); ctx.restore(); }
    if (areaSel) { ctx.save(); ctx.fillStyle = 'rgba(255,210,74,.14)'; ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2; ctx.setLineDash([8, 5]); const q = areaSel; ctx.fillRect(ox + q.x0 * z, oy + q.y0 * z, (q.x1 - q.x0) * z, (q.y1 - q.y0) * z); ctx.strokeRect(ox + q.x0 * z, oy + q.y0 * z, (q.x1 - q.x0) * z, (q.y1 - q.y0) * z); ctx.restore(); }
    if (dimTerr) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(ox + dimTerr.x * z + 0.5, oy + dimTerr.y * z + 0.5, dimTerr.w * z, dimTerr.h * z); }
    muoviOggetti();
  }
  // ---- spostare e ingrandire ----
  // Ridisegnare la mappa intera a ogni movimento è troppo lento (su un telefono quasi un secondo): mentre ci si muove
  // si sposta la foto dell'ultimo disegno (senza griglia e segni, che si rifanno ogni volta perché costano poco)
  let foto = null, sotto = null, inMoto = false, fineMoto = 0, vecchia = false;   // vecchia: la mappa è cambiata dopo la foto
  let costo = Infinity; const VELOCE = 24;                  // millisecondi dell'ultimo disegno per intero
  function scatta(r, d) {
    const c = foto ? foto.c : document.createElement('canvas');
    if (c.width !== cv.width || c.height !== cv.height) { c.width = cv.width; c.height = cv.height; }
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(cv, 0, 0);
    vecchia = false; foto = { c, d, x: vista.x, y: vista.y, z: vista.z, W: r.width, H: r.height };
  }
  const BORDO = 0.5;                                        // mezza casella attorno: i muri sul bordo sporgono
  // quanta mappa (in caselle) si vede nella vista data
  let visibile = (v, W, H) => ({ x0: Math.max(-BORDO, -v.x / v.z), y0: Math.max(-BORDO, -v.y / v.z), x1: Math.min(D.w + BORDO, (W - v.x) / v.z), y1: Math.min(D.h + BORDO, (H - v.y) / v.z) });
  let tuttaNellaFoto = (W, H) => { const a = visibile(vista, W, H), b = visibile(foto, foto.W, foto.H); return a.x0 >= b.x0 - 0.01 && a.y0 >= b.y0 - 0.01 && a.x1 <= b.x1 + 0.01 && a.y1 <= b.y1 + 0.01; };
  function disegnaInMoto(r, d) {
    const { x: ox, y: oy, z } = vista, q = visibile(foto, foto.W, foto.H);
    ctx.fillStyle = '#d9cfae'; ctx.fillRect(ox, oy, D.w * z, D.h * z);
    if (!tuttaNellaFoto(r.width, r.height)) {                  // quello che la foto non ha: la mappa in piccolo, sopra i pezzi già pronti
      if (sotto && sotto.chiave === chiaveSotto()) ctx.drawImage(sotto.c, 0, 0, (D.w + 2 * BORDO) * sotto.k, (D.h + 2 * BORDO) * sotto.k, ox - BORDO * z, oy - BORDO * z, (D.w + 2 * BORDO) * z, (D.h + 2 * BORDO) * z);
      stendiPezzi(r, d);
    }
    const sx = foto.x + q.x0 * foto.z, sy = foto.y + q.y0 * foto.z, sw = (q.x1 - q.x0) * foto.z, sh = (q.y1 - q.y0) * foto.z, k = foto.d;
    // alla stessa grandezza si sposta di pixel interi: resta nitida e, se basta, non c'è niente da ridisegnare
    const uguale = z === foto.z, dx = uguale ? sx + Math.round((ox - foto.x) * d) / d : ox + q.x0 * z, dy = uguale ? sy + Math.round((oy - foto.y) * d) / d : oy + q.y0 * z;
    if (sw > 0 && sh > 0) ctx.drawImage(foto.c, sx * k, sy * k, sw * k, sh * k, dx, dy, uguale ? sw : (q.x1 - q.x0) * z, uguale ? sh : (q.y1 - q.y0) * z);
  }
  // La mappa intera in piccolo, per le parti che nella foto non c'erano: a ogni disegno ci si copia sopra il pezzo
  // che si vede; il resto lo rifanno i pezzi qui sotto quando si sta fermi
  let chiaveSotto = () => [D.di, D.nome, D.w, D.h].join('|');
  function tieniSotto(r, d) {
    const q = visibile(vista, r.width, r.height), W = D.w + 2 * BORDO, H = D.h + 2 * BORDO;
    if (q.x1 <= q.x0 || q.y1 <= q.y0) return;
    const k = Math.min(140, Math.sqrt(SOTTO / (W * H))), chiave = chiaveSotto();
    if (!sotto || sotto.chiave !== chiave) {
      const c = sotto ? sotto.c : document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
      const g = c.getContext('2d'); g.fillStyle = '#d9cfae'; g.fillRect(0, 0, c.width, c.height); sotto = { chiave, c, k };
    }
    sotto.c.getContext('2d').drawImage(cv, (vista.x + q.x0 * vista.z) * d, (vista.y + q.y0 * vista.z) * d, (q.x1 - q.x0) * vista.z * d, (q.y1 - q.y0) * vista.z * d, (q.x0 + BORDO) * k, (q.y0 + BORDO) * k, (q.x1 - q.x0) * k, (q.y1 - q.y0) * k);
  }
  // ---- pezzi preparati da fermi ----
  // Spostando la vista compare mappa che nella foto non c'era. Perché sia già nitida e con le ultime modifiche, da fermi
  // si disegnano a quadrati, uno per volta: prima quelli attorno a ciò che si vede, poi quelli della mappa in piccolo.
  // Solo dove il disegno intero è lento: altrove si ridisegna tutto a ogni movimento
  const PEZZO = 256, PEZZI = 96, SOTTO = 4e6, GREZZA = 3e5;              // lato in pixel, quanti se ne tengono, pixel della mappa in piccolo
  const pezzi = new Map();
  let versione = 0, firma = '', tPezzi = 0;
  function prepara(tra) { clearTimeout(tPezzi); tPezzi = setTimeout(unPezzo, tra); }
  function unPezzo() {
    if (!cv || !radice || radice.hidden) return;
    if (dita.size || trascina) return prepara(300);         // col dito o il tasto giù non si ruba tempo al movimento
    const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
    D = senzaMossi(conPorteAperte(PV || P));
    let pronte = 0; for (const i of immagini.values()) if (i.complete) pronte++;
    const f = JSON.stringify([D, pronte, mieVer, catalogo.length]); if (f !== firma) { firma = f; versione++; }
    if (rifaiSotto()) return prepara(60);
    if (pezzoVicino(r) || pezzoSotto()) prepara(60);              // tra un pezzo e l'altro passano i tocchi
  }
  // la mappa in piccolo rifatta tutta in un colpo, a bassa risoluzione: così non mescola mai il prima e il dopo di una
  // modifica (mezzo muro al posto vecchio e mezzo al nuovo). Poi i pezzi la rifanno nitida
  let durataSotto = 0;
  function rifaiSotto() {
    if (!sotto || sotto.chiave !== chiaveSotto() || sotto.grezza === versione) return false;
    const da = performance.now(), c = sotto.c, W = D.w + 2 * BORDO, H = D.h + 2 * BORDO;
    const k = Math.min(48, Math.sqrt(GREZZA / (W * H))), g = c.getContext('2d'), piccola = disegnaPezzo(k, k, -BORDO, -BORDO, Math.ceil(W * k), Math.ceil(H * k));
    g.fillStyle = '#26282c'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(piccola, 0, 0, W * k, H * k, 0, 0, W * sotto.k, H * sotto.k);
    sotto.grezza = versione; durataSotto = performance.now() - da;
    return true;
  }
  // disegna il rettangolo di mappa che parte da (x0, y0), in caselle, a k pixel per casella
  function disegnaPezzo(z, k, x0, y0, w, h) {
    const orlo = Math.min(96, Math.ceil(k * 0.6)), s = k / z;      // l'orlo in più si butta: sfumature e ombre non fanno cuciture
    const grande = document.createElement('canvas'); grande.width = w + 2 * orlo; grande.height = h + 2 * orlo;
    const q = grande.getContext('2d'); q.setTransform(s, 0, 0, s, 0, 0);
    const luce = luceTenuta, dungeon = daParte; diretto = true; luceTenuta = { chiave: null };
    try { disegnaMappa(q, z, orlo / s - x0 * z, orlo / s - y0 * z, grande.width / s, grande.height / s); }
    finally { diretto = false; luceTenuta = luce; daParte = dungeon; }
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(grande, orlo, orlo, w, h, 0, 0, w, h);
    return c;
  }
  const scalaPezzi = () => vista.z * Math.min(2, window.devicePixelRatio || 1);
  function pezzoVicino(r) {
    const k = scalaPezzi(), u = PEZZO / k, { x, y, z } = vista, mx = r.width * 0.9, my = r.height * 0.35;   // lato del pezzo in caselle
    const x0 = Math.max(0, Math.floor(((-x - mx) / z + BORDO) / u)), x1 = Math.ceil((Math.min(D.w + BORDO, (r.width + mx - x) / z) + BORDO) / u);
    const y0 = Math.max(0, Math.floor(((-y - my) / z + BORDO) / u)), y1 = Math.ceil((Math.min(D.h + BORDO, (r.height + my - y) / z) + BORDO) / u);
    const q = visibile(vista, r.width, r.height), voluti = [];
    // quelli tutti dentro a ciò che si vede li ha già la foto; degli altri, prima i più vicini al bordo della vista
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (!dentroVista(q, i, j, u)) voluti.push([i, j, Math.hypot(Math.max(0, q.x0 - (i + 1) * u + BORDO, i * u - BORDO - q.x1), Math.max(0, q.y0 - (j + 1) * u + BORDO, j * u - BORDO - q.y1))]);
    voluti.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of voluti.slice(0, PEZZI)) {
      const chiave = [chiaveSotto(), k.toFixed(2), i, j].join(':'), p = pezzi.get(chiave);
      if (p && p.v === versione) continue;
      pezzi.delete(chiave);
      pezzi.set(chiave, { v: versione, di: chiaveSotto(), k, x: i * u - BORDO, y: j * u - BORDO, c: disegnaPezzo(vista.z, k, i * u - BORDO, j * u - BORDO, PEZZO + 2, PEZZO + 2) });
      while (pezzi.size > PEZZI) pezzi.delete(pezzi.keys().next().value);
      return true;
    }
    return false;
  }
  let dentroVista = (q, i, j, u) => i * u - BORDO >= q.x0 && j * u - BORDO >= q.y0 && (i + 1) * u - BORDO <= q.x1 && (j + 1) * u - BORDO <= q.y1;
  function pezzoSotto() {
    if (!sotto || sotto.chiave !== chiaveSotto()) return false;
    const c = sotto.c, k = sotto.k;
    const nx = Math.ceil(c.width / PEZZO), n = nx * Math.ceil(c.height / PEZZO);
    if (sotto.v !== versione) { sotto.v = versione; sotto.fatti = 0; }
    if (sotto.fatti >= n) return false;
    const px = (sotto.fatti % nx) * PEZZO, py = Math.floor(sotto.fatti / nx) * PEZZO, w = Math.min(PEZZO, c.width - px), h = Math.min(PEZZO, c.height - py);
    const g = c.getContext('2d'); g.fillStyle = '#26282c'; g.fillRect(px, py, w, h);   // fuori dalla mappa resta lo sfondo
    g.drawImage(disegnaPezzo(k, k, px / k - BORDO, py / k - BORDO, w, h), px, py);
    sotto.fatti++;
    return true;
  }
  // i pezzi aggiornati che cadono nella vista; per ultimi quelli alla grandezza più vicina a quella di adesso
  function stendiPezzi(r, d) {
    const { x: ox, y: oy, z } = vista, ora = scalaPezzi(), di = chiaveSotto();
    const buoni = [...pezzi.values()].filter(p => p.v === versione && p.di === di).sort((a, b) => Math.abs(Math.log(b.k / ora)) - Math.abs(Math.log(a.k / ora)));
    ctx.save(); ctx.beginPath(); ctx.rect(ox - BORDO * z, oy - BORDO * z, (D.w + 2 * BORDO) * z, (D.h + 2 * BORDO) * z); ctx.clip();
    for (const p of buoni) {
      const lato = (PEZZO + 2) / p.k * z, x = ox + p.x * z, y = oy + p.y * z;
      if (x < r.width && y < r.height && x + lato > 0 && y + lato > 0) ctx.drawImage(p.c, x, y, lato, lato);
    }
    ctx.restore();
  }
  // ciò che si vede è tutto in pezzi pronti alla grandezza di adesso
  function coperta(r) {
    const k = scalaPezzi(), u = PEZZO / k, q = visibile(vista, r.width, r.height), gia = foto && !vecchia && foto.z === vista.z ? visibile(foto, foto.W, foto.H) : null;
    for (let j = Math.floor((q.y0 + BORDO) / u); j * u - BORDO < q.y1; j++) for (let i = Math.floor((q.x0 + BORDO) / u); i * u - BORDO < q.x1; i++) {
      if (gia && dentroVista(gia, i, j, u)) continue;
      const p = pezzi.get([chiaveSotto(), k.toFixed(2), i, j].join(':')); if (!p || p.v !== versione) return false;
    }
    return true;
  }
  // il disegno nitido prende il posto di quello in movimento in dissolvenza, non di colpo
  let velina = null;
  function togliVelina() { if (velina) { velina.remove(); velina = null; } }
  function nitida() {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0);
    ridisegna();
    c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .2s linear';
    cv.after(c); velina = c;
    requestAnimationFrame(() => requestAnimationFrame(() => { c.style.opacity = '0'; }));
    setTimeout(() => { if (velina === c) togliVelina(); }, 300);
  }
  let sosta = 0;
  function inSpostamento() {
    togliVelina();
    if (foto && !inMoto && costo > VELOCE && durataSotto < 400) { D = senzaMossi(conPorteAperte(PV || P)); rifaiSotto(); }
    if (foto) inMoto = true; clearTimeout(fineMoto); programma();
    // ci si ferma un attimo senza lasciare: se nella foto manca qualcosa, si disegna per bene
    clearTimeout(sosta); sosta = setTimeout(() => { if (inMoto && foto && costo > VELOCE && trascina && trascina.tipo === 'pan' && !tuttaNellaFoto(foto.W, foto.H) && !coperta(cv.getBoundingClientRect())) { inMoto = false; nitida(); } }, 220);
  }
  function fermata() {                                      // fermi: si ridisegna per bene, se la foto non basta
    if (!inMoto) return;
    clearTimeout(fineMoto); fineMoto = setTimeout(() => {
      if (dita.size) return;
      inMoto = false;
      const r = cv.getBoundingClientRect();
      if (!foto || vecchia || foto.z !== vista.z || foto.W !== r.width || foto.H !== r.height || !tuttaNellaFoto(r.width, r.height)) nitida();
    }, 160);
  }
  function segniSegreti(c, z, ox, oy) {                     // trappole e porte segrete: si vedono solo qui, mai nell'immagine
    c.save(); c.strokeStyle = '#e0322f'; c.lineWidth = 2; c.setLineDash([5, 4]);
    for (const o of D.ogg) if (o.segreto) { c.beginPath(); c.arc(ox + o.x * z, oy + o.y * z, Math.max(9, larghezza(o) * z * 0.6), 0, 7); c.stroke(); }
    for (const d of D.porte) if (d.segreta) {
      const x = ox + (d.x1 + d.x2) / 2 * z, y = oy + (d.y1 + d.y2) / 2 * z;
      c.beginPath(); c.moveTo(ox + d.x1 * z, oy + d.y1 * z); c.lineTo(ox + d.x2 * z, oy + d.y2 * z); c.stroke();
      c.setLineDash([]); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#e0322f'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('S', x, y + 0.5); c.setLineDash([5, 4]);
    }
    c.restore();
  }
  function evidenzia(s) {
    const { x: ox, y: oy, z } = vista;
    ctx.save(); ctx.strokeStyle = '#8f74ff'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
    if (s.k === 'ogg') { const o = P.ogg[s.i]; if (o) { ctx.beginPath(); ctx.arc(ox + o.x * z, oy + o.y * z, Math.max(10, larghezza(o) * z / 2 + 4), 0, 7); ctx.stroke(); } }
    else if (s.k === 'luce') { const l = P.luci[s.i]; if (l) { ctx.beginPath(); ctx.arc(ox + l.x * z, oy + l.y * z, Math.max(9, z * 0.3), 0, 7); ctx.stroke(); } }
    else if (LINEE.includes(s.k)) { const q = P[s.k][s.i]; if (q) { ctx.beginPath(); curva(q, 0.2).forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](ox + p.x * z, oy + p.y * z)); ctx.stroke(); } }
    else { const m = P[s.k][s.i]; if (m) { ctx.beginPath(); ctx.moveTo(ox + m.x1 * z, oy + m.y1 * z); ctx.lineTo(ox + m.x2 * z, oy + m.y2 * z); ctx.stroke(); } }
    ctx.restore();
  }
  function anteprima(t) {
    const { x: ox, y: oy, z } = vista; ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    if (t.pts) { ctx.beginPath(); t.pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](ox + x * z, oy + y * z)); if (t.tipo === 'sagoma') ctx.closePath(); ctx.stroke(); }
    else if (t.tipo === 'dungeon' && dun.forma === 'poligono') { const R = Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y) * z; ctx.beginPath(); for (let i = 0; i <= dun.lati; i++) { const g = (i + 0.5) / dun.lati * 2 * Math.PI; ctx[i ? 'lineTo' : 'moveTo'](ox + t.a.x * z + Math.cos(g) * R, oy + t.a.y * z + Math.sin(g) * R); } ctx.stroke(); }
    else if (t.tipo === 'rett' || (t.tipo === 'dungeon' && dun.forma !== 'colonna')) ctx.strokeRect(ox + t.a.x * z, oy + t.a.y * z, (t.b.x - t.a.x) * z, (t.b.y - t.a.y) * z);
    else { ctx.beginPath(); ctx.moveTo(ox + t.a.x * z, oy + t.a.y * z); ctx.lineTo(ox + t.b.x * z, oy + t.b.y * z); ctx.stroke(); }
    ctx.restore();
  }
  let larghezza = o => EDIF[o.t] ? Math.max(o.cw || EDIF[o.t].cw, o.ch || EDIF[o.t].ch) * (o.s || 1) : ((OGG[o.t] ? OGG[o.t].w : (catalogo.find(k => k.id === o.t) || {}).w || 1) * (o.s || 1));

  // ---- cambiare la dimensione trascinando i bordi (una casella alla volta) ----
  function contenuto() {                                  // il rettangolo che contiene oggetti, luci, muri e porte (il terreno si può tagliare)
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
    const add = (x, y, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); n++; };
    for (const o of P.ogg) add(o.x, o.y, larghezza(o) / 2);
    for (const l of P.luci) add(l.x, l.y);
    for (const m of [...P.muri, ...P.porte]) { add(m.x1, m.y1); add(m.x2, m.y2); }
    for (const k of LINEE) for (const q of P[k] || []) for (const [x, y] of q.pts) add(x, y);
    return n ? { x0, y0, x1, y1 } : null;
  }
  // I bordi proposti (decimali, in caselle della mappa attuale) diventano bordi interi. Crescere: alla casella più vicina.
  // Ridurre: per difetto, ma se un oggetto verrebbe tagliato si arrotonda per eccesso, e al massimo si ferma dove finisce il contenuto.
  function risolviBordi(pr, lato) {
    const C = contenuto(), MIN = 4, MAX = 200;
    const asse = (a, b, c0, c1, dimBassa) => {
      let A = a <= 0 ? Math.round(a) : Math.ceil(a), B = b >= (asse.W) ? Math.round(b) : Math.floor(b);
      if (a > 0 && c0 !== null && c0 < A) { A = Math.floor(a); if (c0 < A) A = Math.floor(c0); }
      if (b < asse.W && c1 !== null && c1 > B) { B = Math.ceil(b); if (c1 > B) B = Math.ceil(c1); }
      if (B - A < MIN) { if (dimBassa) A = B - MIN; else B = A + MIN; }
      if (B - A > MAX) { if (dimBassa) A = B - MAX; else B = A + MAX; }
      return [A, B];
    };
    asse.W = P.w; const [L, R] = asse(pr.l, pr.r, C ? C.x0 : null, C ? C.x1 : null, !!lato.l && !lato.r);
    asse.W = P.h; const [T, B] = asse(pr.t, pr.b, C ? C.y0 : null, C ? C.y1 : null, !!lato.t && !lato.b);
    return { L, R, T, B };
  }
  function cambiaMisura(L, R, T, B) {
    const w = R - L, h = B - T; if (!L && !T && w === P.w && h === P.h) return;
    punto();
    for (const n of numeriPiani(P)) if (n !== (P.piano || 0)) { const v = vistaPiano(P, n); misuraPiano(v, L, T, w, h); P.piani[n] = prendiPiano(v); }
    for (const q of P.passaggi || []) for (const c of [q.a, q.b]) c.t = c.t.map((v, i) => +(v - (i % 2 ? T : L)).toFixed(2));
    misuraPiano(P, L, T, w, h); vista.x += L * vista.z; vista.y += T * vista.z; sel = null; fantasma = null;
    salvaAuto(); aggiornaUI();
    const r = cv.getBoundingClientRect(), z = vista.z;
    if (vista.x < 30 || vista.y < 30 || vista.x + w * z > r.width - 30 || vista.y + h * z > r.height - 30) adatta(); else ridisegna();   // se la mappa non entra più, torna tutta in vista
  }
  let misuraPiano = (P, L, T, w, h) => {
    const ter = new Array(w * h).fill(0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ox = x + L, oy = y + T; if (ox >= 0 && oy >= 0 && ox < P.w && oy < P.h) ter[y * w + x] = P.ter[oy * P.w + ox]; }
    for (const o of P.ogg) { o.x = +(o.x - L).toFixed(2); o.y = +(o.y - T).toFixed(2); }
    for (const l of P.luci) { l.x = +(l.x - L).toFixed(2); l.y = +(l.y - T).toFixed(2); }
    for (const m of [...P.muri, ...P.porte]) { m.x1 -= L; m.x2 -= L; m.y1 -= T; m.y2 -= T; }
    for (const k of LINEE) for (const q of P[k] || []) q.pts = q.pts.map(([x, y]) => [+(x - L).toFixed(2), +(y - T).toFixed(2)]);
    esaSposta(P, -L, -T);
    P.ter = ter; P.w = w; P.h = h; esaRitaglia(P);
  };
  function latoVicino(e) {                                // quale bordo (o angolo) della mappa è sotto il puntatore
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, z = vista.z, tol = e.pointerType === 'touch' ? 22 : 10;
    const X0 = vista.x, Y0 = vista.y, X1 = X0 + P.w * z, Y1 = Y0 + P.h * z, inX = px >= X0 - tol && px <= X1 + tol, inY = py >= Y0 - tol && py <= Y1 + tol;
    const L = { l: inY && Math.abs(px - X0) <= tol, r: inY && Math.abs(px - X1) <= tol, t: inX && Math.abs(py - Y0) <= tol, b: inX && Math.abs(py - Y1) <= tol };
    return L.l || L.r || L.t || L.b ? L : null;
  }
  let cursoreLato = L => (L.l && L.t) || (L.r && L.b) ? 'nwse-resize' : (L.r && L.t) || (L.l && L.b) ? 'nesw-resize' : L.l || L.r ? 'ew-resize' : 'ns-resize';
  function disegnaBordi() {
    const { x: ox, y: oy, z } = vista, t = trascina && trascina.tipo === 'bordo' ? trascina : null;
    ctx.save(); ctx.strokeStyle = '#7c5cff'; ctx.lineWidth = 2; ctx.strokeRect(ox + 0.5, oy + 0.5, P.w * z, P.h * z);
    if (t && t.ris) {
      const q = t.ris; ctx.fillStyle = 'rgba(124,92,255,.16)'; ctx.setLineDash([8, 5]); ctx.strokeStyle = '#fff';
      ctx.fillRect(ox + q.L * z, oy + q.T * z, (q.R - q.L) * z, (q.B - q.T) * z); ctx.strokeRect(ox + q.L * z, oy + q.T * z, (q.R - q.L) * z, (q.B - q.T) * z); ctx.setLineDash([]);
      const txt = (q.R - q.L) + ' × ' + (q.B - q.T), cx = ox + (q.L + q.R) * z / 2, cy = oy + q.T * z - 12;
      ctx.font = '600 13px system-ui, sans-serif'; const w = ctx.measureText(txt).width + 16; ctx.fillStyle = '#12151c'; ctx.fillRect(cx - w / 2, cy - 12, w, 24); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, cx, cy);
    }
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#7c5cff'; ctx.lineWidth = 2;
    for (const [fx, fy] of [[0, 0], [.5, 0], [1, 0], [1, .5], [1, 1], [.5, 1], [0, 1], [0, .5]]) { ctx.beginPath(); ctx.rect(ox + fx * P.w * z - 5, oy + fy * P.h * z - 5, 10, 10); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  // ---- area scelta (strumento Area, o Seleziona trascinando nel vuoto): menu per riempirla a caso ----
  function chiudiMenuArea(tieni) { const m = radice && radice.querySelector('.mmCtx'); if (m) m.remove(); if (api.tel) api.tel.chiudiArea(); if (areaSel && !tieni) { areaSel = null; ridisegna(); } }
  function gruppiSparpaglia() {
    const disegnati = ['albero', 'cespuglio', 'roccia'].filter(t => dipinto(t) === t);
    const g = disegnati.length ? [{ nome: 'Alberi e rocce disegnati', ids: disegnati, ruota: true }] : [];
    const per = new Map(); for (const k of catalogo) { if (k.cat === 'Edifici') continue; const n = k.mio ? 'Le mie immagini' : k.cat || 'Altri oggetti'; if (!per.has(n)) per.set(n, []); per.get(n).push(k.id); }
    if (per.has('Alberi')) {                                 // un bosco non mescola palme, alberi d'autunno e spogli
      const tutti = per.get('Alberi'), sono = re => tutti.filter(id => re.test(id)); per.delete('Alberi');
      for (const [nome, ids] of [['Alberi verdi', sono(/quercia|pino|betulla|salice/)], ['Alberi d\'autunno e spogli', sono(/autunn|spoglio/)], ['Alberi in fiore', sono(/:albero-fiorito/)], ['Palme', sono(/palma/)], ['Cespugli', sono(/cespuglio/)], ['Altri alberi', tutti.filter(id => !/quercia|pino|betulla|salice|autunn|spoglio|:albero-fiorito|palma|cespuglio/.test(id))]]) if (ids.length) per.set(nome, ids);
    }
    for (const [nome, ids] of per) g.push({ nome, ids, ruota: !['Arredi', 'Strutture'].includes(nome) });
    return g;
  }
  function sparpaglia(ids, ruota) {
    const a = areaSel, w = a.x1 - a.x0, h = a.y1 - a.y0, dens = [3, 8, 16][quantita], n = Math.max(1, Math.round(dens * w * h / 100)), lim = [...P.muri, ...P.porte], vie = campioniVie();
    punto(); let fatti = 0;
    for (let pr = n * 60; fatti < n && pr > 0; pr--) {
      const x = a.x0 + 0.3 + Math.random() * Math.max(0.1, w - 0.6), y = a.y0 + 0.3 + Math.random() * Math.max(0.1, h - 0.6);
      const o = { t: ids[Math.floor(Math.random() * ids.length)], x: +x.toFixed(2), y: +y.toFixed(2), s: +(0.85 + Math.random() * 0.35).toFixed(2), r: ruota ? Math.round(Math.random() * 360) : 0 };
      if (api.eAcqua(P, terA(P, x, y)) || suVia(vie, x, y)) continue;
      if (lim.some(m => distSeg(o, m) < 0.5)) continue;
      if (P.ogg.some(q => !RILIEVI[q.t] && Math.hypot(q.x - x, q.y - y) < (larghezza(q) + larghezza(o)) * 0.35 + 0.15)) continue;
      P.ogg.push(o); fatti++;
    }
    salvaAuto(); chiudiMenuArea(); avviso(T('{n} oggetti aggiunti', { n: fatti }));
  }
  function azioneArea(fn) { const a = areaSel; punto(); fn(a); salvaAuto(); chiudiMenuArea(); aggiornaUI(); ridisegna(); }
  function apriMenuArea(ev) {
    const a = areaSel; if (!a) return; chiudiMenuArea(true);
    const q = el('div', { class: 'mmCtxQ', role: 'group' }, ['Pochi', 'Medi', 'Tanti'].map((n, i) => el('button', { type: 'button', class: i === quantita ? 'attivo' : '', onclick: e => { quantita = i; q.querySelectorAll('button').forEach((b, j) => b.classList.toggle('attivo', j === i)); }, text: T(n) })));
    const m = el('div', { class: 'mmCtx', role: 'menu' },
      el('div', { class: 'mmCtxTit', text: T('Area: {w}×{h} caselle', { w: a.x1 - a.x0, h: a.y1 - a.y0 }) }),
      el('div', { class: 'mmCtxH', text: T('Quantità') }), q,
      el('div', { class: 'mmCtxH', text: T('Sparpaglia a caso') }),
      ...gruppiSparpaglia().map(g => el('button', { type: 'button', role: 'menuitem', onclick: () => sparpaglia(g.ids, g.ruota), text: g.mio ? g.nome : T(g.nome) })),
      el('hr'),
      el('button', { type: 'button', role: 'menuitem', onclick: () => duplicaArea() }, T('Duplica l\'area di fianco')),
      el('button', { type: 'button', role: 'menuitem', onclick: () => { copiaAppunti(); chiudiMenuArea(); } }, T('Copia l\'area'), el('small', { class: 'mmTasto', text: 'Ctrl+C' })),
      el('button', { type: 'button', role: 'menuitem', onclick: () => azioneArea(r => { const n = idTer(terr); for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) P.ter[y * P.w + x] = n; esaPulisci(P, r.x0, r.y0, r.x1, r.y1); }), text: T('Riempi col terreno scelto') }),
      el('button', { type: 'button', role: 'menuitem', onclick: () => azioneArea(r => { P.ogg = P.ogg.filter(o => !(o.x >= r.x0 && o.x < r.x1 && o.y >= r.y0 && o.y < r.y1)); }), text: T('Cancella gli oggetti nell\'area') }),
      el('button', { type: 'button', role: 'menuitem', onclick: () => azioneArea(r => { for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) P.ter[y * P.w + x] = 0; esaPulisci(P, r.x0, r.y0, r.x1, r.y1); }), text: T('Cancella il terreno nell\'area') }));
    // su telefono il menu va in un foglio, e la mappa si sposta perché l'area scelta resti in vista
    if (api.tel && api.tel.foglioArea(m, m.firstChild.textContent)) return mostraArea(a);
    radice.append(m);
    const R = radice.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(ev.clientX, R.width - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(ev.clientY, R.height - m.offsetHeight - 8)) + 'px';
  }

  function mostraArea(a) {
    const L = api.tel.libera(), r = cv.getBoundingClientRect(), W = L.x1 - L.x0, H = L.y1 - L.y0;
    const x0 = r.left + vista.x + a.x0 * vista.z, y0 = r.top + vista.y + a.y0 * vista.z, x1 = x0 + (a.x1 - a.x0) * vista.z, y1 = y0 + (a.y1 - a.y0) * vista.z;
    if (x0 >= L.x0 && y0 >= L.y0 && x1 <= L.x1 && y1 <= L.y1) return ridisegna();
    const z = Math.min(vista.z, W / (a.x1 - a.x0), H / (a.y1 - a.y0));
    vista.z = z; vista.x = L.x0 - r.left + W / 2 - (a.x0 + a.x1) / 2 * z; vista.y = L.y0 - r.top + H / 2 - (a.y0 + a.y1) / 2 * z; ridisegna();
  }

  // ---- duplicare, copiare e incollare: un elemento scelto o tutta un'area ----
  let appunti = null, puntatore = null;                     // quello che si è copiato e l'ultimo punto della mappa toccato dal puntatore
  let lista = k => (P[k] = P[k] || []);
  // una copia dell'elemento, spostata di (dx, dy) caselle
  function spostato(k, o, dx, dy) {
    const q = clona(o), r = v => +v.toFixed(2);
    if (k === 'muri' || k === 'porte') { q.x1 = r(q.x1 + dx); q.x2 = r(q.x2 + dx); q.y1 = r(q.y1 + dy); q.y2 = r(q.y2 + dy); }
    else if (LINEE.includes(k)) q.pts = q.pts.map(([x, y]) => [r(x + dx), r(y + dy)]);
    else { q.x = r(q.x + dx); q.y = r(q.y + dy); }
    return q;
  }
  let chiaveSel = () => sel && (sel.k === 'ogg' ? 'ogg' : sel.k === 'luce' ? 'luci' : sel.k);
  function duplica(dx, dy) {
    if (gruppo().length) {
      punto(); piu = piu.map(s => { const n = P.libera ? 0.5 : 1, o = spostato(s.k, s.o, n, n); lista(s.k).push(o); return { k: s.k, o }; });
      salvaAuto(); aggiornaUI(); ridisegna(); return;
    }
    const k = chiaveSel(), o = k && lista(k)[sel.i]; if (!o) return;
    const d = k === 'muri' || k === 'porte' || k === 'ogg' && aggancio && !P.libera ? 1 : 0.5;
    punto(); lista(k).push(spostato(k, o, dx === undefined ? d : dx, dy === undefined ? d : dy)); sel = { k: sel.k, i: lista(k).length - 1 };
    salvaAuto(); aggiornaUI(); ridisegna();
  }
  // ciò che sta dentro l'area (col terreno), con le coordinate dall'angolo in alto a sinistra
  function dallArea(a) {
    const dentro = (x, y) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1, w = a.x1 - a.x0, h = a.y1 - a.y0, ter = [];
    for (let y = a.y0; y < a.y1; y++) for (let x = a.x0; x < a.x1; x++) { const v = P.ter[y * P.w + x]; ter.push(v >= 100 && P.tex && P.tex[v] ? 't:' + P.tex[v] : v); }
    const prendi = (k, sta) => lista(k).filter(sta).map(o => spostato(k, o, -a.x0, -a.y0));
    const esa = P.esa ? esaIn(P, a.x0, a.y0, a.x1, a.y1).filter(q => P.esa.c[q.k] !== undefined).map(q => { const v = P.esa.c[q.k]; return [q.x - a.x0, q.y - a.y0, v >= 100 && P.tex && P.tex[v] ? 't:' + P.tex[v] : v]; }) : [];
    return { w, h, ter, esa, ogg: prendi('ogg', o => dentro(o.x, o.y)), luci: prendi('luci', o => dentro(o.x, o.y)), muri: prendi('muri', m => dentro(m.x1, m.y1) && dentro(m.x2, m.y2)), porte: prendi('porte', m => dentro(m.x1, m.y1) && dentro(m.x2, m.y2)), scogliere: prendi('scogliere', q => q.pts.every(t => dentro(t[0], t[1]))), tracciati: prendi('tracciati', q => q.pts.every(t => dentro(t[0], t[1]))), zone: prendi('zone', q => q.pts.every(t => dentro(t[0], t[1]))), pavimenti: prendi('pavimenti', q => q.pts.every(t => dentro(t[0], t[1]))) };
  }
  function copiaAppunti() {
    if (areaSel) appunti = { area: dallArea(areaSel) };
    else if (gruppo().length) appunti = { gruppo: piu.map(s => ({ k: s.k, o: clona(s.o) })) };
    else { const k = chiaveSel(), o = k && lista(k)[sel.i]; if (!o) return false; appunti = { k, o: clona(o) }; }
    avviso(T('Copiato: Ctrl+V per incollare dov\'è il puntatore')); return true;
  }
  function incollaArea(c, x0, y0) {
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const X = x0 + x, Y = y0 + y; if (X >= 0 && Y >= 0 && X < P.w && Y < P.h) { const v = c.ter[y * c.w + x]; if (v) P.ter[Y * P.w + X] = typeof v === 'string' ? idTer(v) : v; esaPulisci(P, X, Y, X + 1, Y + 1); } }
    for (const [dx, dy, v] of c.esa || []) {
      const x = x0 + dx, y = y0 + dy, id = typeof v === 'string' ? idTer(v) : v;
      if (x < 0 || y < 0 || x >= P.w || y >= P.h) continue;
      if (P.esa) esaMetti(P, esaDi(P, x, y), id); else P.ter[Math.floor(y) * P.w + Math.floor(x)] = id;
    }
    const sta = (x, y) => x >= 0 && y >= 0 && x <= P.w && y <= P.h;
    for (const k of ['ogg', 'luci', 'muri', 'porte', ...LINEE]) for (const o of c[k] || []) {
      const q = spostato(k, o, x0, y0);
      if (k === 'ogg' || k === 'luci' ? !sta(q.x, q.y) : LINEE.includes(k) ? !q.pts.every(t => sta(...t)) : !sta(q.x1, q.y1) || !sta(q.x2, q.y2)) continue;
      lista(k).push(q);
    }
  }
  function incolla() {
    if (!appunti || PV) return false;
    const p = puntatore || { x: P.w / 2, y: P.h / 2 };
    punto();
    if (appunti.gruppo) {
      const primo = appunti.gruppo[0], rif = LINEE.includes(primo.k) ? primo.o.pts[0] : primo.k === 'muri' || primo.k === 'porte' ? [primo.o.x1, primo.o.y1] : [primo.o.x, primo.o.y];
      const dx = passo(p.x, 1) - (P.libera ? rif[0] : Math.round(rif[0])), dy = passo(p.y, 1) - (P.libera ? rif[1] : Math.round(rif[1]));
      strum = 'seleziona'; sel = null; piu = appunti.gruppo.map(s => { const o = spostato(s.k, s.o, dx, dy); lista(s.k).push(o); return { k: s.k, o }; });
    }
    else if (appunti.area) { const c = appunti.area; incollaArea(c, Math.round(p.x - c.w / 2), Math.round(p.y - c.h / 2)); sel = null; chiudiMenuArea(); }
    else {
      const { k, o } = appunti, rif = LINEE.includes(k) ? { x: o.pts[0][0], y: o.pts[0][1] } : k === 'muri' || k === 'porte' ? { x: o.x1, y: o.y1 } : o;
      const dx = passo(p.x, 1) - (P.libera ? rif.x : Math.round(rif.x)), dy = passo(p.y, 1) - (P.libera ? rif.y : Math.round(rif.y));
      lista(k).push(spostato(k, o, k === 'ogg' || k === 'luci' ? p.x - rif.x : dx, k === 'ogg' || k === 'luci' ? p.y - rif.y : dy));
      sel = { k: k === 'luci' ? 'luce' : k, i: lista(k).length - 1 }; strum = 'seleziona';
    }
    salvaAuto(); aggiornaUI(); ridisegna(); return true;
  }
  // la copia dell'area di fianco a quella di partenza (a destra, sotto o dall'altro lato: dove c'è posto)
  function duplicaArea() {
    const a = areaSel; if (!a) return;
    const c = dallArea(a), [x, y] = a.x1 + c.w <= P.w ? [a.x1, a.y0] : a.y1 + c.h <= P.h ? [a.x0, a.y1] : a.x0 - c.w >= 0 ? [a.x0 - c.w, a.y0] : [a.x0, Math.max(0, a.y0 - c.h)];
    punto(); incollaArea(c, x, y); salvaAuto(); chiudiMenuArea(); areaSel = { x0: x, y0: y, x1: Math.min(P.w, x + c.w), y1: Math.min(P.h, y + c.h) }; aggiornaUI(); ridisegna();
  }

  // ---- sagoma: il terreno dentro un contorno disegnato a mano libera ----
  function riempiSagoma(pts, id) {
    if (P.esa && !P.libera) {                              // a esagoni: quelli col centro dentro il contorno
      const xs = pts.map(t => t[0]), ys = pts.map(t => t[1]);
      for (const q of esaIn(P, Math.max(-0.5, Math.min(...xs)), Math.max(-0.5, Math.min(...ys)), Math.min(P.w + 0.5, Math.max(...xs)), Math.min(P.h + 0.5, Math.max(...ys)))) {
        let dentro = false;
        pts.forEach(([x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; if (y1 <= q.y !== y2 <= q.y && q.x < x1 + (q.y - y1) / (y2 - y1) * (x2 - x1)) dentro = !dentro; });
        if (dentro) esaMetti(P, q, id);
      }
      return;
    }
    const xs = pts.map(t => t[0]), ys = pts.map(t => t[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(P.h, Math.ceil(Math.max(...ys))); y++) {
      const tagli = [], cy = y + 0.5;
      pts.forEach(([x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; if (y1 <= cy !== y2 <= cy) tagli.push(x1 + (cy - y1) / (y2 - y1) * (x2 - x1)); });
      tagli.sort((a, b) => a - b);
      for (let i = 0; i + 1 < tagli.length; i += 2) for (let x = Math.max(0, Math.ceil(tagli[i] - 0.5)); x < Math.min(P.w, tagli[i + 1] - 0.5); x++) P.ter[y * P.w + x] = id;
    }
  }

  // ---- in fila: trascinando con «Oggetto» se ne mettono tanti lungo il percorso ----
  const fila = { on: false, passo: 1, verso: 'caso' };
  function nuovoOggetto(x, y) { return { t: oggId, x: +x.toFixed(2), y: +y.toFixed(2), s: scalaIntera(oggId), r: 0, ...livNuovo(oggId), ...(EDIF[oggId] ? { cw: EDIF[oggId].cw, ch: EDIF[oggId].ch } : {}) }; }
  // t: il trascinamento in corso; p: dove è arrivato il puntatore
  function semina(t, p) {
    const lungo = Math.max(0.3, larghezza(nuovoOggetto(0, 0)) * 0.75 * fila.passo);
    for (let d = Math.hypot(p.x - t.da.x, p.y - t.da.y); d >= lungo && t.messi < 500; d -= lungo, t.messi++) {
      const ux = (p.x - t.da.x) / d, uy = (p.y - t.da.y) / d, a = Math.round(Math.atan2(uy, ux) * 180 / Math.PI);
      t.da = { x: t.da.x + ux * lungo, y: t.da.y + uy * lungo };
      const o = nuovoOggetto(t.da.x, t.da.y);
      if (fila.verso === 'segui') { o.r = (a + 360) % 360; if (t.messi === 1) P.ogg[P.ogg.length - 1].r = o.r; }
      else if (fila.verso === 'caso') { o.r = Math.round(Math.random() * 360); o.s = +(0.85 + Math.random() * 0.35).toFixed(2); }
      P.ogg.push(o);
    }
  }

  // ---- 29. oggetti allineati alle caselle dei segnalini ----
  // Con «Aggancia alle caselle» un lato di 1 o 3 caselle sta al centro della casella, uno di 2 o 4 sull'incrocio; sedie e
  // sgabelli finiscono al centro. Tavoli e panche nascono larghi un numero intero di caselle (le mappe salvate restano come sono).
  let aggancio = true;
  const INTERE = { 'arredo:tavolo': 2, 'arredo:tavolo-rotondo': 2, 'arredo:panca': 2, tavolaApparecchiata: 2, 'interno:tavola': 2, 'oggetto:tavolo-alchimista': 2, 'oggetto:altare': 2 };
  let scalaIntera = id => { const n = INTERE[id], cat = catalogo.find(k => k.id === id), w = cat ? cat.w : (OGG[id] || {}).w; return n && w && aggancio && !P.libera ? +(n / w).toFixed(4) : 1; };
  let ingombro = o => {                                     // larghezza e altezza in caselle, con la rotazione
    let w = larghezza(o), h = w;
    const cat = catalogo.find(k => k.id === o.t), e = EDIF[o.t];
    if (e) { w = (o.cw || e.cw) * (o.s || 1); h = (o.ch || e.ch) * (o.s || 1); }
    else if (cat) { const im = immagine(cat.file, true); h = w * (cat.hw || (im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1)); }
    return Math.round((o.r || 0) / 90) % 2 ? [h, w] : [w, h];
  };
  // Lungo un asse: la posizione sulle caselle, o a filo dei muri vicini. Trascinando è «appiccicosa» (vale solo se ci si
  // passa vicino, altrove l'oggetto resta dove lo metti); i generatori si allineano sempre. Non ruota mai niente.
  let appiccica = (v, altro, lungo, largo, asse, morbido, caselle) => {
    const facce = [];
    for (const m of P.muri) {
      const [a, b, c, d] = asse === 'x' ? [m.x1, m.x2, m.y1, m.y2] : [m.y1, m.y2, m.x1, m.x2];
      if (Math.abs(a - b) > 0.01 || Math.min(altro + largo / 2, Math.max(c, d)) - Math.max(altro - largo / 2, Math.min(c, d)) < 0.1) continue;
      facce.push({ muro: a, mezzo: (m.sp ? m.sp + 0.09 : 0.1) / 2 });
    }
    const dentro = p => facce.some(f => Math.abs(p - f.muro) < f.mezzo + lungo / 2 - 0.01);
    const posti = facce.flatMap(f => [f.muro - f.mezzo - lungo / 2, f.muro + f.mezzo + lungo / 2]).filter(p => !dentro(p)).map(p => ({ p, presa: 0.35 }));
    const g = Math.max(1, Math.round(lungo)) % 2 ? Math.floor(v) + 0.5 : Math.round(v);
    if (caselle && !dentro(g)) posti.push({ p: g, presa: morbido ? 0.2 : 1 });
    const q = posti.filter(c => Math.abs(c.p - v) <= (morbido ? c.presa : 1)).sort((a, b) => Math.abs(a.p - v) - Math.abs(b.p - v))[0];
    return q ? q.p : v;
  };
  function incastra(o, x = o.x, y = o.y, morbido) {
    if (aggancio && !P.libera) {
      const q = P.esa && esaDi(P, x, y);                    // con gli esagoni il punto che attrae è il centro dell'esagono
      if (q && (!morbido || Math.hypot(q.x - x, q.y - y) <= 0.2)) { x = q.x; y = q.y; }
      else { const [w, h] = ingombro(o), nx = appiccica(x, y, w, h, 'x', morbido, !q); y = appiccica(y, nx, h, w, 'y', morbido, !q); x = nx; }
    }
    o.x = +x.toFixed(2); o.y = +y.toFixed(2);
    return o;
  }
  function spuntaAggancio() {
    return el('label', { class: 'mmPic mmAggancio', title: T('Vicino a una casella o a un muro gli oggetti ci si appiccicano, altrove restano dove li metti') },
      Object.assign(el('input', { type: 'checkbox', onchange: e => { aggancio = e.target.checked; aggiornaUI(); } }), { checked: aggancio }), T('Aggancia alle caselle'));
  }

  // ---- livelli, ordine e ombra dell'oggetto scelto ----
  function cambiaOgg(fn) { if (!sel || sel.k !== 'ogg' || !P.ogg[sel.i]) return; punto(); fn(P.ogg[sel.i]); salvaAuto(); aggiornaUI(); ridisegna(); }
  let metLivello = n => cambiaOgg(o => { P.nascosti = P.nascosti || []; if (n === 1) delete o.liv; else o.liv = n; if (P.nascosti.includes(n)) P.nascosti = P.nascosti.filter(x => x !== n); });
  function sposta(davanti) {                              // in primo piano o in fondo, dentro il suo livello
    cambiaOgg(o => { P.ogg.splice(sel.i, 1); if (davanti) { P.ogg.push(o); sel.i = P.ogg.length - 1; } else { P.ogg.unshift(o); sel.i = 0; } });
  }
  function mostraLivello(n) { punto(); P.nascosti = P.nascosti || []; P.nascosti = P.nascosti.includes(n) ? P.nascosti.filter(x => x !== n) : [...P.nascosti, n]; if (sel && sel.k === 'ogg' && P.ogg[sel.i] && nascosto(P, P.ogg[sel.i])) sel = null; salvaAuto(); aggiornaUI(); ridisegna(); }
  function apriMenuOgg(ev) {
    chiudiMenuArea(); if (!elementoSel()) return;
    const fai = fn => () => { fn(); chiudiMenuArea(); };
    if (sel.k !== 'ogg') {
      const semplice = el('div', { class: 'mmCtx', role: 'menu' },
        el('button', { type: 'button', role: 'menuitem', onclick: fai(() => duplica()) }, T('Duplica'), el('small', { class: 'mmTasto', text: 'Ctrl+D' })),
        el('button', { type: 'button', role: 'menuitem', onclick: fai(() => elimina()), text: T('Elimina') }));
      radice.append(semplice);
      const S = radice.getBoundingClientRect(); semplice.style.left = Math.max(8, Math.min(ev.clientX, S.width - semplice.offsetWidth - 8)) + 'px'; semplice.style.top = Math.max(8, Math.min(ev.clientY, S.height - semplice.offsetHeight - 8)) + 'px';
      semplice.querySelector('button').focus(); return;
    }
    const o = P.ogg[sel.i];
    // il movimento: il menu resta aperto, così si vede subito e si sceglie la velocità
    const scelta = (testo, attivo, fn) => el('button', { type: 'button', class: attivo ? 'attivo' : '', 'aria-pressed': String(attivo), onclick: () => { fn(); apriMenuOgg(ev); const b = radice.querySelector('.mmCtx .mmMotoRiga .attivo'); if (b) b.focus(); }, text: T(testo) });
    const moto = [el('div', { class: 'mmCtxH', text: T('Movimento') }),
      el('div', { class: 'mmCtxQ mmMotoRiga', role: 'group', 'aria-label': T('Movimento') }, [['', 'Fermo'], ['gira', 'Gira'], ['percorso', 'Percorso'], ['ondeggia', 'Ondeggia']].map(([id, n]) => id === 'percorso' && !(o.mov && o.mov.pts && o.mov.pts.length > 1)
        ? el('button', { type: 'button', 'aria-pressed': 'false', onclick: fai(chiediStrada), text: T(n) }) : scelta(n, motoDi(o) === id, () => cambiaMoto(id)))),
      motoDi(o) ? el('div', { class: 'mmCtxQ', role: 'group', 'aria-label': T('Velocità') }, ['Lenta', 'Media', 'Veloce'].map((n, i) => scelta(n, velDi(o) === i + 1, () => cambiaMoto(motoDi(o), i + 1)))) : null,
      motoDi(o) === 'percorso' ? el('div', { class: 'mmCtxQ', role: 'group', 'aria-label': T('Percorso') }, [[false, 'Avanti e indietro'], [true, 'In giro']].map(([v, n]) => scelta(n, !!o.mov.giro === v, () => cambiaMoto('percorso', 0, { giro: v })))) : null,
      motoDi(o) === 'percorso' ? el('button', { type: 'button', role: 'menuitem', 'aria-pressed': String(o.mov.volta !== false), onclick: () => { cambiaMoto('percorso', 0, { volta: o.mov.volta === false }); apriMenuOgg(ev); } }, (o.mov.volta !== false ? '✓ ' : '') + T('Si gira verso dove va')) : null,
      motoDi(o) === 'percorso' ? el('button', { type: 'button', role: 'menuitem', onclick: fai(chiediStrada), text: T('Ridisegna la strada') }) : null,
      motoDi(o) === 'percorso' && !fermoPerScelta() ? el('div', { class: 'mmMotoNota', text: T('Tocca la strada per aggiungere attese, accelerazioni e rallentamenti.') }) : null,
      motoDi(o) && fermoPerScelta() ? el('div', { class: 'mmMotoNota', text: T('Qui resta fermo: il dispositivo chiede di ridurre il movimento.') }) : null];
    const m = el('div', { class: 'mmCtx', role: 'menu' }, moto,
      el('div', { class: 'mmCtxH', text: T('Livello') }),
      el('div', { class: 'mmCtxQ', role: 'group' }, LIVELLI.map((n, i) => el('button', { type: 'button', class: i === liv(o) ? 'attivo' : '', 'aria-pressed': String(i === liv(o)), onclick: fai(() => metLivello(i)), text: T(n) }))),
      el('button', { type: 'button', role: 'menuitem', onclick: fai(() => duplica()) }, T('Duplica'), el('small', { class: 'mmTasto', text: 'Ctrl+D' })),
      el('button', { type: 'button', role: 'menuitem', onclick: fai(() => sposta(true)) }, T('Porta in primo piano'), el('small', { class: 'mmTasto', text: ']' })),
      el('button', { type: 'button', role: 'menuitem', onclick: fai(() => sposta(false)) }, T('Porta in fondo'), el('small', { class: 'mmTasto', text: '[' })),
      el('button', { type: 'button', role: 'menuitem', 'aria-pressed': String(!!o.ombra), onclick: fai(() => cambiaOgg(q => { if (q.ombra) delete q.ombra; else q.ombra = true; })) }, (o.ombra ? '✓ ' : '') + T('Ombra portata'), el('small', { class: 'mmTasto', text: 'O' })),
      el('hr'),
      el('button', { type: 'button', role: 'menuitem', onclick: fai(() => { punto(); P.ogg.splice(sel.i, 1); sel = null; salvaAuto(); aggiornaUI(); ridisegna(); }), text: T('Elimina') }));
    radice.append(m);
    const R = radice.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(ev.clientX, R.width - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(ev.clientY, R.height - m.offsetHeight - 8)) + 'px';
    const b = m.querySelector('[role=menuitem]'); if (b) b.focus();
  }

  // ---- più elementi insieme (Maiusc + clic): si tengono gli oggetti stessi, non le posizioni nell'elenco ----
  let piu = [];                                             // [{ k: nome dell'elenco in P, o: elemento }]
  let nomeSel = k => k === 'luci' ? 'luce' : k;             // «sel» chiama «luce» quello che in P è «luci»
  function gruppo() {                                      // vale solo con «Seleziona» e senza un elemento scelto da solo
    if (piu.length && (sel || strum !== 'seleziona' || PV)) piu = [];
    return piu = piu.filter(s => (P[s.k] || []).includes(s.o));
  }
  let elementoSel = () => { const k = chiaveSel(), o = k && lista(k)[sel.i]; return o ? { k, o } : null; };
  function aggiungiScelta(s) {                             // Maiusc + clic: aggiunge o toglie
    const k = s.k === 'luce' ? 'luci' : s.k, o = P[k][s.i];
    let g = gruppo().length ? [...piu] : [elementoSel()].filter(Boolean);
    g = g.some(x => x.o === o) ? g.filter(x => x.o !== o) : [...g, { k, o }];
    if (g.length > 1) { sel = null; piu = g; } else { piu = []; sel = g.length ? { k: nomeSel(g[0].k), i: P[g[0].k].indexOf(g[0].o) } : null; }
  }
  function trasla(k, o, dx, dy) {
    const q = spostato(k, o, dx, dy);
    if (k === 'muri' || k === 'porte') Object.assign(o, { x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2 }); else if (LINEE.includes(k)) o.pts = q.pts; else { o.x = q.x; o.y = q.y; }
  }
  function elimina() {                                     // toglie quello che è scelto, uno o tanti
    const g = gruppo().length ? piu : [elementoSel()].filter(Boolean); if (!g.length) return;
    punto(); for (const s of g) { const i = P[s.k].indexOf(s.o); if (i >= 0) P[s.k].splice(i, 1); }
    sel = null; piu = []; salvaAuto(); aggiornaUI(); ridisegna();
  }
  // le frecce: di mezza casella (con Maiusc di un decimo); muri e porte di una casella, per restare sulla griglia
  function freccia(dx, dy, fine, ripetuta) {
    const g = gruppo().length ? piu : [elementoSel()].filter(Boolean); if (!g.length) return;
    const griglia = !P.libera && g.some(s => s.k === 'muri' || s.k === 'porte' || aggancio && !fine && s.k === 'ogg');
    const n = griglia ? 1 : fine ? 0.1 : 0.5;
    if (!ripetuta) punto();
    if (P.esa && !P.libera && aggancio && !fine && g.every(s => s.k === 'ogg')) {
      for (const s of g) { const q = esaDi(P, s.o.x + dx * 0.9, s.o.y + dy * 0.9 + (dx ? 0.05 : 0)), r = dy && P.esa.rot === 30 ? esaDi(P, s.o.x + 0.05, s.o.y + dy * 0.9) : q; s.o.x = +r.x.toFixed(2); s.o.y = +r.y.toFixed(2); }
      salvaAuto(); ridisegna(); return;
    }
    const parete = g.length === 1 && g[0].k === 'muri' && preparaParete(g[0].o);
    if (parete) muoviParete(parete, dx * n, dy * n); else for (const s of g) trasla(s.k, s.o, dx * n, dy * n);
    salvaAuto(); ridisegna();
  }

  // ---- 11. spostare il lato di una stanza: i muri attaccati si allungano, le porte lo seguono e il pavimento con loro ----
  function preparaParete(m) {
    const oriz = m.y1 === m.y2, vert = m.x1 === m.x2; if (oriz === vert) return null;
    const a = oriz ? 'y' : 'x', l = oriz ? 'x' : 'y';        // a: la direzione in cui si sposta; l: quella lungo il muro
    const qui = m[a + 1], da = Math.min(m[l + 1], m[l + 2]), fino = Math.max(m[l + 1], m[l + 2]), sulMuro = (o, n) => Math.abs(o[a + n] - qui) < 0.01 && o[l + n] >= da - 0.01 && o[l + n] <= fino + 0.01;
    const estremi = [];
    for (const o of P.muri) if (o !== m && o[l + 1] === o[l + 2]) for (const n of [1, 2]) if (sulMuro(o, n)) estremi.push({ o, n, verso: Math.sign(o[a + (3 - n)] - qui), lungo: Math.abs(o[a + (3 - n)] - qui), capo: o[l + n] });
    if (!estremi.length) return null;                        // un muro da solo si sposta libero
    const porte = P.porte.filter(o => sulMuro(o, 1) && sulMuro(o, 2));
    // non oltre il muro di fronte: ai muri attaccati resta almeno una casella
    let min = -Infinity, max = Infinity;
    for (const e of estremi) if (e.verso > 0) max = Math.min(max, Math.max(0, e.lungo - 1)); else min = Math.max(min, -Math.max(0, e.lungo - 1));
    const chiusa = estremi.some(e => Math.abs(e.capo - da) < 0.01) && estremi.some(e => Math.abs(e.capo - fino) < 0.01);
    return { m, a, qui, da, fino, estremi, porte, min, max, chiusa, ter: [...P.ter], d: 0 };
  }
  // sposta di (dx, dy) in tutto: conta solo la parte di traverso al muro
  function muoviParete(t, dx, dy) {
    const a = t.a, voluto = a === 'y' ? dy : dx, d = Math.max(t.min, Math.min(t.max, P.libera ? +voluto.toFixed(2) : Math.round(voluto)));
    t.d = d;
    for (const o of [t.m, ...t.porte]) o[a + 1] = o[a + 2] = +(t.qui + d).toFixed(2);
    for (const e of t.estremi) e.o[a + e.n] = +(t.qui + d).toFixed(2);
    if (!t.chiusa || !Number.isInteger(t.qui) || !Number.isInteger(d)) return;
    // le caselle attraversate prendono il terreno di quelle dietro al muro: la stanza si allarga o si stringe
    P.ter = [...t.ter];
    for (let i = Math.floor(t.da); i < Math.ceil(t.fino); i++) {
      const dietro = d > 0 ? t.qui - 1 : t.qui, casella = j => a === 'y' ? j * P.w + i : i * P.w + j, max = a === 'y' ? P.h : P.w;
      const v = dietro >= 0 && dietro < max ? t.ter[casella(dietro)] : 0;
      for (let j = Math.min(t.qui, t.qui + d); j < Math.max(t.qui, t.qui + d); j++) if (j >= 0 && j < max && i >= 0 && i < (a === 'y' ? P.w : P.h)) P.ter[casella(j)] = v;
    }
  }
  // un muro nuovo che ne ricopre uno già fatto non si aggiunge (due stanze con un lato in comune, o una dentro l'altra)
  let coperto = m => { const oriz = m.y1 === m.y2, a = oriz ? 'y' : 'x', l = oriz ? 'x' : 'y'; return P.muri.some(o => o[a + 1] === m[a + 1] && o[a + 2] === m[a + 1] && Math.min(o[l + 1], o[l + 2]) <= Math.min(m[l + 1], m[l + 2]) && Math.max(o[l + 1], o[l + 2]) >= Math.max(m[l + 1], m[l + 2])); };
  // 8. un clic con «Porta» su un muro dritto mette una porta di una casella
  function portaSulMuro(p) {
    for (let i = P.muri.length - 1; i >= 0; i--) {
      const m = P.muri[i], oriz = m.y1 === m.y2; if ((!oriz && m.x1 !== m.x2) || distSeg(p, m) > 0.35) continue;
      const l = oriz ? 'x' : 'y', da = Math.min(m[l + 1], m[l + 2]), fino = Math.max(m[l + 1], m[l + 2]), largo = Math.min(1, fino - da);
      const x = Math.max(da, Math.min(fino - largo, P.libera ? p[l] - largo / 2 : Math.floor(p[l])));
      return oriz ? { x1: x, y1: m.y1, x2: x + largo, y2: m.y1 } : { x1: m.x1, y1: x, x2: m.x1, y2: x + largo };
    }
    return null;
  }

  // ---- coordinate e strumenti ----
  let inCaselle = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - vista.x) / vista.z, y: (e.clientY - r.top - vista.y) / vista.z }; };
  let passo = (v, n) => P.libera ? +v.toFixed(2) : Math.round(v * n) / n;       // senza caselle non ci si aggancia alla griglia
  let vertice = p => ({ x: Math.max(0, Math.min(P.w, passo(p.x, 1))), y: Math.max(0, Math.min(P.h, passo(p.y, 1))) });
  function dipingi(p, id) {
    if (P.esa && !P.libera) {                              // a esagoni: 1 = quello sotto il puntatore, poi un «fiore» sempre più largo
      const n = pennelloDim, qui = esaDi(P, p.x, p.y);
      let cx = qui.x, cy = qui.y;
      if (n % 2 === 0) {                                   // misure pari: centrato sullo spigolo più vicino
        const m = esaMotivo(P), c0 = m.celle[0].c;
        [cx, cy] = m.celle[0].v.map(v => [qui.x + v[0] - c0[0], qui.y + v[1] - c0[1]]).sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y))[0];
      }
      const r = n % 2 ? (n - 1) / 2 + 0.05 : n / 2 - 0.4;
      for (const q of esaIn(P, cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1)) if (Math.hypot(q.x - cx, q.y - cy) <= r && q.x > -0.5 && q.y > -0.5 && q.x < P.w + 0.5 && q.y < P.h + 0.5) esaMetti(P, q, id);
      return;
    }
    const x0 = Math.floor(p.x), y0 = Math.floor(p.y), n = pennelloDim, a = Math.floor((n - 1) / 2);
    const cx = x0 - a + n / 2, cy = y0 - a + n / 2;            // i pennelli grandi sono tondi
    for (let y = y0 - a; y < y0 - a + n; y++) for (let x = x0 - a; x < x0 - a + n; x++) if (x >= 0 && y >= 0 && x < P.w && y < P.h && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= n / 2) P.ter[y * P.w + x] = id;
  }
  // trascinando veloce gli eventi sono radi: si dipinge anche tutto quello che sta tra uno e l'altro
  let dipingiFino = function (t, p, id) {
    const a = t.ultimo || p, n = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / 0.3));
    for (let i = 1; i <= n; i++) dipingi({ x: a.x + (p.x - a.x) * i / n, y: a.y + (p.y - a.y) * i / n }, id);
    t.ultimo = p;
  };
  let distSeg = (p, m) => { const dx = m.x2 - m.x1, dy = m.y2 - m.y1, l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((p.x - m.x1) * dx + (p.y - m.y1) * dy) / l2)); return Math.hypot(p.x - (m.x1 + t * dx), p.y - (m.y1 + t * dy)); };
  function trova(p) {
    const tol = 8 / vista.z;
    for (let i = P.luci.length - 1; i >= 0; i--) if (Math.hypot(P.luci[i].x - p.x, P.luci[i].y - p.y) < Math.max(tol, 0.3)) return { k: 'luce', i };
    for (const i of inOrdine(P).reverse()) if (!nascosto(P, P.ogg[i]) && (P.ogg[i].t === 'casa-libera' ? nellaCasa(P.ogg[i], p) : Math.hypot(P.ogg[i].x - p.x, P.ogg[i].y - p.y) < larghezza(P.ogg[i]) * (RILIEVI[P.ogg[i].t] ? 0.25 : 0.5))) return { k: 'ogg', i };
    for (const k of ['porte', 'muri']) for (let i = P[k].length - 1; i >= 0; i--) if (distSeg(p, P[k][i]) < Math.max(tol, k === 'muri' && P[k][i].mat ? P[k][i].sp / 2 : 0.18)) return { k, i };
    for (const k of LINEE) for (let i = (P[k] || []).length - 1; i >= 0; i--) { const q = P[k][i], vicino = Math.max(tol, k === 'tracciati' ? q.largo / 2 : 0.45); if (curva(q, 0.2).some(t => Math.hypot(t.x - p.x, t.y - p.y) < vicino)) return { k, i }; }
    return null;
  }
  const dita = new Map();                                 // le dita sullo schermo: con due si ingrandisce e si sposta la vista
  let giuPunto = -1;                                      // il passo di annulla aperto dall'ultimo tocco (da togliere se diventa un gesto a due dita)
  function pizzico() {
    const [a, b] = [...dita.values()], r = cv.getBoundingClientRect();
    return { cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top, d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  // il riquadro che sceglie oggetti e luci; con Maiusc, Cmd o Ctrl si aggiungono a quelli già scelti
  function riquadro(e, destro) {
    const piuScelti = e.shiftKey || e.ctrlKey || e.metaKey, prima = piuScelti ? (gruppo().length ? [...piu] : [elementoSel()].filter(Boolean)) : [];
    if (!piuScelti && !destro) { sel = null; piu = []; }                  // col destro si decide al rilascio: un clic apre il pannello su quello che è scelto
    const a = inCaselle(e); aggiornaUI(); ridisegna();
    return { tipo: 'riquadro', destro, a, b: a, sx: e.clientX, sy: e.clientY, mosso: false, prima };
  }
  function scegliNelRiquadro(t) {
    const x0 = Math.min(t.a.x, t.b.x), x1 = Math.max(t.a.x, t.b.x), y0 = Math.min(t.a.y, t.b.y), y1 = Math.max(t.a.y, t.b.y);
    const g = [...t.prima];
    for (const k of ['ogg', 'luci']) for (const o of P[k]) if (o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1 && !(k === 'ogg' && nascosto(P, o)) && !g.some(s => s.o === o)) g.push({ k, o });
    if (g.length > 1) { sel = null; piu = g; } else { piu = []; sel = g.length ? { k: nomeSel(g[0].k), i: P[g[0].k].indexOf(g[0].o) } : null; }
    aggiornaUI();
  }
  // col dito non c'è il tasto destro: il suo pannello si apre tenendo premuto
  let premuto = null;
  function lasciaPremuto() { if (premuto) clearTimeout(premuto.t); premuto = null; }
  function tieniPremuto(e) {
    lasciaPremuto(); const q = { clientX: e.clientX, clientY: e.clientY };
    premuto = { ...q, t: setTimeout(() => { premuto = null; if (dita.size !== 1) return; trascina = { tipo: 'fermo' }; apriPannello(q); ridisegna(); }, 550) };
  }
  // il pannello del tasto destro: cosa mostra dipende da dove si clicca e da cosa è scelto
  function apriPannello(e) {
    const p = inCaselle(e), s = trova(p), a = areaSel, g = gruppo();
    if (a && p.x >= a.x0 && p.x < a.x1 && p.y >= a.y0 && p.y < a.y1) return apriMenuArea(e);
    if (g.length && (!s || g.some(x => x.o === P[x.k][s.i] && nomeSel(x.k) === s.k))) return apriMenuGruppo(e);
    if (s && ['ogg', 'luce', 'porte', 'muri'].includes(s.k)) { piu = []; strum = 'seleziona'; sel = s; aggiornaUI(); apriMenuOgg(e); return; }
    if (a) return apriMenuArea(e);
    const fai = fn => () => { chiudiMenuArea(); fn(); aggiornaUI(); ridisegna(); };
    const voce = (testo, fn, tasti, spento) => el('button', { type: 'button', role: 'menuitem', ...(spento ? { disabled: '' } : {}), onclick: fai(fn) }, T(testo), tasti ? el('small', { class: 'mmTasto', text: tasti }) : null);
    puntatore = p;
    mettiPannello(e, el('div', { class: 'mmCtx', role: 'menu' },
      voce('Incolla', () => incolla(), 'Ctrl+V', !appunti), voce('Annulla', () => indietro(), 'Ctrl+Z', !annulla.length), voce('Ripeti', () => avanti(), 'Ctrl+Y', !rifai.length),
      el('hr'), voce('Seleziona', () => { strum = 'seleziona'; }), voce('Scegli un\'area', () => { strum = 'area'; }), voce('Vedi tutta la mappa', () => adatta(), '0')));
  }
  function mettiPannello(e, m) {
    chiudiMenuArea(true); radice.append(m);
    const R = radice.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(e.clientX, R.width - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(e.clientY, R.height - m.offsetHeight - 8)) + 'px';
    const b = m.querySelector('[role=menuitem]:not([disabled])'); if (b) b.focus();
  }
  function apriMenuGruppo(e) {
    const fai = fn => () => { chiudiMenuArea(true); fn(); };
    const voce = (testo, fn, tasti) => el('button', { type: 'button', role: 'menuitem', onclick: fai(fn) }, T(testo), tasti ? el('small', { class: 'mmTasto', text: tasti }) : null);
    const oggetti = () => piu.filter(s => s.k === 'ogg').map(s => s.o);
    const tutti = fn => () => { punto(); fn(oggetti()); salvaAuto(); aggiornaUI(); ridisegna(); };
    const ordina = davanti => tutti(o => { const resto = P.ogg.filter(x => !o.includes(x)), scelti = P.ogg.filter(x => o.includes(x)); P.ogg.splice(0, P.ogg.length, ...(davanti ? [...resto, ...scelti] : [...scelti, ...resto])); });
    mettiPannello(e, el('div', { class: 'mmCtx', role: 'menu' },
      el('div', { class: 'mmCtxTit', text: T('{n} elementi scelti', { n: piu.length }) }),
      ...(oggetti().length ? [el('div', { class: 'mmCtxH', text: T('Livello') }),
        el('div', { class: 'mmCtxQ', role: 'group' }, LIVELLI.map((n, i) => el('button', { type: 'button', onclick: fai(tutti(o => { for (const q of o) if (i === 1) delete q.liv; else q.liv = i; })), text: T(n) })))] : []),
      voce('Duplica', () => duplica(), 'Ctrl+D'), voce('Copia', () => copiaAppunti(), 'Ctrl+C'),
      ...(oggetti().length ? [voce('Porta in primo piano', ordina(true)), voce('Porta in fondo', ordina(false)),
        voce('Ombra portata', tutti(o => { const no = o.some(q => !q.ombra); for (const q of o) if (no) q.ombra = true; else delete q.ombra; }))] : []),
      el('hr'), voce('Elimina', () => elimina(), 'Canc')));
  }
  function giu(e) {
    cv.setPointerCapture(e.pointerId); puntatore = inCaselle(e);
    if (e.pointerType === 'touch') {
      dita.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dita.size === 2) {
        if (giuPunto >= 0 && annulla.length === giuPunto) { P = JSON.parse(annulla.pop()); sel = null; salvaAuto(); }   // il primo dito non doveva disegnare
        giuPunto = -1; if (hook) hook.su();
        const q = pizzico(); trascina = { tipo: 'pizzico', ...q, z: vista.z, vx: vista.x, vy: vista.y }; aggiornaUI(); inSpostamento(); return;
      }
      if (dita.size > 2) return;
    }
    giuPunto = -1;
    if (api.tel && api.tel.chiudiSopra()) { trascina = { tipo: 'fermo' }; return; }
    if (!PV && strum === 'seleziona' && e.button === 0 && !spazio && toccaStrada(e)) { chiudiMenuArea(true); trascina = { tipo: 'fermo' }; return; }
    // con «Seleziona» trascinando col destro si scelgono tutti gli elementi nel riquadro
    if (e.button === 2 && strum === 'seleziona' && !spazio && !PV) { chiudiMenuArea(); trascina = riquadro(e, true); return; }
    // altrimenti destro, centrale o Spazio spostano la vista (l'area scelta e il suo menu restano)
    if (e.button === 1 || e.button === 2 || spazio) { trascina = { tipo: 'pan', sx: e.clientX, sy: e.clientY, vx: vista.x, vy: vista.y, destro: e.button === 2, mosso: e.button !== 2 }; cv.style.cursor = 'grabbing'; return; }
    if (areaSel && !PV && SU_AREA.includes(strum)) {       // un clic dentro l'area la riempie (o cancella) tutta
      const q = inCaselle(e);
      if (q.x >= areaSel.x0 && q.x < areaSel.x1 && q.y >= areaSel.y0 && q.y < areaSel.y1) return applicaArea(strum === 'gomma' ? 0 : terr);
    }
    chiudiMenuArea();
    const p = inCaselle(e), v = vertice(p);
    if (hook && hook.giu(p, e)) { ridisegna(); return; }
    if (PV) return;                                       // con un'anteprima aperta non si modifica la mappa
    if (strum === 'seleziona' && sel && !e.shiftKey && !e.ctrlKey && !e.metaKey) {    // le maniglie dell'elemento scelto hanno la precedenza
      const m = maniglia(e);
      if (m) { trascina = { ...m, mosso: false }; return; }
    }
    if (strum === 'area') { sel = null; trascina = { tipo: 'areaSel', sx: e.clientX, sy: e.clientY, a: { x: Math.floor(p.x), y: Math.floor(p.y) }, mosso: true }; return; }
    if (strum === 'mappa') {
      const L = latoVicino(e);
      if (L) { trascina = { tipo: 'bordo', lato: L, ris: { L: 0, R: P.w, T: 0, B: P.h } }; ridisegna(); }
      else trascina = { tipo: 'pan', sx: e.clientX, sy: e.clientY, vx: vista.x, vy: vista.y };
      return;
    }
    if (['pennello', 'rettangolo', 'sagoma'].includes(strum)) avvisaPergamena();
    if (strum === 'casa') { sel = null; piu = []; trascina = { tipo: 'casa', sx: e.clientX, sy: e.clientY, da: angoloCasa(p), a: angoloCasa(p), p, mosso: false }; aggiornaUI(); ridisegna(); return; }
    if (strum === 'ambiente') { sel = null; punto(); giuPunto = annulla.length; trascina = { tipo: 'ambiente', visti: new Set() }; spargi(trascina, p); aggiornaUI(); ridisegna(); return; }
    if (strum === 'oggetto' && String(oggId).startsWith('comp:')) { composizione(oggId.slice(5), p); trascina = { tipo: 'fermo' }; aggiornaUI(); ridisegna(); return; }
    if (strum === 'pennello' || strum === 'gomma') { punto(); giuPunto = annulla.length; dipingi(p, strum === 'gomma' ? 0 : idTer(terr)); trascina = { tipo: 'pennello', ultimo: p }; }
    else if (strum === 'rettangolo') trascina = { tipo: 'rett', anteprima: true, a: { x: Math.floor(p.x), y: Math.floor(p.y) }, b: { x: Math.floor(p.x) + 1, y: Math.floor(p.y) + 1 } };
    else if (strum === 'dislivello' || strum === 'tracciato' || strum === 'ombra') { sel = null; trascina = { tipo: strum, anteprima: true, pts: [[+p.x.toFixed(2), +p.y.toFixed(2)]] }; }
    else if (strum === 'stanza') trascina = { tipo: 'stanza', anteprima: true, a: v, b: v };
    else if (strum === 'dungeon' && dun.forma === 'arreda') { sel = null; arreda(p); }
    else if (strum === 'dungeon' && dun.forma === 'trappola') mettiTrappola(p);
    else if (strum === 'dungeon' && dun.forma === 'segreta') trascina = { tipo: 'porta', segreta: true, anteprima: true, a: v, b: v };
    else if (strum === 'dungeon') {
      const q = { x: +p.x.toFixed(2), y: +p.y.toFixed(2) }, f = dun.forma, g = f === 'stanza' || f === 'gradini' ? { x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 } : q;
      sel = null; trascina = f === 'grotta' || f === 'cunicolo' || f === 'mano' ? { tipo: 'dungeon', anteprima: true, pts: [[q.x, q.y]] } : { tipo: 'dungeon', anteprima: true, a: g, b: g };
    }
    else if (strum === 'muro' || strum === 'porta' || strum === 'passaggio') trascina = { tipo: strum, anteprima: true, a: v, b: v, da: p };
    else if (strum === 'luce') { punto(); giuPunto = annulla.length; P.luci.push({ x: passo(p.x, 2), y: passo(p.y, 2), r: raggio, col: luceCol }); sel = { k: 'luce', i: P.luci.length - 1 }; posato(e, p); }
    else if (strum === 'oggetto' && fila.on) { punto(); giuPunto = annulla.length; P.ogg.push(nuovoOggetto(p.x, p.y)); sel = null; trascina = { tipo: 'fila', da: p, messi: 1 }; }
    else if (strum === 'oggetto') { punto(); giuPunto = annulla.length; P.ogg.push(incastra(nuovoOggetto(p.x, p.y), p.x, p.y, true)); sel = { k: 'ogg', i: P.ogg.length - 1 }; posato(e, p); }
    else if (strum === 'sagoma') { sel = null; trascina = { tipo: 'sagoma', anteprima: true, via: e.shiftKey, pts: [[+p.x.toFixed(2), +p.y.toFixed(2)]] }; }
    else if (strum === 'seleziona') {
      const colto = trova(p), k = colto && (colto.k === 'luce' ? 'luci' : colto.k);
      if (colto && (e.shiftKey || (e.ctrlKey || e.metaKey) && colto.k !== 'muri')) aggiungiScelta(colto);     // Cmd/Ctrl su un muro serve a spostare solo quello
      else if (colto && gruppo().some(s => s.o === P[k][colto.i])) trascina = { tipo: 'gruppo', da: p, mosso: false, prima: piu.map(s => clona(s.o)) };
      else if ((piu = [], sel = colto, sel) && e.altKey) { duplica(0, 0); strum = 'seleziona'; trascina = { tipo: 'sposta', ultimo: p, mosso: true }; }     // Alt + trascina: si porta via una copia
      else if (sel) trascina = { tipo: 'sposta', ultimo: p, mosso: false, ...(sel.k === 'muri' && !e.ctrlKey && !e.metaKey ? { parete: preparaParete(P.muri[sel.i]), da: p } : {}) };       // il passo di annulla solo se si sposta davvero
      else if (e.pointerType === 'touch') trascina = { tipo: 'pan', sx: e.clientX, sy: e.clientY, vx: vista.x, vy: vista.y };     // col dito si sposta la mappa (per un'area c'è «Area»)
      else trascina = riquadro(e, false);
    }
    if (e.pointerType === 'touch' && strum === 'seleziona' && !PV) tieniPremuto(e);
    aggiornaUI();
    if (trascina && trascina.tipo === 'pan') return inSpostamento();
    inMoto = false; ridisegna();
  }
  // Messo un elemento lo strumento resta, pronto per metterne altri (si lascia con Esc o con un altro strumento):
  // quello appena messo resta scelto e, finché non si lascia il tasto, si trascina al suo posto
  const METTE = ['oggetto', 'luce', 'muro', 'porta'];
  function posato(e, p) { trascina = { tipo: 'sposta', ultimo: p, mosso: false }; }
  // ---- maniglie dell'elemento scelto: ruota e ridimensiona un oggetto, raggio di una luce, estremi di muri e porte ----
  function maniglie() {
    if (!sel || strum !== 'seleziona' || PV) return [];
    const { x: ox, y: oy, z } = vista, o = sel.k === 'ogg' ? P.ogg[sel.i] : null;
    if (o) {
      const cx = ox + o.x * z, cy = oy + o.y * z, R = Math.max(10, larghezza(o) * z / 2 + 4), a = ((o.r || 0) - 90) * Math.PI / 180, d = Math.SQRT1_2 * R;
      return [{ tipo: 'ruota', x: cx + Math.cos(a) * (R + 20), y: cy + Math.sin(a) * (R + 20), cx, cy, R }, { tipo: 'scala', x: cx + d, y: cy + d, cx, cy, R }];
    }
    if (sel.k === 'luce') { const l = P.luci[sel.i]; return l ? [{ tipo: 'raggio', x: ox + (l.x + l.r) * z, y: oy + l.y * z }] : []; }
    if (LINEE.includes(sel.k)) return puntiLinea().map(q => ({ tipo: 'punto', i: q.i, x: ox + q.x * z, y: oy + q.y * z }));
    const m = P[sel.k][sel.i];
    return m ? [1, 2].map(n => ({ tipo: 'estremo', n, x: ox + m['x' + n] * z, y: oy + m['y' + n] * z })) : [];
  }
  // ---- rimodellare fiumi, scogliere, zone d'ombra e pavimenti trascinando i loro punti ----
  const SPIGOLOSE = ['stanza', 'poligono', 'gradini', 'colonna'];      // forme a lati dritti: ogni vertice si muove da solo
  // la distanza di ogni punto dall'inizio, lungo la spezzata; «tutto» è la lunghezza (col lato di chiusura)
  function percorso(pts, chiusa) {
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const a = pts[pts.length - 1];
    return { s, tutto: s[s.length - 1] + (chiusa ? Math.hypot(a[0] - pts[0][0], a[1] - pts[0][1]) : 0) };
  }
  // dove stanno le maniglie: sui vertici delle forme dritte; sulle linee a mano libera una ogni due caselle e mezzo circa
  function puntiLinea() {
    const q = (P[sel.k] || [])[sel.i]; if (!q || q.tipo === 'colonna') return [];
    const n = q.pts.length, a = i => ({ i, x: q.pts[i][0], y: q.pts[i][1] });
    const { s, tutto } = percorso(q.pts, q.chiusa), tratti = Math.max(q.chiusa ? 4 : 1, Math.round(tutto / 2.5)), quante = q.chiusa ? tratti : tratti + 1;
    if (SPIGOLOSE.includes(q.tipo) || n <= quante) return q.pts.map((p, i) => a(i));
    const scelti = new Set();
    for (let k = 0; k < quante; k++) { const d = k * tutto / tratti; let m = 0; for (let i = 1; i < n; i++) if (Math.abs(s[i] - d) < Math.abs(s[m] - d)) m = i; scelti.add(m); }
    return [...scelti].map(a);
  }
  let rovescia = q => q.chiusa ? q.pts.reduce((n, [x, y], i) => { const [a, b] = q.pts[(i + 1) % q.pts.length]; return n + x * b - a * y; }, 0) > 0 : q.pts[q.pts.length - 1][0] < q.pts[0][0];
  function tiraPunto(t, p) {
    const q = P[sel.k][sel.i];
    if (!t.prima) { t.prima = q.pts.map(v => [...v]); t.verso = sel.k === 'scogliere' ? rovescia(q) !== q.inv : null; t.maniglie = puntiLinea().length; }
    const o = t.prima, r = v => +v.toFixed(2);
    if (SPIGOLOSE.includes(q.tipo)) {
      const x = P.libera ? r(p.x) : Math.round(p.x * 2) / 2, y = P.libera ? r(p.y) : Math.round(p.y * 2) / 2;
      // un rettangolo resta un rettangolo: i vertici che hanno la stessa x o y seguono
      const rett = q.tipo !== 'poligono' && o.length === 4, [px, py] = o[t.i];
      const nuovi = o.map(([a, b], i) => i === t.i ? [x, y] : [rett && a === px ? x : a, rett && b === py ? y : b]);
      if (!rett || (new Set(nuovi.map(v => v[0])).size === 2 && new Set(nuovi.map(v => v[1])).size === 2)) q.pts = nuovi;
    } else {
      // il punto tirato si porta dietro i vicini, sempre meno fino alla maniglia accanto
      const { s, tutto } = percorso(o, q.chiusa), raggio = Math.max(0.8, tutto / Math.max(1, q.chiusa ? t.maniglie : t.maniglie - 1)), dx = p.x - o[t.i][0], dy = p.y - o[t.i][1];
      q.pts = o.map(([x, y], i) => { let d = Math.abs(s[i] - s[t.i]); if (q.chiusa) d = Math.min(d, tutto - d); const w = d < raggio ? (1 + Math.cos(Math.PI * d / raggio)) / 2 : 0; return [r(x + dx * w), r(y + dy * w)]; });
    }
    if (t.verso !== null) q.inv = rovescia(q) !== t.verso;           // la parete resta girata dalla stessa parte
  }
  // dopo aver tirato molto, tra due punti restano buchi larghi: si aggiungono punti in mezzo
  function infittisci() {
    const q = P[sel.k][sel.i]; if (!q || SPIGOLOSE.includes(q.tipo)) return;
    const out = [], n = q.pts.length;
    q.pts.forEach((a, i) => {
      out.push(a); const b = i + 1 < n ? q.pts[i + 1] : q.chiusa ? q.pts[0] : null; if (!b) return;
      const k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2);
      for (let j = 1; j < k && out.length < 1900; j++) out.push([+(a[0] + (b[0] - a[0]) * j / k).toFixed(2), +(a[1] + (b[1] - a[1]) * j / k).toFixed(2)]);
    });
    q.pts = out;
  }
  function maniglia(e) {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, tol = e.pointerType === 'touch' ? 22 : 11;
    const m = maniglie().find(q => Math.hypot(q.x - px, q.y - py) <= tol);
    if (!m) return null;
    if (m.tipo === 'scala') { m.d0 = Math.max(1, Math.hypot(px - m.cx, py - m.cy)); m.s0 = P.ogg[sel.i].s || 1; }
    return m;
  }
  function tiraManiglia(t, e) {
    if (!t.mosso) { punto(); t.mosso = true; }
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, p = inCaselle(e);
    if (t.tipo === 'ruota') { const g = Math.atan2(py - t.cy, px - t.cx) * 180 / Math.PI + 90, passo = e.shiftKey ? 1 : 15; P.ogg[sel.i].r = ((Math.round(g / passo) * passo) % 360 + 360) % 360; }
    else if (t.tipo === 'scala') P.ogg[sel.i].s = +Math.max(0.2, Math.min(6, t.s0 * Math.hypot(px - t.cx, py - t.cy) / t.d0)).toFixed(2);
    else if (t.tipo === 'punto') tiraPunto(t, p);
    else if (t.tipo === 'raggio') { const l = P.luci[sel.i]; l.r = Math.max(1, Math.min(30, Math.round(Math.hypot(p.x - l.x, p.y - l.y)))); radice.querySelector('#mmRaggio').value = l.r; }
    else {
      const m = P[sel.k][sel.i], v = vertice(p), altro = t.n === 1 ? 2 : 1;
      if (v.x !== m['x' + altro] || v.y !== m['y' + altro]) { m['x' + t.n] = v.x; m['y' + t.n] = v.y; }
    }
    programma();
  }
  function disegnaManiglie() {
    const m = maniglie(); if (!m.length) return;
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = '#8f74ff'; ctx.fillStyle = '#fff';
    for (const q of m) {
      if (q.tipo === 'ruota') { const a = Math.atan2(q.y - q.cy, q.x - q.cx); ctx.beginPath(); ctx.moveTo(q.cx + Math.cos(a) * q.R, q.cy + Math.sin(a) * q.R); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      ctx.beginPath(); if (q.tipo === 'scala') ctx.rect(q.x - 6, q.y - 6, 12, 12); else ctx.arc(q.x, q.y, 7, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  // Con un'area selezionata, pennello, rettangolo e gomma agiscono su tutte le sue caselle
  const SU_AREA = ['pennello', 'rettangolo', 'gomma'];
  function applicaArea(id) {
    const a = areaSel; punto(); const n = id === 0 ? 0 : idTer(id);
    for (let y = a.y0; y < a.y1; y++) for (let x = a.x0; x < a.x1; x++) P.ter[y * P.w + x] = n;
    esaPulisci(P, a.x0, a.y0, a.x1, a.y1);
    salvaAuto(); aggiornaUI(); ridisegna(); avviso(T(id === 0 ? 'Cancellate {n} caselle' : 'Terreno applicato a {n} caselle', { n: (a.x1 - a.x0) * (a.y1 - a.y0) }));
  }
  // il livello di un oggetto nuovo: quello scelto; se è «Basso» (di partenza) colline e finestre vanno nel loro
  let eTetto = id => ['casa-libera', 'casa', 'taverna', 'chiesa', 'fienile', 'stalla', 'mulino', 'torre'].includes(id) || String(id).startsWith('edificio:');
  function livNuovo(id) { const n = livOra !== 1 ? livOra : eTetto(id) ? 3 : (OGG[id] || catalogo.find(k => k.id === id) || {}).liv; return n === undefined || n === 1 ? {} : { liv: n }; }
  function muovi(e) {
    if (cv) puntatore = inCaselle(e);
    if (premuto && Math.hypot(e.clientX - premuto.clientX, e.clientY - premuto.clientY) > 10) lasciaPremuto();
    if (dita.has(e.pointerId)) dita.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (trascina && trascina.tipo === 'pizzico') {
      if (dita.size < 2) return;
      const t = trascina, q = pizzico(), z = Math.max(zoomMinimo(), Math.min(160, t.z * q.d / t.d));
      vista.z = z; vista.x = q.cx - (t.cx - t.vx) * z / t.z; vista.y = q.cy - (t.cy - t.vy) * z / t.z; inSpostamento(); return;
    }
    if (trascina && trascina.tipo === 'fermo') return;
    if (hook && hook.muovi(inCaselle(e))) { ridisegna(); return; }
    if (trascina && ['ruota', 'scala', 'raggio', 'estremo', 'punto'].includes(trascina.tipo)) return tiraManiglia(trascina, e);
    if (!trascina && strum === 'casa' && bozza) return programma();
    if (trascina && trascina.tipo === 'casa') { trascina.a = angoloCasa(inCaselle(e)); if (!bozza && Math.hypot(e.clientX - trascina.sx, e.clientY - trascina.sy) > 8) trascina.mosso = true; return programma(); }
    if (trascina && trascina.tipo === 'ambiente') { spargi(trascina, inCaselle(e)); return programma(); }
    if (!trascina) { if (strum === 'mappa' && e.pointerType !== 'touch') { const L = latoVicino(e); cv.style.cursor = L ? cursoreLato(L) : 'grab'; } return; }
    if (trascina.tipo === 'riquadro') {
      if (!trascina.mosso && Math.hypot(e.clientX - trascina.sx, e.clientY - trascina.sy) <= 5) return;
      if (!trascina.mosso) { sel = null; piu = []; }                  // tracciando il riquadro si lascia quello di prima (Cmd, Ctrl o Maiusc lo tengono: è in «prima»)
      trascina.mosso = true; trascina.b = inCaselle(e); programma(); return;
    }
    if (trascina.tipo === 'areaSel') {
      if (!trascina.mosso && Math.hypot(e.clientX - trascina.sx, e.clientY - trascina.sy) > 6) trascina.mosso = true;
      if (trascina.mosso) { const p = inCaselle(e), a = trascina.a, bx = Math.floor(p.x), by = Math.floor(p.y); areaSel = { x0: Math.max(0, Math.min(a.x, bx)), y0: Math.max(0, Math.min(a.y, by)), x1: Math.min(P.w, Math.max(a.x, bx) + 1), y1: Math.min(P.h, Math.max(a.y, by) + 1) }; }
    }
    else if (trascina.tipo === 'bordo') { const p = inCaselle(e), L = trascina.lato; trascina.ris = risolviBordi({ l: L.l ? p.x : 0, r: L.r ? p.x : P.w, t: L.t ? p.y : 0, b: L.b ? p.y : P.h }, L); const q = trascina.ris; radice.querySelector('#mmW').value = q.R - q.L; radice.querySelector('#mmH').value = q.B - q.T; }
    else if (trascina.tipo === 'pan') { if (!trascina.mosso && Math.hypot(e.clientX - trascina.sx, e.clientY - trascina.sy) <= 4) return; trascina.mosso = true; vista.x = trascina.vx + e.clientX - trascina.sx; vista.y = trascina.vy + e.clientY - trascina.sy; return inSpostamento(); }
    else if (trascina.tipo === 'pennello') dipingiFino(trascina, inCaselle(e), strum === 'gomma' ? 0 : idTer(terr));
    else if (trascina.tipo === 'rett') { const p = inCaselle(e), a = trascina.a; trascina.b = { x: Math.floor(p.x) + (p.x >= a.x ? 1 : 0), y: Math.floor(p.y) + (p.y >= a.y ? 1 : 0) }; }
    else if (trascina.tipo === 'fila') semina(trascina, inCaselle(e));
    else if (trascina.tipo === 'sagoma') { const p = inCaselle(e), u = trascina.pts[trascina.pts.length - 1]; if (Math.hypot(p.x - u[0], p.y - u[1]) >= 0.25 && trascina.pts.length < 4000) trascina.pts.push([+p.x.toFixed(2), +p.y.toFixed(2)]); }
    else if (trascina.tipo === 'dislivello' || trascina.tipo === 'tracciato' || trascina.tipo === 'ombra') { const p = inCaselle(e), u = trascina.pts[trascina.pts.length - 1]; if (Math.hypot(p.x - u[0], p.y - u[1]) >= 0.6 && trascina.pts.length < 1500) trascina.pts.push([+p.x.toFixed(2), +p.y.toFixed(2)]); }
    else if (trascina.tipo === 'dungeon') {
      const p = inCaselle(e);
      if (trascina.pts) { const u = trascina.pts[trascina.pts.length - 1]; if (Math.hypot(p.x - u[0], p.y - u[1]) >= 0.5 && trascina.pts.length < 1500) trascina.pts.push([+p.x.toFixed(2), +p.y.toFixed(2)]); }
      else trascina.b = dun.forma === 'stanza' || dun.forma === 'gradini' ? { x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 } : { x: p.x, y: p.y };
    }
    else if (trascina.anteprima) trascina.b = vertice(inCaselle(e));
    else if (trascina.tipo === 'gruppo') {
      const p = inCaselle(e), t = trascina; let dx = p.x - t.da.x, dy = p.y - t.da.y;
      if (!t.mosso) { if (Math.hypot(dx, dy) * vista.z < 4) return; punto(); t.mosso = true; }
      if (!P.libera && piu.some(s => s.k === 'muri' || s.k === 'porte')) { dx = Math.round(dx); dy = Math.round(dy); }
      else if (!P.libera && !P.esa && aggancio && piu.some(s => s.k === 'ogg')) { if (Math.abs(dx - Math.round(dx)) < 0.2) dx = Math.round(dx); if (Math.abs(dy - Math.round(dy)) < 0.2) dy = Math.round(dy); }
      piu.forEach((s, i) => { Object.assign(s.o, clona(t.prima[i])); trasla(s.k, s.o, dx, dy); if (s.k === 'ogg' && P.esa && aggancio && !P.libera) incastra(s.o, s.o.x, s.o.y, true); });
    }
    else if (trascina.tipo === 'sposta' && sel && trascina.parete) {
      const p = inCaselle(e), dx = p.x - trascina.da.x, dy = p.y - trascina.da.y;
      if (!trascina.mosso) { if (Math.hypot(dx, dy) * vista.z < 3) return; punto(); trascina.mosso = true; }
      muoviParete(trascina.parete, dx, dy);
    }
    else if (trascina.tipo === 'sposta' && sel) {
      const p = inCaselle(e), dx = p.x - trascina.ultimo.x, dy = p.y - trascina.ultimo.y; trascina.ultimo = p;
      if (!trascina.mosso) { if (Math.hypot(dx, dy) * vista.z < 3) { trascina.ultimo = { x: p.x - dx, y: p.y - dy }; return; } punto(); trascina.mosso = true; }
      if (sel.k === 'ogg') { const o = P.ogg[sel.i], g = trascina.grezzo || (trascina.grezzo = { x: o.x, y: o.y }); g.x += dx; g.y += dy; incastra(o, g.x, g.y, true); }
      else if (sel.k === 'luce') { const o = P.luci[sel.i]; o.x += dx; o.y += dy; }
      else if (LINEE.includes(sel.k)) { const q = P[sel.k][sel.i]; q.pts = q.pts.map(([x, y]) => [x + dx, y + dy]); }
      else { const m = P[sel.k][sel.i]; m.x1 += dx; m.x2 += dx; m.y1 += dy; m.y2 += dy; }
    }
    programma();
  }
  function su(e) {
    lasciaPremuto();
    if (e && dita.has(e.pointerId)) {
      dita.delete(e.pointerId);
      if (!dita.size) fermata();
      if (trascina && (trascina.tipo === 'pizzico' || trascina.tipo === 'fermo')) { trascina = dita.size ? { tipo: 'fermo' } : null; return; }   // il dito rimasto non disegna
    }
    if (hook && hook.su()) { ridisegna(); return; }
    const t = trascina; trascina = null;
    if (!t) return;
    if (t.tipo === 'pan') { fermata(); cv.style.cursor = strum === 'mappa' ? 'grab' : ''; if (t.destro && !t.mosso && !PV) apriPannello(e); ridisegna(); return; }
    if (t.tipo === 'riquadro') { if (t.mosso) scegliNelRiquadro(t); else if (t.destro) apriPannello(e); ridisegna(); return; }
    // col mouse le azioni sull'area stanno nel tasto destro; col dito il menu si apre da sé
    if (t.tipo === 'areaSel') { if (t.mosso && areaSel && areaSel.x1 > areaSel.x0 && areaSel.y1 > areaSel.y0) { if (e && e.pointerType === 'mouse') avviso(T('Tasto destro per le azioni sull\'area')); else apriMenuArea(e); } else areaSel = null; ridisegna(); return; }
    if (t.tipo === 'casa') {
      if (!t.mosso) puntoCasa(t.p); else if (t.a[0] !== t.da[0] && t.a[1] !== t.da[1]) faiCasa([t.da, [t.a[0], t.da[1]], t.a, [t.da[0], t.a[1]]]);
      aggiornaUI(); ridisegna(); return;
    }
    if (t.tipo === 'ambiente') { aggiornaUI(); ridisegna(); return; }
    if (t.tipo === 'bordo') { if (t.ris) cambiaMisura(t.ris.L, t.ris.R, t.ris.T, t.ris.B); aggiornaUI(); ridisegna(); return; }
    if (t.tipo === 'rett') {
      const x0 = Math.max(0, Math.min(t.a.x, t.b.x)), x1 = Math.min(P.w, Math.max(t.a.x, t.b.x)), y0 = Math.max(0, Math.min(t.a.y, t.b.y)), y1 = Math.min(P.h, Math.max(t.a.y, t.b.y));
      punto(); const n = idTer(terr); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) P.ter[y * P.w + x] = n; esaPulisci(P, x0, y0, x1, y1);
    } else if (t.tipo === 'stanza') {
      const x0 = Math.min(t.a.x, t.b.x), x1 = Math.max(t.a.x, t.b.x), y0 = Math.min(t.a.y, t.b.y), y1 = Math.max(t.a.y, t.b.y);
      if (x1 > x0 && y1 > y0) { punto(); const n = idTer(terr); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) P.ter[y * P.w + x] = n; esaPulisci(P, x0, y0, x1, y1); P.muri.push(...[{ x1: x0, y1: y0, x2: x1, y2: y0 }, { x1: x1, y1: y0, x2: x1, y2: y1 }, { x1: x1, y1: y1, x2: x0, y2: y1 }, { x1: x0, y1: y1, x2: x0, y2: y0 }].filter(m => !coperto(m)).map(m => ({ ...m, ...muroNuovo() }))); }
    } else if (t.tipo === 'fila') salvaAuto();
    else if (t.tipo === 'sagoma') { if (t.pts.length > 2) { punto(); riempiSagoma(t.pts, t.via ? 0 : idTer(terr)); salvaAuto(); } }
    else if (t.tipo === 'dislivello' || t.tipo === 'tracciato' || t.tipo === 'ombra') {
      const pts = t.pts, lungo = pts.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);
      if (pts.length > 1 && lungo >= 1.5) {
        const chiusa = lungo > 5 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1.2;
        if (chiusa && pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.6) pts.pop();
        punto(); const k = t.tipo === 'dislivello' ? 'scogliere' : t.tipo === 'ombra' ? 'zone' : 'tracciati'; lista(k).push(k === 'scogliere' ? { pts, chiusa, ...disl, inv: false } : k === 'zone' ? { pts, chiusa: true, ...zona } : { pts, chiusa, ...via }); sel = { k, i: P[k].length - 1 }; aggiornaUI();
      }
    } else if (t.tipo === 'dungeon') nuovoPavimento(t);
    else if (t.tipo === 'passaggio') segnaCapo(trattoPassaggio(t.a, t.b, t.da));
    else if (t.tipo === 'muro' || t.tipo === 'porta') {
      if (t.tipo === 'porta' && !t.segreta && t.a.x === t.b.x && t.a.y === t.b.y) {       // un clic, senza trascinare
        const q = portaSulMuro(t.da);
        if (q) { t.a = { x: q.x1, y: q.y1 }; t.b = { x: q.x2, y: q.y2 }; } else avviso(T('Clicca su un muro, o trascina per disegnare la porta'));
      }
      if (t.a.x !== t.b.x || t.a.y !== t.b.y) {
        punto(); const k = t.tipo === 'muro' ? 'muri' : 'porte'; P[k].push({ x1: t.a.x, y1: t.a.y, x2: t.b.x, y2: t.b.y, ...(k === 'muri' ? muroNuovo() : {}), ...(t.segreta ? { segreta: true } : {}) });
        sel = { k, i: P[k].length - 1 }; aggiornaUI();
      }
    } else if (t.tipo === 'gruppo') { if (t.mosso) salvaAuto(); }
    else if (t.tipo === 'sposta' && t.mosso && sel && t.parete) salvaAuto();
    else if (t.tipo === 'sposta' && t.mosso && sel) {                  // muri e porte spostati restano agganciati alla griglia
      if ((sel.k === 'muri' || sel.k === 'porte') && !P.libera) { const m = P[sel.k][sel.i], dx = Math.round(m.x1) - m.x1, dy = Math.round(m.y1) - m.y1; m.x1 += dx; m.x2 += dx; m.y1 += dy; m.y2 += dy; for (const k of ['x1', 'y1', 'x2', 'y2']) m[k] = +m[k].toFixed(2); }
      else if (LINEE.includes(sel.k)) { const q = P[sel.k][sel.i]; q.pts = q.pts.map(t => t.map(v => +v.toFixed(2))); }
      else { const o = (sel.k === 'ogg' ? P.ogg : P.luci)[sel.i]; if (o) { o.x = +o.x.toFixed(2); o.y = +o.y.toFixed(2); } }
      salvaAuto();
    } else if (t.tipo === 'pennello') salvaAuto();
    else if (t.mosso && ['ruota', 'scala', 'raggio', 'estremo', 'punto'].includes(t.tipo)) { if (t.tipo === 'punto') infittisci(); salvaAuto(); aggiornaUI(); }
    ridisegna();
  }
  function rotella(e) {
    e.preventDefault();
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, k = Math.exp(-e.deltaY * 0.0015), z = Math.max(zoomMinimo(), Math.min(160, vista.z * k));
    vista.x = mx - (mx - vista.x) * z / vista.z; vista.y = my - (my - vista.y) * z / vista.z; vista.z = z; inSpostamento(); fermata();
  }
  function tasto(e) {
    if (!radice || radice.hidden) return;
    // le frecce nel menu File le gestisce il menu (se si fermassero qui non gli arriverebbero)
    if (e.target.closest && e.target.closest('.mmMenu') && ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Tab'].includes(e.key)) return;
    e.stopPropagation();                                  // il tavolo è dietro: Canc, Ctrl+Z e le altre scorciatoie non devono arrivargli
    // i titoli che aprono e chiudono (gruppi e sezioni): l'evento non gli arriverebbe, quindi il clic parte da qui
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('h4[role=button], h6[role=button]')) { e.preventDefault(); e.target.click(); return; }
    const k = e.key;
    // si sta scrivendo: i tasti sono del campo. Cursori, spunte, colori ed elenchi invece lasciano le scorciatoie al map maker
    if (e.target.matches && e.target.matches('textarea,input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file])')) return;
    if (e.target.matches && e.target.matches('input,select') && k !== 'Escape' && !((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(k.toLowerCase()))) return;
    if (e.code === 'Space') { spazio = true; e.preventDefault(); return; }
    if (bozza && strum === 'casa' && ['Enter', 'Escape', 'Backspace', 'Delete'].includes(k)) { e.preventDefault(); if (k === 'Enter') chiudiCasa(); else if (k === 'Escape') { bozza = null; aggiornaUI(); ridisegna(); } else toglieAngolo(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? avanti() : indietro(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'y') { e.preventDefault(); avanti(); return; }
    if (k === 'Escape' && (areaSel || radice.querySelector('.mmCtx'))) { chiudiMenuArea(); aggiornaUI(); return; }
    if (k === 'Escape' && capo) { e.preventDefault(); capo = null; aggiornaUI(); ridisegna(); return; }
    if (k === 'Escape') {                                  // Esc annulla un passo alla volta e non chiude mai l'editor (si chiude con la ×)
      e.preventDefault();
      const copie = radice.querySelector('.mmCopie'), mf = radice.querySelector('.mmMenu'), g = radice.querySelector('.mmGen'), sc = radice.querySelector('.mmScorc');
      if (copie) copie.remove(); else if (mf && !mf.hidden) chiudiMenuFile(true); else if (api.gen && g && !g.hidden) api.gen.chiudi(); else if (!sc.hidden) sc.hidden = true;
      else { if (METTE.includes(strum)) { strum = 'seleziona'; sel = null; } else if (sel || gruppo().length) { sel = null; piu = []; } else strum = 'seleziona'; aggiornaUI(); ridisegna(); }
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      const c = k.toLowerCase();
      if (c === 'c' && copiaAppunti()) e.preventDefault();
      else if (c === 'v' && incolla()) e.preventDefault();
      else if (c === 'd' && (sel || gruppo().length)) { e.preventDefault(); duplica(); }
      else if (c === 'd' && areaSel) { e.preventDefault(); duplicaArea(); }
      return;
    }
    if (k === '0') { e.preventDefault(); adatta(); return; }
    if (PV || (!sel && !gruppo().length)) return;
    const verso = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (verso) { e.preventDefault(); freccia(...verso, e.shiftKey, e.repeat); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); elimina(); return; }
    if (!sel) return;
    if (sel.k === 'ogg') { const o = P.ogg[sel.i]; if (k === 'r' || k === 'R') { punto(); o.r = ((o.r || 0) + 45) % 360; } else if (k === '+' || k === '=') { punto(); o.s = Math.min(6, (o.s || 1) * 1.15); } else if (k === '-') { punto(); o.s = Math.max(0.2, (o.s || 1) / 1.15); } else if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); metLivello(Math.max(0, Math.min(3, liv(o) + (k === 'PageUp' ? 1 : -1)))); return; } else if (k === ']' || k === '[') { sposta(k === ']'); return; } else if (k === 'o' || k === 'O') { cambiaOgg(q => { if (q.ombra) delete q.ombra; else q.ombra = true; }); return; } }
    aggiornaUI(); ridisegna();
  }

  // ---- esportazione ----
  // dove c'è una porta il muro si interrompe: se no, aprendola nel tavolo resterebbe il muro sotto a fermare vista e segnalini
  function muriTagliati(p = P) {
    return p.muri.flatMap(m => {
      const dx = m.x2 - m.x1, dy = m.y2 - m.y1, L = Math.hypot(dx, dy); if (!L) return [];
      const lungo = (x, y) => ((x - m.x1) * dx + (y - m.y1) * dy) / L, fuori = (x, y) => Math.abs((x - m.x1) * dy - (y - m.y1) * dx) / L;
      let pezzi = [[0, L]];
      for (const q of p.porte) {
        if (fuori(q.x1, q.y1) > 0.05 || fuori(q.x2, q.y2) > 0.05) continue;       // porta su un'altra retta
        const [a, b] = [lungo(q.x1, q.y1), lungo(q.x2, q.y2)].sort((x, y) => x - y);
        pezzi = pezzi.flatMap(([s, e]) => b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([i, f]) => f - i > 0.05));
      }
      const pt = t => [+(m.x1 + dx * t / L).toFixed(3), +(m.y1 + dy * t / L).toFixed(3)];
      return pezzi.map(([s, e]) => { const [x1, y1] = pt(s), [x2, y2] = pt(e); return { x1, y1, x2, y2, ...(m.mat ? { mat: m.mat, sp: m.sp } : {}) }; });
    });
  }
  // senzaPorte: per «Apri come scena», dove le porte le disegna il tavolo (chiuse o aperte)
  // quello che va nell'immagine (anche stampata): muri tagliati dalle porte, senza trappole né segni
  function datiImmagine(senzaPorte) {
    // «per la scena» (senzaPorte) gli oggetti in movimento non si dipingono: al tavolo li disegna mappa-moto.js, sopra l'immagine
    return { ...P, muri: muriTagliati(), ogg: P.ogg.filter(o => !o.segreto && !(senzaPorte && motoDi(o))), porte: (senzaPorte ? P.porte.filter(m => m.segreta) : P.porte).map(m => ({ ...m, sp: spessoreSotto(m, P.muri) })) };
  }
  // disegna la mappa su una tela qualsiasi: z pixel a casella, l'angolo in (ox, oy)
  function disegnaPer(c, z, ox, oy, W, H) { D = datiImmagine(); disegnaMappa(c, z, ox, oy, W, H); D = P; }
  function disegnaGriglia(c, z, ox, oy, w, h) {
    if (P.esa && !P.libera) return lineeEsa(c, P, z, ox, oy, 'rgba(0,0,0,.34)', Math.max(1, z / 60));
    c.save(); c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = Math.max(1, z / 70); c.beginPath();
    for (let i = 0; i <= w; i++) { c.moveTo(ox + i * z, oy); c.lineTo(ox + i * z, oy + h * z); }
    for (let j = 0; j <= h; j++) { c.moveTo(ox, oy + j * z); c.lineTo(ox + w * z, oy + j * z); }
    c.stroke(); c.restore();
  }
  function immagineProgetto(senzaPorte, massima) {
    const cella = Math.max(16, Math.min(massima || P.cella, P.cella, Math.floor(8192 / Math.max(P.w, P.h))));
    const c = document.createElement('canvas'); c.width = P.w * cella; c.height = P.h * cella;
    D = datiImmagine(senzaPorte); disegnaMappa(c.getContext('2d'), cella, 0, 0, c.width, c.height); D = P;
    return { c, cella };
  }
  // la griglia nell'immagine PNG: null = come nell'editor
  let grigliaPng = null;
  let conGriglia = () => grigliaPng === null ? !!P.griglia && !P.libera : grigliaPng;
  let scarica = (blob, nome) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  let nomeFile = () => (P.nome || 'mappa').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'mappa';
  let apri = (x, y) => ({ x, y });
  // lo spessore disegnato di muri e porte (in caselle): al tavolo serve per far vedere interi quelli sottili
  const SP_LINEA = 0.13;
  let spPorta = q => Math.max(0, ...muriDellaPorta(q, P.muri).map(m => m.sp || SP_LINEA)) || SP_LINEA;
  // Con più piani: uno accanto all'altro nella stessa immagine (dal più basso a sinistra), col nome sopra e un muro
  // in mezzo, così con la luce dinamica da un piano non si vede l'altro
  function uvtt(perScena) {
    const numeri = numeriPiani(P);
    // per la scena: i passaggi e dove sta ogni piano (serve a spostare con lui quelli aggiunti al tavolo)
    const conPassaggi = (d, dove) => {
      if (!perScena) return d;
      d.libre_piani_dove = dove;
      d.libre_passaggi = (P.passaggi || []).map(q => {
        const capoIn = c => { const q2 = dove.find(x => x.p === c.p); return q2 && c.t.map((v, i) => +(v + (i % 2 ? q2.y : q2.x)).toFixed(2)); };
        return { id: q.id, a: capoIn(q.a), b: capoIn(q.b), firma: JSON.stringify([q.a, q.b]) };
      }).filter(q => q.a && q.b);
      return d;
    };
    if (numeri.length < 2) { const { c, d } = uvttPiano(perScena); conPassaggi(d, [{ p: P.piano || 0, x: 0, y: 0, w: P.w, h: P.h }]); d.image = c.toDataURL('image/png').split(',')[1]; return d; }
    // gli spazi si scelgono perché la griglia a esagoni caschi giusta anche nei piani spostati
    const periodo = P.esa ? PASSO_ESA[P.esa.rot] : [1, 1], scarto = (v, k) => Math.abs(v / periodo[k] - Math.round(v / periodo[k]));
    const migliore = (da, a, base, k) => { let m = da; for (let g = da; g <= a; g++) if (scarto(base + g, k) < scarto(base + m, k) - 1e-9) m = g; return m; };
    const spazio = migliore(3, 20, P.w, 0), sopraTesta = migliore(2, 9, 0, 1), passo = P.w + spazio;
    const W = passo * numeri.length - spazio, H = P.h + sopraTesta, cella = Math.max(16, Math.min(P.cella, Math.floor(8192 / Math.max(W, H))));
    const c = document.createElement('canvas'); c.width = W * cella; c.height = H * cella;
    const g = c.getContext('2d'), notte = !!(P.atm && P.atm.notte > 0);
    g.fillStyle = notte ? '#23252d' : '#d9cfae'; g.fillRect(0, 0, c.width, c.height);
    let tutto = null;
    numeri.forEach((n, i) => {
      const v = vistaPiano(P, n), dx = i * passo, dy = sopraTesta, { c: tela, d } = conDocumento(v, () => uvttPiano(perScena, cella));
      g.drawImage(tela, dx * cella, dy * cella);
      g.fillStyle = notte ? '#e6e1d0' : '#3f321c'; g.font = `700 ${Math.round(cella * 0.9)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(nomePiano(n), (dx + P.w / 2) * cella, (dy / 2) * cella, P.w * cella);
      const qui = q => ({ ...q, x: q.x + dx, y: q.y + dy });
      d.line_of_sight = d.line_of_sight.map(l => l.map(qui));
      d.portals = d.portals.map(q => ({ ...q, position: qui(q.position), bounds: q.bounds.map(qui) }));
      d.lights = d.lights.map(q => ({ ...q, position: qui(q.position) }));
      for (const k of ['libre_segreti', 'libre_ombre', 'libre_mosse']) if (d[k]) d[k] = d[k].map(qui);
      if (!tutto) tutto = d; else for (const k of ['line_of_sight', 'libre_spessori', 'portals', 'lights', 'libre_segreti', 'libre_ombre', 'libre_mosse']) if (d[k]) tutto[k] = [...(tutto[k] || []), ...d[k]];
      if (i) { const x = dx - spazio / 2; tutto.line_of_sight.push([apri(x, 0), apri(x, H)]); tutto.libre_spessori.push(SP_LINEA); }
    });
    if (tutto.libre_griglia) tutto.libre_griglia = { ...tutto.libre_griglia, y: tutto.libre_griglia.y + sopraTesta };
    tutto.resolution.map_size = apri(W, H); tutto.libre_piani = numeri.length;
    conPassaggi(tutto, numeri.map((n, i) => ({ p: n, x: i * passo, y: sopraTesta, w: P.w, h: P.h })));
    tutto.image = c.toDataURL('image/png').split(',')[1];
    return tutto;
  }
  function uvttPiano(perScena, massima) {
    const { c, cella } = immagineProgetto(perScena, massima);
    const linee = [...muriTagliati(), ...muriCase(), ...(perScena ? [] : P.porte.filter(m => m.segreta))];
    const d = {
      format: 0.3, resolution: { map_origin: apri(0, 0), map_size: apri(P.w, P.h), pixels_per_grid: cella },
      line_of_sight: linee.map(m => [apri(m.x1, m.y1), apri(m.x2, m.y2)]),
      libre_spessori: linee.map(m => P.porte.includes(m) ? spPorta(m) : m.sp || SP_LINEA),
      // trappole e simili: al tavolo vanno nel livello nascosto (le vede solo chi conduce)
      ...(perScena ? { libre_segreti: P.ogg.filter(o => o.segreto).map(o => { const k = catalogo.find(c => c.id === o.t); if (!k) return null; const im = immagine(k.file), w = k.w * (o.s || 1); return { url: k.file, x: o.x, y: o.y, w, h: w * (im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1), r: o.r || 0 }; }).filter(Boolean) } : {}),
      portals: P.porte.filter(m => perScena || !m.segreta).map(m => ({ position: apri((m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2), bounds: [apri(m.x1, m.y1), apri(m.x2, m.y2)], rotation: 0, closed: !m.aperta, freestanding: false, libre_sp: spPorta(m), ...(m.segreta ? { libre_segreta: true } : perScena ? { libre_disegno: true } : {}) })),
      ...(perScena && P.libera ? { libre_senza_griglia: true } : {}),
      ...(P.esa && !P.libera ? { libre_griglia: { forma: 6, rot: P.esa.rot, x: P.esa.x || 0, y: P.esa.y || 0 } } : {}),
      ...(perScena ? { libre_disegno_scena: true, libre_notte: !!(P.atm && P.atm.notte > 0) } : {}),
      lights: (P.fx.on && !P.fx.dinamiche ? [] : fuochi(P).filter(l => !(perScena && l.di && motoDi(l.di)))).map(l => ({ position: apri(l.x, l.y), range: l.r, intensity: 1, color: 'ff' + l.col.slice(1), shadows: true })),
      ...(perScena ? { libre_ombre: oggettiAlti(), libre_mosse: mosse(cella) } : {}),
      environment: { baked_lighting: true, ambient_light: 'ffffffff' }
    };
    return { c, d };
  }
  // gli oggetti che al tavolo possono fare ombra con le luci dei personaggi: solo quelli già dipinti nell'immagine
  // (niente trappole né livelli nascosti), in caselle
  // le immagini importate al tavolo non ci sono: si manda solo la loro forma, piccola e nera
  const sagomine = new Map();
  let sagomina = cat => {
    let u = sagomine.get(cat.file); if (u) return u;
    const im = immagine(cat.file); if (!im.complete || !im.naturalWidth) return null;
    const k = 64 / Math.max(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-in'; g.fillRect(0, 0, c.width, c.height);
    sagomine.set(cat.file, u = c.toDataURL('image/png')); return u;
  };
  let oggettiAlti = () => P.ogg.filter(o => !motoDi(o)).map(o => {
    const cat = catalogo.find(k => k.id === o.t); if (!cat || o.segreto || nascosto(P, o) || liv(o) > 1 || !aTerra(o, cat) && !eFiamma(o)) return null;
    const im = immagine(cat.file), w = cat.w * (o.s || 1), h = w * (im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1);
    return { x: o.x, y: o.y, w, h, a: (o.r || 0) * Math.PI / 180, alt: altezza(o, cat), f: cat.file.startsWith('data:') ? sagomina(cat) || undefined : cat.file };
  }).filter(Boolean);
  let fileUvtt = perScena => new File([JSON.stringify(uvtt(perScena))], nomeFile() + '.dd2vtt', { type: 'application/json' });
  function esporta(cosa) {
    try {
      if (cosa === 'png') { const { c, cella } = immagineProgetto(); if (conGriglia()) disegnaGriglia(c.getContext('2d'), cella, 0, 0, P.w, P.h); c.toBlob(b => scarica(b, nomeFile() + '.png'), 'image/png'); }
      else if (cosa === 'uvtt') scarica(fileUvtt(), nomeFile() + '.dd2vtt');
      else if (cosa === 'progetto') {                     // le immagini importate usate viaggiano dentro il file: si riapre ovunque
        const asset = {};
        for (const o of numeriPiani(P).flatMap(n => vistaPiano(P, n).ogg)) if (String(o.t).startsWith('mio:') && !asset[o.t]) { const k = catalogo.find(c => c.id === o.t); if (k) asset[o.t] = { nome: k.nome, w: k.w, src: k.file, ...scelteMie(k) }; }
        scarica(new Blob([JSON.stringify(Object.keys(asset).length ? { ...P, asset } : P)], { type: 'application/json' }), nomeFile() + '.libre-mappa');
      }
    } catch (err) { avviso(err.message); }
  }
  // ---- portare la mappa nel tavolo: la prima volta crea la scena, poi aggiorna la stessa ----
  const FINESTRA = document.documentElement.classList.contains('mm-finestra');     // siamo in mapmaker.html, staccati dal tavolo
  // la pagina a sé (sul sito, /mapmaker/): nessun tavolo l'ha aperta
  const SOLA = FINESTRA && !window.opener;
  if (SOLA) CHIAVE = 'libre-map-maker-pagina';            // le sue mappe non si mescolano con quelle delle scene del tavolo
  const CHIAVE_VIVO = 'libre-map-maker-vivo';
  let vivo = (() => { try { return localStorage.getItem(CHIAVE_VIVO) === '1'; } catch { return false; } })();
  let tVivo = 0, inSospeso = false, invio = null, ancora = false, finestra = null;
  let tavolo = () => { if (!FINESTRA) return window.LibreMapMaker; try { return window.opener && !window.opener.closed ? window.opener.LibreMapMaker : null; } catch { return null; } };
  function programmaVivo() { if (!vivo) return; clearTimeout(tVivo); inSospeso = true; tVivo = setTimeout(() => { if (trascina) programmaVivo(); else applica(true); }, 1200); }
  async function applica(daSolo) {
    inSospeso = false;
    if (invio) { ancora = true; return; }
    const doc = P;                                       // mentre si aspetta si può passare a un'altra scena
    const t = tavolo(); if (!t) { avviso(T('La finestra del tavolo è chiusa: riapri il map maker dal tavolo.')); return; }
    try {
      invio = t.applica(JSON.stringify(uvtt(true)), { nome: P.nome || T('Mappa'), scena: P.scena, mostra: !daSolo || FINESTRA });
      const id = await invio;
      if (id && (doc.scena !== id || doc.di !== id)) {
        if (doc.di && doc.di !== id) togliDoc(doc.di);   // è nata una scena nuova: il documento va con lei
        doc.scena = doc.di = id;
        if (doc === P) { scrivi(); aggiornaUI(); } else mettiDoc(id, JSON.stringify(doc));
      }
      emetti('mapmaker.applied', { scene: id });
      if (!daSolo && !FINESTRA) {
        chiudi();
        const s = scenes.find(x => x.id === id);
        if (s && typeof netSay === 'function') { netSay(T('Mappa applicata alla scena «{n}».', { n: s.name })); }
      } else avviso(T('Scena aggiornata'));
    } catch (err) { avviso(err.message); }
    invio = null;
    if (ancora) { ancora = false; if (doc === P) programmaVivo(); }
  }
  // lato tavolo: riceve la mappa (testo .dd2vtt) e restituisce l'id della scena. Segnalini, nebbia e disegni della scena restano
  let coda = Promise.resolve();
  function ricevi(testo, opz) {
    const fai = async () => {
      if (typeof scenaDaUvtt !== 'function' || document.documentElement.classList.contains('vista-giocatore')) throw new Error(T('Qui non si possono creare scene.'));
      const nome = String(opz.nome || 'mappa').slice(0, 40);
      const nuova = newScene(nome, 'map');
      let alti = [], notte = false, mobili = [], celle = 0, dove = [], firme = {}; try { const d = JSON.parse(testo); dove = d.libre_piani_dove || []; firme = Object.fromEntries((d.libre_passaggi || []).map(q => ['mm' + q.id, q.firma])); alti = d.libre_ombre || []; notte = !!d.libre_notte; mobili = d.libre_mosse || []; celle = d.resolution.map_size.x; } catch { }
      await scenaDaUvtt(new File([testo], nome + '.dd2vtt'), nuova);
      if (typeof reload === 'function') await reload();    // l'immagine compare subito nella scheda Immagini
      let sc = scenes.find(s => s.id === opz.scena);
      // le luci della mappa hanno già le loro ombre dipinte: al tavolo ne fanno di nuove solo le altre (e queste se le sposti)
      for (const l of nuova.luce.luci) l.fissa = true;
      const k = nuova.grid.size, b = nuova.board, tondo = v => Math.round(v * 10) / 10;
      // le forme delle immagini importate si tengono una volta sola (mm.sagome): gli oggetti le indicano per nome, così
      // ai giocatori non si rimandano a ogni mossa
      const sagome = {}, nomeForma = f => { if (!f || !String(f).startsWith('data:')) return f; let h = 2166136261; for (let i = 0; i < f.length; i++) h = Math.imul(h ^ f.charCodeAt(i), 16777619); const n = 's:' + (h >>> 0).toString(36); sagome[n] = f; return n; };
      const ombre = alti.slice(0, 2000).map(o => ({ x: tondo(b.x + o.x * k), y: tondo(b.y + o.y * k), w: tondo(o.w * k), h: tondo(o.h * k), a: tondo(o.a), alt: tondo(o.alt * k), ...(o.f ? { f: nomeForma(o.f) } : {}) }));
      // sc.mm: cosa ha messo il map maker (immagine, muri e luci), per cambiare solo quello la volta dopo
      if (sc && sc.bg && !sc.mm) sc = null;                // ha un'immagine sua, non del map maker: non si tocca
      // parti mobili: le immagini una volta sola (due ingranaggi uguali ne usano una); chi c'era già resta come l'ha lasciato il master
      const figure = {}, moto = mobili.map(m => {
        const n = nomeForma(m.img); figure[n] = m.img; delete sagome[n];
        const chi = `${m.t}|${m.x}|${m.y}`, era = sc && sc.mm && (sc.mm.moto || []).find(q => q.chi === chi);
        const { img, ...resto } = m;
        return { ...resto, id: era ? era.id : 'mo' + Math.random().toString(36).slice(2, 9), chi, f: n, ...(era ? { dx: era.dx, dy: era.dy, da: era.da, fermo: era.fermo } : {}) };
      });
      // le luci di quello che si muove: nella luce dinamica sono segnate (mo), e mappa-moto.js le sposta con l'oggetto
      for (const m of moto) if (m.din) (m.luci || []).forEach((l, i) => { const meta = Math.min(200, Math.round(l.r * 5) / 10); nuova.luce.luci.push({ id: `lm${m.id}_${i}`, x: tondo(b.x + (m.x + l.dx) * k), y: tondo(b.y + (m.y + l.dy) * k), r: meta, rf: meta, col: l.col, fissa: true, mo: m.id, moi: i }); nuova.luce.ambiente = 'buio'; });
      const posti = dove.map(q => ({ p: q.p, x: b.x + q.x * k, y: b.y + q.y * k, k, w: q.w, h: q.h }));
      const passaggiNuovi = (nuova.luce.passaggi || []).map(q => ({ ...q }));
      const messi = Object.fromEntries(passaggiNuovi.map(q => [q.id, { a: q.a, b: q.b, firma: firme[q.id] }]));
      const esa = nuova.mmForma, fatti = () => ({ piani: posti, passaggi: messi, ...(moto.length ? { moto, figure, celle } : {}), ...(esa ? { esa: true } : {}), notte, img: nuova.mmImg, muri: nuova.luce.muri.map(x => x.id), luci: nuova.luce.luci.map(x => x.id), foto: nuova.photos.map(x => x.id), ombre, sagome });
      if (!sc) { sc = nuova; for (let i = 1; scenes.some(s => s.name === sc.name); i++) sc.name = `${nome.slice(0, 28)} (${T('mappa')}${i > 1 ? ' ' + i : ''})`; sc.mm = fatti(); delete sc.mmImg; delete sc.mmForma; scenes.push(sc); await showScene(sc); scheduleBoardSave(); return sc.id; }
      if (sc === cur) captureScene();                      // quello che è sul tavolo adesso, prima di cambiare mappa
      await salvaCampagna(sc.id);
      // una scena senza luce parte da zero: con quella nuova come «prima» muri, porte e luci finivano dentro due volte
      const prima = sc.luce || { ...nuova.luce, muri: [], luci: [], passaggi: [] }, mio = sc.mm || { muri: [], luci: [] }, vecchia = mio.img;
      const uguali = (a, b) => ['x1', 'y1', 'x2', 'y2'].every(k => Math.abs(a[k] - b[k]) < 1);
      for (const w of nuova.luce.muri) {                   // le porte aperte o chiuse a chiave nel tavolo restano così
        const p = w.porta && (prima.muri || []).find(q => q.porta && uguali(q, w)); if (p) { w.aperta = p.aperta; if (p.chiave) w.chiave = true; }
      }
      // muri e luci aggiunti a mano nel tavolo restano
      sc.luce = { ...prima, muri: [...nuova.luce.muri, ...(prima.muri || []).filter(w => !mio.muri.includes(w.id))], luci: [...nuova.luce.luci, ...(prima.luci || []).filter(l => !mio.luci.includes(l.id))] };
      const passaggi = unisciPassaggi(prima.passaggi || [], passaggiNuovi, mio, posti, firme);
      if (passaggi.length || prima.passaggi) sc.luce.passaggi = passaggi;
      // le trappole messe dal map maker si rinnovano; quelle già scoperte (spostate dal livello nascosto) restano dove sono
      const scoperte = (sc.photos || []).filter(p => (mio.foto || []).includes(p.id) && p.layer !== 'hidden'), vicine = (a, b) => Math.abs(a.l - b.l) < 2 && Math.abs(a.t - b.t) < 2;
      sc.photos = [...(sc.photos || []).filter(p => !(mio.foto || []).includes(p.id) || p.layer !== 'hidden'), ...nuova.photos.filter(p => !scoperte.some(q => vicine(p, q)))];
      // la forma delle caselle la decide il map maker solo se la mappa è a esagoni (o lo era): se no resta quella della scena
      const g = esa ? { forma: 6, rot: nuova.grid.rot, ox: nuova.grid.ox, oy: nuova.grid.oy } : { ...(mio.esa ? { forma: 4, rot: 0 } : {}), ox: 0, oy: 0 };
      Object.assign(sc, { bg: nuova.bg, board: nuova.board, mm: fatti(), grid: { ...sc.grid, size: nuova.grid.size, show: nuova.grid.show, snap: nuova.grid.snap, ...g } });
      if (sc === cur || opz.mostra && !FINESTRA) await showScene(sc);
      scheduleBoardSave();
      // l'immagine di prima non serve più (se nessun'altra scena la usa): se no in tempo reale se ne ammucchierebbe una per modifica
      if (vecchia && vecchia.name && !scenes.some(s => s.mm && s.mm.img && s.mm.img.name === vecchia.name && s.mm.img.folder === vecchia.folder) && !await nelBackup(vecchia.name)) { try { await store.remove(vecchia); await reload(); } catch { } }
      return sc.id;
    };
    const r = coda.then(fai); coda = r.catch(() => { }); return r;
  }
  // «Applica» di nuovo: quelli aggiunti o ritoccati al tavolo restano (e seguono il loro piano, se i piani si spostano);
  // quelli del map maker si rinnovano solo se cambiati lì; tolti al tavolo, non tornano
  let unisciPassaggi = (tavolo, nuovi, mio, posti, firme) => {
    const vecchi = mio.piani || [], messi = mio.passaggi || {};
    const segue = t => {
      const x = (t[0] + t[2]) / 2, y = (t[1] + t[3]) / 2;
      const era = vecchi.find(q => x >= q.x - 1 && x <= q.x + q.w * q.k + 1 && y >= q.y - 1 && y <= q.y + q.h * q.k + 1), ora = era && posti.find(q => q.p === era.p);
      return ora ? t.map((v, i) => +((i % 2 ? ora.y : ora.x) + (v - (i % 2 ? era.y : era.x)) / era.k * ora.k).toFixed(1)) : t;
    };
    const spostato = q => ({ ...q, a: segue(q.a), b: segue(q.b) });
    const uguale = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1);
    const dalMapMaker = nuovi.flatMap(n => {
      const m = messi[n.id]; if (!m || m.firma !== firme[n.id]) return [n];
      const t = tavolo.find(q => q.id === n.id); if (!t) return [];
      return uguale(t.a, m.a) && uguale(t.b, m.b) ? [n] : [spostato(t)];
    });
    return [...dalMapMaker, ...tavolo.filter(q => !messi[q.id] && !nuovi.some(n => n.id === q.id)).map(spostato)];
  };
  // ---- giorno e notte dal tavolo (ora.js): si ridipinge la mappa della scena con l'altra atmosfera ----
  let pronto = null;                                      // il catalogo degli oggetti, caricato una volta sola
  let catalogoPronto = () => pronto || (pronto = caricaCatalogo().then(() => caricaMiei()));
  let documentoSalvato = id => { if (P.di === id && !vuota(P)) return P; const d = leggiScena(id); return d && !vuota(d) ? d : null; };
  // la mappa della scena è dipinta di notte? (null: il suo documento non è in questo browser)
  function notteDoc(id) { const d = documentoSalvato(id); return d ? !!(d.atm && d.atm.notte > 0) : null; }
  function segnaAtmosfera(id, atm, atmGiorno) {
    const d = documentoSalvato(id); if (!d) return;
    d.atm = { ...atm }; if (atmGiorno) d.atmGiorno = atmGiorno;
    if (d === P) { scrivi(); if (radice) { aggiornaUI(); ridisegna(); } }
    else {
      const t = JSON.stringify(d), k = chiaveScena(id);
      try { localStorage.setItem(k, t); } catch { }
      if (window.SuDisco) window.SuDisco.progetto.salva(id, k, t);      // con il programma il progetto sta anche nella campagna
    }
  }
  // usa «d» al posto del progetto aperto, il tempo di un disegno (tutto sincrono)
  function conDocumento(d, fai) { const p = P, dd = D; P = D = d; try { return fai(); } finally { P = p; D = dd; } }
  async function ora(id, notte) {
    const doc = documentoSalvato(id); if (!doc) return false;
    await catalogoPronto();
    const d = clona(doc); if (!valido(d)) return false;
    const giorno = doc.atm && doc.atm.notte > 0 ? doc.atmGiorno : doc.atm;   // il giorno di prima (tramonto, calda…) torna com'era
    d.atm = { notte: 0, ...(notte ? ATMOSFERE.find(a => a[0] === 'Notte')[1] : giorno || ATMOSFERE[0][1]) };
    // le immagini si caricano man mano che il disegno le chiede: si ridisegna finché non ne manca nessuna
    for (let giro = 0; giro < 4; giro++) {
      conDocumento(d, () => { uvtt(true); });
      const mancano = [...immagini.values()].filter(i => i.serve && !i.complete);
      if (!mancano.length) break;
      await Promise.race([Promise.all(mancano.map(i => i.decode().catch(() => { }))), new Promise(ok => setTimeout(ok, 8000))]);
    }
    const testo = conDocumento(d, () => JSON.stringify(uvtt(true)));
    await ricevi(testo, { nome: d.nome || T('Mappa'), scena: id });
    segnaAtmosfera(id, d.atm, giorno);
    if (finestra && !finestra.closed) try { finestra.LibreMapMaker.segnaAtmosfera(id, d.atm, giorno); } catch { }
    return true;
  }
  // ---- copie di sicurezza (vedi map-maker-copie.js): le tiene la finestra del tavolo ----
  let copie = () => { if (!FINESTRA || SOLA) return window.LibreMapCopie; try { return window.opener && !window.opener.closed ? window.opener.LibreMapCopie : null; } catch { return null; } };
  let ultimaCopia = 0, tCopie = 0, impCopie = null;
  let copia = tipo => { const c = copie(); if (!c || !P) return Promise.resolve(false); return c.crea(JSON.stringify(P), tipo).then(fatta => { if (fatta) ultimaCopia = Date.now(); return fatta; }).catch(err => { avviso(err.message); return false; }); };
  async function giroCopie() {
    const c = copie(); if (!c || !radice || radice.hidden) return;
    impCopie = await c.impostazioni();
    if (impCopie.attivo && Date.now() - ultimaCopia >= impCopie.ogniMin * 60000) await copia('auto');
  }
  function avviaCopie() { clearInterval(tCopie); tCopie = setInterval(() => giroCopie(), 30000); ultimaCopia = Date.now(); copia('auto'); }   // com'è adesso, prima di metterci mano
  async function apriCopie() {
    const c = copie(); if (!c) { avviso(T('La finestra del tavolo è chiusa: riapri il map maker dal tavolo.')); return; }
    let dati; try { dati = await c.elenca(); } catch (err) { avviso(err.message); return; }
    const vecchio = radice.querySelector('.mmCopie'); if (vecchio) vecchio.remove();
    const TIPI = { auto: 'Automatico', manuale: 'A mano', chiusura: 'Alla chiusura', sicurezza: 'Prima di una modifica grossa' };
    const lingua = window.LIBRE_I18N ? window.LIBRE_I18N.lingua : 'it';
    const chiudiBox = () => box.remove();
    const riga = k => el('div', { class: 'mmCopia' },
      el('div', {}, el('b', { text: new Date(k.quando).toLocaleString(lingua, { dateStyle: 'short', timeStyle: 'short' }) }),
        el('small', { text: [T(TIPI[k.tipo] || k.tipo), k.nome, k.w + ' × ' + k.h, T('{n} oggetti', { n: k.oggetti }), T('{n} muri', { n: k.muri })].join(' · ') })),
      el('button', { type: 'button', onclick: async () => { try { const t = await c.leggi(k.id); if (t) { await copia('sicurezza'); ripristina(t); chiudiBox(); avviso(T('Copia ripristinata')); } } catch (err) { avviso(err.message); } } }, el('span', { text: T('Ripristina') })),
      el('button', { type: 'button', class: 'mmIcona', title: T('Elimina'), 'aria-label': T('Elimina'), onclick: async () => { try { await c.elimina(k.id); apriCopie(); } catch (err) { avviso(err.message); } } }, ico('cestino')));
    const box = el('div', { class: 'mmCopie', role: 'dialog', 'aria-label': T('Copie di sicurezza') },
      el('div', { class: 'mmCopieTesta' }, el('h4', { text: T('Copie di sicurezza') }), el('button', { type: 'button', class: 'mmIcona', title: T('Chiudi'), 'aria-label': T('Chiudi'), onclick: chiudiBox }, ico('chiudi'))),
      el('p', { class: 'mmNota', text: SOLA ? T('Restano in questo browser.') : T('Seguono i tempi dei backup della campagna (Impostazioni › Backup della campagna).') }),
      el('button', { type: 'button', class: 'mmPrimario', onclick: async () => { await copia('manuale'); apriCopie(); } }, el('span', { text: T('Salva una copia adesso') })),
      el('div', { class: 'mmCopieLista' }, dati.copie.length ? dati.copie.map(riga) : el('p', { class: 'mmNota', text: T('Ancora nessuna copia.') })));
    radice.append(box);
  }
  function ripristina(testo) {
    const p = JSON.parse(testo); if (!valido(p)) throw new Error(T('Il progetto non è valido.'));
    punto(); if (P.scena) p.scena = P.scena; if (P.di) p.di = P.di; else delete p.di; P = p; sel = null; salvaAuto(); aggiornaUI(); ridisegna();
  }
  // il tavolo, prima di cambiare una scena che c'è già, mette via com'è la campagna (un backup automatico)
  let salvateScene = new Set();
  async function salvaCampagna(id) {
    if (salvateScene.has(id)) return; salvateScene.add(id);
    try { await fetch('api/backup?tipo=auto&nome=' + encodeURIComponent('Map maker'), { method: 'POST' }); } catch { }
  }
  // un'immagine che sta in un backup della campagna non si butta (ripristinandolo resterebbe senza sfondo); nel dubbio si tiene
  async function nelBackup(nome) {
    try { const r = await fetch('api/backup/usata?nome=' + encodeURIComponent(nome)); return !r.ok || (await r.json()).usata !== false; } catch { return true; }
  }
  function inFinestra() {
    scrivi();
    finestra = window.open('mapmaker.html', 'libre-map-maker', 'popup,width=1280,height=820');
    if (!finestra) { avviso(T('Il browser ha bloccato la nuova finestra: consentila per questo indirizzo e riprova.')); return; }
    chiudi();
  }
  // eventi per i plugin (anche in sandbox): vivono nel tavolo
  function emetti(nome, dati) { try { const L = (FINESTRA ? window.opener : window).LIBRE; if (L && L.plugEmit) L.plugEmit(nome, JSON.parse(JSON.stringify(dati || {}))); } catch { } }
  function avviso(t) { const s = radice.querySelector('.mmAvviso'); s.textContent = t; s.hidden = !t; clearTimeout(avviso.t); avviso.t = setTimeout(() => { s.hidden = true; }, 4000); }
  async function leggiProgetto(file) {
    try {
      const p = JSON.parse(await file.text()); if (!valido(p)) throw 0;
      const asset = p.asset && typeof p.asset === 'object' ? p.asset : {}; delete p.asset; delete p.scena; delete p.di;   // un file aperto fa una scena sua
      for (const [id, a] of Object.entries(asset)) if (/^mio:[\w-]{1,40}$/.test(id) && a && typeof a.src === 'string' && /^data:image\/(png|webp|jpeg);base64,/.test(a.src) && a.src.length < 4e6 && !catalogo.some(k => k.id === id)) await salvaMio({ id, nome: String(a.nome || '').slice(0, 30) || T('Immagine'), w: Math.max(0.2, Math.min(30, +a.w || 1)), src: a.src, ...scelteMie(a) });
      await copia('sicurezza'); punto(); P = p; sel = null; salvaAuto(); riempiOggetti(); aggiornaUI(); ridisegna();
    }
    catch { avviso(T('Questo file non si legge: non è un progetto del map maker.')); }
  }

  // ---- immagini importate («Miei»): nella campagna (senza il programma, in questo browser) e dentro il file del progetto ----
  let togliSfondo = false, dbP = null;
  let dbApri = () => dbP || (dbP = new Promise((ok, no) => { const r = indexedDB.open('libre-map-maker', 1); r.onupgradeneeded = () => r.result.createObjectStore('miei', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  async function dbFai(modo, fn) { const db = await dbApri(); return new Promise((ok, no) => { const t = db.transaction('miei', modo), r = fn(t.objectStore('miei')); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); }
  // quello che si è scelto per un'immagine: altezza (caselle, 0 = non fa ombra) e luci. Arriva anche da file di altri
  let scelteMie = a => {
    const num = (v, min, max) => Math.max(min, Math.min(max, +v || 0)), out = {};
    if (Number.isFinite(a.alt) && a.alt >= 0) out.alt = num(a.alt, 0, 1.2);
    const luci = (Array.isArray(a.luci) ? a.luci : []).slice(0, 8).filter(l => l && typeof l === 'object').map(l => ({ dx: num(l.dx, -1.5, 1.5), dy: num(l.dy, -1.5, 1.5), r: num(l.r, 0.5, 20), col: /^#[0-9a-f]{6}$/i.test(l.col) ? l.col : '#ffb45a' }));
    if (luci.length) out.luci = luci;
    return out;
  };
  let comeAsset = k => ({ id: k.id, nome: k.nome, w: k.w, src: k.file, ...scelteMie(k) });
  let voceMia = a => ({ id: a.id, nome: a.nome, file: a.src, w: a.w, mio: true, ...scelteMie(a) });
  async function caricaMiei() {
    const metti = a => { if (a && a.id && typeof a.src === 'string' && !catalogo.some(k => k.id === a.id)) catalogo.push(voceMia(a)); };
    const suDisco = window.SuDisco ? await window.SuDisco.miei.lista() : [];
    suDisco.forEach(metti);
    try {
      for (const a of (await dbFai('readonly', s => s.getAll())) || []) {
        metti(a);
        if (window.SuDisco && a && a.id && !suDisco.some(x => x.id === a.id)) window.SuDisco.miei.salva(a, true);
      }
    } catch { /* senza IndexedDB (navigazione privata): le immagini restano finché la pagina è aperta */ }
    if (radice) { riempiOggetti(); aggiornaUI(); } ridisegna();
  }
  async function salvaMio(a) {
    const k = catalogo.find(c => c.id === a.id);      // resta lo stesso oggetto: il riquadro di altezza e luci lo tiene in mano
    if (k) Object.assign(k, { nome: a.nome, w: a.w, file: a.src }); else catalogo.push(voceMia(a));   // altezza e luci sono già sull'oggetto
    let nelBrowser = true; try { await dbFai('readwrite', s => s.put(a)); } catch { nelBrowser = false; }
    if (window.SuDisco) { if (!await window.SuDisco.miei.salva(a)) avviso(T('Non riesco a salvare l\'immagine su disco.')); }
    else if (!nelBrowser) avviso(T('Non riesco a salvare l\'immagine in questo browser: resta finché la pagina è aperta.'));
  }
  let apriImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('img')); i.src = src; });
  // lo sfondo di un solo colore (quello dei quattro angoli) diventa trasparente, partendo dai bordi
  function viaSfondo(c) {
    const k = c.getContext('2d'), W = c.width, H = c.height, d = k.getImageData(0, 0, W, H), p = d.data;
    const ang = [0, W - 1, (H - 1) * W, H * W - 1].map(i => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]]);
    const dist = (i, q) => Math.max(Math.abs(p[i * 4] - q[0]), Math.abs(p[i * 4 + 1] - q[1]), Math.abs(p[i * 4 + 2] - q[2]));
    const base = ang[0]; if (ang.some(q => Math.max(Math.abs(q[0] - base[0]), Math.abs(q[1] - base[1]), Math.abs(q[2] - base[2])) > 40)) return false;
    const vis = new Uint8Array(W * H), coda = [];
    for (let x = 0; x < W; x++) coda.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) coda.push(y * W, y * W + W - 1);
    while (coda.length) {
      const i = coda.pop(); if (vis[i]) continue; vis[i] = 1;
      const dd = dist(i, base); if (dd > 48) continue;
      p[i * 4 + 3] = dd < 28 ? 0 : Math.min(p[i * 4 + 3], Math.round((dd - 28) / 20 * 255));       // bordo sfumato
      const x = i % W, y = (i / W) | 0;
      if (x > 0) coda.push(i - 1); if (x < W - 1) coda.push(i + 1); if (y > 0) coda.push(i - W); if (y < H - 1) coda.push(i + W);
    }
    k.putImageData(d, 0, 0); return true;
  }
  async function importaImmagini(files) {
    const lista = [...files].filter(f => /^image\/(png|webp|jpeg)$/.test(f.type) || /\.(png|webp|jpe?g)$/i.test(f.name));
    if (!lista.length) { avviso(T('Servono immagini PNG, WebP o JPG.')); return; }
    let n = 0, ultimo = null, sfondo = 0;
    for (const f of lista) {
      const url = URL.createObjectURL(f);
      try {
        const im = await apriImg(url), k = Math.min(1, 512 / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        if (togliSfondo && !viaSfondo(c)) sfondo++;
        let src = c.toDataURL('image/webp', 0.9); if (!src.startsWith('data:image/webp')) src = c.toDataURL('image/png');
        const id = 'mio:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        await salvaMio({ id, nome: f.name.replace(/\.[^.]+$/, '').slice(0, 30) || T('Immagine'), w: 1, src });
        n++; ultimo = id;
      } catch { /* immagine non leggibile: si salta */ } finally { URL.revokeObjectURL(url); }
    }
    if (ultimo) { oggId = ultimo; strum = 'oggetto'; sel = null; }
    riempiOggetti(); aggiornaUI(); ridisegna();
    avviso(n ? T('Immagini importate: {n}. Le trovi tra gli oggetti, in «Miei».', { n }) + (sfondo ? ' ' + T('In {n} lo sfondo non era di un solo colore ed è rimasto.', { n: sfondo }) : '') : T('Non sono riuscito a leggere queste immagini.'));
  }
  // ---- altezza e luci di un'immagine importata: ogni modifica si vede subito sulla mappa ----
  const ALT_SOLITA = 0.17;
  let mieVer = 0, tMia = 0, mioFoglio = null, puntoSel = 0;
  let nomeAltezza = v => T(v <= 0 ? 'Nessuna ombra' : v < 0.13 ? 'Basso' : v < 0.25 ? 'Medio' : v < 0.45 ? 'Alto' : 'Molto alto');
  let quantaLuce = r => T('{n} caselle', { n: +r.toFixed(1) });
  function mioCambiato(k, subito) {
    mieVer++; ridisegna();
    clearTimeout(tMia); tMia = setTimeout(() => { salvaMio(comeAsset(k)); salvaAuto(); }, subito ? 0 : 300);
  }
  // l'immagine grande con i punti luce: un clic ne aggiunge uno, si trascinano per spostarli
  function disegnaPunti(cv_, k) {
    const im = immagine(k.file), g = cv_.getContext('2d'), W = cv_.width, H = cv_.height;
    g.clearRect(0, 0, W, H);
    if (!im.complete || !im.naturalWidth) { im.addEventListener('load', () => disegnaPunti(cv_, k), { once: true }); return; }
    const scala = Math.min(W * 0.72 / im.naturalWidth, H * 0.72 / im.naturalHeight), w = im.naturalWidth * scala, h = im.naturalHeight * scala;
    cv_.larga = w;
    g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
    (k.luci || []).forEach((l, i) => {
      const x = W / 2 + l.dx * w, y = H / 2 + l.dy * w, al = g.createRadialGradient(x, y, 0, x, y, 34);
      al.addColorStop(0, l.col + 'cc'); al.addColorStop(1, l.col + '00'); g.fillStyle = al; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill();
      g.beginPath(); g.arc(x, y, i === puntoSel ? 11 : 9, 0, 7); g.fillStyle = l.col; g.fill(); g.lineWidth = i === puntoSel ? 4 : 2; g.strokeStyle = i === puntoSel ? '#8f74ff' : '#000'; g.stroke();
      g.fillStyle = '#000'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x, y + 0.5);
    });
  }
  function rifaiMio(k) {
    const luci = k.luci || [], l = luci[puntoSel = Math.max(0, Math.min(puntoSel, luci.length - 1))];
    const alt = k.alt >= 0 ? k.alt : ALT_SOLITA, scritta = el('b', { text: nomeAltezza(alt) });
    const tela_ = el('canvas', { class: 'mmPunti', width: '320', height: '320', role: 'img', 'aria-label': T('Punti luce sull\'immagine') });
    const dove = e => { const r = tela_.getBoundingClientRect(), x = (e.clientX - r.left) * 320 / r.width, y = (e.clientY - r.top) * 320 / r.height, w = tela_.larga || 230;
      return { x, y, w, dx: +Math.max(-0.75, Math.min(0.75, (x - 160) / w)).toFixed(3), dy: +Math.max(-0.75, Math.min(0.75, (y - 160) / w)).toFixed(3) }; };
    let presa = null;
    tela_.addEventListener('pointerdown', e => {
      e.preventDefault(); const p = dove(e), lista = k.luci || [];
      let i = lista.findIndex(q => Math.hypot(160 + q.dx * p.w - p.x, 160 + q.dy * p.w - p.y) < 18);
      if (i < 0) { if (lista.length >= 8) return; k.luci = [...lista, { dx: p.dx, dy: p.dy, r: lista.length ? lista[puntoSel].r : 4, col: lista.length ? lista[puntoSel].col : luceCol }]; i = k.luci.length - 1; }
      puntoSel = i; presa = e.pointerId; try { tela_.setPointerCapture(e.pointerId); } catch { } disegnaPunti(tela_, k); mioCambiato(k);
    });
    tela_.addEventListener('pointermove', e => { if (presa !== e.pointerId) return; const p = dove(e); Object.assign(k.luci[puntoSel], { dx: p.dx, dy: p.dy }); disegnaPunti(tela_, k); mioCambiato(k); });
    tela_.addEventListener('pointerup', () => { if (presa === null) return; presa = null; rifaiMio(k); });
    tela_.addEventListener('pointercancel', () => { presa = null; });
    const raggio_ = l && el('b', { text: quantaLuce(l.r) });
    mioFoglio.replaceChildren(
      el('label', { class: 'mmMioAlt' }, el('span', {}, T('Altezza') + ': ', scritta),
        el('input', { type: 'range', min: '0', max: '1.2', step: '0.01', value: String(alt), 'aria-label': T('Altezza'), oninput: e => { k.alt = +e.target.value; scritta.textContent = nomeAltezza(k.alt); mioCambiato(k); } })),
      el('h4', { text: T('Fa luce') }),
      el('p', { class: 'mmNota', text: luci.length ? T('Trascina i punti. Un clic altrove ne aggiunge un altro.') : T('Clicca sull\'immagine dove sta la fiamma.') }),
      tela_,
      ...(l ? [
        el('label', { class: 'mmMioAlt' }, el('span', {}, T('Luce {n}: arriva fino a', { n: puntoSel + 1 }) + ' ', raggio_),
          el('input', { type: 'range', min: '0.5', max: '12', step: '0.5', value: String(l.r), 'aria-label': T('Raggio della luce'), oninput: e => { l.r = +e.target.value; raggio_.textContent = quantaLuce(l.r); mioCambiato(k); } })),
        el('div', { class: 'mmRiga2' },
          el('label', { class: 'mmPic' }, el('input', { type: 'color', value: l.col, oninput: e => { l.col = e.target.value; disegnaPunti(tela_, k); mioCambiato(k); } }), T('Colore')),
          bottone('Togli questa luce', 'Toglie il punto scelto', () => { k.luci = luci.filter((_, i) => i !== puntoSel); if (!k.luci.length) delete k.luci; mioCambiato(k, true); rifaiMio(k); }, 'mmDan'))
      ] : []));
    disegnaPunti(tela_, k);
  }
  // il riquadro sta sotto «Oggetto scelto», o tra gli oggetti se se ne sta per posare uno importato
  function riempiMio() {
    const o = sel && sel.k === 'ogg' ? P.ogg[sel.i] : null, id = o ? o.t : strum === 'oggetto' ? oggId : null;
    const k = catalogo.find(c => c.mio && c.id === id);
    if (!k) { if (mioFoglio) { mioFoglio.remove(); mioFoglio = null; } return; }
    if (!mioFoglio || mioFoglio.id_ !== k.id) { if (mioFoglio) mioFoglio.remove(); mioFoglio = el('div', { class: 'mmMioOpz' }); mioFoglio.id_ = k.id; puntoSel = 0; rifaiMio(k); }
    const posto = radice.querySelector(o ? '.mmScelto' : '.mmMiei');
    if (mioFoglio.parentNode !== posto) { if (o) posto.querySelector('h4').after(mioFoglio); else posto.append(mioFoglio); }
  }
  // quanta luce fanno i punti dell'immagine che si sta regolando: un cerchio per ciascuno, sulla mappa
  function anelliLuce() {
    if (!mioFoglio) return;
    const { x: ox, y: oy, z } = vista;
    ctx.save(); ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of fuochi(P)) {
      if (!f.di || f.di.t !== mioFoglio.id_) continue;
      const x = ox + f.x * z, y = oy + f.y * z;
      ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.strokeStyle = f.col; ctx.beginPath(); ctx.arc(x, y, f.r * z, 0, 7); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke();
      const t = quantaLuce(f.r), w = ctx.measureText(t).width + 12; ctx.fillStyle = 'rgba(20,22,30,.85)'; ctx.fillRect(x - w / 2, y - f.r * z - 10, w, 20); ctx.fillStyle = '#fff'; ctx.fillText(t, x, y - f.r * z);
    }
    ctx.restore();
  }
  function larghezzaMia(v) {
    const k = catalogo.find(c => c.mio && c.id === oggId); if (!k || !(v > 0)) return;
    k.w = Math.max(0.2, Math.min(30, Math.round(v * 10) / 10)); mieVer++; salvaMio(comeAsset(k)); salvaAuto(); ridisegna();
  }
  async function eliminaMio() {
    const k = catalogo.find(c => c.mio && c.id === oggId); if (!k) return;
    if (!confirm(T('Eliminare «{nome}» dai tuoi oggetti? Sparisce anche dalle mappe che lo usano, tranne quelle salvate come progetto.', { nome: k.nome }))) return;
    catalogo.splice(catalogo.indexOf(k), 1); try { await dbFai('readwrite', s => s.delete(k.id)); } catch { }
    if (window.SuDisco) window.SuDisco.miei.togli(k.id);
    oggId = dipinto('albero'); riempiOggetti(); aggiornaUI(); ridisegna();
  }

  // ---- interfaccia ----
  function el(tag, att, ...fig) { const e = document.createElement(tag); for (const [k, v] of Object.entries(att || {})) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } e.append(...fig.flat().filter(Boolean)); return e; }
  // icone a linea dell'editor (griglia 24, tratto 1,8, colore del testo)
  const ICO = {
    passaggio: '<path d="M3 20h5v-5h5v-5h5V5h3"/>',
    piani: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    tutta: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path d="M9 9l-5-5M15 9l5-5M9 15l-5 5M15 15l5 5"/>',
    occhio: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    occhioNo: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.6C3.7 8.4 2 12 2 12s3.5 6 10 6a9.6 9.6 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    pennello: '<path d="M20 4c-5 2-8 5-9 8l3 3c3-1 6-4 6-11z"/><path d="M10 13c-2.5 0-4 1.5-4 4 0 1.5-.8 2.6-2 3 4 1.2 9 0 9-4"/>',
    rettangolo: '<rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="M8 15l4-4M12 15l4-4"/>',
    tracciato: '<path d="M4 20c0-6 9-4 9-9S8 6 9 3"/><path d="M11 21c0-5 9-4 9-10s-5-4-4-8"/>',
    dungeon: '<path d="M3 3h11v7h7v11H10v-7H3z"/><circle cx="7" cy="7" r="1"/>',
    ombra: '<circle cx="9" cy="9" r="5"/><path d="M13 19a7 7 0 0 0 6-10c3 5 1 12-6 12-3 0-5-1-6-3 2 1 4 1 6 1z"/>',
    dislivello: '<path d="M3 8c3-3 6 3 9 0s6 2 9 0"/><path d="M5 10v6M9 10v8M14 9v9M19 10v6"/>',
    sagoma: '<path d="M5 7c4-5 9 0 13 1s2 9-3 10-12 1-11-4 -1-4 1-7z" stroke-dasharray="4 2.5"/>',
    gomma: '<path d="M8 20h12"/><path d="M5.5 14.5l8-8a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H8z"/><path d="M9 10l5 5"/>',
    casa: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    ambiente: '<path d="M8 3l5 8h-3l4 6H2l4-6H3zM8 17v4M17 8a4 4 0 110 8 4 4 0 010-8zM17 16v5"/>',
    stanza: '<path d="M4 20V4h16v16"/><path d="M4 20h4m8 0h4"/>',
    muro: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M3 12h18M9 6v6M15 12v6"/>',
    porta: '<path d="M6 21V4h12v17"/><path d="M4 21h16"/><circle cx="14.5" cy="13" r="1"/>',
    luce: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    oggetto: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    seleziona: '<path d="M5 3l14 7-6 2-2 6z"/>',
    annulla: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    ripeti: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    magia: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16v4M17 18h4"/>',
    cartella: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    giu: '<path d="M6 9l6 6 6-6"/>',
    chiudi: '<path d="M6 6l12 12M18 6L6 18"/>',
    finestra: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    ruota: '<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5"/>', meno: '<path d="M5 12h14"/>', piu: '<path d="M5 12h14M12 5v14"/>', su: '<path d="M12 19V6M6 11l6-6 6 6"/>', giuFreccia: '<path d="M12 5v13M6 13l6 6 6-6"/>',
    sinistraFreccia: '<path d="M15 5l-7 7 7 7"/>', destraFreccia: '<path d="M9 5l7 7-7 7"/>',
    cestino: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>',
    aiuto: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>',
    mappa: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
    area: '<rect x="4" y="5" width="16" height="14" rx="1.5" stroke-dasharray="3 3"/><path d="M9 12h6M12 9v6"/>',
    misura: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    aiuto: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>'
  };
  let ico = n => { const s = el('span', { class: 'mmIco', 'aria-hidden': 'true' }); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICO[n] || '') + '</svg>'; return s; };
  let bottone = (testo, titolo, fn, cls) => el('button', { type: 'button', class: cls || '', title: T(titolo), onclick: fn, text: T(testo) });
  function conIcona(icona, nome, tasto, fn, cls) { return el('button', { type: 'button', class: cls || '', title: T(nome) + tasto, onclick: fn }, ico(icona), el('span', { text: T(nome) })); }
  function chiudiMenuFile(fuoco) {
    const m = radice && radice.querySelector('.mmMenu'); if (!m) return; m.hidden = true;
    const b = radice.querySelector('.mmBtFile'); if (b) { b.setAttribute('aria-expanded', 'false'); if (fuoco) b.focus(); }
  }
  function riempiLivelli() {
    const box = radice.querySelector('.mmLivelli'), o = sel && sel.k === 'ogg' ? P.ogg[sel.i] : null;
    const scelto = radice.querySelector('.mmScelto');
    const porta = sel && sel.k === 'porte' ? P.porte[sel.i] : null;
    scelto.hidden = !o && !porta;
    if (porta) scelto.replaceChildren(el('h4', { text: T('Porta scelta') }),
      el('label', { class: 'mmPic' }, Object.assign(el('input', { type: 'checkbox', onchange: e => { punto(); if (e.target.checked) porta.segreta = true; else delete porta.segreta; salvaAuto(); ridisegna(); } }), { checked: !!porta.segreta }), T('Porta segreta')),
      el('div', { class: 'mmRiga2' }, el('button', { type: 'button', title: T('Duplica') + ' (Ctrl+D; Alt + trascina)', onclick: () => duplica(), text: T('Duplica') }), conIcona('cestino', 'Elimina', ' (Canc)', () => elimina(), 'mmDan')));
    if (o) scelto.replaceChildren(el('h4', { text: T('Oggetto scelto') }),
      el('div', { class: 'mmRiga2' },
        conIcona('ruota', 'Ruota', ' (R)', () => cambiaOgg(q => { q.r = ((q.r || 0) + 45) % 360; })),
        conIcona('cestino', 'Elimina', ' (Canc)', () => { punto(); P.ogg.splice(sel.i, 1); sel = null; salvaAuto(); aggiornaUI(); ridisegna(); }, 'mmDan'),
        conIcona('meno', 'Più piccolo', ' (−)', () => cambiaOgg(q => { q.s = Math.max(0.2, (q.s || 1) / 1.15); })),
        conIcona('piu', 'Più grande', ' (+)', () => cambiaOgg(q => { q.s = Math.min(6, (q.s || 1) * 1.15); }))),
      catalogo.some(k => k.id === o.t) ? el('label', { class: 'mmPic' }, el('input', { type: 'checkbox', ...(o.segreto ? { checked: '' } : {}), onchange: e => cambiaOgg(q => { if (e.target.checked) q.segreto = true; else delete q.segreto; }) }), T('Solo per chi conduce')) : '',
      ...sceltaVeste(o),
      spuntaAggancio(),
      el('button', { type: 'button', class: 'mmDuplica', title: T('Duplica') + ' (Ctrl+D; Alt + trascina)', onclick: () => duplica(), text: T('Duplica') }),
      el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Livello') }, LIVELLI.map((n, i) => el('button', { type: 'button', class: liv(o) === i ? 'attivo' : '', 'aria-pressed': String(liv(o) === i), title: T('Livello') + ': ' + T(n) + ' (PagSu/PagGiù)', onclick: () => metLivello(i), text: T(n) }))),
      el('div', { class: 'mmRiga2' }, el('button', { type: 'button', title: T('Porta in primo piano') + ' (])', onclick: () => sposta(true) }, ico('su'), el('span', { text: T('In primo piano') })), el('button', { type: 'button', title: T('Porta in fondo') + ' ([)', onclick: () => sposta(false) }, ico('giuFreccia'), el('span', { text: T('In fondo') }))),
      el('label', { class: 'mmPic', title: T('Ombra morbida verso il basso a destra: più è alto il livello, più è lunga') + ' (O)' }, Object.assign(el('input', { type: 'checkbox', onchange: () => cambiaOgg(q => { if (q.ombra) delete q.ombra; else q.ombra = true; }) }), { checked: !!o.ombra }), T('Ombra portata')));
    box.hidden = !(strum === 'seleziona' || strum === 'oggetto' || o); if (box.hidden) return;
    const conta = LIVELLI.map((n, i) => P.ogg.filter(q => liv(q) === i).length), nas = P.nascosti || [];
    box.replaceChildren(el('h4', { text: T('Livelli') }),
      ...LIVELLI.map((n, i) => i).reverse().map(i => el('div', { class: 'mmLiv' + (nas.includes(i) ? ' spento' : '') + (o && liv(o) === i ? ' qui' : '') },
        el('button', { type: 'button', class: 'mmOcchio', title: nas.includes(i) ? T('Mostra il livello') : T('Nascondi il livello'), 'aria-label': (nas.includes(i) ? T('Mostra il livello') : T('Nascondi il livello')) + ' ' + T(LIVELLI[i]), 'aria-pressed': String(!nas.includes(i)), onclick: () => mostraLivello(i) }, ico(nas.includes(i) ? 'occhioNo' : 'occhio')),
        el('span', { text: T(LIVELLI[i]) }), el('small', { text: String(conta[i]) }))),
      el('p', { class: 'mmNota', text: T('Suolo e Basso stanno sotto i muri, Medio e Alto sopra (ponti, tetti). I livelli nascosti non finiscono nell\'immagine esportata.') }));
  }
  function scogliera() { return sel && sel.k === 'scogliere' ? (P.scogliere || [])[sel.i] : null; }
  function muroScelto() { return sel && sel.k === 'muri' ? P.muri[sel.i] : null; }
  function tracciato() { return sel && sel.k === 'tracciati' ? (P.tracciati || [])[sel.i] : null; }
  // cambia la linea scelta (se c'è) e le prossime; con un cursore il passo di annulla è uno solo per trascinamento
  function cambiaLinea(q, modello, k, v, passo = true) { if (q) { if (passo) punto(); q[k] = v; salvaAuto(); } if (k !== 'inv') modello[k] = v; aggiornaUI(); ridisegna(); }
  function cambiaDislivello(k, v, passo) { if (strum === 'dislivello' && (k === 'stile' || k === 'roccia')) sel = null; cambiaLinea(scogliera(), disl, k, v, passo); }
  function cambiaTracciato(k, v, passo) { if (strum === 'tracciato' && k === 'tipo') sel = null; cambiaLinea(tracciato(), via, k, v, passo); }
  function eliminaLinea() { if (!sel || !LINEE.includes(sel.k)) return; punto(); P[sel.k].splice(sel.i, 1); sel = null; salvaAuto(); aggiornaUI(); ridisegna(); }
  function zonaScelta() { return sel && sel.k === 'zone' ? (P.zone || [])[sel.i] : null; }
  function cambiaSole(k, v, passo) { if (passo) punto(); P.sole = { ang: 50, lung: 1, morb: 0.6, ...P.sole, [k]: v }; salvaAuto(); ridisegna(); }
  function cambiaAtmosfera(k, v, passo) { if (passo) punto(); P.atm = { tinta: '#ffb066', forza: 0, sat: 1, vign: 0, notte: 0, ...P.atm, [k]: v }; salvaAuto(); ridisegna(); }
  const ATMOSFERE = [['Giorno', { tinta: '#ffb066', forza: 0, sat: 1, vign: 0 }], ['Tramonto', { tinta: '#ff8a3c', forza: 0.34, sat: 1.05, vign: 0.4 }], ['Notte', { tinta: '#3f5fc0', forza: 0.3, sat: 0.7, vign: 0.35, notte: 0.85 }], ['Calda', { tinta: '#ff9a3c', forza: 0.35, sat: 1.15, vign: 0.35 }], ['Fredda', { tinta: '#4f86ff', forza: 0.35, sat: 0.9, vign: 0.3 }], ['Cupa', { tinta: '#3a3f6a', forza: 0.45, sat: 0.65, vign: 0.6 }]];
  let passoCursore = e => { if (!e.target.dataset.inCorso) punto(); e.target.dataset.inCorso = '1'; };
  // un cursore: «passo» è vero solo al primo scatto di un trascinamento (un solo passo di annulla)
  function cursore(testo, id, min, max, step, muta) {
    return el('label', {}, T(testo), el('input', { id, type: 'range', min, max, step, oninput: e => { muta(+e.target.value, !e.target.dataset.inCorso); e.target.dataset.inCorso = '1'; }, onchange: e => { delete e.target.dataset.inCorso; } }));
  }
  function vestiMuro(m) { delete m.mat; delete m.sp; Object.assign(m, muroNuovo()); }
  // materiale o spessore: valgono per il muro scelto e per i prossimi
  function cambiaMuro(k, v, passo = true) {
    const m = muroScelto(), suo = m && { mat: m.mat || 'linea', sp: m.sp || muro.sp, [k]: v };
    muro[k] = v; try { localStorage.setItem(CHIAVE_MURI, JSON.stringify(muro)); } catch { }
    if (m) { if (passo) punto(); delete m.mat; delete m.sp; if (suo.mat !== 'linea' && TINTE_MURO[suo.mat]) Object.assign(m, suo); salvaAuto(); }
    aggiornaUI(); ridisegna();
  }
  function tuttiIMuri() { if (!P.muri.length) return; const m = muroScelto(); if (m) Object.assign(muro, { mat: m.mat || 'linea', sp: m.sp || muro.sp }); punto(); P.muri.forEach(vestiMuro); salvaAuto(); aggiornaUI(); ridisegna(); }
  function riempiMuriDislivelli() {
    const q = id => radice.querySelector(id), s = scogliera(), m = muroScelto();
    const t = tracciato(), dt = t || via, a = P.atm || ATMOSFERE[0][1];
    q('.mmVie').hidden = !(strum === 'tracciato' || t);
    radice.querySelectorAll('[data-via]').forEach(b => b.classList.toggle('attivo', b.dataset.via === dt.tipo));
    q('#mmViaLargo').value = dt.largo; q('.mmFinitura').hidden = dt.tipo !== 'strada'; q('.mmCespugli').hidden = dt.tipo !== 'fiume'; q('#mmCespugli').checked = dt.cespugli !== false; radice.querySelectorAll('[data-finitura]').forEach(b => b.classList.toggle('attivo', b.dataset.finitura === (dt.finitura || 'dipinta'))); q('.mmVie .mmDislScelto').hidden = !t;
    const zo = zonaScelta(), so = P.sole || { ang: 50, lung: 1, morb: 0.6 };
    q('.mmZone').hidden = !(strum === 'ombra' || zo); q('#mmZonaForza').value = (zo || zona).forza; q('.mmZone .mmDislScelto').hidden = !zo;
    q('#mmSoleAng').value = so.ang; q('#mmSoleLung').value = so.lung; q('#mmSoleMorb').value = so.morb; q('#mmTetto').checked = P.tetto !== false; q('#mmNotte').value = a.notte || 0;
    q('.mmDun').hidden = !(strum === 'dungeon' || (sel && sel.k === 'pavimenti'));
    radice.querySelectorAll('[data-forma]').forEach(b => b.classList.toggle('attivo', b.dataset.forma === dun.forma));
    radice.querySelectorAll('[data-lati]').forEach(b => b.classList.toggle('attivo', +b.dataset.lati === dun.lati));
    q('.mmLati').hidden = dun.forma !== 'poligono'; q('.mmCun').hidden = dun.forma !== 'cunicolo' && dun.forma !== 'mano'; q('.mmMano').hidden = dun.forma !== 'mano'; for (const [sel2, f] of [['.mmTemi', 'arreda'], ['.mmTrappole', 'trappola'], ['.mmSegreta', 'segreta']]) radice.querySelectorAll(sel2).forEach(n => { n.hidden = dun.forma !== f; });
    radice.querySelectorAll('[data-tema]').forEach(b => b.classList.toggle('attivo', b.dataset.tema === dun.tema)); radice.querySelectorAll('[data-trappola]').forEach(b => b.classList.toggle('attivo', b.dataset.trappola === dun.trappola)); q('#mmDunLargo').value = dun.largo; q('#mmDunStile').checked = !!P.dungeon; q('.mmDun .mmDislScelto').hidden = !(sel && sel.k === 'pavimenti');
    q('#mmOmbre').value = P.ombre || 0; q('#mmTinta').value = a.tinta; q('#mmForza').value = a.forza; q('#mmSat').value = a.sat; q('#mmVign').value = a.vign;
    q('.mmDisl').hidden = !(strum === 'dislivello' || s); q('.mmMuri').hidden = !(strum === 'muro' || strum === 'stanza' || m);
    const d = s || disl, v = m ? { mat: m.mat || 'linea', sp: m.sp || muro.sp } : muro;
    radice.querySelectorAll('[data-disl]').forEach(b => b.classList.toggle('attivo', b.dataset.disl === d.stile));
    radice.querySelectorAll('[data-roccia]').forEach(b => b.classList.toggle('attivo', b.dataset.roccia === d.roccia));
    q('#mmDislLargo').value = d.largo; q('#mmErba').checked = d.erba; q('.mmMassiOpz').hidden = d.stile === 'pendio'; q('#mmErba').parentElement.hidden = d.stile === 'pendio'; q('#mmDislPend').value = d.pend ?? 0.7;
    radice.querySelectorAll('.mmDisl .mmDislScelto button').forEach(b => b.disabled = !s);
    radice.querySelectorAll('[data-mat]').forEach(b => b.classList.toggle('attivo', b.dataset.mat === v.mat));
    q('#mmSp').value = v.sp; q('#mmSp').disabled = v.mat === 'linea'; q('.mmSoloLinea').hidden = v.mat !== 'linea';
    q('.mmMuri .mmDislScelto').hidden = !m;
    // con «Stanza» materiale e spessore stanno in cima, prima del lungo elenco dei terreni
    const muri = q('.mmMuri'), prima = strum === 'stanza' ? q('.mmTerr') : q('.mmVie').nextElementSibling;
    if (prima !== muri && muri.nextElementSibling !== prima) prima.before(muri);
  }
  function aggiornaUI() {
    if (!radice) return;
    radice.querySelectorAll('[data-libera]').forEach(b => b.classList.toggle('attivo', b.dataset.libera === String(!!P.libera)));
    radice.querySelector('.mmInterr').hidden = !!P.libera; radice.querySelector('#mmMorbido').parentElement.hidden = !!P.libera;
    radice.querySelectorAll('[data-livora]').forEach(b => b.classList.toggle('attivo', +b.dataset.livora === livOra));
    radice.querySelectorAll('[data-strum]').forEach(b => b.classList.toggle('attivo', b.dataset.strum === strum));
    if (cv) cv.style.cursor = strum === 'mappa' ? 'grab' : '';
    if (strum !== 'area' && strum !== 'seleziona' && !SU_AREA.includes(strum)) chiudiMenuArea();
    radice.querySelectorAll('[data-terr]').forEach(b => b.classList.toggle('attivo', b.dataset.terr === String(terr)));
    radice.querySelectorAll('[data-filtro]').forEach(b => b.classList.toggle('attivo', b.dataset.filtro === filtroTerr));
    radice.querySelectorAll('[data-ogg]').forEach(b => b.classList.toggle('attivo', b.dataset.ogg === oggId));
    const q = id => radice.querySelector(id);
    riempiScene(); riempiPiani();
    if (strum !== 'passaggio') capo = null;
    riempiPassaggi();
    q('#mmNome').value = P.nome; q('#mmW').value = P.w; q('#mmH').value = P.h; q('#mmGriglia').checked = P.griglia; q('.mmForma').value = P.esa ? String(P.esa.rot) : ''; q('.mmForma').hidden = !!P.libera; q('#mmMorbido').checked = P.morbido !== false;
    q('.mmTerr').hidden = !['pennello', 'rettangolo', 'sagoma', 'stanza'].includes(strum); q('.mmPenn').hidden = strum !== 'pennello' && strum !== 'gomma';
    q('.mmOgg').hidden = strum !== 'oggetto'; q('.mmComp').hidden = strum !== 'oggetto';
    q('.mmCasa').hidden = strum !== 'casa'; q('.mmAmb').hidden = strum !== 'ambiente';
    if (strum !== 'casa') bozza = null;
    q('.mmBozza').hidden = !bozza; q('#mmCasaMuri').checked = casaOpz.muri;
    radice.querySelectorAll('[data-tetto]').forEach(b => b.classList.toggle('attivo', b.dataset.tetto === casaOpz.tetto));
    radice.querySelectorAll('[data-camini]').forEach(b => b.classList.toggle('attivo', +b.dataset.camini === casaOpz.camini));
    radice.querySelectorAll('[data-amb]').forEach(b => b.classList.toggle('attivo', b.dataset.amb === amb.id));
    radice.querySelectorAll('[data-ambr]').forEach(b => b.classList.toggle('attivo', +b.dataset.ambr === amb.raggio));
    riempiLivelli(); riempiMuriDislivelli(); riempiMio();
    radice.querySelectorAll('.mmAggancio').forEach(l => { l.hidden = !!P.libera; l.firstChild.checked = aggancio; });
    q('#mmFila').checked = fila.on; q('#mmFilaPasso').value = fila.passo; q('.mmFilaOpz').hidden = !fila.on;
    radice.querySelectorAll('[data-verso]').forEach(b => b.classList.toggle('attivo', b.dataset.verso === fila.verso));
    const mio = catalogo.find(k => k.mio && k.id === oggId); q('.mmMioSel').hidden = !mio; if (mio) q('#mmMioW').value = mio.w; q('.mmLuce').hidden = !(strum === 'luce' || (sel && sel.k === 'luce'));
    const l = sel && sel.k === 'luce' ? P.luci[sel.i] : null; if (l) { q('#mmRaggio').value = l.r; q('#mmLuceCol').value = l.col; } else { q('#mmRaggio').value = raggio; q('#mmLuceCol').value = luceCol; }
    q('#mmFx').checked = !!P.fx.on; q('#mmBuio').value = Math.round(P.fx.buio * 100); q('#mmBuio').disabled = !P.fx.on; q('#mmDin').checked = !!P.fx.dinamiche; q('#mmDin').disabled = !P.fx.on;
    q('.mmAiuto').textContent = capo ? T(matchMedia('(pointer: coarse)').matches ? 'Ora il secondo capo: qui o su un altro piano' : 'Ora il secondo capo: qui o su un altro piano. Esc annulla') : gruppo().length ? T('{n} elementi scelti: trascinali o usa le frecce; Canc li toglie.', { n: piu.length }) : areaSel && SU_AREA.includes(strum) ? T('Area selezionata: scegli un terreno o clicca dentro l\'area per applicarlo a tutte le caselle. Esc la toglie.') : T((matchMedia('(pointer: coarse)').matches && AIUTO_TOCCO[strum]) || (STRUMENTI.find(s => s[0] === strum) || [])[2] || '');
    q('#mmUndo').disabled = !annulla.length; q('#mmRedo').disabled = !rifai.length;
    const atm = { tinta: '#ffb066', forza: 0, sat: 1, vign: 0, notte: 0, ...P.atm };
    radice.querySelectorAll('[data-atm]').forEach(b => { const a = { notte: 0, ...ATMOSFERE.find(x => x[0] === b.dataset.atm)[1] }; const si = Object.keys(a).every(k => a[k] === atm[k]); b.classList.toggle('attivo', si); b.setAttribute('aria-pressed', String(si)); });
    if (strum !== ultimoStrum) { ultimoStrum = strum; q('.mmPannello').scrollTop = 0; }      // 15. altro strumento: il menu torna in cima
    radice.querySelectorAll('.mmPannello input[type=range]').forEach(i => i.closest('.mmMioOpz') || mostraValore(i));
    aggiornaGruppi(); primaSezione();
    if (api.tel) api.tel.aggiorna();
  }
  let ultimoStrum = '';
  const PERCENTI = ['mmOmbre', 'mmZonaForza', 'mmForza', 'mmSat', 'mmVign', 'mmNotte', 'mmDislPend', 'mmSoleMorb'];
  function mostraValore(i) {
    let o = i.previousElementSibling; if (!o || !o.classList.contains('mmVal')) { o = el('small', { class: 'mmVal' }); i.before(o); }
    o.textContent = PERCENTI.includes(i.id) ? Math.round(i.value * 100) + '%' : i.id === 'mmBuio' ? i.value + '%' : i.id === 'mmSoleAng' ? i.value + '°' : i.id === 'mmSp' ? T('{n} caselle', { n: (+i.value).toLocaleString(window.LIBRE_LANG || document.documentElement.lang || 'it') }) : String(+i.value);
  }
  function costruisci() {
    radice = el('div', { id: 'mmRoot', hidden: '', 'data-noi18n': '' });      // i testi passano già da tr(): tradotti di nuovo diventerebbero sbagliati
    const voceMenu = (testo, aiuto, fn) => el('button', { type: 'button', role: 'menuitem', class: 'mmVoce', title: T(aiuto), onclick: () => { chiudiMenuFile(); fn(); } }, el('b', { text: T(testo) }), el('small', { text: T(aiuto) }));
    const menuFile = el('div', { class: 'mmMenu', role: 'menu', hidden: '' },
      el('label', { class: 'mmVoce', role: 'menuitem', tabindex: '0', title: T('Apri un progetto salvato (.libre-mappa)'), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.querySelector('input').click(); } } }, el('b', { text: T('Apri progetto') }), el('small', { text: T('Apri un progetto salvato (.libre-mappa)') }),
        el('input', { type: 'file', accept: '.libre-mappa,application/json', hidden: '', onchange: e => { chiudiMenuFile(); if (e.target.files[0]) leggiProgetto(e.target.files[0]); e.target.value = ''; } })),
      voceMenu('Nuova mappa', 'Svuota e ricomincia; con Annulla torni indietro', () => nuovaMappa()),
      voceMenu('Salva progetto', 'Scarica il progetto per modificarlo dopo', () => esporta('progetto')),
      voceMenu('Copie di sicurezza', 'Le copie fatte da sole: rimetti la mappa com\'era', () => apriCopie()),
      el('hr'),
      voceMenu('Immagine PNG', 'Scarica la mappa come immagine', () => esporta('png')),
      el('label', { class: 'mmInterr mmGrigliaPng', onclick: e => e.stopPropagation() }, el('input', { id: 'mmPngGriglia', type: 'checkbox', onchange: e => { grigliaPng = e.target.checked; } }), el('span', { text: T('Con la griglia') })),
      voceMenu('Stampa in PDF', 'Fogli da stampare, con caselle di 2,5 cm', () => window.LibreMapStampa.apri(api)),
      voceMenu('Mappa .dd2vtt', 'Scarica la mappa con muri, porte e luci (si apre anche in altri tavoli virtuali)', () => esporta('uvtt')));
    const barra = el('div', { class: 'mmBarra' },
      el('div', { class: 'mmGruppo mmTitolo' }, ico('mappa'),
        el('input', { id: 'mmNome', type: 'text', maxlength: '40', title: T('Nome della mappa'), 'aria-label': T('Nome della mappa'), oninput: e => { P.nome = e.target.value; salvaAuto(); } })),
      el('div', { class: 'mmGruppo mmMisure' },
        el('label', { class: 'mmNum', title: T('Larghezza') }, el('span', { text: T('Larghezza') }), el('input', { id: 'mmW', type: 'number', min: '4', max: '200', onchange: e => ridimensiona(+e.target.value, P.h) })),
        el('span', { class: 'mmPer', text: '×' }),
        el('label', { class: 'mmNum', title: T('Altezza') }, el('span', { text: T('Altezza') }), el('input', { id: 'mmH', type: 'number', min: '4', max: '200', onchange: e => ridimensiona(P.w, +e.target.value) })),
        el('div', { class: 'mmFiltri mmTipo', role: 'group', 'aria-label': T('Tipo di mappa') }, [[false, 'Caselle', 'Mappa di battaglia: griglia e caselle'], [true, 'Libera', 'Mappa illustrata, senza caselle: niente griglia, contorni morbidi, oggetti dove vuoi']].map(([v, n, t]) => el('button', { type: 'button', 'data-libera': String(v), title: T(t), onclick: () => { if (!!P.libera === v) return; punto(); if (v) P.libera = true; else delete P.libera; salvaAuto(); aggiornaUI(); ridisegna(); }, text: T(n) }))),
        el('select', { class: 'mmForma', title: T('Forma delle caselle'), 'aria-label': T('Forma delle caselle'), onchange: e => { punto(); cambiaForma(e.target.value === '' ? null : +e.target.value); salvaAuto(); aggiornaUI(); ridisegna(); } }, [['', 'Quadrati'], ['0', 'Esagoni piatti'], ['30', 'Esagoni a punta']].map(([v, n]) => el('option', { value: v, text: T(n) }))),
        el('label', { class: 'mmInterr', title: T('Griglia') }, el('input', { id: 'mmGriglia', type: 'checkbox', onchange: e => { punto(); P.griglia = e.target.checked; salvaAuto(); ridisegna(); } }), el('span', { text: T('Griglia') }))),
      el('div', { class: 'mmGruppo mmAnnulla' },
        el('button', { id: 'mmUndo', type: 'button', class: 'mmIcona', title: T('Annulla (Ctrl+Z)'), 'aria-label': T('Annulla (Ctrl+Z)'), onclick: () => indietro() }, ico('annulla')),
        el('button', { id: 'mmRedo', type: 'button', class: 'mmIcona', title: T('Ripeti (Ctrl+Maiusc+Z)'), 'aria-label': T('Ripeti'), onclick: () => avanti() }, ico('ripeti'))),
      el('div', { class: 'mmGruppo mmGenBtn' },
        el('button', { type: 'button', class: 'mmFantasma', title: T('Generatori: oggetti a caso, sentieri, villaggi e dungeon, con regole e anteprima'), 'aria-label': T('Generatori'), onclick: () => { if (!api.gen) return; mostraPannello(true); api.gen.apri(); } }, ico('magia'), el('span', { text: T('Generatori') }))),
      el('div', { class: 'mmMolla' }),
      el('div', { class: 'mmGruppo mmFile' },
        el('div', { class: 'mmMenuBox' },
          el('button', { type: 'button', class: 'mmFantasma mmBtFile', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': T('File'), title: T('File'), onclick: e => { e.stopPropagation(); if (menuFile.hidden) { menuFile.querySelector('#mmPngGriglia').checked = conGriglia(); menuFile.hidden = false; e.currentTarget.setAttribute('aria-expanded', 'true'); const v = menuFile.querySelector('.mmVoce'); if (v) v.focus(); } else chiudiMenuFile(); } }, ico('cartella'), el('span', { text: T('File') }), ico('giu')), menuFile),
        ...(SOLA ? [el('button', { type: 'button', class: 'mmPrimario mmApplica', title: T('Porta questa mappa in Libre VTT'), onclick: () => window.LibreMapPagina.usa(api) }, el('span', { class: 'mmLungo', text: T('Usala in Libre VTT') }), el('span', { class: 'mmCorto', text: T('Usala') }))] : [
        el('label', { class: 'mmInterr mmVivo', title: T('Ogni modifica arriva nella scena da sola, senza premere «Applica»') }, el('input', { type: 'checkbox', ...(vivo ? { checked: '' } : {}), onchange: e => { vivo = e.target.checked; try { localStorage.setItem(CHIAVE_VIVO, vivo ? '1' : '0'); } catch { } if (vivo) applica(true); else clearTimeout(tVivo); } }), el('span', { text: T('In tempo reale') })),
        el('button', { type: 'button', class: 'mmPrimario mmApplica', title: T('Porta la mappa nella scena del tavolo (la prima volta la crea)'), onclick: () => applica() }, el('span', { class: 'mmLungo', text: T('Applica alla scena') }), el('span', { class: 'mmCorto', text: T('Applica') }))])),
      el('div', { class: 'mmGruppo mmChiudi' },
        el('button', { type: 'button', class: 'mmIcona mmGuida', title: T('Guida del map maker'), 'aria-label': T('Guida del map maker'), onclick: () => window.LIBRE_TUTORIAL && window.LIBRE_TUTORIAL.spiega(SOLA ? 'mappe-pagina' : 'mappe') }, ico('aiuto')),
        FINESTRA ? null : el('button', { type: 'button', class: 'mmIcona mmFinestra', title: T('Apri il map maker in una finestra a parte'), 'aria-label': T('Apri il map maker in una finestra a parte'), onclick: () => inFinestra() }, ico('finestra')),
        SOLA ? null : el('button', { type: 'button', class: 'mmIcona', title: T('Chiudi il map maker (il lavoro resta salvato)'), 'aria-label': T('Chiudi'), onclick: () => chiudi() }, ico('chiudi'))));
    let gruppo = '';
    const sinistra = el('div', { class: 'mmStrumenti', role: 'toolbar' }, STRUMENTI.flatMap(([id, nome, aiuto]) => [GRUPPI_STRUM[id] ? titoloGruppo(gruppo = GRUPPI_STRUM[id]) : null, el('button', { type: 'button', 'data-strum': id, 'data-gr': gruppo, title: T(aiuto), onclick: () => { chiudiMenuArea(SU_AREA.includes(id)); piu = []; strum = id; if (id !== 'seleziona') sel = null; aggiornaUI(); ridisegna(); if (id === 'gomma' && areaSel) applicaArea(0); } }, ico(id === 'mappa' ? 'misura' : id), el('span', { text: T(nome) }))]));
    const destra = el('div', { class: 'mmPannello' },
      el('div', { class: 'mmPenn' }, el('label', {}, T('Pennello'), el('select', { onchange: e => { pennelloDim = +e.target.value; } }, [1, 2, 3, 5, 8, 12].map(n => el('option', { value: n, text: n + '×' + n }))))),
      el('div', { class: 'mmTerr' }, el('h4', { text: T('Terreno') }),
        el('div', { class: 'mmFiltri', role: 'group' }, [['tutti', 'Tutto'], ['base', 'Di base'], ['acqua', 'Acqua'], ['interni', 'Interni'], ['carta', 'Carta']].map(([id, n]) => el('button', { type: 'button', 'data-filtro': id, onclick: () => { filtroTerr = id; riempiTerreni(); aggiornaUI(); }, text: T(n) }))),
        el('label', { class: 'mmPic', title: T('Contorni arrotondati e sfumati tra un terreno e l\'altro, con un bordo scuro ai sentieri. I pavimenti delle stanze restano a caselle.') }, el('input', { id: 'mmMorbido', type: 'checkbox', onchange: e => { punto(); P.morbido = e.target.checked; salvaAuto(); ridisegna(); } }), T('Bordi morbidi')),
        el('div', { class: 'mmGriglieTerr' })),
      el('div', { class: 'mmDisl' }, el('h4', { text: T('Scogliera') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Bordo') }, [['parete', 'Parete'], ['massi', 'Massi'], ['pendio', 'Pendio']].map(([id, n]) => el('button', { type: 'button', 'data-disl': id, onclick: () => cambiaDislivello('stile', id), text: T(n) }))),
        cursore('Altezza', 'mmDislLargo', '0.5', '4', '0.1', (v, passo) => cambiaDislivello('largo', v, passo)),
        cursore('Pendenza (dolce → a picco)', 'mmDislPend', '0', '1', '0.05', (v, passo) => cambiaDislivello('pend', v, passo)),
        el('div', { class: 'mmMassiOpz' },
          el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Materiale della parete') }, Object.entries(ROCCE).map(([id, r]) => el('button', { type: 'button', 'data-roccia': id, onclick: () => cambiaDislivello('roccia', id), text: T(r.nome) }))),
          el('label', { class: 'mmPic' }, el('input', { id: 'mmErba', type: 'checkbox', onchange: e => cambiaDislivello('erba', e.target.checked) }), T('Ciuffi d\'erba sul ciglio'))),
        el('div', { class: 'mmRiga2 mmDislScelto' },
          el('button', { type: 'button', title: T('Duplica') + ' (Ctrl+D; Alt + trascina)', onclick: () => duplica(), text: T('Duplica') }),
          conIcona('ruota', 'Inverti il lato', '', () => { const q = scogliera(); if (q) cambiaDislivello('inv', !q.inv); }),
          conIcona('cestino', 'Elimina', ' (Canc)', () => eliminaLinea(), 'mmDan')),
        el('p', { class: 'mmNota', text: T('È solo grafica: non cambia movimento né vista.') })),
      el('div', { class: 'mmVie' }, el('h4', { text: T('Tracciato') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Tracciato') }, [['fiume', 'Fiume'], ['strada', 'Strada']].map(([id, n]) => el('button', { type: 'button', 'data-via': id, onclick: () => cambiaTracciato('tipo', id), text: T(n) }))),
        cursore('Larghezza', 'mmViaLargo', '0.5', '8', '0.1', (v, passo) => cambiaTracciato('largo', v, passo)),
        el('div', { class: 'mmFiltri mmFinitura', role: 'group', 'aria-label': T('Finitura') }, [['dipinta', 'Dipinta'], ['dettagliata', 'Dettagliata']].map(([id, n]) => el('button', { type: 'button', 'data-finitura': id, onclick: () => cambiaTracciato('finitura', id), text: T(n) }))),
        el('label', { class: 'mmPic mmCespugli' }, el('input', { id: 'mmCespugli', type: 'checkbox', onchange: e => cambiaTracciato('cespugli', e.target.checked, true) }), T('Cespugli sulle sponde')),
        el('div', { class: 'mmRiga2 mmDislScelto' },
          el('button', { type: 'button', title: T('Duplica') + ' (Ctrl+D; Alt + trascina)', onclick: () => duplica(), text: T('Duplica') }),
          conIcona('cestino', 'Elimina', ' (Canc)', () => eliminaLinea(), 'mmDan'))),
      el('div', { class: 'mmPass' }, el('h4', { text: T('Passaggi') }),
        el('p', { class: 'mmNota', text: T('Segna il primo capo, cambia piano se serve e segna il secondo. Al tavolo li puoi modificare da «Visibilità».') }),
        el('div', { class: 'mmPassLista' })),
      el('div', { class: 'mmMuri' }, el('h4', { text: T('Muri') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Materiale') }, Object.entries(MATERIALI).map(([id, n]) => el('button', { type: 'button', 'data-mat': id, onclick: () => cambiaMuro('mat', id), text: T(n) }))),
        el('label', {}, T('Spessore'), el('input', { id: 'mmSp', type: 'range', min: '0.2', max: '1', step: '0.05', oninput: e => { cambiaMuro('sp', +e.target.value, !e.target.dataset.inCorso); e.target.dataset.inCorso = '1'; }, onchange: e => { delete e.target.dataset.inCorso; } })),
        el('p', { class: 'mmNota mmSoloLinea', text: T('Con «Linea» lo spessore non conta: scegli un altro materiale.') }),
        el('button', { type: 'button', title: T('Dà questo materiale e questo spessore a tutti i muri della mappa'), onclick: () => tuttiIMuri(), text: T('Applica a tutti i muri') }),
        el('div', { class: 'mmRiga2 mmDislScelto' }, el('button', { type: 'button', title: T('Duplica') + ' (Ctrl+D; Alt + trascina)', onclick: () => duplica(), text: T('Duplica') }), conIcona('cestino', 'Elimina', ' (Canc)', () => elimina(), 'mmDan'))),
      el('div', { class: 'mmCasa' }, el('h4', { text: T('Casa su misura') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Tetto') }, window.LibreForme.TETTI.map(([id, n]) => el('button', { type: 'button', 'data-tetto': id, onclick: () => { casaOpz.tetto = id; aggiornaUI(); }, text: T(n) }))),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Camini') }, [[0, 'Nessun camino'], [1, 'Un camino'], [2, 'Due camini']].map(([v, n]) => el('button', { type: 'button', 'data-camini': String(v), onclick: () => { casaOpz.camini = v; aggiornaUI(); }, text: T(n) }))),
        el('label', { class: 'mmPic', title: T('Al tavolo il contorno della casa ferma la vista e la luce') }, el('input', { id: 'mmCasaMuri', type: 'checkbox', onchange: e => { casaOpz.muri = e.target.checked; } }), T('Fa da muro')),
        el('div', { class: 'mmRiga2 mmBozza' }, el('button', { type: 'button', onclick: () => chiudiCasa(), text: T('Chiudi la pianta') }), el('button', { type: 'button', onclick: () => toglieAngolo(), text: T('Togli l\'ultimo angolo') })),
        el('p', { class: 'mmNota', text: T('Clicca gli angoli e richiudi sul primo, o trascina per un rettangolo. Per cambiare tetto a una casa già fatta, sceglila con «Seleziona».') })),
      el('div', { class: 'mmAmb' }, el('h4', { text: T('Ambiente') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Ambiente') }, window.LibreForme.AMBIENTI.map(a => el('button', { type: 'button', 'data-amb': a.id, onclick: () => { amb.id = a.id; aggiornaUI(); }, text: T(a.nome) }))),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Pennello') }, [[1, 'Piccolo'], [2, 'Medio'], [3.5, 'Grande']].map(([v, n]) => el('button', { type: 'button', 'data-ambr': String(v), onclick: () => { amb.raggio = v; aggiornaUI(); }, text: T(n) }))),
        el('p', { class: 'mmNota', text: T('Trascina sulla mappa. Per togliere, usa Annulla o seleziona gli oggetti.') })),
      el('div', { class: 'mmComp' }, el('h4', { text: T('Composizioni') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Composizioni') }, window.LibreForme.COMPOSIZIONI.map(([id, n]) => el('button', { type: 'button', 'data-ogg': 'comp:' + id, onclick: () => scegliOggetto('comp:' + id), text: T(n) }))),
        el('p', { class: 'mmNota', text: T('Scegline una e clicca sulla mappa: arriva il gruppo intero, già scelto.') })),
      el('div', { class: 'mmOgg' }, el('h4', { text: T('Oggetti') }),
        el('label', { class: 'mmLivOra', title: T('I nuovi oggetti finiscono in questo livello. Il terreno sta sempre sul fondo.') }, el('span', { text: T('Disegni sul livello') })),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Disegni sul livello') }, LIVELLI.map((n, i) => el('button', { type: 'button', 'data-livora': String(i), onclick: () => { livOra = i; P.nascosti = (P.nascosti || []).filter(x => x !== i); aggiornaUI(); ridisegna(); }, text: T(n) }))),
        spuntaAggancio(),
        el('label', { class: 'mmPic', title: T('Trascina sulla mappa per metterne tanti uno dopo l\'altro: rocce, alberi, pali') }, el('input', { id: 'mmFila', type: 'checkbox', onchange: e => { fila.on = e.target.checked; aggiornaUI(); } }), T('In fila trascinando')),
        el('div', { class: 'mmFilaOpz' },
          el('label', {}, T('Distanza tra uno e l\'altro'), el('input', { id: 'mmFilaPasso', type: 'range', min: '0.5', max: '3', step: '0.1', oninput: e => { fila.passo = +e.target.value; } })),
          el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Orientamento') }, [['caso', 'A caso'], ['segui', 'Segui la linea'], ['dritti', 'Dritti']].map(([id, n]) => el('button', { type: 'button', 'data-verso': id, onclick: () => { fila.verso = id; fila.daSolo = false; aggiornaUI(); }, text: T(n) })))),
        el('div', { class: 'mmMiei' },
          el('label', { class: 'mmApri mmImporta', title: T('Scegli una o più immagini PNG, WebP o JPG (puoi anche trascinarle sulla mappa)') }, T('Importa immagini'), el('input', { type: 'file', accept: 'image/png,image/webp,image/jpeg', multiple: '', hidden: '', onchange: e => { importaImmagini(e.target.files); e.target.value = ''; } })),
          el('label', { class: 'mmPic', title: T('Per le immagini senza trasparenza: lo sfondo di un solo colore diventa trasparente') }, el('input', { id: 'mmTogli', type: 'checkbox', onchange: e => { togliSfondo = e.target.checked; } }), T('Togli lo sfondo uniforme')),
          el('div', { class: 'mmMioSel' },
            el('label', {}, T('Larghezza (caselle)'), el('input', { id: 'mmMioW', type: 'number', min: '0.2', max: '30', step: '0.1', onchange: e => larghezzaMia(+e.target.value) })),
            bottone('Elimina', 'Toglie questa immagine dai tuoi oggetti', eliminaMio))),
        el('input', { class: 'mmCerca', type: 'search', placeholder: T('Cerca un oggetto'), 'aria-label': T('Cerca un oggetto'), oninput: () => filtraOggetti() }),
        el('div', { class: 'mmListaOgg' })),
      el('div', { class: 'mmScelto' }),
      el('div', { class: 'mmLivelli' }),
      el('div', { class: 'mmLuce' }, el('h4', { text: T('Luce') }),
        el('label', {}, T('Raggio (caselle)'), el('input', { id: 'mmRaggio', type: 'range', min: '1', max: '30', step: '1', oninput: e => { const v = +e.target.value; if (sel && sel.k === 'luce') { passoCursore(e); P.luci[sel.i].r = v; } else raggio = v; ridisegna(); salvaAuto(); }, onchange: e => { delete e.target.dataset.inCorso; } })),
        el('label', {}, T('Colore'), el('input', { id: 'mmLuceCol', type: 'color', oninput: e => { if (sel && sel.k === 'luce') { passoCursore(e); P.luci[sel.i].col = e.target.value; } else luceCol = e.target.value; ridisegna(); salvaAuto(); }, onchange: e => { delete e.target.dataset.inCorso; } }))),
      el('div', { class: 'mmDun' }, el('h4', { text: T('Dungeon') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Forma') }, [['mano', 'A mano libera'], ['stanza', 'Stanza'], ['poligono', 'Poligono'], ['grotta', 'Grotta'], ['cunicolo', 'Cunicolo'], ['colonna', 'Colonna'], ['gradini', 'Gradini']].map(([id, n]) => el('button', { type: 'button', 'data-forma': id, onclick: () => { dun.forma = id; aggiornaUI(); }, text: T(n) }))),
        el('h5', { text: T('Dentro le stanze') }),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Dentro le stanze') }, [['arreda', 'Arredi pronti'], ['trappola', 'Trappola'], ['segreta', 'Porta segreta']].map(([id, n]) => el('button', { type: 'button', 'data-forma': id, onclick: () => { dun.forma = id; aggiornaUI(); }, text: T(n) }))),
        el('div', { class: 'mmFiltri mmTemi', role: 'group', 'aria-label': T('Arredi pronti') }, Object.entries(TEMI).map(([id, t]) => el('button', { type: 'button', 'data-tema': id, onclick: () => { dun.tema = id; aggiornaUI(); }, text: T(t.nome) }))),
        el('p', { class: 'mmNota mmTemi', text: T('Clicca dentro una stanza per arredarla.') }),
        el('div', { class: 'mmFiltri mmTrappole', role: 'group', 'aria-label': T('Trappola') }, TRAPPOLE.map(([id, n]) => el('button', { type: 'button', 'data-trappola': id, onclick: () => { dun.trappola = id; aggiornaUI(); }, text: T(n) }))),
        el('p', { class: 'mmNota mmTrappole', text: T('La vedi solo tu: al tavolo finisce nel livello nascosto.') }),
        el('p', { class: 'mmNota mmSegreta', text: T('Trascina su un muro: ai giocatori sembra muro finché non la apri.') }),
        el('p', { class: 'mmNota mmMano', text: T('Disegna il contorno come viene: diventa a lati dritti (un giro tondo diventa un cerchio). Se non lo chiudi diventa un corridoio.') }),
        el('div', { class: 'mmLati mmFiltri', role: 'group', 'aria-label': T('Lati') }, [[6, '6 lati'], [8, '8 lati'], [24, 'Cerchio']].map(([n, t]) => el('button', { type: 'button', 'data-lati': String(n), onclick: () => { dun.lati = n; aggiornaUI(); }, text: T(t) }))),
        el('div', { class: 'mmCun' }, cursore('Larghezza', 'mmDunLargo', '0.5', '4', '0.1', v => { dun.largo = v; })),
        el('label', { class: 'mmPic' }, el('input', { id: 'mmDunStile', type: 'checkbox', onchange: e => { punto(); P.dungeon = e.target.checked; salvaAuto(); aggiornaUI(); ridisegna(); } }), T('Stile pergamena')),
        el('button', { type: 'button', class: 'mmLargo', onclick: () => muriDalContorno(), text: T('Crea i muri dal contorno') }),
        el('button', { type: 'button', class: 'mmLargo mmDunGenera', title: T('Scegli quante stanze e il dungeon si disegna da solo, con corridoi, porte e luci'), onclick: () => { if (api.gen) api.gen.genera('dungeon'); }, text: T('Genera un dungeon…') }),
        el('div', { class: 'mmRiga2 mmDislScelto' },
          el('button', { type: 'button', onclick: () => duplica(), text: T('Duplica') }),
          conIcona('cestino', 'Elimina', ' (Canc)', () => eliminaLinea(), 'mmDan'))),
      el('div', { class: 'mmZone' }, el('h4', { text: T('Zona d\'ombra') }),
        cursore('Intensità', 'mmZonaForza', '0.05', '1', '0.05', (v, passo) => cambiaLinea(zonaScelta(), zona, 'forza', v, passo)),
        el('div', { class: 'mmRiga2 mmDislScelto' },
          el('button', { type: 'button', onclick: () => duplica(), text: T('Duplica') }),
          conIcona('cestino', 'Elimina', ' (Canc)', () => eliminaLinea(), 'mmDan'))),
      el('div', { class: 'mmAtm' }, el('h4', { text: T('Ombre e atmosfera') }),
        cursore('Ombre', 'mmOmbre', '0', '1', '0.05', (v, passo) => { if (passo) punto(); P.ombre = v; salvaAuto(); ridisegna(); }),
        cursore('Direzione del sole', 'mmSoleAng', '0', '355', '5', (v, passo) => cambiaSole('ang', v, passo)),
        cursore('Lunghezza delle ombre', 'mmSoleLung', '0', '3', '0.1', (v, passo) => cambiaSole('lung', v, passo)),
        cursore('Morbidezza', 'mmSoleMorb', '0', '1', '0.05', (v, passo) => cambiaSole('morb', v, passo)),
        el('label', { class: 'mmPic', title: T('Dentro le stanze chiuse da muri e porte non arrivano né sole né luna: le ombre le fanno solo le luci') }, el('input', { id: 'mmTetto', type: 'checkbox', onchange: e => { punto(); P.tetto = e.target.checked; salvaAuto(); ridisegna(); } }), T('Tetto sulle stanze chiuse')),
        el('div', { class: 'mmFiltri', role: 'group', 'aria-label': T('Atmosfera') }, ATMOSFERE.map(([n, a]) => el('button', { type: 'button', 'data-atm': n, onclick: () => { punto(); P.atm = { notte: 0, ...a }; salvaAuto(); aggiornaUI(); ridisegna(); }, text: T(n) }))),
        el('label', {}, T('Colore della luce'), el('input', { id: 'mmTinta', type: 'color', oninput: e => { cambiaAtmosfera('tinta', e.target.value, !e.target.dataset.inCorso); e.target.dataset.inCorso = '1'; }, onchange: e => { delete e.target.dataset.inCorso; } })),
        cursore('Intensità della tinta', 'mmForza', '0', '0.8', '0.05', (v, passo) => cambiaAtmosfera('forza', v, passo)),
        cursore('Saturazione', 'mmSat', '0', '2', '0.05', (v, passo) => cambiaAtmosfera('sat', v, passo)),
        cursore('Bordi scuri', 'mmVign', '0', '1', '0.05', (v, passo) => cambiaAtmosfera('vign', v, passo)),
        cursore('Buio della notte', 'mmNotte', '0', '1', '0.05', (v, passo) => cambiaAtmosfera('notte', v, passo))),
      el('div', { class: 'mmFx' }, el('h4', { text: T('Effetto luci') }),
        el('label', { class: 'mmPic' }, el('input', { id: 'mmFx', type: 'checkbox', onchange: e => { punto(); P.fx.on = e.target.checked; salvaAuto(); aggiornaUI(); ridisegna(); } }), T('Fissa le luci nell\'immagine')),
        el('label', {}, T('Buio attorno'), el('input', { id: 'mmBuio', type: 'range', min: '0', max: '90', step: '5', oninput: e => { passoCursore(e); P.fx.buio = +e.target.value / 100; salvaAuto(); ridisegna(); }, onchange: e => { delete e.target.dataset.inCorso; } })),
        el('label', { class: 'mmPic' }, el('input', { id: 'mmDin', type: 'checkbox', onchange: e => { punto(); P.fx.dinamiche = e.target.checked; salvaAuto(); } }), T('Esporta anche le luci dinamiche')),
        el('p', { class: 'mmNota', text: T('L\'effetto resta disegnato nella mappa esportata: nel gioco non viene ricalcolato.') })));
    cv = el('canvas', { class: 'mmTela' });
    const scorc = el('div', { class: 'mmScorc', hidden: '' }, el('p', { text: T('Rotella: zoom. Tasto destro, centrale o Spazio + trascina: sposta la vista. Con Seleziona, trascina da un punto vuoto (anche col tasto destro) per scegliere più oggetti. Con un oggetto selezionato: R ruota, + e − lo ingrandiscono, Canc lo toglie.') }), el('p', { text: T('Fiumi, scogliere, zone d\'ombra e stanze: con Seleziona, clicca sul bordo o sulla linea e trascina i punti per cambiarne la forma.') }), el('p', { text: T('Messo un elemento lo strumento resta per metterne altri: Esc per smettere, poi con Seleziona lo sposti, lo giri e lo ridimensioni. Con un\'area selezionata, pennello e gomma agiscono su tutte le sue caselle.') }), el('p', { text: T('Il tasto destro apre il pannello: livello, ordine e ombra degli oggetti, azioni sull\'area. PagSu/PagGiù: livello; ] e [: primo piano o in fondo; O: ombra portata.') }), el('p', { class: 'mmTocco', text: T('Sullo schermo touch: due dita per ingrandire e spostare la vista.') }));
    const area = el('div', { class: 'mmArea' }, cv, el('div', { class: 'mmHint' }, el('span', { class: 'mmAiuto' }), el('button', { type: 'button', class: 'mmIcona mmPiccola mmTutta', title: T('Mostra tutta la mappa (0)'), 'aria-label': T('Mostra tutta la mappa (0)'), onclick: () => adatta() }, ico('tutta')), el('button', { type: 'button', class: 'mmIcona mmPiccola', title: T('Scorciatoie'), 'aria-label': T('Scorciatoie'), onclick: () => { scorc.hidden = !scorc.hidden; } }, ico('aiuto'))), scorc);
    area.append(el('label', { class: 'mmScelta' }, el('span', { text: T('Scena') }), el('select', { class: 'mmScena', title: T('Scena: ognuna ha la sua mappa'), 'aria-label': T('Scena: ognuna ha la sua mappa'), onpointerdown: () => riempiScene(), onchange: e => passa(e.target.value) })));
    area.append(el('div', { class: 'mmPiani' }));
    area.append(el('button', { type: 'button', class: 'mmLing', onclick: () => mostraPannello(radice.classList.contains('mmSenzaPannello')) }));
    radice.append(barra, el('div', { class: 'mmCorpo' }, sinistra, area, maniglionePannello(), destra), el('div', { class: 'mmAvviso', hidden: '' }));
    radice.addEventListener('click', e => { if (!e.target.closest('.mmMenuBox')) chiudiMenuFile(); });
    menuFile.addEventListener('keydown', e => {            // frecce, Home e Fine dentro il menu File
      const v = [...menuFile.querySelectorAll('.mmVoce')], i = v.indexOf(document.activeElement);
      const vai = n => { e.preventDefault(); e.stopPropagation(); v[(n + v.length) % v.length].focus(); };
      if (e.key === 'ArrowDown') vai(i + 1); else if (e.key === 'ArrowUp') vai(i - 1); else if (e.key === 'Home') vai(0); else if (e.key === 'End') vai(v.length - 1);
      else if (e.key === 'Tab') chiudiMenuFile();
    });
    document.body.append(radice);
    ctx = cv.getContext('2d');
    larghezzaPannello(leggiNumero(CHIAVE_LARGH) || LARGH_BASE);
    mostraPannello(localStorage.getItem(CHIAVE_NASCOSTO) !== '1');
    new ResizeObserver(() => areaCambiata(area)).observe(area);
    cv.addEventListener('pointerdown', e => giu(e)); cv.addEventListener('pointermove', e => muovi(e)); cv.addEventListener('pointerup', e => su(e)); cv.addEventListener('pointercancel', e => su(e));
    cv.addEventListener('wheel', e => rotella(e), { passive: false }); cv.addEventListener('contextmenu', e => e.preventDefault());
    riempiTerreni();
    // file trascinati: le immagini diventano oggetti, un .libre-mappa si apre; il tavolo dietro non li riceve
    radice.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; } });
    radice.addEventListener('drop', e => {
      const f = [...((e.dataTransfer && e.dataTransfer.files) || [])]; if (!f.length) return;
      e.preventDefault(); e.stopPropagation();
      const prog = f.find(x => /\.libre-mappa$/i.test(x.name)); if (prog) return leggiProgetto(prog);
      importaImmagini(f);
    });
    riempiOggetti();
    preparaSezioni(destra);
    if (window.LibreMapMakerGen) api.gen = window.LibreMapMakerGen(api, radice);
    api.lasciaArea = tieni => chiudiMenuArea(tieni);
    api.tel = window.LibreMapMakerTel ? window.LibreMapMakerTel(api, radice) : null;     // telefono e tablet
  }
  // cambiata la larghezza della tela: se la mappa era tutta inquadrata la si reinquadra, se no resta centrata dov'era
  let inquadrata = '', largaTela = 0;
  function areaCambiata(area) {
    const w = area.clientWidth, prima = largaTela; largaTela = w;
    if (!w || !prima || w === prima) return ridisegna();
    if (JSON.stringify(vista) === inquadrata) adatta(); else { vista.x += (w - prima) / 2; ridisegna(); }
  }
  // ---- menu a sinistra: i titoli chiudono e riaprono il gruppo (sul telefono la fila resta intera) ----
  function titoloGruppo(nome) {
    const h = el('h6', { role: 'button', tabindex: '0', 'data-gr': nome, 'aria-expanded': 'true', text: T(nome) });
    const metti = aperto => { h.setAttribute('aria-expanded', String(aperto)); h.classList.toggle('chiuso', !aperto); };
    const cambia = () => { if (matchMedia('(max-width: 700px)').matches) return; const aperto = h.classList.contains('chiuso'); metti(aperto); ricordaSezione('gr:' + nome, aperto); aggiornaGruppi(); };
    h.addEventListener('click', cambia);
    h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); cambia(); } });
    metti(sezioneAperta('gr:' + nome, true));
    return h;
  }
  function aggiornaGruppi() {
    for (const h of radice.querySelectorAll('.mmStrumenti h6')) {
      const sue = [...radice.querySelectorAll('.mmStrumenti button[data-gr="' + h.dataset.gr + '"]')], chiuso = h.classList.contains('chiuso');
      for (const b of sue) b.classList.toggle('mmNascosto', chiuso);
      h.classList.toggle('dentro', chiuso && sue.some(b => b.dataset.strum === strum));      // lo strumento in uso è lì dentro
    }
  }
  // ---- menu a destra: come quello del tavolo, si allarga, si stringe e si nasconde ----
  const CHIAVE_LARGH = 'libre-map-maker-largh', CHIAVE_NASCOSTO = 'libre-map-maker-nascosto', LARGH_BASE = 272, LARGH_MIN = 230;
  let leggiNumero = k => { try { return parseFloat(localStorage.getItem(k)) || 0; } catch { return 0; } };
  function larghezzaPannello(w, salva) {
    w = Math.round(Math.max(LARGH_MIN, Math.min(Math.max(LARGH_MIN, Math.min(900, innerWidth * 0.6)), w)));
    radice.style.setProperty('--mm-w', w + 'px');
    if (salva) try { localStorage.setItem(CHIAVE_LARGH, String(w)); } catch { }
  }
  function mostraPannello(si) {
    radice.classList.toggle('mmSenzaPannello', !si);
    try { localStorage.setItem(CHIAVE_NASCOSTO, si ? '0' : '1'); } catch { }
    const b = radice.querySelector('.mmLing'), nome = si ? T('Nascondi il menu') : T('Mostra il menu');
    b.title = nome; b.setAttribute('aria-label', nome); b.setAttribute('aria-expanded', String(si)); b.replaceChildren(ico(si ? 'destraFreccia' : 'sinistraFreccia'));
  }
  function maniglionePannello() {
    const g = el('div', { class: 'mmBordo', title: T('Trascina per allargare o stringere il menu; doppio clic: larghezza standard') });
    let dito = null;
    g.addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); dito = e.pointerId; g.setPointerCapture(dito); });
    g.addEventListener('pointermove', e => { if (e.pointerId === dito) larghezzaPannello(innerWidth - e.clientX); });
    const fine = e => { if (e.pointerId !== dito) return; dito = null; larghezzaPannello(radice.querySelector('.mmPannello').getBoundingClientRect().width, true); };
    g.addEventListener('pointerup', fine); g.addEventListener('pointercancel', fine);
    g.addEventListener('dblclick', () => larghezzaPannello(LARGH_BASE, true));
    return g;
  }
  // la prima sezione che si vede non ha riga né spazio sopra
  function primaSezione() {
    let trovata = false;
    for (const x of radice.querySelector('.mmPannello').children) { const prima = !trovata && !x.hidden && getComputedStyle(x).display !== 'none'; x.classList.toggle('mmPrima', prima); if (prima) trovata = true; }
  }
  // ---- sezioni del pannello destro: si aprono e si chiudono dal titolo, e restano come le si lascia ----
  const CHIAVE_SEZ = 'libre-map-maker-sezioni';
  let leggiSezioni = () => { try { return JSON.parse(localStorage.getItem(CHIAVE_SEZ)) || {}; } catch { return {}; } };
  let sezioneAperta = (k, diBase) => { const v = leggiSezioni()[k]; return v === undefined ? diBase : !!v; };
  let ricordaSezione = (k, aperta) => { try { localStorage.setItem(CHIAVE_SEZ, JSON.stringify({ ...leggiSezioni(), [k]: aperta })); } catch { } };
  const SEZIONI = { mmDun: true, mmZone: true, mmTerr: true, mmVie: true, mmCasa: true, mmAmb: true, mmComp: true, mmAtm: false, mmDisl: true, mmMuri: true, mmOgg: true, mmScelto: true, mmLuce: true, mmLivelli: false, mmFx: false };   // aperte di partenza
  function preparaSezioni(pannello) {
    const titolo = (s, h) => { if (h) { h.tabIndex = 0; h.setAttribute('role', 'button'); h.setAttribute('aria-expanded', String(!s.classList.contains('chiusa'))); } };
    for (const [c, diBase] of Object.entries(SEZIONI)) { const s = pannello.querySelector('.' + c); s.classList.add('mmSez'); s.classList.toggle('chiusa', !sezioneAperta(c, diBase)); titolo(s, s.querySelector(':scope > h4')); }
    const apriChiudi = e => {
      const h = e.target.closest('.mmSez > h4'); if (!h) return;
      const s = h.parentElement, c = Object.keys(SEZIONI).find(k => s.classList.contains(k)), chiusa = s.classList.toggle('chiusa');
      h.setAttribute('aria-expanded', String(!chiusa)); ricordaSezione(c, !chiusa);
    };
    pannello.addEventListener('click', apriChiudi);
    pannello.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.mmSez > h4')) { e.preventDefault(); e.stopPropagation(); apriChiudi(e); } });
    // le sezioni ridisegnate (oggetto scelto, livelli) riprendono il titolo apribile
    new MutationObserver(() => pannello.querySelectorAll('.mmSez > h4:not([role])').forEach(h => titolo(h.parentElement, h))).observe(pannello, { childList: true, subtree: true });
  }
  let filtroTerr = 'tutti';
  function riempiTerreni() {                               // colori di base (Pergamena è «carta») e texture del catalogo, col filtro scelto
    const box = radice.querySelector('.mmGriglieTerr'); box.textContent = '';
    // i terreni dipinti stanno per primi, con la loro trama come miniatura (una tinta piatta non si riconoscerebbe)
    const voci = [...[...TERRENI].sort((a, b) => !!DIPINTA[b.id] - !!DIPINTA[a.id]).map(t => ({ v: t.id, nome: t.nome, tipo: t.id === 10 ? 'carta' : [6, 8, 9].includes(t.id) ? 'acqua' : [3, 4].includes(t.id) ? 'interni' : 'base', stile: DIPINTA[t.id] ? 'background:url("' + miniatura(t.id) + '") center/cover' : 'background:' + t.col })),
      ...terreniCat.map(t => ({ v: 't:' + t.id, nome: t.nome, tipo: t.tipo, stile: 'background:url("' + encodeURI(t.file) + '") center/cover' }))];
    let gruppoT = null;                                    // titoli «Tinte unite» (colori del programma) e «Texture» (immagini del catalogo)
    for (const t of voci) if (filtroTerr === 'tutti' || t.tipo === filtroTerr) {
      const g = DIPINTA[t.v] ? 'Dipinti' : typeof t.v === 'number' ? 'Tinte unite' : 'Texture'; if (g !== gruppoT) { gruppoT = g; box.append(el('h5', { text: T(g) })); }
      box.append(el('button', { type: 'button', class: typeof t.v === 'number' && !DIPINTA[t.v] ? 'mmTinta' : '', 'data-terr': String(t.v), title: T(t.nome), onclick: () => { terr = t.v; aggiornaUI(); if (areaSel && (strum === 'pennello' || strum === 'rettangolo')) applicaArea(terr); } }, el('i', { style: t.stile }), el('span', { text: T(t.nome) })));
    }
  }
  function riempiOggetti() {
    const box = radice.querySelector('.mmListaOgg'); box.textContent = '';
    // a gruppi: i disegnati dal codice, gli edifici, le categorie del catalogo (una categoria «Edifici» si unisce a quella) e i miei
    const gruppi = new Map([['Disegnati', Object.entries(OGG).filter(([id]) => !INTERNI[id] && !RILIEVI[id] && dipinto(id) === id).map(([id, o]) => ({ id, nome: o.nome }))], ['Rilievi', Object.keys(RILIEVI).map(id => ({ id, nome: RILIEVI[id].nome }))], ['Interni di casa', Object.keys(INTERNI).filter(id => dipinto(id) === id).map(id => ({ id, nome: INTERNI[id].nome }))], ['Edifici', Object.entries(EDIF).filter(([id]) => id !== 'casa-libera' && dipinto(id) === id).map(([id, o]) => ({ id, nome: o.nome }))]]);
    for (const k of catalogo) { const g = k.mio ? 'Miei' : k.cat || 'Altri oggetti'; if (!gruppi.has(g)) gruppi.set(g, []); gruppi.get(g).push({ id: k.id, nome: k.nome, file: k.file, mio: k.mio }); }
    for (const [g, lista] of gruppi) if (!lista.length) gruppi.delete(g);
    if (gruppi.has('Miei')) { const m = gruppi.get('Miei'); gruppi.delete('Miei'); gruppi.set('Miei', m); }
    const voci = [...gruppi].flatMap(([titolo, lista]) => [{ titolo }, ...lista]);
    let gruppo = null;
    for (const v of voci) {
      if (v.titolo) {
        const g = v.titolo, qui = gruppi.get(g).some(x => x.id === oggId);
        const d = el('details', { class: 'mmCat', ...(sezioneAperta('cat:' + g, qui) ? { open: '' } : {}) }, el('summary', {}, el('span', { text: T(g) }), el('small', { text: String(gruppi.get(g).length) })));
        d.addEventListener('toggle', () => { if (d.dataset.prima === undefined) ricordaSezione('cat:' + g, d.open); });
        gruppo = el('div', { class: 'mmListaGr' }); d.append(gruppo); box.append(d); continue;
      }
      const nome = v.mio ? v.nome : T(v.nome);                 // i nomi delle immagini importate sono dell'utente: non si traducono
      const b = el('button', { type: 'button', 'data-ogg': v.id, title: nome, onclick: () => { scegliOggetto(v.id); } });
      const m = document.createElement('canvas'); m.width = m.height = 40; b.append(m, el('span', { text: nome })); gruppo.append(b);
      const mc = m.getContext('2d');
      if (EDIF[v.id]) { const e = EDIF[v.id], k = 34 / Math.max(e.cw, e.ch); mc.translate(20, 20); e.d(mc, e.cw * k, e.ch * k, {}, k); }
      else if (OGG[v.id]) { mc.translate(20, 20); const s = 34 / Math.max(1, OGG[v.id].w < 1 ? 1 : 1); mc.scale(s, s); OGG[v.id].d(mc); }
      else { const im = immagine(v.file, true), fine = () => { const k = Math.min(36 / im.naturalWidth, 36 / im.naturalHeight); mc.drawImage(im, 20 - im.naturalWidth * k / 2, 20 - im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); }; im.complete ? fine() : im.addEventListener('load', fine); }
    }
  }
  function filtraOggetti() {
    const q = radice.querySelector('.mmCerca').value.trim().toLowerCase();
    for (const d of radice.querySelectorAll('.mmCat')) {
      let n = 0; for (const b of d.querySelectorAll('[data-ogg]')) { b.hidden = !!q && !b.title.toLowerCase().includes(q); if (!b.hidden) n++; }
      d.hidden = !n;
      if (q) { if (d.dataset.prima === undefined) d.dataset.prima = d.open ? '1' : ''; d.open = true; } else if (d.dataset.prima !== undefined) { d.open = !!d.dataset.prima; delete d.dataset.prima; }
    }
  }
  function nuovaMappa() {                                   // stessa misura e stessa scena, senza niente sopra
    punto(); const n = nuovo(P.w, P.h); n.nome = P.nome; if (P.scena) n.scena = P.scena; if (P.di) n.di = P.di; if (P.libera) n.libera = true; if (P.esa) n.esa = { ...P.esa, c: {} };
    P = n; sel = null; salvaAuto(); aggiornaUI(); ridisegna();
  }
  function avvisaPergamena() { if (P.dungeon) avviso(T('Con «Stile pergamena» il terreno dipinto non si vede: toglilo in Dungeon.')); }
  function scegliOggetto(id) {
    const lineare = /staccionata|siepe|muro-pietra|palizzata|recinto|mura/.test(id);
    if (lineare && fila.verso === 'caso') Object.assign(fila, { verso: 'segui', daSolo: true }); else if (!lineare && fila.daSolo) Object.assign(fila, { verso: 'caso', daSolo: false });
    oggId = id; aggiornaUI();
  }
  function ridimensiona(w, h) {
    w = Math.max(4, Math.min(200, Math.round(w) || P.w)); h = Math.max(4, Math.min(200, Math.round(h) || P.h));
    if (w === P.w && h === P.h) return;
    punto(); const ter = new Array(w * h).fill(0);
    // anche gli altri piani cambiano misura: uno rimasto con quella di prima non si rileggerebbe più
    for (const n of numeriPiani(P)) if (n !== (P.piano || 0)) { const v = vistaPiano(P, n); misuraPiano(v, 0, 0, w, h); P.piani[n] = prendiPiano(v); }
    fantasma = null;
    for (let y = 0; y < Math.min(h, P.h); y++) for (let x = 0; x < Math.min(w, P.w); x++) ter[y * w + x] = P.ter[y * P.w + x];
    P.ter = ter; P.w = w; P.h = h; esaRitaglia(P); aggiornaUI(); adatta();
  }
  async function caricaCatalogo() {
    try {
      const r = await fetch('risorse/mappe/catalogo.json', { cache: 'no-cache' }); if (!r.ok) return;
      const j = await r.json();
      // { oggetti: [{ id, nome, file, w }] } e/o { categorie: [{ nome, oggetti: [...] }] }; file relativo a risorse/mappe/
      const metti = (k, cat) => { if (k && k.id && k.file && !OGG[k.id] && !EDIF[k.id] && !String(k.id).startsWith('mio:') && !/^(https?:|data:|\/)/i.test(String(k.file)) && !catalogo.some(c => c.id === String(k.id))) catalogo.push({ id: String(k.id), nome: String(k.nome || k.id), file: 'risorse/mappe/' + String(k.file), w: +k.w > 0 ? +k.w : 1, cat, ...(+k.hw > 0 ? { hw: +k.hw } : {}), ...([0, 2, 3].includes(k.liv) ? { liv: k.liv } : {}) }); };
      for (const k of Array.isArray(j.oggetti) ? j.oggetti : []) metti(k, null);
      for (const c of Array.isArray(j.categorie) ? j.categorie : []) for (const k of Array.isArray(c && c.oggetti) ? c.oggetti : []) metti(k, String(c.nome || ''));
      for (const t of Array.isArray(j.terreni) ? j.terreni : []) if (t && t.id && t.file && !/^(https?:|data:|\/)/i.test(String(t.file)) && !terreniCat.some(x => x.id === String(t.id))) terreniCat.push({ id: String(t.id), nome: String(t.nome || t.id), file: 'risorse/mappe/' + String(t.file), tipo: ['carta', 'acqua', 'interni'].includes(t.tipo) ? t.tipo : 'base', blocca: t.blocca === true, scala: Math.min(8, Math.max(1, Math.round(+t.scala) || 3)) });
      if (radice) riempiTerreni();
      catalogo.sort((a, b) => (a.mio ? 1 : 0) - (b.mio ? 1 : 0));
      oggId = dipinto(oggId);
      if (radice) riempiOggetti();
    } catch { /* il catalogo è facoltativo */ }
    await caricaPacchetti();
  }
  // gli stili scaricati dalla libreria (js/strumenti/libreria-deposito.js). Gli oggetti hanno un id «mio:…» e i
  // dati dentro, come le immagini importate: così viaggiano nel file del progetto anche senza il pacchetto.
  async function caricaPacchetti() {
    const L = window.LibreLibreria; if (!L) return;
    try {
      const stili = (await L.installati()).filter(p => p.tipo === 'stile');
      const oggetti = [], terreni = [], en = window.LIBRE_I18N && LIBRE_I18N.lingua === 'en';
      for (const p of stili) for (const c of p.contenuto) {
        const sha = (p.files.find(f => f.path === c.file) || {}).sha256; if (!sha) continue;
        const est = c.file.split('.').pop().toLowerCase();
        const blob = new Blob([await L.leggi(p.id, c.file)], { type: 'image/' + (est === 'jpg' ? 'jpeg' : est) });
        const file = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
        const nome = en ? c.nome.en : c.nome.it;
        if (c.tipo === 'oggetto') oggetti.push({ id: 'mio:pk-' + sha.slice(0, 32), nome, file, w: c.w, cat: en ? p.nome.en : p.nome.it, pacchetto: p.id });
        else terreni.push({ id: 'pk-' + sha.slice(0, 32), nome, file, tipo: c.base, blocca: c.blocca === true, scala: c.scala, pacchetto: p.id });
      }
      for (let i = catalogo.length - 1; i >= 0; i--) if (catalogo[i].pacchetto) catalogo.splice(i, 1);
      for (let i = terreniCat.length - 1; i >= 0; i--) if (terreniCat[i].pacchetto) terreniCat.splice(i, 1);
      for (const k of oggetti) if (!catalogo.some(c => c.id === k.id)) catalogo.push(k);
      for (const t of terreni) if (!terreniCat.some(x => x.id === t.id)) terreniCat.push(t);
      if (radice) { riempiTerreni(); riempiOggetti(); ridisegna(); }
    } catch (e) { console.warn('Stili della libreria non caricati', e); }
  }
  window.addEventListener('libreria', () => { if (avviato) caricaPacchetti(); });
  // fin dove si può rimpicciolire: le mappe grandi devono stare intere nella finestra, con un po' di margine
  let zoomMinimo = () => { const r = cv.getBoundingClientRect(); return Math.max(1, Math.min(8, 0.8 * Math.min((r.width - 40) / P.w, (r.height - 40) / P.h))); };
  function adatta() {                                      // porta tutta la mappa dentro la finestra
    const r = cv.getBoundingClientRect(); vista.z = Math.max(zoomMinimo(), Math.min(60, Math.min((r.width - 40) / P.w, (r.height - 100) / P.h))); vista.x = (r.width - P.w * vista.z) / 2; vista.y = (r.height - P.h * vista.z) / 2 + 20;   // in alto c'è la scelta della scena
    inquadrata = JSON.stringify(vista); ridisegna();
  }
  let avviato = false;
  function apriEditor() {
    const m = document.getElementById('sceneMenu'); if (m) m.hidden = true;
    if (finestra && !finestra.closed) { finestra.focus(); try { finestra.LibreMapMaker.vai(cur.id); } catch { } return; }       // un editor solo per volta, se no si sovrascrivono
    if (avviato) {                                        // il progetto può essere cambiato nell'altra finestra
      try { const t = testoDi(''); if (t && salvato !== null && t !== salvato) { const s = JSON.parse(t); if (valido(s)) { P = s; salvato = t; annulla = []; rifai = []; sel = null; } } } catch { }
    }
    if (!avviato) {                                       // la prima volta: il lavoro salvato in questo browser e il catalogo
      avviato = true;
      try { const s = JSON.parse(testoDi('') || 'null'); if (valido(s)) P = s; } catch { }
      document.addEventListener('keydown', e => tasto(e), true); document.addEventListener('keyup', e => { if (e.code === 'Space') spazio = false; });
      window.addEventListener('resize', () => ridisegna());
      addEventListener('lingua', () => {                  // cambiata la lingua: si ricostruisce l'interfaccia (il progetto resta)
        if (!radice) return;
        const aperto = !radice.hidden; if (api.gen) api.gen.chiudi();
        radice.remove(); radice = null; cv = null; api.gen = null; PV = null; hook = null; sopra = null;
        if (aperto) apriEditor();
      });
      catalogoPronto();
    }
    if (!radice) costruisci();
    radice.hidden = false;
    const t = scene(); if (t && t.attuale) passa(t.attuale);
    aggiornaUI();
    adatta(); avviaCopie(); emetti('mapmaker.opened', { window: FINESTRA });
  }
  function chiudi() { if (SOLA) return; if (chiudiStrada) chiudiStrada(); if (radice && !radice.hidden) { emetti('mapmaker.closed', { window: FINESTRA }); clearInterval(tCopie); copia('chiusura'); const b = radice.querySelector('.mmCopie'); if (b) b.remove(); } if (FINESTRA && radice && !radice.hidden) { scrivi(); if (window.SuDisco) window.SuDisco.attendi().then(() => window.close()); else window.close(); return; } if (api.gen && radice && !radice.hidden) { const g = radice.querySelector('.mmGen'); if (g && !g.hidden) api.gen.chiudi(); } if (radice) radice.hidden = true; }
  // il conto dei movimenti serve anche al tavolo (mappa-moto.js)
  window.LibreMoto = { dove: (o, t) => mossoA(o, t), fermoPerScelta: () => fermoPerScelta() };
  const api = {
    T, el, OGG, EDIF, TERRENI, vie: p => campioniVie(p), suVia: (v, x, y, m) => suVia(v, x, y, m), dipinto: t => dipinto(t), idTer: (p, v) => idTer(v, p), terA: (p, x, y) => terA(p, x, y), esaScopri: (p, i) => esaScopri(p, i), texBase: () => terreniCat.filter(t => t.tipo === 'base'), eAcqua(p, v) { if (v === 6) return true; if (!(v >= 100) || !p.tex) return false; const t = terreniCat.find(x => x.id === p.tex[v]); return !!(t && t.blocca); }, get P() { return P; }, get catalogo() { return catalogo; }, ridisegna: () => ridisegna(), aggiornaUI: () => aggiornaUI(), avviso: t => avviso(t), distSeg, vista: () => vista, TETTI,
    esponi(f, opzioni) { for (const [k, v] of Object.entries(f)) funzioni['gen.' + k] = v; interni.generatori = opzioni; if (interni.pronti) interni.pronti(); },
    disegnaPer: (c, z, ox, oy, W, H) => disegnaPer(c, z, ox, oy, W, H), disegnaGriglia: (c, z, ox, oy, w, h) => disegnaGriglia(c, z, ox, oy, w, h), nomeFile: () => nomeFile(), scarica: (b, n) => scarica(b, n), uvtt: perScena => uvtt(perScena), progetto: () => JSON.stringify(P), radice: () => radice, ico: n => ico(n),
    imposta(np) { if (np.dungeon && np.ter.some((v, i) => v && v !== P.ter[i])) setTimeout(avvisaPergamena); punto(); if (P.scena) np.scena = P.scena; if (P.di) np.di = P.di; P = np; sel = null; PV = null; aggiornaUI(); ridisegna(); }, anteprima(pv) { PV = pv; ridisegna(); }, hook(h) { hook = h; }, sopra(f) { sopra = f; }, gen: null
  };
  // ---------- per i plugin: tutto il map maker si può leggere e cambiare ----------
  // funzioni: coppie [leggi, sostituisci]; il registro dei plugin le aggancia come «mapmaker.<nome>» (plugins/registry.js).
  // Aggiungendo una funzione qui sopra va aggiunta anche qui: lo controlla sviluppo/prove/map-maker-plugin-di-prova.mjs
  let funzioni = {
    trattoPassaggio: [() => trattoPassaggio, v => { trattoPassaggio = v; }], segnaCapo: [() => segnaCapo, v => { segnaCapo = v; }], togliPassaggio: [() => togliPassaggio, v => { togliPassaggio = v; }], validoPassaggi: [() => validoPassaggi, v => { validoPassaggi = v; }],
    disegnaPassaggi: [() => disegnaPassaggi, v => { disegnaPassaggi = v; }], riempiPassaggi: [() => riempiPassaggi, v => { riempiPassaggi = v; }], unisciPassaggi: [() => unisciPassaggi, v => { unisciPassaggi = v; }],
    prendiPiano: [() => prendiPiano, v => { prendiPiano = v; }], mettiPiano: [() => mettiPiano, v => { mettiPiano = v; }], numeriPiani: [() => numeriPiani, v => { numeriPiani = v; }], vistaPiano: [() => vistaPiano, v => { vistaPiano = v; }],
    nomePiano: [() => nomePiano, v => { nomePiano = v; }], scambiaPiano: [() => scambiaPiano, v => { scambiaPiano = v; }], lasciaScelte: [() => lasciaScelte, v => { lasciaScelte = v; }], vaiPiano: [() => vaiPiano, v => { vaiPiano = v; }],
    aggiungiPiano: [() => aggiungiPiano, v => { aggiungiPiano = v; }], pianoTogliibile: [() => pianoTogliibile, v => { pianoTogliibile = v; }], eliminaPiano: [() => eliminaPiano, v => { eliminaPiano = v; }], riempiPiani: [() => riempiPiani, v => { riempiPiani = v; }],
    disegnaSotto: [() => disegnaSotto, v => { disegnaSotto = v; }], misuraPiano: [() => misuraPiano, v => { misuraPiano = v; }], cambiaFormaPiano: [() => cambiaFormaPiano, v => { cambiaFormaPiano = v; }], validoPiano: [() => validoPiano, v => { validoPiano = v; }], uvttPiano: [() => uvttPiano, v => { uvttPiano = v; }],
    esaMotivo: [() => esaMotivo, v => { esaMotivo = v; }], esaCentro: [() => esaCentro, v => { esaCentro = v; }], esaDi: [() => esaDi, v => { esaDi = v; }], esaIn: [() => esaIn, v => { esaIn = v; }],
    sottoEsa: [() => sottoEsa, v => { sottoEsa = v; }], terA: [() => terA, v => { terA = v; }], esaMetti: [() => esaMetti, v => { esaMetti = v; }], esaPulisci: [() => esaPulisci, v => { esaPulisci = v; }],
    esaScopri: [() => esaScopri, v => { esaScopri = v; }], esaRitaglia: [() => esaRitaglia, v => { esaRitaglia = v; }], esaSposta: [() => esaSposta, v => { esaSposta = v; }],
    cambiaForma: [() => cambiaForma, v => { cambiaForma = v; }], esaPercorso: [() => esaPercorso, v => { esaPercorso = v; }], lineeEsa: [() => lineeEsa, v => { lineeEsa = v; }],
    disegnaEsagoni: [() => disegnaEsagoni, v => { disegnaEsagoni = v; }], velaAcqua: [() => velaAcqua, v => { velaAcqua = v; }],
    conPorteAperte: [() => conPorteAperte, v => { conPorteAperte = v; }],
    appiccica: [() => appiccica, v => { appiccica = v; }], scalaIntera: [() => scalaIntera, v => { scalaIntera = v; }], ingombro: [() => ingombro, v => { ingombro = v; }], incastra: [() => incastra, v => { incastra = v; }], spuntaAggancio: [() => spuntaAggancio, v => { spuntaAggancio = v; }],
    avvisaPergamena: [() => avvisaPergamena, v => { avvisaPergamena = v; }], scegliOggetto: [() => scegliOggetto, v => { scegliOggetto = v; }],
    programma: [() => programma, v => { programma = v; }], zonaLuce: [() => zonaLuce, v => { zonaLuce = v; }], conZona: [() => conZona, v => { conZona = v; }],
    nomeSel: [() => nomeSel, v => { nomeSel = v; }], gruppo: [() => gruppo, v => { gruppo = v; }], elementoSel: [() => elementoSel, v => { elementoSel = v; }], aggiungiScelta: [() => aggiungiScelta, v => { aggiungiScelta = v; }],
    trasla: [() => trasla, v => { trasla = v; }], elimina: [() => elimina, v => { elimina = v; }], freccia: [() => freccia, v => { freccia = v; }], preparaParete: [() => preparaParete, v => { preparaParete = v; }], muoviParete: [() => muoviParete, v => { muoviParete = v; }],
    coperto: [() => coperto, v => { coperto = v; }], portaSulMuro: [() => portaSulMuro, v => { portaSulMuro = v; }], eTetto: [() => eTetto, v => { eTetto = v; }], passoCursore: [() => passoCursore, v => { passoCursore = v; }],
    mostraValore: [() => mostraValore, v => { mostraValore = v; }], filtraOggetti: [() => filtraOggetti, v => { filtraOggetti = v; }], nuovaMappa: [() => nuovaMappa, v => { nuovaMappa = v; }],
    idTer: [() => idTer, v => { idTer = v; }], nuovo: [() => nuovo, v => { nuovo = v; }], punto: [() => punto, v => { punto = v; }], indietro: [() => indietro, v => { indietro = v; }],
    avanti: [() => avanti, v => { avanti = v; }], scrivi: [() => scrivi, v => { scrivi = v; }], chiaveScena: [() => chiaveScena, v => { chiaveScena = v; }], testoDi: [() => testoDi, v => { testoDi = v; }], mettiDoc: [() => mettiDoc, v => { mettiDoc = v; }], togliDoc: [() => togliDoc, v => { togliDoc = v; }], leggiScena: [() => leggiScena, v => { leggiScena = v; }], scene: [() => scene, v => { scene = v; }],
    documentoDi: [() => documentoDi, v => { documentoDi = v; }], passa: [() => passa, v => { passa = v; }], riempiScene: [() => riempiScene, v => { riempiScene = v; }], vuota: [() => vuota, v => { vuota = v; }], salvaAuto: [() => salvaAuto, v => { salvaAuto = v; }], valido: [() => valido, v => { valido = v; }],
    sfumatura: [() => sfumatura, v => { sfumatura = v; }], disegnaTerreno: [() => disegnaTerreno, v => { disegnaTerreno = v; }], terrenoACaselle: [() => terrenoACaselle, v => { terrenoACaselle = v; }], edificio: [() => edificio, v => { edificio = v; }],
    ombraPortata: [() => ombraPortata, v => { ombraPortata = v; }], appoggiata: [() => appoggiata, v => { appoggiata = v; }], disegnaOggetti: [() => disegnaOggetti, v => { disegnaOggetti = v; }], disegnaMuri: [() => disegnaMuri, v => { disegnaMuri = v; }], effettoLuci: [() => effettoLuci, v => { effettoLuci = v; }],
    disegnaMappa: [() => disegnaMappa, v => { disegnaMappa = v; }], ridisegna: [() => ridisegna, v => { ridisegna = v; }], prepara: [() => prepara, v => { prepara = v; }], unPezzo: [() => unPezzo, v => { unPezzo = v; }], disegnaPezzo: [() => disegnaPezzo, v => { disegnaPezzo = v; }], scalaPezzi: [() => scalaPezzi, v => { scalaPezzi = v; }], pezzoVicino: [() => pezzoVicino, v => { pezzoVicino = v; }], pezzoSotto: [() => pezzoSotto, v => { pezzoSotto = v; }], stendiPezzi: [() => stendiPezzi, v => { stendiPezzi = v; }], coperta: [() => coperta, v => { coperta = v; }], togliVelina: [() => togliVelina, v => { togliVelina = v; }], nitida: [() => nitida, v => { nitida = v; }], rifaiSotto: [() => rifaiSotto, v => { rifaiSotto = v; }], conOrlo: [() => conOrlo, v => { conOrlo = v; }], dentroVista: [() => dentroVista, v => { dentroVista = v; }], conFiltro: [() => conFiltro, v => { conFiltro = v; }], ombrata: [() => ombrata, v => { ombrata = v; }], sfumaImmagine: [() => sfumaImmagine, v => { sfumaImmagine = v; }], sfoca: [() => sfoca, v => { sfoca = v; }], aFuoco: [() => aFuoco, v => { aFuoco = v; }], filtraColori: [() => filtraColori, v => { filtraColori = v; }], scatta: [() => scatta, v => { scatta = v; }], visibile: [() => visibile, v => { visibile = v; }], tuttaNellaFoto: [() => tuttaNellaFoto, v => { tuttaNellaFoto = v; }], disegnaInMoto: [() => disegnaInMoto, v => { disegnaInMoto = v; }], chiaveSotto: [() => chiaveSotto, v => { chiaveSotto = v; }], tieniSotto: [() => tieniSotto, v => { tieniSotto = v; }], inSpostamento: [() => inSpostamento, v => { inSpostamento = v; }], mostraArea: [() => mostraArea, v => { mostraArea = v; }], fermata: [() => fermata, v => { fermata = v; }], evidenzia: [() => evidenzia, v => { evidenzia = v; }], anteprima: [() => anteprima, v => { anteprima = v; }],
    contenuto: [() => contenuto, v => { contenuto = v; }], risolviBordi: [() => risolviBordi, v => { risolviBordi = v; }], cambiaMisura: [() => cambiaMisura, v => { cambiaMisura = v; }], latoVicino: [() => latoVicino, v => { latoVicino = v; }],
    disegnaBordi: [() => disegnaBordi, v => { disegnaBordi = v; }], chiudiMenuArea: [() => chiudiMenuArea, v => { chiudiMenuArea = v; }], gruppiSparpaglia: [() => gruppiSparpaglia, v => { gruppiSparpaglia = v; }], sparpaglia: [() => sparpaglia, v => { sparpaglia = v; }],
    apriPannello: [() => apriPannello, v => { apriPannello = v; }], apriMenuGruppo: [() => apriMenuGruppo, v => { apriMenuGruppo = v; }], mettiPannello: [() => mettiPannello, v => { mettiPannello = v; }], riquadro: [() => riquadro, v => { riquadro = v; }], scegliNelRiquadro: [() => scegliNelRiquadro, v => { scegliNelRiquadro = v; }], tieniPremuto: [() => tieniPremuto, v => { tieniPremuto = v; }], lasciaPremuto: [() => lasciaPremuto, v => { lasciaPremuto = v; }], azioneArea: [() => azioneArea, v => { azioneArea = v; }], apriMenuArea: [() => apriMenuArea, v => { apriMenuArea = v; }], cambiaOgg: [() => cambiaOgg, v => { cambiaOgg = v; }], sposta: [() => sposta, v => { sposta = v; }],
    mostraLivello: [() => mostraLivello, v => { mostraLivello = v; }], apriMenuOgg: [() => apriMenuOgg, v => { apriMenuOgg = v; }], dipingi: [() => dipingi, v => { dipingi = v; }], dipingiFino: [() => dipingiFino, v => { dipingiFino = v; }], trova: [() => trova, v => { trova = v; }],
    pizzico: [() => pizzico, v => { pizzico = v; }], giu: [() => giu, v => { giu = v; }], posato: [() => posato, v => { posato = v; }], maniglie: [() => maniglie, v => { maniglie = v; }],
    maniglia: [() => maniglia, v => { maniglia = v; }], tiraManiglia: [() => tiraManiglia, v => { tiraManiglia = v; }], disegnaManiglie: [() => disegnaManiglie, v => { disegnaManiglie = v; }], applicaArea: [() => applicaArea, v => { applicaArea = v; }],
    livNuovo: [() => livNuovo, v => { livNuovo = v; }], muovi: [() => muovi, v => { muovi = v; }], su: [() => su, v => { su = v; }], rotella: [() => rotella, v => { rotella = v; }],
    tasto: [() => tasto, v => { tasto = v; }], muriTagliati: [() => muriTagliati, v => { muriTagliati = v; }], spPorta: [() => spPorta, v => { spPorta = v; }], campioniVie: [() => campioniVie, v => { campioniVie = v; }], suVia: [() => suVia, v => { suVia = v; }], immagineProgetto: [() => immagineProgetto, v => { immagineProgetto = v; }], uvtt: [() => uvtt, v => { uvtt = v; }],
    esporta: [() => esporta, v => { esporta = v; }], programmaVivo: [() => programmaVivo, v => { programmaVivo = v; }], applica: [() => applica, v => { applica = v; }], ricevi: [() => ricevi, v => { ricevi = v; }],
    fermoPerScelta: [() => fermoPerScelta, v => { fermoPerScelta = v; }], senzaMossi: [() => senzaMossi, v => { senzaMossi = v; }], mossoA: [() => mossoA, v => { mossoA = v; }], motoDi: [() => motoDi, v => { motoDi = v; }], velDi: [() => velDi, v => { velDi = v; }], muoviOggetti: [() => muoviOggetti, v => { muoviOggetti = v; }], disegnaMossi: [() => disegnaMossi, v => { disegnaMossi = v; }], mosse: [() => mosse, v => { mosse = v; }], figurina: [() => figurina, v => { figurina = v; }], quantoNotteDi: [() => quantoNotteDi, v => { quantoNotteDi = v; }], cambiaMoto: [() => cambiaMoto, v => { cambiaMoto = v; }],
    stradaDi: [() => stradaDi, v => { stradaDi = v; }], lungoStrada: [() => lungoStrada, v => { lungoStrada = v; }], sullaStrada: [() => sullaStrada, v => { sullaStrada = v; }], disegnaStrada: [() => disegnaStrada, v => { disegnaStrada = v; }], lisciaStrada: [() => lisciaStrada, v => { lisciaStrada = v; }], chiediStrada: [() => chiediStrada, v => { chiediStrada = v; }],
    orarioDi: [() => orarioDi, v => { orarioDi = v; }], alSecondo: [() => alSecondo, v => { alSecondo = v; }], postoSu: [() => postoSu, v => { postoSu = v; }], disegnaPuntiStrada: [() => disegnaPuntiStrada, v => { disegnaPuntiStrada = v; }], toccaStrada: [() => toccaStrada, v => { toccaStrada = v; }], apriMenuPunto: [() => apriMenuPunto, v => { apriMenuPunto = v; }],
    catalogoPronto: [() => catalogoPronto, v => { catalogoPronto = v; }], documentoSalvato: [() => documentoSalvato, v => { documentoSalvato = v; }], notteDoc: [() => notteDoc, v => { notteDoc = v; }], segnaAtmosfera: [() => segnaAtmosfera, v => { segnaAtmosfera = v; }], conDocumento: [() => conDocumento, v => { conDocumento = v; }], ora: [() => ora, v => { ora = v; }],
    giroCopie: [() => giroCopie, v => { giroCopie = v; }], avviaCopie: [() => avviaCopie, v => { avviaCopie = v; }], apriCopie: [() => apriCopie, v => { apriCopie = v; }], ripristina: [() => ripristina, v => { ripristina = v; }],
    salvaCampagna: [() => salvaCampagna, v => { salvaCampagna = v; }], nelBackup: [() => nelBackup, v => { nelBackup = v; }], inFinestra: [() => inFinestra, v => { inFinestra = v; }], avviso: [() => avviso, v => { avviso = v; }],
    leggiProgetto: [() => leggiProgetto, v => { leggiProgetto = v; }], dbFai: [() => dbFai, v => { dbFai = v; }], caricaMiei: [() => caricaMiei, v => { caricaMiei = v; }], salvaMio: [() => salvaMio, v => { salvaMio = v; }],
    viaSfondo: [() => viaSfondo, v => { viaSfondo = v; }], importaImmagini: [() => importaImmagini, v => { importaImmagini = v; }], larghezzaMia: [() => larghezzaMia, v => { larghezzaMia = v; }], eliminaMio: [() => eliminaMio, v => { eliminaMio = v; }],
    el: [() => el, v => { el = v; }], chiudiMenuFile: [() => chiudiMenuFile, v => { chiudiMenuFile = v; }], riempiLivelli: [() => riempiLivelli, v => { riempiLivelli = v; }], aggiornaUI: [() => aggiornaUI, v => { aggiornaUI = v; }],
    costruisci: [() => costruisci, v => { costruisci = v; }], preparaSezioni: [() => preparaSezioni, v => { preparaSezioni = v; }], riempiTerreni: [() => riempiTerreni, v => { riempiTerreni = v; }], riempiOggetti: [() => riempiOggetti, v => { riempiOggetti = v; }],
    ridimensiona: [() => ridimensiona, v => { ridimensiona = v; }], caricaCatalogo: [() => caricaCatalogo, v => { caricaCatalogo = v; }], adatta: [() => adatta, v => { adatta = v; }], apriEditor: [() => apriEditor, v => { apriEditor = v; }],
    chiudi: [() => chiudi, v => { chiudi = v; }], colTerreno: [() => colTerreno, v => { colTerreno = v; }], texDi: [() => texDi, v => { texDi = v; }], cerchio: [() => cerchio, v => { cerchio = v; }],
    rett: [() => rett, v => { rett = v; }], immagine: [() => immagine, v => { immagine = v; }], dipinto: [() => dipinto, v => { dipinto = v; }], clona: [() => clona, v => { clona = v; }], hash: [() => hash, v => { hash = v; }],
    eSentiero: [() => eSentiero, v => { eSentiero = v; }], aCaselle: [() => aCaselle, v => { aCaselle = v; }], eLiquido: [() => eLiquido, v => { eLiquido = v; }], tetto: [() => tetto, v => { tetto = v; }],
    tondo: [() => tondo, v => { tondo = v; }], liv: [() => liv, v => { liv = v; }], nascosto: [() => nascosto, v => { nascosto = v; }], inOrdine: [() => inOrdine, v => { inOrdine = v; }],
    larghezza: [() => larghezza, v => { larghezza = v; }], cursoreLato: [() => cursoreLato, v => { cursoreLato = v; }], metLivello: [() => metLivello, v => { metLivello = v; }], inCaselle: [() => inCaselle, v => { inCaselle = v; }],
    passo: [() => passo, v => { passo = v; }], vertice: [() => vertice, v => { vertice = v; }], distSeg: [() => distSeg, v => { distSeg = v; }], scarica: [() => scarica, v => { scarica = v; }],
    nomeFile: [() => nomeFile, v => { nomeFile = v; }], apri: [() => apri, v => { apri = v; }], fileUvtt: [() => fileUvtt, v => { fileUvtt = v; }], emetti: [() => emetti, v => { emetti = v; }], areaCambiata: [() => areaCambiata, v => { areaCambiata = v; }], conIcona: [() => conIcona, v => { conIcona = v; }], titoloGruppo: [() => titoloGruppo, v => { titoloGruppo = v; }], aggiornaGruppi: [() => aggiornaGruppi, v => { aggiornaGruppi = v; }],
    larghezzaPannello: [() => larghezzaPannello, v => { larghezzaPannello = v; }], mostraPannello: [() => mostraPannello, v => { mostraPannello = v; }], maniglionePannello: [() => maniglionePannello, v => { maniglionePannello = v; }], primaSezione: [() => primaSezione, v => { primaSezione = v; }],
    leggiNumero: [() => leggiNumero, v => { leggiNumero = v; }],
    tavolo: [() => tavolo, v => { tavolo = v; }], copie: [() => copie, v => { copie = v; }], copia: [() => copia, v => { copia = v; }], dbApri: [() => dbApri, v => { dbApri = v; }],
    lumiDi: [() => lumiDi, v => { lumiDi = v; }], sagomina: [() => sagomina, v => { sagomina = v; }], scelteMie: [() => scelteMie, v => { scelteMie = v; }], comeAsset: [() => comeAsset, v => { comeAsset = v; }],
    nomeAltezza: [() => nomeAltezza, v => { nomeAltezza = v; }], quantaLuce: [() => quantaLuce, v => { quantaLuce = v; }], mioCambiato: [() => mioCambiato, v => { mioCambiato = v; }], disegnaPunti: [() => disegnaPunti, v => { disegnaPunti = v; }], rifaiMio: [() => rifaiMio, v => { rifaiMio = v; }], riempiMio: [() => riempiMio, v => { riempiMio = v; }], anelliLuce: [() => anelliLuce, v => { anelliLuce = v; }],
    voceMia: [() => voceMia, v => { voceMia = v; }], apriImg: [() => apriImg, v => { apriImg = v; }], ico: [() => ico, v => { ico = v; }], bottone: [() => bottone, v => { bottone = v; }],
    leggiSezioni: [() => leggiSezioni, v => { leggiSezioni = v; }], sezioneAperta: [() => sezioneAperta, v => { sezioneAperta = v; }], ricordaSezione: [() => ricordaSezione, v => { ricordaSezione = v; }], acceso: [() => acceso, v => { acceso = v; }],
    mostra: [() => mostra, v => { mostra = v; }],
    oltre: [() => oltre, v => { oltre = v; }],
    datiImmagine: [() => datiImmagine, v => { datiImmagine = v; }], disegnaPer: [() => disegnaPer, v => { disegnaPer = v; }], disegnaGriglia: [() => disegnaGriglia, v => { disegnaGriglia = v; }], conGriglia: [() => conGriglia, v => { conGriglia = v; }],
    zoomMinimo: [() => zoomMinimo, v => { zoomMinimo = v; }],
    immagineDi: [() => immagineDi, v => { immagineDi = v; }], tettoDi: [() => tettoDi, v => { tettoDi = v; }], muriCase: [() => muriCase, v => { muriCase = v; }], nellaCasa: [() => nellaCasa, v => { nellaCasa = v; }], angoloCasa: [() => angoloCasa, v => { angoloCasa = v; }], drittoDa: [() => drittoDa, v => { drittoDa = v; }], faiCasa: [() => faiCasa, v => { faiCasa = v; }], chiudiCasa: [() => chiudiCasa, v => { chiudiCasa = v; }], toglieAngolo: [() => toglieAngolo, v => { toglieAngolo = v; }], puntoCasa: [() => puntoCasa, v => { puntoCasa = v; }], disegnaBozza: [() => disegnaBozza, v => { disegnaBozza = v; }], composizione: [() => composizione, v => { composizione = v; }], pesca: [() => pesca, v => { pesca = v; }], spargi: [() => spargi, v => { spargi = v; }], vestiOgg: [() => vestiOgg, v => { vestiOgg = v; }], sceltaVeste: [() => sceltaVeste, v => { sceltaVeste = v; }],
    miniatura: [() => miniatura, v => { miniatura = v; }],
    unisciStrade: [() => unisciStrade, v => { unisciStrade = v; }],
    percorso: [() => percorso, v => { percorso = v; }], puntiLinea: [() => puntiLinea, v => { puntiLinea = v; }], tiraPunto: [() => tiraPunto, v => { tiraPunto = v; }], infittisci: [() => infittisci, v => { infittisci = v; }], rovescia: [() => rovescia, v => { rovescia = v; }],
    eVano: [() => eVano, v => { eVano = v; }], forma: [() => forma, v => { forma = v; }], mosso: [() => mosso, v => { mosso = v; }], disegnaDungeon: [() => disegnaDungeon, v => { disegnaDungeon = v; }], dipingiDungeon: [() => dipingiDungeon, v => { dipingiDungeon = v; }], muriDalContorno: [() => muriDalContorno, v => { muriDalContorno = v; }], interpreta: [() => interpreta, v => { interpreta = v; }], arreda: [() => arreda, v => { arreda = v; }], mettiTrappola: [() => mettiTrappola, v => { mettiTrappola = v; }], inForma: [() => inForma, v => { inForma = v; }], segniSegreti: [() => segniSegreti, v => { segniSegreti = v; }], nuovoPavimento: [() => nuovoPavimento, v => { nuovoPavimento = v; }],
    sole: [() => sole, v => { sole = v; }], tetti: [() => tetti, v => { tetti = v; }], alChiuso: [() => alChiuso, v => { alChiuso = v; }], tieni: [() => tieni, v => { tieni = v; }], altezza: [() => altezza, v => { altezza = v; }], oggettiAlti: [() => oggettiAlti, v => { oggettiAlti = v; }], schiarisciVicino: [() => schiarisciVicino, v => { schiarisciVicino = v; }], luceFiamme: [() => luceFiamme, v => { luceFiamme = v; }], copertiDa: [() => copertiDa, v => { copertiDa = v; }], stendiSagoma: [() => stendiSagoma, v => { stendiSagoma = v; }], togliIlSole: [() => togliIlSole, v => { togliIlSole = v; }], disegnaZone: [() => disegnaZone, v => { disegnaZone = v; }], zonaScelta: [() => zonaScelta, v => { zonaScelta = v; }], cambiaSole: [() => cambiaSole, v => { cambiaSole = v; }],
    parete: [() => parete, v => { parete = v; }], solco: [() => solco, v => { solco = v; }], trama: [() => trama, v => { trama = v; }],
    ricolora: [() => ricolora, v => { ricolora = v; }], lungoCurva: [() => lungoCurva, v => { lungoCurva = v; }], posa: [() => posa, v => { posa = v; }], massi: [() => massi, v => { massi = v; }], ciuffi: [() => ciuffi, v => { ciuffi = v; }], disegnaTracciati: [() => disegnaTracciati, v => { disegnaTracciati = v; }], ponti: [() => ponti, v => { ponti = v; }], ombreMuri: [() => ombreMuri, v => { ombreMuri = v; }], tela: [() => tela, v => { tela = v; }], aTerra: [() => aTerra, v => { aTerra = v; }], caricaPacchetti: [() => caricaPacchetti, v => { caricaPacchetti = v; }], muroFra: [() => muroFra, v => { muroFra = v; }], luceDi: [() => luceDi, v => { luceDi = v; }], eFiamma: [() => eFiamma, v => { eFiamma = v; }], quantoNotte: [() => quantoNotte, v => { quantoNotte = v; }], fuochi: [() => fuochi, v => { fuochi = v; }], chiusi: [() => chiusi, v => { chiusi = v; }], ombreDi: [() => ombreDi, v => { ombreDi = v; }], versoOmbra: [() => versoOmbra, v => { versoOmbra = v; }], ombraDeiMuri: [() => ombraDeiMuri, v => { ombraDeiMuri = v; }], sagomaMuri: [() => sagomaMuri, v => { sagomaMuri = v; }], fermaOmbra: [() => fermaOmbra, v => { fermaOmbra = v; }], sagomaMobili: [() => sagomaMobili, v => { sagomaMobili = v; }], stendiOmbra: [() => stendiOmbra, v => { stendiOmbra = v; }], mobile: [() => mobile, v => { mobile = v; }], oggettiATerra: [() => oggettiATerra, v => { oggettiATerra = v; }], assiDiLegno: [() => assiDiLegno, v => { assiDiLegno = v; }], ombraDiffusa: [() => ombraDiffusa, v => { ombraDiffusa = v; }], atmosfera: [() => atmosfera, v => { atmosfera = v; }], tracciato: [() => tracciato, v => { tracciato = v; }], cambiaLinea: [() => cambiaLinea, v => { cambiaLinea = v; }], cambiaTracciato: [() => cambiaTracciato, v => { cambiaTracciato = v; }], eliminaLinea: [() => eliminaLinea, v => { eliminaLinea = v; }], cambiaAtmosfera: [() => cambiaAtmosfera, v => { cambiaAtmosfera = v; }], cursore: [() => cursore, v => { cursore = v; }],
    spostato: [() => spostato, v => { spostato = v; }], duplica: [() => duplica, v => { duplica = v; }], dallArea: [() => dallArea, v => { dallArea = v; }], copiaAppunti: [() => copiaAppunti, v => { copiaAppunti = v; }], incollaArea: [() => incollaArea, v => { incollaArea = v; }], incolla: [() => incolla, v => { incolla = v; }], duplicaArea: [() => duplicaArea, v => { duplicaArea = v; }], riempiSagoma: [() => riempiSagoma, v => { riempiSagoma = v; }], nuovoOggetto: [() => nuovoOggetto, v => { nuovoOggetto = v; }], semina: [() => semina, v => { semina = v; }], lista: [() => lista, v => { lista = v; }], chiaveSel: [() => chiaveSel, v => { chiaveSel = v; }],
    curva: [() => curva, v => { curva = v; }], disegnaScogliere: [() => disegnaScogliere, v => { disegnaScogliere = v; }], disegnaMuriSpessi: [() => disegnaMuriSpessi, v => { disegnaMuriSpessi = v; }], muriDellaPorta: [() => muriDellaPorta, v => { muriDellaPorta = v; }], spessoreSotto: [() => spessoreSotto, v => { spessoreSotto = v; }], muroNuovo: [() => muroNuovo, v => { muroNuovo = v; }], scogliera: [() => scogliera, v => { scogliera = v; }], muroScelto: [() => muroScelto, v => { muroScelto = v; }], cambiaDislivello: [() => cambiaDislivello, v => { cambiaDislivello = v; }], vestiMuro: [() => vestiMuro, v => { vestiMuro = v; }], cambiaMuro: [() => cambiaMuro, v => { cambiaMuro = v; }], tuttiIMuri: [() => tuttiIMuri, v => { tuttiIMuri = v; }], riempiMuriDislivelli: [() => riempiMuriDislivelli, v => { riempiMuriDislivelli = v; }],
  };
  let stato = {
    P: [() => P, v => { P = v; }], D: [() => D, v => { D = v; }], strum: [() => strum, v => { strum = v; }], terr: [() => terr, v => { terr = v; }],
    oggId: [() => oggId, v => { oggId = v; }], vista: [() => vista, v => { vista = v; }], sel: [() => sel, v => { sel = v; }], areaSel: [() => areaSel, v => { areaSel = v; }],
    radice: [() => radice, v => { radice = v; }], cv: [() => cv, v => { cv = v; }], livOra: [() => livOra, v => { livOra = v; }], pennelloDim: [() => pennelloDim, v => { pennelloDim = v; }],
    luceCol: [() => luceCol, v => { luceCol = v; }], raggio: [() => raggio, v => { raggio = v; }], vivo: [() => vivo, v => { vivo = v; }], PV: [() => PV, v => { PV = v; }],
    trascina: [() => trascina, v => { trascina = v; }], appunti: [() => appunti, v => { appunti = v; }],
  };
  let interni = {
    finestra: FINESTRA, documento: document,
    TERRENI, INTERE, STRUMENTI, GRUPPI_STRUM, OGG, INTERNI, RILIEVI, EDIF, DIPINTI, LIVELLI, LINEE, ROCCE, ATMOSFERE, FORME, via, zona, dun, MATERIALI, TINTE_MURO, disl, muro, fila, TETTI, SENTIERI, SU_AREA, catalogo, terreniCat, immagini, ICO, SEZIONI, api,
    get: n => funzioni[n] && funzioni[n][0](), set: (n, v) => { if (!funzioni[n]) return false; toccato = true; funzioni[n][1](v); return true; }, nomi: () => Object.keys(funzioni),
    stato: Object.defineProperties({}, Object.fromEntries(Object.entries(stato).map(([k, [leggi, metti]]) => [k, { enumerable: true, get: leggi, set: metti }]))),
    /** rifà l'interfaccia (dopo aver aggiunto strumenti, terreni o oggetti) */
    ricostruisci() { if (!radice) return; const aperto = !radice.hidden; if (api.gen) api.gen.chiudi(); radice.remove(); radice = null; cv = null; api.gen = null; PV = null; hook = null; sopra = null; if (aperto) apriEditor(); }
  };
  window.LibreMapMaker = { ora: (id, n) => ora(id, n), notteDoc: id => notteDoc(id), segnaAtmosfera: (id, a, g) => segnaAtmosfera(id, a, g), apri: () => apriEditor(), vai: id => passa(id),
    scene: () => ({ attuale: cur ? cur.id : null, lista: scenes.map(s => ({ id: s.id, nome: s.name, sua: !!(s.bg && !s.mm) })) }), chiudi: () => chiudi(), applica: (testo, opz) => ricevi(testo, opz), interni };
  // nella finestra a parte i plugin stanno nel tavolo: gli si presentano questi interni
  if (FINESTRA) { try { const stacca = window.opener.LIBRE.registry.addTarget(interni); addEventListener('pagehide', () => stacca()); } catch { } }
  if (FINESTRA) addEventListener('pagehide', () => { if (radice && !radice.hidden) { scrivi(); copia('chiusura'); } });

  // Acceso di default: si nasconde da Impostazioni › Map maker; vale per questo dispositivo ('0' = nascosto da qui).
  const CHIAVE_ON = 'libre-map-maker-attivo';
  let acceso = () => { try { return localStorage.getItem(CHIAVE_ON) !== '0'; } catch { return true; } };
  const voce = document.getElementById('sceneMapMaker');
  const ckAcceso = document.getElementById('mapMakerCk');
  let mostra = () => { if (voce) voce.hidden = !acceso(); if (!acceso() && !FINESTRA) chiudi(); };
  if (voce) voce.addEventListener('click', () => apriEditor());
  if (ckAcceso) {
    ckAcceso.checked = acceso();
    ckAcceso.addEventListener('change', () => { try { localStorage.setItem(CHIAVE_ON, ckAcceso.checked ? '1' : '0'); } catch {} mostra(); });
  }
  mostra();
})();
