// Ekinler ve meyve ağaçları. Yaprak atlası kodla çizilir; tek malzeme, tür×evre başına InstancedMesh.
import * as THREE from 'three';
import { env, farmMaterial, PAL } from '../shared/env.js';
import { FARM_Y, FIELD_RECT, ORCHARD, TILE_COUNT, heightAt, makeRng, tileCenter, clamp, lerp, smoothstep } from '../shared/layout.js';
import { CROPS, CROP_IDS, CROP_STAGES, FRUIT_TREES } from '../shared/data.js';

export const CREDITS = [
  { name: 'Anti-aliased Alpha Test (mip alpha scale)', author: 'Ben Golus', license: 'teknik / technique only', url: 'https://bgolus.medium.com/anti-aliased-alpha-test-the-esoteric-alpha-to-coverage-8b177335ae4f', use: { tr: 'Yaprak kenarları', en: 'Leaf edges' } },
  { name: 'Interleaved gradient noise', author: 'Jorge Jimenez', license: 'teknik / technique only', url: 'http://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare', use: { tr: 'Görüşü kapatan taçların seyreltilmesi', en: 'Fading canopies that block the view' } },
];

const TAU = Math.PI * 2, GOLD = 2.39996;
const _col = new THREE.Color();
const L = (hex) => { _col.set(hex); return [_col.r, _col.g, _col.b]; };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// ---- Yaprak atlası: 5x4 hücre, her biri 256 px. Hücrede x -0.5..0.5, y 0 (dip) .. 1 (uç) ------------
const AC = 5, AR = 4, PX = 256;
const CELL = { solid: 0, tomato: 1, lance: 2, eggplant: 3, melon: 4, strawberry: 5, carrot: 6, cabbage: 7, pumpkin: 8, ear: 9, fig: 10, olive: 11, apple: 12, orange: 13, round: 14, star: 15, melonSkin: 16, berrySkin: 17, blossom: 18, bark: 19 };
const cellUV = (cell, x, t) => [(cell % AC + clamp(x, 0.006, 0.994)) / AC, (Math.floor(cell / AC) + 1 - clamp(t, 0.006, 0.994)) / AR];

function drawAtlas() {
  const cv = document.createElement('canvas'); cv.width = AC * PX; cv.height = AR * PX;
  const g = cv.getContext('2d', { willReadFrequently: true }), rnd = makeRng(4211);
  const into = (cell, fn) => {
    const cx = (cell % AC) * PX, cy = Math.floor(cell / AC) * PX;
    g.save(); g.beginPath(); g.rect(cx, cy, PX, PX); g.clip(); g.setTransform(PX, 0, 0, -PX, cx + PX / 2, cy + PX); g.lineCap = g.lineJoin = 'round'; fn(); g.restore();
  };
  const line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
  /** Tek yaprak: sivri/oval kontur, iki yarısı farklı tonda, damarlı. */
  const leaf = (x, y, a, len, wid, o = {}) => {
    const { c1 = '#3f6b2c', c2 = '#5d8a3a', vein = '#a9c070', nv = 5, tooth = 0, nt = 9, peak = 0.42, tip = 1, vw = 0.012, va = 0.55, half = 0.12 } = o;
    g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2);
    const N = 36, side = (s) => { const r = []; for (let i = 0; i <= N; i++) { const t = i / N, q = t < peak ? t / peak : 1 - (t - peak) / (1 - peak);
      let w = Math.pow(Math.sin(q * Math.PI / 2), t < peak ? 0.75 : tip) * wid / 2; w *= 1 + tooth * (Math.abs(((t * nt + 0.2) % 1) - 0.5) * 2 - 0.6); r.push([s * Math.max(w, 0), t * len]); } return r; };
    const A = side(-1), B = side(1), gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.beginPath(); [...A, ...B.reverse()].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill();
    g.save(); g.clip(); g.fillStyle = `rgba(10,25,5,${half})`; g.fillRect(0, 0, wid, len);
    g.globalAlpha = va; for (let i = 1; i <= nv; i++) { const t = i / (nv + 1); for (const s of [-1, 1]) line([[0, t * len * 0.9], [s * wid * 0.3, t * len * 0.9 + wid * 0.2], [s * wid * 0.55, t * len * 0.9 + wid * 0.42]], vw * 0.6, vein); }
    g.globalAlpha = Math.min(1, va * 1.5); line([[0, 0], [0, len * 0.96]], vw, vein); g.restore(); g.restore();
  };
  /** El biçimli yaprak: ortak noktadan çıkan loplar [açı°, boy, en]. */
  const palm = (cx, cy, lobes, o) => {
    const { c1, c2, vein, tooth = 0.12, nt = 7, peak = 0.5, tip = 0.8, vw = 0.013, stalk = 0.02, stalkC = '#8fae5a' } = o;
    line([[0, 0.01], [cx, cy]], stalk, stalkC);
    for (const [a, l, w] of lobes) leaf(cx, cy, a * Math.PI / 180, l, w, { c1, c2, vein, tooth, nt, peak, tip, vw: 0.001, va: 0, half: 0.07 });
    g.globalAlpha = 0.75; for (const [a, l, w] of lobes) { const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); line([[cx, cy], [cx + c * l * 0.86, cy + s * l * 0.86]], vw, vein);
      g.globalAlpha = 0.4; for (const k of [0.35, 0.55, 0.72]) for (const q of [-1, 1]) line([[cx + c * l * k, cy + s * l * k], [cx + c * l * (k + 0.16) - q * s * w * 0.32, cy + s * l * (k + 0.16) + q * c * w * 0.32]], vw * 0.55, vein); g.globalAlpha = 0.75; } g.globalAlpha = 1;
  };
  into(CELL.solid, () => { g.fillStyle = '#fff'; g.fillRect(-0.5, 0, 1, 1); });
  into(CELL.tomato, () => {
    const o = { c1: '#3d6a2b', c2: '#5e8f3b', vein: '#a4bd6b', tooth: 0.34, nt: 5, nv: 4 };
    line([[0, 0], [0.01, 0.35], [0, 0.72]], 0.024, '#7f9d4c');
    for (const [y, l, w] of [[0.17, 0.24, 0.13], [0.36, 0.37, 0.2], [0.57, 0.36, 0.19]]) for (const s of [-1, 1]) leaf(0, y + s * 0.015, Math.PI / 2 - s * 1.12, l, w, o);
    for (const y of [0.27, 0.47]) for (const s of [-1, 1]) leaf(0, y, Math.PI / 2 - s * 1.3, 0.13, 0.08, o);
    leaf(0, 0.64, Math.PI / 2, 0.35, 0.24, o);
  });
  into(CELL.lance, () => leaf(0, 0.01, Math.PI / 2, 0.97, 0.6, { c1: '#3a7030', c2: '#63a03f', vein: '#a5c772', nv: 6, peak: 0.4, tip: 1.25, vw: 0.022 }));
  into(CELL.eggplant, () => { line([[0, 0], [0, 0.2]], 0.035, '#77607a'); leaf(0, 0.1, Math.PI / 2, 0.88, 0.86, { c1: '#55794a', c2: '#769a60', vein: '#a48ba8', nv: 4, tooth: 0.2, nt: 4, peak: 0.36, tip: 0.9, vw: 0.026, va: 0.7 }); });
  into(CELL.melon, () => palm(0, 0.3, [[90, 0.68, 0.24], [48, 0.52, 0.2], [132, 0.52, 0.2], [2, 0.44, 0.2], [178, 0.44, 0.2], [-38, 0.3, 0.15], [218, 0.3, 0.15]], { c1: '#4f8240', c2: '#78a556', vein: '#c3d5a0', tooth: 0.42, nt: 3.5, peak: 0.6, tip: 0.6, vw: 0.016 }));
  into(CELL.strawberry, () => {
    line([[0, 0], [0.015, 0.25], [0, 0.5]], 0.028, '#8fa552'); const o = { c1: '#377029', c2: '#5fa03c', vein: '#94bd62', tooth: 0.16, nt: 9, nv: 5, peak: 0.55, tip: 0.55, vw: 0.013 };
    leaf(0, 0.48, Math.PI / 2 - 1.28, 0.46, 0.36, o); leaf(0, 0.48, Math.PI / 2 + 1.28, 0.46, 0.36, o); leaf(0, 0.49, Math.PI / 2, 0.5, 0.4, o);
  });
  into(CELL.carrot, () => {
    line([[0, 0], [0.012, 0.4], [0, 0.9]], 0.026, '#7ca548'); const o = { c1: '#4f8431', c2: '#7fb34c', vein: '#a9cc74', nv: 0, tooth: 0.75, peak: 0.45, tip: 0.8, half: 0.1, vw: 0.014, va: 0.4 };
    for (let i = 0; i < 6; i++) { const t = 0.3 + i * 0.112, l = 0.47 - i * 0.055; for (const s of [-1, 1]) leaf(0, t + s * 0.018, Math.PI / 2 - s * (1.12 - i * 0.06), l, 0.115, { ...o, nt: 6 - i * 0.4 }); }
    leaf(0, 0.84, Math.PI / 2, 0.15, 0.09, { ...o, nt: 3 });
  });
  into(CELL.cabbage, () => {
    leaf(0, 0.0, Math.PI / 2, 0.98, 0.95, { c1: '#b7d08f', c2: '#74a55c', vein: '#dfeabf', nv: 5, tooth: 0.05, nt: 13, peak: 0.58, tip: 0.5, vw: 0.036, va: 0.42, half: 0.03 });
    line([[0, 0], [0, 0.55]], 0.07, '#dfe9c2'); line([[0, 0.5], [0, 0.86]], 0.03, '#d3e2b2');
  });
  into(CELL.pumpkin, () => palm(0, 0.34, [[90, 0.63, 0.52], [38, 0.52, 0.44], [142, 0.52, 0.44], [-14, 0.42, 0.36], [194, 0.42, 0.36], [-56, 0.32, 0.26], [236, 0.32, 0.26]], { c1: '#467a33', c2: '#6f9f49', vein: '#c5d59a', tooth: 0.09, nt: 6, peak: 0.55, tip: 0.6, vw: 0.018 }));
  into(CELL.ear, () => {
    for (let i = 0; i < 11; i++) { const y = 0.03 + i * 0.052, s = i % 2 ? 1 : -1; for (const q of [s, -s * 0.6]) line([[q * 0.09, y + 0.06], [q * (0.2 + rnd() * 0.13), Math.min(0.985, y + 0.36 + rnd() * 0.1)]], 0.017, '#eacb82'); }
    for (let i = 0; i < 12; i++) { const y = 0.0 + i * 0.05; for (const s of [-1, 1]) leaf(s * 0.035, y + (s > 0 ? 0.025 : 0), Math.PI / 2 - s * 0.42, 0.17, 0.15, { c1: '#b98a37', c2: '#f0cf80', vein: '#fff0c0', nv: 0, half: 0.12, vw: 0.012 }); }
    leaf(0, 0.55, Math.PI / 2, 0.16, 0.12, { c1: '#c99a45', c2: '#f0cf80', nv: 0 });
  });
  into(CELL.fig, () => palm(0, 0.27, [[90, 0.71, 0.31], [40, 0.56, 0.27], [140, 0.56, 0.27], [-14, 0.4, 0.23], [194, 0.4, 0.23]], { c1: '#3a6a31', c2: '#5e9145', vein: '#b9cd86', tooth: 0.07, nt: 5, peak: 0.62, tip: 0.5, vw: 0.018, stalk: 0.03, stalkC: '#a3b66a' }));
  const spray = (twigs, n, fn, twigC) => { for (const [a, l, bx] of twigs) { const r = a * Math.PI / 180, bend = (rnd() - 0.5) * 0.25; const P = (t) => [bx * 0.4 + Math.cos(r + bend * t) * l * t, 0.01 + Math.sin(r + bend * t) * l * t];
    line([P(0), P(0.33), P(0.66), P(0.97)], 0.013, twigC); for (let i = 1; i <= n; i++) fn(P(i / n), r + bend, i / n, i); } };
  into(CELL.olive, () => spray([[90, 0.86, 0], [62, 0.86, 0.02], [118, 0.86, -0.02], [36, 0.62, 0.02], [144, 0.62, -0.02]], 8, (p, r, t) => { for (const s of [-1, 1]) { const sil = rnd() < 0.38;
    leaf(p[0], p[1], r + s * (0.75 - t * 0.45) + (rnd() - 0.5) * 0.25, 0.19 - t * 0.05, 0.052, { c1: sil ? '#94a383' : '#566f42', c2: sil ? '#b3bf9f' : '#7b935c', vein: '#dbe2c6', nv: 0, vw: 0.009, half: 0.16 }); } }, '#8b8468'));
  into(CELL.apple, () => spray([[90, 0.7, 0], [55, 0.7, 0.03], [125, 0.7, -0.03], [22, 0.4, 0.05], [158, 0.4, -0.05]], 4, (p, r, t, i) => { const s = i % 2 ? 1 : -1, b = rnd();
    leaf(p[0], p[1], r + s * (0.95 - t * 0.8), 0.27, 0.15, { c1: b < 0.5 ? '#48782f' : '#588a38', c2: b < 0.5 ? '#6da046' : '#85b657', vein: '#bfd890', nv: 4, tooth: 0.06, nt: 10, peak: 0.42, half: 0.14 }); if (t > 0.9) leaf(p[0], p[1], r - 0.5, 0.2, 0.12, { c1: '#5f9440', c2: '#8dbd5d', nv: 3 }); }, '#7d6246'));
  into(CELL.orange, () => spray([[90, 0.68, 0], [58, 0.7, 0.03], [122, 0.7, -0.03], [24, 0.42, 0.05], [156, 0.42, -0.05]], 4, (p, r, t, i) => { const s = i % 2 ? 1 : -1, b = rnd();
    leaf(p[0], p[1], r + s * (0.8 - t * 0.7), 0.3, 0.145, { c1: b < 0.6 ? '#25562a' : '#33692f', c2: b < 0.6 ? '#3f7a35' : '#5b9440', vein: '#a4c573', nv: 4, peak: 0.45, half: 0.2, vw: 0.014 }); if (t > 0.9) leaf(p[0], p[1], r + 0.45, 0.24, 0.12, { c1: '#3b7532', c2: '#6aa448', nv: 3 }); }, '#5d6a3a'));
  const flower = (x, y, r, n, w, c1, c2, eye, peak = 0.62) => { for (let i = 0; i < n; i++) leaf(x, y, i / n * TAU + 0.3, r, r * w, { c1, c2, vein: c1, nv: 0, vw: 0.004, half: 0.03, peak, tip: 0.55 }); g.fillStyle = eye; g.beginPath(); g.arc(x, y, r * 0.24, 0, TAU); g.fill(); };
  into(CELL.round, () => flower(0, 0.5, 0.47, 5, 0.95, '#f3ead8', '#ffffff', '#f0c33c'));
  into(CELL.star, () => { flower(0, 0.5, 0.47, 5, 0.5, '#efe6d0', '#ffffff', '#e9a92c', 0.35); });
  into(CELL.blossom, () => {
    line([[0, 0], [0.02, 0.4], [-0.02, 0.8]], 0.016, '#7d6246'); for (const [x, y, a] of [[0.05, 0.3, 0.6], [-0.05, 0.45, 2.6], [0.02, 0.7, 1.3]]) leaf(x, y, a, 0.24, 0.12, { c1: '#6b9a45', c2: '#9cc768', nv: 3 });
    for (const [x, y, r] of [[-0.24, 0.32, 0.15], [0.2, 0.26, 0.15], [0.02, 0.5, 0.17], [-0.26, 0.66, 0.15], [0.27, 0.62, 0.16], [0.02, 0.83, 0.14]]) flower(x, y, r, 5, 0.95, '#f3b6c4', '#fff3f2', '#e8c35a');
    g.fillStyle = '#e58ba3'; for (const [x, y] of [[-0.08, 0.2], [0.38, 0.42], [-0.4, 0.5], [0.2, 0.88], [-0.18, 0.9]]) { g.beginPath(); g.arc(x, y, 0.04, 0, TAU); g.fill(); }
  });
  into(CELL.melonSkin, () => { // u çevre, v kutuptan kutba
    g.fillStyle = '#9cc169'; g.fillRect(-0.5, 0, 1, 1); g.globalAlpha = 0.35; for (let i = 0; i < 260; i++) line([[rnd() - 0.5, rnd()], [rnd() - 0.5, rnd()]].map((p, j, a) => (j ? [a[0][0] + (rnd() - 0.5) * 0.05, a[0][1] + 0.05] : p)), 0.008, rnd() < 0.5 ? '#6f9b46' : '#c0d98c'); g.globalAlpha = 1;
    for (let s = 0; s < 4; s++) { const x0 = -0.5 + (s + 0.5) / 4; for (let i = 0; i < 44; i++) { const y = i / 43, w = 0.075 * (0.55 + 0.6 * rnd()) * (0.6 + 0.4 * Math.sin(y * Math.PI)); g.fillStyle = rnd() < 0.5 ? '#2c5426' : '#346330'; g.beginPath(); g.ellipse(x0 + (rnd() - 0.5) * 0.035, y, w, 0.03, (rnd() - 0.5) * 0.9, 0, TAU); g.fill(); } }
  });
  into(CELL.berrySkin, () => { g.fillStyle = '#d8232a'; g.fillRect(-0.5, 0, 1, 1); for (let r = 0; r < 8; r++) for (let i = 0; i < 7; i++) { const x = -0.5 + (i + 0.25 + (r % 2) * 0.5) / 7, y = (r + 0.5) / 8; g.fillStyle = '#8f1218'; g.beginPath(); g.ellipse(x, y, 0.03, 0.034, 0, 0, TAU); g.fill(); g.fillStyle = '#f3d06a'; g.beginPath(); g.ellipse(x, y + 0.004, 0.017, 0.022, 0, 0, TAU); g.fill(); } });
  into(CELL.bark, () => { g.fillStyle = '#d9d2c6'; g.fillRect(-0.5, 0, 1, 1); for (let i = 0; i < 230; i++) { const x = rnd() - 0.5, y = rnd(), l = 0.06 + rnd() * 0.22, d = (rnd() - 0.5) * 0.05; g.globalAlpha = 0.5; line([[x, y], [x + d, y + l * 0.5], [x + d * 0.4, y + l]], 0.006 + rnd() * 0.014, rnd() < 0.6 ? '#8d8272' : '#fffaf0'); } g.globalAlpha = 1; });
  // Saydam piksellere hücre ortalama rengini yay (mip kararması olmasın), DataTexture'a aktar.
  const W = cv.width, H = cv.height, img = g.getImageData(0, 0, W, H).data, out = new Uint8Array(img.length);
  for (let cell = 0; cell < AC * AR; cell++) {
    const X = (cell % AC) * PX, Y = Math.floor(cell / AC) * PX; let r = 0, gg = 0, b = 0, n = 1e-6;
    for (let y = Y; y < Y + PX; y += 2) for (let x = X; x < X + PX; x += 2) { const i = (y * W + x) * 4, a = img[i + 3]; if (a > 200) { r += img[i]; gg += img[i + 1]; b += img[i + 2]; n++; } }
    r /= n; gg /= n; b /= n;
    for (let y = Y; y < Y + PX; y++) for (let x = X; x < X + PX; x++) { const i = (y * W + x) * 4, a = img[i + 3], k = a > 120 ? 1 : a / 120; out[i] = r + (img[i] - r) * k; out[i + 1] = gg + (img[i + 1] - gg) * k; out[i + 2] = b + (img[i + 2] - b) * k; out[i + 3] = a; }
  }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

