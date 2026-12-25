// Hareket, çarpışma, yerleşim ve bağlamsal eylem seçimi
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/shared/layout.js';
import { moveBody, rayBoxes, RADIUS } from '../src/game/physics.js';
import { findAction, fishingSpot, MOVES } from '../src/game/interact.js';
import { bestFood, urge, mealTime } from '../src/game/meals.js';
import { createSim, loadSim } from '../src/sim/index.js';
import { DEFAULT_OPTIONS, TOOL_IDS } from '../src/shared/data.js';

const mk = () => createSim({ ...DEFAULT_OPTIONS }, 5);
const g = (sim, x, z, yaw = 0, tool = 'hand', seed = null) => ({ sim, tool, seed, pos: { x, z }, yaw, animals: null });
/** a'dan b'ye düz yürüt; varılan yeri döndürür */
const walk = (a, b, n = 4000) => { const p = { ...a }; for (let i = 0; i < n; i++) { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (d < 0.05) break; moveBody(p, dx / d * 0.05, dz / d * 0.05); } return p; };
const at = (p, q, r = 0.4) => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < r, `varılamadı: ${p.x.toFixed(2)},${p.z.toFixed(2)} hedef ${q.x},${q.z}`);

test('çiftlik düz, iskele denizde, plaj eğimli', () => {
  assert.ok(Math.abs(L.heightAt(0, 5) - L.FARM_Y) < 0.05); assert.ok(L.heightAt(L.PIER.x, L.PIER.z1) < -1.5); assert.ok(L.coastDist(0, 0) > 25);
  assert.equal(L.walkHeight(L.PIER.x, 55), L.PIER.y); assert.equal(L.TILE_COUNT, 96);
  for (let i = 0; i < 96; i++) { const c = L.tileCenter(i); assert.equal(L.tileAt(c.x, c.z), i); }
});
test('başlangıç noktasından her yere yürünür', () => {
  const legs = [[L.SPAWN, { x: -14.5, z: 0 }], [{ x: -14.5, z: 0 }, { x: -11.5, z: 17 }], [{ x: -11.5, z: 17 }, { x: -6, z: 28 }], [{ x: -6, z: 28 }, { x: -4, z: 34 }], [{ x: -4, z: 34 }, { x: -4, z: 61 }],
    [{ x: 4, z: -5 }, { x: 12.8, z: 0 }], [{ x: 12.8, z: 0 }, { x: 17, z: 0 }], [{ x: -19, z: 2 }, { x: -20.8, z: 7 }], [{ x: -20.8, z: 7 }, { x: -25, z: 7 }]];
  for (const [a, b] of legs) at(walk(a, b), b);
});
test('duvardan ve çitten geçilmez, iskeleden düşülmez, derin suya girilmez', () => {
  const p = walk({ x: -16, z: -4 }, { x: -16, z: -14 }, 600); assert.ok(p.z > L.HOUSE.z + L.HOUSE.d / 2);
  const q = walk({ x: 10, z: 5 }, { x: 20, z: 5 }, 600); assert.ok(q.x < L.GOAT_PEN.minX);
  const r = walk({ x: -4, z: 55 }, { x: 4, z: 55 }, 600); assert.ok(L.onPier(r.x, r.z));
  const d = walk({ x: 20, z: 36 }, { x: 20, z: 60 }, 800); assert.ok(L.heightAt(d.x, d.z) > -0.75);
});
test('kapı ve tezgâh önünde panel, kuyuda su, sandıkta envanter', () => {
  const sim = mk();
  assert.equal(findAction(g(sim, L.HOUSE.door.x, L.HOUSE.door.z + 0.8)).panel, 'house');
  assert.equal(findAction(g(sim, L.MARKET.x, L.MARKET.z + 2.2)).panel, 'market');
  assert.ok(['fillCan', 'drinkWell'].includes(findAction(g(sim, L.WELL.x + 1.6, L.WELL.z)).type));
  assert.equal(findAction(g(sim, L.CHEST.x, L.CHEST.z + 1.2)).panel, 'inventory');
});
test('tarla: çapala, ek, sula, hasat döngüsü eylem seçiciyle yürür', () => {
  const sim = mk(), c = L.tileCenter(30), me = (tool, seed) => g(sim, c.x, c.z - 0.95, 0, tool, seed);
  sim.state.inv.seed_carrot = 3; let a = findAction(me('hand')); assert.equal(a.type, 'till'); assert.equal(a.tool, 'hoe');
  for (let i = 0; i < 12 && sim.state.tiles[30].s === 'wild'; i++) { sim.state.player.needs.stamina = 100; assert.ok(sim.act('till', a.payload).ok); }
  a = findAction(me('hand', 'seed_carrot')); assert.equal(a.type, 'plant'); assert.ok(sim.act('plant', a.payload).ok);
  sim.state.tiles[30].m = 0.1; sim.state.tools.can.water = 10; a = findAction(me('hand')); assert.equal(a.type, 'water'); assert.ok(sim.act('water', a.payload).ok);
  Object.assign(sim.state.tiles[30].crop, { g: 1, ripe: true }); a = findAction(me('hand')); assert.equal(a.type, 'harvest'); assert.ok(sim.act('harvest', a.payload).ok);
  assert.ok(sim.state.inv.carrot > 0);
});
test('olta: iskele ucunda ve kıyıda atılır, tarlada atılmaz', () => {
  assert.equal(fishingSpot({ x: -4, z: 61 }, 0), 'pier'); assert.equal(fishingSpot({ x: 0, z: 5 }, 0), null);
  let shore = 0; for (let x = -40; x < 50; x += 5) for (let z = 28; z < 50; z++) if (L.coastDist(x, z) > 0.5 && L.coastDist(x, z) < 3 && fishingSpot({ x, z }, 0) === 'shore') { shore++; break; } assert.ok(shore > 8);
});
test('eylem tablosu geçerli aletler kullanır; kamera ışını kutuda durur', () => {
  for (const [k, m] of Object.entries(MOVES)) { assert.ok(m.tool === null || TOOL_IDS.includes(m.tool), k); assert.ok(m.anim && m.dur > 0, k); }
  const t = rayBoxes({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }, [{ minX: 5, maxX: 6, minY: 0, maxY: 2, minZ: -1, maxZ: 1 }]); assert.ok(Math.abs(t - 0.5) < 1e-6); assert.ok(RADIUS > 0.2);
});

