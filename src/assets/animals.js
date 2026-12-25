// Hayvanlar: keçi, tavuk, horoz, civciv, martı, kelebek.
// Teknik: her tür tek geometri + InstancedMesh; kemik matrisleri küçük bir float dokuda, köşe shader'ı iki kemik arası harmanlar.
// Böylece bütün sürü tek çizim çağrısıdır. Hazır kod kullanılmadı (iki kemikli IK ve kemik dokusu genel tekniklerdir).
import * as THREE from 'three';
import { env, farmMaterial, PAL } from '../shared/env.js';
import { heightAt, coastDist, makeRng, clamp, lerp, smoothstep, GOAT_PEN, HEN_YARD, BARN, COOP, PIER } from '../shared/layout.js';
import { ANIMALS } from '../shared/data.js';

export const CREDITS = [];
const { sin, cos, abs, min, max, hypot, atan2, acos, floor, exp, PI, sqrt } = Math;
const fr = (v) => v - floor(v);
const wrap = (a) => { a = (a + PI) % (2 * PI); return a < 0 ? a + PI : a - PI; };

// ---- Geometri kurucu -------------------------------------------------------
const _c = new THREE.Color(), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _n = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Vector3();
/** Halka lofti, mercek levha ve şerit üretir. Köşe: position normal color | aBone(kemikA, kemikB, ağırlıkB, kürk) | aFat | aHair (kürk=2 göz, 3 boynuz iken yerel koordinat) */
class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.bone = []; this.fat = []; this.hair = []; this.idx = []; this.n = 0; }
  vert(p, b, coat, color, shade, fat, hair) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(0, 0, 0);
    _c.set(color); this.col.push(_c.r * shade, _c.g * shade, _c.b * shade);
    if (typeof b === 'number') this.bone.push(b, b, 0, coat); else this.bone.push(b[0], b[1], b[2], coat);
    this.fat.push(...(fat || [0, 0, 0])); this.hair.push(...(hair || [0, 0, 0])); return this.n++;
  }
  /** ring: { p, t (YZ düzleminde açı) | d,u (yön, üst), rx, ru, rd, b, coat, col, sh } ; o: seg, xf, mirror, capA, capB, e, b, coat, col(x,y,z)|hex, shade(p,nY,ring,seg), fat(p), hair(p,ri,si) */
  loft(rings, o = {}) {
    const seg = o.seg || 8, i0 = this.idx.length, v0 = this.n, R = [];
    for (let i = 0; i < rings.length; i++) {
      const g = rings[i], row = []; R.push(row);
      if (g.d) { _n.set(...g.d).normalize(); _u.set(...(g.u || [0, 1, 0])); _u.addScaledVector(_n, -_u.dot(_n)).normalize(); _r.crossVectors(_u, _n); }
      else { const t = g.t || 0; _n.set(0, sin(t), cos(t)); _u.set(0, cos(t), -sin(t)); _r.set(1, 0, 0); }
      const e = 2 / (g.e || o.e || 2);
      for (let j = 0; j < seg; j++) {
        const a = ((j + (o.phase || 0)) / seg) * 2 * PI, ca = cos(a), sa = sin(a);
        const x = Math.sign(ca) * abs(ca) ** e * g.rx, y = Math.sign(sa) * abs(sa) ** e * (sa > 0 ? g.ru : (g.rd ?? g.ru));
        _p.set(...g.p).addScaledVector(_r, x).addScaledVector(_u, y);
        if (o.warp) o.warp(_p, i, j, ca, sa);
        row.push(this._v(_p, g, o, i, j, sa));
      }
    }
    const f = (a, b, c) => { if (o.mirror) this.idx.push(a, c, b); else this.idx.push(a, b, c); };
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < seg; j++) {
      const k = (j + 1) % seg, a0 = R[i][j], a1 = R[i][k], b0 = R[i + 1][j], b1 = R[i + 1][k]; f(a0, a1, b0); f(a1, b1, b0);
    }
    for (const end of [0, 1]) if (end ? o.capB : o.capA) {
      const i = end ? rings.length - 1 : 0, g = rings[i]; _p.set(...g.p); if (g.d) _n.set(...g.d).normalize(); else _n.set(0, sin(g.t || 0), cos(g.t || 0));
      _p.addScaledVector(_n, (end ? 1 : -1) * (end ? o.capB : o.capA)); const c = this._v(_p, g, o, i, -1, 0);
      for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (end) f(c, R[i][j], R[i][k]); else f(c, R[i][k], R[i][j]); }
    }
    this._smooth(v0, i0); return this;
  }
  _v(p, g, o, i, j, sa) {
    _q.copy(p); if (o.mirror) _q.x = -_q.x; if (o.xf) _q.applyMatrix4(o.xf);
    let b = g.b ?? o.b ?? 0; if (typeof b === 'function') b = b(p); if (o.bmap) b = o.bmap(b);
    const col = g.col ?? (typeof o.col === 'function' ? o.col(p, i, j, sa) : o.col) ?? 0xffffff, coat = g.coat ?? o.coat ?? 0;
    const sh = (g.sh ?? 1) * (o.shade ? o.shade(_q, sa, i, j) : 1);
    return this.vert(_q, b, coat, col, sh, o.fat && o.fat(_q), o.hair && o.hair(p, i, j, _q, sa));
  }
  _smooth(v0, i0) {
    const P = this.pos, N = this.nor;
    for (let i = i0; i < this.idx.length; i += 3) {
      const a = this.idx[i] * 3, b = this.idx[i + 1] * 3, c = this.idx[i + 2] * 3;
      const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[c] - P[a], by = P[c + 1] - P[a + 1], bz = P[c + 2] - P[a + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
      for (const v of [a, b, c]) { N[v] += x; N[v + 1] += y; N[v + 2] += z; }
    }
    for (let v = v0 * 3; v < N.length; v += 3) { const l = hypot(N[v], N[v + 1], N[v + 2]) || 1; N[v] /= l; N[v + 1] /= l; N[v + 2] /= l; }
  }
  sphere(c, r, o) {
    const n = o.rings || 5, R = []; for (let i = 0; i < n; i++) { const a = -PI / 2 + ((i + 0.55) / (n + 0.1)) * PI, k = cos(a); R.push({ p: [c[0], c[1], c[2] + sin(a) * r[2]], rx: r[0] * k, ru: r[1] * k, rd: (r[3] ?? r[1]) * k }); }
    const cap = r[2] * (1 - abs(sin(-PI / 2 + (0.55 / (n + 0.1)) * PI)));
    return this.loft(R, { ...o, capA: cap, capB: cap });
  }
  /** Mercek kesitli levha (ibik, sakal lobu): pts [[z,y]…] saat yönü tersine, YZ düzleminde */
  plate(pts, th, o) {
    let cz = 0, cy = 0; for (const [z, y] of pts) { cz += z / pts.length; cy += y / pts.length; }
    for (const s of [1, -1]) {
      const v0 = this.n, i0 = this.idx.length, g = {}; _p.set(s * th, cy, cz); const c = this._v(_p, g, o, 0, -1, 0);
      const e = pts.map(([z, y], i) => { _p.set(s * th * 0.25, y, z); return this._v(_p, g, o, 1, i, 0); });
      for (let i = 0; i < e.length; i++) { const k = (i + 1) % e.length; if ((s > 0) !== !!o.mirror) this.idx.push(c, e[k], e[i]); else this.idx.push(c, e[i], e[k]); }
      this._smooth(v0, i0);
    }
    return this;
  }
  /** İki yüzlü şerit (tüy, telek): path [[x,y,z,yarıGenişlik]…], w: genişlik yönü */
  ribbon(path, w, o) {
    _r.set(...w).normalize(); const wx = _r.clone();
    for (const s of [1, -1]) {
      const v0 = this.n, i0 = this.idx.length, E = [];
      path.forEach((q, i) => { const row = []; for (const k of [-1, 1]) { _p.set(q[0], q[1], q[2]).addScaledVector(wx, k * q[3]); row.push(this._v(_p, {}, o, i, k, 0)); } E.push(row); });
      for (let i = 0; i < E.length - 1; i++) { const [a, b] = E[i], [c, d] = E[i + 1]; if ((s > 0) !== !!o.mirror) this.idx.push(a, b, c, b, d, c); else this.idx.push(a, c, b, b, c, d); }
      this._smooth(v0, i0);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    A('position', this.pos, 3); A('normal', this.nor, 3); A('color', this.col, 3); A('aBone', this.bone, 4); A('aFat', this.fat, 3); A('aHair', this.hair, 3);
    g.setIndex(this.idx); return g;
  }
}

// ---- 3x4 kemik matrisleri (satır düzeni, doku satırıyla aynı) ----------------
const M = (n = 1) => new Float32Array(12 * n);
/** o = T(p+t)·Ry·Rx·Rz·S·T(-p) */
function local(o, px, py, pz, rx, ry, rz, sx, sy, sz, tx, ty, tz) {
  const a = cos(rx), A = sin(rx), b = cos(ry), B = sin(ry), c = cos(rz), C = sin(rz);
  o[0] = (b * c + B * A * C) * sx; o[1] = (-b * C + B * A * c) * sy; o[2] = B * a * sz;
  o[4] = a * C * sx; o[5] = a * c * sy; o[6] = -A * sz;
  o[8] = (-B * c + b * A * C) * sx; o[9] = (B * C + b * A * c) * sy; o[10] = b * a * sz;
  o[3] = px + tx - (o[0] * px + o[1] * py + o[2] * pz); o[7] = py + ty - (o[4] * px + o[5] * py + o[6] * pz); o[11] = pz + tz - (o[8] * px + o[9] * py + o[10] * pz);
  return o;
}
function mul(o, a, b) {
  for (let r = 0; r < 12; r += 4) {
    const x = a[r], y = a[r + 1], z = a[r + 2], w = a[r + 3];
    o[r] = x * b[0] + y * b[4] + z * b[8]; o[r + 1] = x * b[1] + y * b[5] + z * b[9]; o[r + 2] = x * b[2] + y * b[6] + z * b[10]; o[r + 3] = x * b[3] + y * b[7] + z * b[11] + w;
  }
  return o;
}
const put = (D, off, bone, m) => { for (let i = 0, k = off + bone * 12; i < 12; i++) D[k + i] = m[i]; };
const X = (m, x, y, z) => m[0] * x + m[1] * y + m[2] * z + m[3], Y = (m, x, y, z) => m[4] * x + m[5] * y + m[6] * z + m[7], Z = (m, x, y, z) => m[8] * x + m[9] * y + m[10] * z + m[11];
/** Bacak kemiği: YZ düzleminde dönme + x kayması (ayak yerde kalır) */
function limb(D, off, bone, py, pz, qy, qz, th, kx, x0) {
  const c = cos(th), s = sin(th), k = off + bone * 12, w = -c * py + s * pz + qy;
  D[k] = 1; D[k + 1] = kx * c; D[k + 2] = -kx * s; D[k + 3] = x0 + kx * w; D[k + 4] = 0; D[k + 5] = c; D[k + 6] = -s; D[k + 7] = w; D[k + 8] = 0; D[k + 9] = s; D[k + 10] = c; D[k + 11] = -s * py - c * pz + qz;
}
const IK = { by: 0, bz: 0, a: 0, b: 0, cy: 0, cz: 0 };
/** İki kemikli IK; bend +1 eklem geriye (dirsek), -1 öne (diz) */
function ik(ay, az, cy, cz, l1, l2, bend) {
  const dy = cy - ay, dz = cz - az, d = clamp(hypot(dy, dz), abs(l1 - l2) * 1.02 + 1e-4, (l1 + l2) * 0.999), g = atan2(dz, dy);
  const A = acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), p = g + bend * A;
  IK.by = ay + l1 * cos(p); IK.bz = az + l1 * sin(p); IK.cy = ay + d * cos(g); IK.cz = az + d * sin(g); IK.a = p; IK.b = atan2(IK.cz - IK.bz, IK.cy - IK.by); return IK;
}
const GAIT = { dz: 0, lift: 0, fold: 0 };
function step(ph, duty, A) {
  const u = fr(ph);
  if (u < duty) { GAIT.dz = A * (1 - 2 * u / duty); GAIT.lift = GAIT.fold = 0; }
  else { const q = (u - duty) / (1 - duty), e = q * q * (3 - 2 * q); GAIT.dz = A * (2 * e - 1); GAIT.lift = sin(PI * q); GAIT.fold = sin(PI * q ** 0.7); }
  return GAIT;
}

// ---- Kemik dokulu örneklenmiş ağ -------------------------------------------
const VERT_PARS = /* glsl */`
attribute vec4 aBone; attribute vec3 aFat; attribute vec3 aHair;
uniform highp sampler2D uRig; uniform int uRigP;
varying vec3 vRest; varying vec3 vEx; varying float vCoat;
flat varying vec4 vP0; flat varying vec4 vP1; flat varying vec4 vP2; flat varying vec4 vP3;
vec4 rg0, rg1, rg2; vec3 rgPos;
void rigFetch(){
  int r = gl_InstanceID, a = int(aBone.x + 0.5) * 3, b = int(aBone.y + 0.5) * 3; float w = aBone.z;
  rg0 = texelFetch(uRig, ivec2(a, r), 0); rg1 = texelFetch(uRig, ivec2(a + 1, r), 0); rg2 = texelFetch(uRig, ivec2(a + 2, r), 0);
  if (w > 0.0) { rg0 = mix(rg0, texelFetch(uRig, ivec2(b, r), 0), w); rg1 = mix(rg1, texelFetch(uRig, ivec2(b + 1, r), 0), w); rg2 = mix(rg2, texelFetch(uRig, ivec2(b + 2, r), 0), w); }
  vP0 = texelFetch(uRig, ivec2(uRigP, r), 0); vP1 = texelFetch(uRig, ivec2(uRigP + 1, r), 0); vP2 = texelFetch(uRig, ivec2(uRigP + 2, r), 0); vP3 = texelFetch(uRig, ivec2(uRigP + 3, r), 0);
  vRest = position; vEx = aHair; vCoat = aBone.w;
  vec4 p = vec4(position + aFat * vP2.x + (aBone.w < 1.5 ? aHair * vP2.y : vec3(0.0)), 1.0);
  rgPos = vec3(dot(rg0, p), dot(rg1, p), dot(rg2, p));
}`;
const FRAG_PARS = /* glsl */`
varying vec3 vRest; varying vec3 vEx; varying float vCoat;
flat varying vec4 vP0; flat varying vec4 vP1; flat varying vec4 vP2; flat varying vec4 vP3;
float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gStreak = 0.5; float gGloss = 0.0;`;

/** paint: GLSL 'vec3 coat(vec3 p, vec3 base)' tanımı */
function makeRig(geo, bones, cap, key, paint, sphere, shadow = true) {
  const W = bones * 3 + 4, data = new Float32Array(W * 4 * cap), tex = new THREE.DataTexture(data, W, cap, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const bind = (sh) => {
    sh.uniforms.uRig = { value: tex }; sh.uniforms.uRigP = { value: bones * 3 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', 'rigFetch(); vec3 transformed = rgPos;');
  };
  const mat = farmMaterial({ vertexColors: true, roughness: 0.88 }, { snow: 0, key: 'rig-' + key, extend(sh) {
    bind(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'rigFetch(); vec3 objectNormal = normalize(vec3(dot(rg0.xyz, normal), dot(rg1.xyz, normal), dot(rg2.xyz, normal)) + 1e-6);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FRAG_PARS + paint)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 base = diffuseColor.rgb; 
    if (vCoat > 2.5) { float s = vEx.x; diffuseColor.rgb = base * (0.72 + 0.4 * smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(s * 62.0 + vnoise3(vRest * 30.0) * 2.0))); }
    else if (vCoat > 1.5) { vec3 e = vEx; float lid = smoothstep(0.92 - vP2.w * 1.9, 0.84 - vP2.w * 1.9, e.y - 0.12 * e.x * e.x);
      float pup = smoothstep(0.06, -0.03, vP3.w > 0.5 ? max(abs(e.x) - vP3.w, abs(e.y) - 0.2) : length(e.xy) - vP3.w);
      vec3 iris = base * (0.65 + 0.5 * e.z); iris = mix(iris, vec3(0.004), pup); iris *= smoothstep(0.98, 0.78, length(e.xy));
      diffuseColor.rgb = mix(coat(vRest, vec3(0.45)), iris, lid); gGloss = lid; }
    else diffuseColor.rgb = mix(base, coat(vRest, base), clamp(vCoat, 0.0, 1.0));
    float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l) * vec3(0.95, 0.93, 0.82) * 0.85, vP2.z * 0.6); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (vCoat < 1.5) normal = normalize(normal + (gStreak - 0.5) * 0.42 * normalize(cross(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) + 1e-4));
  if (gGloss > 0.0) roughnessFactor = mix(roughnessFactor, 0.12, gGloss);`)
      .replace('#include <opaque_fragment>', `
  if (vCoat < 1.5) { float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); outgoingLight += diffuseColor.rgb * (uAmbSky * 0.55 + uKeyColor * 0.10) * rim * clamp(vCoat, 0.2, 1.0); }
#include <opaque_fragment>`);
  } });
  const mesh = new THREE.InstancedMesh(geo, mat, cap); mesh.count = 0; mesh.castShadow = shadow; mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.boundingSphere = sphere;
  const dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dep.onBeforeCompile = bind; dep.customProgramCacheKey = () => 'rig-depth'; mesh.customDepthMaterial = dep;
  const rig = { mesh, data, tex, bones, stride: W * 4, parOff: bones * 12, cap,
    place(i, x, y, z, yaw, s) { const m = mesh.instanceMatrix.array, k = i * 16, c = cos(yaw) * s, n = sin(yaw) * s; m[k] = c; m[k + 1] = 0; m[k + 2] = -n; m[k + 3] = 0; m[k + 4] = 0; m[k + 5] = s; m[k + 6] = 0; m[k + 7] = 0; m[k + 8] = n; m[k + 9] = 0; m[k + 10] = c; m[k + 11] = 0; m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1; },
    par(i, j, a, b, c, d) { const k = i * this.stride + this.parOff + j * 4; data[k] = a; data[k + 1] = b; data[k + 2] = c; data[k + 3] = d; },
    commit(n) { mesh.count = n; mesh.visible = n > 0; if (n) { tex.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true; } } };
  return rig;
}

