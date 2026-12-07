// ---------- Azioni rapide: combinazioni di tasti del controller (e scorciatoie da tastiera) che mandano comandi in chat ----------
// Si tiene premuta una levetta (L3 o R3), si premono fino a 4 tasti in ordine, si lascia la levetta: parte l'azione
// che ha quella combinazione. Ogni azione è un testo con uno o più comandi, ognuno chiuso da «;»:
//     /r 1d20+5; /w @ask Ci vediamo dopo; @echo;
//   - i comandi si cercano al momento (quelli del tavolo, delle nuove funzioni e dei plugin attivi: COMANDI_CHAT.elenco());
//   - @ask al posto di un'opzione (un nome, per esempio) fa comparire un menu a schermo con tutte le opzioni del comando:
//     A sceglie, B annulla (e chiude tutta l'azione); finché è aperto gli altri tasti non fanno niente;
//   - @echo: il controller scrive in chat (solo per chi lo usa) la combinazione e quanti comandi sono partiti;
//     !@echo: non scrive niente, nemmeno gli errori. Senza nessuno dei due, un comando che non esiste ferma l'azione e
//     lo spiega in chat, solo a chi l'ha premuta.
// Le stesse azioni partono anche da tastiera con Ctrl o Alt + un tasto (scelto in Impostazioni › Controller).
(function () {
  'use strict';
  const tr = window.tr || (s => s);
  const CHIAVE = 'libre-controller-azioni';
  const chatEl = () => document.getElementById('chatInput');
  const IMPLICITI = new Set(['plugin', 'plugins']);       // comandi gestiti a parte (pallino dei plugin)

  // ---------- Dove si salvano ----------
  // Come i tasti scelti: anche in un cookie (il localStorage cambia a ogni porta); se sono troppe, solo qui.
  const cookie = k => { const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; } };
  const valida = c => c && typeof c === 'object' && (c.strato === 'L' || c.strato === 'R') && Array.isArray(c.tasti) && typeof c.testo === 'string';
  function leggi() {
    let a = [];
    try { a = JSON.parse(cookie(CHIAVE) || localStorage.getItem(CHIAVE) || '[]'); } catch {}
    return Array.isArray(a) ? a.filter(valida).map(c => ({ id: String(c.id || Math.random().toString(36).slice(2, 8)), nome: String(c.nome || ''), strato: c.strato, tasti: c.tasti.map(Number).filter(Number.isInteger), tastiera: String(c.tastiera || ''), testo: c.testo })) : [];
  }
  let tutte = leggi();
  function salva() {
    const j = JSON.stringify(tutte);
    try { localStorage.setItem(CHIAVE, j); } catch {}
    try {
      const v = encodeURIComponent(j);
      document.cookie = CHIAVE + '=' + (v.length <= 3500 ? v : '') + '; path=/; max-age=' + (v.length <= 3500 ? 31536000 : 0) + '; SameSite=Lax';
    } catch {}
  }

  // ---------- I comandi della chat, cercati al momento ----------
  const elenco = () => { try { return window.COMANDI_CHAT && typeof COMANDI_CHAT.elenco === 'function' ? COMANDI_CHAT.elenco() : []; } catch { return []; } };
  const trova = nome => elenco().find(c => c.nomi.some(n => n.toLowerCase() === nome));
  const nomiTutti = () => elenco().flatMap(c => c.nomi.map(n => n.toLowerCase()));

  /** Divide il testo in comandi: ognuno chiuso da «;» (con «\\;» si scrive un punto e virgola dentro il messaggio). */
  function analizza(testo) {
    const out = { comandi: [], echo: '', errori: [] };
    let cur = '';
    const parti = [];
    for (let k = 0; k < testo.length; k++) {
      const ch = testo[k];
      if (ch === '\\' && testo[k + 1] === ';') { cur += ';'; k++; continue; }
      if (ch === ';') { parti.push(cur); cur = ''; continue; }
      cur += ch;
    }
    for (const p of parti) {
      const t = p.replace(/\s+/g, ' ').trim();
      if (!t) continue;
      if (/^(@echo|!@echo|@!echo)$/i.test(t)) { out.echo = /^@echo$/i.test(t) ? 'echo' : 'muto'; continue; }
      out.comandi.push(t);
    }
    const resto = cur.replace(/\s+/g, ' ').trim();
    if (resto) out.errori.push(tr('Manca il «;» dopo «{t}»: ogni comando va chiuso con «;».', { t: resto.length > 60 ? resto.slice(0, 60) + '…' : resto }));
    return out;
  }
  /** Un comando che non si può eseguire: una frase che dice qual è e perché. */
  function verifica(cmd) {
    if (!cmd.startsWith('/')) return null;                       // testo normale: va in chat com'è
    const m = /^\/(\S+)/.exec(cmd), nome = m ? m[1].toLowerCase() : '';
    if (!nome) return tr('C\'è un «/» senza il nome del comando.');
    if (IMPLICITI.has(nome)) return null;
    const c = trova(nome);
    if (!c) {
      const simili = [...new Set(nomiTutti().filter(n => n[0] === nome[0]))].slice(0, 4);
      return tr('Il comando «/{nome}» non esiste: non è tra quelli del tavolo né tra quelli dei plugin attivi.', { nome }) + (simili.length ? ' ' + tr('Forse intendevi: {l}.', { l: simili.map(n => '/' + n).join(', ') }) : '') + ' ' + tr('Scrivi /help in chat per l\'elenco.');
    }
    if (/(^|\s)@ask(\s|$)/.test(cmd) && typeof c.args !== 'function') return tr('Il comando «/{nome}» non ha opzioni da proporre: @ask non si può usare lì.', { nome });
    return null;
  }

  // ---------- Scrivere in chat ----------
  /** Una riga in chat che vede solo chi usa il controller (non parte verso gli altri). */
  function avviso(t) {
    try {
      const era = typeof netFromServer !== 'undefined' ? netFromServer : null;
      if (era !== null) netFromServer = true;
      try { addChat({ kind: 'text', text: t }); } finally { if (era !== null) netFromServer = era; }
    } catch { if (typeof setStatus === 'function') setStatus(t); }
  }
  /** Manda una riga come se fosse scritta nella casella della chat (stessi comandi, stessi plugin); il testo che c'era resta. */
  function invia(testo) {
    const c = chatEl(), prima = c.value, h = c.style.height;
    c.value = testo;
    try { sendChat(); } finally { c.value = prima; c.style.height = h; try { c.dispatchEvent(new Event('input', { bubbles: true })); } catch {} }
  }
  const pausa = ms => new Promise(r => setTimeout(r, ms));

  // ---------- Il menu di @ask ----------
  let ask = null;                       // { el, opz, i, ok }
  function scegli(titolo, opz) {
    return new Promise(ok => {
      chiudiAsk(null);
      const el = document.createElement('div');
      el.id = 'padAsk'; el.className = 'glass'; el.setAttribute('popover', 'manual'); el.setAttribute('role', 'listbox');
      const t = document.createElement('div'); t.className = 'askT'; t.textContent = titolo; el.append(t);
      opz.forEach((o, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'askV'; b.setAttribute('role', 'option'); b.setAttribute('data-noi18n', '');
        b.textContent = String(o.testo).trim() + (o.desc ? ' — ' + o.desc : '');
        b.addEventListener('pointerdown', e => e.preventDefault());
        b.addEventListener('mouseenter', () => { if (ask) { ask.i = i; evidenzia(); } });
        b.addEventListener('click', () => { if (ask) { ask.i = i; askConferma(); } });
        el.append(b);
      });
      const nota = document.createElement('div'); nota.className = 'askN';
      nota.textContent = tr('Scegli con la croce e conferma; annulla per chiudere.');
      el.append(nota);
      document.body.append(el);
      try { el.showPopover(); } catch {}
      ask = { el, opz, i: 0, ok };
      evidenzia();
    });
  }
  function evidenzia() {
    if (!ask) return;
    [...ask.el.querySelectorAll('.askV')].forEach((b, i) => { b.classList.toggle('su', i === ask.i); if (i === ask.i) try { b.scrollIntoView({ block: 'nearest' }); } catch {} });
  }
  function chiudiAsk(valore) {
    if (!ask) return;
    const a = ask; ask = null;
    try { a.el.hidePopover(); } catch {}
    a.el.remove();
    a.ok(valore);
  }
  const askAperto = () => !!ask;
  const askMuovi = d => { if (ask && d) { ask.i = (ask.i + d + ask.opz.length) % ask.opz.length; evidenzia(); } };
  const askConferma = () => { if (ask) chiudiAsk(ask.opz[ask.i].testo); };
  const askAnnulla = () => chiudiAsk(null);
  addEventListener('keydown', e => {
    if (!ask) return;
    if (e.key === 'ArrowDown') askMuovi(1);
    else if (e.key === 'ArrowUp') askMuovi(-1);
    else if (e.key === 'Enter') askConferma();
    else if (e.key === 'Escape') askAnnulla();
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  /** Sostituisce ogni @ask del comando con quello che si sceglie dal menu; null se si annulla o non ci sono opzioni. */
  async function risolviAsk(cmd, nomeAzione, muto) {
    const nome = (/^\/(\S+)/.exec(cmd) || [])[1] || '';
    const c = trova(nome.toLowerCase());
    let opz = [];
    try { opz = c && typeof c.args === 'function' ? c.args() : []; } catch {}
    opz = opz.filter((o, i) => o && o.testo && opz.findIndex(x => x.testo === o.testo) === i);
    if (!opz.length) {
      if (!muto) avviso(tr('Azione rapida «{nome}»: il comando «/{c}» non ha opzioni da proporre in questo momento per @ask (per esempio non c\'è nessun altro giocatore). Non è partito niente.', { nome: nomeAzione, c: nome }));
      return null;
    }
    let out = cmd;
    while (/(^|\s)@ask(\s|$)/.test(out)) {
      const v = await scegli('/' + nome, opz);
      if (v === null) return null;
      out = out.replace(/(^|\s)@ask(?=\s|$)/, (m, a) => a + String(v).trim());
    }
    return out;
  }

  // ---------- Eseguire un'azione ----------
  const tastiTesto = c => etichettaTesto(c.strato, c.tasti);
  let inCorso = false;
  async function eseguiAzione(c) {
    if (inCorso) return;
    inCorso = true;
    const nome = c.nome || tastiTesto(c);
    try {
      const a = analizza(c.testo), muto = a.echo === 'muto';
      const errori = a.errori.slice(), buoni = [];
      for (const cmd of a.comandi) { const e = verifica(cmd); if (e) errori.push(e); else buoni.push(cmd); }
      if (!chatEl() || typeof sendChat !== 'function') { if (!muto) avviso(tr('Le azioni rapide scrivono nella chat del tavolo: qui non c\'è.')); return; }
      if (errori.length && !muto) {
        avviso(tr('Azione rapida «{nome}» ({tasti}): errore, non è partito niente.', { nome, tasti: tastiTesto(c) }) + '\n' + errori.map(e => '• ' + e).join('\n'));
        return;
      }
      if (!buoni.length) { if (!muto) avviso(tr('Azione rapida «{nome}» ({tasti}): non ha nessun comando. Scrivili in Impostazioni › Controller, ognuno chiuso da «;».', { nome, tasti: tastiTesto(c) })); return; }
      let fatti = 0;
      for (let cmd of buoni) {
        if (/(^|\s)@ask(\s|$)/.test(cmd)) { cmd = await risolviAsk(cmd, nome, muto); if (cmd === null) return; }
        invia(cmd); fatti++;
        await pausa(140);
      }
      if (a.echo === 'echo') avviso(tr('Azione rapida «{nome}» ({tasti}): {n} comandi eseguiti.', { nome, tasti: tastiTesto(c), n: fatti }));
    } finally { inCorso = false; }
  }
  /** Una combinazione del controller (levetta tenuta e tasti premuti in ordine). */
  function esegui(strato, seq) {
    const c = tutte.find(x => x.strato === strato && x.tasti.length === seq.length && x.tasti.every((t, i) => t === seq[i]));
    if (!c) { if (typeof setStatus === 'function') setStatus(tr('Nessuna azione rapida per {t}.', { t: etichettaTesto(strato, seq) })); return false; }
    eseguiAzione(c);
    return true;
  }

  // ---------- Nomi dei tasti ----------
  const FRECCE = { 12: '▲', 13: '▼', 14: '◀', 15: '▶' };
  function nomeTasto(i) {
    if (FRECCE[i]) return FRECCE[i];
    const C = window.LibreController;
    return C && C.nomeTasto ? (C.nomeTasto(i) || String(i)) : String(i);
  }
  function etichettaTesto(strato, tasti) { return [nomeTasto(strato === 'L' ? 10 : 11)].concat(tasti.map(nomeTasto)).join(' + '); }
  const mettiEtichetta = (el, strato, tasti) => { el.textContent = ''; if (window.IC && IC.rich) IC.rich(el, etichettaTesto(strato, tasti)); else el.textContent = etichettaTesto(strato, tasti); };

  // ---------- Il riquadro mentre si tiene la levetta ----------
  let hudEl = null;
  function hud(strato, seq, catturando) {
    if (!hudEl) { hudEl = document.createElement('div'); hudEl.id = 'padCombo'; hudEl.className = 'glass'; hudEl.setAttribute('aria-hidden', 'true'); document.body.append(hudEl); }
    hudEl.hidden = false;
    const t = document.createElement('div'); t.className = 'cmbT';
    mettiEtichetta(t, strato, seq);
    const righe = [t];
    if (catturando) { const n = document.createElement('div'); n.className = 'cmbN'; n.textContent = tr('Premi i tasti in ordine (fino a 4), poi lascia la levetta.'); righe.push(n); }
    else {
      const mie = tutte.filter(c => c.strato === strato);
      if (!mie.length) { const n = document.createElement('div'); n.className = 'cmbN'; n.textContent = tr('Nessuna azione rapida: si creano in Impostazioni › Controller.'); righe.push(n); }
      for (const c of mie) {
        const dentro = c.tasti.length >= seq.length && seq.every((x, i) => c.tasti[i] === x);
        const r = document.createElement('div'); r.className = 'cmbR' + (dentro ? '' : ' no') + (dentro && c.tasti.length === seq.length ? ' ok' : '');
        const k = document.createElement('span'); k.className = 'cmbK'; k.textContent = ''; if (window.IC && IC.rich) IC.rich(k, c.tasti.map(nomeTasto).join(' ')); else k.textContent = c.tasti.map(nomeTasto).join(' ');
        const nm = document.createElement('span'); nm.textContent = c.nome || tr('(senza nome)'); nm.setAttribute('data-noi18n', '');
        r.append(k, nm); righe.push(r);
      }
    }
    hudEl.replaceChildren(...righe);
  }
  const hudChiudi = () => { if (hudEl) hudEl.hidden = true; };

  // ---------- Scorciatoie da tastiera: Ctrl o Alt + un tasto ----------
  const tastoNorm = e => { const m = /^Key([A-Z])$/.exec(e.code), d = /^Digit(\d)$/.exec(e.code); return m ? m[1].toLowerCase() : d ? d[1] : (e.code || e.key || '').toLowerCase(); };
  const comboTastiera = e => {
    if (e.metaKey || e.shiftKey || (e.ctrlKey === e.altKey)) return '';
    if (/^(Control|Alt|Shift|Meta)/.test(e.code || '')) return '';
    return (e.ctrlKey ? 'ctrl+' : 'alt+') + tastoNorm(e);
  };
  const nomeTastiera = s => s ? s.replace('ctrl+', 'Ctrl+').replace('alt+', 'Alt+').replace(/\+(\w)$/, (m, x) => '+' + x.toUpperCase()) : '';
  let catturaTastiera = null;
  addEventListener('keydown', e => {
    if (!e.isTrusted) return;
    if (catturaTastiera) {
      if (e.key === 'Escape') { const f = catturaTastiera; catturaTastiera = null; e.preventDefault(); e.stopPropagation(); f(null); return; }
      const s = comboTastiera(e);
      if (s) { const f = catturaTastiera; catturaTastiera = null; e.preventDefault(); e.stopPropagation(); f(s); }
      return;
    }
    if (e.repeat || ask) return;
    const s = comboTastiera(e);
    if (!s) return;
    const c = tutte.find(x => x.tastiera === s);
    if (!c) return;
    e.preventDefault(); e.stopPropagation();
    eseguiAzione(c);
  }, true);

  // ---------- Impostazioni › Controller › Azioni rapide ----------
  function impostazioni() {
    const radice = document.getElementById('controllerAzioni');
    if (!radice) return;
    let messaggio = '';
    const aggiorna = () => { salva(); };
    const sugg = {};          // id → popup di completamento

    function completamenti(testo, pos) {
      const prima = testo.slice(0, pos);
      let inizio = 0;
      for (let k = 0; k < prima.length; k++) { if (prima[k] === '\\') { k++; continue; } if (prima[k] === ';') inizio = k + 1; }
      const seg = prima.slice(inizio), lead = /^\s*/.exec(seg)[0].length, corpo = seg.slice(lead), da = inizio + lead;
      let m;
      if ((m = /^\/(\S*)$/.exec(corpo))) {
        const q = m[1].toLowerCase(), r = [];
        for (const c of elenco()) {
          const n = c.nomi.find(x => x.toLowerCase().startsWith(q));
          if (n === undefined || (q && c.nomi[0].toLowerCase() === q && c.nomi.length === 1)) continue;
          r.push({ ins: '/' + (q && n.toLowerCase() !== c.nomi[0].toLowerCase() ? n : c.nomi[0]) + ' ', mostra: '/' + c.nomi[0] + (c.uso ? ' ' + tr(c.uso) : ''), desc: c.desc ? tr(c.desc) : '', da });
        }
        return r;
      }
      if ((m = /^\/(\S+)\s+([\s\S]*)$/.exec(corpo))) {
        const c = trova(m[1].toLowerCase());
        if (!c || typeof c.args !== 'function') return [];
        const resto = m[2], ult = /(\S*)$/.exec(resto)[1], q = ult.toLowerCase(), daArg = pos - ult.length;
        let l = []; try { l = c.args(); } catch {}
        const r = l.filter(a => a.testo.toLowerCase().startsWith(q) && a.testo.trim().toLowerCase() !== q).map(a => ({ ins: a.testo, mostra: a.testo.trim(), desc: a.desc ? tr(a.desc) : '', da: daArg }));
        if (!/\s/.test(resto) && '@ask'.startsWith(q) && q !== '@ask') r.push({ ins: '@ask ', mostra: '@ask', desc: tr('un menu a schermo con le opzioni, al momento'), da: daArg });
        return r;
      }
      if (/^!?@?[a-z!@]*$/i.test(corpo) && corpo) {
        return ['@echo;', '!@echo;'].filter(x => x.startsWith(corpo.toLowerCase())).map(x => ({ ins: x, mostra: x, desc: x === '@echo;' ? tr('scrive la combinazione e quanti comandi sono partiti') : tr('niente scritto in chat, nemmeno gli errori'), da }));
      }
      return [];
    }
    function messaggi(testo) {
      const a = analizza(testo), e = a.errori.slice();
      for (const cmd of a.comandi) { const x = verifica(cmd); if (x) e.push(x); }
      return e;
    }

    function disegna() {
      radice.replaceChildren();
      const elencoEl = document.createElement('div'); elencoEl.className = 'azLista';
      for (const c of tutte) elencoEl.append(riga(c));
      if (!tutte.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = tr('Nessuna azione rapida. Creane una: poi tieni premuta una levetta e premi i tasti che hai registrato.'); elencoEl.append(p); }
      const nuova = document.createElement('button'); nuova.type = 'button'; nuova.className = 'btn small'; nuova.textContent = tr('Nuova azione rapida');
      nuova.addEventListener('click', () => { tutte.push({ id: Math.random().toString(36).slice(2, 8), nome: '', strato: 'L', tasti: [], tastiera: '', testo: '' }); aggiorna(); disegna(); });
      const nota = document.createElement('p'); nota.className = 'note azMsg'; nota.textContent = messaggio; nota.hidden = !messaggio;
      radice.append(elencoEl, nuova, nota, comandiDisponibili());
    }
    function comandiDisponibili() {
      const d = document.createElement('details'); d.className = 'azElenco';
      const s = document.createElement('summary'); s.textContent = tr('Comandi disponibili adesso'); d.append(s);
      d.addEventListener('toggle', () => {
        if (!d.open) return;
        const lista = elenco();
        const p = document.createElement('div'); p.className = 'azComandi';
        p.textContent = lista.map(c => '/' + c.nomi[0] + (c.uso ? ' ' + tr(c.uso) : '') + (c.desc ? ' — ' + tr(c.desc) : '')).join('\n') || tr('Nessun comando trovato.');
        const vecchio = d.querySelector('.azComandi'); if (vecchio) vecchio.remove();
        d.append(p);
      });
      return d;
    }
    function riga(c) {
      const r = document.createElement('div'); r.className = 'azRiga';
      const testa = document.createElement('div'); testa.className = 'row';
      const nome = document.createElement('input'); nome.type = 'text'; nome.className = 'azNome'; nome.value = c.nome; nome.placeholder = tr('Nome'); nome.maxLength = 40; nome.setAttribute('aria-label', tr('Nome'));
      nome.addEventListener('input', () => { c.nome = nome.value; aggiorna(); });
      const del = document.createElement('button'); del.type = 'button'; del.className = 'btn small'; del.textContent = tr('Elimina');
      del.addEventListener('click', () => { tutte = tutte.filter(x => x !== c); aggiorna(); disegna(); });
      testa.append(nome, del);

      const tasti = document.createElement('div'); tasti.className = 'row azTasti';
      const l1 = document.createElement('span'); l1.textContent = tr('Tasti');
      const et = document.createElement('b'); et.className = 'padTastoNome'; et.setAttribute('data-noi18n', '');
      if (c.tasti.length) mettiEtichetta(et, c.strato, c.tasti); else et.textContent = '—';
      const reg = document.createElement('button'); reg.type = 'button'; reg.className = 'btn small'; reg.textContent = tr('Registra');
      reg.addEventListener('click', () => {
        const C = window.LibreController;
        if (!C || !C.catturaCombo) return;
        if (reg.classList.contains('on')) { C.annullaCattura(); reg.classList.remove('on'); reg.textContent = tr('Registra'); return; }
        reg.classList.add('on'); reg.textContent = tr('Premi i tasti…');
        msg.hidden = false; msg.textContent = tr('Tieni premuta una levetta (L3 o R3), premi i tasti in ordine (fino a 4) e lascia la levetta. Serve un controller collegato.');
        C.catturaCombo((strato, seq) => {
          const doppia = tutte.find(x => x !== c && x.strato === strato && x.tasti.length === seq.length && x.tasti.every((t, i) => t === seq[i]));
          if (doppia) { messaggio = tr('La combinazione {t} è già usata da «{n}». Scegline un\'altra.', { t: etichettaTesto(strato, seq), n: doppia.nome || tr('(senza nome)') }); }
          else { c.strato = strato; c.tasti = seq; messaggio = ''; aggiorna(); }
          disegna();
        });
      });
      tasti.append(l1, et, reg);

      const tast = document.createElement('div'); tast.className = 'row azTasti';
      const l2 = document.createElement('span'); l2.textContent = tr('Tastiera');
      const et2 = document.createElement('b'); et2.className = 'padTastoNome'; et2.setAttribute('data-noi18n', ''); et2.textContent = nomeTastiera(c.tastiera) || '—';
      const reg2 = document.createElement('button'); reg2.type = 'button'; reg2.className = 'btn small'; reg2.textContent = tr('Registra');
      reg2.addEventListener('click', () => {
        if (catturaTastiera) { catturaTastiera(null); return; }
        reg2.classList.add('on'); reg2.textContent = tr('Premi Ctrl o Alt + un tasto…');
        catturaTastiera = s => {
          if (s) {
            const doppia = tutte.find(x => x !== c && x.tastiera === s);
            if (doppia) messaggio = tr('{t} è già usata da «{n}». Scegline un\'altra.', { t: nomeTastiera(s), n: doppia.nome || tr('(senza nome)') });
            else { c.tastiera = s; messaggio = ''; aggiorna(); }
          }
          disegna();
        };
      });
      const tog = document.createElement('button'); tog.type = 'button'; tog.className = 'btn small'; tog.textContent = tr('Togli'); tog.hidden = !c.tastiera;
      tog.addEventListener('click', () => { c.tastiera = ''; aggiorna(); disegna(); });
      tast.append(l2, et2, reg2, tog);

      const area = document.createElement('textarea'); area.className = 'azTesto'; area.rows = 3; area.value = c.testo; area.spellcheck = false;
      area.placeholder = '/r 1d20+5; /w @ask Ci vediamo dopo; @echo;';
      area.setAttribute('aria-label', tr('Comandi'));
      const msg = document.createElement('div'); msg.className = 'note azMsg'; msg.hidden = true;
      const pop = document.createElement('div'); pop.className = 'azSug glass'; pop.hidden = true; sugg[c.id] = pop;
      let voci = [], sel = 0;
      const mostraErrori = () => {
        const e = c.testo.trim() ? messaggi(c.testo) : [];
        msg.hidden = !e.length; msg.classList.toggle('err', !!e.length);
        msg.textContent = e.join('\n');
      };
      const chiudiSug = () => { pop.hidden = true; voci = []; };
      const aggSug = () => {
        voci = completamenti(area.value, area.selectionStart).slice(0, 8); sel = 0;
        pop.replaceChildren();
        if (!voci.length) { pop.hidden = true; return; }
        voci.forEach((v, i) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'azS' + (i === sel ? ' sel' : ''); b.setAttribute('data-noi18n', '');
          const a = document.createElement('b'); a.textContent = v.mostra; b.append(a);
          if (v.desc) { const d = document.createElement('span'); d.textContent = ' — ' + v.desc; b.append(d); }
          b.addEventListener('pointerdown', e => e.preventDefault());
          b.addEventListener('click', () => accetta(i));
          pop.append(b);
        });
        pop.hidden = false;
      };
      const accetta = i => {
        const v = voci[i]; if (!v) return;
        const pos = area.selectionStart;
        area.value = area.value.slice(0, v.da) + v.ins + area.value.slice(pos);
        const n = v.da + v.ins.length; area.setSelectionRange(n, n); area.focus();
        c.testo = area.value; aggiorna(); mostraErrori(); aggSug();
      };
      area.addEventListener('input', () => { c.testo = area.value; aggiorna(); mostraErrori(); aggSug(); });
      area.addEventListener('click', aggSug);
      area.addEventListener('blur', () => setTimeout(chiudiSug, 150));
      area.addEventListener('keydown', e => {
        if (pop.hidden || !voci.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = (sel + (e.key === 'ArrowDown' ? 1 : voci.length - 1)) % voci.length; [...pop.children].forEach((b, i) => b.classList.toggle('sel', i === sel)); e.preventDefault(); }
        else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); accetta(sel); }
        else if (e.key === 'Escape') { chiudiSug(); e.preventDefault(); e.stopPropagation(); }
      });
      const aiuto = document.createElement('div'); aiuto.className = 'note'; aiuto.textContent = tr('Un comando per riga o di seguito, ognuno chiuso da «;». @ask al posto di un nome fa scegliere dal menu. @echo; e !@echo; cambiano cosa scrive il controller in chat.');
      mostraErrori();
      r.append(testa, tasti, tast, area, pop, msg, aiuto);
      return r;
    }
    disegna();
    addEventListener('gamepadconnected', () => {});
  }

  window.LibreAzioni = { esegui, eseguiAzione, hud, hudChiudi, askAperto, askMuovi, askConferma, askAnnulla, scegli, analizza, verifica, tutte: () => tutte.slice(), avviso };
  impostazioni();
})();
