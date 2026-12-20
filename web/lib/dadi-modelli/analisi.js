// Analisi di un modello 3D di dado (solo calcoli, nessuna libreria): trova le facce piatte del solido, il centro e
// il raggio, e le abbina alle facce del dado «di serie» del VTT, così ogni numero finisce sulla faccia giusta anche
// se il modello è girato, storto o ha spigoli smussati e numeri incisi. Usato dal motore 3D (motore.js) e dalle prove.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Limiti: oltre questi numeri il modello viene semplificato (poligoni) o rifiutato (dimensione). */
export const LIMITI = { poligoni: 20000, poligoniTarget: 6000, poligoniMax: 1500000, byteFile: 24 * 1024 * 1024, texture: 2048 };

/**
 * Le facce piatte di un solido.
 * @param pos Float32Array dei vertici (x,y,z a tre a tre), @param idx indici dei triangoli (o null)
 * @returns { facce: [{ n, c, area, rad }], centro, raggio }  (facce dalla più grande, normali verso fuori)
 */
export function trovaFacce(pos, idx, { tolleranza = 3 } = {}) {
  const nV = pos.length / 3;
  const T = idx ? idx.length / 3 : Math.floor(nV / 3);
  const tri = k => idx ? [idx[k * 3], idx[k * 3 + 1], idx[k * 3 + 2]] : [k * 3, k * 3 + 1, k * 3 + 2];
  const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  // vertici uguali (anche se il modello li ha doppi per le sfumature): una chiave per posizione
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nV; i++) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], pos[i * 3 + a]); mx[a] = Math.max(mx[a], pos[i * 3 + a]); }
  const diag = len(sub(mx, mn)) || 1, q = diag * 1e-5;
  const chiave = new Map(), id = new Int32Array(nV);
  for (let i = 0; i < nV; i++) {
    const k = Math.round(pos[i * 3] / q) + ',' + Math.round(pos[i * 3 + 1] / q) + ',' + Math.round(pos[i * 3 + 2] / q);
    let v = chiave.get(k); if (v === undefined) { v = chiave.size; chiave.set(k, v); } id[i] = v;
  }
  const N = new Array(T), A = new Float64Array(T), C = new Array(T);
  for (let k = 0; k < T; k++) {
    const [a, b, c] = tri(k).map(P);
    const cr = cross(sub(b, a), sub(c, a));
    A[k] = len(cr) / 2; N[k] = norm(cr); C[k] = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  }
  // triangoli vicini (stesso spigolo) con quasi la stessa normale = un pezzo di faccia piatta
  const padre = new Int32Array(T).map((_, i) => i);
  const trova = x => { while (padre[x] !== x) { padre[x] = padre[padre[x]]; x = padre[x]; } return x; };
  const spigoli = new Map(), cosT = Math.cos(tolleranza * Math.PI / 180);
  for (let k = 0; k < T; k++) {
    const t = tri(k).map(i => id[i]);
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3], kk = a < b ? a + '_' + b : b + '_' + a;
      const altro = spigoli.get(kk);
      if (altro === undefined) spigoli.set(kk, k);
      else if (dot(N[k], N[altro]) > cosT) padre[trova(k)] = trova(altro);
    }
  }
  const gruppi = new Map();
  for (let k = 0; k < T; k++) {
    if (A[k] < 1e-12) continue;
    const r = trova(k);
    let g = gruppi.get(r); if (!g) gruppi.set(r, g = { area: 0, n: [0, 0, 0], c: [0, 0, 0] });
    g.area += A[k];
    for (let a = 0; a < 3; a++) { g.n[a] += N[k][a] * A[k]; g.c[a] += C[k][a] * A[k]; }
  }
  // i pezzi piatti con la stessa direzione sono la stessa faccia (i numeri incisi creano fondi paralleli)
  const pezzi = [...gruppi.values()].sort((a, b) => b.area - a.area);
  const facce = [], cosD = Math.cos(8 * Math.PI / 180);
  for (const g of pezzi) {
    const n = norm(g.n), c = g.c.map(x => x / g.area);
    const f = facce.find(f => dot(f.n, n) > cosD);
    if (f) { f.area += g.area; continue; }
    facce.push({ n, c, area: g.area });
  }
  facce.sort((a, b) => b.area - a.area);
  // centro e raggio: il centro delle facce più grandi, il raggio al vertice più lontano
  return { facce, diag, vertici: nV, triangoli: T };
}

