// Son-işlem: low = doğrudan çizim; medium = HDR hedef + bloom + tek son geçiş; high = + güneş huzmesi + uzak bulanıklık.
import * as THREE from 'three';
import { env, pickEnv, NOISE_GLSL } from '../shared/env.js';

export const CREDITS = [
  { name: 'Volumetric Light Scattering as a Post-Process (teknik / technique)', author: 'Kenny Mitchell, GPU Gems 3', license: 'teknik / technique', url: 'https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process', use: { tr: 'Güneş huzmeleri', en: 'Sun shafts' } },
  { name: 'Next Generation Post Processing in Call of Duty: AW (teknik / technique)', author: 'Jorge Jimenez', license: 'teknik / technique', url: 'https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/', use: { tr: 'Işık taşması (bloom) zinciri ve titreme deseni', en: 'Bloom chain and dither pattern' } },
  { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW', use: { tr: 'Kırağı deseni', en: 'Frost pattern' } },
];

const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LUM = 'float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }\n';
const DEPTH = `uniform highp sampler2D tDepth; uniform vec2 uNF;
float viewDist(vec2 uv){ float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }\n`;

const FINAL = /* glsl */`
varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tHalf; uniform sampler2D tBloom; uniform vec2 uPx; uniform vec2 uBPx; uniform float uAsp;
uniform float uTime; uniform float uNight; uniform float uTired; uniform float uCold; uniform float uHurt; uniform float uRoof; uniform float uBloomAmt;
#ifdef HIGH
uniform sampler2D tRays; uniform vec3 uRayCol; uniform float uSky;
${DEPTH}
#endif
${LUM}${NOISE_GLSL}
const vec2 K[8] = vec2[8](vec2(0.0, 1.0), vec2(0.87, 0.5), vec2(0.87, -0.5), vec2(0.0, -1.0), vec2(-0.87, -0.5), vec2(-0.87, 0.5), vec2(0.45, 0.1), vec2(-0.4, -0.2));
float ridge(vec2 p){ return 1.0 - abs(vnoise(p) * 2.0 - 1.0); }
void main(){
  vec2 q = vUv - 0.5; float r2 = dot(q, q) * 2.0;                               // 0 orta .. 1 köşe
  vec3 c = texture2D(tScene, vUv).rgb;
#ifdef HIGH
  { float d = viewDist(vUv), f = smoothstep(80.0, 300.0, d) * (1.0 - step(uSky, d));   // uzak alan: çok hafif, öne sızdırmaz
    if (f > 0.02) { vec3 s = c; float w = 1.0; vec2 R = uPx * f * max(1.0, 1.35 / (uPx.y * 1080.0));
      for (int i = 0; i < 6; i++) { vec2 u = vUv + K[i] * R; float k = step(d * 0.75, viewDist(u)); s += texture2D(tScene, u).rgb * k; w += k; } c = s / w; } }
#endif
  float soft = uTired * smoothstep(0.10, 0.75, r2);
  if (soft > 0.01) { vec3 s = vec3(0.0); vec2 R = vec2(1.0 / uAsp, 1.0) * 0.011 * soft; for (int i = 0; i < 8; i++) s += texture2D(tHalf, vUv + K[i] * R).rgb; c = mix(c, s / 8.0, min(1.0, soft * 2.5)); }
  vec3 b = (texture2D(tBloom, vUv + uBPx * vec2(0.5, 0.5)).rgb + texture2D(tBloom, vUv + uBPx * vec2(-0.5, 0.5)).rgb + texture2D(tBloom, vUv + uBPx * vec2(0.5, -0.5)).rgb + texture2D(tBloom, vUv - uBPx * 0.5).rgb) * 0.25;
  c += b * uBloomAmt;
#ifdef HIGH
  c += texture2D(tRays, vUv).rgb * uRayCol;
#endif
  // renk ayarı: gündüz sıcak-doygun, gece mavi
  float l = lum(c), day = 1.0 - uNight;
  c = mix(vec3(l), c, mix(0.90, 1.07, day) - 0.45 * uTired * smoothstep(0.0, 0.7, r2 + 0.25));
  c *= mix(vec3(0.94, 0.985, 1.09), vec3(1.022, 1.0, 0.968), day);
  c *= 1.0 - (0.20 + 0.10 * uRoof) * r2 * smoothstep(0.0, 1.0, r2 + 0.35);
  float lv = mix(1.0, 0.16, uNight);                                           // kaplamaların sahne parlaklığına uyumu
  if (uTired > 0.01) { float br = 0.92 + 0.08 * sin(uTime * 1.5); c *= 1.0 - uTired * br * 0.80 * smoothstep(0.12, 1.05, r2 + 0.35 * q.y * q.y * 4.0 * uTired); }
  if (uCold > 0.01) {                                                          // kırağı: kenardan içeri yürüyen iğneli buz
    vec2 p = q * vec2(uAsp, 1.0) * 5.5; vec2 wv = vec2(vnoise(p * 1.3 + 7.0), vnoise(p * 1.3 + 31.0)) - 0.5;
    float n = ridge(p * 2.1 + wv * 2.0) * 0.5 + ridge(p.yx * 5.3 + wv * 3.0) * 0.3 + ridge(p * 13.0 + wv * 5.0) * 0.2, e = max(abs(q.x), abs(q.y)) * 2.0;
    float m = smoothstep(1.02 - 0.42 * uCold, 1.18, e * 0.72 + r2 * 0.34 + (n - 0.5) * 0.34);
    c *= mix(vec3(1.0), vec3(0.88, 0.97, 1.10), uCold * smoothstep(0.1, 0.9, r2));
    c = mix(c, vec3(0.62, 0.80, 1.0) * lv * (0.55 + 0.75 * n * n), m * uCold * (0.42 + 0.45 * n)); }
  if (uHurt > 0.01) { float h = fract(uTime * 1.05), pu = exp(-h * 7.0) + 0.6 * exp(-abs(h - 0.28) * 14.0);
    c = mix(c, vec3(0.50, 0.045, 0.02) * max(lv, 0.3), uHurt * smoothstep(0.12, 1.0, r2) * (0.42 + 0.33 * pu)); }
  gl_FragColor = vec4(max(c, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;   // bantlaşmaya karşı titreme
}`;

export function createPost(ctx) {
  const { renderer, scene, camera } = ctx;
  const canHDR = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  let q = 'low', W = 1, H = 1, rt = null, chain = [], rays = null, disposed = false;

  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad); qs.matrixWorldAutoUpdate = false; const qc = new THREE.Camera();
  const mat = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...o });
  const T = () => ({ value: null }), V2 = () => ({ value: new THREE.Vector2() });

  // yarı çözünürlük: parlak tek pikselleri (Karis ağırlığı) bastırır, eşik yok (yorgunluk bulanıklığı da bunu okur)
  const mHalf = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; ${LUM}
