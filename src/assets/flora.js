// Bitki örtüsü ve kayalar: çim, kesilebilir ağaçlar, orman, maki, çiçek, kaya, kıyı döküntüsü.
import * as THREE from 'three';
import { env, pickEnv, farmMaterial, FOG_PARS, FOG_UNIFORMS, NOISE_GLSL } from '../shared/env.js';
import {
  heightAt, normalAt, coastDist, isFree, pathMask, makeRng, vnoise, fbm, smoothstep, lerp, clamp,
  GOAT_PEN, HEN_YARD, FIELD_RECT, ORCHARD, CHOP_TREES, PIER, BOAT, LIGHTHOUSE, HOUSE, BARN, COOP, MARKET,
} from '../shared/layout.js';

export const CREDITS = [
  { name: 'Terra: grass shader', author: 'Mike Linkovich (spacejack)', license: 'MIT (grass.vert/frag dosya başlığı)', url: 'https://github.com/spacejack/terra',
    use: { tr: 'Çim: kameraya bağlı kayan yama, yükseklik dokusundan okuma, sap kıvrımı ve rüzgâr', en: 'Grass: camera-following patch, height-map lookup, blade curve and wind' } },
  { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW',
    use: { tr: 'Çim ve kaya dokusunda rastgelelik', en: 'Randomness in grass and rock shading' } },
];

const TAU = Math.PI * 2;

// ===========================================================================
// 1) Yerleşim (saf hesap; modül yüklenince bir kez)
// ===========================================================================
const TREE_TYPES = ['stone', 'red', 'oakA', 'oakB'];
const CHOP_TYPE = [0, 2, 1, 3, 1, 0, 2, 1, 2, 0, 3, 0, 1, 2]; // CHOP_TREES[i] -> TREE_TYPES

function layoutFlora() {
  const rng = makeRng(90210), P = { stone: [], red: [], oakA: [], oakB: [], cypress: [], oliveA: [], oliveB: [], mastic: [], broom: [], oleander: [], tamarisk: [],
    daisy: [], poppy: [], lavender: [], boulder: [], slab: [], stack: [], shell: [], drift: [] };
  const taken = []; // {x,z,r} ağaç ve kayalar
  const clear = (x, z, r) => { for (const t of taken) { const dx = t.x - x, dz = t.z - z, q = t.r + r; if (dx * dx + dz * dz < q * q) return false; } return true; };
  const farFrom = (list, x, z, d) => { for (const o of list) if ((o.x - x) ** 2 + (o.z - z) ** 2 < d * d) return false; return true; };
  const ok = (x, z, pad) => isFree(x, z, pad, { pens: true }) && farFrom(ORCHARD, x, z, 3 + pad * 0.5) && farFrom(CHOP_TREES, x, z, 2.5 + pad) && Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) > 26;
  const core = (x, z) => x > -40 && x < 36 && z > -18 && z < 20;   // görüş açık kalacak alan
  const put = (k, x, z, s, o = {}) => { const e = { x, z, y: heightAt(x, z) + (o.dy || 0), s, sy: o.sy || s, rot: o.rot ?? rng() * TAU, tilt: o.tilt || 0, tiltDir: o.tiltDir || 0 }; P[k].push(e); return e; };
  for (const c of CHOP_TREES) taken.push({ x: c.x, z: c.z, r: 1.6 });

  // Elle seçilmiş yaşlı zeytinler ve serviler (düzlüğün kenarları)
  for (const [x, z, s, k] of [[-38.6, -13, 1.1, 0], [10.5, -16.8, 1.0, 1], [-38.8, 17.6, 1.05, 1], [35.2, 15.5, 1.0, 0], [-29, 23.5, 1.0, 0], [39.5, -4, 1.12, 1], [41, 9.5, 0.95, 0], [-45, 4, 1.1, 1], [-47, -9, 1.0, 0],
    [15, -23.5, 1.05, 0], [-31, -20.5, 0.95, 1], [24, -23, 1.1, 1], [-52, -17, 1.05, 0], [47, 19, 0.95, 1]]) {
    put(k ? 'oliveB' : 'oliveA', x, z, s); taken.push({ x, z, r: 2 });
  }
  for (const [x, z, s] of [[-21.4, -17.6, 1.05], [-23.6, -18.8, 0.86], [-25.6, -17.4, 0.95], [-2.4, -28, 1.0], [5, -28.4, 0.94], [-2.7, -34.5, 0.9], [4.8, -35, 1.04], [-2.4, -42, 1.02], [4.4, -42.5, 0.92], [-1.6, -50, 0.96], [5, -50.5, 1.06],
    [37.8, -16, 1.0], [39.6, -17.6, 0.84], [-43.6, -3, 0.92], [-44.8, 11.5, 1.02], [-46.4, 13.4, 0.84]]) {
    put('cypress', x, z, s); taken.push({ x, z, r: 1 });
  }
  // Orman: titreşimli ızgara + öbek gürültüsü
  const CELL = 6.2;
  for (let gz = -198; gz < 30; gz += CELL) for (let gx = -198; gx < 198; gx += CELL) {
    const x = gx + rng() * CELL, z = gz + rng() * CELL, r0 = rng(), r1 = rng(), r2 = rng();
    if (z > -21 && x < 46) continue;
    const cd = coastDist(x, z); if (cd < 21) continue;
    const near = z > -64 && Math.abs(x) < 66;
    const n = fbm(x * 0.028 + 5, z * 0.028 + 9, 3);
    let p = near ? smoothstep(0.38, 0.62, n) * 0.62 : smoothstep(0.2, 0.42, n) * 0.97;
    p *= smoothstep(20, 34, cd);
    if (Math.abs(x - 1.5) < 5 && z < -18) p *= 0.15;
    if (r0 > p || !ok(x, z, 1.4) || !clear(x, z, 1.7)) continue;
    const t = vnoise(x * 0.021 + 40, z * 0.021 + 3) + (r1 - 0.5) * 0.55;
    const k = r2 < 0.045 ? 'cypress' : t > 0.56 ? (r2 < 0.55 ? 'oakA' : 'oakB') : (r2 < 0.42 ? 'stone' : 'red');
    put(k, x, z, near ? lerp(0.8, 1.25, rng()) : lerp(1.0, 1.5, rng())); taken.push({ x, z, r: near ? 1.6 : 1.3 });
  }
  // Kayalar -----------------------------------------------------------------
  const rock = (k, x, z, s, o = {}) => { put(k, x, z, s, { sy: s * lerp(0.75, 1.15, rng()), dy: -0.12 * s, tilt: (rng() - 0.5) * 0.3, tiltDir: rng() * TAU, ...o }); taken.push({ x, z, r: s * 0.95 }); };
  const pick = () => { const r = rng(); return r < 0.45 ? 'boulder' : r < 0.8 ? 'slab' : 'stack'; };
  for (let i = 0; i < 1500; i++) {
    const x = lerp(-90, 120, rng()), z = lerp(-90, 56, rng()), cd = coastDist(x, z);
    if (cd < -7 || cd > 5.5) continue;
    if (Math.abs(x - PIER.x) < 13 && z > 24) continue;
    if (Math.hypot(x - BOAT.x, z - BOAT.z) < 7) continue;
    const g = vnoise(x * 0.085 + 2.2, z * 0.085 + 7.7), west = x < -50 ? 0.16 : 0;
    if (g + west < 0.59) continue;
    const s = lerp(0.35, 1.0, rng()) * (g + west > 0.75 ? 1.9 : 1.1) * (cd < 0 ? 1.15 : 0.85);
    if (!clear(x, z, s * 0.42)) continue;
    rock(pick(), x, z, s);
  }
  for (let i = 0; i < 90; i++) { // fener adacığı çevresi
    const a = rng() * TAU, d = lerp(8.5, 20.5, Math.sqrt(rng())), x = LIGHTHOUSE.x + Math.cos(a) * d, z = LIGHTHOUSE.z + Math.sin(a) * d, s = lerp(0.6, 2.3, rng() * rng()) * (d > 14 ? 1.2 : 0.75);
    if (clear(x, z, s * 0.4)) rock(pick(), x, z, s);
  }
  for (const [x, z, s, k] of [[-86, -14, 3.6, 'stack'], [-84.5, -18, 2.3, 'boulder'], [-90, -10, 2.0, 'slab'], [-83, 36, 2.6, 'stack'], [70, 53, 2.8, 'stack'], [73, 50.5, 1.8, 'slab'], [-52, 52, 2.0, 'slab']]) rock(k, x, z, s);
  for (let i = 0; i < 420; i++) { // yamaç ve kenar kayaları
    const x = lerp(-120, 130, rng()), z = lerp(-150, 24, rng());
    if (core(x, z) || coastDist(x, z) < 15) continue;
    const s = lerp(0.28, 1.0, rng() * rng()) * (z < -64 || x > 66 ? 2.1 : 1.15);
    if (vnoise(x * 0.06 + 71, z * 0.06 + 13) < 0.56 || !ok(x, z, s + 0.4) || !clear(x, z, s)) continue;
    rock(rng() < 0.6 ? 'boulder' : 'slab', x, z, s, { dy: -0.22 * s });
  }
  for (const [x, z, s] of [[-37.4, -9.6, 0.5], [-10.6, 22.4, 0.45], [37.4, 11, 0.6], [12.2, -14.6, 0.42], [-41, 21, 0.7]]) if (ok(x, z, s)) rock('boulder', x, z, s);

  // Çalılar -----------------------------------------------------------------
  for (let i = 0; i < 2600; i++) {
    const x = lerp(-125, 135, rng()), z = lerp(-130, 31, rng()), r = rng(), r2 = rng(), cd = coastDist(x, z);
    if (x > -41.5 && x < 37.5 && z > -19.5 && z < 22 || cd < 15.5) continue;
    const n = fbm(x * 0.05 + 21, z * 0.05 + 4, 2), shore = 1 - smoothstep(17, 30, cd);
    if (n + shore * 0.12 < 0.52 || r > 0.55) continue;
    if (!ok(x, z, 0.9) || !clear(x, z, 0.55)) continue;
    put(r2 < 0.66 ? 'mastic' : 'broom', x, z, lerp(0.55, 1.35, rng()), { dy: -0.05 }); taken.push({ x, z, r: 0.75 });
  }
  for (let i = 0; i < 26; i++) { const a = rng() * TAU, d = lerp(6.5, 13, rng()), x = LIGHTHOUSE.x + Math.cos(a) * d, z = LIGHTHOUSE.z + Math.sin(a) * d; if (heightAt(x, z) > 1.5 && clear(x, z, 0.5)) { put(rng() < 0.6 ? 'mastic' : 'broom', x, z, lerp(0.6, 1.2, rng()), { dy: -0.05 }); taken.push({ x, z, r: 0.75 }); } }
  // Zakkum: ev, ahır, patika kenarı, kıyıya inen yol
  for (const [x, z, s] of [[-10.6, -13.8, 1.0], [-21.6, -13.9, 1.05], [17.8, -15.8, 0.95], [31, -15.6, 1.05], [-8.4, 18.4, 0.9], [-13.9, 20.6, 1.0], [-2.4, 25.8, 0.85], [-37.8, 1.5, 1.0], [-37.8, 8, 0.9], [38, 3, 1.0], [37.8, 20.4, 0.95], [-4.6, -21.4, 0.95], [6.6, -21.8, 1.0], [-18.4, 22.8, 1.05]])
    if (ok(x, z, 0.5) && clear(x, z, 0.5)) { put('oleander', x, z, s); taken.push({ x, z, r: 0.9 }); }
  // Ilgın: kum tepesi kuşağı
  for (let i = 0; i < 500 && P.tamarisk.length < 24; i++) {
    const x = lerp(-66, 90, rng()), z = lerp(-40, 34, rng()), cd = coastDist(x, z);
    if (cd < 12.5 || cd > 18.5 || Math.abs(x - PIER.x) < 9 || !ok(x, z, 1) || !clear(x, z, 3.2)) continue;
    put('tamarisk', x, z, lerp(0.75, 1.15, rng())); taken.push({ x, z, r: 1.2 });
  }
  // Çiçek öbekleri ----------------------------------------------------------
  for (let i = 0; i < 2600; i++) {
    const x = lerp(-62, 60, rng()), z = lerp(-58, 26, rng()), r = rng(), cd = coastDist(x, z);
    if (cd < 18.5 || !ok(x, z, 0.35)) continue;
    const a = vnoise(x * 0.11 + 3, z * 0.11 + 31), b = vnoise(x * 0.1 + 63, z * 0.1 + 8);
    const inner = core(x, z) ? 0.05 : 0;
    if (a > 0.6 - inner && r < 0.3) put('daisy', x, z, lerp(0.8, 1.2, rng()));
    else if (b > 0.62 - inner && r < 0.24) put('poppy', x, z, lerp(0.8, 1.2, rng()));
    else if (r > 0.985 && clear(x, z, 0.6)) put('lavender', x, z, lerp(0.8, 1.15, rng()));
  }
  for (const [x, z, n, dx, dz] of [[-10.4, -14.6, 5, 0.9, 0.1], [-22.4, -4.6, 4, 0.1, 0.9], [8.4, -8, 4, 0.75, 0.25], [-10.8, 16.4, 4, 0.8, 0.1], [11.2, 9.6, 4, 0.1, 0.95], [28.8, -16.2, 5, 0.9, 0.05]]) // ekilmiş lavanta sıraları
    for (let i = 0; i < n; i++) { const lx = x + dx * i, lz = z + dz * i; if (ok(lx, lz, 0.2)) put('lavender', lx, lz, lerp(0.9, 1.1, rng())); }
  // Kıyı döküntüsü ----------------------------------------------------------
  for (let i = 0; i < 900 && P.shell.length < 46; i++) {
    const x = lerp(-60, 62, rng()), z = lerp(20, 50, rng()), cd = coastDist(x, z);
    if (cd > 0.9 && cd < 6.5 && clear(x, z, 0.1)) put('shell', x, z, lerp(0.7, 1.4, rng()), { tilt: (rng() - 0.5) * 0.7, tiltDir: rng() * TAU });
  }
  for (const [x, z, s, rot] of [[-22, 37, 1.0, 0.4], [18.5, 38.6, 0.85, -0.5], [31, 40.5, 1.15, 0.25], [-39, 34, 0.95, 1.1], [48, 38.5, 1.0, -0.2], [-13.5, 33.5, 0.6, 2.2]]) {
    let zz = z; for (let q = 0; q < 40 && coastDist(x, zz) < 4; q++) zz -= 0.5; for (let q = 0; q < 40 && coastDist(x, zz) > 8; q++) zz += 0.5;
    if (clear(x, zz, 0.6)) { put('drift', x, zz, s, { rot, dy: 0.02 }); taken.push({ x, z: zz, r: 1.2 }); }
  }
  return P;
}
const PLACE = layoutFlora();


