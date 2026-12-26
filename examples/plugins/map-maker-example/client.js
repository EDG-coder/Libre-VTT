// A full-access plugin for the map maker. Everything in it can be read, changed and replaced:
// vtt.mapmaker.ready(mm) runs for each map maker (in the table and in the separate window), and
// vtt.hook('mapmaker.<function>', …) hooks any of its functions (vtt.registry.list() names them).
export function activate(vtt) {
  vtt.mapmaker.ready(mm => {
    // a new object, a new terrain (any array or table of the map maker can be changed)
    mm.OGG['example-star'] = { nome: 'Stella', w: 1.5, d(c) { c.fillStyle = '#e8b923'; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.48, a = i * Math.PI / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); } };
    if (!mm.TERRENI.some(t => t.id === 40)) mm.TERRENI.push({ id: 40, nome: 'Cristallo', col: '#8fd6e8' });
    mm.ricostruisci();                                   // redraw the panels if it is already open
  });

  // hook a function: here, a small mark in the corner of every map (screen, image and scene)
  vtt.hook('mapmaker.disegnaMappa', {
    after: (result, [c, z, ox, oy]) => { c.fillStyle = 'rgba(232,185,35,.9)'; c.fillRect(ox, oy, z * 0.3, z * 0.3); }
  });

  // events with a fixed name (also for sandbox plugins with game.read)
  vtt.on('mapmaker.applied', ({ scene }) => console.log('[map-maker-example] applied to scene', scene));
}
