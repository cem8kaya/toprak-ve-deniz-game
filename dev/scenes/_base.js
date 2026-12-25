// Düzeneğin kendisini sınayan örnek sahne; ajanlar bunu kopyalayıp başlayabilir.
import * as THREE from 'three';
import { farmMaterial, part, merge, sway, PAL } from '../../src/shared/env.js';
import { heightAt } from '../../src/shared/layout.js';

export const shots = [
  { name: 'farm', cam: [30, 34, 62], look: [-4, 0, 4], hour: 10 },
  { name: 'snow', cam: [6, 5, 22], look: [0, 3, 6], hour: 17, env: { uSnow: 0.9 } },
];
export async function build(stage) {
  stage.ground('terrain');
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), farmMaterial({ color: 0x2b6f8f, roughness: 0.2 }, { snow: 0 })); stage.scene.add(sea);
  const g = merge([part(new THREE.CylinderGeometry(0.15, 0.2, 2, 8), PAL.bark, { p: [0, 1, 0] }), sway(part(new THREE.IcosahedronGeometry(1.2, 2), PAL.leaf, { p: [0, 2.8, 0] }), (x, y) => Math.max(0, (y - 1.6) / 2.4))]);
  const m = new THREE.Mesh(g, farmMaterial({ vertexColors: true }, { wind: 1 })); m.position.set(0, heightAt(0, 6), 6); m.castShadow = m.receiveShadow = true; stage.scene.add(m);
  return { update() {} };
}
