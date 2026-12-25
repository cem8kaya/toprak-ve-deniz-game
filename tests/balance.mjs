// Denge denemesi: makul bir oyuncuyu taklit eden bot, 4 zorlukta 1 yıl oynar.
//   node tests/balance.mjs [tohum sayısı=8] [--detay]
import { createSim } from '../src/sim/index.js';
import { CROPS, FISH, ITEMS, DIFFICULTIES, FRUIT_TREES } from '../src/shared/data.js';
import { makeRng } from '../src/shared/layout.js';
import { pathToFileURL } from 'node:url';

const PLAN = [
  ['strawberry', 'carrot', 'tomato', 'onion', 'pepper', 'wheat'], ['eggplant', 'watermelon', 'pepper', 'tomato', 'wheat'],
  ['pumpkin', 'cabbage', 'carrot', 'onion', 'wheat'], ['cabbage', 'onion', 'carrot'],
];
/** skill: { tiles, fish (atış/gün), goats, hens, covers, compost, trees } */
export const SKILLS = {
  makul: { tiles: 26, fish: 4, goats: 3, hens: 6, covers: 10, compost: true, trees: 1 },
  usta: { tiles: 40, fish: 9, goats: 5, hens: 10, covers: 24, compost: true, trees: 3 },
  balikci: { tiles: 18, fish: 10, goats: 2, hens: 4, covers: 8, compost: true, trees: 0 },
  acemi: { tiles: 14, fish: 1, goats: 2, hens: 4, covers: 0, compost: false, trees: 0 },
};

