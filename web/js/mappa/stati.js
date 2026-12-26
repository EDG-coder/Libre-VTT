// Stati dei segnalini (condizioni di gioco): nome, colore e disegno di ciascuno. Li usa token-fx.js.
(function () {
  // disegni su 24×24, tratto bianco; «BG» = il colore del tondo (per i vuoti dentro le forme piene)
  const G = {
    accecato:'<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6" fill="#fff"/><path d="M4 21L20 3" stroke-width="3"/>',
    affascinato:'<path fill="#fff" d="M12 20.5C5 15.8 2.5 12.4 2.5 8.8 2.5 6 4.6 4 7.2 4c2 0 3.7 1 4.8 2.8C13.100 5 14.800 4 16.800 4c2.600 0 4.700 2 4.700 4.8 0 3.600-2.500 7-9.500 11.700z"/>',
    afferrato:'<path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11M10 11V4.500a1.500 1.500 0 0 1 3 0V11M13 11V5.500a1.500 1.500 0 0 1 3 0V12M16 9.500a1.500 1.500 0 0 1 3 0V15c0 4-2.500 6.500-6.500 6.500-3 0-4.500-1.300-6-3.500L4 14.500c-1-1.700 1-3 2.300-1.700L7 14"/>',
    assordato:'<path d="M6.500 9a5.500 5.500 0 0 1 11 0c0 3.500-3 4-3.500 6.500-.4 2.300-1.500 4-3.800 4-1.700 0-2.700-1-3.200-2.500M9.500 9.500a2.500 2.500 0 0 1 5 0"/><path d="M4 21L20 3" stroke-width="3"/>',
    avvelenato:'<path fill="#fff" d="M12 2C9 7 4.5 11 4.5 15.500a7.500 7 0 0 0 15 0c0-4.500-4.500-8.500-7.500-13.500z"/><path stroke="BG" stroke-width="2.800" d="M9 12l6 6M15 12l-6 6"/>',
    incapacitato:'<circle cx="12" cy="12" r="8.500" stroke-width="3"/><path d="M6 6l12 12" stroke-width="3"/>',
    indebolimento:'<rect x="3" y="7.500" width="16" height="9" rx="2"/><path d="M21.500 10.500v3"/><path stroke-width="3.400" d="M6.500 10.500v3"/>',
    invisibile:'<path stroke-dasharray="2.600 2.800" d="M5 21V11a7 7 0 0 1 14 0v10l-2.300-2-2.300 2-2.400-2-2.400 2-2.300-2z"/><circle cx="9.500" cy="11" r="1.300" fill="#fff"/><circle cx="14.500" cy="11" r="1.300" fill="#fff"/>',
    paralizzato:'<path fill="#fff" d="M13.500 2L5 13.500h5.500L9.500 22 19 9.500h-6z"/>',
    pietrificato:'<path fill="#fff" d="M7 3h10l2 7-1 11H6L5 10z"/><path stroke="BG" stroke-width="2.200" d="M13 3l-3 7 4 3-2 8M14 13l5-3"/>',
    prono:'<circle cx="5.200" cy="12.500" r="3" fill="#fff" stroke="none"/><path stroke-width="3.400" d="M10 15h7l4-3.500"/><path d="M2 20h20"/><path d="M14 3v5.500M11.500 6L14 8.800 16.500 6"/>',
    spaventato:'<circle cx="12" cy="12" r="9.500"/><circle cx="8.700" cy="9.500" r="1.700" fill="#fff" stroke="none"/><circle cx="15.300" cy="9.500" r="1.700" fill="#fff" stroke="none"/><ellipse cx="12" cy="16" rx="2.700" ry="3" fill="#fff" stroke="none"/>',
    stordito:'<path stroke-width="2.400" d="M12 12.500a1.500 1.500 0 0 1 1.500-1.5 3 3 0 0 1 0 6 4.500 4.500 0 0 1-4.500-4.500 6 6 0 0 1 6-6 7.500 7.500 0 0 1 6 7.500 M12 12.500"/><path fill="#fff" stroke="none" d="M5.500 1.500l1.2 2.800 2.800 1.200-2.800 1.200L5.500 9.500 4.300 6.700 1.500 5.500l2.800-1.200z"/>',
    svenuto:'<path stroke-width="2.800" d="M3 11h9l-9 10h9"/><path stroke-width="2.400" d="M14 3h7l-7 8h7"/>',
    trattenuto:'<path stroke-width="2.600" d="M10.500 13.500l3-3M9 11l-3.500 3.500a3.500 3.500 0 0 0 5 5L14 16M15 13l3.500-3.500a3.500 3.500 0 0 0-5-5L10 8"/>',
    concentrazione:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r="1.500" fill="#fff"/>',
    volo:'<path fill="#fff" stroke-width="1.500" d="M3 19C3 9 10 4 22 3c0 3-1.500 4.500-4 5h2.500c-.5 3-2.500 4.500-5.500 4.800h2c-1 2.700-3.500 4-6.500 3.700L12 18c-2 2-5 2.500-9 1z"/><path stroke="BG" stroke-width="1.600" d="M5 17c3-5 7-8 12-10"/>',
    nascosto:'<path fill="#fff" d="M2.500 8.500C6 7 9 7 12 9c3-2 6-2 9.500-.5 0 5-2 8.500-5 8.500-2 0-3-1.500-4.500-3.500C10.500 15.500 9.500 17 7.500 17c-3 0-5-3.500-5-8.500z"/><ellipse cx="7.500" cy="12" rx="2" ry="1.500" fill="BG" stroke="none"/><ellipse cx="16.500" cy="12" rx="2" ry="1.500" fill="BG" stroke="none"/>'
  };
  window.STATI_SEGNALINO = [
    ['accecato', 'Accecato', '#4a5568'],
    ['affascinato', 'Affascinato', '#d6336c'],
    ['afferrato', 'Afferrato', '#b7651c'],
    ['assordato', 'Assordato', '#6b5b95'],
    ['avvelenato', 'Avvelenato', '#2b8a3e'],
    ['incapacitato', 'Incapacitato', '#c92a2a'],
    ['indebolimento', 'Indebolimento', '#8a6d1f'],
    ['invisibile', 'Invisibile', '#1098ad'],
    ['paralizzato', 'Paralizzato', '#e0a100'],
    ['pietrificato', 'Pietrificato', '#7d7a73'],
    ['prono', 'Prono (a terra)', '#7a4a2b'],
    ['spaventato', 'Spaventato', '#7b2cbf'],
    ['stordito', 'Stordito', '#e8590c'],
    ['svenuto', 'Svenuto', '#1c3f94'],
    ['trattenuto', 'Trattenuto', '#3f4a3a'],
    ['concentrazione', 'Concentrazione', '#1971c2'],
    ['volo', 'In volo', '#3b8edb'],
    ['nascosto', 'Nascosto', '#212529']
  ];
  const PER_NOME = new Map(window.STATI_SEGNALINO.map(s => [s[0], s]));
  window.statoIcona = function (k) {
    const col = PER_NOME.get(k)[2];
    return `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="${col}" stroke="#000" stroke-opacity=".8" stroke-width="2"/>` +
      '<circle cx="16" cy="16" r="13.2" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.2"/>' +
      `<g transform="translate(6 6) scale(.8333)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${G[k].replace(/BG/g, col)}</g></svg>`;
  };
})();
