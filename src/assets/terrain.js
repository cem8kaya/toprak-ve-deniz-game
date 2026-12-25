// Arazi ağı, yüzey shader'ı ve tarla karoları.
import * as THREE from 'three';
import { env, farmMaterial, PAL } from '../shared/env.js';
import {
  FARM_Y, FIELD, FIELD_RECT, TILE_COUNT, HOUSE, BARN, GOAT_PEN, COOP, HEN_YARD, WELL, MARKET, COMPOST, WOODPILE, CHOP_BLOCK,
  WHETSTONE, CHEST, BENCH, PIER, LIGHTHOUSE, tileCenter, heightAt, coastDist, pathMask, fbm, vnoise, smoothstep, clamp, lerp, makeRng,
} from '../shared/layout.js';

export const CREDITS = [
  { name: 'Texture repetition / variation', author: 'Inigo Quilez', license: 'teknik (kod kopyalanmadı) / technique only', url: 'https://iquilezles.org/articles/texturerepetition/',
    use: { tr: 'Zemin dokusunda tekrarı kıran örnekleme fikri', en: 'Idea behind the non-repeating ground sampling' } },
  { name: 'Terra terrain shader', author: 'Mike Linkovich (spacejack)', license: 'MIT (dosya başlığı / file header)', url: 'https://github.com/spacejack/terra',
    use: { tr: 'Kum-çim sınırını gürültüyle dağıtma', en: 'Noise-perturbed sand to grass transition' } },
  { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW',
    use: { tr: 'Papatya, çakıl, kar parıltısı ve yağmur halkalarının dağılımı', en: 'Scatter of daisies, pebbles, snow glints and rain rings' } },
];

const GRID = { low: 158, medium: 202, high: 254 };        // eksen başına hücre
const TILE_SEG = { low: [3, 12], medium: [4, 15], high: [5, 18] };
const LEVEL = { low: 0, medium: 1, high: 2 };
const MASK_HALF = 80;
const BORDER = 0.62;                                       // tarla bordürünün genişliği

// ---- Döşenebilir ayrıntı dokuları ---------------------------------------
/** tDet: R toprak keseği, G çim yaprağı, B çatlak (0 = yarık), A fbm. tNrm: RG kesek eğimi, BA fbm eğimi. */
function makeDetailTextures(size, aniso) {
  const rng = makeRng(4711), N = size * size;
  const tab = new Float32Array(4096); for (let i = 0; i < 4096; i++) tab[i] = rng();
  const h = (x, y, p, s) => tab[(((x % p + p) % p) * 157 + ((y % p + p) % p) * 1013 + s * 71) & 4095];
  const pn = (x, y, p, s) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(h(ix, iy, p, s), h(ix + 1, iy, p, s), ux), lerp(h(ix, iy + 1, p, s), h(ix + 1, iy + 1, p, s), ux), uy);
  };
  const fb = (u, v, base, oct, s) => { let a = 0.5, r = 0, n = 0, p = base; for (let i = 0; i < oct; i++) { r += a * pn(u * p, v * p, p, s + i); n += a; a *= 0.55; p *= 2; } return r / n; };
  const f1 = [0, 0, 0];
  const vor = (u, v, p, s) => {
    const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y); let a = 9, b = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, d = Math.hypot(cx + h(cx, cy, p, s) - x, cy + h(cx, cy, p, s + 3) - y);
      if (d < a) { b = a; a = d; id = h(cx, cy, p, s + 7); } else if (d < b) b = d;
    }
    f1[0] = a; f1[1] = b; f1[2] = id; return f1;
  };
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), A = new Float32Array(N);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = y * size + x;
    A[i] = fb(u, v, 4, 6, 1);
    const wx = (pn(u * 8, v * 8, 8, 20) - 0.5) * 0.05, wy = (pn(u * 8, v * 8, 8, 21) - 0.5) * 0.05;
    let c = vor(u + wx, v + wy, 13, 30); const d1 = Math.max(0, 1 - (c[0] * (1.15 + c[2])) ** 2) * (0.5 + 0.5 * c[2]);
    c = vor(u + wx, v + wy, 31, 40); const d2 = Math.max(0, 1 - (c[0] * (1.1 + c[2])) ** 2) * (0.4 + 0.6 * c[2]);
    R[i] = 0.44 * d1 + 0.3 * d2 + 0.26 * fb(u, v, 16, 4, 60);
    c = vor(u + wx * 1.6, v + wy * 1.6, 6, 50); const k1 = smoothstep(0.0, 0.085, c[1] - c[0]);
    c = vor(u + wx, v + wy, 15, 55); const k2 = smoothstep(0.0, 0.1, c[1] - c[0]);
    B[i] = Math.min(k1, 0.45 + 0.55 * k2);
  }
  // çim: sarmalı kısa fırça darbeleri, kökten uca açılan ton
  const sc = size / 256, blades = 9000;
  for (let i = 0; i < N; i++) G[i] = 0.2 + 0.25 * A[i];
  for (let b = 0; b < blades; b++) {
    let x = rng() * size, y = rng() * size; const an = rng() * 6.283, len = (5 + rng() * 9) * sc, br = 0.35 + 0.65 * (b / blades) * (0.6 + 0.4 * rng()), bend = (rng() - 0.5) * 0.12 / sc;
    for (let s = 0, a = an; s < len; s += 0.7) {
      const t = s / len, val = br * (0.45 + 0.75 * t), wd = Math.max(1, Math.round(1.7 * sc * (1 - t)));
      for (let q = 0; q < wd; q++) { const X = (Math.floor(x + q * Math.sin(a)) + size) % size, Y = (Math.floor(y - q * Math.cos(a)) + size) % size; G[Y * size + X] = lerp(G[Y * size + X], val, 0.85); }
      x += Math.cos(a) * 0.7; y += Math.sin(a) * 0.7; a += bend; if (x < 0) x += size; if (y < 0) y += size; x %= size; y %= size;
    }
  }
  const norm = (a, lo = 0, hi = 1) => { let m = 9, M = -9; for (const q of a) { if (q < m) m = q; if (q > M) M = q; } for (let i = 0; i < N; i++) a[i] = lo + (hi - lo) * (a[i] - m) / (M - m); };
  norm(R); norm(A);
  { const q = Float32Array.from(G).sort(), lo = q[Math.floor(N * 0.03)], hi = q[Math.floor(N * 0.985)]; for (let i = 0; i < N; i++) G[i] = clamp((G[i] - lo) / (hi - lo), 0.001, 1); }
  let mean = 0; for (const q of G) mean += q / N; const gm = Math.log(0.5) / Math.log(mean); for (let i = 0; i < N; i++) G[i] = Math.pow(G[i], gm);
  const det = new Uint8Array(N * 4), nrm = new Uint8Array(N * 4), S = size / 64, S2 = size / 32;
  const enc = (q) => Math.round(clamp(0.5 + 0.5 * q, 0, 1) * 255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, xm = y * size + (x + size - 1) % size, xp = y * size + (x + 1) % size, ym = ((y + size - 1) % size) * size + x, yp = ((y + 1) % size) * size + x;
    det[i * 4] = R[i] * 255; det[i * 4 + 1] = clamp(G[i], 0, 1) * 255; det[i * 4 + 2] = B[i] * 255; det[i * 4 + 3] = A[i] * 255;
    nrm[i * 4] = enc((R[xp] - R[xm]) * 0.5 * S); nrm[i * 4 + 1] = enc((R[yp] - R[ym]) * 0.5 * S);
    nrm[i * 4 + 2] = enc((A[xp] - A[xm]) * 0.5 * S2); nrm[i * 4 + 3] = enc((A[yp] - A[ym]) * 0.5 * S2);
  }
  return [det, nrm].map((d) => {
    const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
  });
}

