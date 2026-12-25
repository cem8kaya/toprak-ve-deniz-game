// Hava olayları ve parçacıklar: yağmur, sıçrama, kar, sis bankı, mevsim ortamı, şimşek, baca dumanı, burst havuzu.
// Bütün hareket köşe shader'ında; CPU yalnız sayaç, sis kartı konumu ve yeni doğan parçacığı yazar.
import * as THREE from 'three';
import { env, pickEnv, FOG_PARS, FOG_UNIFORMS, NOISE_GLSL } from '../shared/env.js';
import { HOUSE, BARN, COOP, MARKET, PIER, FIELD_RECT, FARM_Y, heightAt, walkHeight, coastDist, makeRng, clamp, smoothstep } from '../shared/layout.js';

export const CREDITS = [
  { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW', use: { tr: 'Yağmur, sis, duman ve parçacık gürültüsü', en: 'Noise for rain, mist, smoke and particles' } },
  { name: 'Better Fog (teknik / technique)', author: 'Inigo Quilez', license: 'teknik / technique', url: 'https://iquilezles.org/articles/fog/', use: { tr: 'Parçacıkların sise karışması', en: 'Blending particles into the fog' } },
];

const COUNTS = {
  low: { rain: 1200, splash: 120, snow: 1200, mist: 8, amb: 130, smoke: 12, burst: 400 },
  medium: { rain: 3000, splash: 260, snow: 2600, mist: 14, amb: 260, smoke: 18, burst: 600 },
  high: { rain: 6000, splash: 420, snow: 5000, mist: 24, amb: 420, smoke: 26, burst: 900 },
};
const MAX = COUNTS.high;

// Çatılar: yağmur bu yüzeyin altına inmez. slope: mahyadan saçağa metre başına düşüş, ax: mahya ekseni
const ROOFS = [
  { b: HOUSE, ridge: FARM_Y + 4.3, slope: 0.47, ax: 'x', pad: 0.45 },
  { b: BARN, ridge: FARM_Y + 5.1, slope: 0.533, ax: 'z', pad: 0.45 },
  { b: COOP, ridge: FARM_Y + 2.3, slope: 0.4, ax: 'x', pad: 0.3 },
  { b: MARKET, ridge: FARM_Y + 2.7, slope: 0.2, ax: 'x', pad: 0.35 },
];
const f1 = (v) => { const s = String(+v.toFixed(4)); return /[.e]/.test(s) ? s : s + '.0'; };
const ROOF_GLSL = `float roofY(vec2 p){ float y = -99.0; vec2 d;
${ROOFS.map(({ b, ridge, slope, ax, pad }) => `  d = abs(p - vec2(${f1(b.x)}, ${f1(b.z)})); if (d.x < ${f1(b.w / 2 + pad)} && d.y < ${f1(b.d / 2 + pad)}) y = ${f1(ridge)} - d.${ax === 'x' ? 'y' : 'x'} * ${f1(slope)};`).join('\n')}
  return y; }`;

const HM = 128, HS = 160;                       // yükseklik dokusu: 160 m kare, 1.25 m örnek
const GROUND_GLSL = `uniform sampler2D uHMap;
float groundY(vec2 p){ float y = texture2D(uHMap, p / ${f1(HS)} + 0.5).r;
  if (abs(p.x - ${f1(PIER.x)}) < ${f1(PIER.w / 2)} && p.y > ${f1(PIER.z0)} && p.y < ${f1(PIER.z1)}) y = max(y, ${f1(PIER.y)});
  return y; }`;

const COMMON = `
uniform vec3 uKeyDir; uniform vec3 uKeyColor; uniform vec3 uAmbSky; uniform vec3 uAmbGround; uniform vec3 uHorizon;
uniform float uFlash; uniform float uTime; uniform float uNight; uniform vec2 uWind;
${FOG_PARS}
${NOISE_GLSL}
vec4 fogPair(vec3 p){ vec3 a = farmFog(vec3(0.0), p); return vec4(a, farmFog(vec3(1.0), p).r - a.r); }   // rgb eklenen, a kalan
vec3 pLight(vec3 n, vec3 rd, float tr){
  float k = dot(n, uKeyDir), back = pow(max(dot(rd, uKeyDir), 0.0), 5.0) * tr;
  return mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5) * 0.45 + uKeyColor * 0.318 * (mix(max(k, 0.0), abs(k) * 0.6 + 0.25, tr) + back * 1.6) + uFlash * vec3(0.5, 0.6, 0.85); }
`;
const ENV_NAMES = ['uKeyDir', 'uKeyColor', 'uAmbSky', 'uAmbGround', 'uHorizon', 'uTime', 'uNight', 'uWind', ...FOG_UNIFORMS];
const CAMBASIS = `vec3 cR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);`;
// Ton eşleme ön çarpımsız renkte yapılır, sonra alfa ile çarpılır (add=1 -> toplamsal ışıma)
const OUT = (a, add = '0.0') => `
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  { float oa = clamp(${a}, 0.0, 1.0); gl_FragColor = vec4(gl_FragColor.rgb * oa, oa * (1.0 - ${add})); }`;
const LEAF_GLSL = `
float leafShape(vec2 q, out float rib){ float w = 0.62 * (1.0 - q.y * q.y) * (1.0 - 0.28 * q.y); rib = smoothstep(0.09, 0.0, abs(q.x)) + 0.4 * smoothstep(0.10, 0.0, abs(fract((q.y + abs(q.x) * 0.9) * 3.0) - 0.5));
  return smoothstep(w, w - 0.12, abs(q.x)); }`;

export function createWeather(ctx) {
  const { renderer, camera } = ctx;
  const group = new THREE.Group(); group.name = 'weather';
  let Q = COUNTS[ctx.quality] ? ctx.quality : 'medium', N = COUNTS[Q];
  const rng = makeRng(4177);

  // ---- paylaşılan uniform'lar ve yardımcılar ----
  const hdata = new Uint16Array(HM * HM);
  for (let j = 0; j < HM; j++) for (let i = 0; i < HM; i++) hdata[j * HM + i] = THREE.DataUtils.toHalfFloat(heightAt(((i + 0.5) / HM - 0.5) * HS, ((j + 0.5) / HM - 0.5) * HS));
  const hmap = new THREE.DataTexture(hdata, HM, HM, THREE.RedFormat, THREE.HalfFloatType);
  hmap.minFilter = hmap.magFilter = THREE.LinearFilter; hmap.needsUpdate = true;
  const U = { uFlash: { value: 0 }, uHMap: { value: hmap }, uCtr: { value: new THREE.Vector3() }, uRes: { value: 720 }, uCamP: { value: new THREE.Vector3() } };

  const quadPos = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3), quadIdx = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
  const seeds = (n) => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rng(); return new THREE.InstancedBufferAttribute(a, 4); };
  const inst = (attrs, pos = quadPos, idx = quadIdx) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setIndex(idx);
    for (const k in attrs) g.setAttribute(k, attrs[k]); return g;
  };
  const make = (name, geo, uniforms, vs, fs, order, extra = {}) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...pickEnv(...ENV_NAMES), ...U, ...uniforms }, vertexShader: vs, fragmentShader: fs,
      transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, ...extra,
    }));
    m.name = name; m.frustumCulled = false; m.renderOrder = order; m.visible = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; group.add(m); return m;
  };

  // ---- YAĞMUR ----
  const rainU = { uFall: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uVel: { value: new THREE.Vector3(0, -11, 0) }, uAmt: { value: 0 } };
  const rain = make('rain', inst({ aSeed: seeds(MAX.rain) }), rainU, `
attribute vec4 aSeed; uniform vec3 uCtr; uniform float uFall; uniform vec2 uDrift; uniform vec3 uVel; uniform float uRes; uniform float uAmt;
varying vec2 vQ; varying vec3 vCol; varying float vA;
${COMMON}${ROOF_GLSL}
void main(){
  float far = step(0.55, aSeed.w), k = 0.88 + 0.24 * fract(aSeed.w * 7.31);
  vec3 B = mix(vec3(17.0, 14.0, 17.0), vec3(44.0, 24.0, 44.0), far), mn = uCtr - 0.5 * B;
  vec3 p = aSeed.xyz * B + vec3(uDrift.x, -uFall, uDrift.y) * k;
  p = mn + mod(p - mn, B);
  vec3 dir = normalize(uVel); float len = length(uVel) * mix(0.030, 0.064, far) * k;
  vec3 rv = p - cameraPosition; float d = length(rv); vec3 rd = rv / d;
  float px = 2.0 * d / (projectionMatrix[1][1] * uRes);                       // bir pikselin dünya boyu
  float w0 = mix(0.0045, 0.009, far), w = max(w0, px * 0.65);
  vec3 side = normalize(cross(dir, rd));
  vec3 wp = p + side * position.x * w + dir * position.y * len * 0.5;
  vec3 e = abs(p - uCtr) / (0.5 * B);
  float gust = 0.45 + 0.85 * vnoise(p.xz * 0.11 - uWind * uTime * 0.55);
  vA = 0.60 * (w0 / w * 0.6 + 0.4) * smoothstep(1.0, 4.0, d) * (1.0 - smoothstep(0.75, 1.0, max(e.x, e.z))) * gust * mix(0.7, 1.0, uAmt);
  float back = pow(max(dot(rd, uKeyDir), 0.0), 7.0);
  vCol = uAmbSky * 0.62 + uHorizon * 0.22 + uKeyColor * (0.035 + 0.55 * back) + uFlash * vec3(0.9, 1.0, 1.2);
  vec4 f = fogPair(wp); vCol = vCol * f.a + f.rgb;
  vQ = position.xy;
  if (p.y - len * 0.5 < roofY(p.xz)) wp = cameraPosition - rd;                 // çatı altı: at
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, `
varying vec2 vQ; varying vec3 vCol; varying float vA;
void main(){
  float a = (1.0 - vQ.x * vQ.x) * smoothstep(-1.0, 0.7, vQ.y) * smoothstep(1.0, 0.8, vQ.y);   // alt uç parlak
  vec3 col = vCol;${OUT('a * vA')}
}`, 30);

  // ---- YERE DÜŞEN DAMLA: halka + taç (tek instanced çizim, iki dörtgen) ----
  const spPos = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1]), 3), spIdx = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]), 1);
  const splash = make('splash', inst({ aSeed: seeds(MAX.splash) }, spPos, spIdx), {}, `
attribute vec4 aSeed; varying vec2 vQ; varying vec3 vCol; varying vec4 vS;
uniform vec3 uCamP;
${COMMON}${ROOF_GLSL}${GROUND_GLSL}
void main(){
  float T = uTime * (2.1 + aSeed.w * 0.9) + aSeed.z * 9.0, c = floor(T), t = fract(T);
  vec2 h = hash22(vec2(aSeed.x * 91.7 + c * 0.37, aSeed.y * 57.3 + c * 0.73)) * 24.0;
  vec2 xz = h + floor((uCamP.xz - h) / 24.0 + 0.5) * 24.0;                      // dünyaya kilitli sarma (oyuncu ±12 m)
  float g = groundY(xz), r = roofY(xz), y = max(max(g, r), 0.05) + 0.02;
  vec3 p = vec3(xz.x, y, xz.y);
  float s = (0.040 + 0.050 * aSeed.w) * (g < 0.0 ? 2.2 : 1.0);
  ${CAMBASIS}
  vec3 wp = position.z < 0.5 ? p + vec3(position.x, 0.0, position.y) * s * 1.3 : p + cR * position.x * s + vec3(0, 1, 0) * (position.y + 1.0) * s * 1.15;
  float d = distance(p, cameraPosition);
  vS = vec4(t, position.z, aSeed.w * 31.0 + c, (1.0 - smoothstep(9.0, 12.0, distance(xz, uCamP.xz))) * smoothstep(0.5, 1.5, d) * (r > g ? 0.6 : 1.0));
  vec3 rd = normalize(p - cameraPosition);
  vCol = uAmbSky * 0.60 + uHorizon * 0.20 + uKeyColor * (0.05 + 0.35 * pow(max(dot(rd, uKeyDir), 0.0), 4.0)) + uFlash * 0.8;
  vec4 f = fogPair(p); vCol = vCol * f.a + f.rgb; vQ = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, `
varying vec2 vQ; varying vec3 vCol; varying vec4 vS;
${NOISE_GLSL}
void main(){
  float a = 0.0, t = vS.x;
  if (vS.y < 0.5) { float d = length(vQ), r = 0.2 + 0.72 * sqrt(t); a = smoothstep(0.17, 0.0, abs(d - r)) * (1.0 - t) * (1.0 - t) * 0.5; }
  else { float u = t * 1.9; if (u < 1.0) {
    vec2 q = vec2(vQ.x, (vQ.y + 1.0) * 0.5);
    for (int i = 0; i < 5; i++) { vec2 h = hash22(vec2(float(i) * 3.7, vS.z)); vec2 v = vec2((float(i) - 2.0) * 0.36 + (h.x - 0.5) * 0.3, 2.3 + h.y * 1.5);
      vec2 c = vec2(v.x * u, v.y * u - 3.4 * u * u); a = max(a, smoothstep(0.17, 0.05, length((q - c) * vec2(1.0, 0.85)))); }
    a = max(a, smoothstep(0.34, 0.0, abs(q.x)) * smoothstep(0.55 * (1.0 - u), 0.0, q.y) * (1.0 - u) * 0.8); a *= 0.85; } }
  vec3 col = vCol;${OUT('a * vS.w')}
}`, 14);

  // ---- KAR ----
  const snowU = { uFall: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uVel: { value: new THREE.Vector3(0, -1, 0) }, uAmt: { value: 0 } };
  const snow = make('snowfall', inst({ aSeed: seeds(MAX.snow) }), snowU, `
attribute vec4 aSeed; uniform vec3 uCtr; uniform float uFall; uniform vec2 uDrift; uniform vec3 uVel; uniform float uRes;
varying vec2 vQ; varying vec3 vCol; varying float vA;
${COMMON}${ROOF_GLSL}
void main(){
  float far = step(0.5, aSeed.w), r = fract(aSeed.w * 13.7), k = 0.75 + 0.5 * r;
  vec3 B = mix(vec3(11.0, 8.0, 11.0), vec3(29.0, 13.0, 29.0), far), mn = uCtr - 0.5 * B;
  float ph = aSeed.x * 40.0, calm = 1.0 / (1.0 + dot(uWind, uWind));
  vec3 p = aSeed.xyz * B + vec3(uDrift.x, -uFall, uDrift.y) * k;
  p += vec3(sin(uTime * 0.9 + ph), 0.25 * sin(uTime * 1.7 + ph), cos(uTime * 0.7 + ph * 1.3)) * (0.22 + 0.25 * r) * calm;
  p.xz += uWind * 0.5 * (vnoise(p.xz * 0.25 + uTime * 0.6) - 0.5);
  p = mn + mod(p - mn, B);
  vec3 rv = p - cameraPosition; float d = length(rv); vec3 rd = rv / d;
  float px = 2.0 * d / (projectionMatrix[1][1] * uRes), s0 = mix(0.012, 0.027, r * r) * mix(1.0, 1.5, far), s = max(s0, px * 0.8);
  vec3 dir = normalize(uVel), side = normalize(cross(dir, rd)), up = normalize(cross(rd, side));
  float st = 1.0 + 0.30 * dot(uVel, uVel) / (1.0 + 0.06 * dot(uVel, uVel)) * (1.0 - abs(dot(dir, rd)));   // tipide uzar
  vec3 wp = p + side * position.x * s + up * position.y * s * st;
  vec3 e = abs(p - uCtr) / (0.5 * B);
  vA = min(1.0, (s0 / s) * 0.7 + 0.35) * smoothstep(0.35, 1.4, d) * (1.0 - smoothstep(0.75, 1.0, max(e.x, e.z))) * (st > 1.6 ? 0.75 : 0.95);
  vCol = vec3(0.94, 0.97, 1.0) * (uAmbSky * 0.55 + uHorizon * 0.16 + uKeyColor * 0.318 * (0.55 + 1.1 * pow(max(dot(rd, uKeyDir), 0.0), 5.0)) + uFlash * 0.7);
  vec4 f = fogPair(p); vCol = vCol * f.a + f.rgb; vQ = position.xy;
  if (p.y < roofY(p.xz)) wp = cameraPosition - rd;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, `
varying vec2 vQ; varying vec3 vCol; varying float vA;
void main(){ float d = dot(vQ, vQ); if (d > 1.0) discard; float a = (1.0 - d); a *= 1.0 + 0.6 * (1.0 - d); vec3 col = vCol;${OUT('a * vA')} }`, 31);

  // ---- SİS BANKLARI + deniz buharı (konumlar CPU'da, en çok 24 kart) ----
  const mistA = new THREE.InstancedBufferAttribute(new Float32Array(MAX.mist * 4), 4), mistB = new THREE.InstancedBufferAttribute(new Float32Array(MAX.mist * 4), 4);
  mistA.setUsage(THREE.DynamicDrawUsage); mistB.setUsage(THREE.DynamicDrawUsage);
  const mist = make('mist', inst({ iA: mistA, iB: mistB }), {}, `
attribute vec4 iA; attribute vec4 iB; varying vec2 vQ; varying vec3 vW; varying vec4 vI; varying vec2 vM;
void main(){ ${CAMBASIS}
  vec3 c = iA.xyz, to = normalize(vec3(cameraPosition.x - c.x, 0.0001, cameraPosition.z - c.z));
  vec3 r = normalize(cross(vec3(0, 1, 0), to)), u = normalize(mix(vec3(0, 1, 0), cU, 0.45));
  vec3 wp = c + r * position.x * iA.w + u * (position.y + 0.55) * iB.x;
  vQ = position.xy; vW = wp; vI = iB; vM = vec2(position.x * iA.w, (position.y + 0.55) * iB.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, `
varying vec2 vQ; varying vec3 vW; varying vec4 vI; varying vec2 vM;
${COMMON}uniform sampler2D uHMap;
void main(){
  vec3 rv = vW - cameraPosition; float dist = length(rv); vec3 rd = rv / dist;
  float sea = vI.w, a = vI.y * smoothstep(4.0, 12.0, dist);
  a *= smoothstep(1.0, 0.35, abs(vQ.x)) * smoothstep(1.0, -0.2, vQ.y);
  if (a < 0.004) discard;
  float h = vW.y - max(texture2D(uHMap, vW.xz / ${f1(HS)} + 0.5).r, 0.0);
  a *= smoothstep(0.0, mix(1.3, 2.6, sea), h);                                  // zemine yumuşak otur
  vec2 q = vM * mix(vec2(0.13, 0.27), vec2(0.20, 0.24), sea) + vec2(vI.z * 37.0 + uTime * 0.035, -uTime * mix(0.02, 0.11, sea));
  q += (vec2(vnoise(q * 1.7 + 4.0), vnoise(q * 1.7 + 19.0)) - 0.5) * 0.9;
  float n = fbm3(q); a *= mix(smoothstep(0.27, 0.62, n + 0.16 * (1.0 - vQ.y) - 0.10), smoothstep(0.22, 0.85, n - 0.10 * vQ.y), sea);
  float s = pow(max(dot(rd, uSunDir), 0.0), 6.0);
  vec3 col = mix(uFogColor, uFogSun, s * 0.8) * (1.10 - 0.06 * sea + 0.35 * (n - 0.4)) + uKeyColor * mix(0.05, 0.03, sea) + uFlash * 0.25;
  col = farmFog(col, vW);${OUT('a')}
}`, 12);
  const MR = 38, SR = 58, cards = [];
  for (let i = 0; i < MAX.mist; i++) cards.push({ x: (rng() - 0.5) * 2 * SR, z: (rng() - 0.5) * 2 * MR, w: 8 + rng() * 8, h: 2.3 + rng() * 2.1, s: rng(), v: 0.5 + rng() * 0.6, off: 5 + rng() * 34, sea: i % 3 === 2 ? 1 : 0, y: 0 });

  // ---- MEVSİM ORTAMI ---- tür: 0 polen+yaprak, 1 yaz tozu, 2 ateşböceği, 3 sonbahar yaprağı, 4 buz tozu
  const ambU = { uKind: { value: 0 }, uFall: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uAmt: { value: 0 } };
  const amb = make('ambient', inst({ aSeed: seeds(MAX.amb) }), ambU, `
attribute vec4 aSeed; uniform vec3 uCtr; uniform float uFall; uniform vec2 uDrift; uniform float uRes; uniform float uKind; uniform float uAmt;
varying vec2 vQ; varying vec3 vCol; varying vec3 vFog; varying vec3 vP;   // vP: şekil, alfa, tohum
${COMMON}${ROOF_GLSL}${GROUND_GLSL}
vec3 leafCol(float r){ return r < 0.3 ? vec3(0.72, 0.25, 0.055) : r < 0.55 ? vec3(0.70, 0.40, 0.07) : r < 0.8 ? vec3(0.42, 0.17, 0.06) : vec3(0.48, 0.42, 0.10); }
void main(){
  float r = fract(aSeed.w * 17.13), r2 = fract(aSeed.w * 71.7), ph = aSeed.x * 60.0;
  float shape, size, fall, dr, wob, a = 1.0, H = 6.0; vec3 alb = vec3(1.0);
  if (uKind < 0.5) { if (r < 0.34) { shape = 1.0; size = 0.022 + 0.014 * r2; fall = 0.42; dr = 1.1; wob = 0.35; alb = mix(vec3(0.95, 0.62, 0.70), vec3(0.98, 0.93, 0.90), r2); }
    else { shape = 0.0; size = 0.007 + 0.007 * r2; fall = 0.05; dr = 0.7; wob = 0.6; alb = vec3(1.0, 0.94, 0.70); a = 0.8; H = 4.5; } }
  else if (uKind < 1.5) { if (r < 0.22) { shape = 2.0; size = 0.45 + 0.6 * r2; fall = 0.0; dr = 1.6; wob = 0.3; alb = vec3(0.60, 0.43, 0.27); a = 0.20; H = 1.6; }
    else { shape = 0.0; size = 0.005 + 0.006 * r2; fall = 0.03; dr = 0.8; wob = 0.5; alb = vec3(1.0, 0.88, 0.66); a = 0.7; H = 3.5; } }
  else if (uKind < 2.5) { shape = 3.0; size = 0.17 + 0.06 * r2; fall = 0.0; dr = 0.06; wob = 1.7; H = 2.4; }
  else if (uKind < 3.5) { shape = 1.0; size = 0.052 + 0.040 * r2; fall = 0.75 + 0.35 * r2; dr = 2.0; wob = 0.55; alb = leafCol(r); H = 7.5; }
  else { shape = 4.0; size = 0.006 + 0.005 * r2; fall = 0.16; dr = 1.1; wob = 0.3; alb = vec3(0.9, 0.96, 1.0); H = 4.5; }
  vec2 B = uKind > 1.5 && uKind < 2.5 ? vec2(28.0) : vec2(24.0), mn = uCtr.xz - 0.5 * B;
  vec2 xz = aSeed.xz * B + uDrift * dr * (0.7 + 0.6 * r2);
  xz += wob * vec2(sin(uTime * 0.53 + ph) + 0.5 * sin(uTime * 1.31 + ph * 2.0), cos(uTime * 0.47 + ph * 1.7) + 0.5 * cos(uTime * 1.13 + ph));
  xz = mn + mod(xz - mn, B);
  float low = shape == 1.0 ? 1.6 : 0.0, y = mod(aSeed.y * H - uFall * fall, H) - low;      // yaprak yere değince bir süre yatar
  y += shape == 3.0 ? 0.35 + 0.25 * sin(uTime * 0.7 + ph) : 0.12 * sin(uTime * 1.9 + ph) * step(0.0, y);
  float g = max(groundY(xz), 0.0), land = 1.0 - smoothstep(0.0, 0.25, y);
  vec3 p = vec3(xz.x, g + max(y, 0.025) + (shape == 2.0 ? 0.15 : 0.0), xz.y);
  vec3 rv = p - cameraPosition; float d = length(rv); vec3 rd = rv / d;
  float px = 2.0 * d / (projectionMatrix[1][1] * uRes); ${CAMBASIS}
  vec3 wp, light; vec2 e = abs(xz - uCtr.xz) / (0.5 * B);
  a *= uAmt * (1.0 - smoothstep(0.75, 1.0, max(e.x, e.y))) * smoothstep(0.0, 0.8, H - low - y) * smoothstep(0.3, 1.0, d);
  if (shape == 1.0) {
    a *= smoothstep(-low, -low * 0.6, y);
    float a1 = uTime * (0.8 + r2 * 1.4) + ph, a2 = uTime * (1.5 + r * 2.2) + ph * 0.7 + sin(uTime * 1.3 + ph);
    a1 = mix(a1, ph, land); a2 = mix(a2, 1.45, land);
    vec3 uu = vec3(cos(a1), 0.0, -sin(a1)), vv = vec3(sin(a1) * sin(a2), cos(a2), cos(a1) * sin(a2)), n = normalize(cross(uu, vv));
    n *= sign(-dot(n, rd) + 1e-4); size = max(size, px * 1.1);
    wp = p + (uu * position.x + vv * position.y) * size; light = pLight(n, rd, 0.65);
  } else {
    float s = shape == 3.0 ? max(size, px * 6.0) : shape == 2.0 ? size : max(size, px * 0.85); a *= shape == 2.0 || shape == 3.0 ? 1.0 : min(1.0, size / s + 0.3);
    wp = p + (cR * position.x + cU * position.y) * s; light = pLight(-rd, rd, 0.9);
    if (shape == 0.0) { light += uKeyColor * 0.5 * pow(max(dot(rd, uKeyDir), 0.0), 6.0); }
    if (shape == 2.0) { a *= smoothstep(${f1(FIELD_RECT.minX - 1)}, ${f1(FIELD_RECT.minX + 2)}, xz.x) * smoothstep(${f1(FIELD_RECT.maxX + 1)}, ${f1(FIELD_RECT.maxX - 2)}, xz.x) * smoothstep(${f1(FIELD_RECT.minZ - 1)}, ${f1(FIELD_RECT.minZ + 2)}, xz.y) * smoothstep(${f1(FIELD_RECT.maxZ + 1)}, ${f1(FIELD_RECT.maxZ - 2)}, xz.y);
      a *= smoothstep(1.0, 4.0, d) * (0.4 + 0.6 * vnoise(xz * 0.3 + uTime * 0.4)); }
    if (shape == 4.0) { float tw = pow(0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * r2) + ph * 3.0), 8.0); a *= 0.12 + tw; light = light * 0.8 + uKeyColor * 0.55 * tw; }
    if (shape == 3.0) { float per = 2.6 + 3.5 * r2, tt = fract(uTime / per + r); float bl = smoothstep(0.0, 0.08, tt) * (1.0 - smoothstep(0.12, 0.42, tt)); a *= (bl + 0.03) * smoothstep(1.5, 4.5, d) * smoothstep(0.3, 0.7, uNight); }
  }
  if (p.y < roofY(p.xz)) a = 0.0;
  vec4 f = fogPair(p); vCol = alb * light * f.a; vFog = f.rgb; vP = vec3(shape, a, ph); if (shape == 3.0) vCol = vec3(0.85, 1.0, 0.18) * f.a;
  vQ = position.xy; if (a < 0.003) wp = cameraPosition - rd;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, `
varying vec2 vQ; varying vec3 vCol; varying vec3 vFog; varying vec3 vP;
${NOISE_GLSL}${LEAF_GLSL}
void main(){
  float s = vP.x, d = length(vQ), a = 0.0, add = 0.0; vec3 col = vCol + vFog;
  if (s > 0.5 && s < 1.5) { float rib; a = leafShape(vQ, rib); col = vCol * (0.88 + 0.3 * vQ.y * vQ.x + 0.22 * rib) + vFog; }
  else if (s > 1.5 && s < 2.5) { a = smoothstep(1.0, 0.0, d); a *= a * (0.4 + fbm3(vQ * 1.6 + vP.z)); }
  else if (s > 2.5 && s < 3.5) { float core = smoothstep(0.20, 0.04, d), gl = exp(-d * d * 7.0) * smoothstep(1.0, 0.6, d); col = vCol * (core * 5.0 + gl * 0.55); a = 1.0; add = 1.0; col *= vP.y; }
  else { a = smoothstep(1.0, 0.1, d); }
  if (add > 0.5) { if (d > 1.0) discard; } else { a *= vP.y; if (a < 0.004) discard; }${OUT('a', 'add')}
}`, 16);

  // ---- BACA DUMANI ----
  const smokeU = { uOn: { value: 0 }, uSW: { value: new THREE.Vector2() }, uSrc: { value: new THREE.Vector3(HOUSE.chimney.x, HOUSE.chimney.y, HOUSE.chimney.z) }, uN: { value: N.smoke } };
  const smIdx = new Float32Array(MAX.smoke * 2); for (let i = 0; i < MAX.smoke; i++) { smIdx[i * 2] = i; smIdx[i * 2 + 1] = rng(); }
  const smoke = make('smoke', inst({ aI: new THREE.InstancedBufferAttribute(smIdx, 2) }), smokeU, `
attribute vec2 aI; uniform float uOn; uniform vec2 uSW; uniform vec3 uSrc; uniform float uN;
varying vec2 vQ; varying vec2 vV; varying vec4 vP; varying vec4 vF; varying float vBack;
${COMMON}
void main(){
  float T = uTime / 8.0 + aI.x / uN, u = fract(T), c = floor(T) + aI.y * 17.0; vec2 h = hash22(vec2(c, aI.x * 3.1)) - 0.5;
  float ws = length(uSW), rise = 6.8 * (1.0 - exp(-1.9 * u)) / (1.0 + ws * 0.7);
  vec3 p = uSrc + vec3(0.0, rise, 0.0); p.xz += uSW * (1.4 * u + 7.0 * u * u) + h * (0.10 + 1.9 * u);
  p.xz += vec2(sin(rise * 1.1 - uTime * 0.6), cos(rise * 0.9 - uTime * 0.5)) * 0.30 * u;
  float s = mix(0.20, 1.75, pow(u, 0.75)) * (0.85 + 0.4 * aI.y), ro = h.x * 6.0 + u * (h.y * 3.0), cs = cos(ro), sn = sin(ro);
  ${CAMBASIS}
  vec2 o = mat2(cs, sn, -sn, cs) * position.xy; vec3 wp = p + (cR * o.x + cU * o.y) * s;
  vQ = position.xy; vV = o; vP = vec4(u, c, smoothstep(0.0, 0.05, u) * pow(1.0 - u, 1.6) * 0.62 * uOn, 0.0); vF = fogPair(p);
  vBack = pow(max(dot(normalize(p - cameraPosition), uKeyDir), 0.0), 5.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, `
varying vec2 vQ; varying vec2 vV; varying vec4 vP; varying vec4 vF; varying float vBack;
${COMMON}
void main(){
  float d = length(vQ); if (d > 1.0) discard;
  float n = fbm3(vQ * 1.5 + vec2(vP.y * 3.7, vP.x * 2.5)), a = smoothstep(1.0, 0.15, d + (n - 0.5) * 1.1) * vP.z;
  vec3 nv = normalize(vec3(vV + (n - 0.5) * 0.8, 0.55)), kv = (viewMatrix * vec4(uKeyDir, 0.0)).xyz, uv = viewMatrix[1].xyz;
  vec3 L = mix(uAmbGround, uAmbSky, dot(nv, uv) * 0.5 + 0.5) * 0.62 + uKeyColor * 0.318 * (0.38 + 0.6 * max(dot(nv, kv), 0.0) + 1.3 * vBack) + uFlash * 0.4;
  vec3 col = mix(vec3(0.66, 0.70, 0.76), vec3(0.93, 0.93, 0.94), n) * L * vF.a + vF.rgb;${OUT('a')}
}`, 18);

  // ---- BURST HAVUZU ---- uçuş köşe shader'ında analitik; iniş anı (tLand) doğarken CPU'da çözülür
  const STR = 20, pool = new Float32Array(MAX.burst * STR), pbuf = new THREE.InstancedInterleavedBuffer(pool, STR); pbuf.setUsage(THREE.DynamicDrawUsage);
  const IA = (o) => new THREE.InterleavedBufferAttribute(pbuf, 4, o);
  const burstU = { uClock: { value: 0 } };
  const burstM = make('burst', inst({ i0: IA(0), i1: IA(4), i2: IA(8), i3: IA(12), i4: IA(16) }), burstU, `
attribute vec4 i0; attribute vec4 i1; attribute vec4 i2; attribute vec4 i3; attribute vec4 i4;   // konum,t0 | hız,ömür | renk,boy | şekil,tLand,sürtünme,yerçekimi | rast,alfa,büyüme,rüzgâr
uniform float uClock; uniform float uRes; varying vec2 vQ; varying vec2 vV; varying vec4 vP; varying vec3 vCol; varying vec4 vF;
${COMMON}
void main(){
  float t = uClock - i0.w, L = i1.w, sh = i3.x; vQ = position.xy; vV = position.xy; vP = vec4(0.0); vCol = vec3(0.0); vF = vec4(0.0);
  if (t < 0.0 || t >= L || L <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float tt = min(t, i3.y), k = i3.z, g = i3.w, e = (1.0 - exp(-k * tt)) / k, r = i4.x, u = t / L, land = smoothstep(i3.y - 0.12, i3.y, t);
  vec3 p = i0.xyz + i1.xyz * e; p.y += g / k * (e - tt);
  vec3 vel = i1.xyz * exp(-k * tt); vel.y -= g * e;
  p.xz += uWind * i4.w * tt * tt / (0.6 + tt);
  if (sh > 3.5 && sh < 5.5) p.xz += vec2(sin(tt * 3.1 + r * 40.0) - sin(r * 40.0), cos(tt * 2.6 + r * 70.0) - cos(r * 70.0)) * 0.13;
  vec3 rv = p - cameraPosition; float d = length(rv); vec3 rd = rv / d; ${CAMBASIS}
  float px = 2.0 * d / (projectionMatrix[1][1] * uRes), size = i2.w * (1.0 + i4.z * (1.0 - exp(-2.5 * u))), a = i4.y * smoothstep(1.0, 0.72, u);
  vec3 wp, lit = vec3(1.0); vF = fogPair(p);
  if (sh < 1.5) {                                                                       // 0 kesek, 1 yumuşak bulut
    float ro = r * 40.0 + tt * (r - 0.5) * (sh < 0.5 ? 14.0 : 1.4), cs = cos(ro), sn = sin(ro);
    vV = mat2(cs, sn, -sn, cs) * position.xy; if (sh < 0.5) size = max(size, px * 0.8) * smoothstep(1.0, 0.85, u); else a = i4.y * smoothstep(0.0, 0.08, u) * (1.0 - u) * (1.0 - u * 0.4) * smoothstep(0.3, 1.2, d);
    wp = p + (cR * vV.x + cU * vV.y) * size;
  } else if (sh < 3.5) {                                                                // 2 damla, 3 kıvılcım: hız boyunca uzar
    float sp = length(vel); vec3 dv = sp > 0.05 ? vel / sp : cU, sd = normalize(cross(dv, rd) + 1e-5); float s = max(size, px * 0.6);
    wp = p + sd * position.x * s + normalize(cross(rd, sd)) * position.y * s * (1.0 + min(sp * (sh > 2.5 ? 0.9 : 0.42), 4.0) * length(cross(dv, rd)));
    lit = uAmbSky * 0.62 + uHorizon * 0.18 + uKeyColor * (0.10 + 0.5 * pow(max(dot(rd, uKeyDir), 0.0), 4.0)) + uFlash * 0.7;
  } else if (sh < 7.5) {                                                                // 4 yaprak, 5 tüy, 6 yonga, 7 saman: 3B takla
    float w = sh > 5.5 ? 9.0 : 2.4, a1 = r * 50.0 + tt * (r - 0.4) * w, a2 = r * 90.0 + tt * (fract(r * 7.7) + 0.4) * w;
    a2 = mix(a2, 1.5, land); if (sh > 4.5 && sh < 5.5) a2 = mix(0.75 + 0.55 * sin(tt * 3.1 + r * 40.0), 1.5, land);
    vec3 uu = vec3(cos(a1), 0.0, -sin(a1)), vv = vec3(sin(a1) * sin(a2), cos(a2), cos(a1) * sin(a2)), n = normalize(cross(uu, vv)); n *= sign(-dot(n, rd) + 1e-4);
    vec2 asp = sh > 6.5 ? vec2(0.07, 1.0) : sh > 5.5 ? vec2(0.55, 1.0) : sh > 4.5 ? vec2(0.42, 1.0) : vec2(1.0);
    asp.x = max(asp.x, px * 0.6 / size);
    wp = p + (uu * position.x * asp.x + vv * position.y * asp.y) * size; lit = pLight(n, rd, sh > 5.5 && sh < 6.5 ? 0.1 : 0.55);
  } else {                                                                              // 8 su halkası
    wp = p + vec3(position.x, 0.0, position.y) * size * (0.25 + 1.1 * sqrt(u)); a = i4.y * (1.0 - u) * (1.0 - u);
    lit = uAmbSky * 0.7 + uHorizon * 0.25 + uKeyColor * 0.10;
  }
  vCol = i2.rgb * lit; vP = vec4(sh, a, r, u);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, `
varying vec2 vQ; varying vec2 vV; varying vec4 vP; varying vec3 vCol; varying vec4 vF;
${COMMON}${LEAF_GLSL}
void main(){
  float sh = vP.x, a = 0.0, add = 0.0, d = length(vQ), r = vP.z; vec3 col = vCol;
  if (sh < 1.5) {
    if (d > 1.0) discard; float cl = 1.0 - step(0.5, sh);
    float n = cl > 0.5 ? vnoise(vQ * 1.9 + r * 91.0) : fbm3(vQ * 1.5 + vec2(r * 57.0, vP.w * 1.2));
    a = cl > 0.5 ? smoothstep(0.86, 0.70, d + (n - 0.5) * 0.65) : smoothstep(1.0, 0.1, d + (n - 0.5) * 0.9);
    vec3 nv = normalize(vec3(vV * (cl > 0.5 ? 1.0 : 0.8) + (n - 0.5) * 0.7, cl > 0.5 ? sqrt(max(1.0 - d * d, 0.05)) : 0.7)), kv = (viewMatrix * vec4(uKeyDir, 0.0)).xyz;
    vec3 L = mix(uAmbGround, uAmbSky, dot(nv, viewMatrix[1].xyz) * 0.5 + 0.5) * 0.45 + uKeyColor * 0.318 * (max(dot(nv, kv), 0.0) * (cl > 0.5 ? 1.0 : 0.6) + (cl > 0.5 ? 0.0 : 0.3)) + uFlash * 0.4;
    col *= L * (cl > 0.5 ? 0.75 + 0.5 * n : 1.0);
  } else if (sh < 2.5) { a = smoothstep(1.0, 0.35, d) * 0.85; col *= 0.75 + 0.9 * smoothstep(0.5, 0.0, length(vQ - vec2(-0.2, 0.3))); }
  else if (sh < 3.5) { a = smoothstep(1.0, 0.0, d); col *= a * a * (1.0 - vP.w) * 1.4 * vF.a; add = 1.0; a = 1.0; }
  else if (sh < 4.5) { float rib; a = leafShape(vQ, rib); col *= 0.9 + 0.25 * rib; }
  else if (sh < 5.5) { float w = (0.72 + 0.2 * vQ.y) * sqrt(max(1.0 - vQ.y * vQ.y, 0.0)), b = abs(vQ.x + 0.25 * vQ.y * vQ.y - 0.1);   // tüy: sap + tel çizgileri
    a = smoothstep(w, w - 0.25, b) * (0.72 + 0.28 * sin((vQ.y * 2.0 - b) * 26.0)) + smoothstep(0.07, 0.0, b) * step(abs(vQ.y), 0.98); col *= 0.9 + 0.2 * smoothstep(0.12, 0.0, b); }
  else if (sh < 6.5) { vec2 q = abs(vQ); float c = max(q.x + 0.25 * q.y + 0.22 * vnoise(vQ * 3.0 + r * 40.0), q.y + 0.15 * vnoise(vQ.xx * 4.0 + r * 9.0)); a = smoothstep(1.0, 0.9, c); col *= 0.8 + 0.35 * vnoise(vec2(vQ.x * 9.0 + r * 20.0, vQ.y * 0.8)); }
  else if (sh < 7.5) { a = smoothstep(1.0, 0.92, abs(vQ.y)); col *= 0.85 + 0.3 * (vQ.x * 0.5 + 0.5); }
  else { a = smoothstep(0.16, 0.0, abs(d - 0.84)) + 0.45 * smoothstep(0.12, 0.0, abs(d - 0.52)); }
  a *= vP.y; if (add < 0.5) { if (a < 0.004) discard; col = col * vF.a + vF.rgb; }${OUT('a', 'add')}
}`, 20);

  const [CLOD, PUFF, DROP, SPARK, LEAF, FEATHER, CHIP, STRAW, RING] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const col = (...hex) => hex.map((h) => new THREE.Color(h));
  // n: payı, sz: boy m, v: yatay hız, up: dikey hız, g: yerçekimi, k: sürtünme, L: ömür sn, a: alfa, gr: büyüme, w: rüzgâr payı
  const P = (sh, n, sz, v, up, g, k, L, cols, a = 1, gr = 0, w = 0, r0 = 0.06) => ({ sh, n, sz, v, up, g, k, L, cols, a, gr, w, r0 });
  const WATER = col(0xd9eef2, 0xc2e2ea, 0xf2fbff), SOIL = col(0x8a6242, 0x5e412c, 0x6f4d33, 0x9b7350), KINDS = {
    soil: { count: 22, parts: [P(CLOD, 0.76, [0.014, 0.05], [0.3, 1.7], [1.2, 3.1], 9.8, 0.5, [0.9, 1.7], SOIL), P(PUFF, 0.24, [0.10, 0.2], [0.1, 0.6], [0.2, 0.8], 0.25, 2.2, [0.7, 1.4], col(0xa98a68), 0.34, 1.6, 0.35)] },
    dust: { count: 10, parts: [P(PUFF, 1, [0.10, 0.22], [0.15, 0.7], [0.12, 0.6], 0.1, 2.0, [0.8, 1.7], col(0xb59b78, 0xa98d69), 0.32, 1.9, 0.5)] },
    water: { count: 16, parts: [P(DROP, 1, [0.006, 0.013], [0.1, 0.7], [0.2, 1.3], 9.8, 0.3, [0.5, 1.0], WATER, 0.85)] },
    splash: { count: 30, parts: [P(DROP, 0.80, [0.008, 0.022], [0.2, 1.3], [1.6, 3.9], 9.8, 0.35, [0.8, 1.4], WATER, 0.9), P(RING, 0.08, [0.35, 0.6], [0, 0.05], [0, 0], 0, 1, [0.8, 1.5], WATER, 0.6, 0, 0, 0.03), P(PUFF, 0.12, [0.10, 0.2], [0.1, 0.4], [0.5, 1.2], 2.0, 2.0, [0.4, 0.7], col(0xe8f4f6), 0.3, 1.2)] },
    woodchip: { count: 20, parts: [P(CHIP, 0.72, [0.024, 0.058], [0.6, 2.2], [1.0, 2.9], 9.8, 0.7, [1.2, 2.2], col(0xe0b981, 0xc99a5f, 0xefd3a2, 0x7a5a40)), P(PUFF, 0.28, [0.05, 0.1], [0.2, 0.7], [0.2, 0.7], 0.6, 3.0, [0.4, 0.8], col(0xe2c79c), 0.3, 1.4, 0.3)] },
    leaf: { count: 12, parts: [P(LEAF, 1, [0.028, 0.055], [0.2, 1.1], [0.2, 1.4], 1.9, 2.2, [2.2, 3.8], col(0x5d8a3a, 0x7da04a, 0x8a9a4e, 0x47702f), 1, 0, 0.5, 0.35)] },
    feather: { count: 10, parts: [P(FEATHER, 1, [0.06, 0.105], [0.2, 0.9], [0.5, 1.4], 1.3, 2.6, [2.4, 4.0], col(0xfaf3e4, 0xe9d9bd, 0xc98f58, 0xffffff), 1, 0, 0.4, 0.15)] },
    snow: { count: 16, parts: [P(CLOD, 0.55, [0.012, 0.035], [0.3, 1.3], [0.8, 2.2], 7.5, 0.9, [0.7, 1.3], col(0xf2f7ff, 0xdfeaf8)), P(PUFF, 0.45, [0.08, 0.18], [0.15, 0.7], [0.3, 0.9], 0.7, 2.2, [0.6, 1.2], col(0xf4f8ff), 0.42, 1.5, 0.5)] },
    straw: { count: 14, parts: [P(STRAW, 1, [0.05, 0.12], [0.3, 1.3], [0.9, 2.2], 6.0, 1.4, [1.2, 2.2], col(0xe3c574, 0xcfae58, 0xf0dc9a), 1, 0, 0.15)] },
    smoke: { count: 8, parts: [P(PUFF, 1, [0.09, 0.18], [0.05, 0.3], [0.5, 1.1], -0.25, 1.1, [1.2, 2.4], col(0x9a9ca0, 0xb4b4b4), 0.36, 2.4, 0.7)] },
    spark: { count: 14, parts: [P(SPARK, 1, [0.006, 0.012], [0.6, 2.4], [0.8, 2.8], 8.0, 0.8, [0.35, 0.8], [new THREE.Color(5, 2.2, 0.5), new THREE.Color(6, 3.4, 1.1)], 1)] },
    mud: { count: 18, parts: [P(CLOD, 0.65, [0.012, 0.04], [0.3, 1.4], [0.9, 2.5], 9.8, 0.5, [0.9, 1.5], col(0x4a3222, 0x3c281b, 0x5c4230)), P(DROP, 0.35, [0.007, 0.014], [0.3, 1.3], [1.0, 2.6], 9.8, 0.4, [0.6, 1.0], col(0x8a6f58, 0x9d8570), 0.9)] },
    breath: { count: 4, parts: [P(PUFF, 1, [0.045, 0.07], [0.02, 0.05], [0.06, 0.16], -0.05, 1.7, [1.0, 1.7], col(0xf2f6fb), 0.26, 2.6, 0.45, 0.015)] },
  };
  const WET = (s) => s === DROP || s === RING;
  const R = Math.random, rr = (p) => p[0] + (p[1] - p[0]) * R(), tint = new THREE.Color();
  let head = 0, burstEnd = 0, clock = 0;
  const yAt = (y0, vy, g, k, t) => { const e = (1 - Math.exp(-k * t)) / k; return y0 + vy * e + (g / k) * (e - t); };
  const surf = (x, z) => Math.max(walkHeight(x, z), 0);
  function burst(kind, x, y, z, opts) {
    const K = KINDS[kind]; if (!K) return;
    const o = opts || {}, sc = o.scale || 1, cnt = Math.min((o.count || K.count) * (Q === 'low' ? 0.6 : 1), N.burst / 2), dx = o.dirX || 0, dz = o.dirZ || 0, hasDir = dx !== 0 || dz !== 0;
    if (o.color !== undefined && o.color !== null) tint.set(o.color);
    for (let pi = 0; pi < K.parts.length; pi++) {
      const p = K.parts[pi], n = Math.max(1, Math.round(cnt * p.n)), rs = Math.sqrt(sc);
      for (let i = 0; i < n; i++) {
        const an = R() * 6.2832, ca = Math.cos(an), sa = Math.sin(an), v = rr(p.v) * rs, q = head * STR, r0 = p.r0 * Math.sqrt(R()) * sc;
        let vx = ca * v, vz = sa * v; if (hasDir) { const b = kind === 'breath' ? 0.55 : (p.v[0] + p.v[1]) * 0.55 * rs; vx = vx * 0.55 + dx * b; vz = vz * 0.55 + dz * b; }
        const vy = rr(p.up) * rs, px = x + ca * r0, pz = z + sa * r0, py = p.sh === RING ? Math.max(y, surf(px, pz)) + 0.03 : y, g = p.g, k = p.k, size = rr(p.sz) * sc; let L = rr(p.L), tl = 99;
        if (g > 0.3) {                                                          // iniş anı: ikiye bölme, sonra iniş noktasının gerçek yüksekliğiyle bir kez daha
          let gy = surf(px, pz);
          for (let pass = 0; pass < 2; pass++) {
            let a = 0, b = L; const lift = p.sh === CLOD ? size * 0.4 : 0.02;
            if (yAt(py, vy, g, k, b) > gy + lift) { tl = 99; break; }
            if (py < gy) { gy = py - 0.02; }
            for (let s = 0; s < 14; s++) { const m = (a + b) / 2, below = yAt(py, vy, g, k, m) < gy + lift && vy * Math.exp(-k * m) - g * (1 - Math.exp(-k * m)) / k < 0; if (below) b = m; else a = m; }
            tl = b; if (!pass) { const e = (1 - Math.exp(-k * tl)) / k; gy = surf(px + vx * e, pz + vz * e); }
          }
          if (WET(p.sh) && tl < L) L = tl + 0.03;
        }
        const useTint = o.color !== undefined && o.color !== null && !(p.sh === PUFF && K.parts.length > 1 && kind !== 'soil'), c = useTint ? tint : p.cols[(R() * p.cols.length) | 0], j = useTint ? 0.8 + 0.4 * R() : 0.9 + 0.2 * R();
        pool[q] = px; pool[q + 1] = py; pool[q + 2] = pz; pool[q + 3] = clock + (p.sh === RING ? i * 0.16 : kind === 'breath' ? i * 0.07 : 0);
        pool[q + 4] = vx; pool[q + 5] = vy; pool[q + 6] = vz; pool[q + 7] = L;
        pool[q + 8] = c.r * j; pool[q + 9] = c.g * j; pool[q + 10] = c.b * j; pool[q + 11] = size;
        pool[q + 12] = p.sh; pool[q + 13] = tl; pool[q + 14] = k; pool[q + 15] = g;
        pool[q + 16] = R(); pool[q + 17] = p.a; pool[q + 18] = p.gr; pool[q + 19] = p.w;
        burstEnd = Math.max(burstEnd, pool[q + 3] + L); head = (head + 1) % N.burst;
      }
    }
    pbuf.needsUpdate = true; burstM.visible = true;
  }

  // ---- ŞİMŞEK ---- her parça bir instance; MaxEquation sayesinde ek yerlerinde boncuk oluşmaz
  const SEG = 190, bA = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 4), 4), bB = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 4), 4);
  const bolt = make('bolt', inst({ iA: bA, iB: bB }), {}, `
attribute vec4 iA; attribute vec4 iB; varying vec4 vC; varying float vB; uniform float uRes;
void main(){
  vec3 a = iA.xyz, b = iB.xyz, dv = b - a; float L = length(dv); dv /= max(L, 1e-3);
  vec3 m = (a + b) * 0.5, rd = normalize(m - cameraPosition); float px = 2.0 * distance(m, cameraPosition) / (projectionMatrix[1][1] * uRes);
  float w = max(iA.w, px * 1.1) * 9.0; vec3 s = normalize(cross(dv, rd));
  vC = vec4(position.x, position.y * (L * 0.5 + w) / w, L * 0.5 / w, 0.0); vB = iB.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(m + s * position.x * w + dv * position.y * (L * 0.5 + w), 1.0);
}`, `
varying vec4 vC; varying float vB; uniform float uFlash;
void main(){
  float d = length(vec2(vC.x, max(abs(vC.y) - vC.z, 0.0))), f = pow(uFlash, 0.6 + (1.0 - vB) * 1.6);
  if (d > 1.0) discard;
  vec3 col = (vec3(1.0, 1.05, 1.25) * smoothstep(0.15, 0.05, d) * 14.0 + vec3(0.35, 0.42, 1.0) * exp(-d * 5.5) * (1.0 - d) * 0.8) * f * vB;${OUT('1.0')}
}`, 5, { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const pt = new Float32Array(33 * 3); let segN = 0;
  function path(n, x0, y0, z0, x1, y1, z1, rough, w, br) {                       // orta nokta kaydırma; n = 2^k
    pt[0] = x0; pt[1] = y0; pt[2] = z0; pt[n * 3] = x1; pt[n * 3 + 1] = y1; pt[n * 3 + 2] = z1;
    let amp = Math.hypot(x1 - x0, y1 - y0, z1 - z0) * rough;
    for (let st = n; st > 1; st >>= 1, amp *= 0.55) for (let i = st >> 1; i < n; i += st) { const a = (i - (st >> 1)) * 3, b = (i + (st >> 1)) * 3;
      pt[i * 3] = (pt[a] + pt[b]) / 2 + (R() - 0.5) * amp; pt[i * 3 + 1] = (pt[a + 1] + pt[b + 1]) / 2 + (R() - 0.5) * amp * 0.35; pt[i * 3 + 2] = (pt[a + 2] + pt[b + 2]) / 2 + (R() - 0.5) * amp; }
    for (let i = 0; i < n && segN < SEG; i++, segN++) { const tp = 1 - 0.65 * (br < 1 ? i / n : 0);
      bA.setXYZW(segN, pt[i * 3], pt[i * 3 + 1], pt[i * 3 + 2], w * tp); bB.setXYZW(segN, pt[i * 3 + 3], pt[i * 3 + 4], pt[i * 3 + 5], br * (br < 1 ? 1 - 0.6 * i / n : 1)); }
  }
  const main = new Float32Array(33 * 3), pulseT = new Float32Array(4), pulseA = new Float32Array(4); let pulses = 0, flashT = 99, nextStrike = 6, thunderIn = -1, thunderD = 0;
  /** Şimşek çaktır. o: { bolt:false → yalnız bulut içi parlama, x, z } */
  function strike(o) {
    const pl = env.uPlayer.value, visible = o && o.bolt !== undefined ? o.bolt : R() < 0.72; let x, z;
    if (o && o.x !== undefined) { x = o.x; z = o.z; } else { const an = (0.08 + 0.95 * R()) * Math.PI, D = visible ? 190 + 230 * R() : 500 + 900 * R(); x = pl.x + Math.cos(an) * D; z = Math.max(pl.z + Math.sin(an) * D, x > -90 ? 110 : -40); }
    thunderD = Math.hypot(x - pl.x, z - pl.z); thunderIn = thunderD / 343; segN = 0;
    if (visible) {
      const top = 125 + 45 * R(), tx = x + (R() - 0.5) * 80, tz = z + (R() - 0.5) * 50, w = 0.42;
      path(32, tx, top, tz, x, -0.5, z, 0.30, w, 1); main.set(pt);
      const nb = 6 + ((R() * 4) | 0);
      for (let i = 0; i < nb; i++) { const s = 2 + ((R() * 22) | 0), a = s * 3, len = main[a + 1] * (0.3 + 0.45 * R()), sg = R() < 0.5 ? -1 : 1, n = len > 38 ? 16 : 8;
        path(n, main[a], main[a + 1], main[a + 2], main[a] + sg * len * (0.5 + 0.7 * R()), Math.max(4, main[a + 1] - len * (0.55 + 0.4 * R())), main[a + 2] + (R() - 0.5) * len, 0.32, w * 0.55, 0.62); }
      bA.needsUpdate = bB.needsUpdate = true;
    }
    bolt.geometry.instanceCount = segN; pulses = 2 + ((R() * 2) | 0); let t = 0;
    for (let i = 0; i < pulses; i++) { pulseT[i] = t; pulseA[i] = (i ? 0.45 + 0.45 * R() : 1) * (visible ? 1 : 0.55); t += 0.07 + 0.12 * R(); }
    flashT = 0;
  }

  // ---- güncelleme ----
  const fwd = new THREE.Vector3(), buf = new THREE.Vector2(), ch = { on: false }; let temp = 15, ambKind = -1, ambAmt = 0, mistAmt = 0, steamAmt = 0;
  const near = (a, b, r) => a + (b - a) * r;
  const api = {
    group, flash: 0, onThunder: null, burst, strike,
    /** Nefes buharı; yalnız hava 4 °C altındaysa çıkar. */
    breath(x, y, z, dirX = 0, dirZ = 0) { if (temp < 4) burst('breath', x, y, z, { dirX, dirZ }); },
    setChimney(on) { ch.on = !!on; },
    setQuality(q) { if (!COUNTS[q]) return; Q = q; N = COUNTS[q]; smokeU.uN.value = N.smoke; smoke.geometry.instanceCount = N.smoke; head = 0; pool.fill(0); pbuf.needsUpdate = true; burstM.geometry.instanceCount = N.burst; },
    update(dt, s = {}, playerPos) {
      const { rain: ra = 0, snowfall: sf = 0, storm = 0, fog = 0, season = 0, hour = 12, cloud = 0 } = s; temp = s.temp ?? 15;
      const W = env.uWind.value, wind = s.wind ?? W.length(), pl = playerPos || env.uPlayer.value, night = env.uNight.value;
      camera.getWorldDirection(fwd); U.uCamP.value.copy(pl); const fl = Math.hypot(fwd.x, fwd.z) || 1;
      U.uCtr.value.set(camera.position.x + (fwd.x / fl) * 7, camera.position.y - 1.5 + fwd.y * 4, camera.position.z + (fwd.z / fl) * 7);
      if (renderer) { renderer.getDrawingBufferSize(buf); U.uRes.value = Math.max(buf.y, 200); }

      // yağmur
      const rOn = ra > 0.015; if (rOn && !rain.visible) { rainU.uFall.value = 0; rainU.uDrift.value.set(0, 0); }
      rain.visible = splash.visible = rOn;
      if (rOn) {
        const v = rainU.uVel.value.set(W.x * 3.1, -(8.5 + 3.5 * ra), W.y * 3.1); rainU.uFall.value -= v.y * dt; rainU.uDrift.value.x += v.x * dt; rainU.uDrift.value.y += v.z * dt; rainU.uAmt.value = ra;
        rain.geometry.instanceCount = Math.ceil(N.rain * Math.pow(ra, 0.8)); splash.geometry.instanceCount = Math.ceil(N.splash * Math.min(1, ra * 1.15));
      }
      // kar
      const sOn = sf > 0.015; if (sOn && !snow.visible) { snowU.uFall.value = 0; snowU.uDrift.value.set(0, 0); }
      snow.visible = sOn;
      if (sOn) { const v = snowU.uVel.value.set(W.x * 2.7, -(0.85 + 0.35 * wind), W.y * 2.7); snowU.uFall.value -= v.y * dt; snowU.uDrift.value.x += v.x * dt; snowU.uDrift.value.y += v.z * dt; snow.geometry.instanceCount = Math.ceil(N.snow * Math.pow(sf, 0.75)); }

      // sis bankı + deniz buharı
      const calm = 1 - clamp((wind - 0.5) / 1.5, 0, 0.8), dawn = smoothstep(4.2, 6, hour) * (1 - smoothstep(8.2, 10, hour)), k1 = 1 - Math.exp(-dt * 0.8);
      mistAmt = near(mistAmt, clamp(fog * 0.95 + dawn * 0.10, 0, 1) * (0.5 + 0.5 * calm) * (1 - 0.6 * ra), k1);
      steamAmt = near(steamAmt, clamp(dawn * (0.35 + 0.4 * smoothstep(16, 4, temp)) + fog * 0.6, 0, 1) * calm * (1 - ra), k1);
      mist.visible = mistAmt > 0.02 || steamAmt > 0.02;
      if (mist.visible) {
        const cx = camera.position.x + (fwd.x / fl) * 22, cz = camera.position.z + (fwd.z / fl) * 22; let n = 0;
        for (let i = 0; i < N.mist; i++) { const c = cards[i], M = c.sea ? SR : MR, D = 2 * M; const amt = c.sea ? steamAmt : mistAmt; if (amt < 0.02) continue;
          c.x += (W.x * 0.55 + 0.10) * c.v * dt; if (!c.sea) c.z += W.y * 0.55 * c.v * dt;
          c.x -= Math.round((c.x - cx) / D) * D;
          if (!c.sea) c.z -= Math.round((c.z - cz) / D) * D;
          const z = c.sea ? 41 + coastDist(c.x, 41) + c.off : c.z, dx = c.x - cx, dz = z - cz, r = Math.hypot(dx, c.sea ? 0 : dz) / M;
          const y = Math.max(heightAt(c.x, z), 0), a = amt * (1 - smoothstep(0.6, 1, r)) * (c.sea ? 0.72 : 0.80) * (0.7 + 0.3 * Math.sin(env.uTime.value * 0.13 + c.s * 20));
          mistA.setXYZW(n, c.x, y, z, c.w * (c.sea ? 0.8 : 1)); mistB.setXYZW(n, c.h * (c.sea ? 1.15 : 1), a, c.s, c.sea); n++; }
        mistA.needsUpdate = mistB.needsUpdate = true; mist.geometry.instanceCount = n; mist.visible = n > 0;
      }

      // mevsim ortamı
      const se = ((Math.floor(season + 1e-4) % 4) + 4) % 4, dryAir = (1 - clamp(ra * 6, 0, 1)) * (1 - clamp(sf * 2, 0, 1)); let kind, want;
      if (se === 1) { kind = night > 0.55 ? 2 : 1; want = kind === 2 ? smoothstep(0.55, 0.85, night) * (1 - clamp((wind - 0.6) / 0.9, 0, 1)) : (0.35 + 0.65 * Math.max(env.uDry.value, clamp(wind - 0.4, 0, 1))) * (1 - night) * (1 - env.uWet.value); }
      else if (se === 0) { kind = 0; want = (1 - night * 0.8) * (1 - 0.4 * cloud); } else if (se === 2) { kind = 3; want = 1; } else { kind = 4; want = temp < 4 ? 0.9 : 0; }
      want *= kind === 3 ? 1 - 0.5 * ra : dryAir;
      if (ambKind < 0) { ambKind = kind; ambAmt = want; }
      ambAmt = near(ambAmt, kind === ambKind ? want : 0, 1 - Math.exp(-dt * 1.2));
      if (kind !== ambKind && ambAmt < 0.02) { ambKind = kind; ambU.uFall.value = 0; ambU.uDrift.value.set(0, 0); }
      amb.visible = ambAmt > 0.015;
      if (amb.visible) { ambU.uKind.value = ambKind; ambU.uAmt.value = Math.min(1, ambAmt * 1.2); ambU.uFall.value += dt; ambU.uDrift.value.x += (W.x + 0.06) * dt; ambU.uDrift.value.y += W.y * dt;
        amb.geometry.instanceCount = Math.ceil(N.amb * (ambKind === 3 ? 0.28 + 0.6 * clamp(wind / 1.6, 0, 1) : ambKind === 2 ? 0.55 : 1)); }

      // baca dumanı
      smokeU.uOn.value = near(smokeU.uOn.value, ch.on ? 1 : 0, 1 - Math.exp(-dt / 2.2)); smokeU.uSW.value.x = near(smokeU.uSW.value.x, W.x, 1 - Math.exp(-dt / 2)); smokeU.uSW.value.y = near(smokeU.uSW.value.y, W.y, 1 - Math.exp(-dt / 2));
      smoke.visible = smokeU.uOn.value > 0.01;

      // burst saati; havuz boşalınca sıfırlanır (hassasiyet)
      if (burstM.visible) { clock += dt; if (clock > burstEnd) { clock = burstEnd = 0; head = 0; pool.fill(0); burstM.visible = false; } burstU.uClock.value = clock; }

      // şimşek
      if (storm > 0.55) { nextStrike -= dt; if (nextStrike <= 0) { strike(); nextStrike = (12 + 23 * R()) * (1.15 - 0.4 * storm); if (nextStrike < 12) nextStrike = 12; } }
      let fv = 0; if (flashT < 1.6) { for (let i = 0; i < pulses; i++) if (flashT >= pulseT[i]) fv = Math.max(fv, pulseA[i] * Math.exp(-(flashT - pulseT[i]) * (i === pulses - 1 ? 5.5 : 13))); flashT += dt; if (fv < 0.012) fv = 0; }
      api.flash = U.uFlash.value = Math.min(1, fv); bolt.visible = fv > 0.03 && segN > 0;
      if (thunderIn >= 0) { thunderIn -= dt; if (thunderIn < 0 && api.onThunder) api.onThunder(thunderD); }
    },
    dispose() { for (const m of group.children) { m.geometry.dispose(); m.material.dispose(); } hmap.dispose(); },
  };
  api.setQuality(Q);
  return api;
}
