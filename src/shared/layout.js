// Dünya yerleşimi / world layout. Saf JS: THREE yok, DOM yok. Birim = metre.
// +X doğu, -X batı, +Z güney (deniz), -Z kuzey (tepeler), +Y yukarı. Deniz seviyesi y = 0.

export const SEA_LEVEL = 0;
export const FARM_Y = 2.4;            // çiftlik düzlüğünün yüksekliği
export const WORLD = { half: 200, playMinX: -64, playMaxX: 62, playMinZ: -60, playMaxZ: 62.5 };

const fract = (v) => v - Math.floor(v);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function hash2(x, y) { return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453123); }
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), ux), lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux), uy);
}
export function fbm(x, y, oct = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s / n;
}
/** Tohumlu rastgele / seeded RNG: const r = makeRng(7); r() -> 0..1 */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- Yerleşim noktaları -------------------------------------------------
export const FIELD = { x0: -9, z0: 2, cols: 12, rows: 8, tile: 1.5 };        // x -9..9, z 2..14, 96 karo
export const HOUSE = { x: -16, z: -10, w: 8, d: 6.5, rotY: 0, door: { x: -16, z: -6.2 }, chimney: { x: -18.6, y: 7.2, z: -11.5 } };
export const BARN = { x: 24, z: -12, w: 9, d: 7, rotY: 0, door: { x: 24, z: -8 } };
export const GOAT_PEN = { minX: 14, maxX: 34, minZ: -8, maxZ: 8, gate: { x: 14, z: 0, along: 'z', w: 2 }, trough: { x: 17.5, z: -6.2 }, water: { x: 21, z: -6.4 } };
export const COOP = { x: -30, z: 2, w: 4, d: 3, rotY: 0, door: { x: -30, z: 3.8 } };
export const HEN_YARD = { minX: -36, maxX: -22, minZ: 0, maxZ: 13, gate: { x: -22, z: 7, along: 'z', w: 1.6 }, trough: { x: -26, z: 2.2 }, water: { x: -24.2, z: 2.4 } };
export const WELL = { x: -12.5, z: 0.4, r: 1.0 };
export const MARKET = { x: 1, z: -21, rotY: 0, w: 4, d: 2.4 };                // pazar tezgâhı, önü güneye bakar
export const COMPOST = { x: 11.5, z: -5.5, r: 1.1 };
export const WOODPILE = { x: -23, z: -9.5, w: 2.4, d: 1.2 };
export const CHOP_BLOCK = { x: -22.6, z: -6.8, r: 0.45 };
export const WHETSTONE = { x: -10.4, z: -7.2, r: 0.5 };                       // bileği taşı + alet askısı
export const CHEST = { x: -11.2, z: -9.6, r: 0.6 };                           // ambar sandığı
export const BENCH = { x: -19.6, z: -5.9 };                                   // ev önü sediri (dinlenme)
export const PIER = { x: -4, z0: 35, z1: 62, w: 2.6, y: 1.15 };               // tahta iskele, güneye uzanır
export const BOAT = { x: 9, z: 38.5, rotY: 0.5 };
export const LIGHTHOUSE = { x: -108, z: 22 };                                 // batıda kayalık adacıkta
export const ORCHARD = [                                                      // meyve ağacı yuvaları (sim: state.orchard[i])
  { x: 16, z: 13 }, { x: 22, z: 13 }, { x: 28, z: 13 }, { x: 16, z: 19 }, { x: 22, z: 19 }, { x: 28, z: 19 },
];
export const CHOP_TREES = [                                                   // kesilebilir ağaçlar (sim: state.woods[i])
  { x: -34, z: -28 }, { x: -27, z: -34 }, { x: -40, z: -36 }, { x: -20, z: -30 }, { x: -13, z: -38 }, { x: -31, z: -43 }, { x: -46, z: -26 },
  { x: 14, z: -32 }, { x: 21, z: -38 }, { x: 29, z: -31 }, { x: 36, z: -40 }, { x: 12, z: -44 }, { x: 43, z: -30 }, { x: 26, z: -47 },
];
export const PATHS = [                                                        // toprak patikalar (yarı genişlik ~1.1 m)
  [[2, -75], [1, -40], [1, -18.5], [-6, -12], [-14.5, -4.8], [-13.5, 5], [-11.5, 17], [-6, 28], [-4, 36]],
  [[-6, -12], [4, -5], [12.5, -1]],
  [[-14.5, -4.8], [-19, 2], [-21, 7]],
];
export const SPAWN = { x: -14.5, z: -4.2, rotY: 0 };

