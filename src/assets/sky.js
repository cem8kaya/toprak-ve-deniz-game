// Gökyüzü, atmosfer, gün ışığı. Env'deki ışık/sis/gök uniform'larının tek sahibi.
//
// Atmosfer: glsl-atmosphere, Rye Terrell (wwwtyro), The Unlicense. https://github.com/wwwtyro/glsl-atmosphere
//   Tek saçılım integrali JS'e taşındı; iç döngü (güneş geçirgenliği) tabloya, sonuç 32x32 gök tablosuna (LUT) yazılır.
//   Böylece GPU'da piksel başına tek doku okuması kalır ve sis rengi AYNI tablodan okunur (ufuk dikişsiz).
// Bulutlar: "2D Clouds", drift, CC BY-NC-SA 3.0. https://www.shadertoy.com/view/4tdSWr
//   fbm bükme + sırtlı gürültü + f*(r+f) biçimi korunur; oktavlar döşenebilir dokuya pişirildi, ışık yürüyüşü eklendi.
import * as THREE from 'three';
import { env, FOG_PARS, FOG_UNIFORMS, pickEnv } from '../shared/env.js';
import { clamp, lerp, smoothstep, makeRng } from '../shared/layout.js';

export const CREDITS = [
  { name: '2D Clouds', author: 'drift', license: 'CC BY-NC-SA 3.0', url: 'https://www.shadertoy.com/view/4tdSWr', use: { tr: 'Bulut biçimi (uyarlandı)', en: 'Cloud shapes (adapted)' } },
  { name: 'glsl-atmosphere', author: 'Rye Terrell (wwwtyro)', license: 'The Unlicense', url: 'https://github.com/wwwtyro/glsl-atmosphere', use: { tr: 'Atmosfer saçılımı (JS tablosuna uyarlandı)', en: 'Atmospheric scattering (adapted to a JS table)' } },
  { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW', use: { tr: 'Yıldız serpme ve bantlanma önleyici gren', en: 'Star scatter and anti-banding dither' } },
];

const { PI } = Math, TAU = PI * 2, DEG = PI / 180, LAT = 38.5 * DEG;       // Ege enlemi

// ---- Güneş ve ay yolu -----------------------------------------------------
/** Yılın dalgası: +1 yaz gündönümü, -1 kış. s = mevsim + ilerleme (0 = 1 Mart). */
const yearWave = (season, seasonT) => Math.sin(((Math.floor(season) + clamp(seasonT || 0, 0, 1) - 0.22) / 4) * TAU);
/** Gün doğumu ve batımı (yerel saat). Saf. */
export function sunTimes(season, seasonT = 0) {
  const w = yearWave(season, seasonT);
  return { rise: 5.4 - 0.75 * w, set: 19.1 + 1.5 * w };                      // oyun için hafif erkene alındı: 06:30'da gün ağarmış olsun
}
/** Güneye göre açı (batı +) ve yükseklik -> dünya yönü. +X doğu, +Z güney. */
const setDir = (v, el, az) => v.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

function solar(hour, season, seasonT, sunDir, moonDir) {
  const { rise, set } = sunTimes(season, seasonT), w = yearWave(season, seasonT), dec = 23.44 * DEG * w;
  const H0 = Math.acos(clamp(-Math.tan(LAT) * Math.tan(dec), -1, 1)), day = set - rise;
  const k = (((hour - rise) % 24) + 24) % 24;                               // doğumdan beri geçen saat
  const H = k <= day ? lerp(-H0, H0, k / day) : lerp(H0, TAU - H0, (k - day) / (24 - day));
  const sinEl = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H), el = Math.asin(clamp(sinEl, -1, 1));
  // Gerçek azimut, batış hep batı-güneybatıda (deniz üstünde) kalacak biçimde bükülür
  const azR = Math.atan2(Math.cos(dec) * Math.sin(H), Math.sin(LAT) * Math.cos(dec) * Math.cos(H) - Math.cos(LAT) * Math.sin(dec));
  const azSet = Math.acos(clamp(-Math.sin(dec) / Math.cos(LAT), -1, 1)), azT = lerp(66, 82, w * 0.5 + 0.5) * DEG;
  const a = Math.abs(azR), az = a < azSet ? a * (azT / azSet) : lerp(azT, PI, (a - azSet) / (PI - azSet));
  setDir(sunDir, el, Math.sign(azR) * az);
  // Ay: her gece doğudan batıya; gün batımından 1 sa önce doğar, doğumdan 1 sa sonra batar
  const nl = 24 - day + 2, n = ((((hour - set + 1) % 24) + 24) % 24) / nl;
  const mx = lerp(58, 40, w * 0.5 + 0.5) * DEG;
  if (n <= 1) setDir(moonDir, Math.asin(Math.sin(n * PI) * Math.sin(mx)), lerp(-80, 78, n) * DEG);
  else { const m = (n - 1) / (24 / nl - 1); setDir(moonDir, -Math.asin(Math.sin(m * PI) * Math.sin(mx)), lerp(78, 280, m) * DEG); }
  return el;
}

// ---- Atmosfer (wwwtyro'dan, km birimi) ------------------------------------
const RP = 6371, RA = 6451, HR = 8, HM = 1.2, KR = [5.5e-3, 13.0e-3, 26.0e-3], KM = 3.6e-3, KO = [1.0e-3, 1.45e-3, 0.06e-3];
const TH = 24, TM = 72, T0 = -0.62;                                         // geçirgenlik tablosu: yükseklik x cos(tepe)
const exitDist = (r, mu) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RA * RA));
let trans = null;
function buildTransmittance() {
  trans = new Float32Array(TH * TM * 3);
  for (let i = 0; i < TH; i++) {
    const h = 60 * (i / (TH - 1)) ** 2, r = RP + h;
    for (let j = 0; j < TM; j++) {
      const t = lerp(T0, 1, j / (TM - 1)), mu = t * Math.abs(t), L = exitDist(r, mu), N = 48;
      let oR = 0, oM = 0, oO = 0, hidden = 0;
      for (let k = 0; k < N; k++) {
        const s0 = L * (k / N) ** 1.6, s1 = L * ((k + 1) / N) ** 1.6, s = (s0 + s1) / 2, ds = s1 - s0;
        const hh = Math.sqrt(r * r + s * s + 2 * r * s * mu) - RP;
        if (hh < -1.5) { hidden = 1; break; }
        const q = Math.max(hh, 0); oR += Math.exp(-q / HR) * ds; oM += Math.exp(-q / HM) * ds; oO += Math.max(0, 1 - Math.abs(q - 25) / 15) * ds;
      }
      for (let c = 0; c < 3; c++) trans[(i * TM + j) * 3 + c] = hidden ? 0 : Math.exp(-(KR[c] * oR + KM * 1.1 * oM + KO[c] * oO));
    }
  }
}
function transAt(h, mu, out) {
  const y = Math.sqrt(clamp(h, 0, 60) / 60) * (TH - 1), t = Math.sign(mu) * Math.sqrt(Math.abs(mu)), x = clamp((t - T0) / (1 - T0), 0, 1) * (TM - 1);
  const y0 = Math.min(TH - 2, y | 0), x0 = Math.min(TM - 2, x | 0), fy = y - y0, fx = x - x0, a = (y0 * TM + x0) * 3, b = a + TM * 3;
  for (let c = 0; c < 3; c++) out[c] = (trans[a + c] * (1 - fx) + trans[a + 3 + c] * fx) * (1 - fy) + (trans[b + c] * (1 - fx) + trans[b + 3 + c] * fx) * fy;
  return out;
}

