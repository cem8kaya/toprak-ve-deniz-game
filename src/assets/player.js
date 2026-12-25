// Çiftçi karakteri ve el aletleri. Tek SkinnedMesh gövde + poz kanalları + iki kemikli IK.
// Yerel eksen: +Z ileri, +X karakterin SOLU, y=0 ayak tabanı. Aletlerde sap +Y boyunca, ağız +Z tarafında.
import * as THREE from 'three';
import { farmMaterial, PAL } from '../shared/env.js';
import { makeRng, clamp, lerp, smoothstep } from '../shared/layout.js';

const SIDES = ['L', 'R'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Qt = () => new THREE.Quaternion();
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const col = (h) => new THREE.Color(h);
const mx = (a, b, t) => col(a).lerp(col(b), clamp(t, 0, 1));

// ---- Malzeme: köşe renginin üstüne yordamsal desen (aMat = pürüzlülük çarpanı, desen no) -------------
const P = { plain: 0, cloth: 1, floral: 2, plaid: 3, straw: 4, wood: 5, denim: 6, metal: 7, eye: 8, knit: 9, skin: 10, stripe: 11 };
const EYE = { x: 0.0405, y: 1.588, z: 0.1035, r: 0.0225 };
const PATTERN_GLSL = /* glsl */`
  { float id = floor(vMat.y + 0.5); vec3 an = abs(vBN), c = diffuseColor.rgb;
    vec2 q = an.y > max(an.x, an.z) * 1.3 ? vBind.xz : (an.x > an.z ? vBind.zy : vBind.xy);
    float fw = fwidth(q.x) + fwidth(q.y), fine = clamp(1.3 - fw * 320.0, 0.0, 1.0), mid = clamp(1.4 - fw * 60.0, 0.0, 1.0);
    if (id == 1.0 || id == 2.0 || id == 3.0 || id == 6.0 || id == 9.0 || id == 11.0) {
      c *= 0.87 + 0.26 * vnoise(q * vec2(30.0, 11.0) + 3.7);
      c *= 1.0 + 0.10 * fine * sin(q.x * 1500.0) * sin(q.y * 1500.0);
    }
    if (id == 2.0) { vec2 g = q * 24.0; g.x += mod(floor(g.y), 2.0) * 0.5; vec2 cell = floor(g), f = fract(g) - 0.5 - (hash22(cell) - 0.5) * 0.3;
      float a = atan(f.y, f.x) + hash12(cell) * 6.0, r = length(f), pet = 0.25 + 0.09 * cos(a * 5.0), h = hash12(cell + 7.0);
      vec3 fl = h < 0.45 ? vec3(0.62, 0.05, 0.07) : (h < 0.75 ? vec3(0.78, 0.36, 0.05) : vec3(0.08, 0.17, 0.42));
      vec2 lf = f - vec2(0.27, -0.24); c = mix(c, vec3(0.10, 0.22, 0.07), smoothstep(0.13, 0.08, length(lf * vec2(1.0, 1.9))) * mid);
      c = mix(c, fl, smoothstep(pet, pet - 0.07, r) * mid); c = mix(c, vec3(0.85, 0.62, 0.12), smoothstep(0.10, 0.06, r) * mid); }
    if (id == 3.0) { vec2 s = smoothstep(0.32, 0.38, abs(fract(q * 17.0) - 0.5)); c = mix(c, c * vec3(0.42, 0.5, 0.66), (s.x * 0.5 + s.y * 0.5) * mid);
      vec2 t = smoothstep(0.46, 0.48, abs(fract(q * 17.0 + 0.25) - 0.5)); c = mix(c, vec3(0.85, 0.8, 0.66), max(t.x, t.y) * 0.4 * mid); }
    if (id == 11.0) { float s = smoothstep(0.40, 0.44, abs(fract(q.x * 34.0) - 0.5)); c = mix(c, c * 0.5, s * 0.65 * mid); }
    if (id == 6.0) c *= 0.93 + 0.16 * fine * sin((q.x + q.y) * 1300.0) + 0.10 * vnoise(q * 60.0);
    if (id == 9.0) { vec2 k = q * vec2(75.0, 95.0); k.y += abs(fract(k.x) - 0.5) * 1.2; c *= 0.80 + 0.32 * smoothstep(0.1, 0.5, abs(fract(k.y) - 0.5)) * clamp(1.4 - fw * 90.0, 0.0, 1.0) + 0.06; }
    if (id == 4.0) { vec2 r2 = vBind.xz; float r = length(r2) * 210.0 + vBind.y * 210.0, a = atan(r2.x, r2.y) * 46.0;
      c *= 0.80 + 0.22 * (0.5 + 0.5 * sin(r)) * mid + 0.16 * step(0.5, fract(a / 6.2832 + floor(r / 6.2832) * 0.5)) * mid + 0.12 * vnoise(vec2(a, r * 0.16)); }
    if (id == 5.0) { float g = vnoise(vec2(vBind.x * 160.0 + vBind.z * 130.0, vBind.y * 7.0)); c *= 0.74 + 0.46 * g; c *= 0.94 + 0.10 * vnoise(vBind.yx * vec2(60.0, 300.0)); }
    if (id == 7.0) { float n = vnoise(q * 55.0) * 0.6 + vnoise(q * 190.0) * 0.4; c *= 0.80 + 0.36 * n; c = mix(c, c * vec3(1.05, 0.66, 0.42), smoothstep(0.60, 0.82, vnoise(q * 23.0 + 9.0)) * 0.55); }
    if (id == 8.0) { vec2 e = vec2(abs(vBind.x) - ${EYE.x.toFixed(4)} + 0.0016, vBind.y - ${EYE.y.toFixed(4)}); float r = length(e), aa = fwidth(r) + 1e-5;
      vec3 iris = mix(vec3(0.20, 0.085, 0.03), vec3(0.075, 0.03, 0.012), smoothstep(0.0062, 0.0132, r));
      vec3 w = vec3(0.86, 0.84, 0.80) * (1.0 - 0.35 * smoothstep(-0.002, 0.014, e.y));
      c = mix(iris, w, smoothstep(0.0132 - aa, 0.0132 + aa, r)); c = mix(vec3(0.008), c, smoothstep(0.0068 - aa, 0.0068 + aa, r));
      c = mix(vec3(1.6), c, smoothstep(0.0030 - aa, 0.0030 + aa, length(vec2(vBind.x - sign(vBind.x) * ${EYE.x.toFixed(4)} - 0.0042, e.y - 0.0052)))); }
    if (id == 10.0) c *= 0.97 + 0.06 * vnoise(q * 90.0);
    diffuseColor.rgb = c; }`;
const extendPattern = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMat; varying vec2 vMat; varying vec3 vBind; varying vec3 vBN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMat = aMat; vBind = position; vBN = normal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMat; varying vec3 vBind; varying vec3 vBN;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + PATTERN_GLSL)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor * vMat.x, 0.06, 1.0);');
};
let sharedMat = null;
const bodyMaterial = () => (sharedMat ||= farmMaterial({ vertexColors: true, roughness: 1 }, { snow: 0, extend: extendPattern, key: 'player' }));

// ---- Geometri üreticileri ---------------------------------------------------------------------------
/** Halkalardan gövde: halka = [y, rx, rz, x=0, z=0]. a=0 ön (+Z). e: süperelips üssü. */
function loft(rings, { seg = 12, a0 = 0, a1 = TAU, e = 2, shape = null, cap = [1, 1] } = {}) {
  if (rings[0][0] > rings[rings.length - 1][0]) { rings = rings.slice().reverse(); cap = [cap[1], cap[0]]; }
  const closed = a1 - a0 > TAU - 1e-3, n = closed ? seg : seg + 1, pos = [], ix = [];
  rings.forEach(([y, rx, rz = rx, x = 0, z = 0], i) => {
    for (let j = 0; j < n; j++) {
      const a = a0 + ((a1 - a0) * j) / seg, s = Math.sin(a), c = Math.cos(a), k = e === 2 ? 1 : (Math.abs(s) ** e + Math.abs(c) ** e) ** (-1 / e), m = k * (shape ? shape(a, y, i) : 1);
      pos.push(x + rx * s * m, y, z + rz * c * m);
    }
  });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n; ix.push(a, b, d, a, d, c);
  }
  const fan = (i, up) => { const r = rings[i], id = pos.length / 3; pos.push(r[3] || 0, r[0] + (up ? 1 : -1) * Math.min(r[1], r[2] ?? r[1]) * 0.25, r[4] || 0);
    for (let j = 0; j < seg; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); up ? ix.push(a, b, id) : ix.push(b, a, id); } };
  if (closed && cap[0]) fan(0, false); if (closed && cap[1]) fan(rings.length - 1, true);
  return mesh(pos, ix);
}
function mesh(pos, ix) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }
/** Yol boyunca değişken yarıçaplı boru. r: sayı | (t)=>sayı|[ra,rb]; ref: 'ra' yönü ipucu. */
function tube(pts, r, { seg = 6, ref = [0, 0, 1], cap = 0.6, n = 0 } = {}) {
  let path = pts.map((p) => V(...p)); if (n) path = new THREE.CatmullRomCurve3(path).getPoints(n);
  const pos = [], ix = [], N = V(...ref), T = V(), Bn = V(), m = path.length, last = [];
  for (let i = 0; i < m; i++) {
    T.subVectors(path[Math.min(m - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
    N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.set(T.y, -T.x, 0.01).addScaledVector(T, -T.y * T.x + T.x * T.y); N.normalize(); Bn.crossVectors(T, N);
    const q = typeof r === 'function' ? r(i / (m - 1)) : r, ra = q.length ? q[0] : q, rb = q.length ? q[1] : q;
    for (let j = 0; j < seg; j++) { const a = (j / seg) * TAU, c = Math.cos(a) * ra, s = Math.sin(a) * rb; pos.push(path[i].x + N.x * c + Bn.x * s, path[i].y + N.y * c + Bn.y * s, path[i].z + N.z * c + Bn.z * s); }
    if (i === 0 || i === m - 1) last.push([path[i].clone().addScaledVector(T, (i ? 1 : -1) * Math.min(ra, rb) * cap), i]);
    if (i) for (let j = 0; j < seg; j++) { const a = (i - 1) * seg + j, b = (i - 1) * seg + ((j + 1) % seg); ix.push(a, b, b + seg, a, b + seg, a + seg); }
  }
  last.forEach(([p, i], k) => { const id = pos.length / 3; pos.push(p.x, p.y, p.z); for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); k ? ix.push(a, b, id) : ix.push(b, a, id); } });
  return mesh(pos, ix);
}
/** Eşit sayıda noktalı kesitleri birleştirir (düz yüzeyli demir parçalar). Kesit CCW: ilerleme yönünden bakınca saat yönü tersi. */
function slab(rows) {
  const pos = [], n = rows[0].length, tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; tri(a, b, d); tri(a, d, c); }
  const A = rows[0], Z = rows[rows.length - 1]; for (let j = 1; j < n - 1; j++) { tri(A[0], A[j + 1], A[j]); tri(Z[0], Z[j], Z[j + 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
const ball = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
const cyl = (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s);

class Geo {
  constructor(skin) { Object.assign(this, { skin, p: [], n: [], c: [], m: [], si: [], sw: [], ix: [] }); }
  /** color: hex|Color|fn(x,y,z,nx,ny,nz); mat: [pürüz, desen]; w: kemik no | fn(x,y,z)->[[kemik,ağırlık]] ; xf: {p,r,s} */
  add(g, color, mat = [0.9, 0], w = 0, xf = null) {
    if (xf) { const s = xf.s ?? 1; g.applyMatrix4(new THREE.Matrix4().compose(V(...(xf.p || [0, 0, 0])), Qt().setFromEuler(new THREE.Euler(...(xf.r || [0, 0, 0]))), Array.isArray(s) ? V(...s) : V(s, s, s))); }
    const P0 = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3, c = new THREE.Color();
    for (let i = 0; i < P0.count; i++) {
      const x = P0.getX(i), y = P0.getY(i), z = P0.getZ(i), a = N.getX(i), b = N.getY(i), d = N.getZ(i);
      this.p.push(x, y, z); this.n.push(a, b, d); c.set(typeof color === 'function' ? color(x, y, z, a, b, d) : color); this.c.push(c.r, c.g, c.b); this.m.push(mat[0], mat[1]);
      if (this.skin) { const l = typeof w === 'function' ? w(x, y, z) : [[w, 1]]; for (let k = 0; k < 4; k++) { this.si.push(l[k] ? l[k][0] : 0); this.sw.push(l[k] ? l[k][1] : 0); } }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.ix.push(base + g.index.getX(i)); else for (let i = 0; i < P0.count; i++) this.ix.push(base + i);
    g.dispose(); return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    F('position', this.p, 3); F('normal', this.n, 3); F('color', this.c, 3); F('aMat', this.m, 2);
    if (this.skin) { g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4)); F('skinWeight', this.sw, 4); }
    g.setIndex(this.ix); return g;
  }
}

// ---- İskelet (bağlama pozu: kollar aşağı, avuçlar gövdeye bakar) --------------------------------------
const SH = { x: 0.176, y: 1.335 }, UA = 0.27, FA = 0.245, TH = 0.41, SN = 0.385, ANK = 0.085, HIPX = 0.092, BALL = 0.125, HEEL = -0.07;
const RIG = [['hips', -1, 0, 0.92, 0], ['spine', 0, 0, 1.02, 0], ['chest', 1, 0, 1.17, 0], ['neck', 2, 0, 1.39, -0.01], ['head', 3, 0, 1.455, 0], ['lid', 4, 0, EYE.y, EYE.z], ['brow', 4, 0, 1.62, 0.11], ['mouth', 4, 0, 1.507, 0.112]];
const B = {};
for (const [s, k] of [['L', 1], ['R', -1]]) {
  const b = RIG.length, x = k * SH.x, w = SH.y - UA - FA;
  RIG.push(['clav' + s, 2, k * 0.04, 1.335, 0], ['uarm' + s, b, x, SH.y, 0], ['farm' + s, b + 1, x, SH.y - UA, 0], ['hand' + s, b + 2, x, w, 0], ['f1' + s, b + 3, x, w - 0.088, 0], ['f2' + s, b + 4, x, w - 0.127, 0], ['th' + s, b + 3, x - k * 0.006, w - 0.03, 0.03],
    ['tail' + s, 4, k * 0.1, 1.53, -0.03], ['thigh' + s, 0, k * HIPX, ANK + SN + TH, 0], ['shin' + s, b + 8, k * HIPX, ANK + SN, 0], ['foot' + s, b + 9, k * HIPX, ANK, 0], ['toe' + s, b + 10, k * HIPX, 0.022, BALL]);
}
RIG.forEach((r, i) => { B[r[0]] = i; });
const BP = RIG.map((r) => V(r[2], r[3], r[4]));
const GRIP = 0.082, GRIPX = 0.03;   // avuç içindeki sap merkezi (bilekten)

const blend2 = (a, b, y, y0, y1) => { const t = smoothstep(y0, y1, y); return t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]; };   // y0:a -> y1:b
const wTorso = (x, y) => (y < 1.0 ? blend2(B.hips, B.spine, y, 0.95, 1.05) : y < 1.13 ? blend2(B.spine, B.chest, y, 1.05, 1.2) : y < 1.36 ? blend2(B.spine, B.chest, y, 1.05, 1.2) : blend2(B.chest, B.neck, y, 1.37, 1.42));
const wArm = (s) => (x, y) => blend2(B['farm' + s], B['uarm' + s], y, SH.y - UA - 0.045, SH.y - UA + 0.045);
const wLeg = (s) => (x, y) => blend2(B['shin' + s], B['thigh' + s], y, ANK + SN - 0.06, ANK + SN + 0.06);
const wFoot = (s) => (x, y, z) => (y > 0.075 ? blend2(B['foot' + s], B['shin' + s], y, 0.075, 0.13) : blend2(B['foot' + s], B['toe' + s], z, BALL - 0.03, BALL + 0.03));

// ---- Görünümler ---------------------------------------------------------------------------------------
const LOOKS = [
  { skin: 0xd8a273, blush: 0xc06f4a, hair: 0x4a3d34, brow: 0x3a2e27, lips: 0x9a5140, shirt: 0xe9e0cc, shirtP: P.stripe, sleeve: 'long', pants: 0x5b5048, pantsP: P.cloth, baggy: 0.75, boots: 0x2b2a2a, chestK: 1.05, waistK: 1.05, hipK: 1, belly: 0.014, noseK: 1.2, lash: 0x3a2a20 },
  { skin: 0xd9a777, blush: 0xcf7a5c, hair: 0x3b2a20, brow: 0x3b2a20, lips: 0xb0503f, shirt: 0xa65a55, shirtP: P.cloth, sleeve: 'long', pants: 0x35566b, pantsP: P.floral, baggy: 1, boots: 0x5a2f2c, chestK: 0.93, waistK: 0.96, hipK: 1.06, belly: 0.004, bust: 0.018, noseK: 0.88, lash: 0x1c120c },
  { skin: 0xd49b69, blush: 0xb96a45, hair: 0x2e211a, brow: 0x2a1e17, lips: 0xa15b45, shirt: 0xd8d2c0, shirtP: P.plaid, sleeve: 'roll', pants: 0x47627f, pantsP: P.denim, baggy: 0.25, boots: 0x4a5136, chestK: 1.02, waistK: 0.92, hipK: 0.96, belly: 0, noseK: 1, lash: 0x2a1c14 },
  { skin: 0xe0b084, blush: 0xd98463, hair: 0x7a4a28, brow: 0x5d3820, lips: 0xb8564a, shirt: 0xd99a3c, shirtP: P.cloth, sleeve: 'roll', pants: 0x4f6a5a, pantsP: P.cloth, baggy: 0.3, boots: 0x8a4a32, chestK: 0.9, waistK: 0.84, hipK: 1.02, belly: 0, bust: 0.016, noseK: 0.85, lash: 0x1c120c },
];

const HC = V(0, 1.583, 0.006);
/** Birim yönden baş yüzeyi (çene daralması, yanak, alın). */
function headPt(x, y, z, off, out) {
  let px = x * (0.107 + off), py = y * (0.137 + off), pz = z * (0.119 + off);
  if (y < 0) { const t = y * y; px *= 1 - 0.34 * t; pz *= z > 0 ? 1 - 0.06 * t : 1 - 0.42 * t; }
  const ck = Math.exp(-((Math.abs(x) - 0.55) ** 2 + (y + 0.3) ** 2) / 0.07) * Math.max(z, 0); px *= 1 + 0.05 * ck; pz += 0.006 * ck;
  if (z < 0 && y > -0.3) pz *= 1.05;
  if (z > 0) pz -= 0.006 * Math.exp(-((Math.abs(x) - 0.36) ** 2 + (y - 0.05) ** 2) / 0.03);   // göz çukuru
  return out.set(HC.x + px, HC.y + py, HC.z + pz);
}
/** Baş yüzeyinin üstüne kabuk (saç, yazma). h(x,y,z) -> kalınlık; negatif bölge atılır. */
function headShell(h, w = 22, hh = 16) {
  const g = new THREE.SphereGeometry(1, w, hh), p = g.attributes.position, o = V(), H = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = h(x, y, z); H.push(k); headPt(x, y, z, Math.max(k, -0.006), o); p.setXYZ(i, o.x, o.y, o.z); }
  const ix = []; for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2); if (Math.max(H[a], H[b], H[c]) > -0.004) ix.push(a, b, c); }
  g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal, row = w + 1; for (let j = 0; j <= hh; j++) { const a = j * row, b = a + w; o.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, o.x, o.y, o.z); n.setXYZ(b, o.x, o.y, o.z); }
  return g;
}