// ---- KEÇİ geometrisi --------------------------------------------------------
// Kemikler: 0 gövde 1 boyunA 2 boyunB 3 kafa 4 çene 5 kulakL 6 kulakR 7 boynuz 8 sakal 9 kuyruk 10 meme | 11-13 öL, 14-16 öR, 17-19 aL, 20-22 aR (üst, alt, incik)
const G = { bones: 23, body: [0.56, -0.03], n1: [0.6, 0.28], n2: [0.775, 0.44], head: [0.915, 0.515], tilt: 0.56, tail: [0.70, -0.375], udder: [0.43, -0.235],
  front: [[0.53, 0.235], [0.405, 0.16], [0.225, 0.205], [0, 0.205]], hind: [[0.58, -0.27], [0.43, -0.17], [0.27, -0.342], [0, -0.312]], fx: 0.083, hx: 0.088 };
const legLen = (L) => { const d = (a, b) => hypot(L[a][0] - L[b][0], L[a][1] - L[b][1]), g = (a, b) => atan2(L[b][1] - L[a][1], L[b][0] - L[a][0]); return { L, l1: d(0, 1), l2: d(1, 2), a1: g(0, 1), a2: g(1, 2), vy: L[3][0] - L[2][0], vz: L[3][1] - L[2][1] }; };
G.F = legLen(G.front); G.H = legLen(G.hind);
const headXf = new THREE.Matrix4().makeRotationX(G.tilt).setPosition(0, G.head[0], G.head[1]);
const toModel = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(headXf);

const ao = (p, sa) => lerp(0.62, 1, smoothstep(-1, 0.15, sa)) * lerp(0.8, 1, smoothstep(0.2, 0.55, p.y));
const fatFn = (p) => { const w = smoothstep(-0.42, -0.22, p.z) * (1 - smoothstep(0.2, 0.36, p.z)) * smoothstep(0.30, 0.45, p.y); const y = p.y - 0.57; return [p.x * 0.6 * w, (y < 0 ? y * 0.26 : y * 0.12) * w, 0]; };

function goatGeometry() {
  const B = new Builder(), bodyRings = [ // z, y, rx, üst, alt, açı, kemik
    [-0.392, 0.63, 0.07, 0.08, 0.095, 0, 0], [-0.35, 0.607, 0.108, 0.125, 0.145, 0, 0], [-0.275, 0.59, 0.133, 0.156, 0.165, 0, 0], [-0.18, 0.575, 0.142, 0.156, 0.182, 0, 0],
    [-0.07, 0.56, 0.156, 0.163, 0.208, 0, 0], [0.04, 0.555, 0.160, 0.170, 0.207, 0, 0], [0.135, 0.56, 0.148, 0.180, 0.19, 0, 0], [0.21, 0.57, 0.130, 0.178, 0.175, 0.05, 0], [0.275, 0.588, 0.112, 0.152, 0.160, 0.28, [0, 1, 0.2]],
    [0.325, 0.615, 0.092, 0.122, 0.130, 0.66, [0, 1, 0.55]], [0.365, 0.662, 0.075, 0.097, 0.10, 0.9, 1], [0.405, 0.72, 0.064, 0.082, 0.083, 0.96, [1, 2, 0.25]], [0.443, 0.778, 0.058, 0.073, 0.074, 0.98, [1, 2, 0.6]],
    [0.475, 0.83, 0.054, 0.066, 0.067, 0.95, 2], [0.5, 0.875, 0.052, 0.06, 0.062, 0.9, [2, 3, 0.35]], [0.522, 0.915, 0.048, 0.05, 0.056, 0.8, [2, 3, 0.8]],
  ].map(([z, y, rx, ru, rd, t, b]) => ({ p: [0, y, z], rx, ru, rd, t, b, e: 2.15 }));
  // aHair: karın ve boyun altı tüyü kabarır (kıl keçisi, teke yelesi)
  B.loft(bodyRings, { seg: 14, capA: 0.02, coat: 1, shade: ao, fat: fatFn, hair: (p, i, j, q, sa) => { const low = smoothstep(0.35, -0.75, sa), nk = smoothstep(0.26, 0.38, p.z); return [p.x * 0.12, -0.045 * low * (1 - nk) - 0.02 * nk * low, 0.03 * nk * low]; } });

  // kafa (yerel: +z burun)
  const chew = (p) => { const w = smoothstep(0.012, 0.03, -p.y) * smoothstep(0.03, 0.08, p.z); return w > 0.01 ? [3, 4, w] : 3; };
  B.loft([[-0.036, 0.004, 0.04, 0.04, 0.042], [-0.008, 0.002, 0.056, 0.055, 0.06], [0.028, 0, 0.0605, 0.058, 0.068], [0.06, -0.003, 0.056, 0.053, 0.066], [0.093, -0.008, 0.0455, 0.045, 0.057],
    [0.128, -0.014, 0.0375, 0.037, 0.046], [0.162, -0.019, 0.0335, 0.033, 0.0385], [0.193, -0.021, 0.0335, 0.031, 0.035], [0.214, -0.023, 0.029, 0.026, 0.029], [0.226, -0.025, 0.017, 0.015, 0.017]]
    .map(([z, y, rx, ru, rd]) => ({ p: [0, y, z], rx, ru, rd, e: 2.25 })), { seg: 14, xf: headXf, capA: 0.012, capB: 0.004, coat: 1, b: chew, warp: (p, i, j, ca, sa) => { const w = (i === 2 ? 0.7 : i === 3 ? 1 : i === 4 ? 0.35 : 0) * smoothstep(0.35, 0.62, sa) * (1 - smoothstep(0.8, 0.98, sa)); p.x += Math.sign(ca) * 0.0085 * w; p.y += 0.004 * w; }, shade: (q, sa) => lerp(0.7, 1, smoothstep(-1, 0, sa)) });

  for (const m of [false, true]) { // sağ/sol çiftler; mirror → -x
    const s = m ? 1 : 0, o = { mirror: m, xf: headXf };
    // göz: yatay göz bebeği shader'da
    const ex = [0.0435, 0.0205, 0.057];
    const ax = new THREE.Vector3(0.93, 0.18, 0.32).normalize(), fz = new THREE.Vector3(0, sin(G.tilt), cos(G.tilt)), fy = new THREE.Vector3(0, cos(G.tilt), -sin(G.tilt));
    B.loft([[-0.1, 1], [0.45, 0.89], [0.8, 0.6], [0.97, 0.24]].map(([h, r]) => ({ p: [ex[0] + ax.x * h * 0.0155, ex[1] + ax.y * h * 0.0155, ex[2] + ax.z * h * 0.0155], d: ax.toArray(), u: [0, 1, 0], rx: r * 0.0168, ru: r * 0.0152 })),
      { ...o, seg: 10, capB: 0.0006, coat: 2, col: 0xb98d42, b: 3, hair: (p) => { const d = _p.clone().sub(new THREE.Vector3(...ex)).multiplyScalar(1 / 0.0166); return [d.dot(fz), d.dot(fy), max(0, d.dot(ax))]; } });
    // kulak: yaprak biçimli, içi pembe
    const er = [[0, 0.012, 0.011], [0.022, 0.021, 0.010], [0.06, 0.027, 0.007], [0.1, 0.023, 0.005], [0.135, 0.012, 0.004]];
    B.loft(er.map(([l, rx, th]) => { const q = l / 0.135; return { p: [0.046 + l * 0.94, 0.03 + l * 0.12 - q * q * 0.018, -0.012 - l * 0.30], d: [0.94, 0.1 - q * 0.25, -0.3], u: [0.25, 0.25, 0.9], rx, ru: th * 0.35, rd: th }; }),
      { ...o, seg: 6, capA: 0.002, capB: 0.012, b: 5 + s, col: (p, i, j) => (j === 1 || j === 2 ? 0xc99482 : 0xffffff), coat: 1, shade: (q, sa) => (sa > 0.5 ? 0.8 : 1) });
    // boynuz: geriye kıvrık; aHair.x = uzunluk boyunca (boğum halkaları)
    const hr = [], HN = 9; let hy = 0.045, hz = -0.004, hx = 0.024;
    for (let i = 0; i < HN; i++) { const q = i / (HN - 1), a = lerp(1.45, -0.75, q ** 0.85), l = 0.044; hr.push({ p: [hx, hy, hz], d: [0.16 + q * 0.35, sin(a), -cos(a)], u: [0, cos(a), sin(a)], rx: lerp(0.0165, 0.003, q ** 1.15), ru: lerp(0.025, 0.004, q), rd: lerp(0.019, 0.003, q), col: _c.set(0x6d5a45).lerp(new THREE.Color(0x2c231c), q).getHex(), q }); hx += (0.16 + q * 0.35) * l; hy += sin(a) * l; hz -= cos(a) * l; }
    B.loft(hr, { ...o, seg: 6, capB: 0.01, b: 7, coat: 3, hair: (p, i) => [i / (HN - 1), 0, 0] });
  }
  // sakal
  B.loft([[0, 0.017, 0.022], [0.035, 0.016, 0.022], [0.08, 0.011, 0.015], [0.125, 0.004, 0.006]].map(([l, rx, rz]) => { const c = toModel(0, -0.058, 0.115); return { p: [0, c.y - l + 0.012, c.z - l * 0.12], t: -PI / 2 - 0.12, rx, ru: rz, rd: rz }; }), { seg: 5, capB: 0.014, b: 8, coat: 1, shade: () => 0.8 });
  // kuyruk (kısa, kalkık)
  B.loft([[0, 0.032, 0.02], [0.045, 0.034, 0.018], [0.09, 0.026, 0.014], [0.125, 0.012, 0.008]].map(([l, rx, th]) => ({ p: [0, G.tail[0] - 0.005 + l * 0.42, G.tail[1] - l * 0.85], t: PI - 0.46, rx, ru: th, rd: th })), { seg: 6, capB: 0.012, b: 9, coat: 1, shade: (p, sa) => (sa > 0 ? 0.75 : 1) });
  // meme
  B.sphere([0, 0.372, -0.225], [0.066, 0.075, 0.078, 0.058], { seg: 9, rings: 5, b: 10, coat: 0, col: 0xd9a492, shade: (p, sa) => lerp(0.75, 1, smoothstep(-1, 0.6, sa)) });
  for (const m of [false, true]) B.loft([[0.335, 0.014], [0.30, 0.0115], [0.268, 0.008]].map(([y, r], i) => ({ p: [0.034 + i * 0.004, y, -0.2 + i * 0.006], t: -PI / 2, rx: r, ru: r })), { seg: 5, mirror: m, capB: 0.004, b: 10, col: 0xc48a7c });
  // bacaklar: [y, z, x, rx, ön, arka, açı, kemik, toynak]
  const leg = (rows, base, mirror) => B.loft(rows.map(([y, z, x, rx, ru, rd, t, b, hoof]) => ({ p: [x, y, z], t, rx, ru, rd, b: typeof b === 'number' ? (b < 0 ? 0 : base + b) : [b[0] < 0 ? 0 : base + b[0], base + b[1], b[2]], coat: hoof ? 0 : 1, col: hoof ? 0x2b231d : 0xffffff })),
    { seg: 8, mirror, capB: 0.002, shade: (p) => lerp(0.86, 1, smoothstep(0.02, 0.3, p.y)), fat: (p) => { const w = smoothstep(0.42, 0.55, p.y); return [p.x * 0.42 * w, 0, 0]; },
      warp: (p, i, j, ca, sa) => { if (i >= rows.length - 2 && sa > 0.95) p.z -= 0.013; } });
  const q = PI / 2, F = [[0.63, 0.2, 0.072, 0.03, 0.04, 0.05, -q, -1], [0.545, 0.215, 0.082, 0.05, 0.052, 0.066, -q, [-1, 0, 0.45]], [0.47, 0.192, 0.087, 0.043, 0.047, 0.056, -q - 0.2, 0], [0.405, 0.176, 0.088, 0.034, 0.040, 0.044, -q, [0, 1, 0.5]],
    [0.33, 0.186, 0.085, 0.026, 0.030, 0.031, -q + 0.2, 1], [0.262, 0.2, 0.083, 0.021, 0.023, 0.023, -q + 0.1, 1], [0.225, 0.206, 0.083, 0.0235, 0.026, 0.024, -q, [1, 2, 0.5]], [0.185, 0.205, 0.083, 0.018, 0.019, 0.02, -q, 2], [0.115, 0.204, 0.083, 0.0155, 0.016, 0.018, -q, 2],
    [0.07, 0.204, 0.083, 0.019, 0.02, 0.022, -q, 2], [0.044, 0.21, 0.083, 0.0175, 0.019, 0.02, -q, 2], [0.034, 0.212, 0.083, 0.0215, 0.027, 0.026, -q, 2, 1], [0.0, 0.217, 0.083, 0.025, 0.036, 0.03, -q, 2, 1]];
  const H = [[0.665, -0.27, 0.06, 0.04, 0.055, 0.065, -q, -1], [0.6, -0.267, 0.082, 0.06, 0.092, 0.095, -q, [-1, 0, 0.4]], [0.525, -0.25, 0.092, 0.06, 0.10, 0.10, -q - 0.05, 0], [0.45, -0.226, 0.095, 0.05, 0.08, 0.085, -q - 0.3, [0, 1, 0.35]], [0.39, -0.24, 0.093, 0.037, 0.052, 0.056, -q - 0.6, 1],
    [0.335, -0.282, 0.091, 0.027, 0.034, 0.037, -q - 0.7, 1], [0.298, -0.318, 0.089, 0.021, 0.025, 0.027, -q - 0.55, 1], [0.264, -0.341, 0.088, 0.0215, 0.023, 0.028, -q - 0.12, [1, 2, 0.55]], [0.215, -0.343, 0.088, 0.018, 0.018, 0.022, -q + 0.05, 2], [0.125, -0.334, 0.088, 0.0158, 0.016, 0.018, -q + 0.1, 2],
    [0.07, -0.326, 0.088, 0.019, 0.02, 0.022, -q, 2], [0.044, -0.318, 0.088, 0.0175, 0.019, 0.02, -q, 2], [0.034, -0.315, 0.088, 0.0215, 0.027, 0.026, -q, 2, 1], [0.0, -0.31, 0.088, 0.025, 0.036, 0.03, -q, 2, 1]];
  leg(F, 11, false); leg(F, 14, true); leg(H, 17, false); leg(H, 20, true);
  // kıl keçisi etek tüyü: iki sıra sivri tutam; hair=0 iken gövde içinde çökük durur
  const r = makeRng(5), up = [0, 0, 0];
  for (const s of [1, -1]) for (const [row, y0, n, len] of [[0, 0.545, 11, 0.21], [1, 0.49, 12, 0.2]]) for (let i = 0; i < n; i++) {
    const z = lerp(-0.36, 0.3, (i + (row ? 0.5 : 0.2)) / n), w = 0.041, bx = 0.158 * sqrt(max(0.05, 1 - ((z + 0.02) / 0.42) ** 2 * 0.62)) + 0.004 + row * 0.002, L = len * (0.8 + r() * 0.45), root = [s * bx * 0.6, y0, z];
    const pts = [[s * bx, y0, z - w], [s * bx, y0, z + w], [s * (bx + 0.014), y0 - L * 0.45, z - w * 0.85 - 0.006], [s * (bx + 0.012), y0 - L * 0.5, z + w * 0.8 - 0.006], [s * (bx - 0.012), y0 - L, z - 0.02 - r() * 0.02]];
    const ids = pts.map((p, k) => { const v = B.vert(new THREE.Vector3(...root), 0, 1, 0xffffff, k < 2 ? 0.95 : k === 4 ? 1.25 : 1.0, fatFn({ x: p[0], y: 0.5, z }), [p[0] - root[0], p[1] - root[1], p[2] - root[2]]); const a = v * 3; const l = hypot(0.95, k < 2 ? 0.25 : 0.1); B.nor[a] = s * 0.95 / l; B.nor[a + 1] = (k < 2 ? 0.25 : -0.05 - 0.05 * k) / l; B.nor[a + 2] = (k % 2 ? 0.18 : -0.18); return v; });
    const T = [[0, 2, 1], [1, 2, 3], [2, 4, 3]]; for (const [a, b, c] of T) if (s > 0) B.idx.push(ids[a], ids[b], ids[c]); else B.idx.push(ids[a], ids[c], ids[b]);
  }
  return B.build();
}
const GOAT_PAINT = /* glsl */`
vec3 coat(vec3 p, vec3 sh){
  vec3 A = vP0.rgb, B = vP1.rgb, c = A; float pat = vP0.a, sd = vP1.a; vec3 q3 = p + vec3(sd * 3.7, sd * 1.3, sd * 5.1);
  float n = vnoise3(q3 * vec3(9.0, 9.0, 7.0)), n2 = vnoise3(q3 * 21.0), nn = n + (n2 - 0.5) * 0.35;
  vec3 h = vec3(p.x, p.y - ${G.head[0].toFixed(3)}, p.z - ${G.head[1].toFixed(3)}); float ct = ${cos(G.tilt).toFixed(4)}, st = ${sin(G.tilt).toFixed(4)};
  vec3 q = vec3(h.x, ct * h.y + st * h.z, -st * h.y + ct * h.z);   // kafa yerel: +z burun
  float isHead = step(0.655, p.z + p.y * 0.2) * step(0.62, p.y), neck = smoothstep(0.24, 0.36, p.z + (nn - 0.5) * 0.09 + (p.y - 0.6) * 0.25) * step(0.44, p.y);
  if (pat < 0.5) { c = A * (0.94 + 0.12 * n); c = mix(c, B, 0.5 * smoothstep(0.32, 0.12, p.y)); }
  else if (pat < 1.5) { float m = vnoise3(q3 * vec3(5.2, 5.0, 4.4)) + (n2 - 0.5) * 0.16; c = mix(A, B, smoothstep(0.50, 0.535, m)); }
  else if (pat < 2.5) { c = A * (0.88 + 0.24 * n); float dors = smoothstep(0.030, 0.014, abs(p.x) + (n2 - 0.5) * 0.012) * step(0.66, p.y) * (1.0 - isHead); float legs = smoothstep(0.34, 0.22, p.y + (n2 - 0.5) * 0.06);
    float face = isHead * smoothstep(0.011, 0.003, abs(abs(q.x) - mix(0.034, 0.018, smoothstep(0.05, 0.16, q.z))) ) * smoothstep(0.03, 0.06, q.z) * step(0.0, q.y); float belly = smoothstep(0.42, 0.37, p.y) * step(abs(p.z), 0.4);
    c = mix(c, B, clamp(dors + legs + face * 0.85 + belly * 0.7 + isHead * smoothstep(0.0, -0.04, q.z) * 0.6, 0.0, 1.0)); c = mix(c, A * 1.5 + 0.05, isHead * smoothstep(0.022, 0.012, abs(q.x)) * smoothstep(0.02, 0.05, q.z) * 0.0); }
  else if (pat < 3.5) { c = mix(A * (0.95 + 0.1 * n), B * (0.85 + 0.3 * n), neck); float blaze = isHead * smoothstep(0.017, 0.010, abs(q.x) + (n2 - 0.5) * 0.008) * step(0.0, q.y); c = mix(c, A, blaze); }
  else { c = mix(A, B, 0.12 + 0.35 * smoothstep(0.55, 0.9, n) + 0.35 * smoothstep(0.48, 0.30, p.y) * step(0.2, p.y)); c = mix(c, B * 1.5, isHead * smoothstep(0.13, 0.2, q.z) * 0.6); }
  // tüy yönü: gövdede aşağı-geri, kafada buruna doğru
  float side = p.x * 14.0; vec2 fu = isHead > 0.5 ? vec2(q.x * 210.0 + q.y * 150.0, q.z * 32.0) : vec2(p.z * 150.0 + p.y * 45.0 + side, p.y * 16.0 - p.z * 7.0);
  float nkw = smoothstep(0.24, 0.34, p.z) * step(0.44, p.y) * (1.0 - isHead); if (nkw > 0.5) { vec2 nl = vec2((p.z - 0.28) * 0.82 - (p.y - 0.6) * 0.57, (p.z - 0.28) * 0.57 + (p.y - 0.6) * 0.82); fu = vec2(atan(p.x, nl.x) * 11.0, nl.y * 15.0); }
  if (vP2.y > 0.5 && isHead < 0.5 && nkw < 0.5) fu = vec2(p.z * 95.0 + vEx.x * 40.0, (p.y + vEx.y) * 9.0);
  float fw = max(fwidth(fu.x), fwidth(fu.y)), k = 1.0 - smoothstep(0.35, 1.1, fw), s = mix(0.5, vnoise(fu + sd * 7.0) * 0.65 + vnoise(fu * vec2(2.1, 1.6) + 9.0) * 0.35, k);
  gStreak = s; c *= mix(1.0, 0.72 + 0.56 * s, vP2.y > 0.5 ? 1.0 : 0.62);
  if (isHead > 0.5) { // burun, burun deliği, ağız çizgisi, göz altı
    float nose = smoothstep(0.196, 0.214, q.z + abs(q.x) * 0.2); c = mix(c, vP3.rgb * (0.9 + 0.2 * n2), nose);
    vec2 nd = vec2(abs(q.x) - 0.0155 - (q.y + 0.012) * 0.5, (q.y + 0.013) * 0.8 ); c *= 1.0 - 0.85 * smoothstep(0.0062, 0.0035, length(nd)) * smoothstep(0.200, 0.208, q.z);
    float mouth = smoothstep(0.0026, 0.0010, abs(q.y + 0.034 - (q.z - 0.18) * 0.12)) * smoothstep(0.125, 0.15, q.z); c *= 1.0 - 0.75 * mouth;
    c *= 1.0 - 0.35 * smoothstep(0.034, 0.018, length(vec2(q.z - 0.060, (q.y - 0.019) * 1.15))) * step(0.03, abs(q.x)); }
  return c * sh;
}`;
// A, B, burun, desen, tüy, kulak sarkıklığı (0 dik .. 1 sarkık), kulak boyu
const GOAT_COATS = [
  { a: 0x875c3b, b: 0x241811, skin: 0x2f2522, pat: 2, hair: 0, droop: 0.15, ear: 1 },      // kestane, sırt çizgili
  { a: 0xf1e8d8, b: 0xf1e8d8, skin: 0xd3978a, pat: 0, hair: 0, droop: 0.0, ear: 1 },       // beyaz
  { a: 0x3b302a, b: 0x6b4c3a, skin: 0x4a4342, pat: 4, hair: 1, droop: 0.8, ear: 1.35 },    // kıl keçisi
  { a: 0xeee3d0, b: 0x7b4424, skin: 0xc78d80, pat: 1, hair: 0, droop: 0.5, ear: 1.15 },    // alaca
  { a: 0xeee6d6, b: 0x7c4526, skin: 0xbf8678, pat: 3, hair: 0, droop: 1.0, ear: 1.4 },     // kızıl başlı
  { a: 0x39322f, b: 0x25201d, skin: 0x33292a, pat: 0, hair: 0, droop: 0.2, ear: 1 },       // siyah
  { a: 0x8f8577, b: 0x4d443b, skin: 0x4a4140, pat: 0, hair: 0.55, droop: 0.6, ear: 1.15 }, // boz
];

