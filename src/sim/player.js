// Oyuncu: 6 ihtiyaç, bayılma/ölüm, uyku, dinlenme, ocak, yemek, bileme, olta kaydı.
import { ITEMS, RECIPES, TOOLS, FISH, NEEDS } from '../shared/data.js';
import { c01, clamp, have, addItem, takeItem, canWork, work, wearTool, isNum, r2 } from './core.js';

export const WOOD_MIN = 180, STOVE_MAX = 900;       // bir odun 3 saat yanar

export function initPlayer(S) {
  S.player = { needs: { health: 100, stamina: 100, sleep: 92, food: 78, water: 82, warmth: 85 }, money: Math.round(S.options.money), alive: true,
    cap: 100, washed: -99999, low: { health: 0, stamina: 0, sleep: 0, food: 0, water: 0, warmth: 0 } };
  S.stove = { left: 0 };
}

/** Güç tavanı: uykusuz, aç ya da hastayken düşer. */
export const staminaCap = (n) => 100 * (0.4 + 0.6 * c01(n.sleep / 50)) * (0.5 + 0.5 * c01(n.food / 35)) * (0.5 + 0.5 * c01(n.health / 50));

/** ctx: { effort, indoors, nearFire, wading, sheltered, sleeping, resting } */
export function playerTick(W, dt, ctx) {
  const S = W.S, p = S.player, n = p.needs, w = S.weather, h = dt / 60, K = S.options.needs, T = w.temp;
  const e = clamp(isNum(ctx.effort) ? ctx.effort : 0, 0, 1), sl = !!ctx.sleeping, inn = !!ctx.indoors || sl, stove = S.stove.left > 0;
  const noon = S.time.minute > 600 && S.time.minute < 1020;

  n.sleep += (sl ? 12.8 : -(5 + e * 0.8) * (0.55 + 0.45 * K)) * h;
  n.food -= (sl ? 1.6 : 2.9 + e * 1.4) * K * h;
  const heat = inn ? Math.max(0, T - 27) * 0.03 : Math.max(0, T - 24) * (noon && w.cloud < 0.6 ? 0.11 : 0.05);
  n.water -= (sl ? 1.4 : 3.6 + e * 3) * (1 + heat) * K * h;

  // ısı
  const fire = !!ctx.nearFire && (stove || !inn);
  let dw;
  if (fire || (inn && stove)) dw = sl ? 12 : 32;
  else {
    const Te = inn ? Math.max(3, T + 6) + (sl ? 6 : 1) : T + e * 7 - w.wind * (ctx.sheltered ? 0.6 : 2) - (ctx.sheltered ? 0 : w.rain * 5 + w.snowfall * 3 + w.storm * 2) - (ctx.wading ? 7 : 0);
    const lim = sl ? 16 : 12;
    dw = Te < lim ? -(lim - Te) * (sl ? 0.9 : 0.62) * K : Math.min(16, 2 + (Te - lim) * 1.3);
  }
  n.warmth += dw * h;

  // güç
  p.cap = staminaCap(n);
  const slow = n.food > 15 && n.water > 15 && n.warmth > 12 ? 1 : 0.4;
  let ds = sl ? 30 * slow : ctx.resting ? 34 * slow : e <= 0.25 ? (18 - e * 52) * slow : e <= 0.6 ? 5 - (e - 0.25) * 49 : -12 - (e - 0.6) * 45;
  if (ctx.wading) ds -= 4;
  if (ds < 0) ds *= S.options.stamina;
  n.stamina += ds * h;
  if (n.stamina > p.cap) n.stamina = Math.max(p.cap, n.stamina - 45 * h);

  // can
  let dh = 0;
  if (n.food <= 0) dh -= 3.2;
  if (n.water <= 0) dh -= 6;
  if (n.warmth <= 0) dh -= 6.5;
  if (n.sleep <= 0) dh -= 2.5;
  if (dh === 0 && n.food > 30 && n.water > 30 && n.warmth > 30 && n.sleep > 20) dh = sl ? 3 : 1.6;
  n.health += dh * (dh < 0 ? 0.6 + 0.4 * K : 1) * h;
  for (let i = 0; i < NEEDS.length; i++) { const k = NEEDS[i]; n[k] = n[k] < 0 ? 0 : n[k] > 100 ? 100 : n[k]; }

  if (S.stove.left > 0) { S.stove.left -= dt; if (S.stove.left <= 1e-6) { S.stove.left = 0; W.emit('stoveOut', {}); } }
  checkLow(W);
}
/** needLow (<25), needCritical (<10): histerezisli, tekrarsız. */
export function checkLow(W) {
  const { needs: n, low } = W.S.player;
  for (let i = 0; i < NEEDS.length; i++) {
    const k = NEEDS[i], v = n[k];
    if (v < 10) { if (low[k] < 2) { low[k] = 2; W.emit('needCritical', { need: k }); } }
    else if (v < 25) { if (low[k] < 1) { low[k] = 1; W.emit('needLow', { need: k }); } else if (low[k] === 2 && v > 18) low[k] = 1; }
    else if (v > 40) low[k] = 0;
  }
}

