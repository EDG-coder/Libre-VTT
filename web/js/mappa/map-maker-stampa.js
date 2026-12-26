// ---------- Stampa in PDF del map maker ----------
// La mappa divisa in fogli, con caselle di 2,5 cm (un pollice), da usare al tavolo vero. Il PDF si scrive qui,
// senza librerie: ogni foglio è un'immagine JPEG con sotto il suo numero (riga e colonna).
(function () {
  const T = window.tr || (s => s);
  const PT = 72 / 25.4;                                   // punti PDF in un millimetro
  const CARTE = { a4: ['A4', 210, 297], a3: ['A3', 297, 420], lettera: ['Letter', 215.9, 279.4] };
  const LATO = 25, MARGINE = 10, DPI = 150;               // millimetri, millimetri, punti per pollice

  // quanti fogli servono, col foglio dritto o coricato: si sceglie quello che ne usa meno
  function fogli(w, h, carta) {
    const [, a, b] = CARTE[carta] || CARTE.a4;
    const prova = (lf, af) => {
      const cols = Math.floor((lf - 2 * MARGINE) / LATO), rows = Math.floor((af - 2 * MARGINE) / LATO);
      return { lf, af, cols, rows, nx: Math.ceil(w / cols), ny: Math.ceil(h / rows) };
    };
    const dritto = prova(a, b), coricato = prova(b, a);
    return coricato.nx * coricato.ny < dritto.nx * dritto.ny ? coricato : dritto;
  }

  // pagine: [{ jpeg: Uint8Array, px, py, x, y, w, h (punti), testo }], lf e af in punti → Blob del PDF
  function pdf(pagine, lf, af) {
    const enc = new TextEncoder(), pezzi = [], posti = [];
    let lungo = 0;
    const scrivi = x => { const b = typeof x === 'string' ? enc.encode(x) : x; pezzi.push(b); lungo += b.length; };
    const oggetto = (n, testa, dati) => {
      posti[n] = lungo; scrivi(n + ' 0 obj\n' + testa + '\n');
      if (dati) { scrivi('stream\n'); scrivi(dati); scrivi('\nendstream\n'); }
      scrivi('endobj\n');
    };
    const num = v => +v.toFixed(2);
    scrivi('%PDF-1.4\n');
    oggetto(1, '<< /Type /Catalog /Pages 2 0 R >>');
    oggetto(2, '<< /Type /Pages /Count ' + pagine.length + ' /Kids [' + pagine.map((_, i) => (4 + i * 3) + ' 0 R').join(' ') + '] >>');
    oggetto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    pagine.forEach((p, i) => {
      const n = 4 + i * 3;
      // l'immagine, la cornice sottile per tagliare e il numero del foglio
      const corpo = enc.encode(`q ${num(p.w)} 0 0 ${num(p.h)} ${num(p.x)} ${num(p.y)} cm /Im Do Q\n0.6 G 0.4 w ${num(p.x)} ${num(p.y)} ${num(p.w)} ${num(p.h)} re S\nBT /F 8 Tf 0.4 g ${num(p.x)} ${num(p.y - 12)} Td (${p.testo.replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&')}) Tj ET`);
      oggetto(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(lf)} ${num(af)}] /Resources << /XObject << /Im ${n + 2} 0 R >> /Font << /F 3 0 R >> >> /Contents ${n + 1} 0 R >>`);
      oggetto(n + 1, `<< /Length ${corpo.length} >>`, corpo);
      oggetto(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.px} /Height ${p.py} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
    });
    const tot = 4 + pagine.length * 3, xref = lungo;
    scrivi('xref\n0 ' + tot + '\n0000000000 65535 f \n');
    for (let n = 1; n < tot; n++) scrivi(String(posti[n]).padStart(10, '0') + ' 00000 n \n');
    scrivi(`trailer\n<< /Size ${tot} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(pezzi, { type: 'application/pdf' });
  }

  async function crea(api, carta, griglia, avanza) {
    const { w, h, nome } = api.P, f = fogli(w, h, carta);
    const z = Math.round(LATO / 25.4 * DPI), lato = LATO * PT, pagine = [];
    for (let riga = 0; riga < f.ny; riga++) for (let col = 0; col < f.nx; col++) {
      if (avanza && avanza(pagine.length + 1, f.nx * f.ny) === false) return null;
      const cw = Math.min(f.cols, w - col * f.cols), ch = Math.min(f.rows, h - riga * f.rows);
      const c = document.createElement('canvas'); c.width = cw * z; c.height = ch * z;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      const ox = -col * f.cols * z, oy = -riga * f.rows * z;
      api.disegnaPer(x, z, ox, oy, c.width, c.height);
      if (griglia) api.disegnaGriglia(x, z, ox, oy, w, h);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
      if (!blob) throw new Error(T('Il browser non riesce a preparare il foglio.'));
      pagine.push({
        jpeg: new Uint8Array(await blob.arrayBuffer()), px: c.width, py: c.height,
        x: MARGINE * PT, y: f.af * PT - MARGINE * PT - ch * lato, w: cw * lato, h: ch * lato,
        testo: `${nome || ''}  -  ${T('riga {r} di {rt}, colonna {c} di {ct}', { r: riga + 1, rt: f.ny, c: col + 1, ct: f.nx })}`
      });
    }
    return pdf(pagine, f.lf * PT, f.af * PT);
  }

  // la finestrella: formato, griglia, quanti fogli, «Scarica il PDF»
  function apri(api) {
    const radice = api.radice(), el = api.el;
    const vecchio = radice.querySelector('.mmCopie'); if (vecchio) vecchio.remove();
    let fermo = false;
    const carta = el('select', { id: 'mmCarta', onchange: () => conta() }, Object.entries(CARTE).map(([k, v]) => el('option', { value: k, text: v[0] })));
    if (/^en-(US|CA)$/i.test(navigator.language || '')) carta.value = 'lettera';
    const griglia = el('input', { id: 'mmStampaGriglia', type: 'checkbox', ...(api.P.libera ? {} : { checked: '' }) });
    const quanti = el('p', { class: 'mmNota', id: 'mmFogli' });
    const conta = () => { const f = fogli(api.P.w, api.P.h, carta.value); quanti.textContent = T('Fogli: {n} ({c} × {r} caselle per foglio)', { n: f.nx * f.ny, c: f.cols, r: f.rows }) + (f.nx * f.ny > 40 ? ' · ' + T('Sono tanti: controlla prima di stampare.') : ''); };
    const chiudi = () => { fermo = true; box.remove(); };
    const vai = el('button', { type: 'button', class: 'mmPrimario', onclick: async () => {
      vai.disabled = true; fermo = false;
      try {
        const blob = await crea(api, carta.value, griglia.checked, (n, tot) => { quanti.textContent = T('Preparo il foglio {n} di {t}…', { n, t: tot }); return !fermo; });
        if (blob) { api.scarica(blob, api.nomeFile() + '.pdf'); chiudi(); }
      } catch (err) { api.avviso(err.message); vai.disabled = false; conta(); }
    } }, el('span', { text: T('Scarica il PDF') }));
    const box = el('div', { class: 'mmCopie mmStampa', role: 'dialog', 'aria-label': T('Stampa in PDF') },
      el('div', { class: 'mmCopieTesta' }, el('h4', { text: T('Stampa in PDF') }), el('button', { type: 'button', class: 'mmIcona', title: T('Chiudi'), 'aria-label': T('Chiudi'), onclick: chiudi }, api.ico('chiudi'))),
      el('p', { class: 'mmNota', text: T('Caselle di 2,5 cm. Stampa al 100%, senza «adatta alla pagina».') }),
      el('label', { class: 'mmRigaStampa' }, el('span', { text: T('Foglio') }), carta),
      el('label', { class: 'mmRigaStampa' }, el('span', { text: T('Con la griglia') }), griglia),
      quanti, vai);
    radice.append(box); conta();
  }

  window.LibreMapStampa = { apri, crea, fogli, pdf };
})();
