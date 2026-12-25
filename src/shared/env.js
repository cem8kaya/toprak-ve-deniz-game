// Ortak çevre uniform'ları, sis, malzeme fabrikası ve geometri yardımcıları.
// Her shader AYNI uniform nesnelerini referansla kullanır; gökyüzü sistemi günceller.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });
const C = (r, g, b) => ({ value: new THREE.Color(r, g, b) });
const F = (v) => ({ value: v });

export const env = {
  uTime: F(0),                     // sn, gerçek zaman (animasyon)
  uSunDir: V3(0.45, 0.62, 0.64),   // güneşe doğru birim vektör (ufkun altına inebilir)
  uMoonDir: V3(-0.45, 0.5, -0.4),
  uKeyDir: V3(0.45, 0.62, 0.64),   // o an sahneyi aydınlatan ana ışık (gündüz güneş, gece ay)
  uKeyColor: C(3.0, 2.8, 2.4),     // ana ışık rengi*şiddeti (lineer HDR)
  uAmbSky: C(0.55, 0.68, 0.85),    // yarımküre ışığı üst (lineer)
  uAmbGround: C(0.28, 0.25, 0.2),
  uZenith: C(0.12, 0.3, 0.62),     // gök tepe rengi (su yansıması için)
  uHorizon: C(0.62, 0.74, 0.85),   // ufuk rengi
  uFogColor: C(0.62, 0.74, 0.85),
  uFogSun: C(1.0, 0.86, 0.62),     // güneşe bakarken sis rengi
  uFogDensity: F(0.0032),          // mesafe sisi (açık havada ~0.0028, yoğun sis ~0.03)
  uFogGround: F(0.0),              // yer sisi yoğunluğu (sabah ~0.02, sis ~0.08)
  uFogFalloff: F(0.35),            // yer sisinin yükseklikle azalması
  uWind: { value: new THREE.Vector2(0.8, 0.25) },  // yön*şiddet; şiddet 0 sakin, 1 rüzgârlı, 2+ fırtına
  uWet: F(0),                      // yüzey ıslaklığı 0..1
  uSnow: F(0),                     // yerdeki kar 0..1
  uRain: F(0),                     // o anki yağmur 0..1
  uSeason: F(0),                   // 0 ilkbahar .. 3 kış, kesirli: mevsim içi ilerleme (0..4)
  uDry: F(0),                      // kuraklık/sararma 0..1
  uNight: F(0),                    // 0 gündüz .. 1 gece
  uCloud: F(0.25),                 // bulutluluk 0..1
  uPlayer: V3(0, 0, 0),            // oyuncu dünya konumu (çim ezilmesi vb.)
};