function buildBody(look) {
  const L = LOOKS[look], G = new Geo(true), mud = 0x6b4a31;
  const cloth = (hex, ao = 1) => (x, y, z, nx, ny) => mx(hex, 0x2a1c14, (0.10 + 0.22 * clamp(-ny, 0, 1)) * ao);
  // --- Baş
  G.add(headShell(() => 0, 24, 18), (x, y, z) => {
    const dx = Math.abs(x) - 0.062, ck = Math.exp(-(dx * dx + (y - 1.543) ** 2) / 0.0007) * (z > 0.03 ? 1 : 0), sock = Math.exp(-((Math.abs(x) - EYE.x) ** 2 + (y - EYE.y) ** 2) / 0.0006) * (z > 0.03 ? 1 : 0);
    const c = mx(L.skin, L.blush, 0.55 * ck).lerp(col(0x7a4a33), 0.22 * sock + 0.35 * smoothstep(1.475, 1.445, y));
    if (look === 0) c.lerp(col(0x7b6656), 0.35 * smoothstep(1.53, 1.5, y) * (z > -0.03 ? 1 : 0)); return c;
  }, [0.62, P.skin], B.head);
  for (const k of [1, -1]) {
    G.add(ball(1, 7, 6), mx(L.skin, L.blush, 0.45), [0.65, P.skin], B.head, { p: [k * 0.107, 1.573, -0.006], r: [0, k * 0.35, k * -0.12], s: [0.012, 0.03, 0.021] });
    G.add(ball(EYE.r, 12, 9), 0xffffff, [0.14, P.eye], B.head, { p: [k * EYE.x, EYE.y, EYE.z] });
    G.add(new THREE.SphereGeometry(EYE.r * 1.09, 11, 5, 0, TAU, 0, Math.PI / 2), (x, y) => (y < EYE.y + 0.003 ? col(L.lash) : mx(L.skin, L.blush, 0.3)), [0.65, P.skin], B.lid, { p: [k * EYE.x, EYE.y, EYE.z] });
    if (look === 1 || look === 3) G.add(tube([[k * 0.056, 1.590, 0.117], [k * 0.063, 1.594, 0.110], [k * 0.068, 1.600, 0.102]], (t) => 0.0024 * (1 - t * 0.8), { seg: 4 }), L.lash, [0.8, 0], B.head);
    const bw = look === 0 ? 0.0066 : look === 2 ? 0.0055 : 0.0038;
    G.add(tube([[k * 0.018, 1.622, 0.121], [k * 0.034, 1.630, 0.118], [k * 0.050, 1.629, 0.110], [k * 0.064, 1.621, 0.098]], (t) => [bw * 0.7, bw * (1 - 0.7 * t * t)], { seg: 5, ref: [0, 0, 1] }), L.brow, [1, 0], B.brow);
  }
  const nk = L.noseK; G.add(ball(1, 9, 7), (x, y, z) => mx(L.skin, L.blush, 0.25 + smoothstep(0.128, 0.142, z) * 0.35), [0.55, P.skin], B.head, { p: [0, 1.546, 0.124], r: [0.25, 0, 0], s: [0.0155 * nk, 0.0215 * nk, 0.0205 * nk] });
  G.add(tube([[-0.021, 1.513, 0.112], [-0.011, 1.5075, 0.1185], [0, 1.5058, 0.1205], [0.011, 1.5075, 0.1185], [0.021, 1.513, 0.112]], (t) => { const s = Math.sin(Math.PI * clamp(t, 0.08, 0.92)); return [0.0045 * s + 0.0006, 0.0035 * s + 0.0008]; }, { seg: 6 }), (x, y) => (y > 1.5085 ? col(0x5a2320) : col(L.lips)), [0.5, 0], B.mouth);
  if (look === 0) for (const k of [1, -1]) G.add(tube([[k * 0.001, 1.5215, 0.128], [k * 0.014, 1.5215, 0.1285], [k * 0.028, 1.5165, 0.119], [k * 0.039, 1.512, 0.106], [k * 0.046, 1.5165, 0.096]], (t) => { const s = t < 0.35 ? 0.0092 : 0.0092 * (1 - (t - 0.35) / 0.68); return [s * 0.75, s]; }, { seg: 6 }), L.hair, [1, 0], B.head);
  // boyun
  G.add(loft([[1.35, 0.056, 0.054, 0, -0.008], [1.40, 0.051, 0.05, 0, -0.008], [1.475, 0.052, 0.055, 0, -0.012]], { seg: 10, cap: [0, 0] }), (x, y) => mx(L.skin, 0x7a4a33, 0.12 + 0.5 * smoothstep(1.42, 1.465, y)), [0.65, P.skin], (x, y) => (y < 1.385 ? [[B.chest, 1]] : blend2(B.neck, B.head, y, 1.41, 1.47)));
  // --- Saç ve başlık
  const hairC = (x, y, z) => mx(L.hair, 0x120b08, 0.35 * smoothstep(1.6, 1.5, y)).multiplyScalar(0.86 + 0.28 * Math.abs(Math.sin(x * 210 + z * 60)));
  if (look === 0) {
    G.add(headShell((x, y, z) => 0.007 * smoothstep(0.32, 0.05, z + Math.abs(y) * 0.1) * smoothstep(-0.62, -0.42, y) - 0.0062 * (z > 0.3 || y < -0.6 ? 1 : 0)), hairC, [0.9, 0], B.head);
    const cap = 0x6f6252, capC = (x, y, z, nx, ny) => mx(cap, 0x2c241c, 0.12 + 0.4 * clamp(-ny, 0, 1));
    G.add(loft([[1.640, 0.108, 0.122], [1.652, 0.119, 0.134], [1.668, 0.133, 0.150], [1.690, 0.139, 0.158, 0, 0.004], [1.712, 0.128, 0.145, 0, 0.004], [1.728, 0.095, 0.108], [1.737, 0.045, 0.05]], { seg: 18, shape: (a, y) => 1 + 0.018 * Math.sin(a * 8) * smoothstep(1.735, 1.69, y) }), capC, [1, P.cloth], B.head, { p: [0, 0.0, 0.004] });
    G.add(loft([[-0.008, 0.10, 0.075], [0.0, 0.108, 0.082], [0.007, 0.10, 0.075]], { seg: 16, e: 2.2 }), (x, y, z, nx, ny) => mx(cap, 0x2c241c, 0.3 + 0.35 * clamp(-ny, 0, 1)), [1, P.cloth], B.head, { p: [0, 1.644, 0.112], r: [0.2, 0, 0] });
    G.add(ball(0.009, 6, 4), cap, [1, P.cloth], B.head, { p: [0, 1.746, 0.004] });
  } else if (look === 1) {
    for (const k of [1, -1]) G.add(tube([[k * 0.001, 1.662, 0.094], [k * 0.026, 1.656, 0.099], [k * 0.054, 1.639, 0.089], [k * 0.078, 1.606, 0.066], [k * 0.090, 1.565, 0.040]], (t) => [0.0075, 0.017 * (1 - 0.45 * t)], { seg: 6, n: 8 }), hairC, [0.7, 0], B.head);
    const sc = 0xf0e6d2, scC = (x, y, z, nx, ny) => mx(sc, 0x6a4636, 0.06 + 0.32 * clamp(-ny, 0, 1));
    const edge = (x, y, z) => { const yy = (y - 0.02) / 0.72, xx = x / 0.80; return Math.sqrt(xx * xx + yy * yy); };   // yüz açıklığı elipsi
    G.add(headShell((x, y, z) => (z > 0.1 ? lerp(-0.012, 0.015, smoothstep(0.82, 0.98, edge(x, y, z))) : 0.015) + 0.004 * Math.sin(y * 9 + z * 5) * (z < 0.2 ? 1 : 0), 26, 20), scC, [1, P.floral], B.head);
    G.add(loft([[1.352, 0.115, 0.098, 0, -0.012], [1.385, 0.094, 0.088, 0, -0.008], [1.425, 0.078, 0.08, 0, 0.004], [1.465, 0.082, 0.092, 0, 0.004]], { seg: 14, shape: (a) => 1 + 0.035 * Math.sin(a * 7) }), scC, [1, P.floral], (x, y) => blend2(B.chest, B.head, y, 1.375, 1.455));
    G.add(ball(1, 8, 6), scC, [1, P.floral], B.chest, { p: [0, 1.31, -0.118], r: [0.12, 0, 0], s: [0.10, 0.12, 0.022] });
    for (const k of [1, -1]) G.add(tube([[0, 1.405, 0.088], [k * 0.022, 1.375, 0.118], [k * 0.036, 1.325, 0.132]], (t) => [0.007, 0.011 + 0.012 * t], { seg: 6 }), scC, [1, P.floral], (x, y) => blend2(B.chest, B.head, y, 1.36, 1.41));
    G.add(ball(0.017, 7, 5), scC, [1, P.floral], B.head, { p: [0, 1.418, 0.086], s: [1.2, 0.9, 0.9] });
    const o = V(), oya = [0xc23a3a, 0x3f7f5a, 0xe0a030]; for (let i = 0; i < 15; i++) { const a = -2.25 + (i / 14) * 4.5, x = Math.sin(a) * 0.80 * 0.93, y = 0.02 + Math.cos(a) * 0.72 * 0.93; headPt(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)), 0.012, o); G.add(new THREE.OctahedronGeometry(0.0062), oya[i % 3], [0.8, 0], B.head, { p: [o.x, o.y, o.z] }); }
  } else {
    const girl = look === 3;
    G.add(headShell((x, y, z) => { const f = z > 0 ? (girl ? smoothstep(0.40, 0.62, y + 0.35 * Math.abs(x) + (Math.abs(x) > 0.72 ? 0.5 : 0) + 0.06 * Math.sin(x * 9)) : smoothstep(0.50, 0.64, y + 0.12 * Math.abs(x) + (Math.abs(x) > 0.86 ? 0.35 : 0))) : 1; return lerp(-0.01, girl ? 0.013 : 0.010, f * smoothstep(-0.72, -0.5, y)); }, 26, 18), hairC, [0.75, 0], B.head);
    if (girl) for (const k of [1, -1]) {
      const pth = [[k * 0.098, 1.535, -0.03], [k * 0.120, 1.475, 0.0], [k * 0.122, 1.41, 0.05], [k * 0.112, 1.33, 0.115], [k * 0.104, 1.25, 0.138], [k * 0.100, 1.19, 0.138]];
      G.add(tube(pth, (t) => { const s = (0.0215 - 0.007 * t) * (0.84 + 0.24 * Math.abs(Math.sin(t * Math.PI * 7))); return [s * 0.86, s]; }, { seg: 7, n: 22 }), (x, y, z) => mx(L.hair, 0x1c100a, 0.45 * (1 - Math.abs(Math.sin(((1.535 - y) / 0.345) * Math.PI * 7)))), [0.75, 0], B['tail' + (k > 0 ? 'L' : 'R')]);
      G.add(tube([[k * 0.100, 1.196, 0.138], [k * 0.100, 1.183, 0.138]], 0.0155, { seg: 7 }), 0xb23a3a, [0.9, 0], B['tail' + (k > 0 ? 'L' : 'R')]);
      G.add(tube([[k * 0.100, 1.187, 0.138], [k * 0.101, 1.16, 0.139], [k * 0.101, 1.138, 0.136]], (t) => 0.013 * (1 - 0.7 * t), { seg: 6 }), hairC, [0.75, 0], B['tail' + (k > 0 ? 'L' : 'R')]);
    }
    const hatC = (x, y, z, nx, ny) => mx(girl ? 0xe6c983 : 0xd9b566, 0x7a5220, 0.05 + 0.5 * clamp(-ny, 0, 1)), wav = (a, y, i) => (i >= 1 && i <= 4 ? 1 + 0.025 * Math.sin(a * 3 + 1) + 0.018 * Math.sin(a * 7) : 1), R = girl ? 0.232 : 0.215;
    const hat = loft([[-0.006, 0.112, 0.126], [-0.016, 0.165, 0.178], [-0.026, R, R + 0.012], [-0.020, R + 0.003, R + 0.015], [-0.006, 0.165, 0.178], [0.004, 0.121, 0.135], [0.030, 0.118, 0.131], [0.062, 0.108, 0.120], [0.084, 0.086, 0.096], [0.091, 0.045, 0.05]], { seg: 22, shape: wav, cap: [0, 1] });
    const hx = { p: [0, 1.660, -0.006], r: [-0.10, 0, look === 2 ? 0.05 : -0.03] };
    G.add(hat, hatC, [0.95, P.straw], B.head, hx);
    G.add(loft([[0.004, 0.1235, 0.1375], [0.012, 0.1245, 0.1385], [0.028, 0.121, 0.134]], { seg: 22, cap: [0, 0] }), girl ? 0xb5443c : 0x3f4a55, [0.9, P.cloth], B.head, hx);
  }
  // --- Gövde
  const ck = L.chestK, wk = L.waistK, hk = L.hipK, bl = L.belly, bu = L.bust || 0;
  const TR = [[0.93, 0.155 * hk, 0.118, 0, bl * 0.3], [0.985, 0.150 * wk, 0.112 + bl * 0.6, 0, bl], [1.05, 0.146 * wk, 0.108 + bl, 0, bl], [1.12, 0.153 * lerp(wk, ck, 0.5), 0.111 + bl * 0.6 + bu * 0.3, 0, bl * 0.6 + bu * 0.3], [1.19, 0.164 * ck, 0.115 + bu * 0.6, 0, bu * 0.6], [1.26, 0.171 * ck, 0.117 + bu * 0.3, 0, bu * 0.3], [1.312, 0.172 * ck, 0.110], [1.345, 0.156 * ck, 0.098, 0, -0.004], [1.372, 0.118, 0.084, 0, -0.007], [1.392, 0.080, 0.070, 0, -0.008], [1.406, 0.064, 0.062, 0, -0.008]];
  const grow = (rs, d, y0 = -9, y1 = 9) => rs.filter((r) => r[0] >= y0 && r[0] <= y1).map((r) => [r[0], r[1] + d, r[2] + d, r[3] || 0, r[4] || 0]);
  G.add(loft(TR, { seg: 20, e: 2.35, cap: [0, 0] }), cloth(L.shirt, 0.7), [0.95, L.shirtP], wTorso);
  // yaka
  if (look !== 1) G.add(loft([[1.378, 0.082, 0.072, 0, -0.004], [1.398, 0.073, 0.068, 0, -0.008], [1.420, 0.066, 0.064, 0, -0.010], [1.412, 0.057, 0.056, 0, -0.01]], { seg: 14, a0: 0.28, a1: TAU - 0.28, cap: [0, 0] }), cloth(look === 2 ? 0xc9c2ae : L.shirt, 1), [0.95, look === 0 ? P.cloth : L.shirtP], (x, y) => blend2(B.chest, B.neck, y, 1.38, 1.45));
  // pantolon kalçası
  const pel = [[0.790, 0.045, 0.05, 0, -0.012], [0.806, 0.090 * hk, 0.078, 0, -0.012], [0.850, 0.150 * hk, 0.108, 0, -0.010], [0.90, 0.169 * hk, 0.123, 0, -0.005], [0.95, 0.164 * hk, 0.124, 0, bl * 0.3], [0.985, 0.158 * wk + 0.004, 0.119 + bl * 0.6, 0, bl]];
  G.add(loft(pel, { seg: 18, e: 2.3, cap: [1, 0] }), cloth(L.pants), [0.95, L.pantsP], (x, y) => { if (y > 0.9) return blend2(B.hips, B.spine, y, 0.955, 1.06); const t = 0.55 * smoothstep(0.90, 0.80, y), l = smoothstep(-0.05, 0.05, x); return [[B.hips, 1 - t], [B.thighL, t * l], [B.thighR, t * (1 - l)]]; });
  // --- Bacak, çizme
  const bg = L.baggy;
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const x = k * HIPX, puff = (y) => bg * 0.036 * Math.exp(-((y - 0.56) ** 2) / 0.028);
    const legR = [[0.955, 0.045, 0.05], [0.93, 0.074, 0.088], [0.885, 0.085 * hk, 0.107], [0.82, 0.088 * hk, 0.107], [0.74, 0.083, 0.096], [0.65, 0.075, 0.083], [0.56, 0.067, 0.074], [0.50, 0.063, 0.070], [0.47, 0.062, 0.069], [0.44, 0.061, 0.067], [0.39, 0.060, 0.064], [0.34, 0.056, 0.058], [0.30, 0.046, 0.048]].map(([y, a, b]) => [y, a + puff(y) + bg * 0.004, b + puff(y) + bg * 0.004, x + k * puff(y) * 0.5, 0.002]);
    G.add(loft(legR, { seg: 13, cap: [0, 1], shape: (a, y) => 1 + (0.012 + 0.028 * bg) * Math.sin(a * 5 + y * 40) * smoothstep(0.9, 0.6, y) }), (px, y, z, nx, ny) => cloth(L.pants)(px, y, z, nx, ny).lerp(col(mud), 0.28 * smoothstep(0.62, 0.36, y) * (z > 0 ? 1 : 0.5)), [0.95, L.pantsP], wLeg(s));
    const bt = L.boots, bc = (px, y, z, nx, ny) => mx(bt, mud, 0.62 * smoothstep(0.10, 0.01, y) + 0.12 * smoothstep(0.3, 0.1, y)).multiplyScalar(1 + 0.25 * clamp(ny, 0, 1));
    G.add(loft([[0.045, 0.041, 0.055, x, -0.012], [0.09, 0.043, 0.052, x, -0.010], [0.13, 0.047, 0.053, x, -0.006], [0.20, 0.055, 0.060, x, -0.004], [0.27, 0.060, 0.063, x, -0.002], [0.318, 0.063, 0.065, x, 0], [0.326, 0.068, 0.070, x, 0], [0.340, 0.068, 0.070, x, 0], [0.343, 0.061, 0.063, x, 0], [0.325, 0.054, 0.056, x, 0]], { seg: 13, cap: [0, 0] }), bc, [0.42, 0], wFoot(s));
    G.add(tube([[x, 0.046, -0.066], [x, 0.050, -0.045], [x, 0.053, 0.0], [x, 0.050, 0.05], [x + k * 0.002, 0.044, 0.10], [x + k * 0.003, 0.039, 0.15], [x + k * 0.001, 0.034, 0.188]], (t) => [[0.034, 0.033], [0.044, 0.041], [0.046, 0.043], [0.043, 0.045], [0.037, 0.050], [0.030, 0.049], [0.020, 0.036]][Math.round(t * 6)], { seg: 10, ref: [0, 1, 0], cap: 0.7 }), bc, [0.42, 0], wFoot(s));
    G.add(loft([[0.0, 0.049, 0.139], [0.006, 0.0525, 0.1435], [0.022, 0.0525, 0.1435], [0.026, 0.048, 0.138]].map((r) => [...r, x + k * 0.002, 0.0625]), { seg: 18, e: 2.5, shape: (a) => 1 - 0.13 * (Math.cos(a) < 0 ? Math.cos(a) ** 2 * Math.abs(Math.sin(a)) * 2 : 0) }), mx(bt, mud, 0.55), [0.8, 0], wFoot(s));
  }
  // --- Kol ve el
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const x = k * SH.x, f = lerp(1, ck, 0.6), long = L.sleeve === 'long', wrk = (a, y) => 1 + 0.035 * Math.sin(a * 3 + y * 55);
    const top = [[1.384, 0.020, 0.024], [1.374, 0.037, 0.043], [1.354, 0.050, 0.056], [1.322, 0.0575, 0.061], [1.27, 0.058, 0.060], [1.20, 0.054, 0.056], [1.13, 0.050, 0.052], [1.09, 0.049, 0.051], [1.065, 0.049, 0.051], [1.04, 0.048, 0.050]];
    const low = long ? [[1.0, 0.049, 0.050], [0.94, 0.046, 0.047], [0.875, 0.043, 0.045], [0.853, 0.036, 0.039], [0.846, 0.037, 0.041], [0.826, 0.036, 0.040], [0.824, 0.028, 0.032]] : [[1.02, 0.047, 0.048]];
    const sh = [...top, ...low].map(([y, a, b]) => [y, a * f, b * f, x - k * (y > 1.29 ? (y - 1.29) * 0.22 : 0), 0]);
    G.add(loft(sh, { seg: 12, shape: wrk, cap: [0, 1] }), cloth(L.shirt, 0.9), [0.95, L.shirtP], wArm(s));
    if (!long) {
      G.add(loft([[1.062, 0.046, 0.047], [1.058, 0.057, 0.058], [1.045, 0.060, 0.061], [1.028, 0.058, 0.059], [1.018, 0.055, 0.056], [1.014, 0.044, 0.045]].map((r) => [r[0], r[1] * f, r[2] * f, x, 0]), { seg: 12, cap: [0, 0], shape: wrk }), cloth(L.shirt, 1.2), [0.95, L.shirtP], wArm(s));
      G.add(loft([[1.08, 0.040, 0.041], [1.03, 0.042, 0.043], [0.98, 0.041, 0.042], [0.92, 0.035, 0.037], [0.86, 0.028, 0.031], [0.815, 0.0245, 0.029]].map((r) => [r[0], r[1] * f, r[2] * f, x, 0]), { seg: 10, cap: [0, 0] }), (px, y, z) => mx(L.skin, L.blush, 0.2), [0.65, P.skin], wArm(s));
    }
    const w = SH.y - UA - FA, hb = B['hand' + s], sk = (px, y, z) => mx(L.skin, L.blush, 0.18 + 0.4 * smoothstep(w - 0.12, w - 0.165, y));
    G.add(loft([[w + 0.022, 0.022, 0.026], [w + 0.004, 0.0235, 0.0285], [w - 0.03, 0.0235, 0.037], [w - 0.065, 0.021, 0.0415], [w - 0.088, 0.0165, 0.040], [w - 0.096, 0.010, 0.034]].map((r) => [...r, x, 0]), { seg: 10, e: 2.4 }), sk, [0.65, P.skin], hb);
    [[0.0295, 0.068, 0.0098], [0.0102, 0.076, 0.0104], [-0.0095, 0.071, 0.0100], [-0.0282, 0.057, 0.0090]].forEach(([z, len, r]) => {
      const y0 = w - 0.080, y1 = w - 0.127; G.add(tube([[x, y0, z], [x, w - 0.104, z], [x, y1 + 0.006, z * 0.99], [x, y1 - 0.008, z * 0.98], [x, w - 0.088 - len + 0.004, z * 0.95]], (t) => r * (1.06 - 0.22 * t), { seg: 6, cap: 0.8 }), sk, [0.65, P.skin], (px, y) => (y > w - 0.1 ? blend2(B['f1' + s], hb, y, w - 0.096, w - 0.082) : blend2(B['f2' + s], B['f1' + s], y, y1 - 0.007, y1 + 0.007)));
    });
    G.add(tube([[x - k * 0.002, w - 0.018, 0.018], [x - k * 0.007, w - 0.040, 0.037], [x - k * 0.012, w - 0.064, 0.049], [x - k * 0.017, w - 0.084, 0.052]], (t) => 0.0128 - 0.0028 * t, { seg: 6, cap: 0.8 }), sk, [0.65, P.skin], (px, y, z) => blend2(B['th' + s], hb, y, w - 0.038, w - 0.022));
  }
  // --- Görünüme özel giysi
  const band = (y0, y1, d, c, mat, o = {}) => { const yy = [y0, lerp(y0, y1, 0.25), lerp(y0, y1, 0.75), y1], at = (y) => { let i = 0; while (i < TR.length - 2 && TR[i + 1][0] < y) i++; const t = clamp((y - TR[i][0]) / (TR[i + 1][0] - TR[i][0]), 0, 1), q = (j) => lerp(TR[i][j] || 0, TR[i + 1][j] || 0, t); return [y, q(1), q(2), q(3), q(4)]; };
    G.add(loft(yy.map((y, i) => { const r = at(y), e = i === 0 || i === 3 ? d * 0.3 : d; return [r[0], r[1] + e, r[2] + e, 0, r[4]]; }), { seg: 20, e: 2.35, cap: [0, 0], ...o }), c, mat, wTorso); };
  const vest = (c, mat, open, d, y0) => { // önü açık yelek: kenar sütunları gömleğe dalar
    const r = grow(TR, d, y0, 1.356); r[0] = [y0, r[0][1] + 0.006, r[0][2] + 0.006, 0, r[0][4]]; r.unshift([y0 - 0.006, r[0][1] - 0.016, r[0][2] - 0.016, 0, r[0][4]]);
    G.add(loft(r, { seg: 22, a0: open, a1: TAU - open, e: 2.35, cap: [0, 0], shape: (a, y) => { const o = Math.min(a, TAU - a) - open - 0.13 * smoothstep(1.16, 1.36, y); return o < 0.05 ? 0.90 : 1; } }), c, mat, wTorso); };
  if (look === 0) {
    vest((x, y, z, nx, ny) => mx(0x6b4a35, 0x241812, 0.15 + 0.35 * clamp(-ny, 0, 1)), [1, P.cloth], 0.34, 0.016, 0.965);
    band(0.945, 1.022, 0.016, (x, y) => mx(0xa8322c, 0x3a1210, 0.25 + 0.3 * Math.abs(Math.sin(y * 260))), [0.95, P.cloth]);
    G.add(tube([[0.10, 0.985, 0.105], [0.115, 0.93, 0.124], [0.118, 0.86, 0.122]], (t) => [0.007, 0.018 + 0.010 * t], { seg: 6 }), mx(0xa8322c, 0x3a1210, 0.3), [0.95, P.cloth], B.hips);
    for (let i = 0; i < 3; i++) G.add(ball(0.0055, 6, 4), 0x5a4634, [0.5, 0], wTorso, { p: [0, 1.32 - i * 0.055, 0.108 + bl * 0.4 + [0, 0.009, 0.009][i]] });
  } else if (look === 1) {
    vest((x, y, z, nx, ny) => mx(0xdcc9a0, 0x5a4028, 0.1 + 0.35 * clamp(-ny, 0, 1)), [1, P.knit], 0.30, 0.017, 0.955);
    G.add(loft([[0.865, 0.172 * hk + 0.012, 0.140], [0.88, 0.171 * hk + 0.011, 0.139], [0.93, 0.166 * hk + 0.008, 0.133], [0.985, 0.157 * wk + 0.006, 0.122]], { seg: 20, e: 2.3, cap: [0, 0], shape: (a) => 1 + 0.02 * Math.sin(a * 9) }), cloth(L.shirt, 1.1), [0.95, P.cloth], (x, y) => blend2(B.hips, B.spine, y, 0.955, 1.06));
  } else if (look === 2) {
    const dc = (x, y, z, nx, ny) => mx(L.pants, 0x1c2430, 0.1 + 0.3 * clamp(-ny, 0, 1));
    band(0.955, 1.075, 0.011, dc, [0.95, P.denim]);
    const r = grow(TR, 0.011, 1.04, 1.27); G.add(loft([...r, [1.272, r[r.length - 1][1] - 0.012, r[r.length - 1][2] - 0.012, 0, r[r.length - 1][4]]], { seg: 10, a0: -0.95, a1: 0.95, e: 2.35, cap: [0, 0], shape: (a) => (Math.abs(a) > 0.93 ? 0.93 : 1) }), dc, [0.95, P.denim], wTorso);
    G.add(new THREE.BoxGeometry(0.09, 0.062, 0.008), (x, y, z) => mx(0x3c536c, 0x1c2430, y > 1.185 ? 0 : 0.25), [0.95, P.denim], wTorso, { p: [0, 1.165, 0.1265] });
    for (const k of [1, -1]) {
      G.add(tube([[k * 0.082, 1.245, 0.124], [k * 0.092, 1.31, 0.112], [k * 0.098, 1.352, 0.082], [k * 0.096, 1.378, 0.02], [k * 0.088, 1.365, -0.055], [k * 0.066, 1.30, -0.114], [k * 0.040, 1.20, -0.128], [k * 0.020, 1.06, -0.122]], () => [0.005, 0.017], { seg: 6, n: 16, ref: [0, 0, 1] }), dc, [0.95, P.denim], wTorso);
      G.add(cyl(0.0115, 0.0115, 0.006, 10), 0xc9a24a, [0.35, P.metal], wTorso, { p: [k * 0.082, 1.243, 0.132], r: [Math.PI / 2, 0, 0] });
    }
  } else {
    band(0.955, 1.0, 0.015, 0xe5d9bd, [0.95, P.cloth]);
    const apC = (x, y, z, nx, ny) => mx(0xeadfc6, 0x7a5a3c, 0.06 + 0.25 * clamp(-ny, 0, 1) + 0.16 * smoothstep(0.75, 0.6, y));   // önlük
    const wAp = (x, y) => { const t = smoothstep(0.93, 0.74, y) * 0.92, l = smoothstep(-0.05, 0.05, x); return [[B.hips, 1 - t], [B.thighL, t * l], [B.thighR, t * (1 - l)]]; };
    G.add(loft([[0.59, 0.182, 0.150, 0, 0.012], [0.60, 0.184, 0.155, 0, 0.012], [0.70, 0.186, 0.152, 0, 0.008], [0.80, 0.183, 0.146, 0, 0.003], [0.88, 0.180, 0.139, 0, 0], [0.95, 0.170, 0.132], [0.985, 0.150, 0.122]], { seg: 14, a0: -1.12, a1: 1.12, e: 2.3, cap: [0, 0], shape: (a, y) => (Math.abs(a) > 1.08 ? 0.9 : 1 + 0.018 * Math.sin(a * 8) * smoothstep(0.95, 0.65, y)) }), apC, [0.95, P.cloth], wAp);
    G.add(loft([[0.755, 0.186, 0.158], [0.765, 0.189, 0.162], [0.855, 0.187, 0.154], [0.865, 0.181, 0.144]], { seg: 8, a0: -0.5, a1: 0.5, e: 2.3, cap: [0, 0], shape: (a) => (Math.abs(a) > 0.48 ? 0.95 : 1) }), 0xcf8f4a, [0.95, P.floral], wAp);
    for (const k of [1, -1]) G.add(tube([[0, 0.978, -0.128], [k * 0.045, 0.99, -0.146], [k * 0.058, 0.965, -0.146], [k * 0.02, 0.955, -0.136]], [0.005, 0.011], { seg: 5, n: 7 }), 0xe5d9bd, [0.95, P.cloth], B.hips);
  }
  return G.build();
}

