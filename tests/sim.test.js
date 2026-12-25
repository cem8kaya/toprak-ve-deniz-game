import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, loadSim, ACTS } from '../src/sim/index.js';
import { EVENT_TYPES, REASONS, CROPS, ITEMS, FRUIT_TREES, RECIPES, TOOL_IDS, FISH, NEEDS, DIFFICULTIES, DEFAULT_OPTIONS, WEATHER } from '../src/shared/data.js';
import { makeRng } from '../src/shared/layout.js';
import { runBot, optionsFor, SKILLS } from './balance.mjs';

const NOH = { drought: 0, frost: 0, storm: 0, pest: 0, disease: 0 };
const make = (o = {}, seed = 7) => createSim({ ...DEFAULT_OPTIONS, hardships: { ...NOH }, ...o }, seed);
const fine = (sim) => { Object.assign(sim.state.player.needs, { health: 100, stamina: 100, sleep: 80, food: 80, water: 80, warmth: 80 }); return sim; };
/** Oyuncuyu ayakta tutarak zaman geçir; olayları döndür. */
function pass(sim, min, each) { const ev = []; for (let m = 0; m < min; m += 10) { fine(sim); if (each) each(sim.state); sim.tick(10); ev.push(...sim.drain()); } return ev; }
const ok = (r, m) => { assert.equal(r.ok, true, m || JSON.stringify(r)); return r; };
const no = (r, reason) => { assert.equal(r.ok, false, 'reddedilmeliydi'); assert.equal(r.reason, reason); return r; };
const types = (sim) => sim.drain().map((e) => e.type);
function tillAll(sim, i) { let n = 0, r; do { fine(sim); r = ok(sim.act('till', { tile: i })); n++; } while (!r.done && n < 20); return n; }
const T = 4;                       // başlangıçta sürülü karo
const wildTile = (S) => S.tiles.findIndex((t) => t.s === 'wild');

test('başlangıç durumu sözleşmeye uyar', () => {
  const S = createSim({}, 1).state;
  assert.equal(S.v, 1); assert.equal(S.time.day, 1); assert.equal(S.time.minute, 390); assert.equal(S.time.dayOfSeason, 1);
  assert.equal(S.tiles.length, 96); assert.equal(S.orchard.length, 6); assert.equal(S.woods.length, 14); assert.equal(S.weather.forecast.length, 3);
  for (const k of ['temp', 'wind', 'windDir', 'cloud', 'fog', 'rain', 'snowfall', 'storm', 'sea', 'flash']) assert.ok(Number.isFinite(S.weather[k]), k);
  for (const k of NEEDS) assert.ok(S.player.needs[k] > 0);
  assert.deepEqual(Object.keys(S.tools), TOOL_IDS);
  assert.equal(S.animals.filter((a) => a.kind === 'goat').length, 2); assert.equal(S.animals.filter((a) => a.kind === 'chicken').length, 4);
  assert.equal(createSim({ startAnimals: 'none' }, 1).state.animals.length, 0);
  const h = createSim({ startAnimals: 'herd' }, 1).state.animals;
  assert.equal(h.length, 15); assert.equal(new Set(h.map((a) => a.name)).size, 15);
  for (const d in DIFFICULTIES) assert.equal(createSim({ difficulty: d }, 1).state.player.money, DIFFICULTIES[d].money);
});

test('zaman: gün, mevsim ve yıl akar; büyük adım küçük adımla aynı takvimi verir', () => {
  const sim = make({ seasonDays: 5 }), ev = pass(sim, 1440 * 21), S = sim.state;
  assert.equal(S.time.day, 22); assert.equal(S.time.season, 0); assert.equal(S.time.year, 2); assert.equal(S.time.dayOfSeason, 2);
  assert.equal(ev.filter((e) => e.type === 'day').length, 21);
  assert.deepEqual(ev.filter((e) => e.type === 'season').map((e) => e.season), [1, 2, 3, 0]);
  const a = make(), b = make();
  for (let i = 0; i < 1000; i++) a.tick(0.37);
  b.tick(370);
  assert.ok(Math.abs(a.state.time.total - b.state.time.total) < 1e-6); assert.deepEqual(a.state.wx.plan, b.state.wx.plan);
  assert.equal(make({ startSeason: 3 }).state.time.season, 3);
});

test('tick geçersiz girdide durumu bozmaz', () => {
  const sim = make(), j = sim.serialize();
  for (const v of [NaN, -5, 0, Infinity, 'x', null, undefined]) sim.tick(v);
  assert.equal(sim.serialize(), j);
  sim.tick(5, null); sim.tick(5, { effort: NaN }); assert.ok(Number.isFinite(sim.state.player.needs.stamina));
});

test('till: vuruş vuruş, sertliğe bağlı 2-6 vuruş', () => {
  const sim = make(), S = sim.state, i = wildTile(S);
  S.tiles[i].h = 0; const soft = tillAll(sim, i);
  const j = wildTile(S); S.tiles[j].h = 1; const hard = tillAll(sim, j);
  assert.ok(soft === 2 && hard >= 5 && hard <= 6, `${soft} ${hard}`); assert.equal(S.tiles[i].s, 'tilled');
  no(sim.act('till', { tile: i }), 'alreadyDone'); no(sim.act('till', { tile: 999 }), 'invalid'); no(sim.act('till', { tile: 1.5 }), 'invalid');
  const k = wildTile(S); const r = sim.act('till', { tile: k }); assert.equal(r.done, false); assert.ok(r.progress > 0 && r.progress < 1);
  S.player.needs.stamina = 0; no(sim.act('till', { tile: k }), 'noStamina'); fine(sim);
  S.tools.hoe.wear = 1; no(sim.act('till', { tile: k }), 'toolBroken'); S.tools.hoe.wear = 0;
  S.weather.ground.frost = 1; no(sim.act('till', { tile: k }), 'tooHard');
  const t = types(sim); assert.ok(t.includes('swing') && t.includes('tilled'));
});

