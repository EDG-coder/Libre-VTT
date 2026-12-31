// La chat, oltre ai messaggi (disegnati in script.js): giorni e raggruppamento, foto profilo, «Parla come»
// e la ricerca. Si carica dopo script.js; quello che usa di schede e rete lo cerca quando serve.

// ======================= Ora e giorni =======================
const chatLingua = () => document.documentElement.lang || 'it';
const chatOra = ts => new Date(ts).toLocaleTimeString(chatLingua(), { hour: '2-digit', minute: '2-digit' });
const chatStessoGiorno = (a, b) => new Date(+a).toDateString() === new Date(+b).toDateString();
function chatGiorno(ts) {
  if (chatStessoGiorno(ts, Date.now())) return tr('Oggi');
  if (chatStessoGiorno(ts, Date.now() - 864e5)) return tr('Ieri');
  return new Date(+ts).toLocaleDateString(chatLingua(), { day: 'numeric', month: 'long', year: 'numeric' });
}
function oraMsg(ts) {
  const t = document.createElement('time');
  t.textContent = chatOra(ts); t.dataset.noi18n = '';
  t.dateTime = new Date(ts).toISOString();
  t.title = new Date(ts).toLocaleString(chatLingua());
  return t;
}
/** Mette le righe dei giorni e unisce i messaggi di fila della stessa persona (entro 5 minuti). */
function sistemaChat(log) {
  if (!log) return;
  log.querySelectorAll(':scope > .chatGiorno').forEach(e => e.remove());
  let giorno = 0, prima = null;
  for (const el of [...log.children]) {
    const ts = +el.dataset.ts || 0;
    if (ts && (!giorno || !chatStessoGiorno(giorno, ts))) {
      const g = document.createElement('div'), s = document.createElement('span');
      g.className = 'chatGiorno'; g.dataset.noi18n = ''; s.textContent = chatGiorno(ts); g.append(s);
      log.insertBefore(g, el);
      giorno = ts; prima = null;
    }
    const a = el.dataset.autore || '';
    el.classList.toggle('segue', !!(prima && a && prima.a === a && ts - prima.ts < 5 * 60e3));
    prima = el.classList.contains('cancellato') || el.classList.contains('link') ? null : { a, ts };
  }
  if (log === chatLog) chatCercaRifai();
}
const sistemaTutte = () => { sistemaChat(chatLog); document.querySelectorAll('.chatWin .clog').forEach(sistemaChat); };

// ======================= Le facce =======================
// Miniature (data:) con una chiave: «u:…» una persona, «sh:…» una scheda. In rete le tiene il master; da soli, questo browser.
let chatFacce = {}, chatMiaChiave = 'io';
const chatInRete = () => typeof netAs === 'function' && netAs();
const chatServerSa = () => !chatInRete() || (NET.sa || []).includes('facce');
const chatFacceSalva = () => { if (!chatInRete()) { try { localStorage.setItem('libre-chat-facce', JSON.stringify(chatFacce)); } catch {} } };
try { chatFacce = JSON.parse(localStorage.getItem('libre-chat-facce') || '{}') || {}; } catch {}

const chiaveAutore = m => m.f || m.byId || (m.come ? 'sh:' + m.come : m.by || '');
// solo miniature data: nel formato atteso: l'indirizzo si ricompone da capo, niente che arrivi così com'è da fuori
const chatSrc = v => {
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+=*)$/.exec(v || '');
  return m ? 'data:image/' + m[1] + ';base64,' + m[2] : '';
};
function disegnaFaccia(el) {
  const src = chatSrc(chatFacce[el.dataset.f]);
  if (src) {
    const im = document.createElement('img'); im.src = src; im.alt = '';
    el.replaceChildren(im);
  } else el.textContent = ([...String(el.dataset.nome || '').trim()][0] || '').toUpperCase();
  el.classList.toggle('vuota', !src && !el.textContent);
}
function facciaMsg(m) {
  const el = document.createElement('span');
  el.className = 'mAv'; el.dataset.noi18n = ''; el.dataset.nome = m.by || '';
  el.dataset.f = m.f || (m.come ? 'sh:' + m.come : '');   // senza chiave non è detto che sia io
  if (el.dataset.f === chatMiaChiave) { el.classList.add('mia'); el.title = tr('La tua foto'); }
  else el.setAttribute('aria-hidden', 'true');          // l'iniziale non va letta ad alta voce
  el.style.setProperty('--wh', whoHue(m.by));
  disegnaFaccia(el);
  return el;
}
const chatRidisegnaFacce = () => { document.querySelectorAll('.msg .mAv').forEach(disegnaFaccia); chatComeAggiorna(true); };
function chatFacceDalServer(m) {
  chatFacce = m.delta ? { ...chatFacce, ...m.facce } : m.facce || {};
  for (const k of m.via || []) delete chatFacce[k];
  const prima = chatMiaChiave;
  chatMiaChiave = m.mia || 'io';
  if (prima !== chatMiaChiave) document.querySelectorAll('.msg .mAv').forEach(el => el.classList.toggle('mia', el.dataset.f === chatMiaChiave));
  chatRidisegnaFacce();
}

