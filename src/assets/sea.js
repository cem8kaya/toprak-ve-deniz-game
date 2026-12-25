// DENİZ: "Seascape" dalga oktavları + kıyı çatlağı + köpük + kırılma/soğurma + güneş ve ay parıltısı.
//
// Dalga oktavları (sea_octave / map döngüsü): "Seascape", Alexander Alekseev aka TDM, 2014
//   https://www.shadertoy.com/view/Ms2SD1  Lisans: CC BY-NC-SA 3.0
//   Değişiklikler: tamsayı hash (JS ile birebir), analitik gradyan, ortalaması sıfır, kıyıda ve uzakta sönen genlik.
// Düzlemsel yansıma (eğik kırpma düzlemi): three.js Reflector/Water, MIT, https://github.com/mrdoob/three.js
// Teknik (kod değil): Bruneton, Neyret, Holzschuch 2010 ortalama Fresnel; Evan Wallace WebGL Water kostik/kırılma düzeni.
import * as THREE from 'three';
import { env, pickEnv, FOG_PARS, FOG_UNIFORMS, PAL } from '../shared/env.js';
import { heightAt, coastDist, LIGHTHOUSE, PIER, smoothstep, clamp, lerp, makeRng } from '../shared/layout.js';

export const CREDITS = [
  { name: 'Seascape', author: 'Alexander Alekseev (TDM)', license: 'CC BY-NC-SA 3.0', url: 'https://www.shadertoy.com/view/Ms2SD1', use: { tr: 'Deniz dalgalarının oktavları (uyarlandı)', en: 'Sea wave octaves (adapted)' } },
  { name: 'three.js Reflector / Water', author: 'three.js authors', license: 'MIT', url: 'https://github.com/mrdoob/three.js', use: { tr: 'Sudaki düzlemsel yansıma', en: 'Planar water reflection' } },
  { name: 'Real-time Realistic Ocean Lighting', author: 'E. Bruneton, F. Neyret, N. Holzschuch', license: 'teknik / technique', url: 'https://inria.hal.science/inria-00443630', use: { tr: 'Pürüzlü su yüzeyi için ortalama Fresnel (teknik)', en: 'Mean Fresnel for rough water (technique)' } },
  { name: 'WebGL Water', author: 'Evan Wallace', license: 'MIT', url: 'https://github.com/evanw/webgl-water', use: { tr: 'Kostik ve kırılma düzeni (teknik)', en: 'Caustics and refraction layout (technique)' } },
];

// ---- Dalga sabitleri (GLSL ve JS aynı değerleri kullanır) ----------------
const FREQ = 0.16, LAMBDA0 = Math.PI / FREQ;      // 1. oktav dalga boyu ~19.6 m, her oktav /3.8
const SW_K = 0.70, SW_W = 1.42, TAU = Math.PI * 2; // kıyı dalgası: ~9 m, ~4.4 sn
const HALF = 200;                                  // zemin dokusu -200..200
const QUAL = {
  low: { oct: 3, n: 100, step: 1.0, inner: 14, ground: 256, tex: 256, fancy: 0, ahead: 8 },
  medium: { oct: 4, n: 150, step: 0.7, inner: 18, ground: 256, tex: 256, fancy: 1, ahead: 10 },
  high: { oct: 5, n: 212, step: 0.5, inner: 24, ground: 512, tex: 512, fancy: 2, ahead: 14 },
};

const WAVE_GLSL = /* glsl */`
// ters kenarlı smoothstep GLSL'de tanımsız; kendi sürümümüz her sürücüde aynı
float sst(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
#define smoothstep sst
uniform sampler2D uGround; uniform float uSeaT, uSwT, uAmp, uChop, uMean, uSwell, uRun; uniform vec2 uCenter; uniform vec3 uGrid;
float ih(ivec2 p){ uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; return float(h & 0xffffu) / 65535.0; }
/** x zemin yüksekliği, y kıyı uzaklığı (+kara), zw uzaklığın gradyanı */
vec4 groundAt(vec2 xz){
  vec4 g = textureLod(uGround, xz / ${(HALF * 2).toFixed(1)} + 0.5, 0.0);
  float o = smoothstep(0.0, 30.0, max(abs(xz.x), abs(xz.y)) - ${HALF.toFixed(1)});
  g.x = mix(g.x, -9.0, o); g.y = mix(g.y, -90.0, o); return g;
}
float seaNoise(vec2 p){ vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); ivec2 c = ivec2(i);
  return -1.0 + 2.0 * mix(mix(ih(c), ih(c + ivec2(1, 0)), u.x), mix(ih(c + ivec2(0, 1)), ih(c + ivec2(1, 1)), u.x), u.y); }
// Seascape sea_octave (TDM, CC BY-NC-SA 3.0)
float seaOct(vec2 uv, float ch){
  uv += seaNoise(uv); vec2 s = abs(sin(uv)), f = (1.0 - s) * (s + abs(cos(uv)));
  return pow(1.0 - pow(max(f.x * f.y, 0.002), 0.65), ch);
}
float swWob(vec2 p){ return 1.1 * sin(p.x * 0.083 + p.y * 0.061) + 0.7 * sin(p.x * 0.21 - p.y * 0.17 + 1.7) + 0.35 * sin(p.x * 0.53 + p.y * 0.47 + 0.6); }
float swAmp(float idx){ return 0.68 + 0.32 * sin(idx * 2.4); }
float openFade(float off){ return smoothstep(1.0, 24.0, off) * 0.94 + 0.06 * smoothstep(0.0, 3.0, off); }
float swEnv(float off){ return smoothstep(30.0, 9.0, off) * smoothstep(0.2, 4.0, off); }
float swash(float ph0){ float a = (ph0 - 1.5708) / ${TAU.toFixed(5)}, i = floor(a), u = a - i; return swAmp(i) * smoothstep(0.0, 0.28, u) * (1.0 - smoothstep(0.28, 1.0, u)); }
/** su yüzeyinin y'si; cell: o noktadaki ağ aralığı (ince oktavlar seyrek ağda söner) */
float seaLevel(vec2 xz, vec4 g, float cell){
  float off = -g.y, y = 0.0;
  if (off > 0.0) {
    float fr = ${FREQ.toFixed(3)}, a = 1.0, ch = uChop, lam = ${LAMBDA0.toFixed(4)}, h = 0.0; vec2 uv = vec2(xz.x * 0.75, xz.y);
    for (int i = 0; i < 3; i++) {
      float w = 1.0 - smoothstep(lam * 0.2, lam * 0.45, cell);
      if (w > 0.0) h += a * w * (seaOct((uv + uSeaT) * fr, ch) + seaOct((uv - uSeaT) * fr, ch) - 2.0 * uMean);
      uv = vec2(1.6 * uv.x + 1.2 * uv.y, -1.2 * uv.x + 1.6 * uv.y); fr *= 1.9; a *= 0.22; lam /= 3.8; ch = mix(ch, 1.0, 0.2);
    }
    y += h * uAmp * openFade(off);
  }
  float wob = swWob(xz);
  if (off > 0.0 && off < 30.0) {
    float ph = off * ${SW_K.toFixed(2)} + uSwT + wob, q = 0.5 + 0.5 * sin(ph);
    y += uSwell * swEnv(off) * (q * q * q * swAmp(floor((ph + 1.5708) / ${TAU.toFixed(5)})) - 0.21) * (1.0 - smoothstep(1.8, 4.0, cell));
  }
  y += (1.0 - smoothstep(0.5, 5.0, off)) * (uRun * swash(uSwT + wob) - 0.02);
  return y;
}
float cellAt(vec2 xz){ vec2 d = abs(xz - uCenter); return uGrid.x + uGrid.z * max(max(d.x, d.y) - uGrid.y, 0.0); }
`;