test('ekim, sulama, çapa, gübre, hasat, söküm', () => {
  const sim = make(), S = sim.state;
  no(sim.act('plant', { tile: wildTile(S), crop: 'carrot' }), 'notTilled'); no(sim.act('plant', { tile: T, crop: 'zzz' }), 'invalid');
  no(sim.act('plant', { tile: T, crop: 'pumpkin' }), 'noItem');
  const r = ok(sim.act('plant', { tile: T, crop: 'carrot' })); assert.equal(r.wrongSeason, false); assert.equal(S.inv.seed_carrot, 5);
  no(sim.act('plant', { tile: T, crop: 'carrot' }), 'occupied'); no(sim.act('till', { tile: T }), 'occupied');
  no(sim.act('water', { tile: T }), 'noWater'); ok(sim.act('fillCan')); no(sim.act('fillCan'), 'full');
  S.tiles[T].m = 0.1; ok(sim.act('water', { tile: T })); assert.ok(S.tiles[T].m > 0.7); assert.equal(S.tools.can.water, 9);
  S.tiles[T].m = 0.95; no(sim.act('water', { tile: T }), 'alreadyDone'); no(sim.act('water', { tile: wildTile(S) }), 'notTilled');
  S.tiles[T].w = 0.02; no(sim.act('weed', { tile: T }), 'nothing'); S.tiles[T].w = 0.8; ok(sim.act('weed', { tile: T })); assert.equal(S.tiles[T].w, 0);
  no(sim.act('fertilize', { tile: T }), 'noItem'); S.inv.compost = 2; ok(sim.act('fertilize', { tile: T })); S.tiles[T].n = 1; no(sim.act('fertilize', { tile: T }), 'alreadyDone');
  no(sim.act('harvest', { tile: T }), 'notRipe'); no(sim.act('harvest', { tile: T + 1 }), 'nothing'); no(sim.act('clear', { tile: T }), 'nothing');
  const ev = pass(sim, 1440 * 4, (s) => { s.tiles[T].m = 0.6; });
  assert.ok(ev.some((e) => e.type === 'cropRipe' && e.tile === T)); const h = ok(sim.act('harvest', { tile: T }));
  assert.ok(h.qty >= 1 && h.qty <= 4); assert.equal(S.inv.carrot, h.qty); assert.equal(S.tiles[T].crop, null); assert.equal(S.stats.harvested, h.qty);
  ok(sim.act('plant', { tile: T, crop: 'wheat' })); Object.assign(S.tiles[T].crop, { g: 1, ripe: true });
  const hay = S.inv.hay; assert.equal(ok(sim.act('harvest', { tile: T })).hay, 1); assert.equal(S.inv.hay, hay + 1);
  ok(sim.act('plant', { tile: T, crop: 'wheat' })); S.tiles[T].crop.dead = true; no(sim.act('harvest', { tile: T }), 'dead'); ok(sim.act('clear', { tile: T })); assert.equal(S.tiles[T].crop, null);
});

test('mevsim: uygun olmayan ekin ölür, kışın yaz sebzesi ekilemez, regrow birkaç kesim verir', () => {
  const w = make({ startSeason: 3 }); w.state.inv.seed_tomato = 1; no(w.act('plant', { tile: T, crop: 'tomato' }), 'wrongSeason');
  const sim = make(), S = sim.state; S.inv.seed_pumpkin = 1; S.inv.seed_pepper = 1;
  assert.equal(ok(sim.act('plant', { tile: T, crop: 'pumpkin' })).wrongSeason, true); ok(sim.act('plant', { tile: T + 1, crop: 'pepper' }));
  let cuts = 0;
  const ev = pass(sim, 1440 * 17, (s) => { s.tiles[T].m = s.tiles[T + 1].m = 0.6; s.tiles[T + 1].w = 0; s.tiles[T + 1].n = 0.7; if (sim.act('harvest', { tile: T + 1 }).ok) cuts++; });
  assert.ok(S.tiles[T].crop.dead); assert.equal(S.tiles[T].crop.g, 0);
  assert.ok(cuts >= 3 && cuts <= 5, 'kesim ' + cuts); assert.ok(S.tiles[T + 1].crop.dead); assert.ok(ev.some((e) => e.type === 'cropDead'));
});

test('susuz ekin solar ve ölür; seasonDays büyümeyi ölçekler', () => {
  const sim = make(), S = sim.state; ok(sim.act('plant', { tile: T, crop: 'carrot' }));
  const ev = pass(sim, 1440 * 6, (s) => { s.tiles[T].m = 0; }); assert.ok(ev.some((e) => e.type === 'cropWilt')); assert.ok(S.tiles[T].crop.dead); assert.ok(ev.some((e) => e.type === 'cropDead' && e.cause === 'dry'));
  const g = (d) => { const s = make({ seasonDays: d }); s.act('plant', { tile: T, crop: 'carrot' }); pass(s, 1440, (x) => { x.tiles[T].m = 0.6; x.weather.temp = 15; }); return s.state.tiles[T].crop.g; };
  assert.ok(Math.abs(g(7) / g(14) - 2) < 0.1);
});