// ---- Shader: tür kodu aPivot.w = K + açı kesri. K değerleri: ----------------------------------------
const K = { stem: 0, leaf: 1, fruit: 2, flower: 3, inert: 4, ball: 5, bug: 6, appleLeaf: 7, figLeaf: 8, blossom: 9, oliveLeaf: 10, marker: 11, grain: 12, orangeLeaf: 13 };
const CROP_VERT = /* glsl */`
attribute vec4 aPivot;
#ifdef USE_INSTANCING
attribute vec4 aCond; attribute vec3 aMisc;      // aCond: solma, zararlı, ölü, olgunluk | aMisc: sallanma, meyve ölçeği, çiçek ölçeği
#define CND aCond
#define MSC aMisc
#else
#define CND vec4(0.0, 0.0, 0.0, 1.0)
#define MSC vec3(0.0, 1.0, 1.0)
#endif
uniform float uSeason;
float cKind, cRad; vec4 cTint;
vec3 cropDeform(vec3 p){
  cKind = floor(aPivot.w); float yaw = (fract(aPivot.w) - 0.05) / 0.9 * 6.2831853; vec3 pv = aPivot.xyz, rel = p - pv;
  float h = dot(pv, vec3(12.99, 78.23, 37.72)), hi = 0.0;
#ifdef USE_INSTANCING
  hi = instanceMatrix[3].x * 1.37 + instanceMatrix[3].z * 2.71;
#endif
  h = fract(sin(h + hi) * 4375.85);
  float wilt = CND.x, dead = CND.z, k = 1.0, yel = 0.0, aut = 0.0, y0 = p.y;
  bool tree = cKind > 6.5 && cKind < 8.5 || cKind == 10.0 || cKind == 13.0;
  bool leaf = tree || cKind == 1.0 || cKind == 12.0;
  if (leaf) {
    float ang = wilt * (0.5 + 0.7 * h) + dead * (0.6 + 0.5 * h), c = cos(ang), s = sin(ang);
    vec2 d = vec2(cos(yaw), sin(yaw)); float f = dot(rel.xz, d); vec2 sd = rel.xz - d * f; float ry = rel.y;
    rel = vec3(0.0, ry * c - f * s, 0.0); rel.xz = d * (f * c + ry * s) + sd * (1.0 - 0.2 * wilt - 0.3 * dead);
    yel = clamp(wilt * 1.75 - h * 0.7, 0.0, 1.0); k = 1.0 - 0.1 * dead;
    if (tree) k *= 1.0 - 0.45 * wilt * h;
    if (cKind == 7.0 || cKind == 8.0) {        // yaprak döken ağaç: tomurcuk, sararma, dökülme
      float up = mix(0.3, 1.0, smoothstep(h * 0.2, 0.3 + h * 0.3, uSeason)), fall = smoothstep(2.5 + h * 0.4, 2.62 + h * 0.42, uSeason);
      k *= uSeason < 2.0 ? up : max(1.0 - fall, smoothstep(3.8, 4.0, uSeason) * 0.3);
      aut = smoothstep(2.0 + h * 0.4, 2.35 + h * 0.45, uSeason) * step(uSeason, 3.5);
    }
  } else if (cKind == 2.0 || cKind == 5.0) k = MSC.y * (1.0 - 0.5 * dead);
  else if (cKind == 3.0) k = smoothstep(h * 0.75, h * 0.75 + 0.25, MSC.z) * (1.0 - dead);
  else if (cKind == 6.0) k = smoothstep(0.3, 0.45, CND.y) * (1.0 - dead);
  else if (cKind == 9.0) k = smoothstep(0.0, 0.1 + h * 0.1, uSeason) * (1.0 - smoothstep(0.5 + h * 0.25, 0.62 + h * 0.3, uSeason));
  else if (cKind == 11.0) k = MSC.y;
  p = pv + rel * k; cRad = normal.z * k;
  if (cKind != 4.0 && cKind != 11.0) { p.y *= 1.0 - 0.45 * dead; p.xz += vec2(cos(hi * 5.0), sin(hi * 5.0)) * p.y * 0.35 * dead; }
  if (leaf) p.y = max(p.y, min(y0, 0.015 + 0.02 * h));
  p.xz += MSC.x * vec2(sin(uTime * 34.0 + hi), cos(uTime * 29.0 + hi)) * max(p.y, 0.0) * 0.14;
  cTint = vec4(yel, dead, aut, h); return p;
}`;
const WIND_COPY = /* glsl */`
  { vec3 wp0 = (fmM * vec4(transformed, 1.0)).xyz; float ws = length(uWind); float ph = dot(wp0.xz, vec2(0.35, 0.27));
    float g = sin(uTime * (1.1 + ws * 0.5) + ph) * 0.6 + sin(uTime * 2.7 + ph * 2.3) * 0.25 + 0.35; float flt = sin(uTime * 6.0 + wp0.x * 5.0 + wp0.z * 4.0) * 0.12;
    vec3 off = vec3(uWind.x, 0.0, uWind.y) * (g + flt) * aSway * 0.175; off.y = -dot(off.xz, off.xz) * 0.35; transformed += inverse(mat3(fmM)) * off; }`;
const MIP_ALPHA = /* glsl */`float mipL; { vec2 tx = vMapUv * vec2(1280.0, 1024.0); vec2 ddx = dFdx(tx), ddy = dFdy(tx); mipL = max(0.0, 0.5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-6))); diffuseColor.a *= 1.0 + mipL * 0.3; }`;

function extendCrop(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('attribute float aSway;', 'attribute float aSway;\nvarying vec4 vTint; varying vec4 vKnd; varying vec2 vCnd;' + CROP_VERT)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  if (floor(aPivot.w) == 5.0) objectNormal = vec3(0.0, normal.y, 0.25);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = cropDeform(transformed);')
    .replace('vWNrm = normalize(mat3(fmM) * objectNormal);', `vWNrm = normalize(mat3(fmM) * objectNormal);
  vTint = cTint; vCnd = CND.yw; vKnd = vec4(normal.xy, cKind, 0.0);
  if (cKind == 5.0) { float rr = cRad * length(fmM[1].xyz); mvPosition.xy += normal.xy * rr; mvPosition.z += rr * 0.35; gl_Position = projectionMatrix * mvPosition; vWPos.y += normal.y * rr; }`);
  sh.fragmentShader = sh.fragmentShader
    .replace('varying vec3 vWPos;', 'varying vec4 vTint; varying vec4 vKnd; varying vec2 vCnd;\nfloat cLeaf = 0.0, cGloss = 0.0;\nvarying vec3 vWPos;')
    .replace('#include <color_fragment>', `#include <color_fragment>
  { float kd = floor(vKnd.z + 0.5); bool tree = (kd > 6.5 && kd < 8.5) || kd == 10.0 || kd == 13.0; cLeaf = (tree || kd == 1.0 || kd == 12.0) ? 1.0 : (kd == 3.0 || kd == 9.0) ? 0.6 : 0.0;
    ${MIP_ALPHA}
    if (cLeaf > 0.0) { vec2 lc = fract(vMapUv * vec2(5.0, 4.0)); lc = min(lc, 1.0 - lc); if (min(lc.x, lc.y) < min(0.012 + exp2(mipL) * 0.004, 0.1)) diffuseColor.a = 0.0; }
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    if (kd == 5.0) { float r = length(vKnd.xy); diffuseColor.a = 1.0 - r * 0.5; diffuseColor.rgb *= 0.86 + 0.28 * vnoise(vWPos.xy * 38.0 + vWPos.z * 31.0); }
    if (kd == 10.0 && !gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.42, 0.29), 0.45);
    if (kd == 2.0 || kd == 5.0 || kd == 12.0) { diffuseColor.rgb = mix(vec3(0.27, 0.42, 0.1) * (0.45 + lum * 1.5), diffuseColor.rgb, vCnd.y); cGloss = kd == 12.0 ? 0.0 : 1.0; }
    if (kd == 13.0) cGloss = 0.35;
    if (cLeaf > 0.9 || kd == 0.0) {
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.62, 0.33, 0.045), vec3(0.42, 0.12, 0.03), smoothstep(0.35, 0.9, vTint.w)) * (0.5 + lum * 2.6), vTint.z * 0.88);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.47, 0.12) * (0.4 + lum * 3.2), vTint.x * 0.85);
    }
    if (kd == 1.0 && vCnd.x > 0.05) {          // yenik delikler, kahverengi lekeler, yaprak bitleri
      float ps = smoothstep(0.12, 0.75, vCnd.x), n = vnoise(vMapUv * 46.0 + vTint.w * 31.0) * 0.78 + vnoise(vMapUv * 120.0 + 9.0) * 0.22, th = 0.92 - ps * 0.24;
      if (n > th) diffuseColor.a = 0.0; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.2, 0.06), smoothstep(th - 0.13, th - 0.02, n) * 0.85);
      vec2 q = vMapUv * vec2(150.0, 120.0) + vTint.w * 7.0, id = floor(q); float r1 = hash12(id);
      if (r1 < ps * 0.17) { vec2 o = fract(q) - 0.5 - (hash22(id) - 0.5) * 0.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.022, 0.012), 1.0 - smoothstep(0.2, 0.3, length(o * vec2(1.0, 1.5)))); }
    }
    if (kd != 4.0 && kd != 11.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.27, 0.13) * (0.4 + lum * 2.6) * (0.7 + 0.6 * vTint.w), vTint.y * 0.95);
    // Kamera ile oyuncu arasına giren tacı seyrelt
    if (vWPos.y > 3.7) { vec3 pa = uPlayer + vec3(0.0, 1.2, 0.0) - cameraPosition, wa = vWPos - cameraPosition; float t = clamp(dot(wa, pa) / max(dot(pa, pa), 1e-3), 0.0, 1.0);
      float fade = min(smoothstep(0.5, 1.2, length(wa - pa * t) + step(0.96, t) * 9.0), smoothstep(0.5, 1.5, length(wa)));
      if (fade < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.001) discard; }
  }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.36, cGloss * (1.0 - vTint.y));')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); { vec3 vd = normalize(vViewPosition); normal = normalize(normal + vd * max(0.0, 0.3 - dot(normal, vd)) * step(0.01, cLeaf)); } if (vKnd.z > 4.5 && vKnd.z < 5.5) normal = vec3(vKnd.xy, sqrt(max(0.0, 1.0 - dot(vKnd.xy, vKnd.xy))));')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.specularColor *= 1.0 - 0.5 * step(0.01, cLeaf); material.specularF90 *= 1.0 - 0.85 * step(0.01, cLeaf);')
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_Leaf(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial material, inout ReflectedLight rl){
  RE_Direct_Physical(dl, gp, gn, gv, gc, material, rl);
  float b = saturate(dot(-gn, dl.direction)), vd = pow(saturate(dot(gv, -dl.direction)), 3.0);
  rl.directDiffuse += dl.color * material.diffuseColor * RECIPROCAL_PI * vec3(1.2, 1.25, 0.42) * (b * 0.7 + vd * 0.8) * cLeaf;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`)
    .replace('#include <opaque_fragment>', `if (cGloss > 0.0) { vec3 wn = inverseTransformDirection(normal, viewMatrix), vv = normalize(cameraPosition - vWPos), rf = reflect(-vv, wn);
    float fr = 0.04 + 0.5 * pow(1.0 - saturate(dot(vv, wn)), 4.0); outgoingLight += mix(uHorizon * 0.5, mix(uHorizon, uZenith, saturate(rf.y)), smoothstep(-0.2, 0.3, rf.y)) * fr * cGloss * 0.5 * (1.0 - vTint.y); }
#include <opaque_fragment>`);
}
/** Gölge geçişi: aynı şekil bozma + yaprak saydamlığı. */
function cropDepthMaterial(tex) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    for (const k of ['uTime', 'uWind', 'uSeason']) sh.uniforms[k] = env[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind; attribute float aSway; varying vec3 vBl;' + CROP_VERT)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = cropDeform(transformed);')
      .replace('#include <project_vertex>', `
#ifdef USE_INSTANCING
  mat4 fmM = modelMatrix * instanceMatrix;
#else
  mat4 fmM = modelMatrix;
#endif
${WIND_COPY}
#include <project_vertex>
  vBl = vec3(0.0); if (cKind == 5.0) { float rr = cRad * length(fmM[1].xyz); mvPosition.xy += normal.xy * rr; mvPosition.z -= rr; gl_Position = projectionMatrix * mvPosition; vBl = vec3(normal.xy, 1.0); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBl;')
      .replace('#include <alphatest_fragment>', `${MIP_ALPHA} if (vBl.z > 0.5) diffuseColor.a = 1.0 - length(vBl.xy) * 0.5;\n#include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => 'crop-depth'; return m;
}

