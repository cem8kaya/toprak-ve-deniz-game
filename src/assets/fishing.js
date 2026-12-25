// Balıkçılık 3B: şamandıra, misina, yedi balık türü, yakalama sahnesi ve sığdaki ortam balıkları.
import * as THREE from 'three';
import { env, farmMaterial, pickEnv, FOG_PARS, FOG_UNIFORMS, part, merge } from '../shared/env.js';
import { heightAt, walkHeight, onPier, vnoise, hash2, clamp, lerp, smoothstep, makeRng } from '../shared/layout.js';
import { createCast } from '../sim/fishing.js';

export const CREDITS = [
  { name: 'Cosine palette (iridescence)', author: 'Inigo Quilez', license: 'teknik / technique', url: 'https://iquilezles.org/articles/palettes/', use: { tr: 'Balık pullarındaki yanardöner renk', en: 'Iridescent tint on fish scales' } },
  { name: 'Kajiya-Kay anisotropic highlight', author: 'J. Kajiya, T. Kay (1989)', license: 'teknik / technique', url: 'https://doi.org/10.1145/74334.74361', use: { tr: 'Misinanın güneşte parlaması', en: 'Sun glint along the fishing line' } },
];

// ---- Balık tanımları -------------------------------------------------------
// prof: [u, üst, alt, yarı genişlik]; u 0 burun .. 1 kuyruk sapı, birim = gövde boyu. len: boy = len * kg^(1/3) m
const SPEC = {
  istavrit: { len: 0.46, eye: [0.115, 0.03, 0.034], keel: 0.2,
    prof: [[0, 0.008, -0.012, 0.006], [0.05, 0.045, -0.05, 0.028], [0.14, 0.083, -0.088, 0.05], [0.3, 0.115, -0.118, 0.064], [0.45, 0.112, -0.112, 0.062], [0.65, 0.075, -0.075, 0.044], [0.85, 0.032, -0.032, 0.022], [1, 0.018, -0.018, 0.013]],
    fins: [[1, 0.3, 0.42, 5, 0.1, 'tri'], [1, 0.45, 0.93, 9, 0.065, 'long'], [-1, 0.5, 0.93, 8, 0.055, 'long']], tail: [0.2, 0.135, 0.36], pec: [0.27, -0.03, 0.17, 0.045], fin: 0xa9ad95, tailC: 0xb9b27c },
  sardalya: { len: 0.47, eye: [0.1, 0.012, 0.028], keel: 0.42,
    prof: [[0, 0.008, -0.016, 0.006], [0.06, 0.042, -0.052, 0.025], [0.16, 0.07, -0.085, 0.04], [0.35, 0.09, -0.115, 0.048], [0.55, 0.083, -0.1, 0.044], [0.78, 0.045, -0.052, 0.026], [0.93, 0.024, -0.024, 0.014], [1, 0.02, -0.02, 0.011]],
    fins: [[1, 0.42, 0.56, 5, 0.085, 'tri'], [-1, 0.72, 0.88, 4, 0.025, 'long']], tail: [0.19, 0.12, 0.3], pec: [0.23, -0.06, 0.11, 0.03], fin: 0xaab4b4, tailC: 0x8c9a98 },
  kefal: { len: 0.45, eye: [0.085, 0.02, 0.023], keel: 0.05,
    prof: [[0, 0.018, -0.022, 0.026], [0.03, 0.038, -0.046, 0.05], [0.12, 0.066, -0.078, 0.07], [0.3, 0.098, -0.11, 0.083], [0.5, 0.102, -0.112, 0.08], [0.72, 0.074, -0.078, 0.055], [0.9, 0.048, -0.046, 0.028], [1, 0.043, -0.041, 0.018]],
    fins: [[1, 0.44, 0.54, 4, 0.1, 'spiny'], [1, 0.7, 0.82, 4, 0.085, 'tri'], [-1, 0.68, 0.82, 4, 0.08, 'tri']], tail: [0.2, 0.125, 0.62], pec: [0.23, 0.02, 0.13, 0.045], fin: 0x8a9090, tailC: 0x7d8586 },
  cipura: { len: 0.4, eye: [0.17, 0.055, 0.032], keel: 0.15,
    prof: [[0, 0.004, -0.026, 0.016], [0.05, 0.062, -0.07, 0.044], [0.14, 0.142, -0.12, 0.068], [0.28, 0.212, -0.168, 0.083], [0.42, 0.222, -0.176, 0.08], [0.62, 0.166, -0.138, 0.058], [0.82, 0.076, -0.066, 0.03], [0.93, 0.045, -0.043, 0.018], [1, 0.045, -0.043, 0.014]],
    fins: [[1, 0.29, 0.82, 11, 0.09, 'spiny'], [-1, 0.6, 0.82, 5, 0.06, 'spiny']], tail: [0.24, 0.19, 0.5], pec: [0.3, -0.05, 0.25, 0.05], fin: 0x9fa4a6, tailC: 0x7e8488 },
  levrek: { len: 0.47, eye: [0.13, 0.034, 0.024], keel: 0.1,
    prof: [[0, 0.006, -0.03, 0.012], [0.05, 0.038, -0.062, 0.036], [0.15, 0.078, -0.096, 0.058], [0.3, 0.12, -0.126, 0.073], [0.46, 0.124, -0.128, 0.072], [0.66, 0.092, -0.094, 0.05], [0.85, 0.052, -0.05, 0.028], [1, 0.044, -0.042, 0.017]],
    fins: [[1, 0.33, 0.53, 8, 0.115, 'spiny'], [1, 0.58, 0.77, 6, 0.09, 'tri'], [-1, 0.63, 0.78, 5, 0.085, 'tri']], tail: [0.2, 0.135, 0.7], pec: [0.29, -0.03, 0.13, 0.045], fin: 0x8f979b, tailC: 0x6f787e },
  lufer: { len: 0.46, eye: [0.115, 0.026, 0.021], keel: 0.12,
    prof: [[0, 0.004, -0.036, 0.012], [0.04, 0.036, -0.066, 0.032], [0.14, 0.084, -0.106, 0.052], [0.3, 0.128, -0.138, 0.066], [0.46, 0.13, -0.138, 0.064], [0.66, 0.096, -0.102, 0.046], [0.86, 0.042, -0.042, 0.025], [1, 0.036, -0.036, 0.017]],
    fins: [[1, 0.33, 0.47, 6, 0.04, 'spiny'], [1, 0.5, 0.88, 8, 0.085, 'long'], [-1, 0.54, 0.88, 7, 0.08, 'long']], tail: [0.25, 0.18, 0.42], pec: [0.28, -0.02, 0.13, 0.045], fin: 0x829a98, tailC: 0x5f7c80 },
  kalkan: { len: 0.37, eye: [0.13, 0.066, 0.032], keel: 0, flat: true,
    prof: [[0, 0.016, -0.026, 0.016], [0.05, 0.14, -0.135, 0.036], [0.15, 0.268, -0.258, 0.05], [0.3, 0.365, -0.356, 0.062], [0.46, 0.395, -0.39, 0.064], [0.64, 0.345, -0.342, 0.052], [0.8, 0.222, -0.22, 0.036], [0.92, 0.088, -0.088, 0.022], [1, 0.055, -0.055, 0.016]],
    fins: [[1, 0.06, 0.93, 13, 0.085, 'fringe'], [-1, 0.16, 0.93, 12, 0.085, 'fringe']], tail: [0.2, 0.125, 1.12], pec: [0.29, -0.04, 0.12, 0.04], fin: 0x8d7650, tailC: 0x7a6544 },
};