// ---- Aletler ve eşyalar ---------------------------------------------------------------------------------
const ironC = (x, y, z) => mx(0x5d6268, 0x3c3f44, 0.4), shaftC = (y0, y1) => (x, y) => mx(PAL.wood, 0xc79a66, 0.55 * Math.exp(-((y - y0) ** 2) / 0.02) + 0.55 * Math.exp(-((y - y1) ** 2) / 0.03)).multiplyScalar(0.95);
const shaft = (L, r0, r1, bow = 0.004) => tube(Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [bow * Math.sin(t * 5), t * L, bow * Math.cos(t * 7)]; }), (t) => lerp(r0, r1, t) * (1 + 0.05 * Math.sin(t * 21)), { seg: 8 });
/** ref: poz kanalının (ax,ay,az) alet üstünde karşılık geldiği yerel nokta. grips(g) sap boyunca. tip: iş gören uç. */
const TOOLDEF = {
  hoe: { g0: 0.12, len: 1.2, tip: [0, 1.17, 0.205], build(G) {
    G.add(shaft(1.2, 0.0165, 0.019), shaftC(0.12, 0.5), [0.7, P.wood]);
    G.add(cyl(0.027, 0.025, 0.062, 10), ironC, [0.5, P.metal], 0, { p: [0, 1.185, 0] }); G.add(new THREE.BoxGeometry(0.02, 0.034, 0.03), ironC, [0.5, P.metal], 0, { p: [0, 1.187, -0.03] });
    const row = (z, y, w, t) => [[-w, y - t, z], [w, y - t, z], [w, y + t, z], [-w, y + t, z]].reverse();
    G.add(slab([row(0.018, 1.188, 0.022, 0.012), row(0.045, 1.190, 0.040, 0.006), row(0.075, 1.190, 0.068, 0.0045), row(0.14, 1.184, 0.076, 0.0035), row(0.185, 1.175, 0.080, 0.0025), row(0.207, 1.169, 0.080, 0.0008)]), (x, y, z) => mx(0x565b61, 0xc3c8cb, smoothstep(0.13, 0.205, z) * 0.85), [0.42, P.metal]);
  } },
  spade: { g0: 0.08, len: 1.12, tip: [0, 1.12, 0], build(G) {
    G.add(shaft(0.86, 0.0165, 0.0185, 0.002), shaftC(0.08, 0.5), [0.7, P.wood]);
    G.add(tube([[-0.055, 0.006, 0], [0.055, 0.006, 0]], 0.0165, { seg: 8, ref: [0, 1, 0] }), 0x8a6038, [0.7, P.wood]);
    G.add(cyl(0.024, 0.021, 0.14, 10), ironC, [0.5, P.metal], 0, { p: [0, 0.80, 0] });
    const row = (y, w, c, t) => { const f = [-1, -0.5, 0, 0.5, 1].map((u) => [u * w, y, -c * (1 - u * u)]); return [...f.map((p) => [p[0], p[1], p[2] - t]), ...f.slice().reverse().map((p) => [p[0], p[1], p[2] + t])]; };
    G.add(slab([row(0.845, 0.088, 0.010, 0.005), row(0.86, 0.098, 0.014, 0.004), row(0.95, 0.098, 0.018, 0.0035), row(1.03, 0.092, 0.016, 0.003), row(1.08, 0.066, 0.010, 0.002), row(1.115, 0.018, 0.002, 0.001)]), (x, y) => mx(0x565b61, 0xbfc4c7, smoothstep(0.93, 1.1, y) * 0.8), [0.42, P.metal]);
    G.add(new THREE.BoxGeometry(0.205, 0.012, 0.030), ironC, [0.5, P.metal], 0, { p: [0, 0.849, -0.006] });
  } },
  axe: { g0: 0.07, len: 0.78, tip: [0, 0.715, 0.135], build(G) {
    G.add(tube([[0, 0, 0.012], [0, 0.03, 0.004], [0, 0.2, -0.004], [0, 0.45, 0.004], [0, 0.66, 0], [0, 0.77, 0]], (t) => [t < 0.1 ? 0.023 : 0.0185, 0.0135], { seg: 8, n: 8 }), shaftC(0.1, 0.42), [0.7, P.wood]);
    const row = (z, h, y, t) => [[-t, y - h, z], [t, y - h, z], [t, y + h, z], [-t, y + h, z]].reverse();
    G.add(slab([row(-0.045, 0.030, 0.717, 0.017), row(-0.022, 0.032, 0.717, 0.021), row(0.022, 0.032, 0.717, 0.020), row(0.055, 0.037, 0.714, 0.012), row(0.100, 0.053, 0.708, 0.006), row(0.128, 0.064, 0.703, 0.0026), row(0.138, 0.060, 0.703, 0.0004)]), (x, y, z) => mx(0x4d5257, 0xcfd3d6, smoothstep(0.085, 0.135, z) * 0.9), [0.4, P.metal]);
  } },
  fork: { g0: 0.12, len: 1.36, tip: [0, 1.36, 0.02], build(G) {
    G.add(shaft(1.06, 0.0165, 0.019, 0.005), shaftC(0.12, 0.65), [0.7, P.wood]);
    G.add(cyl(0.024, 0.022, 0.07, 10), ironC, [0.5, P.metal], 0, { p: [0, 1.045, 0] });
    for (const x of [-0.105, -0.035, 0.035, 0.105]) G.add(tube([[x * 0.12, 1.05, 0], [x * 0.75, 1.085, -0.004], [x, 1.13, -0.018], [x * 1.04, 1.24, -0.012], [x * 1.02, 1.36, 0.022]], (t) => 0.0088 * (1 - 0.72 * t * t), { seg: 6, n: 8 }), (px, y) => mx(0xa87c4c, 0xe0c292, smoothstep(1.15, 1.36, y)), [0.6, P.wood]);
    G.add(tube([[-0.108, 1.135, -0.016], [0, 1.135, -0.024], [0.108, 1.135, -0.016]], 0.0062, { seg: 6 }), ironC, [0.5, P.metal]);
  } },
  sickle: { g0: 0.065, len: 0.14, tip: [0, 0.37, 0.09], build(G) {
    G.add(tube([[0, 0, 0], [0, 0.02, 0], [0, 0.07, 0], [0, 0.12, 0], [0, 0.14, 0]], (t) => [0.0185, 0.0165, 0.0178, 0.0155, 0.0135][Math.round(t * 4)], { seg: 8 }), shaftC(0.06, 0.06), [0.7, P.wood]);
    G.add(cyl(0.0145, 0.016, 0.02, 9), ironC, [0.5, P.metal], 0, { p: [0, 0.145, 0] });
    const rows = [], cy = 0.275, cz = 0.085, n = 14; for (let i = 0; i <= n; i++) { const t = i / n, a = lerp(-2.35, 1.95, t), R = 0.142 + 0.012 * Math.sin(t * 3), w = (t < 0.12 ? 0.008 + t * 0.09 : 0.0195 * (1 - ((t - 0.12) / 0.88) ** 2.5)) + 0.001, s = Math.sin(a), c = Math.cos(a);   // a: -Z tarafından tepeye, +Z'ye
      const o = [0, cy + c * R, cz + s * R], q = [0, cy + c * (R - 2 * w), cz + s * (R - 2 * w)]; rows.push([[-0.0022, o[1], o[2]], [0.0022, o[1], o[2]], [0.0006, q[1], q[2]], [-0.0006, q[1], q[2]]].reverse()); }
    G.add(tube([[0, 0.14, 0], [0, 0.165, -0.004], [0, 0.18, -0.014]], 0.0052, { seg: 6 }), ironC, [0.5, P.metal]);
    G.add(slab(rows), (x, y, z) => mx(0xd2d6d8, 0x5a5f64, smoothstep(0.105, 0.14, Math.hypot(y - cy, z - cz))), [0.36, P.metal]);
  } },
  can: { ref: [0, 0, 0], grips: { R: [[0, 0, 0], [0, 0, 1]], L: [[0.05, -0.352, -0.075], [1, 0, 0]] }, tip: [0, -0.085, 0.375], build(G) {
    const tin = (x, y, z, nx, ny) => mx(0x9fb0b4, 0x56646a, 0.12 + 0.4 * clamp(-ny, 0, 1) + 0.25 * smoothstep(-0.28, -0.37, y));
    G.add(loft([[-0.372, 0.108, 0.108], [-0.366, 0.117, 0.117], [-0.355, 0.115, 0.115], [-0.26, 0.113, 0.113], [-0.254, 0.117, 0.117], [-0.246, 0.117, 0.117], [-0.240, 0.112, 0.112], [-0.160, 0.110, 0.110], [-0.152, 0.115, 0.115], [-0.145, 0.115, 0.115], [-0.145, 0.105, 0.105], [-0.185, 0.103, 0.103]], { seg: 18, cap: [1, 0] }), tin, [0.38, P.metal]);
    G.add(new THREE.CircleGeometry(0.104, 16), 0x24566a, [0.12, 0], 0, { p: [0, -0.18, 0], r: [-Math.PI / 2, 0, 0] });
    G.add(loft([[-0.150, 0.110, 0.110], [-0.135, 0.095, 0.095], [-0.128, 0.06, 0.06]], { seg: 9, a0: -Math.PI / 2, a1: Math.PI / 2, cap: [0, 0] }), tin, [0.38, P.metal]);
    G.add(tube([[0, -0.325, 0.10], [0, -0.29, 0.165], [0, -0.21, 0.245], [0, -0.13, 0.325]], (t) => lerp(0.023, 0.0135, t), { seg: 8, ref: [1, 0, 0] }), tin, [0.38, P.metal]);
    G.add(tube([[0, -0.140, 0.315], [0, -0.112, 0.345], [0, -0.093, 0.365], [0, -0.087, 0.371]], (t) => [0.014, 0.030, 0.042, 0.040][Math.round(t * 3)], { seg: 12, ref: [1, 0, 0], cap: 0.15 }), (x, y, z) => mx(0xb98a4e, 0x6f4c26, smoothstep(0.355, 0.375, z) * 0.6), [0.4, P.metal]);
    G.add(tube([[0, -0.165, 0.112], [0, -0.165, 0.20], [0, -0.17, 0.275]], 0.0045, { seg: 5, ref: [1, 0, 0] }), tin, [0.4, P.metal]);
    G.add(tube([[0, -0.142, 0.095], [0, -0.05, 0.088], [0, -0.002, 0.045], [0, 0, 0], [0, -0.006, -0.045], [0, -0.055, -0.088], [0, -0.142, -0.10]], (t) => (Math.abs(t - 0.5) < 0.2 ? 0.0135 : 0.0078), { seg: 7, n: 14, ref: [1, 0, 0] }), (x, y) => (y > -0.012 ? col(PAL.wood) : tin(x, y, 0, 0, 0)), [0.5, P.metal]);
    G.add(tube([[0, -0.19, -0.110], [0, -0.20, -0.158], [0, -0.27, -0.168], [0, -0.325, -0.114]], 0.0078, { seg: 6, n: 8, ref: [1, 0, 0] }), tin, [0.4, P.metal]);
  } },
  rod: { g0: 0.3, len: 2.7, tip: [0, 2.7, 0], build(G) {
    const n = 18, pts = Array.from({ length: n + 1 }, (_, i) => [0, (i / n) * 2.7, 0]);
    G.add(tube(pts, (t) => lerp(0.0125, 0.0028, Math.pow(t, 0.8)) * (1 + 0.06 * Math.cos(t * n * Math.PI)), { seg: 6 }), (x, y) => mx(0xc9a455, 0x7a5524, 0.25 + 0.55 * Math.max(0, Math.cos(y * 27) - 0.75) * 4), [0.5, P.plain]);
    G.add(tube([[0, 0.0, 0], [0, 0.02, 0], [0, 0.2, 0], [0, 0.40, 0], [0, 0.42, 0]], (t) => [0.016, 0.0185, 0.0178, 0.0175, 0.014][Math.round(t * 4)], { seg: 8 }), 0xb98d5c, [0.95, P.wood]);
    G.add(cyl(0.0165, 0.0165, 0.02, 9), ironC, [0.4, P.metal], 0, { p: [0, 0.46, 0] });
    G.add(cyl(0.034, 0.034, 0.012, 14), ironC, [0.35, P.metal], 0, { p: [0.020, 0.49, 0.045], r: [0, 0, Math.PI / 2] }); G.add(cyl(0.034, 0.034, 0.012, 14), ironC, [0.35, P.metal], 0, { p: [-0.020, 0.49, 0.045], r: [0, 0, Math.PI / 2] });
    G.add(cyl(0.022, 0.022, 0.034, 10), 0xd8d2bf, [0.6, 0], 0, { p: [0, 0.49, 0.045], r: [0, 0, Math.PI / 2] }); G.add(new THREE.BoxGeometry(0.012, 0.03, 0.03), ironC, [0.4, P.metal], 0, { p: [0, 0.485, 0.02] });
    for (const y of [1.0, 1.55, 2.05, 2.45, 2.69]) G.add(new THREE.TorusGeometry(0.0075 - y * 0.0015, 0.0013, 3, 7), 0x8a8f94, [0.35, P.metal], 0, { p: [0, y, 0.0105], r: [Math.PI / 2, 0, 0] });
  } },
};
const woodC = (x, y, z, nx, ny) => mx(PAL.wood, 0x3a2616, 0.1 + 0.35 * clamp(-ny, 0, 1));
/** Geçici eşyalar. grips verilmezse sap gibi davranır. */
const ITEMDEF = {
  pail: { ref: [0, 0, 0], grips: { R: [[-0.135, 0.085, 0.0], [0, 0, 1]], L: [[0.07, -0.125, -0.06], [1, 0, 0]] }, tip: [0, 0.12, 0.13], build(G) {
    G.add(loft([[-0.125, 0.095, 0.095], [-0.118, 0.100, 0.100], [0.10, 0.128, 0.128], [0.106, 0.134, 0.134], [0.118, 0.134, 0.134], [0.118, 0.124, 0.124], [0.04, 0.114, 0.114], [-0.10, 0.09, 0.09]], { seg: 16, cap: [1, 0] }), (x, y, z) => mx(0x9fb0b4, 0x56646a, 0.2 + 0.3 * smoothstep(0, -0.12, y)), [0.38, P.metal]);
    G.add(new THREE.CircleGeometry(0.113, 14), 0xe9e4d6, [0.3, 0], 0, { p: [0, 0.035, 0], r: [-Math.PI / 2, 0, 0] });
  } },
  cup: { ref: [0, 0, 0], grips: { L: [[0.036, 0, 0], [0, 1, 0]], R: [[-0.036, 0, 0], [0, 1, 0]] }, tip: [0, 0.05, 0], build(G) {
    G.add(loft([[-0.045, 0.03, 0.03], [-0.042, 0.034, 0.034], [0.04, 0.038, 0.038], [0.046, 0.040, 0.040], [0.046, 0.035, 0.035], [-0.02, 0.03, 0.03]], { seg: 12, cap: [1, 0] }), 0xb06a3c, [0.35, P.metal]); G.add(new THREE.CircleGeometry(0.034, 10), 0x3d7688, [0.12, 0], 0, { p: [0, 0.026, 0], r: [-Math.PI / 2, 0, 0] });
  } },
  bread: { ref: [0, 0, 0], grips: { L: [[0.022, -0.03, 0], [0, 0.35, 0.94]], R: [[-0.022, -0.03, 0], [0, 0.35, 0.94]] }, tip: [0, 0.04, 0], build(G) { G.add(ball(1, 12, 8), (x, y, z) => mx(0xb97836, 0xf0d9a8, smoothstep(0.012, 0.035, y) * 0.9), [0.95, P.cloth], 0, { s: [0.036, 0.042, 0.066] }); } },
  basket: { ref: [0, 0, 0], grips: { L: [[0, 0, 0], [0, 0, 1]] }, tip: [0, -0.15, 0], build(G) {
    const wk = (x, y, z) => mx(0xb98a4e, 0x5f3f1e, 0.15 + 0.45 * Math.abs(Math.sin(y * 170)) * Math.abs(Math.sin(Math.atan2(x, z) * 9 + Math.floor(y * 54) * 1.57)));
    G.add(loft([[-0.27, 0.09, 0.115], [-0.262, 0.098, 0.124], [-0.22, 0.112, 0.143], [-0.17, 0.118, 0.152], [-0.145, 0.120, 0.156], [-0.136, 0.128, 0.164], [-0.124, 0.126, 0.162], [-0.128, 0.110, 0.145], [-0.24, 0.094, 0.122]], { seg: 18, cap: [1, 1] }), wk, [1, P.plain]);
    G.add(tube([[0, -0.135, 0.156], [0, -0.05, 0.128], [0, -0.004, 0.055], [0, -0.004, -0.055], [0, -0.05, -0.128], [0, -0.135, -0.156]], 0.0095, { seg: 6, n: 12, ref: [1, 0, 0] }), wk, [1, P.plain]);
    for (const [x, z, c] of [[0.03, 0.05, 0xc23a2a], [-0.045, 0.02, 0xc8442c], [0.01, -0.06, 0x7f9a3c], [-0.02, 0.09, 0xb83a28], [0.05, -0.03, 0xd06a30]]) G.add(ball(0.037, 7, 5), c, [0.45, 0], 0, { p: [x, -0.145, z] });
  } },
  bowl: { ref: [0, 0, 0], grips: { L: [[0.07, -0.045, 0.02], [0, 0, 1]] }, tip: [0, 0, 0], build(G) { G.add(loft([[-0.06, 0.045, 0.045], [-0.05, 0.07, 0.07], [0.0, 0.112, 0.112], [0.012, 0.115, 0.115], [0.012, 0.105, 0.105], [-0.03, 0.08, 0.08]], { seg: 14, cap: [1, 0] }), woodC, [0.8, P.wood]); G.add(ball(1, 10, 5), 0xd9b45e, [1, P.cloth], 0, { p: [0, -0.012, 0], s: [0.102, 0.02, 0.102] }); } },
  spoon: { g0: 0.1, len: 0.42, tip: [0, 0.44, 0], build(G) { G.add(tube([[0, 0, 0], [0, 0.2, 0.003], [0, 0.37, 0]], (t) => 0.0095 - 0.002 * t, { seg: 7 }), woodC, [0.7, P.wood]); G.add(ball(1, 8, 6), woodC, [0.7, P.wood], 0, { p: [0, 0.41, 0], s: [0.031, 0.046, 0.012] }); } },
  rope: { ref: [0, 0, 0], g0: 0, len: 2, tip: [0, 0, 0], build(G) {
    const rc = (x, y, z) => mx(PAL.rope, 0x5a4422, 0.25 + 0.3 * Math.sin(y * 190 + x * 200)); G.add(tube([[0, 0, 0], [0, 0.8, 0], [0, 1.62, 0]], 0.0105, { seg: 6 }), rc, [1, P.cloth]); G.add(tube([[0, 0.01, 0], [0.004, -0.07, 0.045], [0.02, -0.30, 0.25], [0.045, -0.48, 0.41], [0.02, -0.60, 0.50]], 0.0105, { seg: 6, n: 10 }), rc, [1, P.cloth]);
  } },
  stone: { ref: [0, 0, 0], grips: { R: [[0, 0.018, 0], [0, 0, 1]] }, tip: [0, 0, 0], build(G) { G.add(new THREE.BoxGeometry(0.03, 0.026, 0.13), 0x8b9099, [0.9, P.metal]); } },
  clod: { ref: [0, 0, 0], tip: [0, 0, 0], build(G) { const r = makeRng(5); for (let i = 0; i < 6; i++) G.add(new THREE.IcosahedronGeometry(0.036 + r() * 0.03, 1), mx(PAL.soilDry, PAL.soilWet, 0.4 + r() * 0.5), [1, P.cloth], 0, { p: [(r() - 0.5) * 0.12, (r() - 0.5) * 0.14, 0.018 + r() * 0.03], s: [1, 1, 0.75] }); } },
  straw: { ref: [0, 0, 0], tip: [0, 0, 0], build(G) { const r = makeRng(9); for (let i = 0; i < 46; i++) { const a = r() * TAU, e = (r() - 0.5) * 0.9, l = 0.09 + r() * 0.1, c = [(r() - 0.5) * 0.14, (r() - 0.5) * 0.12, 0.03 + r() * 0.05], d = [Math.cos(a) * l, Math.sin(a) * l, e * l]; G.add(tube([[c[0] - d[0], c[1] - d[1], c[2] - d[2]], [c[0] + d[0], c[1] + d[1], c[2] + d[2]]], 0.0035, { seg: 3 }), mx(PAL.straw, 0x9a7430, r() * 0.6), [0.9, 0]); } } },
};
for (const D of [TOOLDEF, ITEMDEF]) for (const k in D) { const d = D[k]; d.id = k; d.ref = V(...(d.ref || [0, d.g0, 0])); d.tipV = V(...d.tip); if (d.grips) for (const s in d.grips) d.grips[s] = d.grips[s].map((a) => V(...a)); }