// ---- Kıyı ve yükseklik --------------------------------------------------
/** Karadaki işaretli uzaklık: + kara, 0 kıyı çizgisi, - deniz (yaklaşık metre). Deniz güneyde ve batıda. */
export function coastDist(x, z) {
  const zc = 42 + 5 * Math.sin(x * 0.035 + 0.4) + 2.2 * Math.sin(x * 0.093 + 1.3);
  const xc = -74 + 7 * Math.sin(z * 0.045) + 2.5 * Math.sin(z * 0.11 + 0.7);
  const s = zc - z, w = x - xc, k = 14;                                       // yumuşak min
  const h = clamp(0.5 + 0.5 * (w - s) / k, 0, 1);
  return lerp(w, s, h) - k * h * (1 - h);
}
const flatRects = [
  { minX: -40, maxX: 36, minZ: -18, maxZ: 17 },
];
export function heightAt(x, z) {
  const d = coastDist(x, z);
  let y;
  if (d < 0) y = -9 * (1 - Math.exp(d * 0.022)) - 0.35 * smoothstep(0, -6, d);
  else {
    y = 0.075 * Math.min(d, 14) + 1.35 * smoothstep(12, 24, d);
    y += (fbm(x * 0.05, z * 0.05, 3) - 0.5) * 0.7 * smoothstep(10, 26, d);
    const north = smoothstep(-22, -120, z), east = smoothstep(44, 130, x);
    const hills = Math.max(north, east);
    y += hills * (6 + 26 * fbm(x * 0.013 + 3.1, z * 0.013, 4)) * smoothstep(20, 70, d);
  }
  // kum kırışıkları için küçük oynama shader'da; burada düzlükler
  for (const r of flatRects) {
    const dx = Math.max(r.minX - x, 0, x - r.maxX), dz = Math.max(r.minZ - z, 0, z - r.maxZ);
    const k = 1 - smoothstep(0, 9, Math.hypot(dx, dz));
    if (k > 0) y = lerp(y, FARM_Y, k);
  }
  const isl = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);                 // fener adacığı
  if (isl < 26) y = Math.max(y, 5.2 * smoothstep(20, 6, isl) - 3.2 * smoothstep(12, 26, isl) + (fbm(x * 0.3, z * 0.3, 3) - 0.5) * 1.6 * smoothstep(26, 12, isl));
  return y;
}
export function normalAt(x, z, e = 0.4) {
  const hx = heightAt(x - e, z) - heightAt(x + e, z), hz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(hx, 2 * e, hz);
  return [hx / l, 2 * e / l, hz / l];
}
export const onPier = (x, z) => Math.abs(x - PIER.x) <= PIER.w / 2 && z >= PIER.z0 && z <= PIER.z1;
/** Oyuncunun basacağı yükseklik (iskele dahil). */
export const walkHeight = (x, z) => (onPier(x, z) ? Math.max(PIER.y, heightAt(x, z)) : heightAt(x, z));

// ---- Karolar ------------------------------------------------------------
export const TILE_COUNT = FIELD.cols * FIELD.rows;
export const tileCenter = (i) => ({ x: FIELD.x0 + (i % FIELD.cols + 0.5) * FIELD.tile, z: FIELD.z0 + (Math.floor(i / FIELD.cols) + 0.5) * FIELD.tile });
export function tileAt(x, z) {
  const c = Math.floor((x - FIELD.x0) / FIELD.tile), r = Math.floor((z - FIELD.z0) / FIELD.tile);
  return c < 0 || r < 0 || c >= FIELD.cols || r >= FIELD.rows ? -1 : r * FIELD.cols + c;
}

