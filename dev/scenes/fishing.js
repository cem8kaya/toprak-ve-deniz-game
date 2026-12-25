// Balıkçılık denemesi: yedi tür yan yana, iskeleden atış, savaş anı, yakalanan balık, sığda sürü.
import * as THREE from 'three';
import { env, farmMaterial, pickEnv, FOG_PARS, FOG_UNIFORMS, part, merge, PAL } from '../../src/shared/env.js';
import { PIER, heightAt, coastDist } from '../../src/shared/layout.js';
import { FISH_IDS, FISH } from '../../src/shared/data.js';
import { createFishing, fishMesh, fishLength } from '../../src/assets/fishing.js';

const E = [PIER.x, PIER.y, 60.5], TIP = new THREE.Vector3(PIER.x + 0.3, PIER.y + 2.3, 63.2);
const only = (o, a) => { for (const k of ['line', 'sheet', 'world']) o[k].visible = k === a || (a === 'world' && k === 'line'); };
/** Atış yapar, ısırınca çeker, akıllı oyuncu gibi sarar; until(hud, t) doğru olunca durur ve sahneyi dondurur */
function drive(o, args, until, max = 90) {
  only(o, 'world'); o.fx.cancel(); o.log.length = 0; o.fx.cast({ from: TIP, dirX: 0.25, dirZ: 1, power: 0.45, spot: 'pier', season: 3, hour: 18, weather: 'clear', rough: 0.2, bait: true, ...args });
  let t = 0, hold = false, h = null; const dt = 1 / 30;
  while (t < max) { t += dt; env.uTime.value += dt; if (h) { if (h.tension > 0.7) hold = false; else if (h.tension < 0.45) hold = true; } o.sea.tick(dt); h = o.fx.update(dt, { tip: TIP, hold: h && h.phase === 'fight' && hold, tap: h && h.phase === 'bite' }); if (until(h, t, o)) break; if (!h && t > 1) break; }
  o.frozen = true; console.log('durum', JSON.stringify(h), o.log.slice(-6).map((e) => e[0] + ':' + (e[1].fish || '')).join(' '), 't', t.toFixed(1)); return t;
}
export const shots = [
  { name: 'species', cam: [-0.12, 101.1, 2.75], look: [-0.14, 101.03, 0], fov: 41, hour: 10, time: 0.03, setup: (s, o) => { only(o, 'sheet'); } },
  { name: 'closeA', cam: [-0.75, 101.5, 1.25], look: [-0.7, 101.42, 0], fov: 42, hour: 17, time: 0.03, setup: (s, o) => { only(o, 'sheet'); } },
  { name: 'closeB', cam: [0.95, 101.3, 1.7], look: [0.75, 101.02, 0], fov: 44, hour: 8, time: 0.03, setup: (s, o) => { only(o, 'sheet'); } },
  { name: 'tail', cam: [0.12, 101.05, 0.85], look: [0.08, 100.98, 0], fov: 36, hour: 8, time: 0.03, setup: (s, o) => { only(o, 'sheet'); } },
  { name: 'cast', cam: [-6.6, 3.6, 58.6], look: [-2.5, 0.7, 67], fov: 52, hour: 17, time: 0.03, setup: (s, o) => drive(o, {}, (h, t) => t > 3.4) },
  { name: 'fight', cam: [-4.9, 2.2, 63], look: [-2.2, 0.5, 68.4], fov: 40, hour: 9, time: 0.03, setup: (s, o) => { o.want = null; for (let i = 0; i < 40; i++) { let j = -1; drive(o, { rng: o.rng(i), season: 2, hour: 17 }, (h, t, q) => { if (q.log.some((e) => e[0] === 'jump') && j < 0) j = t; return j >= 0 && t > j + 0.26; }); if (o.log.some((e) => e[0] === 'jump')) break; } } },
  { name: 'caught', cam: [-4.7, 3.2, 58.6], look: [-3.6, 2.4, 63], fov: 38, hour: 16, time: 0.03, setup: (s, o) => { for (let i = 0; i < 60; i++) { let j = -1; drive(o, { rng: o.rng(i), hour: 21, power: 1 }, (h, t, q) => { if (h && h.phase === 'landed' && j < 0) j = t; return j >= 0 && t > j + 1.15; }); if (o.log.some((e) => e[0] === 'caught' && e[1].fish === 'levrek' && e[1].kg > 1.5)) break; } } },
  { name: 'school', cam: [2.4, 3.2, 42], look: [3.6, 0, 47.2], fov: 42, hour: 12, time: 0.03, setup: (s, o) => { only(o, 'world'); o.fx.cancel(); o.fx.showSchool(3, 46.6); const st = () => { env.uTime.value += 1 / 30; o.sea.tick(1 / 30); o.fx.update(1 / 30, null); }; for (let i = 0; i < 100; i++) st(); o.fx.showHop(4.6, 48.2, 0.2); for (let i = 0; i < 8; i++) st();  } },
];

