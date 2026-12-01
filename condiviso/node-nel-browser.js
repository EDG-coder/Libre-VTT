// ---------- I pochi pezzi di Node che servono al motore della partita, per il browser ----------
// Il motore (condiviso/motore-partita.js) è scritto per Node: usa Buffer e crypto. Quando il master conduce
// dal sito, il motore gira nel suo browser: qui c'è una versione piccola delle stesse cose, senza dipendenze.
//
//   LibreNode.Buffer   un Uint8Array con from/alloc/concat/isBuffer, toString('utf8'|'hex'|'base64'|'latin1'),
//                      equals e le letture di interi (readUInt16BE…) che usa dimensioni-immagine.js
//   LibreNode.crypto   randomBytes, randomInt, createHash('sha256'), createHmac('sha256'), timingSafeEqual,
//                      scrypt (come Node, con la callback): tutto sincrono, tranne scrypt
//
// Non è un'imitazione completa: fa solo quello che il motore usa. In Node non si carica (lì ci sono quelli veri).
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else radice.LibreNode = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const codifica = new TextEncoder(), decodifica = new TextDecoder();

  // ======================= Buffer =======================
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const B64_VAL = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) B64_VAL[B64.charCodeAt(i)] = i;
  B64_VAL['-'.charCodeAt(0)] = 62; B64_VAL['_'.charCodeAt(0)] = 63;            // anche base64url
  function daBase64(s) {
    s = String(s);
    const out = new Uint8Array(Math.floor(s.length * 3 / 4) + 3);
    let n = 0, acc = 0, bit = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i), v = c < 128 ? B64_VAL[c] : -1;
      if (v < 0) { if (c === 61) break; continue; }                              // «=»: fine; spazi e simili si saltano (come Node)
      acc = (acc << 6) | v; bit += 6;
      if (bit >= 8) { bit -= 8; out[n++] = (acc >> bit) & 255; }
    }
    return out.subarray(0, n);
  }
  function aBase64(b) {
    let s = '';
    let i = 0;
    for (; i + 2 < b.length; i += 3) {
      const x = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
      s += B64[x >> 18] + B64[(x >> 12) & 63] + B64[(x >> 6) & 63] + B64[x & 63];
    }
    if (i < b.length) {
      const x = (b[i] << 16) | ((i + 1 < b.length ? b[i + 1] : 0) << 8);
      s += B64[x >> 18] + B64[(x >> 12) & 63] + (i + 1 < b.length ? B64[(x >> 6) & 63] : '=') + '=';
    }
    return s;
  }
  const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
  const aHex = b => { let s = ''; for (let i = 0; i < b.length; i++) s += HEX[b[i]]; return s; };
  function daHex(s) {
    s = String(s);
    const n = s.length >> 1, out = new Uint8Array(n);
    let k = 0;
    for (; k < n; k++) { const v = parseInt(s.substr(k * 2, 2), 16); if (Number.isNaN(v)) break; out[k] = v; }   // come Node: si ferma al primo errore
    return out.subarray(0, k);
  }

  class Buffer extends Uint8Array {
    static from(x, enc) {
      if (typeof x === 'string') {
        const e = String(enc || 'utf8').toLowerCase();
        const b = e === 'hex' ? daHex(x) : e === 'base64' || e === 'base64url' ? daBase64(x)
          : e === 'latin1' || e === 'binary' || e === 'ascii' ? Uint8Array.from(x, c => c.charCodeAt(0) & 255) : codifica.encode(x);
        return Buffer.da(b);
      }
      if (x instanceof ArrayBuffer) return new Buffer(x, enc || 0, arguments.length > 2 ? arguments[2] : undefined);
      if (ArrayBuffer.isView(x)) return Buffer.da(new Uint8Array(x.buffer, x.byteOffset, x.byteLength).slice());
      if (Array.isArray(x)) return Buffer.da(Uint8Array.from(x));
      throw new TypeError('Buffer.from: tipo non gestito');
    }
    /** Un Buffer sopra gli stessi byte (senza copiarli). */
    static da(u8) { return new Buffer(u8.buffer, u8.byteOffset, u8.byteLength); }
    static alloc(n) { return new Buffer(n); }
    static isBuffer(x) { return x instanceof Buffer; }
    static byteLength(s) { return typeof s === 'string' ? codifica.encode(s).length : s.byteLength; }
    static concat(lista, tot) {
      if (tot == null) tot = lista.reduce((n, b) => n + b.length, 0);
      const out = new Buffer(tot);
      let n = 0;
      for (const b of lista) { if (n >= tot) break; out.set(b.length + n > tot ? b.subarray(0, tot - n) : b, n); n += b.length; }
      return out;
    }
    toString(enc, da, a) {
      const b = (da != null || a != null) ? this.subarray(da || 0, a == null ? this.length : a) : this;
      const e = String(enc || 'utf8').toLowerCase();
      if (e === 'hex') return aHex(b);
      if (e === 'base64') return aBase64(b);
      if (e === 'latin1' || e === 'binary' || e === 'ascii') { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s; }
      return decodifica.decode(b);
    }
    // in Node slice() non copia: come subarray
    slice(da, a) { return this.subarray(da, a); }
    equals(o) { if (!o || o.length !== this.length) return false; for (let i = 0; i < this.length; i++) if (this[i] !== o[i]) return false; return true; }
    readUInt8(i) { return this[i]; }
    readUInt16BE(i) { return (this[i] << 8) | this[i + 1]; }
    readUInt16LE(i) { return this[i] | (this[i + 1] << 8); }
    readUInt32BE(i) { return ((this[i] << 24) >>> 0) + ((this[i + 1] << 16) | (this[i + 2] << 8) | this[i + 3]); }
    readUInt32LE(i) { return ((this[i + 3] << 24) >>> 0) + ((this[i + 2] << 16) | (this[i + 1] << 8) | this[i]); }
    readInt32LE(i) { return this[i] | (this[i + 1] << 8) | (this[i + 2] << 16) | (this[i + 3] << 24); }
    readUIntLE(i, n) { let v = 0; for (let k = n - 1; k >= 0; k--) v = v * 256 + this[i + k]; return v; }
  }

  // ======================= SHA-256, HMAC, PBKDF2, scrypt =======================
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  /** SHA-256 di un Uint8Array → Uint8Array di 32 byte. */
  function sha256(dati) {
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const n = dati.length, tot = ((n + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(tot);
    m.set(dati); m[n] = 0x80;
    const bit = n * 8;
    m[tot - 4] = bit >>> 24; m[tot - 3] = bit >>> 16; m[tot - 2] = bit >>> 8; m[tot - 1] = bit;
    m[tot - 5] = Math.floor(n / 0x20000000) & 255;                          // i bit oltre 2^32
    const W = new Uint32Array(64);
    for (let o = 0; o < tot; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const a = W[i - 15], b = W[i - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 8; i++) { out[i * 4] = H[i] >>> 24; out[i * 4 + 1] = H[i] >>> 16; out[i * 4 + 2] = H[i] >>> 8; out[i * 4 + 3] = H[i]; }
    return out;
  }
  const byteDi = x => typeof x === 'string' ? codifica.encode(x) : x instanceof Uint8Array ? x : new Uint8Array(x.buffer || x, x.byteOffset || 0, x.byteLength);
  function unisci(a, b) { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }
  function hmacSha256(chiave, dati) {
    let k = byteDi(chiave);
    if (k.length > 64) k = sha256(k);
    const ip = new Uint8Array(64), op = new Uint8Array(64);
    for (let i = 0; i < 64; i++) { ip[i] = (k[i] || 0) ^ 0x36; op[i] = (k[i] || 0) ^ 0x5c; }
    return sha256(unisci(op, sha256(unisci(ip, byteDi(dati)))));
  }
  function pbkdf2Sha256(pw, sale, giri, lun) {
    const out = new Uint8Array(lun), s = byteDi(sale), p = byteDi(pw);
    for (let blocco = 1, fatto = 0; fatto < lun; blocco++) {
      const sb = new Uint8Array(s.length + 4); sb.set(s); sb[s.length] = blocco >>> 24; sb[s.length + 1] = blocco >>> 16; sb[s.length + 2] = blocco >>> 8; sb[s.length + 3] = blocco;
      let u = hmacSha256(p, sb); const t = u.slice();
      for (let i = 1; i < giri; i++) { u = hmacSha256(p, u); for (let j = 0; j < 32; j++) t[j] ^= u[j]; }
      out.set(t.subarray(0, Math.min(32, lun - fatto)), fatto); fatto += 32;
    }
    return out;
  }
  // scrypt (RFC 7914): Salsa20/8 dentro BlockMix, poi ROMix. Le parole sono little endian.
  function salsa8(B) {
    const x = B.slice();
    const R = (a, b) => (a << b) | (a >>> (32 - b));
    for (let i = 0; i < 8; i += 2) {
      x[4] ^= R(x[0] + x[12], 7); x[8] ^= R(x[4] + x[0], 9); x[12] ^= R(x[8] + x[4], 13); x[0] ^= R(x[12] + x[8], 18);
      x[9] ^= R(x[5] + x[1], 7); x[13] ^= R(x[9] + x[5], 9); x[1] ^= R(x[13] + x[9], 13); x[5] ^= R(x[1] + x[13], 18);
      x[14] ^= R(x[10] + x[6], 7); x[2] ^= R(x[14] + x[10], 9); x[6] ^= R(x[2] + x[14], 13); x[10] ^= R(x[6] + x[2], 18);
      x[3] ^= R(x[15] + x[11], 7); x[7] ^= R(x[3] + x[15], 9); x[11] ^= R(x[7] + x[3], 13); x[15] ^= R(x[11] + x[7], 18);
      x[1] ^= R(x[0] + x[3], 7); x[2] ^= R(x[1] + x[0], 9); x[3] ^= R(x[2] + x[1], 13); x[0] ^= R(x[3] + x[2], 18);
      x[6] ^= R(x[5] + x[4], 7); x[7] ^= R(x[6] + x[5], 9); x[4] ^= R(x[7] + x[6], 13); x[5] ^= R(x[4] + x[7], 18);
      x[11] ^= R(x[10] + x[9], 7); x[8] ^= R(x[11] + x[10], 9); x[9] ^= R(x[8] + x[11], 13); x[10] ^= R(x[9] + x[8], 18);
      x[12] ^= R(x[15] + x[14], 7); x[13] ^= R(x[12] + x[15], 9); x[14] ^= R(x[13] + x[12], 13); x[15] ^= R(x[14] + x[13], 18);
    }
    for (let i = 0; i < 16; i++) B[i] = (B[i] + x[i]) | 0;
  }
  function blockMix(B, r, Y) {
    const X = B.slice((2 * r - 1) * 16, 2 * r * 16);
    for (let i = 0; i < 2 * r; i++) {
      for (let j = 0; j < 16; j++) X[j] ^= B[i * 16 + j];
      salsa8(X);
      Y.set(X, ((i & 1) ? r + (i >> 1) : (i >> 1)) * 16);
    }
    B.set(Y);
  }
  function scryptSync(pw, sale, lun, N, r, p) {
    const B8 = pbkdf2Sha256(pw, sale, 1, p * 128 * r);
    const parole = 32 * r, V = new Int32Array(parole * N), Y = new Int32Array(parole);
    for (let k = 0; k < p; k++) {
      const X = new Int32Array(parole);
      const o = k * 128 * r;
      for (let i = 0; i < parole; i++) X[i] = B8[o + i * 4] | (B8[o + i * 4 + 1] << 8) | (B8[o + i * 4 + 2] << 16) | (B8[o + i * 4 + 3] << 24);
      for (let i = 0; i < N; i++) { V.set(X, i * parole); blockMix(X, r, Y); }
      for (let i = 0; i < N; i++) {
        const j = (X[(2 * r - 1) * 16] >>> 0) % N;                                // N è una potenza di 2
        for (let w = 0; w < parole; w++) X[w] ^= V[j * parole + w];
        blockMix(X, r, Y);
      }
      for (let i = 0; i < parole; i++) { const v = X[i]; B8[o + i * 4] = v; B8[o + i * 4 + 1] = v >>> 8; B8[o + i * 4 + 2] = v >>> 16; B8[o + i * 4 + 3] = v >>> 24; }
    }
    return pbkdf2Sha256(pw, B8, 1, lun);
  }

  // ======================= crypto =======================
  const casuali = n => { const b = new Buffer(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); return b; };
  const fineDigest = (b, enc) => enc ? Buffer.da(b).toString(enc) : Buffer.da(b);
  function creaHash(alg) {
    if (String(alg).toLowerCase() !== 'sha256') throw new Error('hash non disponibile: ' + alg);
    const parti = [];
    const h = { update(x, enc) { parti.push(typeof x === 'string' ? Buffer.from(x, enc) : byteDi(x)); return h; }, digest(enc) { return fineDigest(sha256(Buffer.concat(parti)), enc); } };
    return h;
  }
  function creaHmac(alg, chiave) {
    if (String(alg).toLowerCase() !== 'sha256') throw new Error('hmac non disponibile: ' + alg);
    const parti = [];
    const h = { update(x, enc) { parti.push(typeof x === 'string' ? Buffer.from(x, enc) : byteDi(x)); return h; }, digest(enc) { return fineDigest(hmacSha256(chiave, Buffer.concat(parti)), enc); } };
    return h;
  }
  /** Un intero a caso in [min, max), senza sbilanciare (come crypto.randomInt). */
  function interoACaso(min, max) {
    if (max === undefined) { max = min; min = 0; }
    const ampiezza = max - min;
    if (!(ampiezza > 0) || ampiezza > 2 ** 32) throw new RangeError('randomInt: intervallo non valido');
    const limite = Math.floor(2 ** 32 / ampiezza) * ampiezza, x = new Uint32Array(1);
    do crypto.getRandomValues(x); while (x[0] >= limite);
    return min + (x[0] % ampiezza);
  }
  function stessi(a, b) {
    if (a.length !== b.length) throw new RangeError('Input buffers must have the same byte length');
    let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
  }
  const cripto = {
    randomBytes: casuali,
    randomInt: interoACaso,
    createHash: creaHash,
    createHmac: creaHmac,
    timingSafeEqual: stessi,
    scrypt(pw, sale, lun, opz, fatto) {
      if (typeof opz === 'function') { fatto = opz; opz = {}; }
      const N = (opz && (opz.N || opz.cost)) || 16384, r = (opz && (opz.r || opz.blockSize)) || 8, p = (opz && (opz.p || opz.parallelization)) || 1;
      // si lascia respirare la pagina prima del conto (qualche centinaio di millisecondi)
      setTimeout(() => { let b; try { b = Buffer.da(scryptSync(byteDi(pw), byteDi(sale), lun, N, r, p)); } catch (e) { return fatto(e); } fatto(null, b); }, 0);
    }
  };

  return { Buffer, crypto: cripto, sha256, hmacSha256, pbkdf2Sha256, scryptSync };
});