// ---- TAVUK geometrisi -------------------------------------------------------
// Kemikler: 0 gövde 1 boyun 2 kafa 3 kanatL 4 kanatR 5 kuyruk(tavuk) 6 kuyruk(horoz) 7 ibik 8 sakal 9-11 bacakL (but, incik, ayak) 12-14 bacakR 15 alt gaga
const mkSk = (o) => { const h = o.leg, d = (a, b) => hypot(h[a][0] - h[b][0], h[a][1] - h[b][1]), g = (a, b) => atan2(h[b][1] - h[a][1], h[b][0] - h[a][0]); return { ...o, l1: d(0, 1), l2: d(1, 2), a1: g(0, 1), a2: g(1, 2) }; };
const HEN = mkSk({ body: [0.185, 0], neck: [0.262, 0.112], head: [0.372, 0.156], tip: [0.379, 0.226], wing: [0.262, 0.062, 0.072], tail: [0.285, -0.13], comb: [0.395, 0.165], jaw: [0.376, 0.18], leg: [[0.185, 0.012], [0.095, -0.032], [0.012, 0.002]], lx: 0.043, sit: -0.098, bp: 0.55, drop: -0.012 });
const CHK = mkSk({ body: [0.1, 0], neck: [0.135, 0.022], head: [0.172, 0.042], tip: [0.18, 0.102], wing: [0.125, 0.058, 0.02], tail: [0.13, -0.06], comb: [0.22, 0.04], jaw: [0.178, 0.08], leg: [[0.08, 0.008], [0.048, -0.012], [0.007, 0.004]], lx: 0.026, sit: -0.04, bp: 0.8, drop: -0.026 });
const HB = 16;

function legsFor(B, S, k, col, thigh) {
  for (const m of [false, true]) {
    const b = m ? 12 : 9, x = S.lx, [h, j, f] = S.leg;
    if (thigh) B.loft([[h[0] + 0.03, h[1] + 0.005, 0.03, 0.044], [h[0] - 0.012, h[1] - 0.004, 0.033, 0.046], [h[0] - 0.05, h[1] - 0.024, 0.022, 0.028], [j[0] + 0.008, j[1] + 0.003, 0.009, 0.011]].map(([y, z, rx, r]) => ({ p: [x, y, z], t: -PI / 2 - 0.4, rx, ru: r, rd: r })), { seg: 6, mirror: m, b, coat: 1, capB: 0.003, shade: () => 0.85 });
    B.loft([[j[0] + 0.004, j[1], 1.15], [lerp(j[0], f[0], 0.5), lerp(j[1], f[1], 0.5), 0.85], [f[0], f[1], 1]].map(([y, z, r]) => ({ p: [x, y, z], t: -PI / 2 + 0.35, rx: 0.0072 * k * r, ru: 0.0078 * k * r })), { seg: 5, mirror: m, b: b + 1, col, capA: 0.002 });
    for (const [ang, len] of [[0, 0.062], [0.55, 0.05], [-0.5, 0.05], [PI + 0.25, 0.028]]) { // parmaklar
      const dx = sin(ang), dz = cos(ang), L = len * k;
      B.loft([{ p: [x, f[0], f[1]], d: [dx, -0.1, dz], rx: 0.0062 * k, ru: 0.006 * k }, { p: [x + dx * L * 0.65, f[0] - 0.004 * k, f[1] + dz * L * 0.65], d: [dx, -0.1, dz], rx: 0.0046 * k, ru: 0.0045 * k }], { seg: 3, phase: 0.75, mirror: m, b: b + 2, capB: L * 0.38, col });
    }
  }
}
function henGeometry() {
  const B = new Builder(), S = HEN, sh = (p, sa) => lerp(0.62, 1, smoothstep(-1, 0.2, sa));
  B.loft([[-0.205, 0.318, 0.016, 0.022, 0.03, -0.75, 0], [-0.165, 0.29, 0.04, 0.042, 0.052, -0.6, 0], [-0.112, 0.252, 0.069, 0.066, 0.078, -0.35, 0], [-0.05, 0.226, 0.09, 0.084, 0.096, -0.12, 0], [0.012, 0.215, 0.097, 0.092, 0.104, 0, 0], [0.066, 0.222, 0.087, 0.088, 0.1, 0.25, 0],
    [0.102, 0.246, 0.068, 0.072, 0.083, 0.62, [0, 1, 0.3]], [0.126, 0.28, 0.049, 0.054, 0.06, 1.0, [0, 1, 0.75]], [0.14, 0.315, 0.0355, 0.041, 0.043, 1.2, 1], [0.149, 0.345, 0.028, 0.032, 0.031, 1.15, [1, 2, 0.4]], [0.158, 0.37, 0.0245, 0.0275, 0.026, 0.8, 2], [0.174, 0.382, 0.0235, 0.0235, 0.024, 0.2, 2], [0.192, 0.381, 0.0165, 0.016, 0.0165, 0, 2]]
    .map(([z, y, rx, ru, rd, t, b]) => ({ p: [0, y, z], rx, ru, rd, t, b })), { seg: 9, phase: 0.25, capA: 0.012, capB: 0.006, coat: 1, shade: sh, fat: (p) => { const w = 1 - smoothstep(0.27, 0.31, p.y + max(0, -p.z) * 0.2); return [p.x * 0.4 * w, (p.y - 0.23) * 0.3 * w, 0]; }, hair: (p) => { const w = smoothstep(0.24, 0.29, p.y) * (1 - smoothstep(0.34, 0.37, p.y)) * smoothstep(0.02, 0.09, p.z); return [p.x * 0.3 * w, -0.012 * w, (p.z - 0.13) * 0.3 * w]; } });
  for (const m of [false, true]) { // kapalı kanat: gövdeyi saran yaprak
    B.loft([[0.085, 0.262, 0.071, 0.018, 0.012], [0.03, 0.253, 0.095, 0.055, 0.016], [-0.06, 0.252, 0.089, 0.048, 0.013], [-0.115, 0.27, 0.066, 0.028, 0.009], [-0.158, 0.29, 0.046, 0.008, 0.005]].map(([z, y, x, h, th]) => ({ p: [x, y, z], d: [z > 0 ? 0.2 : -0.35, z > 0 ? 0 : 0.25, -1], u: [1, 0.35, 0], rx: h, ru: th, rd: th })),
      { seg: 6, mirror: m, capA: 0.006, capB: 0.012, b: m ? 4 : 3, coat: 1, shade: (p, sa) => lerp(0.7, 1.06, smoothstep(-0.9, 0.9, sa)), fat: (p) => [p.x * 0.4, (p.y - 0.23) * 0.3, 0] });
    B.loft([[-0.2, 1], [0.5, 0.86], [0.95, 0.3]].map(([h, r]) => ({ p: [0.0205 + h * 0.0055, 0.386, 0.178 + h * 0.001], d: [1, 0.1, 0.2], u: [0, 1, 0], rx: r * 0.0066, ru: r * 0.0066 })), { seg: 7, mirror: m, capB: 0.0004, b: 2, coat: 2, col: 0xd9741c, hair: (p) => [(p.z - 0.178) / 0.0068, (p.y - 0.386) / 0.0068, 0.8] });
    B.plate([[0.186, 0.372], [0.196, 0.366], [0.2, 0.345], [0.194, 0.328], [0.184, 0.334], [0.18, 0.355]], 0.005, { mirror: m, b: 8, col: 0xb8231d, xf: new THREE.Matrix4().makeTranslation(m ? -0.011 : 0.011, 0, 0) });
  }
  // gaga
  B.loft([{ p: [0, 0.382, 0.19], rx: 0.0105, ru: 0.0095, rd: 0.004 }, { p: [0, 0.381, 0.209], rx: 0.0065, ru: 0.0062, rd: 0.003, t: -0.2 }], { seg: 6, capB: 0.017, b: 2, col: 0xc9912f });
  B.loft([{ p: [0, 0.375, 0.188], rx: 0.0085, ru: 0.002, rd: 0.005 }], { seg: 4, capB: 0.024, b: 15, col: 0xb07d2a });
  B.plate([[0.202, 0.392], [0.205, 0.406], [0.193, 0.404], [0.191, 0.424], [0.178, 0.41], [0.171, 0.43], [0.16, 0.41], [0.149, 0.424], [0.143, 0.402], [0.13, 0.402], [0.14, 0.385], [0.17, 0.386]], 0.006, { b: 7, col: 0xc0241d });
  // kuyruklar: tavukta kısa yelpaze, horozda orak telekler
  for (let i = -2; i <= 2; i++) B.ribbon([[i * 0.006, 0.292, -0.135, 0.02], [i * 0.016, 0.345 - abs(i) * 0.012, -0.19, 0.024], [i * 0.024, 0.378 - abs(i) * 0.02, -0.218, 0.01]], [0.45, 0.55, 0.5 + i * 0.12], { b: 5, coat: 1, shade: () => 0.95 });
  for (let i = -4; i <= 4; i++) { const a = abs(i), o = i * 0.011, l = 1 - a * 0.13, sd = Math.sign(i || 1), P = [[o * 0.5, 0.285, -0.12, 0.02], [o * 1.1, 0.285 + 0.125 * l, -0.15 - 0.012 * a, 0.03], [o * 1.7, 0.285 + 0.195 * l, -0.215 - 0.016 * a, 0.032], [o * 2.1, 0.285 + 0.17 * l, -0.29 - 0.008 * a, 0.027], [o * 2.4, 0.285 + 0.05 * l, -0.35 + 0.008 * a, 0.005]];
    B.ribbon(P, [0.55 * sd, 0.35, 0.75 - a * 0.05], { b: 6, coat: 1, shade: () => 1 }); }
  legsFor(B, S, 1, 0xc8973c, true);
  return B.build();
}
function chickGeometry() {
  const B = new Builder(), S = CHK, sh = (p, sa) => lerp(0.68, 1.02, smoothstep(-1, 0.3, sa));
  B.loft([[-0.08, 0.128, 0.018, 0.018, 0.018, -0.5, 0], [-0.055, 0.115, 0.044, 0.04, 0.042, -0.2, 0], [-0.018, 0.106, 0.059, 0.055, 0.055, 0, 0], [0.02, 0.109, 0.056, 0.054, 0.054, 0.35, 0], [0.038, 0.13, 0.045, 0.045, 0.047, 0.9, [0, 1, 0.5]], [0.044, 0.158, 0.04, 0.039, 0.041, 1.3, [1, 2, 0.45]], [0.047, 0.182, 0.03, 0.03, 0.03, 1.4, 2]].map(([z, y, rx, ru, rd, t, b]) => ({ p: [0, y, z], rx, ru, rd, t, b })), { seg: 9, capA: 0.01, coat: 1, shade: sh });
  B.sphere([0, 0.187, 0.048], [0.041, 0.041, 0.043], { seg: 9, rings: 5, b: 2, coat: 1, shade: sh });
  for (const m of [false, true]) {
    B.loft([[0.03, 0.128, 0.047, 0.012, 0.01], [0, 0.12, 0.058, 0.024, 0.011], [-0.035, 0.118, 0.05, 0.015, 0.008]].map(([z, y, x, h, th]) => ({ p: [x, y, z], d: [-0.1, 0, -1], u: [1, 0.3, 0], rx: h, ru: th })), { seg: 6, mirror: m, capA: 0.006, capB: 0.014, b: m ? 4 : 3, coat: 1, shade: () => 0.9 });
    B.loft([[-0.2, 1], [0.6, 0.8]].map(([h, r]) => ({ p: [0.036 + h * 0.005, 0.193, 0.066 + h * 0.002], d: [1, 0.1, 0.35], u: [0, 1, 0], rx: r * 0.0066, ru: r * 0.0066 })), { seg: 7, mirror: m, capB: 0.0015, b: 2, coat: 0, col: 0x120d0a });
  }
  B.loft([{ p: [0, 0.184, 0.086], rx: 0.01, ru: 0.008, rd: 0.004 }], { seg: 5, capB: 0.018, b: 2, col: 0xd98e35 }); B.loft([{ p: [0, 0.179, 0.084], rx: 0.008, ru: 0.002, rd: 0.004 }], { seg: 4, capB: 0.015, b: 15, col: 0xb87328 });
  legsFor(B, S, 0.72, 0xd99545, false);
  return B.build();
}
const HEN_PAINT = /* glsl */`
vec3 coat(vec3 p, vec3 sh){
  vec3 A = vP0.rgb, B = vP1.rgb, c = A; float pat = vP0.a, sd = vP1.a, n = vnoise3(p * 40.0 + sd * 9.0), n1 = vnoise3(p * 14.0 + sd * 5.0);
  if (pat > 4.5) { gStreak = 0.5 + (vnoise3(p * 210.0) - 0.5) * 0.45; return mix(A, B, smoothstep(0.014, 0.002, abs(p.x)) * step(0.1, p.y) * 0.75 * step(0.5, sd)) * sh * (0.93 + 0.14 * vnoise3(p * 120.0)); }
  float neck = smoothstep(0.262, 0.30, p.y + (n - 0.5) * 0.02) * smoothstep(0.03, 0.09, p.z), tail = smoothstep(-0.135, -0.165, p.z + (n - 0.5) * 0.02);
  // tüy pulları
  float ang = atan(p.x, p.y - 0.23); vec2 u = neck > 0.5 ? vec2(ang * 5.0, p.y * 95.0) : vec2((abs(p.x) > 0.055 ? (p.y - 0.2) * 46.0 : ang * 5.0), p.z * 42.0); float row = floor(u.y); u.x += 0.5 * mod(row, 2.0) + sd * 2.0;
  vec2 g = vec2(fract(u.x) - 0.5, fract(u.y)); float d = length(vec2(g.x * 1.15, g.y * 0.85 )), fwu = max(fwidth(ang * 5.0) + fwidth(p.y * 46.0), fwidth(p.z * 42.0)), k = 1.0 - smoothstep(0.35, 0.9, fwu);
  float edge = smoothstep(0.42, 0.62, d), shaft = smoothstep(0.05, 0.0, abs(g.x)) * 0.3; if (tail > 0.5) { edge = 0.0; k *= 0.5; }
  if (pat < 0.5) { c = A * (0.8 + 0.4 * n1); c = mix(c, B, neck * 0.85); c = mix(c, vec3(0.035, 0.024, 0.02), tail * 0.85); c *= mix(1.0, 1.0 - 0.42 * edge + 0.14 * shaft, k); }
  else if (pat < 1.5) { float bar = smoothstep(0.20, 0.38, d + (n - 0.5) * 0.16) * (1.0 - smoothstep(0.50, 0.64, d)); if (tail > 0.5) bar = smoothstep(0.45, 0.6, 0.5 + 0.5 * sin(p.z * 190.0 + n * 3.0)); c = mix(A, B, mix(0.36, bar * 0.74, k) * (0.7 + 0.6 * n1)); }
  else if (pat < 2.5) { c = mix(A, B, neck * 0.5 + tail * 0.25) * (0.93 + 0.12 * n1); c *= mix(1.0, 1.0 - 0.2 * edge, k); }
  else if (pat < 3.5) { c = A * (0.8 + 0.5 * n1); c = mix(c, B, (0.25 + 0.5 * tail) * (0.4 + 0.6 * n)); c *= mix(1.0, 1.0 + 0.7 * edge, k); }
  else { float br = smoothstep(0.24, 0.17, p.y + max(p.z, 0.0) * -0.55 + (n - 0.5) * 0.02); vec3 dk = vec3(0.014, 0.022, 0.020) + vec3(0.0, 0.028, 0.022) * n; c = mix(A * (0.8 + 0.4 * n1), dk, max(br, 0.0)); c = mix(c, B * (0.85 + 0.35 * n), neck); c = mix(c, dk * 1.3, tail); c *= mix(1.0, 1.0 - 0.35 * edge + 0.2 * shaft, k); }
  float face = smoothstep(0.158, 0.168, p.z) * smoothstep(0.366, 0.372, p.y) * (1.0 - smoothstep(0.392, 0.398, p.y)); c = mix(c, vec3(0.42, 0.028, 0.02), face * 0.9);
  gStreak = mix(0.5, 0.75 - 0.5 * edge + 0.2 * vnoise(u * vec2(9.0, 1.5)), k); return c * sh;
}`;
const HEN_COATS = [{ a: 0x86431f, b: 0xb97a35, pat: 0 }, { a: 0xddd3bf, b: 0x3b3532, pat: 1 }, { a: 0xf4eee0, b: 0xe6d3a4, pat: 2 }, { a: 0x1d1b1f, b: 0x1d4a40, pat: 3 }];
const ROOSTER = { a: 0x8c2a10, b: 0xe0962c, pat: 4 }, CHICKS = [{ a: 0xeccb5c, b: 0xeccb5c }, { a: 0xf2c63e, b: 0x8a5a2a }, { a: 0xe9d9a4, b: 0xe9d9a4 }, { a: 0x9c7038, b: 0x3a2716 }];

