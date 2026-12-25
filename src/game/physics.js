// Oyuncu hareketi ve çarpışma (saf). Daire (r) – kutu/daire; su derinliği ve iskele kenarı sınırları.
import { COLLIDERS, CHOP_TREES, WORLD, walkHeight, heightAt, onPier, clamp } from '../shared/layout.js';

export const RADIUS = 0.36;
const WADE_MIN = -0.62;                 // bundan derine girilmez

export function pushOut(p, list, r = RADIUS) {
  for (const c of list) {
    if (c.type === 'circle') {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), R = c.r + r;
      if (d < R) { if (d < 1e-5) { p.x += R; continue; } p.x = c.x + (dx / d) * R; p.z = c.z + (dz / d) * R; }
    } else {
      const nx = clamp(p.x, c.x - c.hw, c.x + c.hw), nz = clamp(p.z, c.z - c.hd, c.z + c.hd);
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-5) { p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; }
      else {                            // merkez kutunun içinde: en yakın kenardan çık
        const l = p.x - (c.x - c.hw), q = c.x + c.hw - p.x, t = p.z - (c.z - c.hd), b = c.z + c.hd - p.z, m = Math.min(l, q, t, b);
        if (m === l) p.x = c.x - c.hw - r; else if (m === q) p.x = c.x + c.hw + r; else if (m === t) p.z = c.z - c.hd - r; else p.z = c.z + c.hd + r;
      }
    }
  }
}

/** p konumunu (dx,dz) kadar yürütür; engellerde kayar. woods: sim.state.woods; extra: ek çarpışma listesi */
export function moveBody(p, dx, dz, woods, extra) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
  for (let i = 0; i < steps; i++) {
    tryAxis(p, dx / steps, 0); tryAxis(p, 0, dz / steps);
    pushOut(p, COLLIDERS); if (extra) pushOut(p, extra);
    if (woods) for (let k = 0; k < CHOP_TREES.length; k++) {
      const t = CHOP_TREES[k], R = (woods[k].regrow > 0 ? 0.28 : 0.42) + RADIUS, ddx = p.x - t.x, ddz = p.z - t.z, d = Math.hypot(ddx, ddz);
      if (d < R && d > 1e-5) { p.x = t.x + (ddx / d) * R; p.z = t.z + (ddz / d) * R; }
    }
  }
  p.x = clamp(p.x, WORLD.playMinX, WORLD.playMaxX); p.z = clamp(p.z, WORLD.playMinZ, WORLD.playMaxZ);
  return p;
}
function tryAxis(p, dx, dz) {
  const x = p.x + dx, z = p.z + dz, h0 = walkHeight(p.x, p.z), h1 = walkHeight(x, z);
  if (onPier(p.x, p.z) && !onPier(x, z) && h0 - h1 > 0.55) return;       // iskeleden düşme
  if (!onPier(p.x, p.z) && onPier(x, z) && h1 - h0 > 0.6) return;        // yandan iskeleye tırmanma
  if (h1 < WADE_MIN && h1 < h0) return;                                  // derin su
  p.x = x; p.z = z;
}
export const wading = (x, z) => !onPier(x, z) && heightAt(x, z) < -0.04;

/** Kamera için: a->b doğru parçasının bina kutularına girdiği t (1 = engel yok) */
export function rayBoxes(a, b, boxes) {
  let best = 1;
  for (const k of boxes) {
    let t0 = 0, t1 = 1, ok = true;
    for (const [o, d, lo, hi] of [[a.x, b.x - a.x, k.minX, k.maxX], [a.y, b.y - a.y, k.minY, k.maxY], [a.z, b.z - a.z, k.minZ, k.maxZ]]) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { ok = false; break; } continue; }
      let u = (lo - o) / d, v = (hi - o) / d; if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 < best && t0 > 0) best = t0;
  }
  return best;
}