test('böcek ve sabun; örtü', () => {
  const sim = make(), S = sim.state;
  ok(sim.act('plant', { tile: T, crop: 'carrot' })); ok(sim.act('plant', { tile: T + 1, crop: 'carrot' }));
  no(sim.act('soap', { tile: T }), 'nothing'); S.tiles[T].crop.pest = 0.5; S.tiles[T + 1].crop.pest = 0.2; no(sim.act('soap', { tile: T }), 'noItem');
  S.inv.soap = 1; ok(sim.act('soap', { tile: T })); assert.equal(S.tiles[T].crop.pest, 0); assert.equal(S.tiles[T + 1].crop.pest, 0); assert.equal(S.inv.soap, undefined);
  no(sim.act('cover', { tile: T }), 'noItem'); S.inv.cover = 2; no(sim.act('cover', { tile: T + 3 }), 'nothing'); ok(sim.act('cover', { tile: T })); no(sim.act('cover', { tile: T }), 'alreadyDone');
  ok(sim.act('uncover', { tile: T })); assert.equal(S.inv.cover, 2); no(sim.act('uncover', { tile: T }), 'nothing');
  const n = (pest, hens) => { const s = make({ hardships: { ...NOH, pest }, startAnimals: hens ? 'herd' : 'none' }, 3); for (let i = 0; i < 4; i++) { s.act('plant', { tile: T + i, crop: 'carrot' }); } s.state.tiles[T].crop.pest = 0.3; pass(s, 1440 * 2, (x) => { for (const a of x.animals) { a.food = a.water = 90; a.sick = false; } for (const t of x.tiles) t.m = 0.6; }); return s.state.tiles.reduce((q, t) => q + (t.crop ? t.crop.pest : 0), 0); };
  assert.equal(n(0, false), 0); assert.ok(n(3, false) > 0.6); assert.ok(n(3, true) < n(3, false) * 0.8);
});

test('don: örtüsüz domates ölür, örtülü yaşar; zorluk 0 iken don yok', () => {
  const run = (frost) => {
    const sim = make({ hardships: { ...NOH, frost } }), S = sim.state; S.inv.seed_tomato = 2; S.inv.cover = 1;
    ok(sim.act('plant', { tile: T, crop: 'tomato' })); ok(sim.act('plant', { tile: T + 1, crop: 'tomato' })); ok(sim.act('cover', { tile: T + 1 }));
    if (frost) { S.wx.plan[1].tmin = -4; S.wx.plan[1].type = 'clear'; }
    const ev = pass(sim, 1440, (s) => { s.tiles[T].m = s.tiles[T + 1].m = 0.6; }); return { a: S.tiles[T].crop, b: S.tiles[T + 1].crop, ev };
  };
  const x = run(3); assert.ok(x.a.dead, 'hp ' + x.a.hp); assert.ok(x.b.hp > 0.7); assert.ok(x.ev.some((e) => e.type === 'frostWarning')); assert.ok(x.ev.some((e) => e.type === 'hardshipStart' && e.hardship === 'frost')); assert.ok(x.ev.some((e) => e.cause === 'frost'));
  assert.equal(run(0).a.hp, 1);
});

test('zorluklar: 0 iken hiç yok, 3 iken hepsi yaşanır ve daha serttir', () => {
  const year = (L, seed) => {
    const sim = make({ hardships: { drought: L, frost: L, storm: L, pest: L, disease: L }, startAnimals: 'herd' }, seed), S = sim.state, r = { peak: { ...NOH }, tmin: 99, tmax: -99, well: 1, sick: 0, warn: 0, end: 0, snow: 0 };
    const ev = pass(sim, 1440 * 28, (s) => {
      for (const k in s.hardship) r.peak[k] = Math.max(r.peak[k], s.hardship[k]);
      r.tmin = Math.min(r.tmin, s.weather.temp); r.tmax = Math.max(r.tmax, s.weather.temp); r.snow = Math.max(r.snow, s.weather.ground.snow);
      for (let i = T; i < T + 4; i++) if (!s.tiles[i].crop || s.tiles[i].crop.dead) { s.tiles[i].crop = null; s.inv.seed_wheat = 9; sim.act('plant', { tile: i, crop: 'wheat' }); }
    });
    r.sick = ev.filter((e) => e.type === 'animalSick').length; r.warn = ev.filter((e) => e.type === 'frostWarning').length; r.start = ev.filter((e) => e.type === 'hardshipStart').length; r.end = ev.filter((e) => e.type === 'hardshipEnd').length;
    r.sw = ev.filter((e) => e.type === 'stormWarning').length; return r;
  };
  for (const seed of [1, 2, 3]) { const z = year(0, seed); for (const k in z.peak) assert.equal(z.peak[k], 0, k); assert.equal(z.sick + z.start + z.warn + z.sw, 0); assert.ok(z.tmin > -1.5, 'tmin ' + z.tmin); }
  const h = [1, 2, 3, 4].map((s) => year(3, s)), any = (f) => h.some(f);
  for (const k of Object.keys(NOH)) assert.ok(any((r) => r.peak[k] > 0.6), k);
  assert.ok(any((r) => r.tmin < -4) && any((r) => r.tmax > 37) && any((r) => r.snow > 0.5)); assert.ok(any((r) => r.sick > 0) && any((r) => r.warn > 1) && any((r) => r.sw > 0)); assert.ok(h.every((r) => r.start > 3 && r.end > 0));
});

test('kuraklık: toprak hızlı kurur, kuyu azalır', () => {
  const run = (L) => {
    const sim = make({ startSeason: 1, hardships: { ...NOH, drought: L } }, 5), S = sim.state;
    let rain = 0, well = 1, dry = 0, on = 0;
    pass(sim, 1440 * 7, (s) => { if (s.hardship.drought > 0.7) { on++; rain += s.weather.rain; } if (s.time.minute % 120 < 10) { s.tools.can.water = 0; sim.act('fillCan'); } well = Math.min(well, s.well.level); dry = Math.max(dry, s.weather.ground.dry); });
    return { rain, well, dry, on };
  };
  const a = run(0), b = run(3); assert.equal(a.on, 0); assert.ok(b.on > 300); assert.ok(b.rain < 3); assert.ok(b.dry > 0.7); assert.ok(b.well < 0.5 && a.well > 0.5, `${a.well} ${b.well}`);
  const sim = make(); sim.state.well.level = 0; no(sim.act('fillCan'), 'noWater');
});

