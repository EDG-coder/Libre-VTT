// L'editor dei Documenti: TipTap (MIT, https://tiptap.dev) con le sezioni «a rientro» di LIBRE VTT.
// Si costruisce con «npm run build» in questa cartella → web/lib/editor-documenti.min.js (window.LibreEditorDoc).
//
// Le sezioni non sono un blocco speciale: come il codice negli IDE, una riga rientrata (3 spazi a inizio riga per
// livello) appartiene alla riga sopra che ha meno rientro. Le righe che hanno altre righe rientrate sotto
// mostrano una freccia a sinistra: cliccandola si nascondono quelle di sotto.
import { Editor, Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyle } from '@tiptap/extension-text-style';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import { prosemirrorJSONToYDoc } from '@tiptap/y-tiptap';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

// Font e dimensioni ammessi: quello che arriva da altri (documenti condivisi, incolla) non può mettere CSS qualunque nel testo.
const FONT = ['Georgia, "Times New Roman", serif', 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', 'ui-monospace, Menlo, Consolas, monospace',
  '"Palatino Linotype", Palatino, "Book Antiqua", serif', '"Brush Script MT", "Segoe Script", "Apple Chancery", cursive'];
const fontOk = v => FONT.includes(String(v || '').replace(/\s+/g, ' ').trim()) ? String(v).replace(/\s+/g, ' ').trim() : null;
const dimOk = v => { const m = /^(\d{1,3})px$/.exec(String(v || '').trim()); return m && +m[1] >= 6 && +m[1] <= 120 ? m[1] + 'px' : null; };
const Carattere = Extension.create({
  name: 'carattere',
  addGlobalAttributes() {
    return [{ types: ['textStyle'], attributes: {
      fontFamily: { default: null, parseHTML: el => fontOk(el.style.fontFamily), renderHTML: a => fontOk(a.fontFamily) ? { style: 'font-family: ' + fontOk(a.fontFamily) } : {} },
      fontSize: { default: null, parseHTML: el => dimOk(el.style.fontSize), renderHTML: a => dimOk(a.fontSize) ? { style: 'font-size: ' + dimOk(a.fontSize) } : {} }
    } }];
  },
  addCommands() {
    return {
      setFontFamily: f => ({ chain }) => fontOk(f) ? chain().setMark('textStyle', { fontFamily: fontOk(f) }).run() : false,
      unsetFontFamily: () => ({ chain }) => chain().setMark('textStyle', { fontFamily: null }).removeEmptyTextStyle().run(),
      setFontSize: d => ({ chain }) => dimOk(d) ? chain().setMark('textStyle', { fontSize: dimOk(d) }).run() : false,
      unsetFontSize: () => ({ chain }) => chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run()
    };
  }
});

const SPAZIO_PX = 9, RIENTRO = 3, SPAZI = ' '.repeat(RIENTRO);
const nuovoId = () => 'f' + Math.random().toString(36).slice(2, 9);
const chiave = new PluginKey('piegatura');
const BLOCCHI = ['paragraph', 'heading'];

const spaziIniziali = n => (n.textContent.match(/^ */) || [''])[0].length;
const vuota = n => !n.textContent.trim();

/** Per ogni blocco di primo livello: il livello di rientro, se ha righe rientrate sotto (genitore), se è nascosto. */
function analizza(doc, chiuse) {
  const blocchi = []; let prec = 0;
  doc.forEach((n, pos) => {
    let lv;
    if (!n.isTextblock || vuota(n)) lv = prec;                  // righe vuote, elenchi, ecc.: restano dov'erano
    else lv = Math.floor(spaziIniziali(n) / RIENTRO);
    if (n.isTextblock && !vuota(n)) prec = lv;
    blocchi.push({ n, pos, lv, genitore: false, nascosto: false, id: n.attrs.fid || null });
  });
  for (let i = 0; i < blocchi.length - 1; i++) {
    const b = blocchi[i];
    if (b.n.isTextblock && !vuota(b.n) && blocchi[i + 1].lv > b.lv) b.genitore = true;
  }
  let sotto = null;                                             // livello del genitore chiuso che ci copre
  for (const b of blocchi) {
    if (sotto !== null && b.lv > sotto) { b.nascosto = true; continue; }
    sotto = null;
    if (b.genitore && b.id && chiuse.has(b.id)) sotto = b.lv;
  }
  return blocchi;
}

