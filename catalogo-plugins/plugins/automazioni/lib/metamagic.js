// Metamagic: when a creature with sorcery points casts, it can add options; the points are paid and the options
// change what the cast does (quickened → bonus action, twinned → a second target, distant → double range,
// extended → double duration, heightened → the first target saves with disadvantage, careful → some creatures succeed).
// Costs and effects are numbers and mechanics only; the descriptions are in the sheet.
import { t, esc, J, saveJ, say, cfg, touched } from './core.js';

export const OPTIONS = [['careful', 1], ['distant', 1], ['empowered', 1], ['extended', 1], ['heightened', 3], ['quickened', 2], ['subtle', 1], ['twinned', 0]];
const RE = /stregoneria|sorcery/i;

/** The sorcery points of a creature: a resource of ⚙ Advanced named like that. */
export function pointsOf(s) {
  const ris = J(s, 'avRis', []);
  const i = ris.findIndex(r => RE.test(String(r.nome || '')));
  if (i >= 0) return { kind: 'ris', i, cur: Math.max(0, +ris[i].cur || 0), name: ris[i].nome };
  const riq = J(s, 'avRiq', { cats: [], items: [] });
  const j = (riq.items || []).findIndex(r => r.tipo === 'contatore' && RE.test(String(r.nome || '')));
  if (j >= 0) return { kind: 'riq', i: j, cur: Math.max(0, +riq.items[j].val || 0), name: riq.items[j].nome };
  return null;
}
function spend(s, p, n) {
  if (p.kind === 'ris') { const l = J(s, 'avRis', []); l[p.i].cur = String(Math.max(0, (+l[p.i].cur || 0) - n)); s.f.avRis = JSON.stringify(l); }
  else { const q = J(s, 'avRiq', { cats: [], items: [] }); q.items[p.i].val = Math.max(0, (+q.items[p.i].val || 0) - n); s.f.avRiq = JSON.stringify(q); }
  touched(s);
}
export const costOf = (k, level) => k === 'twinned' ? Math.max(1, level) : OPTIONS.find(o => o[0] === k)[1];

let dlg = null;
export const closeMeta = () => { if (dlg) dlg.remove(); dlg = null; };
/** Asks which options to use. `done(null)` = the cast is cancelled; `done({ picked: [...], cost })` = go on. */
export function askMeta(s, sp, p, done) {
  closeMeta();
  const box = dlg = document.createElement('div'); box.className = 'vauto-pick vauto-meta'; box.dataset.noi18n = '';
  const usable = k => !(k === 'quickened' && sp.time !== 'a') && !(k === 'twinned' && (sp.area || (sp.max || 0) > 1 || (sp.proj || 0) > 1 || sp.kind === 'effect' && sp.who === 'self'));
  box.innerHTML = `<div class="va-head"><b>✨ ${esc(t('meta.title'))} · ${esc(sp.name)}</b><span class="va-sp"></span><button type="button" data-p="cancel">✕</button></div>
    <p class="va-muted">${esc(t('meta.help', { n: p.cur, r: p.name }))}</p>
    <div class="vp-list">${OPTIONS.filter(([k]) => usable(k)).map(([k]) => `<label><input type="checkbox" data-k="${k}"> <b>${esc(t('meta.' + k))}</b> <span class="va-muted">${esc(t('meta.' + k + '.tip'))}</span><span class="va-muted">${costOf(k, sp.level)} ${esc(t('meta.pts'))}</span></label>`).join('')}</div>
    <div class="va-row"><b class="vm-total"></b><span class="va-sp"></span><button type="button" data-p="none">${esc(t('meta.none'))}</button><button type="button" class="va-go" data-p="ok">${esc(t('pick.go'))}</button></div>`;
  document.body.appendChild(box);
  const state = () => { const picked = [...box.querySelectorAll('input:checked')].map(x => x.dataset.k); return { picked, cost: picked.reduce((a, k) => a + costOf(k, sp.level), 0) }; };
  const refresh = () => {
    const { cost } = state();
    box.querySelector('.vm-total').textContent = `${t('meta.total')}: ${cost} / ${p.cur}`;
    for (const c of box.querySelectorAll('input')) if (!c.checked) c.disabled = cost + costOf(c.dataset.k, sp.level) > p.cur;
    box.querySelector('[data-p="ok"]').disabled = cost > p.cur;
  };
  box.addEventListener('change', refresh); refresh();
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'cancel') { closeMeta(); return done(null); }
    const r = b.dataset.p === 'none' ? { picked: [], cost: 0 } : state();
    closeMeta();
    if (r.cost) { spend(s, p, r.cost); say(`✨ ${s.name}`, `${t('meta.paid', { n: r.cost, r: p.name })}: ${r.picked.map(k => t('meta.' + k)).join(', ')}`, !cfg('publicResults')); }
    done(r);
  });
}
/** What the chosen options do to the cast. Returns a changed copy of the spell. */
export function applyMeta(sp, picked) {
  const o = { ...sp, meta: picked };
  if (picked.includes('quickened') && o.time === 'a') o.time = 'b';
  if (picked.includes('distant') && o.range != null && o.range > 0) o.range = o.range <= 5 ? 30 : o.range * 2;
  if (picked.includes('extended') && o.rounds) o.rounds = Math.min(o.rounds * 2, 14400);
  if (picked.includes('twinned')) { o.max = Math.max(o.max || 0, 2); }
  return o;
}
/** «Careful»: pick the creatures that succeed on the save (up to `n`). */
export function pickProtected(card, n, done) {
  closeMeta();
  const box = dlg = document.createElement('div'); box.className = 'vauto-pick vauto-meta'; box.dataset.noi18n = '';
  box.innerHTML = `<div class="va-head"><b>🛡 ${esc(t('meta.careful'))}</b></div><p class="va-muted">${esc(t('meta.careful.pick', { n }))}</p>
    <div class="vp-list">${card.targets.map(e => `<label><input type="checkbox" data-p="${esc(e.pid)}"> <b>${esc(e.name)}</b></label>`).join('')}</div>
    <div class="va-row"><span class="va-sp"></span><button type="button" class="va-go" data-p="ok">${esc(t('pick.go'))}</button></div>`;
  document.body.appendChild(box);
  box.addEventListener('change', e => { if ([...box.querySelectorAll('input:checked')].length > n) e.target.checked = false; });
  box.addEventListener('click', e => { const b = e.target.closest('button[data-p="ok"]'); if (!b) return; const ids = [...box.querySelectorAll('input:checked')].map(x => x.dataset.p); closeMeta(); done(ids); });
}