test('meyve ağaçları', () => {
  const sim = make({ startSeason: 2 }), S = sim.state;
  no(sim.act('plantTree', { slot: 0, kind: 'olive' }), 'noItem'); no(sim.act('plantTree', { slot: 9, kind: 'olive' }), 'invalid'); S.inv.sapling_olive = 2;
  ok(sim.act('plantTree', { slot: 0, kind: 'olive' })); no(sim.act('plantTree', { slot: 0, kind: 'olive' }), 'occupied'); no(sim.act('waterTree', { slot: 1 }), 'nothing');
  S.orchard[0].m = 0.2; no(sim.act('waterTree', { slot: 0 }), 'noWater'); ok(sim.act('fillCan')); ok(sim.act('waterTree', { slot: 0 })); no(sim.act('pickTree', { slot: 0 }), 'tooYoung');
  const ev = pass(sim, 1440 * 14, (s) => { s.orchard[0].m = 0.6; }); assert.ok(S.orchard[0].grown); assert.ok(ev.some((e) => e.type === 'fruitRipe'));
  const r = ok(sim.act('pickTree', { slot: 0 })); assert.ok(r.qty >= 5 && r.qty <= 9); no(sim.act('pickTree', { slot: 0 }), 'notRipe');
});

test('odun, solucan, gübrelik', () => {
  const sim = make(), S = sim.state; let n = 0, r;
  do { fine(sim); r = ok(sim.act('chop', { tree: 0 })); n++; } while (!r.done && n < 12);
  assert.ok(n >= 5 && n <= 9, 'vuruş ' + n); assert.ok(r.qty >= 3 && r.qty <= 5); assert.equal(S.stats.wood, r.qty); no(sim.act('chop', { tree: 0 }), 'nothing'); no(sim.act('chop', { tree: 77 }), 'invalid');
  pass(sim, 1440 * 8 + 20); assert.equal(S.woods[0].regrow, 0); assert.equal(S.woods[0].hp, 1);
  let q = 0; for (let i = 0; i < 12; i++) { fine(sim); q += ok(sim.act('digBait')).qty; } assert.ok(q > 3); assert.equal(S.inv.bait, 4 + q); S.weather.ground.snow = 1; no(sim.act('digBait'), 'tooHard'); S.weather.ground.snow = 0;
  no(sim.act('compost'), 'noItem'); S.inv.manure = 6; assert.equal(ok(sim.act('compost')).mode, 'load'); no(sim.act('compost'), 'notReady');
  const ev = pass(sim, 1440 * 2.2); assert.ok(ev.some((e) => e.type === 'composted' && e.mode === 'ready')); assert.equal(ok(sim.act('compost')).qty, 6); assert.equal(S.inv.compost, 6);
});

test('ağıl işleri: yem, su, temizlik, süt, yumurta, sevme, ilaç', () => {
  const sim = make(), S = sim.state, goat = S.animals.find((a) => a.kind === 'goat'), hen = S.animals.find((a) => a.kind === 'chicken');
  S.pens.goat.feed = 0; const r = ok(sim.act('feed', { pen: 'goat' })); assert.equal(r.item, 'hay'); assert.equal(S.pens.goat.feed, r.qty); no(sim.act('feed', { pen: 'chicken', item: 'hay' }), 'invalid'); no(sim.act('feed', { pen: 'x' }), 'invalid');
  delete S.inv.hay; no(sim.act('feed', { pen: 'goat', item: 'hay' }), 'noItem'); S.pens.goat.feed = S.pens.goat.cap; no(sim.act('feed', { pen: 'goat', item: 'grain' }), 'full');
  S.pens.goat.water = 0; no(sim.act('fillWater', { pen: 'goat' }), 'noWater'); ok(sim.act('fillCan')); ok(sim.act('fillWater', { pen: 'goat' })); assert.equal(S.pens.goat.water, 10); S.pens.goat.water = S.pens.goat.wcap; no(sim.act('fillWater', { pen: 'goat' }), 'full');
  S.pens.goat.dirt = 0.9; let c, k = 0; do { c = ok(sim.act('clean', { pen: 'goat' })); k++; } while (!c.done && k < 9); assert.equal(k, 3); assert.ok(S.inv.manure >= 6); no(sim.act('clean', { pen: 'goat' }), 'alreadyDone');
  goat.milk = 1.5; assert.equal(ok(sim.act('milk', { id: goat.id })).qty, 1.5); assert.equal(S.inv.milk, 1.5); no(sim.act('milk', { id: goat.id }), 'notReady'); no(sim.act('milk', { id: hen.id }), 'nothing'); no(sim.act('milk', { id: 'yok' }), 'invalid');
  goat.sick = true; no(sim.act('milk', { id: goat.id }), 'sick'); no(sim.act('treat', { id: goat.id }), 'noItem'); S.inv.medicine = 1; ok(sim.act('treat', { id: goat.id })); assert.equal(goat.sick, false); no(sim.act('treat', { id: goat.id }), 'nothing'); goat.young = true; no(sim.act('milk', { id: goat.id }), 'tooYoung');
  S.pens.chicken.eggs = 0; no(sim.act('collectEggs'), 'nothing'); S.pens.chicken.eggs = 3; assert.equal(ok(sim.act('collectEggs')).qty, 3); assert.equal(S.stats.eggs, 3); no(make({ startAnimals: 'none' }).act('collectEggs'), 'noAnimals');
  const h = goat.happy; ok(sim.act('pet', { id: goat.id })); assert.ok(goat.happy > h); no(sim.act('pet', { id: goat.id }), 'alreadyDone');
});

