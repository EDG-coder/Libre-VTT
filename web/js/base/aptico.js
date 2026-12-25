// ---------- Tocco aptico e vibrazione del telefono ----------
// Due cose separate, ciascuna con il suo interruttore (per dispositivo):
//   «Tocco aptico»  colpetti brevi calcolati sul momento (forza e secchezza): dadi che rimbalzano,
//                   segnalini che si muovono, pressioni lunghe.
//   «Vibrazione»    gli avvisi più lunghi: tocca a te, 20 e 1 naturale.
// Nelle app usa il motore del telefono (Core Haptics su iPhone, Vibrator su Android); nel browser
// navigator.vibrate, che conosce solo la durata (Safari e Firefox su iPhone non l'hanno).
(function () {
  'use strict';
  const K_TOCCO = 'libre-aptico', K_VIBRA = 'libre-vibrazione';
  const acceso = k => { try { return localStorage.getItem(k) !== '0'; } catch { return true; } };
  const NAT = () => window.LIBRE_NATIVO && LIBRE_NATIVO.disponibile ? LIBRE_NATIVO : null;
  const tra = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));

  /** Il dispositivo ha qualcosa che vibra? (i computer e gli iPad no) */
  function disponibile() {
    const n = NAT();
    if (n) return typeof n.info.aptico === 'boolean' ? n.info.aptico : !(n.piattaforma === 'ios' && n.info.tablet);
    try { return !!navigator.vibrate && matchMedia('(pointer: coarse)').matches; } catch { return false; }
  }

  let ultimo = 0;
  /** Un colpetto: forza 0..1, secchezza 0..1 (0 pieno e sordo, 1 secco). */
  function colpo(forza, secchezza) {
    if (!acceso(K_TOCCO) || !disponibile()) return;
    const ora = performance.now();
    if (ora - ultimo < 25) return;                 // più fitti di così diventano un ronzio
    ultimo = ora;
    // come nella realtà, mai due colpi identici
    const mosso = () => 0.93 + Math.random() * 0.14;
    const f = tra(forza * mosso(), 0.05, 1), s = tra(secchezza * mosso(), 0, 1);
    try {
      const n = NAT();
      if (!n) navigator.vibrate(Math.round(4 + f * 22));
      else if (typeof n.info.aptico === 'boolean') n.colpo(f, s);
      else n.vibra(12);                            // app vecchia: un solo colpetto
    } catch {}
  }

  // ---------- ogni pulsante come un pulsante vero ----------
  // Uno scatto quando si preme e uno più leggero quando torna su. Forza e secchezza si calcolano dal tasto
  // (più è grande più è pieno; i tasti che cancellano sono pesanti), da quanto dito lo tocca, da quanto
  // si è tenuto premuto.
  const PREMIBILI = 'button, [role="button"], [role="tab"], [role="menuitem"], [role="radio"], summary, select, input[type="checkbox"], input[type="radio"], input[type="button"], input[type="submit"], input[type="color"], input[type="file"], label.check, label.btn, .btn, .sectHead, a[href]';
  const premuti = new Map();                       // dito -> { el, f, s, x, y, t }
  const premibile = n => {
    const el = n && n.closest ? n.closest(PREMIBILI) : null;
    return el && !el.disabled && el.getAttribute('aria-disabled') !== 'true' ? el : null;
  };
  function tasto(el, e) {
    const r = el.getBoundingClientRect();
    const grande = tra(Math.sqrt(r.width * r.height) / 140, 0, 1);        // da un'icona a un tasto largo
    const dito = tra((e.width || 30) / 60, 0, 1);                          // polpastrello di punta o di piatto
    let f = 0.3 + 0.3 * grande + 0.15 * dito, s = 0.85 - 0.45 * grande;
    if (el.matches('.danger, .rosso, [data-pericolo]') || /elimina|delete|svuota|rimuovi|remove/i.test(el.textContent.slice(0, 30))) { f += 0.25; s -= 0.25; }
    const c = el.matches('label') ? el.querySelector('input') : el;          // una casella: accendere punge, spegnere è sordo
    if (c && (c.type === 'checkbox' || c.type === 'radio')) s = c.checked ? 0.35 : 0.8;
    return { f, s };
  }
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    const el = premibile(e.target);
    if (!el) return;
    const t = tasto(el, e);
    premuti.set(e.pointerId, { el, ...t, x: e.clientX, y: e.clientY, t: performance.now() });
    colpo(t.f, t.s);
  }, true);
  addEventListener('pointerup', e => {
    const p = premuti.get(e.pointerId);
    if (!p) return;
    premuti.delete(e.pointerId);
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 14) return;          // il dito è scivolato via: il tasto non scatta
    const tenuto = tra((performance.now() - p.t) / 600, 0, 1);
    colpo(p.f * (0.45 + 0.3 * tenuto), tra(p.s + 0.12, 0, 1));
  }, true);
  addEventListener('pointercancel', e => premuti.delete(e.pointerId), true);    // era uno scorrimento

  // i cursori: una tacca a ogni valore, più piena verso il massimo
  addEventListener('input', e => {
    const c = e.target;
    if (!c || c.type !== 'range') return;
    const min = +c.min || 0, max = c.max === '' ? 100 : +c.max;
    const q = max > min ? tra((c.value - min) / (max - min), 0, 1) : 0.5;
    colpo(0.2 + 0.35 * q, 0.8);
  }, true);

  // passi: [inizio ms, forza 0..1, durata ms]
  const AVVISI = {
    turno: [[0, 0.7, 90], [180, 1, 160]],
    critico: [[0, 0.5, 50], [100, 0.75, 60], [210, 1, 220]],
    fallimento: [[0, 1, 260], [340, 0.4, 140]],
  };
  function avviso(tipo) {
    const passi = AVVISI[tipo];
    if (!passi || !acceso(K_VIBRA) || !disponibile()) return;
    try {
      const n = NAT();
      if (n) { if (typeof n.info.aptico === 'boolean') n.avviso(passi); else n.vibra(passi[passi.length - 1][2]); return; }
      const p = []; let fine = 0;
      for (const [t, , d] of passi) { if (p.length) p.push(t - fine); p.push(d); fine = t + d; }
      navigator.vibrate(p);
    } catch {}
  }

  /** Il proprio tiro: se il d20 che conta è un 20 o un 1 naturale, vibra quando i dadi si fermano. */
  function tiro(m) {
    if (!m || !Array.isArray(m.rolls)) return;
    const drop = new Set(m.drop || []);
    const d20 = m.rolls.filter((v, i) => !drop.has(i) && (m.sides || (m.fc && m.fc[i])) === 20);
    const tipo = d20.includes(20) ? 'critico' : d20.includes(1) ? 'fallimento' : null;
    if (tipo) setTimeout(() => avviso(tipo), m.d3 && window.Dadi3D ? Dadi3D.ritardo(m) : 0);
  }

  /** Le due caselle nelle impostazioni (compaiono solo dove servono). */
  function impostazioni() {
    const box = document.getElementById('apticoBox');
    if (!box) return;
    box.hidden = !disponibile();
    for (const [id, k, prova] of [['apticoCk', K_TOCCO, () => colpo(0.8, 0.5)], ['vibrazioneCk', K_VIBRA, () => avviso('turno')]]) {
      const c = document.getElementById(id);
      c.checked = acceso(k);
      c.addEventListener('change', () => { try { localStorage.setItem(k, c.checked ? '1' : '0'); } catch {} if (c.checked) prova(); });
    }
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', impostazioni); else impostazioni();

  window.LibreAptico = { disponibile, colpo, avviso, tiro, tasto };
})();
