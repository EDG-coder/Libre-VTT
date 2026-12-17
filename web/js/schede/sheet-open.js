// ---------- Modello «Open 5e»: tutto quello della scheda ufficiale, in un formato libero ----------
// Ha gli stessi campi (le stesse chiavi data-f) della scheda Standard di sheet-std.js: quello che
// scrivi in una lo ritrovi nell'altra (menu della finestra → «Vedi come scheda Standard/Open»), e le
// pagine sono le stesse tre, con le cose negli stessi posti.
// In più gli incantesimi sono un elenco che si allunga quanto serve: ogni incantesimo ha il suo
// titolo e, aprendolo, la descrizione, che si può mandare in chat.
//
// Si appoggia a sheets.js (fld, area, ck, rows, ABIL, SKILLS, bindField, chipsFor) e a
// sheet-std.js (COINS, stdSend, stdFire, stdBindImages, stdMigrate, schedaBindListe).

const OPEN_INV = 45;                       // righe dell'inventario (quelle vuote in fondo restano nascoste)
const MAX_INCANTESIMI = 200;               // per livello: un limite solo per sicurezza

// ---------- Pezzi ----------
const oBox = (titolo, dentro, cls = '') => IC.h(`<div class="box ${cls}"><h5>${titolo}</h5>${dentro}</div>`);
const oArea = (titolo, k, ph = '') => area(titolo, k, ph);
const oStat = (lab, dentro) => IC.h(`<div class="stat"><span class="lab">${lab}</span>${dentro}</div>`);

// Le stesse tre pagine della scheda Standard, nello stesso ordine (Base · Bio · Incantesimi): cambiando
// formato le cose restano dove le cerchi. Le colonne si adattano alla finestra (3, 2 o 1).
const oCol = (...box) => IC.h(`<div class="zsCol">${box.join('')}</div>`);

