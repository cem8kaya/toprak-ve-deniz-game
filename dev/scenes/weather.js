// Hava + parçacık + son-işlem deneme sahnesi.
import * as THREE from 'three';
import { env, farmMaterial, part, merge, PAL, pickEnv, FOG_PARS, FOG_UNIFORMS } from '../../src/shared/env.js';
import { heightAt, HOUSE, BARN, FARM_Y, CHOP_TREES } from '../../src/shared/layout.js';
import { createWeather } from '../../src/assets/weather.js';
import { createPost } from '../../src/assets/post.js';

const G = (x, z) => heightAt(x, z);
const S = { w: {}, bursts: null, at: -1, post: 'medium', set: {} };
const st = (w, o = {}) => () => { Object.assign(S, { w, bursts: null, at: -1, strike: null, post: 'medium', set: {}, chimney: false }, o); };
const kinds = ['soil', 'splash', 'woodchip', 'feather', 'mud', 'leaf', 'straw', 'snow', 'dust', 'spark', 'water', 'smoke'];
const row = (list, z, dx = 1.05) => (w) => list.forEach((k, i) => w.burst(k, (i - (list.length - 1) / 2) * dx, FARM_Y + (k === 'feather' || k === 'leaf' || k === 'water' ? 0.7 : 0.08), z, {}));
export const shots = [
  { name: 'rain', cam: [-6, 5.2, 4], look: [-15, 3.4, -8], hour: 14, time: 3, env: { uWet: 0.9, uRain: 0.8, uCloud: 0.9, uWind: [0.9, 0.3], uKeyColor: [0.5, 0.5, 0.5], uFogDensity: 0.007, uHorizon: [0.42, 0.48, 0.54], uFogColor: [0.42, 0.48, 0.54], uZenith: [0.25, 0.3, 0.36] }, setup: st({ rain: 0.8, wind: 0.95, season: 0, hour: 14, temp: 12, cloud: 0.9 }, { chimney: true }) },
  { name: 'storm', cam: [6, 6, 10], look: [-4, 9, 60], hour: 20.5, time: 3, env: { uWet: 1, uRain: 1, uCloud: 1, uWind: [2, 0.8], uFogDensity: 0.004, uHorizon: [0.12, 0.15, 0.2], uFogColor: [0.12, 0.15, 0.2], uZenith: [0.04, 0.05, 0.08] }, setup: st({ rain: 1, storm: 1, wind: 2.1, season: 2, hour: 20.5, temp: 12, cloud: 1 }, { strike: { x: -30, z: 260 }, at: 3 - 0.05 }) },
  { name: 'snow', cam: [-8, 5, 3], look: [-16, 3.6, -9], hour: 10, time: 4, env: { uSnow: 0.95, uCloud: 0.7, uWind: [0.5, 0.2], uFogDensity: 0.009, uKeyColor: [1, 1, 1.05] }, setup: st({ snowfall: 0.8, wind: 0.5, season: 3, hour: 10, temp: -3, cloud: 0.7 }, { chimney: true }) },
  { name: 'fog', cam: [-2, 6.2, 14], look: [-22, 2.6, -8], hour: 7.4, time: 6, env: { uFogDensity: 0.006, uFogGround: 0.03, uWind: [0.2, 0.05] }, setup: st({ fog: 0.65, wind: 0.2, season: 0, hour: 7.2, temp: 7 }, { post: 'high' }) },
  { name: 'steam', cam: [2, 5.0, 24], look: [-10, 2, 60], hour: 7, time: 6, env: { uFogDensity: 0.0032, uFogGround: 0.012, uWind: [0.2, 0.05] }, setup: st({ fog: 0.12, wind: 0.2, season: 2, hour: 7, temp: 6 }, { post: 'high' }) },
  { name: 'autumn', cam: [-4, 4.6, 4], look: [-16, 3.8, -9], hour: 16.5, time: 5, env: { uWind: [1.1, 0.4] }, setup: st({ wind: 1.2, season: 2, hour: 16.5, temp: 14 }, { chimney: true }) },
  { name: 'fireflies', cam: [-6, 4.4, 6], look: [-15, 3.2, -8], hour: 22.5, time: 4, env: { uWind: [0.15, 0.05] }, setup: st({ wind: 0.15, season: 1, hour: 22.5, temp: 22 }) },
  { name: 'burstA', cam: [0, 4.6, 4.8], look: [0, 2.6, 1.3], hour: 15, time: 1, env: { uWind: [0.2, 0] }, setup: st({ wind: 0.2, season: 0, hour: 15, temp: 14 }, { bursts: row(kinds.slice(0, 6), 1.6, 0.75), at: 1 - 0.27 }) },
  { name: 'burstB', cam: [0, 4.6, 4.8], look: [0, 2.6, 1.3], hour: 15, time: 1, env: { uWind: [0.2, 0] }, setup: st({ wind: 0.2, season: 0, hour: 15, temp: 14 }, { bursts: row(kinds.slice(6), 1.6, 0.75), at: 1 - 0.3 }) },
  { name: 'blizzard', cam: [-8, 5, 3], look: [-16, 3.6, -9], hour: 13, time: 4, env: { uSnow: 1, uCloud: 1, uWind: [1.9, 0.7], uFogDensity: 0.022, uKeyColor: [0.6, 0.62, 0.68] }, setup: st({ snowfall: 1, wind: 2, season: 3, hour: 13, temp: -6, cloud: 1 }) },
  { name: 'breath', cam: [-8.9, 4.3, 0.2], look: [-10, 4.0, -1.5], hour: 9, time: 1.5, env: { uSnow: 0.9, uWind: [0.1, 0] }, setup: st({ wind: 0.1, season: 3, hour: 9, temp: -4 }, { bursts: (w) => { w.breath(-10.25, FARM_Y + 1.62, -1.45, 1, 0.1); w.burst('straw', -9.6, FARM_Y + 0.3, -1.6, {}); }, at: 1.0 }) },
  { name: 'low', cam: [-4.2, 3.9, 14.7], look: [-17, 5.4, 22.5], hour: 17.3, time: 1, setup: st({ wind: 0.6, season: 1, hour: 17.3, temp: 24 }, { post: 'low' }) },
  { name: 'medium', cam: [-4.2, 3.9, 14.7], look: [-17, 5.4, 22.5], hour: 17.3, time: 1, setup: st({ wind: 0.6, season: 1, hour: 17.3, temp: 24 }, { post: 'medium' }) },
  { name: 'high', cam: [-4.2, 3.9, 14.7], look: [-17, 5.4, 22.5], hour: 17.3, time: 1, setup: st({ wind: 0.6, season: 1, hour: 17.3, temp: 24 }, { post: 'high' }) },
  { name: 'tired', cam: [-2, 4.6, 8], look: [-15, 3.4, -9], hour: 11, time: 0.4, setup: st({ wind: 0.6, season: 0, hour: 11, temp: 18 }, { set: { tired: 1 } }) },
  { name: 'cold', cam: [-2, 4.6, 8], look: [-15, 3.4, -9], hour: 11, time: 0.4, env: { uSnow: 0.9 }, setup: st({ wind: 0.6, season: 3, hour: 11, temp: -5, snowfall: 0.2 }, { set: { cold: 1 } }) },
  { name: 'hurt', cam: [-2, 4.6, 8], look: [-15, 3.4, -9], hour: 11, time: 0.4, setup: st({ wind: 0.6, season: 0, hour: 11, temp: 18 }, { set: { hurt: 1 } }) },
];