function buildLantern() {
  const G = new Geo(false), m = (x, y, z) => mx(0x7d3b2a, 0x2c1712, 0.25 + 0.4 * smoothstep(-0.12, -0.22, y));
  G.add(loft([[-0.245, 0.05, 0.05], [-0.24, 0.056, 0.056], [-0.205, 0.054, 0.054], [-0.195, 0.036, 0.036], [-0.185, 0.034, 0.034]], { seg: 12 }), m, [0.45, P.metal]);
  G.add(loft([[-0.095, 0.036, 0.036], [-0.088, 0.044, 0.044], [-0.070, 0.036, 0.036], [-0.062, 0.022, 0.022], [-0.045, 0.024, 0.024], [-0.040, 0.012, 0.012]], { seg: 12 }), m, [0.45, P.metal]);
  for (const k of [1, -1]) G.add(tube([[k * 0.045, -0.225, 0], [k * 0.060, -0.17, 0], [k * 0.058, -0.10, 0], [k * 0.040, -0.075, 0]], 0.0045, { seg: 5, n: 6 }), m, [0.45, P.metal]);
  G.add(tube([[0.040, -0.075, 0], [0.036, -0.02, 0], [0, 0.0, 0], [-0.036, -0.02, 0], [-0.040, -0.075, 0]], 0.003, { seg: 5, n: 10 }), 0x4b4f55, [0.45, P.metal]);
  return G.build();
}