export async function build(stage) {
  const { scene } = stage, world = new THREE.Group(), sheet = new THREE.Group(); scene.add(world, sheet);
  // Sahte deniz: arayüz createSea ile aynı (waveAt, ripple)
  const rip = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -99, 0)); let ri = 0;
  const wave = (x, z, t) => 0.07 * Math.sin(x * 0.7 + z * 0.9 + t * 1.3) + 0.05 * Math.sin(-x * 1.1 + z * 1.7 + t * 1.9);
  const sea = { waveAt: (x, z) => wave(x, z, env.uTime.value), ripple(x, z, g) { rip[ri++ % 12].set(x, z, env.uTime.value, g); }, tick() {} };
  const wm = new THREE.ShaderMaterial({ transparent: true, uniforms: { ...pickEnv('uTime', 'uZenith', 'uHorizon', 'uKeyDir', 'uKeyColor', ...FOG_UNIFORMS), uRip: { value: rip } },
    vertexShader: 'uniform float uTime; varying vec3 vW; void main(){ vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; float t = uTime; p.y += 0.07 * sin(p.x * 0.7 + p.z * 0.9 + t * 1.3) + 0.05 * sin(-p.x * 1.1 + p.z * 1.7 + t * 1.9); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: `uniform float uTime; uniform vec3 uZenith, uHorizon, uKeyDir, uKeyColor; uniform vec4 uRip[12]; varying vec3 vW; ${FOG_PARS}
void main(){ vec2 p = vW.xz; float t = uTime; vec2 g = vec2(0.05 * cos(p.x * 0.7 + p.y * 0.9 + t * 1.3) - 0.055 * cos(-p.x * 1.1 + p.y * 1.7 + t * 1.9), 0.063 * cos(p.x * 0.7 + p.y * 0.9 + t * 1.3) + 0.085 * cos(-p.x * 1.1 + p.y * 1.7 + t * 1.9));
  g += 0.05 * vec2(cos(p.x * 5.0 + p.y * 2.0 + t * 3.0), cos(p.y * 6.0 - p.x * 3.0 + t * 2.6)); float fo = 0.0;
  for (int i = 0; i < 12; i++) { vec2 d = p - uRip[i].xy; float a = t - uRip[i].z, r = length(d); if (a > 0.0 && a < 3.0) { float w = r - a * 1.1; float e = exp(-w * w * 30.0) * exp(-a * 1.4) * uRip[i].w; g += d / max(r, 0.05) * cos(w * 16.0) * e * 0.8; fo += e * 0.25; } }
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N); float f = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 c = mix(vec3(0.02, 0.16, 0.2), mix(uHorizon, uZenith, clamp(R.y * 1.4, 0.0, 1.0)), f) + uKeyColor * pow(max(dot(R, uKeyDir), 0.0), 240.0) * 1.5 + fo;
  gl_FragColor = vec4(farmFog(c, vW), 0.86);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const w = new THREE.Mesh(new THREE.PlaneGeometry(160, 120, 200, 150).rotateX(-Math.PI / 2), wm); w.position.set(0, 0, 92); world.add(w);
  const gnd = stage.ground('terrain', PAL.sand); world.add(gnd);
  const A = new THREE.Vector3(PIER.x + 0.3, PIER.y + 0.9, 60.4), rl = A.distanceTo(TIP), rod = new THREE.CylinderGeometry(0.007, 0.022, rl, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), TIP.clone().sub(A).normalize())).translate((A.x + TIP.x) / 2, (A.y + TIP.y) / 2, (A.z + TIP.z) / 2);
  const planks = []; for (let z = PIER.z0; z < PIER.z1; z += 0.34) planks.push(part(new THREE.BoxGeometry(PIER.w, 0.07, 0.3), (z * 50 | 0) % 2 ? PAL.woodGrey : 0x8d8170, { p: [PIER.x, PIER.y - 0.04, z] }));
  for (let z = PIER.z0 + 2; z <= PIER.z1; z += 4) for (const s of [-1, 1]) planks.push(part(new THREE.CylinderGeometry(0.11, 0.13, 5, 8), PAL.woodDark, { p: [PIER.x + s * PIER.w / 2, PIER.y - 2, z] }));
  planks.push(part(rod, 0xa9834f));
  const pm = new THREE.Mesh(merge(planks), farmMaterial({ vertexColors: true })); pm.castShadow = pm.receiveShadow = true; world.add(pm);
  // Tür sayfası: gerçek boyları birbirine yaklaştırılmış
  const pos = { istavrit: [-1.15, 0.66, 0.62], sardalya: [-1.15, 0.22, 0.56], kefal: [-0.12, 0.62, 0.86], cipura: [1.05, 0.5, 0.78], levrek: [-0.95, -0.3, 1.0], lufer: [0.32, -0.02, 0.92], kalkan: [1.02, -0.52, 0.86] };
  for (const id of FISH_IDS) { const m = fishMesh(id, FISH[id].kg[1] * 0.7), p = pos[id]; m.scale.setScalar(p[2] * 0.82); m.position.set(p[0], 101 + p[1], 0); m.rotation.y = 0.12; m.userData.swim.set(1.2, 0.05, 0.03); sheet.add(m); console.log(id, 'üçgen', m.geometry.index.count / 3, 'boy', fishLength(id, FISH[id].kg[1]).toFixed(2)); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshBasicMaterial({ color: 0x3f6f7e })); back.position.set(0, 101, -1.2); sheet.add(back);
  if (stage.params.real) {   // --real 1: gerçek deniz modülüyle uyum denemesi
    const { createSea } = await import('../../src/assets/sea.js'), rs = createSea({ ...stage, env }); world.remove(w); world.add(rs.group);
    sea.waveAt = rs.waveAt; sea.ripple = rs.ripple; sea.tick = (dt) => rs.update(dt, { rough: 0.2 }); sea.pre = () => rs.beforeRender && rs.beforeRender(stage.renderer, scene, stage.camera);
  }
  const fx = createFishing({ ...stage, env }, { sea }); scene.add(fx.group); const log = []; fx.onEvent = (t, e) => log.push([t, e]); env.uPlayer.value.set(...E);
  const { makeRng } = await import('../../src/shared/layout.js');
  const o = { fx, sea, world, sheet, line: fx.group, log, rng: (i) => makeRng(i * 17 + 3), update(dt) { if (sea.pre) sea.tick(dt); }, render() { if (sea.pre) sea.pre(); stage.renderer.render(scene, stage.camera); } };
  return o;
}
