// Arazi + tarla denemesi
import * as THREE from 'three';
import { farmMaterial, env } from '../../src/shared/env.js';
import { heightAt } from '../../src/shared/layout.js';
import { createTerrain } from '../../src/assets/terrain.js';

const tile = (o = {}) => ({ s: 'wild', m: 0.25, n: 0.25, h: 0.7, w: 0.1, cover: false, crop: null, ...o });
/** Karışık karo durumları: satır/sütun bloklarına göre. */
function mixed() {
  return Array.from({ length: 96 }, (_, i) => {
    const c = i % 12, r = Math.floor(i / 12);
    if (r < 2) return tile({ w: c < 6 ? 0.15 + c * 0.17 : 0.1, h: c < 6 ? 0.6 : 1 - (c - 6) * 0.16 });
    if (c < 3) return tile({ s: 'tilled', h: r > 5 ? 0.9 : 0.15, m: 0.1 });
    if (c < 6) return tile({ s: 'tilled', h: 0.1, m: 0.35 + 0.13 * (r - 2) });
    if (c < 8) return tile({ s: 'tilled', h: 0.1, m: 0.3, n: 0.95 });
    if (c < 10) return tile({ s: 'tilled', h: 0.1, m: 0.4, cover: r > 3 });
    return tile({ s: 'tilled', h: 0.2, w: r < 5 ? 0.9 : 0 });
  });
}
let terrain, sea;
const hi = (i, s) => () => { terrain.syncTiles(mixed()); terrain.highlight(i, s); };
const y = (x, z, h) => [x, heightAt(x, z) + h, z];
const BASE = { uSeason: 0.4, uDry: 0, uSnow: 0, uWet: 0, uRain: 0, uCloud: 0.25 };
export const shots = [
  { name: 'genel', cam: [46, 30, -34], look: [-4, 0, 10], hour: 10, env: { uSeason: 0.4 }, setup: hi(null, null) },
  { name: 'plaj', cam: y(4, 37, 1.75), look: [-3, -0.4, 44], hour: 9.5, env: { uSeason: 0.4 }, setup: hi(null, null) },
  { name: 'tarla', cam: [3, 7.6, 18.5], look: [0, 2.2, 8.2], hour: 9.5, env: { uSeason: 0.4 }, setup: hi(63, 'ok') },
  { name: 'yakin', cam: [-1.6, 4.4, 11.6], look: [-0.4, 2.3, 7.4], hour: 9, env: { uSeason: 0.4 }, setup: hi(53, 'no') },
  { name: 'golcuk', cam: y(-14.5, 10, 2.2), look: [-13.4, 2.2, 2], hour: 12, env: { uSeason: 0.4, uWet: 1, uRain: 0.8, uKeyColor: [0.9, 0.95, 1], uCloud: 1 }, setup: hi(null, null) },
  { name: 'kurak', cam: [26, 9, 21], look: [6, 2, 4], hour: 14, env: { uSeason: 1.5, uDry: 1, uWet: 0 }, setup: hi(null, null) },
  { name: 'kis', cam: [16, 7, 20], look: [2, 2.2, 6], hour: 15.8, env: { uSeason: 3.5, uDry: 0, uSnow: 0.95 }, setup: hi(40, 'ok') },
  { name: 'guz', cam: [-22, 6, 24], look: [0, 6, -40], hour: 15, env: { uSeason: 2.5, uSnow: 0 }, setup: hi(null, null) },
  { name: 'kaya', cam: y(-6, -88, 3), look: [6, 14, -112], hour: 10, env: { uSeason: 0.4 }, setup: hi(null, null) },
  { name: 'cim', cam: y(-12, 19, 1.7), look: [-8, 2, 26], hour: 9.5, env: { uSeason: 0.4 }, setup: hi(null, null) },
  { name: 'patika', cam: y(-13, 12, 2), look: [-13.4, 1.8, 2], hour: 9.5, env: { uSeason: 1.3 }, setup: hi(null, null) },
  { name: 'ortu', cam: [3.2, 4.1, 14.6], look: [5, 2.5, 11.2], hour: 16, env: { uSeason: 3.2 }, setup: hi(80, 'ok') },
  { name: 'kiyi', cam: y(-9, 42.2, 1.6), look: [-3, 0, 45.6], hour: 17, env: { uSeason: 1 }, setup: hi(null, null) },
  { name: 'catlak', cam: [-9.8, 4.3, 14.8], look: [-7.6, 2.3, 10.6], hour: 10, env: { uSeason: 1.5, uDry: 1 }, setup: hi(null, null) },
  { name: 'yagmurtarla', cam: [-7, 4.6, 13.6], look: [-5, 2.3, 8], hour: 13, env: { uWet: 1, uRain: 1, uKeyColor: [0.9, 0.95, 1], uCloud: 1 }, setup: () => { terrain.setQuality('medium'); hi(null, null)(); } },
  { name: 'gece', cam: [3, 6.2, 17], look: [0, 2.2, 9], hour: 23, env: { uSeason: 0.4 }, setup: hi(63, 'ok') },
].map((s) => ({ ...s, env: { ...BASE, ...s.env } }));
export async function build(stage) {
  const t0 = performance.now();
  terrain = createTerrain(stage); stage.scene.add(terrain.group); terrain.syncTiles(mixed());
  console.log('kurulum ms', Math.round(performance.now() - t0), stage.quality);
  sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), farmMaterial({ color: 0x1f7f92, roughness: 0.12, transparent: true, opacity: 0.62 }, { snow: 0, wet: false })); stage.scene.add(sea);
  return { update(dt) { terrain.update(dt); } };
}
