// Hayvan sahnesi: ağıl, avlu, iskele. force() ile durumlar sabitlenir; son çekimlerde sürü kendi davranışıyla yaşar.
import * as THREE from 'three';
import { farmMaterial, part, merge, PAL } from '../../src/shared/env.js';
import { GOAT_PEN, HEN_YARD, PIER, COOP, FARM_Y } from '../../src/shared/layout.js';
import { createAnimals } from '../../src/assets/animals.js';

const Y = FARM_Y, mk = (id, kind, sex, kg, o = {}) => ({ id, kind, sex, name: 'H' + id, age: 20, young: false, kg, food: 85, water: 85, health: 90, happy: 70, sick: false, milk: 0, pregnant: 0, ...o });
const LIST = [mk(7, 'goat', 'f', 46, { milk: 1.8 }), mk(1, 'goat', 'f', 44, { milk: 1.6 }), mk(2, 'goat', 'f', 48), mk(3, 'goat', 'f', 70, { milk: 1 }), mk(4, 'goat', 'f', 45), mk(5, 'goat', 'f', 34, { sick: true }), mk(9, 'goat', 'm', 58),
  mk(14, 'goat', 'f', 6, { young: true }), mk(17, 'goat', 'm', 5, { young: true }), mk(20, 'goat', 'f', 14, { young: true }),
  mk(40, 'chicken', 'f', 2), mk(41, 'chicken', 'f', 1.9), mk(42, 'chicken', 'f', 2.1), mk(43, 'chicken', 'f', 2), mk(44, 'chicken', 'f', 3), mk(45, 'chicken', 'f', 1.8), mk(48, 'chicken', 'f', 1.9), mk(52, 'chicken', 'm', 2.4),
  ...[60, 61, 62, 63, 64].map((i) => mk(i, 'chicken', 'f', 0.12, { young: true, age: 1 }))];
const S = { hour: 11, rain: 0, player: new THREE.Vector3(-14, 0, -4), pens: { goat: { feed: 5, water: 5 }, chicken: { feed: 3, water: 3 } } };
const F = (o, id, st, x, z, yaw, e) => o.api.debug.force(id, st, x, z, yaw, e);
const away = (o, ids) => ids.forEach((id, i) => F(o, id, 'look', id < 40 ? 31 : -34, (id < 40 ? 6 : 11.5) - i * 0.9, 1));