const blocchiNellaSelezione = state => {
  const { from, to } = state.selection, out = [];
  state.doc.forEach((n, pos) => { if (n.isTextblock && pos + n.nodeSize > from && pos <= to) out.push({ n, pos }); });
  return out;
};
/** Rientra (3 spazi) o toglie il rientro (indietro). Negli elenchi lascia fare agli elenchi (torna false). */
function rientra(editor, indietro) {
  if (editor.isActive('listItem')) return false;
  const { state, view } = editor, { from, to, empty } = state.selection, tr = state.tr;
  if (indietro) {
    const bl = blocchiNellaSelezione(state);
    for (let i = bl.length - 1; i >= 0; i--) {
      const k = Math.min(RIENTRO, spaziIniziali(bl[i].n));
      if (k) tr.delete(bl[i].pos + 1, bl[i].pos + 1 + k);
    }
    if (tr.docChanged) view.dispatch(tr);
    return true;
  }
  const bl = empty ? [] : blocchiNellaSelezione(state);
  if (bl.length > 1) { for (let i = bl.length - 1; i >= 0; i--) tr.insertText(SPAZI, bl[i].pos + 1); }
  else tr.insertText(SPAZI, from, to);
  view.dispatch(tr.scrollIntoView());
  return true;
}

const Piegatura = Extension.create({
  name: 'piegatura',
  priority: 1000,
  addOptions: () => ({ chiuse: new Set(), alCambio: null, etichetta: 'Apri o chiudi le righe rientrate sotto' }),
  addStorage: () => ({ libera: false }),

  addGlobalAttributes() {
    return [{ types: BLOCCHI, attributes: { fid: { default: null, rendered: false, keepOnSplit: false } } }];
  },

  addCommands() {
    const tutte = chiudi => () => ({ state, tr, dispatch }) => {
      const info = analizza(state.doc, this.options.chiuse);
      for (const b of info) if (b.genitore && b.id) { if (chiudi) this.options.chiuse.add(b.id); else this.options.chiuse.delete(b.id); }
      if (dispatch) { dispatch(tr.setMeta(chiave, true)); if (this.options.alCambio) this.options.alCambio(); }
      return true;
    };
    return { chiudiTutto: tutte(true), apriTutto: tutte(false), rientra: () => ({ editor }) => rientra(editor, false), riduci: () => ({ editor }) => rientra(editor, true) };
  },

  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        if (this.storage.libera) { this.storage.libera = false; return false; }      // dopo Esc, Tab esce dall'editor
        return rientra(editor, false);
      },
      'Shift-Tab': ({ editor }) => {
        if (this.storage.libera) { this.storage.libera = false; return false; }
        return rientra(editor, true);
      },
      Escape: () => { this.storage.libera = true; return false; },
      // Invio: la riga nuova parte con lo stesso rientro (come in un IDE)
      Enter: ({ editor }) => {
        this.storage.libera = false;
        const { state } = editor, { $from, empty } = state.selection, n = $from.parent;
        if (!empty || $from.depth !== 1 || !BLOCCHI.includes(n.type.name)) return false;
        const lead = spaziIniziali(n);
        if (!lead || $from.parentOffset < lead || vuota(n) && $from.parentOffset === n.content.size && lead < 1) return false;
        return editor.chain().splitBlock().command(({ tr }) => { tr.insertText(' '.repeat(lead)); return true; }).run();
      },
      // Backspace dentro il rientro toglie fino al livello prima
      Backspace: ({ editor }) => {
        const { state, view } = editor, { $from, empty } = state.selection, n = $from.parent;
        if (!empty || $from.depth !== 1 || !BLOCCHI.includes(n.type.name) || !$from.parentOffset) return false;
        const prima = n.textContent.slice(0, $from.parentOffset);
        if (!/^ +$/.test(prima)) return false;
        const k = ((prima.length - 1) % RIENTRO) + 1;
        view.dispatch(state.tr.delete($from.pos - k, $from.pos));
        return true;
      },
      ArrowDown: ({ editor }) => {                                  // da una riga chiusa si salta quello che nasconde
        this.storage.libera = false;
        const { state, view } = editor, { $from, empty } = state.selection;
        if (!empty || $from.depth !== 1) return false;
        const info = analizza(state.doc, this.options.chiuse), i = info.findIndex(b => b.pos === $from.before(1));
        if (i < 0 || !info[i].genitore || !info[i].id || !this.options.chiuse.has(info[i].id)) return false;
        let j = i + 1; while (j < info.length && info[j].nascosto) j++;
        if (j >= info.length) return false;
        view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(info[j].pos + 1), 1)).scrollIntoView());
        return true;
      }
    };
  },

  addProseMirrorPlugins() {
    const opz = this.options;
    const costruisci = (doc, editorView) => {
      const info = analizza(doc, opz.chiuse), deco = [];
      for (const b of info) {
        const classi = [];
        if (b.nascosto) classi.push('piegata');
        if (b.genitore) classi.push('piegaGenitore');
        if (b.genitore && b.id && opz.chiuse.has(b.id)) classi.push('piegato');
        const lead = b.n.isTextblock ? Math.min(spaziIniziali(b.n), b.n.content.size) : 0;
        // ogni spazio iniziale vale 9px esatti, qualunque font: il rientro è uguale su tutte le righe e, se la riga va a capo, il resto resta allineato
        const attr = { class: classi.join(' ') };
        if (lead) attr.style = `padding-left:${lead * SPAZIO_PX}px;text-indent:-${lead * SPAZIO_PX}px`;
        if (classi.length || lead) deco.push(Decoration.node(b.pos, b.pos + b.n.nodeSize, attr));
        if (lead) deco.push(Decoration.inline(b.pos + 1, b.pos + 1 + lead, { class: 'piegaSp', style: `width:${lead * SPAZIO_PX}px` }));
        if (b.genitore && b.id && !b.nascosto) {
          const chiusa = opz.chiuse.has(b.id), id = b.id;
          deco.push(Decoration.widget(b.pos + 1, () => {
            const f = document.createElement('button');
            f.type = 'button'; f.className = 'piegaFreccia'; f.contentEditable = 'false'; f.tabIndex = -1;
            f.setAttribute('aria-label', opz.etichetta); f.setAttribute('aria-expanded', String(!chiusa));
            f.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
            f.addEventListener('mousedown', e => e.preventDefault());
            f.addEventListener('click', () => {
              const v = editorView(), st = v.state;
              const ora = opz.chiuse.has(id);
              if (ora) opz.chiuse.delete(id);
              else {
                opz.chiuse.add(id);
                // il cursore non resta dentro quello che si nasconde
                const nuovo = analizza(st.doc, opz.chiuse), sel = st.selection.head;
                const dentro = nuovo.find(x => x.nascosto && sel >= x.pos && sel <= x.pos + x.n.nodeSize);
                const par = nuovo.find(x => x.id === id);
                if (dentro && par) { v.dispatch(st.tr.setSelection(TextSelection.create(st.doc, par.pos + par.n.nodeSize - 1)).setMeta(chiave, true)); if (opz.alCambio) opz.alCambio(); return; }
              }
              v.dispatch(v.state.tr.setMeta(chiave, true)); if (opz.alCambio) opz.alCambio();
            });
            return f;
          }, { side: -1, ignoreSelection: true, stopEvent: () => true, key: 'f' + id + (chiusa ? 'c' : 'a') }));
        }
      }
      return DecorationSet.create(doc, deco);
    };
    let vista = null;
    return [new Plugin({
      key: chiave,
      state: {
        init: (_, st) => costruisci(st.doc, () => vista),
        apply: (tr, vecchio, _o, st) => (tr.docChanged || tr.getMeta(chiave)) ? costruisci(st.doc, () => vista) : vecchio
      },
      props: { decorations(st) { return chiave.getState(st); } },
      view(v) {
        vista = v;
        return {
          // se col tasto il cursore finisce in una riga nascosta, quella parte si apre
          update(view) {
            const info = analizza(view.state.doc, opz.chiuse), sel = view.state.selection.head;
            const i = info.findIndex(x => x.nascosto && sel >= x.pos && sel <= x.pos + x.n.nodeSize);
            if (i < 0) return;
            let k = i, aperto = false;
            while (k >= 0 && info[k].nascosto) k--;
            for (let j = i - 1; j >= 0; j--) {
              if (info[j].genitore && info[j].id && opz.chiuse.has(info[j].id) && info[j].lv < info[i].lv) { opz.chiuse.delete(info[j].id); aperto = true; }
            }
            if (aperto) { view.dispatch(view.state.tr.setMeta(chiave, true)); if (opz.alCambio) opz.alCambio(); }
          },
          destroy() { vista = null; }
        };
      },
      // ogni riga di primo livello ha un id suo (serve per ricordare quali sono chiuse); i doppioni prendono un id nuovo
      appendTransaction(trs, vecchio, nuovo) {
        if (!trs.some(t => t.docChanged)) return null;
        if (trs.some(t => { const y = t.getMeta('y-sync$'); return y && y.isChangeOrigin; })) return null;   // modifica arrivata da un altro: ci pensa chi l'ha fatta
        const visti = new Set(); let tr = null;
        nuovo.doc.forEach((n, pos) => {
          if (!BLOCCHI.includes(n.type.name)) return;
          if (!n.attrs.fid || visti.has(n.attrs.fid)) { tr = tr || nuovo.tr; tr.setNodeMarkup(pos, null, { ...n.attrs, fid: nuovoId() }); }
          else visti.add(n.attrs.fid);
        });
        return tr;
      }
    })];
  }
});