/** Ek çarpışmalar (kesilebilir ağaçlar hariç; onları ana modül ekler). */
export const FLORA_COLLIDERS = (() => {
  const out = [], inPlay = (e) => e.x > -68 && e.x < 66 && e.z > -64 && e.z < 66;
  const add = (k, fn) => { for (const e of PLACE[k]) if (inPlay(e)) { const r = fn(e); if (r > 0.18) out.push({ type: 'circle', x: +e.x.toFixed(2), z: +e.z.toFixed(2), r: +r.toFixed(2) }); } };
  for (const k of ['stone', 'red']) add(k, (e) => 0.34 * e.s);
  for (const k of ['oakA', 'oakB']) add(k, (e) => 0.46 * e.s);
  for (const k of ['oliveA', 'oliveB']) add(k, (e) => 0.6 * e.s);
  add('cypress', (e) => 0.55 * e.s); add('tamarisk', (e) => 0.42 * e.s); add('oleander', (e) => 0.55 * e.s);
  add('boulder', (e) => (e.s > 0.4 ? 0.86 * e.s : 0)); add('slab', (e) => (e.s > 0.5 ? 1.0 * e.s : 0)); add('stack', (e) => (e.s > 0.3 ? 0.78 * e.s : 0));
  return out;
})();

// ===========================================================================
// 2) Yaprak/kabuk atlası (canvas, 4x4 göz). Yapraklar gri tonlu; renk köşeden gelir.
// ===========================================================================
const CELL = { oak: 0, olive: 1, pine: 2, cypress: 3, mastic: 4, oleander: 5, tamarisk: 6, bloom: 7, denseLeaf: 8, denseNeedle: 9, bark: 10, plain: 11, daisy: 12, poppy: 13, lavender: 14, rings: 15 };

function makeAtlas(quality, aniso) {
  const S = quality === 'low' ? 512 : 1024, C = S / 4, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true }), rng = makeRng(777), R = (a, b) => a + (b - a) * rng(), k = C / 256;
  const gray = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
  const cell = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * C, (i >> 2) * C, C, C); g.clip(); g.translate((i % 4) * C, (i >> 2) * C); g.scale(k, k); fn(); g.restore(); };
  // tek yaprak: uç yönü a, uzunluk L, en W
  const leaf = (x, y, a, L, W, v, lobes = 0) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = gray(v); g.beginPath(); g.moveTo(0, 0);
    const n = lobes ? 9 : 5;
    for (const s of [1, -1]) for (let i = s > 0 ? 1 : n; s > 0 ? i <= n : i >= 0; i += s) {
      const t = i / n, w = W * Math.sin(Math.PI * Math.pow(t, 0.8)) * (lobes ? 1 + (i % 2 ? 0.28 : -0.28) : 1); g.lineTo(L * t, w * 0.5 * s);
    }
    g.closePath(); g.fill();
    g.strokeStyle = gray(Math.min(255, v + 32)); g.lineWidth = Math.max(1, W * 0.09); g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.9, 0); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, W * 0.62, L, 0); g.closePath(); g.fill(); g.restore();
  };
  const stem = (x0, y0, x1, y1, w, c = gray(120)) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + R(-12, 12), (y0 + y1) / 2, x1, y1); g.stroke(); };
  const cluster = (n, rMax, L, W, lobes, vMin, vMax) => { // merkezden dışa yaprak kümesi
    for (let i = 0; i < n; i++) { const t = i / n, a = R(0, TAU), d = rMax * (1 - t) * Math.sqrt(R(0.25, 1)), l = R(L * 0.75, L * 1.15); leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + R(-0.7, 0.7), l, l * W, lerp(vMin, vMax, t) + R(-14, 14), lobes); }
  };
  cell(CELL.oak, () => { for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + R(-0.3, 0.3); stem(128, 128, 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80, 3); } cluster(125, 92, 29, 0.6, 1, 118, 250); });
  cell(CELL.olive, () => { for (let q = 0; q < 12; q++) { const a = q * TAU / 12 + R(-0.25, 0.25), eL = q % 2 ? 104 : 74, ex = 128 + Math.cos(a) * eL, ey = 128 + Math.sin(a) * eL; stem(128, 128, ex, ey, 2.4, gray(135));
    for (let i = 1; i <= 7; i++) for (const s of [1, -1]) { const t = i / 7.4; leaf(lerp(128, ex, t), lerp(128, ey, t), a + s * R(0.45, 0.95), R(20, 30), R(5.5, 7.5), R(130, 252)); } } });
  cell(CELL.pine, () => { for (let q = 0; q < 17; q++) { const a = q * 2.4 + R(-0.3, 0.3), d = q < 3 ? 14 : R(36, 88), cx = 128 + Math.cos(a) * d, cy = 128 + Math.sin(a) * d; stem(128, 128, cx, cy, 4, gray(130));
    for (let i = 0; i < 30; i++) { const b = R(0, TAU), l = R(20, 35); g.strokeStyle = gray(lerp(115, 252, (q / 17) * 0.55 + (i / 30) * 0.45)); g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(b) * l, cy + Math.sin(b) * l); g.stroke(); } } });
  cell(CELL.cypress, () => { for (let q = 0; q < 34; q++) { const x = 128 + R(-62, 62) * (1 - q / 90), y0 = lerp(120, 236, R(0, 1)), h = R(50, 105); const a = -Math.PI / 2 + (x - 128) * 0.0052 + R(-0.12, 0.12);
    for (let i = 0; i < 12; i++) { const t = i / 12, px = x + Math.cos(a) * h * t, py = y0 + Math.sin(a) * h * t; for (const s of [1, -1]) leaf(px, py, a + s * 0.5, 17 * (1.15 - t), 7.5, lerp(150, 245, q / 34) + R(-15, 10)); } } });
  cell(CELL.mastic, () => { for (let i = 0; i < 9; i++) { const a = i * TAU / 9; stem(128, 128, 128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88, 2.4); } cluster(210, 96, 18, 0.55, 0, 118, 250); });
  cell(CELL.oleander, () => { for (let q = 0; q < 7; q++) { const a = -Math.PI / 2 + (q - 3) * 0.2 + R(-0.05, 0.05), ex = 128 + Math.cos(a) * 170, ey = 250 + Math.sin(a) * 178; stem(128, 250, ex, ey, 3.4, gray(150));
    for (let i = 2; i <= 9; i++) for (const s of [1, -1]) { const t = i / 9.4; leaf(lerp(128, ex, t), lerp(250, ey, t), a + s * R(0.3, 0.65), R(42, 58), R(9, 12), R(160, 248)); } } });
  cell(CELL.tamarisk, () => { for (let q = 0; q < 15; q++) { const a = q * TAU / 15 + R(-0.2, 0.2), L = R(80, 114); for (let i = 0; i < 38; i++) { const t = i / 38, c = a + t * 0.5, x = 128 + Math.cos(c) * L * t, y = 128 + Math.sin(c) * L * t; for (const s of [1, -1]) { g.strokeStyle = gray(R(170, 252)); g.lineWidth = 2.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(c + s * 0.8) * 13 * (1.1 - t), y + Math.sin(c + s * 0.8) * 13 * (1.1 - t)); g.stroke(); } } } });
  const petals = (x, y, r, n, w, col, mid, mr) => { const o = R(0, TAU); for (let i = 0; i < n; i++) { const a = o + i * TAU / n; g.fillStyle = col(i); g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.5, r * w, a, 0, TAU); g.fill(); } g.fillStyle = mid; g.beginPath(); g.arc(x, y, r * mr, 0, TAU); g.fill(); };
  cell(CELL.bloom, () => { for (let i = 0; i < 26; i++) { const a = R(0, TAU), d = 84 * Math.sqrt(R(0, 1)), h = R(0, 1); petals(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, R(20, 28), 5, 0.34, () => `rgb(${lerp(226, 255, h) | 0},${lerp(92, 172, h) | 0},${lerp(138, 196, h) | 0})`, '#c23a62', 0.16); } });
  cell(CELL.denseLeaf, () => { g.fillStyle = gray(92); g.fillRect(0, 0, 256, 256); for (let i = 0; i < 950; i++) leaf(R(-10, 266), R(-10, 266), R(0, TAU), R(17, 26), R(8, 12), lerp(85, 235, Math.pow(i / 950, 1.4)) + R(-12, 12)); });
  cell(CELL.denseNeedle, () => { g.fillStyle = gray(84); g.fillRect(0, 0, 256, 256); for (let i = 0; i < 190; i++) { const cx = R(-10, 266), cy = R(-10, 266), v = lerp(100, 245, i / 190); for (let j = 0; j < 15; j++) { const b = R(0, TAU), l = R(16, 32); g.strokeStyle = gray(v + R(-14, 10)); g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(b) * l, cy + Math.sin(b) * l); g.stroke(); } } });
  cell(CELL.bark, () => { g.fillStyle = gray(196); g.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { let x = R(0, 256), y = R(-40, 256); g.strokeStyle = gray(rng() < 0.6 ? R(105, 150) : R(215, 250), 0.75); g.lineWidth = R(2, 7); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += R(-9, 9); y += R(10, 24); g.lineTo(x, y); } g.stroke(); } });
  cell(CELL.plain, () => { g.fillStyle = gray(236); g.fillRect(0, 0, 256, 256); for (let i = 0; i < 60; i++) { g.fillStyle = gray(R(215, 255), 0.4); g.beginPath(); g.arc(R(0, 256), R(0, 256), R(8, 30), 0, TAU); g.fill(); } });
  const sprig = (n, fn, col = '#7d9a4c') => { for (let i = 0; i < n; i++) { const x0 = 128 + R(-26, 26), x1 = 24 + (208 * (i + R(0.2, 0.8))) / n, y1 = R(34, 120); stem(x0, 256, x1, y1, 4.6, col); for (let j = 0; j < 3; j++) { g.strokeStyle = col; g.lineWidth = 6; const t = R(0.1, 0.5); g.beginPath(); g.moveTo(lerp(x0, x1, t), lerp(256, y1, t)); g.lineTo(lerp(x0, x1, t) + R(-30, 30), lerp(256, y1, t) - R(8, 28)); g.stroke(); } fn(x1, y1, i); } };
  cell(CELL.daisy, () => sprig(6, (x, y) => petals(x, y, R(16, 20), 11, 0.18, () => (rng() < 0.3 ? '#e9e6da' : '#ffffff'), '#f2b91d', 0.34)));
  cell(CELL.poppy, () => sprig(5, (x, y) => petals(x, y, R(17, 22), 4, 0.52, (i) => (i % 2 ? '#e8301c' : '#cf2214'), '#2a1613', 0.24), '#86a05a'));
  cell(CELL.lavender, () => { for (let i = 0; i < 15; i++) { const x1 = 14 + i * 16 + R(-7, 7), y1 = R(18, 74), x0 = 128 + (x1 - 128) * 0.35; stem(x0, 256, x1, y1 + 40, 3.6, '#93a583'); for (let j = 0; j < 9; j++) for (const s of [-1, 0, 1]) { g.fillStyle = ['#7a5cc0', '#9478d8', '#6a4cab', '#ab92e6'][(rng() * 4) | 0]; g.beginPath(); g.ellipse(x1 + s * 5.5, y1 + j * 8.6 + Math.abs(s) * 3, 5.6, 5.2, 0, 0, TAU); g.fill(); } } });
  cell(CELL.rings, () => { g.fillStyle = gray(236); g.fillRect(0, 0, 256, 256); for (let r = 126; r > 4; r -= R(7, 12)) { g.strokeStyle = gray(R(150, 190), 0.8); g.lineWidth = R(2, 4); g.beginPath(); g.ellipse(128, 128, r, r * R(0.95, 1), 0, 0, TAU); g.stroke(); } g.strokeStyle = gray(110); g.lineWidth = 3; for (let i = 0; i < 5; i++) { const a = R(0, TAU); g.beginPath(); g.moveTo(128 + Math.cos(a) * 20, 128 + Math.sin(a) * 20); g.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); g.stroke(); } });
  // Saydam piksellere göz ortalaması renk: mipmap'te koyu saçak olmasın
  const im = g.getImageData(0, 0, S, S), d = im.data;
  for (let c = 0; c < 16; c++) {
    const ox = (c % 4) * C, oy = (c >> 2) * C; let r = 0, gg = 0, b = 0, n = 0;
    for (let y = 0; y < C; y += 2) for (let x = 0; x < C; x += 2) { const i = ((oy + y) * S + ox + x) * 4; if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } }
    if (n) { r /= n; gg /= n; b /= n; }
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const i = ((oy + y) * S + ox + x) * 4; if (d[i + 3] < 40) { d[i] = r; d[i + 1] = gg; d[i + 2] = b; } }
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), S, S, THREE.RGBAFormat); // satır 0 = üst; uv.v aşağı doğru artar
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// ===========================================================================
// 3) Geometri kurucu
// ===========================================================================
const _q = new THREE.Vector3(), _col = new THREE.Color();
const rgb = (hex) => { _col.set(hex); return [_col.r, _col.g, _col.b]; };
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const uvIn = (cell, u, v) => [((cell % 4) + 0.03 + 0.94 * u) / 4, ((cell >> 2) + 0.03 + 0.94 * v) / 4];
// aFol.w türleri: 0 odun, 1 herdem yeşil, 2 döken yaprak, 3 döken iç dolgu, 4 zakkum çiçeği, 5 bahar çiçeği, 6 lavanta
const KIND = { wood: 0, ever: 1, decid: 2, decidCore: 3, bloom: 4, spring: 5, lav: 6 };