/** iq "fog" makalesindeki mesafe + analitik yükseklik sisi. https://iquilezles.org/articles/fog/ */
export const FOG_PARS = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uFogColor; uniform vec3 uFogSun;
uniform float uFogDensity; uniform float uFogGround; uniform float uFogFalloff;
vec3 farmFog(vec3 col, vec3 wp){
  vec3 rv = wp - cameraPosition; float t = length(rv); vec3 rd = rv / max(t, 1e-4);
  float sunAmt = pow(max(dot(rd, uSunDir), 0.0), 8.0);
  vec3 fc = mix(uFogColor, uFogSun, sunAmt * 0.75);
  float fd = 1.0 - exp(-pow(t * uFogDensity, 1.5));
  float ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y;
  float fh = uFogGround * exp(-max(cameraPosition.y, 0.0) * uFogFalloff) * (1.0 - exp(clamp(-t * ry * uFogFalloff, -40.0, 40.0))) / (ry * uFogFalloff);
  float f = 1.0 - (1.0 - fd) * exp(-max(fh, 0.0));
  return mix(col, fc, clamp(f, 0.0, 1.0));
}`;
export const FOG_UNIFORMS = ['uSunDir', 'uFogColor', 'uFogSun', 'uFogDensity', 'uFogGround', 'uFogFalloff'];

/** Dave Hoskins "Hash without Sine" (MIT, shadertoy 4djSRW) + değer gürültüsü + fbm */
export const NOISE_GLSL = /* glsl */`
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y); }
float fbm3(vec2 p){ float a = .5, s = 0.; for(int i = 0; i < 3; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s / .875; }
float fbm5(vec2 p){ float a = .5, s = 0.; for(int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s / .96875; }
`;

/** ShaderMaterial için: { uniforms: { ...pickEnv('uTime','uKeyDir', ...FOG_UNIFORMS), uMine:{value:1} } } */
export const pickEnv = (...names) => Object.fromEntries(names.map((n) => { if (!env[n]) throw new Error('env uniform yok: ' + n); return [n, env[n]]; }));

/**
 * Bütün opak nesneler bunu kullanır. MeshStandardMaterial + ortak sis + kar örtüsü + ıslaklık + (isteğe bağlı) rüzgâr.
 * opts: { wind: 0..1 (geometride 'aSway' float özniteliği gerekir; 0 kök, 1 uç), snow: 0..1 (varsayılan 1), wet: true,
 *         extend(shader){}  // ek onBeforeCompile, key: 'benzersiz' ile birlikte }
 * Fragment içinde hazır: vWPos (dünya konumu), vWNrm (dünya normali), bütün env uniform'ları bildirilmiş.
 */
export function farmMaterial(params = {}, opts = {}) {
  const { wind = 0, snow = 1, wet = true, extend = null, key = '' } = opts;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...params });
  mat.fog = false;
  mat.onBeforeCompile = (sh) => {
    for (const k in env) sh.uniforms[k] = env[k];
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos; varying vec3 vWNrm; uniform float uTime; uniform vec2 uWind;
${wind ? 'attribute float aSway;' : ''}`)
      .replace('#include <project_vertex>', `
#ifdef USE_INSTANCING
  mat4 fmM = modelMatrix * instanceMatrix;
#else
  mat4 fmM = modelMatrix;
#endif
${wind ? `
  { vec3 wp0 = (fmM * vec4(transformed, 1.0)).xyz; float ws = length(uWind);
    float ph = dot(wp0.xz, vec2(0.35, 0.27));
    float g = sin(uTime * (1.1 + ws * 0.5) + ph) * 0.6 + sin(uTime * 2.7 + ph * 2.3) * 0.25 + 0.35;
    float flt = sin(uTime * 6.0 + wp0.x * 5.0 + wp0.z * 4.0) * 0.12;
    vec3 off = vec3(uWind.x, 0.0, uWind.y) * (g + flt) * aSway * ${Number(wind).toFixed(3)} * 0.35;
    off.y = -dot(off.xz, off.xz) * 0.35;
    transformed += (inverse(mat3(fmM)) * off); }` : ''}
#include <project_vertex>
  vWPos = (fmM * vec4(transformed, 1.0)).xyz;
  vWNrm = normalize(mat3(fmM) * objectNormal);`);
    const decl = Object.keys(env).filter((k) => !FOG_UNIFORMS.includes(k)).map((k) => {
      const v = env[k].value;
      return `uniform ${typeof v === 'number' ? 'float' : v.isVector2 ? 'vec2' : 'vec3'} ${k};`;
    }).join('\n');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos; varying vec3 vWNrm;
${decl}
${FOG_PARS}
${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float fmSnow = 0.0;
${snow ? `  { float up = smoothstep(0.35, 0.8, normalize(vWNrm).y * (gl_FrontFacing ? 1.0 : -1.0));
    float n = vnoise(vWPos.xz * 1.7) * 0.6 + vnoise(vWPos.xz * 6.0) * 0.4;
    fmSnow = up * smoothstep(1.0 - uSnow * 1.15, 1.25 - uSnow * 1.15, n + 0.15) * step(0.001, uSnow) * ${Number(snow).toFixed(2)};
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), fmSnow); }` : ''}
${wet ? '  diffuseColor.rgb *= mix(1.0, 0.62, uWet * (1.0 - fmSnow));' : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
${wet ? '  roughnessFactor = mix(roughnessFactor, 0.32, uWet * 0.7 * (1.0 - fmSnow));' : ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  gl_FragColor.rgb = farmFog(gl_FragColor.rgb, vWPos);`)
      .replace('#include <fog_fragment>', '');
    if (extend) extend(sh);
  };
  mat.customProgramCacheKey = () => `farm|${wind}|${snow}|${wet}|${key}|${extend ? extend.toString().length : 0}`;
  return mat;
}

// ---- Geometri yardımcıları ------------------------------------------------
const _c = new THREE.Color();
/** Geometriye tek renk (vertexColors) yazar; color: hex | (x,y,z)=>hex|Color. Dönüş: aynı geometri (index'siz, uv'siz). */
export function paint(geo, color) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = typeof color === 'function' ? color(p.getX(i), p.getY(i), p.getZ(i)) : color;
    _c.set(c); a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aSway'].includes(n)) g.deleteAttribute(n);
  return g;
}
/** Parça: geometriyi boya + taşı. xf: {p:[x,y,z], r:[x,y,z], s:sayı|[x,y,z]} */
export function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) {
  const g = paint(geo, color), m = new THREE.Matrix4();
  const sc = Array.isArray(s) ? s : [s, s, s];
  m.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...sc));
  g.applyMatrix4(m); return g;
}
/** aSway özniteliği: fn(x,y,z)->0..1 */
export function sway(geo, fn) {
  const p = geo.attributes.position, a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) a[i] = fn(p.getX(i), p.getY(i), p.getZ(i));
  geo.setAttribute('aSway', new THREE.BufferAttribute(a, 1)); return geo;
}
/** Parçaları tek geometride birleştirir (tek draw call). aSway biri varsa hepsine 0 eklenir. */
export function merge(parts) {
  const has = parts.some((g) => g.attributes.aSway);
  const list = parts.map((g) => { const q = g.index ? g.toNonIndexed() : g; if (has && !q.attributes.aSway) sway(q, () => 0); if (q.attributes.uv) q.deleteAttribute('uv'); return q; });
  const out = mergeGeometries(list, false);
  if (!out) throw new Error('merge: öznitelikler uyuşmuyor'); return out;
}

/** Ortak renk paleti (sRGB hex): sıcak, güneşte solmuş Ege köyü. */
export const PAL = {
  soilDry: 0x8a6242, soilWet: 0x4a3222, sand: 0xe2cf9f, sandWet: 0xa8916a, grass: 0x7da04a, grassDry: 0xc2ad5e, grassDark: 0x55783a, rock: 0x8d8a80,
  whitewash: 0xf3ecdc, stone: 0xb5a78e, stoneDark: 0x8f8370, roof: 0xb8593a, roofDark: 0x8f412b, wood: 0x9a6f45, woodDark: 0x5f412a, woodGrey: 0x9b8f7e, iron: 0x4b4f55, rope: 0xc7a96b,
  shutter: 0x2f6f8f, door: 0x2b5f7c, cloth: 0xb23a3a, skin: 0xd9a066, linen: 0xe7dcc3, denim: 0x46607c, straw: 0xdcbc6a, leaf: 0x5d8a3a, leafOlive: 0x8a9a6b, leafPine: 0x3f6440, bark: 0x6e5440,
};
/** Karakter ve yapılar için ortak ctx tipi: { THREE, env, quality:'low'|'medium'|'high', scene } */