// Gök tablosu: sütun = güneşe göre azimut (0..180°), satır = yükseklik (v = sqrt(el/90°), ufukta sık)
const LW = 32, LH = 32, STEPS = 16;
const rowEl = (j) => (j / (LH - 1)) ** 2 * (PI / 2);
let path = null;                                                            // bakış ışını örnekleri (güneşten bağımsız)
function buildPaths() {
  path = [];
  for (let j = 0; j < LH; j++) {
    const el = Math.max(rowEl(j), 0.004), mu = Math.sin(el), r = RP + 0.05, L = exitDist(r, mu); let oR = 0, oM = 0, oO = 0; const row = [];
    for (let k = 0; k < STEPS; k++) {
      const s0 = L * (k / STEPS) ** 1.8, s1 = L * ((k + 1) / STEPS) ** 1.8, s = (s0 + s1) / 2, ds = s1 - s0;
      const rr = Math.sqrt(r * r + s * s + 2 * r * s * mu), h = rr - RP;
      const dR = Math.exp(-h / HR) * ds, dM = Math.exp(-h / HM) * ds; oR += dR; oM += dM; oO += Math.max(0, 1 - Math.abs(h - 25) / 15) * ds;
      const up = (r + s * mu) / rr, out = (s * Math.cos(el)) / rr;             // yerel "yukarı"nın dikey ve yatay bileşeni
      row.push({ h, dR, dM, up, out, a: KR.map((q, c) => Math.exp(-(q * oR + KM * 1.1 * oM + KO[c] * oO))) });
    }
    path.push(row);
  }
}
const _t = [0, 0, 0];
/** wwwtyro integrali: bir satırı ham parlaklık olarak yazar */
function scatterRow(raw, j, sunEl, haze) {
  const row = path[j], el = rowEl(j), se = Math.sin(sunEl), ce = Math.cos(sunEl), G = 0.7, gg = G * G;
  for (let i = 0; i < LW; i++) {
    const ca = Math.cos((i / (LW - 1)) * PI), mu = Math.cos(el) * ce * ca + Math.sin(el) * se, mm = mu * mu;
    const pR = (3 / (16 * PI)) * (1 + mm), pM = ((3 / (8 * PI)) * ((1 - gg) * (mm + 1))) / (Math.max(1 + gg - 2 * mu * G, 1e-3) ** 1.5 * (2 + gg));
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < STEPS; k++) {
      const p = row[k], ms = p.up * se + p.out * ce * ca; transAt(p.h, ms, _t);
      const wM = pM * KM * haze * p.dM, iso = 0.028 * (p.dR * 0.9 + p.dM * 0.35 * haze);     // iso: ucuz çoklu saçılım payı
      r += (pR * KR[0] * p.dR + wM + iso * KR[0] * 1.6) * p.a[0] * _t[0];
      g += (pR * KR[1] * p.dR + wM + iso * KR[1] * 1.25) * p.a[1] * _t[1];
      b += (pR * KR[2] * p.dR + wM + iso * KR[2]) * p.a[2] * _t[2];
    }
    const q = (j * LW + i) * 3; raw[q] = r * 22; raw[q + 1] = g * 22; raw[q + 2] = b * 22;
  }
}

// ---- Bulut gürültüsü: döşenebilir, R=f G=r B=renk A=bükme -------------------
function buildNoise(size) {
  const rng = makeRng(4211), octave = (cells) => {
    const g = new Float32Array(cells * cells * 2);
    for (let i = 0; i < cells * cells; i++) { const a = rng() * TAU; g[i * 2] = Math.cos(a) * 1.5; g[i * 2 + 1] = Math.sin(a) * 1.5; }
    const o = new Float32Array(size * size), st = cells / size;
    for (let y = 0; y < size; y++) {
      const v = (y + 0.5) * st, iy = v | 0, fy = v - iy, uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), r0 = iy * cells, r1 = ((iy + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const u = (x + 0.5) * st, ix = u | 0, fx = u - ix, ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), jx = (ix + 1) % cells;
        const a = (r0 + ix) * 2, b = (r0 + jx) * 2, c = (r1 + ix) * 2, d = (r1 + jx) * 2;
        const n0 = g[a] * fx + g[a + 1] * fy, n1 = g[b] * (fx - 1) + g[b + 1] * fy, n2 = g[c] * fx + g[c + 1] * (fy - 1), n3 = g[d] * (fx - 1) + g[d + 1] * (fy - 1);
        const p = n0 + (n1 - n0) * ux; o[y * size + x] = p + (n2 + (n3 - n2) * ux - p) * uy;
      }
    }
    return o;
  };
  const data = new Float32Array(size * size * 4), add = (ch, o, w, abs) => { for (let i = 0; i < o.length; i++) data[i * 4 + ch] += abs ? Math.abs(o[i] * w) : o[i] * w; };
  let wr = 0.8, wf = 0.7, wc = 0.4;
  for (const n of [6, 13, 27, 55, 111]) { const o = octave(n); add(0, o, wf, false); add(1, o, wr, true); wf *= 0.6; wr *= 0.7; }
  for (const n of [11, 23, 47, 95]) { const o = octave(n); add(2, o, wc, false); wc *= 0.6; } wc = 0.4;
  for (const n of [17, 35, 71]) { add(2, octave(n), wc, true); wc *= 0.6; } wc = 0.6;
  for (const n of [3, 7, 15]) { add(3, octave(n), wc, false); wc *= 0.5; }
  return data;
}
function noiseTexture(data, size) {
  const toHalf = (f) => { const h = new Uint16Array(f.length); for (let i = 0; i < f.length; i++) h[i] = THREE.DataUtils.toHalfFloat(f[i]); return h; };
  const mips = []; let cur = data, s = size;                                 // mip zinciri elle: RGBA16F için generateMipmap eklenti ister
  for (;;) {
    mips.push({ data: toHalf(cur), width: s, height: s }); if (s === 1) break;
    const n = s >> 1, o = new Float32Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
      const a = (y * 2 * s + x * 2) * 4 + c; o[(y * n + x) * 4 + c] = (cur[a] + cur[a + 4] + cur[a + s * 4] + cur[a + s * 4 + 4]) / 4;
    }
    cur = o; s = n;
  }
  const t = new THREE.DataTexture(mips[0].data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mipmaps = mips; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}