function profAt(prof, u, out) {                                                   // Catmull-Rom (düzgün hat)
  let i = 0; while (i < prof.length - 2 && u > prof[i + 1][0]) i++;
  const a = prof[Math.max(0, i - 1)], b = prof[i], c = prof[i + 1], d = prof[Math.min(prof.length - 1, i + 2)], h = c[0] - b[0], t = clamp((u - b[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
  for (let k = 1; k < 4; k++) {
    const m0 = i === 0 ? (c[k] - b[k]) / h * 1.6 : (c[k] - a[k]) / (c[0] - a[0]), m1 = (d[k] - b[k]) / (d[0] - b[0]);
    out[k] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * h * m1;
  }
  return out;
}

const geoCache = {}, texCache = {}, _col = new THREE.Color();
function fishGeometry(id) {
  if (geoCache[id]) return geoCache[id];
  const S = SPEC[id], P = [], N = [], C = [], U = [], K = [], I = [], pr = [0, 0, 0, 0];
  const vert = (x, y, z, nx, ny, nz, col, u, v, k) => { P.push(x, y, z); N.push(nx, ny, nz); _col.set(col); C.push(_col.r, _col.g, _col.b); U.push(u, v); K.push(k); return K.length - 1; };
  // Gövde: ön tarafta sık halkalar. Yüzey normali sonradan (kaynaşık köşelerle) hesaplanır.
  const RU = S.flat ? [0.02, 0.06, 0.13, 0.22, 0.34, 0.47, 0.6, 0.73, 0.84, 0.93, 1] : [0.012, 0.04, 0.085, 0.14, 0.21, 0.3, 0.41, 0.53, 0.65, 0.77, 0.88, 1], NR = 12;
  const nose = vert(0.5, (S.prof[0][1] + S.prof[0][2]) / 2, 0, 1, 0, 0, 0xffffff, 0, 0.45, 0);
  const rings = RU.map((u) => {
    profAt(S.prof, u, pr); const r = [];
    for (let j = 0; j < NR; j++) {
      const a = (j / NR) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), y = c > 0 ? c * pr[1] : -c * pr[2], z = s * pr[3] * (1 - S.keel * Math.max(0, -c) * 0.9);
      r.push(vert(0.5 - u, y, z, 0, 0, 0, S.flat && s < -0.01 ? 0xeee6d8 : 0xffffff, u, (y - pr[2]) / (pr[1] - pr[2]), S.flat && s < -0.01 ? -1 : 0));
    }
    return r;
  });
  for (let j = 0; j < NR; j++) { const k = (j + 1) % NR; I.push(nose, rings[0][j], rings[0][k]); for (let i = 0; i < rings.length - 1; i++) { const a = rings[i][j], b = rings[i + 1][j], c = rings[i + 1][k], d = rings[i][k]; I.push(a, b, c, a, c, d); } }
  const bodyVerts = K.length;
  { const n = N, p = P;                                                            // düzgün normal
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; } }
    for (let i = 0; i < bodyVerts * 3; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } }
  const tint = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
  // Yüzgeç şeridi: [yön, u0, u1, parça, yükseklik, biçim]
  for (const [dir, u0, u1, n, h, kind] of S.fins) {
    let pa = 0, pb = 0;
    for (let i = 0; i <= n; i++) {
      const s = i / n, u = lerp(u0, u1, s); profAt(S.prof, u, pr); const base = dir > 0 ? pr[1] : pr[2];
      const env01 = kind === 'fringe' ? Math.pow(Math.sin(Math.PI * clamp(s * 0.94 + 0.04, 0, 1)), 0.55) : kind === 'long' ? (0.35 + 0.65 * Math.pow(1 - s, 1.7)) * smoothstep(0, 0.1, s + 0.03) : kind === 'spiny' ? Math.pow(Math.sin(Math.PI * Math.pow(s * 0.92 + 0.06, 0.62)), 0.8) * (i % 2 ? 1 : 0.8) : Math.sin(Math.PI * Math.pow(s * 0.95 + 0.03, 0.5)) * 0.98;
      const hh = h * env01, rake = kind === 'fringe' ? (s - 0.45) * 0.7 : 0.55;
      const a = vert(0.5 - u, base * 0.93, 0, 0, dir * 0.35, 0.94, tint(S.fin, 0.8), s * n * 1.5, 0, 1), b = vert(0.5 - u - hh * rake, base + dir * hh, 0, 0, dir * 0.35, 0.94, tint(S.fin, 1.15), s * n * 1.5, 1, 1);
      if (i) I.push(pa, a, b, pa, b, pb); pa = a; pb = b;
    }
  }
  { // Kuyruk: [uzunluk, yarı açıklık, çatal ortası oranı]
    const [L, sp, mid] = S.tail, m = 8; profAt(S.prof, 1, pr); let q0, q1, q2;
    for (let i = 0; i <= m; i++) {
      const t = (i / m) * 2 - 1, at = Math.abs(t), y0 = t > 0 ? t * pr[1] : -t * pr[2], tip = L * lerp(mid, 1, Math.pow(at, mid > 1 ? 2 : 1.25)) * (mid > 1 ? 1 - 0.12 * at * at : 1), yt = t * sp * (mid > 1 ? 1 - 0.1 * at : 1);
      const a = vert(-0.485, y0, 0, 0, 0, 1, tint(S.tailC, 0.95), i * 1.7, 0, 1), b = vert(-0.5 - tip * 0.5, lerp(y0, yt, 0.58), 0, 0, 0, 1, tint(S.tailC, 1.08), i * 1.7, 0.5, 1), c = vert(-0.5 - tip, yt, 0, 0, 0, 1, tint(S.tailC, 0.72), i * 1.7, 1, 1);
      if (i) I.push(q0, a, b, q0, b, q1, q1, b, c, q1, c, q2); q0 = a; q1 = b; q2 = c;
    }
  }
  const surfZ = (u, y) => { profAt(S.prof, u, pr); const t = clamp(y > 0 ? y / pr[1] : y / pr[2], 0, 0.97); return pr[3] * Math.sqrt(1 - t * t) * (y < 0 ? 1 - S.keel * t * 0.9 : 1); };
  // Göğüs ve karın yüzgeçleri: iki yanda yaprak biçimi
  const leaf = (u, y, len, wid, sd, out, down) => {
    const z = surfZ(u, y) * 0.96 * sd, x = 0.5 - u, c = tint(S.fin, 1.12), c2 = tint(S.fin, 0.85), nx = 0.3, nz = sd * 0.95;
    const a = vert(x, y + wid * 0.3, z, nx, 0, nz, c2, 0, 0, 1), b = vert(x, y - wid * 0.3, z, nx, 0, nz, c2, 2, 0, 1), d = vert(x - len * 0.6, y + wid * 0.55 - down * 0.5, z + sd * out * 0.7, nx, 0, nz, c, 0, 0.6, 1), e = vert(x - len * 0.5, y - wid * 0.6 - down * 0.5, z + sd * out * 0.6, nx, 0, nz, c, 3, 0.6, 1), f = vert(x - len, y - down, z + sd * out, nx, 0, nz, c, 1.5, 1, 1);
    I.push(a, d, b, b, d, e, d, f, e);
  };
  const [pu, py, pl, pw] = S.pec;
  for (const sd of S.flat ? [1] : [1, -1]) { leaf(pu, py, pl, pw, sd, pl * 0.35, pl * 0.22); if (!S.flat) { profAt(S.prof, pu + 0.06, pr); leaf(pu + 0.06, pr[2] * 0.9, 0.1, 0.04, sd, 0.02, 0.05); } }
  // Gözler: parlak iris halkası + bombeli gözbebeği
  const eye = (u, y, r, sd) => {
    const z = surfZ(u, y) * sd, x = 0.5 - u, n = 9, iris = S.flat ? 0xd2b25a : id === 'cipura' ? 0xc9a24a : id === 'kefal' || id === 'levrek' ? 0xb5b39a : 0xbdc2b8, up = S.flat ? r * 0.7 : r * 0.28, c0 = vert(x, y, z + sd * up, 0, 0, sd, 0x0a0b0d, 0, 0, 2); let p0, p1, p2;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a), g = (k, zz, col) => vert(x + cx * r * k, y + cy * r * k, z + sd * zz, cx * 0.4 * k, cy * 0.4 * k, sd * 0.9, col, 0, 0, 2);
      const q0 = g(0.62, up * 0.9, 0x0a0b0d), q1 = g(0.65, up * 0.86, iris), q2 = g(1, -r * 0.12, tint(iris, 0.3));
      if (i) { I.push(c0, sd > 0 ? p0 : q0, sd > 0 ? q0 : p0); I.push(p1, p2, q2, p1, q2, q1); } p0 = q0; p1 = q1; p2 = q2;
    }
  };
  const [eu, ey, er] = S.eye;
  if (S.flat) { eye(eu, ey, er, 1); eye(eu + 0.02, ey - 0.105, er, 1); } else { eye(eu, ey, er, 1); eye(eu, ey, er, -1); }
  const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  F('position', P, 3); F('normal', N, 3); F('color', C, 3); F('uv', U, 2); F('aKind', K, 1); g.setIndex(I); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.2;
  return (geoCache[id] = g);
}