// ---- Geometri kurucu -------------------------------------------------------------------------------
class Build {
  constructor({ H = 1, sway = 0.3, tip = 0.15, pow = 1.3, ao = 0.45, aoH = 0 } = {}) { this.o = { H, sway, tip, pow, ao, aoH: aoH || H * 0.5 }; this.P = []; this.N = []; this.C = []; this.U = []; this.S = []; this.V = []; this.I = []; }
  get n() { return this.P.length / 3; }
  sw(y) { const o = this.o; return Math.pow(clamp(y / o.H, 0, 1), o.pow) * o.sway; }
  ao(y) { const o = this.o; return 1 - o.ao * (1 - smoothstep(0, o.aoH, y)); }
  vtx(x, y, z, nx, ny, nz, c, uv, sway, pv, kind, yaw = 0, ao = true) {
    const a = ao ? this.ao(y) : 1; this.P.push(x, y, z); this.N.push(nx, ny, nz); this.C.push(c[0] * a, c[1] * a, c[2] * a); this.U.push(uv[0], uv[1]); this.S.push(sway);
    this.V.push(pv[0], pv[1], pv[2], kind + 0.05 + 0.9 * (((yaw / TAU) % 1 + 1) % 1)); return this.n - 1;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  /** Yaprak şeridi: dip noktası, yatay yön (yaw), yükseliş açısı (pitch), aşağı kıvrım (curve), oluk (cup). */
  leaf({ at, yaw = 0, pitch = 0.5, len, wid, cell, segs = 2, curve = 0.8, cup = 0.2, roll = 0, col = [1, 1, 1], tipCol = null, kind = K.leaf, soft = 0.55, c0 = [0, 0, 0], pv = null, tipSway = 1 }) {
    const dx = Math.cos(yaw), dz = Math.sin(yaw), sx = -dz, sz = dx, cols = cup ? [-1, 0, 1] : [-1, 1], base = this.n, nc = cols.length, cr = Math.cos(roll), sr = Math.sin(roll); pv = pv || at;
    let x = at[0], y = at[1], z = at[2], a = pitch; const sb = this.sw(pv[1]);
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, ca = Math.cos(a), sa = Math.sin(a), n0 = [-dx * sa, ca, -dz * sa], w = wid / 2, c = tipCol ? mixc(col, tipCol, t) : col;
      for (const q of cols) {
        const h = Math.abs(q) * cup * w + q * sr * w, l = q * w * cr, px = x + sx * l + n0[0] * h, py = y + n0[1] * h, pz = z + sz * l + n0[2] * h;
        let nx = n0[0] - sx * q * cup * 0.8, ny = n0[1], nz = n0[2] - sz * q * cup * 0.8, ox = px - c0[0], oy = py - c0[1] + 0.12, oz = pz - c0[2]; const ol = Math.hypot(ox, oy, oz) || 1;
        nx = lerp(nx, ox / ol, soft); ny = lerp(ny, Math.max(0.15, oy / ol), soft); nz = lerp(nz, oz / ol, soft); const nl = Math.hypot(nx, ny, nz) || 1;
        this.vtx(px, py, pz, nx / nl, ny / nl, nz / nl, c, cellUV(cell, 0.5 + 0.5 * q, t), sb + this.o.tip * Math.pow(t, 1.5) * tipSway, pv, kind, yaw);
      }
      const st = len / segs, am = a - curve / segs * 0.5; x += dx * Math.cos(am) * st; y += Math.sin(am) * st; z += dz * Math.cos(am) * st; a -= curve / segs;
    }
    for (let k = 0; k < segs; k++) for (let j = 0; j < nc - 1; j++) { const A = base + k * nc + j; this.tri(A, A + 1, A + nc); this.tri(A + 1, A + nc + 1, A + nc); }
    return this;
  }
  /** Boru: noktalar + yarıçaplar. fixed: rüzgârdan etkilenmez. */
  tube(pts, rad, sides, col, { kind = K.stem, bark = 0, fixed = false, pv = null, ph = 0, ao = true } = {}) {
    const base = this.n, m = pts.length, ring = bark ? sides + 1 : sides, up = Math.abs(pts[m - 1][1] - pts[0][1]) > 0.7 * Math.hypot(pts[m - 1][0] - pts[0][0], pts[m - 1][2] - pts[0][2]) ? [1, 0, 0] : [0, 1, 0]; let lenAcc = 0;
    for (let k = 0; k < m; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(m - 1, k + 1)], p = pts[k]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const d = up[0] * tx + up[1] * ty + up[2] * tz; let ux = up[0] - tx * d, uy = up[1] - ty * d, uz = up[2] - tz * d; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux; if (k) lenAcc += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]);
      const r = Array.isArray(rad) ? rad[k] : rad, c = Array.isArray(col[0]) ? col[k] : col;
      for (let i = 0; i < ring; i++) { const an = i / sides * TAU + ph, ca = Math.cos(an), sa = Math.sin(an), nx = ux * ca + vx * sa, ny = uy * ca + vy * sa, nz = uz * ca + vz * sa;
        this.vtx(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny, nz, c, bark ? cellUV(CELL.bark, i / sides, 0.5 + 0.5 * Math.sin(lenAcc * bark)) : cellUV(0, 0.5, 0.5), fixed ? 0 : pv ? this.sw(pv[1]) : this.sw(p[1]), pv || p, kind, 0, ao); }
    }
    for (let k = 0; k < m - 1; k++) for (let i = 0; i < sides; i++) { const A = base + k * ring + i, B = base + k * ring + (bark ? i + 1 : (i + 1) % sides), C = A + ring, D = B + ring; const r1 = Array.isArray(rad) ? rad[k + 1] : rad; this.tri(A, B, C); if (r1 > 1e-4) this.tri(B, D, C); }
    return this;
  }
  /** Dönel cisim: prof [[r,y]…] aşağıdan yukarı. rot Euler, at taşıma, rib(a,t) yarıçap çarpanı, bend yana eğim. */
  rev({ prof, lon = 8, at = [0, 0, 0], rot = null, s = 1, col = [1, 1, 1], rib = null, uv = null, kind = K.fruit, pv = null, bend = 0, fixed = false, ao = false }) {
    const base = this.n, ring = uv ? lon + 1 : lon, m = prof.length, sc = Array.isArray(s) ? s : [s, s, s], q = rot && new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), v = new THREE.Vector3(), pos = []; pv = pv || at;
    const y0 = prof[0][1], y1 = prof[m - 1][1];
    for (let k = 0; k < m; k++) for (let i = 0; i < ring; i++) {
      const a = i / lon * TAU, t = (prof[k][1] - y0) / (y1 - y0 || 1), r = prof[k][0] * (rib ? rib(a, t) : 1); v.set((Math.cos(a) * r + bend * (1 - t) * (1 - t)) * sc[0], prof[k][1] * sc[1], Math.sin(a) * r * sc[2]); if (q) v.applyQuaternion(q);
      pos.push([v.x + at[0], v.y + at[1], v.z + at[2]]);
    }
    const nr = pos.map(() => [0, 0, 0]), w = (k, i) => k * ring + (uv ? i : i % lon), tris = [];
    const add = (A, B, C) => { const [a, b, c] = [pos[A], pos[B], pos[C]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const j of [A, B, C]) for (let e = 0; e < 3; e++) nr[j][e] += n[e]; tris.push([A, B, C]); };
    for (let k = 0; k < m - 1; k++) for (let i = 0; i < lon; i++) { const A = w(k, i), B = w(k, i + 1), C = w(k + 1, i), D = w(k + 1, i + 1); if (Math.abs(prof[k][0]) > 1e-5) add(A, C, B); if (Math.abs(prof[k + 1][0]) > 1e-5) add(B, C, D); }
    for (let k = 0; k < m; k++) { if (uv) { const A = k * ring, B = A + lon; for (let e = 0; e < 3; e++) nr[A][e] = nr[B][e] = nr[A][e] + nr[B][e]; }
      if (Math.abs(prof[k][0]) < 1e-5) { const z = [0, 0, 0]; for (let i = 0; i < ring; i++) for (let e = 0; e < 3; e++) z[e] += nr[k * ring + i][e]; for (let i = 0; i < ring; i++) nr[k * ring + i] = z; } }
    const sway = fixed ? 0 : this.sw(pv[1]);
    pos.forEach((p, j) => { const k = Math.floor(j / ring), i = j % ring, t = (prof[k][1] - y0) / (y1 - y0 || 1), a = i / lon * TAU, n = nr[j], l = Math.hypot(...n) || 1; this.vtx(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, typeof col === 'function' ? col(t, a) : col, uv ? uv(i / lon, t) : cellUV(0, 0.5, 0.5), sway, pv, kind, 0, ao); });
    for (const [A, B, C] of tris) this.tri(base + A, base + B, base + C); return this;
  }
  /** Kameraya dönük küre (2 üçgen, normal parça gölgelendiricide). */
  ball(c, r, col, pv = [c[0], c[1] + r, c[2]]) {
    const b = this.n, s = this.sw(pv[1]); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.vtx(c[0], c[1], c[2], x, y, r, col, cellUV(0, 0.5, 0.5), s, pv, K.ball, 0, false); this.tri(b, b + 1, b + 2); this.tri(b + 1, b + 3, b + 2); return this;
  }
  /** Düz kart (çiçek, çanak): merkez, bakış yönü. */
  card(c, nrm, size, cell, col = [1, 1, 1], kind = K.flower, pv = c, spin = 0) {
    const n = new THREE.Vector3(...nrm).normalize(), u = new THREE.Vector3(Math.cos(spin), 0.01, Math.sin(spin)).cross(n).normalize(), v = new THREE.Vector3().crossVectors(n, u), b = this.n, h = size / 2, s = this.sw(pv[1]);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.vtx(c[0] + (u.x * x + v.x * y) * h, c[1] + (u.y * x + v.y * y) * h, c[2] + (u.z * x + v.z * y) * h, n.x, n.y, n.z, col, cellUV(cell, 0.5 + x / 2, 0.5 + y / 2), s, pv, kind, 0, false);
    this.tri(b, b + 1, b + 2); this.tri(b + 1, b + 3, b + 2); return this;
  }
  /** Tırtıl: üç boğum, zararlı > 0.3 iken görünür. */
  bug(x, y, z, yaw) {
    const cs = [L(0x9ab33a), L(0xb9cc4e), L(0x3a2f1c)], O = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]], F = [[0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0], [1, 5, 0], [2, 5, 1], [3, 5, 2], [0, 5, 3]], s = this.sw(y);
    for (let i = 0; i < 3; i++) { const cx = x + Math.cos(yaw) * (i - 1) * 0.026, cz = z + Math.sin(yaw) * (i - 1) * 0.026, cy = y + (i === 1 ? 0.012 : 0), r = i === 2 ? 0.013 : 0.017, b = this.n; for (const o of O) this.vtx(cx + o[0] * r, cy + o[1] * r, cz + o[2] * r, o[0], o[1], o[2], cs[i], cellUV(0, 0.5, 0.5), s, [x, y, z], K.bug, 0, false); for (const f of F) this.tri(b + f[0], b + f[1], b + f[2]); }
    return this;
  }
  /** Ağaç yaprak kümesi: B dip, G büyüme yönü, N yüz normali. */
  cluster(B, G, N, len, wid, cell, col, kind, nrm, bend = 0.25) {
    const S = new THREE.Vector3().crossVectors(N, G).normalize(), n = new THREE.Vector3().crossVectors(G, S).normalize(), b = this.n, yaw = Math.atan2(G.z, G.x), pv = [B.x, B.y, B.z], sb = this.sw(B.y);
    for (let k = 0; k <= 2; k++) { const t = k / 2, d = -bend * t * t * len; for (const q of [-1, 1]) { const px = B.x + G.x * len * t + S.x * q * wid / 2 + n.x * d, py = B.y + G.y * len * t + S.y * q * wid / 2 + n.y * d, pz = B.z + G.z * len * t + S.z * q * wid / 2 + n.z * d; const o = nrm(px, py, pz), c = col(px, py, pz); this.vtx(px, py, pz, o[0], o[1], o[2], c, cellUV(cell, 0.5 + q / 2, t), sb + this.o.tip * t, pv, kind, yaw, false); } }
    for (let k = 0; k < 2; k++) { const A = b + k * 2; this.tri(A, A + 1, A + 2); this.tri(A + 1, A + 3, A + 2); } return this;
  }
  done() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
    f('position', this.P, 3); f('normal', this.N, 3); f('color', this.C, 3); f('uv', this.U, 2); f('aSway', this.S, 1); f('aPivot', this.V, 4); g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}