function openPagBase() {
  const abil = ABIL.map(([k, , nm]) => IC.h(`<div class="ab"><b title="${nm}">${nm.toUpperCase()}</b><input type="number" data-f="${k}" aria-label="Punteggio di ${nm}"><button type="button" class="rb" data-r="mod:${k}" data-c="mod:${k}" title="Prova di ${nm}"></button></div>`)).join('');
  const saves = ABIL.map(([k, , nm]) => IC.h(`<div class="rl2">${ck('sp_' + k, 'Competenza')}<span>${nm}</span><button type="button" class="rb" data-r="save:${k}" data-c="save:${k}"></button></div>`)).join('');
  const skills = SKILLS.slice().sort((a, b) => a[1].localeCompare(b[1], 'it')).map(([k, nm, a]) => {
    const sh = ABIL.find(x => x[0] === a)[1];
    return IC.h(`<div class="rl2">${ck('kp_' + k, 'Competenza')}${ck('ke_' + k, 'Maestria (competenza doppia)')}<span>${nm} <small>(${sh[0] + sh.slice(1).toLowerCase()})</small></span><button type="button" class="rb" data-r="skill:${k}" data-c="skill:${k}"></button></div>`);
  }).join('');
  const atk = IC.h(`<div class="oAtk">${rows(5, rigaAttacco)}</div><button type="button" class="oAdd oAtkAdd">＋ Aggiungi un attacco</button>`);
  const lim = rows(6, i => IC.h(`<div class="lf"><input type="text" data-f="lf${i}n" placeholder="Nome"><span class="rest" title="Si recupera con: riposo breve, riposo lungo, all'alba">${ck('lf' + i + 'b', 'Riposo breve')}${ck('lf' + i + 'l', 'Riposo lungo')}${ck('lf' + i + 'a', 'Alba')}</span><input type="number" data-f="lf${i}t" placeholder="Tot."><input type="number" data-f="lf${i}u" placeholder="Usi"></div>`));
  const inv = rows(OPEN_INV, i => IC.h(`<div class="iv"><input type="text" data-f="iv${i}n" placeholder="Oggetto"><input type="text" inputmode="decimal" data-f="iv${i}w" placeholder="kg"></div>`));
  return IC.h(`<div class="box oHead"><div class="hdr oHdr4 oHdr7">${fld('Classe', 'class')}${fld('Livello', 'level', 'number')}${fld('Razza', 'race')}${fld('Background', 'bg')}${fld('Allineamento', 'align')}${fld('Punti esperienza', 'xp')}${fld('Nome giocatore', 'player')}</div></div>
  <div class="zsCols">
    ${oCol(
      oBox('Caratteristiche', `<div class="abil oAbil">${abil}</div>
        <div class="hdr oHdr3" style="margin-top:8px">
          <div class="stat"><span class="lab">Ispirazione</span><span class="oInsp">${rows(4, i => ck('insp' + (i + 1), 'Ispirazione'))}</span></div>
          <div class="stat"><span class="lab">Reazione</span>${ck('reaz', 'Spunta: hai la reazione. Si toglie e si rimette a mano')}</div>
          <div class="stat"><span class="lab">Concentrazione</span>${ck('conc', 'Si spunta da sola quando usi un incantesimo a concentrazione, un clic la toglie. Se è spuntata, dopo i danni ti chiede il tiro salvezza')}</div>
          ${oStat('Bonus di competenza', '<output data-c="prof"></output>')}
          <label class="lab">Competenza a mano<input type="number" data-f="profb" placeholder="dal livello"></label></div>`),
      oBox('Tiri salvezza', saves),
      oBox('Abilità <small>(☐ competenza · ☐ maestria)</small>', skills + `<div class="stat" style="margin-top:6px"><span class="lab">Saggezza (Percezione) passiva</span><output data-c="pp"></output></div>`),
      oBox('Competenze e linguaggi', `
        <div class="rl2 oTicks"><span>Armature:</span>${ck('pa_l')} leggere ${ck('pa_m')} medie ${ck('pa_p')} pesanti ${ck('pa_s')} scudi</div>
        <div class="rl2 oTicks"><span>Armi:</span>${ck('pw_s')} semplici ${ck('pw_g')} da guerra ${ck('pw_a')} altro</div>
        <input type="text" data-f="pw_other" placeholder="Altre armi">
        <input type="text" data-f="prof_text1" placeholder="Altre competenze" style="margin-top:4px">
        <input type="text" data-f="prof_text2" placeholder="Altre competenze" style="margin-top:4px">
        <h5 style="margin-top:8px">Strumenti</h5>${rows(3, i => `<input type="text" data-f="tools${i + 1}" style="margin-bottom:4px">`)}
        <h5 style="margin-top:8px">Linguaggi</h5><input type="text" data-f="langs1"><input type="text" data-f="langs2" style="margin-top:4px">`))}
    ${oCol(
      oBox('Combattimento', `
        <div class="hdr oHdr3">${fld('Classe armatura', 'ac', 'number')}${fld('CA temporanea', 'actemp', 'number')}${fld('Velocità', 'speed')}</div>
        <div class="hdr oHdr3 oIni" style="margin-top:8px">${fld('Bonus iniziativa', 'initb', 'number')}${oStat('Iniziativa', '<button type="button" class="rb" data-r="init" data-c="init"></button>')}<span></span></div>
        <div class="hp" style="margin-top:8px">${fld('PF attuali', 'hp', 'number')}${fld('PF massimi', 'hpmax', 'number')}${fld('PF temporanei', 'hpt', 'number')}</div>
        <div class="hp" style="margin-top:8px">${fld('Dadi vita', 'hd')}${fld('Totali', 'hdt', 'number')}${fld('Usati', 'hdu', 'number')}</div>
        <div class="hp" style="margin-top:4px">${fld('Altri dadi vita', 'hd2')}${fld('Totali', 'hdt2', 'number')}${fld('Usati', 'hdu2', 'number')}</div>
        <div class="hdr oHdr3" style="margin-top:8px">${fld('Affaticamento', 'fatigue')}<label class="lab scuroLab">Scurovisione<input type="text" data-f="scuroV" placeholder="es. 60 ft, 18 m, no"><small class="scuroNota" aria-live="polite"></small></label>${fld('Visione', 'vision')}</div>
        <div class="ds"><span>Successi</span>${ck('ds1')}${ck('ds2')}${ck('ds3')}<span>Fallimenti</span>${ck('df1')}${ck('df2')}${ck('df3')}<small>Tiri salvezza contro la morte</small></div>`),
      oBox('Attacchi', atk + `<h5 style="margin-top:8px">Munizioni</h5>` +
        rows(3, i => `<div class="am"><input type="text" data-f="am${i}n" placeholder="Munizione"><input type="number" data-f="am${i}q" placeholder="Q.tà"></div>`)),
      oBox('Equipaggiamento', `<div class="hdr oArm">${fld('Armatura', 'ar_name')}${fld('CA', 'ar_ca', 'number')}${fld('Des max', 'ar_dexmax')}${fld('For', 'ar_for')}${fld('Scudo', 'ar_shield')}</div>
        <label class="rl2 oSvant">${ck('ar_dis')}<span>Svantaggio in Furtività</span></label>
        <div class="coins" style="margin-top:8px">${COINS.map(([k, l]) => fld(l, k, 'number')).join('')}</div>`),
      oBox('Inventario', `<div data-list="iv">${inv}</div><button type="button" class="oAdd" data-zs="more" data-for="iv">＋ Altre righe</button>
        <div class="hdr" style="margin-top:8px">${oStat('Peso trasportato (kg)', '<output data-c="wsum"></output>')}${oStat('Peso massimo (kg)', '<output data-c="wmax"></output>')}</div>`),
      oArea('Altro equipaggiamento', 'equip'))}
    ${oCol(
      oBox('Privilegi &amp; tratti limitati <small>(riposo breve · lungo · all\'alba)</small>', lim),
      oArea('Privilegi di classe', 'classf', 'Es. Ira [[1d12 | Dado ira]]'),
      oArea('Tratti razziali &amp; privilegi da background', 'racial'),
      oArea('Talenti', 'feats'),
      oArea('Altri privilegi e tratti', 'features', 'Es. Attacco furtivo [[2d6 | Furtivo]]'),
      oBox('Consumabili e oggetti magici', rows(6, i => `<div class="am"><input type="text" data-f="cn${i}n" placeholder="Consumabile"><input type="number" data-f="cn${i}u" placeholder="Nr. usi"></div>`) +
        `<h5 style="margin-top:8px">Oggetti magici armonizzati <small>(massimo 3)</small></h5>` + rows(3, i => `<input type="text" data-f="mi${i}" style="margin-bottom:4px">`)))}
  </div>`);
}

