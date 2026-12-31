// ---------- «Passa il testimone»: la campagna da un dispositivo all'altro, attraverso il relay ----------
// Chi ha la campagna apre nel relay una stanza «usa e getta» (ci entra come master), chi la riceve ci entra come
// giocatore: il relay è quello di sempre, non cambia e non salva niente. Lo stesso codice gira nell'app (Node) e sul
// sito (browser).
//
//   - Il codice di passaggio (12 caratteri, mai mandato al relay) dà due cose: la chiave della stanza e la chiave che
//     cifra tutto quello che passa (AES-GCM). Il relay vede solo byte cifrati.
//   - Passano solo i file che dall'altra parte mancano o sono diversi (impronta sha256 di ognuno).
//   - data/testimone.json dice chi ha la campagna: { id, versione, passata: null | { a, quando } }. Resta di ogni
//     dispositivo, non viaggia. Chi l'ha passata non la può più aprire finché non la riprende.
//   - Chi manda si blocca solo quando l'altro ha scritto tutto, e lo conferma: non ci sono mai due testimoni.
//
//   LibrePassaggio.invia({ sorgente, relay, codice, avanza }) → { fine: Promise, annulla() }
//       sorgente: { nome, elenca() → [percorsi], leggi(p) → byte, testimone() → oggetto|null, segna(oggetto) }
//   LibrePassaggio.ricevi({ relay, codice, dispositivo, apri, avanza }) → { fine: Promise, annulla() }
//       apri(info) → { ho(p, impronta, peso) → bool, metti(p, byte), concludi(file, testimone) → risultato,
//                       conferma(testimone), scarta() }
'use strict';
(function (radice, fabbrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabbrica();
  else radice.LibrePassaggio = fabbrica();
})(typeof self !== 'undefined' ? self : this, function () {
  const TESTIMONE = 'data/testimone.json';
  const PEZZO = 256 * 1024;                 // in base64 sta sotto i 512 KB che il relay accetta da un giocatore
  const PAUSA_MS = 40;                      // chi riceve chiede al massimo 25 volte al secondo (il relay ne vuole < 30)
  const ATTESA_MS = 15 * 60 * 1000;         // il codice vale un quarto d'ora
  const SILENZIO_MS = 60 * 1000;
  const SILENZIO_DI_LA_MS = 5 * 60 * 1000;   // chi riceve può metterci un po' a confrontare e scrivere i file
  const MAX_FILE = 512 * 1024 * 1024, MAX_TOTALE = 4 * 1024 * 1024 * 1024;
  const ALFABETO = '23456789ABCDEFGHJKMNPQRSTVWXYZ';   // senza 0 O 1 I L U: si legge e si scrive senza sbagliare
  const cod = new TextEncoder(), dec = new TextDecoder();
  const sub = () => globalThis.crypto.subtle;
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const sha = async b => hex(await sub().digest('SHA-256', b));
  const dorme = ms => new Promise(ok => setTimeout(ok, ms));

  function nuovoCodice() {
    let s = '';
    while (s.length < 12) for (const x of globalThis.crypto.getRandomValues(new Uint8Array(16))) if (x < 240 && s.length < 12) s += ALFABETO[x % 30];
    return s.match(/.{4}/g).join('-');
  }
  function pulisciCodice(testo) {
    const s = String(testo || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    return s.length === 12 && [...s].every(c => ALFABETO.includes(c)) ? s : null;
  }

  /** Un percorso che si può scrivere dentro la campagna: niente «..», niente nascosti, niente percorsi assoluti. */
  function percorsoBuono(p) {
    if (typeof p !== 'string' || !p || p.length > 400 || /[\\\u0000-\u001f:]/.test(p)) return false;
    return p.split('/').every(x => x && !x.startsWith('.') && !x.endsWith('.') && !x.endsWith(' '));
  }
  /** I file che restano di ogni dispositivo: il testimone e i backup. */
  const resta = p => p === TESTIMONE || p.startsWith('backup/');
  function testimonePulito(t) {
    if (!t || typeof t !== 'object' || !/^[a-f0-9]{32}$/.test(t.id)) return null;
    const p = t.passata && typeof t.passata === 'object' ? { a: String(t.passata.a || '').slice(0, 60), quando: +t.passata.quando || 0 } : null;
    return { id: t.id, versione: Math.max(0, Math.floor(+t.versione) || 0), passata: p };
  }
  const nuovoId = () => hex(globalThis.crypto.getRandomValues(new Uint8Array(16)));
  /** «Riprendi il testimone»: da qui è una campagna per conto suo, così non si confonde con quella passata. */
  const ripreso = t => ({ id: nuovoId(), versione: (t && +t.versione || 0) + 1, passata: null });

  // ---- chiavi e cifratura ----
  async function chiavi(codice) {
    const c = pulisciCodice(codice);
    if (!c) throw new Error('Il codice di passaggio non è giusto: sono 12 lettere e numeri.');
    const seme = new Uint8Array(await sub().digest('SHA-256', cod.encode('libre-passa|stanza|' + c)));
    const pkcs8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20, ...seme]);
    const privata = await sub().importKey('pkcs8', pkcs8, { name: 'Ed25519' }, true, ['sign']);
    const x = (await sub().exportKey('jwk', privata)).x.replace(/-/g, '+').replace(/_/g, '/');
    const pubblica = hex(Uint8Array.from(atob(x), ch => ch.charCodeAt(0)));
    const cifra = await sub().importKey('raw', await sub().digest('SHA-256', cod.encode('libre-passa|cifra|' + c)), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { privata, pubblica, cifra, stanza: await sha(cod.encode('libre-vtt-stanza|' + pubblica)) };
  }
  const aB64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const daB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function chiudi(k, verso, testa, dati) {
    const t = cod.encode(JSON.stringify(testa)), d = dati || new Uint8Array(0);
    const chiaro = new Uint8Array(4 + t.length + d.length);
    new DataView(chiaro.buffer).setUint32(0, t.length); chiaro.set(t, 4); chiaro.set(d, 4 + t.length);
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await sub().encrypt({ name: 'AES-GCM', iv, additionalData: cod.encode(verso) }, k, chiaro));
    const tutto = new Uint8Array(12 + c.length); tutto.set(iv); tutto.set(c, 12);
    return aB64(tutto);
  }
  async function apriMsg(k, verso, testo) {
    const b = daB64(testo);
    const chiaro = new Uint8Array(await sub().decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: cod.encode(verso) }, k, b.subarray(12)));
    const n = new DataView(chiaro.buffer).getUint32(0);
    return { testa: JSON.parse(dec.decode(chiaro.subarray(4, 4 + n))), dati: chiaro.subarray(4 + n) };
  }
  const indirizzo = (relay, stanza, ruolo) => String(relay).replace(/\/+$/, '') + '/v1/stanza/' + stanza + (ruolo ? '?ruolo=' + ruolo : '');

  // ======================= chi manda =======================
  function invia({ sorgente, relay, codice, avanza = () => {} }) {
    let finito = false, ws = null, timer = 0, battito = 0, chiude;
    const fine = new Promise((ok, no) => {
      chiude = (errore, risultato) => {
        if (finito) return;
        finito = true; clearTimeout(timer); clearInterval(battito);
        const w = ws; ws = null;
        // un attimo perché l'ultimo messaggio parta prima di chiudere la stanza
        setTimeout(() => { try { w && w.close(1000); } catch {} }, errore ? 0 : 500);
        errore ? no(errore) : ok(risultato);
      };
    });
    const scade = (ms, testo) => { clearTimeout(timer); timer = setTimeout(() => chiude(new Error(testo)), ms); };

    (async () => {
      const k = await chiavi(codice);
      const t = testimonePulito(await sorgente.testimone()) || { id: nuovoId(), versione: 0, passata: null };
      if (t.passata) throw new Error('Questa campagna è già passata a un altro dispositivo: prima riprendila.');
      const file = [], dove = new Map();
      let totale = 0;
      for (const p of await sorgente.elenca()) {
        if (resta(p) || !percorsoBuono(p)) continue;
        const b = await sorgente.leggi(p);
        if (!b) continue;
        if (b.length > MAX_FILE || (totale += b.length) > MAX_TOTALE) throw new Error('La campagna è troppo grande per passarla così.');
        const h = await sha(b);
        file.push([p, b.length, h]); dove.set(h, p);
        if (finito) return;
      }
      const elenco = cod.encode(JSON.stringify(file)), improntaElenco = await sha(elenco);
      let ultimo = null;                     // { h, b }: l'ultimo file letto (i pezzi arrivano in ordine)
      let chi = '', nomeChi = '', dati = 0;
      if (finito) return;

      ws = new WebSocket(indirizzo(relay, k.stanza, 'master'));
      scade(ATTESA_MS, 'Nessuno ha inserito il codice: riprova quando l\'altro dispositivo è pronto.');
      battito = setInterval(() => { try { ws && ws.readyState === 1 && ws.send('ping'); } catch {} }, 25000);
      ws.onopen = async () => {
        const ts = Date.now();
        const firma = hex(await sub().sign({ name: 'Ed25519' }, k.privata, cod.encode(`libre-vtt-relay|v1|${k.stanza}|${ts}`)));
        ws && ws.send(JSON.stringify({ t: 'master', codice: k.pubblica, ts, firma }));
      };
      ws.onclose = ws.onerror = () => chiude(new Error('Il collegamento col relay è caduto: riprova.'));
      let coda = Promise.resolve();
      const manda = async (id, testa, d) => { const m = await chiudi(k.cifra, 'a-chi-riceve', testa, d); if (ws && ws.readyState === 1) ws.send(id + '\n' + m); };
      async function uno(d) {
        if (d[0] === '{') {
          const m = JSON.parse(d);
          if (m.t === 'pronto') avanza({ fase: 'attesa' });
          else if (m.t === 'rifiutato') chiude(new Error(String(m.motivo || 'Il relay ha rifiutato il collegamento.').slice(0, 200)));
          return;
        }
        if (d === 'pong' || d[0] === '+') return;
        if (d[0] === '-') {
          if (d.slice(1, 9) === chi) chiude(new Error('L\'altro dispositivo si è scollegato: la campagna è ancora qui.'));
          return;
        }
        const i = d.indexOf('\n'); if (i <= 0) return;
        const id = d.slice(0, i);
        let m; try { m = (await apriMsg(k.cifra, 'a-chi-manda', d.slice(i + 1))).testa; } catch { return; }   // non ha il codice
        if (!chi) { if (m.t !== 'ciao') return; chi = id; nomeChi = String(m.dispositivo || '').slice(0, 60) || 'un altro dispositivo'; }
        if (id !== chi) return;
        scade(SILENZIO_DI_LA_MS, 'L\'altro dispositivo non risponde più: la campagna è ancora qui.');
        if (m.t === 'ciao') await manda(id, { t: 'info', nome: sorgente.nome, id: t.id, versione: t.versione + 1, peso: elenco.length, impronta: improntaElenco });
        else if (m.t === 'dammi') {
          let b = elenco;
          if (m.h !== improntaElenco) {
            if (!ultimo || ultimo.h !== m.h) { const p = dove.get(m.h); if (!p) return; ultimo = { h: m.h, b: await sorgente.leggi(p) }; }
            b = ultimo.b;
          }
          const pezzo = b.subarray(m.da, m.da + PEZZO);
          if (m.h !== improntaElenco) { dati += pezzo.length; avanza({ fase: 'invio', byte: dati, a: nomeChi }); }
          await manda(id, { t: 'pezzo', h: m.h, da: m.da }, pezzo);
        } else if (m.t === 'fatto') {
          // l'altro ha scritto tutto: da adesso il testimone è suo
          await sorgente.segna({ id: t.id, versione: t.versione + 1, passata: { a: nomeChi, quando: Date.now() } });
          await manda(id, { t: 'ok' });
          chiude(null, { a: nomeChi });
        }
      }
      ws.onmessage = e => { const d = String(e.data); coda = coda.then(() => finito ? null : uno(d)).catch(err => chiude(err)); };
    })().catch(e => chiude(e));
    return { fine, annulla: () => chiude(new Error('annullato')) };
  }

  // ======================= chi riceve =======================
  function ricevi({ relay, codice, dispositivo, apri, avanza = () => {} }) {
    let finito = false, ws = null, dest = null;
    const annullato = () => { if (finito) throw new Error('annullato'); };
    const lavoro = (async () => {
      const k = await chiavi(codice);
      const manda = async testa => { const m = await chiudi(k.cifra, 'a-chi-manda', testa); annullato(); ws.send(m); };
      let arrivati = [], sveglia = null, errore = null;
      const prossimo = async () => {
        while (!arrivati.length) {
          if (errore) throw errore;
          await new Promise((ok, no) => {
            const t = setTimeout(() => no(new Error('L\'altro dispositivo non risponde più.')), SILENZIO_MS);
            sveglia = () => { clearTimeout(t); ok(); };
          });
          annullato();
        }
        return arrivati.shift();
      };
      const svegliati = () => { const s = sveglia; sveglia = null; s && s(); };
      const collega = () => new Promise((ok, no) => {
        const w = new WebSocket(indirizzo(relay, k.stanza));
        ws = w; errore = null; arrivati = [];
        let coda = Promise.resolve();
        w.onopen = () => ok();
        w.onmessage = e => {
          const d = String(e.data);
          if (d === 'pong' || d[0] === '{') return;
          coda = coda.then(async () => { arrivati.push(await apriMsg(k.cifra, 'a-chi-riceve', d)); svegliati(); }).catch(() => {});
        };
        w.onclose = e => { errore = Object.assign(new Error(e && e.code === 4004 ? 'Non trovo nessuno con questo codice: controllalo, e tieni aperta la schermata sull\'altro dispositivo.' : 'Il collegamento è caduto: riprova.'), { codice: e && e.code }); no(errore); coda.then(svegliati); };
        w.onerror = () => { errore = errore || new Error('Il relay non risponde: controlla internet e riprova.'); no(errore); svegliati(); };
      });

      // «ciao», e la risposta con le informazioni (chi manda può aprire la stanza un attimo dopo: si riprova)
      let info = null;
      for (let prova = 0; !info; prova++) {
        annullato();
        try {
          await collega(); await manda({ t: 'ciao', dispositivo });
          const m = await prossimo();
          if (m.testa.t === 'info') info = m.testa;
        } catch (e) {
          try { ws.close(); } catch {}
          if (finito || e.codice !== 4004 || prova >= 5) throw e;
          await dorme(1500);
        }
      }
      let ultimaRichiesta = 0;
      async function scarica(h, peso, conta) {
        if (!(peso >= 0 && peso <= MAX_FILE)) throw new Error('La campagna è troppo grande per passarla così.');
        const b = new Uint8Array(peso);
        for (let da = 0; da < peso;) {
          const fra = ultimaRichiesta + PAUSA_MS - Date.now(); if (fra > 0) await dorme(fra);
          ultimaRichiesta = Date.now();
          await manda({ t: 'dammi', h, da });
          const m = await prossimo();
          if (m.testa.t !== 'pezzo' || m.testa.h !== h || m.testa.da !== da || !m.dati.length) throw new Error('È arrivato qualcosa di sbagliato: riprova.');
          b.set(m.dati, da); da += m.dati.length;
          if (conta) conta(m.dati.length);
        }
        if (await sha(b) !== h) throw new Error('Un file è arrivato rovinato: riprova.');
        return b;
      }
      const file = JSON.parse(dec.decode(await scarica(info.impronta, info.peso)));
      const t = testimonePulito({ id: info.id, versione: info.versione, passata: null });
      if (!t || !Array.isArray(file) || file.length > 100000 || !file.every(f => Array.isArray(f) && percorsoBuono(f[0]) && !resta(f[0]) && /^[a-f0-9]{64}$/.test(f[2]))
        || file.reduce((s, f) => s + (+f[1] || 0), 0) > MAX_TOTALE) throw new Error('La campagna arrivata non è valida.');
      dest = await apri({ nome: String(info.nome || '').slice(0, 60), id: t.id, versione: t.versione });
      const mancano = [];
      for (const f of file) if (!await dest.ho(f[0], f[2], f[1])) mancano.push(f);
      const totale = mancano.reduce((s, f) => s + f[1], 0);
      let fatti = 0;
      avanza({ fase: 'arrivo', byte: 0, totale });
      for (const [p, peso, h] of mancano) {
        await dest.metti(p, await scarica(h, peso, n => avanza({ fase: 'arrivo', byte: fatti += n, totale })));
        annullato();
      }
      // si scrive tutto, ma ancora «in attesa»: la si sblocca solo quando chi l'ha mandata ha bloccato la sua
      const risultato = await dest.concludi(file, { ...t, passata: { a: '', quando: Date.now() } });
      const scritto = dest;
      dest = null;
      let confermato = false;
      try { await manda({ t: 'fatto' }); confermato = (await prossimo()).testa.t === 'ok'; } catch {}
      if (confermato) await scritto.conferma(t);
      return { ...risultato, confermato, byte: totale, file: mancano.length };
    })();
    const fine = lavoro.catch(async e => { if (dest) await dest.scarta(); throw e; }).finally(() => { finito = true; try { ws && ws.close(1000); } catch {} });
    return { fine, annulla: () => { finito = true; try { ws && ws.close(1000); } catch {} } };
  }

  return { TESTIMONE, nuovoCodice, pulisciCodice, percorsoBuono, resta, testimonePulito, ripreso, nuovoId, invia, ricevi };
});
