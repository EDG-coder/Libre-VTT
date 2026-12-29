// ---------- I suoni delle musichette: tutto calcolato qui, senza file audio ----------
// Una musichetta è una griglia di passi (un passo è un ottavo, otto passi una battuta; mezzo passo è un sedicesimo):
//   { bpm, str: {mel, mel2, acc, bas}, vol: {… 0-150}, t: { mel: [[nota MIDI, passo, lunghezza]], mel2, acc, bas, bat: [[pezzo, passo]] } }
// rendi() la trasforma in campioni (Float32Array): è lo stesso calcolo per «Ascolta» e per il file
// che finisce nella scaletta, così si sente sempre la stessa cosa.
(() => {
  const SR = 32000;
  const BATTERIA = ['Grancassa', 'Rullante', 'Battimani', 'Charleston chiuso', 'Charleston aperto', 'Tom basso', 'Tom medio',
    'Tom alto', 'Piatto', 'Ride', 'Campanaccio', 'Tamburello', 'Legnetti', 'Shaker'];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const sin = x => Math.sin(2 * Math.PI * x);
  // onde quadre e a dente di sega senza il fruscio del campionamento (polyBLEP), senza componente continua
  const blep = (ph, dt) => ph < dt ? (ph /= dt, ph + ph - ph * ph - 1) : ph > 1 - dt ? (ph = (ph - 1) / dt, ph * ph + ph + ph + 1) : 0;
  const impulso = (ph, dt, w) => (ph < w ? 1 : -1) + blep(ph, dt) - blep((ph + 1 - w) % 1, dt) - (2 * w - 1);
  const sega = (ph, dt) => 2 * ph - 1 - blep(ph, dt);
  const taglio = f => 1 - Math.exp(-2 * Math.PI * f / SR);
  const casuale = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647 * 2 - 1; };
  // attacco e rilascio di una nota tenuta
  const tenuta = (s, d, att, ril) => Math.min(1, s / att) * (s > d ? Math.max(0, 1 - (s - d) / ril) : 1);
  function metti(o, t, sec, fn) {
    const a = t * SR | 0, n = sec * SR | 0;
    for (let i = 0; i < n && a + i < o.length; i++) o[a + i] += fn(i / SR) * Math.min(1, i / 60) * Math.min(1, (n - i) / 450);
  }
  // corda pizzicata (Karplus-Strong): «smorza» è quanto risuona, «chiaro» quanto è brillante
  function corda(o, t, f, d, v, smorza, chiaro, caso) {
    const N = SR / f - 0.5, M = Math.ceil(N) + 2, rit = new Float32Array(M);
    let l = 0, media = 0, picco = 0;
    for (let i = 0; i < M; i++) { l += chiaro * (caso() - l); rit[i] = l; media += l / M; }
    for (let i = 0; i < M; i++) { rit[i] -= media; picco = Math.max(picco, Math.abs(rit[i])); }
    for (let i = 0; i < M; i++) rit[i] /= picco || 1;
    const g = Math.pow(0.001, 1 / (smorza * f));
    let p = 0, prec = 0;
    metti(o, t, Math.min(d, smorza) + 0.12, () => {
      const r = (p - N + M * 2) % M, i = Math.floor(r), a = r - i, x = rit[i % M] * (1 - a) + rit[(i + 1) % M] * a;
      const y = g * (x + prec) / 2; prec = x; rit[p] = y; p = (p + 1) % M;
      return v * y;
    });
  }
  // Ogni strumento: (campioni, quando, nota MIDI, durata in secondi, volume, caso)
  const VOCI = {
    marimba(o, t, m, d, v) {
      const f = hz(m), tau = Math.min(0.7, 120 / f + 0.12);
      metti(o, t, Math.min(d, 1) + 0.35, s => v * (sin(f * s) * Math.exp(-s / tau) + 0.35 * sin(f * 3.93 * s) * Math.exp(-s / (tau * 0.18)) + 0.12 * sin(f * 9.6 * s) * Math.exp(-s / 0.015)));
    },
    pianoforte(o, t, m, d, v) {
      const f = hz(m), tau = Math.min(1.6, 260 / f + 0.25);
      metti(o, t, Math.min(d, 2) + 0.2, s => {
        let x = 0;
        for (let k = 1; k <= 6 && f * k < 7000; k++) x += sin(f * k * (1 + 0.0004 * k * k) * s) * Math.exp(-s * k * 0.6 / tau) / Math.pow(k, 1.4);
        return v * x * Math.exp(-s / tau) * Math.min(1, s / 0.004) * (s > d ? Math.max(0, 1 - (s - d) / 0.2) : 1);
      });
    },
    chitarra(o, t, m, d, v, caso) { corda(o, t, hz(m), d, v * 2, 1.6, 0.4, caso); },
    pizzicato(o, t, m, d, v, caso) { corda(o, t, hz(m), d, v * 2, 0.6, 0.55, caso); },
    contrabbasso(o, t, m, d, v, caso) {
      const f = hz(m);
      corda(o, t, f, d, v, 1.4, 0.18, caso);
      metti(o, t, Math.min(d, 0.8) + 0.1, s => v * 0.55 * (sin(f * s) + 0.3 * sin(2 * f * s)) * Math.exp(-s / 0.4));
    },
    tuba(o, t, m, d, v) {
      const f = hz(m); let ph = 0, y = 0;
      metti(o, t, d + 0.05, s => {
        ph = (ph + f / SR) % 1; y += taglio(250 + 500 * Math.min(1, s / 0.04)) * (sega(ph, f / SR) - y);
        return v * (y * 1.3 + 0.7 * sin(f * s)) * (0.75 + 0.25 * Math.exp(-s / 0.15)) * tenuta(s, d, 0.02, 0.05);
      });
    },
    flauto(o, t, m, d, v, caso) {
      const f = hz(m); let ph = 0, a = 0, b = 0;
      metti(o, t, d + 0.08, s => {
        ph += f * (1 + 0.006 * Math.min(1, Math.max(0, s - 0.2) / 0.2) * sin(5.3 * s)) / SR;
        a += 0.18 * (caso() - a); b += 0.035 * (a - b);
        return v * (sin(ph) + 0.22 * sin(2 * ph) + 0.07 * sin(3 * ph) + (a - b) * (0.28 + 0.5 * Math.exp(-s / 0.04))) * tenuta(s, d, 0.055, 0.08);
      });
    },
    fischio(o, t, m, d, v, caso) {
      const f = hz(m); let ph = 0, a = 0;
      metti(o, t, d + 0.07, s => {
        ph += f * (1 - 0.03 * Math.exp(-s / 0.04)) * (1 + 0.009 * Math.min(1, s / 0.25) * sin(6 * s)) / SR;
        a += 0.3 * (caso() - a);
        return v * (sin(ph) + 0.05 * sin(2 * ph) + 0.04 * a) * tenuta(s, d, 0.05, 0.07);
      });
    },
    clarinetto(o, t, m, d, v) {
      const f = hz(m); let ph = 0;
      metti(o, t, d + 0.06, s => {
        ph += f * (1 + 0.003 * Math.min(1, s / 0.4) * sin(4.8 * s)) / SR;
        return v * (sin(ph) + Math.min(1, s / 0.06) * (0.42 * sin(3 * ph) + 0.22 * sin(5 * ph) + 0.09 * sin(7 * ph)) + 0.04 * sin(2 * ph)) * tenuta(s, d, 0.035, 0.06);
      });
    },
    sax(o, t, m, d, v, caso) {
      const f = hz(m); let ph = 0, a = 0, b = 0, c = 0;
      metti(o, t, d + 0.07, s => {
        const dt = f * (1 + 0.007 * Math.min(1, Math.max(0, s - 0.15) / 0.2) * sin(5 * s)) / SR;
        ph = (ph + dt) % 1;
        const x = (sega(ph, dt) * 0.6 + impulso(ph, dt, 0.4) * 0.4) + caso() * 0.06;
        a += taglio(1500) * (x - a); b += taglio(2600) * (a - b); c += taglio(250) * (b - c);
        return v * 2.6 * (b - c * 0.4) * tenuta(s, d, 0.04, 0.07);
      });
    },
    tromba(o, t, m, d, v) {
      const f = hz(m); let ph = 0, y = 0;
      metti(o, t, d + 0.06, s => {
        const dt = f * (1 + 0.005 * Math.min(1, Math.max(0, s - 0.25) / 0.2) * sin(5.5 * s)) / SR;
        ph = (ph + dt) % 1;
        y += taglio(700 + 3000 * Math.min(1, s / 0.05) * (0.65 + 0.35 * Math.exp(-s / 0.15))) * (sega(ph, dt) - y);
        return v * y * tenuta(s, d, 0.025, 0.06);
      });
    },
    organo(o, t, m, d, v) {
      const f = hz(m);
      metti(o, t, d + 0.05, s => {
        const giro = 1 + 0.12 * sin(6.2 * s);
        return v * (sin(f * s) + 0.6 * sin(2 * f * s) * giro + 0.35 * sin(3 * f * s) + 0.2 * sin(4 * f * s) * giro + 0.1 * sin(6 * f * s)) * tenuta(s, d, 0.012, 0.05);
      });
    },
    fisarmonica(o, t, m, d, v) {
      const f = hz(m); let a = 0, b = 0.4, c = 0.7, y = 0;
      metti(o, t, d + 0.04, s => {
        a = (a + f / SR) % 1; b = (b + f * 1.006 / SR) % 1; c = (c + f * 2.003 / SR) % 1;
        y += taglio(3000) * ((sega(a, f / SR) + sega(b, f * 1.006 / SR)) * 0.4 + (c < 0.5 ? 0.15 : -0.15) - y);
        return v * y * (1 + 0.08 * sin(5 * s)) * tenuta(s, d, 0.02, 0.04);
      });
    },
    archi(o, t, m, d, v) {
      const f = hz(m), ph = [0, 0.33, 0.66], st = [0.995, 1, 1.006]; let y = 0;
      metti(o, t, d + 0.3, s => {
        let x = 0;
        for (let i = 0; i < 3; i++) { const dt = f * st[i] * (1 + 0.003 * sin((4.6 + i * 0.4) * s)) / SR; ph[i] = (ph[i] + dt) % 1; x += sega(ph[i], dt); }
        y += taglio(2600) * (x / 3 - y);
        return v * y * tenuta(s, d, 0.14, 0.3);
      });
    },
    synth(o, t, m, d, v) {
      const f = hz(m); let a = 0, b = 0.5, c = 0, y = 0;
      metti(o, t, d + 0.05, s => {
        a = (a + f * 0.996 / SR) % 1; b = (b + f * 1.004 / SR) % 1; c = (c + f / 2 / SR) % 1;
        y += taglio(900 + 4000 * Math.exp(-s / 0.12)) * ((sega(a, f * 0.996 / SR) + sega(b, f * 1.004 / SR)) * 0.5 + (c < 0.5 ? 0.3 : -0.3) - y);
        return v * y * (0.6 + 0.4 * Math.exp(-s / 0.2)) * tenuta(s, d, 0.006, 0.05);
      });
    },
    steel(o, t, m, d, v) {
      const f = hz(m);
      metti(o, t, d + 0.3, s => v * Math.exp(-s / 0.35) * (Math.sin(2 * Math.PI * f * (1 - 0.012 * Math.exp(-s / 0.02)) * s + 1.6 * Math.exp(-s / 0.09) * sin(2 * f * s)) * 0.7
        + 0.4 * sin(f * 2.005 * s) * Math.exp(-s / 0.25) + 0.18 * sin(f * 2.99 * s) * Math.exp(-s / 0.12)));
    },
    vibrafono(o, t, m, d, v) {
      const f = hz(m);
      metti(o, t, Math.min(d, 1.2) + 0.3, s => v * (sin(f * s) + 0.12 * sin(f * 4 * s) * Math.exp(-s / 0.08)) * Math.exp(-s / 0.6) * (1 + 0.15 * sin(5 * s)) * Math.min(1, s / 0.006));
    },
    xilofono(o, t, m, d, v) {
      const f = hz(m);
      metti(o, t, 0.4, s => v * (sin(f * s) * Math.exp(-s / 0.14) + 0.18 * sin(f * 3 * s) * Math.exp(-s / 0.03)) * Math.min(1, s / 0.004));
    },
    quadra(o, t, m, d, v) {
      const f = hz(m); let ph = 0;
      metti(o, t, d + 0.03, s => {
        const dt = f * (1 + (s > 0.15 ? 0.006 * Math.sin(s * 38) : 0)) / SR;
        ph = (ph + dt) % 1;
        return v * impulso(ph, dt, 0.5) * (0.6 + 0.4 * Math.exp(-s / 0.18)) * tenuta(s, d, 0.002, 0.03);
      });
    },
    triangolo(o, t, m, d, v) {
      const f = hz(m); let ph = 0;
      metti(o, t, d + 0.03, s => { ph = (ph + f / SR) % 1; return v * Math.round((Math.abs(ph * 4 - 2) - 1) * 7.5) / 7.5 * tenuta(s, d, 0.002, 0.03); });
    }
  };
  // [chiave, nome, volume che li pareggia]; lo xilofono è solo un accompagnamento (da melodia stride)
  const STRUMENTI = [['marimba', 'Marimba', 1], ['pianoforte', 'Pianoforte', 0.9], ['chitarra', 'Chitarra', 1.84], ['flauto', 'Flauto', 0.79],
    ['clarinetto', 'Clarinetto', 0.73], ['sax', 'Sassofono', 1.56], ['tromba', 'Tromba', 1.09], ['fischio', 'Fischio', 0.81], ['steel', 'Steel drum', 1.11],
    ['organo', 'Organo', 0.65], ['fisarmonica', 'Fisarmonica', 1.68], ['archi', 'Archi', 1.57], ['synth', 'Sintetizzatore', 1.39], ['pizzicato', 'Pizzicato', 2.92],
    ['vibrafono', 'Vibrafono', 0.82], ['xilofono', 'Xilofono', 1.41], ['contrabbasso', 'Contrabbasso', 1.4], ['tuba', 'Tuba', 1.7],
    ['quadra', 'Onda quadra (8 bit)', 0.68], ['triangolo', 'Onda triangolare (8 bit)', 0.99]];
  const NOTE = ['mel', 'mel2', 'acc', 'bas'];            // le parti con le note
  const PREDEFINITI = { mel: 'marimba', mel2: 'flauto', acc: 'pizzicato', bas: 'contrabbasso' };
  const adatto = (k, s) => Object.prototype.hasOwnProperty.call(VOCI, s) && (k === 'acc' || s !== 'xilofono');
  const scelto = (c, k) => (c.str && adatto(k, c.str[k]) ? c.str[k] : PREDEFINITI[k]);
  const VOL = { mel: 0.26, mel2: 0.2, acc: 0.1, bas: 0.28 };
  const volume = (c, k) => (c.vol && c.vol[k] >= 0 ? c.vol[k] / 100 : 1);
  const PARI = new Map(STRUMENTI.map(x => [x[0], x[2]]));
  // Strumento importato: per ogni nota si prende il campione più vicino e lo si legge più in fretta o più piano.
  function aggiungi(id, nome, zone) {
    VOCI[id] = (o, t, m, d, v) => {
      const z = zone.reduce((a, b) => (Math.abs(b.m - m) < Math.abs(a.m - m) ? b : a)), r = Math.pow(2, (m - z.m) / 12);
      metti(o, t, Math.min(d + 0.25, (z.x.length - 2) / r / SR), s => {
        const p = s * SR * r, i = p | 0, f = p - i;
        return v * 1.5 * (z.x[i] * (1 - f) + z.x[i + 1] * f || 0) * (s > d ? Math.exp(-(s - d) / 0.07) : 1);
      });
    };
    PARI.set(id, 1); STRUMENTI.push([id, nome, 1]);
  }
  function togli(id) {
    if (!id.startsWith('mio:')) return;
    delete VOCI[id]; PARI.delete(id);
    const i = STRUMENTI.findIndex(x => x[0] === id);
    if (i >= 0) STRUMENTI.splice(i, 1);
  }
  // una nota della parte «k»: più è acuta più è piano
  const suonaNota = (o, t, k, strumento, m, d, caso, forza = 1) =>
    VOCI[strumento](o, t, m, d, VOL[k] * PARI.get(strumento) * forza * Math.min(1, Math.pow(2, -(m - 76) / 16)), caso);
  // un colpo che scende di tono in fretta
  function tono(o, t, f0, f1, dur, vol, quadra = false, curva = 2, giu = 0.03) {
    const a = t * SR | 0, n = dur * SR | 0;
    let ph = 0;
    for (let i = 0; i < n && a + i < o.length; i++) {
      const d = (f1 + (f0 - f1) * Math.exp(-i / SR / giu)) / SR;
      ph = (ph + d) % 1;
      o[a + i] += (quadra ? impulso(ph, d, 0.5) : Math.sin(ph * 2 * Math.PI)) * vol * Math.min(1, i / 20) * Math.pow(1 - i / n, curva);
    }
  }
  // rumore; «da» taglia sotto quella frequenza, «fino» sopra
  function rumore(o, caso, t, dur, vol, da = 100, fino = 12000, curva = 2) {
    const a = t * SR | 0, n = dur * SR | 0, k = Math.exp(-2 * Math.PI * da / SR), j = 1 - Math.exp(-2 * Math.PI * fino / SR);
    let prima = 0, alto = 0, basso = 0;
    for (let i = 0; i < n && a + i < o.length; i++) {
      const x = caso();
      alto = k * (alto + x - prima); prima = x; basso += j * (alto - basso);
      o[a + i] += basso * vol * Math.min(1, i / 16) * Math.pow(1 - i / n, curva);
    }
  }
  // il timbro metallico di piatti e charleston: sei quadre stonate fra loro, solo la parte acuta
  function metallo(o, t, dur, vol, da = 6500, curva = 2) {
    const a = t * SR | 0, n = dur * SR | 0, k = Math.exp(-2 * Math.PI * da / SR), ph = [0, 0, 0, 0, 0, 0], f = [2050, 3040, 3690, 5220, 5400, 8000];
    let p = 0, y = 0;
    for (let i = 0; i < n && a + i < o.length; i++) {
      let x = 0;
      for (let q = 0; q < 6; q++) { ph[q] = (ph[q] + f[q] / SR) % 1; x += ph[q] < 0.5 ? 1 : -1; }
      x /= 6; y = k * (y + x - p); p = x;
      o[a + i] += y * vol * Math.pow(1 - i / n, curva);
    }
  }
  const tom = (f) => (o, c, t) => { tono(o, t, f * 1.6, f, 0.26, 0.5, false, 2, 0.04); tono(o, t, f * 3, f * 2, 0.1, 0.14); rumore(o, c, t, 0.03, 0.2, 800, 5000); };
  const COLPI = [
    (o, c, t) => { tono(o, t, 190, 48, 0.24, 0.85, false, 1.6, 0.028); tono(o, t, 500, 120, 0.035, 0.25, false, 1, 0.008); rumore(o, c, t, 0.008, 0.35, 1500, 6000, 1); },
    (o, c, t) => { rumore(o, c, t, 0.2, 0.5, 1200, 9000, 2.6); tono(o, t, 330, 185, 0.11, 0.4, false, 2, 0.02); },
    (o, c, t) => { for (const k of [0, 0.011, 0.023]) rumore(o, c, t + k, 0.012, 0.55, 900, 4500, 1); rumore(o, c, t + 0.034, 0.16, 0.4, 900, 4500, 2.5); },
    (o, c, t) => { metallo(o, t, 0.05, 0.4, 7000, 2.5); rumore(o, c, t, 0.035, 0.12, 7000); },
    (o, c, t) => { metallo(o, t, 0.34, 0.35, 6500, 1.6); rumore(o, c, t, 0.3, 0.1, 7000); },
    tom(95), tom(145), tom(215),
    (o, c, t) => { rumore(o, c, t, 1.3, 0.3, 3000, 11000, 3); metallo(o, t, 1.2, 0.3, 4000, 3); },
    (o, c, t) => { metallo(o, t, 0.6, 0.3, 5000, 2.5); tono(o, t, 3150, 3150, 0.5, 0.07, false, 3); },
    (o, c, t) => { tono(o, t, 845, 845, 0.22, 0.16, true, 3); tono(o, t, 565, 565, 0.22, 0.16, true, 3); },
    (o, c, t) => { for (const k of [0, 0.03, 0.06]) rumore(o, c, t + k, 0.07, 0.28, 6000, 12000); },
    (o, c, t) => { tono(o, t, 2500, 2450, 0.05, 0.45, false, 2); tono(o, t, 1250, 1225, 0.03, 0.15); },
    (o, c, t) => rumore(o, c, t, 0.09, 0.3, 4000, 9000, 1.2)
  ];

  const passo = bpm => 30 / bpm;                       // secondi di un ottavo
  // quanti passi dura: fino alla fine dell'ultima battuta usata
  function passi(c) {
    let fine = 0;
    for (const k of NOTE) for (const [, s, l] of c.t[k] || []) fine = Math.max(fine, s + l);
    for (const [, s] of c.t.bat) fine = Math.max(fine, s + 0.5);
    return Math.ceil(fine / 8) * 8;
  }
  // Ogni nota diversa si calcola una volta sola e poi si ricopia: un brano lungo ripete sempre le stesse.
  function copia(o, t, fatte, chiave, secondi, calcola) {
    let x = fatte.get(chiave);
    if (!x) { x = new Float32Array(SR * secondi | 0); calcola(x); let n = x.length; while (n && !x[n - 1]) n--; x = x.subarray(0, n); fatte.set(chiave, x); }
    const a = t * SR | 0, n = Math.min(x.length, o.length - a);
    for (let i = 0; i < n; i++) o[a + i] += x[i];
  }
  // La musichetta intera. La coda dei suoni che sforano la fine torna all'inizio, così il giro non ha scalini.
  function rendi(c) {
    const P = passo(c.bpm), n = Math.round(passi(c) * P * SR);
    const o = new Float32Array(n + SR * 2), voci = new Float32Array(n + SR * 2), caso = casuale(), fatte = new Map();
    for (const k of NOTE) { const str = scelto(c, k), v = volume(c, k); if (v) for (const [m, s, l] of c.t[k] || []) {
      const d = l * P * 0.92;
      copia(voci, s * P, fatte, k + m + ':' + l, d + 2.4, x => suonaNota(x, 0, k, str, m, d, caso, v));
    } }
    let y1 = 0, y2 = 0; const k = taglio(5500);        // via gli acuti che fanno fischiare le orecchie
    for (let i = 0; i < voci.length; i++) { y1 += k * (voci[i] - y1); y2 += k * (y1 - y2); voci[i] = y2; }
    for (const [r, s] of c.t.bat) if (COLPI[r]) copia(o, s * P, fatte, 'bat' + r, 1.5, x => COLPI[r](x, caso, 0));
    const vb = 0.45 * volume(c, 'bat');
    for (let i = 0; i < o.length; i++) o[i] = o[i] * vb + voci[i];
    for (const [ms, g] of [[167, 0.035], [113, 0.06], [71, 0.09], [47, 0.12], [29, 0.16]]) {   // un po' di stanza
      const d = ms * SR / 1000 | 0;
      for (let i = o.length - 1; i >= d; i--) o[i] += o[i - d] * g;
    }
    for (let i = n; i < o.length; i++) if (n) o[(i - n) % n] += o[i];
    const out = o.subarray(0, n);
    let max = 0;
    for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(out[i]));
    if (max > 0.01) for (let i = 0; i < n; i++) out[i] *= 0.85 / max;
    return out;
  }
  // Un suono solo, per sentirlo mentre si tocca la griglia.
  function assaggio(c, k, riga) {
    const o = new Float32Array(SR * 1.5);
    if (k === 'bat') { if (COLPI[riga]) COLPI[riga](o, casuale(), 0); for (let i = 0; i < o.length; i++) o[i] *= 0.55; }
    else suonaNota(o, 0, k, scelto(c, k), riga, Math.min(0.5, passo(c.bpm) * 1.5), casuale(), 1.4);
    return o;
  }
  function wav(campioni) {
    const b = new DataView(new ArrayBuffer(44 + campioni.length * 2));
    const testo = (p, s) => { for (let i = 0; i < s.length; i++) b.setUint8(p + i, s.charCodeAt(i)); };
    testo(0, 'RIFF'); b.setUint32(4, 36 + campioni.length * 2, true); testo(8, 'WAVEfmt ');
    b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, SR, true);
    b.setUint32(28, SR * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); testo(36, 'data'); b.setUint32(40, campioni.length * 2, true);
    for (let i = 0; i < campioni.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, campioni[i])) * 32767, true);
    return new Uint8Array(b.buffer);
  }
  window.MusicaSuoni = { SR, BATTERIA, STRUMENTI, aggiungi, togli, NOTE, PREDEFINITI, adatto, scelto, VOCI, passo, passi, rendi, assaggio, wav };
})();