export function runBot(options, seed, skill = SKILLS.makul, days = null) {
  const sim = createSim(options, seed), S = sim.state, R = makeRng(seed * 77 + 5), P = S.player;
  const log = { collapsed: 0, died: 0, lost: 0, crop: {}, dead: 0, casts: 0, fishMoney: 0, sold: {}, season: [], minMoney: 1e9, acts: 0 };
  const inv = (i) => S.inv[i] || 0;
  let casts = 0;
  const events = () => { for (const e of sim.drain()) {
    if (e.type === 'collapsed') log.collapsed++;
    else if (e.type === 'died') log.died++;
    else if (e.type === 'animalDied') log.lost++;
    else if (e.type === 'cropDead') { log.dead += e.qty; log.causes = log.causes || {}; log.causes[e.cause] = (log.causes[e.cause] || 0) + e.qty; }
    else if (e.type === 'season') log.season.push(P.money);
    else if (e.type === 'harvested') log.crop[e.item] = (log.crop[e.item] || 0) + e.qty;
    else if (e.type === 'sold') { const k = e.item || e.kind; log.sold[k] = (log.sold[k] || 0) + e.money; }
  } };
  const day = () => S.time.day;
  const tick = (m, c = { effort: 0.2 }) => { sim.tick(m, c); events(); };
  function vitals() {
    const n = P.needs;
    if (n.water < 45) while (sim.act('drinkWell').ok) tick(1.5);
    if (n.food < 45) for (const f of ['stew', 'menemen', 'grilledfish', 'soup', 'bread', 'eggplant', 'pumpkin', 'cabbage', 'carrot', 'tomato', 'apple', 'milk', 'pepper', 'onion']) { while (n.food < 65 && inv(f) >= 1) { if (!sim.act('eat', { item: f }).ok) break; tick(3); } }
    if (n.warmth < 25) { sim.act('light'); tick(60, { indoors: true, nearFire: true }); }
  }
  function go(type, p, m = 2.2) {                      // yürüme + animasyon süresi
    if (!P.alive) return { ok: false, reason: 'dead' };
    let r = sim.act(type, p), g = 0;
    while (!r.ok && r.reason === 'noStamina' && P.needs.sleep > 22 && g++ < 3 && S.time.minute < 1260) { vitals(); sim.act('rest', { minutes: 60 }); events(); r = sim.act(type, p); }
    if (!r.ok && r.reason === 'toolBroken') { for (const t of Object.keys(S.tools)) if (S.tools[t].wear > 0.6) sim.act('sharpen', { tool: t }); r = sim.act(type, p); }
    log.acts++; tick(r.ok ? m : 0.3);
    return r;
  }
  const buy = (item, q) => { q = Math.min(q, Math.floor(P.money / sim.price(item, 1, 'buy'))); if (q > 0) go('buy', { item, qty: q }, 1); };
  const can = () => S.tools.can.water >= 1 || go('fillCan', {}, 4).ok;

  function animals() {
    if (!S.animals.length) return;
    for (const pen of ['goat', 'chicken']) {
      const n = S.animals.filter((a) => a.kind === pen).length, p = S.pens[pen];
      if (!n) continue;
      const need = pen === 'goat' ? 2.6 * n : 0.45 * n + 1;
      for (let k = 0; k < 4 && p.feed < need; k++) if (!go('feed', { pen }).ok) break;
      for (let k = 0; k < 3 && p.water < need * 1.4; k++) { if (S.tools.can.water < 5) go('fillCan', {}, 4); if (!go('fillWater', { pen }, 4).ok) break; }
      for (let k = 0; k < 3 && p.dirt > 0.35; k++) if (!go('clean', { pen }, 4).ok) break;
    }
    if (S.pens.chicken.eggs > 0) go('collectEggs', {}, 3);
    for (const a of S.animals.slice()) {
      if (a.sick && inv('medicine')) go('treat', { id: a.id });
      if (a.kind === 'goat' && a.milk > 0.8) go('milk', { id: a.id }, 3);
      if (a.kind === 'goat' && a.happy < 60 && sim.can('pet', { id: a.id }).ok) go('pet', { id: a.id }, 1);
    }
  }
  const alive = (t) => t.crop && !t.crop.dead;
  function field() {
    const se = S.time.season, left = S.options.seasonDays - S.time.dayOfSeason, order = PLAN[se];
    const cold = S.weather.forecast[0].tmin <= 0.5;
    S.tiles.forEach((t, i) => { if (alive(t) && t.crop.ripe) go('harvest', { tile: i }); });
    S.tiles.forEach((t, i) => { if (t.crop && t.crop.dead) go('clear', { tile: i }); });
    S.tiles.forEach((t, i) => { if (alive(t) && t.crop.pest > 0.15 && inv('soap')) go('soap', { tile: i }); });
    S.tiles.forEach((t, i) => { if (t.cover && !cold && S.weather.temp > 5) go('uncover', { tile: i }, 1); });
    if (cold) S.tiles.forEach((t, i) => { if (alive(t) && !t.cover && CROPS[t.crop.id].frost < 0.6 && inv('cover')) go('cover', { tile: i }, 1); });
    const dryAt = (t) => alive(t) && t.m < 0.4 && CROPS[t.crop.id].seasons.includes(se);
    S.tiles.forEach((t, i) => { if (dryAt(t) && S.weather.rain < 0.1 && can()) go('water', { tile: i }); });
    S.orchard.forEach((o, i) => { if (o && o.m < 0.3 && can()) go('waterTree', { slot: i }); if (o && o.ripe) go('pickTree', { slot: i }); });
    S.tiles.forEach((t, i) => { if (alive(t) && t.w > 0.4) go('weed', { tile: i }); });
    // ekim
    const used = S.tiles.filter(alive).length;
    let free = skill.tiles - used, soil = S.tiles.filter((t) => t.s === 'tilled' && !t.crop).length;
    if (S.time.minute < 1100 && P.needs.stamina > 25) for (let i = 0; i < 96 && soil < free && P.needs.stamina > 20; i++) {
      if (S.tiles[i].s === 'wild' && inSeeds(order, left)) { let r, g = 0; do r = go('till', { tile: i }, 2); while (r.ok && !r.done && ++g < 12); if (r.done) soil++; else break; }
    }
    let k = 0;
    S.tiles.forEach((t, i) => {
      if (t.crop || t.s !== 'tilled' || free <= 0) return;
      const c = seedFor(order, left, k++);
      if (!c) return;
      if (t.h > 0.7) { let r, g = 0; do r = go('till', { tile: i }, 2); while (r.ok && !r.done && ++g < 8); }
      if (skill.compost && t.n < 0.45 && inv('compost')) go('fertilize', { tile: i });
      if (go('plant', { tile: i, crop: c }).ok) { free--; if (t.m < 0.4 && can()) go('water', { tile: i }); }
    });
    if (sim.can('compost').ok) go('compost', {});
  }
  const ends = (c, left) => { const C = CROPS[c], se = S.time.season; let d = left + 1; if (C.seasons.includes((se + 1) % 4)) d += S.options.seasonDays; return d >= C.growDays * (S.options.seasonDays / 7) * 1.15; };
  const seedFor = (order, left, k) => { const l = order.filter((c) => inv('seed_' + c) && ends(c, left)); return l.length ? l[k % l.length] : null; };
  const inSeeds = (order, left) => order.some((c) => inv('seed_' + c) && ends(c, left));
  function market() {
    if (!S.market.open) return;
    const keep = { bread: 6, wheat: 3, tomato: 2, pepper: 1, egg: 2, onion: 2, eggplant: 1, cabbage: 1, carrot: 1, milk: 0, stew: 3, menemen: 2, soup: 4, grilledfish: 3 };
    for (const id of Object.keys(S.inv)) {
      const it = ITEMS[id];
      if (!['crop', 'fruit', 'fish', 'animal', 'food'].includes(it.cat)) continue;
      let q = inv(id) - (keep[id] || 0);
      const floor = P.money < 80 ? 0.35 : 0.58;
      while (q > 0 && S.market.mult[id] > floor) { const n = it.unit ? Math.min(q, 1) : Math.min(q, 3), r = sim.act('sell', { item: id, qty: it.unit ? Math.round(n * 100) / 100 : Math.floor(n) }); if (!r.ok) break; q -= n; }
      tick(0.5);
    }
    const se = S.time.season, left = S.options.seasonDays - S.time.dayOfSeason, goats = S.animals.filter((a) => a.kind === 'goat').length, hens = S.animals.filter((a) => a.kind === 'chicken').length;
    // önce yaşamsal gider
    if (inv('bread') < 5 && P.needs.food < 200) buy('bread', 5 - inv('bread'));
    if (goats && inv('hay') < goats * 5) buy('hay', goats * 6 - inv('hay'));
    if (hens && inv('grain') < hens * 1.5) buy('grain', Math.ceil(hens * 2));
    if (se === 3 && inv('wood') < 4) buy('wood', 4);
    if (S.animals.some((a) => a.sick) && !inv('medicine')) buy('medicine', 1);
    if (S.tiles.some((t) => alive(t) && t.crop.pest > 0.15) && inv('soap') < 1 && P.money > 60) buy('soap', 2);
    if (S.options.hardships.frost && (se === 0 || se === 2) && P.money > 150 && inv('cover') + S.tiles.filter((t) => t.cover).length < skill.covers) buy('cover', 5);
    const open = skill.tiles - S.tiles.filter(alive).length, good = PLAN[se].filter((c) => ends(c, left));
    const reserve = 40;
    let have = good.reduce((n, c) => n + inv('seed_' + c), 0);
    for (let r = 0; r < 3; r++) for (const c of good) { if (have < open && P.money > reserve + CROPS[c].seed * 3) { const q = Math.min(3, open - have); buy('seed_' + c, q); have += q; } }
    if (S.time.season < 3 && P.money > 500 && goats < skill.goats && S.pens.goat) go('buyAnimal', { kind: 'goat', sex: 'f' }, 2);
    if (S.time.season < 3 && P.money > 260 && hens < skill.hens) go('buyAnimal', { kind: 'chicken', sex: 'f' }, 2);
    if (skill.trees && P.money > 420 && S.orchard.filter(Boolean).length < skill.trees && se < 2) { const slot = S.orchard.findIndex((o) => !o); buy('sapling_olive', 1); go('plantTree', { slot, kind: 'olive' }, 6); }
  }
  function fish() {
    if (S.weather.storm > 0.3 || S.weather.sea > 0.75) return;
    if (inv('bait') < 2 && !S.weather.ground.snow) go('digBait', {}, 3);
    const r = go('wearTool', { tool: 'rod' }, 26 + R() * 16);     // atış, bekleme ve mücadele
    log.casts++; casts++;
    if (!r.ok) return;
    if (R() > (r.bait ? 0.6 : 0.38)) return;
    const h = S.time.minute / 60, se = S.time.season, L = [];
    for (const [id, f] of Object.entries(FISH)) { const [a, b] = f.hours, on = a < b ? h >= a && h < b : h >= a || h < b; if (f.seasons.includes(se)) L.push([id, f.rarity * (on ? 1 : 0.2)]); }
    let x = R() * L.reduce((n, l) => n + l[1], 0), id = L[0][0];
    for (const l of L) { x -= l[1]; if (x <= 0) { id = l[0]; break; } }
    const f = FISH[id];
    if (R() < f.strength * 0.45) return;                         // kaçırdı
    sim.act('addFish', { fish: id, kg: Math.max(0.02, f.kg[0] + (f.kg[1] - f.kg[0]) * R() ** 1.7) });
  }
  function kitchen() {
    if (inv('milk') >= 3 && S.market.mult.cheese > 0.6) { sim.act('cook', { recipe: 'cheese' }); events(); }
    for (const r of ['stew', 'menemen', 'grilledfish', 'soup']) if ((inv(r) < 2) && sim.can('cook', { recipe: r }).ok) { sim.act('cook', { recipe: r }); events(); }
  }

  const end = days || S.options.seasonDays * 4;
  while (day() <= end && P.alive) {
    casts = 0;
    vitals(); animals(); vitals(); field(); vitals();
    while (P.alive && S.time.minute < 420) tick(10, { effort: 0 });
    market(); vitals();
    if (S.time.minute < 1000) { field(); vitals(); }
    if (inv('wood') < 6 && S.time.minute < 1080) { const i = S.woods.findIndex((o) => o.regrow === 0); if (i >= 0) for (let k = 0; k < 14; k++) { const r = go('chop', { tree: i }, 2); if (!r.ok || r.done) break; } }
    while (casts < skill.fish && S.time.minute < 1140 && S.time.minute > 400 && P.alive && P.needs.sleep > 25) { const before = casts; fish(); vitals(); if (casts === before) break; }
    kitchen(); vitals();
    if (S.time.minute > 400 && S.time.minute < 1080) market();
    if (P.alive && S.time.minute > 700) { animals(); field(); }
    vitals();
    if (S.time.minute > 400 && S.time.minute < 1260) tick(Math.min(240, 1260 - S.time.minute), { effort: 0, indoors: true, nearFire: true });
    vitals();
    const n0 = Math.max(P.needs.food, 0); if (n0 < 70 && inv('bread')) sim.act('eat', { item: 'bread' });
    while (sim.can('drinkWell').ok && P.needs.water < 90) sim.act('drinkWell');
    if (S.weather.temp < 9) for (let k = 0; k < 3; k++) sim.act('light');
    const mins = (390 - S.time.minute + 1440) % 1440 || 1440, r = sim.act('sleep', { hours: Math.min(12, mins / 60) });
    events();
    if (!r.ok) tick(120, { effort: 0, indoors: true });
    if (r.woke) { vitals(); if (r.woke === 'warmth') tick(30, { indoors: true, nearFire: true }); }
    log.minMoney = Math.min(log.minMoney, P.money);
  }
  const worth = S.animals.reduce((n, a) => n + sim.animalPrice(a.id), 0);
  return { sim, log, money: P.money, worth, alive: P.alive, days: Math.min(day(), end), stats: S.stats };
}