void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -0.75 : 0.75, (i & 1) == 0 ? -0.75 : 0.75);
  vec3 c = clamp(texture2D(t, vUv + o * uPx).rgb, 0.0, 12.0); float k = 1.0 / (1.0 + lum(c)); s += c * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }`, { t: T(), uPx: V2() });
  const DOWN = 'vec3 s = texture2D(t, vUv).rgb * 4.0; s += texture2D(t, vUv + uPx).rgb + texture2D(t, vUv - uPx).rgb + texture2D(t, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(t, vUv + vec2(-uPx.x, uPx.y)).rgb; s /= 8.0;';
  const mBright = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform float uThr;
void main(){ ${DOWN} float b = max(s.r, max(s.g, s.b)), k = clamp(b - uThr * 0.6, 0.0, uThr * 0.8); k = k * k / (uThr * 1.6 + 1e-4); gl_FragColor = vec4(s * (max(k, b - uThr) / max(b, 1e-4) + 0.03), 1.0); }`, { t: T(), uPx: V2(), uThr: { value: 1.2 } });
  const mDown = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; void main(){ ${DOWN} gl_FragColor = vec4(s, 1.0); }`, { t: T(), uPx: V2() });
  const mUp = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx;
void main(){ vec3 s = texture2D(t, vUv).rgb * 4.0; for (int i = -1; i <= 1; i += 2) { float f = float(i); s += texture2D(t, vUv + vec2(uPx.x * f, 0.0)).rgb * 2.0 + texture2D(t, vUv + vec2(0.0, uPx.y * f)).rgb * 2.0 + texture2D(t, vUv + uPx * f).rgb + texture2D(t, vUv + vec2(uPx.x, -uPx.y) * f).rgb; }
  gl_FragColor = vec4(s / 16.0 * 0.85, 1.0); }`, { t: T(), uPx: V2() }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  // güneş huzmesi: 1) gök maskesi + ince radyal bulanıklık  2) uzun radyal bulanıklık
  const uNF = V2(), uSunUV = V2(), uAsp = { value: 1.7 }, uSky = { value: 500 };
  const mRayA = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uSunUV; uniform float uAsp; uniform float uSky; ${LUM}${DEPTH}