// ---- collaborazione ----
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

/** Una sessione di scrittura insieme: il documento condiviso (Y.Doc) e chi c'è con i suoi cursori. */
function creaSessione() {
  const ydoc = new Y.Doc();
  const awareness = new Awareness(ydoc);
  awareness.setLocalState(null);          // lo stato (nome e cursore) lo mette l'editor quando si apre
  return { ydoc, awareness };
}
/** I cursori degli altri arrivano dal server con il nome e il colore di chi li ha mandati: qui si riscrivono, così nessuno si finge un altro. */
function sanificaAwareness(bytes, nome, colore) {
  const dec = decoding.createDecoder(bytes), enc = encoding.createEncoder();
  const n = decoding.readVarUint(dec);
  if (n > 4) return null;
  encoding.writeVarUint(enc, n);
  for (let i = 0; i < n; i++) {
    const cid = decoding.readVarUint(dec), clock = decoding.readVarUint(dec);
    let st = JSON.parse(decoding.readVarString(dec));
    if (st && typeof st === 'object') st = { user: { name: String(nome || '').slice(0, 40), color: colore }, cursor: st.cursor && typeof st.cursor === 'object' ? st.cursor : null };
    encoding.writeVarUint(enc, cid); encoding.writeVarUint(enc, clock); encoding.writeVarString(enc, JSON.stringify(st));
  }
  return encoding.toUint8Array(enc);
}
const yjs = {
  Doc: Y.Doc, applyUpdate: Y.applyUpdate, encodeStateAsUpdate: Y.encodeStateAsUpdate, encodeStateVector: Y.encodeStateVector,
  mergeUpdates: Y.mergeUpdates, diffUpdate: Y.diffUpdate, encodeStateVectorFromUpdate: Y.encodeStateVectorFromUpdate,
  applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates, creaSessione, sanificaAwareness, b64, unb64
};

