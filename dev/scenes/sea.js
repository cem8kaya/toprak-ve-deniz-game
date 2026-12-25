// Deniz denemesi: kıyı, köpük, gün batımı, ay ışığı, fırtına + GLSL/JS dalga yüksekliği karşılaştırması.
import * as THREE from 'three';
import { farmMaterial, part, merge, PAL, env } from '../../src/shared/env.js';
import { heightAt, PIER, LIGHTHOUSE } from '../../src/shared/layout.js';
import { createSea } from '../../src/assets/sea.js';
import { createSky, sunTimes } from '../../src/assets/sky.js';
import { createTerrain } from '../../src/assets/terrain.js';

// --real 1: gerçek gökyüzü ve arazi modülleriyle birlikte dene
let rough = 0.12; const st = {}, set1 = sunTimes(1, 0.3).set;
const REAL = { noon: {}, foam: {}, sunset: { hour: set1 - 0.4, cloud: 0.35 }, night: { hour: 23.4, cloud: 0.2, seasonT: 0.72 }, storm: { hour: 13, cloud: 1, storm: 1, rain: 0.9, season: 2, seasonT: 0.7 }, wade: { hour: 10 }, rain: { hour: 11, cloud: 0.9, rain: 0.8 }, coast: { hour: 10.5 } };
const sea = (r, player, name) => (stage, o) => { rough = r; Object.assign(st, { hour: 11.5, season: 1, seasonT: 0.3, cloud: 0.25, fog: 0, rain: 0, storm: 0, flash: 0, dry: 0 }, REAL[name]); o.checked = false; if (player) env.uPlayer.value.set(player[0], heightAt(player[0], player[1]), player[1]); else env.uPlayer.value.set(0, 5, 0); };
export const shots = [
  { name: 'noon', cam: [6, 2.6, 38.5], look: [-7, 0.4, 62], hour: 11.5, time: 4, setup: sea(0.12, null, 'noon') },
  { name: 'foam', cam: [16, 17, 52], look: [12, 0, 47], hour: 11, time: 3, setup: sea(0.2, null, 'foam') },
  { name: 'sunset', cam: [-66, 3.2, 26], look: [-100, 2.6, 41], hour: 17.45, time: 2, setup: sea(0.15, null, 'sunset') },
  { name: 'night', cam: [-16, 3.2, 42], look: [2, 2.2, 74], hour: 22, time: 2, setup: sea(0.12, null, 'night'), env: { uMoonDir: [0.38, 0.36, 0.85], uKeyDir: [0.38, 0.36, 0.85] } },
  { name: 'storm', cam: [12, 3.4, 42], look: [-12, 0.8, 70], hour: 13, time: 3, setup: sea(1, null, 'storm'), env: { uRain: 0.9, uCloud: 1, uWind: [-1.4, -1.6], uKeyColor: [0.5, 0.52, 0.55], uZenith: [0.16, 0.2, 0.25], uHorizon: [0.34, 0.39, 0.43], uFogColor: [0.34, 0.39, 0.43], uFogSun: [0.36, 0.4, 0.43], uAmbSky: [0.42, 0.48, 0.55], uFogDensity: 0.006 } },
  { name: 'wade', cam: [3.2, 2.9, 44.6], look: [0.6, 0, 50], hour: 10, time: 3, setup: sea(0.08, [1.2, 48.6], 'wade') },
  { name: 'rain', cam: [3.2, 2.6, 44.6], look: [0.6, 0, 49], hour: 10, time: 3, setup: sea(0.3, [1.2, 48.6], 'rain'), env: { uRain: 1, uCloud: 1 } },
  { name: 'coast', cam: [40, 46, 96], look: [-22, 0, 34], hour: 10.5, time: 1, setup: (st2, o) => { o.sea.setQuality('medium'); sea(0.25, null, 'coast')(st2, o); } },
];