const VERT = /* glsl */`
${WAVE_GLSL}
varying vec3 vWPos; varying float vLevel;
#ifdef PLANAR
uniform mat4 uReflMat; varying vec4 vRefl;
#endif
void main(){
  vec2 xz = position.xz + uCenter; vec4 g = groundAt(xz);
  float y = g.x > 1.2 ? 0.0 : seaLevel(xz, g, cellAt(xz));
  vLevel = y;
  if (g.x < 1.2) y = max(y, g.x + 0.012);          // kıyıda ıslak kumun üstüne serilir
  vWPos = vec3(xz.x, y, xz.y);
  #ifdef PLANAR
  vRefl = uReflMat * vec4(xz.x, 0.0, xz.y, 1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vWPos, 1.0);
}`;

const FRAG = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
${WAVE_GLSL}
${FOG_PARS}
uniform vec3 uKeyDir, uKeyColor, uAmbSky, uZenith, uHorizon, uPlayer; uniform float uRain, uNight, uCloud, uTime, uRough; uniform vec2 uWind;
uniform sampler2D uTex; uniform vec4 uRip[8]; uniform int uRipN; uniform vec3 uSand;
varying vec3 vWPos; varying float vLevel;
#ifdef PLANAR
uniform sampler2D uRefl; uniform float uReflOn; varying vec4 vRefl;
#endif
#define PI 3.14159265

// değer gürültüsü + analitik türev
vec3 seaNoised(vec2 p){ vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f); ivec2 c = ivec2(i);
  float a = ih(c), b = ih(c + ivec2(1, 0)), d = ih(c + ivec2(0, 1)), e = ih(c + ivec2(1, 1)), k1 = b - a, k2 = d - a, k3 = a - b - d + e;
  return vec3(-1.0 + 2.0 * (a + k1 * u.x + k2 * u.y + k3 * u.x * u.y), 2.0 * du * vec2(k1 + k3 * u.y, k2 + k3 * u.x)); }