void main(){ vec2 st = (uSunUV - vUv) * 0.10 / 8.0, u = vUv; float s = 0.0;
  for (int i = 0; i < 8; i++) { vec2 d = (u - uSunUV) * vec2(uAsp, 1.0); float far = smoothstep(uSky * 0.7, uSky, viewDist(u)); s += far * exp(-dot(d, d) * 7.0) * smoothstep(0.25, 1.6, lum(texture2D(t, u).rgb)); u += st; }
  gl_FragColor = vec4(vec3(s / 8.0), 1.0); }`, { t: T(), tDepth: T(), uNF, uSunUV, uAsp, uSky });
  const mRayB = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uSunUV;
void main(){ float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec2 st = (uSunUV - vUv) * 0.85 / 14.0, u = vUv + st * j * 0.6; float s = 0.0, w = 1.0, n = 0.0;
  for (int i = 0; i < 14; i++) { s += texture2D(t, u).r * w; n += w; w *= 0.93; u += st; } gl_FragColor = vec4(vec3(s / n), 1.0); }`, { t: T(), uSunUV });
  const FU = { ...pickEnv('uTime', 'uNight'), tScene: T(), tHalf: T(), tBloom: T(), tRays: T(), tDepth: T(), uPx: V2(), uBPx: V2(), uAsp, uNF, uSky, uTired: { value: 0 }, uCold: { value: 0 }, uHurt: { value: 0 }, uRoof: { value: 0 }, uBloomAmt: { value: 0.3 }, uRayCol: { value: new THREE.Color(0, 0, 0) } };
  const mFinal = mat(FINAL, FU, { toneMapped: true });

  const freeTargets = () => { if (rt) { rt.depthTexture?.dispose(); rt.dispose(); rt = null; } for (const c of chain) c.dispose(); chain = []; if (rays) { rays[0].dispose(); rays[1].dispose(); rays = null; } };
  const target = (w, h) => { const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); return t; };
  function build() {
    freeTargets(); if (q === 'low' || disposed) return;
    const high = q === 'high';
    rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples || 0), generateMipmaps: false });
    if (high) { rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); rays = [target(W / 4, H / 4), target(W / 4, H / 4)]; }
    for (let i = 1; i <= (high ? 4 : 3); i++) chain.push(target(W / 2 ** i, H / 2 ** i));   // 1/2, 1/4, 1/8 (+1/16)
    if (!!mFinal.defines.HIGH !== high) { if (high) mFinal.defines.HIGH = 1; else delete mFinal.defines.HIGH; mFinal.needsUpdate = true; }
    FU.tScene.value = rt.texture; FU.tHalf.value = chain[0].texture; FU.tBloom.value = chain[1].texture; FU.tRays.value = rays ? rays[1].texture : null; FU.tDepth.value = mRayA.uniforms.tDepth.value = rt.depthTexture || null;
    FU.uPx.value.set(1 / W, 1 / H); FU.uBPx.value.set(1 / chain[1].width, 1 / chain[1].height); uAsp.value = W / H;
  }
  const pass = (m, src, dst) => { if (src) { m.uniforms.t.value = src.texture; if (m.uniforms.uPx) m.uniforms.uPx.value.set(1 / src.width, 1 / src.height); } quad.material = m; renderer.setRenderTarget(dst); renderer.render(qs, qc); };

  const want = { tired: 0, cold: 0, hurt: 0, underRoof: 0 }, cur = { tired: 0, cold: 0, hurt: 0, underRoof: 0 }, v = new THREE.Vector3(), f = new THREE.Vector3(), sz = new THREE.Vector2(), c01 = (x) => Math.min(1, Math.max(0, +x || 0));
  const info = { calls: 0, triangles: 0 };
  /** Güneşin ekrandaki yeri ve huzme gücü (0 = geçişi atla) */
  function sunRays() {
    const s = env.uSunDir.value; camera.getWorldDirection(f); const fd = f.dot(s); if (fd < 0.12 || s.y < -0.06) return 0;
    v.copy(camera.position).addScaledVector(s, 100).project(camera); uSunUV.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    const off = Math.max(Math.abs(v.x), Math.abs(v.y)), k = THREE.MathUtils.smoothstep;
    return (1 - k(off, 1.0, 1.55)) * k(s.y, -0.06, 0.05) * (1 - 0.55 * k(s.y, 0.25, 0.8)) * (1 - env.uNight.value) * (1 - 0.85 * k(env.uCloud.value, 0.35, 0.95)) * (1 - 0.8 * env.uRain.value) * (1 - 0.7 * cur.underRoof);
  }
  const api = {
    get compileTarget() { return q === 'low' ? null : rt || null; },              // shader ön derlemesi bu hedefe göre yapılmalı
    info,                                                                        // sahne geçişinin çizim sayısı (son geçiş info'yu ezer)
    get quality() { return q; },
    /** Hedefleri boyutlandırır; renderer.setSize çağırmaz. */
    setSize(w, h, pr = renderer.getPixelRatio()) { const a = Math.max(1, Math.floor(w * pr)), b = Math.max(1, Math.floor(h * pr)); if (a === W && b === H && (rt || q === 'low')) return; W = a; H = b; build(); },
    setQuality(n) { const t = canHDR ? n : 'low'; if (t === q && (rt || t === 'low')) return; q = t; build(); },
    set(o) { for (const k in want) if (o[k] !== undefined) want[k] = c01(o[k]); },
    render(dt = 1 / 60) {
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * 2.2); for (const n in cur) cur[n] += (want[n] - cur[n]) * k;
      if (q === 'low' || !rt) { renderer.setRenderTarget(null); renderer.render(scene, camera); info.calls = renderer.info.render.calls; info.triangles = renderer.info.render.triangles; return; }
      const ac = renderer.autoClear;
      renderer.setRenderTarget(rt); renderer.render(scene, camera); info.calls = renderer.info.render.calls; info.triangles = renderer.info.render.triangles;
      renderer.autoClear = false;
      const night = env.uNight.value; mBright.uniforms.uThr.value = 1.35 - 0.8 * night; FU.uBloomAmt.value = 0.30 + 0.25 * night;
      pass(mHalf, rt, chain[0]); pass(mBright, chain[0], chain[1]);
      for (let i = 2; i < chain.length; i++) pass(mDown, chain[i - 1], chain[i]);
      for (let i = chain.length - 1; i > 1; i--) pass(mUp, chain[i], chain[i - 1]);
      if (rays) {
        uNF.value.set(camera.near, camera.far); uSky.value = Math.min(camera.far * 0.6, 420);
        const r = sunRays(); if (r > 0.01) { pass(mRayA, chain[0], rays[0]); pass(mRayB, rays[0], rays[1]); }
        FU.uRayCol.value.copy(env.uFogSun.value).multiplyScalar(r > 0.01 ? r * 0.55 : 0);
      }
      FU.uTired.value = cur.tired; FU.uCold.value = cur.cold; FU.uHurt.value = cur.hurt; FU.uRoof.value = cur.underRoof;
      pass(mFinal, null, null); renderer.autoClear = ac;
    },
    /** Yumuşatmayı atla (deneme çekimi / yükleme anı) */
    snap() { Object.assign(cur, want); },
    dispose() { disposed = true; freeTargets(); tri.dispose(); for (const m of [mHalf, mBright, mDown, mUp, mRayA, mRayB, mFinal]) m.dispose(); },
  };
  renderer.getDrawingBufferSize(sz); W = Math.max(1, sz.x); H = Math.max(1, sz.y); api.setQuality(ctx.quality || 'medium');
  return api;
}