/** seaLevel'i GPU'da N noktada hesapla, waveAt ile karşılaştır. */
function check(stage, s) {
  const N = 64, rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
  const pts = new Float32Array(N * N * 4); for (let i = 0; i < N * N; i++) { const c = s.uniforms.uCenter.value, r = i % 2 ? 12 : 45; pts[i * 4] = c.x + (Math.random() - 0.5) * 2 * r; pts[i * 4 + 1] = c.y + (Math.random() - 0.5) * 2 * r; }
  const tex = new THREE.DataTexture(pts, N, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const m = new THREE.ShaderMaterial({ uniforms: { ...s.uniforms, uPts: { value: tex } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; precision highp int; uniform sampler2D uPts;' + s.waveGLSL + 'void main(){ vec2 p = texelFetch(uPts, ivec2(gl_FragCoord.xy), 0).xy; vec4 g = groundAt(p); gl_FragColor = vec4(seaLevel(p, g, cellAt(p)), g.xy, 1.0); }' });
  const sc = new THREE.Scene(); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  stage.renderer.setRenderTarget(rt); stage.renderer.render(sc, cam); const out = new Float32Array(N * N * 4); stage.renderer.readRenderTargetPixels(rt, 0, 0, N, N, out); stage.renderer.setRenderTarget(null);
  let mx = 0, sum = 0, n = 0, lo = 9, hi = -9; for (let i = 0; i < N * N; i++) { if (out[i * 4 + 1] > 0.3) continue; const y = s.waveAt(pts[i * 4], pts[i * 4 + 1]), e = Math.abs(y - out[i * 4]); mx = Math.max(mx, e); sum += e; n++; lo = Math.min(lo, y); hi = Math.max(hi, y); }
  console.log(`  waveAt↔GLSL rough=${rough}: ${n} nokta, en büyük fark ${(mx * 100).toFixed(2)} cm, ortalama ${(sum / n * 100).toFixed(3)} cm; yükseklik ${lo.toFixed(2)}..${hi.toFixed(2)} m`);
}

export async function build(stage) {
  const real = !!stage.params.real; let sky = null, land = null;
  if (real) { stage.key.visible = stage.hemi.visible = false; const c = { THREE, env, quality: stage.quality, scene: stage.scene, camera: stage.camera, renderer: stage.renderer }; sky = createSky(c); land = createTerrain(c); stage.scene.add(sky.group, land.group); }
  else stage.ground('terrain', PAL.sand);
  const legs = []; for (let z = PIER.z1 - 0.3; z > PIER.z0; z -= 3) for (const s of [-1, 1]) legs.push(part(new THREE.CylinderGeometry(0.11, 0.13, 5, 8), PAL.woodGrey, { p: [PIER.x + s * (PIER.w / 2 - 0.15), PIER.y - 2.2, z] }));
  legs.push(part(new THREE.BoxGeometry(PIER.w, 0.12, PIER.z1 - PIER.z0), PAL.woodGrey, { p: [PIER.x, PIER.y - 0.06, (PIER.z0 + PIER.z1) / 2] }));
  legs.push(part(new THREE.CylinderGeometry(1.5, 2.1, 12, 16), PAL.whitewash, { p: [LIGHTHOUSE.x, 9, LIGHTHOUSE.z] }), part(new THREE.CylinderGeometry(0.9, 0.9, 2, 12), PAL.cloth, { p: [LIGHTHOUSE.x, 16, LIGHTHOUSE.z] }));
  const pier = new THREE.Mesh(merge(legs), farmMaterial({ vertexColors: true })); pier.castShadow = pier.receiveShadow = true; stage.scene.add(pier);
  const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), farmMaterial({ color: 0xd8432f })); stage.scene.add(buoy);
  const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.2, 4, 10), farmMaterial({ color: PAL.denim })); stage.scene.add(man);
  const t0 = performance.now(), s = createSea({ THREE, env, quality: stage.quality, scene: stage.scene, camera: stage.camera, renderer: stage.renderer }); console.log('createSea', Math.round(performance.now() - t0), 'ms');
  stage.scene.add(s.group);
  return {
    checked: false, sea: s,
    update(dt) { if (real) { stage.scene.background = null; st.focus = stage.focus; sky.update(dt, st); land.update(dt); }
      s.update(dt, { rough }); buoy.position.set(2, s.waveAt(2, 53), 53); man.position.copy(env.uPlayer.value); man.position.y += 0.8; man.visible = env.uPlayer.value.y < 3; },
    render() { if (!this.checked) { check(stage, s); this.checked = true; } for (let i = 0; i < 2; i++) s.beforeRender(stage.renderer, stage.scene, stage.camera); stage.renderer.render(stage.scene, stage.camera); },
  };
}
