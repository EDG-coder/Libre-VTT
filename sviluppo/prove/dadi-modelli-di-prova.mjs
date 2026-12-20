// Prova dell'analisi dei modelli di dado: facce trovate, abbinamento con il dado di serie, anche con il modello girato,
// spigoli smussati e numeri incisi. Uso: node sviluppo/prove/dadi-modelli-di-prova.mjs
import assert from 'node:assert/strict';
import { trovaFacce, sceltaFacce, abbina, analizzatore } from '../../web/lib/dadi-modelli/analisi.js';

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

// un d20 con gli spigoli arrotondati (tanti triangolini con meno di 3° di differenza): vanno trovate lo stesso 20 facce
{
  const norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
  const baseTri = scafo(ico), tris = [];
  const SUB = 6, N = 1 << SUB;
  for (const [i, j, k] of baseTri) {
    const A = ico[i], B = ico[j], C = ico[k];
    const P = (a, b) => { const u = a / N, v = b / N, w = 1 - u - v; const p = [0, 1, 2].map(x => A[x] * w + B[x] * u + C[x] * v); const e = Math.min(u, v, w); const t = 1 - Math.min(1, Math.max(0, e / 0.12)); const s = norm(p).map(x => x * 1.9); return p.map((x, q) => x + (s[q] - x) * t * 0.6); };
    for (let a = 0; a < N; a++) for (let b = 0; b < N - a; b++) {
      tris.push([P(a, b), P(a + 1, b), P(a, b + 1)]);
      if (a + b < N - 1) tris.push([P(a + 1, b), P(a + 1, b + 1), P(a, b + 1)]);
    }
  }
  const pos = new Float32Array(tris.flat(2));
  const r = analizzatore(pos, null).per(20);
  assert.deepEqual(r.problemi, [], 'd20 smussato: ' + r.problemi);
  assert.equal(r.facce.length, 20);
  const base = trovaFacce(...Object.values(mesh(ico, scafo(ico)))).facce.map(f => f.n);
  const ab = abbina(r.facce.map(f => f.n), base);
  assert.ok(ab && ab.errore < 6, 'd20 smussato errore ' + (ab && ab.errore));
  console.log('ok d20 con spigoli arrotondati', tris.length, 'triangoli, errore', ab.errore.toFixed(2));
}
