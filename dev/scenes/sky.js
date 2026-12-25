// Gökyüzü denemesi: ufuk/sis dikişi, saatler, hava halleri.
import * as THREE from 'three';
import { farmMaterial, part, merge, sway, PAL } from '../../src/shared/env.js';
import { heightAt } from '../../src/shared/layout.js';
import { createSky, sunTimes } from '../../src/assets/sky.js';

const base = { hour: 12, season: 1, seasonT: 0.3, cloud: 0.25, fog: 0, rain: 0, storm: 0, flash: 0, dry: 0 };
const st = { ...base };
const s = (name, cam, look, o, extra = {}) => ({ name, cam, look, time: 0.3, setup: () => { Object.assign(st, base, o); }, env: { uSnow: 0 }, ...extra });
const { rise } = sunTimes(0, 0.5), set1 = sunTimes(1, 0.3).set;

export const shots = [
  s('safak', [-6, 7, 34], [40, 12, 30], { hour: rise + 0.25, season: 0, seasonT: 0.5, cloud: 0.35 }),
  s('ogle', [4, 8, 30], [-22, 21, 90], { hour: 12.5, cloud: 0.38 }),
  s('gunbatimi', [-20, 6, 34], [-90, 16, 48], { hour: set1 - 0.3, cloud: 0.42 }),
  s('alaca', [-20, 6, 34], [-90, 20, 60], { hour: set1 + 0.25, cloud: 0.4 }),
  s('gece', [0, 7, 28], [4, 30, 80], { hour: 1.2, cloud: 0.18, seasonT: 0.72 }),
  s('samanyolu', [0, 7, 28], [-46, 40, 8], { hour: 2.5, cloud: 0.06, seasonT: 0.45 }, { fov: 62 }),
  s('kayan', [0, 7, 28], [62, 80, 45], { hour: 2.5, cloud: 0.06, seasonT: 0.45 }, { time: 6.6 }),   // tek başına çekilmeli: --only kayan
  s('gececiftlik', [6, 9, 30], [-8, 3, 2], { hour: 23.5, cloud: 0.3 }),
  s('aksamustu', [-26, 6, 22], [6, 4, -2], { hour: set1 - 0.75, cloud: 0.4 }),
  s('guzsabahi', [-20, 7, 24], [30, 7, 14], { hour: sunTimes(2, 0.5).rise + 0.6, fog: 0.12, season: 2, seasonT: 0.5, cloud: 0.2 }, { fov: 50 }),
  s('firtina', [0, 7, 28], [-40, 18, 80], { hour: 14, season: 2, seasonT: 0.8, cloud: 1, storm: 1, rain: 0.8, fog: 0.15 }),
  s('sis', [6, 6, 28], [-14, 6, -30], { hour: rise + 1, season: 0, seasonT: 0.5, cloud: 0.3, fog: 0.45 }),
  s('kis', [10, 9, 34], [-16, 12, -40], { hour: 11, season: 3, seasonT: 0.4, cloud: 0.8 }, { env: { uSnow: 0.9 } }),
  s('simsek', [0, 7, 28], [-40, 18, 80], { hour: 22, season: 2, seasonT: 0.8, cloud: 1, storm: 1, rain: 0.8, flash: 0.9 }),
];

export async function build(stage) {
  stage.key.visible = false; stage.hemi.visible = false; stage.key.castShadow = false;
  stage.ground('terrain');
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), farmMaterial({ color: 0x1d5f7f, roughness: 0.25 }, { snow: 0, wet: false })); stage.scene.add(sea);
  const g = merge([part(new THREE.CylinderGeometry(0.15, 0.2, 2, 8), PAL.bark, { p: [0, 1, 0] }), sway(part(new THREE.IcosahedronGeometry(1.2, 3), PAL.leaf, { p: [0, 2.8, 0] }), (x, y) => Math.max(0, (y - 1.6) / 2.4)), part(new THREE.BoxGeometry(2, 1.6, 2), PAL.whitewash, { p: [3, 0.8, 0] })]);
  const m = farmMaterial({ vertexColors: true }, { wind: 1 });
  for (const [x, z] of [[0, 14], [-8, 4], [10, 0], [-24, 30], [16, 30], [-16, -14]]) { const t = new THREE.Mesh(g, m); t.position.set(x, heightAt(x, z), z); t.castShadow = t.receiveShadow = true; stage.scene.add(t); }
  const sky = createSky({ THREE, env: stage.env, quality: stage.quality, scene: stage.scene, camera: stage.camera, renderer: stage.renderer }); stage.scene.add(sky.group);
  window.__sky = sky;
  return { update(dt) { stage.scene.background = null; st.focus = stage.focus; sky.update(dt, st); } };
}
