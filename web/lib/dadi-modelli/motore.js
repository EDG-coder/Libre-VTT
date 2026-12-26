// Motore dei dadi 3D con modello personalizzato (.glb): si carica solo quando serve, mai all'avvio.
// Legge il modello, lo ripulisce (poligoni di troppo via meshoptimizer, texture troppo grandi, centro e scala),
// trova le facce e le abbina a quelle del dado di serie, e poi disegna i dadi con WebGL (three.js) sopra al tavolo.
// Il numero del tiro non si decide qui: il motore disegna soltanto i dadi che gli passa dadi3d.js.
import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { DRACOLoader } from './DRACOLoader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';
import { MeshoptSimplifier } from './meshopt_simplifier.js';
import { LIMITI, analizzatore, abbina } from './analisi.js';

export { LIMITI };
export const FACCE = { 4: 4, 6: 6, 8: 8, 10: 10, 12: 12, 20: 20 };
const TIPI = [20, 12, 10, 8, 6, 4];
const T = (f, v) => (self.tr ? self.tr(f, v) : f.replace(/\{(\w+)\}/g, (x, k) => v && v[k] != null ? v[k] : x));

/** WebGL c'è e funziona? (prova leggera, senza tenere il contesto) */
export function webglOk() {
  try { const c = document.createElement('canvas'); const g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return false; const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return true; } catch { return false; }
}

let caricatore = null;
function loader() {
  if (caricatore) return caricatore;
  // un modello può arrivare dal master: niente richieste fuori dal file (indirizzi esterni nel .glb), solo dati dentro al file
  const gestore = new THREE.LoadingManager();
  gestore.setURLModifier(u => (/^(blob:|data:)/.test(u) ? u : 'data:,'));
  const l = new GLTFLoader(gestore);
  const d = new DRACOLoader(); d.setDecoderPath(new URL('./draco/', import.meta.url).href);
  l.setDRACOLoader(d); l.setMeshoptDecoder(MeshoptDecoder);
  return (caricatore = l);
}
const leggi = (buf, nome) => new Promise((ok, no) => {
  const base = /\.gltf$/i.test(nome || '') ? '' : '';
  loader().parse(buf, base, ok, e => no(e && e.message ? e : new Error('modello non valido')));
});

// ---------- il nome di un oggetto dice che dado è ----------
function tipoDaNome(nome) {
  const s = String(nome || '').toLowerCase();
  if (/d\s*%|d\s*100|percent/.test(s)) return 100;
  const m = /(?:^|[^a-z0-9])d\s*[-_ ]?(20|12|10|8|6|4)(?![0-9])/.exec(s) || /(?:^|[^0-9])(20|12|10|8|6|4)\s*[-_ ]?(?:facce|faces|sided|lati)/.exec(s);
  return m ? +m[1] : 0;
}
const ha_mesh = o => { let s = false; o.traverse(x => { if (x.isMesh) s = true; }); return s; };
function candidati(scena) {
  let r = scena;
  while (r.children.length === 1 && !r.children[0].isMesh) r = r.children[0];           // involucri inutili
  const figli = r.children.filter(ha_mesh);
  if (!figli.length) return [r];
  // un .obj fa un nodo per ogni gruppo («d20_0» il corpo, «d20_1» i numeri incisi…): quelli con lo stesso nome base sono un dado solo
  const gruppi = new Map();
  for (const f of figli) { const base = String(f.name || '').replace(/_\d+$/, '') || f.name || ('#' + gruppi.size); if (!gruppi.has(base)) gruppi.set(base, []); gruppi.get(base).push(f); }
  if (gruppi.size === figli.length) return figli;
  const out = [];
  for (const [base, l] of gruppi) {
    if (l.length === 1) { out.push(l[0]); continue; }
    const g = new THREE.Group(); g.name = base; r.add(g); r.updateWorldMatrix(true, true);
    for (const f of l) g.attach(f);
    out.push(g);
  }
  return out;
}

