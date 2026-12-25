// Ekin ve meyve ağacı denemesi.
import { PAL } from '../../src/shared/env.js';
import { FARM_Y, ORCHARD, TILE_COUNT, tileCenter } from '../../src/shared/layout.js';
import { CROP_IDS } from '../../src/shared/data.js';
import { createCrops, itemMesh, triStats } from '../../src/assets/crops.js';

const Y = FARM_Y, empty = () => Array.from({ length: TILE_COUNT }, () => ({ s: 'tilled', m: 0.4, n: 0.5, h: 0, w: 0, cover: false, crop: null }));
const crop = (id, g = 1, o = {}) => ({ id, g, hp: 1, pest: 0, dead: false, ripe: g >= 1, cuts: 0, ...o });
const row = (tiles, r, c0, list) => { list.forEach((c, k) => { if (c) tiles[r * 12 + c0 + k].crop = c; }); return tiles; };
const X = (c) => tileCenter(c).x, Z = (r) => tileCenter(r * 12).z;
const tree = (kind, o = {}) => ({ kind, age: 20, grown: true, hp: 1, m: 0.5, fruit: 0, ripe: false, ...o });
const far = { uPlayer: [0, -500, 0], uSnow: 0, uSeason: 1, uWind: [0.8, 0.25] };
const show = (tiles, orchard = [], items = false) => (stage, o) => { o.crops.syncTiles(tiles); o.crops.syncOrchard(orchard); o.items.forEach((m) => (m.visible = items)); };
const seasonal = (s) => ({ ...far, uSeason: s });

export const shots = [
  { name: 'ripe1', cam: [X(3), Y + 2.1, Z(3) + 4.6], look: [X(3), Y + 0.45, Z(3)], hour: 10, env: far, setup: show(row(empty(), 3, 1, CROP_IDS.slice(0, 5).map((i) => crop(i)))) },
  { name: 'ripe2', cam: [X(3), Y + 2.1, Z(3) + 4.6], look: [X(3), Y + 0.45, Z(3)], hour: 10, env: far, setup: show(row(empty(), 3, 1, CROP_IDS.slice(5).map((i) => crop(i)))) },
  { name: 'close1', cam: [X(1) + 0.75, Y + 1.5, Z(3) + 2.6], look: [X(1) + 0.75, Y + 0.45, Z(3)], hour: 9, env: far, setup: show(row(empty(), 3, 1, ['tomato', 'pepper'].map((i) => crop(i)))) },
  { name: 'close2', cam: [X(2), Y + 1.6, Z(3) + 2.7], look: [X(2), Y + 0.15, Z(3)], hour: 9, env: far, setup: show(row(empty(), 3, 1, ['strawberry', 'carrot', 'onion'].map((i) => crop(i)))) },
  { name: 'zoom', cam: [X(1) + 0.3, Y + 1.5, Z(3) + 1.2], look: [X(1), Y + 0.75, Z(3) - 0.4], hour: 9, env: far, setup: show(row(empty(), 3, 1, ['tomato'].map((i) => crop(i)))) },
  { name: 'stages', cam: [X(4) - 0.75, Y + 6.2, Z(3) + 9.5], look: [X(4) - 0.75, Y, Z(3) + 0.6], hour: 10, env: far, setup: (s, o) => { const t = empty(); ['tomato', 'watermelon', 'carrot', 'cabbage', 'wheat', 'strawberry'].forEach((id, r) => row(t, r + 1, 0, [0.05, 0.22, 0.3, 0.45, 0.55, 0.7, 0.8, 0.95, 1].map((g) => crop(id, g)))); show(t)(s, o); } },
  { name: 'sick', cam: [X(3), Y + 2.3, Z(3) + 4.8], look: [X(3), Y + 0.4, Z(3) - 0.2], hour: 10, env: far, setup: (s, o) => { const t = empty(); row(t, 3, 1, [crop('tomato', 1, { hp: 0.45 }), crop('eggplant', 1, { hp: 0.2 }), crop('cabbage', 1, { pest: 0.9 }), crop('pumpkin', 1, { pest: 0.8, hp: 0.7 }), crop('pepper', 1, { dead: true, ripe: false })]); row(t, 2, 1, [crop('tomato', 1, { dead: true }), crop('wheat', 1, { dead: true }), crop('watermelon', 1, { dead: true }), crop('tomato', 1, { pest: 0.8 }), crop('wheat', 0.9)]); show(t)(s, o); } },
  { name: 'spring', cam: [22, Y + 2.6, 28.5], look: [22, Y + 1.7, 19], hour: 10, env: seasonal(0.4), setup: show(empty(), [tree('fig'), null, tree('apple', { grown: false, age: 1 }), tree('olive'), tree('apple'), tree('orange', { fruit: 1, ripe: true })]) },
  { name: 'autumn', cam: [22, Y + 2.6, 28.5], look: [22, Y + 1.7, 19], hour: 15, env: seasonal(2.3), setup: show(empty(), [tree('orange', { fruit: 0.5 }), null, tree('apple', { grown: false, age: 5 }), tree('olive', { fruit: 1, ripe: true }), tree('apple', { fruit: 1, ripe: true }), tree('fig', { hp: 0.3 })]) },
  { name: 'summer', cam: [25, Y + 1.7, 24.6], look: [27.4, Y + 1.8, 19], hour: 9, env: seasonal(1.5), setup: show(empty(), [null, null, null, null, tree('fig', { grown: false, age: 2 }), tree('fig', { fruit: 1, ripe: true })]) },
  { name: 'winter', cam: [22, Y + 2.6, 28.5], look: [22, Y + 1.7, 19], hour: 11, env: { ...seasonal(3.4), uSnow: 0.7 }, setup: show(empty(), [null, null, null, tree('apple'), tree('orange', { fruit: 1, ripe: true }), tree('fig')]) },
  { name: 'back', cam: [X(3) + 0.6, Y + 1.3, Z(3) - 3.4], look: [X(3), Y + 0.5, Z(3)], hour: 17, env: far, setup: show(row(empty(), 3, 2, ['eggplant', 'tomato', 'wheat'].map((i) => crop(i)))) },
  { name: 'items', cam: [X(3), Y + 1.35, Z(3) + 1.7], look: [X(3), Y + 0.08, Z(3)], hour: 10, env: far, setup: show(empty(), [], true) },
  { name: 'field', cam: [-13, Y + 5, 17.5], look: [0, Y, 7], hour: 17, env: far, setup: (s, o) => { const t = empty(); for (let i = 0; i < TILE_COUNT; i++) t[i].crop = crop(CROP_IDS[Math.floor(i / 12 / 0.8) % 10], 0.8 + 0.2 * ((i * 7) % 3 > 0)); show(t)(s, o); } },
];
export async function build(stage) {
  stage.ground('terrain', PAL.soilDry);
  console.log('üçgen/karo [genç, olgun]:', JSON.stringify(triStats()));
  const crops = createCrops({ THREE: stage.THREE, env: stage.env, quality: stage.quality, scene: stage.scene, camera: stage.camera, renderer: stage.renderer }); stage.scene.add(crops.group);
  const ids = [...CROP_IDS, 'olive', 'apple', 'fig', 'orange', 'egg', 'milk', 'hay', 'wood', 'manure', 'seed_tomato'], items = ids.map((id, k) => { const m = itemMesh(id); m.position.set(X(3) + (k % 7 - 3) * 0.42, Y + 0.0, Z(3) + (Math.floor(k / 7) - 1) * 0.42); m.visible = false; stage.scene.add(m); return m; });
  return { crops, items, update: (dt) => crops.update(dt) };
}