test('boş yemlik, başındaki keçiden önce gelir; dolu yemlik gelmez', () => {
  const sim = mk(), T = L.GOAT_PEN.trough, goat = sim.state.animals.find((a) => a.kind === 'goat'); goat.milk = 0;
  const me = (tool) => ({ ...g(sim, T.x, T.z + 1.5, Math.PI, tool), animals: { nearest: () => ({ id: goat.id, kind: 'goat', x: T.x, z: T.z + 0.4 }) } });
  sim.state.pens.goat.feed = 0; assert.equal(findAction(me('hand')).type, 'feed');
  sim.state.pens.goat.feed = sim.state.pens.goat.cap; assert.equal(findAction(me('hand')).type, 'pet');
});
test('görev ve gün özeti sayaçları: yeni oyunda sıfır, iş yapınca artar, gün dönünce tazelenir, kayıtta korunur', () => {
  const sim = mk(), s = sim.state; assert.equal(s.stats.tilled, 0); assert.equal(s.stats.fed, 0); assert.deepEqual(s.dayStart, s.stats);
  for (let i = 0; i < 12 && !s.stats.tilled; i++) { s.player.needs.stamina = 100; sim.act('till', { tile: 40 }); }
  s.pens.goat.feed = 0; assert.ok(sim.act('feed', { pen: 'goat', item: 'hay' }).ok); assert.equal(s.stats.tilled, 1); assert.equal(s.stats.fed, 1); assert.equal(s.dayStart.tilled, 0);
  sim.tick(1440, { effort: 0 }); assert.equal(s.dayStart.tilled, 1);
  assert.deepEqual(loadSim(sim.serialize()).state.dayStart, s.dayStart);
});

test('v1 kaydı v2de açılır', () => {
  const sim = mk(); sim.tick(3000, { effort: 0 }); const q = JSON.parse(sim.serialize()); delete q.dayStart; delete q.stats.tilled; delete q.stats.fed;
  const r = loadSim(JSON.stringify(q)); assert.ok(r); assert.equal(r.state.time.day, sim.state.time.day); assert.equal(r.state.stats.tilled, 1); assert.ok(r.act('drinkWell', {}) !== undefined);
});
test('yemek: doğru yiyecek seçilir, tokken yenmez, kazanç bildirilir', () => {
  const sim = mk(), s = sim.state; s.inv = { bread: 2, carrot: 3, menemen: 1, milk: 2 };
  s.player.needs.food = 30; assert.equal(bestFood(s), 'menemen'); s.player.needs.food = 90; assert.equal(bestFood(s), 'carrot');
  s.inv = { milk: 1 }; s.player.needs.food = 30; assert.equal(bestFood(s), 'milk'); s.inv = { egg: 4, seed_carrot: 2 }; assert.equal(bestFood(s), null);
  s.inv = { bread: 1 }; s.player.needs.food = 99; s.player.needs.water = 90; assert.equal(sim.act('eat', { item: 'bread' }).reason, 'notHungry'); assert.equal(s.inv.bread, 1);
  s.player.needs.food = 40; sim.drain(); const r = sim.act('eat', { item: 'bread' }); assert.ok(r.ok); assert.equal(s.stats.meals, 1); const e = sim.drain().find((q) => q.type === 'ate'); assert.equal(e.gain, 24);
  assert.equal(urge(s), null); s.player.needs.water = 20; assert.deepEqual(urge(s), { need: 'water', item: null });
  for (const id of ['strawberry', 'bread', 'stew']) { const m = mealTime(id); assert.ok(m.total >= 1.8 && m.total <= 4); }
});
test('v2 kaydı v3te açılır (öğün sayacı yok)', () => {
  const sim = mk(); sim.tick(3000, { effort: 0 }); const q = JSON.parse(sim.serialize()); delete q.stats.meals; delete q.dayStart.meals; const r = loadSim(JSON.stringify(q)); assert.ok(r); assert.equal(r.state.stats.meals, 1);
});