function openPagBio() {
  return IC.h(`<div class="box oHead"><div class="hdr oHdr4 oHdr7">${fld('Età', 'age')}${fld('Sesso', 'sex')}${fld('Altezza', 'height')}${fld('Peso', 'weight')}${fld('Occhi', 'eyes')}${fld('Carnagione', 'skin')}${fld('Capelli', 'hair')}</div></div>
  <div class="zsCols zsColsPari">
    ${oCol(oBox('Aspetto del personaggio', `<div class="sImg oImg" data-img="portrait"><span>Tocca per scegliere un'immagine</span></div><textarea data-f="look" placeholder="Com'è fatto"></textarea>`, 'oLungo'))}
    ${oCol(oArea('Tratti caratteriali', 'traits'), oArea('Ideali', 'ideals'), oArea('Legami', 'bonds'), oArea('Difetti', 'flaws'))}
    ${oCol(oBox('Fazione', `${fld('Nome', 'faction')}<div class="sImg oImg oImgSm" data-img="symbol"><span>Simbolo</span></div><textarea data-f="faction_text" placeholder="Note sulla fazione"></textarea>`), oArea('Nemici', 'enemies'))}
  </div>
  <div class="zsCols zsCols2">
    ${oArea('Tratti &amp; privilegi aggiuntivi', 'extra')}
    ${oArea('Note', 'notes')}
    ${oBox('Livello di follia <button type="button" class="oInfo" title="' + eh(INFO_FOLLIA) + '">che cos\'è?</button>', `<div class="row2">${fld('Livello', 'madness')}${fld('CD prova abilità', 'madcd', 'number')}</div>`, 'folliaBox')}
  </div>`);
}

function openPagIncantesimi() {
  const livelli = Array.from({ length: 10 }, (_, L) => IC.h(`<div class="box oLiv" data-liv="${L}">
      <h5>${L ? `Livello ${L}` : 'Trucchetti'}<small class="oConta"></small></h5>
      ${L ? `<div class="oSlot">${fld('Slot totali', 'sl' + L + 't', 'number')}${fld('Slot spesi', 'sl' + L + 'u', 'number')}</div>` : ''}
      <div class="oSpells"></div>
      <button type="button" class="oAdd">＋ ${L ? 'Aggiungi un incantesimo' : 'Aggiungi un trucchetto'}</button>
    </div>`)).join('');
  return IC.h(`<div class="box oHead"><div class="hdr oHdr4">${fld('Classe da incantatore', 'sc_class')}${fld('Caratteristica', 'sc_ab')}${fld('CD tiro salvezza', 'spcd', 'number')}
      <div class="stat"><span class="lab">Bonus di attacco</span><span class="row2"><input type="number" data-f="spatk"><button type="button" class="rb" data-r="spatk" title="Tira l'attacco con incantesimo">Tira</button></span></div></div>
      <p class="oHint">Scrivi il nome di ogni incantesimo nella sua riga; tocca ▸ per scriverne la descrizione. Con ⟦speechBalloon⟧ la mandi in chat, con ⟦gameDie⟧ tiri i dadi scritti come <b>[[8d6 | Danni]]</b>. La casella a sinistra segna gli incantesimi preparati.</p></div>
    <div class="oSpGrid">${livelli}</div>
    <div class="oSpNote">${oArea('Altri appunti sugli incantesimi', 'spells', 'Es. Dardo incantato [[3d4+3 | Dardo]]')}</div>`);
}

function dndHtml() {
  const pagine = [['Base', openPagBase()], ['Bio', openPagBio()], ['Incantesimi', openPagIncantesimi()]];
  return IC.h(`<div class="stabs">${pagine.map(([t], i) => `<button type="button"${i ? '' : ' class="on"'} data-pg="${i + 1}">${t}</button>`).join('')}</div>`) +
    pagine.map(([, h], i) => IC.h(`<div class="spage oPage" data-pg="${i + 1}"${i ? ' hidden' : ''}><div class="zsIn">${h}</div></div>`)).join('');
}

// una riga di attacco (le stesse chiavi an/ab/ad della scheda Standard)
const rigaAttacco = i => IC.h(`<div class="atk"><input type="text" data-f="an${i}" placeholder="Arma o attacco"><input type="text" inputmode="text" data-f="ab${i}" placeholder="Bonus att." title="Bonus per colpire (es. +5), oppure la CD di un incantesimo a tiro salvezza (es. CD 13)"><input type="text" data-f="ad${i}" placeholder="Danni / tipo (1d8+3)"><div class="bt"><button type="button" class="rb" data-r="atk:${i}">Tira per colpire</button><button type="button" class="rb" data-r="dmg:${i}">Tira i danni</button><button type="button" class="rb atkDel" data-del-atk="${i}" title="Togli questo attacco">✕ Togli</button></div></div>`);

// ---------- Gli incantesimi: un elenco che si allunga ----------
// Usano le stesse chiavi della scheda Standard: sp<livello>_<n> il nome, sp<livello>_<n>_d la
// descrizione, spk_<livello>_<n> «preparato». Qui le righe sono quante ne servono.
const spK = (L, i) => `sp${L}_${i}`;
const vuoto = v => !String(v ?? '').trim();
function quantiIncantesimi(s, L) {
  let n = 0;
  for (const k of Object.keys(s.f)) {
    const m = k.match(/^(?:sp|spk_)(\d)_(\d+)(?:_d)?$/);
    if (m && +m[1] === L && !vuoto(s.f[k])) n = Math.max(n, +m[2] + 1);
  }
  return Math.min(n, MAX_INCANTESIMI);
}

function rigaIncantesimo(L, i) {
  const k = spK(L, i);
  return IC.h(`<div class="oSp" data-i="${i}">
    <div class="oSpHead">
      ${L ? `<input type="checkbox" data-f="spk_${L}_${i}" title="Preparato">` : ''}
      <button type="button" class="oTog" title="Mostra o nascondi la descrizione" aria-expanded="false">▸</button>
      <input type="text" data-f="${k}" placeholder="${L ? 'Nome dell\'incantesimo' : 'Nome del trucchetto'}" autocomplete="off">
      <button type="button" class="oDie" title="Tira i dadi scritti nell'incantesimo">⟦gameDie⟧</button>
      <button type="button" class="oChat" title="Manda nome e descrizione in chat">⟦speechBalloon⟧</button>
      <button type="button" class="oDel" title="Togli questo incantesimo">✕</button>
    </div>
    <div class="oSpBody" hidden>
      <textarea data-f="${k}_d" placeholder="Scuola · tempo di lancio · gittata · componenti · durata&#10;&#10;Cosa fa. Metti [[8d6 | Danni]] per avere il tiro pronto."></textarea>
      <label class="oAtkChk"><input type="checkbox" class="oAtkBox"> Richiede un tiro per colpire (mettilo tra gli attacchi)</label>
    </div>
  </div>`);
}

// l'area della descrizione cresce con il testo (fino a un certo punto, poi scorre)
function allunga(ta) {
  ta.style.height = 'auto';
  ta.style.height = Math.min(Math.max(ta.scrollHeight + 2, 90), 600) + 'px';
}

function openSetup(w, root, s) {
  stdMigrate(s);
  stdBindImages(root, s);
  const aperti = new Set();                          // le descrizioni aperte (solo in questa finestra)

  function disegnaLivello(box) {
    const L = +box.dataset.liv, n = quantiIncantesimi(s, L);
    const lista = box.querySelector('.oSpells');
    lista.innerHTML = Array.from({ length: n }, (_, i) => rigaIncantesimo(L, i)).join('');
    lista.querySelectorAll('[data-f]').forEach(el => bindField(el, root, s));
    lista.querySelectorAll('.oSp').forEach(r => segna(r, L));
    box.querySelector('.oConta').textContent = n ? ` · ${n}` : '';
  }
  function segna(riga, L) {
    const i = +riga.dataset.i, k = spK(L, i), on = aperti.has(k);
    const tog = riga.querySelector('.oTog'), corpo = riga.querySelector('.oSpBody');
    corpo.hidden = !on;
    tog.textContent = on ? '▾' : '▸';
    tog.setAttribute('aria-expanded', on);
    tog.classList.toggle('has', !vuoto(s.f[k + '_d']));
    const chk = riga.querySelector('.oAtkBox');
    if (chk) chk.checked = !!s.f[k + '_att'];
    if (on) allunga(corpo.querySelector('textarea'));
  }
  root.querySelectorAll('.oLiv').forEach(disegnaLivello);

  // attacchi: almeno 5 righe, e tutte quelle già scritte (anche oltre)
  const atkBox = root.querySelector('.oAtk');
  const atkRighe = fino => {
    const n = atkBox.querySelectorAll('.atk').length;
    if (n >= fino) return null;
    atkBox.insertAdjacentHTML('beforeend', Array.from({ length: fino - n }, (_, j) => rigaAttacco(n + j)).join(''));
    const nuove = [...atkBox.querySelectorAll('.atk')].slice(n);
    nuove.forEach(r => r.querySelectorAll('[data-f]').forEach(el => bindField(el, root, s)));
    return nuove[0];
  };
  if (atkBox) atkRighe(quantiAttacchi(s));
  root._ridisegnaLivelli = () => root.querySelectorAll('.oLiv').forEach(disegnaLivello);
  if (atkBox) root._addAtk = atkRighe;               // per l'incantesimo con tiro per colpire
  schedaBindListe(root, s);                          // inventario: le righe vuote in fondo restano nascoste

  root.addEventListener('click', e => {
    const info = e.target.closest('.oInfo');
    if (info) { alert(info.title); return; }
    const delA = e.target.closest('[data-del-atk]');
    if (delA) { stdTogliAttacco(root, s, [...atkBox.children].indexOf(delA.closest('.atk'))); return; }
    if (e.target.closest('.oAtkAdd')) {
      const n = atkBox.querySelectorAll('.atk').length;
      if (n >= 200) return;
      const r = atkRighe(n + 1);
      if (r) r.querySelector('input').focus();
      return;
    }
    const box = e.target.closest('.oLiv');
    if (!box) return;
    const L = +box.dataset.liv;
    if (e.target.closest('.oAdd')) {
      const lista = box.querySelector('.oSpells');
      // le righe ancora vuote non sono salvate: si conta anche quelle già sullo schermo
      const i = Math.max(quantiIncantesimi(s, L), lista.children.length);
      if (i >= MAX_INCANTESIMI) return;
      lista.insertAdjacentHTML('beforeend', rigaIncantesimo(L, i));
      const r = lista.lastElementChild;
      r.querySelectorAll('[data-f]').forEach(el => bindField(el, root, s));
      aperti.add(spK(L, i)); segna(r, L);
      r.querySelector(`[data-f="${spK(L, i)}"]`).focus();
      box.querySelector('.oConta').textContent = ` · ${lista.children.length}`;
      return;
    }
    const riga = e.target.closest('.oSp');
    if (!riga) return;
    const i = +riga.dataset.i, k = spK(L, i);
    if (e.target.closest('.oTog')) {
      if (aperti.has(k)) aperti.delete(k); else aperti.add(k);
      segna(riga, L);
      if (aperti.has(k)) riga.querySelector('textarea').focus();
    } else if (e.target.closest('.oDie')) {
      stdFire(s, k);
    } else if (e.target.closest('.oChat')) {
      if (vuoto(s.f[k]) && vuoto(s.f[k + '_d'])) return;
      stdSend(s, k);
    } else if (e.target.closest('.oDel')) {
      const pieno = !vuoto(s.f[k]) || !vuoto(s.f[k + '_d']);
      if (pieno && !confirm(`Togliere «${String(s.f[k] || 'questo incantesimo').trim()}»?`)) return;
      // le righe dopo scalano di uno, così non restano buchi
      const n = Math.max(quantiIncantesimi(s, L), i + 1);
      for (let j = i; j < n; j++) {
        for (const suf of ['', '_d', '_att', '_atk']) {   // anche la spunta e il collegamento alla riga attacco
          const da = spK(L, j + 1) + suf, a = spK(L, j) + suf;
          if (s.f[da] !== undefined) s.f[a] = s.f[da]; else delete s.f[a];
        }
        const pa = `spk_${L}_${j}`, pb = `spk_${L}_${j + 1}`;
        if (s.f[pb] !== undefined) s.f[pa] = s.f[pb]; else delete s.f[pa];
        if (aperti.has(spK(L, j + 1))) aperti.add(spK(L, j)); else aperti.delete(spK(L, j));
      }
      disegnaLivello(box);
      schedaCambiata(s);
    }
  });
  root.addEventListener('change', e => {
    const chk = e.target.closest('.oAtkBox');
    if (!chk) return;
    const riga = chk.closest('.oSp'), L = +chk.closest('.oLiv').dataset.liv;
    spellAtkSet(root, s, spK(L, +riga.dataset.i), chk.checked);
    schedaCambiata(s);
  });
  root.addEventListener('input', e => {
    const ta = e.target.closest('.oSpBody textarea');
    if (ta) { allunga(ta); const r = ta.closest('.oSp'); segna(r, +ta.closest('.oLiv').dataset.liv); }
  });
}