// ---- Maske: R patika, G çıplak avlu toprağı, B ezilmiş/kısa çim, A yapı dibi gölgesi ----
const boxDist = (x, z, b) => Math.hypot(Math.max(Math.abs(x - b.x) - b.w / 2, 0), Math.max(Math.abs(z - b.z) - b.d / 2, 0));
const rectIn = (x, z, r) => Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);   // + içeride
const circ = (x, z, c) => Math.max(0, Math.hypot(x - c.x, z - c.z) - (c.r || 0));
function bareAt(x, z) {
  const n = fbm(x * 0.23 + 5, z * 0.23, 3), j = (vnoise(x * 1.1, z * 1.1) - 0.5) * 0.9;
  let v = 0;
  const pen = (r, base) => { const i = rectIn(x, z, r); if (i > -1) v = Math.max(v, smoothstep(-0.5, 0.6, i + j * 0.5) * clamp(base + 1.9 * (n - 0.5) + 0.35 * (1 - smoothstep(0, 1.8, i)), 0, 1)); };
  pen(GOAT_PEN, 0.52); pen(HEN_YARD, 0.62);
  const ring = (d, r, a) => { if (d < r + 1) v = Math.max(v, a * (1 - smoothstep(r * 0.25, r, d + j))); };
  for (const [b, r] of [[HOUSE, 1.4], [BARN, 1.6], [COOP, 1.5], [MARKET, 1.8], [WOODPILE, 1.2]]) ring(boxDist(x, z, b), r, 0.8);
  for (const [d, r] of [[HOUSE.door, 2.6], [BARN.door, 3.4], [COOP.door, 2.2]]) ring(circ(x, z, d), r, 0.95);
  ring(circ(x, z, WELL), 1.9, 0.95); ring(circ(x, z, COMPOST), 1.6, 0.95); ring(circ(x, z, CHOP_BLOCK), 1.7, 0.95);
  ring(circ(x, z, WHETSTONE), 1.2, 0.8); ring(circ(x, z, CHEST), 1, 0.7); ring(circ(x, z, BENCH), 1.5, 0.8);
  for (const p of [GOAT_PEN, HEN_YARD]) { ring(circ(x, z, p.trough), 2.2, 1); ring(circ(x, z, p.water), 2.2, 1); ring(circ(x, z, p.gate), 2.4, 1); }
  ring(Math.hypot(x - MARKET.x, z - MARKET.z - 2.4), 2.6, 0.9);
  return v;
}
function makeMask(size) {
  const d = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = ((i + 0.5) / size * 2 - 1) * MASK_HALF, z = ((j + 0.5) / size * 2 - 1) * MASK_HALF, k = (j * size + i) * 4;
    const path = pathMask(x, z), bare = z < 20 && z > -28 && x > -42 && x < 40 ? bareAt(x, z) : 0;
    const f = -rectIn(x, z, FIELD_RECT), worn = Math.max(1 - smoothstep(0.5, 2.6, f), path, bare);
    let ao = 0; for (const b of [HOUSE, BARN, COOP, MARKET, WOODPILE]) ao = Math.max(ao, Math.exp(-boxDist(x, z, b) * 1.7));
    for (const c of [WELL, COMPOST, CHOP_BLOCK, CHEST]) ao = Math.max(ao, 0.9 * Math.exp(-circ(x, z, c) * 2.6));
    d[k] = path * 255; d[k + 1] = bare * 255; d[k + 2] = worn * 255; d[k + 3] = ao * 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---- Arazi ağı -----------------------------------------------------------
/** Yoğunluğu [a,b] içinde yüksek, dışarıda giderek seyrelen eksen çizgileri; snap: tam oturması gereken değerler. */
function axis(n, a, b, snap) {
  const M = 4000, acc = new Float64Array(M + 1), den = (v) => 1 / (1 + 0.05 * Math.max(a - v, 0, v - b));
  for (let i = 0; i < M; i++) acc[i + 1] = acc[i] + den(-200 + (i + 0.5) * 400 / M);
  const out = [-200.5]; let k = 0;
  for (let i = 0; i <= n - 2; i++) { const want = acc[M] * i / (n - 2); while (k < M - 1 && acc[k + 1] < want) k++; out.push(-200 + (k + clamp((want - acc[k]) / (acc[k + 1] - acc[k]), 0, 1)) * 400 / M); }
  out.push(200.5);
  for (const s of snap) { let q = 1; for (let i = 1; i < out.length - 1; i++) if (Math.abs(out[i] - s) < Math.abs(out[q] - s)) q = i; out[q] = s; }
  return out;
}
/** heightAt, ama kıyı çizgisindeki eğim kırığı ±1.2 m içinde yuvarlatılmış (su çizgisi testere dişi olmasın). */
function meshHeight(x, z, d) {
  const y = heightAt(x, z), w = 1.2; if (d > w || d < -w || Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 27) return y;
  return y - 0.12 * (w - Math.abs(d)) ** 2 / (4 * w);
}
function makeTerrainGeometry(quality) {
  const n = GRID[quality] || GRID.high, F = FIELD_RECT, e = 0.3;
  const X = axis(n, -50, 46, [F.minX - e, F.maxX + e]), Z = axis(n, -22, 56, [F.minZ - e, F.maxZ + e]), W = X.length, H = Z.length;
  const pos = new Float32Array(W * H * 3), nor = new Float32Array(W * H * 3), srf = new Float32Array(W * H * 2), hh = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, d = coastDist(X[i], Z[j]); srf[k * 2] = d; hh[k] = meshHeight(X[i], Z[j], d); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = X[i], z = Z[j], i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, W - 1), j0 = Math.max(j - 1, 0), j1 = Math.min(j + 1, H - 1);
    const gx = (hh[j * W + i1] - hh[j * W + i0]) / (X[i1] - X[i0]), gz = (hh[j1 * W + i] - hh[j0 * W + i]) / (Z[j1] - Z[j0]), l = Math.hypot(gx, 1, gz);
    nor[k * 3] = -gx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -gz / l;
    let y = hh[k];
    if (x > F.minX - e + 0.01 && x < F.maxX + e - 0.01 && z > F.minZ - e + 0.01 && z < F.maxZ + e - 0.01) y -= 0.4;       // tarla ağının altı
    if (i === 0 || j === 0 || i === W - 1 || j === H - 1) y -= 14;                                                        // dünya kenarı eteği
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    const isl = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z), out = fbm(x * 0.055 + 31, z * 0.055, 3);
    srf[k * 2 + 1] = Math.max(smoothstep(0.95, 0.885, 1 / l) * smoothstep(3, 9, hh[k]), smoothstep(0.62, 0.74, out) * smoothstep(4, 8, hh[k]) * 0.9, 1 - smoothstep(20, 27, isl));
  }
  const idx = new Uint32Array((W - 1) * (H - 1) * 6); let q = 0;
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;                    // köşegen: yükseklik farkı küçük olan (eş yükselti düzgün aksın)
    if (Math.abs(hh[a] - hh[d]) <= Math.abs(hh[b] - hh[c])) { idx[q++] = a; idx[q++] = c; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = b; }
    else { idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(srf, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
/** Tarla ağı: 12x8 karo + bordür tek parça. Yükseklik shader'da. */
function makeFieldGeometry(quality) {
  const [sx, sz] = TILE_SEG[quality] || TILE_SEG.high, F = FIELD_RECT, lv = LEVEL[quality] ?? 2;
  const rim = lv ? [0.62, 0.52, 0.42, 0.32, 0.22, 0.12, 0.04] : [0.62, 0.48, 0.34, 0.2, 0.06];
  const line = (a, b, n) => [...rim.map((r) => a - r), ...Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), ...rim.map((r) => b + r).reverse()];
  const X = line(F.minX, F.maxX, FIELD.cols * sx), Z = line(F.minZ, F.maxZ, FIELD.rows * sz), W = X.length, H = Z.length, pos = [], nor = [], idx = [];
  for (const z of Z) for (const x of X) { pos.push(x, FARM_Y, z); nor.push(0, 1, 0); }
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, FARM_Y, 8), 12); return g;
}