export async function build(stage) {
  const { scene, camera } = stage;
  stage.ground('terrain', 0x86a052);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(18, 12).rotateX(-Math.PI / 2), farmMaterial({ color: PAL.soilDry })); field.position.set(0, FARM_Y + 0.02, 8); field.receiveShadow = true; scene.add(field);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), farmMaterial({ color: 0x1f6a86, roughness: 0.18 }, { snow: 0, wet: false })));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: pickEnv('uZenith', 'uHorizon', 'uKeyColor', 'uNight', 'uCloud', ...FOG_UNIFORMS),
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uKeyColor; uniform float uNight; uniform float uCloud; ${FOG_PARS}
void main(){ vec3 d = normalize(vD); vec3 c = mix(uHorizon, uZenith, pow(max(d.y, 0.0), 0.55)); float s = max(dot(d, uSunDir), 0.0), k = (1.0 - uNight) * (1.0 - uCloud); c += uFogSun * (pow(s, 24.0) * 0.5 + smoothstep(0.9994, 0.9997, s) * 14.0) * k; gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); dome.renderOrder = -10; scene.add(dome);
  const gable = (b, wall, ridge, slope) => { const parts = [part(new THREE.BoxGeometry(b.w, wall, b.d), PAL.whitewash, { p: [0, wall / 2, 0] })], hd = b.d / 2 + 0.4, a = Math.atan(slope), L = hd / Math.cos(a);
    for (const s of [-1, 1]) parts.push(part(new THREE.BoxGeometry(b.w + 0.8, 0.16, L), PAL.roof, { p: [0, ridge - hd * slope / 2, s * hd / 2], r: [s * a, 0, 0] }));
    const t = new THREE.Shape([new THREE.Vector2(-b.d / 2, 0), new THREE.Vector2(b.d / 2, 0), new THREE.Vector2(0, ridge - wall)]); for (const s of [-1, 1]) parts.push(part(new THREE.ExtrudeGeometry(t, { depth: 0.1, bevelEnabled: false }), PAL.whitewash, { p: [s * (b.w / 2 - 0.05), wall, 0], r: [0, Math.PI / 2, 0] }));
    parts.push(part(new THREE.BoxGeometry(1.1, 2, 0.1), PAL.door, { p: [0, 1, b.d / 2 + 0.03] })); return parts; };
  const add = (parts, x, z) => { const m = new THREE.Mesh(merge(parts), farmMaterial({ vertexColors: true })); m.position.set(x, G(x, z), z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const hp = gable(HOUSE, 2.8, 4.5, 0.5); hp.push(part(new THREE.BoxGeometry(0.7, 2.4, 0.7), PAL.stone, { p: [HOUSE.chimney.x - HOUSE.x, HOUSE.chimney.y - FARM_Y - 1.2, HOUSE.chimney.z - HOUSE.z] }));
  add(hp, HOUSE.x, HOUSE.z); add(gable(BARN, 3, 5.2, 0.55), BARN.x, BARN.z);
  const tree = () => [part(new THREE.CylinderGeometry(0.14, 0.22, 2.4, 7), PAL.bark, { p: [0, 1.2, 0] }), ...[[0, 3, 0, 1.3], [0.8, 2.6, 0.3, 0.9], [-0.7, 2.7, -0.4, 1]].map(([x, y, z, s]) => part(new THREE.IcosahedronGeometry(s, 2), PAL.leafOlive, { p: [x, y, z] }))];
  for (const t of [{ x: -21, z: -2 }, { x: -9, z: 19 }, { x: -17, z: 22 }, { x: 10, z: 22 }, ...CHOP_TREES.slice(0, 6)]) add(tree(), t.x, t.z);
  add([part(new THREE.CapsuleGeometry(0.28, 1.0, 6, 12), PAL.linen, { p: [0, 0.8, 0] }), part(new THREE.SphereGeometry(0.2, 16, 12), PAL.skin, { p: [0, 1.65, 0] })], -10.5, -1.5);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, 0.9) })); lamp.position.set(-14.6, 4.6, -6.5); scene.add(lamp);
  const post0 = [part(new THREE.CylinderGeometry(0.06, 0.07, 1.2, 6), PAL.woodGrey, { p: [0, 0.6, 0] })]; for (let i = 0; i < 6; i++) add(post0.map((g) => g.clone()), -9.5 - i * 1.6, 15);

  const ctx = { THREE, env, quality: stage.quality, scene, camera, renderer: stage.renderer };
  const w = createWeather(ctx); scene.add(w.group); w.onThunder = (d) => console.log('gök gürültüsü', Math.round(d) + ' m');
  const post = createPost({ ...ctx, quality: 'medium' });
  const pl = new THREE.Vector3(-10, FARM_Y, -1); let el = 0, last = null;
  window.__w = w;
  return {
    update(dt) {
      if (last !== S.w) { last = S.w; el = 0; if (S.w.season === undefined) S.w.season = 0; post.setQuality(S.post); post.set({ tired: 0, cold: 0, hurt: 0, underRoof: 0, ...S.set }); post.snap(); w.setChimney(S.chimney); }
      el += dt; env.uPlayer.value.copy(pl); lamp.visible = env.uNight.value > 0.4;
      const f = shots.find((s) => s.name === cur); if (f) { camera.position.set(...f.cam); camera.lookAt(...f.look); camera.updateMatrixWorld(); }
      if (S.at > 0 && el >= S.at) { S.at = -1; if (S.strike) w.strike(S.strike); if (S.bursts) S.bursts(w); }
      w.update(dt, S.w, pl);
    },
    render() { const t = performance.now(); post.render(1 / 30); console.log(`   sahne çizimi ${post.info.calls} (hava ${w.group.children.filter((m) => m.visible).map((m) => m.name).join(' ')}) flaş ${w.flash.toFixed(2)}`); },
  };
}
let cur = null; for (const s of shots) { s.env = { uSnow: 0, uWet: 0, uRain: 0, uCloud: 0.25, uWind: [0.5, 0.15], uFogDensity: 0.0032, uFogGround: 0, uDry: 0, ...s.env }; const f = s.setup; s.setup = () => { cur = s.name; f(); }; }