const care = (item) => (s) => { for (const k in s.pens) { s.pens[k].water = s.pens[k].wcap; s.pens[k].feed = s.pens[k].cap; s.pens[k].dirt = 0.05; s.pens[k].q = item === 'grain' ? 1 : 0.62; } };
test('verim: süt 1.2-2.2 L/gün, yumurta ~0.8/gün, besi 1-1.6 kg/gün, yem kalitesi fark eder', () => {
  const run = (item) => {
    const sim = make({}, 4), S = sim.state; let milk = 0; const kg0 = S.animals[0].kg, D = 6; for (const a of S.animals) a.milk = 0;
    pass(sim, 1440 * D, (s) => { care(item)(s); for (const a of s.animals) if (a.milk > 1) milk += ok(sim.act('milk', { id: a.id })).qty; }); return { milk: milk / D / 2, eggs: S.pens.chicken.eggs / D / 4, kg: (S.animals[0].kg - kg0) / D };
  };
  const g = run('grain'), h = run('hay'); assert.ok(g.milk > 1.2 && g.milk < 2.2, 'süt ' + g.milk); assert.ok(g.eggs > 0.55 && g.eggs < 1, 'yumurta ' + g.eggs); assert.ok(g.kg > 1.1 && g.kg < 1.8, 'kg ' + g.kg); assert.ok(h.kg > 0.6 && h.kg < g.kg * 0.75, 'ot ' + h.kg);
});

test('yavrulama ve büyüme: teke ve horoz varsa', () => {
  const sim = make({ startAnimals: 'herd', seasonDays: 14 }, 2), S = sim.state, ev = pass(sim, 1440 * 24, care('grain')), born = ev.filter((e) => e.type === 'animalBorn');
  assert.ok(born.some((e) => e.kind === 'goat') && born.some((e) => e.kind === 'chicken')); assert.ok(ev.some((e) => e.type === 'animalGrown'));
  assert.ok(S.animals.filter((a) => a.kind === 'goat').length <= 12 && S.animals.filter((a) => a.kind === 'chicken').length <= 20); assert.equal(new Set(S.animals.map((a) => a.id)).size, S.animals.length);
  assert.equal(pass(make({ startAnimals: 'few', seasonDays: 14 }, 2), 1440 * 20, care('grain')).filter((e) => e.type === 'animalBorn').length, 0);
});

test('ihmal: hayvan önce uyarır, zayıflar, ancak günler sonra ölür', () => {
  const sim = make({ startSeason: 1 }), S = sim.state, kg = S.animals[0].kg; const drop = (s) => { for (const k in s.pens) s.pens[k].feed = s.pens[k].water = 0; };
  const e1 = pass(sim, 1440 * 2, drop); assert.ok(e1.some((e) => e.type === 'animalHungry')); assert.ok(e1.filter((e) => e.type === 'animalHungry').length <= 4); assert.equal(S.animals.length, 6);
  const e2 = pass(sim, 1440 * 6, drop); assert.ok(e2.some((e) => e.type === 'animalDied')); assert.ok(S.animals.length === 0 || S.animals[0].kg < kg + 1);
});

test('pazar: saat, para, arz-talep, toparlanma, mevsim dışı ve pazar günü primi', () => {
  const sim = make(), S = sim.state; S.inv.carrot = 60; no(sim.act('buy', { item: 'hay', qty: 1 }), 'marketClosed'); no(sim.act('sell', { item: 'carrot', qty: 1 }), 'marketClosed'); no(sim.act('sellAnimal', { id: S.animals[0].id }), 'marketClosed');
  pass(sim, 60); assert.equal(S.market.open, true);
  const m0 = S.player.money, p1 = sim.price('carrot', 1, 'sell'), p20 = sim.price('carrot', 20, 'sell'); assert.ok(p20 < p1 * 20 && p20 > p1 * 10);
  assert.equal(ok(sim.act('sell', { item: 'carrot', qty: 20 })).money, p20); assert.equal(S.player.money, m0 + p20); assert.equal(S.inv.carrot, 40); assert.equal(S.stats.earned, p20); assert.ok(sim.price('carrot', 1, 'sell') < p1);
  const low = S.market.mult.carrot; no(sim.act('sell', { item: 'carrot', qty: 99 }), 'noItem'); no(sim.act('sell', { item: 'carrot', qty: -3 }), 'invalid'); no(sim.act('sell', { item: 'carrot', qty: 1.5 }), 'invalid'); no(sim.act('sell', { item: 'yok', qty: 1 }), 'invalid');
  const cost = sim.price('hay', 3, 'buy'); assert.equal(cost, 12); assert.equal(ok(sim.act('buy', { item: 'hay', qty: 3 })).money, 12); no(sim.act('buy', { item: 'carrot', qty: 1 }), 'invalid'); S.player.money = 5; no(sim.act('buy', { item: 'medicine', qty: 1 }), 'noMoney');
  assert.equal(sim.price('carrot', 1, 'buy'), null); assert.equal(sim.price('yok'), null);
  S.player.money = 1000; const n = S.animals.length, a = ok(sim.act('buyAnimal', { kind: 'goat', sex: 'm', young: true })); assert.equal(S.animals.length, n + 1); assert.equal(a.money, 180); no(sim.act('buyAnimal', { kind: 'inek' }), 'invalid'); S.player.money = 0; no(sim.act('buyAnimal', { kind: 'goat' }), 'noMoney');
  const ap = sim.animalPrice(a.id); assert.ok(ap > 0 && ap < 180); assert.equal(ok(sim.act('sellAnimal', { id: a.id })).money, ap); no(sim.act('sellAnimal', { id: a.id }), 'invalid'); S.animals[0].sick = true; no(sim.act('sellAnimal', { id: S.animals[0].id }), 'sick'); assert.equal(sim.animalPrice('yok'), null);
  while (S.animals.length < 30 && S.animals.filter((x) => x.kind === 'chicken').length < 20) { S.player.money = 99; ok(sim.act('buyAnimal', { kind: 'chicken' })); } no(sim.act('buyAnimal', { kind: 'chicken' }), 'full');
  pass(sim, 1440 * 3); assert.ok(S.market.mult.carrot > low + 0.03); S.market.mult.pumpkin = 1; S.time.season = 0; S.market.fair = false; assert.ok(sim.price('pumpkin') > ITEMS.pumpkin.sell * 1.3);
  const f = make(), base = f.price('egg', 10, 'sell'); f.state.market.fair = true; assert.ok(f.price('egg', 10, 'sell') > base * 1.15);
  for (const id in ITEMS) if (ITEMS[id].buy && ITEMS[id].sell) for (const d in DIFFICULTIES) { const s = createSim(optionsFor(d), 1); s.state.market.fair = true; s.state.market.mult[id] = 1.25; assert.ok(s.price(id, 1, 'sell') <= s.price(id, 1, 'buy'), `al-sat açığı ${id} ${d}`); }
});