// ---- GLSL ------------------------------------------------------------------
const glc = (hex, m = 1) => { const c = new THREE.Color(hex); return `vec3(${(c.r * m).toFixed(4)},${(c.g * m).toFixed(4)},${(c.b * m).toFixed(4)})`; };
const SURF_PARS = /* glsl */`
uniform sampler2D tDet; uniform sampler2D tNrm;
uniform vec3 uG1; uniform vec3 uG2; uniform vec3 uG3; uniform vec3 uSf;   // uSf: x papatya, y çatlak, z çim seyrekliği
vec4 gDet; vec4 gNrm; vec4 gBig; vec4 gMid; float gPx; float gDist;
const mat2 GROT = mat2(.8, .6, -.6, .8);
// iq "texture variation" tekniği: düşük frekanslı dizine göre kaydırılmış iki örnek arasında yumuşak geçiş (kendi yazımımız)
void tapSurf(vec2 p){
  gDist = distance(cameraPosition, vWPos); vec2 fw = fwidth(p); gPx = max(fw.x, fw.y);
  gBig = texture2D(tDet, p / 71.0); gMid = texture2D(tDet, GROT * p / 13.0);
  vec2 uv = p / 2.4;
#if TQ > 0
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float l = (gBig.a + gMid.a * .35) * 9.0, i = floor(l), f = l - i;
  vec2 oa = fract(sin(vec2(3.1, 7.3) * i) * 17.0), ob = fract(sin(vec2(3.1, 7.3) * (i + 1.0)) * 17.0);
  vec4 a0 = textureGrad(tDet, uv + oa, dx, dy), a1 = textureGrad(tDet, uv + ob, dx, dy);
  float w = smoothstep(.25, .75, f - .08 * dot(a0 - a1, vec4(1.0)));
  gDet = mix(a0, a1, w); gNrm = mix(textureGrad(tNrm, uv + oa, dx, dy), textureGrad(tNrm, uv + ob, dx, dy), w) * 2.0 - 1.0;
#else
  gDet = texture2D(tDet, uv); gNrm = texture2D(tNrm, uv) * 2.0 - 1.0;
#endif
}
// yükseklik harmanı: w örtü ağırlığı, hA/hB alt ve üst yüzey yüksekliği
float hBlend(float w, float hA, float hB){ float a = hA + 1.0 - w, b = hB + w, m = max(a, b) - .28; a = max(a - m, 0.0); b = max(b - m, 0.0); return b / (a + b) * smoothstep(0.0, .06, w); }
// hücre saçılımı: x örtme, y kimlik, z kubbe yüksekliği
vec3 scatter(vec2 p, float cell, float dens, float rMin, float rMax){
  vec2 q = p / cell, id = floor(q), f = q - id; vec2 r = hash22(id + 3.7); float k = hash12(id * 1.7 + 11.0);
  float R = mix(rMin, rMax, fract(k * 17.3)); vec2 c = mix(vec2(R / cell), vec2(1.0 - R / cell), r);
  vec2 dv = (f - c) * cell; dv *= mat2(cos(k * 40.0), sin(k * 40.0), -sin(k * 40.0), cos(k * 40.0)); dv.y *= 1.0 + .7 * fract(k * 7.7);
  float d = length(dv), e = max(gPx, .003);
  return vec3(smoothstep(R + e * .5, R - e * .5, d) * step(k, dens) * min(1.0, R / gPx), fract(k * 91.7), max(0.0, 1.0 - d * d / (R * R)));
}
vec3 grassCol(vec2 p, float worn){
  float t = smoothstep(.3, .7, gBig.a * .5 + gMid.a * .5);
  vec3 c = mix(uG1, uG2, t);
  c = mix(c, uG3, smoothstep(.5, .68, gBig.a * .35 + (1.0 - gMid.a) * .65) * .7);
  c = mix(c, uG2 * 1.06, worn * .55);
  float tf = texture2D(tDet, GROT * p / 7.3 + .21).g, gb = mix(gDet.g, tf, .3 + .25 * smoothstep(5.0, 25.0, gDist));   // yaprak + tutam ölçeği
  c *= mix(vec3(.36, .43, .34), vec3(1.6, 1.53, 1.42), smoothstep(.08, .92, gb)); c *= .88 + .24 * gDet.a;
  if (uSf.x > .01 && gDist < 60.0) {                                      // papatya + sarı çiçek lekeleri
    float m = smoothstep(.5, .64, gMid.a * .7 + gBig.a * .3) * uSf.x * (1.0 - worn * .8);
    if (m > .01) {
      vec2 q = p / .17, id = floor(q), f = q - id; vec2 r = hash22(id); float k = hash12(id + 5.0);
      vec2 dv = (f - .28 - .44 * r) * .17; float d = length(dv), an = atan(dv.y, dv.x);
      float R = .021 + .009 * fract(k * 9.0), pet = R * (.8 + .2 * cos(an * 8.0)), e = max(gPx, .003), on = step(k, m * .55) * min(1.0, R / gPx);
      bool yel = fract(k * 31.0) > .78;
      c = mix(c, yel ? ${glc(0xf2c531)} : ${glc(0xfaf6ea)}, smoothstep(pet + e * .5, pet - e * .5, d) * on);
      if (!yel) c = mix(c, ${glc(0xe8b42c)}, smoothstep(R * .4 + e * .5, R * .4 - e * .5, d) * on);
    }
  }
  return c;
}
vec3 soilCol(vec2 p, float dusty, float crack){
  vec3 c = mix(${glc(0x86603f)}, ${glc(0xb08c62)}, clamp(smoothstep(.25, .75, gMid.a * .55 + gDet.a * .45) * .55 + dusty * .55, 0.0, 1.0));
  c *= .68 + .6 * gDet.r;
  return c * (1.0 - .62 * (1.0 - gDet.b) * crack);
}
vec3 skyRefl(vec3 r){ return mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), .55)); }
// yağmur halkaları: hücre başına genişleyen tek damla halkası, eğim döner
vec2 rainRings(vec2 p){
  vec2 g = vec2(0.0);
  for (int L = 0; L < 2; L++) {
    vec2 q = p * (L == 0 ? 3.1 : 4.7) + float(L) * 7.3, id = floor(q); float k = hash12(id + 2.0), t = uTime * (1.1 + .5 * k) + k * 9.0, n = floor(t); t -= n;
    vec2 c = .3 + .4 * hash22(id + n * 1.31), d = q - id - c; float l = length(d), r = t * .42;
    g += d / max(l, .001) * sin((l - r) * 48.0) * exp(-abs(l - r) * 22.0) * (1.0 - t) * step(l, .5);
  }
  return g;
}
float glint(vec3 V){                                                      // kar ve ıslak kum pırıltısı
  vec2 q = floor(vWPos.xz * 46.0); float k = hash12(q), v = fract(k * 61.0 + dot(V, vec3(7.0, 5.0, 9.0)) + uTime * .03);
  return step(.965, k) * smoothstep(.9, 1.0, v) * (1.0 - smoothstep(9.0, 26.0, gDist));
}
`;

