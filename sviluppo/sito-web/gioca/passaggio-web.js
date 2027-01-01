// ---------- «Passa il testimone» sul sito: la campagna del browser o della cartella (vedi condiviso/passaggio.js) ----------
// Chi riceve sul sito la tiene nella memoria di questo browser. Se qui c'è già la stessa campagna, passata via e più
// vecchia, quella nuova prende il suo posto; altrimenti si aggiunge: non si sovrascrive mai niente.
(function () {
  'use strict';
  const P = window.LibrePassaggio, decod = new TextDecoder(), cod = new TextEncoder();
  const leggiT = b => { try { return b ? P.testimonePulito(JSON.parse(decod.decode(b))) : null; } catch { return null; } };
  const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');

  async function elenca(c, d = '', out = []) {
    for (const x of await c.elenca(d)) {
      if (x.name.startsWith('.')) continue;
      const p = d ? d + '/' + x.name : x.name;
      if (x.dir) await elenca(c, p, out); else out.push(p);
    }
    return out;
  }
  const testimone = async c => leggiT(await c.leggi(P.TESTIMONE));
  const segna = (c, t) => c.scrivi(P.TESTIMONE, JSON.stringify(t));

  const sorgente = (c, nome) => ({
    nome,
    elenca: async () => (await elenca(c)).sort(),
    leggi: p => c.leggi(p),
    testimone: () => testimone(c),
    segna: t => segna(c, t)
  });

  async function destinazione(info) {
    let vecchia = null;
    for (const x of await LibreCartella.salvate()) {
      const t = leggiT(await LibreCartella.leggiSalvato(x.id, P.TESTIMONE));
      if (t && t.id === info.id && t.passata && t.versione < info.versione) { vecchia = x; break; }
    }
    const file = new Map();                     // percorso → byte: si scrive tutto insieme alla fine
    const metti = (p, b) => { file.set(p, b); };
    let finale = null;
    return {
      async ho(p, h, peso) {
        if (!vecchia) return false;
        const b = await LibreCartella.leggiSalvato(vecchia.id, p);
        if (!b || b.length !== peso || await sha(b) !== h) return false;
        metti(p, b); return true;
      },
      metti,
      async concludi(elencoArrivato, t) {
        const nome = info.nome || 'Campagna';
        if (vecchia) {
          const c = await LibreCartella.apriSalvata(vecchia.id);
          for (const p of await elenca(c)) if (p.startsWith('backup/')) metti(p, await c.leggi(p));
        }
        metti(P.TESTIMONE, cod.encode(JSON.stringify(t)));
        const ora = Date.now();
        finale = await LibreCartella.salvaNelBrowser(nome, [...file].map(([p, b]) => [p, { b, t: ora }]));
        if (vecchia) await LibreCartella.eliminaSalvata(vecchia.id);
        return { nome, aggiornata: !!vecchia };
      },
      conferma: t => segna(finale, t),
      scarta() { file.clear(); }
    };
  }

  window.LibrePassaWeb = { sorgente, destinazione, testimone, riprendi: async c => segna(c, P.ripreso(await testimone(c))) };
})();