// ---- Eylemler --------------------------------------------------------------
const fishList = (S) => Object.keys(FISH).map((f) => 'fish_' + f).filter((f) => have(S, f) > 0).sort((a, b) => ITEMS[a].sell - ITEMS[b].sell);
function recipePlan(S, r) {
  let miss = null;
  for (const needs of [r.needs, r.alt]) {
    if (!needs) continue;
    const take = [];
    let bad = null;
    for (const id in needs) {
      if (id === 'fish') {
        let left = needs.fish;
        for (const f of fishList(S)) { const q = Math.min(left, have(S, f)); if (q > 0) { take.push([f, r2(q)]); left = r2(left - q); } if (left <= 0) break; }
        if (left > 0.001) bad = bad || 'fish';
      } else if (have(S, id) < needs[id]) bad = bad || id;
      else take.push([id, needs[id]]);
    }
    if (!bad) return { take };
    miss = miss || bad;
  }
  return { miss };
}
const GAIN = ['food', 'water', 'stamina', 'health', 'warmth'];
const FISHABLE = (p) => typeof p.fish === 'string' && Object.hasOwn(FISH, p.fish);

export const PLAYER_ACTS = {
  drinkWell: {
    check(W) { return W.S.player.needs.water > 97 ? 'full' : null; },
    run(W) { const n = W.S.player.needs, q = Math.min(45, 100 - n.water); n.water += q; checkLow(W); W.emit('drank', { qty: Math.round(q) }); return { water: n.water }; },
  },
  washUp: {
    // yıkanmak: 1 gün hayvanlara hastalık taşımayı azaltır; sıcakta serinletir, soğukta üşütür
    check(W) { return W.S.time.total - W.S.player.washed < 360 ? 'alreadyDone' : null; },
    run(W) {
      const S = W.S, n = S.player.needs, T = S.weather.temp;
      S.player.washed = S.time.total;
      n.stamina = Math.min(Math.max(n.stamina, S.player.cap), n.stamina + (T > 24 ? 8 : 3));
      if (T < 16) n.warmth = Math.max(0, n.warmth - 6);
      checkLow(W);
      return {};
    },
  },
  eat: {
    check(W, p) {
      const S = W.S;
      if (typeof p.item !== 'string' || !Object.hasOwn(ITEMS, p.item) || !ITEMS[p.item].eat) return 'invalid';
      if (have(S, p.item) < (ITEMS[p.item].unit ? 0.1 : 1)) return { reason: 'noItem', item: p.item };
      const e = ITEMS[p.item].eat, n = S.player.needs;
      if (n.food > 97 && !((e.water > 9 && n.water < 85) || (e.warmth && n.warmth < 70) || (e.health && n.health < 95))) return 'notHungry';
      return null;
    },
    run(W, p) {
      const S = W.S, e = ITEMS[p.item].eat, n = S.player.needs, q = Math.min(1, have(S, p.item)), out = { item: p.item, qty: q }, was = n.food;
      takeItem(S, p.item, q); S.stats.meals = (S.stats.meals || 0) + 1;
      for (const k of GAIN) if (e[k]) { n[k] = Math.min(100, n[k] + e[k] * q); out[k] = r2(e[k] * q); }
      checkLow(W);
      out.gain = Math.round(n.food - was); W.emit('ate', { item: p.item, qty: q, gain: out.gain });
      return out;
    },
  },
  cook: {
    check(W, p) {
      const S = W.S;
      if (typeof p.recipe !== 'string' || !Object.hasOwn(RECIPES, p.recipe)) return 'invalid';
      const r = RECIPES[p.recipe], plan = recipePlan(S, r);
      if (plan.miss) return { reason: 'noItem', item: plan.miss };
      if (r.wood && S.stove.left < r.minutes && have(S, 'wood') < r.wood) return 'noWood';
      return { info: plan };
    },
    run(W, p, { info }) {
      const S = W.S, r = RECIPES[p.recipe];
      for (const [id, q] of info.take) takeItem(S, id, q);
      let wood = 0;
      if (r.wood && S.stove.left < r.minutes) {                      // ocak yanıyorsa ayrıca odun gitmez
        wood = r.wood; takeItem(S, 'wood', wood);
        const was = S.stove.left > 0; S.stove.left = Math.min(STOVE_MAX, S.stove.left + WOOD_MIN);
        if (!was) W.emit('stoveLit', { minutes: S.stove.left });
      }
      const minutes = W.advance(r.minutes, { effort: 0.1, indoors: true, nearFire: true });
      if (S.player.alive && !W.fainted) { addItem(S, p.recipe, r.out); W.emit('cooked', { item: p.recipe, qty: r.out, minutes }); }
      return { item: p.recipe, qty: r.out, minutes, wood };
    },
  },
  light: {
    check(W) { const S = W.S; return S.stove.left > STOVE_MAX - WOOD_MIN ? 'full' : have(S, 'wood') < 1 ? 'noWood' : null; },
    run(W) { const S = W.S; takeItem(S, 'wood', 1); S.stove.left += WOOD_MIN; W.emit('stoveLit', { minutes: S.stove.left }); return { left: S.stove.left }; },
  },
  sleep: {
    check(W, p) {
      const S = W.S, m = S.time.minute, night = m >= 1200 || m < 300, hours = p.hours === undefined ? 8 : p.hours;
      if (!isNum(hours) || hours <= 0) return 'invalid';
      return S.player.needs.sleep > (night ? 97 : 85) ? 'notTired' : { info: { hours: clamp(hours, 0.5, 14) } };
    },
    run(W, p, { info }) {
      const S = W.S, n = S.player.needs, WATCH = ['food', 'water', 'warmth'], bad = {};
      for (const k of WATCH) bad[k] = n[k] < 6;
      const total = info.hours * 60;
      let done = 0, woke = null;
      while (done < total - 1e-6 && !woke) {
        done += W.advance(Math.min(10, total - done), { sleeping: true, indoors: true, sheltered: true });
        if (!S.player.alive || W.fainted) break;
        for (const k of WATCH) if (n[k] < 6 && !bad[k]) woke = k;      // soğuk/açlık/susuzluk uyandırır
        if (n.health < 12) woke = 'health';
      }
      if (S.player.alive && !W.fainted) W.emit('slept', { minutes: Math.round(done), hours: Math.round(done / 6) / 10, need: woke });
      return { minutes: Math.round(done), woke };
    },
  },
  rest: {
    check(W, p) {
      const S = W.S, min = p.minutes === undefined ? 60 : p.minutes;
      if (!isNum(min) || min <= 0) return 'invalid';
      return S.player.needs.stamina >= S.player.cap - 2 ? 'notTired' : { info: { minutes: clamp(min, 5, 240) } };
    },
    run(W, p, { info }) {
      const S = W.S, before = S.player.needs.stamina;
      const minutes = W.advance(info.minutes, { effort: 0, resting: true, sheltered: true, indoors: !!p.indoors });
      if (S.player.alive && !W.fainted) W.emit('rested', { minutes: Math.round(minutes) });
      return { minutes: Math.round(minutes), stamina: r2(S.player.needs.stamina - before) };
    },
  },
  sharpen: {
    check(W, p) {
      const S = W.S;
      if (typeof p.tool !== 'string' || !Object.hasOwn(TOOLS, p.tool) || !TOOLS[p.tool].wear) return 'invalid';
      return S.tools[p.tool].wear < 0.04 ? 'alreadyDone' : canWork(S, 1.5);
    },
    run(W, p) { work(W, 1.5); W.S.tools[p.tool].wear = 0; W.emit('toolSharpened', { tool: p.tool }); return { tool: p.tool }; },
  },
  addFish: {
    check(W, p) { return FISHABLE(p) && isNum(p.kg) && p.kg >= 0.01 && p.kg <= 25 ? null : 'invalid'; },
    run(W, p) {
      const S = W.S, item = 'fish_' + p.fish, kg = r2(p.kg);
      addItem(S, item, kg); S.stats.fish++; S.stats.fishKg = r2(S.stats.fishKg + kg);
      W.emit('fishCaught', { fish: p.fish, item, kg });
      return { item, kg };
    },
  },
  wearTool: {
    // rod: bir atış. Güç harcar, elde varsa 1 yem kurdu gider (payload.bait === false ise gitmez) -> { bait }
    check(W, p) {
      if (typeof p.tool !== 'string' || !Object.hasOwn(TOOLS, p.tool)) return 'invalid';
      return canWork(W.S, p.tool === 'rod' ? 1.6 : 0, p.tool);
    },
    run(W, p) {
      const S = W.S;
      if (p.tool !== 'rod') { wearTool(W, p.tool, 1); return { bait: false, wear: S.tools[p.tool].wear }; }
      work(W, 1.6, 'rod');
      const bait = p.bait !== false && have(S, 'bait') >= 1;
      if (bait) takeItem(S, 'bait', 1);
      return { bait, wear: S.tools.rod.wear };
    },
  },
};