test('yemek, içmek, pişirmek, ocak', () => {
  const sim = make(), S = sim.state, n = S.player.needs; n.food = 30; ok(sim.act('eat', { item: 'bread' })); assert.equal(Math.round(n.food), 54); no(sim.act('eat', { item: 'hay' }), 'invalid'); no(sim.act('eat', { item: 'stew' }), 'noItem'); n.food = 99; no(sim.act('eat', { item: 'bread' }), 'notHungry');
  n.water = 20; ok(sim.act('drinkWell')); assert.equal(n.water, 65); n.water = 100; no(sim.act('drinkWell'), 'full'); ok(sim.act('washUp')); no(sim.act('washUp'), 'alreadyDone');
  no(sim.act('cook', { recipe: 'soup' }), 'noItem'); no(sim.act('cook', { recipe: 'pizza' }), 'invalid'); S.inv.wheat = 2; S.inv.onion = 1; const w = S.inv.wood; S.inv.wood = 0; delete S.inv.wood; no(sim.act('cook', { recipe: 'soup' }), 'noWood'); no(sim.act('light'), 'noWood'); S.inv.wood = w;
  const t = S.time.total, r = ok(sim.act('cook', { recipe: 'soup' })); assert.equal(r.qty, 2); assert.equal(S.inv.soup, 2); assert.equal(S.time.total - t, RECIPES.soup.minutes); assert.ok(S.stove.left > 0); assert.equal(S.inv.wheat, undefined);
  S.inv.fish_kefal = 0.3; no(sim.act('cook', { recipe: 'grilledfish' }), 'noItem'); S.inv.fish_istavrit = 0.2; const wood = S.inv.wood; ok(sim.act('cook', { recipe: 'grilledfish' })); assert.ok(Math.abs((S.inv.fish_kefal || 0) + (S.inv.fish_istavrit || 0) - 0.1) < 1e-9); assert.equal(S.inv.wood, wood);
  S.inv.cabbage = S.inv.onion = S.inv.carrot = 1; ok(sim.act('cook', { recipe: 'stew' })); assert.equal(S.inv.cabbage, undefined);
  S.inv.wood = 9; ok(sim.act('light')); while (sim.can('light').ok) sim.act('light'); no(sim.act('light'), 'full'); assert.ok(types(sim).includes('stoveLit')); assert.ok(pass(sim, 1000).some((e) => e.type === 'stoveOut'));
});

test('uyku, dinlenme, bileme, olta', () => {
  const sim = make(), S = sim.state, n = S.player.needs; no(sim.act('sleep', { hours: 8 }), 'notTired'); no(sim.act('sleep', { hours: -1 }), 'invalid'); no(sim.act('rest', { minutes: 60 }), 'notTired');
  n.stamina = 10; const r = ok(sim.act('rest', { minutes: 60 })); assert.equal(r.minutes, 60); assert.ok(n.stamina > 35); n.sleep = 10; ok(sim.act('plant', { tile: T, crop: 'carrot' })); S.tiles[T].m = 1;
  const t = S.time.total, z = ok(sim.act('sleep', { hours: 8 })); assert.equal(z.minutes, 480); assert.equal(S.time.total - t, 480); assert.ok(n.sleep > 95 && n.stamina > 90); assert.ok(S.tiles[T].crop.g > 0.04, 'uykuda ekin büyür');
  no(sim.act('sharpen', { tool: 'axe' }), 'alreadyDone'); no(sim.act('sharpen', { tool: 'can' }), 'invalid'); S.tools.axe.wear = 0.8; ok(sim.act('sharpen', { tool: 'axe' })); assert.equal(S.tools.axe.wear, 0);
  assert.equal(ok(sim.act('wearTool', { tool: 'rod' })).bait, true); assert.equal(S.inv.bait, 3); no(sim.act('wearTool', { tool: 'x' }), 'invalid'); S.tools.rod.wear = 1; no(sim.act('wearTool', { tool: 'rod' }), 'toolBroken');
  ok(sim.act('addFish', { fish: 'levrek', kg: 2.345 })); assert.equal(S.inv.fish_levrek, 2.35); assert.equal(S.stats.fish, 1); no(sim.act('addFish', { fish: 'levrek', kg: NaN }), 'invalid'); no(sim.act('addFish', { fish: 'balina', kg: 1 }), 'invalid');
  S.tools.hoe.wear = 0.598; S.tiles[T].w = 0.5; ok(sim.act('weed', { tile: T })); assert.ok(types(sim).includes('toolDull'));
});