/** Sceglie le N facce vere fra quelle trovate; avvisa se il solido non è quello atteso. */
export function sceltaFacce(r, nAtteso) {
  const f = r.facce.slice(0, nAtteso);
  const problemi = [];
  if (r.facce.length < nAtteso) problemi.push('poche');
  else if (r.facce.length > nAtteso && r.facce[nAtteso].area > f[nAtteso - 1].area * 0.6) problemi.push('troppe');
  if (f.length) {
    const cen = [0, 0, 0]; for (const x of f) for (let a = 0; a < 3; a++) cen[a] += x.c[a] / f.length;
    // facce piane ma il centro è dove stanno i centri delle facce: da qui si ricavano raggio e distanze
    const d = f.map(x => dot(x.n, sub(x.c, cen)));
    const medio = d.reduce((s, x) => s + x, 0) / d.length || 1;
    if (d.some(x => x < medio * 0.35)) problemi.push('storta');
    return { facce: f, centro: cen, problemi };
  }
  return { facce: f, centro: [0, 0, 0], problemi: ['poche'] };
}

/** Rotazione (3x3, per righe) che porta il riferimento ortonormale (a1,b1) su (a2,b2). */
function ruota(a1, b1, a2, b2) {
  const fr = (a, b) => { const x = norm(a); let y = sub(b, x.map(v => v * dot(b, x))); if (len(y) < 1e-6) return null; y = norm(y); return [x, y, cross(x, y)]; };
  const F1 = fr(a1, b1), F2 = fr(a2, b2);
  if (!F1 || !F2) return null;
  // R = F2 * F1^T  (colonne = assi)
  const R = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) R[i * 3 + j] += F2[k][i] * F1[k][j];
  return R;
}
const ap = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];

/**
 * Abbina le facce del modello a quelle del dado di serie (normali `base`, una per faccia), con una rotazione.
 * @returns { R, abbina: per ogni faccia di serie l'indice della faccia del modello, errore (gradi, il peggiore) }
 */
export function abbina(modelloN, base) {
  const n = base.length;
  if (modelloN.length < n) return null;
  let j0 = -1, best = -2;
  for (let j = 1; j < n; j++) { const d = dot(base[0], base[j]); if (d > best) { best = d; j0 = j; } }
  let mig = null;
  const angBase = Math.acos(Math.max(-1, Math.min(1, best)));
  for (let a = 0; a < modelloN.length; a++) for (let b = 0; b < modelloN.length; b++) {
    if (a === b) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, dot(modelloN[a], modelloN[b]))));
    if (Math.abs(ang - angBase) > 0.12) continue;
    const R = ruota(base[0], base[j0], modelloN[a], modelloN[b]);       // base -> modello
    if (!R) continue;
    let punti = 0;
    for (const bn of base) { const r = ap(R, bn); let m = -2; for (const mn of modelloN) m = Math.max(m, dot(r, mn)); punti += m; }
    if (!mig || punti > mig.punti) mig = { R, punti };
  }
  if (!mig) return null;
  // un'assegnazione una a una, dalle coppie più vicine
  const coppie = [];
  base.forEach((bn, p) => { const r = ap(mig.R, bn); modelloN.forEach((mn, m) => coppie.push({ p, m, d: dot(r, mn) })); });
  coppie.sort((x, y) => y.d - x.d);
  const abb = new Array(n).fill(-1), usate = new Set(); let peggio = 0;
  for (const c of coppie) {
    if (abb[c.p] >= 0 || usate.has(c.m)) continue;
    abb[c.p] = c.m; usate.add(c.m); peggio = Math.max(peggio, Math.acos(Math.max(-1, Math.min(1, c.d))) * 180 / Math.PI);
  }
  return { R: mig.R, abbina: abb, errore: peggio };
}