const VERT_NORMAL = /* glsl */`
#include <normal_fragment_maps>
  { vec3 wn = normalize(vWNrm); wn = normalize(vec3(wn.x - sG.x * wn.y, wn.y, wn.z - sG.y * wn.y)); wn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), sPud)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); sN = wn; }`;
const EMISSIVE = /* glsl */`
#include <emissivemap_fragment>
  { vec3 V = normalize(vWPos - cameraPosition), rn = sN; rn.xz *= mix(.45, 1.0, sPud); rn = normalize(rn);
    vec3 R = reflect(V, rn); float fr = pow(1.0 - clamp(dot(-V, rn), 0.0, 1.0), 5.0);
    totalEmissiveRadiance += skyRefl(R) * sPud * (.2 + .8 * fr) + skyRefl(R) * sSheen * (.045 + .6 * fr);
    totalEmissiveRadiance += (uKeyColor + uAmbSky * .3) * glint(V) * fmSnow * 1.1 * step(.3, uSnow); }`;

function extendTerrain(U) {
  return (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', 'attribute vec2 aSurf; varying vec2 vSurf;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurf = aSurf;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `varying vec2 vSurf; uniform sampler2D tMask;\n${SURF_PARS}\nvoid main() {`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  vec2 P = vWPos.xz; tapSurf(P); vec4 M = texture2D(tMask, P / ${(MASK_HALF * 2).toFixed(1)} + .5);
  float coast = vSurf.x, sPud = 0.0, sSheen = 0.0, mott = gMid.a - .5; vec3 sN = vWNrm;
  // --- ağırlıklar (kum sınırı gürültüyle dağıtılır; Terra'daki "perturb altitude" adımı)
  float sandW = 1.0 - smoothstep(8.5, 14.5, coast + mott * 10.0 + (gBig.a - .5) * 5.0);
  float rockW = smoothstep(.3, .62, vSurf.y + mott * .7 * step(.02, vSurf.y));
  float soilW = max(M.r, M.g);
  // --- çim
  vec3 col = grassCol(P, M.b); vec2 sG = gNrm.ba * .3 + (gDet.g - .5) * vec2(.12, .08); float rgh = .95, hA = gDet.g * .8;
  float hill = smoothstep(4.5, 9.0, vWPos.y);                              // uzak yamaçta maki lekeleri
  col = mix(col, uG1 * vec3(.42, .5, .42), hill * smoothstep(.52, .6, gMid.a * .7 + gBig.a * .2 + gDet.a * .12) * .7);
  float thin = uSf.z * smoothstep(.42, .74, gMid.a * .55 + (1.0 - gBig.a) * .25 + gDet.a * .2) * .62;     // kurakta seyrelen çim
  // --- toprak
  soilW = max(soilW, thin); 
  if (soilW > .003) {
    float dusty = M.r * .75 + M.g * .25 + thin * 1.1, crk = clamp(uSf.y * (.35 + M.g + thin), 0.0, 1.0);
    vec3 sc = soilCol(P, dusty, crk); float hB = gDet.r * .8 + .1; vec2 g2 = gNrm.rg * mix(.55, .32, M.r);
#if TQ > 0
    vec3 pb = scatter(P, .19, .34, .012, .042); sc = mix(sc, mix(${glc(0x8f8672)}, ${glc(0xcdbf9f)}, pb.y) * (.6 + .5 * pb.z), pb.x); g2 *= 1.0 - pb.x * .7;
#endif
    float k = hBlend(soilW, hA, hB); col = mix(col, sc, k); sG = mix(sG, g2, k); hA = mix(hA, hB, k);
  }
  // --- kum
  if (sandW > .003) {
    float fine = texture2D(tDet, P / .62).a, under = smoothstep(.4, -.6, coast);
    vec3 sc = mix(${glc(0xd9c08c)}, ${glc(0xecdcb2)}, smoothstep(.3, .7, gMid.a * .6 + gDet.a * .4));
    sc *= .8 + .4 * fine; sc *= .88 + .26 * gDet.r; vec2 g2 = gNrm.ba * .2 + gNrm.rg * .26;
    vec2 rd = normalize(mix(vec2(.4, 1.0), vec2(-.15, 1.0), under)); float fq = mix(17.0, 9.0, under), ph = dot(P, rd) * fq + gMid.a * 15.0 + gDet.a * 2.4;
    float rf = (1.0 - smoothstep(.8, 2.2, fwidth(ph))) * max(smoothstep(3.2, 5.5, coast) * smoothstep(.36, .56, gMid.a), under * .8);
    float s = sin(ph + .55 * sin(ph)); sc *= 1.0 + s * .11 * rf; g2 += rd * cos(ph) * .36 * rf;
    // dalga çizgisi: kuru yosun şeridi ve kabuklar
    float wl = 1.0 - smoothstep(.0, .55, abs(coast - 3.7 + mott * 3.0 + (gDet.a - .5) * 1.6));
    sc = mix(sc, ${glc(0x5a4a2c)}, wl * smoothstep(.42, .62, gDet.g) * .85);
#if TQ > 0
    if (coast > .3 && coast < 11.0) { vec3 sh = scatter(P, .33, .1 + .3 * wl, .01, .026); sc = mix(sc, mix(${glc(0xf5ead6)}, ${glc(0xd9a690)}, step(.7, sh.y)) * (.75 + .3 * sh.z), sh.x); }
#endif
    float pos = smoothstep(-7.0, -13.0, coast + mott * 9.0) * smoothstep(.5, .57, gBig.a * .65 + gMid.a * .3 + gDet.a * .05); // deniz çayırı
    sc = mix(sc, ${glc(0x35513a)} * (.7 + .6 * gDet.g), pos);
    float k = hBlend(sandW, hA, .2 + .5 * gDet.a); col = mix(col, sc, k); sG = mix(sG, g2, k); hA = mix(hA, .4, k);
  }
  // --- kaya
  if (rockW > .003) {
    float st = vWPos.y * 3.4 + gMid.a * 5.0 + gDet.a * 1.6, band = smoothstep(.2, .8, abs(fract(st * .5) * 2.0 - 1.0));
    vec3 sc = mix(${glc(0x6f6a60)}, ${glc(0xa9a08c)}, band * .6 + gDet.a * .5); sc *= (.7 + .45 * gDet.r) * (1.0 - .5 * (1.0 - gDet.b));
    sc = mix(sc, ${glc(0xb58a4a)}, smoothstep(.62, .8, gDet.a * .5 + gMid.a * .6) * .4);           // liken
    float k = hBlend(rockW, hA, gDet.r * .5 + gDet.b * .45); col = mix(col, sc, k); sG = mix(sG, gNrm.rg * .8 + gNrm.ba * .5, k); rgh = mix(rgh, .85, k);
  }
  col *= 1.0 - .42 * M.a;
  float wetB = mix(1.0 - smoothstep(1.7, 3.0, coast + mott * 1.8 + (gDet.a - .5) * .5), 1.0 - smoothstep(.1, .7, vWPos.y), rockW);   // ıslak kıyı bandı
  vec3 baseC = col; diffuseColor.rgb = col;`)
      .replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
  { float tr = clamp(M.r * .8 + M.g * .5, 0.0, 1.0) * smoothstep(.35, .7, gDet.r * .5 + (1.0 - gMid.a) * .55); diffuseColor.rgb = mix(diffuseColor.rgb, baseC * mix(1.0, .7, uSnow), tr * .7 * fmSnow); fmSnow *= 1.0 - tr * .7;
    diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(.72, .79, .9), vec3(.97), smoothstep(.25, .7, gMid.a * .6 + gDet.a * .4)), fmSnow); }
  fmSnow *= 1.0 - wetB; float wd = 1.0 - wetB * mix(.5, .38, smoothstep(0.0, -1.0, coast));
  diffuseColor.rgb = mix(diffuseColor.rgb, baseC * wd * vec3(.98, .97, .95), wetB);
  roughnessFactor = mix(mix(roughnessFactor, rgh, .6 * (1.0 - uWet)), .24, wetB);
  sSheen = max(wetB * smoothstep(.1, .7, coast), uWet * .5 * max(M.r, M.g) * (1.0 - fmSnow));
  sG = mix(sG, gNrm.ba * .16 + (texture2D(tNrm, P / 13.0).ba * 2.0 - 1.0) * .34, fmSnow) * (1.0 - wetB * .72);
  if (uWet > .4) {                                                        // patika ve avluda gölcükler
    float pl = max(M.r, M.g * .9) * smoothstep(.994, .999, vWNrm.y), nz = texture2D(tDet, GROT * P / 7.0 + .37).a * .75 + (1.0 - gDet.r) * .12 + (gDet.a - .5) * .1 + .06;
    float lv = smoothstep(.4, .95, uWet); sPud = smoothstep(.62 - lv * .07, .65 - lv * .07, nz) * smoothstep(.5, .8, pl) * lv * (1.0 - fmSnow);
    float rim = smoothstep(.52 - lv * .07, .64 - lv * .07, nz) * smoothstep(.3, .7, pl) * lv * (1.0 - fmSnow); diffuseColor.rgb *= 1.0 - .4 * rim; roughnessFactor = mix(roughnessFactor, .05, sPud);
    if (sPud > .01) sG = mix(sG, vec2(0.0), sPud);
  }`)
      .replace('#include <normal_fragment_maps>', VERT_NORMAL.replace('sN = wn; }', 'sN = wn;\n    if (sPud > .01 && uRain > .02 && gDist < 30.0) { vec2 rr = rainRings(P) * uRain * .35 * sPud; sN = normalize(sN + vec3(rr.x, 0.0, rr.y)); normal = normalize((viewMatrix * vec4(sN, 0.0)).xyz); } }'))
      .replace('#include <emissivemap_fragment>', EMISSIVE);
  };
}