test('kışın sobasız uyku üşütür, soba ısıtır', () => {
  const run = (wood) => { const s = make({ startSeason: 3, hardships: { ...NOH, frost: 3 } }, 9); s.state.wx.plan[0].tmax = s.state.wx.plan[1].tmin = -4; s.state.time.minute = 1320; s.state.time.total = 1320; Object.assign(s.state.player.needs, { sleep: 20, warmth: 60, food: 90, water: 90 }); for (let i = 0; i < wood; i++) s.act('light'); s.act('sleep', { hours: 8 }); return s.state.player.needs.warmth; };
  assert.ok(run(0) < 35); assert.ok(run(3) > 80);
});

test('ihtiyaçlar: günlük hızlar, uyarılar tekrarsız, güç tavanı', () => {
  const sim = make({}, 6), n = sim.state.player.needs; n.sleep = 100; let h = 0; while (n.sleep > 0 && h < 40) { n.food = n.water = n.warmth = n.stamina = 80; sim.tick(60, { effort: 0.2, indoors: true }); h++; } assert.ok(h >= 18 && h <= 22, 'uyku ' + h);
  const s2 = make({}, 6), m = s2.state.player.needs; let low = 0, crit = 0; for (let i = 0; i < 144 * 2; i++) { m.water = m.sleep = m.warmth = 80; s2.tick(10); for (const e of s2.drain()) if (e.need === 'food') e.type === 'needLow' ? low++ : e.type === 'needCritical' && crit++; } assert.equal(low, 1); assert.equal(crit, 1);
  assert.ok(s2.state.player.cap < 60); const hot = make({ startSeason: 1 }), cool = make(); for (const x of [hot, cool]) { x.state.time.total = x.state.time.minute = 720; x.state.wx.plan[0].tmax = x === hot ? 38 : 18; x.state.player.needs.water = 100; x.tick(120, { effort: 0.5 }); } assert.ok(100 - hot.state.player.needs.water > 1.6 * (100 - cool.state.player.needs.water));
});

test('açlık: bayılma ertesi sabah eve döndürür; permadeath öldürür', () => {
  const starve = (permadeath) => { const sim = make({ permadeath, money: 1000 }), ev = []; for (let i = 0; i < 144 * 12 && sim.state.player.alive && !sim.state.stats.collapses; i++) { sim.tick(10, { effort: 0.3 }); ev.push(...sim.drain()); } return { sim, ev }; };
  const a = starve(false), S = a.sim.state, e = a.ev.find((x) => x.type === 'collapsed'); assert.ok(e); assert.equal(S.player.money, 850); assert.equal(e.money, 150); assert.equal(S.time.minute, 390); assert.ok(S.player.alive && S.player.needs.health > 30 && S.player.needs.food >= 40);
  const b = starve(true); assert.ok(b.ev.some((x) => x.type === 'died')); assert.equal(b.sim.state.player.alive, false); no(b.sim.act('drinkWell'), 'dead'); no(b.sim.can('drinkWell'), 'dead'); const t = b.sim.state.time.total; b.sim.tick(100); assert.equal(b.sim.state.time.total, t);
});

test('tüm act türleri tanımlı; bozuk girdi hata fırlatmaz', () => {
  const list = 'till water plant fertilize weed harvest clear soap cover uncover plantTree waterTree pickTree chop digBait fillCan drinkWell washUp feed fillWater clean collectEggs milk pet treat buy sell buyAnimal sellAnimal eat cook light sleep rest sharpen compost addFish wearTool'.split(' ');
  assert.deepEqual(Object.keys(ACTS).sort(), list.slice().sort());
  const sim = make(), junk = [undefined, null, 5, 'x', [], {}, { tile: -1 }, { tile: '3' }, { tile: NaN }, { item: '__proto__', qty: 1 }, { item: 'constructor' }, { id: {} }, { id: Object.create(null) }, { crop: 'toString', tile: 4 }, { pen: '__proto__' }, { kind: 'constructor' }, { recipe: 'valueOf' }, { hours: Infinity }, { minutes: 'a' }, { tool: 'hasOwnProperty' }, { slot: 2.5, kind: 3 }, { fish: 'kefal', kg: -1 }, { qty: 1e99, item: 'hay' }];
  for (const t of [...list, 'yok', '__proto__', 'toString', 5, null, undefined]) for (const p of junk) { const c = sim.can(t, p), r = sim.act(t, p); assert.equal(typeof r.ok, 'boolean'); assert.equal(c.ok, r.ok); if (!r.ok) assert.ok(REASONS.includes(r.reason), r.reason); fine(sim); }
});

test('determinizm ve kayıt: aynı tohum aynı oyun; yüklenen oyun birebir sürer', () => {
  const opt = optionsFor('hard', { startAnimals: 'herd' }), play = (sim, n, R) => { for (let i = 0; i < n; i++) { sim.act(['till', 'plant', 'water', 'fillCan', 'feed', 'drinkWell', 'eat', 'weed'][Math.floor(R() * 8)], { tile: Math.floor(R() * 20), crop: 'wheat', pen: 'goat', item: undefined }); sim.tick(1 + R() * 9, { effort: R() }); } };
  const a = createSim(opt, 42), b = createSim(opt, 42), c = createSim(opt, 43); play(a, 900, makeRng(1)); play(b, 900, makeRng(1)); play(c, 900, makeRng(1)); assert.equal(a.serialize(), b.serialize()); assert.notEqual(a.serialize(), c.serialize());
  const l = loadSim(a.serialize()); assert.equal(l.serialize(), a.serialize()); play(a, 700, makeRng(2)); play(l, 700, makeRng(2)); assert.equal(l.serialize(), a.serialize());
});

