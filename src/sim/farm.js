// Tarla, meyve bahçesi, orman, gübrelik.
import { CROPS, FRUIT_TREES } from '../shared/data.js';
import { TILE_COUNT, ORCHARD, CHOP_TREES } from '../shared/layout.js';
import { STEP, DAY, DT, c01, clamp, lerp, rnd, rr, scaleOf, have, addItem, takeItem, canWork, work, edge, isNum } from './core.js';

const COLS = 12;
const ON_TILE = { 4: 1, 5: 1, 6: 1, 7: 1, 16: 1, 17: 1, 18: 1, 19: 1 };   // başlangıçta hazır 8 karo
const HEAVY = { tomato: 0.4, eggplant: 0.4, watermelon: 0.42, cabbage: 0.36, pumpkin: 0.42, pepper: 0.36, strawberry: 0.34, wheat: 0.24, onion: 0.2, carrot: 0.22 };
const MAX_CUTS = 5;
export const COMPOST_MIN = 2160, COMPOST_CAP = 24;

export function initFarm(S) {
  S.tiles = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    const t = !!ON_TILE[i], a = rnd(S), b = rnd(S), c = rnd(S);
    S.tiles.push({ s: t ? 'tilled' : 'wild', m: t ? 0.35 : 0.2 + a * 0.2, n: 0.5 + b * 0.25, h: t ? 0.15 : 0.4 + c * 0.4, w: t ? 0.05 : 0.35 + a * 0.55, cover: false, crop: null, t: 0 });
  }
  S.orchard = ORCHARD.map(() => null);
  S.woods = CHOP_TREES.map(() => ({ hp: 1, regrow: 0, size: Math.round(rr(S, 0.8, 1.3) * 100) / 100 }));
  S.compost = { raw: 0, ready: 0, t: 0 };
  S.well = { level: 1 };                        // 1 = dolu kuyu (~120 kova birimi)
}

const inSeason = (c, s) => c.seasons.includes(s);

