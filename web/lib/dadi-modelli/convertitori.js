// Da .obj (+ .mtl e immagini) o .dae a un .glb: il resto del motore legge solo .glb, e quello che resta salvato nel
// browser è già il .glb. Si carica solo quando si sceglie uno di questi formati.
import * as THREE from './three.module.js';
import { OBJLoader } from './OBJLoader.js';
import { MTLLoader } from './MTLLoader.js';
import { ColladaLoader } from './ColladaLoader.js';
import { alleggerisci, LIMITI } from './motore.js';
import { TGALoader } from './TGALoader.js';
import { GLTFExporter } from './GLTFExporter.js';

const estensione = f => (/\.([a-z0-9]+)$/i.exec(f.name) || [])[1]?.toLowerCase() || '';
export const FORMATI = ['glb', 'obj', 'mtl', 'dae', 'png', 'jpg', 'jpeg', 'webp', 'tga', 'bmp'];

/** I file scelti insieme (obj + mtl + immagini): le immagini che il modello nomina si trovano per nome del file. */
function gestoreFile(files) {
  const urls = new Map();
  for (const f of files) if (['png', 'jpg', 'jpeg', 'webp', 'tga', 'bmp'].includes(estensione(f))) urls.set(f.name.toLowerCase(), f);
  const m = new THREE.LoadingManager();
  m.addHandler(/\.tga$/i, new TGALoader(m));
  m.setURLModifier(u => {
    if (/^(blob:|data:)/.test(u)) return u;
    const nome = decodeURIComponent(u.split(/[\\/]/).pop().split('?')[0]).toLowerCase();       // niente indirizzi esterni: solo i file scelti
    const f = urls.get(nome);
    return f ? (f._url || (f._url = URL.createObjectURL(f))) : 'data:,';
  });
  return { m, pulisci: () => { for (const f of urls.values()) if (f._url) { URL.revokeObjectURL(f._url); f._url = null; } } };
}

/** @returns { buf: ArrayBuffer (un .glb), nome } oppure lancia un errore con un testo italiano */
export async function converti(files) {
  files = [...files];
  const obj = files.find(f => estensione(f) === 'obj'), dae = files.find(f => estensione(f) === 'dae');
  const src = obj || dae;
  if (!src) throw new Error('Serve un file .glb, .obj o .dae.');
  if (files.some(f => f.size > 40 * 1024 * 1024)) throw new Error('Il file supera i 24 MB.');
  const g = gestoreFile(files);
  let radice;
  try {
    const testo = await src.text();
    if (obj) {
      const l = new OBJLoader(g.m);
      const mtl = files.find(f => estensione(f) === 'mtl');
      if (mtl) { const ml = new MTLLoader(g.m); const mats = ml.parse(await mtl.text(), ''); mats.preload(); l.setMaterials(mats); }
      radice = l.parse(testo);
      if (!mtl) radice.traverse(o => { if (o.isMesh && !o.material.map) o.material = new THREE.MeshStandardMaterial({ color: 0x8a1c1c, roughness: 0.45 }); });
    } else {
      const r = new ColladaLoader(g.m).parse(testo, '');
      radice = r && r.scene;
    }
    if (!radice || !radice.children.length) throw new Error('Nel file non ho trovato nessun modello.');
    // l'esportatore vuole materiali standard: quelli del .mtl (Phong) diventano uguali a colore e immagine
    radice.traverse(o => {
      if (!o.isMesh) return;
      const conv = m => (m && m.isMeshStandardMaterial) ? m : new THREE.MeshStandardMaterial({ color: m && m.color ? m.color.clone() : 0xcccccc, map: m && m.map || null, roughness: 0.5, metalness: 0.1, transparent: !!(m && m.transparent), opacity: m && m.opacity != null ? m.opacity : 1, side: THREE.DoubleSide });
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    });
    // modelli pesanti (centinaia di migliaia di triangoli): si alleggeriscono già qui, così il file resta piccolo
    // (e si può mandare ai giocatori); le facce piatte, che servono ai numeri, restano
    const mesh = []; radice.traverse(o => { if (o.isMesh && o.geometry) mesh.push(o); });
    for (const o of mesh) {
      const g0 = o.geometry, tri = (g0.index ? g0.index.count : g0.attributes.position.count) / 3;
      if (tri > LIMITI.poligoni) o.geometry = await alleggerisci(g0, LIMITI.poligoniTarget / tri);
      const conImmagine = [].concat(o.material).some(m => m && m.map);
      if (!conImmagine && o.geometry.attributes.uv) o.geometry.deleteAttribute('uv');
    }
    // asse su: i .dae e alcuni .obj usano z verso l'alto
    const buf = await new GLTFExporter().parseAsync(radice, { binary: true, onlyVisible: false });
    return { buf, nome: src.name.replace(/\.[^.]+$/, '') + '.glb' };
  } finally { g.pulisci(); }
}