// ---- Deri dokusu: yandan izdüşüm (u: baş→kuyruk, v: karın→sırt), alfa = parlaklık --------------
const hexRGB = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const SKIN = {   // karın, yan, sırt, sırt geçişi [v0, v1], pul sayısı, solungaç u
  istavrit: { c: [0xf4f3ec, 0xd5dcda, 0x3f6f70], b: [0.56, 0.78], n: 62, gill: 0.25 }, sardalya: { c: [0xf6f5f0, 0xdbe4e6, 0x2c5b74], b: [0.6, 0.76], n: 38, gill: 0.22 },
  kefal: { c: [0xf1eee4, 0xc6cbc6, 0x55625f], b: [0.55, 0.92], n: 36, gill: 0.22 }, cipura: { c: [0xf0efea, 0xccd3d6, 0x6a7a84], b: [0.52, 0.98], n: 50, gill: 0.3 },
  levrek: { c: [0xf6f4ee, 0xcdd4d6, 0x4e5f69], b: [0.52, 0.84], n: 58, gill: 0.28 }, lufer: { c: [0xf2f3ee, 0xc3d2d2, 0x2f6670], b: [0.48, 0.82], n: 66, gill: 0.27 },
  kalkan: { c: [0x8c744c, 0x7c653f, 0x84704a], b: [0.4, 0.9], n: 0, gill: 0.27 },
};
const TW = 256, TH = 128, jobs = {};
/** Dokunun n sütununu daha boyar (ilk balıkta takılma olmasın diye boştayken parça parça yapılır); bitince true */
function paintSkin(id, n) {
  const job = jobs[id] ||= { x: 0, d: new Uint8Array(TW * TH * 4) }; if (job.x >= TW) return true;
  const W = TW, H = TH, K = SKIN[id], S = SPEC[id], d = job.d, end = Math.min(W, job.x + n), [c0, c1, c2] = K.c.map(hexRGB), pr = [0, 0, 0, 0], col = [0, 0, 0];
  const mix = (hex, k) => { if (k <= 0.004) return; if (k > 1) k = 1; col[0] += ((hex >> 16) - col[0]) * k; col[1] += (((hex >> 8) & 255) - col[1]) * k; col[2] += ((hex & 255) - col[2]) * k; };
  const line = (x, w) => 1 - smoothstep(0, w, Math.abs(x)), blob = (u, v, cu, cv, ru, rv) => 1 - smoothstep(0.55, 1, Math.hypot((u - cu) / ru, (v - cv) / rv));
  for (let x = job.x; x < end; x++) {
    const u = (x + 0.5) / W; profAt(S.prof, u, pr); const hgt = pr[1] - pr[2];
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H, py = pr[2] + v * hgt, wob = (vnoise(u * 26, v * 7) - 0.5) * 0.05;
      const bk = smoothstep(K.b[0], K.b[1], v + wob), bl = smoothstep(0.05, 0.38, v); let gl = lerp(0.75, 1, bl) * (1 - 0.6 * bk);
      for (let i = 0; i < 3; i++) col[i] = lerp(lerp(c0[i], c1[i], bl), c2[i], bk);
      const gill = K.gill - 0.075 * Math.pow((v - 0.42) * 2, 2), body = smoothstep(gill, gill + 0.02, u);
      if (K.n) {                                                                    // pullar: yarım kaydırmalı sıralar, her pul ayrı parlar
        const sx = u * K.n, sy = (py + 0.5) * K.n * 1.35, row = Math.floor(sy), ox = sx + (row & 1) * 0.5, cx = Math.floor(ox), fx = ox - cx - 0.5, fy = sy - row - 0.5;
        const r = hash2(cx + 3.7, row + 9.1), edge = smoothstep(0.3, 0.62, Math.hypot(fx + 0.12, fy)), k = body * (0.5 + 0.5 * bk);
        const m = 1 - 0.3 * edge * k + (r - 0.5) * 0.12 * body; col[0] *= m; col[1] *= m; col[2] *= m; gl *= lerp(1, 0.45 + 0.75 * r, body) * (1 - 0.4 * edge * body);
      }
      if (id === 'istavrit') {
        const lv = 0.67 - 0.17 * smoothstep(0.42, 0.62, u); mix(0x8c9a92, line(v - lv, 0.035) * body * 0.75); mix(0xe9ecd8, line(v - lv, 0.02) * body * (0.4 + 0.6 * (Math.sin(u * 330) * 0.5 + 0.5)));   // kavisli plakalı yan çizgi
        mix(0x1d2426, blob(u, v, 0.245, 0.68, 0.017, 0.05)); mix(0xd8c878, line(v - 0.56, 0.08) * body * 0.22);
      } else if (id === 'sardalya') {
        for (let i = 0; i < 9; i++) mix(0x24465a, blob(u, v, 0.29 + i * 0.07, 0.62 - i * 0.004, 0.0125, 0.042) * 0.75 * (1 - i * 0.07)); mix(0xd9c98a, line(v - 0.66, 0.05) * body * 0.35);
      } else if (id === 'kefal') { mix(0x5e6a68, (0.5 + 0.5 * Math.cos((py + 0.02) * 260)) * body * smoothstep(0.32, 0.5, v) * 0.5); mix(0xb99b4e, blob(u, v, 0.17, 0.42, 0.05, 0.16) * 0.35); }
      else if (id === 'cipura') {
        mix(0x7d8a92, (0.5 + 0.5 * Math.cos(py * 210)) * body * smoothstep(0.25, 0.5, v) * 0.22); mix(0x20262c, blob(u, v, 0.295, 0.72, 0.034, 0.115) * 0.92); mix(0xc27a63, blob(u, v, 0.262, 0.46, 0.022, 0.17) * 0.55);
        const gb = u - (0.128 + 0.05 * (1 - v)); mix(0x4c5358, line(gb, 0.05) * smoothstep(0.62, 0.74, v) * 0.75); const g = Math.min(1, line(gb, 0.036) * smoothstep(0.55, 0.68, v) * 1.7); mix(0xf0b21c, g); gl *= 1 - 0.6 * g;   // gözler arası altın bant
        mix(0xe8c25a, blob(u, v, 0.2, 0.4, 0.05, 0.14) * 0.3);
      } else if (id === 'levrek') { mix(0x6b767c, line(v - 0.6 + 0.05 * u, 0.02) * body * 0.7); mix(0x2d353a, blob(u, v, 0.268, 0.7, 0.025, 0.09) * 0.7); mix(0xd8c98c, blob(u, v, 0.2, 0.5, 0.05, 0.12) * 0.18); }
      else if (id === 'lufer') { mix(0x4f6e74, line(v - 0.62 + 0.1 * u, 0.018) * body * 0.7); mix(0x1c2f36, blob(u, v, 0.3, 0.46, 0.022, 0.1) * 0.8); mix(0x7fb5ae, line(v - 0.6, 0.12) * 0.25); }
      else if (id === 'kalkan') {                                                   // benekli kum rengi, kemiksi düğmeler
        const n1 = vnoise(u * 9 + 4, py * 9), n2 = vnoise(u * 24, py * 24 + 7); mix(0x4c3b24, smoothstep(0.5, 0.78, n1) * 0.7); mix(0xc0a673, smoothstep(0.56, 0.8, n2) * 0.55); mix(0x3a2e1f, smoothstep(0.7, 0.85, vnoise(u * 34 + 9, py * 34)) * 0.6);
        const gx = u * 17, gy = (py + 0.5) * 17, ix = Math.floor(gx), iy = Math.floor(gy), tx = ix + 0.25 + 0.5 * hash2(ix, iy), ty = iy + 0.25 + 0.5 * hash2(iy + 5, ix), td = Math.hypot(gx - tx, gy - ty), on = hash2(ix + 9, iy + 2) > 0.52 ? 1 : 0;
        mix(0x33281a, on * (1 - smoothstep(0.2, 0.36, td)) * 0.7); mix(0xe0cd9e, on * (1 - smoothstep(0.07, 0.2, td)));
        mix(0x46371f, line(v - 0.5 - 0.1 * Math.exp(-Math.pow((u - 0.3) * 9, 2)), 0.014) * 0.6); gl = 0.22 + 0.25 * n2;
      }
      mix(0x3d4648, line(u - gill, 0.0085) * smoothstep(0.1, 0.25, v) * (1 - smoothstep(0.8, 0.9, v)) * 0.75); mix(0x7a8484, line(u - gill * 0.76, 0.007) * smoothstep(0.15, 0.3, v) * (1 - smoothstep(0.55, 0.7, v)) * 0.45);
      const ml = S.flat ? 0.055 : id === 'levrek' || id === 'lufer' ? 0.105 : 0.055; mix(0x2b2f30, line(v - (0.52 - 1.6 * u * (id === 'cipura' ? 1.2 : 1)), 0.05) * (1 - smoothstep(ml - 0.012, ml, u)) * 0.85);   // ağız
      const o = (y * W + x) * 4; for (let i = 0; i < 3; i++) d[o + i] = clamp(col[i], 0, 255); d[o + 3] = clamp(gl, 0, 1) * 255;
    }
  }
  job.x = end; return end >= W;
}
function fishTexture(id) {
  if (texCache[id]) return texCache[id]; paintSkin(id, TW);
  const t = new THREE.DataTexture(jobs[id].d, TW, TH, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (texCache[id] = t);
}

const SWIM_GLSL = /* glsl */`
attribute float aKind; varying float vKind; uniform vec3 uSwim;
float fishZ(float s){ return uSwim.y * (0.06 + 0.94 * s * s) * sin(uSwim.x - s * 4.2) + uSwim.z * (s - 0.25) * (s - 0.25); }`;
function fishMaterial(id) {
  const swim = { value: new THREE.Vector3(0, 0, 0) };                               // faz, kuyruk genliği, sabit bükülme
  const m = farmMaterial({ vertexColors: true, map: fishTexture(id), roughness: 0.34, side: THREE.DoubleSide }, { snow: 0, wet: false, key: 'fish', extend(sh) {
    sh.uniforms.uSwim = swim;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + SWIM_GLSL)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  float fS = 0.5 - position.x; { float dz = (fishZ(fS + 0.02) - fishZ(fS - 0.02)) / 0.04; objectNormal = normalize(vec3(objectNormal.x + dz * objectNormal.z, objectNormal.yz)); }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.z += fishZ(fS); vKind = aKind;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKind;')
      .replace('#include <map_fragment>', `
  vec4 fTx = texture2D(map, vMapUv, -0.8); float fBody = step(-0.5, vKind) * step(vKind, 0.5), fEye = step(1.5, vKind), fFin = step(0.5, vKind) * (1.0 - fEye);
  float fGloss = mix(mix(0.3, 0.22, fFin), 1.0, fEye); fGloss = mix(fGloss, fTx.a, fBody);
  float fRay = 0.5 + 0.5 * cos(vMapUv.x * 12.566); diffuseColor.rgb *= mix(vec3(mix(1.0, 0.62 + 0.5 * fRay, fFin * (0.4 + 0.6 * vMapUv.y))), fTx.rgb, fBody);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.62, 0.26, fGloss); roughnessFactor = mix(roughnessFactor, 0.12, fEye);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = 0.42 * fGloss * fBody;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(vNormal); normal *= dot(normal, vViewPosition) < 0.0 ? -1.0 : 1.0;')     // ince yüzgeç iki yüzden de ışık alsın
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { vec3 fV = normalize(cameraPosition - vWPos), fN = normalize(vWNrm); fN *= sign(dot(fN, fV) + 1e-4); vec3 fR = reflect(-fV, fN); float nv = max(dot(fN, fV), 0.0);
    vec3 sky = mix(uHorizon, uZenith, smoothstep(0.1, 0.9, fR.y)) * 0.9 + uKeyColor * 0.05, gr = uAmbGround * 0.55 + uZenith * 0.12;
    vec3 rf = mix(gr, sky, smoothstep(-0.3, 0.22, fR.y)); float fr = 0.33 + 0.67 * pow(1.0 - nv, 3.0);
    vec3 iri = 0.62 + 0.38 * cos(6.2832 * (vec3(0.02, 0.36, 0.66) + nv * 1.15 + fTx.a * 0.22 + vMapUv.x * 0.5));      // iq kosinüs paleti (teknik)
    totalEmissiveRadiance += rf * fr * fGloss * mix(vec3(1.0), iri * 1.35, 0.5 * fBody) * mix(0.55, 1.0, fBody + fEye); }`);
  } });
  m.userData.swim = swim.value; return m;
}

