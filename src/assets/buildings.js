// Yapılar ve çiftlik eşyası: ev, ahır, kümes, ağıllar, kuyu, pazar, iskele, kayık, deniz feneri...
// Statik parçalar bölge bölge tek geometride toplanır; yüzey türü 'aS' özniteliğiyle (u, v, tohum, tür) shader'a gider.
import * as THREE from 'three';
import { env, farmMaterial, PAL, pickEnv, FOG_PARS, FOG_UNIFORMS } from '../shared/env.js';
import {
  heightAt, makeRng, fbm, vnoise, clamp, lerp, smoothstep, HOUSE, BARN, GOAT_PEN, COOP, HEN_YARD, WELL, MARKET, COMPOST, WOODPILE,
  CHOP_BLOCK, WHETSTONE, CHEST, BENCH, PIER, BOAT, LIGHTHOUSE, FIELD_RECT,
} from '../shared/layout.js';

export const CREDITS = [
  { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW', use: { tr: 'Taş, sıva ve ahşap yüzey gürültüsü', en: 'Stone, plaster and wood surface noise' } },
  { name: 'Bump Mapping Unparametrized Surfaces on the GPU', author: 'Morten S. Mikkelsen', license: 'teknik / technique', url: 'https://mmikk.github.io/papers3d/mm_sfgrad_bump.pdf', use: { tr: 'Yapı yüzeylerinde kabartma (teknik)', en: 'Surface relief on buildings (technique)' } },
];

// ---- Yüzey türleri ---------------------------------------------------------
const K = { PLAIN: 0, PLASTER: 1, STONE: 2, WOOD: 3, BOARDS: 4, PAINT: 5, TILE: 6, ROCK: 7, GLASS: 8, LAMP: 9, STRAW: 10, WATTLE: 11, CLOTH: 12, LEAF: 13, GRAPE: 14, IRON: 15, LOGEND: 16, WATER: 17, HERB: 18 };

const SURF_PARS = /* glsl */`
varying vec4 vS; uniform float uLamp; uniform float uWin; uniform float uStoveF;
vec3 sfEm; float sfRough;
// Düzensiz sıralı moloz taş örgü: x yükseklik, y taş kimliği, z taş(1)/derz(0)
vec3 sfMas(vec2 p){
  p += (vec2(vnoise(p * 2.3), vnoise(p * 2.3 + 19.0)) - 0.5) * 0.17;
  float rh = 0.27, r = floor(p.y / rh), fy = fract(p.y / rh), w = mix(0.36, 0.58, hash12(vec2(r, 3.0)));
  float x = p.x / w + hash12(vec2(r, 7.0)) * 9.0, c = floor(x), fx = fract(x), sp = hash12(vec2(c, r) + 0.5), cut = mix(0.36, 0.64, fract(sp * 7.3)), ww = w;
  if (sp > 0.55) { if (fx < cut) { fx /= cut; ww *= cut; } else { fx = (fx - cut) / (1.0 - cut); c += 0.37; ww *= 1.0 - cut; } }
  vec2 q = abs(vec2(fx, fy) - 0.5) * vec2(ww, rh) - (0.5 * vec2(ww, rh) - 0.06);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), m = 1.0 - smoothstep(0.025, 0.055, d);
  return vec3(m * (0.72 + 0.28 * hash12(vec2(c, r) + 2.0)), hash12(vec2(c * 1.7, r)), m);
}
float sfPeel(vec2 uv, float wear){ return smoothstep(0.0, 0.03, 0.72 * vnoise(uv * 1.25 + 5.0) + 0.2 * vnoise(uv * 5.0 + 1.0) + 0.08 * vnoise(uv * 17.0) + wear * 0.27 - 0.87); }
vec2 sfGrain(vec2 uv, float s, float det){
  float g = vnoise(vec2(uv.x * 1.4 + s * 37.0, uv.y * 34.0 + s * 61.0));
  float c = smoothstep(0.70, 0.92, vnoise(vec2(uv.x * 0.9 + s * 11.0, uv.y * 27.0 + s * 17.0)));
  return vec2(mix(0.5, g, det), c * det);
}
float sfHeight(int k, vec2 uv, float s, float det, float mid){
  if (k == 1) { float pl = 0.03 * fbm3(uv * 2.1) + 0.003 * vnoise(uv * 32.0) * det; return mix(pl + 0.012, sfMas(uv).x * 0.022, sfPeel(uv, s)) * mid; }
  if (k == 2) { vec3 m = sfMas(uv); return (m.x * 0.035 + 0.006 * vnoise(uv * 21.0) * det) * mid; }
  if (k == 3 || k == 5) { vec2 g = sfGrain(uv, s, det); return k == 3 ? g.x * 0.0045 - g.y * 0.006 : g.x * 0.0016 - g.y * 0.002; }
  if (k == 4) { float b = uv.y / 0.19, f = fract(b), e = min(f, 1.0 - f) * 0.19; vec2 g = sfGrain(uv, hash12(vec2(floor(b), s * 9.0)), det); return (smoothstep(0.0, 0.012, e) * 0.012 + hash12(vec2(floor(b), 4.0)) * 0.004) * mid + g.x * 0.003 - g.y * 0.005; }
  if (k == 6) return 0.004 * vnoise(uv * 30.0 + s * 40.0) * det;
  if (k == 7) return (0.014 * vnoise(uv * 9.0 + s * 50.0) + 0.006 * vnoise(uv * 27.0 + s * 20.0)) * det;
  if (k == 10) return (vnoise(vec2(uv.x * 7.0 + s * 9.0, uv.y * 62.0)) * 0.007 + vnoise(vec2((uv.x + uv.y) * 46.0, (uv.x - uv.y) * 7.0) + s * 5.0) * 0.008) * det;
  if (k == 11) { float r = floor(uv.y / 0.05), f = fract(uv.y / 0.05) * 2.0 - 1.0; return sqrt(max(0.0, 1.0 - f * f)) * (0.6 + 0.4 * sin(uv.x * 9.4 + r * 3.14159)) * 0.02 * mid; }
  if (k == 12) return 0.012 * vnoise(uv * vec2(5.0, 2.0) + s * 8.0);
  if (k == 15) return 0.002 * vnoise(uv * 40.0) * det;
  if (k == 17) return 0.006 * (vnoise(vWPos.xz * 5.0 + uTime * 0.35) + vnoise(vWPos.zx * 9.0 - uTime * 0.5) * 0.5);
  return 0.0;
}
vec3 sfSky(vec3 N, vec3 V, float f0){
  vec3 R = reflect(-V, N); float fr = f0 + (1.0 - f0) * pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.6, 0.0, 1.0)); sky = mix(sky * 0.35, sky, smoothstep(-0.12, 0.08, R.y));
  return sky * fr;
}
`;

const SURF_COLOR = /* glsl */`
  int sk = int(vS.w + 0.5); vec2 su = vS.xy; float ss = vS.z;
  float spx = max(length(dFdx(su)), length(dFdy(su)));
  float sdet = 1.0 - smoothstep(0.006, 0.035, spx), smid = 1.0 - smoothstep(0.05, 0.22, spx);
  sfEm = vec3(0.0); sfRough = 0.9;
  vec3 sN = normalize(vWNrm) * (gl_FrontFacing ? 1.0 : -1.0), sV = normalize(cameraPosition - vWPos);
  vec3 sc = diffuseColor.rgb;
  if (sk == 1) {
    float n = fbm3(su * 0.9 + 2.0), pe = sfPeel(su, ss); vec3 m = sfMas(su);
    sc *= 0.86 + 0.24 * n;
    sc *= mix(vec3(1.0), vec3(0.93, 0.87, 0.76), smoothstep(0.42, 0.75, vnoise(vec2(su.x * 5.0, su.y * 0.45) + 7.0)) * 0.75);            // yağmur izi
    float gr = smoothstep(0.75, 0.0, su.y + (vnoise(su * 3.1) - 0.5) * 0.5); sc = mix(sc, vec3(0.42, 0.33, 0.22), gr * 0.5);                // yere yakın toprak sıçraması
    float cr = smoothstep(0.035, 0.0, abs(vnoise(su * 1.9 + 31.0) - 0.5)) * smoothstep(0.55, 0.7, vnoise(su * 0.7 + 3.0)) * sdet; sc *= 1.0 - 0.35 * cr;
    vec3 st = mix(vec3(0.42, 0.35, 0.25), vec3(0.60, 0.53, 0.42), m.y) * (0.8 + 0.4 * vnoise(su * 11.0));
    st = mix(vec3(0.50, 0.44, 0.35), st, m.z); sc = mix(sc, st * (diffuseColor.g + 0.12), pe);
  } else if (sk == 2) {
    vec3 m = sfMas(su); float n = vnoise(su * 10.0);
    vec3 st = sc * mix(0.72, 1.28, m.y) * mix(vec3(1.0), vec3(1.10, 0.99, 0.84), hash12(vec2(m.y * 91.0, 2.0))) * (0.8 + 0.4 * n);
    sc = mix(sc * vec3(0.62, 0.58, 0.52), st, mix(1.0, m.z, smid)); sc = mix(sc, sc * vec3(0.72, 0.80, 0.52), smoothstep(0.55, 0.8, fbm3(su * 1.7 + 9.0)) * 0.6);
  } else if (sk == 3) {
    vec2 g = sfGrain(su, ss, sdet); float kn = smoothstep(0.16, 0.02, length((fract(su * vec2(0.8, 3.1) + ss * 7.0) - 0.5) * vec2(1.6, 0.42))) * step(0.55, fract(ss * 13.7 + floor(su.x * 0.8 + ss * 7.0) * 0.37)) * sdet;
    sc *= (0.76 + 0.44 * g.x) * (1.0 - 0.5 * g.y) * (1.0 - 0.45 * kn); sc = mix(sc, vec3(dot(sc, vec3(0.33))) * vec3(1.04, 1.0, 0.93), 0.28 * vnoise(su * vec2(0.6, 5.0) + ss * 3.0));
  } else if (sk == 4) {
    float b = su.y / 0.19, f = fract(b), id = hash12(vec2(floor(b), ss * 9.0)), e = min(f, 1.0 - f) * 0.19; vec2 g = sfGrain(su, id, sdet);
    sc *= (0.72 + 0.5 * id) * (0.76 + 0.44 * g.x) * (1.0 - 0.5 * g.y) * mix(0.9, mix(0.25, 1.0, smoothstep(0.0, 0.011, e)), smid);
    sc = mix(sc, vec3(dot(sc, vec3(0.33))), 0.35 * smoothstep(1.4, 0.0, su.x) * vnoise(su * 2.0));
  } else if (sk == 5) {
    vec2 g = sfGrain(su, ss, sdet); float ch = smoothstep(0.66, 0.74, vnoise(vec2(su.x * 5.0, su.y * 26.0) + ss * 50.0) * 0.62 + vnoise(su * 2.3 + ss * 9.0) * 0.45);
    sc *= 0.86 + 0.26 * g.x; sc = mix(sc, vec3(0.36, 0.31, 0.25) * (0.7 + 0.6 * g.x), ch * 0.85 * sdet); sfRough = mix(0.62, 0.92, ch);
  } else if (sk == 6) {
    float n = vnoise(su * 5.0 + ss * 30.0); sc *= 0.82 + 0.36 * n;
    float li = smoothstep(0.62, 0.78, fbm3(vWPos.xz * 1.1 + vWPos.y + ss)); sc = mix(sc, vec3(0.50, 0.47, 0.32), li * 0.5 * smoothstep(0.35, 0.65, n));
    sfRough = 0.86;
  } else if (sk == 7) {
    float n = fbm3(su * 6.0 + ss * 31.0); sc *= 0.74 + 0.52 * n; sc = mix(sc, sc * vec3(0.78, 0.84, 0.58), smoothstep(0.55, 0.75, vnoise(su * 3.0 + ss * 12.0)) * 0.45);
  } else if (sk == 8) {
    vec2 q = su; float cur = smoothstep(0.30, 0.42, abs(q.x - 0.5) + 0.05 * sin(q.y * 9.0)), lace = 0.75 + 0.25 * sin(q.x * 95.0);
    sc = mix(sc, vec3(0.30, 0.28, 0.24) * lace, cur * 0.45); sfRough = 0.18;
    float g = 1.15 - 0.75 * length((q - vec2(0.5, 0.35)) * vec2(1.1, 0.9)); vec3 warm = mix(vec3(1.0, 0.34, 0.07), vec3(1.0, 0.52, 0.17), g);
    float fl = 1.0 + uStoveF * (0.16 * sin(uTime * 9.0 + ss * 9.0) + 0.12 * sin(uTime * 14.3 + 1.0) + 0.10 * (vnoise(vec2(uTime * 6.0, ss)) - 0.5));
    sfEm = warm * g * mix(1.0, 0.55 * lace, cur) * (0.95 + 0.6 * uStoveF) * fl * uWin + sfSky(sN, sV, 0.08) * (1.0 - 0.8 * uWin);
  } else if (sk == 9) {
    sfRough = 0.2; sfEm = vec3(1.0, 0.60, 0.22) * 5.5 * uLamp * (0.93 + 0.07 * sin(uTime * 7.0 + ss * 40.0)) + sfSky(sN, sV, 0.10) * (1.0 - uLamp);
  } else if (sk == 10) {
    float a = vnoise(vec2(su.x * 7.0 + ss * 9.0, su.y * 62.0)), b = vnoise(vec2((su.x + su.y) * 46.0, (su.x - su.y) * 7.0) + ss * 5.0);
    sc *= mix(1.0, 0.5 + 0.55 * a + 0.5 * b, max(sdet, 0.35)); sc *= 0.85 + 0.3 * vnoise(su * 4.0 + ss * 7.0);
  } else if (sk == 11) {
    float r = floor(su.y / 0.05), f = fract(su.y / 0.05) * 2.0 - 1.0, w = 0.5 + 0.5 * sin(su.x * 9.4 + r * 3.14159), id = hash12(vec2(r, floor(su.x / 1.3 + hash12(vec2(r, 1.0)))));
    float sh = sqrt(max(0.0, 1.0 - f * f)); sc *= mix(0.72, (0.25 + 0.85 * sh) * (0.55 + 0.45 * w), smid) * (0.7 + 0.6 * id); sc = mix(sc, sc * vec3(1.2, 0.96, 0.7), step(0.7, id));
  } else if (sk == 12) {
    sc *= 0.88 + 0.2 * vnoise(su * 2.5 + ss * 9.0); sfRough = 0.95;
  } else if (sk == 13) {
    float au = smoothstep(2.05, 2.75, uSeason + ss * 0.35 - 0.15) * (1.0 - smoothstep(3.7, 4.0, uSeason)); sc = mix(sc, mix(vec3(0.50, 0.30, 0.05), vec3(0.42, 0.10, 0.03), fract(ss * 5.7)), au);
    sc *= 0.8 + 0.4 * su.y; sfRough = 0.7; sfEm = sc * uKeyColor * max(dot(-sN, uKeyDir), 0.0) * 0.20;
  } else if (sk == 14) {
    if (uSeason < 1.15 || uSeason > 2.8) discard;
    sfRough = 0.45; sc = mix(vec3(0.20, 0.33, 0.07), sc, smoothstep(1.3, 1.9, uSeason + ss * 0.2));
  } else if (sk == 15) {
    float ru = smoothstep(0.55, 0.75, fbm3(su * 7.0 + ss * 9.0)); sc = mix(sc, vec3(0.23, 0.10, 0.045), ru * 0.55); sfRough = mix(0.5, 0.9, ru);
  } else if (sk == 16) {
    float r = length(su) + 0.012 * vnoise(su * 9.0 + ss * 20.0), a = atan(su.y, su.x); sc *= 0.80 + 0.22 * sin(r * 230.0 + ss * 9.0) * sdet;
    sc *= 1.0 - 0.5 * smoothstep(0.80, 1.0, vnoise(vec2(a * 5.0 + ss * 30.0, r * 3.0))) * sdet; sc = mix(sc, sc * 0.55, smoothstep(0.0, 1.0, vnoise(su * 14.0 + ss * 9.0)) * 0.4);
  } else if (sk == 17) {
    sfRough = 0.08; sfEm = sfSky(normalize(sN + vec3(vnoise(vWPos.xz * 6.0 + uTime * 0.4) - 0.5, 0.0, vnoise(vWPos.zx * 6.0 - uTime * 0.4) - 0.5) * 0.14), sV, 0.05) * 0.9;
  } else if (sk == 18) {
    sfRough = 0.75; sfEm = sc * uKeyColor * max(dot(-sN, uKeyDir), 0.0) * 0.16;
  } else { sc *= 0.9 + 0.2 * vnoise(su * 8.0 + ss * 9.0); }
  diffuseColor.rgb = sc;
  float fmSnow = 0.0;`;

// Yüksek kalitede yükseklik üç noktada örneklenir (düzgün kabartma); ortada ekran türevi; düşükte kabartma yok.
const surfNormal = (q) => (q === 'low' ? '' : /* glsl */`
  if (sk != 8 && sk != 9 && sk != 13 && sk != 14 && sk != 18) {
    float h0 = sfHeight(sk, su, ss, sdet, smid);
    ${q === 'high' ? 'vec2 dH = vec2(sfHeight(sk, su + dFdx(su), ss + dFdx(ss), sdet, smid), sfHeight(sk, su + dFdy(su), ss + dFdy(ss), sdet, smid)) - h0; if (sk == 17) dH = vec2(dFdx(h0), dFdy(h0));' : 'vec2 dH = vec2(dFdx(h0), dFdy(h0));'}
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), R1 = cross(py, normal), R2 = cross(normal, px); float dt = dot(px, R1) * faceDirection;
    vec3 gr = sign(dt) * (dH.x * R1 + dH.y * R2) * 1.5; vec3 bn = abs(dt) * normal - gr; if (dot(bn, bn) > 1e-20) normal = normalize(bn);
  }`);

function surfaceMaterial(U, state, params, opts) {
  const mat = farmMaterial({ vertexColors: true, ...params }, {
    ...opts, key: 'yapi' + (opts.key || ''),
    extend(sh) {
      Object.assign(sh.uniforms, U);
      const rep = (src, a, b) => src.replace(a, () => b);
      sh.vertexShader = rep(rep(sh.vertexShader, '#include <common>', '#include <common>\nattribute vec4 aS; varying vec4 vS;'), '#include <begin_vertex>', '#include <begin_vertex>\n  vS = aS;');
      let f = sh.fragmentShader;
      f = rep(f, 'void main() {', SURF_PARS + '\nvoid main() {');
      f = rep(f, 'float fmSnow = 0.0;', SURF_COLOR.trim());
      f = rep(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = sfRough;');
      f = rep(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + surfNormal(state.q));
      f = rep(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += sfEm;');
      sh.fragmentShader = f;
    },
  });
  const base = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => base() + '|' + state.q;
  return mat;
}

// ---- Geometri kurucu --------------------------------------------------------
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _ax = new THREE.Vector3(), _bx = new THREE.Vector3(), _d = new THREE.Vector3();

/** Ortak dönüşüm yığını: at(x,y,z, r, fn); r sayı (y ekseni) ya da [rx,ry,rz] */
class Xform {
  constructor() { this.m = new THREE.Matrix4(); }
  at(x, y, z, r, fn) {
    const old = this.m.clone(), e = Array.isArray(r) ? r : [0, r, 0];
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'YXZ')), new THREE.Vector3(1, 1, 1)));
    fn(); this.m.copy(old);
  }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
}