const DENS = 3.2, DETAIL = 0.34;
/** Örtü -> eşik eğrisi: "cloud" değeri göğün gerçekten o kadarını kapatsın diye dağılımdan okunur */
function coverageCurve(data) {
  const n = data.length / 4, v = [];
  for (let i = 0; i < 6000; i++) {
    const a = ((i * 7919) % n) * 4, b = ((i * 104729 + 37) % n) * 4, r = data[a + 1] + DETAIL * data[b + 1], f0 = data[a] + DETAIL * data[b], f = f0 * (r + f0);
    v.push(DENS * f * r + (data[a + 2] + 0.5 * data[b + 2]) * 0.55 + data[a + 3] * 0.9);
  }
  v.sort((x, y) => x - y); return (cov) => v[Math.min(v.length - 1, Math.floor(clamp(1 - cov, 0, 1) * (v.length - 1)))];
}

// ---- Kubbe shader'ı --------------------------------------------------------
const VERT = /* glsl */`
varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 10.0, 1.0); gl_Position = p.xyww; }`;

const FRAG = /* glsl */`
#define SPI 3.14159265
varying vec3 vDir;
uniform sampler2D uLut; uniform sampler2D uNoise;
uniform float uTime; uniform vec3 uMoonDir; uniform float uNight;
uniform vec2 uSunAz; uniform vec3 uSunDisk; uniform vec3 uSunGlow; uniform float uBand; uniform float uDiskFog; uniform float uPix;
uniform vec3 uMoonR; uniform vec3 uMoonU; uniform vec3 uMoonLit; uniform vec3 uMoonCol; uniform mat3 uStarM; uniform float uStars; uniform vec4 uMetA; uniform vec4 uMetB;
uniform vec2 uOff0; uniform vec2 uOff1; uniform vec2 uOff2; uniform vec2 uOff3; uniform float uThr; uniform float uSoft; uniform float uCirrus; uniform float uSheet;
uniform vec3 uCloudDir; uniform vec2 uCloudStep; uniform vec3 uCloudLit; uniform vec3 uCloudAmb; uniform vec3 uCloudLow; uniform float uShade; uniform vec4 uFlash;
${FOG_PARS}
// Dave Hoskins, Hash without Sine (MIT)
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 h33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
vec3 stars(vec3 d, float n, float keep, float tw){
  vec3 i = floor(d * n), h = h33(i + 7.0); if (h.x > keep) return vec3(0.0);
  vec3 s = normalize(i + 0.2 + 0.6 * h33(i + 91.0)); if (any(notEqual(floor(s * n), i))) return vec3(0.0);
  float m = pow(h.y, 6.0), rad = uPix * (0.62 + 0.75 * m), dd = dot(d - s, d - s) / (rad * rad);
  float t = 1.0 - tw * (0.5 + 0.5 * sin(uTime * (2.0 + 5.0 * h.z) + h.z * 90.0));
  return mix(vec3(1.0, 0.78, 0.55), vec3(0.68, 0.82, 1.0), smoothstep(0.1, 0.6, h.z)) * (0.10 + 1.5 * m) * t * exp(-dd * 1.4);
}
// drift "2D Clouds" biçimi: f *= r + f; örtü = f * r + c
float cloudForm(vec4 a, vec4 b, float q){
  float r = a.g + ${DETAIL} * b.g, f = a.r + ${DETAIL} * b.r; f *= r + f;
  return ${DENS.toFixed(1)} * f * r + (a.b + 0.5 * b.b) * 0.55 + q * 0.9;
}
void main(){
  vec3 rd = normalize(vDir); float up = max(rd.y, 0.0);
  vec2 az = rd.xz / max(length(rd.xz), 1e-4);
  float lu = acos(clamp(dot(az, uSunAz), -1.0, 1.0)) / SPI, lv = sqrt(asin(min(up, 1.0)) / (SPI * 0.5));
  vec3 col = texture2D(uLut, (vec2(lu, lv) * ${LW - 1}.0 + 0.5) / ${LW}.0).rgb;

  // --- bulut katmanı: perspektifli düzlem
  float t = 1.0 / (up + 0.13); vec2 p = rd.xz * t;
  float q = texture2D(uNoise, p * 0.041 + uOff0).a;
  vec2 uv = p * 0.105 + uOff1 - q * 0.075;
  vec4 na = texture2D(uNoise, uv), nb = texture2D(uNoise, uv * 3.73 + uOff2);
  float form = cloudForm(na, nb, q), d = form - uThr;
  float far = smoothstep(0.015, 0.16, rd.y);
  float a = far * (1.0 - exp(-pow(max(d, 0.0), 1.4) * uSoft));
  float thick = clamp(d * 0.75, 0.0, 1.6);
  float mu = dot(rd, uCloudDir), fwd = max(mu, 0.0);
  float od = 0.0;
#ifdef CIRRUS
  { vec4 nc = texture2D(uNoise, uv * 13.1 - uOff2); float er = (nc.r + nc.b * 0.9 - 0.18) * (1.0 - smoothstep(0.1, 1.1, d)); d += er * 0.55; a = far * (1.0 - exp(-pow(max(d, 0.0), 1.4) * uSoft)); thick = clamp(d * 0.75, 0.0, 1.6); }   // ince kenar
#endif
  vec4 ns = texture2D(uNoise, (uv + uCloudStep * 0.45) * 3.73 + uOff2);
  float puff = clamp(0.5 + 1.5 * (nb.r - ns.r) + 0.5 * (nb.b - ns.b), 0.0, 1.0);                     // ışığa bakan kabarıklar
  for (int i = 1; i <= LSTEPS; i++) {                                       // güneşe doğru kısa yürüyüş
    vec2 su = uv + uCloudStep * float(i);
    od += max(cloudForm(texture2D(uNoise, su), nb, q) - uThr, 0.0);
  }
  od *= 2.6 / float(LSTEPS);
  float beam = exp(-od * 1.15) * 0.76 + exp(-od * 0.25) * 0.24;
  float fwd4 = fwd * fwd * fwd * fwd, edge = exp(-thick * 3.2);
  vec3 amb = mix(uCloudAmb, uCloudLow, clamp(thick * 0.85, 0.0, 1.0)) * (0.72 + 0.2 * puff + 0.42 * (na.b + 0.6 * nb.b));
  vec3 cc = amb + uCloudLit * (beam * (0.40 + 0.46 * puff + 0.55 * fwd4) + edge * (0.9 * fwd4 + 3.2 * pow(fwd, 40.0)));
  cc *= mix(1.0, 0.72 + 0.5 * smoothstep(-0.5, 0.7, na.b + nb.b * 0.7 - q), uShade);     // kapalı havada kabarık doku
  float fl = uFlash.w * (0.10 + 1.25 * pow(max(dot(rd, uFlash.xyz), 0.0), 9.0));
  cc += vec3(0.75, 0.85, 1.15) * fl * (0.18 + 1.1 * smoothstep(-0.45, 0.75, na.b + 0.8 * nb.b - q));
#ifdef CIRRUS
  { // yüksek tüy bulutlar: aynı doku, rüzgârda uzatılmış
    vec2 w = vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56) * vec2(0.020, 0.085) + uOff3; w.y += q * 0.05;
    vec4 c0 = texture2D(uNoise, w), c1 = texture2D(uNoise, w * vec2(2.6, 3.1) + 0.37);
    float ci = smoothstep(0.35, 1.5, c0.g + 0.5 * c1.g + c0.a * 0.9) * uCirrus * smoothstep(0.05, 0.35, rd.y);
    col = mix(col, uCloudAmb * 0.75 + uCloudLit * (0.55 + 0.8 * fwd4), ci);
  }
#endif

  // --- gök cisimleri (bulutun arkasında)
  float open = 1.0 - a; vec3 cel = vec3(0.0);
  float ms = dot(rd, uSunDir);
  vec3 glow = uSunGlow * (0.9 * pow(max(ms, 0.0), 1100.0) + 0.26 * pow(max(ms, 0.0), 110.0) + 0.10 * pow(max(ms, 0.0), 14.0));
  float sr = acos(clamp(ms, -1.0, 1.0)) / 0.0185;
  float disk = smoothstep(1.06, 0.94, sr);
  vec3 sun = uSunDisk * disk * (0.55 + 0.45 * sqrt(max(1.0 - sr * sr, 0.0)));
  float moonMask = 0.0;
  if (uMoonCol.b > 0.001) {
    float mm = dot(rd, uMoonDir);
    if (mm > 0.8) {
      vec2 mq = vec2(dot(rd, uMoonR), dot(rd, uMoonU)) / 0.0265; float r2 = dot(mq, mq); moonMask = smoothstep(1.05, 0.95, sqrt(r2));
      vec3 mn = vec3(mq, sqrt(max(1.0 - r2, 0.0)));
      vec4 mt = textureLod(uNoise, mq * 0.115 + 0.31, 0.0), mt2 = textureLod(uNoise, mq * 0.31 + 0.13, 0.0);
      float maria = smoothstep(-0.12, 0.32, mt.a + mt.r * 0.35), alb = mix(1.0, 0.52, maria) * (0.92 + 0.35 * mt2.b);
      float lit = smoothstep(-0.03, 0.30, dot(mn, uMoonLit));
      cel += uMoonCol * moonMask * alb * (lit + 0.022);
      cel += uMoonCol * (0.11 * pow(mm, 1400.0) + 0.030 * pow(mm, 160.0) + 0.010 * pow(mm, 24.0)) * (1.0 - moonMask);
    }
  }
  if (uStars > 0.003) {
    vec3 ds = uStarM * rd; float ext = smoothstep(0.0, 0.32, rd.y), tw = mix(0.75, 0.35, ext);
    vec3 st = stars(ds, 42.0, 0.10, tw) * 1.5 + stars(ds, 110.0, 0.085, tw) * 0.4;
    float gl = dot(ds, vec3(0.46, 0.36, 0.812)), core = 0.55 + 0.45 * dot(ds, vec3(-0.72, 0.69, 0.10));
    vec2 gu = ds.xy * 0.33 + ds.z * vec2(0.17, -0.21); vec4 g0 = textureLod(uNoise, gu, 1.0), g1 = textureLod(uNoise, gu * 2.9, 1.0);
    float band = exp(-gl * gl * 26.0), dust = smoothstep(0.75, 0.05, g0.g * 0.6 + g1.g * 0.35 - 0.25 + abs(gl) * 2.2);
    vec3 mw = mix(vec3(0.030, 0.040, 0.075), vec3(0.085, 0.070, 0.075), core * band) * band * (0.55 + 0.9 * clamp(g0.b + 0.5 * g1.b, 0.0, 1.0)) * (1.0 - 0.72 * dust * exp(-gl * gl * 160.0));
    vec3 pa = rd - uMetA.xyz, ba = uMetB.xyz - uMetA.xyz; float mh = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    vec3 e = pa - ba * mh; float mw2 = uPix * (0.35 + 1.0 * mh);
    st += vec3(0.8, 0.92, 1.0) * uMetA.w * mh * mh * exp(-dot(e, e) / (mw2 * mw2));
    cel += (st + mw * 0.55 * (0.6 + 0.4 * core)) * uStars * ext * (1.0 - moonMask);
  }
  float band = 1.0 - exp(-uBand / max(rd.y, 1e-4));
  col += (cel * (1.0 - band * 0.8) + glow * (1.0 - 0.6 * band)) * mix(1.0, open, 0.85);

  // --- bulut + hava perspektifi
  float aer = 1.0 - exp(-max(t - 2.2, 0.0) * 0.17);
  cc = mix(cc, col, aer * 0.62);
  float veil = a * mix(0.93, 1.0, uSheet);
  col = mix(col, cc, veil);

  // --- ufuk bandı: farmFog ile aynı renk
  float sa = pow(max(ms, 0.0), 8.0); vec3 fc = mix(uFogColor, uFogSun, sa * 0.75);
  col = mix(col, fc, band);
  col += sun * (1.0 - a * 0.985) * (1.0 - band * uDiskFog);

  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h12(gl_FragCoord.xy + fract(uTime) * 61.0) + h12(gl_FragCoord.yx + 17.0) - 1.0) / 255.0;   // bantlanmaya karşı üçgen gren
}`;