// seaOct'un değeri (x) ve uv gradyanı (yz)
vec3 seaOctD(vec2 uv, float ch){
  vec3 n = seaNoised(uv); vec2 q = uv + n.x, s = sin(q), c = cos(q), as = abs(s), a = 1.0 - as, b = as + abs(c), f = a * b;
  vec2 ds = sign(s) * c, df = -ds * b + a * (ds - sign(c) * s);
  float P = max(f.x * f.y, 0.002), g = pow(P, 0.65), v = pow(1.0 - g, ch), k = -ch * v / max(1.0 - g, 0.02) * 0.65 * g / max(P, 0.012);
  vec2 dq = vec2(df.x * f.y, f.x * df.y) * k;
  return vec3(v, dq.x * (1.0 + n.y) + dq.y * n.y, dq.x * n.z + dq.y * (1.0 + n.z));
}
vec3 skyRef(vec3 d){
  float h = clamp(d.y, 0.0, 1.0), low = 1.0 - smoothstep(0.08, 0.5, uSunDir.y); vec3 c = mix(uHorizon, uZenith, pow(h, 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  return c + uFogSun * (pow(s, 4.0) * 0.5 + pow(s, 32.0) * 0.9) * low * (1.0 - 0.8 * uCloud) * smoothstep(-0.16, 0.03, uSunDir.y);
}
vec2 rainN(vec2 p, float sc){
  vec2 q = p * sc, i = floor(q), f = q - i - 0.5; ivec2 c = ivec2(i); float tt = uTime * 1.3 + ih(c) * 9.0, u = fract(tt); int n = int(tt);
  vec2 o = (vec2(ih(c + n * 17), ih(c.yx + n * 31)) - 0.5) * 0.45, d = f - o; float r = length(d) + 1e-4, w = r - u * 0.42;
  return d / r * sin(w * 50.0) * smoothstep(0.09, 0.0, abs(w)) * (1.0 - u) * smoothstep(0.5, 0.35, max(abs(f.x), abs(f.y)));
}
float boxD(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }

void main(){
  vec2 xz = vWPos.xz; vec4 g = groundAt(xz); if (g.x > 1.0) discard;
  vec3 rv = vWPos - cameraPosition; float dist = length(rv); vec3 E = rv / dist;
  vec2 dx = dFdx(xz), dy = dFdy(xz); float fA = max(length(dx), length(dy)), fB = min(length(dx), length(dy)), fp = pow(fA, 0.65) * pow(fB, 0.35);
  float off = -g.y, wob = swWob(xz), wind = length(uWind);
  vec4 nz = texture2D(uTex, xz / 23.0 + uSwT * 0.004), nb = texture2D(uTex, xz / 171.0 - uSwT * 0.0011);
  float dw = vLevel - g.x + (nz.b - 0.5) * 0.02 * smoothstep(1.5, 0.0, off);

  // --- normal: Seascape oktavları, analitik gradyan, ayak izine göre söner ---
  vec2 grad = vec2(0.0), r0 = vec2(0.75, 0.0), r1 = vec2(0.0, 1.0); float S = 0.0, sig2 = 0.0010 + 0.0012 * uRain + (0.008 + 0.010 * min(wind, 2.0)) * smoothstep(0.01, 0.4, fp);
  { float fr = ${FREQ.toFixed(3)}, a = 1.0, ch = uChop, lam = ${LAMBDA0.toFixed(4)}, open = openFade(off);
    float gust = mix(0.55, 1.5, smoothstep(0.32, 0.68, nb.b)), det = max(uAmp, 0.2 + 0.14 * min(wind, 2.0)) * gust * smoothstep(0.0, 0.5, dw);
    for (int i = 0; i < SEA_OCT; i++) {
      float A = a * (i < 2 ? uAmp * open : mix(det * 0.7, max(uAmp, det), open)), w = 1.0 - smoothstep(lam * 0.12, lam * 0.42, fp);
      if (w > 0.0) {
        vec2 uv = vec2(dot(r0, xz), dot(r1, xz));
        vec3 o1 = seaOctD((uv + uSeaT) * fr, ch), o2 = seaOctD((uv - uSeaT) * fr, ch); vec2 gg = o1.yz + o2.yz;
        S += a * w * (o1.x + o2.x - 2.0 * uMean); grad += (r0 * gg.x + r1 * gg.y) * (fr * A * w);
      }
      float sl = A * ${FREQ.toFixed(3)} * pow(3.8, float(i)); sig2 += 1.5 * sl * sl * (1.0 - w * w);
      vec2 t0 = 1.6 * r0 + 1.2 * r1; r1 = -1.2 * r0 + 1.6 * r1; r0 = t0; fr *= 1.9; a *= 0.22; lam /= 3.8; ch = mix(ch, 1.0, 0.2);
    } }
  // kıyı dalgası (kabarma) eğimi ve evresi
  float ph = off * ${SW_K.toFixed(2)} + uSwT + wob, env0 = off > 0.0 ? swEnv(off) : 0.0, swI = swAmp(floor((ph + 1.5708) / ${TAU.toFixed(5)}));
  { float q = 0.5 + 0.5 * sin(ph); grad += -g.zw * (uSwell * env0 * swI * 1.5 * q * q * cos(ph) * ${SW_K.toFixed(2)}) * smoothstep(5.0, 2.0, fp); }
  // oyuncu, nesne ve yağmur halkaları
  if (dist < 45.0) {
    for (int i = 0; i < 8; i++) { if (i >= uRipN) break; vec4 r = uRip[i]; vec2 d = xz - r.xy; float l = length(d) + 1e-3, w = l - r.z * 1.15, k = r.w * exp(-r.z * 1.1) * exp(-w * w * 9.0) / (0.6 + l * 0.7);
      grad += d / l * cos(w * 13.0) * k * 0.55; }
    if (uRain > 0.01 && dist < 32.0) grad += (rainN(xz, 2.7) + (SEA_OCT > 3 ? rainN(xz + 5.3, 4.3) : vec2(0.0))) * uRain * 0.75 * smoothstep(32.0, 8.0, dist);
  }
  grad *= smoothstep(0.0, 0.12, dw) * 0.92 + 0.08;
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y)), V = -E; float sig = sqrt(sig2);
  float cv = dot(N, V); if (cv < 0.04) { N = normalize(N + V * (0.04 - cv)); cv = 0.04; }

  // --- yansıma --- (uzakta bakan yüze dönük dalga yüzleri görünür: etkin açı eğim dağılımıyla açılır)
  float sigU = sig * smoothstep(0.02, 0.5, fp); cv = sqrt(cv * cv + 0.8 * sigU * sigU);
  float F = 0.02 + 0.98 * pow(1.0 - min(cv, 1.0), 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));
  vec3 R = reflect(E, N); R.y = abs(R.y) + sig * 0.4 + sigU * 0.7; R = normalize(R); vec3 refl = skyRef(R);
  #ifdef PLANAR
  { vec2 ruv = vRefl.xy / vRefl.w + N.xz * vec2(0.08, 0.13) * (0.45 + 0.55 * smoothstep(2.0, 30.0, dist));
    vec4 rc = texture2D(uRefl, clamp(ruv, 0.002, 0.998)); float a = min(rc.a, 1.0) * uReflOn * (1.0 - smoothstep(110.0, 170.0, dist)) * (1.0 - 0.8 * smoothstep(0.02, 0.15, sigU)); refl = refl * (1.0 - a) + min(rc.rgb, vec3(2.2)) * a; }
  #endif

  // --- güneş / ay parıltısı: Beckmann + uzakta kıpırdayan pullar ---
  vec3 H = normalize(uKeyDir + V); float hv = max(dot(H, V), 0.0), Fh = 0.02 + 0.98 * pow(1.0 - hv, 5.0), spec = 0.0;
  { float ch = max(dot(H, N), 1e-3), c2 = ch * ch, m2 = 2.0 * (sig2 + 0.0011); spec = exp(-(1.0 - c2) / (c2 * m2)) / (PI * m2 * c2 * c2);
    float cs = exp2(floor(log2(max(fB * 2.2, 0.01)))); vec2 gc = vec2(dot(xz, normalize(E.xz + 1e-5)) / max(cs * min(fA / fB, 6.0), 0.02), dot(xz, normalize(vec2(-E.z, E.x) + 1e-5)) / cs);
    ivec2 c = ivec2(floor(gc)); float t = uTime * 2.6 + ih(c) * 7.0; int k = int(t); vec2 rnd = vec2(ih(c + k * 7), ih(c.yx + k * 13 + 91)) + vec2(ih(c + k * 3 + 311), ih(c.yx + k * 5 + 177)) - 1.0;
    vec3 Ng = normalize(N + vec3(rnd.x, 0.0, rnd.y) * sig * 2.3); float c3 = max(dot(H, Ng), 1e-3); c3 *= c3; float mg = 0.006 + sig2 * 0.18;
    float g2 = exp(-(1.0 - c3) / (c3 * mg)) / (PI * mg * c3 * c3) * sin(fract(t) * PI) * 1.5;
    spec = mix(spec, g2, 0.7 * smoothstep(0.015, 0.08, sig)); }
  float glintS = Fh * spec / (4.0 * max(cv, 0.12)) * smoothstep(-0.03, 0.06, uKeyDir.y) * (1.0 - 0.8 * smoothstep(0.55, 1.0, uCloud)); float lowK = 1.0 - smoothstep(0.12, 0.5, uKeyDir.y); glintS = glintS / (1.0 + glintS * mix(0.55, 1.0, lowK * (1.0 - uNight)));
  vec3 glint = uKeyColor * mix(vec3(1.0), vec3(1.0, 0.74, 0.44), lowK * (1.0 - uNight)) * glintS * smoothstep(0.0, 0.15, dw);

  // --- su altı: kırılan ışın, analitik kum, kostik, soğurma ---
  vec3 amb = uAmbSky * 0.45, sunE = uKeyColor * (max(uKeyDir.y, 0.0) / PI); float d1 = max(dw, 0.0);
  vec3 Rr = refract(E, normalize(vec3(N.x * 0.55, N.y, N.z * 0.55)), 0.75); float ry = max(-Rr.y, 0.3);
  vec2 bp = xz + Rr.xz / ry * min(d1, 5.0) * 0.9; float d2 = max(mix(d1, vLevel - groundAt(bp).x, 0.8), 0.0), L = d2 / ry;
  vec4 bt = texture2D(uTex, bp / 31.0), b2 = texture2D(uTex, bp / 7.3 + 0.37);
  float weed = smoothstep(0.5, 0.68, bt.b + (b2.b - 0.5) * 0.3) * smoothstep(1.3, 3.2, d2);
  vec3 bed = uSand * (0.62 + 0.3 * b2.b); bed = mix(bed, vec3(0.035, 0.075, 0.05), weed * 0.8);
  float ca = 1.0;
  #if FANCY > 0
  { vec2 cp = bp + uKeyDir.xz * d2 * 0.5; float t = uTime * 0.035;
    float c1 = texture2D(uTex, cp / 1.9 + vec2(t, t * 0.7)).r, c2 = texture2D(uTex, cp / 2.9 + vec2(-t * 0.8, t * 0.5) + 0.43).r;
    ca = 1.0 + (min(c1, c2) * 3.0 - 0.42) * (1.0 - 0.85 * uCloud) * (0.35 + 0.95 * smoothstep(0.3, 0.7, bt.b)) * smoothstep(0.03, 0.4, d2) * (1.0 - smoothstep(0.9, 4.2, d2)) * smoothstep(0.02, 0.25, uKeyDir.y); }
  #endif
  vec3 kA = vec3(0.50, 0.105, 0.075) + uRough * 0.06, bedC = bed * (sunE * ca * exp(-kA * d2 * 0.6) + amb * exp(-kA * d2 * 0.45));
  vec3 lit = sunE * 0.9 + amb, deepC = mix(vec3(0.012, 0.215, 0.235), vec3(0.005, 0.043, 0.112), smoothstep(0.6, 4.6, d2 + off * 0.028));
  deepC = mix(deepC, vec3(0.030, 0.082, 0.092), max(uRough * 0.75, uCloud * 0.35));
  float turb = 1.0 + 2.0 * smoothstep(30.0, 95.0, off) + uRough * 1.5;
  vec3 water = bedC * exp(-kA * L * turb) + deepC * lit * (1.0 - exp(-vec3(0.34, 0.30, 0.27) * L * turb));
  // dalga tepesinden geçen ışık (SSS)
  float crest = max(S, 0.0) * uAmp * openFade(off) + uSwell * env0 * swI * pow(0.5 + 0.5 * sin(ph - 0.25), 4.0) * 0.8;
  float back = pow(clamp(dot(E, normalize(vec3(uKeyDir.x, 0.12, uKeyDir.z))) * 0.5 + 0.5, 0.0, 1.0), 5.0);
  water += vec3(0.03, 0.30, 0.24) * crest * (sunE * (0.35 + 2.6 * back) + uKeyColor * 0.12 * back + amb * 0.45) * (1.0 - 0.5 * uRough) * smoothstep(0.1, 0.8, d2 + 0.2);

  vec3 col = mix(water, refl, F) + glint;
  float alpha = 1.0 - exp(-d1 * 1.75) * (1.0 - 0.28 * smoothstep(0.0, 0.03, d1)); alpha = 1.0 - (1.0 - alpha) * (1.0 - F) * (1.0 - min(dot(glint, vec3(0.3)), 1.0));

  // --- köpük ---
  vec2 fd = vec2(uSwT * 0.035, uSwT * 0.022); vec4 f1 = texture2D(uTex, xz / 5.7 + fd * 0.35 + N.xz * 0.05), f2 = texture2D(uTex, xz / 14.3 - fd * 0.2 + 0.31);
  float lace = f1.g * 0.62 + f2.g * 0.28 + f1.a * 0.16, foam = 0.0, calm = 1.0 - uRough;
  if (off < 34.0) {
    float u0 = (uSwT + wob - 1.5708) / ${TAU.toFixed(5)}, sw = fract(u0), idx = floor(u0), breath = swAmp(idx), pulse = smoothstep(0.0, 0.14, sw) * (1.0 - smoothstep(0.14, 0.96, sw));
    // çatlayan tepe: önü keskin, arkası dantel
    float ps = fract((ph - 1.05 + (nz.b - 0.5) * 1.1 + (f1.b - 0.5) * 0.5) / ${TAU.toFixed(5)}), brk = env0 * smoothstep(mix(9.0, 17.0, uRough), mix(3.5, 9.0, uRough), off + (nz.b - 0.5) * 7.0) * swI;
    float body = smoothstep(0.0, 0.05, ps) * exp(-ps * mix(7.5, 3.6, uRough)); foam += brk * body * (0.55 + 1.15 * smoothstep(0.25, 0.75, f2.b));
    // yalayan dil: ön çizgi + geride kalan dantel
    float edge = smoothstep(0.0, 0.006, dw) * (1.0 - smoothstep(0.012, 0.05 + 0.05 * uRough, dw)); foam += edge * (0.72 + 0.35 * nz.a) * step(-1.0, -off);
    float edgeW = smoothstep(0.0, 0.01, dw) * (1.0 - smoothstep(0.02, 0.1, dw)); foam += edgeW * 0.5 * smoothstep(-0.5, 3.0, off);
    foam += smoothstep(4.5, 0.0, off) * smoothstep(0.0, 0.02, dw) * (0.17 + 0.42 * breath * pulse);
    // iskele ayakları çevresi
    float pd = boxD(xz - vec2(${PIER.x.toFixed(2)}, ${((PIER.z0 + PIER.z1) / 2).toFixed(2)}), vec2(${(PIER.w / 2 - 0.15).toFixed(2)}, ${((PIER.z1 - PIER.z0) / 2 - 0.2).toFixed(2)}));
    float leg = abs(fract((xz.y - ${PIER.z1.toFixed(1)} + 0.3) / 3.0 + 0.5) - 0.5) * 3.0, lr = length(vec2(abs(xz.x - ${PIER.x.toFixed(2)}) - ${(PIER.w / 2 - 0.15).toFixed(2)}, leg));
    foam += smoothstep(0.2, 0.6, dw) * step(pd, 1.2) * (smoothstep(0.55, 0.12, lr + (nz.a - 0.5) * 0.25) * (0.62 + 0.3 * sin(ph)) + smoothstep(0.7, 0.0, abs(pd)) * 0.22 * (0.5 + uRough));
  }
  // fener adacığı: derinliğe bağlı halka
  { float il = length(xz - vec2(${LIGHTHOUSE.x.toFixed(1)}, ${LIGHTHOUSE.z.toFixed(1)})); if (il < 30.0) foam += smoothstep(1.7, 0.1, dw) * (0.42 + 0.4 * uRough) * (0.75 + 0.35 * sin(ph)); }
  // oyuncunun bacakları
  { float pl = length(xz - uPlayer.xz); if (pl < 1.2 && uPlayer.y < 0.05) foam += smoothstep(0.16, 0.0, abs(pl - 0.36 - 0.06 * sin(uTime * 3.0))) * 0.5 * smoothstep(0.05, 0.2, dw); }
  // fırtınada tepelerde beyaz köpük ve rüzgâr çizgileri
  float wc = smoothstep(0.28, 0.85, uRough);
  if (wc > 0.0) { float s0 = S + (f2.b - 0.5) * 0.9 + (nb.b - 0.5) * 0.8; foam += wc * openFade(off) * (smoothstep(0.62, 1.5, s0) * 0.95 + smoothstep(0.1, 1.0, s0) * 0.24);
    vec2 wd = normalize(uWind + 1e-4); vec2 sp = vec2(dot(xz, wd) / 46.0, dot(xz, vec2(-wd.y, wd.x)) / 7.0); foam += wc * smoothstep(0.56, 0.8, texture2D(uTex, sp).b) * 0.22 * openFade(off); }
  foam = clamp(foam, 0.0, 1.15); float ft = smoothstep(1.02 - foam, 1.32 - foam, lace + 0.12) * smoothstep(0.02, 0.2, foam);
  ft = mix(ft, foam * foam * 0.6, smoothstep(0.25, 1.6, fA)) * smoothstep(0.0, 0.008, dw);
  vec3 foamC = vec3(0.86, 0.9, 0.9) * (uKeyColor / PI * (0.35 + 0.65 * max(dot(N, uKeyDir), 0.0)) * smoothstep(-0.05, 0.1, uKeyDir.y) + uAmbSky * 0.42) * (0.72 + 0.36 * lace);
  col = mix(col, foamC, ft * 0.94); alpha = mix(alpha, 1.0, ft * 0.94);

  // --- ıslak kum şeridi ---
  if (dw < 0.03) {
    float top = uRun * 1.02 + 0.015 + (nz.b - 0.5) * 0.07, sw = fract((uSwT + wob - 1.5708) / ${TAU.toFixed(5)}), wetT = smoothstep(0.0, 0.2, sw) * (1.0 - smoothstep(0.3, 1.0, sw)), wet = smoothstep(top, top - 0.022, g.x) * smoothstep(-3.0, 0.0, -abs(min(off, 0.0)) + 1.5);
    float Fs = 0.03 + 0.75 * pow(1.0 - max(V.y, 0.0), 5.0), shine = Fs * wet * mix(0.35, 1.0, wetT); vec3 Rs = vec3(E.x, abs(E.y) + 0.02, E.z);
    float a = wet * 0.42; vec3 wc2 = uSand * vec3(0.30, 0.25, 0.2) * lit; float aa = 1.0 - (1.0 - a) * (1.0 - shine);
    wc2 = mix(wc2, skyRef(normalize(Rs)), clamp(shine / max(aa, 1e-3), 0.0, 1.0));
    float line = smoothstep(0.011, 0.0, abs(g.x - top + 0.016)) * smoothstep(0.42, 0.7, lace + 0.06) * (0.25 + 0.75 * wetT) * 0.75; // geride kalan köpük çizgisi
    wc2 = mix(wc2, foamC, line); aa = mix(aa, 1.0, line);
    float k = smoothstep(0.012, -0.004, dw) * (1.0 - ft); col = mix(col, wc2, k); alpha = mix(alpha, aa, k);
  }
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(farmFog(col, vWPos), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;

// ---- Dokular ------------------------------------------------------------
/** R: kostik ağ, G: köpük danteli, B: bulutsu gürültü, A: ince benek. Döşenebilir. */
function makeNoiseTex(size) {
  const rng = makeRng(4711), d = new Uint8Array(size * size * 4);
  const cells = (n) => { const a = new Float32Array(n * n * 2); for (let i = 0; i < a.length; i++) a[i] = rng(); return { n, a }; };
  const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rng(); return { n, a }; };
  const vn = ({ n, a }, u, v) => { const x = (u - Math.floor(u)) * n, y = (v - Math.floor(v)) * n, ix = Math.floor(x) % n, iy = Math.floor(y) % n, fx = x - Math.floor(x), fy = y - Math.floor(y), sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), jx = (ix + 1) % n, jy = (iy + 1) % n;
    return lerp(lerp(a[iy * n + ix], a[iy * n + jx], sx), lerp(a[jy * n + ix], a[jy * n + jx], sx), sy); };
  let F1 = 0, F2 = 0;
  const worley = ({ n, a }, u, v) => { const x = (u - Math.floor(u)) * n, y = (v - Math.floor(v)) * n, ix = Math.floor(x), iy = Math.floor(y); F1 = F2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (((iy + j + n) % n) * n + ((ix + i + n) % n)) * 2, px = ix + i + a[k] - x, py = iy + j + a[k + 1] - y, q = px * px + py * py; if (q < F1) { F2 = F1; F1 = q; } else if (q < F2) F2 = q; }
    F1 = Math.sqrt(F1); F2 = Math.sqrt(F2); };
  const c1 = cells(6), c2 = cells(9), c3 = cells(21), n1 = lat(5), n2 = lat(11), n3 = lat(23), n4 = lat(47), n5 = lat(96), wx = lat(8), wy = lat(8);
  for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k += 4) {
    const u = i / size, v = j / size, ax = (vn(wx, u, v) - 0.5) * 0.12, ay = (vn(wy, u, v) - 0.5) * 0.12, s = vn(n4, u, v), h = vn(n5, u, v);
    worley(c1, u + ax * 0.8, v + ay * 0.8); const w = 1 - Math.min(1, (F2 - F1) * 1.55); d[k] = 255 * w * w * w * w;
    worley(c2, u + ax, v + ay); const e1 = 1 - clamp((F2 - F1) / 0.42, 0, 1); worley(c3, u + ax, v + ay); const e2 = 1 - clamp((F2 - F1) / 0.55, 0, 1);
    d[k + 1] = 255 * clamp(Math.max(e1 * 0.95, e2 * 0.72) * (0.72 + 0.5 * s) + (h - 0.5) * 0.16, 0, 1);
    d[k + 2] = 255 * clamp((vn(n1, u, v) * 0.5 + vn(n2, u, v) * 0.27 + vn(n3, u, v) * 0.15 + s * 0.08 - 0.5) * 1.35 + 0.5, 0, 1);
    d[k + 3] = 255 * clamp(h * 0.6 + s * 0.4, 0, 1);
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** Kıyıya işaretli uzaklık, fener adacığı dahil (+ kara). */
function shoreDist(x, z) { return Math.max(coastDist(x, z), 16.4 - Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z)); }

