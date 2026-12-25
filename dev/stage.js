// Ajanların kendi asset'ini tek başına görebilmesi için basit sahne.
import * as THREE from 'three';
import { env, farmMaterial, PAL } from '../src/shared/env.js';
import { heightAt } from '../src/shared/layout.js';

/** Saat (0..24) ve mevsime göre geçici ışık ön ayarı (gerçek gökyüzü sistemi gelene kadar). */
export function presetEnv(stage, hour = 11, o = {}) {
  const a = ((hour - 6) / 12) * Math.PI, el = Math.sin(a);
  env.uSunDir.value.set(Math.cos(a), el * 0.85, 0.5).normalize();
  env.uMoonDir.value.set(-0.45, 0.6, 0.35).normalize();
  const day = THREE.MathUtils.smoothstep(el, -0.08, 0.3), low = 1 - THREE.MathUtils.smoothstep(el, 0.0, 0.5);
  env.uNight.value = 1 - day;
  const sun = new THREE.Color(1, 0.93, 0.8).lerp(new THREE.Color(1, 0.5, 0.22), low).multiplyScalar(3.2 * THREE.MathUtils.smoothstep(el, -0.04, 0.15));
  if (day > 0.15) { env.uKeyDir.value.copy(env.uSunDir.value); env.uKeyColor.value.copy(sun); }
  else { env.uKeyDir.value.copy(env.uMoonDir.value); env.uKeyColor.value.setRGB(0.22, 0.3, 0.48); }
  const mix = (n, d) => new THREE.Color(...n).lerp(new THREE.Color(...d), day);
  env.uAmbSky.value.copy(mix([0.09, 0.13, 0.24], [0.62, 0.76, 0.95])); env.uAmbGround.value.copy(mix([0.04, 0.05, 0.08], [0.34, 0.3, 0.24]));
  env.uZenith.value.copy(mix([0.01, 0.02, 0.06], [0.13, 0.32, 0.66])); env.uHorizon.value.copy(mix([0.05, 0.08, 0.16], [0.62, 0.76, 0.88]).lerp(new THREE.Color(1, 0.55, 0.3), low * day * 0.6));
  env.uFogColor.value.copy(env.uHorizon.value); env.uFogSun.value.set(0xffd9a0).multiplyScalar(day);
  for (const k in o) if (env[k]) { const v = env[k].value; if (typeof v === 'number') env[k].value = o[k]; else v.set(...[].concat(o[k])); }
  stage.key.position.copy(env.uKeyDir.value).multiplyScalar(80).add(stage.focus); stage.key.target.position.copy(stage.focus); stage.key.target.updateMatrixWorld();
  stage.key.color.copy(env.uKeyColor.value); stage.key.intensity = 1;
  stage.hemi.color.copy(env.uAmbSky.value); stage.hemi.groundColor.copy(env.uAmbGround.value); stage.hemi.intensity = 1.4;
  stage.scene.background = env.uHorizon.value.clone();
}

export async function run(mod, params) {
  const w = +params.w || 720, h = +params.h || 420;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(w, h); document.body.appendChild(renderer.domElement);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.debug.onShaderError = (gl, prog, vs, fs) => {
    const log = gl.getShaderInfoLog(vs) + '\n' + gl.getShaderInfoLog(fs); const line = +(/ERROR: \d+:(\d+)/.exec(log) || [])[1];
    const src = gl.getShaderSource(/ERROR/.test(gl.getShaderInfoLog(vs)) ? vs : fs).split('\n').slice(Math.max(0, line - 4), line + 3).join('\n');
    console.error('SHADER HATASI', log.trim(), '\n--- satır', line, '\n' + src);
  };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 900);
  const key = new THREE.DirectionalLight(0xffffff, 1); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 200 }); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.04;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(key, key.target, hemi);
  const stage = { THREE, renderer, scene, camera, env, key, hemi, focus: new THREE.Vector3(), quality: params.quality || 'high', params, presetEnv: (hour, o) => presetEnv(stage, hour, o),
    /** zemin: 'flat' düz çim (y=0) | 'terrain' gerçek yükseklik haritasının kaba hali | none */
    ground(kind = 'flat', color = PAL.grass) {
      const g = kind === 'flat' ? new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2) : new THREE.PlaneGeometry(300, 300, 200, 200).rotateX(-Math.PI / 2);
      if (kind === 'terrain') { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i))); g.computeVertexNormals(); }
      const m = new THREE.Mesh(g, farmMaterial({ color })); m.receiveShadow = true; scene.add(m); return m;
    } };
  presetEnv(stage, +params.hour || 11);
  const obj = (await mod.build(stage)) || {};
  let t = 0;
  window.__shots = (mod.shots || [{ name: 'shot' }]).map((s) => s.name);
  window.__take = async (name) => {
    const s = (mod.shots || [{ name: 'shot' }]).find((q) => q.name === name);
    if (s.look) stage.focus.set(...s.look);
    presetEnv(stage, s.hour ?? (+params.hour || 11), s.env || {});
    if (s.setup) await s.setup(stage, obj);
    if (s.cam) camera.position.set(...s.cam); if (s.fov) camera.fov = s.fov; camera.updateProjectionMatrix(); camera.lookAt(...(s.look || [0, 1, 0])); camera.updateMatrixWorld();
    const T = s.time ?? 1, dt = 1 / 30, n = Math.min(400, Math.round(T / dt));
    for (let i = 0; i < n; i++) { t += dt; env.uTime.value = t; if (obj.update) obj.update(dt, t); }
    const t0 = performance.now(); if (obj.render) obj.render(); else renderer.render(scene, camera);
    renderer.getContext().finish();
    const i = renderer.info.render; console.log(`[${name}] çizim:${i.calls} üçgen:${i.triangles} süre:${Math.round(performance.now() - t0)}ms (yazılımsal GPU)`);
    return renderer.domElement.toDataURL('image/png');
  };
  window.__ready = true;
}