// ---- l'editor ----
function crea(el, { json, html, editabile = true, chiuse = [], alCambio = null, alCambioChiuse = null, segnaposto = '', etichettaFreccia, collab = null } = {}) {
  const set = new Set(chiuse);
  const editor = new Editor({
    element: el,
    editable: editabile,
    extensions: [
      StarterKit.configure({
        ...(collab ? { undoRedo: false } : {}),                    // insieme agli altri annulla/ripeti li fa Yjs, solo per le tue modifiche
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, protocols: ['http', 'https'], HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }
      }),
      TextStyle, Carattere,
      ...(collab ? [
        Collaboration.configure({ document: collab.ydoc, field: 'default' }),
        CollaborationCaret.configure({ provider: { awareness: collab.awareness }, user: collab.utente,
          render: u => {
            const c = document.createElement('span'); c.className = 'collaboration-carets__caret'; c.style.setProperty('--col', /^#[0-9a-f]{6}$/i.test(u.color || '') ? u.color : '#888');
            const l = document.createElement('div'); l.className = 'collaboration-carets__label'; l.style.backgroundColor = /^#[0-9a-f]{6}$/i.test(u.color || '') ? u.color : '#888'; l.textContent = String(u.name || '');
            c.appendChild(l); return c;
          },
          selectionRender: u => ({ nodeName: 'span', class: 'collaboration-carets__selection', style: `background-color:${String(u.color || '').replace(/[^#0-9a-z(),.% ]/gi, '')}33` }) })
      ] : []),
      Piegatura.configure({ chiuse: set, alCambio: alCambioChiuse, ...(etichettaFreccia ? { etichetta: etichettaFreccia } : {}) })
    ],
    ...(collab ? {} : { content: json || html || '' }),
    editorProps: {
      attributes: { class: 'docTesto', spellcheck: 'true', 'aria-label': segnaposto || 'Documento', role: 'textbox', 'aria-multiline': 'true' },
      transformPastedText: t => t.replace(/\t/g, SPAZI)
    },
    onUpdate: () => { if (alCambio) alCambio(); }
  });
  return {
    editor,
    json: () => editor.getJSON(),
    html: () => editor.getHTML(),
    testo: () => editor.getText({ blockSeparator: '\n' }),
    chiuse: () => [...set],
    /** il contenuto di adesso come documento condiviso (per «Condividi»): un aggiornamento Yjs in base64 */
    comeCondiviso: () => b64(Y.encodeStateAsUpdate(prosemirrorJSONToYDoc(editor.schema, editor.getJSON(), 'default'))),
    editabile: v => editor.setEditable(!!v),
    distruggi: () => editor.destroy()
  };
}

window.LibreEditorDoc = { crea, yjs, FONT };
