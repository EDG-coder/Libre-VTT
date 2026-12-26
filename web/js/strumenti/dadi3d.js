// ---------- Dadi 3D: l'animazione dei dadi che rotolano e si fermano sul risultato ----------
// Solo scena: il risultato lo ha già deciso il generatore di sempre (in rete il server) e arriva dentro al
// messaggio del tiro (rolls). Qui si disegnano dadi che rotolano e si fermano con la faccia giusta in vista;
// non si tira niente e non si manda niente in rete. Niente librerie: poliedri disegnati a mano su un canvas
// (proiezione ortogonale, facce piatte, un solo canvas sopra al tavolo che non prende i clic).
// d4, d6, d8, d10, d12, d20 e d100 (due d10) hanno la loro forma; gli altri dadi (d3, d7…) sono un d20 con i numeri
// che servono. Rispetta «movimento ridotto» (i dadi compaiono già fermi), è invisibile ai lettori di schermo
// (il risultato resta nella chat e nel riquadro in alto, che li leggono già) e si spegne dal vassoio dei dadi.
(function () {
  const PHI = (1 + Math.sqrt(5)) / 2;
  const PREF = 'libre-dadi3d';
  const leggiPref = () => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch { return {}; } };
  const scriviPref = p => { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch {} };
  const pref = Object.assign({ miei: false, altri: true, modelli: false, scelte: {}, senzaNumeri: {}, corr: {} }, leggiPref());

  // ---------- geometria ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  /** Dai soli vertici di un solido convesso ricava le facce (i vertici sullo stesso piano), in ordine attorno al centro. */
  function facce(vs) {
    const out = [], visti = new Set();
    const n = vs.length, EPS = 1e-5;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      let nr = cross(sub(vs[j], vs[i]), sub(vs[k], vs[i]));
      if (len(nr) < 1e-9) continue;
      nr = norm(nr);
      let su = 0, sotto = 0;
      for (let q = 0; q < n; q++) { const d = dot(nr, sub(vs[q], vs[i])); if (d > EPS) su++; else if (d < -EPS) sotto++; }
      if (su && sotto) continue;
      if (su) nr = [-nr[0], -nr[1], -nr[2]];                       // la normale punta fuori
      const d0 = dot(nr, vs[i]);
      const idx = []; for (let q = 0; q < n; q++) if (Math.abs(dot(nr, vs[q]) - d0) < EPS) idx.push(q);
      const chiave = idx.join(',');
      if (visti.has(chiave)) continue;
      visti.add(chiave);
      const c = [0, 0, 0]; for (const q of idx) { c[0] += vs[q][0]; c[1] += vs[q][1]; c[2] += vs[q][2]; }
      c[0] /= idx.length; c[1] /= idx.length; c[2] /= idx.length;
      // su = il vertice più lontano dal centro della faccia (la punta di un triangolo, la cima di un aquilone)
      let lontano = idx[0]; for (const q of idx) if (len(sub(vs[q], c)) > len(sub(vs[lontano], c)) + 1e-6) lontano = q;
      let u0 = norm(sub(vs[lontano], c));
      // un quadrato (la faccia del d6) ha il numero dritto, non sulla punta
      if (idx.length === 4 && idx.every(q => Math.abs(len(sub(vs[q], c)) - len(sub(vs[idx[0]], c))) < 1e-4)) {
        const a = vs[idx[0]], b = vs[idx.slice(1).sort((x, y) => len(sub(vs[x], a)) - len(sub(vs[y], a)))[0]];     // un vertice vicino: l'altra estremità di un lato
        const m = [(a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1], (a[2] + b[2]) / 2 - c[2]];
        if (len(m) > 1e-6) u0 = norm(m);
      }
      const r0 = cross(u0, nr);
      const ang = q => Math.atan2(dot(sub(vs[q], c), u0), dot(sub(vs[q], c), r0));
      idx.sort((a, b) => ang(a) - ang(b));
      // la faccia vista da fuori deve girare in senso antiorario nel piano (r, u)
      let inr = Infinity;
      for (let a = 0; a < idx.length; a++) {
        const p = vs[idx[a]], q = vs[idx[(a + 1) % idx.length]];
        const e = norm(sub(q, p)), w = sub(c, p);
        inr = Math.min(inr, len(sub(w, [e[0] * dot(w, e), e[1] * dot(w, e), e[2] * dot(w, e)])));
      }
      out.push({ n: nr, c, u: u0, r: r0, v: idx.map(q => vs[q]), inr });
    }
    return out;
  }
  const perm = (a, f) => { const o = []; for (const x of a) for (const y of f(x)) o.push(y); return o; };
  const segni = [-1, 1];
  const FORME = {
    4: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
    6: () => perm(segni, x => perm(segni, y => segni.map(z => [x, y, z]))),
    8: () => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
    12: () => {
      const v = [], a = 1 / PHI;
      for (const x of segni) for (const y of segni) for (const z of segni) v.push([x, y, z]);
      for (const y of segni) for (const z of segni) { v.push([0, y * a, z * PHI]); v.push([y * a, z * PHI, 0]); v.push([z * PHI, 0, y * a]); }
      return v;
    },
    20: () => {
      const v = [];
      for (const y of segni) for (const z of segni) { v.push([0, y, z * PHI]); v.push([y, z * PHI, 0]); v.push([z * PHI, 0, y]); }
      return v;
    },
    10: () => {                                                     // trapezoedro pentagonale: 10 facce a aquilone
      const c = Math.cos(Math.PI / 5), a = 0.11, h = a * (1 + c) / (1 - c), v = [[0, 0, h], [0, 0, -h]];
      for (let k = 0; k < 10; k++) { const t = k * Math.PI / 5; v.push([Math.cos(t), Math.sin(t), k % 2 ? -a : a]); }
      return v;
    },
  };
  const cache = {};
  function forma(n) {
    if (cache[n]) return cache[n];
    const vs = FORME[n]();
    const R = Math.max(...vs.map(len));
    const fs = facce(vs.map(v => [v[0] / R, v[1] / R, v[2] / R]));
    // facce opposte (un dado ben fatto ha somme uguali sui lati opposti)
    const op = fs.map((f, i) => fs.findIndex((g, j) => j !== i && dot(f.n, g.n) < -0.999));
    return (cache[n] = { fs, op });
  }
  /** Un'etichetta per faccia; le facce opposte hanno somma costante. */
  function etichette(sagoma, valori) {
    const { fs, op } = sagoma, out = new Array(fs.length).fill(''), N = fs.length;
    let k = 0;
    for (let i = 0; i < N; i++) {
      if (out[i] !== '') continue;
      if (op[i] < 0) { out[i] = valori[i]; continue; }
      out[i] = valori[k]; out[op[i]] = valori[N - 1 - k]; k++;
    }
    return out;
  }
  const seq = (da, a) => { const o = []; for (let i = da; i <= a; i++) o.push(String(i)); return o; };

  // ---------- un dado: forma, etichette, faccia da portare davanti ----------
  const COLORI = { 4: [96, 189, 99], 6: [212, 78, 78], 8: [82, 142, 230], 10: [150, 104, 220], 12: [225, 160, 56], 20: [92, 70, 150], 100: [150, 104, 220], 0: [70, 70, 90] };
  function nuovoDado(facceN, valore, setId) {
    let tipo = [4, 6, 8, 10, 12, 20].includes(facceN) ? facceN : (facceN === 100 ? 100 : 0);
    let sagoma, lab, bersaglio, extra = null, colore;
    const rnd = n => 1 + Math.floor(Math.random() * n);
    if (tipo === 100) {                                              // due d10: decine e unità
      const dec = Math.floor(valore / 10) % 10, uni = valore % 10;
      sagoma = forma(10);
      lab = etichette(sagoma, seq(0, 9));
      bersaglio = lab.indexOf(String(uni));
      extra = { sagoma, lab: etichette(sagoma, seq(0, 9).map(x => (x === '0' ? '00' : x + '0'))), bersaglio: null };
      extra.bersaglio = extra.lab.indexOf(dec === 0 ? '00' : dec + '0');
      colore = COLORI[100];
    } else if (tipo) {
      sagoma = forma(tipo);
      lab = etichette(sagoma, tipo === 10 ? seq(1, 10) : seq(1, tipo));
      bersaglio = lab.indexOf(String(valore));
      colore = COLORI[tipo];
    } else {                                                         // un dado che non c'è nel set: un d20 con i numeri giusti
      sagoma = forma(20);
      lab = sagoma.fs.map(() => String(rnd(Math.max(2, Math.min(facceN, 999)))));
      bersaglio = Math.floor(Math.random() * lab.length);
      lab[bersaglio] = String(valore);
      colore = COLORI[0];
    }
    if (bersaglio < 0) bersaglio = 0;
    const modTipo = tipo === 100 ? 10 : tipo || 20;                  // il modello personalizzato da usare (il d100 sono due d10)
    // numeri corretti a mano su un modello: solo le facce toccate cambiano, le altre restano come le ha dedotte il VTT
    const corr = Modelli.corrScelta(modTipo, setId);
    const mk = (s, l, b, ofs) => {
      if (corr) {
        const t = l[b];
        l = l.map((x, p) => { const o = corr.ov[corr.abbina[p]]; if (o == null) return x; return tipo === 100 ? (ofs ? (o === '10' ? '00' : o + '0') : (o === '10' ? '0' : o)) : o; });
        const i = l.indexOf(t); if (i >= 0) b = i;
      }
      return { sagoma: s, lab: l, bersaglio: b, colore, ofs, modTipo };
    };
    const corpi = [mk(sagoma, lab, bersaglio, 0)];
    if (extra) corpi.push(mk(extra.sagoma, extra.lab, extra.bersaglio, 1));
    return corpi;
  }

  // ---------- matrici 3x3 ----------
  const mul = (A, B) => { const C = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i * 3 + j] += A[i * 3 + k] * B[k * 3 + j]; return C; };
  const ap = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  function asse(a, t) {
    const [x, y, z] = a, c = Math.cos(t), s = Math.sin(t), k = 1 - c;
    return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  }
  /** Rotazione che porta la faccia verso chi guarda, con il numero dritto. */
  const verso = f => [f.r[0], f.r[1], f.r[2], f.u[0], f.u[1], f.u[2], f.n[0], f.n[1], f.n[2]];

  // ---------- dadi con un modello 3D personalizzato (.glb) ----------
  // Il motore (three.js, lib/dadi-modelli/) si carica solo quando c'è un modello e la casella è accesa; se il
  // dispositivo non lo regge si torna ai dadi di sempre e chi ha il problema lo legge in chat (solo lui).
  const Modelli = {
    fonti: new Map(),          // id -> { buf, nome }: i modelli disponibili (plugin, file salvato nel browser, master)
    dadi: {},                  // tipo -> { dado, ab, id }
    avvisi: [],
    motore: null, vista: null, glCanvas: null, stato: 'spento', avvisato: false, ver: 0,
    // acceso dalla casella, oppure da un modello che il master ha mandato e questo giocatore ha accettato
    voluto() { return !!pref.modelli || [...this.fonti.values()].some(f => f.daMaster); },
    attivo() { return this.voluto() && this.fonti.size > 0 && this.stato !== 'errore'; },
    /** Il dado da usare per un tipo: quello scelto nel vassoio («standard» = di serie), o il più recente che c'è. */
    per(tipo) {
      return this.vista ? this.sceltoDi(tipo) : null;
    },
    /** Per il vassoio: i tipi con almeno un modello, e i set fra cui scegliere. */
    scelte() {
      return Object.keys(this.dadi).map(Number).sort((a, b) => a - b).map(t => ({ tipo: t, set: this.dadi[t].map(x => ({ id: x.id, nome: x.nome })), scelto: this.dadi[t].length ? (pref.scelte && pref.scelte[t]) || '' : '' }));
    },
    /** Un set con i numeri già scritti o incisi sul modello: si può togliere il numero digitale che il VTT ci disegna sopra. */
    /** La correzione dei numeri per il set scelto (o per setId): { ov: faccia del modello -> numero, abbina }, o null. */
    corrScelta(tipo, setId) {
      const e = setId === undefined ? this.sceltoDi(tipo) : (this.dadi[tipo] || []).find(x => x.id === setId);
      let ov = e && pref.corr && pref.corr[e.id + '|' + tipo]; if (Array.isArray(ov)) ov = null;     // le correzioni della prima versione (una lista) non valgono più
      return ov && Object.keys(ov).length ? { ov, abbina: e.ab.abbina } : null;
    },
    sceltoDi(tipo) {
      if (!this.attivo()) return null;
      const l = this.dadi[tipo]; if (!l || !l.length) return null;
      const c = pref.scelte && pref.scelte[tipo];
      if (c === 'std') return null;
      return l.find(x => x.id === c) || l[l.length - 1];
    },
    _apDado(tipo, id, senza) {
      const chiave = tipo + '|' + id + '|' + (this.senzaNumeri(id) || senza ? 1 : 0) + '|' + JSON.stringify((pref.corr && pref.corr[id + '|' + tipo]) || 0);
      let c = this._ap.get(chiave);
      if (!c) { c = Object.assign({}, nuovoDado(tipo, 1, id)[0]); this._ap.set(chiave, c); }
      return c;
    },
    _azzera() { this._ap.clear(); if (this._apVista) this._apVista.pulisci(); },
    /** Facce del modello che si vedono nell'anteprima grande: posizione sul canvas e numero che il VTT crede sia. */
    facceVisibili(tipo, id, w, h, rot) {
      const e = (this.dadi[tipo] || []).find(x => x.id === id); if (!e) return [];
      const c = this._apDado(tipo, id), M = mul(asse([1, 0, 0], rot.pitch), asse([0, 1, 0], rot.yaw)), S = Math.min(w, h) * 0.4, R = e.ab.R;
      const Q = mul(M, [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]);
      const ap = v => [Q[0] * v[0] + Q[1] * v[1] + Q[2] * v[2], Q[3] * v[0] + Q[4] * v[1] + Q[5] * v[2], Q[6] * v[0] + Q[7] * v[1] + Q[8] * v[2]];
      const out = [];
      if (tipo === 4 && c.sagoma.fs.length === 4 && this.motore && this.motore.vertici4) {
        // d4: si correggono le punte; una punta ha lo stesso numero su tutte le facce che la toccano
        const pv = this.motore.vertici4(c.sagoma), per = new Map();
        c.sagoma.fs.forEach((fs, p) => {
          const mf = e.dado.facce[e.ab.abbina[p]]; if (!mf) return;
          const nz = ap(mf.n)[2]; if (nz < 0.05) return;
          fs.v.forEach((vs, q) => {
            const j = pv[p][q];
            const dm = [vs[0] - fs.c[0], vs[1] - fs.c[1], vs[2] - fs.c[2]];
            const dmm = [R[0] * dm[0] + R[1] * dm[1] + R[2] * dm[2], R[3] * dm[0] + R[4] * dm[1] + R[5] * dm[2], R[6] * dm[0] + R[7] * dm[1] + R[8] * dm[2]];
            const q3 = ap([mf.c[0] + dmm[0] * 0.58, mf.c[1] + dmm[1] * 0.58, mf.c[2] + dmm[2] * 0.58]);
            const vecchio = per.get(j);
            if (!vecchio || nz > vecchio.nz) per.set(j, { nz, k: e.ab.abbina[j], x: w / 2 + q3[0] * S, y: h / 2 - q3[1] * S, num: c.lab[j] });
          });
        });
        for (const v of per.values()) out.push({ k: v.k, x: v.x, y: v.y, num: v.num });
        return out;
      }
      e.dado.facce.forEach((f, k) => {
        const n = ap(f.n); if (n[2] < 0.2) return;
        const q = ap(f.c), p = e.ab.abbina.indexOf(k);
        out.push({ k, x: w / 2 + q[0] * S, y: h / 2 - q[1] * S, num: p >= 0 ? c.lab[p] : '' });
      });
      return out;
    },
    /** «Questa faccia del modello è il numero txt». Tocca solo quella faccia (e, se chiesto, la sua opposta). */
    assegna(tipo, id, k, txt, opposta) {
      const e = (this.dadi[tipo] || []).find(x => x.id === id); if (!e) return false;
      txt = String(txt).trim(); if (tipo === 10 && txt === '0') txt = '10';
      const n = +txt, max = tipo || 20;
      if (!/^\d{1,3}$/.test(txt) || n < 1 || n > max) return false;
      const p = e.ab.abbina.indexOf(k); if (p < 0) return false;
      const prec = pref.corr && pref.corr[id + '|' + tipo], ov = Object.assign({}, Array.isArray(prec) ? null : prec); ov[k] = String(n);
      const po = forma(tipo).op[p];
      if (opposta && tipo !== 4 && po >= 0) { const ko = e.ab.abbina[po]; if (ko != null) ov[ko] = String(tipo + 1 - n); }
      pref.corr = Object.assign({}, pref.corr, { [id + '|' + tipo]: ov }); scriviPref(pref); this._azzera();
      return true;
    },
    /** Numeri che si ripetono o che mancano, con le correzioni fatte (per avvisare chi corregge). */
    controlloNumeri(tipo, id) {
      const c = this._apDado(tipo, id), conta = {}, doppi = [], mancano = [];
      for (const x of c.lab) conta[x] = (conta[x] || 0) + 1;
      for (let n = 1; n <= (tipo || 20); n++) { const t = String(n); if (!conta[t]) mancano.push(t); else if (conta[t] > 1) doppi.push(t); }
      return { doppi, mancano };
    },
    /** Porta su un set i numeri già sistemati su un altro (stesso modello, magari rifatto o alleggerito): faccia per faccia, per direzione. */
    copiaNumeri(tipo, daId, aId) {
      const l = this.dadi[tipo] || [], da = l.find(x => x.id === daId), a = l.find(x => x.id === aId);
      if (!da || !a || da === a) return 0;
      const c = this._apDado(tipo, daId), num = da.dado.facce.map((f, k) => { const p = da.ab.abbina.indexOf(k); return p >= 0 ? c.lab[p] : null; });
      const ov = {}; let n = 0;
      a.dado.facce.forEach((f, k) => {
        let best = -1, bd = 0.8;
        da.dado.facce.forEach((g, j) => { const d = f.n[0] * g.n[0] + f.n[1] * g.n[1] + f.n[2] * g.n[2]; if (d > bd && num[j] != null) { bd = d; best = j; } });
        if (best >= 0) { ov[k] = String(num[best]); n++; }
      });
      if (!n) return 0;
      pref.corr = Object.assign({}, pref.corr, { [aId + '|' + tipo]: ov }); scriviPref(pref); this._azzera();
      return n;
    },
    ripristinaNumeri(tipo, id) { const n = Object.assign({}, pref.corr); delete n[id + '|' + tipo]; pref.corr = n; scriviPref(pref); this._azzera(); },
    senzaNumeri(id) { return !!(pref.senzaNumeri && pref.senzaNumeri[id]); },
    impostaSenzaNumeri(id, on) { const n = Object.assign({}, pref.senzaNumeri); if (on) n[id] = true; else delete n[id]; pref.senzaNumeri = n; scriviPref(pref); this._ap.clear(); if (this._apVista) this._apVista.pulisci(); },
    scegliDado(tipo, id) { pref.scelte = Object.assign({}, pref.scelte, { [tipo]: id }); scriviPref(pref); },
    avvisa(testo) {
      if (this.avvisato) return; this.avvisato = true;
      try { if (typeof addChat === 'function') addChat({ kind: 'text', text: (window.tr ? window.tr(testo) : testo) }); } catch {}
    },
    errore(testo) { this.stato = 'errore'; this.avvisa(testo); this.spegniVista(); avvisaUI(); },
    spegniVista() {
      if (this.vista) { try { this.vista.chiudi(); } catch {} this.vista = null; }
      if (this.glCanvas) { this.glCanvas.remove(); this.glCanvas = null; }
    },
    aggiungi(id, buf, nome, opz) { this.fonti.set(id, Object.assign({ buf, nome, etichetta: nome }, opz)); return this.ricarica(); },
    rimuovi(id) { if (this.fonti.delete(id)) return this.ricarica(); },
    async ricarica() {
      const v = ++this.ver;
      this.dadi = {}; this.avvisi = [];
      if (this.voluto() && this.fonti.size && this.stato !== 'errore') { this.stato = 'caricamento'; avvisaUI(); }
      if (!this.voluto() || !this.fonti.size) { this.stato = this.stato === 'errore' ? 'errore' : 'spento'; return; }
      if (this.stato === 'errore') return;
      try {
        if (!this.motore) {
          this.motore = await import('../../lib/dadi-modelli/motore.js');
          if (!this.motore.webglOk()) { this.errore('Questo dispositivo non riesce a mostrare i dadi 3D personalizzati: uso quelli normali.'); return; }
        }
        const nuovi = {}, avvisi = [];
        for (const [id, f] of this.fonti) {
          const r = await this.motore.prepara(f.buf, f.nome);
          if (v !== this.ver) return;
          avvisi.push(...r.avvisi);
          for (const [t, dado] of Object.entries(r.dadi)) {
            const ab = this.motore.collega(dado, forma(+t));
            if (ab) (nuovi[t] = nuovi[t] || []).push({ dado, ab, id, nome: f.etichetta || f.nome }); else avvisi.push(window.tr ? window.tr('d{tipo}: le facce non combaciano, uso il dado di serie', { tipo: t }) : 'd' + t + ': le facce non combaciano');
          }
        }
        if (v !== this.ver) return;
        this.dadi = nuovi; this.avvisi = avvisi; this.stato = Object.keys(nuovi).length ? 'pronto' : 'vuoto'; avvisaUI();
      } catch (e) {
        this.errore('Questo dispositivo non riesce a mostrare i dadi 3D personalizzati: uso quelli normali.');
      }
    },
    // ---- il file scelto da chi gioca: resta in questo browser (IndexedDB), vale anche dal sito ----
    locale: null,
    _db() { return new Promise((ok, no) => { try { const r = indexedDB.open('libre-dadi3d-modelli', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } }); },
    async _leggiLocale() {
      try {
        const db = await this._db();
        const v = await new Promise((ok, no) => { const q = db.transaction('f').objectStore('f').get('locale'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
        db.close();
        let mio = v && v.buf ? v : null;
        const D = window.SuDisco && window.SuDisco.file;      // con il programma il file sta anche nella cartella dell'utente
        if (D) {
          const su = (await D.lista('dadi')).find(x => x.k === 'locale'), buf = su && await D.leggi('dadi', 'locale');
          if (buf) mio = { buf, nome: su.nome };
          else if (mio) D.salva('dadi', 'locale', mio.buf, mio.nome);
        }
        if (mio) { this.locale = { nome: mio.nome }; await this.aggiungi('locale', mio.buf, mio.nome); }
      } catch {}
      avvisaUI();
    },
    /** Sceglie un file .glb dal computer. Ritorna un testo d'errore (in italiano) o null. */
    async scegli(scelti) {
      const files = scelti ? [...(scelti.length != null && !scelti.name ? scelti : [scelti])] : [];
      let file = files.find(f => /\.glb$/i.test(f.name)), buf;
      if (!file) {
        // .obj (+ .mtl e immagini) o .dae: si convertono in .glb, e quello resta salvato
        if (!files.some(f => /\.(obj|dae)$/i.test(f.name))) return 'Serve un file .glb, .obj o .dae.';
        try {
          const conv = await import('../../lib/dadi-modelli/convertitori.js');
          const r = await conv.converti(files);
          buf = r.buf; file = { name: r.nome, size: buf.byteLength };
        } catch (e) { return (e && e.message) || 'Non riesco a leggere il file.'; }
      }
      if (file.size > 24 * 1024 * 1024) return 'Il file supera i 24 MB.';
      if (!buf) buf = await file.arrayBuffer();
      if (new DataView(buf).getUint32(0, true) !== 0x46546C67) return 'Non è un file .glb valido.';
      try {
        const db = await this._db();
        await new Promise((ok, no) => { const t = db.transaction('f', 'readwrite'); t.objectStore('f').put({ buf, nome: file.name }, 'locale'); t.oncomplete = ok; t.onerror = () => no(t.error); });
        db.close();
      } catch { /* senza spazio nel browser vale solo per questa visita */ }
      if (window.SuDisco && window.SuDisco.file) window.SuDisco.file.salva('dadi', 'locale', buf.slice(0), file.name);
      this.locale = { nome: file.name };
      this.avvisato = false; if (this.stato === 'errore') this.stato = 'spento';
      pref.modelli = true; scriviPref(pref);
      await this.aggiungi('locale', buf, file.name);
      avvisaUI();
      return null;
    },
    async togliLocale() {
      try { const db = await this._db(); db.transaction('f', 'readwrite').objectStore('f').delete('locale'); db.close(); } catch {}
      if (window.SuDisco && window.SuDisco.file) await window.SuDisco.file.togli('dadi', 'locale');
      this.locale = null; await this.rimuovi('locale'); avvisaUI();
    },
    /** Che cosa dire a chi guarda le impostazioni. */
    riassunto() {
      if (!this.fonti.size) return { testo: '', avvisi: [] };
      const tr = window.tr || (x => x);
      if (this.stato === 'errore') return { testo: tr('Questo dispositivo non regge i dadi 3D personalizzati: uso quelli normali.'), avvisi: this.avvisi };
      if (this.stato === 'caricamento' || (this.voluto() && this.stato === 'spento')) return { testo: tr('Leggo il modello…'), avvisi: [] };
      const tipi = Object.keys(this.dadi).sort((a, b) => a - b).map(t => 'd' + t);
      const base = this.stato === 'pronto' ? tr('Dadi del modello: {lista}. Gli altri restano di serie.', { lista: tipi.join(', ') }) : this.voluto() ? tr('Nel modello non ho trovato dadi che riconosco: uso quelli di serie.') : '';
      return { testo: [base].concat(this.avvisi).filter(Boolean).join(' '), avvisi: this.avvisi };
    },
    /** Anteprima di un solo dado in un canvas 2D (per i menu): id = 'std' o un set. t = millisecondi, il dado ruota piano. */
    _ap: new Map(), _apVista: null,
    anteprima(cv, tipo, id, t, rot) {
      const w = cv.width, h = cv.height, g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      const c = this._apDado(tipo, id, rot && rot.senza);
      const M = rot ? mul(asse([1, 0, 0], rot.pitch), asse([0, 1, 0], rot.yaw)) : mul(asse([1, 0, 0], -0.55), asse([0, 1, 0], (t || 0) * 0.0009)), S = Math.min(w, h) * 0.4;
      const e = id !== 'std' && this.motore && (this.dadi[tipo] || []).find(x => x.id === id);
      if (e) {
        try {
          if (!this._apVista) this._apVista = new this.motore.Vista(document.createElement('canvas'));
          const v = this._apVista;
          if (v.w !== w || v.h !== h) v.misura(w, h, 1);
          v.disegna([{ c, dado: e.dado, ab: e.ab, sagoma: c.sagoma, M, cx: w / 2, cy: h / 2, S, alfa: 1, senza: this.senzaNumeri(id) || !!(rot && rot.senza) }]);
          g.drawImage(v.r.domElement, 0, 0, w, h);
          return;
        } catch (err) { /* ripiego: il dado di serie */ }
      }
      const vecchio = ctx; ctx = g; forzaStd = true;
      try { disegnaCorpo(c, M, w / 2, h / 2, S, 1); } finally { ctx = vecchio; forzaStd = false; }
    },
    /** Il canvas WebGL sopra a quello 2D (si crea una volta, si nasconde a fine tiro). */
    preparaVista() {
      if (!this.attivo() || this.stato !== 'pronto' || !this.motore) return false;
      try {
        if (!this.vista) {
          this.glCanvas = document.createElement('canvas');
          this.glCanvas.id = 'dadi3dGL'; this.glCanvas.setAttribute('aria-hidden', 'true');
          this.vista = new this.motore.Vista(this.glCanvas);
        }
        if (!this.glCanvas.isConnected) document.body.appendChild(this.glCanvas);
        this.glCanvas.style.display = '';
        const { w, h, dpr } = dimensioni(); this.vista.misura(w, h, dpr);
        return true;
      } catch (e) { this.errore('Questo dispositivo non riesce a mostrare i dadi 3D personalizzati: uso quelli normali.'); return false; }
    },
    // il dispositivo non regge se le immagini arrivano troppo distanziate (media oltre 45 ms su 40 immagini)
    dts: [], ultimo: 0,
    scatta(ts) {
      if (this.ultimo) { this.dts.push(ts - this.ultimo); if (this.dts.length > 40) this.dts.shift(); }
      this.ultimo = ts;
      return this.dts.length >= 40 && this.dts.reduce((s, x) => s + x, 0) / this.dts.length > 45;
    },
    nascondi() { this.dts.length = 0; this.ultimo = 0; if (this.glCanvas) { this.vista && this.vista.pulisci(); this.glCanvas.style.display = 'none'; } }
  };
  let listaGL = [], forzaStd = false;
  const avvisaUI = () => { try { dispatchEvent(new Event('libre-dadi-modelli')); } catch {} };

  // ---------- la scena ----------
  const prefersMoto = () => { try { return !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
  let canvas = null, ctx = null, coda = [], corrente = null, raf = 0;
  const TEMPO_VOLO = 1250, TENUTA = 1700, DISSOLVENZA = 350;

  function dimensioni() {
    const w = innerWidth, h = innerHeight;
    return { w, h, dpr: Math.min(2, devicePixelRatio || 1) };
  }
  function preparaCanvas() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.id = 'dadi3dCanvas'; canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
    document.body.appendChild(canvas);
    adatta();
  }
  function adatta() {
    if (!canvas) return;
    const { w, h, dpr } = dimensioni();
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    if (Modelli.vista) Modelli.vista.misura(w, h, dpr);
  }
  addEventListener('resize', adatta);

  /** Prepara l'animazione di un tiro: i dadi (al massimo 12), dove si fermano, da dove partono. */
  function scena(msg, proprio) {
    const { w, h } = dimensioni();
    const rolls = (msg.rolls || []).slice(0, 12);
    const drop = new Set(msg.drop || []);
    const corpi = [];
    rolls.forEach((v, i) => {
      const cs = nuovoDado(msg.sides || (msg.fc && msg.fc[i]) || indovina(Math.abs(v)), Math.abs(v));
      corpi.push({ i, cs, scartato: drop.has(i) });
    });
    const n = corpi.length;
    const S = Math.max(30, Math.min(62, Math.min(w / (Math.min(n, 4) * 3.0 + 0.5), h / 6)));   // raggio del dado in px
    const perRiga = Math.max(1, Math.min(n, Math.floor((w * 0.92) / (S * 2.6))));
    const righe = Math.ceil(n / perRiga);
    const moto = prefersMoto();
    corpi.forEach((d, k) => {
      const riga = Math.floor(k / perRiga), inRiga = Math.min(perRiga, n - riga * perRiga), col = k % perRiga;
      d.x = w / 2 + (col - (inRiga - 1) / 2) * S * 2.6;
      d.y = h * 0.42 + (riga - (righe - 1) / 2) * S * 2.5;
      d.S = S;
      d.ritardo = moto ? k * 70 + Math.random() * 60 : 0;
      d.da = { x: (Math.random() < .5 ? -1 : 1) * (w * 0.5 + S * 2) + w / 2, y: d.y - h * (0.15 + Math.random() * 0.2) };
      d.asseR = norm([Math.random() - .5, Math.random() - .5, Math.random() - .5 + 0.2]);
      d.giri = (2.2 + Math.random() * 1.6) * (Math.random() < .5 ? -1 : 1) * Math.PI * 2;
      d.rimbalzi = 2 + Math.floor(Math.random() * 2);
      d.parti = d.cs.map(c => {
        const f = c.sagoma.fs[c.bersaglio];
        // il d4 con modello: il numero è sulla punta, quindi davanti a chi guarda sta la punta opposta alla faccia scelta
        if (c.modTipo === 4 && c.sagoma.fs.length === 4 && Modelli.sceltoDi(4)) {
          const n = f.n.map(x => -x), u = f.u, r = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
          return { c, fin: [r[0], r[1], r[2], u[0], u[1], u[2], n[0], n[1], n[2]] };
        }
        return { c, fin: verso(f) };
      });
    });
    let fine = corpi.reduce((m, d) => Math.max(m, d.ritardo), 0) + (moto ? TEMPO_VOLO : 0), fisica = false;
    let urti = [];
    if (moto && !leggera()) { const r = simula(corpi, S, w, h); urti = r.urti; fisica = true; fine = r.nf * 1000 / 60; }
    else if (moto) {                                    // animazione semplice: i rimbalzi stanno a intervalli uguali
      for (const d of corpi) for (let k = 1; k <= d.rimbalzi; k++) urti.push(urto(d, d.ritardo + TEMPO_VOLO * k / d.rimbalzi, k === d.rimbalzi ? 0.15 : 1 - k / d.rimbalzi));
    }
    // il tocco aptico segue solo i propri dadi
    urti = proprio ? urti.sort((a, b) => a.t - b.t) : [];
    return { corpi, moto, fisica, fine, urti, prossimo: 0, durata: fine + TENUTA + DISSOLVENZA, t0: 0, msg };
  }

  // ---------- il tocco aptico di un urto ----------
  // forza = quanto va veloce il dado nell'urto (0..1) per il suo «peso»; secchezza = la sua forma (il d4 punge,
  // il d20 quasi rotola). Contro bordi e altri dadi il colpo è più secco che sul tavolo.
  const TATTO = { 4: [0.8, 0.9], 6: [0.9, 0.7], 8: [0.85, 0.65], 10: [0.9, 0.55], 12: [0.95, 0.45], 20: [1, 0.35] };
  function urto(d, t, v, secco = 0) {
    const [peso, s] = TATTO[d.cs[0].modTipo] || TATTO[20];
    return { t, f: (0.15 + 0.85 * Math.pow(Math.max(0, Math.min(1, v)), 0.8)) * peso, s: Math.min(1, s + secco) };
  }

  // ---------- la fisica (grafica normale): i dadi si lanciano, rimbalzano a caso e si scontrano ----------
  // Si simula tutto prima (cerchi che si urtano, attrito, rimbalzi in altezza con piccoli calci casuali) e poi si
  // riproduce il percorso. Il dado però finisce sempre sulla faccia già decisa: negli ultimi istanti, quando va
  // piano, l'orientamento si assesta su quella faccia.
  const transp = M => [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]];
  function inAsse(M) {                                              // asse e angolo di una rotazione
    const c = Math.max(-1, Math.min(1, (M[0] + M[4] + M[8] - 1) / 2)), a = Math.acos(c);
    const v = [M[7] - M[5], M[2] - M[6], M[3] - M[1]], l = len(v);
    return l < 1e-6 ? { a: 0, v: [0, 0, 1] } : { a, v: [v[0] / l, v[1] / l, v[2] / l] };
  }
  const R_ = (a, b) => a + Math.random() * (b - a);
  function simula(corpi, S, w, h) {
    const FPS = 60, SUB = 2, dt = 1 / (FPS * SUB), G = 3200;
    const xmin = Math.max(w * 0.1, 76), xmax = w - Math.max(w * 0.06, 14);
    let ymin = h * 0.2, ymax = h * 0.68;
    const D = corpi.map((d, k) => {
      const r = S * (d.cs.length > 1 ? 1.45 : 1.0);
      const lato = Math.random() < .5 ? -1 : 1;
      const x0 = lato < 0 ? xmin - r * 2.5 : xmax + r * 2.5, y0 = R_(ymin, ymax);
      const dir = Math.atan2((ymin + ymax) / 2 - y0 + R_(-90, 90), (xmin + xmax) / 2 - x0 + R_(-w * .15, w * .15));
      const sp = R_(900, 1500) * Math.min(1.2, w / 900 + 0.3);
      return { d, r, x: x0, y: y0, vx: Math.cos(dir) * sp, vy: Math.sin(dir) * sp, hz: R_(60, 160), vz: R_(150, 420), e: R_(.38, .62),
        R: asse(norm([R_(-1, 1), R_(-1, 1), R_(-1, 1)]), R_(0, 6.28)), wf: [R_(-9, 9), R_(-9, 9), R_(-9, 9)],
        t0: k * 0.07 + R_(0, 0.06), dentro: false, fr: [] };
    });
    const maxT = 2.7; let nf = 0;
    const urti = [];
    const batte = (q, v, da, secco) => { if (v > da) urti.push(urto(q.d, nf * 1000 / 60, (v - da) / 1000, secco)); };
    for (let st = 0; st < maxT * FPS * SUB; st++) {
      const t = st * dt;
      for (const q of D) {
        if (t < q.t0) continue;
        q.vz -= G * dt; q.hz += q.vz * dt;
        if (q.hz <= 0) {
          q.hz = 0;
          if (Math.abs(q.vz) > 70) {                                   // rimbalzo: un calcio a caso in avanti e di lato, e un giro
            batte(q, -q.vz, 70);
            q.vz = -q.vz * q.e;
            const sp = Math.hypot(q.vx, q.vy);
            q.vx += R_(-1, 1) * (90 + sp * .28); q.vy += R_(-1, 1) * (90 + sp * .28);
            q.wf = [R_(-1, 1) * 11, R_(-1, 1) * 11, R_(-1, 1) * 11];
          } else q.vz = 0;
        }
        const aria = q.hz > 0;
        const k = aria ? 0.25 : 1.5 + 2.6 * t + (t > 2.1 ? 12 : 0);
        const f = Math.exp(-k * dt); q.vx *= f; q.vy *= f;
        q.x += q.vx * dt; q.y += q.vy * dt;
        // pareti (solo dopo essere entrati nel tavolo)
        if (!q.dentro && q.x > xmin + q.r && q.x < xmax - q.r) q.dentro = true;
        if (q.dentro) {
          if (q.x < xmin + q.r) { batte(q, -q.vx, 40, 0.15); q.x = xmin + q.r; q.vx = Math.abs(q.vx) * .62; q.vy += R_(-1, 1) * 60; }
          if (q.x > xmax - q.r) { batte(q, q.vx, 40, 0.15); q.x = xmax - q.r; q.vx = -Math.abs(q.vx) * .62; q.vy += R_(-1, 1) * 60; }
        }
        if (q.y < ymin + q.r) { batte(q, -q.vy, 40, 0.15); q.y = ymin + q.r; q.vy = Math.abs(q.vy) * .62; q.vx += R_(-1, 1) * 60; }
        if (q.y > ymax - q.r) { batte(q, q.vy, 40, 0.15); q.y = ymax - q.r; q.vy = -Math.abs(q.vy) * .62; q.vx += R_(-1, 1) * 60; }
      }
      // scontri fra dadi: cerchi uguali, urto quasi elastico, un po' di giro a caso
      for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) {
        const a = D[i], b = D[j];
        if (st * dt < a.t0 || st * dt < b.t0) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1e-3, min = a.r + b.r;
        if (dist >= min) continue;
        const nx = dx / dist, ny = dy / dist, ov = (min - dist) / 2;
        a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          batte(a, -rv, 60, 0.3);
          const imp = -(1 + 0.78) * rv / 2;
          a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
          if (-rv > 120) { a.wf = [R_(-1, 1) * 10, R_(-1, 1) * 10, R_(-1, 1) * 10]; b.wf = [R_(-1, 1) * 10, R_(-1, 1) * 10, R_(-1, 1) * 10]; a.vz += 120; b.vz += 120; a.hz += 1; b.hz += 1; }
        }
      }
      // rotazione: rotola in base a come si muove, più un giro libero che si smorza
      for (const q of D) {
        if (st * dt < q.t0) continue;
        const sp = Math.hypot(q.vx, q.vy);
        if (sp > 1) { q.R = mul(asse([q.vy / sp, q.vx / sp, 0], sp / q.r * dt * (q.hz > 0 ? .4 : 1)), q.R); }
        const wl = len(q.wf);
        if (wl > 1e-3) { q.R = mul(asse([q.wf[0] / wl, q.wf[1] / wl, q.wf[2] / wl], wl * dt), q.R); const g = Math.exp(-2.4 * dt); q.wf = [q.wf[0] * g, q.wf[1] * g, q.wf[2] * g]; }
      }
      if (st % SUB === SUB - 1) {
        nf++;
        for (const q of D) q.fr.push({ x: q.x, y: q.y, hz: q.hz, R: q.R, on: st * dt >= q.t0 });
        // finito quando tutti sono entrati e fermi
        if (nf > 20 && D.every(q => st * dt >= q.t0 && q.hz === 0 && Math.hypot(q.vx, q.vy) < 6)) break;
      }
    }
    corpi.forEach((d, k) => {
      const q = D[k], fr = q.fr;
      let sf = fr.length - 1;
      while (sf > 0 && Math.hypot(fr[sf].x - fr[sf - 1].x, fr[sf].y - fr[sf - 1].y) < 0.15 && fr[sf].hz === 0) sf--;
      sf = Math.min(fr.length - 1, sf + 1);
      d.fr = fr; d.sf = sf; d.r = q.r;
      d.f0 = Math.max(1, Math.floor(sf * 0.5));
      d.corr = d.parti.map(pt => inAsse(mul(pt.fin, transp(fr[sf].R))));
    });
    return { nf, urti };
  }
  const indovina = v => [4, 6, 8, 10, 12, 20].find(s => s >= v) || 100;
  const ease = t => 1 - Math.pow(1 - t, 3);
  const leggera = () => document.documentElement.classList.contains('graficaLeggera');

  function disegnaFisica(d, t, alfa) {
    const f = Math.min(d.fr.length - 1, Math.floor(t * 0.06));       // 60 immagini al secondo
    const fr = d.fr[f];
    if (!fr.on) return;
    const sm = x => x * x * (3 - 2 * x);
    const wgt = f >= d.sf ? 1 : f <= d.f0 ? 0 : sm((f - d.f0) / (d.sf - d.f0));
    const alto = fr.hz, sc0 = d.S * (1 + alto / 480);
    ctx.save();
    ctx.globalAlpha = alfa * (0.42 - Math.min(0.25, alto / 900));
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(fr.x + d.S * 0.1 + alto * 0.1, fr.y + d.S * 0.92, d.S * (0.95 + alto / 700), d.S * 0.28, 0, 0, 7); ctx.fill();
    ctx.restore();
    const n = d.parti.length;
    d.parti.forEach((pt, q) => {
      const c = d.corr[q];
      const M = mul(asse(c.v, c.a * wgt), f >= d.sf ? d.fr[d.sf].R : fr.R);
      const ox = n > 1 ? (q ? -1 : 1) * d.S * 0.62 : 0;
      disegnaCorpo(pt.c, n > 1 ? mul(M, [1, 0, 0, 0, 1, 0, 0, 0, 1]) : M, fr.x + ox, fr.y - alto, n > 1 ? sc0 * 0.82 : sc0, d.scartato && f >= d.sf ? alfa * 0.4 : alfa);
    });
  }
  function disegnaDado(d, t, alfa) {
    if (corrente.fisica) return disegnaFisica(d, t, alfa);
    const { w } = dimensioni();
    void w;
    const lt = d.parti.length ? Math.max(0, Math.min(1, (t - d.ritardo) / TEMPO_VOLO)) : 1;
    const moto = corrente.moto;
    const p = moto ? lt : 1;
    const e = ease(p);
    const x = d.da.x + (d.x - d.da.x) * e;
    const rimb = moto ? Math.abs(Math.sin(p * Math.PI * d.rimbalzi)) * (1 - p) * d.S * 2.2 : 0;
    const y = d.da.y + (d.y - d.da.y) * e - rimb;
    const th = moto ? d.giri * Math.pow(1 - p, 2) : 0;
    const Rt = asse(d.asseR, th);
    const nDadi = d.parti.length;
    // ombra sul tavolo
    ctx.save();
    ctx.globalAlpha = alfa * (moto ? 0.25 + 0.2 * p : 0.4);
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(x + d.S * 0.12, d.y + d.S * 0.95 + (y - d.y) * 0.05, d.S * (0.95 - rimb / (d.S * 9)), d.S * 0.28, 0, 0, 7); ctx.fill();
    ctx.restore();
    d.parti.forEach((pt, q) => {
      const ox = nDadi > 1 ? (q ? -1 : 1) * d.S * 0.62 : 0;
      const sc = nDadi > 1 ? d.S * 0.82 : d.S;
      const M = mul(Rt, pt.fin);
      // il d100: l'unità resta a fianco, le decine arrivano con una rotazione diversa
      const M2 = nDadi > 1 && q ? mul(asse(norm([d.asseR[1], d.asseR[2], d.asseR[0]]), th * 0.8), pt.fin) : M;
      disegnaCorpo(pt.c, M2, x + ox, y, sc, d.scartato && lt >= 1 ? alfa * 0.4 : alfa);
    });
  }
  function disegnaCorpo(c, M, cx, cy, S, alfa) {
    const mo = !forzaStd && Modelli.vista && Modelli.per(c.modTipo);
    if (mo) { listaGL.push({ c, dado: mo.dado, ab: mo.ab, sagoma: c.sagoma, M, cx, cy, S, alfa, senza: Modelli.senzaNumeri(mo.id) }); return; }
    const L = norm([-0.35, 0.55, 0.75]), [r0, g0, b0] = c.colore;
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.lineJoin = 'round';
    c.sagoma.fs.forEach((f, i) => {
      const nr = ap(M, f.n);
      if (nr[2] <= 0.015) return;                                    // faccia girata dall'altra parte
      const luce = 0.5 + 0.5 * Math.max(0, dot(nr, L));
      const fill = `rgb(${Math.round(r0 * luce + 25)},${Math.round(g0 * luce + 25)},${Math.round(b0 * luce + 25)})`;
      ctx.beginPath();
      f.v.forEach((v, k) => { const q = ap(M, v); const px = cx + q[0] * S, py = cy - q[1] * S; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = `rgba(0,0,0,.55)`; ctx.lineWidth = Math.max(1, S * 0.03); ctx.stroke();
      // numero, disteso sulla faccia
      const ce = ap(M, f.c), ru = ap(M, f.r), uu = ap(M, f.u);
      const txt = c.lab[i], FS = 100;
      const dim = f.inr * (txt.length >= 3 ? 0.9 : txt.length === 2 ? 1.15 : 1.5);
      const k2 = S * dim / FS;
      ctx.save();
      ctx.translate(cx + ce[0] * S, cy - ce[1] * S);
      ctx.transform(ru[0] * k2, -ru[1] * k2, -uu[0] * k2, uu[1] * k2, 0, 0);
      ctx.font = `700 ${FS}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = FS * 0.09; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.strokeText(txt, 0, FS * 0.04);
      ctx.fillStyle = '#fff'; ctx.fillText(txt, 0, FS * 0.04);
      if (txt === '6' || txt === '9' || txt === '60' || txt === '90') {            // il puntino che distingue 6 e 9
        ctx.fillRect(-FS * (txt.length === 1 ? 0.2 : 0.55), FS * 0.52, FS * (txt.length === 1 ? 0.4 : 1.1), FS * 0.07);
      }
      ctx.restore();
    });
    ctx.restore();
  }

  function giro(ts) {
    raf = 0;
    if (!corrente) return;
    if (!corrente.t0) corrente.t0 = ts;
    const t = ts - corrente.t0;
    // gli urti arrivati in questa immagine: si sente il più forte
    let forte = null;
    for (const u = corrente.urti; corrente.prossimo < u.length && u[corrente.prossimo].t <= t; corrente.prossimo++) if (!forte || u[corrente.prossimo].f > forte.f) forte = u[corrente.prossimo];
    if (forte && window.LibreAptico) LibreAptico.colpo(forte.f, forte.s);
    const { w, h, dpr } = dimensioni();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const resto = corrente.durata - t;
    const alfa = resto < DISSOLVENZA ? Math.max(0, resto / DISSOLVENZA) : 1;
    listaGL = [];
    for (const d of corrente.corpi) disegnaDado(d, t, alfa);
    if (Modelli.vista) {
      try { Modelli.vista.disegna(listaGL); } catch (e) { Modelli.errore('Questo dispositivo non riesce a mostrare i dadi 3D personalizzati: uso quelli normali.'); }
      if (Modelli.vista && Modelli.scatta(ts)) Modelli.errore('I dadi 3D personalizzati vanno a scatti su questo dispositivo: uso quelli normali.');
    }
    if (t >= corrente.durata) { fineScena(); return; }
    raf = requestAnimationFrame(giro);
  }
  function fineScena() {
    corrente = null;
    Modelli.nascondi();
    if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); }
    if (coda.length) { avvia(coda.shift()); return; }
    if (canvas) { canvas.remove(); canvas = null; ctx = null; }
  }
  function avvia({ msg, proprio }) {
    preparaCanvas();
    Modelli.preparaVista();
    corrente = scena(msg, proprio);
    if (coda.length) corrente.durata = Math.min(corrente.durata, corrente.fine + 700 + DISSOLVENZA);   // c'è altro in coda: tenuta più corta
    if (!raf) raf = requestAnimationFrame(giro);
  }

  const Dadi3D = {
    pref,
    /** Mostra i dadi di un messaggio di tiro (con rolls). proprio: l'ha tirato questo dispositivo. */
    mostra(msg, proprio) {
      try {
        if (!msg || msg.kind !== 'roll' || msg.hidden || !msg.d3 || !Array.isArray(msg.rolls) || !msg.rolls.length) return false;
        if (!proprio && !pref.altri) return false;
        if (document.hidden) return false;
        if (coda.length >= 3) coda.shift();
        if (corrente) coda.push({ msg, proprio }); else avvia({ msg, proprio });
        return true;
      } catch (e) { return false; }
    },
    /** Quanto ci mette il primo dado a fermarsi (il riquadro con il totale aspetta un po'). */
    ritardo(msg) {
      if (!msg || !msg.d3 || !prefersMoto()) return 0;
      if (!leggera()) return 1900;                       // con la fisica i dadi si fermano dopo un paio di secondi
      return Math.min(TEMPO_VOLO + 70 * Math.min(11, (msg.rolls || []).length) , 2000);
    },
    imposta(chiave, valore) { pref[chiave] = !!valore; scriviPref(pref); if (chiave === 'modelli') { Modelli.avvisato = false; if (Modelli.stato === 'errore') Modelli.stato = 'spento'; Modelli.ricarica(); } },
    modelli: Modelli,
    // per le prove: geometria e disegno di un solo dado, senza animazione
    _prova: { forma, nuovoDado, scena },
  };
  window.Dadi3D = Dadi3D;
  Modelli._leggiLocale();
})();