class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.f = []; this.s = []; this.i = []; }
  v(p, n, uv, c, piv, kind, sw) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]); this.c.push(c[0], c[1], c[2]); this.f.push(piv[0], piv[1], piv[2], kind); this.s.push(sw); return this.s.length - 1; }
  /** Değişken yarıçaplı kıvrımlı boru. pts: [[x,y,z,r],…] */
  tube(pts, { seg = 6, steps = 0, col = [1, 1, 1], col2 = null, lump = 0, twist = 0, sway = () => 0, cap = false, cell = CELL.bark, flare = 0, capCol = null } = {}) {
    const cur = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])), false, 'centripetal'), N = steps || Math.max(2, (pts.length - 1) * 2);
    const base = this.s.length; let nx = [1, 0, 0]; const last = [];
    for (let j = 0; j <= N; j++) {
      const t = j / N, c = cur.getPoint(t), tg = cur.getTangent(t), T = [tg.x, tg.y, tg.z], fi = t * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(fi)), r0 = lerp(pts[a][3], pts[a + 1][3], fi - a);
      const B = norm(cross(T, nx)); nx = norm(cross(B, T));
      for (let k = 0; k <= seg; k++) {
        const th = (k / seg) * TAU, w = 1 + lump * Math.sin(th * 3 + t * twist) + lump * 0.5 * Math.sin(th * 5 - t * twist * 1.6) + (flare ? flare * Math.exp(-Math.max(c.y, 0) * 4.5) * (1 + 0.35 * Math.sin(th * 5 + 1)) : 0);
        const ca = Math.cos(th), sa = Math.sin(th), d = [nx[0] * ca + B[0] * sa, nx[1] * ca + B[1] * sa, nx[2] * ca + B[2] * sa], r = r0 * w, p = [c.x + d[0] * r, c.y + d[1] * r, c.z + d[2] * r];
        const ao = (0.62 + 0.38 * smoothstep(0, 0.5, c.y)) * (lump ? 0.72 + 0.28 * smoothstep(1 - lump, 1 + lump, w) : 1), m = col2 ? [lerp(col[0], col2[0], t), lerp(col[1], col2[1], t), lerp(col[2], col2[2], t)] : col;
        this.v(p, d, uvIn(cell, k / seg, (t * N * 0.23) % 1), [m[0] * ao, m[1] * ao, m[2] * ao], p, 0, sway(p[1]));
        if (j === N) last.push(p);
      }
    }
    const W = seg + 1;
    for (let j = 0; j < N; j++) for (let k = 0; k < seg; k++) { const a = base + j * W + k; this.i.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    if (cap) { const c = last.slice(0, seg).reduce((s, q) => [s[0] + q[0] / seg, s[1] + q[1] / seg, s[2] + q[2] / seg], [0, 0, 0]), cc = capCol || col, ci = this.v(c, [0, 1, 0], uvIn(CELL.rings, 0.5, 0.5), cc, c, 0, sway(c[1])), r = [];
      for (let k = 0; k <= seg; k++) { const th = (k / seg) * TAU; r.push(this.v(last[k], [0, 1, 0], uvIn(CELL.rings, 0.5 + 0.48 * Math.cos(th), 0.5 + 0.48 * Math.sin(th)), cc, last[k], 0, sway(last[k][1]))); }
      for (let k = 0; k < seg; k++) this.i.push(ci, r[k + 1], r[k]); }
    return this;
  }
  /** Yaprak kartı. dir: düzlem normali, up: kartın üst ekseni (null = rastgele dönüş), sn: gölgeleme normali */
  card(c, w, h, dir, up, sn, col, kind, sw, cell, rng, { base = false, col2 = null } = {}) {
    let U = up; if (!U) { const a = rng() * TAU, t = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = norm(cross(t, dir)), y = cross(dir, x); U = [x[0] * Math.cos(a) + y[0] * Math.sin(a), x[1] * Math.cos(a) + y[1] * Math.sin(a), x[2] * Math.cos(a) + y[2] * Math.sin(a)]; }
    const X = norm(cross(U, dir)), Y = norm(U), y0 = base ? 0 : -0.5, y1 = base ? 1 : 0.5, id = [];
    for (const [sx, sy, u, v] of [[-0.5, y0, 0, 1], [0.5, y0, 1, 1], [0.5, y1, 1, 0], [-0.5, y1, 0, 0]]) {
      const p = [c[0] + X[0] * sx * w + Y[0] * sy * h, c[1] + X[1] * sx * w + Y[1] * sy * h, c[2] + X[2] * sx * w + Y[2] * sy * h];
      id.push(this.v(p, sn, uvIn(cell, u, v), v < 0.5 && col2 ? col2 : col, c, kind, base ? (v < 0.5 ? sw : 0) : sw));
    }
    this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); return this;
  }
  /** Bozulmuş küresel dolgu (opak yaprak dokusu). colFn(dir) -> renk */
  blob(c, r, detail, colFn, kind, sw, cell, seed, snFn = (d) => d) {
    const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position;
    for (let t = 0; t < P.count; t += 3) { const id = [], h = vnoise(t * 3.7 + seed, seed * 1.3) * 0.5;
      for (let j = 0; j < 3; j++) { const d = [P.getX(t + j), P.getY(t + j), P.getZ(t + j)], w = 0.84 + 0.32 * vnoise(d[0] * 2.1 + seed, d[1] * 2.1 + d[2] * 2.7 + seed);
        const uv = [[h, h], [h + 0.5, h + 0.06], [h + 0.2, h + 0.48]][j];
        id.push(this.v([c[0] + d[0] * r[0] * w, c[1] + d[1] * r[1] * w, c[2] + d[2] * r[2] * w], snFn(d), uvIn(cell, uv[0], uv[1]), colFn(d), c, kind, sw)); }
      this.i.push(...id); }
    g.dispose(); return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
    F('position', this.p, 3); F('normal', this.n, 3); F('uv', this.uv, 2); F('color', this.c, 3); F('aFol', this.f, 4); F('aSway', this.s, 1); g.setIndex(this.i); return g;
  }
}
const rndDir = (rng) => { const y = rng() * 2 - 1, a = rng() * TAU, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** Yaprak yastığı: koyu iç dolgu + yüzeye saçılmış kartlar. crown: {c, r} bütün taç (normal ve gölge için) */
function pad(b, rng, c, r, crown, o) {
  const { cards, size, cell, coreCell, col, kind = KIND.ever, coreKind = kind, detail = 1, sway = 0.25, low = -0.45, coreK = 0.74, aspect = 1, hang = 0 } = o;
  const occl = (p) => { const y = clamp((p[1] - (crown.c[1] - crown.r[1])) / (2 * crown.r[1]), 0, 1), d = Math.hypot((p[0] - crown.c[0]) / crown.r[0], (p[1] - crown.c[1]) / crown.r[1], (p[2] - crown.c[2]) / crown.r[2]); return lerp(0.56, 1.06, y) * lerp(0.66, 1, clamp(d, 0, 1)); };
  const sn = (d, p) => { const q = norm([(p[0] - crown.c[0]) / crown.r[0], (p[1] - crown.c[1]) / crown.r[1] + 0.25, (p[2] - crown.c[2]) / crown.r[2]]); return norm([d[0] * 0.6 + q[0] * 0.7, d[1] * 0.6 + q[1] * 0.7 + 0.16, d[2] * 0.6 + q[2] * 0.7]); };
  b.blob(c, mul(r, coreK), detail, (d) => mul(col, occl([c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2]]) * lerp(0.5, 0.95, d[1] * 0.5 + 0.5)), coreKind, sway * 0.7, coreCell, rng() * 50, (d) => sn(d, [c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2]]));
  const off = rng() * TAU;
  for (let i = 0; i < cards; i++) {
    const y = lerp(1, low, (i + 0.5) / cards), a = off + i * 2.39996 + (rng() - 0.5) * 0.7, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q], k = lerp(0.74, 1.02, rng());
    const p = [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k - hang * rng(), c[2] + d[2] * r[2] * k], rd = rndDir(rng), n = norm([d[0] * 0.75 + rd[0] * 0.75, d[1] * 0.75 + rd[1] * 0.75, d[2] * 0.75 + rd[2] * 0.75]);
    const s = size * lerp(0.8, 1.2, rng()), w = occl(p) * lerp(0.82, 1.2, rng()) * lerp(0.8, 1.05, y * 0.5 + 0.5), hue = rng() - 0.5;
    b.card(p, s * aspect, s, n, null, sn(d, p), [col[0] * w * (1 + hue * 0.22), col[1] * w, col[2] * w * (1 - hue * 0.25)], kind, sway + 0.12, cell, rng);
  }
}
const limb = (rng, a, b, r0, r1, sag = 0.12) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), j = () => (rng() - 0.5) * L * sag * 1.6; return [[...a, r0], [lerp(a[0], b[0], 0.36) + j(), lerp(a[1], b[1], 0.36) + j() - L * sag * 0.4, lerp(a[2], b[2], 0.36) + j(), lerp(r0, r1, 0.42)], [lerp(a[0], b[0], 0.72) + j(), lerp(a[1], b[1], 0.72) + j(), lerp(a[2], b[2], 0.72) + j(), lerp(r0, r1, 0.78)], [...b, r1]]; };

const COL = {
  stone: rgb(0x86a955), red: rgb(0x9db85c), oak: rgb(0x8fb24e), cypress: rgb(0x5d8450), olive: rgb(0xb3bf95), mastic: rgb(0x7f9f50), broom: rgb(0xa6b766), oleander: rgb(0x7fa564), tamarisk: rgb(0xafc096),
  barkPine: rgb(0xb79a82), barkRed: rgb(0xcb9c7c), barkOak: rgb(0xaa9a86), barkOlive: rgb(0xb0a592), barkCyp: rgb(0x9a806a), cut: rgb(0xe8c795), drift: rgb(0xd8cdbb),
};