// ---- Sabit adım ----------------------------------------------------------
export function farmStep(W) {
  const S = W.S, w = S.weather, g = w.ground, T = w.temp, se = S.time.season, H = S.options.hardships, sc = scaleOf(S), hh = STEP / 60;
  const ripe = {}, wilt = {}, dead = {};
  const heatF = clamp(0.45 + T * 0.028, 0.3, 1.6) * (1 + 0.1 * w.wind) * (1 - 0.25 * w.cloud) * (1 + 0.33 * H.drought * S.hardship.drought) * (g.snow > 0.25 ? 0.25 : 1);
  const rain = w.rain * 0.16 * hh, weedF = (T > 8 ? 0.055 + 0.05 * c01((T - 8) / 16) : 0.005) * DT;
  let hens = 0, flock = 0, plague = 0;
  for (const a of S.animals) if (a.kind === 'chicken') { flock++; if (!a.young && !a.sick) hens++; }
  const guard = 1 / (1 + 0.22 * hens);           // tavuk böcek yer
  for (let i = 0; i < S.tiles.length; i++) if (S.tiles[i].crop && S.tiles[i].crop.pest > 0.05) plague++;

  for (let i = 0; i < S.tiles.length; i++) {
    const t = S.tiles[i], c = t.crop, live = c && !c.dead, C = c ? CROPS[c.id] : null;
    t.m = c01(t.m + rain + Math.min(g.snow, T > 0 ? 0.02 : 0) * 0.06 - (live ? 0.2 + C.water * 0.72 : 0.2) * heatF * (t.cover ? 0.7 : 1) * DT);
    // sertlik: yağmur yumuşatır; kuraklık, don sertleştirir
    const rest = t.s === 'wild' ? 0.6 : 0.4;
    t.h = c01(t.h + ((rest - t.h) * 0.05 + g.dry * 0.12 * (1 - t.m) + g.frost * 0.1) * DT - w.rain * 0.025 * hh);
    t.w = c01(t.w + weedF * (t.s === 'wild' ? 0.6 : live ? 1 - 0.4 * c.g : 1) * (0.35 + t.m));
    if (!c) {
      t.n = c01(t.n + (t.n < 0.6 ? 0.025 * DT : 0));
      if (t.s === 'tilled' && t.w > 0.96) { t.s = 'wild'; t.t = 0; }
      continue;
    }
    if (c.dead) continue;

    let loss = 0, cause = '', gain = 0.22;
    const hurt = (v, k) => { if (v > 0) { if (v > loss) cause = k; loss += v; } };
    const ok = inSeason(C, se);
    if (t.m < 0.1) hurt((0.62 - 0.4 * C.drought) * (T > 30 ? 1.4 : 1) * DT, 'dry');
    if (!ok) hurt(0.5 / sc * DT, 'season');
    if (T < 0 && H.frost) hurt(-T * 0.055 * (1 - C.frost) * [0, 0.7, 1, 1.35][H.frost] * (t.cover ? 0.08 : g.snow > 0.3 ? 0.6 : 1) * hh, 'frost');
    if (w.storm > 0.4 && H.storm) hurt(w.storm * 0.018 * H.storm * (0.35 + 0.65 * c.g) * (c.id === 'wheat' ? 1.3 : 1) * (t.cover ? 0.4 : 1) * hh, 'storm');
    if (t.w > 0.65) hurt(0.06 * DT, 'weed');
    // böcek
    if (c.pest > 0) {
      const f = T < 5 || !H.pest ? -0.6 : (0.3 + 0.16 * H.pest) * (0.3 + c.pest) * guard * (w.rain > 0.3 ? 0.3 : 1);
      c.pest = c01(c.pest + f * DT);
      if (c.pest < 0.01) c.pest = 0;
      hurt(c.pest * (0.22 + 0.12 * H.pest) * DT, 'pest');
      if (c.pest > 0.35 && rnd(S) < (0.25 + 0.2 * H.pest) * guard * DT * 2) {                 // komşuya yayılır
        const d = [1, -1, COLS, -COLS][Math.floor(rnd(S) * 4)], j = i + d, n = S.tiles[j];
        if (n && (Math.abs(d) !== 1 || Math.floor(j / COLS) === Math.floor(i / COLS)) && n.crop && !n.crop.dead && n.crop.pest === 0) n.crop.pest = 0.08;
      }
    } else if (H.pest && T > 9 && se < 3 && S.time.day > 3 && rnd(S) < (0.002 + 0.03 * S.hardship.pest) * H.pest * guard * DT) {
      c.pest = 0.12;
      if (!plague++) W.emit('pestStart', { tile: i, crop: c.id });
    }
    // büyüme
    const wet = t.m > 0.18 ? 1 : t.m / 0.18, food = t.n > 0.8 ? 1.12 : 0.55 + 0.45 * Math.min(1, t.n / 0.45);
    if (!c.ripe && ok) {
      const cold = T < 4 ? 0.35 + 0.5 * C.frost : 1, light = t.cover && T > 12 ? 0.85 : 1;
      const dg = (DT / (C.growDays * sc)) * wet * food * cold * light * (1 - 0.5 * t.w) * (0.5 + 0.5 * c.hp) * 1.08;
      c.g = Math.min(1, c.g + dg);
      t.n = c01(t.n - dg * HEAVY[c.id]);
      if (c.g >= 1) { c.g = 1; c.ripe = true; c.over = 0; (ripe[c.id] ||= []).push(i); }
    } else if (c.ripe) {
      c.over += DT;
      if (c.over > 5 * sc) hurt(0.14 / sc * DT, 'over');                                       // tarlada unutulan ürün geçer
    }
    c.hp = c01(c.hp - loss + (loss === 0 && t.m > 0.18 ? gain * DT : 0));
    if (!c.wilt && (c.hp < 0.45 || t.m < 0.08)) { c.wilt = true; (wilt[c.id] ||= []).push(i); }
    else if (c.wilt && c.hp > 0.55 && t.m > 0.2) c.wilt = false;
    if (c.hp <= 0) { kill(c); (dead[c.id + '|' + cause] ||= []).push(i); }
    // fırtına örtüyü uçurabilir
    if (t.cover && w.storm > 0.55 && H.storm && rnd(S) < 0.016 * H.storm * w.storm * hh) { t.cover = false; W.emit('covered', { tile: i, on: false, blown: true }); }
  }
  // aynı anda olgunlaşan/solan karolar tek olayda toplanır (qty, tiles)
  for (const id in ripe) W.emit('cropRipe', { tile: ripe[id][0], crop: id, qty: ripe[id].length, tiles: ripe[id] });
  for (const id in wilt) W.emit('cropWilt', { tile: wilt[id][0], crop: id, qty: wilt[id].length, tiles: wilt[id] });
  for (const k in dead) { const [id, cause] = k.split('|'); W.emit('cropDead', { tile: dead[k][0], crop: id, qty: dead[k].length, tiles: dead[k], cause }); }

  orchardStep(W, sc, hh, rain, heatF);
  for (let i = 0; i < S.woods.length; i++) {
    const o = S.woods[i];
    if (o.regrow > 0) { o.regrow = o.regrow - DT; if (o.regrow <= 1e-9) { o.regrow = 0; o.hp = 1; o.size = Math.round(rr(S, 0.8, 1.3) * 100) / 100; } }
  }
  const k = S.compost;
  if (k.raw > 0) { k.t += STEP * (T < 3 ? 0.7 : 1); if (k.t >= COMPOST_MIN) { W.emit('composted', { mode: 'ready', qty: k.raw }); k.ready += k.raw; k.raw = 0; k.t = 0; } }
  // kuyu: kuraklıkta yavaş dolar
  const dr = S.hardship.drought * H.drought / 3;
  S.well.level = c01(S.well.level + Math.max(0.3, 3 - 7 * dr) * DT + rain);
}
function kill(c) { c.dead = true; c.ripe = false; c.hp = 0; c.pest = 0; c.wilt = false; }