// Tarla: karo verisi iki dokuda. tA: işlenmişlik, nem, besin, sertlik. tB: yabani ot, örtü.
const FIELD_PARS = /* glsl */`
uniform sampler2D tA; uniform sampler2D tB;
const vec2 F0 = vec2(${FIELD_RECT.minX.toFixed(3)}, ${FIELD_RECT.minZ.toFixed(3)}), F1 = vec2(${FIELD_RECT.maxX.toFixed(3)}, ${FIELD_RECT.maxZ.toFixed(3)});
vec2 tileUV(vec2 p, float n, float w){ vec2 t = (p - F0) / ${FIELD.tile.toFixed(2)} - .5, i = floor(t), f = t - i; f = smoothstep(.5 - w, .5 + w, f + n); return (i + f + .5) / vec2(${FIELD.cols}.0, ${FIELD.rows}.0); }
float outD(vec2 p){ vec2 e = max(F0 - p, p - F1); return max(e.x, e.y); }
float rowPh(vec2 p){ return (p.y - F0.y) * ${(Math.PI * 2 / 0.5).toFixed(4)} + .32 * sin(p.x * 1.9 + floor((p.y - F0.y) * 2.0) * 2.4) ; }
float rimH(float o){ return .135 * smoothstep(-.04, .2, o) * (1.0 - smoothstep(.3, .6, o)) - .05 * smoothstep(.5, .62, o); }
`;
function extendField(U) {
  return (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${FIELD_PARS}\nuniform sampler2D tDet;`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
  { vec2 p = position.xz; float o = outD(p); vec4 a = texture2D(tA, tileUV(p, 0.0, .14)); float ins = smoothstep(.02, -.12, o);
    float n = textureLod(tDet, p / 2.4, 2.0).a - .5, c = .5 - .5 * cos(rowPh(p));
    transformed.y += rimH(o) + ins * mix(.015 + n * .05, -.05 + .115 * c + n * .045, a.r) + step(0.0, o) * n * .04 * smoothstep(.6, .3, o); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${SURF_PARS}\n${FIELD_PARS}\nuniform vec4 uHi; uniform vec3 uHiCol;\nvoid main() {`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  vec2 P = vWPos.xz; tapSurf(P); float o = outD(P), nz = (gDet.a - .5) * .5 + (gDet.r - .5) * .16;
  vec2 tuv = tileUV(P, nz, .13); vec4 A = texture2D(tA, tuv), B = texture2D(tB, tuv); float ins = smoothstep(.03, -.08, o + nz * .12);
  float T = A.r * ins, wet = A.g * ins, org = A.b * ins, hrd = A.a * ins, weed = B.r * ins, cov = B.g * ins;
  float sPud = 0.0, sSheen = 0.0, ph = rowPh(P), c = .5 - .5 * cos(ph); vec3 sN = vWNrm;
  // sert/yabani zemin
  float hS = gDet.r * .8 + .1, dryH = hrd * (1.0 - wet * .8);
  vec3 sw = soilCol(P, .1 + .75 * dryH, clamp(.25 + dryH * .75 + uSf.y * .4, 0.0, 1.0) * (1.0 - wet)); vec2 gw = gNrm.rg * .5;
  float gk = clamp(.2 + .3 * hrd + .42 * weed + (gMid.a - .5) * 1.2 + (gDet.a - .5) * .5 - uSf.z * .25, 0.0, .95), kg = hBlend(gk, hS, gDet.g * .9);
  vec3 gc = grassCol(P, .35 - .3 * weed); gc = mix(gc, uG1 * vec3(.62, .74, .58) * (.45 + 1.1 * gDet.g), weed * smoothstep(.42, .6, gDet.a * .5 + gMid.a * .5));
  sw = mix(sw, gc, kg); gw = mix(gw, gNrm.ba * .3, kg);
  // sürülmüş toprak: evlek sırtı açık ve kesekli, dip koyu
  vec4 cl = texture2D(tDet, GROT * P / 1.15); 
  vec3 st = mix(${glc(0x5f3f28)}, ${glc(0x9c7048)}, clamp(c * .6 + gDet.a * .35 + gMid.a * .2, 0.0, 1.0)); st *= .5 + .55 * gDet.r + .4 * cl.r; st *= .55 + .45 * smoothstep(-.1, .75, c);
  vec2 gt = gNrm.rg * .75 + vec2(0.0, sin(ph)) * .62;
  st = mix(st, ${glc(0xbb9d76)} * (.7 + .45 * gDet.r), dryH * .55 * (.4 + .6 * c)); st *= 1.0 - .55 * (1.0 - gDet.b) * smoothstep(.35, .9, dryH);
  st = mix(st, ${glc(0x3a281b)} * (.55 + .9 * gDet.r), org * .62);
  if (org > .05) {                                                        // gübre taneleri ve saman kırıkları
    vec3 m1 = scatter(P, .1, org * .6, .009, .024), m2 = scatter(P * mat2(.6, .8, -.8, .6) + 4.0, .15, org * .5, .006, .013);
    st = mix(st, ${glc(0x54391f)} * (.75 + .5 * m1.z), m1.x * .75); st = mix(st, ${glc(0xa07f48)}, m2.x * .7); }
  vec3 col = mix(sw, st, T); vec2 sG = mix(gw, gt, T);
  if (weed > .05 && T > .05) { float wk = hBlend(weed * .6 * smoothstep(.35, .65, gDet.a * .6 + gMid.a * .45), gDet.r, gDet.g); col = mix(col, gc, wk * T); }
  // bordür: içi toprak, dışı çime karışır
  float rim = 1.0 - ins; if (rim > .001) {
    vec3 rc = soilCol(P, .3, uSf.y * .5) * .86; float k = hBlend(smoothstep(.2, .56, o + nz * .3), hS, gDet.g * .9); rc = mix(rc, grassCol(P, 1.0), k);
    float d = (rimH(o + .02) - rimH(o - .02)) / .04 * smoothstep(.5, .36, o); vec2 e = max(F0 - P, P - F1), dr = e.x > e.y ? vec2(sign(P.x), 0.0) : vec2(0.0, sign(P.y - ${(FIELD_RECT.minZ + FIELD_RECT.maxZ) / 2}.0));
    col = mix(col, rc, rim); sG = mix(sG, mix(gNrm.rg * .5, gNrm.ba * .3 + (gDet.g - .5) * vec2(.12, .08), k) + dr * d, rim); col *= 1.0 - .3 * smoothstep(.16, .0, abs(o + .02)); }
  float wm = wet * wet * (3.0 - 2.0 * wet) * (.82 + .18 * (1.0 - c)); col *= mix(vec3(1.0), vec3(.4, .37, .36), wm * (1.0 - .45 * kg * (1.0 - T)));
  col *= 1.0 - .4 * cov;
  vec3 baseC = col; diffuseColor.rgb = col;`)
      .replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
  diffuseColor.rgb = mix(diffuseColor.rgb, baseC, fmSnow * cov); fmSnow *= 1.0 - cov;
  { float tr = T * smoothstep(.62, .1, c + gDet.r * .35 - .1) * .55; diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vec3(.84, .89, .96) + .1 * gMid.a, fmSnow), baseC, tr * fmSnow); fmSnow *= 1.0 - tr; }
  roughnessFactor = mix(roughnessFactor, .42, wm * (1.0 - fmSnow)); sSheen = max(wm * .55, uWet * .4) * (1.0 - fmSnow) * (.4 + .6 * gDet.r); sG *= mix(vec2(1.0), vec2(.35, .6), fmSnow);
  if (uWet > .6) { float lv = smoothstep(.6, 1.0, uWet) * (1.0 - fmSnow) * ins; sPud = lv * T * smoothstep(.62, .74, (1.0 - c) * .55 + gMid.a * .42 - gDet.r * .1); roughnessFactor = mix(roughnessFactor, .06, sPud); diffuseColor.rgb *= 1.0 - .4 * sPud; }`)
      .replace('#include <normal_fragment_maps>', VERT_NORMAL)
      .replace('#include <emissivemap_fragment>', EMISSIVE)
      .replace('#include <opaque_fragment>', /* glsl */`
  if (uHi.w > .002) {                                                     // seçili karo: toprağa çizilmiş ışıklı çerçeve
    vec2 q = abs(P - uHi.xy); float bd = max(q.x, q.y) - ${(FIELD.tile / 2 - 0.075).toFixed(3)}, br = .5 + .5 * sin(uTime * 2.6);
    float cr = smoothstep(.22, .5, min(q.x, q.y)), wd = .022 + gPx * .6;
    float ln = smoothstep(wd + .018, wd - .006, abs(bd)) * (.5 + .5 * cr), gl = exp(-abs(bd) * (bd > 0.0 ? 26.0 : 9.0)) * .3 + step(bd, 0.0) * .05;
    float a = clamp(ln * .95 + gl, 0.0, 1.0) * uHi.w * (.72 + .28 * br);
    float lum = max(.32, .95 * dot(uKeyColor * max(uKeyDir.y, .25) * .33 + uAmbSky * .35, vec3(.3, .55, .15)));
    outgoingLight = mix(outgoingLight, uHiCol * lum, a);
  }
#include <opaque_fragment>`);
  };
}