function makeGround(n) {
  const f = new Float32Array(n * n * 4), h16 = new Uint16Array(n * n * 4), px = (HALF * 2) / n;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const x = (i + 0.5) * px - HALF, z = (j + 0.5) * px - HALF, s = shoreDist(x, z); f[k] = s > 26 ? 5 : heightAt(x, z); f[k + 1] = s;
  }
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const at = (a, b) => f[(clamp(b, 0, n - 1) * n + clamp(a, 0, n - 1)) * 4 + 1], gx = at(i + 1, j) - at(i - 1, j), gz = at(i, j + 1) - at(i, j - 1), l = Math.hypot(gx, gz) || 1; f[k + 2] = gx / l; f[k + 3] = gz / l;
  }
  for (let k = 0; k < f.length; k++) h16[k] = THREE.DataUtils.toHalfFloat(f[k]);
  const t = new THREE.DataTexture(h16, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return { tex: t, data: f, n };
}

/** Ortası sık, dışa doğru geometrik seyrekleşen tek ağ (yarıçap ~900 m). */
function makeGrid({ n, step, inner }) {
  const half = n / 2, ni = Math.round(inner / step), no = half - ni; let lo = 1.01, hi = 1.5;
  const reach = (r) => step * r * (Math.pow(r, no) - 1) / (r - 1);
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (reach(m) > 900 - inner) hi = m; else lo = m; }
  const ax = new Float32Array(n + 1); for (let i = 0; i <= half; i++) { const v = i <= ni ? i * step : inner + reachK(i - ni); ax[half + i] = v; ax[half - i] = -v; }
  function reachK(k) { return step * lo * (Math.pow(lo, k) - 1) / (lo - 1); }
  const pos = new Float32Array((n + 1) * (n + 1) * 3), idx = new Uint32Array(n * n * 6);
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k += 3) { pos[k] = ax[i]; pos[k + 2] = ax[j]; }
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 6) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, e = c + 1, sw = (i < half) === (j < half);
    if (sw) idx.set([a, c, e, a, e, b], k); else idx.set([a, c, b, b, c, e], k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return { geo: g, grid: [step, inner, lo - 1] };
}