export const shots = [
  { name: 'suru', cam: [22.3, Y + 1.35, 5.4], look: [24.2, Y + 0.45, 1], hour: 10, fov: 45, time: 1.6, setup(st, o) {
    away(o, [5, 9, 14, 17, 20]); F(o, 7, 'look', 23.1, 2.6, 1.9, { mv: true, tx: 33, tz: 0, sp: 0.75 }); F(o, 1, 'graze', 24.9, 2.2, -1.1); F(o, 2, 'rest', 22.6, 0.4, 0.9); F(o, 3, 'look', 26.3, 0.2, -0.7); F(o, 4, 'graze', 24.2, -0.9, 0.6); } },
  { name: 'teke', cam: [22.6, Y + 0.85, 3.4], look: [24, Y + 0.48, 1], hour: 16.5, fov: 42, time: 1.35, setup(st, o) {
    away(o, [7, 1, 2, 3, 4, 5]); F(o, 9, 'look', 24.5, 0.6, -0.5); F(o, 14, 'play', 23.3, 1.5, 0.7, { hopT: 0.98 }); F(o, 17, 'look', 24.5, 2.0, -1.3, { attn: 9 }); F(o, 20, 'rest', 23.1, 0.4, 0.2); S.player.set(22.6, 0, 3.4); } },
  { name: 'yuz', cam: [24.05, Y + 1.0, 1.95], look: [24.35, Y + 0.86, 0.6], hour: 10, fov: 40, time: 1, setup(st, o) {
    away(o, [9, 2, 3, 4, 14, 17, 20, 5]); F(o, 7, 'rest', 25.6, -0.6, -0.6); F(o, 1, 'look', 24.35, 0.25, 0.35, { attn: 9 }); S.player.set(24, 0, 3); } },
  { name: 'tavuk', cam: [-29.2, Y + 0.62, 8.9], look: [-29.6, Y + 0.16, 7.2], hour: 10, fov: 42, time: 1.7, setup(st, o) {
    S.player.set(0, 0, 0); away(o, [52, 45, 60, 61, 62, 63, 64]); F(o, 40, 'peck', -29.9, 7.8, 0.9); F(o, 41, 'scratch', -29.1, 7.4, -1.2); F(o, 42, 'look', -30.6, 7.2, 1.4, { mv: true, tx: -24, tz: 7.6, sp: 0.34 }); F(o, 43, 'look', -29.6, 6.7, 0.5); F(o, 44, 'rest', -28.6, 6.7, -0.6); F(o, 48, 'flap', -30.3, 6.3, 0.3, { el: -1.0 }); } },
  { name: 'horoz', cam: [-29.2, Y + 0.45, 8.75], look: [-29.5, Y + 0.24, 7.2], hour: 7.4, fov: 40, time: 1.3, setup(st, o) {
    away(o, [40, 41, 42, 43, 44, 48]); F(o, 52, 'crow', -29.9, 7.2, 1.75); F(o, 45, 'look', -29.0, 6.8, -0.4); F(o, 60, 'peck', -29.2, 7.75, 0.4); F(o, 61, 'look', -29.0, 7.5, -0.5); F(o, 62, 'look', -29.5, 7.8, 0.9, { mv: true, tx: -20, tz: 9, sp: 0.2 }); F(o, 63, 'rest', -28.75, 7.3, 0); F(o, 64, 'peck', -28.7, 7.6, -1.4); } },
  { name: 'marti', cam: [-6.0, 1.95, 59.3], look: [-4.0, 1.95, 62.2], hour: 9, fov: 50, time: 3, setup(st, o) {
    S.player.set(0, 0, 20); const g = o.api.debug.gulls; g[0].yaw = -1.9; Object.assign(g[1], { cx: -2.4, cz: 65, R: 3.2, h: 2.3, an: 3.4, dir: 1, st: 'fly', t: 99 }); Object.assign(g[2], { cx: 0, cz: 67, R: 4, h: 3.6, an: 1.2, dir: -1, t: 99 }); for (const b of [g[1], g[2]]) { b.x = b.cx + Math.sin(b.an) * b.R; b.z = b.cz + Math.cos(b.an) * b.R; b.y = b.h; } } },
  { name: 'yuruyus', cam: [24, Y + 0.75, 5.2], look: [24, Y + 0.42, 0], hour: 10, fov: 42, time: 1.2, setup(st, o) {
    away(o, [9, 1, 2, 4, 5, 20]); S.player.set(0, 0, 0); F(o, 7, 'look', 21.3, 1.4, 1.571, { mv: true, tx: 33, tz: 1.4, sp: 0.8, ph: 0 }); F(o, 3, 'look', 23.6, 0.6, 1.571, { mv: true, tx: 33, tz: 0.6, sp: 0.8, ph: 0.2 }); F(o, 14, 'look', 22.2, 2.4, 1.571, { mv: true, tx: 33, tz: 2.4, sp: 2.6, ph: 0.1 }); F(o, 17, 'graze', 24.6, 2.3, 1.7); } },
  { name: 'besi', cam: [25.2, Y + 1.5, 4.6], look: [24.2, Y + 0.45, 0.6], hour: 10, fov: 44, time: 1, setup(st, o) { // zayıf, orta, besili + sevilen ve hasta
    away(o, [9, 14, 17, 20]); F(o, 5, 'look', 22.6, 0.6, 0.5); F(o, 4, 'look', 23.6, 0.7, 0.5); F(o, 3, 'look', 24.7, 0.8, 0.5); F(o, 1, 'look', 26, 0.4, -0.5); F(o, 7, 'look', 25.6, -1.2, 1.2); F(o, 2, 'sleep', 23.2, -1.2, 1.4); S.player.set(26.3, 0, 1.8); o.api.react(1, 'pet'); o.api.react(7, 'milk'); } },
  { name: 'yemlik', cam: [20.4, Y + 1.5, -3.1], look: [19, Y + 0.45, -6], hour: 10, fov: 50, time: 13, setup(st, o) { S.hour = 10; S.player.set(0, 0, 0); for (const a of o.api.debug.agents) { a.forced = false; a.rec.food = 30; a.x = Math.min(a.x, a.goat ? 21 : 99); a.t = 0; a.mv = false; if ([2, 14].includes(a.id)) { a.rec.food = 90; a.rec.water = 20; } } } },
  { name: 'avlu', cam: [-24.6, Y + 1.0, 4.7], look: [-25.5, Y + 0.12, 2.3], hour: 10, fov: 48, time: 6, setup(st, o) { for (const a of o.api.debug.agents) if (!a.goat && a.id > 45) { a.rec.food = 90; a.rec.water = 20; } } },
  { name: 'kelebek', cam: [0, 0, 0], look: [0, 0, 0], hour: 11, fov: 40, time: 0.04, setup(st, o) { S.hour = 11; for (let k = 0; k < 60; k++) o.update(1 / 30); const m = o.api.debug.flies.instanceMatrix.array, a = [m[12], m[13], m[14]]; this.look = a; this.cam = [a[0] + 0.25, a[1] + 0.3, a[2] + 0.45]; } },
  { name: 'dogal', cam: [16.2, Y + 3.4, 10.5], look: [24, Y, -1.5], hour: 12, fov: 48, time: 12, setup(st, o) { S.hour = 12; for (const a of o.api.debug.agents) { a.forced = false; a.t = Math.random() * 2; a.mv = false; } S.player.set(19, 0, 5); } },
  { name: 'gece', cam: [27.5, Y + 1.5, -1.2], look: [24.2, Y + 0.3, -5.6], hour: 21.5, fov: 48, time: 13, env: { uAmbSky: [0.16, 0.2, 0.34] }, setup(st, o) { S.hour = 21.9; S.player.set(0, 0, 0); for (const a of o.api.debug.agents) { a.off = 0; a.forced = false; a.fresh = true; a.p.fill(0); } } },
];
export async function build(stage) {
  stage.ground('terrain', 0x86944f);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), farmMaterial({ color: 0x2b6f8f, roughness: 0.25 }, { snow: 0 })); stage.scene.add(sea);
  const B = (w, h, d, c, x, y, z) => part(new THREE.BoxGeometry(w, h, d), c, { p: [x, y, z] }), rails = [];
  for (const P of [GOAT_PEN, HEN_YARD]) for (const y of [0.45, 0.85]) { const w = P.maxX - P.minX, d = P.maxZ - P.minZ, cx = P.minX + w / 2, cz = P.minZ + d / 2; rails.push(B(w, 0.07, 0.05, PAL.woodGrey, cx, Y + y, P.minZ), B(w, 0.07, 0.05, PAL.woodGrey, cx, Y + y, P.maxZ), B(0.05, 0.07, d, PAL.woodGrey, P.minX, Y + y, cz), B(0.05, 0.07, d, PAL.woodGrey, P.maxX, Y + y, cz)); }
  rails.push(B(2, 0.35, 0.45, PAL.wood, GOAT_PEN.trough.x, Y + 0.2, GOAT_PEN.trough.z), B(1.2, 0.35, 0.6, PAL.stone, GOAT_PEN.water.x, Y + 0.18, GOAT_PEN.water.z), B(COOP.w, 2, COOP.d, PAL.whitewash, COOP.x, Y + 1, COOP.z), B(0.9, 0.08, 0.22, PAL.wood, HEN_YARD.trough.x, Y + 0.05, HEN_YARD.trough.z),
    B(PIER.w, 0.1, PIER.z1 - PIER.z0, PAL.woodGrey, PIER.x, PIER.y - 0.05, (PIER.z0 + PIER.z1) / 2));
  const m = new THREE.Mesh(merge(rails), farmMaterial({ vertexColors: true })); m.castShadow = m.receiveShadow = true; stage.scene.add(m);
  const api = createAnimals(stage); stage.scene.add(api.group); api.sync(LIST); console.log(JSON.stringify(api.debug.stats()));
  api.update(0.001, S);
  return { api, update: (dt) => api.update(dt, S) };
}