// ---- Ekin geometrileri. lvl 2 = genç, 4 = çiçekli/meyveli (3. ve 4. evre aynı geometriyi paylaşır) -------
const GREEN = L(0x6f9440), W = [1, 1, 1], vary = (r, a = 0.16) => { const k = 1 - a / 2 + r() * a, h = (r() - 0.5) * a; return [k + h, k, k - h * 0.6]; };
const PROF = {
  egg: [[0, -0.5], [0.4, -0.38], [0.5, -0.08], [0.34, 0.24], [0, 0.42]],
  pepper: [[0, -1], [0.5, -0.62], [0.95, -0.15], [0, 0.04]],
  berry: [[0, -1], [0.52, -0.66], [0.9, -0.16], [0, 0.1]],
  carrot: [[0.62, -0.7], [0.95, -0.22], [0.8, 0.1], [0.3, 0.2]],
  onion: [[0.55, -0.5], [1, -0.05], [0.86, 0.32], [0.24, 0.72], [0.12, 1.05]],
  sph: (n) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + i / n * Math.PI; return [i % n ? Math.cos(a) : 0, Math.sin(a)]; }),
};
const melonUV = (u, t) => cellUV(CELL.melonSkin, (u * 2) % 1.0001, t);
const pumpkinRib = (a) => 0.86 + 0.14 * Math.pow(Math.abs(Math.cos(a * 5)), 0.7);
const PLANTS = {
  tomato(r, lvl) {
    const big = lvl > 2, H = big ? 1.18 : 0.62, b = new Build({ H: 1.25, sway: 0.2, tip: 0.2, aoH: 0.4 });
    b.tube([[0.05, -0.1, 0.02], [0.0, big ? 1.42 : 1.0, -0.02]], [0.017, 0.012], 4, L(0xb79a6a), { kind: K.inert, bark: 3, fixed: true });
    const S = (t) => [0.05 * (1 - t) + Math.cos(t * 7) * 0.028, t * H, 0.02 + Math.sin(t * 7) * 0.028]; b.tube([0, 0.34, 0.67, 1].map(S), [0.015, 0.012, 0.009, 0.004], 3, GREEN);
    const n = big ? 16 : 9; for (let i = 0; i < n; i++) { const t = 0.12 + 0.88 * i / (n - 1), l = (big ? 0.46 : 0.36) * (0.62 + 0.55 * Math.sin(t * 2.5)); b.leaf({ at: S(t), yaw: i * GOLD + r() * 0.5, pitch: 0.3 + t * 0.75, len: l, wid: l * 0.95, cell: CELL.tomato, curve: 1.15, cup: i % 4 ? 0 : 0.18, roll: (r() - 0.5) * 0.4, col: vary(r), c0: [0, H * 0.45, 0] }); }
    if (big) for (let k = 0; k < 3; k++) {
      const a = k * 2.2 + 0.6, y = 0.36 + k * 0.27, q = S(y / H), e = [q[0] + Math.cos(a) * 0.15, y - 0.03, q[2] + Math.sin(a) * 0.15]; b.tube([q, e], [0.007, 0.005], 3, GREEN);
      for (let j = 0; j < 5; j++) { const rr = 0.046 - j * 0.0022, an = j * 2.3 + k, c = [e[0] + Math.cos(an) * 0.045, e[1] - 0.045 - j * 0.026, e[2] + Math.sin(an) * 0.045]; b.ball(c, rr, mixc(L(0xd0261a), L(0xe8551f), r() * 0.7)); if (j < 4) b.card([c[0], c[1] + rr * 0.98, c[2]], [Math.cos(an) * 0.35, 1, Math.sin(an) * 0.35], rr * 1.7, CELL.star, L(0x4f8a33), K.fruit, [c[0], c[1] + rr, c[2]], an); }
      b.card([q[0] + Math.cos(a + 1.6) * 0.13, y + 0.2, q[2] + Math.sin(a + 1.6) * 0.13], [Math.cos(a + 1.6), 0.3, Math.sin(a + 1.6)], 0.07, CELL.star, L(0xffd42e));
    }
    return b.bug(0.13, H * 0.55, 0.05, 1);
  },
  pepper(r, lvl) {
    const big = lvl > 2, H = big ? 0.64 : 0.38, b = new Build({ H: 0.7, sway: 0.13, tip: 0.1, aoH: 0.35 }), F = [0, H * 0.4, 0]; b.tube([[0, -0.05, 0], F], [0.014, 0.011], 3, GREEN);
    const br = big ? 3 : 2, tips = []; for (let i = 0; i < br; i++) { const a = i / br * TAU + 0.4, e = [Math.cos(a) * 0.15, H * 0.86, Math.sin(a) * 0.15]; tips.push(e); b.tube([F, e], [0.01, 0.005], 3, GREEN); }
    const n = big ? 19 : 9; for (let i = 0; i < n; i++) { const a = i * GOLD, t = (i + 0.5) / n, rad = 0.04 + 0.15 * Math.sin(t * 2.7), l = (big ? 0.27 : 0.2) * (0.8 + r() * 0.4); b.leaf({ at: [Math.cos(a) * rad, H * (0.3 + t * 0.7), Math.sin(a) * rad], yaw: a + (r() - 0.5) * 0.7, pitch: 0.15 + t * 0.6, len: l, wid: l * 0.75, cell: CELL.lance, curve: 1.0, cup: 0, roll: (r() - 0.5) * 0.7, col: vary(r, 0.24), c0: [0, H * 0.5, 0] }); }
    if (big) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.2, rd = 0.2 + (i % 2) * 0.03, y = H * (0.52 + 0.13 * (i % 3)), c = i % 5 < 3 ? L(0xc9201a) : L(0x4e8f2a), at = [Math.cos(a) * rd, y, Math.sin(a) * rd]; b.rev({ prof: PROF.pepper, lon: 5, s: [0.031, 0.21, 0.031], bend: 0.9, at, rot: [(r() - 0.5) * 0.5, a, (r() - 0.5) * 0.4], col: (t) => (t > 0.97 ? L(0x4e7a2c) : mul(c, 0.8 + 0.35 * t)) }); }
    if (big) for (let i = 0; i < 2; i++) b.card([Math.cos(i * 3 + 1) * 0.17, H * 0.9, Math.sin(i * 3 + 1) * 0.17], [Math.cos(i * 3 + 1), 0.5, Math.sin(i * 3 + 1)], 0.055, CELL.round);
    return b.bug(0.12, H * 0.8, 0.05, 2);
  },
  eggplant(r, lvl) {
    const big = lvl > 2, H = big ? 0.74 : 0.42, b = new Build({ H: 0.8, sway: 0.13, tip: 0.12, aoH: 0.4 }), st = L(0x6b5a62); b.tube([[0, -0.05, 0], [0.01, H * 0.5, 0], [0, H * 0.92, 0.01]], [0.018, 0.014, 0.006], 3, [st, st, L(0x7f9a5c)]);
    const n = big ? 11 : 6; for (let i = 0; i < n; i++) { const a = i * GOLD, t = (i + 0.6) / n, l = (big ? 0.34 : 0.26) * (0.85 + 0.3 * Math.sin(t * 3)); b.leaf({ at: [Math.cos(a) * 0.03, H * (0.28 + t * 0.7), Math.sin(a) * 0.03], yaw: a + (r() - 0.5) * 0.4, pitch: 0.2 + t * 0.75, len: l, wid: l * 0.84, cell: CELL.eggplant, curve: 0.95, cup: i % 2 ? 0 : 0.14, roll: (r() - 0.5) * 0.4, col: vary(r), c0: [0, H * 0.5, 0] }); }
    const P = L(0x3a1846), P2 = L(0x5a2a68); if (big) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.9, rd = 0.17, y = H * (0.62 - 0.07 * i), at = [Math.cos(a) * rd, y, Math.sin(a) * rd]; b.tube([[0, y + 0.05, 0], at], 0.007, 3, st);
      b.rev({ prof: [[0, -1], [0.72, -0.86], [1, -0.55], [0.62, -0.12], [0, 0.03]], lon: 6, s: [0.056, 0.25, 0.056], bend: 0.35, at, rot: [(r() - 0.5) * 0.4, a, (r() - 0.5) * 0.3], col: (t) => (t > 0.95 ? L(0x5f8f3e) : t > 0.8 ? mixc(P2, L(0x5f7a45), 0.45) : mixc(P, P2, t)) }); }
    if (big) for (let i = 0; i < 3; i++) b.card([Math.cos(i * 2.1) * 0.15, H * (0.72 + i * 0.08), Math.sin(i * 2.1) * 0.15], [Math.cos(i * 2.1), 0.25, Math.sin(i * 2.1)], 0.085, CELL.star, L(0xb583d8));
    return b.bug(0.14, H * 0.85, -0.04, 0.5);
  },
  strawberry(r, lvl) {
    const big = lvl > 2, b = new Build({ H: 0.3, sway: 0.05, tip: 0.05, aoH: 0.16, ao: 0.55 }), n = big ? 15 : 8;
    for (let i = 0; i < n; i++) { const a = i * GOLD, inn = i >= n * 0.6, l = (big ? 0.37 : 0.26) * (0.9 + r() * 0.2) * (inn ? 0.86 : 1); b.leaf({ at: inn ? [Math.cos(a) * -0.12, big ? 0.09 : 0.05, Math.sin(a) * -0.12] : [Math.cos(a) * 0.025, 0, Math.sin(a) * 0.025], yaw: a, pitch: inn ? 0.55 : 0.95, len: l, wid: l * (inn ? 1.05 : 0.92), cell: CELL.strawberry, curve: inn ? 0.9 : 1.6, cup: 0, col: vary(r), c0: [0, 0, 0], soft: 0.45 }); }
    if (big) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.35, rd = 0.29 + 0.035 * (i % 2), y = 0.085 + 0.012 * (i % 3), at = [Math.cos(a) * rd, y, Math.sin(a) * rd]; b.rev({ prof: PROF.berry, lon: 5, s: [0.042, 0.075, 0.042], at, rot: [0.5 * Math.sin(a), 0, -0.5 * Math.cos(a)], uv: (u, t) => cellUV(CELL.berrySkin, u, t), col: (t) => (t > 0.9 ? [1.2, 1.5, 1.2] : W) }); b.card([at[0], y + 0.008, at[2]], [Math.cos(a) * -0.25, 1, Math.sin(a) * -0.25], 0.07, CELL.star, L(0x5f9c3c), K.fruit, at, a); }
    if (big) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.9; b.card([Math.cos(a) * 0.2, 0.235, Math.sin(a) * 0.2], [Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6], 0.075, CELL.round); }
    return b.bug(0.13, 0.19, 0.04, 1);
  },
  carrot(r, lvl) {
    const big = lvl > 2, b = new Build({ H: 0.5, sway: 0.12, tip: 0.14, aoH: 0.18 }), n = big ? 3 : 2;
    for (let k = 0; k < n; k++) { const a = k / n * TAU + 0.5, cx = Math.cos(a) * 0.15, cz = Math.sin(a) * 0.15, m = big ? 9 : 7; for (let i = 0; i < m; i++) { const l = (big ? 0.47 : 0.32) * (0.8 + r() * 0.35); b.leaf({ at: [cx, big ? 0.04 : 0, cz], yaw: i * GOLD + k, pitch: 1.45 - 0.65 * (i / m), len: l, wid: l * 0.56, cell: CELL.carrot, curve: 0.95, cup: 0, col: vary(r, 0.25), c0: [cx, 0.05, cz], soft: 0.6, roll: (r() - 0.5) * 0.8 }); }
      if (big) b.rev({ prof: PROF.carrot, lon: 5, s: [0.036, 0.11, 0.036], at: [cx, 0.05, cz], pv: [cx, -0.02, cz], rot: [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3], col: (t) => mixc(L(0xe8701a), t > 0.9 ? L(0x6f8f35) : L(0xf08a2c), t > 0.9 ? 0.8 : t) }); }
    return b.bug(0.16, 0.3, 0.05, 2);
  },
  onion(r, lvl) {
    const big = lvl > 2, b = new Build({ H: 0.55, sway: 0.12, tip: 0.0, aoH: 0.16 }), n = 2, c1 = L(0x9db878), c2 = L(0x5c8f50);
    for (let k = 0; k < n; k++) { const s = k ? 1 : -1, cx = s * 0.15, cz = s * 0.1, m = big ? 5 : 4, y0 = big ? 0.085 : 0; for (let i = 0; i < m; i++) { const a = i * GOLD + k * 1.3, h = (big ? 0.5 : 0.34) * (0.75 + r() * 0.35), o = 0.05 + 0.13 * i / m; const P = (t) => [cx + Math.cos(a) * o * t * (1 + t * (i % 2)), y0 + h * t * (1 - 0.22 * t * (i % 2)), cz + Math.sin(a) * o * t * (1 + t * (i % 2))]; b.tube([P(0), P(0.5), P(1)], [0.013, 0.016, 0], 3, [c1, c2, mixc(c2, L(0xa8b060), 0.5)], { kind: K.stem }); }
      if (big) b.rev({ prof: PROF.onion, lon: 8, s: [0.066, 0.08, 0.066], at: [cx, 0.035, cz], pv: [cx, -0.02, cz], col: (t, a) => mul(mixc(L(0xcf8a3e), L(0xe9c88e), smoothstep(0.55, 1, t)), 0.94 + 0.08 * Math.cos(a * 4)) }); }
    return b.bug(0.12, 0.13, 0.1, 0);
  },
  cabbage(r, lvl) {
    const big = lvl > 2, b = new Build({ H: 0.5, sway: 0.04, tip: 0.03, aoH: 0.24, ao: 0.5 }), rings = big ? [[8, 0.42, 0.42, 0.75, 0.16, 0.95], [7, 0.36, 0.8, 0.55, 0.3, 1.05], [6, 0.29, 1.3, 0.15, 0.4, 1.15]] : [[5, 0.24, 0.55, 0.5, 0.2, 0.95], [4, 0.18, 1.1, 0.1, 0.35, 1.1]];
    rings.forEach(([n, l, pitch, curve, cup, br], k) => { for (let i = 0; i < n; i++) b.leaf({ at: [0, 0.03 + k * 0.03, 0], yaw: i / n * TAU + k * 0.5 + r() * 0.2, pitch, len: l, wid: l * 1.12, cell: CELL.cabbage, segs: 3, curve, cup, col: mul(vary(r, 0.12), br), c0: [0, 0, 0], soft: 0.35 }); });
    if (big) { const R = 0.165; b.rev({ prof: PROF.sph(6), lon: 10, s: [R, R * 0.92, R], at: [0, 0.19, 0], pv: [0, 0.04, 0], kind: K.stem, col: L(0xb7cf95) }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; b.leaf({ at: [Math.cos(a) * 0.1, 0.045, Math.sin(a) * 0.1], yaw: a, pitch: 1.05, len: 0.36, wid: 0.3, cell: CELL.cabbage, segs: 3, curve: -2.0, cup: 0.12, col: mul(vary(r, 0.1), 1.22), c0: [0, 0.12, 0], soft: 0.75, pv: [0, 0.04, 0], tipSway: 0 }); } }
    return b.bug(0.2, 0.3, 0.05, 1);
  },
  watermelon(r, lvl) {
    const big = lvl > 2, b = new Build({ H: 0.4, sway: 0.03, tip: 0.05, aoH: 0.12, ao: 0.4 }); vines(b, r, big ? 4 : 3, big ? 0.82 : 0.5, big ? 8 : 5, big ? 0.3 : 0.22, CELL.melon, L(0x8aa552));
    if (big) for (const [x, z, a, R, l] of [[0.24, 0.2, 0.5, 0.175, 1.32], [-0.3, -0.24, 2.3, 0.135, 1.28]]) b.rev({ prof: PROF.sph(8), lon: 14, s: [R, R * l, R], rot: [Math.PI / 2, 0, a], at: [x, R * 0.93, z], pv: [x, 0, z], uv: melonUV, ao: true });
    if (big) for (let i = 0; i < 5; i++) { const a = i * 2.4 + 1.2, d = 0.3 + 0.07 * i; b.card([Math.cos(a) * d, 0.15, Math.sin(a) * d], [0.3, 1, 0.2], 0.08, CELL.star, L(0xffd83a)); }
    return b.bug(0.3, 0.17, -0.2, 0).bug(-0.35, 0.15, 0.25, 2);
  },
  pumpkin(r, lvl) {
    const big = lvl > 2, b = new Build({ H: 0.5, sway: 0.05, tip: 0.06, aoH: 0.2, ao: 0.4 }); vines(b, r, big ? 3 : 2, big ? 0.78 : 0.42, big ? 4 : 3, big ? 0.4 : 0.28, CELL.pumpkin, L(0x7f9c48), big ? 0.16 : 0.08);
    if (big) for (const [x, z, a, R] of [[0.16, 0.16, 0.2, 0.27], [-0.36, -0.28, 0.9, 0.17]]) {
      const O1 = L(0xe07a1c), O2 = L(0xb4500f), at = [x, R * 0.66, z], pv = [x, 0, z]; b.rev({ prof: [[0, -0.6], [0.62, -0.62], [0.98, -0.2], [0.96, 0.24], [0.6, 0.6], [0.1, 0.48]], lon: 20, s: R, at, pv, rot: [0.08, a, 0.1], rib: pumpkinRib, col: (t, an) => mul(mixc(O2, O1, Math.pow(Math.abs(Math.cos(an * 5)), 0.6)), 0.78 + 0.3 * t) });
      b.tube([[x, R * 1.1, z], [x + 0.01, R * 1.32, z + 0.02], [x + 0.06, R * 1.48, z + 0.04]], [R * 0.13, R * 0.085, R * 0.1], 5, L(0x7d8a45), { kind: K.fruit, pv });
    }
    if (big) for (let i = 0; i < 3; i++) { const a = i * 2.3 + 1.9, d = 0.42; b.rev({ prof: [[0.12, 0], [0.4, 0.55], [1, 1], [0.05, 0.4]], lon: 6, s: [0.075, 0.11, 0.075], at: [Math.cos(a) * d, 0.13, Math.sin(a) * d], rot: [0.4 * Math.sin(a), 0, -0.4 * Math.cos(a)], col: (t) => mixc(L(0xf09a14), L(0xffcf33), t), kind: K.flower }); }
    return b.bug(0.36, 0.24, -0.15, 1).bug(-0.2, 0.22, 0.32, 0);
  },
  wheat(r, lvl) {
    const big = lvl > 2, H = big ? 0.86 : 0.46, b = new Build({ H: 0.95, sway: 0.8, tip: 0.12, pow: 1.6, aoH: 0.5, ao: 0.6 }), n = big ? 80 : 56, g1 = L(big ? 0xb98d3e : 0x5f8f3c), g2 = L(big ? 0xe0ba62 : 0x8fb955), kind = big ? K.grain : K.leaf;
    for (let i = 0; i < n; i++) {
      const cx = ((i % 9) + 0.5 + (r() - 0.5) * 0.9) / 9 * 1.44 - 0.72, cz = (Math.floor(i / 9) + 0.5 + (r() - 0.5) * 0.9) / Math.ceil(n / 9) * 1.44 - 0.72, a = r() * TAU, h = H * (0.86 + r() * 0.24), lean = 0.05 + r() * 0.09, dx = Math.cos(a), dz = Math.sin(a), v = 0.88 + r() * 0.24, at = [cx, -0.09, cz];
      if (big) { b.leaf({ at, yaw: a, pitch: 1.5, len: h * 0.82, wid: 0.018, cell: 0, segs: 1, curve: 0.12, cup: 0, col: mul(g1, v), tipCol: mul(g2, v), kind, soft: 0.5, tipSway: 0 });
        const m = b.n; for (let q = m - 4; q < m; q++) b.S[q] = b.sw(b.P[q * 3 + 1]);
        const e = [(b.P[(m - 1) * 3] + b.P[(m - 2) * 3]) / 2, b.P[(m - 1) * 3 + 1] - 0.01, (b.P[(m - 1) * 3 + 2] + b.P[(m - 2) * 3 + 2]) / 2], l = 0.25 + r() * 0.05; for (const o of [0, Math.PI / 2]) b.leaf({ at: e, yaw: a, pitch: 1.36, len: l, wid: 0.13, cell: CELL.ear, segs: 1, curve: 0.3, cup: 0, roll: o, col: mul(vary(r, 0.1), v), kind, soft: 0.6, tipSway: 0.6 }); }
      const nl = big ? 1 : 3; for (let q = 0; q < nl; q++) b.leaf({ at: [cx, big ? h * (0.2 + 0.25 * r()) : -0.02, cz], yaw: a + 2 + q * 2.1, pitch: big ? 0.95 : 1.4 - q * 0.12, len: big ? 0.3 : h * (0.8 + r() * 0.3), wid: big ? 0.028 : 0.026, cell: CELL.lance, curve: big ? 1.8 : 0.9, cup: 0, col: big ? mul(L(0xf0c878), v * 1.5) : mul([1.15, 1.2, 0.95], v), kind, soft: 0.5 });
    }
    return b.bug(0.2, H * 0.7, 0.1, 0).bug(-0.4, H * 0.75, -0.3, 1);
  },
};
/** Tür×evre üçgen dökümü (geliştirme). */
export function triStats() { const o = {}, t = (b) => b.done().index.count / 3; for (const id of CROP_IDS) o[id] = [2, 4].map((l) => t(PLANTS[id](makeRng(1), l)) * LAYOUT[id].spots.length); for (const id in TREES) o['tree_' + id] = treeGeo(id, 'high').index.count / 3; return o; }
/** Yayılan sarmaşık: kol sayısı, uzunluk, kol başına yaprak. */
function vines(b, r, n, R, nl, ls, cell, col, lift = 0.05) {
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + 0.35, w = 0.7 + r() * 0.5, sg = i % 2 ? 1 : -1, P = (t) => { const a = a0 + sg * w * t * t, d = R * t; return [clamp(Math.cos(a) * d, -0.8, 0.8), 0.05 + 0.05 * Math.sin(Math.min(1, t * 4) * Math.PI) + 0.035 * Math.sin(t * 9 + i) * t, clamp(Math.sin(a) * d, -0.8, 0.8)]; };
    b.tube([0, 0.25, 0.5, 0.75, 1].map(P), [0.013, 0.011, 0.009, 0.007, 0.002], 3, col);
    for (let k = 0; k < nl; k++) { const t = 0.04 + 0.94 * k / (nl - 1), p = P(t), sd = k % 2 ? 1 : -1, a = a0 + sg * w * t + sd * (0.7 + r() * 0.5), l = ls * (1.05 - 0.4 * t) * (0.9 + r() * 0.2), up = lift * (1.1 - 0.4 * t) * (0.7 + r() * 0.6), at = [p[0] + Math.cos(a) * 0.04, p[1] + up, p[2] + Math.sin(a) * 0.04]; if (lift > 0.1) b.tube([p, at], [0.007, 0.008], 3, col); b.leaf({ at, yaw: a, pitch: 0.75, len: l, wid: l, cell, curve: 1.15, cup: 0.16, roll: (r() - 0.5) * 0.35, col: vary(r), soft: 0.35, c0: [0, 0, 0] }); }
  }
}
const SPROUTS = {
  seed(r) { const b = new Build({ H: 0.3, sway: 0, tip: 0.02, ao: 0 }), S1 = L(PAL.soilDry), S2 = L(0x6d4c31); b.rev({ prof: [[1, -0.35], [0.82, 0.25], [0.4, 0.82], [0, 1]], lon: 9, s: [0.145, 0.052, 0.145], rib: (a, t) => 1 + 0.13 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5 + t * 4), col: (t, a) => mul(mixc(S2, S1, t * 0.8), 0.9 + 0.16 * Math.sin(a * 4 + t * 9)), kind: K.inert, fixed: true }); for (let i = 0; i < 4; i++) { const a = i * 1.7, d = 0.13 + 0.05 * r(); b.rev({ prof: [[0, -0.6], [1, 0], [0, 0.8]], lon: 4, s: 0.018 + r() * 0.012, at: [Math.cos(a) * d, 0.02, Math.sin(a) * d], rot: [r(), r(), 0], col: S1, kind: K.inert, fixed: true }); }
    b.tube([[0, 0.035, 0], [0.004, 0.09, 0], [0.02, 0.105, 0]], [0.007, 0.006, 0.004], 3, L(0xb8d07a), { kind: K.flower, pv: [0, 0.05, 0] }); for (const s of [-1, 1]) b.leaf({ at: [0.01, 0.09, 0], yaw: s * 1.3, pitch: 0.5, len: 0.055, wid: 0.036, cell: CELL.lance, segs: 1, cup: 0, col: [1.5, 1.5, 1.1], kind: K.flower, pv: [0, 0.05, 0] }); return b; },
  dicot(r) { const b = new Build({ H: 0.25, sway: 0.05, tip: 0.05, aoH: 0.08 }); b.tube([[0, -0.03, 0], [0.004, 0.08, 0], [0, 0.15, 0.004]], [0.008, 0.007, 0.004], 3, L(0xa9c470)); for (const s of [0, Math.PI]) b.leaf({ at: [0, 0.075, 0], yaw: s + 0.2, pitch: 0.45, len: 0.1, wid: 0.052, cell: CELL.lance, curve: 0.6, cup: 0.15, col: [1.3, 1.35, 1.05], c0: [0, 0, 0] }); for (let i = 0; i < 4; i++) b.leaf({ at: [0, 0.12 + i * 0.012, 0], yaw: 1.7 + i * 1.9, pitch: 0.7 + i * 0.12, len: 0.135 - i * 0.012, wid: 0.085, cell: CELL.lance, curve: 0.9, cup: 0.2, col: vary(r, 0.2), c0: [0, 0, 0] }); return b; },
  feather(r) { const b = new Build({ H: 0.25, sway: 0.05, tip: 0.05, aoH: 0.06 }); for (const [x, z] of [[-0.12, 0.05], [0.12, -0.03], [0.0, 0.14]]) for (let i = 0; i < 4; i++) { const l = 0.15 + r() * 0.05; b.leaf({ at: [x, -0.01, z], yaw: i * 1.7 + x * 9, pitch: 1.25 - i * 0.14, len: l, wid: l * 0.6, cell: CELL.carrot, curve: 0.8, cup: 0, col: vary(r, 0.2), c0: [x, 0, z] }); } return b; },
  mono(r) { const b = new Build({ H: 0.3, sway: 0.08, tip: 0.05, aoH: 0.08 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.tube([[s * 0.15, -0.02, s * 0.1], [s * 0.15 + Math.cos(i * 2.1) * 0.012, 0.1, s * 0.1 + Math.sin(i * 2.1) * 0.012], [s * 0.15 + Math.cos(i * 2.1) * 0.05, 0.2 - i * 0.03, s * 0.1 + Math.sin(i * 2.1) * 0.05]], [0.006, 0.006, 0], 3, [L(0xa8c57c), L(0x6fa152), L(0x7fae58)]); return b; },
  blades(r) { const b = new Build({ H: 0.3, sway: 0.1, tip: 0.08, aoH: 0.08 }); for (let i = 0; i < 48; i++) { const cx = ((i % 8) + 0.5 + (r() - 0.5) * 0.8) / 8 * 1.44 - 0.72, cz = (Math.floor(i / 8) + 0.5 + (r() - 0.5) * 0.35) / 6 * 1.44 - 0.72, a = r() * TAU; for (let q = 0; q < 2; q++) b.leaf({ at: [cx, -0.06, cz], yaw: a + q * 2.6, pitch: 1.35, len: 0.2 + r() * 0.07, wid: 0.02, cell: CELL.lance, curve: 0.7, cup: 0, col: mul([1.25, 1.35, 1], 0.85 + r() * 0.3) }); } return b; },
};

// Ekin başına yerleşim: karo içi noktalar, evre sonu boyları (evre ölçeği zinciri), filiz türü
const Q = 0.375, R = 0.42 /* evlek sırtına yakın */, FOUR = [[-Q, -R], [Q, -R], [-Q, R], [Q, R]], TWO = [[-0.34, -0.44], [0.34, 0.44]], ONE = [[0, 0]];
const LAYOUT = {
  tomato: { spots: FOUR, sprout: 'dicot', ss: 1.4, h2: [0.36, 1], h4: 0.55 }, pepper: { spots: FOUR, sprout: 'dicot', ss: 1.25, h2: [0.5, 1], h4: 0.6 }, eggplant: { spots: FOUR, sprout: 'dicot', ss: 1.4, h2: [0.5, 1], h4: 0.58 },
  watermelon: { spots: ONE, sprout: 'dicot', ss: 1.9, h2: [0.4, 1], h4: 0.62, sq: 1 }, strawberry: { spots: FOUR, sprout: 'dicot', ss: 1.05, h2: [0.55, 1], h4: 0.72 }, carrot: { spots: FOUR, sprout: 'feather', ss: 1.2, h2: [0.55, 1], h4: 0.7 },
  onion: { spots: FOUR, sprout: 'mono', ss: 1.15, h2: [0.55, 1], h4: 0.68 }, cabbage: { spots: TWO, sprout: 'dicot', ss: 1.5, h2: [0.5, 1], h4: 0.55 }, pumpkin: { spots: ONE, sprout: 'dicot', ss: 2.1, h2: [0.4, 1], h4: 0.58, sq: 1 }, wheat: { spots: ONE, sprout: 'blades', ss: 1, h2: [0.45, 1], h4: 0.62, sq: 1 },
};
const HEIGHT = { tomato: [0.95, 1.4], pepper: [0.45, 0.72], eggplant: [0.5, 0.82], watermelon: [0.25, 0.36], strawberry: [0.25, 0.3], carrot: [0.35, 0.5], onion: [0.36, 0.56], cabbage: [0.26, 0.46], pumpkin: [0.32, 0.52], wheat: [0.5, 1.1] };
const BED = 0.035, COVER_H = 0.4;   // toprak üstü payı, don örtüsü altındaki en çok boy

// ---- Meyve ağaçları --------------------------------------------------------------------------------
const TREES = {
  olive: { H: 3.2, bark: 0x9a9080, cell: CELL.olive, kind: K.oliveLeaf, n: 150, len: 0.62, wid: 0.62, lift: 0.3, col: [0.84, 0.88, 0.8], r: 0.036, nf: 110, fc: [0x3b2436, 0x57324a, 0x6f7a3a], trunk: [[0, -0.15, 0, 0.3], [0.05, 0.12, 0.02, 0.21], [-0.06, 0.5, 0.05, 0.16], [0.05, 0.9, -0.03, 0.17], [0.0, 1.2, 0.02, 0.14]],
    lobes: [[0.75, 2.1, 0.25, 0.72], [-0.7, 2.25, 0.4, 0.75], [0.1, 2.05, -0.8, 0.7], [0.12, 2.62, 0.05, 0.72], [-0.55, 2.0, -0.45, 0.55]] },
  apple: { H: 3.3, bark: 0x7d6a58, cell: CELL.apple, kind: K.appleLeaf, n: 150, len: 0.6, wid: 0.6, lift: 0.2, col: [1, 1, 1], r: 0.066, nf: 52, fc: [0xc4211d, 0xd23a22, 0xb71c22], blossom: 95, trunk: [[0, -0.15, 0, 0.2], [0, 0.1, 0, 0.14], [0.03, 0.6, 0.0, 0.115], [0, 1.15, 0.03, 0.11]],
    lobes: [[0.62, 2.15, 0.3, 0.75], [-0.6, 2.2, 0.35, 0.75], [0.05, 2.15, -0.65, 0.75], [0, 2.65, 0.05, 0.75]] },
  fig: { H: 3.0, bark: 0xa9a294, cell: CELL.fig, kind: K.figLeaf, n: 190, len: 0.44, wid: 0.44, lift: 0.05, col: [0.96, 1, 0.95], r: 0.052, nf: 46, fc: [0x4a2342, 0x5d2c4e, 0x6f4a4e], trunk: [[0, -0.15, 0, 0.22], [0.02, 0.12, 0, 0.16], [-0.02, 0.45, 0.02, 0.15], [0, 0.75, 0, 0.14]],
    lobes: [[0.95, 1.95, 0.35, 0.68], [-0.9, 2.05, 0.45, 0.7], [0.3, 1.95, -0.95, 0.68], [-0.65, 2.0, -0.6, 0.62], [0.05, 2.4, 0.1, 0.68], [0.2, 2.0, 0.9, 0.6]] },
  orange: { H: 3.1, bark: 0x75604a, cell: CELL.orange, kind: K.orangeLeaf, n: 170, len: 0.54, wid: 0.54, lift: 0.1, col: [1, 1, 1], r: 0.074, nf: 58, fc: [0xf0800f, 0xf5941c, 0xe86f0c], trunk: [[0, -0.15, 0, 0.17], [0, 0.1, 0, 0.12], [0.02, 0.65, 0.01, 0.1], [0, 1.2, 0, 0.09]],
    lobes: [[0, 2.22, 0, 1.0], [0.42, 2.0, 0.3, 0.72], [-0.42, 2.02, 0.28, 0.72], [0, 2.0, -0.48, 0.72], [0, 2.52, 0, 0.72]] },
};
function treeGeo(id, quality) {
  const T = TREES[id], r = makeRng(id.length * 97 + id.charCodeAt(0)), dens = quality === 'low' ? 0.62 : quality === 'medium' ? 0.82 : 1, b = new Build({ H: T.H, sway: 0.42, tip: 0.3, pow: 1.5, ao: 0.25, aoH: 0.4 }), bk = L(T.bark), top = T.trunk[T.trunk.length - 1];
  b.tube(T.trunk.map((p) => p.slice(0, 3)), T.trunk.map((p) => p[3]), id === 'olive' ? 9 : 7, T.trunk.map((_, i) => mul(bk, 0.8 + 0.12 * i)), { kind: K.inert, bark: 2.2 });
  if (id === 'olive') for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4, R = 0.2; b.tube([[Math.cos(a) * R * 1.5, -0.08, Math.sin(a) * R * 1.5], [Math.cos(a) * R * 0.75, 0.22, Math.sin(a) * R * 0.75], [Math.cos(a + 0.7) * 0.11, 0.72, Math.sin(a + 0.7) * 0.11], [0, 1.1, 0]], [0.09, 0.075, 0.06, 0.04], 5, mul(bk, 0.85), { kind: K.inert, bark: 2.2 }); }
  const C = new THREE.Vector3(0, 0, 0); T.lobes.forEach((l) => C.add(new THREE.Vector3(l[0], l[1], l[2]))); C.multiplyScalar(1 / T.lobes.length);
  for (const l of T.lobes) {
    const m = [lerp(top[0], l[0], 0.5) + (r() - 0.5) * 0.12, lerp(top[1], l[1], 0.42) - (id === 'fig' ? 0.12 : 0), lerp(top[2], l[2], 0.5) + (r() - 0.5) * 0.12], R = top[3]; b.tube([[top[0], top[1] - 0.06, top[2]], m, [l[0], l[1], l[2]]], [R * 0.72, R * 0.46, R * 0.2], 5, bk, { kind: K.inert, bark: 2.2 });
    for (let k = 0; k < 4; k++) { const a = k * 1.8 + r(), e = 0.2 + r() * 0.8, d = l[3] * 0.78; b.tube([[lerp(m[0], l[0], 0.7), lerp(m[1], l[1], 0.7), lerp(m[2], l[2], 0.7)], [l[0] + Math.cos(a) * Math.cos(e) * d, l[1] + Math.sin(e) * d - 0.1, l[2] + Math.sin(a) * Math.cos(e) * d]], [R * 0.2, R * 0.05], 3, bk, { kind: K.inert }); }
  }
  // Yüzeye yayılan kümeler: lob içinde kalan noktalar atlanır, normaller lob+taç merkezinden
  const vol = T.lobes.reduce((s, l) => s + l[3] * l[3], 0), D = new THREE.Vector3(), G = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), yMin = Math.min(...T.lobes.map((l) => l[1] - l[3] * 0.8)), yMax = T.H;
  const inside = (p, me) => T.lobes.some((q, i) => i !== me && Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]) < q[3] * 0.72);
  const nrm = (x, y, z) => { const a = x - C.x, c = (y - C.y) * 1.15 + 0.12, d = z - C.z, l = Math.hypot(a, c, d) || 1; return [a / l, c / l, d / l]; };
  const place = (n, fn, spread = 1) => T.lobes.forEach((l, me) => { const m = Math.round(n * l[3] * l[3] / vol); for (let i = 0; i < m; i++) { const y = 1 - 2 * (i + 0.5) / m, a = i * GOLD + me; if (y < -0.72) continue; const q = Math.sqrt(1 - y * y); D.set(Math.cos(a) * q, y, Math.sin(a) * q); const rr = l[3] * spread * (0.86 + r() * 0.2); B.set(l[0] + D.x * rr, l[1] + D.y * rr * 0.88, l[2] + D.z * rr); if (inside(B, me)) continue; fn(l, i); } });
  const tint = (v) => (x, y, z) => { const h = smoothstep(yMin, yMax, y), o = smoothstep(0.35, 1.25, Math.hypot(x - C.x, y - C.y, z - C.z)); return mul(T.col, (0.5 + 0.38 * h + 0.3 * o) * v); };
  const leafAt = (cell, kind, len, wid, v, lift) => { G.set(r() - 0.5, r() * 0.9 - 0.35 + T.lift, r() - 0.5).normalize().addScaledVector(D, 0.55 + lift).normalize(); N.copy(D).addScaledVector(G, -D.dot(G)); if (N.lengthSq() < 0.01) N.set(G.z, 0.3, -G.x); N.normalize(); B.addScaledVector(G, -len * 0.45); b.cluster(B, G, N, len, wid, cell, tint(v), kind, nrm, id === 'fig' ? 0.35 : 0.22); };
  place(T.n * dens * 1.25, () => { const s = 0.85 + r() * 0.35; leafAt(T.cell, T.kind, T.len * s, T.wid * s, 0.88 + r() * 0.24, 0); });
  if (T.blossom) place(T.blossom * dens * 1.25, () => leafAt(CELL.blossom, K.blossom, 0.42, 0.42, 1.2, 0.2), 1.06);
  place(T.nf * 1.35, (l, i) => { if (D.y > 0.75) return; const R = T.r * (0.88 + r() * 0.22), k = id === 'fig' ? 1.02 : 1.08; B.set(l[0] + D.x * l[3] * k, l[1] + D.y * l[3] * k * 0.88 - R, l[2] + D.z * l[3] * k); if (id === 'olive') { for (let j = 0; j < 2; j++) b.ball([B.x + (r() - 0.5) * 0.1, B.y + (r() - 0.5) * 0.1, B.z + (r() - 0.5) * 0.1], R, L(T.fc[(i + j) % 3])); } else b.ball([B.x, B.y, B.z], R, L(T.fc[i % 3])); });
  return b.done();
}
function saplingGeo(id) {
  const T = TREES[id], r = makeRng(31 + id.length), b = new Build({ H: 1.1, sway: 0.25, tip: 0.12, aoH: 0.2 }), bk = L(T.bark);
  b.tube([[0.11, -0.12, 0.03], [0.1, 1.02, 0.02]], [0.022, 0.018], 5, L(PAL.woodGrey), { kind: K.inert, bark: 3, fixed: true }); b.tube([[0.115, 0.55, 0.02], [0.05, 0.57, 0.045], [-0.03, 0.55, 0.0], [0.05, 0.54, -0.035], [0.115, 0.55, 0.02]], 0.01, 4, L(PAL.rope), { kind: K.inert, fixed: true, ao: false });
  b.tube([[0, -0.05, 0], [0.01, 0.45, 0], [0, 0.95, 0.01]], [0.02, 0.015, 0.006], 5, mul(bk, 0.9), { kind: K.inert });
  const D = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), n = id === 'fig' ? 13 : 15, sz = id === 'fig' ? 0.27 : 0.25, one = (x, y, z) => { const l = Math.hypot(x, y - 0.55, z) || 1; return [x / l, Math.max(0.2, (y - 0.55) / l), z / l]; };
  for (let i = 0; i < n; i++) { const a = i * GOLD, t = i / (n - 1), e = 0.25 + t * 0.95; D.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); N.set(-Math.cos(a) * Math.sin(e), Math.cos(e), -Math.sin(a) * Math.sin(e)); B.set(Math.cos(a) * 0.02, 0.42 + t * 0.5, Math.sin(a) * 0.02); const v = 0.85 + r() * 0.3; b.cluster(B, D, N, sz * (1.15 - t * 0.3), sz, T.cell, () => mul(T.col, v), T.kind, one, 0.35); }
  return b.done();
}
/** Dikim çanağı: toprak halka + boş yuvada bez şeritli işaret kazığı. */
function pitGeo() {
  const b = new Build({ H: 1, sway: 0, tip: 0, ao: 0 }), D = L(PAL.soilDry), S = L(0x4d3522);
  b.rev({ prof: [[1.0, -0.06], [0.84, 0.07], [0.66, 0.135], [0.5, 0.09], [0.34, 0.035], [0, 0.03]].map(([q, y]) => [q, y]), lon: 20, s: [0.8, 1, 0.8], rib: (a, t) => 1 + 0.05 * Math.sin(a * 4 + 1) + 0.04 * Math.sin(a * 7), col: (t, a) => D, kind: K.inert, fixed: true });
  const n = b.n; for (let i = 0; i < n; i++) { const x = b.P[i * 3], z = b.P[i * 3 + 2], d = Math.hypot(x, z) / 0.8, w = 0.88 + 0.16 * Math.sin(x * 23 + z * 17), c = mul(mixc(S, D, smoothstep(0.3, 0.66, d)), w); b.C[i * 3] = c[0]; b.C[i * 3 + 1] = c[1]; b.C[i * 3 + 2] = c[2]; if (d > 0.4 && d < 0.95) b.P[i * 3 + 1] += 0.03 * Math.sin(x * 19 - z * 13); }
  const r = makeRng(5); for (let i = 0; i < 9; i++) { const a = i * 0.72, d = 0.55 + r() * 0.3; b.rev({ prof: [[0, -0.6], [1, 0], [0, 0.7]], lon: 5, s: 0.035 + r() * 0.035, at: [Math.cos(a) * d, 0.09, Math.sin(a) * d], rot: [r() * 3, r(), 0], col: mul(D, 0.8 + r() * 0.3), kind: K.inert, fixed: true }); }
  const pv = [0.06, 0, 0]; b.tube([[0.06, -0.1, 0], [0.04, 0.72, 0.02]], [0.024, 0.018], 5, L(PAL.wood), { kind: K.marker, bark: 3, fixed: true, pv });
  b.leaf({ at: [0.045, 0.62, 0.02], yaw: 0.5, pitch: -0.15, len: 0.26, wid: 0.075, cell: 0, curve: 0.5, cup: 0, roll: 1.2, col: L(PAL.cloth), kind: K.marker, pv, tipSway: 0 }); return b.done();
}