function orchardStep(W, sc, hh, rain, heatF) {
  const S = W.S, T = S.weather.temp, se = S.time.season, L = S.options.hardships.frost;
  for (let i = 0; i < S.orchard.length; i++) {
    const o = S.orchard[i];
    if (!o) continue;
    const F = FRUIT_TREES[o.kind];
    o.age += DT;
    o.m = c01(o.m + rain * 0.7 - (o.grown ? 0.11 : 0.24) * heatF * DT);
    let loss = o.m < 0.06 ? (o.grown ? 0.05 : 0.22) * DT : 0;
    if (T < 0 && L) loss += -T * 0.012 * (1 - F.frost) * L * (o.grown ? 0.35 : 1) * hh;
    o.hp = c01(o.hp - loss + (loss === 0 ? 0.08 * DT : 0));
    if (o.hp <= 0) { S.orchard[i] = null; W.emit('cropDead', { slot: i, kind: o.kind, qty: 1, cause: T < 0 ? 'frost' : 'dry' }); continue; }
    if (!o.grown) { if (o.age >= F.matureDays * sc) o.grown = true; else continue; }
    if (F.fruitSeasons.includes(se)) {
      if (!o.ripe) {
        o.fruit = Math.min(1, o.fruit + (DT / (F.fruitDays * sc)) * (o.m > 0.12 ? 1 : 0.45) * (0.5 + 0.5 * o.hp));
        if (o.fruit >= 1) { o.fruit = 1; o.ripe = true; W.emit('fruitRipe', { slot: i, kind: o.kind }); }
      }
    } else if (o.fruit > 0) { o.fruit = Math.max(0, o.fruit - 0.6 * DT); if (o.fruit < 0.4) o.ripe = false; }   // mevsim geçti, meyve döküldü
  }
}