/** Un'immagine qualsiasi → quadrato di 128 px (ritagliato al centro). */
function chatMiniatura(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const lato = Math.min(im.naturalWidth, im.naturalHeight);
      if (!lato) return no(new Error('vuota'));
      c.getContext('2d').drawImage(im, (im.naturalWidth - lato) / 2, (im.naturalHeight - lato) / 2, lato, lato, 0, 0, 128, 128);
      let d = c.toDataURL('image/webp', .8);
      if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png');      // Safari non scrive WebP
      if (d.length > 60000) d = c.toDataURL('image/jpeg', .8);
      try { ok({ data: d, originale: im }); } catch (e) { no(e); }
    };
    im.onerror = () => no(new Error('non si legge'));
    im.src = src;
  });
}

// ======================= La mia foto profilo =======================
function chatFotoMetti(data) {
  if (chatInRete()) intent('foto.set', { foto: data });
  else { if (data) chatFacce.io = data; else delete chatFacce.io; chatFacceSalva(); chatRidisegnaFacce(); }
}
function chatFotoScegli() { if (chatServerSa()) $('pfFile').click(); else netSay(tr('Il master ha una versione senza foto profilo.'), 'warn'); }
async function chatFotoCarica(file) {
  const no = $('pfNo');
  no.hidden = true;
  const url = URL.createObjectURL(file);
  const rifiuta = t => { no.textContent = tr(t); no.hidden = false; if (!no.offsetParent && typeof netSay === 'function') netSay(tr(t), 'warn'); };
  try {
    const { data, originale } = await chatMiniatura(url);
    if (window.BAMBINO && BAMBINO.vieta && await BAMBINO.vieta(originale)) return rifiuta('Questa immagine non si può usare. Scegline un\'altra.');
    chatFotoMetti(data);
  } catch { rifiuta('Non riesco a leggere questa immagine. Scegline un\'altra.'); }
  finally { URL.revokeObjectURL(url); }
}
const chatMenuFoto = () => [
  { label: chatFacce[chatMiaChiave] ? 'Cambia foto' : 'Carica foto', fn: chatFotoScegli },
  ...(chatFacce[chatMiaChiave] ? [{ label: 'Togli foto', danger: true, fn: () => chatFotoMetti(null) }] : [])
];
$('pfCarica').addEventListener('click', chatFotoScegli);
$('pfTogli').addEventListener('click', () => chatFotoMetti(null));
$('pfFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) chatFotoCarica(f); });
document.addEventListener('click', e => {
  const av = e.target.closest('.msg .mAv.mia');
  if (!av) return;
  const r = av.getBoundingClientRect();
  setTimeout(() => showMenu(r.left, r.bottom + 4, chatMenuFoto()));
});

// ======================= «Parla come» =======================
// Senza una scelta chi gioca parla come il proprio personaggio; chi conduce (o chi non ne ha) come se stesso.
// La scelta: '' = automatico, 'io' = me stesso, altrimenti la scheda.
let chatScelta = '';
try { chatScelta = localStorage.getItem('libre-parla-come') || ''; } catch {}
const chatFacceSchede = new Map();                    // id → { src, data }

function chatSchede() {
  if (typeof sheets === 'undefined') return [];
  if (typeof isMaster !== 'function' || isMaster()) return sheets;
  const io = typeof NET !== 'undefined' && NET.me ? NET.me.token : null;
  const mie = sheets.filter(s => (io && s.owner === io) || s._access === 'rw' || s._mia);
  return mie.sort((a, b) => (b.owner === io) - (a.owner === io));      // prima quelle proprie
}
function chatScheda() {
  if (!chatServerSa() || chatScelta === 'io') return null;
  const mie = chatSchede();
  const scelta = chatScelta && mie.find(s => s.id === chatScelta);
  if (scelta) return scelta;
  return typeof isMaster === 'function' && !isMaster() ? mie[0] || null : null;
}
const chatCome = () => { const s = chatScheda(); return s ? s.id : ''; };
function chatPreparaFaccia(s) {
  const src = (s.icon && resolveUrl(s.icon)) || (s.f && s.f.img_portrait) || '';
  const c = chatFacceSchede.get(s.id);
  if (!src) { chatFacceSchede.delete(s.id); return; }
  if (c && c.src === src) return;
  const v = { src, data: c ? c.data : null };
  chatFacceSchede.set(s.id, v);
  chatMiniatura(src).then(r => { v.data = r.data; if (!chatInRete()) { chatFacce['sh:' + s.id] = r.data; chatFacceSalva(); } chatComeAggiorna(true); }).catch(() => {});
}
/** Quello che un messaggio porta con sé quando si parla come una scheda (rifScheda: il tiro viene da quella). */
function chatComeInvio(rifScheda) {
  if (!chatServerSa()) return {};
  // il tiro da una scheda ne porta il nome solo per un giocatore: chi conduce parla come ha scelto, sempre
  const gioca = typeof isMaster === 'function' && !isMaster();
  const s = (rifScheda && gioca && chatScelta !== 'io' && chatSchede().find(x => x.id === rifScheda)) || chatScheda();
  if (!s) return {};
  chatPreparaFaccia(s);
  const v = chatFacceSchede.get(s.id);
  return { come: s.id, ...(v && v.data && chatFacce['sh:' + s.id] !== v.data ? { faccia: v.data } : {}) };
}
/** La copia grigia di un messaggio scritto da scollegati, con il nome che avrà. */
function chatIoAttesa() {
  const s = chatScheda(), me = typeof NET !== 'undefined' && NET.me;
  return { by: s ? s.name : me && me.name, byId: me && me.token, f: s ? 'sh:' + s.id : chatMiaChiave, ts: Date.now() };
}
/** Da soli (senza server) nome, faccia e ora li mette questa pagina. */
function chiScrive(m) {
  if (!m.ts) m.ts = Date.now();
  if (chatInRete() || m.by || !['text', 'roll', 'rule', 'calc'].includes(m.kind)) return m;
  const s = chatScheda();
  if (s) { chatPreparaFaccia(s); Object.assign(m, { by: s.name, come: s.id, f: 'sh:' + s.id }); }
  else Object.assign(m, { by: (typeof netName === 'function' && netName()) || tr('Tu'), f: 'io' });
  return m;
}

let chatComeVisto = '';
function chatComeAggiorna(forza) {
  const b = $('chatCome');
  if (!b) return;
  if (typeof sheets !== 'undefined') chatSchede().slice(0, 40).forEach(chatPreparaFaccia);
  const s = chatScheda();
  const nome = s ? s.name : (typeof NET !== 'undefined' && NET.me && NET.me.name) || (typeof netName === 'function' && netName()) || tr('Tu');
  const chiave = s ? 'sh:' + s.id : chatMiaChiave;
  const src = chatSrc(s ? (chatFacceSchede.get(s.id) || {}).data || chatFacce[chiave] : chatFacce[chiave]);
  const ante = $('pfAnte'), mia = chatFacce[chatMiaChiave];
  const firma = [nome, chiave, (src || '').length, (mia || '').length, chatScelta, chatLingua()].join('|');
  if (!forza && firma === chatComeVisto) return;
  chatComeVisto = firma;
  b.className = 'mAv'; b.dataset.noi18n = ''; b.style.setProperty('--wh', whoHue(nome));
  if (src) { const im = document.createElement('img'); im.src = src; im.alt = ''; b.replaceChildren(im); }
  else b.textContent = ([...nome.trim()][0] || '?').toUpperCase();
  b.title = tr('Parla come') + ': ' + nome;
  b.setAttribute('aria-label', b.title);
  const nota = $('chatComeNota');
  nota.hidden = !s;
  if (s) { const t = nota.querySelector('span'); t.dataset.noi18n = ''; t.textContent = tr('Scrivi come {nome}', { nome: s.name }); }
  // l'anteprima nelle impostazioni è sempre la foto della persona
  const io = (typeof NET !== 'undefined' && NET.me && NET.me.name) || (typeof netName === 'function' && netName()) || tr('Tu');
  ante.dataset.f = chatMiaChiave; ante.dataset.nome = io; ante.dataset.noi18n = ''; ante.style.setProperty('--wh', whoHue(io));
  disegnaFaccia(ante);
  $('pfTogli').hidden = !mia;
  $('pfCarica').textContent = tr(mia ? 'Cambia' : 'Carica foto');
}
function chatScegli(id) {
  chatScelta = id;
  try { localStorage.setItem('libre-parla-come', id); } catch {}
  chatComeAggiorna(true);
}
function chatMenuCome() {
  if (!chatServerSa()) return [{ label: 'Il master ha una versione senza «Parla come»', off: true }];
  const s = chatScheda(), mie = chatSchede();
  const voce = (nome, si, fn) => ({ label: (si ? '✓ ' : '') + nome, fn });
  return [voce(tr('Te stesso'), !s, () => chatScegli('io')),
    ...(mie.length ? ['-', ...mie.map(x => voce(x.name, s && s.id === x.id, () => chatScegli(x.id)))] : [])];
}
$('chatCome').addEventListener('click', () => {
  const r = $('chatCome').getBoundingClientRect();
  setTimeout(() => showMenu(r.left, r.top - 4, chatMenuCome()));
});
$('chatComeVia').addEventListener('click', () => chatScegli('io'));
setInterval(chatComeAggiorna, 1500);
addEventListener('lingua', () => setTimeout(() => { chatComeAggiorna(true); if (typeof renderChat === 'function') renderChat(); }));

// ======================= Quello che vede il master =======================
/** Sotto il nome di chi parla come una scheda, chi è davvero (arriva solo al master); e il segno dei bloccati. */
function segnaAutore(d, m) {
  const testa = d.querySelector('.mTesta');
  if (!testa) return;
  if (m.vero) {
    const v = document.createElement('span'); v.className = 'mVero'; v.dataset.noi18n = ''; v.textContent = m.vero;
    v.title = tr('Chi scrive davvero (lo vede solo il master)');
    testa.querySelector('.mNome')?.after(v);
  }
  if (m.bloccato) {
    d.classList.add('bloccato');
    d.dataset.autore = 'bloccato:' + m.id;
    const x = document.createElement('div'); x.className = 'mBlocco';
    IC.rich(x, tr(m.bloccato.motivo === 'nome' ? '⟦warning⟧ Non inviato agli altri: la scheda si chiama «{nome}», come il master o un altro giocatore. Cambia nome alla scheda.' : m.bloccato.motivo === 'scheda' ? '⟦warning⟧ Non inviato agli altri: voleva parlare come «{nome}», che non risulta tra le sue schede.' : '⟦warning⟧ Non inviato agli altri: il mittente indicato non è quello di questo collegamento (il testo non c’entra).', { nome: m.bloccato.come }));
    d.querySelector('.mCol').append(x);
  }
}
/** Le voci in più del menu di un messaggio, per chi conduce: chi l'ha mandato davvero, quando, e la sua foto. */
function chatMenuAutore(m) {
  if (!chatInRete() || !isMaster()) return [];
  const chi = m.vero || (m.bloccato ? m.by : m.come ? '?' : m.by);
  if (!chi) return [];
  const items = [{ label: tr('Inviato da {nome}', { nome: chi }), off: true }];
  if (m.ts) items.push({ label: new Date(m.ts).toLocaleString(chatLingua()), off: true });
  if (m.f && m.f.startsWith('u:') && m.f !== chatMiaChiave && chatFacce[m.f]) items.push({ label: tr('Togli la foto di {nome}', { nome: chi }), danger: true, fn: () => intent('foto.del', { chiave: m.f }) });
  items.push('-');
  return items;
}

// ======================= La ricerca =======================
let chatCercaQui = null;                              // l'id del messaggio su cui si è
const chatPiatto = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function chatDove(el) {
  const ts = +el.dataset.ts;
  let t = el.textContent;
  if (ts) {
    const d = new Date(ts);
    t += ' ' + [chatGiorno(ts), chatOra(ts), d.toLocaleDateString(chatLingua()), d.toLocaleDateString(chatLingua(), { day: '2-digit', month: '2-digit', year: 'numeric' }),
      d.toLocaleDateString(chatLingua(), { day: 'numeric', month: 'long', year: 'numeric' })].join(' ');
  }
  return chatPiatto(t);
}
function chatTrovati() {
  const q = chatPiatto($('chatCercaIn').value.trim());
  return q ? [...chatLog.querySelectorAll(':scope > .msg:not(.cancellato)')].filter(el => chatDove(el).includes(q)) : [];
}
function chatCercaMostra(lista, i, scorri) {
  chatLog.querySelectorAll('.trovato, .qui').forEach(el => el.classList.remove('trovato', 'qui'));
  lista.forEach(el => el.classList.add('trovato'));
  const el = lista[i];
  chatCercaQui = el ? el.dataset.id : null;
  $('chatCercaN').textContent = !$('chatCercaIn').value.trim() ? '' : el ? (i + 1) + '/' + lista.length : '0';
  $('chatCercaSu').disabled = $('chatCercaGiu').disabled = lista.length < 2;
  if (!el) return;
  el.classList.add('qui');
  if (scorri) chatLog.scrollTop += el.getBoundingClientRect().top - chatLog.getBoundingClientRect().top - (chatLog.clientHeight - el.offsetHeight) / 2;
}
/** Dopo che la chat è cambiata: gli stessi evidenziati, senza spostare la vista. */
function chatCercaRifai() {
  if ($('chatCerca').hidden) return;
  const l = chatTrovati(), i = l.findIndex(el => el.dataset.id === chatCercaQui);
  chatCercaMostra(l, i < 0 ? l.length - 1 : i, false);
}
function chatCercaPasso(d) {
  const l = chatTrovati();
  if (!l.length) return chatCercaMostra(l, -1);
  const i = l.findIndex(el => el.dataset.id === chatCercaQui);
  chatCercaMostra(l, i < 0 ? l.length - 1 : (i + d + l.length) % l.length, true);
}
function chatCercaApri(si) {
  $('chatCerca').hidden = !si;
  $('chatLente').setAttribute('aria-expanded', si ? 'true' : 'false');
  if (si) { $('chatCercaIn').focus(); chatCercaRifai(); }
  else { $('chatCercaIn').value = ''; chatCercaMostra([], -1); }
}
$('chatLente').innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
$('chatLente').addEventListener('click', () => chatCercaApri($('chatCerca').hidden));
$('chatCercaVia').addEventListener('click', () => chatCercaApri(false));
$('chatCercaSu').addEventListener('click', () => chatCercaPasso(-1));
$('chatCercaGiu').addEventListener('click', () => chatCercaPasso(1));
// appena si scrive si va al più recente
$('chatCercaIn').addEventListener('input', () => { const l = chatTrovati(); chatCercaMostra(l, l.length - 1, true); });
$('chatCercaIn').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); chatCercaPasso(e.shiftKey ? 1 : -1); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chatCercaApri(false); }
});

// Se la riga per scrivere cresce («Scrivi come…», testo su più righe) e si era in fondo, si resta in fondo.
if (typeof ResizeObserver === 'function') {
  let inFondo = true;
  chatLog.addEventListener('scroll', () => { inFondo = chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 8; }, { passive: true });
  new ResizeObserver(() => { if (inFondo) chatLog.scrollTop = chatLog.scrollHeight; }).observe(chatLog);
}