// ---- MARTI ve KELEBEK --------------------------------------------------------
// Kemikler: 0 gövde 1 kafa 2 kanatL iç 3 kanatL dış 4 kanatR iç 5 kanatR dış 6 kapalı kanatlar 7 bacaklar
const GULL = { bones: 8, head: [0.045, 0.2], w1: [0.05, 0.035, 0.06], w2: [0.33, 0.055, 0.085], leg: [-0.03, -0.02], stand: 0.215 };
function gullGeometry() {
  const B = new Builder(), W = 0xf6f3ec, g = 0x8d979f, K = 0x17181b, Yl = 0xe5b02e;
  B.loft([[-0.31, 0.02, 0.05, 0.007, 0.007, 0, 0], [-0.24, 0.018, 0.042, 0.018, 0.02, 0, 0], [-0.15, 0.01, 0.055, 0.043, 0.05, 0, 0], [-0.03, 0, 0.074, 0.062, 0.073, 0, 0], [0.08, 0.004, 0.072, 0.06, 0.066, 0.1, 0], [0.15, 0.02, 0.052, 0.048, 0.05, 0.25, [0, 1, 0.4]], [0.195, 0.036, 0.04, 0.039, 0.039, 0.2, 1], [0.235, 0.044, 0.038, 0.038, 0.036, 0, 1], [0.265, 0.042, 0.025, 0.024, 0.024, 0, 1]]
    .map(([z, y, rx, ru, rd, t, b]) => ({ p: [0, y, z], rx, ru, rd, t, b })), { seg: 8, capA: 0.012, capB: 0.006, col: W, shade: (p, sa) => lerp(0.8, 1, smoothstep(-1, 0.3, sa)) });
  B.loft([{ p: [0, 0.041, 0.264], rx: 0.011, ru: 0.013, rd: 0.011, col: Yl }, { p: [0, 0.038, 0.3], rx: 0.008, ru: 0.012, rd: 0.011, col: Yl }, { p: [0, 0.034, 0.316], rx: 0.006, ru: 0.009, rd: 0.008, col: 0xd8872a }], { seg: 5, capB: 0.012, b: 1 });
  for (const m of [false, true]) {
    B.loft([[0, 1], [0.6, 0.75]].map(([h, r]) => ({ p: [0.0325 + h * 0.005, 0.054, 0.24], d: [1, 0.1, 0.3], u: [0, 1, 0], rx: r * 0.006, ru: r * 0.006 })), { seg: 6, mirror: m, capB: 0.001, b: 1, col: 0x1b1712 });
    // açık kanat: [x, y, z orta, yarı kiriş, kalınlık, kemik]
    const b = m ? 4 : 2, wing = [[0.045, 0.035, 0.03, 0.082, 0.016, b], [0.18, 0.05, 0.05, 0.083, 0.012, b], [0.31, 0.055, 0.062, 0.073, 0.009, [b, b + 1, 0.4]], [0.42, 0.052, 0.045, 0.06, 0.007, b + 1], [0.53, 0.046, 0.012, 0.044, 0.005, b + 1], [0.62, 0.04, -0.024, 0.026, 0.004, b + 1], [0.68, 0.036, -0.052, 0.008, 0.003, b + 1]];
    B.loft(wing.map(([x, y, z, c, th, bo]) => ({ p: [x, y, z], d: [1, 0, -0.1], u: [0, 1, 0], rx: c, ru: th, rd: th * 0.5, b: bo })), { seg: 6, mirror: m, capA: 0.002, capB: 0.006, col: (p, i, j, sa) => (i >= 5 ? K : i === 4 ? (sa > 0 ? 0x4a5055 : 0x9aa0a4) : sa > 0.5 ? g : W), shade: () => 1 });
    B.loft([[0.1, 0.035, 0.052, 0.028, 0.012, g], [0.04, 0.03, 0.074, 0.05, 0.016, g], [-0.08, 0.028, 0.07, 0.046, 0.014, g], [-0.19, 0.03, 0.045, 0.026, 0.01, g], [-0.26, 0.034, 0.026, 0.014, 0.007, K], [-0.35, 0.038, 0.012, 0.005, 0.004, K]].map(([z, y, x, h, th, col]) => ({ p: [x, y, z], d: [-0.15, 0, -1], u: [1, 0.55, 0], rx: h, ru: th, col })), { seg: 6, mirror: m, capA: 0.01, capB: 0.02, b: 6, shade: (p, sa) => lerp(0.8, 1, smoothstep(-0.6, 0.6, sa)) });
    B.loft([[-0.03, -0.02, 0.008], [-0.12, -0.03, 0.0055], [-0.207, -0.015, 0.006]].map(([y, z, r]) => ({ p: [0.03, y, z], t: -PI / 2, rx: r, ru: r })), { seg: 4, mirror: m, b: 7, col: Yl });
    B.plate([[-0.02, -0.207], [0.045, -0.212], [0.042, -0.208], [-0.02, -0.2]], 0.024, { mirror: m, b: 7, col: Yl, xf: new THREE.Matrix4().makeTranslation(m ? -0.03 : 0.03, 0, 0) });
  }
  return B.build();
}
function butterflyMesh(n) {
  const pos = [], col = [], idx = [], add = (pts, c0, c1) => { const b = pos.length / 3; pts.forEach(([x, z], i) => { pos.push(x, 0, z); _c.set(i ? c1 : c0); col.push(_c.r, _c.g, _c.b); }); for (let i = 1; i < pts.length - 1; i++) idx.push(b, b + i, b + i + 1); };
  for (const s of [1, -1]) { add([[0.002 * s, 0.004], [0.012 * s, 0.03], [0.035 * s, 0.032], [0.036 * s, 0.014], [0.02 * s, 0.001]], 0xffffff, 0xb0a090); add([[0.002 * s, 0.002], [0.02 * s, 0.001], [0.027 * s, -0.012], [0.018 * s, -0.026], [0.006 * s, -0.018]], 0xffffff, 0x8a7a70); }
  add([[0, 0.022], [0.0022, 0.004], [0, -0.022], [-0.0022, 0.004]], 0x1c1512, 0x1c1512);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.InstancedMesh(g, farmMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }, { snow: 0, wet: false, key: 'butterfly', extend(sh) {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position;
  { float id = float(gl_InstanceID), a = 0.25 + 1.15 * abs(sin(uTime * (8.5 + mod(id, 3.0)) + id * 1.7)) * (0.55 + 0.45 * sin(uTime * 0.9 + id)); transformed = vec3(cos(a) * position.x, abs(position.x) * sin(a), position.z); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uKeyColor * 0.12;\n#include <opaque_fragment>');
  } }), n);
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 6), 40); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m;
}

// ---- Yerleşim: engeller, yuvalar ----------------------------------------------
const PENS = {
  goat: { r: GOAT_PEN, pad: 0.5, obs: [{ x: GOAT_PEN.trough.x, z: GOAT_PEN.trough.z, hw: 1.0, hd: 0.3 }, { x: GOAT_PEN.water.x, z: GOAT_PEN.water.z, hw: 0.7, hd: 0.36 }], home: [], eat: [], drink: [] },
  chicken: { r: HEN_YARD, pad: 0.24, obs: [{ x: COOP.x, z: COOP.z, hw: COOP.w / 2 + 0.1, hd: COOP.d / 2 + 0.1 }, { x: HEN_YARD.trough.x, z: HEN_YARD.trough.z, hw: 0.66, hd: 0.16 }, { x: HEN_YARD.water.x, z: HEN_YARD.water.z, hw: 0.33, hd: 0.33 }], home: [], eat: [], drink: [] },
};
const slot = (x, z, yaw) => ({ x, z, yaw, by: null });
for (const [row, z] of [[0, -6.75], [1, -5.35], [2, -3.95]]) for (let i = 0; i < 5; i++) if (!(row === 0 && i === 0)) PENS.goat.home.push(slot(BARN.door.x - 2 + i * 1.32 + (row % 2 ? -0.6 : 0) + 0.12 * sin(i * 7 + row), z + 0.15 * sin(i * 5 + row * 3), PI * 0.5 * (i % 2 ? 1 : -1) + 0.7 * sin(i * 3.1 + row)));
for (const dx of [-0.25, 0.3, -0.8, 0.85]) PENS.goat.eat.push(slot(GOAT_PEN.trough.x + dx, GOAT_PEN.trough.z, PI));
for (const dx of [-0.28, 0.3]) PENS.goat.drink.push(slot(GOAT_PEN.water.x + dx, GOAT_PEN.water.z, PI));
for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.44 + 0.08 * sin(i * 9 + r * 4); if (abs(x) > 0.42 || r > 1) PENS.chicken.home.push(slot(COOP.door.x + x, COOP.door.z + 0.35 + r * 0.42 + 0.06 * sin(i * 5 + r), 0.9 * sin(i * 2.3 + r * 1.7))); }
for (const [dx, s] of [[-0.5, 1], [-0.17, 1], [0.16, 1], [0.48, 1], [-0.34, -1], [0.0, -1], [0.33, -1]]) PENS.chicken.eat.push(slot(HEN_YARD.trough.x + dx, HEN_YARD.trough.z + s * 0.05, s > 0 ? PI : 0));
for (const a of [0.1, 1.5, 3.0, 4.6]) PENS.chicken.drink.push(slot(HEN_YARD.water.x + 0.26 * sin(a), HEN_YARD.water.z + 0.26 * cos(a), a + PI));

