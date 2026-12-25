// ---------- Accessibilità: alto contrasto, riduci movimento, segnali non solo a colori ----------
// Alto contrasto e riduci movimento seguono il dispositivo finché non li si cambia a mano. Si carica
// per primo: gli altri script (dadi, attesa, sfondi) chiedono matchMedia e devono avere la scelta fatta qui.
(function () {
  const K = 'libre-accesso';
  let s = null;
  try { s = JSON.parse(localStorage.getItem(K)); } catch {}
  s = { contrasto: null, moto: null, segni: false, ...(s || {}) };
  const scrivi = () => { try { localStorage.setItem(K, JSON.stringify(s)); } catch {} };
  const vero = window.matchMedia ? window.matchMedia.bind(window) : null;
  const mqC = vero && vero('(prefers-contrast: more)'), mqM = vero && vero('(prefers-reduced-motion: reduce)');
  const contrasto = () => s.contrasto ?? !!(mqC && mqC.matches);
  const moto = () => s.moto ?? !!(mqM && mqM.matches);

  // chi nel codice chiede «riduci movimento» riceve la scelta fatta a mano
  if (vero) window.matchMedia = q => {
    const r = vero(q);
    if (s.moto === null || !/prefers-reduced-motion/.test(q)) return r;
    return { matches: /no-preference/.test(q) ? !s.moto : s.moto, media: r.media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  };
  // …e lo stesso i fogli di stile: le regole @media (prefers-reduced-motion) si accendono o si spengono
  const originali = new WeakMap();
  function regole(lista) {
    for (const r of lista) {
      if (!r.cssRules) continue;
      if (r.media) {
        if (!originali.has(r)) originali.set(r, r.media.mediaText);
        const o = originali.get(r), re = /\(prefers-reduced-motion:\s*reduce\)/;
        if (re.test(o)) {
          const v = s.moto === null ? o : s.moto ? o.replace(re, '(min-width: 0px)') : 'not all';
          if (r.media.mediaText !== v) r.media.mediaText = v;
        }
      }
      regole(r.cssRules);
    }
  }
  const fogli = () => { for (const f of document.styleSheets) { try { regole(f.cssRules); } catch {} } };

  // ---------- segnali non solo a colori: parole sotto la barra dei PF e segno su chi è di turno ----------
  let attesa = 0, guardia = null;
  const chiedi = () => { if (!attesa) attesa = requestAnimationFrame(segna); };
  function segna() {
    attesa = 0;
    const w = document.getElementById('world');
    if (!w) return;
    const tr = window.tr || (x => x);
    for (const p of w.querySelectorAll('.photo')) {
      const v = s.segni && p.dataset.hp ? parseFloat(p.style.getPropertyValue('--hpv')) : NaN;
      const testo = v <= 0 ? tr('✖ A terra') : v <= 25 ? tr('! Grave') : v <= 50 ? tr('◐ Ferito') : '';
      let e = p.querySelector(':scope > .axPf');
      if (!testo) { if (e) e.remove(); p.classList.remove('axFerito'); continue; }
      if (!e) { e = document.createElement('span'); e.className = 'axPf'; e.setAttribute('data-noi18n', ''); p.appendChild(e); p.classList.add('axFerito'); }
      if (e.textContent !== testo) e.textContent = testo;
    }
    const t = s.segni && window.turniStato ? window.turniStato() : null;
    const ora = t && t.on ? t.righe[t.cur] : null;
    const el = ora && ([...w.querySelectorAll('.photo')].find(p => ora.pid && p.dataset.pid === ora.pid) || [...w.querySelectorAll('.photo')].find(p => ora.sheet && p.dataset.sheet === ora.sheet));
    w.querySelectorAll('.photo.axTurno').forEach(p => { if (p !== el) p.classList.remove('axTurno'); });
    if (el) el.classList.add('axTurno');
  }
  function guarda() {
    const w = document.getElementById('world');
    if (!w) return;
    if (guardia) { guardia.disconnect(); guardia = null; }
    if (s.segni) { guardia = new MutationObserver(chiedi); guardia.observe(w, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'data-hp', 'data-pid'] }); }
    chiedi();
  }

  function applica() {
    const c = document.documentElement.classList;
    c.toggle('altoContrasto', contrasto()); c.toggle('motoRidotto', moto()); c.toggle('segniChiari', !!s.segni);
    fogli(); riempi(); guarda();
  }
  // i comandi nelle Impostazioni › Accessibilità (nella home non ci sono: lì vale il dispositivo)
  function riempi() {
    const $ = id => document.getElementById(id);
    for (const [id, k, valore] of [['axContrasto', 'contrasto', contrasto], ['axMoto', 'moto', moto]]) {
      if (!$(id)) continue;
      $(id).checked = valore(); $(id + 'Auto').hidden = s[k] === null;
    }
    if ($('axSegni')) $('axSegni').checked = !!s.segni;
  }
  function imposta(k, v) { s[k] = v; scrivi(); applica(); }

  document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    for (const [id, k] of [['axContrasto', 'contrasto'], ['axMoto', 'moto'], ['axSegni', 'segni']]) {
      if ($(id)) $(id).addEventListener('change', e => imposta(k, e.target.checked));
      if ($(id + 'Auto')) $(id + 'Auto').addEventListener('click', () => imposta(k, null));
    }
    applica();
    new MutationObserver(fogli).observe(document.head, { childList: true });
  });
  document.addEventListener('load', e => { if (e.target && e.target.tagName === 'LINK') fogli(); }, true);
  addEventListener('turni', () => { if (s.segni) chiedi(); });
  addEventListener('lingua', () => { if (s.segni) chiedi(); });
  for (const m of [mqC, mqM]) if (m && m.addEventListener) m.addEventListener('change', applica);
  document.documentElement.classList.toggle('altoContrasto', contrasto());

  window.LIBRE_ACCESSO = { contrasto, moto, segni: () => !!s.segni, imposta };
})();