function geoStonePine(lod) { // fıstık çamı: şemsiye taç
  const b = new Builder(), rng = makeRng(11), sw = (y) => 0.16 * Math.pow(clamp(y / 6.5, 0, 1), 2), crown = { c: [0.35, 5.6, 0.1], r: [2.9, 1.25, 2.9] };
  b.tube([[0, -0.3, 0, 0.29], [0.1, 0.9, 0.05, 0.235], [-0.12, 2.2, 0.1, 0.205], [0.12, 3.5, 0.06, 0.18], [0.4, 4.7, 0.05, 0.13], [0.42, 5.4, 0.1, 0.07]], { seg: lod ? 4 : 8, steps: lod ? 4 : 11, col: COL.barkPine, col2: mul(COL.barkRed, 1.05), sway: sw, flare: lod ? 0.15 : 0.6, lump: 0.05, twist: 3 });
  const N = lod ? 5 : 7;
  for (let i = 0; i < N; i++) { const a = i * TAU / N + rng() * 0.5, d = lerp(1.35, 1.85, rng()), c = [0.35 + Math.cos(a) * d, 5.45 + rng() * 0.35, 0.1 + Math.sin(a) * d];
    if (!lod) b.tube(limb(rng, [0.1 + i * 0.04, 3.5 + i * 0.17, 0.06], [c[0], c[1] - 0.25, c[2]], 0.085, 0.025, 0.1), { seg: 4, steps: 4, col: COL.barkRed, sway: sw });
    pad(b, rng, c, [1.2, 0.55, 1.2], crown, { cards: lod ? 6 : 24, size: lod ? 1.7 : 0.98, cell: CELL.pine, coreCell: CELL.denseNeedle, col: COL.stone, detail: lod ? 0 : 1, low: -0.35, sway: 0.2 }); }
  pad(b, rng, [0.35, 6.05, 0.1], [1.65, 0.72, 1.65], crown, { cards: lod ? 8 : 32, size: lod ? 1.8 : 1.02, cell: CELL.pine, coreCell: CELL.denseNeedle, col: COL.stone, detail: lod ? 0 : 1, low: -0.1, sway: 0.22 });
  return b.build();
}
function geoRedPine(lod) { // kızılçam: eğik gövde, dağınık katlar
  const b = new Builder(), rng = makeRng(23), sw = (y) => 0.2 * Math.pow(clamp(y / 7.5, 0, 1), 2), crown = { c: [0.6, 5.5, -0.1], r: [2.2, 2.6, 2.2] }, tx = (y) => 0.12 * y + 0.18 * Math.sin(y * 0.9), tz = (y) => -0.05 * y + 0.12 * Math.sin(y * 0.7 + 1) - 0.1;
  b.tube([0, 1, 2.2, 3.6, 5, 6.4, 7.5].map((y, i) => [tx(y), y ? y : -0.3, tz(y), [0.27, 0.215, 0.19, 0.165, 0.13, 0.085, 0.03][i]]), { seg: lod ? 4 : 8, steps: lod ? 4 : 12, col: mul(COL.barkPine, 0.85), col2: COL.barkRed, sway: sw, flare: lod ? 0.15 : 0.55, lump: 0.05, twist: 4 });
  const L = [[3.7, 1.5, 0.95], [4.3, 1.7, 1.1], [4.8, 1.55, 1.05], [5.4, 1.5, 1.1], [5.9, 1.25, 1.0], [6.5, 0.95, 0.95], [7.1, 0.55, 0.9], [7.65, 0.05, 0.75]];
  L.forEach(([y, d, r], i) => { if (lod && (i === 1 || i === 4 || i === 6)) return; const a = i * 2.4 + 0.6 + rng() * 0.4, c = [tx(y) + Math.cos(a) * d, y + 0.25, tz(y) + Math.sin(a) * d], g = lod ? 1.25 : 1;
    if (!lod && i < 7) b.tube(limb(rng, [tx(y - 0.6), y - 0.6, tz(y - 0.6)], [c[0], c[1] - 0.15, c[2]], 0.07, 0.02, 0.12), { seg: 4, steps: 4, col: COL.barkRed, sway: sw });
    pad(b, rng, c, [r * g, r * 0.62 * g, r * g], crown, { cards: lod ? 7 : 24, size: lod ? 1.5 : 0.92, cell: CELL.pine, coreCell: CELL.denseNeedle, col: COL.red, detail: lod ? 0 : 1, low: -0.5, sway: 0.25 }); });
  return b.build();
}
function geoOak(lod, seed, wide) { // meşe: kısa gövde, çatallı dallar, dolgun taç; kışın dallar görünür
  const b = new Builder(), rng = makeRng(seed), H = wide ? 4.0 : 4.5, sw = (y) => 0.14 * Math.pow(clamp(y / 6, 0, 1), 2), crown = { c: [0.1, H, 0], r: wide ? [2.9, 1.9, 2.8] : [2.3, 2.15, 2.3] }, top = wide ? [0.22, 1.7, 0.1] : [-0.12, 2.1, 0.08];
  b.tube([[0, -0.3, 0, 0.4], [0.08, 0.6, 0.02, 0.32], [top[0] * 0.3 - 0.06, 1.2, top[2] * 0.6, 0.29], [...top, 0.27]], { seg: lod ? 5 : 9, steps: lod ? 2 : 6, col: COL.barkOak, sway: sw, flare: lod ? 0.2 : 0.65, lump: 0.08, twist: 3 });
  const N = 6, C = [];
  for (let i = 0; i < N; i++) { const a = i * TAU / N + rng() * 0.6, y = lerp(-0.5, 0.28, (i * 0.618) % 1), q = 0.68; C.push([crown.c[0] + Math.cos(a) * crown.r[0] * q, crown.c[1] + y * crown.r[1], crown.c[2] + Math.sin(a) * crown.r[2] * q]); }
  C.push([crown.c[0] + 0.2, crown.c[1] + crown.r[1] * 0.62, crown.c[2]], [crown.c[0] - 0.5, crown.c[1] + crown.r[1] * 0.3, crown.c[2] + 0.5]);
  C.forEach((c, i) => {
    const r = lerp(1.0, 1.25, rng()) * (wide ? 1.05 : 1), from = [top[0], top[1] - 0.12 * (i % 3), top[2]];
    if (!lod || i % 2 === 0) b.tube(limb(rng, from, c, i > 5 ? 0.17 : 0.14, 0.014, 0.14), { seg: lod ? 3 : 5, steps: lod ? 2 : 5, col: COL.barkOak, sway: sw });
    if (!lod) for (let k = 0; k < 4; k++) { const d = rndDir(rng); d[1] = Math.abs(d[1]) * 0.9; const m = [lerp(from[0], c[0], 0.72), lerp(from[1], c[1], 0.72), lerp(from[2], c[2], 0.72)]; b.tube([[...m, 0.045], [m[0] + d[0] * 0.6, m[1] + d[1] * 0.6 + 0.1, m[2] + d[2] * 0.6, 0.026], [m[0] + d[0] * 1.25, m[1] + d[1] * 1.2 + 0.32, m[2] + d[2] * 1.25, 0.008]], { seg: 3, steps: 2, col: COL.barkOak, sway: sw }); }
    if (lod && i === 7) return;
    pad(b, rng, c, [r, r * 0.86, r], crown, { cards: lod ? 6 : 25, size: lod ? 1.65 : 0.92, cell: CELL.oak, coreCell: CELL.denseLeaf, col: COL.oak, kind: KIND.decid, coreKind: KIND.decidCore, detail: lod ? 0 : 1, low: -0.6, sway: 0.2 });
  });
  return b.build();
}
function geoCypress(lod) {
  const b = new Builder(), rng = makeRng(31), H = 7.4, R = (t) => 0.86 * Math.pow(Math.max(0, 1 - t), 0.62) * (0.55 + 0.45 * smoothstep(0, 0.2, t)), sw = (y) => 0.26 * Math.pow(clamp(y / H, 0, 1), 1.8), seg = lod ? 6 : 9, st = lod ? 4 : 8;
  b.tube([[0, -0.3, 0, 0.17], [0, 0.4, 0, 0.13], [0, 0.9, 0, 0.12]], { seg: 5, steps: 2, col: COL.barkCyp, flare: 0.4 });
  const id = []; for (let j = 0; j <= st; j++) for (let k = 0; k <= seg; k++) { const t = j / st, a = (k / seg) * TAU, r = R(t) * 0.76 * (0.9 + 0.2 * vnoise(k % seg * 1.7, j * 1.3)), y = 0.35 + t * (H - 0.4), ao = lerp(0.42, 0.85, t); id.push(b.v([Math.cos(a) * r, y, Math.sin(a) * r], norm([Math.cos(a), 0.3, Math.sin(a)]), uvIn(CELL.denseLeaf, k % 2, j % 2), mul(COL.cypress, ao * 0.85), [0, y, 0], KIND.ever, sw(y))); }
  for (let j = 0; j < st; j++) for (let k = 0; k < seg; k++) { const a = j * (seg + 1) + k; b.i.push(id[a], id[a + seg + 1], id[a + 1], id[a + 1], id[a + seg + 1], id[a + seg + 2]); }
  const n = lod ? 26 : 210;
  for (let i = 0; i < n; i++) { const t = Math.pow((i + 0.5) / n, 0.9) * 0.97, a = i * 2.39996 + rng() * 0.4, r = R(t), y = 0.3 + t * (H - 0.9), d = [Math.cos(a), 0, Math.sin(a)], s = (lod ? 1.5 : 0.66) * lerp(0.75, 1.2, rng()) * lerp(1, 0.72, t), w = lerp(0.7, 1.12, t) * lerp(0.6, 1.35, rng()), rr = r * lerp(0.8, 1.04, rng());
    b.card([d[0] * rr, y, d[2] * rr], s * 0.8, s * 1.35, norm([d[0] + (rng() - 0.5) * 1.3, -0.1, d[2] + (rng() - 0.5) * 1.3]), norm([d[0] * 0.2 + (rng() - 0.5) * 0.3, 1, d[2] * 0.2 + (rng() - 0.5) * 0.3]), norm([d[0], 0.35, d[2]]), mul(COL.cypress, w), KIND.ever, sw(y) + 0.05, CELL.cypress, rng); }
  return b.build();
}
function geoOlive(seed) { // yaşlı zeytin: burgulu, yarık gövde; gümüşi seyrek taç
  const b = new Builder(), rng = makeRng(seed), sw = (y) => 0.12 * Math.pow(clamp(y / 4, 0, 1), 2), crown = { c: [0, 3.05, 0], r: [2.35, 1.45, 2.25] }, forks = seed % 2 ? 3 : 2;
  b.tube([[0, -0.3, 0, 0.56], [0.1, 0.35, 0.04, 0.42], [-0.06, 0.85, 0.02, 0.4], [0.04, 1.25, -0.04, 0.36]], { seg: 14, steps: 9, col: COL.barkOlive, lump: 0.2, twist: 7, flare: 0.5 });
  for (let i = 0; i < forks; i++) { const a = i * TAU / forks + seed, m = [Math.cos(a) * 0.95, 2.1 + rng() * 0.3, Math.sin(a) * 0.95];
    b.tube([[Math.cos(a) * 0.12, 1.0, Math.sin(a) * 0.12, 0.27], [Math.cos(a + 0.4) * 0.42, 1.55, Math.sin(a + 0.4) * 0.42, 0.2], [...m, 0.13], [m[0] * 1.5, m[1] + 0.75, m[2] * 1.5, 0.05]], { seg: 7, steps: 7, col: COL.barkOlive, lump: 0.16, twist: 6, sway: sw });
    for (let k = 0; k < 3; k++) { const c = a + (k - 1) * 0.75, e = [Math.cos(c) * 1.75, 2.8 + rng() * 0.7, Math.sin(c) * 1.75]; b.tube(limb(rng, m, e, 0.07, 0.018, 0.16), { seg: 4, steps: 4, col: COL.barkOlive, sway: sw }); } }
  for (let i = 0; i < 9; i++) { const a = i * 2.39996 + seed, d = i < 2 ? 0.5 : lerp(1.25, 1.75, rng()), y = i < 2 ? 3.75 : lerp(2.45, 3.4, rng()), r = lerp(0.68, 0.95, rng());
    pad(b, rng, [Math.cos(a) * d, y, Math.sin(a) * d], [r, r * 0.72, r], crown, { cards: 26, size: 0.8, cell: CELL.olive, coreCell: CELL.denseLeaf, col: COL.olive, low: -0.75, sway: 0.22, coreK: 0.6, hang: 0.18 }); }
  return b.build();
}
function geoBush(kind) {
  const b = new Builder(), m = kind === 'mastic', rng = makeRng(m ? 51 : 57), crown = { c: [0, 0.35, 0], r: [1, 0.8, 1] };
  for (const [x, y, z, r] of m ? [[0, 0.42, 0, 0.78], [0.55, 0.28, 0.25, 0.5], [-0.42, 0.26, -0.4, 0.52]] : [[0, 0.5, 0, 0.66], [-0.45, 0.32, 0.3, 0.46]])
    pad(b, rng, [x, y, z], [r, r * 0.8, r], crown, { cards: r > 0.6 ? 26 : 13, size: 0.62, cell: m ? CELL.mastic : CELL.olive, coreCell: CELL.denseLeaf, col: m ? COL.mastic : COL.broom, detail: r > 0.6 ? 1 : 0, low: -0.35, sway: 0.1, coreK: 0.8 });
  return b.build();
}
function geoOleander() { // zakkum
  const b = new Builder(), rng = makeRng(61), H = 1.95;
  for (let i = 0; i < 44; i++) { const a = i * 2.39996, t = Math.sqrt((i + 0.5) / 44), y = lerp(0.75, 0.05, t) + rng() * 0.35, d = [Math.cos(a), 0, Math.sin(a)], p = [d[0] * t * 0.55, y, d[2] * t * 0.55], w = lerp(0.6, 1.08, y) * lerp(0.8, 1.15, rng());
    b.card(p, 0.8, 1.05, norm([d[0] + (rng() - 0.5) * 1.5, 0.1, d[2] + (rng() - 0.5) * 1.5]), norm([d[0] * t * 0.75, 1, d[2] * t * 0.75]), norm([d[0] * 0.8, 0.75, d[2] * 0.8]), mul(COL.oleander, w * 0.55), KIND.ever, 0.3, CELL.oleander, rng, { base: true, col2: mul(COL.oleander, w * 1.1) }); }
  b.blob([0, 0.62, 0], [0.62, 0.62, 0.62], 1, (d) => mul(COL.oleander, lerp(0.25, 0.6, d[1] * 0.5 + 0.5)), KIND.ever, 0.08, CELL.denseLeaf, 4);
  for (let i = 0; i < 46; i++) { const a = i * 2.39996 + 0.5, y = lerp(1, 0.0, (i + 0.5) / 46), q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q], p = [d[0] * 1.0, 0.75 + d[1] * (H - 0.8), d[2] * 1.0], rd = rndDir(rng), l = lerp(0.72, 1.05, rng()); b.card(p, 0.36, 0.36, norm([d[0] + rd[0] * 0.35, d[1] + rd[1] * 0.35, d[2] + rd[2] * 0.35]), null, norm([d[0], d[1] + 0.4, d[2]]), [l, l, l], KIND.bloom, 0.3, CELL.bloom, rng); }
  return b.build();
}
function geoTamarisk() { // ılgın: çok gövdeli, tüylü
  const b = new Builder(), rng = makeRng(67), sw = (y) => 0.3 * Math.pow(clamp(y / 3, 0, 1), 1.5), crown = { c: [0, 2.0, 0], r: [1.7, 1.3, 1.7] };
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + rng() * 0.6, e = [Math.cos(a) * 1.05, 2.0 + rng() * 0.7, Math.sin(a) * 1.05]; b.tube(limb(rng, [Math.cos(a) * 0.12, -0.2, Math.sin(a) * 0.12], e, 0.105, 0.025, 0.16), { seg: 5, steps: 6, col: mul(COL.barkOak, 0.9), sway: sw });
    pad(b, rng, e, [0.8, 0.62, 0.8], crown, { cards: 24, size: 0.95, cell: CELL.tamarisk, coreCell: CELL.denseNeedle, col: COL.tamarisk, low: -0.8, sway: 0.35, coreK: 0.5, hang: 0.35 }); }
  pad(b, rng, [0, 2.6, 0], [0.9, 0.65, 0.9], crown, { cards: 24, size: 0.95, cell: CELL.tamarisk, coreCell: CELL.denseNeedle, col: COL.tamarisk, low: -0.6, sway: 0.35, coreK: 0.5, hang: 0.25 });
  return b.build();
}
function geoFlowers(kind) {
  const b = new Builder(), rng = makeRng(kind === 'daisy' ? 71 : kind === 'poppy' ? 73 : 79), lav = kind === 'lavender', n = lav ? 13 : 11, R = lav ? 0.32 : 0.95, k = lav ? KIND.lav : KIND.spring;
  for (let i = 0; i < n; i++) { const a = i * 2.39996, d = R * Math.sqrt((i + 0.4) / n), h = lav ? lerp(0.5, 0.64, rng()) : lerp(0.36, 0.56, rng()), l = lerp(0.88, 1.1, rng()), y = rng() * TAU, c = [Math.cos(a) * d, -0.04, Math.sin(a) * d];
    for (let j = 0; j < (lav ? 1 : 2); j++) b.card(c, h * (lav ? 0.95 : 0.86), h, [Math.cos(y + j * 1.5), 0, Math.sin(y + j * 1.5)], norm([lav ? Math.cos(a) * d * 1.3 : 0.05, 1, lav ? Math.sin(a) * d * 1.3 : 0.04]), [0, 1, 0], [0.6 * l, 0.62 * l, 0.55 * l], k, 0.5, CELL[kind], rng, { base: true, col2: [1.12 * l, 1.12 * l, 1.12 * l] }); }
  if (lav) b.blob([0, 0.14, 0], [0.34, 0.24, 0.34], 0, (d) => mul(rgb(0x93a37e), lerp(0.4, 0.8, d[1] * 0.5 + 0.5)), KIND.ever, 0.02, CELL.denseNeedle, 9);
  return b.build();
}
const geoStump = () => new Builder().tube([[0, -0.3, 0, 0.36], [0.02, 0.1, 0, 0.32], [0.03, 0.37, 0.01, 0.3]], { seg: 14, steps: 6, col: COL.barkOak, lump: 0.05, twist: 2, flare: 0.5, cap: true, capCol: COL.cut }).build();
function geoDrift() { // sürüklenmiş, ağarmış kütük
  const b = new Builder(), o = { seg: 7, steps: 7, col: COL.drift, lump: 0.1, twist: 5 };
  b.tube([[-1.5, 0.14, 0, 0.2], [-0.6, 0.17, 0.12, 0.17], [0.4, 0.2, -0.05, 0.14], [1.3, 0.34, 0.16, 0.09], [1.75, 0.5, 0.1, 0.04]], { ...o, cap: false });
  b.tube([[0.35, 0.22, -0.05, 0.08], [0.6, 0.5, -0.3, 0.05], [0.68, 0.78, -0.5, 0.02]], { ...o, seg: 5, steps: 3 }); b.tube([[-0.5, 0.2, 0.1, 0.08], [-0.4, 0.36, 0.5, 0.05], [-0.2, 0.34, 0.85, 0.015]], { ...o, seg: 5, steps: 3 });
  b.tube([[-1.5, 0.14, 0, 0.17], [-1.75, 0.3, 0.25, 0.05]], { ...o, seg: 5, steps: 2 }); b.tube([[-1.48, 0.14, 0, 0.17], [-1.85, 0.2, -0.22, 0.04]], { ...o, seg: 5, steps: 2 });
  return b.build();
}
function geoShell() { // tarak kabuğu + minare
  const b = new Builder(), n = 9, c0 = rgb(0xf3dcc6), c1 = rgb(0xe0a184), hub = b.v([0, 0.012, 0.055], [0, 1, 0.3], uvIn(CELL.plain, 0.5, 0.5), c1, [0, 0, 0], 0, 0), rim = [];
  for (let i = 0; i <= n * 2; i++) { const a = Math.PI * (0.06 + 0.88 * i / (n * 2)), rib = i % 2, r = 0.085 + rib * 0.008, m = b.v([Math.cos(a) * r * 0.6, 0.034 + rib * 0.008, 0.05 - Math.sin(a) * r * 0.6], norm([Math.cos(a) * 0.3 + (rib ? 0 : 0.2), 1, -0.1]), uvIn(CELL.plain, 0.3, 0.3), rib ? c0 : c1, [0, 0, 0], 0, 0); rim.push(m, b.v([Math.cos(a) * r, 0.008 + rib * 0.006, 0.05 - Math.sin(a) * r], norm([Math.cos(a), 0.7, -Math.sin(a)]), uvIn(CELL.plain, 0.6, 0.6), rib ? c0 : mul(c1, 1.1), [0, 0, 0], 0, 0)); }
  for (let i = 0; i < n * 2; i++) { const a = i * 2; b.i.push(hub, rim[a], rim[a + 2], rim[a], rim[a + 1], rim[a + 2], rim[a + 1], rim[a + 3], rim[a + 2]); }
  b.tube([[0.16, 0.022, 0.0, 0.026], [0.2, 0.02, 0.03, 0.017], [0.24, 0.016, 0.06, 0.004]], { seg: 6, steps: 5, col: rgb(0xe9d9c2), col2: rgb(0xb98f74), lump: 0.12, twist: 22, cell: CELL.plain });
  return b.build();
}
/** Kaya: ikosahedron + rastgele düzlemlerle yontma + tabaka çıkıntıları + düz taban */
function geoRock(seed, detail, { flat = 1, tall = 1, strata = 0.08, planes = 10 }) {
  const g0 = new THREE.IcosahedronGeometry(1, detail), P = g0.attributes.position, rng = makeRng(seed), pl = []; for (let i = 0; i < planes; i++) { const d = rndDir(rng); pl.push([...norm([d[0], d[1] * 0.6, d[2]]), lerp(0.62, 0.86, rng())]); }
  const n = P.count, pos = new Float32Array(n * 3), key = new Map(), acc = [], K = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const nn = vnoise(x * 2.3 + seed, y * 2.3 + z * 1.9 + seed * 0.7);
    for (const q of pl) { const d = x * q[0] + y * q[1] + z * q[2] - q[3]; if (d > 0) { x -= q[0] * d; y -= q[1] * d; z -= q[2] * d; } }
    const ly = y * 4.2 + vnoise(x * 1.2 + seed, z * 1.2) * 0.9, st = ly - Math.floor(ly), k = 1.12 + (nn - 0.5) * 0.24 + strata * (st < 0.72 ? 1 : -1.2);
    x *= k * flat; z *= k * flat * 0.92; y *= tall * (1 + (nn - 0.5) * 0.15); if (y < -0.34) y = -0.34 - (y + 0.34) * 0.05;
    pos[i * 3] = x; pos[i * 3 + 1] = y + 0.18; pos[i * 3 + 2] = z;
    const h = `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`; if (!key.has(h)) { key.set(h, acc.length); acc.push([0, 0, 0]); } K[i] = key.get(h);
  }
  const nr = new Float32Array(n * 3), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), fn = [];
  for (let i = 0; i < n; i += 3) { A.fromArray(pos, i * 3); B.fromArray(pos, i * 3 + 3).sub(A); C.fromArray(pos, i * 3 + 6).sub(A); B.cross(C); for (let j = 0; j < 3; j++) { const a = acc[K[i + j]]; a[0] += B.x; a[1] += B.y; a[2] += B.z; } B.normalize(); fn.push([B.x, B.y, B.z]); }
  const col = new Float32Array(n * 3), c0 = rgb(0xa59d8c), c1 = rgb(0xc3b497), c2 = rgb(0x827c72);
  for (let i = 0; i < n; i++) { const s = norm(acc[K[i]]), f = fn[(i / 3) | 0], m = norm([s[0] * 0.55 + f[0] * 0.65, s[1] * 0.55 + f[1] * 0.65, s[2] * 0.55 + f[2] * 0.65]); nr.set(m, i * 3);
    const y = pos[i * 3 + 1], b = vnoise(y * 5 + seed, seed), t = [0, 1, 2].map((q) => lerp(lerp(c2[q], c0[q], b), c1[q], smoothstep(0.5, 0.9, b))), ao = lerp(0.6, 1.05, smoothstep(-0.15, 0.6, y)); col.set(mul(t, ao), i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g0.dispose(); return g;
}

// ===========================================================================
// 4) Malzemeler
// ===========================================================================
const SEASON_GLSL = /* glsl */`
vec4 seasonW(float s){ s = mod(s, 4.0); float k = floor(s), f = smoothstep(0.72, 1.0, s - k), n = mod(k + 1.0, 4.0);
  vec4 id = vec4(0.0, 1.0, 2.0, 3.0); return mix(vec4(lessThan(abs(id - k), vec4(0.1))), vec4(lessThan(abs(id - n), vec4(0.1))), f); }`;
const FOL_GLSL = /* glsl */`
attribute vec4 aFol; uniform float uSeason;
${SEASON_GLSL}
float folRnd(){ return fract(sin(dot(aFol.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float folScale(float k, float r, vec4 w){
  if (k < 1.5) return 1.0;
  if (k < 2.5) return dot(w, vec4(0.94, 1.0, mix(1.0, 0.55, step(0.72, r)), 0.0));
  if (k < 3.5) return dot(w, vec4(0.96, 1.0, 0.86, 0.0));
  if (k < 4.5) return dot(w, vec4(step(r, 0.6) * 0.9, 1.0, step(r, 0.4) * 0.8, 0.0));
  if (k < 5.5) return dot(w, vec4(1.0, step(r, 0.12) * 0.7, 0.0, 0.0));
  return dot(w, vec4(0.86, 1.0, 0.72, 0.5)); }`;

function floraMaterials(map, quality) {
  const vtx = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed = mix(aFol.xyz, transformed, folScale(aFol.w, folRnd(), seasonW(uSeason)));`); };
  const leaf = farmMaterial({ vertexColors: true, map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82 }, { wind: 1, snow: 0.95, key: 'flora-' + quality, extend(sh) {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
varying float vLeaf; uniform float uDry;
${FOL_GLSL}`).replace('#include <color_vertex>', `#include <color_vertex>
  { vec4 sw = seasonW(uSeason); float k = aFol.w, r = folRnd(), ir = 0.5;
#ifdef USE_INSTANCING
    ir = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
#endif
    vLeaf = step(0.5, k) * step(k, 3.5);
    if (vLeaf > 0.5) {
      vColor.rgb *= mix(vec3(0.84, 0.9, 0.86), vec3(1.16, 1.07, 0.96), ir);
      if (k > 1.5) { // meşe: ilkbahar taze, sonbahar turuncu-kızıl, kış kuru kahve
        float l = dot(vColor.rgb, vec3(0.3, 0.6, 0.1)) * 3.7;
        float h = clamp(fract(ir * 7.3) * 0.75 + r * 0.4, 0.0, 1.0);
        vec3 au = h < 0.5 ? mix(vec3(0.78, 0.40, 0.07), vec3(0.80, 0.22, 0.04), h * 2.0) : mix(vec3(0.80, 0.22, 0.04), vec3(0.52, 0.09, 0.035), h * 2.0 - 1.0);
        vColor.rgb = vColor.rgb * (sw.x * vec3(1.22, 1.2, 0.8) + sw.y * vec3(1.0)) + l * (sw.z * au + sw.w * vec3(0.33, 0.18, 0.09));
      } else vColor.rgb *= sw.x * vec3(1.04, 1.1, 0.95) + sw.y * vec3(1.0) + sw.z * vec3(1.02, 0.95, 0.9) + sw.w * vec3(0.86, 0.88, 0.9);
      vColor.rgb = mix(vColor.rgb, vec3(1.35, 1.1, 0.62) * dot(vColor.rgb, vec3(0.3, 0.6, 0.1)), uDry * 0.45);
    } }`);
    vtx(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeaf;')
      // küçülen mipmap'te yaprak alfası incelmesin (Ben Golus, "Anti-aliased Alpha Test" tekniği)
      .replace('#include <alphatest_fragment>', `{ // ormanda görüş: kamera ile oyuncu arasında kalan yaprak ve gövde, oyuncuya doğru açılan bir pencereden eriyerek silinir
  vec3 cq = vWPos - cameraPosition, ax = uPlayer + vec3(0.0, 1.15, 0.0) - cameraPosition; float cl = length(ax), cs = dot(cq, ax) / cl;
  float open = (1.0 - smoothstep(0.55, 1.0, length(cq - ax * (cs / cl)) / mix(0.55, 1.9, clamp(cs / cl, 0.0, 1.0)))) * step(0.0, cs) * (1.0 - smoothstep(cl - 1.5, cl - 0.75, cs)) * step(-20.0, uPlayer.y);
  open = max(open, 1.0 - smoothstep(0.8, 1.6, length(cq)));
  if (open > 0.02 && open * 1.04 > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }
{ vec2 tx = vMapUv * ${quality === 'low' ? '512.0' : '1024.0'}, ddx = dFdx(tx), ddy = dFdy(tx); diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy)))) * 0.3; }
#include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('(gl_FrontFacing ? 1.0 : -1.0)', '1.0')
      .replace('#include <opaque_fragment>', `{ float bl = max(dot(normalize(vWPos - cameraPosition), uKeyDir), 0.0); // güneşe karşı yaprak parıltısı
    outgoingLight += diffuseColor.rgb * vec3(1.1, 1.05, 0.55) * uKeyColor * vLeaf * (bl * bl * bl) * 0.16 * (1.0 - fmSnow); }
#include <opaque_fragment>`);
  } });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => { sh.uniforms.uSeason = env.uSeason; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + FOL_GLSL); vtx(sh); };
  depth.customProgramCacheKey = () => 'flora-depth';
  const rock = farmMaterial({ vertexColors: true, roughness: 0.94 }, { key: 'flora-rock', extend(sh) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float rkWet = 0.0, rkH = 0.0;
  { vec3 p = vWPos; float up = normalize(vWNrm).y, w = vnoise(p.xz * 0.7) * 1.4;
    float st = vnoise(vec2(p.y * 5.5 + w, dot(p.xz, vec2(0.21, 0.17)))) * 0.6 + vnoise(vec2(p.y * 15.0 + w * 2.0, dot(p.xz, vec2(0.6, -0.5)))) * 0.4;
    float gr = vnoise(p.xz * 11.0 + p.y * 9.0) * 0.6 + vnoise(p.zx * 27.0 - p.y * 23.0) * 0.4;
    rkH = st * 0.07 + gr * 0.008;
    diffuseColor.rgb *= mix(0.66, 1.2, st) * mix(0.78, 1.18, gr);
    diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.66, 0.74, vnoise(vec2(dot(p.xz, vec2(1.7, 1.3)), p.y * 1.1 + 7.0))) * smoothstep(0.75, 0.2, abs(up)); // çatlak
    float n = vnoise(p.xz * 2.1 + p.y * 1.7), land = smoothstep(1.1, 2.4, p.y + n * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.36, 0.11), smoothstep(0.7, 0.8, vnoise(p.zx * 3.1 + p.y * 2.3)) * 0.42 * land); // liken
    float moss = smoothstep(0.3, 0.75, up + (gr - 0.5) * 0.5) * smoothstep(0.36, 0.62, vnoise(p.xz * 0.9 + 4.0) * 0.7 + n * 0.3) * land;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.10, 0.17, 0.04), vec3(0.26, 0.30, 0.09), gr), moss * 0.85 * (1.0 - uDry * 0.5));
    float tide = 1.0 - smoothstep(0.12, 0.62, p.y + (n - 0.5) * 0.35); // gelgit kuşağı: ıslak, yosunlu
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.36, 0.42, 0.34) + vec3(0.0, 0.012, 0.004), tide); rkWet = tide; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.28, rkWet);')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1), hf = 1.0 - smoothstep(12.0, 40.0, length(vViewPosition)); // Mikkelsen kabartma (teknik)
    normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(rkH) * r1 + dFdy(rkH) * r2) * hf * (1.0 - fmSnow)); }`);
  } });
  return { leaf, depth, rock };
}

// ===========================================================================
// 5) Çim
// ===========================================================================
const MAP = { x: -100, z: -118, size: 200 };
/** RGBA yarım-float: R yükseklik, G boy çarpanı, B kum tepesi, A sıklık */
function grassMap(res) {
  const HR = 200, H = new Float32Array((HR + 1) * (HR + 1)); // 1 m ızgara; arası doğrusal
  for (let j = 0; j <= HR; j++) for (let i = 0; i <= HR; i++) H[j * (HR + 1) + i] = heightAt(MAP.x + (i / HR) * MAP.size, MAP.z + (j / HR) * MAP.size);
  const data = new Uint16Array(res * res * 4), half = THREE.DataUtils.toHalfFloat, edge = (x, z, r) => { const dx = Math.max(r.minX - x, x - r.maxX), dz = Math.max(r.minZ - z, z - r.maxZ); return Math.max(dx, dz); };
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const u = (i + 0.5) / res, v = (j + 0.5) / res, x = MAP.x + u * MAP.size, z = MAP.z + v * MAP.size, o = (j * res + i) * 4;
    const fx = u * HR, fz = v * HR, ix = Math.min(HR - 1, fx | 0), iz = Math.min(HR - 1, fz | 0), a = fx - ix, b = fz - iz, q = iz * (HR + 1) + ix;
    const h = lerp(lerp(H[q], H[q + 1], a), lerp(H[q + HR + 1], H[q + HR + 2], a), b);
    let s = 0, dune = 0, den = 0; const cd = h > 0.3 && i > 0 && j > 0 && i < res - 1 && j < res - 1 ? coastDist(x, z) : -1;
    if (cd > 11) {
      const n = vnoise(x * 0.5, z * 0.5), g = smoothstep(16.2, 20.5, cd + (n - 0.5) * 3); dune = smoothstep(11.5, 14, cd) * (1 - smoothstep(18, 22.5, cd));
      const inFarm = x > -42 && x < 38 && z > -20 && z < 22; let ok = 1;
      if (inFarm || (z < 40 && z > -80 && x > -20 && x < 16)) { ok = 1 - smoothstep(0.02, 0.45, pathMask(x, z)); if (ok > 0 && !isFree(x, z, 0.06)) ok = 0; }
      s = (inFarm ? 0.86 : 1.15) * ok; den = Math.max(g, dune * 0.3) * (ok > 0.25 ? 1 : 0);
      if (g < 0.5) s = Math.max(s, ok);
      const eg = edge(x, z, GOAT_PEN), eh = edge(x, z, HEN_YARD);
      if (eg < 0) { const k = smoothstep(-0.55, -0.1, eg); s *= lerp(0.36, 1.1, k); den *= lerp(0.65 * smoothstep(0.2, 0.55, vnoise(x * 0.7 + 9, z * 0.7)) + 0.18, 1, k); }
      else if (eh < 0) { const k = smoothstep(-0.5, -0.1, eh); s *= lerp(0.32, 1, k); den *= lerp(0.45 * smoothstep(0.42, 0.75, vnoise(x * 0.8 + 3, z * 0.8)), 1, k); }
      else { // çit, duvar ve tarla kenarında biçilmemiş uzun ot
        let e = Math.min(eg, eh, edge(x, z, FIELD_RECT) - 0.15); for (const bx of [HOUSE, BARN, COOP, MARKET]) e = Math.min(e, Math.max(Math.abs(x - bx.x) - bx.w / 2, Math.abs(z - bx.z) - bx.d / 2) - 0.2);
        s *= 1 + 0.45 * (1 - smoothstep(0.1, 0.8, e)) * smoothstep(0.3, 0.6, n);
      }
    }
    data[o] = half(h); data[o + 1] = half(s); data[o + 2] = half(dune); data[o + 3] = half(den);
  }
  const px = res / MAP.size, stamp = (x, z, r, k) => { // gövde/kaya dibinde otu kısalt
    const cx = (x - MAP.x) * px - 0.5, cz = (z - MAP.z) * px - 0.5, R = r * px;
    for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(res - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(res - 1, cx + R); i++) { const q = smoothstep(R * 0.45, R, Math.hypot(i - cx, j - cz)), o = (j * res + i) * 4; data[o + 1] = half(THREE.DataUtils.fromHalfFloat(data[o + 1]) * lerp(k, 1, q)); } };
  for (const c of CHOP_TREES) stamp(c.x, c.z, 1.7, 0.22);
  for (const k of ['stone', 'red', 'oakA', 'oakB', 'cypress', 'oliveA', 'oliveB']) for (const e of PLACE[k]) stamp(e.x, e.z, 1.2, 0.4);
  const t = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// katman: [göz boyu, yarıçap]; her gözde 8 sap
const GRASS_Q = { high: { map: 512, segs: 3, L: [[0.285, 8.5], [0.5, 16.5], [0.95, 29]] }, medium: { map: 512, segs: 3, L: [[0.4, 7.2], [0.72, 14.5], [1.38, 28.5]] }, low: { map: 256, segs: 2, L: [[0.6, 6.2], [1.12, 13], [2.15, 27]] } };
const BLADES = 8;

const GRASS_VERT = /* glsl */`
// Uyarlama: "Terra" grass.vert.glsl. MIT, (c) 2017 Mike Linkovich. https://github.com/spacejack/terra
// Alınan: bakış yönündeki kayan yama, yükseklik dokusu, sınırda küçülme, sap eğrisi. Eklenen: göz tabanlı dağılım, 3 katmanlı sıklık, mevsim, ezilme, gölge, ışık geçirgenliği.
#include <common>
#include <packing>
attribute vec3 aCell; // xy: göz kayması, z: katman
uniform sampler2D uGrassMap; uniform vec3 uMapRect; uniform vec4 uLayer[3]; uniform vec2 uCenter[3];
uniform float uTime, uSeason, uDry, uSnow, uWet; uniform vec2 uWind; uniform vec3 uPlayer, uKeyDir, uKeyColor;
varying vec3 vCol;
${NOISE_GLSL}
${SEASON_GLSL}
${FOG_PARS}
#if NUM_DIR_LIGHTS > 0
struct DirectionalLight { vec3 direction; vec3 color; }; uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
#endif
#if NUM_HEMI_LIGHTS > 0
struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
#endif
#if NUM_POINT_LIGHTS > 0
struct PointLight { vec3 position; vec3 color; float distance; float decay; }; uniform PointLight pointLights[NUM_POINT_LIGHTS];
#endif
uniform vec3 ambientLightColor;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS]; uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
#endif
void main(){
  int li = int(aCell.z + 0.5); vec4 L = uLayer[li]; vec2 C = uCenter[li];
  vec2 cw = floor(C / L.x) + aCell.xy; float bi = position.z, h = position.y;
  vec2 h2 = hash22(cw + vec2(bi * 17.31, bi * 5.17) + aCell.z * 31.7), r = hash22(h2 * 911.7 + cw * 0.37 + 3.1);
  vec2 p = (cw + h2) * L.x;
  vec4 m = texture2D(uGrassMap, (p - uMapRect.xy) / uMapRect.z);
  float patchN = vnoise(p * 0.55), big = vnoise(p * 0.085 + 7.0), dune = m.b * step(m.b, 1.0);
  float fade = 1.0 - smoothstep(0.76, 1.0, distance(p, C) / L.y);
  float isDune = step(0.5, dune) * step(r.x, 0.6);
  float den = mix(m.a * mix(1.0, 0.1, smoothstep(0.15, 0.6, dune)), smoothstep(0.6, 0.68, vnoise(p * 1.25 + 3.0)), isDune);
  float keep = smoothstep(r.y * 0.95, r.y * 0.95 + 0.06, den) * (1.0 - step(0.55, uSnow) * step(1.35 - uSnow, r.x));
  vec4 sw = seasonW(uSeason);
  float spike = step(0.955, fract(r.x * 7.7 + r.y * 3.3)) * (1.0 - isDune) * step(0.5, m.a);
  float H = mix(0.2, 0.42, r.y) * (0.6 + 0.85 * patchN) * m.g * dot(sw, vec4(1.0, 0.98, 0.84, 0.62)) * (1.0 + 0.12 * aCell.z);
  H = mix(H, (0.55 + 0.45 * r.y), isDune); H *= 1.0 + spike * (0.55 * (sw.x + sw.y) + 0.35 * sw.z);
  H *= fade * keep * (1.0 - 0.68 * uSnow * (1.0 - isDune * 0.6)) * (1.0 - 0.12 * uDry);
  vec3 root = vec3(p.x, m.r - 0.03, p.y);
  if (H < 0.012) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0); return; }
  // rüzgâr: sahada gezen bora bantları + ince titreşim
  float ws = length(uWind), wsat = ws / (1.0 + 0.45 * ws); vec2 wd = uWind / max(ws, 1e-3), q = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
  float gust = vnoise(vec2(q.x * 0.13 - uTime * (0.32 + 0.42 * ws), q.y * 0.05 + uTime * 0.03)); gust = smoothstep(0.32, 0.82, gust);
  float flut = sin(uTime * (3.2 + r.x * 2.5) + p.x * 1.9 + p.y * 1.3 + r.y * 6.28);
  float ang = r.x * 6.2832; vec2 fd = vec2(cos(ang), sin(ang));
  vec2 D = fd * mix(0.12, 0.5, r.y) + wd * (wsat * (0.1 + 0.78 * gust) + flut * 0.07 * wsat);
  D *= mix(1.0, 0.8, spike);
  vec2 dp = p - uPlayer.xz; float pd = length(dp), cr = (1.0 - smoothstep(0.22, 0.85, pd)) * (1.0 - step(1.2, abs(m.r - uPlayer.y)));
  D += dp / max(pd, 0.05) * cr * 1.15;
  float hc = pow(h, 1.7); vec2 off = D * hc; float yy = h * (1.0 - 0.68 * cr) - 0.38 * dot(off, off);
  vec3 toCam = cameraPosition - root; float dist = length(toCam); vec2 cs = normalize(vec2(toCam.z, -toCam.x) + 1e-4);
  vec2 sd = vec2(-fd.y, fd.x); sd *= sign(dot(sd, cs) + 1e-4); sd = normalize(mix(sd, cs, 0.55)); // sap kameraya biraz döner: ince görünmesin
  float prof = mix(1.0 - pow(h, 2.2), h > 0.99 ? 0.12 : (h > 0.5 ? 0.85 : 0.35), spike);
  float W = max(L.z * mix(0.75, 1.25, r.x), dist * 0.0011) * mix(1.0, 0.62, isDune);
  vec3 wp = root + vec3(off.x * H, max(yy, 0.02) * H, off.y * H) + vec3(sd.x, 0.0, sd.y) * position.x * prof * W * 0.5;
  // renk: mevsim + öbek farkı
  float v = clamp(big * 0.75 + patchN * 0.45 - 0.1 + (r.x - 0.5) * 0.35, 0.0, 1.0);
  vec3 tip = sw.x * mix(vec3(0.20, 0.36, 0.055), vec3(0.42, 0.50, 0.10), v) + sw.y * mix(vec3(0.30, 0.33, 0.07), vec3(0.72, 0.50, 0.16), smoothstep(0.1, 0.62, v))
    + sw.z * mix(vec3(0.27, 0.23, 0.065), vec3(0.50, 0.27, 0.08), v) + sw.w * mix(vec3(0.19, 0.19, 0.075), vec3(0.34, 0.27, 0.13), v);
  tip = mix(tip, vec3(0.66, 0.48, 0.19) * mix(0.8, 1.1, r.x), uDry * 0.75);
  tip = mix(tip, mix(vec3(0.36, 0.40, 0.17), vec3(0.62, 0.52, 0.26), clamp(sw.y + sw.z + r.x * 0.4, 0.0, 1.0)), isDune);
  tip = mix(tip, vec3(0.70, 0.55, 0.28), spike * step(0.5, h) * 0.75);
  vec3 bot = tip * mix(vec3(0.30, 0.40, 0.30), vec3(0.42, 0.42, 0.36), sw.y + sw.z);
  vec3 alb = mix(bot, tip, smoothstep(0.0, 0.85, h)) * mix(1.0, 0.78, uWet);
  alb = mix(alb, vec3(0.84, 0.89, 0.95), smoothstep(0.02, 0.7, uSnow) * mix(0.55, 0.92, h));
  alb *= 1.0 + (gust - 0.38) * 0.78 * wsat * h; // bora bandı: yatan saplar parlar
  // ışık (köşe başına): sahnenin gerçek ışıkları
  vec3 nrm = normalize(vec3(0.0, 1.0, 0.0) + vec3(fd.x, 0.0, fd.y) * sign(dot(fd, toCam.xz)) * 0.42 + vec3(sd.x, 0.0, sd.y) * position.x * 0.3 + vec3(off.x, 0.0, off.y) * 0.25);
  vec3 vd = -toCam / max(dist, 1e-3), irr = ambientLightColor; float sh = 1.0;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(SHADOWMAP_TYPE_VSM)
  { vec4 sc = directionalShadowMatrix[0] * vec4(wp + vec3(0.0, 0.06, 0.0) + uKeyDir * 0.12, 1.0); sc.xyz /= sc.w; vec2 ed = abs(sc.xy - 0.5);
    if (max(ed.x, ed.y) < 0.5 && sc.z < 1.0) { float dz = unpackRGBAToDepth(texture2D(directionalShadowMap[0], sc.xy));
  #ifdef USE_REVERSED_DEPTH_BUFFER
      sh = step(dz, sc.z);
  #else
      sh = step(sc.z - 0.0012, dz);
  #endif
    } }