const idHash = (id) => { const n = typeof id === 'number' ? id : +String(id).replace(/\D+/g, ''); if (Number.isFinite(n) && String(id).match(/\d/)) return floor(abs(n)); let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const near = (v, tg, k, dt) => v + (tg - v) * (1 - exp(-k * dt));

// Keçi pozu: 0 boyunA 1 boyunB 2 kafa 3 boyun yaw 4 kafa roll 5 çene 6 kulak 7 yatma 8 ön eğilme 9 yana yatma 10 yana kayma 11 kuyruk 12 ot ayağı 13 göz kapağı 14 arka açma
const GP = 15, GK = [4.5, 4.5, 5, 4, 4, 14, 6, 0.9, 4, 4, 4, 6, 3, 10, 3];
// Tavuk pozu: 0 gövde eğimi 1 boyun 2 kafa 3 boyun yaw 4 kanat açma 5 kanat çırpma 6 oturma 7 kuyruk 8 boyun uzama 9 kabarma 10 göz kapağı 11 gaga 12 roll
const HP = 13, HK = [7, 8, 9, 7, 9, 10, 2.2, 6, 8, 3, 8, 16, 6];

export function createAnimals(ctx) {
  const group = new THREE.Group(); group.name = 'animals';
  const mid = (r, y, R) => new THREE.Sphere(new THREE.Vector3((r.minX + r.maxX) / 2, y, (r.minZ + r.maxZ) / 2), R);
  const goatRig = makeRig(goatGeometry(), G.bones, ANIMALS.goat.max + 12, 'goat', GOAT_PAINT, mid(GOAT_PEN, 3, 15));
  const henRig = makeRig(henGeometry(), HB, ANIMALS.chicken.max + 20, 'hen', HEN_PAINT, mid(HEN_YARD, 3, 11));
  const chkRig = makeRig(chickGeometry(), HB, ANIMALS.chicken.max + 20, 'chick', HEN_PAINT, mid(HEN_YARD, 3, 11));
  const NG = ctx.quality === 'low' ? 5 : 8, NB = ctx.quality === 'low' ? 6 : 10;
  const gullRig = makeRig(gullGeometry(), GULL.bones, NG, 'gull', 'vec3 coat(vec3 p, vec3 s){ return s; }', new THREE.Sphere(new THREE.Vector3(PIER.x, 8, 60), 160), ctx.quality !== 'low');
  const flies = butterflyMesh(NB);
  group.add(goatRig.mesh, henRig.mesh, chkRig.mesh, gullRig.mesh, flies);

  const agents = [], byId = new Map(), T1 = M(), T2 = M(), mB = M(), mN1 = M(), mN2 = M(), mH = M(), mX = M();
  const goats = [], hens = [];
  const W = { t: 0, hour: 12, home: false, night: false, rain: 0, px: 1e6, pz: 1e6, pv: 0, pens: null, gap: 0, frame: 0, first: true };
  const api = { group, sync, update, nearest, react, onSound: null, CREDITS, debug: { agents, gulls: null, force, stats } };

  // ---- Kimlik ve eşitleme ----
  function looks(a) {
    const r = a.rec, h = a.h;
    if (a.goat) {
      const adult = ANIMALS.goat.adultKg, f = clamp(r.kg / adult, 0.02, 2);
      a.size = r.young ? clamp(lerp(0.42, 1, clamp((Math.cbrt(f) - 0.4) / 0.6, 0, 1)), 0.4, 1) : 1; a.k = r.young ? clamp((1 - a.size) / 0.58, 0, 1) : 0;
      if (r.sex === 'm' && !r.young) a.size *= 1.08;
      a.fat = r.young ? 0 : clamp((r.kg / adult - 1) / 0.6, -0.55, 1.1); if (r.pregnant > 0) a.fat += 0.45;
      const v = GOAT_COATS[a.variant], male = r.sex === 'm'; a.coat = v; a.hair = r.young ? v.hair * 0.35 : max(v.hair, male ? 0.42 : 0);
      a.horn = r.young ? lerp(0.5, 0.14, a.k) : male ? 1.25 : 0.62; a.beard = r.young ? 0.02 : male ? 1.35 : h % 3 === 0 ? 0.02 : 0.75; a.neckW = male && !r.young ? 1.22 : 1;
      a.udder = r.sex === 'f' && !r.young ? 0.55 + 0.62 * clamp((r.milk || 0) / 1.6, 0, 1) : 0.02;
      a.rad = 0.21 * a.size * (1 + 0.4 * max(0, a.fat)); a.half = 0.3 * a.size; calib(a);
    } else {
      const f = clamp(r.kg / ANIMALS.chicken.adultKg, 0.02, 1.8); a.chick = !!r.young && r.kg < 0.55; a.sk = a.chick ? CHK : HEN; a.male = r.sex === 'm' && !a.chick;
      a.size = a.chick ? lerp(0.62, 1.15, clamp((Math.cbrt(f) - 0.28) / 0.38, 0, 1)) : r.young ? lerp(0.62, 0.95, clamp((Math.cbrt(f) - 0.62) / 0.38, 0, 1)) : 1; if (a.male && !r.young) a.size *= 1.17;
      a.fat = a.chick || r.young ? 0 : clamp((f - 1) / 0.65, -0.5, 1); a.coat = a.chick ? CHICKS[h % 4] : a.male && h % 4 !== 2 ? ROOSTER : HEN_COATS[a.variant]; a.pat = a.chick ? 5 : a.coat.pat;
      a.comb = r.young ? 0.45 : a.male ? 1.5 : 0.78; a.rad = a.chick ? 0.07 : 0.135 * a.size;
    }
    a.colA.set(a.coat.a); a.colB.set(a.coat.b); if (a.coat.skin !== undefined) a.colS.set(a.coat.skin);
  }
  /** Kafanın yere/yemliğe/suya değmesi için boyun açısını ikiye bölerek bulur */
  function calib(a) {
    const key = a.size.toFixed(2); if (a.calKey === key) return; a.calKey = key;
    const sb = 1 - 0.15 * a.k, hs = 1 + 0.32 * a.k, nk = 1 - 0.2 * a.k, solve = (y, hp, drop) => { let lo = 0, hi = 1; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (muzzle(m, hp, drop, sb, hs, nk) > y) lo = m; else hi = m; } return hi; };
    a.low = a.size < 0.78; a.gG = solve(0.015, 0.62, 0.13); const mz = (t, hp, d) => { muzzle(t, hp, d, sb, hs, nk); const p = toModel(0, -0.03, 0.222); return Z(mH, p.x, p.y, p.z) * a.size; };
    a.gT = solve(a.low ? 0.05 : 0.47 / a.size, 0.35, 0.02); a.zT = mz(a.gT, 0.35, 0.02) + (a.low ? 0.4 : 0.06); a.gW = solve(a.low ? 0.47 / a.size : 0.37 / a.size, 0.5, 0.04); a.zW = mz(a.gW, 0.5, 0.04) + (a.low ? 0.3 : 0.1);
  }
  function muzzle(t, hp, drop, sb, hs, nk) {
    local(mB, 0, G.body[0], G.body[1], drop, 0, 0, sb, sb, sb, 0, -drop * 0.12, 0);
    mul(mN1, mB, local(T1, 0, G.n1[0], G.n1[1], 1.95 * t, 0, 0, nk, nk, nk, 0, 0, 0)); mul(mN2, mN1, local(T1, 0, G.n2[0], G.n2[1], 0.55 * t, 0, 0, 1, 1, 1, 0, 0, 0));
    const s = hs / sb / nk; mul(mH, mN2, local(T1, 0, G.head[0], G.head[1], hp - 2.5 * t, 0, 0, s, s, s, 0, 0, 0)); const p = toModel(0, -0.03, 0.222); return Y(mH, p.x, p.y, p.z);
  }
  function sync(list) {
    for (const a of agents) a.seen = false;
    for (const r of list || []) {
      let a = byId.get(r.id);
      if (!a) {
        const goat = r.kind === 'goat', h = idHash(r.id), rnd = makeRng(h * 7919 + 13), pen = PENS[goat ? 'goat' : 'chicken'];
        a = { id: r.id, kind: r.kind, goat, h, rnd, pen, x: 0, z: 0, y: 0, hx0: 1e9, hz0: 1e9, yaw: rnd() * 6.28, v: 0, turn: 0, st: 'look', t: rnd() * 3, el: 0, mv: false, tx: 0, tz: 0, sp: 0, next: 'look', nextT: 2, fy: NaN, slot: null, ph: rnd(), p: new Float32Array(goat ? GP : HP), g: new Float32Array(goat ? GP : HP),
          variant: goat ? h % GOAT_COATS.length : h % HEN_COATS.length, colA: new THREE.Color(), colB: new THREE.Color(), colS: new THREE.Color(0x333333), sT: 3 + rnd() * 20, voice: 0, voiceT: 0, blink: rnd() * 4, hy: 0, hv: 0, hopT: 0, spin: 0, attn: 0, cool: rnd() * 6, calm: 0, react: null, rT: 0, call: 0, stuck: 0, side: rnd() < 0.5 ? -1 : 1, off: rnd(), seen: true, chk: rnd() * 0.5, earT: rnd() * 5, ear: 0, peck: 0, crow: 0, scr: 0, fresh: true,
          pub: { id: r.id, kind: r.kind, x: 0, z: 0 } };
        let ok = false; for (let i = 0; i < 30 && !ok; i++) ok = spot(a, a);
        a.x = a.tx; a.z = a.tz; byId.set(r.id, a); agents.push(a); (goat ? goats : hens).push(a);
      }
      a.seen = true; a.rec = r; a.kind = a.pub.kind = r.kind; const kg = r.kg + (r.milk || 0) * 0.01 + (r.pregnant > 0 ? 1000 : 0) + (r.young ? 5000 : 0); if (a.lk !== kg) { a.lk = kg; looks(a); }
    }
    for (let i = agents.length - 1; i >= 0; i--) if (!agents[i].seen) { const a = agents[i]; free(a); byId.delete(a.id); agents.splice(i, 1); const L = a.goat ? goats : hens; L.splice(L.indexOf(a), 1); }
  }

  // ---- Davranış ----
  const free = (a) => { if (a.slot) { a.slot.by = null; a.slot = null; } };
  function claim(a, list) { let b = null, bd = 1e9; for (const s of list) { if (s.by && s.by !== a) continue; const d = hypot(s.x - a.x, s.z - a.z); if (d < bd) { bd = d; b = s; } } if (b) { free(a); b.by = a; a.slot = b; } return b; }
  function blocked(pen, x, z, m) { for (const o of pen.obs) if (abs(x - o.x) < o.hw + m && abs(z - o.z) < o.hd + m) return true; return false; }
  /** Ağıl içinde rastgele boş hedef; from verilirse r uzaklıkta */
  function spot(a, from, r0 = 0, r1 = 0) {
    const R = a.pen.r, m = a.pen.pad + 0.35, rnd = a.rnd; let x, z;
    if (r1) { const an = rnd() * 6.283, d = lerp(r0, r1, rnd()); x = from.x + sin(an) * d; z = from.z + cos(an) * d; } else { x = lerp(R.minX + m, R.maxX - m, rnd()); z = lerp(R.minZ + m, R.maxZ - m, rnd()); }
    a.tx = clamp(x, R.minX + m, R.maxX - m); a.tz = clamp(z, R.minZ + m, R.maxZ - m);
    if (blocked(a.pen, a.tx, a.tz, a.goat ? 0.75 : 0.3)) return false;
    for (const b of a.goat ? goats : hens) if (b !== a && hypot(b.x - a.tx, b.z - a.tz) < (a.goat ? 1.0 : 0.35)) return false; return true;
  }
  function go(a, sp, next, dur, fy = NaN) { a.mv = true; a.sp = sp; a.next = next; a.nextT = dur; a.fy = fy; a.stuck = 0; }
  function set(a, st, dur) { a.mv = false; a.st = st; a.t = dur; a.el = 0; a.fy = NaN; }
  function wander(a, sp, next, dur, from, r0, r1) { for (let i = 0; i < 8; i++) if (spot(a, from || a, r0, r1)) { go(a, sp, next, dur); return; } set(a, 'look', 2); }
  function toSlot(a, s, back, sp, next, dur) { a.tx = s.x - sin(s.yaw) * back; a.tz = s.z - cos(s.yaw) * back; go(a, sp, next, dur, s.yaw); }
  const wantsHome = (a) => W.night ? W.lateness > a.off * 0.9 : W.rain > 0.3 + a.off * 0.2;
  const pen = (a) => (W.pens && W.pens[a.goat ? 'goat' : 'chicken']) || null;
  function parent(a) { let b = null, bd = 1e9; for (const q of a.goat ? goats : hens) if (q !== a && !q.rec.young && q.rec.sex === 'f') { const d = hypot(q.x - a.x, q.z - a.z); if (d < bd) { bd = d; b = q; } } return b; }

  function decide(a) {
    const r = a.rnd, R = a.rec, P = pen(a), g = a.goat;
    if (wantsHome(a)) { const s = claim(a, a.pen.home); if (s) { toSlot(a, s, 0, W.rain > 0.3 && !W.night ? (g ? 1.5 : 1.1) : g ? 0.75 : 0.45, 'sleep', 1e9); return; } }
    free(a);
    const thirsty = R.water < 55, hungry = R.food < 60 || a.call > 0;
    if (P && P.water > 0 && thirsty && claim(a, a.pen.drink)) { toSlot(a, a.slot, g ? a.zW : a.sk.zD * a.size, g ? 0.8 : 0.4, 'drink', 5 + r() * 4); return; }
    if (hungry && P && (P.feed > 0 || R.food < 38) && claim(a, a.pen.eat)) { toSlot(a, a.slot, g ? a.zT : a.sk.zE * a.size + 0.02, a.call > 0 ? (g ? 1.7 : 1.3) : g ? 0.8 : 0.45, P.feed > 0 ? 'eat' : 'wait', 9 + r() * 9); return; }
    if (R.sick) { if (g ? r() < 0.55 : r() < 0.5) set(a, 'rest', 14 + r() * 14); else if (r() < 0.5) set(a, 'look', 6 + r() * 6); else wander(a, g ? 0.4 : 0.22, 'look', 6, a, 1, 2.5); return; }
    const x = r();
    if (g && R.young) {
      const m = parent(a);
      if (x < 0.34) { set(a, 'play', 3 + r() * 5); a.hopT = 0; }
      else if (x < 0.46) wander(a, 2.6, 'play', 2.5, a, 3, 6);
      else if (m && (x < 0.72 || hypot(m.x - a.x, m.z - a.z) > 5)) wander(a, 1.1, 'look', 3 + r() * 3, m, 0.9, 1.5);
      else if (x < 0.85) set(a, 'rest', 12 + r() * 14); else wander(a, 0.7, 'graze', 4 + r() * 4, a, 0.8, 2.5);
    } else if (g) {
      if (x < 0.5) wander(a, 0.5, 'graze', 7 + r() * 9, a, 0.7, 2.2); else if (x < 0.66) wander(a, 0.72, r() < 0.7 ? 'graze' : 'look', 6 + r() * 6);
      else if (x < 0.86) set(a, 'rest', 22 + r() * 26); else set(a, 'look', 3 + r() * 4);
    } else if (a.chick) {
      const m = parent(a); if (m && hypot(m.x - a.x, m.z - a.z) > 1.0) wander(a, 0.75, 'peck', 2 + r() * 2, m, 0.25, 0.7); else if (x < 0.7) wander(a, 0.35, 'peck', 2 + r() * 3, m || a, 0.2, 0.8); else if (x < 0.85) set(a, 'rest', 5 + r() * 6); else set(a, 'look', 1.5 + r() * 2);
    } else {
      if (x < 0.34) wander(a, 0.32, 'scratch', 5 + r() * 5, a, 0.4, 1.4); else if (x < 0.62) wander(a, 0.36, 'peck', 4 + r() * 5, a, 0.4, 1.8); else if (x < 0.74) wander(a, 0.42, 'look', 2 + r() * 3);
      else if (x < 0.81) set(a, 'flap', 1.3); else if (x < 0.9) set(a, 'rest', 10 + r() * 14); else set(a, a.male && x > 0.95 ? 'crow' : 'look', 2.4 + r() * 2);
    }
  }
  function sound(a, name, dur) { if (W.gap > 0) return false; W.gap = 0.7; a.voice = 1; a.voiceT = dur; if (api.onSound) api.onSound(name, a.x, a.z); return true; }
  function voices(a, dt) {
    a.voiceT -= dt; if (a.voiceT <= 0) a.voice = 0; a.sT -= dt; if (a.sT > 0) return;
    const R = a.rec, dawn = W.hour > 4.7 && W.hour < 7.3, slp = a.st === 'sleep' && !a.mv; let k = slp ? 4 : 1; if (!slp && (R.food < 35 || R.water < 30)) k = 0.6;
    if (a.male && (dawn || (!slp && a.rnd() < 0.35))) { if (!a.mv || !dawn) { set(a, 'crow', 2.6); } a.crow = 0.55; a.sT = dawn ? 9 + a.rnd() * 10 : 30 + a.rnd() * 30; return; }
    if (a.goat) sound(a, R.young ? 'bleat_kid' : 'bleat', R.young ? 0.6 : 0.95); else sound(a, a.chick ? 'chick' : 'cluck', 0.35); a.sT = (8 + a.rnd() * 32) * k;
  }
  function think(a, dt) {
    const dx = W.px - a.x, dz = W.pz - a.z, pd = hypot(dx, dz), R = a.rec, P = pen(a);
    a.el += dt; a.call -= dt; a.calm -= dt; a.cool -= dt; a.attn -= dt; voices(a, dt);
    if (a.react) { a.rT -= dt; if (a.rT <= 0) { a.react = null; if (!a.mv && a.st !== 'sleep' && a.st !== 'rest') a.t = min(a.t, 1); } else if (a.react !== 'feed') { a.mv = false; return; } }
    if (a.crow > 0) { a.crow -= dt; if (a.crow <= 0) { W.gap = 0; sound(a, 'rooster', 1.7); } }
    // tavuk kaçışı / keçi merakı
    if (!a.goat && a.calm <= 0) { const rr = (a.chick ? 0.9 : R.happy > 75 ? 0.8 : 1.35) + min(1.1, W.pv * 0.28); if (pd < rr) { free(a); const l = max(pd, 0.05); let an = atan2(-dx / l, -dz / l) + (a.rnd() - 0.5) * 1.3; const Q = a.pen.r; for (let i = 0; i < 6; i++) { const d = 1.8 + a.rnd() * 1.6; a.tx = clamp(a.x + sin(an) * d, Q.minX + 0.5, Q.maxX - 0.5); a.tz = clamp(a.z + cos(an) * d, Q.minZ + 0.5, Q.maxZ - 0.5); if (!blocked(a.pen, a.tx, a.tz, 0.2) && hypot(a.tx - W.px, a.tz - W.pz) > pd + 0.6) break; an += 0.8 * a.side; } go(a, a.chick ? 1.2 : 1.9, 'look', 1.2); a.st = 'flee'; a.calm = 2.2 + a.rnd() * 2; if (a.rnd() < 0.5) sound(a, a.chick ? 'chick' : 'cluck', 0.4); return; } }
    if (a.goat && pd < 6 && !W.night && !R.sick && a.st !== 'sleep') {
      if (a.attn < -4 && a.rnd() < dt * 0.5) a.attn = 2 + a.rnd() * 4;
      const Q = a.pen.r, inn = W.px > Q.minX - 0.6 && W.px < Q.maxX + 0.6 && W.pz > Q.minZ - 0.6 && W.pz < Q.maxZ + 0.6;
      if (inn && a.cool <= 0 && pd > 1.7 && W.pv < 3 && (a.st === 'graze' || a.st === 'look' || a.st === 'play') && R.happy > 25) { a.cool = 14 + a.rnd() * 22; const k = 1.25 + a.rnd() * 0.5; a.tx = clamp(W.px - dx / pd * k, Q.minX + 0.8, Q.maxX - 0.8); a.tz = clamp(W.pz - dz / pd * k, Q.minZ + 0.8, Q.maxZ - 0.8); if (!blocked(a.pen, a.tx, a.tz, 0.5)) { free(a); go(a, R.young ? 1.6 : 0.95, 'greet', 5 + a.rnd() * 4); } }
    }
    a.chk -= dt; if (a.chk <= 0) { a.chk = 0.5; const h = wantsHome(a), going = a.next === 'sleep' && a.mv; if (h && a.st !== 'sleep' && !going) { decide(a); return; } if (!h && (going || a.st === 'sleep') && a.rnd() < 0.12) { a.st = 'look'; a.t = 0.5; a.mv = false; free(a); }
      if (a.st === 'wait' && !a.mv && P && P.feed > 0) a.st = 'eat'; if (a.st === 'eat' && P && P.feed <= 0) a.st = 'wait'; }
    if (a.mv) return;
    if (a.st === 'greet') { a.attn = 0.5; a.fy = atan2(dx, dz); if (pd > 3.5) a.t = 0; }
    a.t -= dt; if (a.t <= 0) decide(a);
  }
  function move(a, dt) {
    let want = 0, dyaw = 0; const tr = a.goat ? (a.sp > 1.5 ? 4.5 : 2.4) : a.st === 'flee' ? 9 : 5;
    if (a.mv) {
      let dx = a.tx - a.x, dz = a.tz - a.z; const d = hypot(dx, dz), arr = a.goat ? 0.16 : 0.07;
      if (d < arr) { const f = a.fy, n = a.next, t = a.nextT; set(a, n, t); a.fy = f; if (n === 'play') a.hopT = 0; }
      else {
        dx /= d; dz /= d; let sx = dx, sz = dz;
        const list = a.goat ? goats : hens, R0 = a.goat ? 1.15 : 0.42;
        if (d > 0.5) for (const b of list) if (b !== a) { const ex = a.x - b.x, ez = a.z - b.z, e = hypot(ex, ez); if (e < R0 && e > 1e-3) { const w = (1 - e / R0) * 1.3; sx += ex / e * w; sz += ez / e * w; } }
        for (const o of a.pen.obs) { const R = hypot(o.hw, o.hd) + (a.goat ? 0.45 : 0.2), ox = o.x - a.x, oz = o.z - a.z, pr = ox * dx + oz * dz; if (pr <= 0 || pr > d + R * 0.4 || pr > 4 || hypot(a.tx - o.x, a.tz - o.z) < R * 0.98) continue; const cx = ox - dx * pr, cz = oz - dz * pr, c = hypot(cx, cz); if (c < R) { let s = (cx * dz - cz * dx) > 0 ? -1 : 1; if (o.hw > 1.5) s = dx > 0 ? -1 : 1; const w = (1 - c / R) * 2.4 + 0.3; sx += dz * s * w; sz -= dx * s * w; } }
        const ty = atan2(sx, sz); dyaw = wrap(ty - a.yaw); want = a.sp * (a.rec.sick ? 0.6 : 1) * max(0.12, cos(clamp(dyaw, -1.5, 1.5))) * smoothstep(0, a.goat ? 0.5 : 0.2, d + 0.06);
      }
    } else if (!Number.isNaN(a.fy) && a.p[a.goat ? 7 : 6] < 0.2) dyaw = wrap(a.fy - a.yaw);
    if (a.goat && a.mv && a.p[7] > 0.3) { want = 0; dyaw = 0; }                     // önce ayağa kalksın
    a.turn = near(a.turn, clamp(dyaw * 4, -tr, tr), 9, dt); a.yaw += a.turn * dt; a.v = near(a.v, want, a.goat ? 4 : 8, dt); if (a.v < 0.004) a.v = 0;
    const ox = a.x, oz = a.z; a.x += sin(a.yaw) * a.v * dt; a.z += cos(a.yaw) * a.v * dt;
    if (a.mv) { a.stuck += dt * (a.v < a.sp * 0.25 ? 1 : -1); if (a.stuck < 0) a.stuck = 0; if (a.stuck > 2.5) { const s = a.next; if (s === 'sleep') { a.fy = NaN; set(a, 'sleep', 1e9); } else { free(a); set(a, 'look', 1); } } }
    return a.x !== ox || a.z !== oz;
  }
  /** Birbirine, engele, çite, oyuncuya girmez (keçi: ön+arka iki daire) */
  function collide(list) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], q = a.goat ? 1 : 0; if (abs(a.x - b.x) > 1.6 || abs(a.z - b.z) > 1.6) continue;
      for (let m = -q; m <= q; m += 2) for (let n = -q; n <= q; n += 2) {
        const dx = a.x + sin(a.yaw) * m * (a.half || 0) - b.x - sin(b.yaw) * n * (b.half || 0), dz = a.z + cos(a.yaw) * m * (a.half || 0) - b.z - cos(b.yaw) * n * (b.half || 0), d = hypot(dx, dz) || 1e-3, o = a.rad + b.rad - d;
        if (o > 0) { const la = a.mv ? 1 : 0.25, lb = b.mv ? 1 : 0.25, k = o * 0.35 / (la + lb) / d; a.x += dx * k * la; a.z += dz * k * la; b.x -= dx * k * lb; b.z -= dz * k * lb; if (o > a.rad * 0.6) { a.stuck += 0.01; b.stuck += 0.01; } }
        if (!q) break;
      }
    }
    for (const a of list) {
      const Q = a.pen.r, pd = a.pen.pad * (a.goat ? 0.55 + 0.45 * a.size : a.size), dx = a.x - W.px, dz = a.z - W.pz, d = hypot(dx, dz), R = a.rad + 0.3;
      if (d < R && d > 1e-3) { a.x += dx / d * (R - d) * 0.3; a.z += dz / d * (R - d) * 0.3; }
      for (const o of a.pen.obs) { const m = a.goat ? a.rad * 0.7 : a.rad * 0.6, px = o.hw + m - abs(a.x - o.x), pz = o.hd + m - abs(a.z - o.z); if (px > 0 && pz > 0) { if (px < pz) a.x += Math.sign(a.x - o.x) * px; else a.z += Math.sign(a.z - o.z || 1) * pz; } }
      const hx = a.goat ? abs(sin(a.yaw)) * 0.25 * a.size : 0, hz = a.goat ? abs(cos(a.yaw)) * 0.25 * a.size : 0; a.x = clamp(a.x, Q.minX + pd + hx, Q.maxX - pd - hx); a.z = clamp(a.z, Q.minZ + pd + hz, Q.maxZ - pd - hz);
    }
  }

  // ---- Keçi pozu ----
  function goatPose(a, i, dt) {
    const p = a.p, g = a.g, R = a.rec, D = goatRig.data, o = i * goatRig.stride, t = W.t + a.off * 50, st = a.mv ? 'walk' : a.st, s = a.size, k = a.k, sb = 1 - 0.15 * k;
    g.fill(0); g[6] = a.coat.droop; g[11] = 0.1;
    const vm = a.v / s, ve = max(vm, abs(a.turn) * 0.2), run = smoothstep(1.3, 2.4, ve), amp = smoothstep(0.02, 0.28, ve), L = 0.36 + 0.28 * ve; a.ph = fr(a.ph + ve / L * dt);
    let chew = 0, tear = 0;
    if (a.mv || a.v > 0.1) { g[0] = lerp(0.28, 0.02, run); g[2] = lerp(0.05, -0.12, run); g[11] = 0.3 + run * 0.7; }
    if (st === 'graze') { const c = a.gG; g[0] = 1.95 * c; g[1] = 0.55 * c; g[2] = 0.62; g[8] = 0.13; g[12] = 1; g[3] = 0.32 * sin(t * 0.55) + 0.12 * sin(t * 1.3); tear = 1; if (fr(t * 0.045) > 0.84) { g[0] = 0.5; g[1] = 0.1; g[2] = 0.1; g[8] = 0; tear = 0; chew = 1; } }
    else if (st === 'eat') { const c = a.gT; g[0] = 1.95 * c; g[1] = 0.55 * c; g[2] = 0.35; g[8] = 0.02; tear = 0.7; if (fr(t * 0.11) > 0.62) { g[0] *= 0.55; g[2] = 0.05; tear = 0; chew = 1; } g[3] = 0.2 * sin(t * 0.7); }
    else if (st === 'drink') { const c = a.gW; g[0] = 1.95 * c; g[1] = 0.55 * c; g[2] = 0.5; g[8] = 0.04; chew = 0.35; }
    else if (st === 'wait') { g[0] = 0.25 + 0.2 * sin(t * 0.3); g[3] = 0.6 * sin(t * 0.43); g[11] = 0.5; }
    else if (st === 'rest') { g[7] = 1; g[0] = 0.06 + 0.1 * sin(t * 0.17); g[2] = 0.02; g[3] = 0.55 * sin(t * 0.21); g[13] = 0.25 + 0.3 * max(0, sin(t * 0.4)); chew = 1; }
    else if (st === 'sleep') { g[7] = 1; const c = sin(t * 0.03 + a.off * 9); if (c > -0.35) { g[0] = 0.95; g[1] = 0.5; g[2] = 0.75; g[3] = 1.5 * a.side; g[13] = 1; } else { g[0] = 0.1; g[13] = 0.6; chew = 0.8; } }
    else if (st === 'play') { g[0] = -0.1; g[4] = 0.25 * sin(t * 3); g[11] = 1; }
    else if (!a.mv) { g[0] = -0.12; g[3] = 0.75 * sin(t * 0.37) * smoothstep(-0.2, 0.4, sin(t * 0.61)); g[4] = 0.08 * sin(t * 0.5); if (fr(t * 0.07) > 0.5) chew = 0.8; }
    if (a.attn > 0 && !tear && st !== 'sleep' && !R.sick) { g[3] = clamp(wrap(atan2(W.px - a.x, W.pz - a.z) - a.yaw), -1.35, 1.35); if (st !== 'rest') g[0] = min(g[0], 0.02); g[2] = -0.08; g[6] = g[6] * 0.75 - 0.15; }
    if (R.sick && st !== 'sleep') { g[0] = max(g[0], 0.85); g[1] += 0.15; g[2] = max(g[2], 0.55); g[6] = max(g[6], 0.8) + 0.15; g[13] = max(g[13], 0.5); g[11] = -0.7; }
    if (a.react) {
      const rel = wrap(atan2(W.px - a.x, W.pz - a.z) - a.yaw), sd = sin(rel) > 0 ? 1 : -1, e = 1;
      if (a.react === 'pet') { g[9] = -0.13 * sd * e; g[10] = 0.075 * sd * e; g[3] = 0.55 * sd; g[4] = -0.28 * sd; g[0] = lerp(g[0], 0.18, 0.8); g[1] = 0; g[2] = 0.1; g[6] += 0.35; g[13] = 0.85; g[11] = 0.8; tear = 0; }
      else if (a.react === 'milk') { g[0] = 0.1; g[1] = 0; g[2] = 0.05; g[3] = 0.35 * sin(t * 0.8); g[14] = 1; g[8] = 0; g[12] = 0; chew = 1; tear = 0; }
      else if (a.react === 'sick') { g[0] = 0.7; g[2] = 0.5 + 0.35 * sin(a.rT * 17) * smoothstep(0, 0.6, a.rT); g[13] = 0.7; }
      else if (a.react === 'feed' && !a.mv) { g[0] = -0.2; g[11] = 1; }
    }
    if (a.voice) { g[5] = 0.42 + 0.1 * sin(W.t * 40); g[0] -= 0.12; g[2] -= 0.18; }
    for (let j = 0; j < GP; j++) p[j] = near(p[j], g[j], GK[j] * (j === 7 && g[7] < 0.5 ? 1.35 : 1), dt);
    // kulak titretme, göz kırpma, kuyruk sallama
    a.earT -= dt; if (a.earT < 0) { a.earT = 1.5 + a.rnd() * 5; a.ear = 1; } a.ear = max(0, a.ear - dt * 2.6); a.blink -= dt; if (a.blink < 0) a.blink = 2 + a.rnd() * 4; const lid = max(p[13], a.blink < 0.16 ? 1 : 0), ef = a.ear > 0 ? sin(a.ear * 22) * a.ear * 0.5 : 0;
    // zıplama
    if (st === 'play' && !W.night) { a.hopT -= dt; if (a.hopT <= 0 && a.hy <= 0) { a.hv = 1.6 + a.rnd() * 1.1; a.hopT = 0.75 + a.rnd() * 0.9; a.spin = (a.rnd() - 0.5) * 5; a.v = a.rnd() < 0.5 ? 1.1 : 0; } }
    if (a.hv !== 0 || a.hy > 0) { a.hy += a.hv * dt; a.hv -= 9.2 * dt; a.yaw += a.spin * dt; if (a.hy <= 0) { a.hy = 0; a.hv = 0; } }
    const hop = a.hy / s, air = smoothstep(0, 0.12, hop), lie = p[7], lf = smoothstep(0.04, 0.55, lie), lb = smoothstep(0.35, 0.97, lie), low = 0.53 - 0.2 * sb - max(0, a.fat) * 0.045;
    const w2 = sin(a.ph * 4 * PI), bob = amp * lerp(0.007, 0.022, run) * w2, br = sin(t * (R.sick ? 2.6 : 1.7)) * 0.035;
    const pitch = p[8] + (lf - lb) * 0.5 + amp * lerp(0.012, 0.05, run) * sin(a.ph * 4 * PI + 1) - clamp(a.hv, -3, 3) * 0.13 * air, by = -low * (lf + lb) * 0.5 - p[8] * 0.12 - amp * 0.012 + bob + hop - (lf - lb) * 0.05;
    const roll = p[9] + amp * 0.025 * sin(a.ph * 2 * PI) + lie * 0.07 * a.side, tw = amp * 0.05 * sin(a.ph * 2 * PI);
    local(mB, 0, G.body[0], G.body[1], pitch, tw, roll, sb, sb, sb, p[10] + lie * 0.02 * a.side, by, 0); put(D, o, 0, mB);
    const nw = a.neckW, nk = 1 - 0.2 * k, nod = tear * 0.055 * max(0, sin(t * 5.2)) * sin(t * 1.1), ny = p[3];
    mul(mN1, mB, local(T1, 0, G.n1[0], G.n1[1], p[0] + nod + amp * 0.05 * (1 - run) * sin(a.ph * 4 * PI + 2), ny * 0.38 - tw, 0, nw * nk, nk, nw * nk, 0, 0, 0)); put(D, o, 1, mN1);
    mul(mN2, mN1, local(T1, 0, G.n2[0], G.n2[1], p[1], ny * 0.32, 0, 1 / nw * 1.08, 1, 1 / nw * 1.08, 0, 0, 0)); put(D, o, 2, mN2);
    const hs = (1 + 0.32 * k) / sb / nk / (nw > 1 ? 1.0 : 1.08); mul(mH, mN2, local(T1, 0, G.head[0], G.head[1], p[2] - p[0] - p[1] - nod * 2.2 - pitch * 0.6, ny * 0.3, p[4] + 0.12 * ny, hs, hs, hs, 0, 0, 0)); if (k > 0) { for (let j = 0; j < 12; j++) T1[j] = lerp(ID[j], KID[j], k); mul(T2, mH, T1); mH.set(T2); } put(D, o, 3, mH);
    const cw = chew * (0.5 + 0.5 * sin(t * 0.9 + 1) > 0.25 ? 1 : 0), cp = t * 8.4; const jp = toModel(0, -0.012, 0.02);
    put(D, o, 4, mul(T2, mH, local(T1, jp.x, jp.y, jp.z, p[5] + cw * (0.075 + 0.075 * sin(cp)) + tear * 0.09 * (0.5 + 0.5 * sin(t * 10)), 0, 0, 1, 1, 1, cw * 0.007 * cos(cp), 0, 0)));
    const dr = p[6], ep = EAR;
    for (let m = 0; m < 2; m++) { const q = m ? -1 : 1; put(D, o, 5 + m, mul(T2, mH, local(T1, q * ep.x, ep.y, ep.z, 0.25 * dr, q * (0.25 + 0.3 * dr - (m ? 0 : ef) * 0.7), q * (0.42 - dr * 1.25 + (m ? ef : -ef)), a.coat.ear, a.coat.ear, a.coat.ear, 0, 0, 0))); }
    put(D, o, 7, mul(T2, mH, local(T1, 0, HORN.y, HORN.z, 0, 0, 0, a.horn, a.horn, a.horn, 0, 0, 0)));
    const hw = p[2] + pitch; put(D, o, 8, mul(T2, mH, local(T1, 0, BEARD.y, BEARD.z, -hw * 0.75 + 0.05 * sin(t * 2.3) + amp * 0.12 * w2, 0, 0.06 * sin(t * 1.7), a.beard, a.beard, a.beard, 0, 0, 0)));
    put(D, o, 9, mul(T2, mB, local(T1, 0, G.tail[0], G.tail[1], p[11] * 0.7 - 0.25, 0, (p[11] > 0.55 ? 0.5 : 0.12) * sin(t * (p[11] > 0.55 ? 17 : 2.1)) * (fr(t * 0.13) > 0.4 ? 1 : 0.15), 1, 1, 1, 0, 0, 0)));
    const ud = a.udder; put(D, o, 10, mul(T2, mB, local(T1, 0, G.udder[0], G.udder[1], 0, 0, amp * 0.12 * sin(a.ph * 2 * PI), ud, ud, ud, 0, 0.02 + lie * 0.05, 0)));
    // bacaklar: 4 zamanlı yürüyüş (AL 0, ÖL .25, AR .5, ÖR .75) → koşuda çapraz tırıs
    const duty = lerp(0.64, 0.44, run), A = min(0.23, L * duty * 0.5) * amp;
    for (let q = 0; q < 4; q++) {
      const front = q < 2, right = q & 1, S = front ? G.F : G.H, J = S.L, sg = right ? -1 : 1, x = sg * (front ? G.fx : G.hx), bone = 11 + q * 3, lp = front ? lf : lb;
      step(a.ph + (front ? (right ? lerp(0.75, 1, run) : lerp(0.25, 0.5, run)) : right ? 0.5 : 0), duty, A);
      let dz = GAIT.dz, lift = GAIT.lift * amp, fold = GAIT.fold * amp * (front ? lerp(0.75, 1.15, run) : lerp(0.55, 0.9, run));
      if (front) dz += p[12] * (right ? -0.10 : 0.13); else dz += -0.05 * p[14] - 0.03 * p[12];
      const jy = Y(mB, x, J[0][0], J[0][1]), jz = Z(mB, x, J[0][0], J[0][1]), jx = X(mB, x, J[0][0], J[0][1]) - x;
      const th0 = -atan2(dz, 0.55) * (front ? 1 : 0.8) + (front ? 0 : 0.04 * p[12]), c0 = cos(th0), s0 = sin(th0);
      let hz = J[3][1] + dz - (s0 * S.vy + c0 * S.vz), hy = -(c0 * S.vy - s0 * S.vz) + lift * lerp(0.035, 0.07, run), th = th0 + fold;
      if (air > 0) { hy += hop * 0.92 + air * 0.07; th = lerp(th, front ? 1.0 : 0.75, air); hz += air * (front ? 0.05 : -0.05 - a.hv * 0.02); }
      if (lp > 0) { const ty = front ? 0.05 : 0.055, tz = front ? jz + 0.085 : jz + 0.0 - 0.07, tt = front ? 1.5 : -1.52, e = lp; hy = lerp(hy, ty, e); hz = lerp(hz, tz, e); th = lerp(th, tt, front ? smoothstep(0, 0.75, lp) : lp); }
      ik(jy, jz, hy, hz, S.l1, S.l2, front ? 1 : -1);
      const fxo = lerp(jx * 0.55 + (front ? 0 : sg * (0.045 * p[14])), jx + sg * (front ? 0.0 : 0.075) + (front ? 0 : 0.03 * a.side), lp) - (k ? sg * 0.004 : 0), kx = (jx - fxo) / max(0.12, jy);
      limb(D, o, bone, J[0][0], J[0][1], jy, jz, IK.a - S.a1, kx, fxo); limb(D, o, bone + 1, J[1][0], J[1][1], IK.by, IK.bz, IK.b - S.a2, kx, fxo); limb(D, o, bone + 2, J[2][0], J[2][1], IK.cy, IK.cz, th, kx, fxo);
    }
    const cA = a.colA, cB = a.colB, cs = a.colS; goatRig.par(i, 0, cA.r, cA.g, cA.b, a.coat.pat); goatRig.par(i, 1, cB.r, cB.g, cB.b, fr(a.h * 0.618) * 9 + 1);
    goatRig.par(i, 2, a.fat + br, a.hair, R.sick ? 1 : 0, lid); goatRig.par(i, 3, cs.r, cs.g, cs.b, 0.55);
    goatRig.place(i, a.x, a.y, a.z, a.yaw, s);
  }

  // ---- Tavuk / horoz / civciv pozu ----
  function henPose(a, rig, i, dt) {
    const p = a.p, g = a.g, R = a.rec, D = rig.data, o = i * rig.stride, S = a.sk, t = W.t + a.off * 50, st = a.mv ? (a.st === 'flee' ? 'flee' : 'walk') : a.st, s = a.size;
    g.fill(0); if (a.male) { g[0] = -0.2; g[7] = 0.3; g[8] = 0.12; }
    const vm = a.v / s, ve = max(vm, abs(a.turn) * 0.05), run = smoothstep(0.9, 1.8, ve), amp = smoothstep(0.02, 0.15, ve), L = a.chick ? 0.075 + 0.11 * ve : 0.15 + 0.17 * ve; a.ph = fr(a.ph + ve / L * dt);
    let pk = 0, scr = 0;
    if (st === 'peck' || st === 'eat' || st === 'scratch') {
      const c = t * (st === 'eat' ? 1.25 : 0.85), f = fr(c), look = fr(t * 0.13) > 0.8; pk = look ? 0 : max(smoothstep(0.1, 0.2, f) * (1 - smoothstep(0.24, 0.36, f)), smoothstep(0.42, 0.52, f) * (1 - smoothstep(0.56, 0.7, f)));
      if (st === 'scratch') { const q = fr(t * 0.24); if (q < 0.55) { scr = smoothstep(0, 0.06, q) * (1 - smoothstep(0.48, 0.55, q)); pk = 0; } }
      if (!look) { g[0] = 0.24; g[1] = 0.75; g[2] = 0.5; g[3] = 0.35 * sin(t * 0.9); } else g[3] = 0.8 * sin(t * 2.0 > 0 ? floor(t * 1.4) * 2.1 : 0);
      if (st === 'eat') pk *= 0.72;
    } else if (st === 'drink') { const f = fr(t * 0.32); if (f < 0.42) { g[0] = 0.4; g[1] = 1.3; g[2] = 0.75; } else { g[1] = -0.2; g[2] = -0.75; g[11] = 0.15; } }
    else if (st === 'rest') { g[6] = 1; g[9] = 0.35; g[1] = 0.2; g[10] = 0.3; g[3] = 0.5 * sin(floor(t * 0.5) * 1.9); }
    else if (st === 'sleep') { g[6] = 1; g[9] = 0.7; g[1] = 0.62; g[2] = 0.45; g[3] = 0.9 * a.side; g[10] = 1; g[8] = -0.25; }
    else if (st === 'flap') { const e = smoothstep(0, 0.2, a.el) * (1 - smoothstep(0.95, 1.25, a.el)); g[4] = e; g[5] = e; g[0] = -0.42 * e; g[8] = 0.2 * e; }
    else if (st === 'crow') { const e = smoothstep(0.1, 0.5, a.el) * (1 - smoothstep(2.0, 2.4, a.el)); g[0] = -0.45 * e; g[7] = 0.3 + 0.5 * e; g[1] = -0.35 * e; g[2] = -0.5 * e; g[8] = 0.45 * e; g[4] = 0.12 * e; if (a.el < 0.5 && fr(a.el * 5) < 0.6) { g[4] = 0.5; g[5] = 0.6; } }
    else if (st === 'flee') { g[0] = 0.12; g[1] = -0.1; g[4] = 0.62; g[5] = 1; g[8] = 0.25; }
    else if (st === 'walk') { g[1] = 0.05; } else { const q = floor(t * 1.3 + a.off * 7); g[3] = 0.95 * sin(q * 2.4); g[2] = 0.18 * sin(q * 1.7); g[8] = 0.08; }
    if (R.sick) { g[1] = max(g[1], 0.6); g[2] = max(g[2], 0.35); g[9] = 0.9; g[10] = max(g[10], 0.6); g[7] = -0.7; g[8] = -0.2; if (st === 'look') g[6] = 0.5; }
    if (a.react === 'pet') { g[6] = 0.6; g[4] = 0.2; g[9] = 0.4; g[10] = 0.6; g[1] = 0.1; g[12] = -0.12 * (sin(wrap(atan2(W.px - a.x, W.pz - a.z) - a.yaw)) > 0 ? 1 : -1); pk = scr = 0; } else if (a.react === 'sick') { g[4] = 0.25; g[5] = 0.4; g[2] = 0.4 * sin(a.rT * 20); }
    if (a.voice) g[11] = a.crow > -2 && st === 'crow' ? 0.55 : 0.3 + 0.2 * sin(W.t * 30);
    for (let j = 0; j < HP; j++) p[j] = near(p[j], g[j], HK[j], dt); a.peck = near(a.peck, pk, 26, dt); a.scr = near(a.scr, scr, 9, dt); pk = a.peck; scr = a.scr;
    a.blink -= dt; if (a.blink < 0) a.blink = 1.5 + a.rnd() * 3;
    const sit = p[6], u = fr(a.ph * 2), hold = 0.62, thr = (u < hold ? lerp(1, -1, u / hold) : lerp(-1, 1, smoothstep(hold, 1, u))) * amp * (1 - run) * (a.chick ? 0.006 : 0.016), bob = amp * 0.006 * sin(a.ph * 4 * PI) * (s > 0 ? 1 : 0) + p[5] * p[4] * 0.012 * max(0, sin(t * 31));
    const pitch = p[0] + (S.bp - 0.24) * pk + scr * 0.22, roll = amp * 0.06 * sin(a.ph * 2 * PI) + p[12];
    local(mB, 0, S.leg[0][0], S.leg[0][1], pitch, amp * 0.05 * sin(a.ph * 2 * PI), roll, 1, 1, 1, 0, S.sit * sit + bob + S.drop * pk, 0); put(D, o, 0, mB);
    const nk = lerp(p[1], S.nG, pk), hd = lerp(p[2], 0.95, pk), ext = 1 + p[8] + 0.06 * pk;
    // boyun: uzama için yerel dikey ölçek + yürürken kafa sabitleme (ileri-geri)
    mul(mN1, mB, local(T1, 0, S.neck[0], S.neck[1], nk - scr * 0.25, p[3] * 0.45, 0, 1, ext, 1, 0, 0, thr)); put(D, o, 1, mN1);
    mul(mH, mN1, local(T1, 0, S.head[0], S.head[1], hd - nk - pitch * 0.7, p[3] * 0.55, 0, 1, 1 / ext, 1, 0, 0, thr * 0.5)); put(D, o, 2, mH);
    const fl = sin(t * 31), wo = p[4], wf = p[5];
    for (let m = 0; m < 2; m++) { const q = m ? -1 : 1; put(D, o, 3 + m, mul(T2, mB, local(T1, q * S.wing[1], S.wing[0], S.wing[2], -0.25 * wo, q * wo * 0.95, q * (wo * 1.0 + wo * wf * fl * 0.85), 1 + wo * 0.3, 1 + wo * 0.55, 1 + wo * 0.45, q * wo * 0.012, 0, 0))); }
    const tl = p[7] * 0.5 - (st === 'flee' ? 0.15 : 0) + 0.04 * sin(t * 1.3), th = a.male ? 0.35 : 1, tr = a.male ? (R.young ? 0.4 : 1) : 0.02;
    put(D, o, 5, mul(T2, mB, local(T1, 0, S.tail[0], S.tail[1], tl, 0.08 * sin(t * 0.9), 0, th, th, th, 0, 0, 0))); put(D, o, 6, mul(T2, mB, local(T1, 0, S.tail[0], S.tail[1], tl + 0.03 * sin(t * 2.7 + a.ph * 12.56 * amp), 0.05 * sin(t * 1.1), 0, tr, tr, tr, 0, 0, 0)));
    const cb = a.comb, cq = R.sick ? 0.35 : 0; put(D, o, 7, mul(T2, mH, local(T1, 0, S.comb[0], S.comb[1], 0, 0, cq + 0.05 * sin(t * 3 + a.ph * 12.56), 1, cb, cb, 0, 0, 0))); put(D, o, 8, mul(T2, mH, local(T1, 0, S.comb[0] - 0.022, S.comb[1] + 0.02, -hd * 0.5, 0, 0.12 * sin(a.ph * 12.56) * amp, 1, cb, cb, 0, 0, 0)));
    put(D, o, 15, mul(T2, mH, local(T1, 0, S.jaw[0], S.jaw[1], p[11], 0, 0, 1, 1, 1, 0, 0, 0)));
    const duty = lerp(0.6, 0.42, run), A = min(a.chick ? 0.035 : 0.075, L * duty * 0.5) * amp;
    for (let m = 0; m < 2; m++) {
      const sg = m ? -1 : 1, x = sg * S.lx, J = S.leg; step(a.ph + m * 0.5, duty, A); let dz = GAIT.dz, up = GAIT.lift * amp * lerp(0.03, 0.05, run) * (a.chick ? 0.5 : 1), ft = GAIT.fold * amp * 0.9;
      if (scr > 0.02) { const c = fr(t * 0.62), act = (c < 0.5) === !m, f = fr(c * 4); if (act) { const h = f < 0.45 ? smoothstep(0, 0.45, f) : 1 - smoothstep(0.45, 0.8, f); dz += scr * lerp(-0.06, 0.05, h); up += scr * 0.03 * (f < 0.45 ? sin(PI * f / 0.45) : 0); ft += scr * (f < 0.45 ? 0.6 : 0.1); } }
      const jx = X(mB, x, J[0][0], J[0][1]) - x, jy = Y(mB, x, J[0][0], J[0][1]), jz = Z(mB, x, J[0][0], J[0][1]);
      ik(jy, jz, J[2][0] + up, J[2][1] + dz + sit * 0.015, S.l1, S.l2, 1); const kx = jx / max(0.05, jy);
      limb(D, o, 9 + m * 3, J[0][0], J[0][1], jy, jz, IK.a - S.a1, kx, 0); limb(D, o, 10 + m * 3, J[1][0], J[1][1], IK.by, IK.bz, IK.b - S.a2, kx, 0); limb(D, o, 11 + m * 3, J[2][0], J[2][1], IK.cy, IK.cz, ft, kx, 0);
    }
    const cA = a.colA, cB = a.colB; rig.par(i, 0, cA.r, cA.g, cA.b, a.pat); rig.par(i, 1, cB.r, cB.g, cB.b, a.chick ? (a.h % 4 === 1 || a.h % 4 === 3 ? 1 : 0) : fr(a.h * 0.618) * 5);
    rig.par(i, 2, a.fat * 0.8 + p[9] * 0.45 + 0.03 * sin(t * 3), a.male ? 1 : 0, R.sick ? 0.8 : 0, max(p[10], a.blink < 0.1 ? 1 : 0)); rig.par(i, 3, 0, 0, 0, 0.42);
    rig.place(i, a.x, a.y, a.z, a.yaw, s);
  }
  for (const S of [HEN, CHK]) { // gagalarken gaga ucu yere değsin
    let lo = 0, hi = 3; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; local(mB, 0, S.leg[0][0], S.leg[0][1], S.bp, 0, 0, 1, 1, 1, 0, S.drop, 0); mul(mN1, mB, local(T1, 0, S.neck[0], S.neck[1], m, 0, 0, 1, 1.06, 1, 0, 0, 0)); mul(mH, mN1, local(T1, 0, S.head[0], S.head[1], 0.95 - m - S.bp * 0.7, 0, 0, 1, 1 / 1.06, 1, 0, 0, 0)); if (Y(mH, 0, S.tip[0], S.tip[1]) > 0.006) lo = m; else hi = m; } S.nG = hi;
    const reach = (bp, nk, hd) => { local(mB, 0, S.leg[0][0], S.leg[0][1], bp, 0, 0, 1, 1, 1, 0, 0, 0); mul(mN1, mB, local(T1, 0, S.neck[0], S.neck[1], nk, 0, 0, 1, 1, 1, 0, 0, 0)); mul(mH, mN1, local(T1, 0, S.head[0], S.head[1], hd - nk - bp * 0.7, 0, 0, 1, 1, 1, 0, 0, 0)); return Z(mH, 0, S.tip[0], S.tip[1]); };
    S.zD = max(0.1, reach(0.4, 1.3, 0.75)); S.zE = max(0.09, reach(0.46, lerp(0.75, S.nG, 0.72), 0.82)); S.yD = Y(mH, 0, S.tip[0], S.tip[1]);
  }

  // ---- Martılar ----
  const gulls = []; api.debug.gulls = gulls; api.debug.flies = flies;
  { const r = makeRng(77), sh = (x, off) => { let z = 30; while (z < 60 && coastDist(x, z) > off) z += 0.25; return { x, z, y: heightAt(x, z), by: null }; };
    const perch = [{ x: PIER.x - 0.95, z: PIER.z1 - 0.45, y: PIER.y, by: null }, { x: PIER.x + 0.9, z: PIER.z1 - 1.6, y: PIER.y, by: null }, { x: PIER.x - 0.7, z: PIER.z1 - 3.4, y: PIER.y, by: null }, sh(-13, 1.2), sh(-15.5, 0.6), sh(16, 0.9), sh(19, 1.6)];
    api.debug.perch = perch;
    for (let i = 0; i < NG; i++) { const an = r() * 6.28, R = 9 + r() * 13, b = { i, r, an, R, dir: r() < 0.5 ? -1 : 1, h: 6 + r() * 8, cx: PIER.x + (r() - 0.5) * 26, cz: 54 + r() * 18, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: r() * 6.28, bank: 0, pitch: 0, st: 'fly', t: 10 + r() * 40, amp: 0, fl: 0, w: r() * 6, open: 1, perch: null, look: 0, away: 0 };
      b.x = b.cx + sin(an) * R; b.z = b.cz + cos(an) * R; b.y = b.h; if (i === 0 || i === 3 || i === 5) { const s = perch[i === 0 ? 0 : i]; s.by = b; b.perch = s; b.st = 'stand'; b.x = s.x; b.y = s.y; b.z = s.z; b.open = 0; } gulls.push(b); } }
  function gullStep(b, i, dt) {
    const night = W.night, pd = hypot(b.x - W.px, b.z - W.pz), t = W.t + i * 3.7; b.t -= dt; let s = 1, legs = 0, stand = b.st === 'stand';
    if (stand) {
      if ((pd < 7 + (W.pv > 2 ? 3 : 0)) || (b.t < 0 && !night)) { b.st = 'fly'; b.t = 22 + b.r() * 45; b.perch.by = null; b.perch = null; b.vy = 2.6; const e = pd < 12 ? atan2(b.x - W.px, b.z - W.pz) : b.yaw; b.vx = sin(e) * 3; b.vz = cos(e) * 3 + 1; b.burst = 2.6; if (pd < 12 && api.onSound && W.gap <= 0) { W.gap = 1; api.onSound('gull', b.x, b.z); } }
      else { b.bank = near(b.bank, 0, 6, dt); b.pitch = near(b.pitch, 0, 6, dt); b.yaw += 0.12 * dt * sin(t * 0.3); b.vx = b.vy = b.vz = 0; b.y = near(b.y, b.perch.y, 10, dt); }
    } else {
      const hide = night && i !== 1; b.away = near(b.away, hide ? 1 : W.rain > 0.6 && i > 3 ? 1 : 0, 0.12, dt);
      if (b.st === 'fly' && b.t < 0) { b.t = 8; if (!night) for (const p of [api.debug.perch[(b.r() * 7) | 0]]) if (!p.by && hypot(p.x - W.px, p.z - W.pz) > 14) { p.by = b; b.perch = p; b.st = 'land'; } }
      let tx, ty, tz, sp = 6.4 + 1.4 * sin(t * 0.21);
      if (b.st === 'land') { tx = b.perch.x; ty = b.perch.y + 0.02; tz = b.perch.z; const d = hypot(tx - b.x, tz - b.z); ty += min(5, d * 0.22); sp = clamp(d * 0.75 + 0.5, 0.6, 7); if (hypot(d, b.y - b.perch.y) < 0.22) { b.st = 'stand'; b.t = 25 + b.r() * 50; } else if (hypot(b.perch.x - W.px, b.perch.z - W.pz) < 8) { b.perch.by = null; b.perch = null; b.st = 'fly'; b.t = 20; } }
      else { b.an += b.dir * sp / b.R * dt; const l = b.an + b.dir * 0.35; tx = b.cx + sin(l) * b.R; tz = b.cz + b.away * 130 + cos(l) * b.R; ty = b.h + 1.8 * sin(t * 0.17) + b.away * 6; }
      const dx = tx - b.x, dy = ty - b.y, dz = tz - b.z, d = hypot(dx, dy, dz) || 1, q = 1 - exp(-(b.st === 'land' ? 2.4 : 1.3) * dt), ovx = b.vx, ovz = b.vz;
      b.vx += (dx / d * sp - b.vx) * q; b.vz += (dz / d * sp - b.vz) * q; b.vy += (clamp(dy * 0.8, -2.6, 2.4) - b.vy) * q; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.st === 'fly' && b.y < 2.6 && !b.burst) b.y = near(b.y, 2.6, 2, dt);
      const h = hypot(b.vx, b.vz), lat = (b.vx * ovz - b.vz * ovx) / max(0.5, h) / max(dt, 1e-3); if (h > 0.25) b.yaw += wrap(atan2(b.vx, b.vz) - b.yaw) * (1 - exp(-6 * dt)); b.bank = near(b.bank, clamp(-lat * 0.13, -0.75, 0.75), 2.5, dt);
      const lnd = b.st === 'land' ? smoothstep(4.5, 0.5, d) : 0; b.pitch = near(b.pitch, -clamp(b.vy * 0.09, -0.3, 0.35) - lnd * 0.6, 4, dt); legs = max(lnd, b.burst > 1.8 ? 1 : 0); s = 1 - smoothstep(0.75, 0.97, b.away); b.lnd = lnd;
    }
    if (b.burst > 0) b.burst -= dt; else b.burst = 0;
    const glide = sin(t * 0.43 + i) > 0.35 ? 1 : 0; b.amp = near(b.amp, stand ? 0 : b.burst > 0 || b.lnd > 0.1 ? 1 : max(glide * 0.8, clamp(b.vy * 0.6, 0, 1)), 3, dt); b.w += dt * lerp(5, 11, b.burst > 0 || b.lnd > 0.1 ? 1 : 0.35); b.open = near(b.open, stand ? 0 : 1, 9, dt); if (stand) b.lnd = 0;
    const D = gullRig.data, o = i * gullRig.stride, op = b.open, wb = sin(b.w) * b.amp, wo = sin(b.w - 0.9) * b.amp, sleep = stand && night, lg = max(stand ? 1 : 0, legs), base = stand ? GULL.stand : lerp(0.0, GULL.stand, b.lnd || 0);
    local(mB, 0, 0, 0, b.pitch + (stand ? -0.2 : 0), 0, b.bank, 1, 1, 1, 0, base + (stand ? 0 : -wb * 0.03), 0); put(D, o, 0, mB);
    b.look -= dt; if (b.look < 0) { b.look = 0.8 + b.r() * 2.5; b.ly = (b.r() - 0.5) * (stand ? 2.2 : 0.6); } b.lyc = near(b.lyc || 0, sleep ? 2.4 : b.ly || 0, 7, dt);
    put(D, o, 1, mul(T2, mB, local(T1, 0, GULL.head[0], GULL.head[1] - 0.04, stand ? 0.16 : -b.pitch * 0.5, b.lyc, 0, 1, 1, 1, 0, stand && !sleep ? 0.03 : 0, stand ? -0.02 : 0)));
    const ws = max(0.03, op), dih = 0.16;
    for (let m = 0; m < 2; m++) { const q = m ? -1 : 1; mul(mX, mB, local(T1, q * GULL.w1[0], GULL.w1[1], GULL.w1[2], 0.05 * wb, q * -0.06, q * (dih + wb * 0.62), ws, ws, ws, 0, 0, 0)); put(D, o, 2 + m * 2, mX); put(D, o, 3 + m * 2, mul(T2, mX, local(T1, q * GULL.w2[0], GULL.w2[1], GULL.w2[2], 0, q * 0.22, q * (-0.22 + wo * 0.5), 1, 1, 1, 0, 0, 0))); }
    const cl = max(0.03, 1 - op); put(D, o, 6, mul(T2, mB, local(T1, 0, 0.03, 0.02, 0, 0, 0, cl, cl, cl, 0, 0, 0))); const ls = max(0.03, lg);
    put(D, o, 7, local(T2, 0, GULL.leg[0], GULL.leg[1], stand ? 0 : 0.7, 0, 0, ls, ls, ls, 0, base, 0));
    gullRig.par(i, 0, 1, 1, 1, 0); gullRig.par(i, 1, 1, 1, 1, 0); gullRig.par(i, 2, 0, 0, 0, 0); gullRig.par(i, 3, 0, 0, 0, 0.4);
    gullRig.place(i, b.x, b.y, b.z, b.yaw, max(0.001, s * 1.05));
  }
  let gullT = 6;

  // ---- Kelebekler: çiçekli kenarlar ----
  const FLY = [[-11.6, -3.4], [-10.6, 6], [10.4, 9], [0, 15.4], [-20.2, -4.4], [12.6, 12.2], [19, 16], [-6, 17], [-13.4, 11], [25, 16]], FC = [0xf6f0dc, 0xf2b63a, 0x6fa3dc, 0xf08a3a, 0xf7e26a, 0xe9e4f2];
  for (let i = 0; i < NB; i++) flies.setColorAt(i, new THREE.Color(FC[i % FC.length])); let flyA = -1;
  function butterflies(dt) {
    const se = env.uSeason.value, on = se < 2 && W.hour > 7.5 && W.hour < 18.8 && W.rain < 0.12 && hypot(env.uWind.value.x, env.uWind.value.y) < 1.7 ? 1 : 0; flyA = flyA < 0 ? on : near(flyA, on, 0.8, dt); flies.visible = flyA > 0.02; if (!flies.visible) return;
    const m = flies.instanceMatrix.array, t = W.t;
    for (let i = 0; i < NB; i++) {
      const c = FLY[i % FLY.length], q = i * 2.17, k = i * 16, rest = smoothstep(0.55, 0.8, sin(t * 0.23 + q * 1.3)), f = (u) => c[0] + 2.1 * sin(u * 0.41 + q) + 0.9 * sin(u * 1.13 + q * 2) + 0.18 * sin(u * 5.1 + q), h = (u) => c[1] + 1.8 * cos(u * 0.37 + q * 1.4) + 0.8 * sin(u * 0.97 + q) + 0.18 * cos(u * 4.7 + q);
      const x = f(t), z = h(t), yaw = atan2(f(t + 0.12) - x, h(t + 0.12) - z), y = heightAt(x, z) + 0.45 + (0.55 + 0.35 * sin(t * 0.7 + q) + 0.12 * sin(t * 6.3 + q)) * (1 - rest * 0.6), s = 1.7 * flyA, C = cos(yaw) * s, N = sin(yaw) * s;
      m[k] = C; m[k + 1] = 0; m[k + 2] = -N; m[k + 3] = 0; m[k + 4] = N * 0.3; m[k + 5] = s; m[k + 6] = C * 0.3; m[k + 7] = 0; m[k + 8] = N; m[k + 9] = -0.25 * s; m[k + 10] = C; m[k + 11] = 0; m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1;
    }
    flies.instanceMatrix.needsUpdate = true;
  }

  // ---- Kare güncellemesi ----
  function update(dt, s = {}) {
    dt = min(dt, 0.1); W.t += dt; W.frame++; W.gap -= dt; W.hour = s.hour ?? W.hour; W.rain = s.rain ?? 0; W.pens = s.pens || null; const h = W.hour; W.night = h > 19.2 || h < 5.9; W.lateness = h > 12 ? h - 19.2 : h > 5 ? (5.9 - h) * 1.2 : 9;
    if (s.player) { const x = s.player.x, z = s.player.z; if (W.px < 1e5 && dt > 0) W.pv = near(W.pv, min(8, hypot(x - W.px, z - W.pz) / dt), 6, dt); W.px = x; W.pz = z; }
    for (const a of agents) {
      if (a.fresh) { a.fresh = false; if (wantsHome(a) && !a.forced) { const q = claim(a, a.pen.home); if (q) { a.x = q.x; a.z = q.z; a.yaw = q.yaw; set(a, 'sleep', 1e9); a.p[a.goat ? 7 : 6] = 1; } } }
      if (!a.forced) think(a, dt); else { a.el += dt; if (a.react) { a.rT -= dt; if (a.rT <= 0) a.react = null; } } move(a, dt);
    }
    collide(goats); collide(hens);
    let nh = 0, nc = 0, i = 0;
    for (const a of goats) if (i < goatRig.cap) { ground(a); goatPose(a, i++, dt); }
    for (const a of hens) { ground(a); if (a.chick) { if (nc < chkRig.cap) henPose(a, chkRig, nc++, dt); } else if (nh < henRig.cap) henPose(a, henRig, nh++, dt); }
    goatRig.commit(i); henRig.commit(nh); chkRig.commit(nc);
    for (let j = 0; j < NG; j++) gullStep(gulls[j], j, dt); gullRig.commit(NG); butterflies(dt);
    gullT -= dt; if (gullT < 0 && W.gap <= 0) { gullT = (W.night ? 40 : 9) + Math.random() * (W.night ? 60 : 22); const b = gulls[(Math.random() * NG) | 0]; if (b.away < 0.4 && api.onSound) { W.gap = 0.5; api.onSound('gull', b.x, b.z); } }
  }
  function ground(a) { if (abs(a.x - a.hx0) + abs(a.z - a.hz0) > 0.2) { a.hx0 = a.x; a.hz0 = a.z; a.y = heightAt(a.x, a.z); } a.pub.x = a.x; a.pub.z = a.z; }

  function nearest(x, z, r) { let b = null, bd = r; for (const a of agents) { const d = hypot(a.x - x, a.z - z) - a.rad * 0.5; if (d < bd) { bd = d; b = a; } } return b ? b.pub : null; }
  function react(id, kind) {
    const a = byId.get(id); if (!a) return; a.calm = 8; a.react = kind; a.rT = kind === 'pet' ? 1.5 : kind === 'milk' ? 4 : kind === 'feed' ? 1.2 : 1.6; a.attn = 2;
    if (kind === 'feed') { a.call = 25; if (a.st !== 'sleep') { a.mv = false; a.t = 0.6; } if (a.rnd() < 0.6) a.sT = min(a.sT, 0.4); } else if (a.mv && a.next !== 'sleep') { free(a); set(a, 'look', a.rT + 1); }
  }
  /** Deneme sahnesi için: hayvanı bir duruma sabitler */
  function force(id, st, x, z, yaw, o = {}) { const a = byId.get(id); if (!a) return; free(a); Object.assign(a, { forced: true, fresh: false, x, z, yaw, mv: false, st, t: 1e9, el: 0, fy: NaN }, o); if (o.mv) { a.next = 'look'; a.nextT = 1e9; } const j = a.goat ? 7 : 6; a.p[j] = st === 'rest' || st === 'sleep' ? 1 : 0; return a; }
  function stats() { return { goat: goatRig.mesh.geometry.index.count / 3, hen: henRig.mesh.geometry.index.count / 3, chick: chkRig.mesh.geometry.index.count / 3, gull: gullRig.mesh.geometry.index.count / 3, fly: flies.geometry.index.count / 3 }; }
  return api;
}
const EAR = toModel(0.046, 0.03, -0.012), HORN = toModel(0, 0.045, -0.004), BEARD = toModel(0, -0.058, 0.115);
// oğlak kafası: burun kısalır, alın yuvarlanır (kafa eksenlerinde ölçek)
const ID = local(M(), 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0), KID = (() => { const a = local(M(), 0, G.head[0], G.head[1], G.tilt, 0, 0, 1, 1, 1, 0, 0, 0), b = local(M(), 0, G.head[0], G.head[1], 0, 0, 0, 1.06, 1.12, 0.78, 0, 0, 0), c = local(M(), 0, G.head[0], G.head[1], -G.tilt, 0, 0, 1, 1, 1, 0, 0, 0), t = M(), o = M(); mul(t, a, b); return mul(o, t, c); })();