// ---- Maskeler -----------------------------------------------------------
function segDist(px, pz, a, b) {
  const vx = b[0] - a[0], vz = b[1] - a[1], t = clamp(((px - a[0]) * vx + (pz - a[1]) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t);
}
/** 0..1 patika maskesi (1 = patika ortası) */
export function pathMask(x, z) {
  let d = 99;
  for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segDist(x, z, p[i], p[i + 1]));
  d += (vnoise(x * 0.9, z * 0.9) - 0.5) * 0.7;
  return 1 - smoothstep(0.7, 1.5, d);
}
const inRect = (x, z, r, p = 0) => x > r.minX - p && x < r.maxX + p && z > r.minZ - p && z < r.maxZ + p;
const inBox = (x, z, b, p = 0) => Math.abs(x - b.x) < b.w / 2 + p && Math.abs(z - b.z) < b.d / 2 + p;
export const FIELD_RECT = { minX: FIELD.x0, maxX: FIELD.x0 + FIELD.cols * FIELD.tile, minZ: FIELD.z0, maxZ: FIELD.z0 + FIELD.rows * FIELD.tile };
/** Bitki örtüsü/kaya konabilir mi? (yapı, tarla, patika, küçük nesneler hariç). pens:true ise ağıl içi de hariç. */
export function isFree(x, z, pad = 0.3, { pens = false } = {}) {
  if (inRect(x, z, FIELD_RECT, pad + 0.2)) return false;
  for (const b of [HOUSE, BARN, COOP, MARKET, WOODPILE]) if (inBox(x, z, b, pad + 0.3)) return false;
  for (const c of [WELL, COMPOST, CHOP_BLOCK, WHETSTONE, CHEST]) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return false;
  if (pens && (inRect(x, z, GOAT_PEN, pad) || inRect(x, z, HEN_YARD, pad))) return false;
  if (Math.abs(x - PIER.x) < PIER.w / 2 + pad && z > PIER.z0 - 2) return false;
  if (Math.hypot(x - BOAT.x, z - BOAT.z) < 2.6 + pad) return false;
  return pathMask(x, z) < 0.35;
}

// ---- Çarpışma: {type:'box',x,z,hw,hd} | {type:'circle',x,z,r} -------------
export const COLLIDERS = (() => {
  const c = [], box = (b, p = 0) => c.push({ type: 'box', x: b.x, z: b.z, hw: b.w / 2 + p, hd: b.d / 2 + p });
  box(HOUSE); box(BARN); box(COOP); box(MARKET); box(WOODPILE);
  for (const o of [WELL, COMPOST, CHOP_BLOCK, WHETSTONE, CHEST]) c.push({ type: 'circle', x: o.x, z: o.z, r: o.r });
  c.push({ type: 'circle', x: BOAT.x, z: BOAT.z, r: 1.5 });
  const fence = (p) => {
    const T = 0.12, g = p.gate;
    const h = (x0, x1, z) => c.push({ type: 'box', x: (x0 + x1) / 2, z, hw: (x1 - x0) / 2, hd: T });
    const v = (z0, z1, x) => c.push({ type: 'box', x, z: (z0 + z1) / 2, hw: T, hd: (z1 - z0) / 2 });
    h(p.minX, p.maxX, p.minZ); h(p.minX, p.maxX, p.maxZ);
    for (const x of [p.minX, p.maxX]) {
      if (g.x === x) { v(p.minZ, g.z - g.w / 2, x); v(g.z + g.w / 2, p.maxZ, x); } else v(p.minZ, p.maxZ, x);
    }
  };
  fence(GOAT_PEN); fence(HEN_YARD);
  return c;
})();