const rawCache = new Map();
/** Pahlı kutu (kenarları ışık tutar); b=0 düz kutu */
function rawBox(w, h, d, b) {
  const key = `b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${b.toFixed(3)}`; let R = rawCache.get(key); if (R) return R;
  const p = [], n = [], e = [], H = [w / 2, h / 2, d / 2];
  const tri = (a, c, f, nr, edge) => {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = f[0] - a[0], vy = f[1] - a[1], vz = f[2] - a[2];
    const flip = (uy * vz - uz * vy) * nr[0] + (uz * vx - ux * vz) * nr[1] + (ux * vy - uy * vx) * nr[2] < 0;
    for (const q of flip ? [a, f, c] : [a, c, f]) { p.push(...q); n.push(...nr); e.push(edge); }
  };
  const quad = (a, c, f, g, nr, edge) => { tri(a, c, f, nr, edge); tri(a, f, g, nr, edge); };
  const P = (sg, ax) => sg.map((s, i) => s * (H[i] - (i === ax ? 0 : b)));
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, nr = [0, 0, 0]; nr[ax] = s;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, g]) => { const sg = [0, 0, 0]; sg[ax] = s; sg[o1] = a; sg[o2] = g; return P(sg, ax); });
    quad(...c, nr, 0);
  }
  if (b > 0) {
    for (let ax = 0; ax < 3; ax++) { // ax boyunca uzanan pahlar
      const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3;
      for (const a of [-1, 1]) for (const g of [-1, 1]) {
        const sg = (t) => { const q = [0, 0, 0]; q[ax] = t; q[o1] = a; q[o2] = g; return q; }, nr = [0, 0, 0]; nr[o1] = a * Math.SQRT1_2; nr[o2] = g * Math.SQRT1_2;
        quad(P(sg(-1), o1), P(sg(1), o1), P(sg(1), o2), P(sg(-1), o2), nr, 1);
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const sg = [x, y, z], k = 1 / Math.sqrt(3); tri(P(sg, 0), P(sg, 1), P(sg, 2), [x * k, y * k, z * k], 1); }
  }
  R = { p, n, e, dim: [w, h, d] }; rawCache.set(key, R); return R;
}
/** Enlem-boylam küre (yarıçap 1) */
function rawBall(a, b) {
  const key = `s${a},${b}`; let R = rawCache.get(key); if (R) return R;
  const p = [], P = (i, j) => { const t = (i / a) * Math.PI * 2, f = (j / b) * Math.PI; return [Math.cos(t) * Math.sin(f), Math.cos(f), Math.sin(t) * Math.sin(f)]; };
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
    const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1);
    if (j > 0) p.push(...A, ...B, ...C); if (j < b - 1) p.push(...A, ...C, ...D);
  }
  R = { p, n: p.slice(), dim: [2, 2, 2] }; rawCache.set(key, R); return R;
}

class Builder {
  constructor(X, rng, sway = false) { this.X = X; this.rng = rng; this.P = []; this.N = []; this.C = []; this.S = []; this.W = sway ? [] : null; this.ao = null; }
  get tris() { return this.P.length / 9; }
  /** Yerel (yığın uzayı) köşe */
  vert(x, y, z, nx, ny, nz, u, v, seed, k, sw = 0, mul = 1) {
    _v.set(x, y, z).applyMatrix4(this.X.m); _w.set(nx, ny, nz).transformDirection(this.X.m);
    if (this.ao) mul *= this.ao(x, y, z);
    this.P.push(_v.x, _v.y, _v.z); this.N.push(_w.x, _w.y, _w.z); this.C.push(_c.r * mul, _c.g * mul, _c.b * mul); this.S.push(u, v, seed, k); if (this.W) this.W.push(sw);
  }
  color(col, jit = 0.1) { _c.set(col); const m = 1 + (this.rng() - 0.5) * 2 * jit, h = (this.rng() - 0.5) * jit * 0.5; _c.setRGB(_c.r * m * (1 + h), _c.g * m, _c.b * m * (1 - h)); return _c; }
  /** Ham parça: o:{p,r,s,seed,jit,sway,uvs,fade(x,y,z)->çarpan} */
  raw(R, k, col, o = {}) {
    const { p = [0, 0, 0], r = [0, 0, 0], s = 1, jit = 0.1, sway = 0, uvs = 1, fade = null } = o, sc = Array.isArray(s) ? s : [s, s, s], seed = o.seed ?? this.rng();
    const m = new THREE.Matrix4().compose(_s.set(...p), _q.setFromEuler(_e.set(...r)), _w.set(1, 1, 1)), e = m.elements;
    this.color(col, jit); const br = _c.r, bg = _c.g, bb = _c.b;
    const D = [R.dim[0] * sc[0], R.dim[1] * sc[1], R.dim[2] * sc[2]], L = D[0] >= D[1] && D[0] >= D[2] ? 0 : D[1] >= D[2] ? 1 : 2, o1 = (L + 1) % 3, o2 = (L + 2) % 3, q = [0, 0, 0], n = [0, 0, 0];
    for (let i = 0; i < R.p.length; i += 3) {
      for (let a = 0; a < 3; a++) { q[a] = R.p[i + a] * sc[a]; n[a] = R.n[i + a] / sc[a]; }
      const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
      const an = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])]; let u, v;
      if (an[L] > 0.8) { u = q[o1]; v = q[o2]; } else if (an[o1] > an[o2]) { u = q[L]; v = q[o2] + 1.7; } else { u = q[L]; v = q[o1] + 0.6; }
      const mul = (R.e && R.e[i / 3] ? 1.16 : 1) * (fade ? fade(q[0], q[1], q[2]) : 1);
      _c.setRGB(br * mul, bg * mul, bb * mul);
      const sw = typeof sway === 'function' ? sway(q[0], q[1], q[2]) : sway;
      this.vert(e[0] * q[0] + e[4] * q[1] + e[8] * q[2] + e[12], e[1] * q[0] + e[5] * q[1] + e[9] * q[2] + e[13], e[2] * q[0] + e[6] * q[1] + e[10] * q[2] + e[14],
        e[0] * n[0] + e[4] * n[1] + e[8] * n[2], e[1] * n[0] + e[5] * n[1] + e[9] * n[2], e[2] * n[0] + e[6] * n[1] + e[10] * n[2], u * uvs, v * uvs, seed, k, sw);
    }
  }
  box(w, h, d, k, col, o = {}) { this.raw(rawBox(w, h, d, o.b ?? 0), k, col, o); }
  ball(rx, ry, rz, k, col, o = {}) { this.raw(rawBall(o.a ?? 7, o.n ?? 4), k, col, { ...o, s: [rx, ry, rz] }); }
  /** a'dan b'ye eğri büğrü dal/direk/ip */
  pole(a, b, r0, r1, k, col, { seg = 1, sides = 6, wob = 0, caps = true, sag = 0, seed = this.rng(), jit = 0.12, endK = null, endCol = null, sway = 0 } = {}) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length(); _d.normalize();
    _ax.set(0, 1, 0); if (Math.abs(_d.y) > 0.9) _ax.set(1, 0, 0); _ax.cross(_d).normalize(); _bx.copy(_d).cross(_ax);
    const ax = _ax.clone(), bx = _bx.clone(), d = _d.clone(), rings = [], N = sides;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, w1 = i && i < seg ? (this.rng() - 0.5) * 2 * wob : 0, w2 = i && i < seg ? (this.rng() - 0.5) * 2 * wob : 0;
      rings.push([lerp(a[0], b[0], t) + ax.x * w1 + bx.x * w2, lerp(a[1], b[1], t) + ax.y * w1 + bx.y * w2 - sag * 4 * t * (1 - t), lerp(a[2], b[2], t) + ax.z * w1 + bx.z * w2, lerp(r0, r1, t) * (1 + (wob ? (this.rng() - 0.5) * 0.18 : 0))]);
    }
    this.color(col, jit); const cs = [], sn = []; for (let j = 0; j <= N; j++) { cs.push(Math.cos((j / N) * Math.PI * 2)); sn.push(Math.sin((j / N) * Math.PI * 2)); }
    const V = (i, j) => { const R = rings[i], nx = ax.x * cs[j] + bx.x * sn[j], ny = ax.y * cs[j] + bx.y * sn[j], nz = ax.z * cs[j] + bx.z * sn[j]; this.vert(R[0] + nx * R[3], R[1] + ny * R[3], R[2] + nz * R[3], nx, ny, nz, (i / seg) * len, (j / N) * 6.283 * r0, seed, k, sway); };
    for (let i = 0; i < seg; i++) for (let j = 0; j < N; j++) { V(i, j); V(i, j + 1); V(i + 1, j + 1); V(i, j); V(i + 1, j + 1); V(i + 1, j); }
    if (caps) {
      if (endCol != null) this.color(endCol, jit); const ek = endK ?? k;
      for (const [R, s] of [[rings[0], -1], [rings[seg], 1]]) for (let j = 1; j < N - 1; j++) for (const q of s > 0 ? [0, j, j + 1] : [0, j + 1, j]) {
        const x = cs[q] * R[3], y = sn[q] * R[3]; this.vert(R[0] + ax.x * x + bx.x * y, R[1] + ax.y * x + bx.y * y, R[2] + ax.z * x + bx.z * y, d.x * s, d.y * s, d.z * s, x, y, seed, ek, sway);
      }
    }
  }
  /** Döner yüzey; prof: [[r,y],...] alttan üste; col sabit ya da (i)=>renk (dilim başına) */
  lathe(prof, sides, k, col, { p = [0, 0, 0], jit = 0.06, seed = this.rng(), flat = false, wob = 0, inside = false, uvOff = [0, 0], sway = 0, mul = null } = {}) {
    let v0 = uvOff[1]; const s = inside ? -1 : 1, W = []; for (let j = 0; j <= sides; j++) W.push(1 + (j < sides ? (this.rng() - 0.5) * 2 * wob : 0)); W[sides] = W[0];
    const nrm = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dy = b[1] - a[1], dr = b[0] - a[0], l = Math.hypot(dy, dr) || 1; return [dy / l, -dr / l]; });
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], l = Math.hypot(r1 - r0, y1 - y0), fn = [(y1 - y0) / (l || 1), -(r1 - r0) / (l || 1)];
      this.color(typeof col === 'function' ? col(i) : col, jit); const br = _c.r, bg = _c.g, bb = _c.b;
      const V = (q, j) => { const [r, y] = q ? prof[i + 1] : prof[i], n = flat ? fn : nrm[i + q], t = (j / sides) * Math.PI * 2, c = Math.cos(t), z = Math.sin(t), m = mul ? mul(i + q) : 1; _c.setRGB(br * m, bg * m, bb * m);
        this.vert(p[0] + c * r * W[j], p[1] + y, p[2] + z * r * W[j], c * n[0] * s, n[1] * s, z * n[0] * s, uvOff[0] + t * Math.max(r0, r1), v0 + q * l, seed, k, sway); };
      for (let j = 0; j < sides; j++) { const T = [[0, j], [1, j], [1, j + 1], [0, j], [1, j + 1], [0, j + 1]]; if (inside) { [T[1], T[2]] = [T[2], T[1]]; [T[4], T[5]] = [T[5], T[4]]; }
        for (let t = 0; t < 6; t += 3) { const r = (q) => prof[i + T[t + q][0]][0]; if ((r(0) === 0) + (r(1) === 0) + (r(2) === 0) < 2) for (let q = 0; q < 3; q++) V(...T[t + q]); } }
      v0 += l;
    }
  }
  /** Parametrik yüzey: fn(u,v)->[x,y,z]; col sabit ya da (u,v)=>renk (hücre başına); uv: metre ölçeği [su,sv] */
  grid(nu, nv, fn, k, col, { uv = [1, 1], uvOff = [0, 0], seed = this.rng(), jit = 0.04, sway = 0, flip = false, mul = null, wear = null } = {}) {
    const pts = [], e = 1e-3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, q = fn(u, v), U = clamp(u, 0.012, 0.988), Z = clamp(v, 0.012, 0.988), a = fn(U + e, Z), b = fn(U - e, Z), c = fn(U, Z + e), d = fn(U, Z - e);   // tekil uçlarda normal sıfırlanmasın
      const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
      pts.push([q[0], q[1], q[2], nx / l, ny / l, nz / l, u, v]);
    }
    const V = (i, j) => { const q = pts[i * (nv + 1) + j]; this.vert(q[0], q[1], q[2], q[3], q[4], q[5], uvOff[0] + q[6] * uv[0], uvOff[1] + q[7] * uv[1], wear ? wear(q[6], q[7]) : seed, k, typeof sway === 'function' ? sway(q[6], q[7]) : sway, mul ? mul(q[6], q[7]) : 1); };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      this.color(typeof col === 'function' ? col((i + 0.5) / nu, (j + 0.5) / nv) : col, jit);
      const T = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]; if (flip) { [T[1], T[2]] = [T[2], T[1]]; [T[4], T[5]] = [T[5], T[4]]; }
      for (const t of T) V(...t);
    }
  }
  /** Çokgen döşeme taşı (y ekseni yukarı, pahlı kenar) */
  slab(pts, y, h, b, k, col, o = {}) {
    this.color(col, o.jit ?? 0.14); const seed = this.rng(), n = pts.length, cx = pts.reduce((s, q) => s + q[0], 0) / n, cz = pts.reduce((s, q) => s + q[1], 0) / n;
    const inr = pts.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [cx + (x - cx) * (1 - b / l), cz + (z - cz) * (1 - b / l)]; });
    const V = (x, yy, z, nx, ny, nz) => this.vert(x, yy, z, nx, ny, nz, x, z, seed, k);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; V(cx, y + h, cz, 0, 1, 0); V(...[inr[j][0], y + h, inr[j][1]], 0, 1, 0); V(inr[i][0], y + h, inr[i][1], 0, 1, 0);
      const mx = (pts[i][0] + pts[j][0]) / 2 - cx, mz = (pts[i][1] + pts[j][1]) / 2 - cz, l = Math.hypot(mx, mz) * 1.414, nx = mx / l, nz = mz / l;
      const A = [inr[i][0], y + h, inr[i][1]], B = [inr[j][0], y + h, inr[j][1]], C = [pts[j][0], y, pts[j][1]], D = [pts[i][0], y, pts[i][1]];
      for (const q of [A, B, C, A, C, D]) V(...q, nx, 0.7, nz);
    }
  }
  /**
   * Duvar: yerel XY düzlemi, +z'ye bakar; x -len/2..len/2. open:[{x,w,y0,y1}] boşluklar. gable(x) üçgen alınlık üstü.
   * warp: elle sıvanmış eğrilik (m). Sıvada tohum kanalı = yıpranma.
   */
  wall({ len, y0 = 0, y1, gable = null, open = [], k = K.PLASTER, col, cell = 0.5, warp = 0.05, uvx = 0, jit = 0.02, boards = false }) {
    const cuts = (a, b, list) => { const s = [...new Set([a, b, ...list.filter((v) => v > a && v < b)])].sort((p, q) => p - q), out = [a]; for (let i = 1; i < s.length; i++) { const n = Math.ceil((s[i] - s[i - 1]) / cell); for (let j = 1; j <= n; j++) out.push(lerp(s[i - 1], s[i], j / n)); } return out; };
    const xs = cuts(-len / 2, len / 2, [...open.flatMap((o) => [o.x - o.w / 2, o.x + o.w / 2]), ...(gable ? [0] : [])]), ys = cuts(y0, y1, open.flatMap((o) => [o.y0, o.y1]));
    const seed = this.rng(), D = (x, y) => (fbm(x * 0.55 + uvx + 40, y * 0.6 + 7, 3) - 0.5) * 2 * warp;
    this.color(col, jit); const br = _c.r, bg = _c.g, bb = _c.b;
    const V = (x, y) => {
      const d = warp ? D(x, y) : 0, gx = warp ? (D(x + 0.05, y) - D(x - 0.05, y)) / 0.1 : 0, gy = warp ? (D(x, y + 0.05) - D(x, y - 0.05)) / 0.1 : 0, l = Math.hypot(gx, gy, 1);
      const top = gable ? gable(x) : y1, m = 1 - 0.28 * smoothstep(top - 0.45, top, y) - 0.12 * smoothstep(0.4, 0, y); _c.setRGB(br * m, bg * m, bb * m);
      const edge = len / 2 - Math.abs(x), wear = clamp(Math.max(smoothstep(1.1, 0.1, edge), smoothstep(0.75, 0, y) * 0.9, smoothstep(0.35, 0, top - y) * 0.6), 0, 1);
      this.vert(x, y, d, -gx / l, -gy / l, 1 / l, boards ? y : x + uvx, boards ? x + uvx : y, k === K.PLASTER ? wear : seed, k);
    };
    const Q = (xa, xb, a0, a1, b0, b1) => { V(xa, a0); V(xb, b0); V(xb, b1); V(xa, a0); V(xb, b1); V(xa, a1); };
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1], mx = (xa + xb) / 2;
      for (let j = 0; j < ys.length - 1; j++) { const my = (ys[j] + ys[j + 1]) / 2; if (!open.some((o) => Math.abs(mx - o.x) < o.w / 2 && my > o.y0 && my < o.y1)) Q(xa, xb, ys[j], ys[j + 1], ys[j], ys[j + 1]); }
      if (gable) { const n = Math.ceil((gable(0) - y1) / cell), G = (x, s) => y1 + (Math.max(gable(x), y1) - y1) * s; for (let j = 0; j < n; j++) Q(xa, xb, G(xa, j / n), G(xa, (j + 1) / n), G(xb, j / n), G(xb, (j + 1) / n)); }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
    A('position', this.P, 3); A('normal', this.N, 3); A('color', this.C, 3); A('aS', this.S, 4); if (this.W) A('aSway', this.W, 1);
    this.P = this.N = this.C = this.S = null; this.W = null; g.computeBoundingSphere(); return g;
  }
}

// ---- Ortak parçalar -----------------------------------------------------------
const TILES = [0xb5654a, 0xa6573f, 0xbb7759, 0x9b4c38, 0xc08a6d, 0x8c4a3a, 0xb06c55, PAL.roof];
/** Alaturka kiremit yüzeyi: mahya yerel x ekseninde (y=0,z=0), +z'ye doğru iner. */
function tileRoof(B, { L, S, pitch, colW = 0.285, course = 0.47, sag = 0.05 }) {
  const nc = Math.round(L / colW), cw = L / nc, nr = Math.ceil(S / course), cs = S / nr, cp = Math.cos(pitch), sp = Math.sin(pitch), r = B.rng;
  const T = [0, 0.14, 0.34, 0.54, 0.68], H = T.map((t) => Math.sin((Math.PI * t) / 0.68) * 0.075), NX = T.map((t) => { const s = (Math.cos((Math.PI * t) / 0.68) * 0.075 * Math.PI) / (0.68 * cw), l = Math.hypot(s, 1); return [-s / l, 1 / l]; });
  const dip = (x, s) => sag * (1 - (2 * x / L) ** 2) + 0.02 * Math.sin(x * 1.7 + s * 0.9);
  const V = (x, s, h, nx, nh, u, v, sd, m) => B.vert(x, -s * sp + h * cp - dip(x, s), s * cp + h * sp, nx, nh * cp, nh * sp, u, v, sd, K.TILE, 0, m);
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
    const jx = (r() - 0.5) * 0.03, js = (r() - 0.5) * 0.035, jl = r() * 0.012, s0 = Math.max(0, j * cs - 0.04), s1 = (j + 1) * cs + 0.035 + js, l0 = 0.004, l1 = 0.04 + jl, xc = -L / 2 + (i + 0.34) * cw + jx, sd = r();
    B.color(TILES[(r() * TILES.length) | 0], 0.14);
    const X = (k, up) => xc + (T[k] - 0.34) * cw * (up ? 0.9 : 1.04);
    for (let k = 0; k < 4; k++) {
      const A = [X(k, 1), s0, H[k] + l0, ...NX[k]], C = [X(k + 1, 1), s0, H[k + 1] + l0, ...NX[k + 1]], D = [X(k + 1, 0), s1, H[k + 1] + l1, ...NX[k + 1]], E = [X(k, 0), s1, H[k] + l1, ...NX[k]];
      for (const q of [A, E, D, A, D, C]) V(...q, q[0], q[1], sd, 0.78 + 0.3 * clamp(q[2] / 0.1, 0, 1));
    }
    const xa = X(4, 0) - 0.02, xb = xc + (1 - 0.34) * cw + 0.03; for (const q of [[xa, s0], [xa, s1 - 0.03], [xb, s1 - 0.03], [xa, s0], [xb, s1 - 0.03], [xb, s0]]) V(q[0], q[1], l1 * ((q[1] - s0) / cs) - 0.004, 0, 1, q[0], q[1], sd, 0.5);
    for (let k = 1; k < 4; k++) for (const q of [0, k, k + 1]) B.vert(X(q, 0), -s1 * sp + (H[q] + l1 - (q === 0 || q === 4 ? 0.03 : 0)) * cp - dip(X(q, 0), s1), s1 * cp + (H[q] + l1) * sp, 0, -sp, cp, X(q, 0), 0, sd, K.TILE, 0, 0.38);
  }
}
/** Beşik çatı: iki kiremit yüzey + mahya kiremitleri + altlık tahtası + mertek uçları. Mahya yerel x boyunca, y = ridgeY */
function gableRoof(B, X, { L, half, pitch, ridgeY, over = 0.38, sag = 0.05 }) {
  const S = (half + over) / Math.cos(pitch), r = B.rng;
  for (const ry of [0, Math.PI]) X.at(0, ridgeY + 0.1, 0, ry, () => {
    tileRoof(B, { L, S, pitch, sag });
    X.at(0, -0.075, 0, [pitch, 0, 0], () => {
      B.box(L - 0.06, 0.05, S - 0.03, K.BOARDS, PAL.woodDark, { p: [0, -0.035 - sag, S / 2] });
      const n = Math.round(L / 0.62); for (let i = 0; i <= n; i++) B.box(0.09, 0.11, 0.62, K.WOOD, PAL.wood, { p: [-L / 2 + 0.1 + (i / n) * (L - 0.2), -0.11 - sag, S - 0.36] });
      for (const s of [-1, 1]) B.box(0.05, 0.17, S - 0.02, K.WOOD, PAL.woodGrey, { p: [s * (L / 2 - 0.02), -0.05 - sag * 0.4, S / 2] });
    });
  });
  const n = Math.round(L / 0.36); X.at(0, ridgeY + 0.1, 0, 0, () => {
    for (let i = 0; i < n; i++) { const x = -L / 2 + ((i + 0.5) / n) * L, y = -sag * (1 - (2 * x / L) ** 2) - 0.01; B.pole([x - 0.2, y + 0.02 + r() * 0.01, 0], [x + 0.2, y, 0], 0.12, 0.105, K.TILE, TILES[(r() * TILES.length) | 0], { sides: 8, caps: true, endCol: 0x5a3024 }); }
  });
}