#endif
#if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 ld = inverseTransformDirection(directionalLights[i].direction, viewMatrix); float s = i == 0 ? sh : 1.0;
    float bl = max(dot(vd, ld), 0.0); irr += directionalLights[i].color * s * (max(dot(nrm, ld) * 0.8 + 0.2, 0.0) + bl * bl * bl * 1.5 * h * step(0.0, ld.y) * vec3(1.05, 1.0, 0.6)); }
#endif
#if NUM_HEMI_LIGHTS > 0
  for (int i = 0; i < NUM_HEMI_LIGHTS; i++) irr += mix(hemisphereLights[i].groundColor, hemisphereLights[i].skyColor, nrm.y * 0.5 + 0.5) * mix(0.55, 1.0, h);
#endif
  vec4 mv = viewMatrix * vec4(wp, 1.0);
#if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 lv = pointLights[i].position - mv.xyz; float ld = length(lv), a = pow(max(ld, 0.1), -pointLights[i].decay); if (pointLights[i].distance > 0.0) { float w = clamp(1.0 - pow(ld / pointLights[i].distance, 4.0), 0.0, 1.0); a *= w * w; } irr += pointLights[i].color * a * 0.7; }
#endif
  vCol = farmFog(alb * irr * RECIPROCAL_PI, wp);
  gl_Position = projectionMatrix * mv;
}`;
const GRASS_FRAG = /* glsl */`
varying vec3 vCol;
void main(){ gl_FragColor = vec4(vCol, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

function createGrass(quality) {
  const uni = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...pickEnv('uTime', 'uSeason', 'uDry', 'uSnow', 'uWet', 'uWind', 'uPlayer', 'uKeyDir', 'uKeyColor', ...FOG_UNIFORMS),
    uGrassMap: { value: null }, uMapRect: { value: new THREE.Vector3(MAP.x, MAP.z, MAP.size) }, uLayer: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uCenter: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] } };
  const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: GRASS_VERT, fragmentShader: GRASS_FRAG, lights: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'cim';
  const maps = {}, dir = new THREE.Vector3(); let cur = null;
  const set = (q) => {
    const G = GRASS_Q[q]; cur = G; uni.uGrassMap.value = maps[G.map] || (maps[G.map] = grassMap(G.map));
    const pos = [], idx = [], hs = G.segs === 3 ? [0, 0.36, 0.72] : [0, 0.55];
    for (let b = 0; b < BLADES; b++) { const o = pos.length / 3; for (const h of hs) pos.push(-1, h, b, 1, h, b); pos.push(0, 1, b);
      for (let s = 0; s < hs.length - 1; s++) { const a = o + s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const a = o + (hs.length - 1) * 2; idx.push(a, a + 1, a + 2); }
    const cells = []; G.L.forEach(([s, R], l) => { const n = Math.ceil(R / s); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i, j) * s < R + s * 0.3) cells.push(i, j, l); uni.uLayer.value[l].set(s, R, Math.min(0.085, 0.0155 + 0.115 * (s / Math.sqrt(BLADES) - 0.1)), 0); });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 3)); g.instanceCount = cells.length / 3;
    mesh.geometry.dispose(); mesh.geometry = g; mesh.userData.blades = g.instanceCount * BLADES;
  };
  set(quality);
  return { mesh, setQuality: set, update(camera) {
    camera.getWorldDirection(dir); const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], hd = Math.hypot(dir.x, dir.z) || 1e-3, up = Math.max(0.2, cy - heightAt(cx, cz)), hit = dir.y < -0.02 ? (up * hd) / -dir.y : 1e3;
    mesh.visible = up < 45;
    for (let l = 0; l < 3; l++) { const R = cur.L[l][1], d = Math.min(hit, R * 0.8) / hd; uni.uCenter.value[l].set(cx + dir.x * d, cz + dir.z * d); }
  } };
}