// ---------- un dado: geometria in mondo, facce, normalizzazione ----------
function meshDi(nodo) {
  const out = [];
  nodo.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(nodo.matrixWorld).invert();
  nodo.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry.attributes.position) return;
    const g = o.geometry.clone();
    if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    out.push({ g, mat: o.material });
  });
  return out;
}
function unisci(meshes) {
  let np = 0, ni = 0; for (const m of meshes) { np += m.g.attributes.position.count; ni += m.g.index.count; }
  const pos = new Float32Array(np * 3), idx = new Uint32Array(ni);
  let ip = 0, ii = 0;
  for (const m of meshes) {
    const p = m.g.attributes.position, off = ip;
    for (let i = 0; i < p.count; i++) { pos[(ip + i) * 3] = p.getX(i); pos[(ip + i) * 3 + 1] = p.getY(i); pos[(ip + i) * 3 + 2] = p.getZ(i); }
    for (let i = 0; i < m.g.index.count; i++) idx[ii++] = m.g.index.getX(i) + off;
    ip += p.count;
  }
  return { pos, idx };
}

/** Unisce i vertici identici (stessa posizione, sfumatura e disegno): i modelli esportati «a facce piatte» ne hanno tre per
 *  triangolo, e così il semplificatore non vede nessuno spigolo in comune e non toglie niente. */
function saldaVertici(g) {
  const nomi = Object.keys(g.attributes).filter(k => g.attributes[k].itemSize <= 4 && !g.attributes[k].isInterleavedBufferAttribute);
  const A = nomi.map(k => g.attributes[k]), n = g.attributes.position.count;
  const mappa = new Map(), nuovo = new Int32Array(n), tieni = [];
  for (let i = 0; i < n; i++) {
    let k = '';
    for (const a of A) { for (let c = 0; c < a.itemSize; c++) k += Math.round(a.getComponent(i, c) * 1e5) + ','; }
    let v = mappa.get(k); if (v === undefined) { v = tieni.length; mappa.set(k, v); tieni.push(i); }
    nuovo[i] = v;
  }
  const out = new THREE.BufferGeometry();
  nomi.forEach((nome, j) => {
    const a = A[j], arr = new Float32Array(tieni.length * a.itemSize);
    tieni.forEach((src, d) => { for (let c = 0; c < a.itemSize; c++) arr[d * a.itemSize + c] = a.getComponent(src, c); });
    out.setAttribute(nome, new THREE.BufferAttribute(arr, a.itemSize));
  });
  const ix = g.index || { count: n, getX: i => i };                  // senza indice (come negli .obj) i triangoli sono a tre a tre
  const idx = new Uint32Array(ix.count);
  for (let i = 0; i < idx.length; i++) idx[i] = nuovo[ix.getX(i)];
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
/** Tiene solo i vertici usati dai triangoli (dopo la semplificazione). */
function compatta(g) {
  const n = g.attributes.position.count, idx = g.index.array, rem = new Int32Array(n).fill(-1), usati = [];
  const nuovi = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (rem[v] < 0) { rem[v] = usati.length; usati.push(v); } nuovi[i] = rem[v]; }
  const out = new THREE.BufferGeometry();
  for (const nome of Object.keys(g.attributes)) {
    const a = g.attributes[nome], arr = new Float32Array(usati.length * a.itemSize);
    usati.forEach((src, d) => { for (let c = 0; c < a.itemSize; c++) arr[d * a.itemSize + c] = a.array[src * a.itemSize + c]; });
    out.setAttribute(nome, new THREE.BufferAttribute(arr, a.itemSize));
  }
  out.setIndex(new THREE.BufferAttribute(nuovi, 1));
  return out;
}
async function semplifica(g0, quota) {
  // quota: la parte di triangoli da tenere (0-1); le posizioni e le sfumature restano, i triangoli inutili spariscono
  await MeshoptSimplifier.ready;
  const g = saldaVertici(g0);
  const idx = g.index.array;
  const bersaglio = Math.max(3 * 12, Math.floor(idx.length * quota / 3) * 3);
  if (bersaglio >= idx.length) return g;
  const p = g.attributes.position;
  const [nuovi] = MeshoptSimplifier.simplify(idx, p.array, 3, bersaglio, 0.02, ['LockBorder']);
  g.setIndex(new THREE.BufferAttribute(nuovi, 1));
  return compatta(g);
}
/** Per chi converte un modello: salda i vertici e toglie i triangoli inutili, tenendo circa `quota` (0-1) dei triangoli. */
export async function alleggerisci(g, quota) { return semplifica(g, quota); }
function riduciTexture(mat) {
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
    const t = mat[k]; if (!t || !t.image) continue;
    const w = t.image.width, h = t.image.height, m = Math.max(w, h);
    if (!m || m <= LIMITI.texture) continue;
    const f = LIMITI.texture / m, c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * f)); c.height = Math.max(1, Math.round(h * f));
    c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height);
    t.image = c; t.needsUpdate = true;
  }
}