// ---- Eylemler --------------------------------------------------------------
const tileOf = (S, p) => (Number.isInteger(p.tile) && p.tile >= 0 && p.tile < S.tiles.length ? S.tiles[p.tile] : null);
const slotOk = (S, p) => Number.isInteger(p.slot) && p.slot >= 0 && p.slot < S.orchard.length;
const canWater = (S) => S.tools.can.water;
function pour(W, k) {
  const can = W.S.tools.can;
  can.water = Math.max(0, Math.round((can.water - k) * 100) / 100);
  if (can.water < 0.01) { can.water = 0; W.emit('canEmpty', { tool: 'can' }); }
}
const frozen = (S) => S.weather.ground.frost > 0.85 || S.weather.ground.snow > 0.6;

export const FARM_ACTS = {
  till: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (t.crop) return 'occupied';
      if (t.s === 'tilled' && t.h < 0.4 && t.w < 0.3) return 'alreadyDone';
      if (frozen(S)) return 'tooHard';
      return canWork(S, 1.7, 'hoe');
    },
    run(W, p) {
      const S = W.S, t = S.tiles[p.tile], loose = t.s === 'tilled' ? 1.6 : 1;
      const step = (loose * edge(S, 'hoe')) / (2 + 4 * t.h);         // 2-6 vuruş
      work(W, 1.7, 'hoe');
      t.t += step;
      t.h = c01(t.h - 0.04);
      if (t.t < 0.97) { W.emit('swing', { tile: p.tile, tool: 'hoe', progress: t.t }); return { done: false, progress: t.t }; }
      t.s = 'tilled'; t.t = 0; t.h = 0.12; t.n = c01(t.n + t.w * 0.05); t.w = 0;
      W.emit('tilled', { tile: p.tile });
      S.stats.tilled = (S.stats.tilled || 0) + 1;
      return { done: true, progress: 1 };
    },
  },
  water: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (t.s !== 'tilled') return 'notTilled';
      if (t.m > 0.85) return 'alreadyDone';
      return canWater(S) < 1 ? 'noWater' : canWork(S, 0.5);
    },
    run(W, p) {
      const t = W.S.tiles[p.tile];
      work(W, 0.5); pour(W, 1);
      t.m = Math.min(1, t.m + 0.65);
      W.emit('watered', { tile: p.tile });
      return { m: t.m, water: W.S.tools.can.water };
    },
  },
  plant: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t || typeof p.crop !== 'string' || !Object.hasOwn(CROPS, p.crop)) return 'invalid';
      if (t.crop) return 'occupied';
      if (t.s !== 'tilled') return 'notTilled';
      if (have(S, 'seed_' + p.crop) < 1) return { reason: 'noItem', item: 'seed_' + p.crop };
      const C = CROPS[p.crop], se = S.time.season;
      if (se === 3 && !inSeason(C, 3) && C.frost <= 0.3) return 'wrongSeason';   // kışın yaz sebzesi imkânsız
      if (frozen(S) || t.h > 0.75) return 'tooHard';
      const why = canWork(S, 0.6);
      return why || { info: { wrongSeason: !inSeason(C, se), daysLeft: seasonDaysLeft(S, C) } };
    },
    run(W, p, c) {
      const t = W.S.tiles[p.tile];
      work(W, 0.6); takeItem(W.S, 'seed_' + p.crop, 1);
      t.crop = { id: p.crop, g: 0, hp: 1, pest: 0, dead: false, ripe: false, cuts: 0, wilt: false, over: 0 };
      W.emit('planted', { tile: p.tile, crop: p.crop, wrongSeason: c.info.wrongSeason });
      return { crop: p.crop, ...c.info };
    },
  },
  fertilize: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (t.s !== 'tilled') return 'notTilled';
      if (t.n > 0.92) return 'alreadyDone';
      if (have(S, 'compost') < 1) return { reason: 'noItem', item: 'compost' };
      return canWork(S, 0.9, 'spade');
    },
    run(W, p) {
      const t = W.S.tiles[p.tile];
      work(W, 0.9, 'spade'); takeItem(W.S, 'compost', 1);
      t.n = Math.min(1, t.n + 0.45);
      W.emit('fertilized', { tile: p.tile });
      return { n: t.n };
    },
  },
  weed: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (t.s !== 'tilled') return 'notTilled';
      return t.w < 0.1 ? 'nothing' : canWork(S, 0.9, 'hoe');
    },
    run(W, p) {
      const t = W.S.tiles[p.tile], hay = t.w > 0.6 ? 1 : 0;
      work(W, 0.9, 'hoe');
      t.w = 0; t.h = Math.max(0.1, t.h - 0.08);
      if (hay) addItem(W.S, 'hay', 1);
      W.emit('weeded', { tile: p.tile, hay });
      return { hay };
    },
  },
  harvest: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (!t.crop) return 'nothing';
      if (t.crop.dead) return 'dead';
      return t.crop.ripe ? canWork(S, 0.7, 'sickle') : 'notRipe';
    },
    run(W, p) {
      const S = W.S, t = S.tiles[p.tile], c = t.crop, C = CROPS[c.id], id = c.id;
      work(W, 0.7, 'sickle');
      const q = c01(0.1 + 0.5 * c.hp + 0.22 * Math.min(1, t.n / 0.5) + 0.18 * (1 - t.w) - 0.05 * c.cuts);
      let qty = clamp(Math.round(lerp(C.yield[0], C.yield[1], q) + rnd(S) - 0.5), C.yield[0], C.yield[1]);
      if (c.hp < 0.3) qty = Math.max(1, Math.floor(qty / 2));
      if (q > 0.9 && rnd(S) < 0.25) qty++;
      addItem(S, id, qty); S.stats.harvested += qty;
      let hay = 0;
      if (id === 'wheat') { hay = 1; addItem(S, 'hay', 1); }
      let last = true;
      if (C.regrow) {
        c.cuts++; c.ripe = false; c.over = 0;
        last = c.cuts >= MAX_CUTS;
        if (last) kill(c); else c.g = c01(1 - C.regrow / C.growDays);
      } else { t.crop = null; t.h = Math.max(t.h, 0.25); }
      W.emit('harvested', { tile: p.tile, crop: id, item: id, qty, hay });
      return { item: id, qty, hay, last };
    },
  },
  clear: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (!t.crop || (!t.crop.dead && p.force !== true)) return 'nothing';     // canlı bitki yalnız force:true ile sökülür
      return canWork(S, 1, 'sickle');
    },
    run(W, p) {
      const S = W.S, t = S.tiles[p.tile], id = t.crop.id, hay = id === 'wheat' ? 1 : 0;
      work(W, 1, 'sickle');
      t.crop = null; t.n = c01(t.n + 0.04); t.h = Math.max(t.h, 0.25);
      if (hay) addItem(S, 'hay', 1);
      W.emit('weeded', { tile: p.tile, crop: id, hay, cleared: true });
      return { crop: id, hay };
    },
  },
  soap: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (!t.crop || t.crop.dead || t.crop.pest <= 0.02) return 'nothing';
      if (have(S, 'soap') < 1) return { reason: 'noItem', item: 'soap' };
      return canWork(S, 0.6);
    },
    run(W, p) {
      const S = W.S, i = p.tile;
      work(W, 0.6); takeItem(S, 'soap', 1);
      S.tiles[i].crop.pest = 0;
      for (const d of [1, -1, COLS, -COLS]) {                          // yan karolara da sıçrar
        const j = i + d, n = S.tiles[j];
        if (n && n.crop && (Math.abs(d) !== 1 || Math.floor(j / COLS) === Math.floor(i / COLS))) n.crop.pest = n.crop.pest < 0.3 ? 0 : n.crop.pest * 0.3;
      }
      W.emit('pestTreated', { tile: i });
      return {};
    },
  },
  cover: {
    check(W, p) {
      const S = W.S, t = tileOf(S, p);
      if (!t) return 'invalid';
      if (t.cover) return 'alreadyDone';
      if (!t.crop || t.crop.dead) return 'nothing';
      if (have(S, 'cover') < 1) return { reason: 'noItem', item: 'cover' };
      return canWork(S, 0.3);
    },
    run(W, p) { work(W, 0.3); takeItem(W.S, 'cover', 1); W.S.tiles[p.tile].cover = true; W.emit('covered', { tile: p.tile, on: true }); return {}; },
  },
  uncover: {
    check(W, p) { const t = tileOf(W.S, p); return !t ? 'invalid' : t.cover ? null : 'nothing'; },
    run(W, p) { W.S.tiles[p.tile].cover = false; addItem(W.S, 'cover', 1); W.emit('covered', { tile: p.tile, on: false }); return {}; },
  },

  plantTree: {
    check(W, p) {
      const S = W.S;
      if (!slotOk(S, p) || typeof p.kind !== 'string' || !Object.hasOwn(FRUIT_TREES, p.kind)) return 'invalid';
      if (S.orchard[p.slot]) return 'occupied';
      if (have(S, 'sapling_' + p.kind) < 1) return { reason: 'noItem', item: 'sapling_' + p.kind };
      return frozen(S) ? 'tooHard' : canWork(S, 5, 'spade');
    },
    run(W, p) {
      work(W, 5, 'spade'); takeItem(W.S, 'sapling_' + p.kind, 1);
      W.S.orchard[p.slot] = { kind: p.kind, age: 0, grown: false, hp: 1, m: 0.6, fruit: 0, ripe: false };
      W.emit('treePlanted', { slot: p.slot, kind: p.kind });
      return {};
    },
  },
  waterTree: {
    check(W, p) {
      const S = W.S;
      if (!slotOk(S, p)) return 'invalid';
      const o = S.orchard[p.slot];
      return !o ? 'nothing' : o.m > 0.85 ? 'alreadyDone' : canWater(S) < 1 ? 'noWater' : canWork(S, 0.6);
    },
    run(W, p) { const o = W.S.orchard[p.slot]; work(W, 0.6); pour(W, 1); o.m = Math.min(1, o.m + 0.6); W.emit('watered', { slot: p.slot }); return { m: o.m, water: W.S.tools.can.water }; },
  },
  pickTree: {
    check(W, p) {
      const S = W.S;
      if (!slotOk(S, p)) return 'invalid';
      const o = S.orchard[p.slot];
      return !o ? 'nothing' : !o.grown ? 'tooYoung' : o.ripe ? canWork(S, 1.4) : 'notRipe';
    },
    run(W, p) {
      const S = W.S, o = S.orchard[p.slot], F = FRUIT_TREES[o.kind];
      work(W, 1.4);
      const qty = Math.max(1, Math.round(lerp(F.yield[0], F.yield[1], 0.3 * rnd(S) + 0.7 * o.hp * (o.m > 0.12 ? 1 : 0.6))));
      o.fruit = 0; o.ripe = false;
      addItem(S, o.kind, qty); S.stats.harvested += qty;
      W.emit('harvested', { slot: p.slot, kind: o.kind, item: o.kind, qty });
      return { item: o.kind, qty };
    },
  },
  chop: {
    check(W, p) {
      const S = W.S;
      if (!Number.isInteger(p.tree) || !S.woods[p.tree]) return 'invalid';
      return S.woods[p.tree].regrow > 0 ? 'nothing' : canWork(S, 2.4, 'axe');
    },
    run(W, p) {
      const S = W.S, o = S.woods[p.tree], need = 5 + ((o.size - 0.8) / 0.5) * 3;      // 5-8 vuruş
      const step = edge(S, 'axe') / need;
      work(W, 2.4, 'axe');
      o.hp = Math.max(0, o.hp - step);
      if (o.hp > 0.02) { W.emit('treeHit', { tree: p.tree, progress: 1 - o.hp }); return { done: false, progress: 1 - o.hp }; }
      const qty = clamp(Math.round(3 + ((o.size - 0.8) / 0.5) * 2 + rnd(S) - 0.5), 3, 5);
      o.hp = 0; o.regrow = 8;
      addItem(S, 'wood', qty); S.stats.wood += qty;
      W.emit('treeFelled', { tree: p.tree, item: 'wood', qty });
      return { done: true, progress: 1, item: 'wood', qty };
    },
  },
  digBait: {
    check(W) { return frozen(W.S) ? 'tooHard' : canWork(W.S, 1.8, 'spade'); },
    run(W) {
      const S = W.S;
      work(W, 1.8, 'spade');
      const qty = rnd(S) < 0.7 + 0.25 * S.weather.ground.wet - 0.4 * S.weather.ground.dry ? 1 + Math.floor(rnd(S) * 3) : 0;
      if (qty) { addItem(S, 'bait', qty); W.emit('baitFound', { item: 'bait', qty }); }
      return { item: 'bait', qty };
    },
  },
  fillCan: {
    check(W) { const S = W.S; return S.tools.can.water > 9.99 ? 'full' : S.well.level < 0.02 ? 'noWater' : canWork(S, 0.8); },
    run(W) {
      const S = W.S, can = S.tools.can, add = Math.min(10 - can.water, S.well.level * 120);
      work(W, 0.8);
      can.water = Math.round((can.water + add) * 100) / 100;
      S.well.level = c01(S.well.level - add / 120);
      W.emit('canFilled', { tool: 'can', qty: add });
      return { water: can.water, well: S.well.level };
    },
  },
  compost: {
    // hazır gübre varsa toplar, yoksa eldeki taze gübreyi yığar. payload.mode: 'load' | 'collect' zorlayabilir
    check(W, p) {
      const S = W.S, k = S.compost, m = p.mode, load = have(S, 'manure') >= 1 && k.raw < COMPOST_CAP;
      if (m !== undefined && m !== 'load' && m !== 'collect') return 'invalid';
      if (m !== 'load' && k.ready > 0) return canWork(S, 1.5, 'fork') || { info: { mode: 'collect', qty: k.ready } };
      if (m !== 'collect' && load) return canWork(S, 1.5, 'fork') || { info: { mode: 'load', qty: Math.min(have(S, 'manure'), COMPOST_CAP - k.raw) } };
      if (k.raw >= COMPOST_CAP) return 'full';
      if (k.raw > 0) return 'notReady';
      return { reason: 'noItem', item: 'manure' };
    },
    run(W, p, c) {
      const S = W.S, k = S.compost, { mode, qty } = c.info;
      work(W, 1.5, 'fork');
      if (mode === 'collect') { addItem(S, 'compost', qty); k.ready = 0; }
      else { takeItem(S, 'manure', qty); k.t = (k.t * k.raw) / (k.raw + qty); k.raw += qty; }
      W.emit('composted', { mode, qty });
      return { mode, qty };
    },
  },
};

/** Ekinin uygun mevsimleri içinde kalan gün (UI ipucu: yetişir mi?). */
export function seasonDaysLeft(S, C) {
  const sd = S.options.seasonDays;
  if (!inSeason(C, S.time.season)) return 0;
  let d = sd - S.time.dayOfSeason + 1 - S.time.minute / DAY, s = S.time.season;
  for (let i = 0; i < 3; i++) { s = (s + 1) % 4; if (!inSeason(C, s)) break; d += sd; }
  return isNum(d) ? Math.round(d * 10) / 10 : 0;
}