// ===========================================================================
// 6) Uzaklığa göre seçilen örnek kümesi
// ===========================================================================
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _r = new THREE.Quaternion(), _r2 = new THREE.Quaternion(), _ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function matOf(e) { _r.setFromAxisAngle(UP, e.rot); if (e.tilt) { _ax.set(Math.cos(e.tiltDir), 0, Math.sin(e.tiltDir)); _r.premultiply(_r2.setFromAxisAngle(_ax, e.tilt)); } return _m.compose(_p.set(e.x, e.y, e.z), _r, _s.set(e.s, e.sy, e.s)); }

class Scatter {
  /** items: yerleşimler; hi/lo: geometri; fixed: baştan ayrılan (kesilebilir ağaç) yuva sayısı */
  constructor(items, hi, lo, mat, { fixed = 0, near = 42, max = 400, shadow = false, depth = null, rad = 3, name = '' }) {
    this.n = items.length; this.xz = new Float32Array(this.n * 2); this.M = new Float32Array(this.n * 16); this.fixed = fixed; this.near = near; this.max = max; this.rad = rad; this.keep = 1;
    items.forEach((e, i) => { this.xz[i * 2] = e.x; this.xz[i * 2 + 1] = e.z; matOf(e).toArray(this.M, i * 16); });
    const mk = (g, cap, cast) => { const m = new THREE.InstancedMesh(g, mat, Math.max(1, cap)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0; m.name = name; if (depth) m.customDepthMaterial = depth; return m; };
    this.hi = mk(hi, this.n + fixed, shadow); this.lo = lo ? mk(lo, this.n, false) : null; this.seasonal = true;
  }
  refresh(cx, cz, fx, fz, cosA) {
    let a = this.fixed, b = 0; const H = this.hi.instanceMatrix.array, L = this.lo && this.lo.instanceMatrix.array, near2 = this.near * this.near, max2 = this.max * this.max;
    for (let i = 0; i < this.n; i++) {
      const dx = this.xz[i * 2] - cx, dz = this.xz[i * 2 + 1] - cz, d2 = dx * dx + dz * dz; if (d2 > max2) continue;
      const d = Math.sqrt(d2); if (d > 16 && dx * fx + dz * fz < cosA * d - this.rad) continue;
      if (this.keep < 1 && d > 70 && (i * 0.618034) % 1 > this.keep) continue;
      const s = i * 16;
      if (!L || d2 < near2) { const o = a++ * 16; for (let k = 0; k < 16; k++) H[o + k] = this.M[s + k]; } else { const o = b++ * 16; for (let k = 0; k < 16; k++) L[o + k] = this.M[s + k]; }
    }
    this.hi.count = a; this.hi.visible = a > 0 && this.seasonal; this.hi.instanceMatrix.needsUpdate = true;
    if (L) { this.lo.count = b; this.lo.visible = b > 0; this.lo.instanceMatrix.needsUpdate = true; }
  }
}

// ===========================================================================
// 7) Dışa açılan kurucu
// ===========================================================================
const QSET = { high: { near: 44, small: 1, max: 1, keep: 1 }, medium: { near: 32, small: 0.8, max: 0.95, keep: 0.8 }, low: { near: 22, small: 0.6, max: 0.85, keep: 0.5 } };
const FALL_KEEP = 1.2; // sn, yere düştükten sonra görünme süresi

export function createFlora(ctx) {
  const group = new THREE.Group(); group.name = 'flora'; let quality = QSET[ctx.quality] ? ctx.quality : 'medium';
  const aniso = quality === 'low' || !ctx.renderer ? 1 : Math.min(4, ctx.renderer.capabilities.getMaxAnisotropy()), map = makeAtlas(quality, aniso), M = floraMaterials(map, quality), grass = createGrass(quality); group.add(grass.mesh);
  const chopOf = TREE_TYPES.map((_, t) => CHOP_TYPE.map((v, i) => (v === t ? i : -1)).filter((i) => i >= 0)), S = {};
  const add = (k, hi, lo, mat, o) => { S[k] = new Scatter(PLACE[k], hi, lo, mat, { ...o, name: k }); S[k].base = { ...o }; group.add(S[k].hi); if (S[k].lo) group.add(S[k].lo); };
  const T = { shadow: true, depth: M.depth, max: 420, rad: 5, tree: true };
  add('stone', geoStonePine(0), geoStonePine(1), M.leaf, { ...T, fixed: chopOf[0].length });
  add('red', geoRedPine(0), geoRedPine(1), M.leaf, { ...T, fixed: chopOf[1].length });
  add('oakA', geoOak(0, 41, false), geoOak(1, 41, false), M.leaf, { ...T, fixed: chopOf[2].length });
  add('oakB', geoOak(0, 44, true), geoOak(1, 44, true), M.leaf, { ...T, fixed: chopOf[3].length });
  add('cypress', geoCypress(0), geoCypress(1), M.leaf, T);
  add('oliveA', geoOlive(3), null, M.leaf, { ...T, max: 160 }); add('oliveB', geoOlive(8), null, M.leaf, { ...T, max: 160 });
  add('mastic', geoBush('mastic'), null, M.leaf, { depth: M.depth, max: 130, small: true }); add('broom', geoBush('broom'), null, M.leaf, { depth: M.depth, max: 130, small: true });
  add('oleander', geoOleander(), null, M.leaf, { depth: M.depth, max: 110, shadow: true }); add('tamarisk', geoTamarisk(), null, M.leaf, { depth: M.depth, max: 150, shadow: true });
  for (const k of ['daisy', 'poppy', 'lavender']) add(k, geoFlowers(k), null, M.leaf, { max: k === 'lavender' ? 55 : 48, small: true });
  add('boulder', geoRock(5, 3, { flat: 1.05, tall: 0.92, strata: 0.05, planes: 12 }), null, M.rock, { max: 210, shadow: true, small: true });
  add('slab', geoRock(17, 3, { flat: 1.4, tall: 0.62, strata: 0.085, planes: 9 }), null, M.rock, { max: 210, shadow: true, small: true });
  add('stack', geoRock(29, 3, { flat: 0.82, tall: 1.75, strata: 0.09, planes: 11 }), null, M.rock, { max: 210, shadow: true, small: true });
  add('shell', geoShell(), null, M.leaf, { max: 26 }); add('drift', geoDrift(), null, M.leaf, { max: 90, shadow: true });

  // Kesilebilir ağaçlar -----------------------------------------------------
  const stump = new THREE.InstancedMesh(geoStump(), M.leaf, CHOP_TREES.length); stump.frustumCulled = false; stump.castShadow = stump.receiveShadow = true; stump.customDepthMaterial = M.depth; stump.name = 'kutuk'; group.add(stump);
  const rng = makeRng(4242), trees = CHOP_TREES.map((c, i) => ({ x: c.x, z: c.z, y: heightAt(c.x, c.z) - 0.04, type: CHOP_TYPE[i], slot: chopOf[CHOP_TYPE[i]].indexOf(i), rot: rng() * TAU, sx: 0.95 + rng() * 0.2, sa: -Math.PI / 2 + (rng() - 0.5) * 1.6, // fidan kuzeyde: güneyden gelen oyuncu kütüğü görür
    size: 1, regrow: 0, regrowMax: 0, seen: false, down: false, shake: 0, sdir: rng() * TAU, fall: null, dirty: true }));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), piv = new THREE.Vector3();
  function writeTree(t, i) {
    const mesh = S[TREE_TYPES[t.type]].hi;
    if (t.fall || !t.down) {
      let ang = 0, ax = Math.cos(t.sdir), az = Math.sin(t.sdir), k = 1, slide = 0, sink = 0;
      if (t.fall) { const f = t.fall; ax = f.dz; az = -f.dx; ang = f.a; slide = 0.35 * smoothstep(0.5, 1.5, f.a); if (f.hit >= 0) { const e = smoothstep(FALL_KEEP - 0.3, FALL_KEEP, f.hit); k = 1 - e; sink = e * 0.5; } }
      else if (t.shake > 0) { const e = t.shake / 0.35; ang = Math.sin((1 - e) * 26) * 0.05 * e * e; }
      _r.setFromAxisAngle(UP, t.rot); if (ang) _r.premultiply(_r2.setFromAxisAngle(_ax.set(ax, 0, az), ang));
      const s = t.size * Math.max(k, 1e-3); piv.set(0, 0.36 * t.size, 0); _p.copy(piv).multiplyScalar(-1).applyAxisAngle(_ax.set(ax, 0, az), ang).add(piv); // devrilme ekseni kesim yüksekliğinde
      _m.compose(_p.set(t.x + _p.x + (t.fall ? t.fall.dx * slide : 0), t.y + _p.y - sink, t.z + _p.z + (t.fall ? t.fall.dz * slide : 0)), _r, _s.set(s, s, s)); mesh.setMatrixAt(t.slot, _m);
    } else { // fidan: kütüğün yanında büyür
      const g = t.regrow > 0 ? 1 - clamp(t.regrow / (t.regrowMax || 8), 0, 1) : 0, s = t.regrow > 0 ? lerp(0.07, 0.34, Math.pow(g, 1.2)) * t.size : 0;
      if (s > 0) { const x = t.x + Math.cos(t.sa) * t.sx, z = t.z + Math.sin(t.sa) * t.sx; _r.setFromAxisAngle(UP, t.rot); mesh.setMatrixAt(t.slot, _m.compose(_p.set(x, heightAt(x, z) - 0.02, z), _r, _s.set(s, s, s))); } else mesh.setMatrixAt(t.slot, zero);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (t.fall || t.down) { _r.setFromAxisAngle(UP, t.rot * 2); const s = t.size * (t.type > 1 ? 1.18 : 0.92); stump.setMatrixAt(i, _m.compose(_p.set(t.x, t.y, t.z), _r, _s.set(s, t.size, s))); } else stump.setMatrixAt(i, zero);
    stump.instanceMatrix.needsUpdate = true; t.dirty = false;
  }
  const stepFall = (f, dt) => { // ters sarkaç: yavaş başlar, hızlanır; çarpınca hafif zıplar
    if (f.hit < 0 || f.v !== 0 || f.a < f.end) { f.v += 2.35 * Math.sin(Math.max(f.a, 0.035)) * dt; f.a += f.v * dt; }
    if (f.a >= f.end && f.v > 0) { f.a = f.end; if (f.hit < 0) f.hit = 0; f.v = f.v > 0.22 ? -f.v * 0.2 : 0; }
    if (f.hit >= 0) f.hit += dt;
  };

  let lastX = 1e9, lastZ = 1e9, lastF = 9, aspect = 0; const dir = new THREE.Vector3();
  function applyQuality() {
    const Q = QSET[quality]; for (const k in S) { const b = S[k].base; S[k].near = Q.near; S[k].max = b.max * (b.small ? Q.small : Q.max); S[k].keep = b.tree ? Q.keep : 1; }
    S.oleander.hi.castShadow = S.tamarisk.hi.castShadow = S.drift.hi.castShadow = S.slab.hi.castShadow = quality !== 'low'; S.stack.hi.castShadow = quality === 'high'; lastX = 1e9;
  }
  applyQuality();
  const api = {
    group, materials: M,
    syncWoods(woods) {
      for (let i = 0; i < trees.length; i++) { const w = woods && woods[i], t = trees[i]; if (!w) continue; const down = w.regrow > 0, size = w.size || 1;
        if (t.seen && t.size === size && t.regrow === w.regrow && (t.fall || t.down === down)) continue;
        if (down && w.regrow > t.regrowMax) t.regrowMax = t.seen && !t.regrow ? w.regrow : Math.max(8, w.regrow);
        if (!down) t.regrowMax = 0;
        t.size = size; t.regrow = down ? w.regrow : 0; t.seen = true; t.down = down; t.dirty = true; }
    },
    shakeTree(i) { const t = trees[i]; if (t && !t.fall && !t.down) { t.shake = 0.35; t.sdir += 1.9; t.dirty = true; } },
    /** Ağacı (dirX, dirZ) yönüne devirir. Dönüş: yere çarpmaya kalan süre (sn). */
    fellTree(i, dirX = 0, dirZ = 1) {
      const t = trees[i]; if (!t || t.fall) return 0; const l = Math.hypot(dirX, dirZ) || 1, dx = dirX / l, dz = dirZ / l, L = 5 * t.size, dh = heightAt(t.x + dx * L, t.z + dz * L) - t.y - 0.36;
      const f = { dx, dz, a: 0.02, v: 0.05, end: clamp(Math.PI / 2 - Math.atan2(dh, L) - 0.16, 0.9, 1.95), hit: -1 }, sim = { ...f }; let T0 = 0; while (sim.hit < 0 && T0 < 6) { stepFall(sim, 1 / 60); T0 += 1 / 60; }
      t.fall = f; t.down = true; t.shake = 0; t.dirty = true; return T0;
    },
    setQuality(q) { if (!QSET[q] || q === quality) return; quality = q; grass.setQuality(q); applyQuality(); },
    update(dt) {
      const cam = ctx.camera; grass.update(cam);
      for (let i = 0; i < trees.length; i++) { const t = trees[i];
        if (t.fall) { for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 60) stepFall(t.fall, Math.min(left, 1 / 60)); if (t.fall.hit > FALL_KEEP) t.fall = null; t.dirty = true; }
        else if (t.shake > 0) { t.shake = Math.max(0, t.shake - dt); t.dirty = true; }
        if (t.dirty) writeTree(t, i); }
      // mevsimi olmayan çiçeği hiç çizme
      const s = ((env.uSeason.value % 4) + 4) % 4, fl = s < 2 || s > 3.72; if (S.daisy.seasonal !== fl) { S.daisy.seasonal = S.poppy.seasonal = fl; lastX = 1e9; }
      const lv = env.uSnow.value < 0.5; if (S.lavender.seasonal !== lv) { S.lavender.seasonal = lv; lastX = 1e9; }
      cam.getWorldDirection(dir); const e = cam.matrixWorld.elements, f = Math.atan2(dir.x, dir.z); let df = Math.abs(f - lastF); if (df > Math.PI) df = TAU - df;
      if (Math.abs(e[12] - lastX) + Math.abs(e[14] - lastZ) > 2.5 || df > 0.16 || aspect !== cam.aspect) {
        lastX = e[12]; lastZ = e[14]; lastF = f; aspect = cam.aspect; const hd = Math.hypot(dir.x, dir.z), half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * (cam.aspect || 1)) + 0.3, ca = hd < 0.55 ? -1.1 : Math.cos(Math.min(half, 3));
        for (const k in S) S[k].refresh(lastX, lastZ, dir.x / (hd || 1), dir.z / (hd || 1), ca);
      }
    },
  };
  return api;
}
