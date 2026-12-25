// Yapılar deneme sahnesi
import * as THREE from 'three';
import { env, farmMaterial } from '../../src/shared/env.js';
import { createBuildings } from '../../src/assets/buildings.js';

const st = { stove: false, marketOpen: true, hour: 11, compost: { raw: 14, ready: 8 }, pens: { goat: { feed: 14, water: 15, dirt: 0.5, cap: 20 }, chicken: { feed: 6, water: 8, dirt: 0.5, cap: 10, eggs: 5 } } };
const night = (on, extra = {}) => (stage, o) => { Object.assign(st, { hour: stage.nightHour ?? (on ? 21 : 11), stove: on, marketOpen: true }, extra); o.lights.forEach((l) => (l.intensity = on ? 9 : 0)); };
const D = night(false), N = night(true);
export const shots = [
  { name: 'ev', cam: [-11.0, 4.7, -0.9], look: [-16.0, 4.1, -8], hour: 10, setup: D },
  { name: 'ev-gece', cam: [-13.2, 4.3, 0.8], look: [-16.6, 3.9, -8], hour: 21, setup: N },
  { name: 'ahir', cam: [16.5, 5.6, 5.2], look: [23, 4.0, -9], hour: 10, setup: D },
  { name: 'kumes', cam: [-24.6, 4.6, 8.2], look: [-29.6, 3.2, 1.4], hour: 10, setup: D },
  { name: 'folluk', cam: [-28.0, 3.9, 5.0], look: [-29.0, 3.1, 2.6], hour: 10, setup: D },
  { name: 'kapi', cam: [10.5, 4.6, 3.4], look: [16, 3.0, -2.5], hour: 10, setup: D },
  { name: 'pazar', cam: [4.2, 4.7, -14.6], look: [0.9, 3.6, -21], hour: 10, setup: D },
  { name: 'kuyu', cam: [-9.0, 4.3, 4.2], look: [-11.8, 3.2, -3.2], hour: 10, setup: D },
  { name: 'kuyu-ici', cam: [-11.3, 4.6, 2.0], look: [-12.5, 2.9, 0.3], hour: 12, setup: D },
  { name: 'iskele', cam: [-9.5, 4.2, 49.5], look: [-3.6, 1.0, 57], hour: 16, setup: D },
  { name: 'kayik', cam: [6.2, 2.7, 43.0], look: [9, 0.9, 38.4], hour: 16, setup: D },
  { name: 'fener-gece', cam: [-72, 5, 38], look: [-106, 13, 22], hour: 20.5, setup: N, time: 2.2 },
  { name: 'fener', cam: [-90, 9, 31], look: [-108, 11.5, 21], hour: 10, setup: D },
  { name: 'gubre', cam: [8.6, 4.6, -1.4], look: [11.2, 3.0, -4.4], hour: 10, setup: D },
  { name: 'odun', cam: [-21.6, 4.3, -3.4], look: [-22.9, 3.0, -9], hour: 10, setup: D },
  { name: 'pazar-kapali', cam: [4.2, 4.7, -14.6], look: [0.9, 3.6, -21], hour: 19, setup: night(true, { marketOpen: false }) },
  { name: 'ahir-yakin', cam: [18.0, 4.5, -2.4], look: [20.6, 3.2, -9], hour: 11, setup: D },
  { name: 'korkuluk', cam: [8.6, 3.9, 3.4], look: [10.1, 3.6, 1.0], hour: 10, setup: D },
  { name: 'bilegi', cam: [-8.4, 4.2, -6.6], look: [-11.0, 3.0, -8.9], hour: 10, setup: D },
  { name: 'iskele-gece', cam: [-7.6, 3.6, 53.5], look: [-3.4, 2.0, 60], hour: 20.5, setup: N },
  { name: 'pazar-yakin', cam: [2.2, 4.3, -17.2], look: [1.2, 3.35, -20.6], hour: 11, setup: D },
  { name: 'kar', cam: [-7.5, 5.4, 0.4], look: [-15.2, 3.8, -9], hour: 15, env: { uSnow: 0.9, uSeason: 3.4 }, setup: D },
  { name: 'arka', cam: [-5.5, 5.4, -18.5], look: [-14, 3.6, -11], hour: 10, setup: D },
];
export async function build(stage) {
  stage.ground('terrain');
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), farmMaterial({ color: 0x2b6f8f, roughness: 0.2 }, { snow: 0 })); stage.scene.add(sea);
  const t0 = performance.now(), b = createBuildings({ THREE, env, quality: stage.quality, scene: stage.scene, camera: stage.camera, renderer: stage.renderer }); stage.scene.add(b.group);
  b.update(0, { pens: { goat: { feed: 20, water: 20, dirt: 1, cap: 20 }, chicken: { feed: 10, water: 10, dirt: 1, cap: 10, eggs: 6 } }, compost: { raw: 40, ready: 40 } });   // en dolu durumda say
  let tri = 0, n = 0; b.group.traverse((m) => { if (!m.isMesh || !m.visible) return; const g = m.geometry, c = (g.index ? g.index.count : g.attributes.position.count) / 3; tri += c * (m.isInstancedMesh ? m.count : 1); n++; console.log(' ', m.name || m.type, c); });
  console.log(`kurulum ${Math.round(performance.now() - t0)}ms, parça ${n}, üçgen ${tri}, fener ${b.lanterns.length}`);
  const lights = b.lanterns.map((p) => { const l = new THREE.PointLight(0xffa04a, 0, 11, 1.8); l.position.copy(p); stage.scene.add(l); return l; });
  return { lights, update(dt) { b.update(dt, st); } };
}
