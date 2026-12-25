// Bitki örtüsü ve kaya denemesi. Işık/gök/su geçici; yalnız flora modülü sınanır.
import * as THREE from 'three';
import { farmMaterial, env } from '../../src/shared/env.js';
import { heightAt, CHOP_TREES } from '../../src/shared/layout.js';
import { createFlora } from '../../src/assets/flora.js';

const eye = (x, z, h = 1.7) => [x, heightAt(x, z) + h, z];
const at = (x, z, h = 1) => [x, heightAt(x, z) + h, z];
const stand = () => CHOP_TREES.map((_, i) => ({ hp: 1, regrow: 0, size: 0.85 + (i % 5) * 0.09 }));
const sea = { uFogDensity: 0.0028, uSnow: 0, uDry: 0, uPlayer: [0, -9, 0] };

export const shots = [
  { name: 'cim_ilkbahar', cam: eye(-3, 24.5, 1.65), look: at(-24, 6, 0.6), hour: 9.5, env: { ...sea, uSeason: 0.4, uWind: [0.9, 0.3], uPlayer: [-6.5, 2.4, 21.5] } },
  { name: 'cim_yaz', cam: eye(3, -9, 1.8), look: at(24, -24, 1.4), hour: 17.2, env: { ...sea, uSeason: 1.4, uDry: 0.3, uWind: [1.2, 0.4] } },
  { name: 'orman', cam: eye(-16, -21, 1.9), look: at(-31, -36, 3.2), hour: 10.5, env: { ...sea, uSeason: 0.6, uWind: [0.6, 0.2] } },
  { name: 'tepeler', cam: [4, 9, 20], look: [-4, 7, -40], hour: 10, env: { ...sea, uSeason: 1.1, uWind: [0.6, 0.2] } },
  { name: 'sonbahar', cam: eye(8, -25, 1.9), look: at(24, -32, 2.6), hour: 15.5, env: { ...sea, uSeason: 2.4, uWind: [1, 0.3] } },
  { name: 'kis', cam: eye(-8, -24, 2), look: at(-24, -36, 3.2), hour: 12, env: { ...sea, uSeason: 3.4, uSnow: 0.8, uWind: [0.7, 0.2], uKeyColor: [2.0, 2.0, 2.0] } },
  { name: 'kiyi', cam: [-41, 3.2, 41], look: [-60, 0.2, 31], hour: 16, env: { ...sea, uSeason: 1.2, uWind: [0.8, 0.3] } },
  { name: 'agil', cam: [10, 6.5, 12], look: [23, 2, -2], hour: 9, env: { ...sea, uSeason: 0.7, uWind: [1.6, 0.5] } },
  { name: 'kumul', cam: eye(21, 33, 1.4), look: at(40, 22, 1), hour: 17, env: { ...sea, uSeason: 1.3, uWind: [1.0, 0.3] } },
  { name: 'gece', cam: eye(-26, -9, 2), look: at(-20, -30, 3), hour: 23, env: { ...sea, uSeason: 1.2 } },
  { name: 'devrilme', cam: eye(-21.5, -19.5, 2.0), look: at(-22.6, -30, 1.7), hour: 11, time: 0.4, env: { ...sea, uSeason: 0.5 },
    setup(stage, o) { const w = stand(); w[1].regrow = 6; w[3].hp = 0; o.flora.syncWoods(w); w[3].regrow = 8; o.flora.syncWoods(w); const T = o.flora.fellTree(3, -1, 0.15); console.log('çarpma süresi', T.toFixed(2)); for (let i = 0; i < Math.round((T - 0.75) * 30); i++) o.flora.update(1 / 30); } },
  { name: 'kutuk', cam: eye(-18.2, -26.6, 1.8), look: at(-20.2, -30.4, 0.6), hour: 11, time: 0.3, env: { ...sea, uSeason: 0.5 },
    setup(stage, o) { for (let i = 0; i < 120; i++) o.flora.update(1 / 30); const w = stand(); w[3].regrow = 4; o.flora.syncWoods(w); o.flora.setQuality('low'); o.flora.update(1 / 30); o.flora.setQuality('high');
      const m = o.flora.group.children.filter((c) => c.name === 'stone')[0].instanceMatrix.array, a = m.slice(0, 16); o.flora.shakeTree(0); let mx = 0, end = 0; for (let i = 0; i < 14; i++) { o.flora.update(1 / 30); end = 0; for (let k = 0; k < 16; k++) end = Math.max(end, Math.abs(m[k] - a[k])); mx = Math.max(mx, end); } console.log('titreme en çok', mx.toFixed(3), 'sonra', end.toFixed(4)); } },
];
export async function build(stage) {
  stage.ground('terrain');
  const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), farmMaterial({ color: 0x2b7f95, roughness: 0.18 }, { snow: 0 })); stage.scene.add(water);
  const t0 = performance.now(), flora = createFlora({ ...stage }); stage.scene.add(flora.group); console.log('kurulum ms', Math.round(performance.now() - t0));
  flora.syncWoods(stand());
  const cols = { 0: 0x86a552, 1: 0xb5a25a, 2: 0x9a8248, 3: 0x857f58 }, g = stage.scene.children.find((c) => c.isMesh && c.geometry.type === 'PlaneGeometry');
  return { flora, update(dt) { g.material.color.set(cols[Math.floor(env.uSeason.value)]); flora.update(dt); } };
}