const rockPts = (r, cx, cz, rx, rz, n = 6) => Array.from({ length: n }, (_, i) => { const a = ((i + (r() - 0.5) * 0.8) / n) * Math.PI * 2 + cx * 3.1, k = 0.76 + r() * 0.34; return [cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]; });

export function createBuildings(ctx) {
  const quality = ctx.quality || 'high', state = { q: quality }, rng = makeRng(20411), X = new Xform();
  const U = { uLamp: { value: 0 }, uWin: { value: 0 }, uStoveF: { value: 0 } };
  const group = new THREE.Group(); group.name = 'yapilar';
  const lanterns = [], halos = [], colliders = [];
  const mat = surfaceMaterial(U, state, {}, {}), matW = surfaceMaterial(U, state, { side: THREE.DoubleSide }, { wind: 1, key: 'W' });
  const addMesh = (B, m = mat, cast = true) => { const q = new THREE.Mesh(B.geometry(), m); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; group.add(q); return q; };
  const W = new Builder(X, rng, true);          // rüzgârlı/çift yüzlü parçalar (bez, saksı bitkisi, asma)
  const LF = new Builder(X, rng, true);         // asma yaprakları: çizim aralığı mevsimle değişir
  const gy = (x, z) => heightAt(x, z);

  // Fener gövdesi; y = camın ortası. hang: askı zinciri boyu
  const lantern = (B, x, y, z, { hang = 0.12, register = true, size = 1 } = {}) => {
    const s = size, I = PAL.iron;
    B.lathe([[0.075 * s, -0.14 * s], [0.09 * s, -0.12 * s], [0.075 * s, -0.095 * s], [0, -0.095 * s]], 6, K.IRON, I, { p: [x, y, z] });
    B.lathe([[0.06 * s, -0.095 * s], [0.072 * s, 0], [0.06 * s, 0.095 * s]], 8, K.LAMP, 0xcfc3a0, { p: [x, y, z] });
    B.lathe([[0.1 * s, 0.09 * s], [0.085 * s, 0.12 * s], [0.03 * s, 0.17 * s], [0.018 * s, 0.21 * s], [0, 0.21 * s]], 6, K.IRON, I, { p: [x, y, z] });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; B.pole([x + Math.cos(a) * 0.08 * s, y - 0.12 * s, z + Math.sin(a) * 0.08 * s], [x + Math.cos(a) * 0.08 * s, y + 0.11 * s, z + Math.sin(a) * 0.08 * s], 0.007 * s, 0.007 * s, K.IRON, I, { sides: 3, caps: false }); }
    if (hang) B.pole([x, y + 0.2 * s, z], [x, y + 0.2 * s + hang, z], 0.008, 0.008, K.IRON, I, { sides: 3, caps: false });
    const w = X.world(x, y, z); if (register) lanterns.push(w.clone()); halos.push([w, 0.95, 0.85, 0]);
  };
  const pot = (B, x, y, z, r, kind, col = 0xb8653f) => { // kind: 'basil' | 'geranium'
    const h = r * 1.7; B.lathe([[r * 0.68, 0], [r * 0.95, h * 0.82], [r * 1.08, h * 0.84], [r * 1.08, h], [r * 0.9, h], [r * 0.86, h * 0.9], [0, h * 0.9]], 9, K.ROCK, col, { p: [x, y, z], jit: 0.1 });
    const n = kind === 'basil' ? 42 : 30, R = r * (kind === 'basil' ? 1.45 : 1.35);
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.283, f = Math.acos(1 - rng() * 1.25), sx = Math.cos(a) * Math.sin(f), sy = Math.cos(f), sz = Math.sin(a) * Math.sin(f);
      leaf(W, K.HERB, kind === 'basil' ? [0x5f9a3a, 0x77ad45, 0x4d8433][i % 3] : [0x4f7d38, 0x628f40][i % 2], [x + sx * R * 0.72, y + h + R * 0.55 + sy * R * 0.75, z + sz * R * 0.72], [sx, sy + 0.35, sz], r * (kind === 'basil' ? 0.6 : 0.75), rng() * 6.28, 0.07);
    }
    if (kind === 'geranium') for (let i = 0; i < 6; i++) { const a = i * 1.05 + rng(), d = R * (0.25 + 0.6 * rng()); for (let q = 0; q < 3; q++) W.ball(r * 0.17, r * 0.15, r * 0.17, K.HERB, [0xd6303a, 0xe04a4a, 0xc92342][q], { a: 5, n: 3, p: [x + Math.cos(a) * d + (rng() - 0.5) * r * 0.3, y + h + R * (1.25 + rng() * 0.2), z + Math.sin(a) * d + (rng() - 0.5) * r * 0.3], sway: 0.08 }); }
  };
  /** Katlanmış asma/ot yaprağı: konum, dış yön, boy */
  const leafN = new THREE.Vector3(), leafT = new THREE.Vector3(), leafB = new THREE.Vector3();
  function leaf(B, k, col, p, n, s, rot, sw = 0.2) {
    leafN.set(...n).normalize(); leafT.set(Math.cos(rot), 0.15, Math.sin(rot)); leafT.addScaledVector(leafN, -leafT.dot(leafN)).normalize(); leafB.crossVectors(leafN, leafT); B.color(col, 0.16); const sd = rng();
    const P = (x, y, z) => { const nx = leafN.x + leafB.x * x * 0.8, ny = leafN.y + leafB.y * x * 0.8, nz = leafN.z + leafB.z * x * 0.8, l = Math.hypot(nx, ny, nz); B.vert(p[0] + (leafB.x * x + leafT.x * y + leafN.x * z) * s, p[1] + (leafB.y * x + leafT.y * y + leafN.y * z) * s, p[2] + (leafB.z * x + leafT.z * y + leafN.z * z) * s, nx / l, ny / l, nz / l, x, y, sd, k, sw); };
    for (const m of [-1, 1]) { const A = [0, 0, 0], C = [m * 0.52, 0.28, 0.16], D = [m * 0.3, 0.7, 0.1], E = [0, 1, -0.12]; for (const q of m > 0 ? [A, C, D, A, D, E] : [A, D, C, A, E, D]) P(...q); }
  }
  const quoins = (B, hw, hd, h, col = PAL.stone) => { const n = Math.floor(h / 0.27); for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let j = 0; j < n; j++) { const lx = (j + (sx * sz > 0)) % 2 ? 0.46 + rng() * 0.1 : 0.25, lz = lx > 0.4 ? 0.25 : 0.46 + rng() * 0.1; B.box(lx, 0.255, lz, K.ROCK, col, { b: 0.022, jit: 0.16, p: [sx * (hw + 0.03 - lx / 2), 0.135 + j * 0.27, sz * (hd + 0.03 - lz / 2)], r: [0, (rng() - 0.5) * 0.03, 0] }); } };

  // Pencere: yerel duvar düzlemi z=0, dışa +z
  const windowUnit = (B, { x, w, y0, y1 }, { shutters = true, pots = null, halo = 0 } = {}) => {
    const h = y1 - y0, cy = (y0 + y1) / 2, P = PAL.shutter;
    B.color(0x1f2d33, 0); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) B.vert(x + (u - 0.5) * w, y0 + v * h, -0.15, 0, 0, 1, u, v, x, K.GLASS);
    for (const s of [-1, 1]) B.box(0.06, h, 0.07, K.PAINT, P, { p: [x + s * (w / 2 - 0.03), cy, -0.12] });
    for (const yy of [y0 + 0.035, y1 - 0.035]) B.box(w, 0.07, 0.07, K.PAINT, P, { p: [x, yy, -0.12] });
    B.box(0.05, h, 0.06, K.PAINT, P, { p: [x, cy, -0.115] }); for (const f of [0.36, 0.68]) B.box(w, 0.03, 0.04, K.PAINT, P, { p: [x, y0 + h * f, -0.115] });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.box(0.17, h / 3 - 0.008, 0.3, K.ROCK, PAL.stone, { b: 0.015, p: [x + s * (w / 2 + 0.075), y0 + (i + 0.5) * h / 3, -0.09 + rng() * 0.012] });
    B.box(w + 0.42, 0.19, 0.31, K.ROCK, PAL.stone, { b: 0.02, p: [x, y1 + 0.09, -0.08] }); B.box(w + 0.36, 0.09, 0.42, K.ROCK, 0xc9bca4, { b: 0.015, p: [x, y0 - 0.04, -0.02] });
    if (shutters) for (const s of [-1, 1]) X.at(x + s * (w / 2 + 0.15), cy, 0.075, s * -(0.1 + rng() * 0.22), () => {
      const sw = w / 2, c = s * sw / 2; B.box(sw - 0.09, h - 0.1, 0.02, K.PAINT, 0x2a617d, { p: [c, 0, 0] });
      for (const q of [-1, 1]) B.box(0.055, h, 0.045, K.PAINT, P, { p: [c + q * (sw / 2 - 0.028), 0, 0] }); for (const q of [-1, 0, 1]) B.box(sw - 0.1, 0.065, 0.042, K.PAINT, P, { p: [c, q * (h / 2 - 0.035), 0] });
      for (let i = 0; i < 7; i++) if (i !== 3) B.box(sw - 0.11, 0.06, 0.012, K.PAINT, 0x3a7f9f, { p: [c, (i - 3) * (h - 0.2) / 7.4, 0.016], r: [-0.55, 0, 0] });
      for (const q of [-1, 1]) B.box(sw * 0.7, 0.03, 0.012, K.IRON, PAL.iron, { p: [s * sw * 0.35, q * (h / 2 - 0.16), 0.03] });
    });
    if (pots) pots.forEach((q, i) => pot(B, x + (i - (pots.length - 1) / 2) * 0.32, y0 + 0.005, 0.09, 0.085, q));
    if (halo) halos.push([X.world(x, cy, 0.1), 0.95, halo, 1]);
  };

  // ---- EV ------------------------------------------------------------------------
  let grapeLeavesStart = 0;
  {
    const B = new Builder(X, rng), hw = HOUSE.w / 2, hd = HOUSE.d / 2, eh = 2.75, pitch = 0.44, rise = hd * Math.tan(pitch), base = gy(HOUSE.x, HOUSE.z);
    X.at(HOUSE.x, base, HOUSE.z, HOUSE.rotY, () => {
      const win = (x) => ({ x, w: 0.9, y0: 0.98, y1: 2.06 }), door = { x: 0, w: 1.12, y0: 0, y1: 2.14 }, C = PAL.whitewash, gab = (x) => eh + rise * (1 - Math.abs(x) / hd);
      X.at(0, 0, hd, 0, () => {
        const w1 = win(-2.4), w2 = win(2.4); B.wall({ len: HOUSE.w, y1: eh, open: [door, w1, w2], col: C, uvx: 3 }); windowUnit(B, w1, { pots: ['geranium', 'basil'], halo: 0.34 }); windowUnit(B, w2, { pots: ['basil', 'geranium', 'geranium'], halo: 0.34 });
        // kapı
        for (let i = 0; i < 6; i++) B.box(0.178, 2.08, 0.05, K.PAINT, PAL.door, { b: 0.008, p: [-0.46 + i * 0.184, 1.07, -0.14] });
        for (const y of [0.45, 1.7]) B.box(0.92, 0.055, 0.02, K.IRON, PAL.iron, { p: [-0.05, y, -0.105] }); B.box(1.06, 0.14, 0.04, K.PAINT, 0x255570, { p: [0, 1.07, -0.105] });
        B.lathe([[0.05, 0], [0.05, 0.015], [0, 0.03]], 8, K.IRON, 0x8a7440, { p: [0.38, 1.2, -0.1] });
        for (let i = 0; i < 8; i++) { const a = i * 0.785, b = a + 0.785; B.pole([0.38 + Math.cos(a) * 0.05, 1.14 + Math.sin(a) * 0.05, -0.075], [0.38 + Math.cos(b) * 0.05, 1.14 + Math.sin(b) * 0.05, -0.075], 0.009, 0.009, K.IRON, 0x9a8148, { sides: 4, caps: false }); }
        for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B.box(i % 2 ? 0.2 : 0.3, 0.355, 0.34, K.ROCK, PAL.stone, { b: 0.02, jit: 0.15, p: [s * (door.w / 2 + (i % 2 ? 0.1 : 0.15) - 0.01), 0.18 + i * 0.357, -0.09 + rng() * 0.015] });
        for (const [x, w] of [[-0.5, 0.52], [0, 0.44], [0.5, 0.52]]) B.box(w, 0.27, 0.36, K.ROCK, PAL.stone, { b: 0.022, p: [x, 2.27, -0.08], r: [0, 0, -x * 0.12] });
        B.box(1.5, 0.13, 0.62, K.ROCK, 0xbfb199, { b: 0.03, p: [0, 0.055, 0.1] });
        // nazar boncuğu
        [[0.075, 0x173f9c], [0.05, 0xf4f1e6], [0.034, 0x59a6d8], [0.016, 0x10151c]].forEach(([r, c], i) => X.at(0, 2.28, 0.1 + i * 0.006, [Math.PI / 2, 0, 0], () => B.lathe([[r, 0], [r * 0.9, 0.012], [0, 0.014]], 12, K.PLAIN, c, { jit: 0 })));
        // kurutulmuş biber ve soğan
        for (const [x, n] of [[0.98, 15], [1.13, 12]]) { B.pole([x, 2.2, 0.07], [x, 2.15 - n * 0.055, 0.07], 0.006, 0.006, K.PLAIN, PAL.rope, { sides: 3 }); for (let i = 0; i < n; i++) { const a = i * 2.4; B.pole([x, 2.13 - i * 0.054, 0.08], [x + Math.cos(a) * 0.065, 2.05 - i * 0.054, 0.09 + Math.abs(Math.sin(a)) * 0.04], 0.021, 0.004, K.PLAIN, [0xa81f1a, 0xc4301d, 0x8c1a16][i % 3], { sides: 5, caps: false }); } }
        for (let i = 0; i < 11; i++) { const s = i % 2 ? 1 : -1; B.ball(0.05, 0.047, 0.05, K.PLAIN, [0xc98a4a, 0xb9763c, 0xd8a262][i % 3], { a: 6, n: 4, p: [-0.98 + s * 0.035, 2.08 - i * 0.055, 0.1], r: [0.3, i, s * 0.4] }); } B.pole([-0.98, 2.24, 0.07], [-0.98, 1.44, 0.08], 0.013, 0.02, K.STRAW, PAL.straw, { sides: 4 });
      });
      X.at(0, 0, -hd, Math.PI, () => { const w1 = win(-1.9), w2 = win(1.9); B.wall({ len: HOUSE.w, y1: eh, open: [w1, w2], col: C, uvx: 23 }); windowUnit(B, w1); windowUnit(B, w2); });
      X.at(-hw, 0, 0, -Math.PI / 2, () => { const w1 = win(0.3); B.wall({ len: HOUSE.d, y1: eh, gable: gab, open: [w1], col: C, uvx: 41 }); windowUnit(B, w1, { pots: ['geranium'] }); });
      X.at(hw, 0, 0, Math.PI / 2, () => {
        const w1 = win(-0.9); B.wall({ len: HOUSE.d, y1: eh, gable: gab, open: [w1], col: C, uvx: 57 }); windowUnit(B, w1, { pots: ['basil'] });
        X.at(0, 3.35, 0.0, [Math.PI / 2, 0, 0], () => { B.lathe([[0.24, -0.06], [0.24, 0.06], [0.16, 0.07], [0.16, -0.02]], 10, K.ROCK, PAL.stone, { flat: true }); B.lathe([[0.165, 0.02], [0, 0.021]], 10, K.PLAIN, 0x1a1612, { jit: 0 }); });
      });
      quoins(B, hw, hd, eh);
      for (const s of [-1, 1]) B.box(HOUSE.w + 0.16, 0.12, 0.14, K.PLASTER, C, { b: 0.03, seed: 0, p: [0, eh - 0.07, s * (hd + 0.05)] });
      gableRoof(B, X, { L: HOUSE.w + 0.5, half: hd, pitch, ridgeY: eh + rise, over: 0.36 });
      // baca: üstü tam HOUSE.chimney.y
      const cx = HOUSE.chimney.x - HOUSE.x, cz = HOUSE.chimney.z - HOUSE.z, ct = HOUSE.chimney.y - base;
      B.box(0.74, 1.9, 0.62, K.PLASTER, C, { b: 0.03, seed: 0.35, p: [cx, ct - 1.32, cz] }); B.box(0.9, 0.1, 0.78, K.ROCK, PAL.stone, { b: 0.02, p: [cx, ct - 0.34, cz] });
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(0.14, 0.24, 0.14, K.PLASTER, C, { seed: 0, p: [cx + sx * 0.28, ct - 0.18, cz + sz * 0.22] }); B.box(0.44, 0.05, 0.3, K.PLAIN, 0x17120f, { p: [cx, ct - 0.27, cz], jit: 0 });
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.pole([cx - 0.3 + i * 0.3, ct + 0.09, cz + s * 0.02], [cx - 0.3 + i * 0.3, ct - 0.07, cz + s * 0.42], 0.13, 0.15, K.TILE, TILES[i], { sides: 7 });

      // asma çardağı
      const z0 = hd, z1 = 5.1, PX = [-4.5, -1.15, 3.35];
      for (const x of PX) { B.pole([x, -0.05, z1], [x + 0.03, 2.42, z1], 0.075, 0.06, K.WOOD, PAL.woodGrey, { seg: 4, sides: 7, wob: 0.025 }); B.box(0.3, 0.16, 0.3, K.ROCK, PAL.stoneDark, { b: 0.04, p: [x, 0.03, z1] }); B.pole([x + 0.03, 1.95, z1], [x + 0.42, 2.38, z1], 0.035, 0.03, K.WOOD, PAL.woodGrey, { sides: 5 }); const w = X.world(x, 0, z1); colliders.push({ type: 'circle', x: w.x, z: w.z, r: 0.14 }); }
      B.pole([-4.85, 2.45, z1], [3.75, 2.47, z1 + 0.02], 0.07, 0.055, K.WOOD, PAL.woodGrey, { seg: 7, sides: 7, wob: 0.03 }); B.pole([-4.75, 2.62, z0 + 0.12], [3.7, 2.6, z0 + 0.12], 0.05, 0.05, K.WOOD, PAL.woodGrey, { seg: 5, sides: 6, wob: 0.02 });
      for (let i = 0; i < 15; i++) { const x = -4.65 + i * 0.585 + (rng() - 0.5) * 0.12; B.pole([x, 2.69, z0 + 0.02], [x + (rng() - 0.5) * 0.2, 2.53, z1 + 0.35 + rng() * 0.2], 0.034, 0.025, K.WOOD, PAL.woodGrey, { seg: 3, sides: 5, wob: 0.03 }); }
      for (const z of [3.9, 4.5]) B.pole([-4.8, 2.68 - (z - z0) * 0.08, z], [3.7, 2.68 - (z - z0) * 0.08, z], 0.02, 0.018, K.WOOD, PAL.wood, { seg: 6, sides: 4, wob: 0.04 });
      const vine = (pts, r0) => { for (let i = 0; i < pts.length - 1; i++) B.pole(pts[i], pts[i + 1], r0 * (1 - i * 0.12), r0 * (1 - (i + 1) * 0.12), K.WOOD, PAL.bark, { seg: 3, sides: 6, wob: 0.04, caps: false }); };
      vine([[-4.7, 0, z1 + 0.12], [-4.42, 0.8, z1 + 0.09], [-4.6, 1.7, z1 - 0.1], [-4.3, 2.55, z1 - 0.05], [-2.6, 2.66, 4.5], [-0.6, 2.7, 4.1]], 0.065); vine([[3.55, 0, z1 + 0.1], [3.27, 0.9, z1 + 0.1], [3.5, 1.8, z1 - 0.07], [3.1, 2.58, z1 - 0.1], [1.6, 2.68, 4.4]], 0.055);
      const nl = quality === 'low' ? 600 : 800;
      for (let i = 0; i < nl; i++) {
        let x = -4.95 + rng() * 8.85, z = z0 + 0.1 + rng() * 2.45, y; const edge = rng();
        if (edge < 0.2) { z = z1 + 0.25 + rng() * 0.3; y = 2.55 - rng() * rng() * 0.75; } else if (edge < 0.27) { const s = rng() < 0.5; x = (s ? -4.5 : 3.4) + (rng() - 0.5) * 0.3; z = z1 + (rng() - 0.5) * 0.3; y = 1.1 + rng() * 1.4; } else { if (vnoise(x * 1.3 + 4, z * 1.3) < 0.3) { x += 0.5; } y = 2.68 - (z - z0) * 0.075 + rng() * 0.2; }
        leaf(LF, K.LEAF, [0x5f8c38, 0x739c42, 0x4d7a30, 0x86a750][i & 3], [x, y, z], [(rng() - 0.5) * 1.3, edge < 0.27 ? 0.35 : 1, (rng() - 0.5) * 1.1 + (edge < 0.27 ? 0.7 : 0.1)], 0.125 + rng() * 0.095, rng() * 6.283, 0.12);
      }
      for (const [x, z] of [[-3.7, 4.7], [-2.9, 5.3], [-1.9, 4.4], [-0.7, 5.25], [0.9, 4.6], [1.7, 5.3], [2.7, 4.8]]) for (let i = 0; i < 9; i++) { const t = i / 9, a = i * 2.4, r = 0.055 * (1 - t) + 0.01; W.ball(0.031, 0.031, 0.031, K.GRAPE, [0x4a2350, 0x5b2d62, 0x3a1c45][i % 3], { a: 5, n: 3, p: [x + Math.cos(a) * r, 2.42 - t * 0.22, z + Math.sin(a) * r], sway: 0.05 }); }
      X.at(0, 0, 0, 0, () => lantern(B, 0.0, 2.22, 4.02, { hang: 0.24 }));

      // sedir: BENCH noktasında, güneye bakar
      X.at(BENCH.x - HOUSE.x, 0, BENCH.z - HOUSE.z, 0, () => {
        for (const x of [-0.8, 0.8]) { for (const z of [-0.28, 0.28]) B.box(0.075, z < 0 ? 0.92 : 0.6, 0.075, K.WOOD, PAL.wood, { b: 0.01, p: [x, (z < 0 ? 0.92 : 0.6) / 2, z] }); B.box(0.07, 0.05, 0.66, K.WOOD, PAL.wood, { b: 0.012, p: [x, 0.62, 0] }); }
        for (let i = 0; i < 4; i++) B.box(1.62, 0.035, 0.145, K.WOOD, PAL.wood, { p: [0, 0.37, -0.23 + i * 0.155] }); B.box(1.55, 0.09, 0.035, K.WOOD, PAL.wood, { p: [0, 0.33, 0.27] }); for (const y of [0.62, 0.84]) B.box(1.62, 0.1, 0.035, K.WOOD, PAL.wood, { b: 0.008, p: [0, y, -0.29] });
        const ST = [0xa8332f, 0xe2d3ae, 0x2f5f7a, 0xa8332f, 0xd69a3a, 0xa8332f, 0x2f5f7a, 0xe2d3ae, 0xa8332f]; ST.forEach((c, i) => { B.box(0.168, 0.085, 0.56, K.CLOTH, c, { p: [-0.672 + i * 0.168, 0.425, 0], jit: 0.05 }); B.box(0.168, 0.12, 0.012, K.CLOTH, c, { p: [-0.672 + i * 0.168, 0.35, 0.284], jit: 0.05 }); });
        B.ball(0.2, 0.17, 0.09, K.CLOTH, 0xe6dcc4, { a: 9, n: 6, p: [-0.52, 0.62, -0.17], r: [-0.25, 0.15, 0.1] }); B.ball(0.19, 0.16, 0.085, K.CLOTH, 0x3c6f8c, { a: 9, n: 6, p: [0.5, 0.61, -0.17], r: [-0.25, -0.2, -0.08] });
      });
      // kapı önü döşeme, saksılar, küpler
      for (let i = 0; i < 48; i++) { const c = i % 6, r = (i / 6) | 0, x = -1.42 + c * 0.55 + (r % 2) * 0.27 + (rng() - 0.5) * 0.1, z = hd + 0.54 + r * 0.37 + (rng() - 0.5) * 0.06; if (z > 5.6 && rng() < 0.5) continue; if (Math.abs(x + 1.15) < 0.2 && Math.abs(z - z1) < 0.25) continue; B.slab(rockPts(rng, x, z, 0.33, 0.235, 6 + (i % 3)), -0.02, 0.065 + rng() * 0.015, 0.03, K.ROCK, 0xb9ac95); }
      pot(B, -0.98, 0.02, hd + 0.36, 0.17, 'basil'); pot(B, 0.98, 0.02, hd + 0.34, 0.19, 'geranium', 0xc07048); pot(B, 1.38, 0.0, hd + 0.4, 0.13, 'basil', 0xe8e0cf);
      const kup = (x, z, s, c) => B.lathe([[0.12, 0], [0.24, 0.16], [0.3, 0.4], [0.26, 0.62], [0.14, 0.76], [0.13, 0.82], [0.18, 0.86], [0.16, 0.88], [0.11, 0.84], [0.1, 0.7], [0, 0.7]].map(([r, y]) => [r * s, y * s]), 12, K.ROCK, c, { p: [x, -0.02, z] });
      kup(3.45, hd + 0.42, 1.05, 0xb96f48); kup(2.85, hd + 0.36, 0.72, 0xc88558);
    });
    addMesh(B).name = 'ev';
  }

  // ---- AHIR + KEÇİ AĞILI -----------------------------------------------------------
  const post = (B, x, z, h, r = 0.07) => B.pole([x, gy(x, z) - 0.15, z], [x + (rng() - 0.5) * 0.06, gy(x, z) + h, z + (rng() - 0.5) * 0.06], r, r * 0.85, K.WOOD, PAL.woodGrey, { seg: 2, sides: 6, wob: 0.015, endCol: 0xb29b78, endK: K.LOGEND });
  const runs = (p, skip) => { // çarpışma kutularıyla aynı çit hatları
    const g = p.gate, o = [[p.minX, p.maxZ, p.maxX, p.maxZ]];
    if (skip) o.push([p.minX, p.minZ, skip[0], p.minZ], [skip[1], p.minZ, p.maxX, p.minZ]); else o.push([p.minX, p.minZ, p.maxX, p.minZ]);
    for (const x of [p.minX, p.maxX]) if (g.x === x) o.push([x, p.minZ, x, g.z - g.w / 2], [x, g.z + g.w / 2, x, p.maxZ]); else o.push([x, p.minZ, x, p.maxZ]);
    return o;
  };
  {
    const B = new Builder(X, rng), hw = BARN.w / 2, hd = BARN.d / 2, eh = 2.7, sh = 1.2, pitch = 0.49, rise = hw * Math.tan(pitch), base = gy(BARN.x, BARN.z), WC = 0x8d6a48;
    X.at(BARN.x, base, BARN.z, BARN.rotY, () => {
      const D = { x: 0, w: 2.7, y0: 0, y1: 2.55 }, hatch = { x: 0, w: 1.15, y0: 3.15, y1: 4.2 }, gab = (x) => eh + rise * (1 - Math.abs(x) / hw);
      const side = (len, ry, x, z, open, gable, uvx) => X.at(x, 0, z, ry, () => {
        B.wall({ len, y1: sh, open, k: K.STONE, col: 0xb7a88c, uvx, cell: 0.9, warp: 0.05 }); X.at(0, 0, -0.03, 0, () => B.wall({ len: len - 0.06, y0: sh, y1: eh, gable, open, k: K.BOARDS, col: WC, uvx, cell: gable ? 0.75 : 3, warp: 0, boards: true }));
        const L = open.length ? [[-len / 2, -D.w / 2], [D.w / 2, len / 2]] : [[-len / 2, len / 2]]; for (const [a, b] of L) B.box(b - a, 0.14, 0.2, K.WOOD, PAL.woodDark, { b: 0.015, p: [(a + b) / 2, sh + 0.05, 0.0] });
        for (let i = 0; i <= Math.round(len / 2.3); i++) { const px = -len / 2 + 0.08 + (i / Math.round(len / 2.3)) * (len - 0.16); if (open.length && Math.abs(px) < D.w / 2 + 0.1) continue; const top = gable ? gable(px) - 0.1 : eh; B.box(0.16, top - sh - 0.1, 0.1, K.WOOD, PAL.woodDark, { b: 0.012, p: [px, (top + sh + 0.1) / 2, 0.02] }); }
        B.box(len, 0.14, 0.12, K.WOOD, PAL.woodDark, { b: 0.012, p: [0, eh, 0.03] });
      });
      // ön alınlıkta samanlık kapağı: boşluk duvarın alınlık bölümünde olduğundan koyu pano olarak kurulur
      side(BARN.w, 0, 0, hd, [D], gab, 5); side(BARN.w, Math.PI, 0, -hd, [], gab, 31); side(BARN.d, -Math.PI / 2, -hw, 0, [], null, 51); side(BARN.d, Math.PI / 2, hw, 0, [], null, 67);
      quoins(B, hw, hd, sh + 0.02, PAL.stoneDark);
      X.at(0, 0, hd, 0, () => {
        const hy = (hatch.y0 + hatch.y1) / 2, hh = hatch.y1 - hatch.y0;
        B.box(hatch.w, hh, 0.03, K.PLAIN, 0x15100b, { p: [0, hy, -0.005], jit: 0 }); for (const s of [-1, 1]) B.box(0.12, hh + 0.2, 0.12, K.WOOD, PAL.woodDark, { b: 0.012, p: [s * (hatch.w / 2 + 0.05), hy, 0.04] }); for (const y of [hatch.y0 - 0.05, hatch.y1 + 0.05]) B.box(hatch.w + 0.3, 0.12, 0.16, K.WOOD, PAL.woodDark, { b: 0.012, p: [0, y, 0.05] });
        for (let i = 0; i < 9; i++) B.ball(0.24 + rng() * 0.1, 0.16 + rng() * 0.08, 0.14, K.STRAW, PAL.straw, { a: 7, n: 4, p: [-0.38 + (i % 5) * 0.19, hatch.y0 + 0.12 + ((i / 5) | 0) * 0.2, 0.05], r: [0, 0, rng()] });
        for (const s of [-1, 1]) X.at(s * (hatch.w / 2 + 0.1), hy, 0.09, s * -0.3, () => B.box(hatch.w / 2, hh, 0.04, K.BOARDS, WC, { p: [s * hatch.w / 4, 0, 0], r: [0, 0, 0] }));
        B.pole([0, 4.62, -0.2], [0, 4.62, 0.85], 0.07, 0.06, K.WOOD, PAL.woodDark); B.lathe([[0.02, -0.08], [0.09, -0.05], [0.07, 0], [0.09, 0.05], [0.02, 0.08]], 8, K.IRON, PAL.iron, { p: [0, 4.42, 0.72] }); B.pole([0.08, 4.42, 0.72], [0.1, 2.9, 0.74], 0.012, 0.012, K.PLAIN, PAL.rope, { sides: 4 });
        // kapı kasası ve açık kanatlar
        for (const s of [-1, 1]) B.box(0.2, 2.55, 0.26, K.WOOD, PAL.woodDark, { b: 0.02, p: [s * (D.w / 2 + 0.03), 1.27, -0.02] }); B.box(D.w + 0.5, 0.24, 0.28, K.WOOD, PAL.woodDark, { b: 0.02, p: [0, 2.62, 0] });
        for (const s of [-1, 1]) X.at(s * (D.w / 2 + 0.13), 1.22, 0.13, s * -0.16, () => {
          const c = s * 0.65; for (let i = 0; i < 6; i++) B.box(0.21, 2.3 - rng() * 0.03, 0.045, K.WOOD, WC, { b: 0.006, p: [s * (0.11 + i * 0.217), 0, 0] }); for (const y of [-0.85, 0.85]) B.box(1.28, 0.14, 0.04, K.WOOD, PAL.woodDark, { p: [c, y, 0.04] });
          B.box(2.02, 0.12, 0.035, K.WOOD, PAL.woodDark, { p: [c, 0, 0.04], r: [0, 0, s * 0.92] }); for (const y of [-0.85, 0.85]) B.box(0.5, 0.05, 0.02, K.IRON, PAL.iron, { p: [s * 0.26, y, 0.065] });
        });
        // merdiven, balyalar, dirgen
        const la = [-3.05, 0, 0.42], lb = [-3.05, 3.1, 0.16]; for (const s of [-0.21, 0.21]) B.pole([la[0] + s, 0, la[2]], [lb[0] + s * 0.86, lb[1], lb[2]], 0.035, 0.03, K.WOOD, PAL.woodGrey, { seg: 2, sides: 6, wob: 0.008 }); for (let i = 1; i < 10; i++) { const t = i / 10; B.pole([la[0] - 0.24, t * 3.1, lerp(la[2], lb[2], t)], [la[0] + 0.24, t * 3.1 + (rng() - 0.5) * 0.03, lerp(la[2], lb[2], t)], 0.021, 0.021, K.WOOD, PAL.wood, { sides: 5 }); }
        bale(B, 3.55, 0.22, 0.28, 0.06); bale(B, 3.5, 0.64, 0.27, -0.05); B.pole([2.86, 0, 0.42], [2.95, 1.55, 0.14], 0.018, 0.016, K.WOOD, PAL.wood, { sides: 6 }); for (const s of [-1, 0, 1]) B.pole([2.95 + s * 0.05, 1.55, 0.14], [2.955 + s * 0.09, 1.86, 0.1], 0.008, 0.004, K.IRON, PAL.iron, { sides: 4 });
      });
      lantern(B, 1.72, 2.12, hd + 0.34, { hang: 0.16 }); B.pole([1.72, 2.5, hd + 0.02], [1.72, 2.48, hd + 0.4], 0.022, 0.018, K.IRON, PAL.iron, { sides: 5 });
      // iç: kapıdan derine doğru kararan kaba iç hacim
      B.ao = (x, y, z) => lerp(0.07, 0.5, smoothstep(hd - 4.2, hd + 0.1, z)) * (1 - 0.3 * clamp(y / 3, 0, 1));
      const iz = hd - 3.6; X.at(0, 0, iz, 0, () => B.wall({ len: 5.4, y1: 2.65, k: K.BOARDS, col: WC, warp: 0, cell: 1.2, boards: true })); for (const s of [-1, 1]) X.at(s * 2.7, 0, iz + 1.8, s * -Math.PI / 2, () => B.wall({ len: 3.6, y1: 2.65, k: K.BOARDS, col: WC, warp: 0, cell: 0.9, boards: true }));
      for (const s of [-1, 1]) X.at(s * (D.w / 2 + 0.68), 0, hd - 0.2, Math.PI, () => B.wall({ len: 1.36, y1: 2.65, k: K.BOARDS, col: WC, warp: 0, cell: 1, boards: true }));
      B.grid(4, 6, (u, v) => [-2.7 + u * 5.4, 0.025, hd - 0.05 - v * 3.55], K.STRAW, 0x9a7b46, { uv: [5, 3.6] }); B.grid(2, 5, (u, v) => [2.7 - u * 5.4, 2.62, hd - 0.15 - v * 3.45], K.BOARDS, WC, { uv: [3, 3] });
      B.grid(9, 7, (u, v) => { const a = u * Math.PI, r = 1.25 * (1 - v ** 1.6) * (0.85 + 0.3 * vnoise(u * 7 + 3, v * 5)); return [-1.0 + Math.cos(a) * r * 1.25, 0.02 + v * 1.45, iz + 0.05 + Math.sin(a) * r * 1.35]; }, K.STRAW, PAL.straw, { uv: [4, 2], flip: true });
      bale(B, 1.35, 0.22, 1.0, 0.1); bale(B, 1.3, 0.22, 0.45, -0.05); bale(B, 1.36, 0.64, 0.75, 0.25);
      B.ao = null;
      X.at(0, 0, 0, Math.PI / 2, () => gableRoof(B, X, { L: BARN.d + 0.8, half: hw, pitch, ridgeY: eh + rise, over: 0.36, sag: 0.08 }));
    });
    // keçi ağılı: kazık + yatay dal
    const pen = GOAT_PEN, bx0 = BARN.x - hw, bx1 = BARN.x + hw, zf = BARN.z + hd;
    const list = [...runs(pen, [bx0 - 0.02, bx1 + 0.02]), [bx0 - 0.02, pen.minZ, bx0 - 0.02, zf], [bx1 + 0.02, pen.minZ, bx1 + 0.02, zf]], seen = new Set();
    for (const [ax, az, bx, bz] of list) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.95)), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let i = 0; i <= n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), key = x.toFixed(1) + z.toFixed(1); if (!seen.has(key)) { seen.add(key); const gate = pen.gate.x === x && Math.abs(Math.abs(z - pen.gate.z) - pen.gate.w / 2) < 0.05; post(B, x, z, gate ? 1.6 : 1.18 + rng() * 0.16, gate ? 0.095 : 0.066); } }
      for (let i = 0; i < n; i++) for (const y of [0.34, 0.7, 1.04]) {
        if (rng() < 0.04 && L > 4) continue; const e = 0.16 / L, a = i / n - (i ? e : 0), b = (i + 1) / n + (i < n - 1 ? e : 0), side = (i % 2 ? 1 : -1) * 0.055, P = (t, dy) => { const x = lerp(ax, bx, t), z = lerp(az, bz, t); return [x - uz * side, gy(x, z) + y + dy, z + ux * side]; };
        const f = rng() < 0.5; B.pole(P(a, (rng() - 0.5) * 0.09), P(b, (rng() - 0.5) * 0.09), f ? 0.046 : 0.032, f ? 0.032 : 0.046, K.WOOD, rng() < 0.3 ? PAL.bark : PAL.woodGrey, { seg: 2, sides: 5, wob: 0.022, endCol: 0xb89f7a, endK: K.LOGEND });
      }
    }
    // aralık kapı (içeri açılır)
    X.at(pen.gate.x, gy(pen.gate.x, pen.gate.z), pen.gate.z - pen.gate.w / 2 + 0.1, -0.42, () => { const w = pen.gate.w - 0.25; for (const z of [0.05, w]) B.pole([0, 0.12, z], [0, 1.2, z], 0.035, 0.032, K.WOOD, PAL.wood, { sides: 6 }); for (const y of [0.24, 0.5, 0.78, 1.08]) B.pole([0, y, 0], [0, y + 0.02, w + 0.05], 0.03, 0.026, K.WOOD, PAL.wood, { seg: 2, sides: 5, wob: 0.01 }); B.pole([0.02, 0.24, 0.06], [0.02, 1.08, w], 0.026, 0.026, K.WOOD, PAL.wood, { sides: 5 }); });
    // yemlik (oyma kütük) ve taş yalak
    X.at(pen.trough.x, gy(pen.trough.x, pen.trough.z), pen.trough.z, 0, () => {
      const prof = (u, v, r, d) => { const a = Math.PI * v; return [(u - 0.5) * 1.9, 0.55 - Math.sin(a) * d, -Math.cos(a) * r]; }; B.grid(4, 7, (u, v) => prof(u, v, 0.29, 0.34), K.WOOD, PAL.wood, { uv: [1.9, 0.9] }); B.grid(1, 6, (u, v) => { const q = prof(u, v, 0.235, 0.27); q[0] *= 0.95; return q; }, K.WOOD, 0x7a5635, { uv: [1.9, 0.8], flip: true });
      for (const s of [-1, 1]) { B.box(0.07, 0.36, 0.56, K.WOOD, PAL.wood, { b: 0.01, p: [s * 0.94, 0.39, 0] }); B.pole([s * 0.72, -0.05, -0.32], [s * 0.72, 0.5, 0.2], 0.04, 0.035, K.WOOD, PAL.woodDark, { sides: 6 }); B.pole([s * 0.76, -0.05, 0.32], [s * 0.76, 0.5, -0.2], 0.04, 0.035, K.WOOD, PAL.woodDark, { sides: 6 }); }
      for (const s of [-1, 1]) B.box(1.86, 0.035, 0.06, K.WOOD, PAL.woodGrey, { p: [0, 0.555, s * 0.262] });
    });
    X.at(pen.water.x, gy(pen.water.x, pen.water.z), pen.water.z, 0, () => stoneBasin(B, 1.35, 0.68, 0.46));
    addMesh(B).name = 'ahir';
  }
  function bale(B, x, y, z, ry) { B.box(0.95, 0.42, 0.46, K.STRAW, PAL.straw, { b: 0.035, p: [x, y, z], r: [0, ry, 0] }); X.at(x, y, z, ry, () => { for (const s of [-0.24, 0.24]) B.box(0.014, 0.432, 0.472, K.PLAIN, 0x8a6a3a, { b: 0.036, p: [s, 0, 0] }); }); }
  function stoneBasin(B, w, d, h) { const t = 0.1, c = 0xa9a08e; B.box(w, 0.12, d, K.ROCK, c, { b: 0.02, p: [0, 0.06, 0], seed: 0.3 }); for (const s of [-1, 1]) { B.box(w, h, t, K.ROCK, c, { b: 0.022, p: [0, h / 2, s * (d - t) / 2], seed: 0.3, jit: 0.04 }); B.box(t, h - 0.004, d - 0.03, K.ROCK, c, { b: 0.022, p: [s * (w - t) / 2, h / 2, 0], seed: 0.3, jit: 0.04 }); } }

  // ---- KÜMES + TAVUK AVLUSU -----------------------------------------------------------
  const eggSpots = [], eggOrder = [0, 2, 4, 3, 1, 5];   // yumurtalar gözlere dağılarak artar
  {
    const B = new Builder(X, rng), base = gy(COOP.x, COOP.z), hw = COOP.w / 2, fl = 0.5, WC = 0x9a7a55, zb = -COOP.d / 2, zf = 0.62, eh = 1.95, bh = 2.35;
    X.at(COOP.x, base, COOP.z, COOP.rotY, () => {
      for (const x of [-hw + 0.1, 0, hw - 0.1]) for (const z of [zb + 0.1, zf - 0.08]) { B.pole([x, -0.1, z], [x, fl, z], 0.07, 0.065, K.WOOD, PAL.woodDark, { sides: 7 }); B.box(0.24, 0.1, 0.24, K.ROCK, PAL.stoneDark, { b: 0.03, p: [x, 0.03, z] }); }
      B.box(COOP.w, 0.1, zf - zb, K.WOOD, PAL.woodDark, { b: 0.012, p: [0, fl, (zf + zb) / 2] });
      const wallB = (len, x, z, ry, y1, open, uvx, gab) => X.at(x, 0, z, ry, () => B.wall({ len, y0: fl, y1, open, k: K.BOARDS, col: WC, warp: 0, cell: 2, boards: true, uvx, gable: gab || null }));
      const pop = { x: -1.05, w: 0.52, y0: fl, y1: fl + 0.62 }, win = { x: -0.05, w: 0.72, y0: 1.18, y1: 1.62 }, nest = { x: 1.15, w: 1.42, y0: fl + 0.12, y1: fl + 0.58 };
      wallB(COOP.w, 0, zf, 0, eh, [pop, win, nest], 2); wallB(COOP.w, 0, zb, Math.PI, eh, [], 9);
      const span = zf - zb; for (const s of [-1, 1]) wallB(span, s * hw, (zf + zb) / 2, s * Math.PI / 2, eh, [], 15 + s, (x) => lerp(bh, eh, Math.abs(x) / (span / 2)));
      for (const sx of [-1, 1]) for (const z of [zb, zf]) B.box(0.09, eh - fl, 0.09, K.WOOD, PAL.woodDark, { b: 0.01, p: [sx * (hw - 0.03), (eh + fl) / 2, z] });
      // çatı: yaşlı tahta padavra, öne saçak
      for (const [s, z1, y1, n] of [[1, COOP.d / 2 + 0.06, 1.58, 6], [-1, zb - 0.22, 1.84, 5]]) { const mz = (zf + zb) / 2, L = Math.hypot(z1 - mz, bh - y1), a = Math.atan2(bh - y1, Math.abs(z1 - mz)); for (let j = 0; j < n; j++) for (let i = 0; i < 9; i++) { const t = (j + 0.5) / n, w = (COOP.w + 0.36) / 9; B.box(w - 0.012 + rng() * 0.01, 0.03, L / n + 0.09, K.WOOD, [PAL.woodGrey, 0x8a7d6a, 0xa79a84, 0x7c6f5c][(rng() * 4) | 0], { p: [-COOP.w / 2 - 0.18 + (i + 0.5) * w, lerp(bh, y1, t) + 0.07 + rng() * 0.012, mz + (z1 - mz) * t], r: [s * (a - 0.06), 0, (rng() - 0.5) * 0.012], jit: 0.16 }); } }
      B.pole([-hw - 0.2, bh + 0.09, (zf + zb) / 2], [hw + 0.2, bh + 0.09, (zf + zb) / 2], 0.06, 0.055, K.WOOD, PAL.woodDark, { seg: 3, sides: 6, wob: 0.01 });
      for (const s of [-1, 1]) B.pole([s * (hw - 0.08), -0.1, COOP.d / 2 - 0.1], [s * (hw - 0.08), 1.62, COOP.d / 2 - 0.1], 0.05, 0.045, K.WOOD, PAL.woodGrey, { seg: 2, sides: 6, wob: 0.015 });
      B.pole([-hw, 1.6, COOP.d / 2 - 0.1], [hw, 1.6, COOP.d / 2 - 0.1], 0.045, 0.045, K.WOOD, PAL.woodGrey, { seg: 2, sides: 6 });
      // iç karanlık + tünek
      B.ao = (x, y, z) => lerp(0.12, 0.45, smoothstep(zf - 1.2, zf, z)); X.at(0, 0, zf - 0.9, 0, () => B.wall({ len: COOP.w - 0.1, y0: fl, y1: eh, k: K.BOARDS, col: WC, warp: 0, cell: 2, boards: true })); for (const q of [-1, 1]) X.at(q * 1.96, 0, zf - 0.45, q * -Math.PI / 2, () => B.wall({ len: 0.9, y0: fl, y1: eh + 0.1, k: K.BOARDS, col: WC, warp: 0, cell: 2, boards: true })); B.grid(3, 1, (u, v) => [-1.95 + u * 3.9, fl + 0.055, zf - v * 0.9], K.STRAW, PAL.straw, { uv: [3.9, 0.9] }); B.ao = null;
      B.pole([-0.6, 1.3, zf - 0.22], [0.5, 1.3, zf - 0.22], 0.025, 0.025, K.WOOD, PAL.wood, { sides: 6 });
      for (let i = 0; i < 4; i++) B.pole([win.x - 0.24 + i * 0.16, win.y0, zf], [win.x - 0.24 + i * 0.16, win.y1, zf], 0.012, 0.012, K.WOOD, PAL.wood, { sides: 5, caps: false });
      const frame = (o, c) => { for (const s of [-1, 1]) B.box(0.07, o.y1 - o.y0 + 0.1, 0.06, K.PAINT, c, { p: [o.x + s * (o.w / 2 + 0.02), (o.y0 + o.y1) / 2, zf + 0.025] }); for (const y of [o.y0 - 0.02, o.y1 + 0.03]) B.box(o.w + 0.12, 0.07, 0.07, K.PAINT, c, { p: [o.x, y, zf + 0.028] }); }; frame(win, PAL.shutter); frame(pop, PAL.shutter);
      B.box(win.w + 0.08, 0.42, 0.03, K.PAINT, 0x3a7f9f, { b: 0.006, p: [win.x, win.y1 + 0.13, zf + 0.22], r: [-1.1, 0, 0] });
      // rampa
      X.at(pop.x, fl + 0.03, zf + 0.04, [0.6, 0, 0], () => { B.box(0.46, 0.035, 0.98, K.WOOD, PAL.wood, { p: [0, -0.02, 0.48] }); for (let i = 0; i < 7; i++) B.box(0.44, 0.025, 0.03, K.WOOD, PAL.woodDark, { p: [0, 0.01, 0.1 + i * 0.13] }); });
      // folluk: üç göz, samanlı
      X.at(nest.x, fl + 0.1, zf, 0, () => {
        const w = 1.42, d = 0.36; B.box(w + 0.06, 0.04, d, K.WOOD, PAL.wood, { p: [0, 0, d / 2] }); B.box(w + 0.1, 0.035, d + 0.12, K.WOOD, PAL.woodGrey, { p: [0, 0.52, d / 2 + 0.02], r: [0.16, 0, 0] }); for (let i = 0; i < 4; i++) B.box(0.035, 0.5, d, K.WOOD, PAL.wood, { p: [-w / 2 + (i * w) / 3, 0.25, d / 2] }); B.box(w + 0.04, 0.1, 0.03, K.WOOD, PAL.wood, { p: [0, 0.05, d] }); B.box(w, 0.46, 0.02, K.WOOD, 0x4a3524, { p: [0, 0.25, 0.0], jit: 0 });
        for (let i = 0; i < 3; i++) { const x = -w / 2 + ((i + 0.5) * w) / 3; B.lathe([[0.06, 0.055], [0.12, 0.075], [0.19, 0.13], [0.215, 0.1], [0.22, 0.02]].reverse(), 10, K.STRAW, PAL.straw, { p: [x, 0, d / 2 - 0.0], wob: 0.06 }); B.lathe([[0.13, 0.075], [0, 0.065]], 8, K.STRAW, 0xb8994f, { p: [x, 0, d / 2] }); for (const q of [[-0.045, 0.01], [0.045, -0.015]]) eggSpots.push(X.world(x + q[0], 0.105, d / 2 + 0.04 + q[1])); }
      });
    });
    // çit: kazık + örgü çubuk
    const p = HEN_YARD, seen = new Set();
    for (const [ax, az, bx, bz] of runs(p)) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2)), ry = Math.atan2(-(bz - az), bx - ax);
      for (let i = 0; i <= n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), key = x.toFixed(1) + z.toFixed(1); if (!seen.has(key)) { seen.add(key); const g = p.gate.x === x && Math.abs(Math.abs(z - p.gate.z) - p.gate.w / 2) < 0.05; post(B, x, z, g ? 1.5 : 1.2 + rng() * 0.1, 0.06); } }
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), l = L / n, y = gy(x, z); X.at(x, y, z, ry + (rng() - 0.5) * 0.02, () => {
        const h = 0.9 + rng() * 0.06, ph = rng() * 6; for (const s of [1, -1]) B.grid(6, 1, (u, v) => [(u - 0.5) * l * s, v * (h + 0.035 * Math.sin(u * 5 * s + ph)) - 0.03, 0.032 * s + 0.02 * Math.sin((u - 0.5) * s * 9 + ph)], K.WATTLE, 0xa58459, { uv: [l * s, h], uvOff: [i * l, 0], seed: 0.5, jit: 0.02 });
        for (let q = 1; q < 5; q++) { const sx = (q / 5 - 0.5) * l; B.pole([sx, 0.55, 0.0], [sx + (rng() - 0.5) * 0.04, h + 0.08 + rng() * 0.16, 0], 0.021, 0.012, K.WOOD, PAL.bark, { sides: 4, caps: false }); }
      }); }
    }
    X.at(p.gate.x, gy(p.gate.x, p.gate.z), p.gate.z - p.gate.w / 2 + 0.08, 0.5, () => { const w = p.gate.w - 0.2; for (const z of [0.03, w]) B.pole([0, 0.1, z], [0, 1.15, z], 0.032, 0.03, K.WOOD, PAL.wood, { sides: 6 }); for (const y of [0.18, 1.02]) B.pole([0, y, 0], [0, y, w + 0.03], 0.028, 0.025, K.WOOD, PAL.wood, { sides: 5 }); X.at(0, 0.18, w / 2, Math.PI / 2, () => { for (const s of [1, -1]) B.grid(3, 1, (u, v) => [(u - 0.5) * w * s, v * 0.8, 0.02 * s], K.WATTLE, 0xa58459, { uv: [w, 0.8], seed: 0.5 }); }); });
    // yemlik + suluk
    X.at(p.trough.x, gy(p.trough.x, p.trough.z), p.trough.z, 0.05, () => { const w = 1.3; B.box(w, 0.03, 0.26, K.WOOD, PAL.wood, { p: [0, 0.05, 0] }); for (const s of [-1, 1]) { B.box(w, 0.13, 0.028, K.WOOD, PAL.wood, { p: [0, 0.11, s * 0.135], r: [s * 0.18, 0, 0] }); B.box(0.03, 0.2, 0.3, K.WOOD, PAL.woodDark, { p: [s * w / 2, 0.1, 0] }); } B.pole([-w / 2, 0.26, 0], [w / 2, 0.26, 0], 0.014, 0.014, K.WOOD, PAL.wood, { sides: 5 }); });
    X.at(p.water.x, gy(p.water.x, p.water.z), p.water.z, 0, () => B.lathe([[0.27, 0], [0.36, 0.1], [0.38, 0.17], [0.35, 0.18], [0.3, 0.09], [0, 0.06]], 14, K.ROCK, 0xb87750, {}));
    addMesh(B).name = 'kumes';
  }

  // ---- AVLU: kuyu, odunluk, kütük, bileği, sandık, gübrelik, korkuluk, çamaşır ipi --------
  const Y = new Builder(X, rng);
  { // kuyu
    const B = Y; X.at(WELL.x, gy(WELL.x, WELL.z), WELL.z, 0.35, () => {
      const R = 0.97, r = 0.66; for (let c = 0; c < 3; c++) { const n = 11, h = 0.245; for (let i = 0; i < n; i++) { const a0 = ((i + c * 0.5 + (rng() - 0.5) * 0.14) / n) * 6.283, a1 = ((i + 1 + c * 0.5 + (rng() - 0.5) * 0.14) / n) * 6.283, am = (a0 + a1) / 2, w = (a1 - a0) * R - 0.012, ro = R - rng() * 0.03; B.box(w, h - 0.01, 0.31, K.ROCK, PAL.stone, { b: 0.03, jit: 0.18, p: [Math.cos(am) * (ro - 0.155), h * (c + 0.5) - 0.02, Math.sin(am) * (ro - 0.155)], r: [0, Math.PI / 2 - am, 0] }); } }
      for (let i = 0; i < 9; i++) { const am = ((i + 0.5) / 9) * 6.283, w = (6.283 / 9) * R - 0.01; B.box(w, 0.1, 0.38, K.ROCK, 0xc4b79f, { b: 0.03, p: [Math.cos(am) * 0.8, 0.77, Math.sin(am) * 0.8], r: [0, Math.PI / 2 - am, 0] }); }
      B.lathe([[R - 0.06, 0], [R - 0.05, 0.72]], 16, K.PLAIN, 0x6e6250, { flat: true }); B.lathe([[r + 0.03, 0.05], [r + 0.03, 0.4], [r + 0.03, 0.74]], 16, K.ROCK, PAL.stoneDark, { inside: true, mul: (i) => [0.12, 0.35, 0.8][i] });
      for (const s of [-1, 1]) { B.box(0.13, 1.75, 0.13, K.WOOD, PAL.woodDark, { b: 0.015, p: [s * 0.84, 1.55, 0], r: [0, 0, s * -0.03] }); B.pole([s * 0.83, 1.1, 0.02], [s * 0.83, 0.8, 0.3], 0.035, 0.035, K.WOOD, PAL.woodDark, { sides: 5 }); }
      B.box(2.0, 0.11, 0.13, K.WOOD, PAL.woodDark, { b: 0.015, p: [0, 2.44, 0] }); B.pole([-1.0, 1.72, 0], [1.02, 1.72, 0], 0.035, 0.035, K.WOOD, PAL.wood, { sides: 7 }); B.pole([-0.5, 1.72, 0], [0.5, 1.72, 0], 0.115, 0.115, K.WOOD, PAL.wood, { sides: 10, endK: K.LOGEND, endCol: 0xc4a070 });
      for (let i = 0; i < 9; i++) X.at(-0.12 + i * 0.03, 1.72, 0, [0, 0, Math.PI / 2 + 0.06], () => B.lathe([[0.112, -0.016], [0.134, 0], [0.112, 0.016]], 10, K.PLAIN, PAL.rope, {}));
      B.pole([0.13, 1.72, 0.12], [0.13, 1.13, 0.1], 0.013, 0.013, K.PLAIN, PAL.rope, { sides: 4, caps: false });
      B.pole([1.02, 1.72, 0], [1.02, 1.42, 0.16], 0.02, 0.02, K.IRON, PAL.iron, { sides: 5 }); B.pole([1.0, 1.42, 0.16], [1.22, 1.42, 0.16], 0.022, 0.026, K.WOOD, PAL.wood, { sides: 6 });
      bucket(B, 0.13, 0.84, 0.1, 1); // bilezik ağzında asılı kova
      bucket(B, 0.62, 0.82, 0.58, 0.85, false);
    });
  }
  function bucket(B, x, y, z, s, handle = true) {
    B.lathe([[0.1, 0], [0.135, 0.24], [0.12, 0.24], [0.095, 0.04], [0, 0.04]].map(([a, b]) => [a * s, b * s]), 10, K.WOOD, PAL.wood, { p: [x, y, z] }); for (const t of [0.04, 0.18]) B.lathe([[0.108 + t * 0.14, t], [0.111 + t * 0.14, t + 0.012], [0.109 + t * 0.14, t + 0.024]].map(([a, b]) => [a * s, b * s]), 10, K.IRON, PAL.iron, { p: [x, y, z] });
    if (handle) for (const q of [-1, 1]) B.pole([x + q * 0.13 * s, y + 0.23 * s, z], [x, y + 0.31 * s, z], 0.007, 0.007, K.IRON, PAL.iron, { sides: 4 });
  }
  { // odunluk
    const B = Y; X.at(WOODPILE.x, gy(WOODPILE.x, WOODPILE.z), WOODPILE.z, 0, () => {
      const w = WOODPILE.w, d = WOODPILE.d; for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) { B.pole([x, -0.1, d / 2 - 0.08], [x, 1.62, d / 2 - 0.08], 0.05, 0.045, K.WOOD, PAL.woodDark, { sides: 6 }); B.pole([x, -0.1, -d / 2 + 0.08], [x, 1.95, -d / 2 + 0.08], 0.05, 0.045, K.WOOD, PAL.woodDark, { sides: 6 }); }
      for (let i = 0; i < 8; i++) B.box(0.33, 0.03, d + 0.3, K.WOOD, PAL.woodGrey, { p: [-w / 2 - 0.02 + (i + 0.5) * (w + 0.04) / 8, 1.83 + rng() * 0.015, 0.02], r: [0.27, 0, (rng() - 0.5) * 0.02], jit: 0.16 });
      for (const z of [-0.35, 0.35]) B.pole([-w / 2, 0.05, z], [w / 2, 0.05, z], 0.05, 0.05, K.WOOD, PAL.woodDark, { sides: 5 });
      let y = 0.19; for (let j = 0; j < 7; j++) { const n = 12 - (j % 2); for (let i = 0; i < n; i++) { const x = -w / 2 + 0.17 + (i + (j % 2) * 0.5) * ((w - 0.34) / 11), r = 0.078 + rng() * 0.022, L = 0.44 + rng() * 0.05; if (j === 6 && rng() < 0.3) continue; B.pole([x, y + (rng() - 0.5) * 0.02, -L], [x + (rng() - 0.5) * 0.03, y + (rng() - 0.5) * 0.02, L + rng() * 0.05], r, r * 0.96, K.WOOD, rng() < 0.5 ? PAL.bark : 0x7d6249, { sides: 7, endK: K.LOGEND, endCol: [0xd0a873, 0xc2965f, 0xdab985][(rng() * 3) | 0] }); } y += 0.158; }
    });
    X.at(CHOP_BLOCK.x, gy(CHOP_BLOCK.x, CHOP_BLOCK.z), CHOP_BLOCK.z, 0, () => {
      B.lathe([[0.47, -0.05], [0.42, 0.12], [0.4, 0.44], [0.385, 0.47]], 12, K.WOOD, PAL.bark, { wob: 0.05 }); B.pole([0, 0.46, 0], [0, 0.472, 0], 0.385, 0.385, K.LOGEND, 0xc99f6b, { sides: 12, endK: K.LOGEND });
      for (const [x, z, a, l] of [[0.04, 0.02, 0.5, 0.26], [-0.12, 0.1, 0.9, 0.17], [0.13, -0.12, 0.2, 0.14]]) B.box(l, 0.02, 0.022, K.PLAIN, 0x2a1a10, { p: [x, 0.468, z], r: [0, a, 0], jit: 0 });
      for (let i = 0; i < 12; i++) { const a = rng() * 6.283, r = 0.5 + rng() * 0.45; B.box(0.09 + rng() * 0.06, 0.018, 0.035, K.WOOD, 0xd9b681, { p: [Math.cos(a) * r, 0.015, Math.sin(a) * r], r: [0, rng() * 3, (rng() - 0.5) * 0.4] }); }
      for (const [x, z, a] of [[-0.62, 0.3, 0.6], [-0.7, -0.05, 1.3]]) { B.pole([x - Math.cos(a) * 0.25, 0.07, z - Math.sin(a) * 0.25], [x + Math.cos(a) * 0.25, 0.08, z + Math.sin(a) * 0.25], 0.075, 0.07, K.WOOD, PAL.bark, { sides: 7, endK: K.LOGEND, endCol: 0xd0a873 }); }
    });
  }
  { // bileği taşı + alet askısı
    const B = Y; X.at(WHETSTONE.x, gy(WHETSTONE.x, WHETSTONE.z), WHETSTONE.z, 0, () => {
      for (const s of [-1, 1]) { B.pole([s * 0.13, 0, 0.42], [s * 0.1, 0.62, 0.12], 0.032, 0.028, K.WOOD, PAL.wood, { sides: 6 }); B.pole([s * 0.13, 0, -0.16], [s * 0.1, 0.62, 0.12], 0.032, 0.028, K.WOOD, PAL.wood, { sides: 6 }); B.box(0.05, 0.05, 0.62, K.WOOD, PAL.wood, { p: [s * 0.115, 0.42, 0.13] }); }
      X.at(0, 0.62, 0.12, [0, 0, Math.PI / 2], () => B.lathe([[0.03, -0.055], [0.27, -0.055], [0.29, -0.035], [0.29, 0.035], [0.27, 0.055], [0.03, 0.055]], 18, K.ROCK, 0xb9b2a2, { flat: true, wob: 0.006 })); B.pole([-0.17, 0.62, 0.12], [0.2, 0.62, 0.12], 0.018, 0.018, K.IRON, PAL.iron, { sides: 6 }); B.pole([0.2, 0.62, 0.12], [0.2, 0.44, 0.2], 0.014, 0.014, K.IRON, PAL.iron, { sides: 5 }); B.pole([0.19, 0.44, 0.2], [0.33, 0.44, 0.2], 0.018, 0.02, K.WOOD, PAL.wood, { sides: 6 });
      B.box(0.17, 0.12, 0.5, K.WOOD, PAL.woodDark, { p: [0, 0.3, 0.13] });
      // askı
      for (const s of [-1, 1]) B.pole([s * 0.46, -0.1, -0.42], [s * 0.45, 1.55, -0.42], 0.045, 0.04, K.WOOD, PAL.woodGrey, { sides: 6, seg: 2, wob: 0.01 }); for (const y of [1.42, 0.55]) B.box(1.06, 0.09, 0.05, K.WOOD, PAL.woodGrey, { b: 0.008, p: [0, y, -0.4] });
      const Z = -0.35, W0 = PAL.wood, I = 0x6b7075; B.pole([-0.34, 0.1, Z], [-0.34, 1.35, Z], 0.017, 0.015, K.WOOD, W0, { sides: 5 }); B.box(0.17, 0.12, 0.015, K.IRON, I, { p: [-0.34, 0.12, Z + 0.06], r: [-0.9, 0, 0] });
      B.pole([-0.12, 0.45, Z], [-0.12, 1.35, Z], 0.016, 0.015, K.WOOD, W0, { sides: 5 }); for (const q of [-1, 0, 1]) B.pole([-0.12 + q * 0.03, 0.46, Z], [-0.12 + q * 0.055, 0.16, Z + 0.02], 0.007, 0.004, K.IRON, I, { sides: 4 });
      for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.5, b = a + 0.5; B.pole([0.14 + Math.cos(a) * 0.12, 1.08 + Math.sin(a) * 0.13, Z], [0.14 + Math.cos(b) * 0.12, 1.08 + Math.sin(b) * 0.13, Z], 0.013 - i * 0.0012, 0.012 - i * 0.0012, K.IRON, I, { sides: 4, caps: false }); } B.pole([0.25, 1.02, Z], [0.2, 0.85, Z], 0.016, 0.018, K.WOOD, W0, { sides: 5 });
      B.box(0.09, 0.34, 0.012, K.IRON, I, { p: [0.36, 1.05, Z] }); B.box(0.12, 0.1, 0.03, K.WOOD, W0, { b: 0.01, p: [0.36, 1.27, Z] });
    });
    // ambar sandığı: doğuya bakar
    X.at(CHEST.x, gy(CHEST.x, CHEST.z), CHEST.z, Math.PI / 2, () => {
      const w = 1.08, d = 0.62, h = 0.44, C = 0x86603c; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) B.box(w, h / 3 - 0.006, 0.04, K.WOOD, C, { b: 0.006, p: [0, 0.1 + (i + 0.5) * h / 3, s * (d / 2 - 0.02)] }); for (const s of [-1, 1]) B.box(0.04, h, d - 0.04, K.WOOD, C, { b: 0.006, p: [s * (w / 2 - 0.02), 0.1 + h / 2, 0] });
      B.grid(1, 8, (u, v) => { const a = v * Math.PI; return [(u - 0.5) * (w + 0.04), 0.1 + h + Math.sin(a) * 0.2, Math.cos(a) * (d / 2 + 0.015)]; }, K.WOOD, C, { uv: [w, 0.9] });
      for (const s of [-1, 1]) B.grid(1, 8, (u, v) => { const a = v * Math.PI; return [s * (w / 2 + 0.018), 0.1 + h + Math.sin(a) * 0.2 * u, Math.cos(a) * (d / 2 + 0.01) * u]; }, K.WOOD, 0x74512f, { uv: [0.3, 0.3], flip: s > 0 });
      for (const x of [-0.36, 0.36]) { B.box(0.055, h + 0.01, d + 0.012, K.IRON, PAL.iron, { p: [x, 0.1 + h / 2, 0] }); B.grid(1, 8, (u, v) => { const a = v * Math.PI; return [x + (u - 0.5) * 0.055, 0.1 + h + Math.sin(a) * 0.208, Math.cos(a) * (d / 2 + 0.024)]; }, K.IRON, PAL.iron); }
      B.box(0.13, 0.15, 0.03, K.IRON, 0x8a7440, { b: 0.008, p: [0, 0.1 + h - 0.03, d / 2 + 0.012] }); for (const s of [-1, 1]) B.box(0.1, 0.1, d - 0.05, K.ROCK, PAL.stoneDark, { b: 0.02, p: [s * 0.42, 0.05, 0] });
    });
  }
  { // gübrelik bölmesi
    const B = Y; X.at(COMPOST.x, gy(COMPOST.x, COMPOST.z), COMPOST.z, 0, () => {
      const w = 1.95, d = 1.45; for (const x of [-w / 2, 0, w / 2]) { for (const z of [-d / 2, d / 2]) B.pole([x, -0.1, z], [x, 0.98 + rng() * 0.08, z], 0.05, 0.045, K.WOOD, PAL.woodDark, { sides: 6 }); for (let i = 0; i < 4; i++) B.box(0.035, 0.18, d, K.WOOD, PAL.woodGrey, { p: [x + (x ? Math.sign(x) * -0.05 : 0.0), 0.14 + i * 0.21, 0], r: [(rng() - 0.5) * 0.02, 0, 0], jit: 0.16 }); }
      for (let i = 0; i < 4; i++) B.box(w, 0.18, 0.035, K.WOOD, PAL.woodGrey, { p: [0, 0.14 + i * 0.21, -d / 2 + 0.05], r: [0, 0, (rng() - 0.5) * 0.02], jit: 0.16 }); for (const s of [-1, 1]) B.box(w / 2 - 0.08, 0.16, 0.035, K.WOOD, PAL.woodGrey, { p: [s * w / 4, 0.1, d / 2 - 0.03] });
      B.pole([0.7, 0.0, d / 2 + 0.22], [1.02, 1.35, d / 2 - 0.0], 0.018, 0.016, K.WOOD, PAL.wood, { sides: 6 });
    });
  }
  { // korkuluk: tarlanın kuzeydoğu köşesi dışında
    const B = Y, x = FIELD_RECT.maxX + 1.15, z = FIELD_RECT.minZ - 0.95; colliders.push({ type: 'circle', x, z, r: 0.25 });
    X.at(x, gy(x, z), z, -0.55, () => {
      B.pole([0, -0.2, 0], [0.02, 1.98, 0], 0.045, 0.04, K.WOOD, PAL.woodDark, { seg: 3, wob: 0.012 }); B.pole([-0.78, 1.36, 0], [0.78, 1.42, 0], 0.03, 0.028, K.WOOD, PAL.woodDark, { seg: 3, wob: 0.012 });
      const sh = 0x9c3b34; W.lathe([[0.27, 0.68], [0.25, 0.9], [0.23, 1.2], [0.24, 1.38], [0.13, 1.5], [0.07, 1.53]], 10, K.CLOTH, sh, { wob: 0.05, sway: 0.05 }); for (const s of [-1, 1]) W.pole([s * 0.18, 1.42, 0], [s * 0.66, 1.38, 0], 0.1, 0.085, K.CLOTH, sh, { seg: 2, sides: 8, caps: false, sway: 0.06 });
      W.lathe([[0.3, 0.42], [0.28, 0.72]], 9, K.CLOTH, 0x5a6b80, { wob: 0.08, sway: 0.1 }); W.box(0.16, 0.15, 0.01, K.CLOTH, 0xd9b45e, { p: [0.1, 1.02, 0.235], r: [0, 0.35, 0.2], sway: 0.05 }); W.box(0.13, 0.13, 0.01, K.CLOTH, 0x3c6f8c, { p: [-0.1, 0.86, 0.245], r: [0, -0.35, -0.1], sway: 0.05 });
      for (const [px, py, dx, dy, n] of [[-0.66, 1.38, -1, -0.2, 10], [0.66, 1.4, 1, -0.2, 10], [0, 0.45, 0, -1, 16], [0, 1.53, 0, -0.5, 8]]) for (let i = 0; i < n; i++) { const a = rng() * 6.283, sp = 0.35 + rng() * 0.4, r0 = px ? 0.05 : 0.2 * rng(); B.pole([px + (px ? 0 : Math.cos(a) * r0), py + (px ? Math.cos(a) * r0 : 0), Math.sin(a) * r0], [px + dx * 0.2 + Math.cos(a) * sp * (px ? 0.1 : 0.3), py + dy * 0.24 + (px ? Math.cos(a) * 0.08 : 0), Math.sin(a) * sp * 0.28], 0.009, 0.004, K.PLAIN, PAL.straw, { sides: 3, caps: false }); }
      B.ball(0.155, 0.18, 0.155, K.CLOTH, PAL.linen, { a: 10, n: 7, p: [0.02, 1.68, 0] }); for (const s of [-1, 1]) B.ball(0.02, 0.022, 0.012, K.PLAIN, 0x1c1713, { a: 6, n: 4, p: [0.02 + s * 0.058, 1.71, 0.143] }); for (let i = 0; i < 5; i++) B.box(0.007, 0.028, 0.006, K.PLAIN, 0x4a2a1c, { p: [-0.035 + i * 0.027, 1.605 + Math.abs(i - 2) * 0.008, 0.142] }); B.pole([0.02, 1.665, 0.145], [0.02, 1.64, 0.2], 0.018, 0.002, K.PLAIN, 0xc97a3a, { sides: 5 });
      B.lathe([[0.33, 1.76], [0.36, 1.755], [0.34, 1.775], [0.165, 1.805], [0.155, 1.93], [0.1, 1.99], [0, 2.0]], 12, K.STRAW, 0xcfae62, { p: [0.02, 0, 0], wob: 0.04 }); B.lathe([[0.17, 1.8], [0.168, 1.845]], 12, K.CLOTH, 0x7a2b2b, { p: [0.02, 0, 0] });
    });
  }
  { // çamaşır ipi: evin kuzeydoğusu
    const B = Y, a = [-11.2, -14.7], b = [-7.4, -13.2], ya = gy(...a) + 1.95, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (const [x, z] of [a, b]) { B.pole([x, gy(x, z) - 0.2, z], [x, gy(x, z) + 2.05, z], 0.055, 0.045, K.WOOD, PAL.woodGrey, { seg: 2, sides: 6, wob: 0.015 }); colliders.push({ type: 'circle', x, z, r: 0.14 }); }
    X.at(a[0], ya, a[1], ry, () => {
      const sag = (t) => -0.14 * 4 * t * (1 - t); for (let i = 0; i < 10; i++) B.pole([(i / 10) * L, sag(i / 10), 0], [((i + 1) / 10) * L, sag((i + 1) / 10), 0], 0.008, 0.008, K.PLAIN, 0xd8c9a4, { sides: 4, caps: false });
      const cloth = (x0, w, h, col, n = 6) => { for (const s of [x0 + 0.06, x0 + w - 0.06]) B.box(0.018, 0.09, 0.03, K.WOOD, PAL.wood, { p: [s, sag(s / L), 0] }); W.grid(n, 6, (u, v) => { const x = x0 + u * w; return [x, sag(x / L) - v * h - 0.02 * Math.sin(u * 7) * v, 0.035 * Math.sin(u * 9 + x0 * 3) * (0.3 + v)]; }, K.CLOTH, col, { uv: [w, h], sway: (u, v) => v * v * 0.62, jit: 0.015 }); };
      cloth(0.25, 1.15, 1.25, 0xf1ead9); cloth(1.5, 0.55, 0.85, (u, v) => (((v * 6) | 0) % 2 ? 0x3c7696 : 0xe9e2d0)); cloth(2.15, 0.62, 0.7, 0xb9493f); cloth(2.88, 0.9, 1.1, (u, v) => (v > 0.8 ? 0x3c7696 : 0xf4eedf));
    });
  }

  // ---- PAZAR TEZGÂHI ------------------------------------------------------------------
  const MO = new Builder(X, rng, true), MC = new Builder(X, rng, true);
  {
    const B = Y, by = gy(MARKET.x, MARKET.z), CR = 0xb8493f, CW = 0xf2e9d4;
    X.at(MARKET.x, by, MARKET.z, MARKET.rotY, () => {
      const hw = MARKET.w / 2 - 0.08, hd = MARKET.d / 2 - 0.08, yb = 2.72, yf = 2.24;
      for (const sx of [-1, 1]) { B.pole([sx * hw, -0.2, hd], [sx * hw, yf, hd], 0.055, 0.048, K.WOOD, PAL.wood, { seg: 2, wob: 0.01, sides: 7 }); B.pole([sx * hw, -0.2, -hd], [sx * hw, yb, -hd], 0.055, 0.048, K.WOOD, PAL.wood, { seg: 2, wob: 0.01, sides: 7 }); B.pole([sx * hw, yb, -hd], [sx * hw, yf, hd], 0.035, 0.035, K.WOOD, PAL.wood, { sides: 5 }); }
      B.pole([-hw - 0.1, yf, hd], [hw + 0.1, yf, hd], 0.04, 0.04, K.WOOD, PAL.wood, { sides: 6 }); B.pole([-hw - 0.1, yb, -hd], [hw + 0.1, yb, -hd], 0.04, 0.04, K.WOOD, PAL.wood, { sides: 6 }); B.pole([-hw, 1.5, -hd], [hw, 1.55, -hd], 0.03, 0.03, K.WOOD, PAL.wood, { sides: 5 });
      // tezgâh
      const tx0 = -0.78, tx1 = 1.86, tw = tx1 - tx0, tcx = (tx0 + tx1) / 2, tz0 = -0.15, tz1 = 1.0; for (let i = 0; i < 6; i++) B.box(tw, 0.045, 0.185, K.WOOD, PAL.wood, { p: [tcx, 0.78, tz0 + (i + 0.5) * (tz1 - tz0) / 6], jit: 0.14 }); for (const x of [tx0 + 0.08, tcx, tx1 - 0.08]) for (const z of [tz0 + 0.08, tz1 - 0.08]) B.box(0.08, 0.95, 0.08, K.WOOD, PAL.woodDark, { p: [x, 0.3, z] });
      for (let i = 0; i < 3; i++) B.box(tw, 0.16, 0.025, K.PAINT, [0x3a7f9f, 0xe6dcc4, 0x3a7f9f][i], { p: [tcx, 0.66 - i * 0.175, tz1 - 0.02] });
      // el arabası
      X.at(-1.42, 0, 0.15, 0, () => { const C = 0x4d7f8f; B.box(0.68, 0.04, 1.15, K.WOOD, PAL.wood, { p: [0, 0.5, 0] }); for (const s of [-1, 1]) { B.box(0.03, 0.22, 1.15, K.PAINT, C, { p: [s * 0.34, 0.62, 0] }); B.box(0.7, 0.22, 0.03, K.PAINT, C, { p: [0, 0.62, s * 0.57] }); B.pole([s * 0.3, 0.48, -0.5], [s * 0.28, 0.72, -1.22], 0.026, 0.022, K.WOOD, PAL.wood, { sides: 6 }); B.pole([s * 0.28, 0.48, -0.45], [s * 0.28, -0.05, -0.5], 0.026, 0.024, K.WOOD, PAL.wood, { sides: 5 });
        X.at(s * 0.42, 0.33, 0.18, [0, 0, Math.PI / 2], () => { B.lathe([[0.27, -0.025], [0.33, -0.025], [0.33, 0.025], [0.27, 0.025], [0.27, -0.025]], 16, K.WOOD, PAL.woodDark, { flat: true }); B.lathe([[0.045, -0.05], [0.055, 0], [0.045, 0.05], [0, 0.05]], 8, K.IRON, PAL.iron, {}); for (let i = 0; i < 8; i++) { const a = i * 0.785; B.pole([Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28], 0.016, 0.014, K.WOOD, PAL.wood, { sides: 4, caps: false }); } }); } B.pole([-0.42, 0.33, 0.18], [0.42, 0.33, 0.18], 0.022, 0.022, K.IRON, PAL.iron, { sides: 5 }); });
      // kasalar
      const crates = [[-0.45, 0.72, 0xc93a26, 'r'], [0.12, 0.72, 0x5f9a35, 'p'], [0.7, 0.72, 0x44234f, 'e'], [1.28, 0.72, 0xe0b22c, 'r'], [-0.16, 0.18, 0x8fb25a, 'c'], [0.72, 0.18, 0xc07a3c, 'o']];
      for (const [x, z, col, t] of crates) X.at(x + 0.1, z > 0.5 ? 0.9 : 1.02, z, [0.3, 0, 0], () => {
        const w = 0.52, d = 0.42; B.box(w, 0.02, d, K.WOOD, 0xb58d5c, { p: [0, -0.07, 0] }); for (const s of [-1, 1]) { for (const y of [-0.035, 0.035]) B.box(w, 0.055, 0.018, K.WOOD, 0xc39a66, { p: [0, y, s * d / 2] }); B.box(0.018, 0.12, d, K.WOOD, 0xb58d5c, { p: [s * w / 2, 0, 0] }); }
        const big = t === 'c', nx = big ? 3 : t === 'p' || t === 'e' ? 6 : 6, nz = big ? 2 : t === 'p' || t === 'e' ? 2 : 5, r = big ? 0.095 : 0.047;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const px = -w / 2 + ((i + 0.5) / nx) * (w - 0.03) + 0.015, pz = -d / 2 + ((j + 0.5) / nz) * (d - 0.03) + 0.015, py = 0.03 + rng() * 0.03;
          if (t === 'p') MO.pole([px, py, pz - 0.08], [px + 0.02, py + 0.01, pz + 0.09], 0.036, 0.012, K.HERB, rng() < 0.3 ? 0xb8402a : col, { sides: 6, seg: 2 }); else if (t === 'e') MO.ball(0.04, 0.04, 0.095, K.HERB, col, { a: 7, n: 5, p: [px, py, pz], r: [0, (rng() - 0.5) * 0.4, 0] }); else MO.ball(r, r * 0.92, r, K.HERB, col, { a: big ? 9 : 6, n: big ? 6 : 4, p: [px, py, pz], jit: 0.18 }); }
      });
      // sepetler ve karpuz/balkabağı
      const basket = (x, y, z, r, h) => { B.lathe([[r * 0.75, 0], [r, h * 0.8], [r * 1.05, h], [r * 0.95, h], [r * 0.7, h * 0.2], [0, h * 0.2]], 12, K.WATTLE, 0xb48a55, { p: [x, y, z], seed: 0.5 }); }; basket(1.62, 0.8, 0.12, 0.17, 0.2); for (let i = 0; i < 10; i++) { const a = i * 2.4, q = 0.035 * Math.sqrt(i); MO.ball(0.043, 0.043, 0.043, K.HERB, 0xe88a2a, { a: 7, n: 4, p: [1.62 + Math.cos(a) * q, 0.99 + 0.035 * (1 - i / 10), 0.12 + Math.sin(a) * q] }); }
      basket(-0.45, 0.0, -0.72, 0.24, 0.3); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.055 * Math.sqrt(i); MO.ball(0.055, 0.05, 0.055, K.PLAIN, 0xb98a55, { a: 7, n: 4, p: [-0.45 + Math.cos(a) * q, 0.3 + 0.03 * (1 - i / 9), -0.72 + Math.sin(a) * q] }); }
      for (const [x, z, r, c] of [[-1.55, 0.42, 0.17, 0x4b7a34], [-1.28, 0.12, 0.18, 0x3f6d2e], [-1.56, -0.02, 0.15, 0xd9822b], [-1.27, 0.45, 0.14, 0xe0933a], [-1.44, -0.32, 0.16, 0x547f38]]) MO.ball(r, r * 0.86, r, K.HERB, c, { a: 11, n: 7, p: [x, 0.52 + r * 0.8, z], jit: 0.1 });
      // terazi
      X.at(1.45, 0.8, 0.5, 0.25, () => { const M = 0xb08d46; MO.lathe([[0.1, 0], [0.09, 0.02], [0.02, 0.04], [0.013, 0.4], [0.02, 0.43], [0, 0.45]], 8, K.IRON, M, {}); MO.pole([-0.24, 0.42, 0], [0.24, 0.4, 0], 0.01, 0.01, K.IRON, M, { sides: 5 }); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const a = i * 2.094; MO.pole([s * 0.24, s < 0 ? 0.42 : 0.4, 0], [s * 0.24 + Math.cos(a) * 0.09, s < 0 ? 0.16 : 0.13, Math.sin(a) * 0.09], 0.003, 0.003, K.IRON, M, { sides: 3, caps: false }); } MO.lathe([[0, 0], [0.06, 0.008], [0.1, 0.035]], 10, K.IRON, M, { p: [s * 0.24, s < 0 ? 0.13 : 0.1, 0] }); } });
      // tente (açık)
      const n = 10, w = (2 * hw + 0.4) / n, x0 = -hw - 0.2; for (let i = 0; i < n; i++) {
        const c = i % 2 ? CW : CR; MO.grid(2, 5, (u, v) => { const x = x0 + (i + u) * w; return [x, lerp(yb + 0.05, yf + 0.05, v * 1.06) - 0.09 * Math.sin(v * Math.PI) - 0.015 * Math.sin((x / hw) * 7), lerp(-hd - 0.05, hd + 0.18, v)]; }, K.CLOTH, c, { uv: [w, 2.4], uvOff: [i * w, 0], seed: 0.4, sway: (u, v) => 0.1 * Math.sin(v * Math.PI), flip: true, jit: 0.02 });
        MO.grid(6, 1, (u, v) => { const x = x0 + (i + u) * w; return [x, lerp(yb + 0.05, yf + 0.05, 1.06) - 0.015 * Math.sin((x / hw) * 7) - v * (0.15 + 0.1 * Math.sin(u * Math.PI)), hd + 0.185 + 0.012 * v]; }, K.CLOTH, c, { uv: [w, 0.3], seed: 0.4, sway: (u, v) => v * 0.3, jit: 0.02 });
      }
      // kapalı: arka direkte sarılı tente + tezgâhın üstünde çadır bezi
      for (let i = 0; i < n; i++) MC.pole([x0 + i * w, yb + 0.12, -hd + 0.02], [x0 + (i + 1) * w, yb + 0.12, -hd + 0.02], 0.115, 0.115, K.CLOTH, i % 2 ? CW : CR, { sides: 9, caps: i === 0 || i === n - 1, jit: 0.03 }); for (const x of [-1.2, 0, 1.2]) MC.lathe([[0.02, -0.1], [0.125, 0], [0.02, 0.1]], 8, K.PLAIN, PAL.rope, { p: [x, yb + 0.12, -hd + 0.02] });
      const cl = 0xb9a98a, ex = 0.42; MC.grid(18, 14, (u, v) => { const X0 = lerp(tx0 - ex, tx1 + 0.1, u), Z0 = lerp(tz0 - ex, tz1 + ex, v), ox = Math.max(tx0 - X0, 0), oz = Math.max(tz0 - Z0, 0, Z0 - tz1), o = Math.hypot(ox, oz), x = clamp(X0, tx0 - 0.06 - ox * 0.12, 99), z = clamp(Z0, tz0 - 0.05 - oz * 0.1, tz1 + 0.06 + oz * 0.12); return [x, 1.04 - o * 1.35 + 0.09 * (vnoise(X0 * 3 + 2, Z0 * 4) - 0.5) * (o > 0 ? 0.3 : 1) + (o ? 0 : 0.05 * Math.sin((X0 - tx0) * 5.4) + 0.1 * smoothstep(0.8, 0.1, Z0)), z + (o ? 0.03 * Math.sin(X0 * 11) * o * 2 : 0)]; }, K.CLOTH, cl, { uv: [3, 2], sway: (u, v) => (v > 0.85 ? 0.12 : 0), flip: true });
      MC.grid(6, 8, (u, v) => { const a = lerp(-0.72, 0.72, u), b = lerp(-0.72, 0.72, v), e = Math.max(Math.abs(a) / 0.4, Math.abs(b) / 0.62); return [-1.42 + clamp(a, -0.42, 0.42), 0.88 - 0.32 * smoothstep(0.7, 1.3, e) + 0.05 * Math.sin(a * 6 + b * 4), 0.15 + clamp(b, -0.62, 0.62)]; }, K.CLOTH, cl, { uv: [1.2, 1.4], flip: true });
      B.pole([1.55, 2.29, hd - 0.02], [1.55, 2.25, hd - 0.02], 0.02, 0.02, K.IRON, PAL.iron, { sides: 4 }); lantern(B, 1.55, 1.92, hd + 0.02, { hang: 0.14 });
    });
  }
  addMesh(Y).name = 'avlu';
  const marketOpenMesh = addMesh(MO, matW), marketClosedMesh = addMesh(MC, matW); marketClosedMesh.visible = false;

  // ---- İSKELE + KAYIK --------------------------------------------------------------------
  {
    const B = new Builder(X, rng), P = PIER, hw = P.w / 2, L = P.z1 - P.z0, top = P.y;
    let z = P.z0; while (z < P.z1 - 0.05) { const w = Math.min(0.17 + rng() * 0.07, P.z1 - z), dx = (rng() - 0.5) * 0.1, len = P.w - rng() * 0.08, up = rng(); B.box(len, 0.045, w, K.WOOD, [PAL.woodGrey, 0xa99e8c, 0x8b8070, 0x958467, 0xb3a996][(rng() * 5) | 0], { p: [P.x + dx * 0.4, top - 0.024 + (up < 0.06 ? 0.012 : 0) - rng() * 0.006, z + w / 2], r: [(rng() - 0.5) * 0.02, (rng() - 0.5) * 0.018, (rng() - 0.5) * 0.012], jit: 0.17, uvs: 1 }); B.color(0x4a392c, 0.1); for (const s of [-1, 1]) for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) B.vert(P.x + s * (hw - 0.22) + a * 0.011, top + 0.002, z + w / 2 + b * 0.011, 0, 1, 0, a, b, 0.5, K.IRON); z += w + 0.012 + rng() * 0.016; }
    for (const s of [-1, 0, 1]) B.box(0.14, 0.17, L, K.WOOD, PAL.woodDark, { p: [P.x + s * (hw - 0.22), top - 0.135, P.z0 + L / 2] });
    const n = 9, pile = (x, zz, h) => { const g = heightAt(x, zz) - 0.7, y1 = top + h; for (const [a, b, c] of [[g, Math.min(0.08, y1), 0x3b4031], [0.08, 0.42, 0x5d5a42], [0.42, y1, 0x84755f]]) if (b > a && a < y1) B.pole([x, Math.max(a, g), zz], [x, b, zz], 0.105, 0.1, K.WOOD, c, { sides: 8, caps: b === y1, endK: K.LOGEND, endCol: 0xa8977a, jit: 0.05 }); if (h > 0) B.lathe([[0.112, -0.05], [0.115, 0.02], [0.1, 0.05]], 8, K.IRON, PAL.iron, { p: [x, y1 - 0.06, zz] }); };
    const tops = { '-1': [], 1: [] }; for (let i = 0; i <= n; i++) { const zz = P.z0 + 0.25 + (i / n) * (L - 0.5); for (const s of [-1, 1]) { const h = i >= 4 || i === 0 ? 0.78 + rng() * 0.1 : -0.18; pile(P.x + s * (hw + 0.06), zz, h); if (i >= 4) tops[s].push([P.x + s * (hw + 0.06), top + 0.62, zz]); } B.box(P.w + 0.3, 0.15, 0.13, K.WOOD, PAL.woodDark, { p: [P.x, top - 0.26, zz] }); }
    for (const s of [-1, 1]) for (let i = 0; i < tops[s].length - 1; i++) if (s < 0 || i !== 2) B.pole(tops[s][i], tops[s][i + 1], 0.02, 0.02, K.PLAIN, PAL.rope, { seg: 6, sides: 4, sag: 0.2, caps: false });
    // kıyı basamağı
    B.box(2.3, 0.4, 0.55, K.ROCK, PAL.stone, { b: 0.05, p: [P.x, heightAt(P.x, 34.6) + 0.02, 34.7] }); for (let i = 0; i < 7; i++) B.box(0.4 + rng() * 0.3, 0.3, 0.4, K.ROCK, PAL.stoneDark, { b: 0.07, p: [P.x + (i % 2 ? 1 : -1) * (1.45 + rng() * 0.25), heightAt(P.x, 35) + 0.05, 34.7 + i * 0.35], r: [rng() * 0.3, rng() * 3, 0] });
    // babalar
    for (const [x, zz] of [[-hw + 0.28, 60.9], [hw - 0.28, 56.2], [-hw + 0.28, 52]]) { B.lathe([[0.1, 0], [0.075, 0.06], [0.07, 0.2], [0.125, 0.25], [0.12, 0.31], [0, 0.34]], 10, K.IRON, 0x3d4044, { p: [P.x + x, top, zz] }); for (let i = 0; i < 3; i++) B.lathe([[0.075, -0.02], [0.105, 0], [0.075, 0.02]], 10, K.PLAIN, PAL.rope, { p: [P.x + x, top + 0.09 + i * 0.036, zz], jit: 0.1 }); }
    const coil = (x, y, zz, r) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 12; j++) { const a = j * 0.5236, b = a + 0.53, q = r - i * 0.036; B.pole([x + Math.cos(a) * q, y + 0.02 + (i % 2) * 0.006, zz + Math.sin(a) * q], [x + Math.cos(b) * q, y + 0.02 + (i % 2) * 0.006, zz + Math.sin(b) * q], 0.019, 0.019, K.PLAIN, PAL.rope, { sides: 4, caps: false }); } }; coil(P.x + hw - 0.42, top, 55.6, 0.2);
    // fener direği (uçta)
    X.at(P.x + hw - 0.12, top, P.z1 - 0.5, 0, () => { B.pole([0, -0.4, 0], [0, 2.6, 0], 0.06, 0.05, K.WOOD, 0x6f6250, { seg: 3, sides: 8, wob: 0.008 }); B.pole([0.06, 2.42, 0], [-0.62, 2.5, 0], 0.03, 0.026, K.WOOD, 0x6f6250, { sides: 6 }); B.pole([0, 2.05, 0], [-0.36, 2.44, 0], 0.022, 0.022, K.WOOD, 0x6f6250, { sides: 5 }); lantern(B, -0.55, 2.1, 0, { hang: 0.2, size: 1.15 }); });
    // ağ ve sepetler
    X.at(P.x - hw + 0.5, top, 58.4, 0.3, () => {
      B.grid(12, 5, (u, v) => { const a = u * 6.283, r = 0.46 * (1 - v ** 2) * (0.85 + 0.3 * vnoise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + v * 2 + 5)); return [Math.cos(a) * r * 0.8, 0.27 * v ** 0.7 * (0.8 + 0.4 * vnoise(u * 5, v * 3)), Math.sin(a) * r * 1.3]; }, K.STRAW, 0x3f7f78, { uv: [6, 2], flip: true, jit: 0.12 }); for (let i = 0; i < 8; i++) { const a = i * 0.8; B.ball(0.04, 0.03, 0.04, K.PLAIN, i % 2 ? 0xd0502c : 0xe8d9b0, { a: 7, n: 4, p: [Math.cos(a) * 0.3, 0.12 + rng() * 0.1, Math.sin(a) * 0.48] }); }
    });
    for (const [x, zz, r, h] of [[-hw + 0.38, 57.15, 0.22, 0.3], [-hw + 0.75, 56.9, 0.17, 0.2]]) B.lathe([[r * 0.78, 0], [r, h * 0.85], [r * 1.06, h], [r * 0.93, h], [r * 0.7, h * 0.25], [0, h * 0.25]], 12, K.WATTLE, 0xb08650, { p: [P.x + x, top, zz], seed: 0.5 });
    B.box(0.5, 0.26, 0.34, K.WOOD, 0x8a7d6a, { b: 0.012, p: [P.x - hw + 0.42, top + 0.13, 54.4], r: [0, 0.2, 0] });

    // kayık: kumda yan yatmış, burnu denize dönük
    X.at(BOAT.x, heightAt(BOAT.x, BOAT.z) + 0.04, BOAT.z, BOAT.rotY, () => X.at(0, 0, 0, [0.03, 0, 0.3], () => {
      const LL = 3.9, bm = (t) => 0.72 * (t < 0.42 ? lerp(0.7, 1, smoothstep(0, 0.42, t)) : 1 - ((t - 0.42) / 0.58) ** 2.3), kl = (t) => 0.34 * Math.max(0, (t - 0.72) / 0.28) ** 2 + 0.05 * (1 - t) ** 3, gn = (t) => 0.55 + 0.27 * t ** 3 + 0.07 * (1 - t) ** 2;
      const hull = (t, s, o) => { const q = 2 * s - 1, a = Math.abs(q) * Math.PI / 2, b = Math.max(0.015, bm(t) - o), k = kl(t) + o * 1.4, g = gn(t); return [Math.sign(q) * b * Math.sin(a) ** 0.85, k + (g - k) * (1 - Math.cos(a)) ** 0.95, (t - 0.5) * LL]; };
      const band = (_, s) => { const q = Math.abs(2 * s - 1); return q < 0.62 ? 0x9a3a2c : q < 0.7 ? 0xf1ead8 : q < 0.92 ? 0x2f7596 : 0xf1ead8; };
      B.grid(18, 20, (t, s) => hull(t, s, 0), K.PAINT, band, { uv: [LL, 2.2], flip: true, seed: 0.42, jit: 0.02 }); B.grid(14, 10, (t, s) => hull(0.01 + t * 0.98, s, 0.035), K.PAINT, 0xd9cdb0, { uv: [LL, 2], flip: false, seed: 0.7, jit: 0.03, mul: (t, s) => 0.55 + 0.45 * Math.abs(2 * s - 1) });
      B.grid(1, 12, (u, s) => { const q = hull(0, s, 0); return [q[0] * u, lerp(0.42, q[1], u), q[2]]; }, K.PAINT, 0x2f7596, { uv: [0.6, 1.6], seed: 0.3, flip: true }); B.grid(1, 10, (u, s) => { const q = hull(0, s, 0.0); return [q[0] * u, lerp(0.42, q[1], u), q[2] + 0.035]; }, K.PAINT, 0xd9cdb0, { uv: [0.6, 1.6], seed: 0.3 }); B.box(1.02, 0.06, 0.07, K.WOOD, PAL.wood, { b: 0.012, p: [0, gn(0) + 0.0, -LL / 2 + 0.02] });
      for (const s of [0, 1]) for (let i = 0; i < 12; i++) { const a = hull(i / 12, s, 0), b = hull((i + 1) / 12, s, 0); a[1] += 0.012; b[1] += 0.012; B.pole(a, b, 0.032, 0.032, K.WOOD, PAL.wood, { sides: 6, caps: false, jit: 0.02 }); }
      B.pole([0, 0.02, LL / 2 - 0.42], [0, 0.95, LL / 2 + 0.05], 0.045, 0.04, K.WOOD, PAL.wood, { seg: 3, sides: 6 }); B.pole([0, 0.0, -LL / 2], [0, -0.02, LL / 2 - 0.5], 0.035, 0.035, K.WOOD, PAL.woodDark, { sides: 5 });
      for (let i = 1; i < 7; i++) { const t = 0.08 + i * 0.12; for (let j = 0; j < 8; j++) B.pole(hull(t, j / 8, 0.045), hull(t, (j + 1) / 8, 0.045), 0.018, 0.018, K.WOOD, 0xb99b6c, { sides: 4, caps: false, jit: 0.03 }); }
      for (const t of [0.24, 0.52, 0.8]) B.box(bm(t) * 1.9, 0.04, 0.24, K.WOOD, 0xb58d5c, { b: 0.008, p: [0, 0.42 + (t > 0.7 ? 0.1 : 0), (t - 0.5) * LL] }); for (let i = 0; i < 4; i++) B.box(0.16, 0.02, 2.3, K.WOOD, 0xa8875c, { p: [-0.27 + i * 0.18, 0.13, -0.25] });
      const oar = (a, b) => { B.pole(a, b, 0.024, 0.02, K.WOOD, 0xc9a674, { sides: 6 }); _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); B.box(0.14, 0.024, 0.55, K.PAINT, 0xe8dfc8, { b: 0.008, p: [b[0] + _d.x * 0.25, b[1] + _d.y * 0.25, b[2] + _d.z * 0.25], r: [-Math.asin(_d.y), Math.atan2(_d.x, _d.z), 0] }); }; oar([0.28, 0.5, -1.7], [0.2, 0.52, 0.75]); oar([-0.42, 0.62, -1.2], [-0.05, 0.6, 1.2]);
      for (const s of [-1, 1]) B.pole([s * 0.72, 0.58, -0.1], [s * 0.72, 0.7, -0.1], 0.014, 0.014, K.IRON, PAL.iron, { sides: 5 });
    }));
    { const c = Math.cos(BOAT.rotY), s = Math.sin(BOAT.rotY), P2 = (l, w) => [BOAT.x + s * l + c * w, 0, BOAT.z + c * l - s * w], a = P2(1.95, 0.02), b = P2(2.7, 0.9); a[1] = heightAt(a[0], a[2]) + 0.72; b[1] = heightAt(b[0], b[2]) + 0.02; B.pole(a, b, 0.016, 0.016, K.PLAIN, PAL.rope, { seg: 5, sides: 5, sag: 0.16, caps: false }); coil(b[0], b[1], b[2], 0.17); const o = P2(-1.2, -1.2), q = P2(-0.3, -0.75); o[1] = heightAt(o[0], o[2]) + 0.02; q[1] = heightAt(q[0], q[2]) + 0.2; for (const w of [0, 0.35]) B.pole([o[0] + w, o[1], o[2]], [q[0] + w * 0.6, q[1], q[2]], 0.07, 0.065, K.WOOD, PAL.bark, { sides: 7, endK: K.LOGEND, endCol: 0xc2a172 }); }
    addMesh(B).name = 'iskele';
  }

  // ---- DENİZ FENERİ -----------------------------------------------------------------------
  const lampPos = new THREE.Vector3();
  {
    const B = new Builder(X, rng), x = LIGHTHOUSE.x, z = LIGHTHOUSE.z, y = heightAt(x, z), WH = 0xf5efe2, RD = 0xb93a30;
    X.at(x, y - 0.25, z, 0, () => {
      B.lathe([[3.3, -0.6], [3.2, 0.55], [3.05, 0.65], [2.2, 0.66]], 14, K.STONE, PAL.stone, { flat: true });
      const y0 = 0.6, H = 12.6, R = (t) => 2.02 - 0.62 * t - 0.1 * Math.sin(t * Math.PI); for (let i = 0; i < 7; i++) { const a = i / 7, b = (i + 1) / 7, m = (a + b) / 2; B.lathe([[R(a), y0 + H * a], [R(m), y0 + H * m], [R(b), y0 + H * b]], 22, K.PLASTER, i % 2 ? RD : WH, { seed: i === 0 ? 0.55 : 0.18, jit: 0.02, uvOff: [i * 3, 1 + H * a] }); }
      const g = y0 + H; B.lathe([[1.36, g - 0.35], [1.55, g - 0.2], [1.95, g], [2.05, g + 0.02], [2.05, g + 0.16], [1.0, g + 0.17]], 18, K.ROCK, 0xd8cdb8, { flat: true });
      for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, b = ((i + 1) / 14) * 6.283, c = Math.cos(a) * 1.92, s = Math.sin(a) * 1.92; B.pole([c, g + 0.15, s], [c, g + 1.12, s], 0.028, 0.025, K.IRON, 0xe6e0d2, { sides: 4, caps: false }); for (const h of [0.62, 1.1]) B.pole([c, g + h, s], [Math.cos(b) * 1.92, g + h, Math.sin(b) * 1.92], 0.022, 0.022, K.IRON, 0xe6e0d2, { sides: 4, caps: false }); }
      B.lathe([[1.04, g + 0.16], [1.04, g + 0.6]], 12, K.PLASTER, WH, { seed: 0 }); B.lathe([[0.98, g + 0.6], [0.98, g + 2.0]], 12, K.LAMP, 0xbfd0cf, {}); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; B.pole([Math.cos(a) * 1.0, g + 0.58, Math.sin(a) * 1.0], [Math.cos(a) * 1.0, g + 2.02, Math.sin(a) * 1.0], 0.032, 0.032, K.IRON, 0x7a2d26, { sides: 4, caps: false }); }
      B.lathe([[1.24, g + 1.98], [1.28, g + 2.06], [1.1, g + 2.22], [0.8, g + 2.62], [0.36, g + 2.92], [0.14, g + 3.02], [0.14, g + 3.2], [0, g + 3.24]], 14, K.PAINT, RD, {}); B.pole([0, g + 3.2, 0], [0, g + 4.1, 0], 0.03, 0.012, K.IRON, PAL.iron, { sides: 5 });
      lampPos.copy(X.world(0, g + 1.3, 0));
      // kapı ve kule pencereleri (doğuya, çiftliğe bakar)
      const niche = (h, w, hh, a) => X.at(Math.cos(a) * (R((h - y0) / H) - 0.1), h, Math.sin(a) * (R((h - y0) / H) - 0.1), Math.PI / 2 - a, () => { B.box(w + 0.3, hh + 0.3, 0.3, K.ROCK, PAL.stone, { b: 0.03, p: [0, 0, 0.05] }); if (h < 2) B.box(w, hh, 0.05, K.PAINT, PAL.door, { p: [0, 0, 0.2] }); else { B.color(0x1f2d33, 0); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) B.vert((u - 0.5) * w, (v - 0.5) * hh, 0.21, 0, 0, 1, u, v, h, K.GLASS); B.box(0.05, hh, 0.03, K.PAINT, PAL.shutter, { p: [0, 0, 0.215] }); } }); niche(1.75, 0.95, 2.0, 0.0); niche(5.2, 0.5, 0.8, 0.25); niche(8.6, 0.45, 0.75, -0.3); for (let i = 0; i < 3; i++) B.box(1.5, 0.22, 0.4, K.ROCK, PAL.stone, { b: 0.03, p: [3.3 + i * 0.36, 0.5 - i * 0.2, 0], r: [0, Math.PI / 2, 0] });
      // bekçi kulübesi
      X.at(-0.4, 0, -4.3, 0.12, () => { const gab = (q) => 2.3 + 0.85 * (1 - Math.abs(q) / 1.4), w = { x: 0.9, w: 0.7, y0: 1.05, y1: 1.8 }; X.at(0, 0, 1.4, 0, () => { B.wall({ len: 4, y0: -0.6, y1: 2.3, col: WH, open: [w], uvx: 80, cell: 0.8 }); windowUnit(B, w); B.box(0.9, 1.95, 0.06, K.PAINT, PAL.door, { p: [-0.8, 0.98, 0.03] }); B.box(1.2, 0.18, 0.12, K.ROCK, PAL.stone, { p: [-0.8, 2.04, 0.04] }); }); X.at(0, 0, -1.4, Math.PI, () => B.wall({ len: 4, y0: -0.6, y1: 2.3, col: WH, uvx: 90, cell: 1 })); for (const s of [-1, 1]) X.at(s * 2, 0, 0, s * Math.PI / 2, () => B.wall({ len: 2.8, y0: -0.6, y1: 2.3, gable: gab, col: WH, uvx: 97 + s, cell: 0.9 }));
        for (const s of [0, Math.PI]) X.at(0, 3.2, 0, [0, s, 0], () => tileRoof(B, { L: 4.5, S: 2.0, pitch: 0.54, colW: 0.4, course: 0.5, sag: 0.02 })); B.pole([-2.25, 3.22, 0], [2.25, 3.22, 0], 0.12, 0.12, K.TILE, PAL.roof, { sides: 8 }); });
    });
    addMesh(B).name = 'fener';
  }

  // ---- Rüzgârlı parçalar: önce hep görünen, sonra mevsimlik asma yaprakları -------------------
  let leafMesh, leafStart, leafCount;
  {
    leafStart = W.P.length / 3; leafCount = LF.P.length / 3;
    for (const k of ['P', 'N', 'C', 'S', 'W']) { const a = W[k], b = LF[k]; for (let i = 0; i < b.length; i++) a.push(b[i]); }
    leafMesh = addMesh(W, matW); leafMesh.name = 'bez-yaprak';
  }

  // ---- Değişken parçalar ----------------------------------------------------------------------
  const M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), E0 = new THREE.Euler(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const inst = (B, n, m = mat, cast = false) => { const q = new THREE.InstancedMesh(B.geometry(), m, n); q.castShadow = cast; q.receiveShadow = true; q.frustumCulled = false; for (let i = 0; i < n; i++) q.setMatrixAt(i, ZERO); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(q); return q; };
  const setI = (m, i, x, y, z, sx, sy, sz, ry = 0) => { M4.compose(V0.set(x, y, z), Q0.setFromEuler(E0.set(0, ry, 0)), V1.set(sx, sy, sz)); m.setMatrixAt(i, M4); m.instanceMatrix.needsUpdate = true; };
  const small = (fn) => { const B = new Builder(X, rng); fn(B); return B; };

  // yem yığını (birim: x,z ±1; tepe y=1)
  const feedMesh = inst(small((B) => B.grid(14, 8, (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, e = (1 - x ** 6) * (1 - z ** 4); return [x, e * (0.55 + 0.45 * vnoise(x * 5 + 9, z * 3 + 2)), z]; }, K.STRAW, 0xffffff, { uv: [1.8, 0.5], flip: true, jit: 0.12 })), 2);
  feedMesh.setColorAt(0, new THREE.Color(0xb9a84e)); feedMesh.setColorAt(1, new THREE.Color(0xd9a94a));
  // su yüzeyi: yuvarlatılmış kare
  const waterMesh = inst(small((B) => { const S = (i) => { const a = (i / 24) * 6.283, c = Math.cos(a), s = Math.sin(a), k = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** 0.2; return [c * k, s * k]; }; B.color(0x0b1716, 0); for (let i = 0; i < 24; i++) { const a = S(i), b = S(i + 1); for (const q of [[0, 0], b, a]) B.vert(q[0], 0, q[1], 0, 1, 0, q[0], q[1], 0, K.WATER); } }), 3);
  setI(waterMesh, 2, WELL.x, gy(WELL.x, WELL.z) + 0.3, WELL.z, 0.68, 1, 0.68);
  const eggMesh = inst(small((B) => B.lathe([[0, -0.028], [0.017, -0.021], [0.0235, -0.004], [0.019, 0.016], [0.009, 0.029], [0, 0.032]], 7, K.PLAIN, 0xf0dfc4, { jit: 0 })), 6);
  const dungMesh = inst(small((B) => { for (const [x, z, r] of [[0, 0, 0.13], [0.11, 0.06, 0.08], [-0.09, 0.05, 0.09]]) B.ball(r, r * 0.5, r * 0.9, K.ROCK, [0x4b3620, 0x5a4228][x > 0 ? 1 : 0], { a: 5, n: 3, p: [x, r * 0.25, z] }); }), 64);
  const heapMesh = inst(small((B) => B.grid(12, 6, (u, v) => { const a = u * 6.283, r = (1 - v ** 1.7) * (0.86 + 0.28 * vnoise(Math.cos(a) * 2 + 4, Math.sin(a) * 2 + v * 3 + 4)), sq = 1 / Math.max(0.72, (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** 0.25); return [Math.cos(a) * r * sq, v ** 0.8, Math.sin(a) * r * sq]; }, K.STRAW, 0xffffff, { uv: [5, 1.4], flip: true, jit: 0.2 })), 2, mat, true);
  heapMesh.setColorAt(0, new THREE.Color(0x8a6a3c)); heapMesh.setColorAt(1, new THREE.Color(0x3a2818));
  const dungSpots = { goat: [], chicken: [] };
  { const r = makeRng(77), fill = (o, pen, n, avoid) => { while (o.length < n) { const x = lerp(pen.minX + 0.8, pen.maxX - 0.8, r()), z = lerp(pen.minZ + 0.8, pen.maxZ - 0.8, r()); if (avoid(x, z)) continue; o.push([x, gy(x, z) + 0.01, z, r() * 6.28, 0.6 + r() * 0.45]); } }; fill(dungSpots.goat, GOAT_PEN, 42, (x, z) => z < -5 && x < 22.5); fill(dungSpots.chicken, HEN_YARD, 22, (x, z) => Math.abs(x - COOP.x) < 2.4 && z < 4.6); }

  // ---- Parıltı halkaları ve fener huzmesi ---------------------------------------------------------
  const haloU = { uniforms: { ...pickEnv('uNight', 'uTime', ...FOG_UNIFORMS), uLamp: U.uLamp, uWin: U.uWin, uAng: { value: 0 } } };
  halos.push([lampPos, 9, 1.6, 2]);
  {
    const g = new THREE.BufferGeometry(), c = [], q = [], p = [], ix = []; halos.forEach(([v, r, s, k], i) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.push(v.x, v.y, v.z); q.push(a, b); p.push(r, s, k); } const o = i * 4; ix.push(o, o + 1, o + 2, o, o + 2, o + 3); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ ...haloU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: /* glsl */`
attribute vec2 aQ; attribute vec3 aP; varying vec2 vQ; varying vec3 vW; varying float vI; uniform float uLamp, uWin, uAng;
void main(){ vQ = aQ; vW = position; vec3 to = normalize(cameraPosition - position); vI = aP.y * (aP.z > 0.5 && aP.z < 1.5 ? uWin : uLamp); float r = aP.x;
  if (aP.z > 1.5) { float d = abs(dot(normalize(to.xz), vec2(cos(uAng), -sin(uAng)))); vI *= 0.30 + 2.2 * pow(d, 90.0) + 0.35 * pow(d, 8.0); }
  vec4 v = viewMatrix * vec4(position + to * min(0.25 + r * 0.12, 1.4), 1.0); v.xy += aQ * r; gl_Position = projectionMatrix * v; }`, fragmentShader: /* glsl */`
varying vec2 vQ; varying vec3 vW; varying float vI; ${FOG_PARS}
void main(){ float d = length(vQ); if (d > 1.0 || vI < 0.003) discard; float g = pow(1.0 - d, 2.6) * 0.55 + 0.5 * exp(-d * d * 60.0);
  float tr = farmFog(vec3(1.0), vW).g - farmFog(vec3(0.0), vW).g; gl_FragColor = vec4(vec3(1.0, 0.62, 0.27) * g * vI * mix(0.35, 1.0, tr), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; group.add(mesh); group.userData.halo = mesh;
  }
  const beam = (() => {
    const len = 78, g = new THREE.CylinderGeometry(5.2, 0.55, len, 28, 10, true).rotateZ(-Math.PI / 2).translate(len / 2, 0, 0), g2 = g.clone().rotateY(Math.PI), n = g.attributes.position.count, P = new Float32Array(n * 6), N = new Float32Array(n * 6), I = [];
    P.set(g.attributes.position.array); P.set(g2.attributes.position.array, n * 3); N.set(g.attributes.normal.array); N.set(g2.attributes.normal.array, n * 3); for (const i of g.index.array) I.push(i); for (const i of g2.index.array) I.push(i + n);
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setIndex(I);
    const m = new THREE.ShaderMaterial({ uniforms: { ...pickEnv('uNight', 'uRain', ...FOG_UNIFORMS), uLamp: U.uLamp }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: /* glsl */`
varying vec3 vW, vN; varying float vT; void main(){ vT = abs(position.x) / ${len.toFixed(1)}; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: /* glsl */`
varying vec3 vW, vN; varying float vT; uniform float uLamp, uNight, uRain; ${FOG_PARS}
void main(){ float e = abs(dot(normalize(vN), normalize(cameraPosition - vW))); float a = pow(e, 2.2) * pow(max(1.0 - vT, 0.0), 1.7) * smoothstep(0.0, 0.02, vT);
  float hz = clamp(uFogDensity * 26.0 + uFogGround * 4.0 + uRain * 0.2, 0.06, 0.45), tr = farmFog(vec3(1.0), vW).g - farmFog(vec3(0.0), vW).g;
  gl_FragColor = vec4(vec3(1.0, 0.88, 0.62) * a * (0.16 + hz) * uLamp * uNight * mix(0.4, 1.0, tr), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    const mesh = new THREE.Mesh(G, m); mesh.position.copy(lampPos); mesh.renderOrder = 5; mesh.visible = false; group.add(mesh); return mesh;
  })();

  // ---- Güncelleme ---------------------------------------------------------------------------------
  const last = { gf: -1, gw: -1, cf: -1, cw: -1, gd: -1, cd: -1, eg: -1, raw: -1, ready: -1, open: null, leaf: -1 };
  const ratio = (p, k, d) => (p ? clamp((p[k] || 0) / (p.cap || 10), 0, 1) : d), size = (v) => 1 - Math.exp(-Math.max(0, v || 0) / 14);
  const troughs = [GOAT_PEN, HEN_YARD].map((p) => ({ fx: p.trough.x, fz: p.trough.z, fy: gy(p.trough.x, p.trough.z), wx: p.water.x, wz: p.water.z, wy: gy(p.water.x, p.water.z) }));
  let t = 0;
  function update(dt, s = {}) {
    t += dt; const night = env.uNight.value, h = s.hour ?? 12, stove = typeof s.stove === 'object' && s.stove ? s.stove.left > 0 : !!s.stove, k = Math.min(1, dt * 2.5);
    const lamp = smoothstep(0.18, 0.62, night), late = h >= 23 || h < 5 ? 0.42 : 1;   // gece yarısından sonra ev loş
    U.uLamp.value = lamp; U.uStoveF.value += ((stove ? 1 : 0) - U.uStoveF.value) * k; U.uWin.value += (lamp * Math.max(late, U.uStoveF.value * 0.9) - U.uWin.value) * Math.min(1, dt * 4);
    group.userData.halo.visible = lamp > 0.01; beam.visible = lamp > 0.02; const ang = (t * 0.42) % (Math.PI * 2); beam.rotation.y = ang; haloU.uniforms.uAng.value = ang;

    const G = s.pens?.goat, C = s.pens?.chicken, gf = ratio(G, 'feed', 0.6), gw = ratio(G, 'water', 0.7), cf = ratio(C, 'feed', 0.6), cw = ratio(C, 'water', 0.7), T0 = troughs[0], T1 = troughs[1];
    if (Math.abs(gf - last.gf) > 0.004) { last.gf = gf; const w = 0.12 + 0.1 * Math.sqrt(gf); if (gf > 0.01) setI(feedMesh, 0, T0.fx, T0.fy + 0.3 + 0.17 * gf, T0.fz, 0.86, 0.06 + 0.13 * gf, w); else setI(feedMesh, 0, 0, -50, 0, 0, 0, 0); }
    if (Math.abs(cf - last.cf) > 0.004) { last.cf = cf; if (cf > 0.01) setI(feedMesh, 1, T1.fx, T1.fy + 0.066 + 0.06 * cf, T1.fz, 0.62, 0.02 + 0.045 * cf, 0.125, 0.05); else setI(feedMesh, 1, 0, -50, 0, 0, 0, 0); }
    if (Math.abs(gw - last.gw) > 0.004) { last.gw = gw; if (gw > 0.01) setI(waterMesh, 0, T0.wx, T0.wy + 0.13 + 0.28 * gw, T0.wz, 0.6, 1, 0.27); else setI(waterMesh, 0, 0, -50, 0, 0, 0, 0); }
    if (Math.abs(cw - last.cw) > 0.004) { last.cw = cw; const r = 0.2 + 0.075 * cw; if (cw > 0.01) setI(waterMesh, 1, T1.wx, T1.wy + 0.075 + 0.085 * cw, T1.wz, r, 1, r); else setI(waterMesh, 1, 0, -50, 0, 0, 0, 0); }
    const gd = Math.round(clamp(G?.dirt ?? 0, 0, 1) * dungSpots.goat.length), cd = Math.round(clamp(C?.dirt ?? 0, 0, 1) * dungSpots.chicken.length);
    if (gd !== last.gd || cd !== last.cd) { last.gd = gd; last.cd = cd; let n = 0; for (let i = 0; i < gd; i++) { const q = dungSpots.goat[i]; setI(dungMesh, n++, q[0], q[1], q[2], q[4], q[4], q[4], q[3]); } for (let i = 0; i < cd; i++) { const q = dungSpots.chicken[i], z = q[4] * 0.55; setI(dungMesh, n++, q[0], q[1], q[2], z, z, z, q[3]); } dungMesh.count = n; dungMesh.visible = n > 0; }
    const eg = Math.min(6, Math.floor(C?.eggs || 0)); if (eg !== last.eg) { last.eg = eg; for (let i = 0; i < eg; i++) { const q = eggSpots[eggOrder[i]]; M4.compose(V0.copy(q), Q0.setFromEuler(E0.set(1.35, i * 1.9, 0.2)), V1.set(1.15, 1.15, 1.15)); eggMesh.setMatrixAt(i, M4); } eggMesh.instanceMatrix.needsUpdate = true; eggMesh.count = eg; eggMesh.visible = eg > 0; }
    const raw = s.compost?.raw || 0, ready = s.compost?.ready || 0;
    if (raw !== last.raw || ready !== last.ready) { last.raw = raw; last.ready = ready; const y = gy(COMPOST.x, COMPOST.z) - 0.02; [[0, raw, -0.49], [1, ready, 0.49]].forEach(([i, v, dx]) => { const q = size(v); if (v > 0) setI(heapMesh, i, COMPOST.x + dx, y, COMPOST.z - 0.03, 0.24 + 0.2 * q, 0.14 + 0.74 * q, 0.32 + 0.34 * q); else setI(heapMesh, i, 0, -50, 0, 0, 0, 0); }); heapMesh.visible = raw > 0 || ready > 0; }
    const open = s.marketOpen !== false; if (open !== last.open) { last.open = open; marketOpenMesh.visible = open; marketClosedMesh.visible = !open; }
    const se = env.uSeason.value % 4, lf = se < 0.6 ? lerp(0.35, 1, smoothstep(0, 0.6, se)) : se < 2.3 ? 1 : se < 3 ? lerp(1, 0.05, smoothstep(2.3, 2.95, se)) : lerp(0.05, 0.35, smoothstep(3.6, 4, se)), n = Math.round((lf * leafCount) / 12) * 12;
    if (n !== last.leaf) { last.leaf = n; leafMesh.geometry.setDrawRange(0, leafStart + n); }
  }
  update(0, {});
  function setQuality(q) { if (state.q === q) return; state.q = q; mat.needsUpdate = matW.needsUpdate = true; }
  return { group, lanterns, update, setQuality, colliders };
}