/** Prepara i dadi di un file: { dadi: { tipo: dado }, avvisi: [testo], poligoni } — mai un errore per un dado solo. */
export async function prepara(buffer, nome) {
  if (buffer.byteLength > LIMITI.byteFile) throw new Error('file troppo grande');
  const gltf = await leggi(buffer, nome);
  gltf.scene.updateMatrixWorld(true);
  const dadi = {}, avvisi = [];
  let tot = 0;
  for (const nodo of candidati(gltf.scene)) {
    try {
      const meshes = meshDi(nodo);
      if (!meshes.length) continue;
      const tris = meshes.reduce((n, m) => n + m.g.index.count / 3, 0);
      tot += tris;
      if (tris > LIMITI.poligoniMax) { avvisi.push(T('«{nome}»: troppi poligoni ({n}), uso il dado di serie', { nome: nodo.name || '?', n: Math.round(tris) })); continue; }
      // il corpo del dado (la parte più grande) decide forma e facce; le altre parti (numeri incisi…) si disegnano e basta
      const diag = m => { m.g.computeBoundingBox(); const b = m.g.boundingBox; return b.min.distanceTo(b.max); };
      const corpo = meshes.length > 1 ? meshes.reduce((a, b) => diag(b) > diag(a) ? b : a) : meshes[0];
      const { pos, idx } = unisci([corpo]);
      const an = analizzatore(pos, idx);
      let tipo = tipoDaNome(nodo.name), sc = null;
      if (tipo === 100) tipo = 10;
      if (!tipo) {
        for (const t of TIPI) { const r = an.per(t); if (!r.problemi.length) { tipo = t; sc = r; break; } }
        if (!tipo) { avvisi.push(T('«{nome}»: non riconosco che dado è (dagli un nome tipo «d20» o una forma regolare)', { nome: nodo.name || '?' })); continue; }
      } else sc = an.per(tipo);
      if (dadi[tipo]) continue;
      if (sc.problemi.length) { avvisi.push(T('«{nome}»: facce non regolari ({problemi}), uso il dado di serie', { nome: nodo.name || 'd' + tipo, problemi: sc.problemi.join(', ') })); continue; }
      // centro e scala: il vertice più lontano a distanza 1, come il dado di serie
      const c = sc.centro; let R = 0;
      for (let i = 0; i < pos.length; i += 3) R = Math.max(R, Math.hypot(pos[i] - c[0], pos[i + 1] - c[1], pos[i + 2] - c[2]));
      R = R || 1;
      const gruppo = new THREE.Group();
      const quota = tris > LIMITI.poligoni ? LIMITI.poligoniTarget / tris : 1;
      for (const m of meshes) {
        m.g.translate(-c[0], -c[1], -c[2]); m.g.scale(1 / R, 1 / R, 1 / R);
        if (quota < 1) m.g = await semplifica(m.g, quota);
        const mat = Array.isArray(m.mat) ? m.mat : [m.mat];
        mat.forEach(riduciTexture);
        gruppo.add(new THREE.Mesh(m.g, m.mat));
      }
      const dopo = quota < 1 ? gruppo.children.reduce((n, o) => n + o.geometry.index.count / 3, 0) : tris;
      if (quota < 1) avvisi.push(T('«{nome}»: ridotto da {prima} a {dopo} poligoni', { nome: nodo.name || 'd' + tipo, prima: tris, dopo: Math.round(dopo) }));
      dadi[tipo] = { tipo, gruppo, facce: sc.facce.map(f => ({ n: f.n, c: f.c.map((x, a) => (x - c[a]) / R) })), triangoli: Math.round(dopo) };
    } catch (e) { avvisi.push('«' + (nodo.name || 'oggetto') + '»: ' + (e && e.message || e)); }
  }
  return { dadi, avvisi, poligoni: tot };
}