export function optionsFor(d, extra = {}) { const { name, desc, ...o } = DIFFICULTIES[d]; return { ...o, difficulty: d, ...extra }; }

function main() {
  const N = Number(process.argv[2]) || 8, detail = process.argv.includes('--detay');
  const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const rows = [];
  for (const sk of Object.keys(SKILLS)) for (const d of Object.keys(DIFFICULTIES)) {
    const runs = []; const t0 = performance.now();
    for (let s = 1; s <= N; s++) runs.push(runBot(optionsFor(d), s * 13, SKILLS[sk]));
    const m = runs.map((r) => r.money), start = DIFFICULTIES[d].money, avg = (f) => Math.round((runs.reduce((n, r) => n + f(r), 0) / N) * 10) / 10;
    rows.push({ bot: sk, zorluk: d, baş: start, 'para(ort)': med(m), min: Math.min(...m), max: Math.max(...m), sürü: Math.round(avg((r) => r.worth)), kârda: runs.filter((r) => r.alive && r.money > start).length + '/' + N, bayılma: avg((r) => r.log.collapsed), 'ölen oyuncu': runs.filter((r) => !r.alive).length, 'ölen hayvan': avg((r) => r.log.lost), 'ölen ekin': avg((r) => r.log.dead), hasat: avg((r) => r.stats.harvested), 'balık kg': avg((r) => r.stats.fishKg), 'süt L': avg((r) => r.stats.milk), yumurta: avg((r) => r.stats.eggs) });
    if (detail) { const r = runs[0]; console.log(sk, d, 'mevsim sonu para', r.log.season, 'satış', r.log.sold, 'ekin ölümü', r.log.causes, 'eylem', r.log.acts, Math.round(performance.now() - t0) + 'ms'); }
  }
  console.table(rows);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