// ---- Renk yardımcıları (ayırma yok: dizi üzerinde) ---------------------------
const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;
const QUAL = { low: { map: 1024, steps: 2, cirrus: false, noise: 256 }, medium: { map: 1536, steps: 3, cirrus: true, noise: 512 }, high: { map: 2048, steps: 4, cirrus: true, noise: 512 } };

export function createSky(ctx) {
  if (!trans) { buildTransmittance(); buildPaths(); }
  let Q = QUAL[ctx.quality] || QUAL.medium;
  const group = new THREE.Group(); group.name = 'sky';
  const F = (value) => ({ value }), v2 = () => F(new THREE.Vector2()), v3 = () => F(new THREE.Vector3()), v4 = () => F(new THREE.Vector4());

  const raw = new Float32Array(LW * LH * 3), graded = new Float32Array(LW * LH * 3), half = new Uint16Array(LW * LH * 4).fill(THREE.DataUtils.toHalfFloat(1));
  const lut = new THREE.DataTexture(half, LW, LH, THREE.RGBAFormat, THREE.HalfFloatType); lut.magFilter = lut.minFilter = THREE.LinearFilter;
  const noise = buildNoise(Q.noise), threshold = coverageCurve(noise);
  const U = {
    ...pickEnv('uTime', 'uMoonDir', 'uNight', ...FOG_UNIFORMS), uLut: F(lut), uNoise: F(noiseTexture(noise, Q.noise)),
    uSunAz: v2(), uSunDisk: v3(), uSunGlow: v3(), uBand: F(0.02), uDiskFog: F(0.2), uPix: F(0.0015),
    uMoonR: v3(), uMoonU: v3(), uMoonLit: v3(), uMoonCol: v3(), uStarM: F(new THREE.Matrix3()), uStars: F(0), uMetA: v4(), uMetB: v4(),
    uOff0: v2(), uOff1: v2(), uOff2: v2(), uOff3: v2(), uThr: F(0), uSoft: F(3), uCirrus: F(0.3), uSheet: F(0),
    uCloudDir: v3(), uCloudStep: v2(), uCloudLit: v3(), uCloudAmb: v3(), uCloudLow: v3(), uShade: F(0), uFlash: v4(),
  };
  const defs = (q) => ({ LSTEPS: q.steps, ...(q.cirrus ? { CIRRUS: 1 } : {}) });
  const mat = new THREE.ShaderMaterial({ name: 'gok', uniforms: U, vertexShader: VERT, fragmentShader: FRAG, defines: defs(Q), side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), mat);
  dome.name = 'gok-kubbesi'; dome.frustumCulled = false; dome.matrixAutoUpdate = false;
  dome.renderOrder = 1000;                                                  // derinlik = uzak düzlem; opaklardan sonra çizilir ki örtülen pikseller bedava olsun
  const _vp = new THREE.Vector4();
  dome.onBeforeRender = (r, s, cam) => { r.getCurrentViewport(_vp); U.uPix.value = 2 / Math.max(1, _vp.w * Math.abs(cam.projectionMatrix.elements[5])); };
  group.add(dome);

  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(Q.map, Q.map);
  const HALF = 24, DIST = 90; Object.assign(sun.shadow.camera, { left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: 1, far: 190 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.045;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4); group.add(sun, sun.target, hemi);

  // --- kare başı geçiciler
  const S = env.uSunDir.value, M = env.uMoonDir.value, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), anchor = new THREE.Vector3(1e9, 0, 0), pos = new THREE.Vector3(), tmp = new THREE.Vector3(), pole = new THREE.Vector3(0, Math.sin(LAT), -Math.cos(LAT));
  const m4 = new THREE.Matrix4(), T = [0, 0, 0], K = [0, 0, 0], avg = [0, 0, 0], fogC = [0, 0, 0], fogS = [0, 0, 0], near = [0, 0, 0], rng = makeRng(90210);
  let lastEl = 9, lastHaze = -1, cursor = 0, metT = 1, metWait = 6, metDur = 1, flashPrev = 0; const metA = new THREE.Vector3(), metV = new THREE.Vector3();
  const off = [0.13, 0.42, 0.71, 0.05, 0.33, 0.87, 0.2, 0.6];
  const rowMean = (j, i0, i1, out) => { out[0] = out[1] = out[2] = 0; for (let i = i0; i <= i1; i++) { const q = (j * LW + i) * 3; out[0] += graded[q]; out[1] += graded[q + 1]; out[2] += graded[q + 2]; } const n = i1 - i0 + 1; out[0] /= n; out[1] /= n; out[2] /= n; };

  function update(dt, o) {
    const hour = o.hour ?? 12, season = o.season ?? 0, seasonT = o.seasonT ?? 0.5, cloud = clamp(o.cloud ?? 0.25, 0, 1), fog = clamp(o.fog ?? 0, 0, 1);
    const rain = clamp(o.rain ?? 0, 0, 1), storm = clamp(o.storm ?? 0, 0, 1), flash = clamp(o.flash ?? 0, 0, 1), dry = clamp(o.dry ?? 0, 0, 1);
    const yw = yearWave(season, seasonT), summer = Math.max(0, yw), winter = Math.max(0, -yw);
    const sunEl = solar(hour, season, seasonT, S, M), elD = sunEl / DEG, moonEl = Math.asin(clamp(M.y, -1, 1)) / DEG;
    const day = smoothstep(-8, 4, elD), low = 1 - smoothstep(3, 26, elD), dusk = smoothstep(-9, -1, elD) * (1 - smoothstep(4, 16, elD));
    const over = smoothstep(0.5, 0.95, cloud), wind = env.uWind.value, ws = Math.hypot(wind.x, wind.y);
    // Ay evresi: mevsim başına bir dolunay; ince hilale inmez ki gece oynanabilsin
    const ph = (((season | 0) + seasonT * 1.0 + 0.55) % 1) * TAU, lit = 0.62 - 0.38 * Math.cos(ph);         // aydınlık oran 0.24..1
    env.uNight.value = 1 - day; env.uCloud.value = cloud;

    // 1) saçılım tablosu: her karede birkaç satır, sıçramada tamamı
    const haze = 1 + 0.9 * summer + 0.8 * dry + 1.2 * fog;
    if (Math.abs(sunEl - lastEl) > 0.012 || Math.abs(haze - lastHaze) > 0.4) for (let j = 0; j < LH; j++) scatterRow(raw, j, sunEl, haze);
    else for (let n = 0; n < 5; n++) if (n < 2) scatterRow(raw, 4 + n, sunEl, haze); else {   // 4-5: sisin okuduğu ufuk satırları
      scatterRow(raw, cursor, sunEl, haze); cursor = (cursor + 1) % LH; }
    lastEl = sunEl; lastHaze = haze;

    // 2) derecelendirme: pozlama, gece tabanı, pus, kapalı hava, fırtına
    const expo = lerp(1.0, 1.45, low * day), wbG = lerp(0.99, 0.93, smoothstep(0, 18, elD)), cmpK = lerp(0.52, 0.66, smoothstep(2, 24, elD)), satK = lerp(1.16, 1.3, smoothstep(5, 30, elD)), moonUp = smoothstep(0, 14, moonEl) * (0.55 + 0.45 * lit), nf = (1 - day * 0.96) * (0.72 + 0.4 * moonUp);
    avg[0] = avg[1] = avg[2] = 0; let wsum = 0;
    for (let j = 0; j < LH; j++) {
      const el = rowEl(j), e = Math.sin(el), nb = Math.exp(-e * 3.4), w = Math.cos(el) * (j / LH) * (0.35 + e);
      const nr = lerp(0.0065, 0.030, nb) * nf, ng = lerp(0.0135, 0.052, nb) * nf, nbB = lerp(0.044, 0.112, nb) * nf;
      for (let i = 0; i < LW; i++) {
        const q = (j * LW + i) * 3; let r = raw[q] * expo, g = raw[q + 1] * expo * wbG, b = raw[q + 2] * expo * 1.12;
        const l0 = lum(r, g, b) + 1e-6, cmp = cmpK * l0 ** -0.36; r *= cmp; g *= cmp; b *= cmp; const l = l0 * cmp, sat = satK - 0.34 * winter - 0.12 * fog; r = Math.max(0, l + (r - l) * sat); g = Math.max(0, l + (g - l) * sat); b = Math.max(0, l + (b - l) * sat);
        const wr = Math.max(0, r - b) * low; g -= wr * 0.085; b += wr * 0.035; r += wr * 0.03; r += nr; g += ng; b += nbB; graded[q] = r; graded[q + 1] = g; graded[q + 2] = b; avg[0] += r * w; avg[1] += g * w; avg[2] += b * w; wsum += w;
      }
    }
    avg[0] /= wsum; avg[1] /= wsum; avg[2] /= wsum;
    const aL = lum(avg[0], avg[1], avg[2]), dim = (1 - 0.54 * storm) * (1 - 0.22 * rain), gl = aL * lerp(1.25, 0.92, over) * dim + 0.004;
    const greyR = gl * lerp(0.93, 0.84, storm), greyG = gl * lerp(1.0, 0.98, storm), greyB = gl * lerp(1.1, 1.17, storm);
    const kOver = Math.max(over * 0.9, storm * 0.96), fl = flash * (0.25 + 0.75 * over);
    const warm = low * day * (1 - over), hzA = (0.30 * summer + 0.35 * dry + 0.12) * day * (1 - over), fgA = Math.min(1, fog * 1.15) * 0.85;
    const hzR = lerp(0.775, 1.05, warm) * aL * 1.9, hzG = lerp(0.80, 0.68, warm) * aL * 1.9, hzB = lerp(0.835, 0.5, warm) * aL * 1.9;
    const fgL = aL * lerp(1.45, 1.05, over) * dim, fr = fgL * lerp(1.0, 1.32, warm), fg = fgL * lerp(1.02, 0.98, warm), fb = fgL * lerp(1.06, 0.72, warm);
    for (let j = 0; j < LH; j++) {
      const e = Math.sin(rowEl(j)), hz = hzA * Math.exp(-e * 7), gradG = 1.12 - 0.3 * e, fk = fgA * (0.45 + 0.55 * Math.exp(-e * 2.5));
      for (let i = 0; i < LW; i++) {
        const q = (j * LW + i) * 3, sunny = 1 + 0.35 * (1 - i / (LW - 1)) * (1 - storm) * low; let r = graded[q], g = graded[q + 1], b = graded[q + 2];
        r += (hzR - r) * hz; g += (hzG - g) * hz; b += (hzB - b) * hz;
        r += (greyR * gradG * sunny - r) * kOver; g += (greyG * gradG - g) * kOver; b += (greyB * gradG - b) * kOver;
        r += (fr * sunny - r) * fk; g += (fg - g) * fk; b += (fb - b) * fk;
        r += fl * 0.16; g += fl * 0.19; b += fl * 0.27;
        graded[q] = r; graded[q + 1] = g; graded[q + 2] = b; const h = (j * LW + i) * 4;
        half[h] = THREE.DataUtils.toHalfFloat(r); half[h + 1] = THREE.DataUtils.toHalfFloat(g); half[h + 2] = THREE.DataUtils.toHalfFloat(b);
      }
    }
    lut.needsUpdate = true;

    // 3) sis = tablonun ufuk satırları (yaklaşık 1..4 derece)
    rowMean(5, 13, LW - 1, fogC); rowMean(4, 0, 2, near);
    const c8 = Math.cos(sunEl) ** 8, k8 = smoothstep(0.08, 0.5, c8);
    for (let c = 0; c < 3; c++) { const edge = fogC[c] + (near[c] - fogC[c]) / Math.max(0.75 * c8, 0.1), hi = fogC[c] * [1.32, 1.12, 0.86][c]; fogS[c] = clamp(lerp(hi, edge, k8), 0, 2.6); }
    env.uFogColor.value.setRGB(fogC[0], fogC[1], fogC[2]); env.uFogSun.value.setRGB(fogS[0], fogS[1], fogS[2]);
    const { rise } = sunTimes(season, seasonT), dh = Math.abs(((hour - rise + 36) % 24) - 12), calm = 1 - smoothstep(0.7, 1.7, ws);
    const dawn = (1 - smoothstep(0.1, 1.2, dh)) * calm * (1 - rain) * (1 - storm) * lerp(1, 0.5, summer) * (1 - 0.6 * dry);
    const mist = fog ** 1.35, dens = 0.0026 + 0.0274 * mist + 0.0030 * rain + 0.0022 * storm + 0.0007 * summer + 0.0007 * dawn;
    env.uFogDensity.value = Math.min(0.03, dens); env.uFogGround.value = Math.min(0.09, 0.09 * fog ** 1.2 + 0.026 * dawn); env.uFogFalloff.value = lerp(lerp(0.35, 0.24, dawn), 0.16, fog);
    U.uBand.value = 0.012 + 0.05 * (env.uFogDensity.value * 170) ** 1.5 * 0.35 + 0.02 * dawn; U.uDiskFog.value = clamp(0.12 + fog * 1.6 + rain * 0.5 + storm, 0, 1);

    // 4) ana ışık: gündüz güneş, gece ay; ikisi de sıfırken yön değişir
    const block = (1 - 0.72 * over) * (1 - 0.45 * rain) * (1 - 0.7 * storm) * (1 - 0.62 * fog);
    const sunI = 3.25 * smoothstep(-1.2, 8.5, elD) * lerp(1, 0.9, winter) * block, moonI = 0.55 * smoothstep(-3.5, -9, elD) * smoothstep(3, 14, moonEl) * (0.78 + 0.22 * lit) * lerp(1, 0.62, over) * (1 - 0.35 * storm);
    transAt(0.05, Math.max(S.y, 0.0), T); const tm = Math.max(T[0], 1e-4), useSun = elD > -3;
    K[0] = 1; K[1] = Math.max((T[1] / tm) ** 0.62, 0.36); K[2] = Math.max((T[2] / tm) ** 0.60, 0.13);
    const gk = Math.max(over, storm, fog * 0.8) * 0.75, kl = lum(K[0], K[1], K[2]); K[0] = lerp(K[0], kl, gk); K[1] = lerp(K[1], kl, gk); K[2] = lerp(K[2], kl * 1.04, gk);
    const kd = env.uKeyDir.value, kc = env.uKeyColor.value;
    if (useSun) { kd.copy(S); kc.setRGB(K[0] * sunI, K[1] * sunI, K[2] * sunI); } else { kd.copy(M); kc.setRGB(0.46 * moonI, 0.64 * moonI, 1.0 * moonI); }
    if (kd.y < 0.07) { kd.y = 0.07; kd.normalize(); }
    // 5) yarımküre ışığı: gök ortalaması + zeminden sekme
    const as = env.uAmbSky.value, ag = env.uAmbGround.value, ov2 = 1 + 0.28 * over * (1 - storm), aG = lerp(1.5, 1.22, day) * ov2 * (1 + 2.2 * storm * day), bounce = Math.max(kd.y, 0) * 0.085;
    const nl = Math.max((1 - day) * lerp(1.1, 1.5, moonUp), 2.1 * smoothstep(-13, -5, elD) * (1 - smoothstep(-1, 9, elD)) * (1 - 0.4 * storm)) * (1 + 0.9 * storm * (1 - day));   // fırtına gecesi de oynanabilir kalsın
    const mr = avg[0] * dim, mg = avg[1] * dim, mb = avg[2] * dim, al = lum(mr, mg, mb), ds = lerp(0.42, 0.75, over);
    as.setRGB(lerp(mr, al, ds) * aG + 0.074 * nl + fl * 0.8, lerp(mg, al, ds) * aG + 0.104 * nl + fl * 0.95, lerp(mb, al * 1.08, ds * 0.6) * aG + 0.172 * nl + fl * 1.3);
    ag.setRGB(as.r * 0.36 + kc.r * bounce * 1.15 + 0.014 * nl, as.g * 0.33 + kc.g * bounce, as.b * 0.27 + kc.b * bounce * 0.72);
    rowMean(LH - 1, 0, LW - 1, near); env.uZenith.value.setRGB(near[0], near[1], near[2]);
    rowMean(8, 6, LW - 1, near); env.uHorizon.value.setRGB(lerp(near[0], fogC[0], 0.5), lerp(near[1], fogC[1], 0.5), lerp(near[2], fogC[2], 0.5));
    sun.color.copy(kc); sun.intensity = 1; hemi.color.copy(as); hemi.groundColor.copy(ag);

    // 6) gölge kamerası: oyuncuya yakın sabit çapaya göre texel'e oturt (titreme yok)
    const f = o.focus; if (f) {
      if (Math.abs(f.x - anchor.x) > 10 || Math.abs(f.z - anchor.z) > 10 || Math.abs(f.y - anchor.y) > 10) anchor.set(Math.round(f.x / 8) * 8, Math.round(f.y / 4) * 4, Math.round(f.z / 8) * 8);
      lx.crossVectors(Y, kd).normalize(); ly.crossVectors(kd, lx); const tx = (2 * HALF) / Q.map; tmp.subVectors(f, anchor);
      const a = Math.round(tmp.dot(lx) / tx) * tx, b = Math.round(tmp.dot(ly) / tx) * tx, c = tmp.dot(kd);
      pos.copy(anchor).addScaledVector(lx, a).addScaledVector(ly, b).addScaledVector(kd, c); sun.target.position.copy(pos); sun.position.copy(pos).addScaledVector(kd, DIST);
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    }

    // 7) kubbe uniform'ları: güneş, ay, yıldız
    const sh = Math.hypot(S.x, S.z) || 1; U.uSunAz.value.set(S.x / sh, S.z / sh);
    const vis = smoothstep(-1.6, 0.4, elD), clr = (1 - 0.9 * over) * (1 - 0.85 * fog) * (1 - storm), dk = lerp(26, 3.6, low) * vis * (1 - 0.93 * Math.max(over, fog)) * (1 - storm);
    U.uSunDisk.value.set(dk, dk * Math.max(K[1], 0.42), dk * Math.max(K[2] * 0.9, 0.10));
    const gg = lerp(1.7, 1.15, low) * smoothstep(-5, 2, elD) * clr; U.uSunGlow.value.set(gg, gg * lerp(K[1], K[1] * 0.92, low), gg * K[2]);
    U.uMoonR.value.crossVectors(Y, M).normalize(); U.uMoonU.value.crossVectors(M, U.uMoonR.value); // sağ ve yukarı (bakana göre R ters: ışık da aynı tabanda)
    const cp = -Math.cos(ph) * 0.76 + 0.24, sp = Math.sqrt(Math.max(0, 1 - cp * cp)) * (Math.sin(ph) < 0 ? -1 : 1); U.uMoonLit.value.set(sp * 0.92, -sp * 0.39, cp).normalize();
    const mB = lerp(0.55, 1.7, 1 - day) * smoothstep(-2, 3, moonEl) * (1 - smoothstep(6, 18, elD)) * (1 - 0.8 * storm); U.uMoonCol.value.set(mB, mB * lerp(0.8, 0.95, smoothstep(2, 16, moonEl)), mB * lerp(0.6, 0.86, smoothstep(2, 16, moonEl)));
    U.uStars.value = smoothstep(-3, -11, elD) * (1 - 0.92 * fog) * (1 - over * 0.9) * lerp(1, 0.72, moonUp * lit);
    m4.makeRotationAxis(pole, ((hour + (season + seasonT) * 6) / 24) * TAU); U.uStarM.value.setFromMatrix4(m4);
    if (U.uStars.value > 0.3) {                                              // ara sıra kayan yıldız
      metT += dt / metDur; if (metT >= 1) { metWait -= dt; if (metWait <= 0) { metWait = 9 + rng() * 28; metT = 0; metDur = 0.55 + rng() * 0.6; setDir(metA, (28 + rng() * 34) * DEG, (rng() * 2 - 1) * 1.9); setDir(tmp, 0, rng() * TAU); metV.copy(tmp).multiplyScalar(0.42).addScaledVector(Y, -0.2 - rng() * 0.15); } }
      const h = Math.min(metT, 1), tail = Math.max(0, h - 0.4); U.uMetB.value.copy(tmp.copy(metA).addScaledVector(metV, h).normalize()); U.uMetB.value.w = 1; tmp.copy(metA).addScaledVector(metV, tail).normalize(); U.uMetA.value.set(tmp.x, tmp.y, tmp.z, Math.sin(h * PI) * 2.6);
    } else U.uMetA.value.w = 0;

    // 8) bulutlar
    const dr = dt * 0.0016, wx = wind.x * 0.85 + 0.25, wz = wind.y * 0.85 + 0.12;
    for (let i = 0; i < 4; i++) { const k = -dr * [0.42, 1, 4.6, 0.3][i]; off[i * 2] = (off[i * 2] + wx * k + 1) % 1; off[i * 2 + 1] = (off[i * 2 + 1] + wz * k + 1) % 1; }
    U.uOff0.value.set(off[0], off[1]); U.uOff1.value.set(off[2], off[3]); U.uOff2.value.set(off[4], off[5]); U.uOff3.value.set(off[6], off[7]);
    const cov = Math.max(cloud, storm * 0.98); U.uThr.value = threshold(cov * 0.92) - 2.4 * smoothstep(0.8, 1, cov); U.uSoft.value = lerp(3.4, 2.2, over); U.uSheet.value = over;
    U.uCirrus.value = (0.42 + 0.2 * winter) * (1 - over) * (1 - fog) * smoothstep(0.02, 0.25, cloud + 0.1); U.uShade.value = Math.max(over, storm);
    const cs = elD > -7; U.uCloudDir.value.copy(cs ? S : M); const cd = U.uCloudDir.value, ch = Math.hypot(cd.x, cd.z) || 1, stp = lerp(0.034, 0.016, clamp(cd.y, 0, 1)) * (3 / Q.steps); U.uCloudStep.value.set((cd.x / ch) * stp, (cd.z / ch) * stp);
    if (cs) {                                                               // bulut yüksekte: güneş battıktan sonra da alttan kızarır
      transAt(5.5, S.y + 0.012, T); const m = Math.max(T[0], T[1], 1e-4), ci = 1.12 * smoothstep(-6.5, 1.5, elD) * lerp(1, 1.18, dusk) * (1 - 0.8 * over) * (1 - 0.92 * storm) * (1 - 0.6 * fog);
      const lw = 1 - smoothstep(1, 13, elD), pink = dusk * smoothstep(7, -3, elD) * 0.18, cr = ci * (1 + 0.25 * lw); // alçak güneş: turuncudan pembeye
      U.uCloudLit.value.set(cr, cr * lerp(Math.max((T[1] / m) ** 0.8, 0.27), 0.42, lw * 0.75), cr * (lerp(Math.max((T[2] / m) ** 0.8, 0.10), 0.20, lw * 0.75) + pink));
    } else { const ci = moonI * 0.36 * smoothstep(-7, -11, elD) * (1 - 0.6 * over); U.uCloudLit.value.set(ci * 0.62, ci * 0.8, ci); }
    const cA = lerp(1.12, 0.98, over) * dim, cL = lerp(lerp(0.76, 0.62, over), 0.56, storm), wA = lerp(0.45, 0.75, over); // üst aydınlık, karın gölgeli
    const r0 = lerp(avg[0], aL, wA) * cA, g0 = lerp(avg[1], aL, wA) * cA, b0 = lerp(avg[2], aL * 1.05, wA) * cA; U.uCloudAmb.value.set(r0, g0, b0); U.uCloudLow.value.set(r0 * cL * lerp(1, 0.94, storm), g0 * cL, b0 * cL * 1.06);
    if (flash > 0.05 && flashPrev <= 0.05) setDir(tmp, (12 + rng() * 25) * DEG, (rng() * 2 - 1) * 2.2), U.uFlash.value.set(tmp.x, tmp.y, tmp.z, 0); flashPrev = flash; U.uFlash.value.w = flash;
  }
  function setQuality(q) {
    const n = QUAL[q]; if (!n || n === Q) return; Q = n; mat.defines = defs(n); mat.needsUpdate = true;
    sun.shadow.mapSize.set(n.map, n.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  return { group, sun, hemi, update, setQuality };
}