// ---- Don örtüsü ve yabani ot geometrisi -----------------------------------
function makeCoverGeometry(n) {
  const R = 0.705, pos = [], nor = [], col = [], sw = [], idx = [], rng = makeRng(91), cloth = new THREE.Color(0xf6f3ea);
  const f = (s) => Math.sign(s) * R * (1 - Math.pow(1 - Math.abs(s), 1.7));
  const Y = (x, z) => { const uu = Math.min(1, Math.abs(x) / R), vv = Math.min(1, Math.abs(z) / R), hoop = Math.exp(-(((Math.abs(x) - 0.36) / 0.05) ** 2)); return 0.012 + 0.45 * Math.pow(1 - uu ** 7, 0.5) * Math.pow(1 - vv ** 2.3, 0.62) * (0.95 + 0.05 * hoop) + 0.01 * Math.sin(x * 19 + z * 4) * vv * 4 * (1 - vv); };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = f(i / n * 2 - 1), z = f(j / n * 2 - 1), y = Y(x, z), e = 0.01;
    const N = new THREE.Vector3(Y(x - e, z) - Y(x + e, z), 2 * e, Y(x, z - e) - Y(x, z + e)).normalize(); if (N.y < 0.12) { N.y = 0.12; N.normalize(); }
    pos.push(x, y, z); nor.push(N.x, N.y, N.z); const k = 0.86 + 0.14 * smoothstep(0, 0.3, y); col.push(cloth.r * k, cloth.g * k, cloth.b * k, lerp(0.92, 0.6, smoothstep(0.02, 0.34, y)) + 0.22 * Math.exp(-(((Math.abs(x) - 0.36) / 0.045) ** 2))); sw.push(smoothstep(0.05, 0.42, y));
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const c = new THREE.Color(PAL.stone);
  for (const [x, z] of [[-0.66, -0.64], [0.65, -0.66], [-0.65, 0.66], [0.66, 0.63], [0.02, -0.69], [-0.04, 0.69]]) {        // kenarı tutan taşlar
    const g = new THREE.IcosahedronGeometry(0.055 + rng() * 0.02, 1), p = g.attributes.position, b = pos.length / 3, t = 0.75 + rng() * 0.35;
    for (let i = 0; i < p.count; i++) { pos.push(x + p.getX(i) * 1.25, 0.035 + p.getY(i) * 0.7, z + p.getZ(i)); nor.push(p.getX(i) / 0.065, p.getY(i) / 0.065, p.getZ(i) / 0.065); col.push(c.r * t, c.g * t, c.b * t, 1); sw.push(0); idx.push(b + i); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1)); g.setIndex(idx); return g;
}
function makeWeedGeometry(blades) {
  const pos = [], nor = [], col = [], sw = [], rng = makeRng(23);
  const push = (p, n, c, s) => { pos.push(...p); nor.push(...n); col.push(...c); sw.push(s); };
  for (let b = 0; b < blades; b++) {
    const a = b / blades * 6.283 + rng() * 0.7, h = 0.09 + rng() * 0.15, out = 0.05 + rng() * 0.16, w = b % 3 === 0 ? 0.022 : 0.009, cx = Math.cos(a), cz = Math.sin(a), px = -cz * w, pz = cx * w, t = 0.75 + rng() * 0.4;
    const P = (k) => [cx * (0.015 + out * k * k), h * k * (1.25 - 0.25 * k), cz * (0.015 + out * k * k)], n = [cx * 0.35, 0.93, cz * 0.35];
    const A = P(0), B = P(0.55), C = P(1), v = (q, s) => [q[0] + px * s, q[1], q[2] + pz * s], c0 = [0.38 * t, 0.38 * t, 0.38 * t], c1 = [0.68 * t, 0.68 * t, 0.68 * t], c2 = [0.88 * t, 0.88 * t, 0.85 * t];
    push(v(A, -0.6), n, c0, 0); push(v(A, 0.6), n, c0, 0); push(v(B, 1), n, c1, 0.3); push(v(A, -0.6), n, c0, 0); push(v(B, 1), n, c1, 0.3); push(v(B, -1), n, c1, 0.3); push(v(B, -1), n, c1, 0.3); push(v(B, 1), n, c1, 0.3); push(C, n, c2, 0.7);
  }
  const y = [2.2, 1.5, 0.12], hx = 0.03, hy = 0.3, hz = -0.02;             // tek sarı çiçek (renk > 1: mevsim boyası almaz)
  for (let i = 0; i < 5; i++) { const a = i * 1.2566, b = a + 0.9; push([hx, hy, hz], [0, 1, 0], y, 0.8); push([hx + Math.cos(b) * 0.026, hy + 0.008, hz + Math.sin(b) * 0.026], [0, 1, 0], y, 0.8); push([hx + Math.cos(a) * 0.026, hy + 0.008, hz + Math.sin(a) * 0.026], [0, 1, 0], y, 0.8); }
  push([0, 0, 0], [0, 1, 0], [0.4, 0.4, 0.4], 0); push([hx + 0.004, hy, hz], [0, 1, 0], [0.7, 0.7, 0.7], 0.8); push([hx - 0.004, hy, hz], [0, 1, 0], [0.7, 0.7, 0.7], 0.8);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1)); return g;
}

