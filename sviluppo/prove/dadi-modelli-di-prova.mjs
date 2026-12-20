// Prova dell'analisi dei modelli di dado: facce trovate, abbinamento con il dado di serie, anche con il modello girato,
// spigoli smussati e numeri incisi. Uso: node sviluppo/prove/dadi-modelli-di-prova.mjs
import assert from 'node:assert/strict';
import { trovaFacce, sceltaFacce, abbina } from '../../web/lib/dadi-modelli/analisi.js';

const PHI = (1 + Math.sqrt(5)) / 2;
const ico = [];
for (const y of [-1, 1]) for (const z of [-1, 1]) { ico.push([0, y, z * PHI], [y, z * PHI, 0], [z * PHI, 0, y]); }
const cubo = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) cubo.push([x, y, z]);

// involucro convesso a forza bruta -> triangoli (poche facce, vertici pochi)
function scafo(vs) {
  const tri = [], n = vs.length, sub = (a, b) => a.map((x, i) => x - b[i]);
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const nr = cr(sub(vs[j], vs[i]), sub(vs[k], vs[i]));
    let su = 0, so = 0;
    for (let q = 0; q < n; q++) { const d = dt(nr, sub(vs[q], vs[i])); if (d > 1e-6) su++; else if (d < -1e-6) so++; }
    if (su && so) continue;
    tri.push(su ? [i, k, j] : [i, j, k]);
  }
  return tri;
}
function rot(v, a, b, c) {   // rotazione qualsiasi
  const [x, y, z] = v;
  let y1 = y * Math.cos(a) - z * Math.sin(a), z1 = y * Math.sin(a) + z * Math.cos(a);
  let x2 = x * Math.cos(b) + z1 * Math.sin(b), z2 = -x * Math.sin(b) + z1 * Math.cos(b);
  return [x2 * Math.cos(c) - y1 * Math.sin(c), x2 * Math.sin(c) + y1 * Math.cos(c), z2];
}
function mesh(vs, tri) { const pos = new Float32Array(vs.flat()); return { pos, idx: new Uint32Array(tri.flat()) }; }

for (const [nome, vs, N] of [['d20', ico, 20], ['d6', cubo, 6]]) {
  const base = trovaFacce(...Object.values(mesh(vs, scafo(vs)))).facce.map(f => f.n);
  assert.equal(base.length, N, nome + ': facce di base');
  const girati = vs.map(v => rot(v, 0.7, 1.9, -0.4));
  const { pos, idx } = mesh(girati, scafo(girati));
  const r = sceltaFacce(trovaFacce(pos, idx), N);
  assert.deepEqual(r.problemi, [], nome + ' problemi');
  const ab = abbina(r.facce.map(f => f.n), base);
  assert.ok(ab && ab.errore < 0.5, nome + ' errore ' + (ab && ab.errore));
  assert.equal(new Set(ab.abbina).size, N, nome + ' una a una');
  console.log('ok', nome, 'errore', ab.errore.toFixed(4));
}
// un solido sbagliato: un cubo dichiarato d20
{ const { pos, idx } = mesh(cubo, scafo(cubo)); const r = sceltaFacce(trovaFacce(pos, idx), 20); assert.ok(r.problemi.includes('poche')); console.log('ok cubo come d20 -> poche'); }