test('bozuk kayıt null döner, eksik ek alan tamamlanır', () => {
  const good = createSim({}, 1).serialize(), edit = (f) => { const x = JSON.parse(good); f(x); return JSON.stringify(x); };
  for (const bad of ['', 'x', '{}', 'null', '[]', '5', null, undefined, 42, good.slice(0, 500), edit((x) => { x.v = 0; }), edit((x) => { x.tiles.pop(); }), edit((x) => { x.tiles[3] = null; }), edit((x) => { x.player.needs.food = 'a'; }), edit((x) => { x.player.needs.food = null; }), edit((x) => { delete x.player; }), edit((x) => { x.inv.uzay = 3; }), edit((x) => { x.animals[0].kind = 'inek'; }), edit((x) => { x.tiles[0].crop = { id: 'muz' }; }), edit((x) => { x.weather.forecast = []; }), edit((x) => { x.wx.plan = [1, 2, 3, 4]; }), edit((x) => { x.time.season = 9; })]) assert.equal(loadSim(bad), null, String(bad).slice(0, 40));
  const old = loadSim(edit((x) => { delete x.stats.fishKg; delete x.player.washed; delete x.inv.bread; })); assert.ok(old); assert.equal(old.state.stats.fishKg, 0); assert.equal(old.state.inv.bread, undefined); old.tick(60); assert.ok(Number.isFinite(old.state.player.needs.food));
});

function scan(v, path = 'state') {
  if (typeof v === 'number') { assert.ok(Number.isFinite(v), path + ' = ' + v); if (!/temp|tmin|tmax|prevMax|washed|petAt/i.test(path)) assert.ok(v >= 0, path + ' = ' + v); } else if (v && typeof v === 'object') for (const k in v) scan(v[k], path + '.' + k); else assert.notEqual(v, undefined, path);
}
test('fuzz: 1 yıl rastgele eylem; NaN/negatif yok, olay ve red kodları tanımlı, can() durumu değiştirmez', () => {
  const crops = Object.keys(CROPS), items = Object.keys(ITEMS), acts = Object.keys(ACTS);
  for (const [seed, d] of [[1, 'calm'], [2, 'normal'], [3, 'brutal']]) {
    const sim = createSim(optionsFor(d, { startAnimals: 'herd', permadeath: false, startSeason: seed, money: 5000 }), seed), S = sim.state, R = makeRng(seed), of = (l) => l[Math.floor(R() * l.length)]; let done = 0, n = 0;
    while (S.time.day <= 28) {
      const t = of(acts), id = S.animals.length ? of(S.animals).id : 'g1';
      const p = { tile: Math.floor(R() * 24), crop: of(crops), slot: Math.floor(R() * 6), kind: of(t === 'plantTree' ? Object.keys(FRUIT_TREES) : ['goat', 'chicken']), tree: Math.floor(R() * 14), pen: of(['goat', 'chicken']), id, item: t === 'feed' ? undefined : of(items), qty: 1 + Math.floor(R() * 4), sex: of(['f', 'm']), young: R() < 0.5, recipe: of(Object.keys(RECIPES)), hours: R() * 9, minutes: R() * 60, tool: of(TOOL_IDS), fish: of(Object.keys(FISH)), kg: 0.1 + R() * 3 };
      const chk = n++ % 40 === 0, j = chk ? sim.serialize() : '', c = sim.can(t, p); if (chk) assert.equal(sim.serialize(), j, 'can() durumu değiştirdi: ' + t);
      const r = sim.act(t, p); assert.equal(r.ok, c.ok, t); if (r.ok) done++; else assert.ok(REASONS.includes(r.reason)); if (S.player.needs.stamina < 10) S.player.needs.stamina = 60;
      sim.tick(R() * 12, { effort: R(), indoors: R() < 0.2, nearFire: R() < 0.1, wading: R() < 0.1, sheltered: R() < 0.2 });
      for (const e of sim.drain()) { assert.ok(EVENT_TYPES.includes(e.type), e.type); scan(e, e.type); if (e.weather) assert.ok(WEATHER[e.weather]); }
      if (n % 25 === 0) { scan(S); for (const k of NEEDS) assert.ok(S.player.needs[k] <= 100); for (const t2 of S.tiles) for (const k of ['m', 'n', 'h', 'w']) assert.ok(t2[k] <= 1); assert.ok(S.weather.wind <= 2.5 && S.weather.sea <= 1); }
    }
    assert.ok(done > 500, 'eylem ' + done); assert.ok(Number.isInteger(S.player.money));
  }
});

test('denge: makul bot sakin ve normalde büyür, sert zorluk kârı belirgin düşürür', () => {
  const m = (d) => [13, 26, 39].map((s) => runBot(optionsFor(d), s, SKILLS.makul).money).sort((a, b) => a - b)[1], c = m('calm'), n = m('normal'), b = m('brutal');
  assert.ok(n >= 2500 && n <= 6000, 'normal ' + n); assert.ok(c > n); assert.ok(b < n / 4, 'brutal ' + b);
});

test('başarım: tick(1.7) ortalama < 0.3 ms', () => {
  const sim = createSim(optionsFor('brutal', { startAnimals: 'herd' }), 1), S = sim.state; for (const t of S.tiles) { t.s = 'tilled'; t.crop = { id: 'wheat', g: 0.2, hp: 1, pest: 0.1, dead: false, ripe: false, cuts: 0, wilt: false, over: 0 }; }
  for (let i = 0; i < 500; i++) sim.tick(1.7); fine(sim); const t0 = performance.now(); for (let i = 0; i < 2000; i++) { S.player.needs.health = 100; sim.tick(1.7, { effort: 0.3 }); } const ms = (performance.now() - t0) / 2000; assert.ok(ms < 0.3, ms + ' ms');
});
