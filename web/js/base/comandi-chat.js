// ---------- Suggerimenti dei comandi in chat ----------
// Scrivendo «/» nella casella della chat compare un menu con i comandi; dopo il comando mostra cosa ci si aspetta
// (formato, nomi dei giocatori, esempi). Tab o un tocco completano; Su/Giù scelgono; Esc chiude. Anche «/help».
// I comandi dei plugin (vtt.commands.add) compaiono da soli, con la descrizione se il plugin la dà.
(function () {
  'use strict';
  const tr = window.tr || (s => s);
  const campo = document.getElementById('chatInput');
  if (!campo) return;

  // nomi: il primo è quello mostrato; gli altri si propongono solo se è quello che sta scrivendo l'utente
  const BASE = [
    { nomi: ['r', 'roll'], desc: 'Tira i dadi', uso: 'espressione', args: () => [
      { testo: '1d20', desc: 'un d20' }, { testo: '2d6+3', desc: 'due d6 più 3' },
      { testo: '1d20+5 3d', desc: 'con i dadi 3D solo per questo tiro' }] },
    { nomi: ['w', 'whisper', 's', 'sussurra'], desc: 'Sussurra a una persona', uso: 'Nome messaggio', args: () => nomiSussurro() },
    { nomi: ['help', 'aiuto', '?'], desc: 'Elenca i comandi', uso: '' },
  ];
  const nomiSussurro = () => {
    const inRete = typeof NET !== 'undefined' && NET.on;
    if (!inRete) return [];
    const io = typeof NET.me === 'object' && NET.me ? NET.me.name : '';
    const l = (NET.players || []).map(p => String(p.name || '').trim()).filter(n => n && n !== io);
    return [...new Set(l.concat('master'))].map(n => ({ testo: /\s/.test(n) ? '"' + n + '" ' : n + ' ', desc: '' }));
  };
  const elencoPlugin = () => { try { return typeof window.comandiPlugin === 'function' ? window.comandiPlugin() : []; } catch { return []; } };
  const tutti = () => BASE.map(c => ({ ...c })).concat(elencoPlugin().map(c => ({ nomi: [c.nome], desc: c.desc || '', uso: c.uso || '', plugin: c.plugin || true })));

  window.COMANDI_CHAT = {
    /** L'elenco di adesso (comandi del tavolo, delle funzioni nuove e dei plugin attivi): si rilegge a ogni chiamata. */
    elenco: () => tutti(),
    trova: nome => { const n = String(nome || '').toLowerCase(); return tutti().find(c => c.nomi.some(x => x.toLowerCase() === n)) || null; },
    esegui(text) {
      if (!/^\/(?:help|aiuto|\?)\s*$/i.test(text.trim())) return false;
      const righe = tutti().map(c => '/' + c.nomi[0] + (c.uso ? ' ' + tr(c.uso) : '') + (c.desc ? ' — ' + tr(c.desc) : '') + (c.plugin && c.plugin !== true ? '  (' + c.plugin + ')' : ''));
      addChat({ kind: 'text', text: tr('Comandi della chat:') + '\n' + righe.join('\n') });
      return true;
    },
  };

  const menu = document.createElement('div');
  menu.id = 'comandiMenu'; menu.className = 'glass'; menu.hidden = true; menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', tr('Suggerimenti dei comandi'));
  const form = campo.closest('.chatForm');
  form.style.position = 'relative'; form.append(menu);

  let voci = [], sel = 0, chiuso = false;

  function calcola() {
    const v = campo.value;
    if (chiuso || !v.startsWith('/') || v.includes('\n')) return { voci: [], suggerimento: '' };
    const m = /^\/(\S*)(\s+([\s\S]*))?$/.exec(v);
    if (!m) return { voci: [], suggerimento: '' };
    const nome = m[1].toLowerCase(), cmds = tutti();
    if (m[2] === undefined) {                          // si sta ancora scrivendo il nome
      const r = [];
      for (const c of cmds) {
        const n = c.nomi.find(x => x.toLowerCase().startsWith(nome));
        if (n === undefined) continue;
        r.push({ ins: '/' + (nome && n.toLowerCase() !== c.nomi[0].toLowerCase() ? n : c.nomi[0]) + ' ', c, nome: nome && n.toLowerCase() !== c.nomi[0].toLowerCase() ? n : c.nomi[0] });
      }
      return { voci: r, suggerimento: '' };
    }
    const c = cmds.find(x => x.nomi.some(n => n.toLowerCase() === nome));
    if (!c) return { voci: [], suggerimento: '' };
    const resto = m[3] || '', ult = resto.split(/\s+/).length <= 1 ? resto : null;
    const base = v.slice(0, v.length - resto.length);
    let r = [];
    if (c.args && ult !== null) r = c.args().filter(a => a.testo.toLowerCase().startsWith(ult.toLowerCase()) && a.testo.toLowerCase() !== ult.toLowerCase()).map(a => ({ ins: base + a.testo, arg: a }));
    return { voci: r, suggerimento: c.uso ? '/' + nome + ' ' + tr(c.uso) : '', c };
  }

  function disegna() {
    const { voci: r, suggerimento, c } = calcola();
    voci = r; if (sel >= voci.length) sel = 0;
    menu.replaceChildren();
    if (!voci.length && !suggerimento) { menu.hidden = true; campo.removeAttribute('aria-expanded'); return; }
    if (suggerimento) {
      const t = document.createElement('div'); t.className = 'cmTesta';
      t.append(Object.assign(document.createElement('b'), { textContent: suggerimento }));
      if (c && c.desc) t.append(Object.assign(document.createElement('span'), { textContent: ' — ' + tr(c.desc) }));
      menu.append(t);
    }
    voci.forEach((x, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cmVoce' + (i === sel ? ' sel' : ''); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', i === sel);
      const nome = document.createElement('span'); nome.className = 'cmNome';
      const desc = document.createElement('span'); desc.className = 'cmDesc';
      if (x.c) {
        nome.textContent = '/' + x.nome + (x.c.uso ? ' ' + tr(x.c.uso) : '');
        desc.textContent = x.c.desc ? tr(x.c.desc) : '';
        if (x.c.plugin) b.classList.add('plugin');
      } else { nome.textContent = x.arg.testo.trim(); desc.textContent = x.arg.desc ? tr(x.arg.desc) : ''; }
      b.append(nome, desc);
      b.addEventListener('pointerdown', e => e.preventDefault());     // il campo tiene il fuoco (e la tastiera del telefono resta)
      b.addEventListener('click', () => accetta(i));
      menu.append(b);
    });
    menu.hidden = false; campo.setAttribute('aria-expanded', 'true');
    const s = menu.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }

  function accetta(i) {
    const x = voci[i]; if (!x) return;
    campo.value = x.ins; campo.focus({ preventScroll: true });
    campo.setSelectionRange(campo.value.length, campo.value.length);
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  campo.addEventListener('input', () => { chiuso = false; sel = 0; disegna(); });
  campo.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== campo && !menu.contains(document.activeElement)) menu.hidden = true; }, 150));
  campo.addEventListener('focus', () => disegna());
  campo.addEventListener('keydown', e => {
    if (menu.hidden || e.isComposing) return;
    const n = voci.length;
    if (e.key === 'Escape') { chiuso = true; menu.hidden = true; e.preventDefault(); e.stopPropagation(); }
    else if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { sel = (sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; disegna(); e.preventDefault(); }
    else if (n && e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); accetta(sel); }
    else if (n && e.key === 'Enter' && !e.shiftKey && voci[sel].c && campo.value !== voci[sel].ins.trimEnd() && !/\s/.test(campo.value)) {
      e.preventDefault(); e.stopImmediatePropagation(); accetta(sel);      // «/ro» + Invio completa; «/help» + Invio lo manda
    }
  }, true);
  // dopo l'invio la casella si svuota senza evento «input»: si ridisegna a parte
  campo.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) setTimeout(disegna); });
  document.getElementById('chatSend').addEventListener('click', () => setTimeout(disegna));
  addEventListener('lingua', () => disegna());
})();
