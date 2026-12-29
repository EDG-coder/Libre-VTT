// ---------- I suoni delle musichette a 8 bit: tutto calcolato qui, senza file audio ----------
// Una musichetta è una griglia di passi (un passo è un ottavo, otto passi una battuta; mezzo passo è un sedicesimo):
//   { bpm, t: { mel: [[nota MIDI, passo, lunghezza]], acc: [...], bas: [...], bat: [[pezzo, passo]] } }
// musicaRendi() la trasforma in campioni (Float32Array): è lo stesso calcolo per «Ascolta» e per il file
// che finisce nella scaletta, così si sente sempre la stessa cosa.
(() => {
  const SR = 22050;
  const BATTERIA = ['Grancassa', 'Rullante', 'Battimani', 'Charleston chiuso', 'Charleston aperto', 'Tom basso', 'Tom medio',
    'Tom alto', 'Piatto', 'Ride', 'Campanaccio', 'Tamburello', 'Legnetti'];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function nota(o, t, midi, dur, forma, vol) {
    const a = t * SR | 0, n = dur * SR | 0, f = hz(midi);
    let ph = 0;
    for (let i = 0; i < n && a + i < o.length; i++) {
      const vib = forma === 'mel' && i > SR * 0.15 ? 1 + 0.006 * Math.sin(i / SR * 38) : 1;
      ph = (ph + f * vib / SR) % 1;
      // melodia: onda quadra; accompagnamento: impulso stretto; basso: triangolo a gradini
      const v = forma === 'bas' ? Math.round((Math.abs(ph * 4 - 2) - 1) * 7.5) / 7.5 : ph < (forma === 'acc' ? 0.25 : 0.5) ? 1 : -1;
      const inv = Math.min(1, i / 45) * Math.min(1, (n - i) / 350) * (forma === 'bas' ? 1 : 1 - 0.45 * i / n);
      o[a + i] += v * vol * inv;
    }
  }
  // un colpo che scende di tono (quadro o triangolare)
  function tono(o, t, f0, f1, dur, vol, quadra = true, curva = 1) {
    const a = t * SR | 0, n = dur * SR | 0;
    let ph = 0;
    for (let i = 0; i < n && a + i < o.length; i++) {
      ph = (ph + (f0 + (f1 - f0) * Math.pow(i / n, 0.6)) / SR) % 1;
      o[a + i] += (quadra ? (ph < 0.5 ? 1 : -1) : Math.abs(ph * 4 - 2) - 1) * vol * Math.pow(1 - i / n, curva);
    }
  }
  // rumore; «tieni» è la grana, «acuto» toglie le frequenze basse
  function rumore(o, caso, t, dur, vol, tieni, curva = 2, acuto = false) {
    const a = t * SR | 0, n = dur * SR | 0;
    let v = 0, p = 0;
    for (let i = 0; i < n && a + i < o.length; i++) {
      if (i % tieni === 0) { const x = caso(); v = acuto ? (x - p) / 2 : x; p = x; }
      o[a + i] += v * vol * Math.pow(1 - i / n, curva);
    }
  }
  const COLPI = [
    (o, c, t) => tono(o, t, 170, 40, 0.16, 0.55, false),
    (o, c, t) => { rumore(o, c, t, 0.18, 0.3, 2); tono(o, t, 240, 160, 0.07, 0.2); },
    (o, c, t) => { for (const k of [0, 0.012, 0.024]) rumore(o, c, t + k, 0.02, 0.3, 1, 1); rumore(o, c, t + 0.036, 0.12, 0.25, 1); },
    (o, c, t) => rumore(o, c, t, 0.045, 0.22, 1, 2, true),
    (o, c, t) => rumore(o, c, t, 0.3, 0.2, 1, 1.3, true),
    (o, c, t) => tono(o, t, 140, 75, 0.25, 0.45, false),
    (o, c, t) => tono(o, t, 210, 115, 0.22, 0.45, false),
    (o, c, t) => tono(o, t, 300, 170, 0.19, 0.45, false),
    (o, c, t) => { rumore(o, c, t, 0.9, 0.28, 1, 2.5); rumore(o, c, t, 0.9, 0.12, 2, 2.5); },
    (o, c, t) => { rumore(o, c, t, 0.45, 0.1, 1, 2, true); tono(o, t, 3150, 3150, 0.4, 0.05, true, 3); },
    (o, c, t) => { tono(o, t, 845, 845, 0.22, 0.17, true, 2); tono(o, t, 565, 565, 0.22, 0.17, true, 2); },
    (o, c, t) => { for (const k of [0, 0.035, 0.07]) rumore(o, c, t + k, 0.07, 0.22, 1, 2, true); tono(o, t, 5200, 5200, 0.12, 0.04); },
    (o, c, t) => tono(o, t, 2500, 2400, 0.035, 0.35, false)
  ];
  const VOL = { mel: 0.16, acc: 0.09, bas: 0.34 };
  const casuale = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647 > 0.5 ? 1 : -1; };

  const passo = bpm => 30 / bpm;                       // secondi di un ottavo
  // quanti passi dura: fino alla fine dell'ultima battuta usata
  function passi(c) {
    let fine = 0;
    for (const k of ['mel', 'acc', 'bas']) for (const [, s, l] of c.t[k]) fine = Math.max(fine, s + l);
    for (const [, s] of c.t.bat) fine = Math.max(fine, s + 0.5);
    return Math.ceil(fine / 8) * 8;
  }
  // La musichetta intera. La coda dei suoni che sforano la fine torna all'inizio, così il giro non ha scalini.
  function rendi(c) {
    const P = passo(c.bpm), n = Math.round(passi(c) * P * SR);
    const o = new Float32Array(n + SR), caso = casuale();
    for (const k of ['mel', 'acc', 'bas']) for (const [m, s, l] of c.t[k]) nota(o, s * P, m, l * P * 0.94, k, VOL[k]);
    for (const [r, s] of c.t.bat) if (COLPI[r]) COLPI[r](o, caso, s * P);
    for (let i = n; i < o.length; i++) if (n) o[(i - n) % n] += o[i];
    const out = o.subarray(0, n);
    let max = 0;
    for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(out[i]));
    if (max > 0.85) for (let i = 0; i < n; i++) out[i] *= 0.85 / max;
    return out;
  }
  // Un suono solo, per sentirlo mentre si tocca la griglia.
  function assaggio(k, riga, bpm) {
    const o = new Float32Array(SR);
    if (k === 'bat') { if (COLPI[riga]) COLPI[riga](o, casuale(), 0); }
    else nota(o, 0, riga, Math.min(0.5, passo(bpm) * 1.5), k, VOL[k] * 1.6);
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
  window.MusicaSuoni = { SR, BATTERIA, passo, passi, rendi, assaggio, wav };
})();