// ---- Mevsim renkleri (CPU'da harmanlanır, shader'a üç renk gider) ----------
const SEASON = [
  { a: 0x5d8238, b: 0x7f9c4a, c: 0xa0a660, daisy: 1.0, thin: 0.0 },
  { a: 0x8c9448, b: 0xb3a658, c: 0xc9b26a, daisy: 0.12, thin: 0.25 },
  { a: 0x827c42, b: 0xa07d44, c: 0x95603a, daisy: 0.0, thin: 0.15 },
  { a: 0x767a54, b: 0x979070, c: 0x8b7a5a, daisy: 0.0, thin: 0.35 },
].map((s) => ({ ...s, a: new THREE.Color(s.a), b: new THREE.Color(s.b), c: new THREE.Color(s.c) }));
const DRY = { a: new THREE.Color(0xb39a55), b: new THREE.Color(0xd6bf78), c: new THREE.Color(0xa9854f) };

export function createTerrain(ctx) {
  let quality = LEVEL[ctx.quality] === undefined ? 'high' : ctx.quality;
  const group = new THREE.Group(); group.name = 'terrain';
  const aniso = Math.min(quality === 'low' ? 2 : 6, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
  const [tDet, tNrm] = makeDetailTextures(quality === 'high' ? 512 : 256, aniso), tMask = makeMask(512);
  const mkData = () => { const t = new THREE.DataTexture(new Uint8Array(TILE_COUNT * 4), FIELD.cols, FIELD.rows, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const tA = mkData(), tB = mkData();
  const S = { tDet: { value: tDet }, tNrm: { value: tNrm }, uG1: { value: new THREE.Color() }, uG2: { value: new THREE.Color() }, uG3: { value: new THREE.Color() }, uSf: { value: new THREE.Vector3() } };
  const UT = { ...S, tMask: { value: tMask } }, UF = { ...S, tA: { value: tA }, tB: { value: tB }, uHi: { value: new THREE.Vector4(0, 0, 0, 0) }, uHiCol: { value: new THREE.Color() } };

  const matT = farmMaterial({ roughness: 0.95 }, { key: 'terrain', extend: extendTerrain(UT) }); matT.defines = { ...matT.defines, TQ: LEVEL[quality] };
  const land = new THREE.Mesh(makeTerrainGeometry(quality), matT); land.receiveShadow = true; land.matrixAutoUpdate = false; land.name = 'land';
  const matF = farmMaterial({ roughness: 0.95 }, { key: 'field', extend: extendField(UF) }); matF.defines = { ...matF.defines, TQ: LEVEL[quality] };
  const field = new THREE.Mesh(makeFieldGeometry(quality), matF); field.receiveShadow = true; field.matrixAutoUpdate = false; field.name = 'field';

  // yabani ot tutamları
  const PER = 7, weedMat = farmMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }, { wind: 0.5, snow: 0.5, key: 'weed', extend: (sh) => {
    sh.uniforms.uG1 = S.uG1; sh.uniforms.uG2 = S.uG2;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec3 uG1; uniform vec3 uG2;\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  if (vColor.r < 1.2) diffuseColor.rgb *= mix(uG1, uG2, .5) * 1.75; else diffuseColor.rgb *= .42;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  if (!gl_FrontFacing) normal = -normal;');
  } });
  const weeds = new THREE.InstancedMesh(makeWeedGeometry(quality === 'low' ? 8 : 15), weedMat, TILE_COUNT * PER);
  weeds.instanceMatrix.setUsage(THREE.DynamicDrawUsage); weeds.receiveShadow = true; weeds.castShadow = false; weeds.name = 'weeds';
  // don örtüsü
  const coverMat = farmMaterial({ vertexColors: true, transparent: true, roughness: 0.8 }, { wind: 0.22, snow: 0.7, key: 'cover', extend: (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 o = instanceMatrix[3].xyz; float ws = min(length(uWind), 2.2); transformed.y += aSway * ws * (.018 * sin(uTime * 3.1 + o.x * 1.3 + position.x * 6.0) + .012 * sin(uTime * 5.3 + o.z + position.z * 9.0)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uKeyColor * .07 * step(diffuseColor.a, .99);');
  } });
  const covers = new THREE.InstancedMesh(makeCoverGeometry(quality === 'low' ? 8 : 12), coverMat, TILE_COUNT);
  covers.instanceMatrix.setUsage(THREE.DynamicDrawUsage); covers.receiveShadow = true; covers.renderOrder = 2; covers.name = 'covers';
  const bs = new THREE.Sphere(new THREE.Vector3(0, FARM_Y, 8), 12);
  for (const m of [weeds, covers]) { m.count = 0; m.visible = false; m.frustumCulled = true; m.boundingSphere = bs.clone(); m.matrixAutoUpdate = false; }
  group.add(land, field, weeds, covers);

  // ot yuvaları: karo başına sabit konum/dönüş/boy
  const slot = new Float32Array(TILE_COUNT * PER * 4); { const r = makeRng(77); for (let i = 0; i < TILE_COUNT; i++) { const c = tileCenter(i); for (let k = 0; k < PER; k++) { const q = (i * PER + k) * 4, a = (k / PER + r() * 0.12) * 6.283 * 2, d = 0.22 + 0.42 * r(); slot[q] = c.x + Math.cos(a) * d; slot[q + 1] = c.z + Math.sin(a) * d; slot[q + 2] = r() * 6.283; slot[q + 3] = 0.75 + r() * 0.75; } } }

  // karo durumu: hedef ve o anki değer (işlenmiş, nem, besin, sertlik, ot, örtü)
  const K = 6, tgt = new Float32Array(TILE_COUNT * K), cur = new Float32Array(TILE_COUNT * K); let active = true, first = true;
  for (let i = 0; i < TILE_COUNT; i++) { tgt[i * K + 1] = cur[i * K + 1] = 0.25; tgt[i * K + 2] = cur[i * K + 2] = 0.2; tgt[i * K + 3] = cur[i * K + 3] = 0.8; tgt[i * K + 4] = cur[i * K + 4] = 0.2; }
  const mtx = new THREE.Matrix4();
  const setInst = (mesh, n, x, y, z, rot, s, sy) => { const c = Math.cos(rot) * s, q = Math.sin(rot) * s; mtx.set(c, 0, q, x, 0, sy, 0, y, -q, 0, c, z, 0, 0, 0, 1); mesh.setMatrixAt(n, mtx); };
  function upload(inst) {
    const a = tA.image.data, b = tB.image.data; let nw = 0, nc = 0;
    for (let i = 0; i < TILE_COUNT; i++) {
      const q = i * K; for (let k = 0; k < 4; k++) a[i * 4 + k] = cur[q + k] * 255; b[i * 4] = cur[q + 4] * 255; b[i * 4 + 1] = cur[q + 5] * 255;
      if (!inst) continue;
      const w = cur[q + 4], cv = cur[q + 5];
      if (w > 0.25) { const f = (w - 0.25) / 0.75 * (PER - 1) + 1; for (let k = 0; k < PER && k < f; k++) { const s = (i * PER + k) * 4, g = Math.min(1, f - k) * slot[s + 3] * (0.8 + 0.4 * w); setInst(weeds, nw++, slot[s], FARM_Y + 0.005, slot[s + 1], slot[s + 2], g, g); } }
      if (cv > 0.02) { const c = tileCenterCached(i); setInst(covers, nc++, c.x, FARM_Y - 0.01, c.z, (i * 7 % 2) * Math.PI, 0.9 + 0.1 * cv, Math.max(0.05, cv) * (0.97 + (i * 13 % 7) * 0.01)); }
    }
    tA.needsUpdate = tB.needsUpdate = true; if (!inst) return;
    weeds.count = nw; weeds.visible = nw > 0; covers.count = nc; covers.visible = nc > 0; weeds.instanceMatrix.needsUpdate = covers.instanceMatrix.needsUpdate = true;
  }
  const centers = Array.from({ length: TILE_COUNT }, (_, i) => tileCenter(i)), tileCenterCached = (i) => centers[i];

  function syncTiles(tiles) {
    if (!tiles) return;
    for (let i = 0; i < TILE_COUNT; i++) {
      const t = tiles[i]; if (!t) continue; const q = i * K;
      tgt[q] = t.s === 'tilled' ? 1 : 0; tgt[q + 1] = clamp(t.m || 0, 0, 1); tgt[q + 2] = clamp(t.n || 0, 0, 1); tgt[q + 3] = clamp(t.h || 0, 0, 1); tgt[q + 4] = clamp(t.w || 0, 0, 1); tgt[q + 5] = t.cover ? 1 : 0;
      if (!active) for (let k = 0; k < K; k++) if (Math.abs(tgt[q + k] - cur[q + k]) > 0.004) { active = true; break; }
    }
    if (first) { cur.set(tgt); first = false; active = false; upload(true); }
  }

  // seçim çerçevesi
  const HI = { ok: new THREE.Color(0xffdf9e).multiplyScalar(1.9), no: new THREE.Color(0xd2502f).multiplyScalar(1.7) };
  let hiTile = null, hiState = null, hiA = 0;
  function highlight(i, state) {
    if (i == null || i < 0 || i >= TILE_COUNT || !state) { hiState = null; return; }
    if (i !== hiTile) { hiTile = i; UF.uHi.value.x = centers[i].x; UF.uHi.value.y = centers[i].z; hiA = Math.min(hiA, 0.35); if (!hiState) UF.uHiCol.value.copy(HI[state] || HI.ok); }
    hiState = state;
  }

  const seasonCol = (out, key, s0, s1, k, dry) => out.copy(SEASON[s0][key]).lerp(SEASON[s1][key], k).lerp(DRY[key], dry);
  function updateSeason() {
    const s = ((env.uSeason.value % 4) + 4) % 4, i = Math.floor(s), f = s - i, dry = clamp(env.uDry.value, 0, 1);
    let a = i, b = i, k = 0;                                               // sınırın iki yanında yumuşak geçiş
    if (f < 0.15) { a = (i + 3) % 4; k = 0.7 + 0.3 * f / 0.15; } else if (f > 0.85) { b = (i + 1) % 4; k = 0.7 * (f - 0.85) / 0.15; }
    const d = dry * 0.85; seasonCol(UF.uG1.value, 'a', a, b, k, d); seasonCol(UF.uG2.value, 'b', a, b, k, d); seasonCol(UF.uG3.value, 'c', a, b, k, d);
    UF.uSf.value.set(lerp(SEASON[a].daisy, SEASON[b].daisy, k) * (1 - dry), clamp(0.1 + dry * 1.1 - env.uWet.value, 0, 1), clamp(lerp(SEASON[a].thin, SEASON[b].thin, k) * 0.6 + dry * 0.9, 0, 1));
  }
  updateSeason(); upload(true);

  function update(dt) {
    updateSeason();
    if (active) {
      const step = dt / 0.4, ease = 1 - Math.exp(-dt * 9); let busy = false, inst = false;
      for (let q = 0; q < cur.length; q++) { const d = tgt[q] - cur[q]; if (d === 0) continue; if (q % K > 3) inst = true; const m = Math.max(Math.abs(d) * ease, step * 0.25); if (Math.abs(d) <= m) cur[q] = tgt[q]; else { cur[q] += Math.sign(d) * m; busy = true; } }
      active = busy; upload(inst);
    }
    const want = hiState ? 1 : 0; hiA += clamp(want - hiA, -dt * 6, dt * 6); UF.uHi.value.w = hiA;
    if (hiState) UF.uHiCol.value.lerp(HI[hiState] || HI.ok, 1 - Math.exp(-dt * 12));
  }
  function setQuality(q) {
    if (LEVEL[q] === undefined || q === quality) return; quality = q;
    land.geometry.dispose(); land.geometry = makeTerrainGeometry(q); field.geometry.dispose(); field.geometry = makeFieldGeometry(q);
    for (const m of [matT, matF]) { m.defines.TQ = LEVEL[q]; m.needsUpdate = true; }
  }
  return { group, syncTiles, highlight, update, setQuality };
}