// ---- Eldeki/sepetteki ürünler ------------------------------------------------------------------------
let ATLAS = null, ITEM_MAT = null; const atlas = () => (ATLAS ||= drawAtlas()), itemGeo = new Map();
const flowerMat = (wind, key) => farmMaterial({ vertexColors: true, map: atlas(), side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, roughness: 0.82,
  // örtü alfası hedefin alfa kanalını bozmasın: renk doğrudan yazılır, alfa korunur
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, { wind, extend: extendCrop, key });
const calyx = (b, y, s, c = 0x4f8a33) => b.card([0, y, 0], [0.1, 1, 0], s, CELL.star, L(c), K.stem);
const ITEMS_GEO = {
  tomato(b) { b.rev({ prof: PROF.sph(8), lon: 14, s: [0.055, 0.046, 0.055], at: [0, 0.046, 0], rib: (a) => 1 + 0.035 * Math.cos(a * 5), col: (t) => mixc(L(0xb81d14), L(0xe03a1e), t) }); calyx(b, 0.093, 0.075); b.tube([[0, 0.09, 0], [0.008, 0.115, 0]], 0.005, 4, L(0x5f8f3e)); },
  pepper(b) { for (const [x, c, a] of [[-0.03, 0xc9201a, 0.1], [0.035, 0x4e8f2a, -0.15]]) { b.rev({ prof: [[0, -1], [0.45, -0.72], [0.85, -0.35], [1, -0.08], [0.55, 0.03], [0, 0.02]], lon: 9, s: [0.024, 0.19, 0.024], bend: 1.1, at: [x, 0.026, 0.09], rot: [Math.PI / 2, 0, a], col: (t) => mul(L(c), 0.8 + 0.3 * t) }); b.tube([[x, 0.026, 0.092], [x, 0.036, 0.125]], [0.009, 0.005], 5, L(0x5f8f3e)); } },
  eggplant(b) { const P = L(0x36153f), P2 = L(0x5a2a68); b.rev({ prof: [[0, -1], [0.55, -0.95], [0.95, -0.72], [1, -0.5], [0.72, -0.2], [0.5, -0.03], [0, 0]], lon: 14, s: [0.052, 0.22, 0.052], bend: 0.3, at: [0, 0.05, 0.11], rot: [Math.PI / 2, 0, 0.1], col: (t) => (t > 0.94 ? L(0x5f8f3e) : mixc(P, P2, t)) }); b.card([0, 0.05, 0.1], [0, 0.1, 1], 0.085, CELL.star, L(0x6a9a44), K.stem); b.tube([[0, 0.05, 0.105], [0.005, 0.065, 0.15]], [0.011, 0.008], 5, L(0x6a8f44)); },
  watermelon(b) { b.rev({ prof: PROF.sph(12), lon: 24, s: [0.15, 0.185, 0.15], rot: [Math.PI / 2, 0, 0.3], at: [0, 0.148, 0], uv: melonUV }); b.tube([[-0.05, 0.15, 0.17], [-0.06, 0.18, 0.2], [-0.03, 0.2, 0.21]], [0.009, 0.007, 0.004], 5, L(0x8a9a4a)); },
  strawberry(b) { [[0, 0, 0], [0.055, 0.01, 0.6], [0.02, 0.05, 2]].forEach(([x, z, a]) => { b.rev({ prof: [[0, -1], [0.4, -0.8], [0.78, -0.45], [1, -0.08], [0.6, 0.1], [0, 0.08]], lon: 10, s: [0.026, 0.05, 0.026], at: [x, 0.027, z], rot: [1.35, 0, a], uv: (u, t) => cellUV(CELL.berrySkin, u, t) }); const d = [Math.sin(a) * -1, 0.2, Math.cos(a)]; b.card([x + d[0] * 0.002, 0.03, z + d[2] * 0.004], d, 0.055, CELL.star, L(0x5f9c3c), K.stem); }); },
  carrot(b) { for (const [x, a] of [[-0.03, 0.08], [0.03, -0.1]]) { b.rev({ prof: [[0, -1], [0.22, -0.85], [0.55, -0.5], [0.9, -0.12], [0.85, -0.02], [0.25, 0.02]], lon: 10, s: [0.028, 0.21, 0.028], at: [x, 0.027, 0.06], rot: [Math.PI / 2, 0, a], col: (t, an) => mul(L(0xec7a20), 0.86 + 0.18 * Math.abs(Math.sin(t * 34))) }); for (let i = 0; i < 4; i++) b.leaf({ at: [x, 0.03, 0.06], yaw: Math.PI / 2 + (i - 1.5) * 0.35, pitch: 0.25 + 0.12 * i, len: 0.17, wid: 0.1, cell: CELL.carrot, curve: 0.5, cup: 0, col: W }); } },
  onion(b) { [[-0.035, 0, 0], [0.045, 0.02, 0.9]].forEach(([x, z, a]) => { b.rev({ prof: [[0, -0.92], [0.55, -0.72], [0.96, -0.2], [0.94, 0.18], [0.5, 0.62], [0.16, 0.95], [0.1, 1.5]], lon: 14, s: 0.04, at: [x, 0.037, z], rot: [0.25, a, 0.15], col: (t, an) => mul(mixc(L(0xc77f36), L(0xe9c88e), smoothstep(0.6, 1, t)), 0.88 + 0.16 * Math.cos(an * 14)) }); }); },
  cabbage(b, r) { b.rev({ prof: PROF.sph(8), lon: 14, s: [0.1, 0.092, 0.1], at: [0, 0.095, 0], kind: K.stem, col: L(0xb4cc92) }); for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 0.5; b.leaf({ at: [Math.cos(a) * 0.05, 0.005, Math.sin(a) * 0.05], yaw: a, pitch: 0.95 - k * 0.3, len: 0.235 - k * 0.02, wid: 0.2, cell: CELL.cabbage, segs: 4, curve: -2.1 + k * 0.7, cup: 0.12, col: mul(W, 1.05 - k * 0.12), c0: [0, 0.06, 0], soft: 0.75 }); } },
  pumpkin(b) { const R = 0.16, O1 = L(0xe07a1c), O2 = L(0xb4500f); b.rev({ prof: [[0, -0.58], [0.5, -0.66], [0.88, -0.42], [1, 0], [0.88, 0.4], [0.5, 0.62], [0.1, 0.48]], lon: 40, s: R, at: [0, R * 0.65, 0], rib: pumpkinRib, col: (t, a) => mul(mixc(O2, O1, Math.pow(Math.abs(Math.cos(a * 5)), 0.6)), 0.8 + 0.28 * t) }); b.tube([[0, R * 1.05, 0], [0.004, R * 1.35, 0.01], [0.035, R * 1.55, 0.02]], [0.022, 0.014, 0.017], 6, L(0x7d8a45)); },
  wheat(b, r) { for (let i = 0; i < 26; i++) { const a = i * GOLD, d = 0.028 * Math.sqrt(i / 26), k = Math.sqrt(i / 26) * 0.32, v = 0.85 + r() * 0.3, dx = Math.cos(a), dz = Math.sin(a); b.tube([[dx * d * 2.2, 0, dz * d * 2.2], [dx * d, 0.17, dz * d], [dx * (d + k * 0.16), 0.36, dz * (d + k * 0.16)]], 0.0045, 3, mul(L(0xd9ae58), v)); for (const o of [0, 1.57]) b.leaf({ at: [dx * (d + k * 0.16), 0.35, dz * (d + k * 0.16)], yaw: a, pitch: 1.45 - k, len: 0.17, wid: 0.09, cell: CELL.ear, segs: 1, curve: 0.3, cup: 0, roll: o, col: mul(W, v), soft: 0.6, c0: [0, 0.25, 0] }); } b.tube([0, 1, 2, 3, 4, 5, 6].map((i) => [Math.cos(i / 6 * TAU) * 0.036, 0.17, Math.sin(i / 6 * TAU) * 0.036]), 0.008, 5, L(PAL.rope), { ao: false }); },
  olive(b) { [[0, 0, 0x57324a], [0.03, 0.012, 0x6f7a3a], [0.012, 0.034, 0x3b2436], [-0.024, 0.02, 0x7d8a40], [0.008, -0.03, 0x4a2a42]].forEach(([x, z, c], i) => b.rev({ prof: PROF.sph(6), lon: 9, s: [0.014, 0.019, 0.014], at: [x, 0.014, z], rot: [Math.PI / 2, 0, i], col: L(c) })); b.leaf({ at: [-0.05, 0.012, -0.01], yaw: 0.2, pitch: 0.3, len: 0.13, wid: 0.12, cell: CELL.olive, cup: 0, curve: 0.5 }); },
  apple(b) { b.rev({ prof: [[0, -0.78], [0.3, -0.88], [0.72, -0.66], [0.98, -0.1], [0.96, 0.32], [0.62, 0.72], [0.28, 0.74], [0, 0.55]], lon: 14, s: 0.044, at: [0, 0.039, 0], col: (t, a) => mixc(L(0xc4211d), L(0xe0b04a), smoothstep(0.5, 1, 0.5 + 0.5 * Math.sin(a + t * 2)) * 0.55) }); b.tube([[0, 0.06, 0], [0.006, 0.092, 0.004]], 0.003, 4, L(0x5f412a)); b.leaf({ at: [0.004, 0.08, 0], yaw: 0.6, pitch: 0.5, len: 0.055, wid: 0.03, cell: CELL.lance, cup: 0.2 }); },
  fig(b) { [[0, 0, 0], [0.055, 0.015, 1.2]].forEach(([x, z, a]) => b.rev({ prof: [[0, -0.82], [0.6, -0.68], [1, -0.15], [0.84, 0.35], [0.35, 0.95], [0.14, 1.35], [0.12, 1.6]], lon: 12, s: 0.027, at: [x, 0.024, z], rot: [0.5, a, 0.7], col: (t, an) => mul(mixc(L(0x4a2342), L(0x7f8a4a), smoothstep(0.72, 1, t)), 0.9 + 0.16 * Math.cos(an * 11)) })); },
  orange(b) { b.rev({ prof: PROF.sph(10), lon: 16, s: [0.044, 0.042, 0.044], at: [0, 0.042, 0], col: (t) => mixc(L(0xe8720c), L(0xf6981f), t) }); b.leaf({ at: [0, 0.083, 0], yaw: 0.4, pitch: 0.4, len: 0.075, wid: 0.036, cell: CELL.lance, cup: 0.2, col: [0.6, 0.75, 0.6] }); },
  egg(b) { [[0, 0, 0, 0xf1dcc0], [0.047, 0.012, 1.4, 0xe2b78c]].forEach(([x, z, a, c]) => b.rev({ prof: [[0, -0.72], [0.5, -0.58], [0.74, -0.12], [0.66, 0.3], [0.36, 0.72], [0, 0.9]], lon: 12, s: 0.029, at: [x, 0.0215, z], rot: [1.45, 0, a], col: L(c), kind: K.inert })); },
  milk(b) { const M = L(0xb9bec4), D = L(0x8b9198); b.rev({ prof: [[0, 0], [0.98, 0], [1, 0.08], [1, 1.15], [0.86, 1.42], [0.56, 1.62], [0.54, 1.95], [0.66, 2.02], [0.66, 2.1], [0.5, 2.14], [0.5, 2.2], [0, 2.22]], lon: 16, s: [0.095, 0.13, 0.095], col: (t) => (t > 0.86 ? D : mul(M, 0.85 + 0.25 * Math.sin(t * 5))), kind: K.stem }); for (const s of [-1, 1]) b.tube([[s * 0.05, 0.235, 0], [s * 0.105, 0.235, 0], [s * 0.115, 0.19, 0], [s * 0.09, 0.165, 0]], 0.0075, 5, D, { ao: false }); b.tube([[-0.02, 0.288, 0], [-0.02, 0.31, 0], [0.02, 0.31, 0], [0.02, 0.288, 0]], 0.006, 5, D, { ao: false }); },
  hay(b, r) { const S = L(PAL.straw), n = 190; for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 0.42, a = r() * TAU, d = 0.075 + 0.032 * r(), y = 0.105 + Math.sin(a) * d, z = Math.cos(a) * d * 1.15; b.leaf({ at: [x - 0.12, y, z], yaw: (r() - 0.5) * 0.35, pitch: (r() - 0.5) * 0.35, len: 0.2 + r() * 0.1, wid: 0.012, cell: 0, segs: 1, curve: 0.2, cup: 0, roll: r() * 3, col: mul(S, 0.75 + r() * 0.5), c0: [0, 0.1, 0], soft: 0.85 }); } b.rev({ prof: PROF.sph(7), lon: 10, s: [0.095, 0.24, 0.1], rot: [0, 0, Math.PI / 2], at: [0, 0.105, 0], kind: K.inert, rib: (a, t) => 1 + 0.06 * Math.sin(a * 7 + t * 11), uv: (u, t) => cellUV(CELL.bark, t, u), col: (t, a) => mul(S, 0.75 + 0.2 * Math.sin(a * 9 + t * 20)) }); for (const x of [-0.09, 0.09]) b.tube(Array.from({ length: 11 }, (_, i) => [x, 0.105 + Math.sin(i / 10 * TAU) * 0.106, Math.cos(i / 10 * TAU) * 0.114]), 0.007, 4, L(0x9c7a44), { ao: false, kind: K.inert }); },
  wood(b, r) { const E = L(0xd9b884); [[0, 0.055, 0.055, 0], [0, 0.055, -0.06, 0.1], [0.01, 0.15, 0, -0.08]].forEach(([x, y, z, a], i) => { const c = Math.cos(a), s = Math.sin(a), h = 0.19, R = 0.052; const e = (t) => [x + c * h * t, y, z + s * h * t]; b.tube([e(-1), e(-0.3), e(0.4), e(1)], [R, R * 1.03, R * 0.97, R], 9, mul(L(PAL.bark), 1.7 + i * 0.2), { kind: K.inert, bark: 6, ph: i }); for (const q of [-1, 1]) b.rev({ prof: [[1, 0], [0.55, 0.04], [0.5, 0.05], [0, 0.05]], lon: 9, s: [R, 0.05 * q, R], at: e(q), rot: [0, -a, -Math.PI / 2], col: (t) => (t > 0.7 && t < 0.99 ? mul(E, 0.8) : E), kind: K.inert }); }); },
  manure(b, r) { const D = L(0x4a3420); b.rev({ prof: [[1, -0.05], [0.9, 0.25], [0.55, 0.62], [0, 0.85]], lon: 12, s: [0.12, 0.1, 0.12], rib: (a, t) => 1 + 0.12 * Math.sin(a * 3) + 0.08 * Math.sin(a * 7 + t * 5), col: (t, a) => mul(D, 0.8 + 0.25 * Math.sin(a * 5 + t * 9)), kind: K.inert }); for (let i = 0; i < 16; i++) { const a = i * GOLD, d = 0.1 * Math.sqrt(i / 16); b.leaf({ at: [Math.cos(a) * d, 0.085 * (1 - d * 7) + 0.008, Math.sin(a) * d], yaw: a * 1.7, pitch: 0.1, len: 0.07, wid: 0.008, cell: 0, segs: 1, curve: 0.3, cup: 0, col: L(PAL.straw), soft: 0.8 }); } },
  sack(b) { const S = L(0xc9b083); b.rev({ prof: [[0, 0], [0.8, 0], [1, 0.2], [0.98, 0.7], [0.72, 1.05], [0.3, 1.2], [0.5, 1.42], [0, 1.36]], lon: 14, s: [0.085, 0.15, 0.075], rib: (a, t) => 1 + 0.05 * Math.sin(a * 5 + t * 3), col: (t, a) => mul(S, 0.85 + 0.12 * Math.sin(a * 7 + t * 6)), kind: K.inert }); b.tube(Array.from({ length: 9 }, (_, i) => [Math.cos(i / 8 * TAU) * 0.03, 0.18, Math.sin(i / 8 * TAU) * 0.026]), 0.007, 4, L(PAL.rope), { ao: false, kind: K.inert }); },
};
/** Ürünün elde/sepette gösterilecek küçük Mesh'i. Dipte y=0, gerçek ölçüye yakın (metre). Bilinmeyen kimlik: küçük çuval. */
export function itemMesh(itemId) {
  const id = ITEMS_GEO[itemId] ? itemId : 'sack';
  if (!itemGeo.has(id)) { const b = new Build({ H: 1, sway: 0, tip: 0, ao: 0.25, aoH: 0.05 }); ITEMS_GEO[id](b, makeRng(77)); itemGeo.set(id, b.done()); }
  ITEM_MAT ||= flowerMat(0.001, 'crop-item'); const m = new THREE.Mesh(itemGeo.get(id), ITEM_MAT); m.castShadow = m.receiveShadow = true; m.name = 'item:' + itemId; return m;
}