// ---- JS eşleniği (köşe shader'ıyla aynı) ---------------------------------
const ih = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h & 0xffff) / 65535; };
function seaNoise(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return -1 + 2 * lerp(lerp(ih(i, j), ih(i + 1, j), u), lerp(ih(i, j + 1), ih(i + 1, j + 1), u), v); }
const fold = (t) => { const s = Math.abs(Math.sin(t)); return (1 - s) * (s + Math.abs(Math.cos(t))); };
function seaOct(x, y, ch) { const n = seaNoise(x, y); return Math.pow(1 - Math.pow(Math.max(fold(x + n) * fold(y + n), 0.002), 0.65), ch); }
const swAmp = (i) => 0.68 + 0.32 * Math.sin(i * 2.4);
const MEAN_CH = [2.5, 3, 3.5, 4, 4.5, 5], MEAN_V = [0.5325, 0.5033, 0.4713, 0.4457, 0.4257, 0.4039];
const meanOf = (ch) => { const t = clamp((ch - 2.5) / 0.5, 0, 4.999), i = Math.floor(t); return lerp(MEAN_V[i], MEAN_V[i + 1], t - i); };

export function createSea(ctx) {
  const { camera } = ctx; let q = QUAL[ctx.quality] ? ctx.quality : 'medium', Q = QUAL[q], T = 0;
  const group = new THREE.Group(); group.name = 'sea';
  let ground = makeGround(Q.ground);
  const rip = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 99, 0)), ripBorn = new Float64Array(8).fill(-99), ripPow = new Float32Array(8);
  const U = {
    ...pickEnv('uTime', 'uKeyDir', 'uKeyColor', 'uAmbSky', 'uZenith', 'uHorizon', 'uPlayer', 'uRain', 'uNight', 'uCloud', 'uWind', ...FOG_UNIFORMS),
    uGround: { value: ground.tex }, uTex: { value: makeNoiseTex(Q.tex) }, uSeaT: { value: 1 }, uSwT: { value: 0 }, uAmp: { value: 0.13 }, uChop: { value: 3.2 }, uMean: { value: 0.47 }, uSwell: { value: 0.12 }, uRun: { value: 0.1 }, uRough: { value: 0 },
    uCenter: { value: new THREE.Vector2() }, uGrid: { value: new THREE.Vector3() }, uRip: { value: rip }, uRipN: { value: 0 }, uSand: { value: new THREE.Color(PAL.sand) },
    uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true, premultipliedAlpha: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.name = 'sea-surface'; mesh.frustumCulled = false; mesh.renderOrder = -10; group.add(mesh); // saydamların en önünde çizilir

  // --- düzlemsel yansıma (yalnız high) ---
  let rt = null, frame = 0, skyRefd = null; const vcam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), cplane = new THREE.Vector4(), qv = new THREE.Vector4(), up = new THREE.Vector3(0, 1, 0), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), cc = new THREE.Color(), size = new THREE.Vector2();
  function setQuality(nq) {
    if (!QUAL[nq]) return; q = nq; Q = QUAL[q];
    const g = makeGrid(Q); mesh.geometry.dispose(); mesh.geometry = g.geo; U.uGrid.value.fromArray(g.grid);
    if (ground.n !== Q.ground) { ground.tex.dispose(); ground = makeGround(Q.ground); U.uGround.value = ground.tex; }
    if (U.uTex.value.image.width !== Q.tex) { U.uTex.value.dispose(); U.uTex.value = makeNoiseTex(Q.tex); }
    U.uTex.value.anisotropy = q === 'low' ? 2 : 8;
    mat.defines = { SEA_OCT: Q.oct, FANCY: Q.fancy }; if (q === 'high') mat.defines.PLANAR = 1; mat.needsUpdate = true;
    if (q !== 'high' && rt) { rt.dispose(); rt = null; U.uRefl.value = null; U.uReflOn.value = 0; }
  }
  setQuality(q);

  /** Çeyrek çözünürlük, iki karede bir. Çizimden önce çağrılır. */
  function beforeRender(renderer, scene, cam) {
    if (q !== 'high' || (frame++ & 1 && U.uReflOn.value)) return;
    renderer.getDrawingBufferSize(size); const w = Math.max(64, Math.round(size.x / 4)), h = Math.max(64, Math.round(size.y / 4));
    if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 }); rt.texture.generateMipmaps = false; U.uRefl.value = rt.texture; } else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    // kamerayı y=0 düzleminde aynala
    cam.updateMatrixWorld(); v0.setFromMatrixPosition(cam.matrixWorld); if (v0.y < 0.1) return;
    v1.set(0, 0, -1).transformDirection(cam.matrixWorld); vcam.position.set(v0.x, -v0.y, v0.z); 
    vcam.up.set(0, 1, 0).transformDirection(cam.matrixWorld).reflect(up); v1.y = -v1.y; v1.add(vcam.position); vcam.lookAt(v1);
    vcam.near = cam.near; vcam.far = 220; vcam.fov = cam.fov; vcam.aspect = cam.aspect; vcam.zoom = cam.zoom; vcam.layers.mask = cam.layers.mask; vcam.updateProjectionMatrix(); vcam.updateMatrixWorld(); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();
    U.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    // eğik yakın düzlem (Lengyel; three.js Reflector'daki gibi): su altını kırp
    plane.setFromNormalAndCoplanarPoint(up, v1.set(0, 0.02, 0)).applyMatrix4(vcam.matrixWorldInverse); cplane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const e = vcam.projectionMatrix.elements;
    qv.set((Math.sign(cplane.x) + e[8]) / e[0], (Math.sign(cplane.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cplane.multiplyScalar(2 / cplane.dot(qv));
    e[2] = cplane.x; e[6] = cplane.y; e[10] = cplane.z + 1; e[14] = cplane.w;
    const oldRT = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate, bg = scene.background, a = renderer.getClearAlpha(), vis = group.visible, ac = renderer.autoClear; renderer.getClearColor(cc);
    group.visible = false; scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    // gece yıldızlar çeyrek çözünürlükte lekeye döner: kubbeyi gizle, analitik gök kalsın
    if (!skyRefd) skyRefd = scene.getObjectByName('sky') || null; const hideSky = skyRefd && env.uNight.value > 0.5 && skyRefd.visible; if (hideSky) skyRefd.visible = false;
    renderer.setRenderTarget(rt); renderer.render(scene, vcam); if (hideSky) skyRefd.visible = true;
    renderer.setRenderTarget(oldRT); renderer.setClearColor(cc, a); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh; scene.background = bg; group.visible = vis; U.uReflOn.value = 1;
  }

  // --- zemin dokusunu CPU'da aynı biçimde (çift doğrusal) oku ---
  let gH = 0, gS = 0;
  function sample(x, z) {
    const n = ground.n, D = ground.data, u = clamp((x / (HALF * 2) + 0.5) * n - 0.5, 0, n - 1.001), v = clamp((z / (HALF * 2) + 0.5) * n - 0.5, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = (j * n + i) * 4, m = k + n * 4;
    gH = lerp(lerp(D[k], D[k + 4], a), lerp(D[m], D[m + 4], a), b); gS = lerp(lerp(D[k + 1], D[k + 5], a), lerp(D[m + 1], D[m + 5], a), b);
    const o = smoothstep(0, 30, Math.max(Math.abs(x), Math.abs(z)) - HALF); gH = lerp(gH, -9, o); gS = lerp(gS, -90, o);
  }
  function waveAt(x, z) {
    sample(x, z); const off = -gS, t = U.uSeaT.value, st = U.uSwT.value, c = U.uCenter.value, G = U.uGrid.value, cell = G.x + G.z * Math.max(Math.max(Math.abs(x - c.x), Math.abs(z - c.y)) - G.y, 0); let y = 0;
    if (off > 0) {
      let fr = FREQ, a = 1, ch = U.uChop.value, lam = LAMBDA0, h = 0, ux = x * 0.75, uy = z;
      for (let i = 0; i < 3; i++) {
        const w = 1 - smoothstep(lam * 0.2, lam * 0.45, cell);
        if (w > 0) h += a * w * (seaOct((ux + t) * fr, (uy + t) * fr, ch) + seaOct((ux - t) * fr, (uy - t) * fr, ch) - 2 * U.uMean.value);
        const nx = 1.6 * ux + 1.2 * uy; uy = -1.2 * ux + 1.6 * uy; ux = nx; fr *= 1.9; a *= 0.22; lam /= 3.8; ch = lerp(ch, 1, 0.2);
      }
      y += h * U.uAmp.value * (smoothstep(1, 24, off) * 0.94 + 0.06 * smoothstep(0, 3, off));
    }
    const wob = 1.1 * Math.sin(x * 0.083 + z * 0.061) + 0.7 * Math.sin(x * 0.21 - z * 0.17 + 1.7) + 0.35 * Math.sin(x * 0.53 + z * 0.47 + 0.6);
    if (off > 0 && off < 30) { const ph = off * SW_K + st + wob, s = 0.5 + 0.5 * Math.sin(ph); y += U.uSwell.value * smoothstep(30, 9, off) * smoothstep(0.2, 4, off) * (s * s * s * swAmp(Math.floor((ph + 1.5708) / TAU)) - 0.21) * (1 - smoothstep(1.8, 4, cell)); }
    const A = (st + wob - 1.5708) / TAU, i = Math.floor(A), u = A - i; y += (1 - smoothstep(0.5, 5, off)) * (U.uRun.value * swAmp(i) * smoothstep(0, 0.28, u) * (1 - smoothstep(0.28, 1, u)) - 0.02);
    return y;
  }

  let ripI = 0; function ripple(x, z, p = 1) { rip[ripI].set(x, z, 0, 0); ripBorn[ripI] = T; ripPow[ripI] = p; ripI = (ripI + 1) & 7; }
  let px = 1e9, pz = 1e9, pT = 0;
  function update(dt, { rough = 0 } = {}) {
    T += dt; const r = clamp(rough, 0, 1);
    U.uRough.value = r; U.uSeaT.value += dt * (0.8 + 0.75 * r); U.uSwT.value += dt * SW_W; U.uAmp.value = lerp(0.13, 0.95, Math.pow(r, 1.15)); U.uChop.value = lerp(3.0, 4.6, r); U.uMean.value = meanOf(U.uChop.value); U.uSwell.value = lerp(0.15, 0.5, r); U.uRun.value = lerp(0.1, 0.24, r);
    // ağı bakış yönüne kaydır, ızgaraya oturt
    if (camera) { const e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], s = Q.step; U.uCenter.value.set(Math.round((e[12] + fx * Q.ahead) / s) * s, Math.round((e[14] + fz * Q.ahead) / s) * s); }
    // sudaki oyuncu halkaları
    const p = env.uPlayer.value; pT -= dt;
    if (p.y < 0.05 && pT <= 0) { sample(p.x, p.z); if (gH < -0.08) { const mv = Math.hypot(p.x - px, p.z - pz) > 0.08; ripple(p.x, p.z, mv ? 0.55 : 0.18); pT = mv ? 0.42 : 1.7; px = p.x; pz = p.z; } else pT = 0.3; }
    let n = 0; for (let i = 0; i < 8; i++) { const a = T - ripBorn[i]; rip[i].z = a; rip[i].w = a < 5 ? ripPow[i] : 0; if (a < 5) n = i + 1; } U.uRipN.value = n;
  }
  return { group, mesh, uniforms: U, waveGLSL: WAVE_GLSL, update, waveAt, ripple, setQuality, beforeRender };
}
