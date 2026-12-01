// L'editor dei Documenti: TipTap (MIT, https://tiptap.dev) con le sezioni ripiegabili di LIBRE VTT.
// Si costruisce con «npm run build» in questa cartella → web/lib/editor-documenti.min.js (window.LibreEditorDoc).
import { Editor, Node, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Plugin, TextSelection } from '@tiptap/pm/state';

const nuovoId = () => 's' + Math.random().toString(36).slice(2, 10);

// ---- sezioni: un titolo con sotto il testo, che si può chiudere con la freccia ----
const SezioneTitolo = Node.create({
  name: 'sezioneTitolo', content: 'inline*', defining: true, marks: '_',
  parseHTML: () => [{ tag: 'div[data-sez-titolo]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-sez-titolo': '' }), 0]
});
const SezioneCorpo = Node.create({
  name: 'sezioneCorpo', content: 'block+', defining: true,
  parseHTML: () => [{ tag: 'div[data-sez-corpo]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-sez-corpo': '' }), 0]
});

const Sezione = Node.create({
  name: 'sezione', group: 'block', content: 'sezioneTitolo sezioneCorpo', defining: true,
  addOptions: () => ({ chiuse: new Set(), alCambio: null, etichetta: 'Apri o chiudi la sezione' }),
  addAttributes: () => ({ id: { default: null, parseHTML: el => el.getAttribute('data-sez-id'), renderHTML: a => a.id ? { 'data-sez-id': a.id } : {} } }),
  parseHTML: () => [{ tag: 'div[data-sez]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-sez': '' }), 0],

  addNodeView() {
    const opz = this.options, editor = this.editor;
    return ({ node, getPos }) => {
      let corrente = node;
      const dom = document.createElement('div'); dom.className = 'sez';
      const freccia = document.createElement('button');
      freccia.type = 'button'; freccia.className = 'sezFreccia'; freccia.contentEditable = 'false'; freccia.tabIndex = -1;
      freccia.setAttribute('aria-label', opz.etichetta);
      freccia.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
      const dentro = document.createElement('div'); dentro.className = 'sezDentro';
      dom.append(freccia, dentro);
      const disegna = () => {
        const c = opz.chiuse.has(corrente.attrs.id);
        dom.classList.toggle('chiusa', c); freccia.setAttribute('aria-expanded', String(!c));
      };
      freccia.addEventListener('mousedown', e => e.preventDefault());
      freccia.addEventListener('click', () => {
        const id = corrente.attrs.id; if (!id) return;
        const chiudi = !opz.chiuse.has(id);
        if (chiudi) opz.chiuse.add(id); else opz.chiuse.delete(id);
        disegna();
        if (chiudi) {                    // il cursore non resta dentro quello che si è nascosto
          const pos = getPos(), { state, view } = editor;
          const { from } = state.selection, fine = pos + corrente.nodeSize;
          const titolo = corrente.firstChild;
          if (from > pos + titolo.nodeSize + 1 && from < fine) {
            view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos + 1 + titolo.nodeSize - 1)));
          }
        }
        if (opz.alCambio) opz.alCambio();
      });
      disegna();
      return {
        dom, contentDOM: dentro,
        update(n) { if (n.type !== corrente.type) return false; corrente = n; disegna(); return true; },
        stopEvent: e => e.target === freccia,
        ignoreMutation: m => m.target === freccia || freccia.contains(m.target) || (m.type === 'attributes' && m.target === dom)
      };
    };
  },

  addCommands() {
    return {
      creaSezione: () => ({ state, dispatch }) => {
        const { $from } = state.selection;
        for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'sezioneTitolo') return false;
        let d = $from.depth;
        while (d > 0 && !$from.node(d).isTextblock) d--;
        if (d < 1 || $from.node(d).type.name !== 'paragraph' && $from.node(d).type.name !== 'heading') return false;
        const par = $from.node(d), s = state.schema.nodes;
        const sez = s.sezione.create({ id: nuovoId() }, [
          s.sezioneTitolo.create(null, par.content),
          s.sezioneCorpo.create(null, s.paragraph.create())
        ]);
        if (dispatch) {
          const da = $from.before(d), tr = state.tr.replaceWith(da, da + par.nodeSize, sez);
          tr.setSelection(TextSelection.near(tr.doc.resolve(da + 2 + par.content.size), -1));
          dispatch(tr.scrollIntoView());
        }
        return true;
      },
      sciogliSezione: () => ({ state, dispatch }) => {
        const { $from } = state.selection;
        let d = $from.depth;
        while (d > 0 && $from.node(d).type.name !== 'sezione') d--;
        if (d < 1) return false;
        const sez = $from.node(d), titolo = sez.firstChild, corpo = sez.lastChild, s = state.schema.nodes;
        const pezzi = [s.paragraph.create(null, titolo.content)];
        corpo.forEach(n => pezzi.push(n));
        if (corpo.childCount === 1 && corpo.firstChild.type.name === 'paragraph' && !corpo.firstChild.content.size) pezzi.pop();
        if (dispatch) {
          const da = $from.before(d), tr = state.tr.replaceWith(da, da + sez.nodeSize, pezzi);
          tr.setSelection(TextSelection.near(tr.doc.resolve(da + 1), 1));
          dispatch(tr.scrollIntoView());
        }
        return true;
      }
    };
  },

  addKeyboardShortcuts() {
    return {
      // Invio nel titolo: si va a scrivere sotto (e se era chiusa si apre)
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.type.name !== 'sezioneTitolo') return false;
        const sez = $from.node($from.depth - 1), id = sez.attrs.id;
        const dopo = $from.after($from.depth);
        let tr = editor.state.tr;
        if (id && this.options.chiuse.delete(id)) {            // era chiusa: si apre (e la vista la ridisegna)
          tr = tr.setNodeMarkup($from.before($from.depth - 1), null, { ...sez.attrs });
          if (this.options.alCambio) this.options.alCambio();
        }
        editor.view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(dopo + 2), 1)).scrollIntoView());
        return true;
      },
      // Backspace all'inizio del titolo: la sezione torna un paragrafo normale
      Backspace: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.type.name !== 'sezioneTitolo' || $from.parentOffset !== 0) return false;
        return editor.commands.sciogliSezione();
      }
    };
  },

  // ogni sezione ha un id suo (serve per ricordare quali sono chiuse); i doppioni (copia e incolla) ne prendono uno nuovo
  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction: (trs, vecchio, nuovo) => {
        if (!trs.some(t => t.docChanged)) return null;
        const visti = new Set(); let tr = null;
        nuovo.doc.descendants((n, pos) => {
          if (n.type.name !== 'sezione') return;
          if (!n.attrs.id || visti.has(n.attrs.id)) { tr = tr || nuovo.tr; tr.setNodeMarkup(pos, null, { ...n.attrs, id: nuovoId() }); }
          else visti.add(n.attrs.id);
        });
        return tr;
      }
    })];
  }
});

// ---- l'editor ----
function crea(el, { json, html, editabile = true, chiuse = [], alCambio = null, alCambioChiuse = null, segnaposto = '', etichettaFreccia } = {}) {
  const set = new Set(chiuse);
  const editor = new Editor({
    element: el,
    editable: editabile,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, protocols: ['http', 'https'], HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }
      }),
      TextStyleKit.configure({ color: false, backgroundColor: false, lineHeight: false }),
      SezioneTitolo, SezioneCorpo, Sezione.configure({ chiuse: set, alCambio: alCambioChiuse, ...(etichettaFreccia ? { etichetta: etichettaFreccia } : {}) })
    ],
    content: json || html || '',
    editorProps: { attributes: { class: 'docTesto', spellcheck: 'true', 'aria-label': segnaposto || 'Documento', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: () => { if (alCambio) alCambio(); }
  });
  return {
    editor,
    json: () => editor.getJSON(),
    html: () => editor.getHTML(),
    testo: () => editor.getText({ blockSeparator: '\n' }),
    chiuse: () => [...set],
    distruggi: () => editor.destroy()
  };
}

window.LibreEditorDoc = { crea };