// ---- Örnek havuzu: sahip (karo/yuva) başına n ardışık örnek, silinince son blok boşluğa taşınır -----------
class Pool {
  constructor(geo, n, cap, mats, sphere, group) {
    this.n = n; this.owners = []; this.at = new Map(); const N = n * cap; geo.setAttribute('aCond', this.cond = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4)); geo.setAttribute('aMisc', this.misc = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3));
    const m = this.mesh = new THREE.InstancedMesh(geo, mats.mat, N); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); m.customDepthMaterial = mats.depth; m.castShadow = mats.shadow; m.receiveShadow = true; m.boundingSphere = sphere; m.count = 0; m.visible = false;
    this.attrs = [m.instanceMatrix, m.instanceColor, this.cond, this.misc]; for (const a of this.attrs) a.setUsage(THREE.DynamicDrawUsage); group.add(m);
  }
  slot(owner) { let s = this.at.get(owner); if (s === undefined) { s = this.owners.length; this.owners.push(owner); this.at.set(owner, s); this.mesh.count = this.owners.length * this.n; this.mesh.visible = true; for (let i = 0; i < this.n; i++) this.misc.array[(s * this.n + i) * 3] = 0; } return s * this.n; }
  remove(owner) {
    const s = this.at.get(owner); if (s === undefined) return; const e = this.owners.length - 1; if (s !== e) { const o = this.owners[e]; for (const a of this.attrs) { const w = this.n * a.itemSize; a.array.copyWithin(s * w, e * w, (e + 1) * w); } this.owners[s] = o; this.at.set(o, s); }
    this.owners.pop(); this.at.delete(owner); this.mesh.count = e * this.n; this.mesh.visible = e > 0; this.dirty();
  }
  dirty() { for (const a of this.attrs) a.needsUpdate = true; }
  shake(owner, v) { const s = this.at.get(owner); if (s === undefined) return; for (let i = 0; i < this.n; i++) this.misc.array[(s * this.n + i) * 3] = v; this.misc.needsUpdate = true; }
}

