// ---------- Documenti condivisi: la parte di rete (scrivere insieme in tempo reale) ----------
// Il server (condiviso/motore-partita.js, «Documenti condivisi») tiene lo stato unito di ogni documento e gira gli
// aggiornamenti Yjs a chi lo ha aperto. Qui: l'elenco dei documenti che vedi, l'apertura di un documento (una
// «sessione» con il suo Y.Doc e i cursori degli altri), e gli intenti per crearlo, cambiarne la condivisione, eliminarlo.
// Sicurezza: il nome e il colore dei cursori degli altri li decide questa pagina dal nome vero di chi li ha mandati
// (il server scrive «from» sul messaggio), non da quello che dice il cursore.
(function () {
  const Y = () => window.LibreEditorDoc && window.LibreEditorDoc.yjs;
  const R = window.DocumentiRete = {};
  let lista = [], persone = [], io = null, ok = false;
  const sess = new Map();                           // id → sessione aperta
  const ascolto = new Set();
  const avvisa = () => { for (const f of ascolto) { try { f(); } catch (e) { console.error(e); } } };
  const rete = () => typeof NET !== 'undefined' && NET.on && !NET.offline && !NET.hostDown;
  const manda = (op, x) => { if (typeof intent === 'function') intent(op, x); };

  /** Ci sono i documenti condivisi: sei in una partita e il server li gestisce. */
  R.attivo = () => rete() && ok && !!Y();
  R.lista = () => lista;
  R.persone = () => persone;
  /** Il tuo nome (l'ID) e il colore che ti ha dato il master, per il tuo cursore. */
  R.mio = () => io;
  R.doc = id => lista.find(d => d.id === id) || null;
  R.ascolta = f => { ascolto.add(f); return () => ascolto.delete(f); };
  R.io = () => (typeof NET !== 'undefined' && NET.me) ? NET.me.token : '';
  R.sessione = id => sess.get(id) || null;

  R.dalServer = w => {
    lista = Array.isArray(w.lista) ? w.lista : []; persone = Array.isArray(w.persone) ? w.persone : []; ok = !!w.ok;
    io = w.io && typeof w.io === 'object' ? { nome: String(w.io.nome || '').slice(0, 40), colore: coloreOk(w.io.colore) } : null;
    for (const [id, s] of sess) {                    // un documento che sparisce dall'elenco si chiude
      const d = lista.find(x => x.id === id);
      if (!d) chiudiSessione(s, 'non lo vedi più');
      else if (s.puoi !== d.puoi && s.pronto) cambiaPuoi(s, d.puoi);
    }
    avvisa();
  };
  R.crea = x => manda('doc.create', x);
  R.meta = (id, patch) => manda('doc.meta', { id, ...patch });
  R.elimina = id => manda('doc.del', { id });
  R.nuovoId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const colore = nome => { let h = 0; for (const ch of String(nome || '')) h = (h * 31 + ch.charCodeAt(0)) % 360; return `hsl(${h} 70% 48%)`; };
  R.colore = colore;
  // i colori li dà il master (#rrggbb): qualsiasi altra cosa non finisce negli stili
  const coloreOk = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : '';
  R.coloreOk = coloreOk;
  const nomeDi = id => { const p = (NET.players || []).find(x => x.id === id); return p ? p.name : ''; };

  function cambiaPuoi(s, puoi) { s.puoi = puoi; if (s.cb.puoi) s.cb.puoi(puoi); if (puoi !== 'r') invia(s); }

  /** Apre un documento condiviso. cb: { stato(puoi), puoi(puoi), revoca(motivo), presenti() }. Restituisce la sessione. */
  R.apri = (id, cb) => {
    const L = Y(); if (!L) return null;
    if (sess.has(id)) chiudiSessione(sess.get(id), null, true);
    const { ydoc, awareness } = L.creaSessione();
    const s = { id, ydoc, awareness, cb: cb || {}, puoi: null, pronto: false, buf: [], timer: 0, timerAw: 0, nid: new Map(), svServer: null };
    sess.set(id, s);
    ydoc.on('update', (u, origine) => { if (origine === 'rete') return; s.buf.push(u); if (!s.timer) s.timer = setTimeout(() => { s.timer = 0; invia(s); }, 70); });
    awareness.on('update', ({ added, updated, removed }, origine) => {
      if (origine && origine.rete) {                  // di chi l'ha mandato (nid): serve a toglierlo quando se ne va
        for (const c of [...added, ...updated]) { let k = s.nid.get(origine.nid); if (!k) s.nid.set(origine.nid, k = new Set()); k.add(c); }
      } else if (!s.timerAw) s.timerAw = setTimeout(() => { s.timerAw = 0; mandaAw(s); }, 80);
      if (s.cb.presenti) s.cb.presenti(presentiDi(s));
    });
    s.chiudi = () => chiudiSessione(s, null, true);
    apriSuServer(s);
    return s;
  };
  const b64 = u => Y().b64(u);
  function apriSuServer(s) { if (!rete()) return; manda('doc.open', { id: s.id, sv: b64(Y().encodeStateVector(s.ydoc)) }); }
  function invia(s) {
    if (!s.buf.length || !s.pronto || s.puoi === 'r' || !rete()) return;
    const u = s.buf.length === 1 ? s.buf[0] : Y().mergeUpdates(s.buf);
    s.buf = [];
    manda('doc.update', { id: s.id, u: b64(u) });
  }
  function mandaAw(s) {
    if (!rete()) return;
    try { manda('doc.aw', { id: s.id, a: b64(Y().encodeAwarenessUpdate(s.awareness, [s.ydoc.clientID])) }); } catch {}
  }
  function presentiDi(s) {
    const out = [];
    for (const [cid, st] of s.awareness.getStates()) if (cid !== s.ydoc.clientID && st && st.user) out.push({ nome: st.user.name, colore: st.user.color });
    return out;
  }
  function chiudiSessione(s, motivo, daNoi) {
    if (sess.get(s.id) === s) sess.delete(s.id);
    clearTimeout(s.timer); clearTimeout(s.timerAw);
    if (daNoi) { try { s.awareness.setLocalState(null); mandaAw(s); } catch {} if (rete()) manda('doc.close', { id: s.id }); }
    try { s.awareness.destroy(); s.ydoc.destroy(); } catch {}
    s.chiusa = true;
    if (!daNoi && s.cb.revoca) s.cb.revoca(motivo || '');
  }

  R.ricevi = m => {
    const L = Y(), s = sess.get(m.id);
    if (!L || !s) return;
    switch (m.op) {
      case 'state': {
        try { if (m.u) L.applyUpdate(s.ydoc, L.unb64(m.u), 'rete'); } catch (e) { console.error('documento', e); }
        s.puoi = m.puoi; s.pronto = true;
        // quello che è stato scritto scollegati arriva al server (se si può scrivere)
        if (m.puoi !== 'r') {
          try {
            const mancante = L.encodeStateAsUpdate(s.ydoc, m.sv ? L.unb64(m.sv) : undefined);
            if (mancante.length > 2) manda('doc.update', { id: s.id, u: b64(mancante) });
          } catch {}
          s.buf = [];
        }
        if (s.cb.stato) s.cb.stato(m.puoi);
        mandaAw(s);
        return;
      }
      case 'u': try { L.applyUpdate(s.ydoc, L.unb64(m.u), 'rete'); } catch (e) { console.error('documento', e); } return;
      case 'aw': {
        const nome = String(m.nome || '').slice(0, 40) || nomeDi(m.from);
        if (!nome) return;
        try {
          const pulito = L.sanificaAwareness(L.unb64(m.a), nome, coloreOk(m.colore) || colore(nome));
          if (pulito) L.applyAwarenessUpdate(s.awareness, pulito, { rete: true, nid: m.from });
        } catch {}
        return;
      }
      case 'gone': {
        const k = s.nid.get(m.from);
        if (k) { L.removeAwarenessStates(s.awareness, [...k], { rete: true, nid: m.from }); s.nid.delete(m.from); }
        return;
      }
      case 'puoi': cambiaPuoi(s, m.puoi); return;
      case 'revoca': chiudiSessione(s, m.motivo); return;
      case 'resync': apriSuServer(s); return;
    }
  };
  // le «revoca» possono arrivare anche per un documento non aperto (non c'è sessione): niente da fare
  R.riconnesso = () => { for (const s of sess.values()) { s.pronto = false; apriSuServer(s); } };
})();
