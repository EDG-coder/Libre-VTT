// ---------- Libreria dei pacchetti extra: la finestra ----------
// Stili (oggetti e terreni per il map maker), mappe pronte e suoni, scaricati su richiesta (vedi
// libreria-deposito.js). Quello che si usa si copia nella campagna (scena, soundboard, musica): togliendo un
// pacchetto le scene e i suoni già aggiunti restano. Solo per chi conduce.
(function () {
  'use strict';
  const L = window.LibreLibreria, $ = id => document.getElementById(id);
  const lingua = () => window.LIBRE_I18N && LIBRE_I18N.lingua === 'en' ? 'en' : 'it';
  const nome = v => v[lingua()] || v.it;
  const peso = b => b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1024 / 1024).toFixed(1) + ' MB';
  const conduce = () => typeof isMaster !== 'function' || isMaster();
  const TIPI = [['tutti', 'Tutto'], ['stile', 'Stili'], ['mappe', 'Mappe pronte'], ['suoni', 'Suoni']];
  let dlg = null, scheda = 'tutti', dati = null, aperto = '', messaggio = '';
  const inCorso = new Map();                            // id -> quota scaricata (0..1)

  function el(tag, at, ...figli) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(at || {})) {
      if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...figli.filter(f => f != null && f !== false && f !== ''));
    return e;
  }
  const bottone = (testo, fn, classe = 'btn ghost') => el('button', { type: 'button', class: classe, text: testo, onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await fn(); } catch (err) { dici(err.message || String(err)); } finally { b.disabled = false; }
  } });
  function dici(t) { messaggio = t; const m = dlg && dlg.querySelector('.lbMsg'); if (m) { m.textContent = t; m.hidden = !t; } }

  // ---- usare quello che c'è dentro ----
  const fileDi = async (p, c, tipo) => new File([await L.leggi(p.id, c.file)], c.file.split('/').pop(), tipo ? { type: tipo } : {});
  const MIME = { mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4' };
  const audio = (p, c) => fileDi(p, c, MIME[c.file.split('.').pop().toLowerCase()]);

  async function aggiungiScena(p, c) {
    const f = await fileDi(p, c);
    dlg.close();
    if (/\.zip$/i.test(c.file)) await window.importaScena(f); else await window.importaMappeUvtt([f]);
    if (typeof setStatus === 'function') setStatus(tr('Aggiunta la scena «{n}».', { n: nome(c.nome) }));
  }
  async function aggiungiEffetto(p, c) {
    const file = await sndLib.add(await audio(p, c));
    const tutte = settings.soundboard;
    let b = tutte.boards.find(x => x.id === tutte.cur) || tutte.boards[0];
    if (!b) { b = { id: sndRid(), name: 'Soundboard 1', sounds: [] }; tutte.boards.push(b); tutte.cur = b.id; }
    if (b.sounds.some(s => s.file === file)) return dici(tr('«{n}» è già nella soundboard.', { n: nome(c.nome) }));
    if (sndTutti().length >= SND_TILES) return dici(tr('La soundboard è piena.'));
    const s = { id: sndRid(), title: nome(c.nome).slice(0, 40), img: '', file };
    b.sounds.push(s);
    sndPrepara(s); sndSalva(); sndCondividiTutti();
    dici(tr('«{n}» aggiunto alla soundboard «{s}».', { n: s.title, s: b.name }));
  }
  async function aggiungiMusica(p, c) {
    const n = await musLib.add(await audio(p, c));
    const id = 'f:' + n;
    if (!settings.music.list.some(x => x.id === id)) settings.music.list.push({ id, title: nome(c.nome).slice(0, 80), src: 'file', file: n });
    scheduleBoardSave(); musicRenderList(); musicScenaForm();
    dici(tr('«{n}» aggiunto alla musica.', { n: nome(c.nome) }));
  }
  function ascolta(p, c, b) {
    if (ascolta.a) { const era = ascolta.b === b; ascolta.ferma(); if (era) return; }
    return L.leggi(p.id, c.file).then(async blob => {
      const u = URL.createObjectURL(new Blob([blob], { type: MIME[c.file.split('.').pop().toLowerCase()] }));
      const a = new Audio(u); a.volume = 0.8;
      ascolta.a = a; ascolta.b = b; ascolta.u = u; b.textContent = tr('Ferma');
      a.onended = () => ascolta.ferma();
      await a.play();
    });
  }
  ascolta.ferma = () => { if (!ascolta.a) return; ascolta.a.pause(); URL.revokeObjectURL(ascolta.u); ascolta.b.textContent = tr('Ascolta'); ascolta.a = ascolta.b = null; };

  function voceContenuto(p, c) {
    const azioni = [];
    if (c.tipo === 'mappa') azioni.push(bottone(tr('Aggiungi come scena'), () => aggiungiScena(p, c)));
    if (c.tipo === 'effetto' || c.tipo === 'musica') {
      azioni.push(el('button', { type: 'button', class: 'btn ghost', text: tr('Ascolta'), onclick: e => ascolta(p, c, e.currentTarget)?.catch(err => dici(err.message)) }));
      azioni.push(c.tipo === 'effetto' ? bottone(tr('Alla soundboard'), () => aggiungiEffetto(p, c)) : bottone(tr('Alla musica'), () => aggiungiMusica(p, c)));
    }
    return el('li', { class: 'lbVoce' }, el('span', { class: 'lbVoceNome' }, nome(c.nome), c.autore ? el('small', { text: [c.autore, c.licenza].filter(Boolean).join(' · ') }) : null), ...azioni);
  }

  // ---- le schede dei pacchetti ----
  function card(p, inst, remoto) {
    const nuovo = inst && remoto && remoto.versione !== inst.versione;
    const mostrato = inst || remoto;
    const quota = inCorso.get(p.id);
    const azioni = [];
    if (quota != null) azioni.push(el('progress', { max: '1', value: String(quota), 'aria-label': tr('Scaricamento') }), el('span', { class: 'lbPerc', text: Math.round(quota * 100) + '%' }));
    else {
      if (!inst) azioni.push(bottone(tr('Scarica'), () => scarica(p.id), 'btn'));
      if (nuovo) azioni.push(bottone(tr('Aggiorna'), () => scarica(p.id), 'btn'));
      if (inst && inst.tipo !== 'stile') azioni.push(el('button', { type: 'button', class: 'btn', 'aria-expanded': String(aperto === p.id), text: aperto === p.id ? tr('Chiudi') : tr('Apri'), onclick: () => { aperto = aperto === p.id ? '' : p.id; disegna(); } }));
      if (inst) azioni.push(bottone(tr('Rimuovi'), () => rimuovi(inst)));
    }
    const ant = mostrato.anteprima ? L.anteprima(mostrato, mostrato.anteprima, dati.base, !!inst) : '';
    const img = el('div', { class: 'lbImg lbTipo-' + mostrato.tipo });
    if (ant) img.append(el('img', { src: ant, alt: '', loading: 'lazy', onerror: e => e.target.remove() }));
    else if (window.IC) img.append(IC.el({ stile: 'artistPalette', mappe: 'worldMap', suoni: 'speakerHighVolume' }[mostrato.tipo]));
    const tipo = TIPI.find(t => t[0] === mostrato.tipo)[1];
    return el('article', { class: 'lbCard' }, img,
      el('div', { class: 'lbInfo' },
        el('h4', { text: nome(mostrato.nome) }),
        el('p', { class: 'lbDesc', text: nome(mostrato.descrizione) }),
        el('p', { class: 'lbDati' }, el('span', { text: tr(tipo) }), ' · ', el('span', { text: peso(mostrato.bytes) }), ' · ',
          el('span', { text: [mostrato.autore, mostrato.licenza].filter(Boolean).join(' · ') })),
        inst ? el('p', { class: 'lbStato', text: nuovo ? tr('Sul computer · c\'è una versione nuova') : tr('Sul computer') }) : null,
        inst && inst.tipo === 'stile' ? el('p', { class: 'lbNota', text: tr('Oggetti e terreni sono nel map maker.') }) : null,
        el('div', { class: 'lbAzioni' }, ...azioni),
        inst && aperto === p.id ? el('ul', { class: 'lbVoci' }, ...inst.contenuto.map(c => voceContenuto(inst, c))) : null));
  }

  function disegna() {
    if (!dlg || !dlg.open) return;
    ascolta.ferma();
    const lista = dlg.querySelector('.lbLista');
    for (const b of dlg.querySelectorAll('.lbSchede button')) b.setAttribute('aria-pressed', String(b.dataset.tipo === scheda));
    dici(messaggio);
    if (!dati) { lista.replaceChildren(el('p', { class: 'note', text: tr('Un momento…') })); return; }
    const inst = new Map(dati.installati.map(p => [p.id, p])), rem = new Map((dati.catalogo || []).map(p => [p.id, p]));
    const tutti = [...new Set([...rem.keys(), ...inst.keys()])].map(id => [rem.get(id) || inst.get(id), inst.get(id), rem.get(id)])
      .filter(([p]) => scheda === 'tutti' || p.tipo === scheda);
    const avvisi = dati.catalogo ? [] : [el('p', { class: 'note lbOffline', text: tr('Il catalogo non si raggiunge (serve internet). Quello che hai già scaricato funziona lo stesso.') })];
    if (!tutti.length && dati.catalogo) avvisi.push(el('p', { class: 'note', text: tr('Qui non c\'è ancora niente.') }));
    lista.replaceChildren(...avvisi, ...tutti.map(([p, i, r]) => card(p, i, r)));
  }

  async function aggiorna() { try { dati = await L.stato(); } catch (e) { dati = { installati: await L.installati(), catalogo: null, base: '' }; } disegna(); }
  async function scarica(id) {
    inCorso.set(id, 0); dici(''); disegna();
    try {
      await L.scarica(id, q => {
        inCorso.set(id, q);
        const p = dlg.querySelector('.lbCard progress'); if (p) disegna();
      });
    } catch (e) { dici(tr('Non sono riuscito a scaricarlo: {e}', { e: e.message || e })); }
    finally { inCorso.delete(id); await aggiorna(); }
  }
  async function rimuovi(p) {
    const testo = p.tipo === 'stile' ? tr('Rimuovere «{n}» dal computer? Le scene già fatte restano; modificandole nel map maker le sue texture dei terreni non ci saranno più.', { n: nome(p.nome) })
      : tr('Rimuovere «{n}» dal computer? Scene e suoni che hai già aggiunto restano nella campagna.', { n: nome(p.nome) });
    if (!confirm(testo)) return;
    await L.rimuovi(p.id); if (aperto === p.id) aperto = ''; await aggiorna();
  }

  function costruisci() {
    // i testi passano già da tr(): il traduttore della pagina non deve ritradurli
    dlg = el('dialog', { id: 'libreriaDlg', 'aria-labelledby': 'lbTitolo', 'data-noi18n': true },
      el('div', { class: 'lbTesta' }, el('h3', { id: 'lbTitolo', text: tr('Libreria di pacchetti') }), el('button', { type: 'button', class: 'btn ghost lbX', 'aria-label': tr('Chiudi'), title: tr('Chiudi'), text: '✕', onclick: () => dlg.close() })),
      el('p', { class: 'lbSotto', text: tr('Pacchetti extra da scaricare quando servono. Restano sul computer e funzionano senza internet.') }),
      el('div', { class: 'lbSchede', role: 'group', 'aria-label': tr('Tipo') }, ...TIPI.map(([t, n]) => el('button', { type: 'button', 'data-tipo': t, text: tr(n), onclick: () => { scheda = t; disegna(); } }))),
      el('p', { class: 'lbMsg', role: 'status', hidden: true }),
      el('div', { class: 'lbLista' }),
      el('p', { class: 'lbPubblica' }, tr('Hai disegnato una mappa? Pubblicala nel nostro Discord: un admin può includerla in un pacchetto, con il tuo nome. Pubblica solo mappe fatte da te o che hai il diritto di condividere: chi la pubblica accetta che sia distribuita con licenza CC BY 4.0.'), ' ',
        el('a', { href: 'https://discord.gg/D9fA3fjqEW', target: '_blank', rel: 'noopener noreferrer', text: tr('Apri il Discord') })));
    dlg.addEventListener('close', () => { ascolta.ferma(); messaggio = ''; });
    document.body.appendChild(dlg);
  }

  function apri(tipo) {
    if (!conduce()) return;
    if (dlg && !dlg.open) { dlg.remove(); dlg = null; }        // rifatta a ogni apertura: segue la lingua
    if (!dlg) costruisci();
    if (tipo) scheda = tipo;
    const m = $('sceneMenu'); if (m) m.hidden = true;
    if (!dlg.open) dlg.showModal();
    disegna(); aggiorna();
  }
  window.apriLibreria = apri;
  for (const id of ['sceneLibreria', 'sbLibreria']) { const b = $(id); if (b) b.addEventListener('click', () => apri(id === 'sbLibreria' ? 'suoni' : '')); }
})();