export function createCrops(ctx) {
  const group = new THREE.Group(); group.name = 'crops'; const quality = ctx.quality || 'high';
  const mat = flowerMat(0.5, 'crop'), depth = cropDepthMaterial(atlas()), mats = { mat, depth, shadow: true }, seedMats = { mat, depth, shadow: false };
  const fieldSphere = new THREE.Sphere(new THREE.Vector3((FIELD_RECT.minX + FIELD_RECT.maxX) / 2, FARM_Y + 0.6, (FIELD_RECT.minZ + FIELD_RECT.maxZ) / 2), 11.8), orchSphere = new THREE.Sphere(new THREE.Vector3(22, FARM_Y + 1.6, 16), 10.5);
  const pools = new Map(), m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), tileNow = new Array(TILE_COUNT).fill(null), tileSig = new Float64Array(TILE_COUNT).fill(-1), treeNow = ORCHARD.map(() => null), treeSig = new Float64Array(ORCHARD.length).fill(-1);
  const pool = (key) => {
    let p = pools.get(key); if (p) return p; const [kind, id] = key.split(':'), r = makeRng(key.length * 131 + key.charCodeAt(key.length - 1) * 7 + 3);
    if (kind === 'c2' || kind === 'c4') p = new Pool(PLANTS[id](r, +kind[1]).done(), LAYOUT[id].spots.length, TILE_COUNT, mats, fieldSphere, group);
    else if (kind === 'sp') p = new Pool(SPROUTS[id](r).done(), id === 'blades' ? 1 : 4, TILE_COUNT, seedMats, fieldSphere, group);
    else if (kind === 'tree') p = new Pool(treeGeo(id, quality), 1, ORCHARD.length, { ...mats, shadow: true }, orchSphere, group);
    else if (kind === 'sap') p = new Pool(saplingGeo(id), 1, ORCHARD.length, mats, orchSphere, group);
    else p = new Pool(pitGeo(), 1, ORCHARD.length, seedMats, orchSphere, group);
    pools.set(key, p); return p;
  };
  const put = (p, i, x, y, z, yaw, sx, sy, sz, c, cond, misc) => {
    m4.compose(pos.set(x, y, z), quat.setFromAxisAngle(Y, yaw), scl.set(sx, sy, sz)).toArray(p.mesh.instanceMatrix.array, i * 16); p.mesh.instanceColor.array.set(c, i * 3); p.cond.array.set(cond, i * 4); const s = p.misc.array[i * 3]; p.misc.array.set(misc, i * 3); p.misc.array[i * 3] = s;
  };
  const jitter = new Float32Array(TILE_COUNT * 4 * 4); { const r = makeRng(909); for (let i = 0; i < jitter.length; i++) jitter[i] = r(); }

  function setTile(i, t) {
    const c = t && t.crop && CROPS[t.crop.id] ? t.crop : null; let key = null, st = 0, f = 0;
    if (c) { const g4 = clamp(c.g, 0, 1) * (CROP_STAGES - 1); st = c.ripe ? 4 : Math.min(4, Math.floor(g4 + 1e-6)); f = st === 4 ? 1 : g4 - st; const la = LAYOUT[c.id]; key = st === 0 ? 'sp:seed' : st === 1 ? 'sp:' + la.sprout : (st === 2 ? 'c2:' : 'c4:') + c.id; }
    if (tileNow[i] && tileNow[i] !== key) pools.get(tileNow[i]).remove(i); tileNow[i] = key; if (!key) return;
    const p = pool(key), s = p.slot(i), la = LAYOUT[c.id], ctr = tileCenter(i), spots = la.spots, cover = !!t.cover, hp = clamp(c.hp ?? 1, 0, 1), dead = c.dead ? 1 : 0;
    // olgun soğanın yaprakları kendiliğinden yatar; çok biçilen bitki hafif yorulur
    const wilt = dead ? 1 : clamp(1 - smoothstep(0.12, 0.8, hp) + (st === 4 && c.id === 'onion' ? 0.22 : 0) + Math.min(c.cuts || 0, 5) * 0.025, 0, 1), pest = dead ? 0 : clamp(c.pest || 0, 0, 1), m = clamp(t.m ?? 0.5, 0, 1);
    let sc = 1, fruit = 0, flower = 0; if (st === 0) { sc = 1; flower = smoothstep(0.35, 0.95, f); } else if (st === 1) sc = lerp(0.5, 1, f) * la.ss; else if (st === 2) sc = lerp(la.h2[0], 1, f); else if (st === 3) { sc = lerp(la.h4, 0.95, f); fruit = lerp(0.12, 0.78, smoothstep(0.25, 1, f)); flower = 1; } else { fruit = 1; flower = c.ripe ? 0.3 : 0.5; }
    const top = st >= 2 ? HEIGHT[c.id][st === 2 ? 0 : 1] * sc : 0.25 * sc, sq = cover ? Math.min(1, COVER_H / top) : 1, ripe = st === 4 ? (c.ripe ? 1 : 0.45) : c.id === 'eggplant' ? 0.45 : c.id === 'cabbage' || c.id === 'onion' ? 0.8 : 0.25 * f;
    for (let j = 0; j < p.n; j++) {
      const q = i * 16 + (j % 4) * 4, a = jitter[q], b = jitter[q + 1], e = jitter[q + 2], h = jitter[q + 3], used = j < spots.length, one = p.n === 1, sp = spots[Math.min(j, spots.length - 1)], jt = la.sq || one ? 0 : 0.09, k = used ? sc * (0.9 + 0.2 * e) : 0, yaw = one && la.sq ? Math.floor(a * 4) * Math.PI / 2 + (c.id === 'wheat' ? 0 : (b - 0.5) * 0.3) : a * TAU, v = 0.92 + 0.16 * h, hue = (b - 0.5) * 0.09;
      const soil = st === 0 ? lerp(1.0, 0.6, m) : 1, w = cover && st >= 2 ? 0.86 : 1; put(p, s + j, ctr.x + sp[0] * w + (a - 0.5) * jt, FARM_Y + BED, ctr.z + sp[1] * w + (b - 0.5) * jt, yaw, k * w, k * sq, k * w, [(v + hue) * soil, v * soil, (v - hue) * soil], [wilt, pest, dead, ripe], [0, fruit, flower]);
    }
    p.dirty();
  }
  function setSlot(i, t) {
    const { x, z } = ORCHARD[i], y = heightAt(x, z), pit = pool('pit:0'), m = t ? clamp(t.m ?? 0.5, 0, 1) : 0.2, so = lerp(1.05, 0.62, m), r = jitter[i * 4], s0 = pit.slot(i); put(pit, s0, x, y, z, r * TAU, t ? 0.92 : 1, t ? 0.8 : 1, t ? 0.92 : 1, [so, so, so], [0, 0, 0, 1], [0, t ? 0 : 1, 0]); pit.dirty();
    const id = t && TREES[t.kind] ? t.kind : null, tt = !id ? 0 : t.grown === true || t.grown === 1 ? 1 : typeof t.grown === 'number' && t.grown > 0 ? t.grown : clamp((t.age || 0) / FRUIT_TREES[t.kind].matureDays, 0, 0.97), key = !id ? null : (tt < 0.3 ? 'sap:' : 'tree:') + id;
    if (treeNow[i] && treeNow[i] !== key) pools.get(treeNow[i]).remove(i); treeNow[i] = key; if (!key) return;
    const p = pool(key), s = p.slot(i), hp = clamp(t.hp ?? 1, 0, 1), wilt = clamp(1.1 - smoothstep(0.05, 0.75, hp) * 1.1 + (m < 0.12 ? 0.12 : 0), 0, 1.1), sc = tt < 0.3 ? lerp(0.72, 1.3, tt / 0.3) : lerp(0.4, 1, (tt - 0.3) / 0.7) * (0.96 + 0.08 * jitter[i * 4 + 1]), v = 0.94 + 0.12 * jitter[i * 4 + 2], fr = clamp(t.fruit || 0, 0, 1);
    put(p, s, x, y, z, jitter[i * 4 + 3] * TAU, sc, sc, sc, [v, v, v], [wilt, 0, 0, t.ripe ? 1 : 0.35 * fr * fr], [0, fr > 0.02 ? lerp(0.25, 1, fr) : 0, 0]); p.dirty();
  }
  mats.shadow = quality !== 'low';
  const Qz = (v, n) => Math.round(clamp(v ?? 0, 0, 1) * n), shakes = [];
  return {
    group,
    syncTiles(tiles) {
      for (let i = 0; i < TILE_COUNT; i++) {
        const t = tiles && tiles[i], c = t && t.crop; let sig = 0;
        if (c) { const id = CROP_IDS.indexOf(c.id) + 1, st0 = c.g < 0.25 && !c.ripe; sig = id + 16 * (Qz(c.g, 240) + 256 * (Qz(c.hp ?? 1, 40) + 64 * (Qz(c.pest, 30) + 32 * ((c.dead ? 1 : 0) + (c.ripe ? 2 : 0) + (t.cover ? 4 : 0) + 8 * (Math.min(c.cuts || 0, 7) + 8 * (st0 ? Qz(t.m, 10) : 0)))))); }
        if (sig !== tileSig[i]) { tileSig[i] = sig; setTile(i, t); }
      }
    },
    syncOrchard(orchard) {
      for (let i = 0; i < ORCHARD.length; i++) {
        const t = orchard && orchard[i]; let sig = 0; if (t) { const g = t.grown === true ? 1 : typeof t.grown === 'number' ? t.grown : 0; sig = 1 + ['olive', 'apple', 'fig', 'orange'].indexOf(t.kind) + 8 * (Qz(g || (t.age || 0) / 40, 400) + 512 * (Qz(t.hp ?? 1, 40) + 64 * (Qz(t.m ?? 0.5, 12) + 16 * (Qz(t.fruit, 60) + 64 * ((t.ripe ? 1 : 0) + (t.grown === true ? 2 : 0)))))); }
        if (sig !== treeSig[i]) { treeSig[i] = sig; setSlot(i, t || null); }
      }
    },
    /** Karodaki bitkiler kısa sallanır (hasat, çapa). */
    shake(tile) { const s = shakes.find((q) => q.i === tile && !q.tree); if (s) s.t = 0; else shakes.push({ i: tile, t: 0, tree: false }); },
    /** Ek: meyve toplarken ağacı salla (yuva numarası). */
    shakeTree(slot) { const s = shakes.find((q) => q.i === slot && q.tree); if (s) s.t = 0; else shakes.push({ i: slot, t: 0, tree: true }); },
    update(dt) {
      for (let k = shakes.length - 1; k >= 0; k--) { const s = shakes[k]; s.t += dt; const v = s.t > 0.55 ? 0 : Math.pow(1 - s.t / 0.55, 2) * (s.tree ? 0.22 : 1), key = (s.tree ? treeNow : tileNow)[s.i]; if (key) pools.get(key).shake(s.i, v); if (!v) shakes.splice(k, 1); }
    },
    setQuality(q) { for (const [k, p] of pools) p.mesh.castShadow = !/^(sp|pit)/.test(k) && (q !== 'low' || k.startsWith('tree')); mats.shadow = q !== 'low'; },
  };
}