/** kg → gövde boyu (m) */
export const fishLength = (id, kg) => SPEC[id].len * Math.cbrt(kg);
/**
 * Tür modeli. Baş +X, sırt +Y; ölçek gerçek boy (m). mesh.userData: { id, kg, length, swim: Vector3(faz, genlik, bükülme) }.
 * Kalkanın gözlü yüzü +Z'ye bakar.
 */
export function fishMesh(id, kg = 1) {
  const mat = fishMaterial(id), m = new THREE.Mesh(fishGeometry(id), mat), L = fishLength(id, kg);
  m.castShadow = true; m.scale.setScalar(L); m.userData = { id, kg, length: L, swim: mat.userData.swim }; return m;
}

// ---- Misina: iki uç arasında sarkan, kameraya dönük şerit; bütün eğri köşe shader'ında -------------
const SEG = 24;
function createLine(renderer) {
  const n = (SEG + 1) * 2, pos = new Float32Array(n * 3), idx = [];
  for (let i = 0; i <= SEG; i++) { pos[i * 6] = pos[i * 6 + 3] = i / SEG; pos[i * 6 + 1] = -1; pos[i * 6 + 4] = 1; if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const u = { ...pickEnv('uTime', 'uWind', 'uKeyDir', 'uKeyColor', 'uAmbSky', 'uNight', ...FOG_UNIFORMS), uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uSag: { value: 0.5 }, uFloor: { value: 0 }, uVib: { value: 0 }, uAlpha: { value: 1 }, uPx: { value: new THREE.Vector2(400, 0.8) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform vec3 uA, uB; uniform float uSag, uFloor, uVib, uTime; uniform vec2 uWind, uPx; varying vec3 vW, vT; varying float vS;
vec3 curve(float t){ vec3 p = mix(uA, uB, t); float k = 4.0 * t * (1.0 - t);
  p.y -= uSag * k * (1.15 - 0.3 * t); p.y = max(p.y, mix(uFloor, uFloor + 0.004, k)); 
  vec2 side = normalize(vec2(uA.z - uB.z, uB.x - uA.x) + 1e-5);
  p.xz += uWind * k * uSag * (0.22 + 0.1 * sin(uTime * 1.7 + t * 4.0));
  p.xz += side * uVib * sin(t * 37.7) * sin(uTime * 95.0) * k; return p; }
void main(){ float t = position.x; vec3 p = curve(t), q = curve(t + 0.02), r = curve(t - 0.02); vT = normalize(q - r + 1e-5);
  vec3 V = cameraPosition - p; float d = length(V); vec3 s = normalize(cross(vT, V / d) + 1e-5);
  float w = max(0.0028, uPx.y * d / (projectionMatrix[1][1] * uPx.x * 0.5));
  p += s * position.y * w; vW = p; vS = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`
uniform vec3 uKeyDir, uKeyColor, uAmbSky; uniform float uAlpha, uTime, uNight; varying vec3 vW, vT; varying float vS;
${FOG_PARS}
void main(){ vec3 T = normalize(vT), V = normalize(cameraPosition - vW), H = normalize(uKeyDir + V); float th = dot(T, H), tl = dot(T, uKeyDir);
  float dif = sqrt(max(1.0 - tl * tl, 0.0)), sp = pow(sqrt(max(1.0 - th * th, 0.0)), 180.0);                         // Kajiya-Kay (teknik)
  float tw = 0.65 + 0.35 * sin(dot(vW, vec3(23.0, 31.0, 19.0)) + uTime * 5.0);
  vec3 c = vec3(0.92, 0.96, 1.0) * (uAmbSky * 0.55 + uKeyColor * 0.2 * dif + 0.05 * uNight) + uKeyColor * sp * tw * 1.3;
  c = mix(c, c * 0.3 + uKeyColor * sp * 0.6, smoothstep(-0.015, 0.03, -V.y) * (1.0 - uNight));                         // parlak gök önünde koyulaşır, seçilir kalır
  float a = uAlpha * (0.8 + 0.2 * sp) * smoothstep(1.0, 0.5, abs(vS));
  gl_FragColor = vec4(farmFog(c, vW), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6; m.visible = false;
  m.onBeforeRender = (r) => { const rt = r.getRenderTarget(); u.uPx.value.set(rt ? rt.height : r.domElement.height, 1.0 * Math.max(1, r.getPixelRatio())); };
  return { mesh: m, u };
}

function bobberMesh() {
  const L = (pts, n = 14) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n);
  const g = merge([
    part(L([[0.001, -0.075], [0.03, -0.068], [0.056, -0.043], [0.068, -0.01], [0.069, 0.004]]), 0xf6f1e4), part(L([[0.0695, 0.002], [0.071, 0.008], [0.0695, 0.014]]), 0x2b2320),
    part(L([[0.069, 0.012], [0.064, 0.036], [0.048, 0.062], [0.026, 0.08], [0.012, 0.088]]), (x, y) => (y > 0.07 ? 0xe04a34 : 0xcf2a1e)),
    part(L([[0.012, 0.086], [0.008, 0.1], [0.0065, 0.19], [0.001, 0.192]], 6), 0xf4ead2), part(new THREE.SphereGeometry(0.0155, 8, 6), 0xff5a30, { p: [0, 0.196, 0] }), part(new THREE.CylinderGeometry(0.006, 0.004, 0.07, 6), 0x6e5440, { p: [0, -0.105, 0] }),
  ]);
  const m = new THREE.Mesh(g, farmMaterial({ vertexColors: true, roughness: 0.38 }, { snow: 0, wet: false })); m.castShadow = true; m.visible = false; return m;
}

// ---- Sığ sürü gölgesi -------------------------------------------------------
function createSchool(n) {
  const g = new THREE.PlaneGeometry(1, 0.5).rotateX(-Math.PI / 2), fade = { value: 0 };
  const mat = new THREE.ShaderMaterial({ uniforms: { ...pickEnv('uTime', 'uAmbSky', 'uKeyColor', ...FOG_UNIFORMS), uFade: fade }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vU; varying vec3 vW; varying float vI; void main(){ vU = uv * 2.0 - 1.0; vI = float(gl_InstanceID); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
uniform float uTime, uFade; uniform vec3 uAmbSky, uKeyColor; varying vec2 vU; varying vec3 vW; varying float vI;
${FOG_PARS}
void main(){ float s = 0.5 - vU.x * 0.5; float y = vU.y * 0.5 - 0.13 * s * s * sin(uTime * 9.0 + vI * 2.4 - s * 3.5);
  float body = 0.125 * sqrt(clamp(s * 5.0, 0.0, 1.0)) * (1.0 - smoothstep(0.3, 0.9, s)) + 0.015, tail = 0.15 * smoothstep(0.8, 1.0, s);
  float w = max(body, tail), a = smoothstep(w + 0.07, w - 0.05, abs(y)) * smoothstep(1.0, 0.94, s) * smoothstep(0.0, 0.05, s);
  if (a < 0.01) discard; gl_FragColor = vec4(farmFog(vec3(0.02, 0.09, 0.11) * (uAmbSky + uKeyColor * 0.15), vW), a * uFade * 0.5);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.renderOrder = 4; m.visible = false; return { mesh: m, fade };
}

const UP = new THREE.Vector3(0, 1, 0), HANG = 1.6, RISE = 0.55, FADE = 0.25;

export function createFishing(ctx, { sea }) {
  const group = new THREE.Group(); group.name = 'fishing';
  const bobber = bobberMesh(), line = createLine(ctx.renderer), LU = line.u; group.add(bobber, line.mesh);
  const pool = {}, warmIds = Object.keys(SPEC); let warm = 0;
  const getFish = (id, kg) => { const m = pool[id] ||= group.add(fishMesh(id, kg)).children.at(-1); m.userData.kg = kg; m.userData.length = fishLength(id, kg); m.visible = false; return m; };

  // Durum: 'idle' | 'fly' | 'sim' | 'caught' | 'retract' | 'drift' (kopan şamandıra)
  let mode = 'idle', t = 0, cast = null, opts = null, flyT = 1, arcH = 1, casts = 0, fish = null, release = false, ripT = 0, bend = 0, dip = 0, tilt = 0, vis = 1;
  let r0 = 8, rMin = 2, rad = 8, ang = 0, dirAng = 0, jump = -1, jumpH = 0.6, jumpA = 0, jx = 0, jz = 0;
  const org = new THREE.Vector3(), tip = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), pos = new THREE.Vector3(), hang = new THREE.Vector3(), start = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), mtx = new THREE.Matrix4();
  const hud = { phase: 'wait', tension: 0, line: 1, hint: 'wait' }, inp = { hold: false, tap: false };
  const isWater = (x, z) => !onPier(x, z) && -heightAt(x, z) > 0.22;
  const emit = (type, x = pos.x, z = pos.z, extra) => { if (api.onEvent) api.onEvent(type, { fish: cast && cast.phase !== 'wait' && cast.phase !== 'nibble' ? cast.fish : null, kg: cast ? cast.kg : 0, x, z, ...extra }); };
  const setHud = (phase, tension, ln, hint) => { hud.phase = phase; hud.tension = tension; hud.line = ln; hud.hint = hint; return hud; };

  function startCast(o) {
    cancel(); casts++; opts = o; mode = 'fly'; t = 0;
    const p = clamp(o.power ?? 0.5, 0, 1), d = 5 + 11 * p, l = Math.hypot(o.dirX, o.dirZ) || 1, dx = o.dirX / l, dz = o.dirZ / l;
    from.copy(o.from); tip.copy(o.from); org.set(o.from.x, 0, o.from.z); dirAng = Math.atan2(dz, dx); r0 = d;
    to.set(from.x + dx * d, 0, from.z + dz * d); const wet = isWater(to.x, to.z); to.y = wet ? sea.waveAt(to.x, to.z) : walkHeight(to.x, to.z) + 0.05;
    flyT = 0.62 + 0.62 * p; arcH = 1.0 + 1.9 * p; pos.copy(from); bobber.visible = line.mesh.visible = true; bobber.scale.setScalar(1); vis = 1; LU.uAlpha.value = 1; emit('cast'); return true;
  }
  function splashDown() {
    if (!isWater(to.x, to.z)) { mode = 'retract'; t = -0.25; start.copy(to); emit('lost', to.x, to.z, { reason: 'land' }); return; }
    mode = 'sim'; t = 0; dip = 0.16; ang = 0; rad = r0; jump = -1; release = false; bend = 0; tilt = 0;
    rMin = 1.2; while (rMin < r0 - 0.5 && !isWater(org.x + Math.cos(dirAng) * rMin, org.z + Math.sin(dirAng) * rMin)) rMin += 0.25;    // kıyıda balık suyun kenarına kadar gelir
    const s = (casts * 7919 + Math.round(from.x * 131 + from.z * 977 + r0 * 4801 + (opts.hour || 0) * 6151)) >>> 0;
    cast = createCast({ ...opts, rng: opts.rng || makeRng(s) }); sea.ripple(to.x, to.z, 1); emit('land', to.x, to.z);
  }
  function beginJump() { if (jump >= 0 || !fish) return; jump = 0; jumpH = 0.45 + 0.35 * Math.min(1, fish.userData.length); jumpA = dirAng + Math.PI / 2 * Math.sign(cast.dir || 1) + 0.4; jx = pos.x; jz = pos.z; sea.ripple(jx, jz, 0.9); emit('jump', jx, jz); }
  function endLost(reason) {
    emit('lost', pos.x, pos.z, { reason }); start.copy(pos); t = 0; if (fish) fish.visible = false; jump = -1;
    mode = reason === 'snapped' ? 'drift' : 'retract'; if (reason !== 'missed') sea.ripple(pos.x, pos.z, 0.6);
  }
  function beginCaught() {
    mode = 'caught'; t = 0; jump = -1; fish ||= getFish(cast.fish, cast.kg); fish.visible = true; start.copy(pos); start.y -= 0.1; sea.ripple(pos.x, pos.z, 1); emit('caught');
  }
  function cancel() { mode = 'idle'; cast = null; bobber.visible = line.mesh.visible = false; if (fish) fish.visible = false; fish = null; jump = -1; }

  /** Şamandırayı dalgaya oturtur: k gömülme (m), eğim oyuncuya doğru */
  function floatBobber(dt, sink, lean) {
    const e = 0.3, w = sea.waveAt(pos.x, pos.z), nx = sea.waveAt(pos.x - e, pos.z) - sea.waveAt(pos.x + e, pos.z), nz = sea.waveAt(pos.x, pos.z - e) - sea.waveAt(pos.x, pos.z + e);
    dip += (sink - dip) * Math.min(1, dt * 9); tilt += (lean - tilt) * Math.min(1, dt * 6); pos.y = w + 0.015 - dip;
    const l = Math.hypot(tip.x - pos.x, tip.z - pos.z) || 1; v1.set(nx + (tip.x - pos.x) / l * tilt, 2 * e, nz + (tip.z - pos.z) / l * tilt).normalize(); q1.setFromUnitVectors(UP, v1); bobber.quaternion.slerp(q1, Math.min(1, dt * 10));
    bobber.position.copy(pos);
  }
  function drawLine(b, sag, vib, floor) { LU.uA.value.copy(tip); LU.uB.value.copy(b); LU.uSag.value = sag; LU.uVib.value = vib; LU.uFloor.value = floor; }
  const bobTop = () => v2.set(0, 0.09, 0).multiplyScalar(bobber.scale.x).applyQuaternion(bobber.quaternion).add(bobber.position);
  function bobScale() { const d = ctx.camera ? ctx.camera.position.distanceTo(bobber.position) : 8; return clamp(d / 6.5, 1, 2.3); }    // telefonda uzaktan da seçilsin

  function update(dt, input) {
    const hold = !!(input && input.hold), tap = !!(input && input.tap); if (input && input.tip) tip.copy(input.tip);
    ambient(dt); if (mode !== 'sim' && warm < warmIds.length && paintSkin(warmIds[warm], 2)) warm++; if (mode === 'idle') return null; t += dt;
    if (mode === 'fly') {
      const s = Math.min(1, t / flyT), e = 1 - Math.pow(1 - s, 1.25); pos.lerpVectors(from, to, e); pos.y = lerp(from.y, to.y, e * e * 0.55 + e * 0.45) + 4 * arcH * e * (1 - e) * 0.8;
      bobber.position.copy(pos); bobber.rotation.set(t * 9, 0, t * 6); bobber.scale.setScalar(bobScale()); drawLine(bobTop(), 0.25 + 0.9 * s, 0, -50);
      if (s < 1 && pos.y < walkHeight(pos.x, pos.z) && !isWater(pos.x, pos.z)) { to.copy(pos); splashDown(); } else if (s >= 1) splashDown();
      return mode === 'retract' ? setHud('lost', 0, 1, 'wait') : setHud('wait', 0, 1, 'wait');
    }
    if (mode === 'sim') return simStep(dt, hold, tap);
    if (mode === 'caught') return caughtStep(dt);
    if (mode === 'retract') {                                                         // boş olta geri sarılır
      const s = clamp(t / 0.55, 0, 1), e = s * s; pos.lerpVectors(start, tip, e); pos.y += Math.sin(Math.PI * e) * 0.9; bobber.position.copy(pos); bobber.scale.setScalar(bobScale() * (1 - 0.6 * e)); drawLine(bobTop(), 0.5 * (1 - e), 0, -50); if (s >= 1) cancel();
    } else if (mode === 'drift') {                                                    // kopan misina kamışa savrulur, şamandıra akıntıda kalır
      const s = clamp(t / 0.35, 0, 1); pos.x = start.x; pos.z = start.z; floatBobber(dt, 0, 0); bobber.scale.setScalar(bobScale() * (1 - smoothstep(3, 3.8, t))); v3.lerpVectors(start, tip, s); v3.y += 0.5 * s; drawLine(v3, 0.6, 0.1 * (1 - s), -50); LU.uAlpha.value = 1 - s; if (t > 3.8) cancel();
    }
    return null;
  }

  function simStep(dt, hold, tap) {
    inp.hold = hold; inp.tap = tap && t > 0.45; const ev = cast.update(dt, inp);
    for (const e of ev) {
      if (e.type === 'nibble') { dip = 0.07; sea.ripple(pos.x, pos.z, 0.3); emit('nibble'); }
      else if (e.type === 'bite') { sea.ripple(pos.x, pos.z, 0.8); emit('bite'); }
      else if (e.type === 'spook') sea.ripple(pos.x, pos.z, 0.35);
      else if (e.type === 'fight') { fish = getFish(cast.fish, cast.kg); emit('fight'); }
      else if (e.type === 'reel') emit('reel');
      else if (e.type === 'run') sea.ripple(pos.x, pos.z, 0.7);
      else if (e.type === 'jump') beginJump();
      else if (e.type === 'landed') { beginCaught(); return setHud('landed', cast.tension, 0, 'wait'); }
      else if (e.type === 'lost') { endLost(e.reason); return setHud('lost', cast.tension, cast.line, 'wait'); }
    }
    const ph = cast.phase, T = cast.tension, tm = env.uTime.value;
    if (ph === 'fight') {
      ang += (cast.dir * (cast.run ? 0.42 : 0.24) - ang) * Math.min(1, dt * (cast.run ? 1.6 : 0.8)); rad += (lerp(rMin, r0, cast.line) + (cast.run ? 0.5 : 0) - rad) * Math.min(1, dt * 3);
      let x = org.x + Math.cos(dirAng + ang) * rad, z = org.z + Math.sin(dirAng + ang) * rad;
      if (!isWater(x, z)) { ang *= 1 - Math.min(1, dt * 6); x = lerp(pos.x, org.x + Math.cos(dirAng) * rad, Math.min(1, dt * 3)); z = lerp(pos.z, org.z + Math.sin(dirAng) * rad, Math.min(1, dt * 3)); }
      pos.x = x; pos.z = z; floatBobber(dt, 0.05 + 0.13 * T + 0.03 * Math.sin(tm * 11), 0.5 + T);
      if ((ripT -= dt) <= 0) { ripT = cast.run ? 0.26 : 0.5; sea.ripple(x, z, cast.run ? 0.42 : 0.2); }
      swimFish(dt);
    } else {
      if (ph === 'bite') { ang += (0.12 - ang) * dt; pos.x += Math.cos(dirAng + 0.7) * dt * 0.35; pos.z += Math.sin(dirAng + 0.7) * dt * 0.35; if ((ripT -= dt) <= 0) { ripT = 0.3; sea.ripple(pos.x, pos.z, 0.4); } }
      else if (t < dt * 1.5) { pos.x = to.x; pos.z = to.z; }
      floatBobber(dt, ph === 'bite' ? 0.42 + 0.06 * Math.sin(tm * 17) : ph === 'nibble' ? 0.045 + 0.035 * Math.sin(tm * 21) : 0, ph === 'bite' ? 0.5 : 0.06);
    }
    bobber.scale.setScalar(bobScale());
    const d = Math.hypot(tip.x - pos.x, tip.z - pos.z), slack = ph === 'fight' ? Math.pow(1 - T, 2.2) * 0.16 : ph === 'bite' ? 0.06 : 0.16;
    vis += (slack - vis) * Math.min(1, dt * 7); drawLine(bobTop(), Math.min(d * vis, Math.max(0.1, tip.y - pos.y) * 0.3), ph === 'fight' ? 0.02 * smoothstep(0.62, 1, T) : 0, sea.waveAt(pos.x, pos.z) + 0.03);
    if (ph === 'fight') { if (T > 0.68 || (cast.run && T > 0.42)) release = true; else if (T < 0.48 && !cast.run) release = false; }
    return setHud(ph, T, cast.line, ph === 'bite' ? 'strike' : ph === 'fight' ? (release ? 'release' : 'hold') : 'wait');
  }

  /** Savaşta balık: yüzeyin altında çeker, arada sıçrar, sona doğru yüzeyde çırpınır */
  function swimFish(dt) {
    const L = fish.userData.length, sw = fish.userData.swim, S = Math.max(L * 1.2, 0.36); fish.scale.setScalar(S); sw.x += dt * (cast.run ? 26 : 13); sw.y = cast.run || jump >= 0 ? 0.17 : 0.1; sw.z = 0.12 * cast.dir;
    if (jump >= 0) {
      jump += dt / 0.72; const s = Math.min(jump, 1), run = 1.3 * s, c = Math.cos(jumpA), n = Math.sin(jumpA);
      fish.position.set(jx + c * run, sea.waveAt(jx, jz) - 0.12 + 4 * jumpH * s * (1 - s), jz + n * run); const pitch = Math.atan2(4 * jumpH * (1 - 2 * s), 1.3);
      q1.setFromAxisAngle(UP, -jumpA); q2.setFromAxisAngle(v1.set(0, 0, 1), pitch); fish.quaternion.copy(q1).multiply(q2); q2.setFromAxisAngle(v1.set(1, 0, 0), 0.6 * Math.sin(s * 5)); fish.quaternion.multiply(q2); fish.visible = true;
      if (jump >= 1) { jump = -1; sea.ripple(fish.position.x, fish.position.z, 1); }
      return;
    }
    const a = dirAng + ang * 1.4 + cast.dir * 1.1, near = 1 - smoothstep(0.05, 0.35, cast.line); fish.visible = true;
    fish.position.set(pos.x + Math.cos(dirAng) * 0.25 + Math.cos(a) * S * 0.6, sea.waveAt(pos.x, pos.z) - lerp(0.6, 0.1, near) + near * 0.05 * Math.sin(sw.x * 0.5), pos.z + Math.sin(dirAng) * 0.25 + Math.sin(a) * S * 0.6);
    q1.setFromAxisAngle(UP, -a); q2.setFromAxisAngle(v1.set(1, 0, 0), (SPEC[cast.fish].flat ? -1.35 : 0.25) + near * 0.5 * Math.sin(sw.x * 0.33)); fish.quaternion.copy(q1).multiply(q2);
  }

  function caughtStep(dt) {
    const L = fish.userData.length, show = Math.max(L * 1.2, 0.42), sw = fish.userData.swim, dx = Math.cos(dirAng), dz = Math.sin(dirAng);
    hang.set(tip.x - dx * 0.55, tip.y - 0.6, tip.z - dz * 0.55); hang.y = Math.max(hang.y, walkHeight(hang.x, hang.z) + show * 1.25 + 0.25);
    const s = clamp(t / RISE, 0, 1), e = s * s * (3 - 2 * s), out = clamp((t - RISE - HANG) / FADE, 0, 1), fl = Math.exp(-Math.max(0, t - RISE) * 0.55), tm = t;
    v3.lerpVectors(start, hang, e); v3.y += Math.sin(Math.PI * e) * 0.35; v3.x += dz * 0.07 * Math.sin(tm * 5.2) * e; v3.z -= dx * 0.07 * Math.sin(tm * 5.2) * e;     // misina ucu = ağız
    // Baş yukarı, yanı oyuncuya dönük; sarkaç gibi salınır, kasılıp çırpınır
    const tw = 0.55 * Math.sin(tm * 3.1) * fl + 0.12, sn = Math.sin(tw), cs = Math.cos(tw); v1.set(-dx * cs + dz * sn, 0, -dz * cs - dx * sn); v2.set(dz * 0.14 * Math.sin(tm * 5.2 + 0.7), 1, -dx * 0.14 * Math.sin(tm * 5.2 + 0.7)).normalize(); v1.addScaledVector(v2, -v1.dot(v2)).normalize();
    pos.crossVectors(v1, v2); mtx.makeBasis(v2, pos, v1); fish.quaternion.setFromRotationMatrix(mtx); const k = lerp(Math.max(L * 1.2, 0.36), show, e) * (1 - out * out);
    fish.scale.setScalar(Math.max(k, 0.001)); fish.position.copy(v3).addScaledVector(v2, -0.47 * k); sw.x += dt * 24; const burst = Math.pow(0.5 + 0.5 * Math.sin(tm * 6.3), 2); sw.y = (0.05 + 0.14 * burst) * lerp(0.6, 1, fl); sw.z = 0.5 * Math.sin(tm * 9.5) * burst * fl;
    bobber.position.lerpVectors(tip, v3, 0.55); bobber.position.y -= 0.02; bobber.quaternion.identity(); bobber.scale.setScalar(1 - out); drawLine(v3, 0.03, 0.006 * fl, -50); LU.uAlpha.value = 1 - out;
    pos.copy(v3); if (s < 1 && t - dt <= 0) sea.ripple(start.x, start.z, 1);
    if (out >= 1) { cancel(); return null; }
    return setHud('landed', 0.3 * (1 - e), 0, 'wait');
  }

  // ---- Ortam süsü: sığda sürü gölgesi ve seyrek sıçrayan balık -----------------
  const rng = makeRng(4242), NS = ctx.quality === 'low' ? 7 : 13, school = createSchool(NS); group.add(school.mesh);
  const hop = fishMesh('kefal', 0.5); hop.visible = false; hop.castShadow = false; group.add(hop);
  let scT = 0, scWait = 6 + rng() * 14, scOn = false, scX = 0, scZ = 0, scA = 0, hopT = -1, hopWait = 10 + rng() * 25, hopX = 0, hopZ = 0, hopA = 0, hopS = 0.35;
  const seeds = Float32Array.from({ length: NS * 3 }, () => rng());
  const day = () => env.uNight.value < 0.45 && env.uRain.value < 0.6;
  function spotNear(rA, rB, dA, dB) {                                                // oyuncu çevresinde uygun derinlikte bir nokta → v3
    const p = env.uPlayer.value; for (let i = 0; i < 14; i++) { const a = rng() * Math.PI * 2, r = lerp(rA, rB, rng()), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, d = -heightAt(x, z); if (d > dA && d < dB && !onPier(x, z)) { v3.set(x, 0, z); return true; } } return false;
  }
  const api = {
    group, onEvent: null, get active() { return mode === 'fly' || mode === 'sim' || mode === 'caught'; }, cast: startCast, update, cancel,
    setQuality(q) { school.mesh.count = q === 'low' ? Math.min(7, NS) : NS; },
    /** Dev/ayar: ortam süsünü hemen başlat */
    showSchool(x, z) { scOn = true; scT = 0; scX = x; scZ = z; scA = 0.6; }, showHop(x, z, a = 0.4) { hopT = 0; hopX = x; hopZ = z; hopA = a; },
  };
  function ambient(dt) {
    if (!scOn) { if ((scWait -= dt) <= 0) { scWait = 4; if (day() && spotNear(5, 24, 0.35, 1.5)) { scOn = true; scT = 0; scX = v3.x; scZ = v3.z; scA = rng() * 6.28; } } }
    else {
      scT += dt; const T = 17, f = smoothstep(0, 2.5, scT) * (1 - smoothstep(T - 3, T, scT)); school.fade.value = f; school.mesh.visible = f > 0.01;
      const d = -heightAt(scX + Math.cos(scA) * 1.6, scZ + Math.sin(scA) * 1.6); scA += dt * (d < 0.35 || d > 1.7 ? 1.9 : 0.35 * Math.sin(scT * 0.7)); const sp = 0.42 + 0.25 * Math.sin(scT * 1.3); scX += Math.cos(scA) * sp * dt; scZ += Math.sin(scA) * sp * dt;
      for (let i = 0; i < school.mesh.count; i++) {
        const a = seeds[i * 3], b = seeds[i * 3 + 1], c = seeds[i * 3 + 2], u = scT * (0.5 + 0.4 * c) + a * 6.28, x = scX + (a - 0.5) * 1.9 + 0.22 * Math.sin(u), z = scZ + (b - 0.5) * 1.5 + 0.22 * Math.cos(u * 0.8 + b * 9);
        const h = scA + 0.35 * Math.sin(u * 1.4 + c * 6), s = 0.3 + 0.16 * c; q1.setFromAxisAngle(UP, -h); mtx.compose(v1.set(x, sea.waveAt(x, z) + 0.05, z), q1, v2.set(s, 1, s * 1.1)); school.mesh.setMatrixAt(i, mtx);
      }
      school.mesh.instanceMatrix.needsUpdate = true; if (scT > T) { scOn = false; school.mesh.visible = false; scWait = 25 + rng() * 40; }
    }
    if (hopT < 0) { if ((hopWait -= dt) <= 0) { hopWait = 6; if (day() && mode !== 'sim' && spotNear(8, 26, 0.7, 5)) { hopWait = 22 + rng() * 50; hopT = 0; hopX = v3.x; hopZ = v3.z; hopA = rng() * 6.28; hopS = 0.28 + rng() * 0.16; } } return; }
    if (hopT === 0) { sea.ripple(hopX, hopZ, 0.55); if (api.onEvent) api.onEvent('jump', { fish: 'kefal', kg: 0.5, x: hopX, z: hopZ, ambient: true }); }
    hopT += dt / 0.66; const s = Math.min(1, hopT), x = hopX + Math.cos(hopA) * s * 1.1, z = hopZ + Math.sin(hopA) * s * 1.1; hop.visible = true; hop.scale.setScalar(hopS); hop.position.set(x, sea.waveAt(x, z) - 0.1 + 2.1 * s * (1 - s), z);
    q1.setFromAxisAngle(UP, -hopA); q2.setFromAxisAngle(v1.set(0, 0, 1), Math.atan2(2.1 * (1 - 2 * s), 1.1)); hop.quaternion.copy(q1).multiply(q2); hop.userData.swim.x += dt * 34; hop.userData.swim.y = 0.15;
    if (hopT >= 1) { hopT = -1; hop.visible = false; sea.ripple(x, z, 0.8); }
  }
  return api;
}
