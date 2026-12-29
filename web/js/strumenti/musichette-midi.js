// ---------- Leggere un file MIDI dentro la griglia delle musichette ----------
// Le note si arrotondano al sedicesimo. Si dividono così: canale 10 = batteria; sotto il Do3 = bassi; dei canali che
// restano, il più acuto è la melodia, il secondo la seconda melodia, gli altri l'accompagnamento. Con un canale solo,
// la nota più alta di ogni attacco è la melodia e il resto l'accompagnamento.
(() => {
  const MAX_PASSI = 400 * 8, MAX_NOTE = 6000;
  // batteria General MIDI -> pezzi della griglia
  const BATTERIA = { 35: 0, 36: 0, 38: 1, 40: 1, 37: 12, 39: 2, 42: 3, 44: 3, 46: 4, 41: 5, 43: 5, 45: 6, 47: 6, 48: 7, 50: 7,
    49: 8, 52: 8, 55: 8, 57: 8, 51: 9, 53: 9, 59: 9, 56: 10, 54: 11, 75: 12, 76: 12, 77: 12, 69: 13, 70: 13, 82: 13 };
  // strumento General MIDI (da 0) -> il più vicino fra quelli delle musichette
  function strumento(p) {
    if (p < 8) return 'pianoforte';
    if (p === 9 || p === 11) return 'vibrafono';
    if (p < 16) return p === 13 ? 'xilofono' : 'marimba';
    if (p < 21) return 'organo';
    if (p < 24) return 'fisarmonica';
    if (p < 32) return 'chitarra';
    if (p < 40) return 'contrabbasso';
    if (p === 45 || p === 46) return 'pizzicato';
    if (p < 56) return 'archi';
    if (p === 58) return 'tuba';
    if (p < 64) return 'tromba';
    if (p < 68) return 'sax';
    if (p < 72) return 'clarinetto';
    if (p === 78) return 'fischio';
    if (p < 80) return 'flauto';
    if (p === 114) return 'steel';
    return 'synth';
  }
  function leggi(tampone) {
    const d = new DataView(tampone);
    let p = 0;
    const testo = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p++)); return s; };
    const u32 = () => { const v = d.getUint32(p); p += 4; return v; };
    const u16 = () => { const v = d.getUint16(p); p += 2; return v; };
    const variabile = () => { let v = 0, b; do { b = d.getUint8(p++); v = v * 128 + (b & 127); } while (b & 128); return v; };
    if (testo(4) !== 'MThd') throw new Error('MThd');
    const testa = u32(); u16(); const tracce = u16(), div = u16(); p = 8 + testa;
    if (!div || div & 0x8000) throw new Error('SMPTE');
    const note = [], programmi = {};
    let tempo = 0;
    for (let t = 0; t < tracce && p + 8 <= d.byteLength; t++) {
      const tipo = testo(4), lunga = u32(), fine = Math.min(d.byteLength, p + lunga);
      if (tipo !== 'MTrk') { p = fine; t--; continue; }
      let ora = 0, stato = 0;
      const aperte = new Map();
      while (p < fine) {
        ora += variabile();
        let b = d.getUint8(p);
        if (b & 128) { stato = b; p++; }
        if (stato === 0xff) {
          const meta = d.getUint8(p++), n = variabile();
          if (meta === 0x51 && n === 3 && !tempo) tempo = (d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2);
          p += n; stato = 0; continue;
        }
        if (stato === 0xf0 || stato === 0xf7) { p += variabile(); stato = 0; continue; }
        const che = stato & 0xf0, canale = stato & 15;
        const a = d.getUint8(p++), c = che === 0xc0 || che === 0xd0 ? 0 : d.getUint8(p++);
        const chiave = canale * 128 + a;
        if (che === 0xc0) { if (programmi[canale] === undefined) programmi[canale] = a; }
        else if (che === 0x90 && c > 0) { if (!aperte.has(chiave)) aperte.set(chiave, ora); }
        else if ((che === 0x80 || che === 0x90) && aperte.has(chiave)) {
          note.push({ canale, nota: a, da: aperte.get(chiave), a: ora }); aperte.delete(chiave);
        }
      }
      p = fine;
    }
    const passo = div / 2;                         // un passo è un ottavo
    const tondo = v => Math.round(v / passo * 2) / 2;
    const primo = note.length ? Math.floor(Math.min(...note.map(n => tondo(n.da))) / 8) * 8 : 0;   // via le battute vuote all'inizio
    const t = { mel: [], mel2: [], acc: [], bas: [], bat: [] };
    const suonate = [], viste = new Set();
    let tagliate = false, quante = 0;
    for (const n of note.sort((x, y) => x.da - y.da)) {
      const s = tondo(n.da) - primo, l = Math.min(64, Math.max(0.5, tondo(n.a) - tondo(n.da)));
      if (s >= MAX_PASSI || quante >= MAX_NOTE) { tagliate = true; continue; }
      let m = n.nota;
      if (n.canale === 9) {
        const r = BATTERIA[m];
        if (r !== undefined && !viste.has('b' + r + ':' + s)) { viste.add('b' + r + ':' + s); t.bat.push([r, s]); quante++; }
        continue;
      }
      while (m < 24) m += 12;
      while (m > 108) m -= 12;
      if (viste.has(m + ':' + s)) continue;
      viste.add(m + ':' + s); quante++;
      suonate.push({ canale: n.canale, m, s, l });
    }
    // divisione nelle parti
    const alte = suonate.filter(n => n.m >= 48);
    const canali = [...new Set(alte.map(n => n.canale))]
      .map(c => { const x = alte.filter(n => n.canale === c); return { c, media: x.reduce((a, n) => a + n.m, 0) / x.length, n: x.length }; })
      .filter(x => x.n >= Math.max(4, alte.length * 0.03))
      .sort((a, b) => b.media - a.media);
    const cima = new Map();
    if (canali.length < 2) for (const n of alte) cima.set(n.s, Math.max(cima.get(n.s) || 0, n.m));
    const quanti = { mel: new Map(), mel2: new Map(), acc: new Map(), bas: new Map() };
    for (const n of suonate) {
      let k = 'acc';
      if (n.m < 48) k = 'bas';
      else if (canali.length < 2) k = cima.get(n.s) === n.m ? 'mel' : 'acc';
      else if (n.canale === canali[0].c) k = 'mel';
      else if (canali.length > 2 && n.canale === canali[1].c) k = 'mel2';
      t[k].push([n.m, n.s, n.l]);
      quanti[k].set(n.canale, (quanti[k].get(n.canale) || 0) + 1);
    }
    // ogni parte prende lo strumento del canale che vi suona di più
    const str = {};
    for (const [k, conta] of Object.entries(quanti)) {
      const c = [...conta].sort((a, b) => b[1] - a[1])[0];
      if (c && programmi[c[0]] !== undefined) str[k] = strumento(programmi[c[0]]);
    }
    if (str.bas && !['contrabbasso', 'tuba', 'synth', 'pianoforte', 'organo'].includes(str.bas)) delete str.bas;
    const bpm = tempo ? Math.round(60000000 / tempo) : 120;
    return { bpm: Math.max(60, Math.min(220, bpm)), str, t, tagliate };
  }
  window.MusichetteMidi = { leggi };
})();