/** Collega un dado preparato alla forma di serie (le facce che il VTT numera): ritorna null se non combaciano. */
export function collega(dado, sagoma) {
  const ab = abbina(dado.facce.map(f => f.n), sagoma.fs.map(f => f.n));
  if (!ab || ab.errore > 25) return null;
  return ab;
}

// ---------- il disegno ----------
const numeri = new Map();
const PIANO = new THREE.PlaneGeometry(1, 1);               // un solo piano per tutti i numeri (si scala con la matrice)
function texNumero(txt) {
  let t = numeri.get(txt); if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), FS = txt.length >= 3 ? 110 : txt.length === 2 ? 150 : 190;
  x.font = `700 ${FS}px system-ui, -apple-system, "Segoe UI", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineJoin = 'round'; x.lineWidth = FS * 0.12; x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeText(txt, 128, 134);
  x.fillStyle = '#fff'; x.fillText(txt, 128, 134);
  if (/^(6|9|60|90)$/.test(txt)) x.fillRect(128 - FS * (txt.length === 1 ? 0.2 : 0.55), 134 + FS * 0.52, FS * (txt.length === 1 ? 0.4 : 1.1), FS * 0.07);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  numeri.set(txt, t); return t;
}

/** Del d4: per ogni faccia e ogni suo vertice, l'indice della faccia opposta a quel vertice (= il numero della punta in c.lab). */
export function vertici4(sagoma) {
  const U = [], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  sagoma.fs.forEach(f => f.v.forEach(v => { if (!U.some(u => d(u, v) < 1e-6)) U.push(v); }));
  const opposta = U.map(u => sagoma.fs.findIndex(f => !f.v.some(v => d(u, v) < 1e-6)));
  return sagoma.fs.map(f => f.v.map(v => opposta[U.findIndex(u => d(u, v) < 1e-6)]));
}

export class Vista {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    this.r.setClearColor(0, 0);
    this.sc = new THREE.Scene();
    this.sc.add(new THREE.AmbientLight(0xffffff, 0.8));
    const l = new THREE.DirectionalLight(0xffffff, 1.9); l.position.set(-0.35, 0.55, 0.75); this.sc.add(l);
    this.cam = new THREE.OrthographicCamera(0, 1, 1, 0, -3000, 3000);
    this.oggetti = new WeakMap(); this.vivi = new Set(); this.istanze = [];
  }
  misura(w, h, dpr) { this.w = w; this.h = h; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.right = w; this.cam.top = h; this.cam.updateProjectionMatrix(); }
  /** Il dado di un corpo: una copia del modello con i numeri sulle facce giuste (si fa una volta per corpo). */
  istanza(c, dado, sagoma, ab, senza) {
    let o = this.oggetti.get(c);
    if (o) return o;
    o = new THREE.Group(); o.userData.mat = [];
    const corpo = dado.gruppo.clone(true);
    const copia = m => { const k = m.clone(); k.userData.t0 = m.transparent; return k; };
    corpo.traverse(x => { if (x.isMesh) { x.material = Array.isArray(x.material) ? x.material.map(copia) : copia(x.material); o.userData.mat.push(...[].concat(x.material)); } });
    this.istanze.push(o);
    o.add(corpo); o.userData.corpo = corpo;
    // il verso dei numeri: quello del dado di serie, portato sul modello
    const R = ab.R, ap = v => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
    // il d4: i numeri stanno sulle tre punte di ogni faccia, e ogni punta ha lo stesso numero su tutte le facce che la toccano
    if (!senza && sagoma.fs.length === 4) {
      const pv = vertici4(sagoma);
      sagoma.fs.forEach((fs, p) => {
        const mf = dado.facce[ab.abbina[p]]; if (!mf) return;
        const n = new THREE.Vector3(...mf.n);
        fs.v.forEach((vs, q) => {
          const txt = c.lab[pv[p][q]]; if (txt === '' || txt == null) return;
          const d = new THREE.Vector3(...ap([vs[0] - fs.c[0], vs[1] - fs.c[1], vs[2] - fs.c[2]]));      // dal centro della faccia verso la punta
          d.addScaledVector(n, -d.dot(n)); const lun = d.length(); if (lun < 1e-6) return;
          const u = d.clone().normalize(), r = new THREE.Vector3().crossVectors(u, n), dim = fs.inr * 0.8 * (txt.length >= 2 ? 1.2 : 1);
          const m = new THREE.Mesh(PIANO, new THREE.MeshBasicMaterial({ map: texNumero(txt), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
          m.matrixAutoUpdate = false;
          m.matrix.makeBasis(r.multiplyScalar(dim), u.clone().multiplyScalar(dim), n); m.matrix.setPosition(new THREE.Vector3(...mf.c).addScaledVector(u, lun * 0.58).addScaledVector(n, 0.003));
          m.material.userData.t0 = true; o.userData.mat.push(m.material); o.add(m);
        });
      });
    } else if (!senza) sagoma.fs.forEach((fs, p) => {
      const txt = c.lab[p]; if (txt === '' || txt == null) return;
      const mf = dado.facce[ab.abbina[p]]; if (!mf) return;
      const n = new THREE.Vector3(...mf.n);
      let u = new THREE.Vector3(...ap(fs.u)); u.addScaledVector(n, -u.dot(n)); if (u.lengthSq() < 1e-6) return; u.normalize();
      const r = new THREE.Vector3().crossVectors(u, n);
      const dim = fs.inr * (txt.length >= 3 ? 0.9 : txt.length === 2 ? 1.15 : 1.5) * 1.15;
      const m = new THREE.Mesh(PIANO, new THREE.MeshBasicMaterial({ map: texNumero(txt), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.matrixAutoUpdate = false;
      m.matrix.makeBasis(r.multiplyScalar(dim), u.multiplyScalar(dim), n); m.matrix.setPosition(new THREE.Vector3(...mf.c).addScaledVector(n, 0.003));
      m.material.userData.t0 = true;
      o.userData.mat.push(m.material);
      o.add(m);
    });
    o.matrixAutoUpdate = false;
    this.oggetti.set(c, o); o.userData.c = c;
    return o;
  }
  /** Un'immagine: lista di { c, dado, sagoma, ab, M, cx, cy, S, alfa } (M = rotazione 3x3 per righe, y verso l'alto come nel 2D). */
  disegna(lista) {
    const ora = new Set();
    for (const it of lista) {
      const o = this.istanza(it.c, it.dado, it.sagoma, it.ab, it.senza);
      const R = it.ab.R, M = it.M, S = it.S;
      // modello -> serie (R trasposta) -> mondo (M)
      const RT = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
      const Q = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) Q[i * 3 + j] += M[i * 3 + k] * RT[k * 3 + j];
      o.matrix.set(Q[0] * S, Q[1] * S, Q[2] * S, it.cx, Q[3] * S, Q[4] * S, Q[5] * S, this.h - it.cy, Q[6] * S, Q[7] * S, Q[8] * S, 0, 0, 0, 0, 1);
      o.matrixWorldNeedsUpdate = true;
      const a = it.alfa;
      if (o.userData.alfa !== a) {
        o.userData.alfa = a;
        o.traverse(x => { if (x.isMesh) for (const m of (Array.isArray(x.material) ? x.material : [x.material])) { m.opacity = a; m.transparent = a < 1 || !!m.userData.t0; } });
      }
      ora.add(o);
      if (!o.parent) this.sc.add(o);
    }
    for (const o of this.vivi) if (!ora.has(o)) this.sc.remove(o);
    this.vivi = ora;
    this.sc.updateMatrixWorld(true);
    this.r.render(this.sc, this.cam);
  }
  /** Fine tiro: via i dadi e le loro copie (materiali e numeri), così la scheda grafica non si riempie. */
  pulisci() {
    for (const o of this.vivi) this.sc.remove(o);
    this.vivi.clear(); this.r.clear();
    for (const o of this.istanze) { for (const m of o.userData.mat) m.dispose(); this.oggetti.delete(o.userData.c); }
    this.istanze.length = 0;
  }
  chiudi() { this.pulisci(); try { this.r.dispose(); this.r.forceContextLoss(); } catch {} }
}