// ---- Poz kanalları ----------------------------------------------------------------------------------------
const BODY = ['hx', 'hy', 'hz', 'hrx', 'hry', 'hrz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'nx', 'ny', 'nz', 'lfx', 'lfy', 'lfz', 'lfw', 'lfp', 'rfx', 'rfy', 'rfz', 'rfw', 'rfp', 'lk', 'rk', 'lid', 'mouth', 'brow', 'rb'];
const ARM = ['ax', 'ay', 'az', 'tp', 'tw', 'tr', 'gl', 'gr', 'Lw', 'Rw', 'Lx', 'Ly', 'Lz', 'Lb', 'Lt', 'Lg', 'Rx', 'Ry', 'Rz', 'Rb', 'Rt', 'Rg', 'Lpx', 'Lpy', 'Lpz', 'Rpx', 'Rpy', 'Rpz', 'ex'];
const CH = [...BODY, ...ARM], K = Object.fromEntries(CH.map((c, i) => [c, i])), NB = BODY.length, NC = CH.length;
const DEG = new Set(['hrx', 'hry', 'hrz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'nx', 'ny', 'nz', 'lfw', 'lfp', 'rfw', 'rfp', 'lk', 'rk', 'tp', 'tw', 'tr', 'Lb', 'Lt', 'Rb', 'Rt']);
const A0 = { ...Object.fromEntries(CH.map((c) => [c, 0])), hy: -0.018, lfx: 0.105, lfw: 12, rfx: -0.105, rfw: -12, lk: 6, rk: 6, Lx: 0.24, Ly: 0.78, Lz: 0.1, Rx: -0.24, Ry: 0.78, Rz: 0.1, Lb: 10, Rb: 10, Lg: 0.3, Rg: 0.3, tp: 90, Lpx: 0.5, Lpy: -0.5, Lpz: -0.6, Rpx: -0.5, Rpy: -0.5, Rpz: -0.6 };
/** Aletin ucu verilen noktadayken referans elin yeri. d: referanstan uca uzaklık. */
const tipAt = (x, y, z, tp, tw, d, extra) => { const p = tp * RAD, w = tw * RAD; return { ax: x - Math.sin(w) * Math.cos(p) * d, ay: y - Math.sin(p) * d, az: z - Math.cos(w) * Math.cos(p) * d, tp, tw, ...extra }; };
const EASE = { io: (t) => t * t * (3 - 2 * t), in: (t) => t ** 1.7, out: (t) => 1 - (1 - t) ** 2.4, lin: (t) => t, back: (t) => 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2, sin: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t) };

/* Animasyon: dur sn, impact 0..1, item: ellerin tuttuğu eşya (yoksa eldeki alet), rest: 'ground'|'base' (item varken alet nerede),
   space: serbest ellerin/aletin uzayı ('group' | 'chest'), keys: [t, kanallar, geçiş]. Kanallar öncekinden miras alır. */
const HOEP = { Lpx: 0.85, Lpy: -0.35, Lpz: -0.1, Rpx: -0.85, Rpy: -0.35, Rpz: -0.1 }, UPP = { Lpx: 0.9, Lpy: -0.2, Lpz: 0.35, Rpx: -0.95, Rpy: -0.1, Rpz: 0.15 };
const CROUCH = { hy: -0.47, hz: -0.14, hrx: 32, sx: 26, cx: 18, nx: -26, lfz: 0.17, lfx: 0.14, rfz: -0.17, rfx: -0.13, rfp: 48, lk: 24, rk: 20 };
const ANIMS = {
  hoe: { dur: 1.25, impact: 0.55, tool: 'hoe', base: { Lw: 1, Rw: 1, gl: 0.12, gr: 0.55, lfz: 0.20, lfx: 0.10, rfz: -0.18, rfx: -0.13, rfw: -28, ...HOEP }, keys: [
    [0, { hy: -0.05, hz: -0.02, hrx: 6, sx: 8, cx: 6, nx: 8, ax: 0.05, ay: 1.02, az: 0.36, tp: 15, tw: 8 }],
    [0.27, { hy: -0.006, hz: -0.06, hrx: -5, sx: -8, cx: -10, hry: -6, cy: -12, nx: 2, lfp: 4, rfp: 16, ax: -0.02, ay: 1.50, az: 0.40, tp: 122, tw: 36, gr: 0.60, ...UPP, brow: -0.6 }, 'io'],
    [0.37, { hy: 0.004, hz: -0.075, cx: -14, sx: -10, ay: 1.54, az: 0.37, tp: 137, rfp: 24, lfp: 10, lid: 0.15 }, 'out'],
    [0.55, { hy: -0.15, hz: -0.10, hrx: 24, sx: 22, cx: 16, hry: 4, cy: 5, nx: -20, lfp: 0, rfp: 16, ax: 0.03, ay: 0.80, az: 0.30, tp: -38, tw: -1, gr: 0.40, ...HOEP, lid: 0.55, mouth: 0.5, brow: -1 }, 'in'],
    [0.64, { hy: -0.165, ay: 0.785, cx: 18, tp: -39 }, 'out'],
    [0.70, { hy: -0.15, ay: 0.80, cx: 15, tp: -40, lid: 0.2, mouth: 0.2 }, 'io'],
    [0.86, { hy: -0.10, hz: -0.17, hrx: 14, sx: 14, cx: 10, nx: -8, az: 0.13, ay: 0.88, tp: -47, gr: 0.45, brow: 0 }, 'io'],
    [1, { hy: -0.06, hz: -0.04, hrx: 6, sx: 8, cx: 6, nx: 6, rfp: 4, ax: 0.05, ay: 1.0, az: 0.34, tp: 5, tw: 6, gr: 0.55, mouth: 0 }, 'io']] },
  water: { dur: 1.7, impact: 0.34, tool: 'can', base: { Lw: 1, Rw: 1, lfz: 0.14, rfz: -0.10, Rpx: -0.8, Rpy: -0.2, Rpz: -0.5 }, keys: [
    [0, { hrx: 3, sx: 4, cx: 4, nx: 6, ax: -0.14, ay: 0.98, az: 0.38, tp: 86 }],
    [0.20, { hrx: 6, sx: 7, cx: 6, cy: 4, nx: 12, ax: -0.05, ay: 1.06, az: 0.45, tp: 68, tw: -6 }, 'io'],
    [0.34, { hrx: 9, tp: 38, tw: -12, cy: -4 }, 'io'], [0.58, { tp: 30, tw: 12, ax: 0.02, cy: 9 }, 'io'], [0.82, { tp: 34, tw: -10, ax: -0.07, cy: -4 }, 'io'],
    [1, { hrx: 3, sx: 4, cx: 4, cy: 0, ay: 1.0, az: 0.40, tp: 84, tw: 0 }, 'io']] },
  dig: { dur: 1.7, impact: 0.36, tool: 'spade', load: ['clod', 0.52, 0.86], base: { Lw: 1, Rw: 1, gr: 0.05, gl: 0.48, ...HOEP, lfx: 0.13, lfz: 0.02 }, keys: [
    [0, { hrx: 4, sx: 6, cx: 4, nx: 10, ...tipAt(-0.05, 0.10, 0.44, -74, 0, 1.04) }],
    [0.16, { hy: -0.01, hx: 0.045, hrz: -4, rfx: -0.085, rfy: 0.275, rfz: 0.235, rfw: -4, rfp: -4, rk: 10, ...tipAt(-0.05, -0.02, 0.44, -77, 0, 1.04) }, 'io'],
    [0.27, { hy: 0.0, sx: 0, cx: 0, rfy: 0.285, lfp: 8 }, 'io'],
    [0.36, { hy: -0.07, hz: 0.05, hx: 0.0, hrz: 0, hrx: 10, sx: 14, cx: 10, lfp: 0, rfy: 0.075, ...tipAt(-0.05, -0.23, 0.46, -77, 0, 1.04), lid: 0.4, mouth: 0.3, brow: -0.8 }, 'in'],
    [0.44, { hy: -0.075 }, 'out'],
    [0.58, { hy: -0.17, hz: -0.14, hrx: 20, sx: 20, cx: 14, nx: -10, rfy: 0, rfx: -0.13, rfz: -0.16, rfw: -20, rfp: 10, gl: 0.62, ...tipAt(-0.02, 0.02, 0.62, -38, 0, 1.04) }, 'io'],
    [0.74, { hy: -0.06, hz: -0.06, hrx: 6, sx: 8, cx: 4, nx: 4, sy: 6, cy: 10, ...tipAt(0.10, 0.62, 0.88, -14, 8, 1.04), lid: 0, mouth: 0 }, 'io'],
    [0.86, { hry: 12, sy: 14, cy: 22, ny: 10, ...tipAt(0.60, 0.72, 0.72, -8, 52, 1.04), tr: 70 }, 'in'],
    [1, { hy: -0.03, hz: 0, hrx: 4, sx: 6, cx: 4, hry: 0, sy: 0, cy: 0, ny: 0, rfz: -0.03, rfp: 0, gl: 0.48, tr: 0, ...tipAt(-0.05, 0.14, 0.46, -70, 0, 1.04) }, 'io']] },
  reap: { dur: 0.95, impact: 0.52, tool: 'sickle', base: { Rw: 1, gr: 0.065, hy: -0.36, hz: -0.14, hrx: 32, sx: 24, cx: 16, nx: -24, lfz: 0.22, lfx: 0.13, rfz: -0.20, rfx: -0.13, rfp: 34, lk: 14, rk: 10, tr: 90, Lx: 0.12, Ly: 0.46, Lz: 0.58, Lt: -30, Lg: 0.75, Rpx: -0.7, Rpy: 0.35, Rpz: -0.6 }, keys: [
    [0, { cy: -8, ax: -0.36, ay: 0.36, az: 0.36, tp: -6, tw: -48 }],
    [0.30, { sy: -12, cy: -24, hry: -8, ax: -0.50, ay: 0.40, az: 0.20, tp: -4, tw: -92, Lg: 0.35, Lz: 0.62 }, 'io'],
    [0.38, { ax: -0.52, tw: -98 }, 'out'],
    [0.52, { sy: 2, cy: 4, hry: 2, ax: -0.12, ay: 0.27, az: 0.45, tp: -5, tw: -8, Lg: 0.9 }, 'in'],
    [0.66, { sy: 10, cy: 16, hry: 6, ax: 0.04, ay: 0.30, az: 0.36, tw: 52 }, 'out'],
    [0.82, { hy: -0.33, Lx: 0.22, Ly: 0.56, Lz: 0.44, ax: -0.08, ay: 0.38, az: 0.36, tw: 12, cy: 6 }, 'io'],
    [1, { hy: -0.36, sy: 0, cy: -8, hry: 0, Lx: 0.12, Ly: 0.46, Lz: 0.58, ax: -0.36, ay: 0.36, az: 0.36, tp: -6, tw: -48, Lg: 0.6 }, 'io']] },
  chop: { dur: 1.25, impact: 0.54, tool: 'axe', base: { Lw: 1, Rw: 1, gl: 0.07, gr: 0.42, lfz: 0.20, lfx: 0.16, lfw: 20, rfz: -0.14, rfx: -0.18, rfw: -38, hy: -0.06, ...HOEP, tr: 80 }, keys: [
    [0, { sx: 6, cx: 4, nx: 4, ax: 0.06, ay: 1.0, az: 0.36, tp: 18, tw: -20 }],
    [0.27, { hy: -0.04, hx: -0.05, hry: -22, sy: -14, cy: -26, ny: 46, sx: 2, cx: 0, ax: -0.22, ay: 1.20, az: 0.27, tp: 34, tw: -118, tr: 85, gr: 0.52, lfp: 10, ...UPP }, 'io'],
    [0.37, { hx: -0.06, cy: -32, ny: 52, ax: -0.27, ay: 1.23, az: 0.22, tp: 38, tw: -136, brow: -0.7 }, 'out'],
    [0.54, { hy: -0.10, hx: 0.04, hry: 14, sy: 8, cy: 14, ny: -22, sx: 9, cx: 7, lfp: 0, rfp: 26, ax: 0.18, ay: 0.98, az: 0.44, tp: -5, tw: -24, tr: 90, gr: 0.20, ...HOEP, lid: 0.6, mouth: 0.45, brow: -1 }, 'in'],
    [0.60, { tw: -26, ax: 0.175, hy: -0.105 }, 'out'], [0.66, { tw: -23, lid: 0.1, mouth: 0.1 }, 'io'],
    [0.80, { hx: 0, hry: 4, cy: 4, sy: 2, ny: -6, ax: 0.10, ay: 1.03, az: 0.31, tw: -30, tp: 2, gr: 0.36, rfp: 8, brow: 0 }, 'io'],
    [1, { hy: -0.06, hry: 0, sy: 0, cy: 0, ny: 0, sx: 6, cx: 4, rfp: 0, ax: 0.06, ay: 1.0, az: 0.36, tp: 18, tw: -20, tr: 80, gr: 0.42, mouth: 0 }, 'io']] },
  fork: { dur: 1.45, impact: 0.30, tool: 'fork', load: ['straw', 0.32, 0.76], base: { Lw: 1, Rw: 1, gr: 0.12, gl: 0.66, lfz: 0.24, lfx: 0.12, rfz: -0.20, rfx: -0.13, rfw: -30, hy: -0.05, ...HOEP }, keys: [
    [0, { hrx: 5, sx: 8, cx: 5, cy: -10, nx: 6, ...tipAt(0.02, 0.45, 1.05, -22, 4, 1.24) }],
    [0.14, { hz: -0.06, cy: -18, ...tipAt(0.02, 0.34, 0.92, -28, 6, 1.24) }, 'io'],
    [0.30, { hy: -0.17, hz: 0.04, hrx: 20, sx: 18, cx: 12, cy: 2, nx: -16, rfp: 28, ...tipAt(0, 0.03, 1.36, -26, 0, 1.24), brow: -0.6 }, 'in'],
    [0.38, { hy: -0.18 }, 'out'],
    [0.62, { hy: -0.05, hz: -0.05, hrx: 0, sx: 0, cx: -4, nx: 4, rfp: 6, ...tipAt(0.05, 1.12, 1.20, 12, 4, 1.24), Rpz: -0.5 }, 'io'],
    [0.76, { hy: -0.02, cy: 20, sy: 10, cx: -8, ...tipAt(0.42, 1.72, 0.98, 42, 26, 1.24), tr: 60, lfp: 6 }, 'in'],
    [1, { hy: -0.05, hz: 0, hrx: 5, sx: 8, cx: 5, cy: -10, sy: 0, nx: 6, lfp: 0, rfp: 0, tr: 0, ...tipAt(0.02, 0.45, 1.05, -22, 4, 1.24) }, 'io']] },
  plant: { dur: 1.7, impact: 0.44, rest: 'ground', base: { ...CROUCH }, keys: [
    [0, { hy: -0.28, hrx: 22, sx: 18, cx: 12, nx: -10, Lx: 0.20, Ly: 0.55, Lz: 0.36, Rx: -0.18, Ry: 0.62, Rz: 0.34, Rg: 0.8 }],
    [0.22, { hy: -0.47, hrx: 32, sx: 26, cx: 18, nx: -24, Lx: 0.10, Ly: 0.07, Lz: 0.42, Lb: 25, Lg: 0.15, Rx: -0.12, Ry: 0.24, Rz: 0.38 }, 'io'],
    [0.34, { Lx: 0.17, Ly: 0.12, Lz: 0.40, Lg: 0.4, Rx: 0.0, Ry: 0.15, Rz: 0.42, Rb: 25 }, 'io'], [0.44, { Ry: 0.13, Rg: 0.15 }, 'out'],
    [0.56, { Lx: 0.19, Ly: 0.06, Lz: 0.42, Lg: 0.2, Rx: -0.18, Ry: 0.06, Rz: 0.42, Rg: 0.2, Lb: 30, Rb: 30 }, 'io'],
    [0.68, { Lx: 0.05, Rx: -0.05, Ly: 0.055, Ry: 0.055, hrx: 34 }, 'io'], [0.76, { Ly: 0.12, Ry: 0.12, Lx: 0.07, Rx: -0.07 }, 'io'], [0.83, { Ly: 0.05, Ry: 0.05 }, 'in'],
    [1, { hy: -0.30, hrx: 14, sx: 14, cx: 10, Lx: 0.20, Ly: 0.50, Lz: 0.34, Rx: -0.20, Ry: 0.50, Rz: 0.34, Lg: 0.3, Rg: 0.3 }, 'io']] },
  pluck: { dur: 1.2, impact: 0.42, item: 'basket', rest: 'ground', base: { Lw: 1, ax: 0.30, ay: 0.66, az: 0.24, tp: 90, tw: 10, hy: -0.18, hz: -0.12, hrx: 24, sx: 18, cx: 12, nx: -10, lfz: 0.17, rfz: -0.14, rfp: 16, Lpx: 0.8 }, keys: [
    [0, { Rx: -0.16, Ry: 0.72, Rz: 0.36, Rg: 0.2 }], [0.28, { hy: -0.20, cy: 8, Rx: -0.04, Ry: 0.44, Rz: 0.60, Rg: 0.1 }, 'io'], [0.36, { Rg: 0.8 }, 'io'],
    [0.42, { hy: -0.17, cx: 9, Rx: -0.06, Ry: 0.51, Rz: 0.53, Rt: 40, Rg: 0.9 }, 'in'], [0.58, { hy: -0.13, cy: 4, hrx: 18, Rx: -0.02, Ry: 0.74, Rz: 0.44 }, 'out'],
    [0.76, { cy: 14, ny: 10, Rx: 0.21, Ry: 0.66, Rz: 0.32, Rt: 0 }, 'io'], [0.83, { Rg: 0.1 }, 'out'], [1, { cy: 0, ny: 0, hy: -0.16, Rx: -0.14, Ry: 0.74, Rz: 0.36, Rg: 0.25 }, 'io']] },
  milk: { dur: 1.0, impact: 0.22, loop: true, item: 'pail', fixed: [0, 0.128, 0.50], rest: 'ground', base: { ...CROUCH, hy: -0.45, hz: -0.12, hrx: 14, sx: 16, cx: 12, nx: 8, rfz: -0.14, Lb: 0, Rb: 0, Lg: 0.6, Rg: 0.6, Lpx: 0.8, Rpx: -0.8 }, keys: [
    [0, { Lx: 0.065, Ly: 0.44, Lz: 0.50, Rx: -0.065, Ry: 0.53, Rz: 0.50, Rg: 0.55, Lg: 1, cz: 2 }], [0.22, { Ry: 0.45, Rg: 1, Ly: 0.50, Lg: 0.6, cz: 0 }, 'io'], [0.5, { Ry: 0.44, Ly: 0.53, Lg: 0.55, cz: -2 }, 'io'],
    [0.72, { Ly: 0.45, Lg: 1, Ry: 0.50, Rg: 0.6, cz: 0 }, 'io'], [1, { Ly: 0.44, Ry: 0.53, Rg: 0.55, cz: 2 }, 'io']] },
  pet: { dur: 1.8, impact: 0.3, rest: 'base', base: { hy: -0.12, hz: -0.08, hrx: 16, sx: 14, cx: 8, nx: 0, ny: 6, lfz: 0.18, rfz: -0.12, rfp: 10, lk: 10, mouth: 0.15, Lg: 0.12, Lpx: 0.7, Lt: -70, Lb: 10, brow: 0.6 }, keys: [
    [0, { Lx: 0.14, Ly: 0.74, Lz: 0.46 }], [0.16, { Lx: 0.06, Ly: 0.68, Lz: 0.60 }, 'io'], [0.42, { Lx: 0.10, Ly: 0.66, Lz: 0.40, nz: 6 }, 'sin'], [0.56, { Ly: 0.73, Lz: 0.52 }, 'sin'], [0.66, { Lx: 0.06, Ly: 0.68, Lz: 0.60 }, 'sin'], [0.90, { Lx: 0.10, Ly: 0.66, Lz: 0.40 }, 'sin'], [1, { Lx: 0.18, Ly: 0.76, Lz: 0.32, nz: 0 }, 'io']] },
  feed: { dur: 1.3, impact: 0.52, item: 'bowl', rest: 'ground', space: 'chest', base: { Lw: 1, ax: 0.14, ay: 1.07, az: 0.29, tp: 90, hrx: 3, sx: 3, cx: 3, lfz: 0.13, rfz: -0.10, Rpx: -0.8 }, keys: [
    [0, { Rx: 0.02, Ry: 1.18, Rz: 0.30, Rg: 0.5 }], [0.14, { cy: 10, Rx: 0.10, Ry: 1.10, Rz: 0.30, Rg: 0.9, nx: 14, ny: 10 }, 'io'], [0.36, { cy: -18, sy: -8, ny: 4, nx: 4, Rx: -0.36, Ry: 1.04, Rz: 0.14, Rb: 0 }, 'io'],
    [0.52, { cy: 6, sy: 4, Rx: -0.20, Ry: 1.14, Rz: 0.54, Rg: 0.05, Rt: -50 }, 'in'], [0.68, { cy: 14, Rx: 0.02, Ry: 1.18, Rz: 0.52, Rg: 0 }, 'out'], [1, { cy: 0, sy: 0, Rx: -0.10, Ry: 1.12, Rz: 0.32, Rt: 0, Rg: 0.4 }, 'io']] },
  pour: { dur: 1.7, impact: 0.36, item: 'pail', rest: 'ground', base: { Lw: 1, Rw: 1, lfz: 0.16, rfz: -0.12, hrx: 4, sx: 6, cx: 4, nx: 10, ...HOEP }, keys: [
    [0, { ax: 0, ay: 0.86, az: 0.36, tp: 90 }], [0.22, { ay: 1.0, az: 0.42, tp: 72 }, 'io'], [0.36, { hrx: 9, tp: 18, ay: 1.02, az: 0.46 }, 'io'], [0.70, { tp: -14, ay: 1.04, hrx: 12, cx: 8 }, 'io'], [0.80, { tp: -20, ay: 1.07 }, 'in'], [1, { hrx: 4, cx: 4, tp: 80, ay: 0.92, az: 0.38 }, 'io']] },
  drink: { dur: 2.0, impact: 0.42, item: 'cup', rest: 'base', space: 'chest', base: { Lw: 1, Lpx: 0.7, Lpy: -0.7, Lpz: 0.1 }, keys: [
    [0, { ax: 0.10, ay: 1.16, az: 0.32, tp: 90 }], [0.24, { ax: 0.012, ay: 1.485, az: 0.205, tp: 100, nx: 4, mouth: 0.5 }, 'io'], [0.42, { ay: 1.50, az: 0.192, tp: 138, nx: -14, cx: -4, lid: 0.7 }, 'io'], [0.56, { ay: 1.505, tp: 144, nx: -16 }, 'io'], [0.72, { ay: 1.515, tp: 152, nx: -20 }, 'io'], [0.84, { ax: 0.06, ay: 1.36, az: 0.29, tp: 95, nx: 0, cx: 2, lid: 0, mouth: 0.2 }, 'io'], [1, { ax: 0.12, ay: 1.12, az: 0.32, tp: 90, mouth: 0 }, 'io']] },
  eat: { dur: 2.0, impact: 0.30, item: 'bread', rest: 'base', space: 'chest', base: { Lw: 1, Lpx: 0.7, Lpy: -0.7, Lpz: 0.1 }, keys: [
    [0, { ax: 0.10, ay: 1.18, az: 0.30, tp: 90, tw: -30 }], [0.24, { ax: 0.01, ay: 1.500, az: 0.202, tp: 78, nx: 5, mouth: 1 }, 'io'], [0.30, { az: 0.19, mouth: 0.1 }, 'in'], [0.42, { ax: 0.08, ay: 1.36, az: 0.27, nx: -2, mouth: 0.4 }, 'io'], [0.50, { mouth: 0 }, 'io'], [0.57, { mouth: 0.4 }, 'io'], [0.64, { ax: 0.01, ay: 1.500, az: 0.202, nx: 5, mouth: 1 }, 'io'], [0.70, { az: 0.19, mouth: 0.1 }, 'in'], [0.82, { ax: 0.10, ay: 1.28, az: 0.30, nx: 0, mouth: 0.4 }, 'io'], [0.9, { mouth: 0 }, 'io'], [1, { ay: 1.18, mouth: 0.2 }, 'io']] },
  well: { dur: 1.3, impact: 0.24, loop: true, item: 'rope', fixed: [0, 0.86, 0.34], rest: 'ground', base: { tp: 50, ax: 0, ay: 0.86, az: 0.34, Lw: 1, Rw: 1, lfz: 0.18, lfx: 0.14, rfz: -0.16, rfx: -0.15, rfw: -25, hy: -0.06, Lpx: 0.8, Rpx: -0.8, Lpy: -0.6, Rpy: -0.6 }, keys: [
    [0, { gr: 0.60, gl: 0.16, hz: 0.03, hrx: 4, sx: 6, cx: 5, cy: 10, sy: 5, nx: -8 }], [0.24, { gr: 0.36, gl: 0.22, hz: -0.04, hrx: -4, sx: 0, cy: 0, sy: 0, hy: -0.08, brow: -0.6 }, 'io'], [0.42, { gr: 0.17, gl: 0.40, hz: -0.07, hrx: -7, cx: 0, cy: -8, hy: -0.10 }, 'out'], [0.5, { gr: 0.16, gl: 0.60, hz: 0.03, hrx: 4, sx: 6, cx: 5, cy: -10, sy: -5, hy: -0.06 }, 'io'],
    [0.74, { gl: 0.36, gr: 0.22, hz: -0.04, hrx: -4, sx: 0, cy: 0, sy: 0, hy: -0.08 }, 'io'], [0.92, { gl: 0.17, gr: 0.40, hz: -0.07, hrx: -7, cx: 0, cy: 8, hy: -0.10 }, 'out'], [1, { gr: 0.60, gl: 0.16, hz: 0.03, hrx: 4, sx: 6, cx: 5, cy: 10, sy: 5, hy: -0.06 }, 'io']] },
  cast: { dur: 1.35, impact: 0.58, tool: 'rod', base: { Lw: 1, Rw: 1, gr: 0.3, gl: 0.07, lfz: 0.20, lfx: 0.12, rfz: -0.18, rfx: -0.14, rfw: -30, hy: -0.04, Lpx: 0.8, Rpx: -0.8, Rpy: -0.3, Rpz: -0.2 }, keys: [
    [0, { ax: -0.14, ay: 1.02, az: 0.36, tp: 42, tw: 0 }], [0.33, { hz: -0.06, hrx: -4, sx: -4, cx: -7, cy: -20, hry: -8, ny: 18, lfp: 6, ax: -0.20, ay: 1.44, az: 0.22, tp: 122, tw: 12, rb: 0.25, ...UPP }, 'io'],
    [0.44, { hz: -0.075, cx: -9, tp: 134, rb: -0.05, cy: -23 }, 'out'], [0.58, { hz: 0.05, hrx: 8, sx: 8, cx: 5, cy: 8, hry: 5, ny: -8, lfp: 0, rfp: 24, ax: -0.13, ay: 1.34, az: 0.48, tp: 48, tw: 2, rb: -0.55 }, 'in'],
    [0.68, { ay: 1.14, az: 0.52, tp: 16, rb: 0.45, Lpx: 0.8, Lpy: -0.5, Lpz: -0.4, Rpx: -0.8, Rpy: -0.4, Rpz: -0.3 }, 'out'], [0.78, { rb: -0.12, tp: 22 }, 'io'], [0.88, { rb: 0.05 }, 'io'], [1, { hz: 0, hrx: 2, sx: 3, cx: 2, cy: 0, hry: 0, ny: 0, rfp: 0, ax: -0.14, ay: 1.02, az: 0.38, tp: 38, tw: 0, rb: 0 }, 'io']] },
  reel: { dur: 0.8, impact: 0.5, loop: true, crank: true, tool: 'rod', base: { Lw: 1, Rw: 1, gr: 0.3, gl: 0.49, lfz: 0.20, lfx: 0.12, rfz: -0.18, rfx: -0.14, rfw: -30, hy: -0.07, hz: -0.07, hrx: -5, sx: 2, cx: 2, nx: 6, Lpx: 0.85, Lpy: -0.4, Rpx: -0.8 }, keys: [
    [0, { ax: -0.13, ay: 1.05, az: 0.35, tp: 48 }], [0.5, { hz: -0.09, hrx: -7, tp: 58, ay: 1.08, az: 0.32 }, 'sin'], [1, { hz: -0.07, hrx: -5, tp: 48, ay: 1.05, az: 0.35 }, 'sin']] },
  hook: { dur: 0.7, impact: 0.30, tool: 'rod', base: { Lw: 1, Rw: 1, gr: 0.3, gl: 0.07, lfz: 0.20, lfx: 0.12, rfz: -0.18, rfx: -0.14, rfw: -30, hy: -0.06, Rpx: -0.8, Lpx: 0.8 }, keys: [
    [0, { hz: 0.02, ax: -0.13, ay: 0.98, az: 0.42, tp: 30 }], [0.12, { hz: 0.03, ay: 0.95, tp: 24 }, 'io'], [0.30, { hz: -0.11, hrx: -10, cx: -6, cy: -10, ax: -0.18, ay: 1.24, az: 0.27, tp: 86, rb: 0.5, brow: -1, mouth: 0.4 }, 'in'], [0.48, { tp: 78, rb: 0.3, ay: 1.20 }, 'back'], [1, { hz: -0.07, hrx: -5, cx: 0, cy: 0, ax: -0.13, ay: 1.05, az: 0.35, tp: 50, rb: 0.1, brow: 0, mouth: 0 }, 'io']] },
  sharpen: { dur: 0.9, impact: 0.35, loop: true, stone: true, base: { Lw: 1, hrx: 8, sx: 12, cx: 8, nx: 14, lfz: 0.12, rfz: -0.08, Rg: 0.7, Rt: 60, Rpx: -0.8, Rpy: -0.1, Rpz: -0.4 }, keys: [
    [0, { Rx: -0.10, Ry: 0, Rz: -0.02 }], [0.35, { Rx: 0.0, Ry: 0, Rz: 0.10, cy: 4 }, 'io'], [0.6, { Rx: 0.02, Ry: 0.02, Rz: 0.12 }, 'out'], [1, { Rx: -0.10, Ry: 0, Rz: -0.02, cy: 0 }, 'io']] },
  sit: { dur: 4.5, impact: -1, loop: true, rest: 'ground', base: { hy: -0.40, hz: -0.02, hrx: -4, sx: 9, cx: 7, nx: -4, lfz: 0.40, rfz: 0.36, lfx: 0.14, rfx: -0.13, lk: 8, rk: 8, Lx: 0.15, Ly: 0.60, Lz: 0.36, Rx: -0.14, Ry: 0.60, Rz: 0.35, Lt: -60, Rt: 60, Lg: 0.15, Rg: 0.15, Lpx: 0.8, Rpx: -0.8 }, keys: [
    [0, {}], [0.35, { cx: 5, ny: 14, nx: -6 }, 'sin'], [0.6, { cx: 8, ny: 10 }, 'sin'], [0.8, { cx: 6, ny: -12, nx: -2 }, 'sin'], [1, { cx: 7, ny: 0, nx: -4 }, 'sin']] },
  collapse: { dur: 1.9, impact: 0.72, hold: true, rest: 'ground', base: { brow: 1 }, keys: [
    [0, { hx: 0.03, hrz: -4, nx: 16, sx: 8, cx: 8, lid: 0.4, Lx: 0.24, Ly: 0.80, Rx: -0.24, Ry: 0.80, hy: -0.06 }], [0.16, { hx: -0.03, hrz: 5, nx: 22, nz: 10, sx: 12, cx: 12, hy: -0.12, lid: 0.7, mouth: 0.4 }, 'io'],
    [0.42, { hx: 0, hrz: 0, hy: -0.50, hz: -0.02, hrx: 6, sx: 16, cx: 18, nx: 24, lfz: -0.30, rfz: -0.34, lfp: 78, rfp: 80, lfw: 4, rfw: -4, lk: 14, rk: 14, Lx: 0.26, Ly: 0.32, Lz: 0.16, Rx: -0.26, Ry: 0.32, Rz: 0.16, lid: 0.8 }, 'in'],
    [0.52, { hy: -0.51, sx: 20, cx: 20 }, 'out'],
    [0.72, { hy: -0.79, hz: 0.32, hrx: 74, hrz: 0, hry: 0, sx: 5, cx: 3, nx: 2, ny: 48, lfz: -0.69, rfz: -0.63, lfy: 0.012, rfy: 0.012, lfx: 0.13, rfx: -0.17, lfp: 138, rfp: 135, lk: 16, rk: 24, Lx: 0.34, Ly: 0.05, Lz: 0.98, Rx: -0.36, Ry: 0.05, Rz: 0.76, Lb: 0, Rb: 0, Lt: -80, Rt: 80, Lpx: 0.9, Lpy: 0.2, Lpz: 0.4, Rpx: -0.9, Rpy: 0.2, Rpz: 0.4, lid: 1, mouth: 0.3 }, 'in'],
    [0.80, { hy: -0.775, cx: 0 }, 'out'], [0.90, { hy: -0.79, cx: 4 }, 'in'], [1, {}, 'io']] },
  cook: { dur: 2.4, impact: 0.30, item: 'spoon', rest: 'ground', base: { Rw: 1, gr: 0.1, hrx: 6, sx: 8, cx: 6, nx: 14, lfz: 0.10, tr: 0, Lx: 0.26, Ly: 0.90, Lz: 0.20, Lpx: 1, Lpz: -0.3, Lt: 30, Lg: 0.6 }, keys: [
    [0, { ax: -0.10, ay: 1.04, az: 0.44, tp: -66, tw: 0 }], [0.15, { ax: -0.04, az: 0.50, tp: -70, tw: 30 }, 'sin'], [0.30, { ax: -0.10, az: 0.53, tp: -72, tw: 0 }, 'sin'], [0.45, { ax: -0.15, az: 0.48, tp: -68, tw: -30 }, 'sin'], [0.60, { ax: -0.08, az: 0.44, tp: -66, tw: 0, cy: 2 }, 'sin'],
    [0.72, { ax: -0.04, az: 0.50, tp: -70, tw: 25 }, 'sin'], [0.86, { ax: -0.12, ay: 1.16, az: 0.44, tp: -40, nx: 8, brow: 0.6 }, 'io'], [1, { ax: -0.10, ay: 1.04, az: 0.42, tp: -66, nx: 14, tw: 0, brow: 0 }, 'io']] },
  wipe: { dur: 1.9, impact: -1, hidden: true, rest: 'base', space: 'chest', base: { hy: -0.03, hrx: 4, sx: 10, cx: 8, lfx: 0.11, rfx: -0.11, brow: 0.8, mouth: 0.4, lid: 0.35, Lpx: 0.9, Lpy: -0.1, Lpz: 0.3, Lg: 0.35 }, keys: [
    [0, { Lx: 0.22, Ly: 1.05, Lz: 0.28 }], [0.28, { Lx: 0.08, Ly: 1.615, Lz: 0.155, nx: -4, Lt: -40, lid: 0.8 }, 'io'], [0.58, { Lx: -0.06, Ly: 1.62, Lz: 0.165, nx: -6, ny: 10 }, 'sin'], [0.72, { Lx: 0.10, Ly: 1.50, Lz: 0.27, lid: 0.3, ny: 0 }, 'io'], [1, { Lx: 0.22, Ly: 0.95, Lz: 0.22, nx: 6, mouth: 0.5 }, 'io']] },
};
function compileAnim(d) {
  let prev = { ...A0, ...d.base }; d.T = []; d.K = []; d.E = [];
  for (const [t, o, e] of d.keys) { prev = { ...prev, ...o }; d.T.push(t); d.E.push(EASE[e || 'io']); d.K.push(Float32Array.from(CH, (c) => (DEG.has(c) ? prev[c] * RAD : prev[c]))); }
}
for (const k in ANIMS) compileAnim(ANIMS[k]);
function sampleAnim(d, t, out) {
  let i = 0; while (i < d.T.length - 2 && t >= d.T[i + 1]) i++;
  const u = d.E[i + 1](clamp((t - d.T[i]) / (d.T[i + 1] - d.T[i]), 0, 1)), a = d.K[i], b = d.K[i + 1]; for (let k = 0; k < NC; k++) out[k] = a[k] + (b[k] - a[k]) * u;
}

/** El/alet hedefi (grup uzayında çözülmüş). */
class Rig2 {
  constructor() { this.held = null; this.p = V(); this.q = Qt(); this.L = this.hand(1); this.R = this.hand(-1); }
  hand(k) { return { w: 0, g: 0, pos: V(), axis: V(0, 0, 1), pole: V(k * 0.5, -0.5, -0.6), bend: 0, twist: 0, curl: 0.3 }; }
  copy(o) { this.held = o.held; this.p.copy(o.p); this.q.copy(o.q); for (const s of SIDES) { const a = this[s], b = o[s]; a.w = b.w; a.g = b.g; a.pos.copy(b.pos); a.axis.copy(b.axis); a.pole.copy(b.pole); a.bend = b.bend; a.twist = b.twist; a.curl = b.curl; } return this; }
}

// ---- Oyuncu -----------------------------------------------------------------------------------------------
export function createPlayer(ctx, { look = 0 } = {}) {
  const group = new THREE.Group(); group.name = 'player';
  const mat = bodyMaterial(), rng = makeRng(77 + look);
  // iskelet
  const bones = RIG.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; });
  RIG.forEach((r, i) => { if (r[1] >= 0) { bones[r[1]].add(bones[i]); bones[i].position.subVectors(BP[i], BP[r[1]]); } else bones[i].position.copy(BP[i]); });
  bones[B.head].scale.setScalar(1.085); bones[B.head].position.y -= 0.012;
  const skeleton = new THREE.Skeleton(bones, BP.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
  let bodyGeo = buildBody(look), curLook = look;
  const body = new THREE.SkinnedMesh(bodyGeo, mat); body.frustumCulled = false; body.castShadow = body.receiveShadow = true;
  group.add(bones[0], body); body.bind(skeleton, new THREE.Matrix4());
  // aletler/eşyalar: ilk kullanımda kurulur
  const cache = {};
  const item = (id) => { if (cache[id]) return cache[id]; const d = TOOLDEF[id] || ITEMDEF[id], G = new Geo(false); d.build(G); const m = new THREE.Mesh(G.build(), mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; group.add(m); return (cache[id] = { d, m, base: null }); };
  let toolId = 'hand', lantern = null, lanternOn = false, lanternBelt = 0;

  // durum
  const src = new Float32Array(NC), out = new Float32Array(NB), snap = new Float32Array(NB);
  const rs = new Rig2(), ro = new Rig2(), rsnap = new Rig2();         // kaynak, sonuç, anlık kopya
  const rest = { p: V(), q: Qt() }, restSnap = { p: V(), q: Qt() }, restOut = { p: V(), q: Qt() };   // item tutulurken aletin yeri
  let act = null, blendT = 1, blendD = 0.2, clock = 0, phase = 0, vT = 0, v = 0, wade = 0, wadeT = 0, tiredT = 0, tired = 0, idle = 0, restW = 0;
  let blink = 2, blinkT = 0, lookT = 2, lookYaw = 0, lookPitch = 0, headYaw = 0, headPitch = 0, wipeT = 9, rodBend = 0, rodBendT = 0, rodVis = 0, breath = 0, crank = 0, swingX = 0, swingV = 0, lastNy = 0, tail = 0, arc = -1, started = false;

  // geçici nesneler (kare başına ayırma yok)
  const GQ = bones.map(() => Qt()), GP = BP.map((p) => p.clone());    // grup uzayında kemikler
  const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), dirv = V(), ph = V(), E = V(), W = V(), u1 = V(), f1 = V(), X = V(), Y = V(), Z = V(), Zr = V(), u2 = V(), Dv = V();
  const q1 = Qt(), q2 = Qt(), q3 = Qt(), qU = Qt(), qF = Qt(), qH = Qt(), qG = Qt(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), m4 = new THREE.Matrix4(), AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
  const chestTo = (p, o) => o.copy(p).sub(BP[B.chest]).applyQuaternion(GQ[B.chest]).add(GP[B.chest]);
  const toolQ = (tp, tw, tr, o) => o.setFromAxisAngle(AY, tw).multiply(q1.setFromAxisAngle(AX, Math.PI / 2 - tp)).multiply(q1.setFromAxisAngle(AY, tr));
  const basis = (x, y, z, o) => o.setFromRotationMatrix(m4.makeBasis(x, y, z));
  const setLocal = (i) => { const p = RIG[i][1]; if (p < 0) bones[i].quaternion.copy(GQ[i]); else bones[i].quaternion.copy(q3.copy(GQ[p]).invert()).multiply(GQ[i]); };
  const fk = (i, rx, ry, rz) => { const p = RIG[i][1]; q2.setFromEuler(eu.set(rx, ry, rz)); GQ[i].copy(GQ[p]).multiply(q2); bones[i].quaternion.copy(q2); GP[i].subVectors(BP[i], BP[p]).applyQuaternion(GQ[p]).add(GP[p]); };

  /** İki kemik IK. Sp kök, Wp hedef (erişilmezse kısaltılır), pole eklemin baktığı yön, sg: diz +1, dirsek -1. */
  function limb(Sp, Wp, pole, a, b, sg) {
    dirv.subVectors(Wp, Sp); let d = dirv.length(); const mxl = (a + b) * 0.9985; dirv.divideScalar(d || 1);
    if (d > mxl) { d = mxl; Wp.copy(Sp).addScaledVector(dirv, d); } else if (d < 0.12) { d = 0.12; Wp.copy(Sp).addScaledVector(dirv, d); }
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    ph.copy(pole).addScaledVector(dirv, -pole.dot(dirv)); if (ph.lengthSq() < 1e-6) ph.set(0, 0, sg); ph.normalize();
    E.copy(Sp).addScaledVector(dirv, x).addScaledVector(ph, h);
    u1.subVectors(E, Sp).normalize(); f1.subVectors(Wp, E).normalize();
    Zr.copy(ph).multiplyScalar(sg); Y.copy(u1).negate(); Z.copy(Zr).addScaledVector(u1, -Zr.dot(u1)).normalize(); X.crossVectors(Y, Z); basis(X, Y, Z, qU);
    Y.copy(f1).negate(); Z.crossVectors(X, Y).normalize(); basis(X, Y, Z, qF);
  }
  /** Ayak: yerdeki düz konum + topuk kaldırma. Dönüş: bilek konumu o, ayak dönüşü qo. */
  function footTarget(x, y, z, yaw, pitch, o, qo) {
    qo.setFromAxisAngle(AY, yaw).multiply(q1.setFromAxisAngle(AX, pitch)); const pv = pitch > 0 ? BALL : HEEL;   // pivot: parmak kökü ya da topuk
    o.set(0, ANK, -pv).applyQuaternion(qo); t1.set(0, 0, pv).applyAxisAngle(AY, yaw); return o.add(t1).add(t2.set(x, y, z));
  }
  const LEGS = [['L', 1, K.lfx, K.lk], ['R', -1, K.rfx, K.rk]].map(([s, k, f, kn]) => ({ s, k, f, kn, thigh: B['thigh' + s], shin: B['shin' + s], foot: B['foot' + s], toe: B['toe' + s], A: V(), q: Qt() }));
  const ARMS = [['L', 1], ['R', -1]].map(([s, k]) => ({ s, k, clav: B['clav' + s], u: B['uarm' + s], f: B['farm' + s], h: B['hand' + s], f1: B['f1' + s], f2: B['f2' + s], th: B['th' + s], tail: B['tail' + s], gl: V(-k * GRIPX, -GRIP, 0.002), ev: V(), err: 0 }));

  function poseBody(c) {
    const hq = GQ[0].setFromEuler(eu.set(c[K.hrx], c[K.hry], c[K.hrz])), hp = GP[0].set(c[K.hx], BP[0].y + c[K.hy], c[K.hz]);
    let drop = 0;
    for (const L of LEGS) { footTarget(c[L.f], c[L.f + 1], c[L.f + 2], c[L.f + 3], c[L.f + 4], L.A, L.q);
      t3.subVectors(BP[L.thigh], BP[0]).applyQuaternion(hq).add(hp); const hx = L.A.x - t3.x, hz = L.A.z - t3.z, h2 = hx * hx + hz * hz, m = (TH + SN) * 0.997, need = Math.sqrt(Math.max(0.04, m * m - h2)); drop = Math.max(drop, t3.y - L.A.y - need); }
    hp.y -= drop; bones[0].position.copy(hp); bones[0].quaternion.copy(hq);
    fk(B.spine, c[K.sx], c[K.sy], c[K.sz]); fk(B.chest, c[K.cx], c[K.cy], c[K.cz]);
    fk(B.neck, c[K.nx] * 0.4, c[K.ny] * 0.4, c[K.nz] * 0.4); fk(B.head, c[K.nx] * 0.6, c[K.ny] * 0.6, c[K.nz] * 0.6);
    for (const L of LEGS) {
      GP[L.thigh].subVectors(BP[L.thigh], BP[0]).applyQuaternion(hq).add(hp);
      t4.set(Math.sin(L.k * c[L.kn] + c[L.f + 3] * 0.6), 0, Math.cos(L.k * c[L.kn] + c[L.f + 3] * 0.6)).applyQuaternion(hq); if (t4.y < -0.5) t4.y = -0.5;
      limb(GP[L.thigh], L.A, t4, TH, SN, 1); GQ[L.thigh].copy(qU); GQ[L.shin].copy(qF); GP[L.shin].copy(E); GP[L.foot].copy(L.A); GQ[L.foot].copy(L.q);
      setLocal(L.thigh); setLocal(L.shin); setLocal(L.foot); bones[L.toe].quaternion.setFromAxisAngle(AX, -clamp(c[L.f + 4], 0, 1.0) * (1 - smoothstep(1.45, 2.1, c[L.f + 4])));
    }
  }
  /** Tutulan şeyin sapındaki el noktası (grup uzayı). */
  function gripPoint(id, side, g, p, q, oPos, oAxis) {
    const d = TOOLDEF[id] || ITEMDEF[id];
    if (d.grips && d.grips[side]) { oPos.copy(d.grips[side][0]).sub(d.ref); oAxis.copy(d.grips[side][1]).applyQuaternion(q); } else if (d.crank && side === 'L') { /* yok */ } else { oPos.set(0, g, 0).sub(d.ref); oAxis.set(0, 1, 0).applyQuaternion(q); }
    if (id === 'rod' && side === 'L' && act && act.d.crank) { oPos.set(0.055, 0.49 + Math.cos(crank) * 0.04, 0.045 + Math.sin(crank) * 0.04).sub(d.ref); oAxis.set(0, 1, 0).applyQuaternion(q); }
    oPos.applyQuaternion(q).add(p);
  }
  function solveArm(A, H, held, T) {
    const g = A.k, sPos = GP[A.u];
    // köprücük: el yükselince/uzanınca omuz da gider
    t1.subVectors(BP[A.u], BP[B.chest]).applyQuaternion(GQ[B.chest]).add(GP[B.chest]); t2.subVectors(H.pos, t1); t5.copy(t2).applyQuaternion(q3.copy(GQ[B.chest]).invert());
    const up = clamp(t5.y * 0.75 + 0.05 - tired * 0.12, -0.12, 0.42), fw = clamp((t5.z - 0.25) * 0.8, -0.05, 0.3);
    q2.setFromEuler(eu.set(0, -g * fw, g * up)); GQ[A.clav].copy(GQ[B.chest]).multiply(q2); bones[A.clav].quaternion.copy(q2); GP[A.clav].subVectors(BP[A.clav], BP[B.chest]).applyQuaternion(GQ[B.chest]).add(GP[B.chest]);
    sPos.subVectors(BP[A.u], BP[A.clav]).applyQuaternion(GQ[A.clav]).add(GP[A.clav]);
    // erişemiyorsa el sap boyunca kayar
    const reach = UA + FA + 0.045, d = held && (TOOLDEF[held] || ITEMDEF[held]);
    if (H.w > 0.6 && d && !d.grips && !(act && act.d.crank && A.s === 'L')) { t3.subVectors(H.pos, sPos); const dl = t3.length(); if (dl > reach) { const al = -t3.dot(H.axis), h2 = Math.max(0, dl * dl - al * al), lim = reach * reach - h2; if (lim > 0) { const s = Math.sqrt(lim), mv = al > 0 ? al - s : al + s; H.pos.addScaledVector(H.axis, mv); } else H.pos.addScaledVector(H.axis, al); const lo = held === 'sickle' ? 0.05 : 0.03, hi = held === 'sickle' ? 0.08 : d.len * 0.8, gg = t3.subVectors(H.pos, T.p).dot(H.axis) + d.g0; if (gg < lo) H.pos.addScaledVector(H.axis, lo - gg); else if (gg > hi) H.pos.addScaledVector(H.axis, hi - gg); } }
    t4.copy(H.pole).applyQuaternion(GQ[B.chest]);
    Dv.subVectors(H.pos, sPos).normalize(); W.copy(H.pos).addScaledVector(Dv, -GRIP); limb(sPos, W, t4, UA, FA, -1);
    for (let it = 0; it < 3; it++) {
      qH.copy(qF).multiply(q1.setFromAxisAngle(AY, H.twist)).multiply(q1.setFromAxisAngle(AZ, -g * H.bend));   // serbest el: önkol doğrultusunda
      if (H.w > 0.01) {
        Z.copy(H.axis).normalize(); Y.copy(f1).addScaledVector(Z, -f1.dot(Z)); if (Y.lengthSq() < 0.02) Y.set(0, 0, 1).applyQuaternion(qF).addScaledVector(Z, -Y.dot(Z)); Y.normalize().negate(); X.crossVectors(Y, Z); basis(X, Y, Z, qG);
        // bilek bükülmesini sınırla (salınım kısmı)
        q1.copy(qF).invert().multiply(qG); const tl = Math.hypot(q1.y, q1.w) || 1; q2.set(0, q1.y / tl, 0, q1.w / tl); q3.copy(q1).multiply(q1.copy(q2).invert()); const an = 2 * Math.acos(clamp(Math.abs(q3.w), 0, 1)), mxa = 0.95;
        if (an > mxa) { q1.identity().slerp(q3, mxa / an); qG.copy(qF).multiply(q1).multiply(q2); }
        qH.slerp(qG, H.w);
      }
      W.copy(A.gl).applyQuaternion(qH).negate().add(H.pos); limb(sPos, W, t4, UA, FA, -1);
    }
    GQ[A.u].copy(qU); GQ[A.f].copy(qF); GP[A.f].copy(E); GP[A.h].copy(W); GQ[A.h].copy(qH); setLocal(A.u); setLocal(A.f); setLocal(A.h);
    A.ev.copy(A.gl).applyQuaternion(qH).add(W).sub(H.pos); A.err = A.ev.length();
    const c = lerp(H.curl, 1, H.w); bones[A.f1].quaternion.setFromAxisAngle(AZ, -g * c * 1.42); bones[A.f2].quaternion.setFromAxisAngle(AZ, -g * (0.12 + c * 1.62));
    bones[A.th].quaternion.setFromEuler(eu.set(c * 0.35, 0, -g * c * 0.95));
  }

  // --- Yürüyüş / duruş -----------------------------------------------------------------------------------
  const gait = { f: 1, duty: 0.6, run: 0 };
  function foot(c, i, p, x, w, k) {
    const { duty, f, run } = gait, travel = (v * duty) / f, zf = travel * lerp(0.46, 0.36, run), zb = travel - zf; let z, y = 0, pt;
    if (p < duty) { const u = p / duty; z = zf - travel * u; const hs = lerp(0.32, 0.12, run); pt = u < 0.16 ? -hs * (1 - u / 0.16) : (lerp(0.62, 0.95, run)) * smoothstep(0.5, 1, u) ** 1.5; }
    else { const s = (p - duty) / (1 - duty), s2 = s * s, s3 = s2 * s, mv = (-v * (1 - duty)) / f; z = -zb + travel * (3 * s2 - 2 * s3) + mv * ((s3 - 2 * s2 + s) * 0.6 + (s3 - s2)) * 0.9;   // yere yerle aynı hızda iner: kayma yok
      y = (lerp(0.055, 0.17, run) + wade * 0.12) * (1 - tired * 0.35 * (1 - run)) * Math.sin(Math.PI * Math.pow(s, lerp(0.85, 0.7, run)));
      const hi = lerp(0.62, 0.95, run), kick = lerp(0.75, 1.5, run); pt = s < 0.35 ? lerp(hi, kick, s / 0.35) : lerp(kick, -lerp(0.32, 0.12, run), smoothstep(0.35, 1, s)); }
    const amp = smoothstep(0, 0.9, v); c[i] = lerp(c[i], x, w); c[i + 1] = lerp(c[i + 1], y * amp, w); c[i + 2] = lerp(c[i + 2], z, w); c[i + 3] = lerp(c[i + 3], k * 0.09, w); c[i + 4] = lerp(c[i + 4], pt * amp, w);
  }
  function basePose(c, dt) {
    c.fill(0); const s = clock, mv = smoothstep(0.05, 0.7, v), run = smoothstep(2.3, 3.9, v), id = 1 - mv;
    gait.run = run; gait.f = v < 1.9 ? lerp(0.72, 1.26, clamp(v / 1.9, 0, 1)) : lerp(1.26, 1.62, clamp((v - 1.9) / 2.3, 0, 1)); gait.f *= 1 - 0.18 * wade; gait.duty = v < 1.9 ? lerp(0.68, 0.565, clamp(v / 1.9, 0, 1)) : lerp(0.565, 0.31, smoothstep(1.9, 4.0, v));
    if (v > 0.03) phase = (phase + dt * gait.f) % 1;
    const c1 = Math.cos(phase * TAU), s1 = Math.sin(phase * TAU), c2 = Math.cos((phase * 2 - lerp(0, gait.duty, run)) * TAU);
    // boşta: ağırlık aktarma, nefes, bakınma
    const wsh = Math.sin(s * 0.37) * 0.6 + Math.sin(s * 0.23 + 1) * 0.4, br = Math.sin(breath);
    c[K.hx] = id * wsh * 0.024 + mv * lerp(0.020, 0.010, run) * s1; c[K.hrz] = id * -wsh * 0.045 + mv * 0.045 * s1 * (1 - run * 0.5); c[K.cz] = -c[K.hrz] * 0.9;
    c[K.hy] = -0.020 + mv * (lerp(-0.022, -0.075, run) - lerp(0.014, 0.038, run) * c2) - 0.03 * wade * mv; c[K.hz] = mv * lerp(0.0, 0.02, run);
    c[K.hry] = -mv * lerp(0.13, 0.20, run) * c1; c[K.cy] = mv * lerp(0.20, 0.36, run) * c1; c[K.ny] = -mv * lerp(0.07, 0.16, run) * c1;
    const lean = mv * (lerp(0.05, 0.20, run) + 0.05 * wade); c[K.hrx] = lean * 0.6; c[K.sx] = lean * 0.45 + 0.02; c[K.cx] = lean * 0.2 + 0.02 - br * (0.012 + 0.03 * tired); c[K.nx] = -lean * 0.9 - 0.02 + br * 0.008;
    c[K.ny] += headYaw * (1 - 0.6 * mv); c[K.nx] += headPitch * (1 - 0.6 * mv);
    // yorgunluk
    c[K.hrx] += tired * 0.05; c[K.sx] += tired * 0.15; c[K.cx] += tired * 0.17; c[K.nx] += tired * (0.05 + 0.03 * Math.sin(s * 0.5)); c[K.hy] -= tired * 0.02; c[K.mouth] = tired * (0.3 + 0.25 * Math.max(0, br)) + run * 0.25; c[K.brow] = tired * 0.7;
    c[K.lid] = tired * 0.35;
    // ayaklar
    c[K.lfx] = 0.105; c[K.lfw] = 0.2; c[K.rfx] = -0.105; c[K.rfw] = -0.2; c[K.lfz] = 0.015; c[K.rfz] = -0.015; c[K.lk] = c[K.rk] = 0.08;
    if (mv > 0.001) { const fx = lerp(0.078, 0.05, run); foot(c, K.lfx, phase, fx, mv, 1); foot(c, K.rfx, (phase + 0.5) % 1, -fx, mv, -1); }
  }
  const armFK = (k, al, ab, el, o) => { o.set(k * Math.sin(ab) * UA, -Math.cos(al) * Math.cos(ab) * UA, Math.sin(al) * UA); const b = al + el; o.x += k * Math.sin(ab * 0.6) * (FA + GRIP); o.y -= Math.cos(b) * Math.cos(ab * 0.6) * (FA + GRIP); o.z += Math.sin(b) * (FA + GRIP); o.x += k * SH.x; o.y += SH.y; return chestTo(o, o); };
  /** Taşıma pozu. chest: omuzda; hang: elde sarkar; diğerleri aşağıda. */
  const CARRY = { hoe: { c: [-0.142, 1.418, -0.03], tp: 162, tw: 9, tr: 180, gc: 0.54, g: 0.17, rest: [-0.36, 0.20, 1.185, -90, 180] }, spade: { c: [-0.142, 1.418, -0.03], tp: 162, tw: 9, tr: 0, gc: 0.52, g: 0.16, rest: [-0.36, 0.20, 1.10, -90, 0] },
    fork: { c: [-0.142, 1.418, -0.03], tp: 160, tw: 9, tr: 0, gc: 0.58, g: 0.21, rest: [-0.36, 0.20, 0.12, 90, 0] }, axe: { c: [-0.142, 1.420, -0.02], tp: 158, tw: 10, tr: 180, gc: 0.46, g: 0.12, rest: [-0.33, 0.14, 0.775, -90, 0] } };
  function baseTool(o, dt) {   // o: Rig2 (yalnız tutulan alet ve sağ/sol el)
    const mv = smoothstep(0.05, 0.7, v), run = gait.run, c1 = Math.cos(phase * TAU), wd = wade * mv, st = Math.sin(clock * 0.9) * 0.012;
    const A = lerp(0.36, 0.70, run) * mv, el = lerp(0.26, 1.62, run * mv) + 0.10 * (1 - mv), ab = 0.12 + 0.05 * mv + 0.55 * wd, tr = tired * 0.12;
    for (const s of SIDES) { const h = o[s], k = s === 'L' ? 1 : -1; h.w = 0; h.curl = lerp(0.32, 0.6, run * mv); h.bend = 0.12; h.twist = 0; h.pole.set(k * 0.35, -0.35, -0.8); const fwd = -k * c1; armFK(k, A * fwd + 0.05 - 0.34 * run * mv + tr + st, ab, el + fwd * (0.12 + 0.34 * run) * mv + 0.2 * wd, h.pos); }
    if (lanternOn && lanternBelt < 0.5) armFK(1, 0.22 - 0.10 * c1 * mv, 0.26, 0.42, o.L.pos), (o.L.curl = 0.95);
    o.held = toolId === 'hand' ? null : toolId; if (!o.held) return;
    const R = o.R; R.w = 1;
    const cr = CARRY[toolId];
    if (cr) {
      const d = TOOLDEF[toolId]; toolQ(cr.tp * RAD + st + mv * 0.03 * Math.cos(phase * 2 * TAU), cr.tw * RAD, cr.tr * RAD, o.q); t1.set(0, 1, 0).applyQuaternion(o.q); o.p.set(cr.c[0], cr.c[1], cr.c[2]).addScaledVector(t1, d.g0 - cr.gc); chestTo(o.p, o.p); o.q.premultiply(GQ[B.chest]); R.g = cr.g; R.pole.set(-0.55, -0.8, 0.05);
      if (restW > 0.001) { const [x, z, y, tp, tw] = cr.rest, up = tp > 0, e = EASE.io(restW), g0 = d.g0; toolQ(tp * RAD - 0.06 * (up ? -1 : 1), tw * RAD, 0, q2); o.p.lerp(t2.set(x, up ? y : y - g0, z), e); o.q.slerp(q2, e); R.g = lerp(cr.g, up ? 1.0 : toolId === 'axe' ? 0.05 : 0.17, e); R.pole.lerp(t2.set(-0.7, -0.3, -0.6), e); }
    } else if (toolId === 'can') { armFK(-1, 0.10 + A * 0.35 * c1 + tr, 0.30 + 0.3 * wd, 0.22 + 0.5 * wd, R.pos); o.p.copy(R.pos); toolQ(Math.PI / 2 + 0.10 * c1 * mv + swingX * 0.6, 0.06, 0, o.q); }
    else if (toolId === 'sickle') { armFK(-1, 0.08 + A * 0.7 * c1 + tr, 0.20 + 0.4 * wd, 0.30 + run * 0.7 * mv, R.pos); o.p.copy(R.pos); toolQ(-0.35 + 0.25 * c1 * mv + run * mv * 0.6, -0.12, 0.25, o.q); R.g = 0.065; }
    else if (toolId === 'rod') { const w = mv; o.p.set(lerp(-0.14, -0.27, w), lerp(1.02, 0.98, w) + st, lerp(0.36, 0.24, w)); chestTo(o.p, o.p); toolQ(lerp(0.70, 1.12, w) + st * 2 + 0.03 * c1 * w, lerp(0.0, -0.12, w), 0, o.q); R.g = 0.3; R.pole.set(-0.8, -0.6, -0.3);
      if (!lanternOn) { o.L.w = 1 - w; o.L.g = 0.07; o.L.pole.set(0.8, -0.5, -0.3); } }
  }
  /** Alet yerde bırakılmış. */
  function groundTool(o) { const d = TOOLDEF[toolId]; if (toolId === 'can') { o.p.set(-0.42, 0.374, 0.02); toolQ(Math.PI / 2, 0.2, 0, o.q); } else { const s = toolId === 'sickle'; o.p.set(s ? -0.42 : -0.46, toolId === 'axe' || s ? 0.02 : 0.024, (s ? 0.05 : toolId === 'rod' ? -0.35 : -0.42) + (d.g0 || 0)); toolQ(toolId === 'hoe' ? 0.02 : 0, -0.12, Math.PI / 2, o.q); } }
  function actionRig(o, a) {
    const d = a.d, c = src, chest = d.space === 'chest', own = d.item || (d.stone ? (toolId === 'hand' || toolId === 'can' ? 'sickle' : toolId) : (d.tool && !d.item ? toolForAnim(d) : null)), keepR = !d.item && !d.tool && !d.stone && d.rest === 'base';
    if (d.rest === 'base' || keepR) { baseTool(o); rest.p.copy(o.p); rest.q.copy(o.q); } else if (toolId !== 'hand' && own !== toolId) groundTool(rest);
    const rightBusy = d.rest === 'base' && toolId !== 'hand' && toolId !== 'rod';
    if (own) { o.held = own; if (d.fixed) o.p.set(d.fixed[0], d.fixed[1], d.fixed[2]); else o.p.set(c[K.ax], c[K.ay], c[K.az]); toolQ(c[K.tp], c[K.tw], c[K.tr], o.q); if (chest && !d.fixed) { chestTo(o.p, o.p); o.q.premultiply(GQ[B.chest]); } } else if (d.rest !== 'base') o.held = null;
    if (d.stone) { const td = TOOLDEF[own], g0 = td.g0 ?? 0; t1.set(0.42, -0.86, 0).normalize(); /* ağız öne, sap sola aşağı */ Y.copy(t1).negate(); Z.set(0, -0.15, 1).addScaledVector(Y, 0.15 * Y.y).normalize(); X.crossVectors(Y, Z); if (own === 'sickle') { Y.set(-0.75, 0.62, 0.2).normalize(); Z.set(0.4, 0.2, 0.9).addScaledVector(Y, -(0.4 * Y.x + 0.2 * Y.y + 0.9 * Y.z)).normalize(); X.crossVectors(Y, Z); } basis(X, Y, Z, o.q); t2.copy(td.tipV).applyQuaternion(o.q); o.p.set(-0.06, 1.0, 0.44).sub(t2); t3.copy(td.ref).applyQuaternion(o.q); o.p.add(t3); }
    for (const s of SIDES) {
      const h = o[s], k = s === 'L' ? 1 : -1, i = K[s + 'x'], left = s === 'L';
      if (!left && rightBusy) continue;                                     // sağ el aleti taşımayı sürdürür
      if (!left && d.rest === 'base') { h.w = 0; h.curl = 0.35; armFK(-1, 0.08, 0.14, 0.3, h.pos); h.pole.set(-0.35, -0.35, -0.8); continue; }
      const wt = own ? c[K[s + 'w']] : 0; h.g = left ? c[K.gl] : c[K.gr]; h.bend = c[i + 3]; h.twist = c[i + 4]; h.curl = c[i + 5]; h.w = wt; h.pole.set(c[K[s + 'px']], c[K[s + 'py']], c[K[s + 'pz']]);
      h.pos.set(c[i], c[i + 1], c[i + 2]); if (chest) chestTo(h.pos, h.pos);
      if (d.stone) { if (left) { h.w = 1; h.g = own === 'sickle' ? 0.065 : own === 'axe' ? 0.42 : Math.max(0.5, (TOOLDEF[own].len || 1) - 0.42); h.pole.set(0.8, -0.5, -0.3); } else { t1.copy(TOOLDEF[own].tipV).sub(TOOLDEF[own].ref).applyQuaternion(o.q).add(o.p); h.pos.add(t1); h.pos.y += 0.035; h.w = 0; } }
      if (h.w > 0.001 && own) { gripPoint(own, s, h.g, o.p, o.q, t1, h.axis); h.pos.lerp(t1, h.w); }
    }
  }
  const toolForAnim = (d) => (toolId === 'hand' || (toolId === 'can') !== (d.tool === 'can') || (toolId === 'rod') !== (d.tool === 'rod') ? d.tool : (d.tool === toolId ? toolId : d.tool));

  function takeSnap(d) { snap.set(out); rsnap.copy(ro); restSnap.p.copy(restOut.p); restSnap.q.copy(restOut.q); blendT = started ? 0 : 1; blendD = d; arc = -1; }
  function finish(a) { act = null; takeSnap(a.d.hold ? 0.9 : 0.30); idle = 0; }

  /** Alet geçişi: omuzdan öne (ya da tersi) giderken gövdenin/yerin içinden değil, dik konumdan geçer. */
  const midP = V(-0.24, 0.98, 0.36), midQ = Qt().setFromEuler(new THREE.Euler(0.1, 0, 0.08));
  function toolPath(a, b, e, o) {
    if (blendT < 1 && arc < 0) { arc = a.q.angleTo(b.q) > 1.5 && toolId !== 'hand' && toolId !== 'can' && toolId !== 'sickle' ? 1 : 0; if (arc) blendD *= 1.4; }
    if (arc !== 1) { o.p.lerpVectors(a.p, b.p, e); o.q.slerpQuaternions(a.q, b.q, e); return; }
    t1.lerpVectors(a.p, midP, e); t2.lerpVectors(midP, b.p, e); o.p.lerpVectors(t1, t2, e); q1.slerpQuaternions(a.q, midQ, e); q2.slerpQuaternions(midQ, b.q, e); o.q.slerpQuaternions(q1, q2, e);
  }

  const api = {
    group, get busy() { return !!(act && !act.loop && !act.d.hidden && !act.held); }, get anim() { return act && !act.d.hidden ? act.name : null; },
    setTool(id) { if (id === toolId) return; toolId = TOOLDEF[id] ? id : 'hand'; if (toolId !== 'hand') item(toolId); restW = 0; idle = 0; if (ro.held && TOOLDEF[ro.held]) { ro.held = null; rsnap.held = null; } takeSnap(0.22); if (act && act.d.hidden) act = null; },
    setLook(n) { n = clamp(n | 0, 0, 3); if (n === curLook) return; curLook = n; const g = buildBody(n); body.geometry = g; bodyGeo.dispose(); bodyGeo = g; },
    setMotion({ speed = 0, wading = 0 } = {}) { vT = Math.max(0, speed); wadeT = +wading || 0; },
    play(name, { duration, loop, onImpact, onDone, onLead, lead = 0 } = {}) {   // onLead: değmeden lead sn önce (ses gecikmesini karşılamak için)
      const d = ANIMS[name]; if (!d) return false;
      act = { name, d, t: 0, dur: Math.max(0.15, duration || d.dur), loop: loop ?? !!d.loop, onImpact, onDone, onLead, lead, led: false, hit: false, held: false }; if (d.item) item(d.item); if (d.tool) item(toolForAnim(d)); if (d.stone) { item('stone'); if (toolId === 'hand' || toolId === 'can') item('sickle'); } if (d.load) item(d.load[0]);
      takeSnap(Math.min(0.2, act.dur * 0.2)); idle = 0; restW = 0; return true;
    },
    stop() { if (act) finish(act); },
    setTired(t) { tiredT = clamp(t, 0, 1); }, setRodBend(b) { rodBendT = clamp(b, 0, 1); },
    setLantern(b) { lanternOn = !!b; if (b && !lantern) { lantern = new THREE.Group(); const m = new THREE.Mesh(buildLantern(), mat); m.castShadow = true; const gm = farmMaterial({ color: 0xffc27a, emissive: 0xffa040, emissiveIntensity: 2.6, roughness: 0.2 }, { snow: 0, wet: false }); const gl = new THREE.Mesh(loft([[-0.188, 0.03, 0.03], [-0.165, 0.040, 0.040], [-0.13, 0.040, 0.040], [-0.098, 0.030, 0.030]], { seg: 12 }), gm); lantern.add(m, gl); lantern.userData.glass = gm; group.add(lantern); } },
    /** Kamış ucunun dünya konumu. */
    rodTip(o) { group.updateWorldMatrix(true, false); if (toolId !== 'rod') return group.localToWorld(o.set(0, 1.6, 1)); const b = rodVis; return group.localToWorld(o.set(0, 2.7 - 0.55 * b * b, 1.15 * b).sub(TOOLDEF.rod.ref).applyQuaternion(cache.rod.m.quaternion).add(t1.copy(TOOLDEF.rod.ref).applyQuaternion(cache.rod.m.quaternion)).add(cache.rod.m.position)); },
    /** Eldeki alet/eşyanın iş gören ucu (süzgeç, ağız, uç): parçacık için. */
    toolTip(o) { group.updateWorldMatrix(true, false); const id = ro.held; if (!id) return group.localToWorld(o.copy(ro.R.pos)); const c = cache[id]; return group.localToWorld(o.copy(c.d.tipV).applyQuaternion(c.m.quaternion).add(c.m.position)); },
    lanternPos(o) { group.updateWorldMatrix(true, false); if (!lantern || !lanternOn) return group.localToWorld(o.set(0.25, 0.9, 0.2)); return group.localToWorld(o.set(0, -0.14, 0).applyQuaternion(lantern.quaternion).add(lantern.position)); },
    update, dispose() { bodyGeo.dispose(); for (const k in cache) cache[k].m.geometry.dispose(); },
    _dbg: { ARMS, GP, GQ, get ro() { return ro; }, get act() { return act; } },
  };

  function placeItem(id, p, q, s = 1) { const c = cache[id]; c.m.visible = true; c.m.quaternion.copy(q); c.m.scale.setScalar(s); c.m.position.copy(c.d.ref).multiplyScalar(-s).applyQuaternion(q).add(p); }
  function bendRod(b) {
    const c = cache.rod; if (!c || Math.abs(b - rodVis) < 1e-4) return; rodVis = b; const P0 = c.m.geometry.attributes.position; if (!c.base) c.base = P0.array.slice();
    for (let i = 0; i < P0.count; i++) { const y = c.base[i * 3 + 1], t = clamp((y - 0.5) / 2.2, 0, 1), k = t * t; P0.array[i * 3 + 1] = y - 0.55 * b * b * k * t; P0.array[i * 3 + 2] = c.base[i * 3 + 2] + 1.15 * b * k; } P0.needsUpdate = true;
  }

  function update(dt) {
    dt = Math.min(dt, 0.1); clock += dt;
    v += (vT - v) * (1 - Math.exp(-dt * 11)); if (vT === 0 && v < 0.03) v = 0; wade += (wadeT - wade) * (1 - Math.exp(-dt * 5)); tired += (tiredT - tired) * (1 - Math.exp(-dt * 2)); rodBend += (rodBendT - rodBend) * (1 - Math.exp(-dt * 12));
    breath += dt * (1.5 + 4.2 * tired + 3 * gait.run * smoothstep(0.1, 1, v)); crank += dt * 9;
    // göz kırpma, bakınma
    blink -= dt; if (blink < 0) { blinkT = 0.16 + tired * 0.12; blink = 1.8 + rng() * 3.6; } if (blinkT > 0) blinkT -= dt;
    lookT -= dt; if (lookT < 0) { lookT = 1.6 + rng() * 3.5; const far = rng() < 0.55; lookYaw = far ? (rng() - 0.5) * 1.3 : 0; lookPitch = far ? (rng() - 0.6) * 0.25 : 0; }
    headYaw += ((act ? 0 : lookYaw) - headYaw) * (1 - Math.exp(-dt * 3.2)); headPitch += ((act ? 0 : lookPitch) - headPitch) * (1 - Math.exp(-dt * 3.2));
    if (!act && v < 0.05) idle += dt; else idle = 0; restW = clamp(restW + (idle > 3 ? dt / 0.7 : -dt / 0.25), 0, 1);
    if (tired > 0.5 && idle > 1.5) { wipeT -= dt; if (wipeT < 0) { wipeT = 8 + rng() * 7; api.play('wipe', { loop: false }); } }
    if (act && (act.d.hidden || act.loop) && v > 0.4) finish(act);   // yürümeye başlayınca döngüler bırakılır

    let hit = false, done = null;
    if (act && !act.held) {
      const a = act, before = a.t; a.t += dt; const im = a.d.impact * a.dur; if (a.onLead && !a.led && a.d.impact >= 0 && a.t >= im - a.lead) { a.led = true; a.onLead(); }
      if (!a.hit && a.d.impact >= 0 && a.t >= im && before <= im) { a.t = Math.max(im, before); a.hit = hit = true; }   // değme karesi mutlaka çizilir
      else if (a.t >= a.dur) { if (a.loop) { a.t %= a.dur; a.hit = false; } else { a.t = a.dur; done = a; } }
    }
    blendT = Math.min(1, blendT + dt / blendD); const e = EASE.io(blendT);
    if (act) { sampleAnim(act.d, act.t / act.dur, src); const br = Math.sin(breath); src[K.cx] -= br * (0.01 + 0.02 * tired); src[K.sx] += tired * 0.05; src[K.nx] += tired * 0.05; src[K.lid] = Math.max(src[K.lid], tired * 0.3); } else basePose(src, dt);
    // yandaki alet sallanması
    swingV += (-swingX * 60 - swingV * 5) * dt + (vT - v) * dt * 1.5; swingX = clamp(swingX + swingV * dt, -0.6, 0.6);
    for (let i = 0; i < NB; i++) out[i] = snap[i] + (src[i] - snap[i]) * e;
    poseBody(out);
    if (act) actionRig(rs, act); else { baseTool(rs); for (const s of SIDES) if (rs[s].w > 0.001) { gripPoint(toolId, s, rs[s].g, rs.p, rs.q, t1, rs[s].axis); rs[s].pos.lerp(t1, rs[s].w); } rest.p.copy(rs.p); rest.q.copy(rs.q); }
    if (act && act.d.rest === 'base' && toolId !== 'hand') { gripPoint(toolId, 'R', rs.R.g, rest.p, rest.q, t1, rs.R.axis); if (toolId !== 'rod') { rs.R.pos.copy(t1); rs.R.w = 1; } else { rs.R.pos.copy(t1); rs.R.w = 1; rs.R.g = 0.3; } }
    // anlık kopyadan geçiş
    ro.held = rs.held; const same = rsnap.held && rsnap.held === rs.held; if (same) toolPath(rsnap, rs, e, ro); else { ro.p.copy(rs.p); ro.q.copy(rs.q); }
    // elde değilken/geri alınırken aletin yolu: rest <-> held
    const heldIsTool = rs.held && rs.held === toolId; const tp = heldIsTool ? rs.p : rest.p, tq = heldIsTool ? rs.q : rest.q; toolPath(restSnap, heldIsTool ? rs : rest, e, restOut); if (blendT >= 1) { restOut.p.copy(tp); restOut.q.copy(tq); }
    if (heldIsTool && !same) { ro.p.copy(restOut.p); ro.q.copy(restOut.q); }
    for (const s of SIDES) {
      const a = rsnap[s], b = rs[s], o = ro[s]; o.w = lerp(a.w, b.w, e); o.g = lerp(a.g, b.g, e); o.bend = lerp(a.bend, b.bend, e); o.twist = lerp(a.twist, b.twist, e); o.curl = lerp(a.curl, b.curl, e); o.pole.lerpVectors(a.pole, b.pole, e); o.axis.lerpVectors(a.axis, b.axis, e); if (o.axis.lengthSq() < 0.01) o.axis.copy(b.axis); o.axis.normalize();
      if (b.w > 0.6 && a.w > 0.6 && same && ro.held) gripPoint(ro.held, s, o.g, ro.p, ro.q, o.pos, o.axis);
      else if (b.w > 0.99 && ro.held && heldIsTool) { gripPoint(ro.held, s, b.g, ro.p, ro.q, t1, o.axis); o.pos.lerpVectors(a.pos, t1, e); }
      else o.pos.lerpVectors(a.pos, b.pos, e);
    }
    for (const A of ARMS) solveArm(A, ro[A.s], ro.held, ro);
    // el yetişmiyorsa alet ele gelir: sap elden kopuk görünmesin
    if (ro.held && !(act && act.d.fixed)) for (let it = 0; it < 3; it++) {
      const a = ro.L.w > 0.6 ? ARMS[0].err : 0, b = ro.R.w > 0.6 ? ARMS[1].err : 0; if (Math.max(a, b) < 0.002) break; const ev = t5.copy(a > b ? ARMS[0].ev : ARMS[1].ev); ro.p.add(ev);
      for (const A of ARMS) if (ro[A.s].w > 0.6) { ro[A.s].pos.add(ev); u2.copy(ev); solveArm(A, ro[A.s], ro.held, ro); ev.copy(u2); }
      if (heldIsTool) restOut.p.copy(ro.p);
    }

    // görünürlük ve yerleşim
    for (const k in cache) cache[k].m.visible = false;
    if (toolId !== 'hand' && ro.held !== toolId) { let p = restOut.p; placeItem(toolId, p, restOut.q); }
    if (ro.held) { const isT = ro.held === toolId, s = isT ? 1 : same || rsnap.held === ro.held ? 1 : clamp(blendT * 1.6, 0.01, 1); placeItem(ro.held, ro.p, ro.q, s); }
    if (act) {
      const d = act.d, u = act.t / act.dur;
      if (d.load && u >= d.load[1] && u < d.load[2]) { const c = cache[ro.held]; t1.set(0, c.d.id === 'spade' ? 0.98 : 1.22, 0.01).sub(c.d.ref).applyQuaternion(ro.q).add(ro.p); placeItem(d.load[0], t1, ro.q, Math.min(1, (u - d.load[1]) * 14)); }
      if (d.stone) { t1.copy(ro.R.pos); t1.y -= 0.018; q1.setFromAxisAngle(AY, 0.6); placeItem('stone', t1, q1); }
    }
    bendRod(clamp(rodBend * 0.75 + out[K.rb], -0.8, 1));
    // yüz
    const lidC = Math.max(out[K.lid], blinkT > 0 ? 1 : 0); bones[B.lid].quaternion.setFromAxisAngle(AX, lerp(-0.56, 0.62, lidC));
    bones[B.brow].position.set(0, BP[B.brow].y - BP[B.head].y + out[K.brow] * 0.006, BP[B.brow].z - BP[B.head].z); bones[B.mouth].scale.set(1 - 0.18 * out[K.mouth], 1 + out[K.mouth] * 2.6, 1);
    const nyV = clamp((out[K.ny] + out[K.cy] - lastNy) / Math.max(dt, 1e-3), -4, 4); lastNy = out[K.ny] + out[K.cy]; tail += (nyV * 0.06 - tail) * (1 - Math.exp(-dt * 7)); const bend = out[K.hrx] + out[K.sx] + out[K.cx] + out[K.nx];
    for (const A of ARMS) bones[A.tail].quaternion.setFromEuler(eu.set(-clamp(bend, -0.2, 1.3) * 0.85 + 0.05 * Math.sin(phase * 2 * TAU) * Math.min(1, v), 0, tail));
    // gaz lambası: sol el boşsa elde, değilse kemerde
    if (lantern) {
      lantern.visible = lanternOn; if (lanternOn) {
        lanternBelt = clamp(lanternBelt + (act ? dt : -dt) / 0.22, 0, 1);
        t1.set(0.205, 1.0, 0.03).sub(BP[0]).applyQuaternion(GQ[0]).add(GP[0]); lantern.position.lerpVectors(ro.L.pos, t1, EASE.io(lanternBelt)); if (lantern.position.y < 0.255) lantern.position.y = 0.255;
        lantern.quaternion.setFromEuler(eu.set(swingX * 0.8 + 0.09 * Math.cos(phase * TAU) * Math.min(1, v), 0.3, 0.05 * Math.sin(phase * TAU) * Math.min(1, v)));
        lantern.userData.glass.emissiveIntensity = 2.5 + 0.35 * Math.sin(clock * 11) * Math.sin(clock * 7.3) + 0.2 * Math.sin(clock * 23);
      }
    }
    started = true;
    if (hit && act && act.onImpact) act.onImpact();
    if (done && act === done) { if (done.d.hold) done.held = true; else finish(done); if (done.onDone) done.onDone(); }
  }
  update(0); blendT = 1;
  return api;
}
