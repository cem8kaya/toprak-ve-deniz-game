// Toprak ve Deniz: simülasyon çekirdeği. Saf JS, deterministik; tüm durum sim.state içindedir.
import { ITEMS, TOOL_IDS, DEFAULT_OPTIONS, DIFFICULTIES, HARDSHIPS, CROPS, FRUIT_TREES, ANIMALS } from '../shared/data.js';
import { STEP, DAY, clamp, isNum } from './core.js';
import { initWeather, smoothWeather, weatherStep, weatherDay, calendar } from './weather.js';
import { initFarm, farmStep, FARM_ACTS } from './farm.js';
import { initAnimals, animalStep, findAnimal, ANIMAL_ACTS } from './animals.js';
import { initMarket, marketStep, marketDay, price, animalSell, animalBuy, MARKET_ACTS } from './market.js';
import { initPlayer, playerTick, checkLow, staminaCap, PLAYER_ACTS } from './player.js';

export const ACTS = { ...FARM_ACTS, ...ANIMAL_ACTS, ...MARKET_ACTS, ...PLAYER_ACTS };
const VERSION = 1, MAX_EVENTS = 600, START_MIN = 390;                   // 06:30
const NO_CTX = Object.freeze({});

// ---- Seçenekler ------------------------------------------------------------
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const range = (v, a, b, d) => (isNum(v) ? clamp(v, a, b) : d);
export function normalizeOptions(o) {
  o = o && typeof o === 'object' ? o : {};
  const difficulty = Object.hasOwn(DIFFICULTIES, String(o.difficulty)) ? String(o.difficulty) : 'normal', D = DIFFICULTIES[difficulty], B = DEFAULT_OPTIONS, hardships = {};
  for (const k in HARDSHIPS) hardships[k] = Math.round(range(o.hardships ? o.hardships[k] : undefined, 0, 3, D.hardships[k]));
  return {
    farmName: typeof o.farmName === 'string' && o.farmName.trim() ? o.farmName.trim().slice(0, 40) : B.farmName, difficulty, hardships,
    needs: range(o.needs, 0.2, 3, D.needs), stamina: range(o.stamina, 0.2, 3, D.stamina), prices: range(o.prices, 0.3, 2, D.prices),
    money: Math.round(range(o.money, 0, 1e6, D.money)), permadeath: typeof o.permadeath === 'boolean' ? o.permadeath : D.permadeath,
    startSeason: Math.round(range(o.startSeason, 0, 3, B.startSeason)), seasonDays: oneOf(o.seasonDays, [5, 7, 14], B.seasonDays),
    dayMinutes: oneOf(o.dayMinutes, [8, 14, 24], B.dayMinutes), startAnimals: oneOf(o.startAnimals, ['none', 'few', 'herd'], B.startAnimals),
    look: Math.round(range(o.look, 0, 3, B.look)), seed: Math.round(range(o.seed, 0, 4294967295, B.seed)),
  };
}

const START_SEEDS = [{ carrot: 6, wheat: 6 }, { pepper: 5, wheat: 6 }, { onion: 6, carrot: 5 }, { onion: 6, cabbage: 3 }];
function freshState(options, seed) {
  const S = { v: VERSION, options, seed, rng: (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ 0x2545f491) >>> 0 };
  const c = { season: options.startSeason, dayOfSeason: 1, year: 1 };
  S.time = { total: START_MIN, day: 1, minute: START_MIN, season: c.season, dayOfSeason: 1, year: 1 };
  S.acc = 0;                                                             // sabit adıma kadar biriken dakika
  initPlayer(S);
  S.inv = { bread: 3, wood: options.startSeason === 3 ? 8 : 4, bait: 4 };
  for (const k in START_SEEDS[options.startSeason]) S.inv['seed_' + k] = START_SEEDS[options.startSeason][k];
  if (options.startAnimals !== 'none') { S.inv.hay = options.startAnimals === 'herd' ? 24 : 12; S.inv.grain = options.startAnimals === 'herd' ? 14 : 8; }
  S.tools = {};
  for (const id of TOOL_IDS) S.tools[id] = id === 'can' ? { wear: 0, water: 0 } : { wear: 0 };
  S.stats = { earned: 0, spent: 0, harvested: 0, fish: 0, fishKg: 0, eggs: 0, milk: 0, wood: 0, days: 0, collapses: 0, lost: 0, tilled: 0, fed: 0, meals: 0 };
  S.dayStart = { ...S.stats };                                           // gün başındaki sayaçlar: "bugün" özeti
  initWeather(S); initFarm(S); initAnimals(S); initMarket(S);
  return S;
}

// ---- Sim nesnesi -------------------------------------------------------------
function build(S) {
  let queue = [];
  const W = {
    S, fainted: false,
    emit(type, f) { if (queue.length >= MAX_EVENTS) queue.shift(); queue.push({ type, ...f }); },
    advance,
  };

  /** Sabit adım (10 dk): takvim, hava, tarla, hayvan, pazar. Kare hızından bağımsız. */
  function step() {
    const t = S.time;
    t.total = Math.round(t.total / STEP) * STEP;
    t.minute = t.total % DAY;
    const day = Math.floor(t.total / DAY) + 1;
    if (day !== t.day) { t.day = day; S.stats.days = day - 1; S.dayStart = { ...S.stats }; weatherDay(W); marketDay(W); }
    weatherStep(W); farmStep(W); animalStep(W); marketStep(W);
  }
  /** Zamanı ilerletir; bayılma/ölümde keser. Geçen dakikayı döndürür. */
  function advance(min, ctx, skipPlayer) {
    let left = min;
    while (left > 1e-9) {
      const dt = Math.min(left, STEP - S.acc);
      S.time.total += dt; S.time.minute = S.time.total % DAY; S.acc += dt; left -= dt;
      smoothWeather(S, dt);
      if (!skipPlayer) playerTick(W, dt, ctx);
      if (S.acc >= STEP - 1e-7) { S.acc = 0; step(); }
      if (!skipPlayer && S.player.needs.health <= 0) { faint(); break; }
    }
    return min - Math.max(0, left);
  }
  function faint() {
    const p = S.player;
    W.fainted = true;
    if (S.options.permadeath) { p.alive = false; p.needs.health = 0; W.emit('died', { day: S.time.day }); return; }
    const money = Math.floor(p.money * 0.15);
    p.money -= money; S.stats.collapses++;
    let minutes = (START_MIN - S.time.minute + DAY) % DAY;                 // ertesi sabah 06:30
    if (minutes < 180) minutes += DAY;
    p.needs = { health: 45, stamina: 55, sleep: 75, food: 50, water: 55, warmth: 65 };
    p.low = { health: 0, stamina: 0, sleep: 0, food: 0, water: 0, warmth: 0 };
    p.cap = staminaCap(p.needs);
    advance(minutes, NO_CTX, true);                                     // çiftlik ertesi sabaha dek kendi başına
    S.stove.left = 0;
    W.emit('collapsed', { money, minutes: Math.round(minutes), day: S.time.day });
  }

  function check(type, payload) {
    if (typeof type !== 'string' || !Object.hasOwn(ACTS, type)) return { reason: 'invalid' };
    if (!S.player.alive) return { reason: 'dead' };
    if (payload !== undefined && payload !== null && (typeof payload !== 'object' || Array.isArray(payload))) return { reason: 'invalid' };
    const r = ACTS[type].check(W, payload || NO_CTX);
    return typeof r === 'string' ? { reason: r } : r || NO_CTX;
  }
  const fail = (c) => (c.item ? { ok: false, reason: c.reason, item: c.item } : { ok: false, reason: c.reason });

  return {
    state: S,
    tick(min, ctx) {
      if (!isNum(min) || min <= 0 || !S.player.alive) return;
      W.fainted = false;
      advance(Math.min(min, DAY * 60), ctx && typeof ctx === 'object' ? ctx : NO_CTX);
    },
    act(type, payload) {
      const c = check(type, payload);
      if (c.reason) return fail(c);
      W.fainted = false;
      const out = ACTS[type].run(W, payload || NO_CTX, c);
      if (S.player.alive) { S.player.cap = staminaCap(S.player.needs); checkLow(W); }
      return W.fainted ? { ok: true, ...out, [S.player.alive ? 'collapsed' : 'died']: true } : { ok: true, ...out };
    },
    can(type, payload) {
      const c = check(type, payload);
      return c.reason ? fail(c) : { ok: true, ...(c.info || NO_CTX) };
    },
    drain() { const q = queue; queue = []; return q; },
    price: (item, qty = 1, side = 'sell') => price(S, item, qty, side),
    /** id -> satış fiyatı; { kind, young } -> alış fiyatı. Geçersizse null. */
    animalPrice(a) {
      if (a && typeof a === 'object') return Object.hasOwn(ANIMALS, String(a.kind)) ? animalBuy(S, a.kind, !!a.young) : null;
      const x = findAnimal(S, a);
      return x ? animalSell(S, x) : null;
    },
    serialize: () => JSON.stringify(S),
  };
}

export function createSim(options, seed) {
  const o = normalizeOptions(options);
  if (isNum(seed)) o.seed = Math.round(clamp(Math.abs(seed), 0, 4294967295));
  return build(freshState(o, o.seed));
}

// ---- Kayıt -------------------------------------------------------------------
/** Şablona göre denetler; eksik alanı tamamlar, tür bozuksa false döner. */
function fit(x, tpl) {
  for (const k in tpl) {
    const t = tpl[k], v = x[k];
    if (v === undefined) { if (t !== null && typeof t === 'object') return false; x[k] = t; continue; }
    if (t === null) continue;
    if (typeof t === 'number') { if (!isNum(v)) return false; }
    else if (typeof t !== 'object') { if (typeof v !== typeof t) return false; }
    else if (!v || typeof v !== 'object' || Array.isArray(v) !== Array.isArray(t) || (!Array.isArray(t) && !fit(v, t))) return false;
  }
  return true;
}
const finite = (v) => (typeof v === 'number' ? Number.isFinite(v) : !v || typeof v !== 'object' || Object.values(v).every(finite));
const TILE = { s: '', m: 0, n: 0, h: 0, w: 0, cover: false, crop: null, t: 0 }, CROP = { id: '', g: 0, hp: 0, pest: 0, dead: false, ripe: false, cuts: 0, wilt: false, over: 0 };
const TREE = { kind: '', age: 0, grown: false, hp: 0, m: 0, fruit: 0, ripe: false }, WOOD = { hp: 0, regrow: 0, size: 1 };
const BEAST = { id: '', kind: '', sex: '', name: '', age: 0, young: false, kg: 0, food: 0, water: 0, health: 0, happy: 0, sick: false, milk: 0, pregnant: 0, petAt: -999 };
const PLAN = { day: 0, type: '', tmin: 0, tmax: 0, a: 0, b: 0, p: 0, frostNight: false };

/** Kayıttan sim kurar; bozuk/uyumsuz kayıtta null. */
/** Eski sürüm kayıtlarına sonradan eklenen alanları tamamlar (v2: gün özeti ve görev sayaçları, v3: öğün sayacı). */
function migrate(x) {
  const st = x.stats; if (!st || typeof st !== 'object') return;
  const seen = (x.time?.day || 1) > 1 ? 1 : 0;
  if (st.tilled === undefined) st.tilled = seen; if (st.fed === undefined) st.fed = seen; if (st.meals === undefined) st.meals = seen;
  x.dayStart = { ...st, ...(x.dayStart || {}) };
}
export function loadSim(json) {
  try {
    const x = JSON.parse(typeof json === 'string' ? json : JSON.stringify(json));
    if (!x || typeof x !== 'object' || x.v !== VERSION || !x.options || !finite(x)) return null;
    migrate(x);
    x.options = { ...normalizeOptions(x.options), money: isNum(x.options.money) ? x.options.money : 0 };
    const tpl = freshState(normalizeOptions(x.options), 1);
    tpl.inv = {};
    const inv = x.inv, arrays = { tiles: TILE, orchard: TREE, woods: WOOD, animals: BEAST };
    if (!fit(x, tpl)) return null;
    for (const k in inv) if (!Object.hasOwn(ITEMS, k) || !isNum(inv[k]) || inv[k] < 0) return null;
    for (const k in arrays) {
      if (k !== 'animals' && x[k].length !== tpl[k].length) return null;
      for (const e of x[k]) { if (e === null && k === 'orchard') continue; if (!e || typeof e !== 'object' || !fit(e, arrays[k])) return null; }
    }
    for (const t of x.tiles) if ((t.s !== 'wild' && t.s !== 'tilled') || (t.crop && (!fit(t.crop, CROP) || !Object.hasOwn(CROPS, t.crop.id)))) return null;
    for (const o of x.orchard) if (o && !Object.hasOwn(FRUIT_TREES, o.kind)) return null;
    for (const a of x.animals) if (!Object.hasOwn(ANIMALS, a.kind)) return null;
    if (x.wx.drought && !fit(x.wx.drought, { from: 0, to: 0, sev: 0 })) return null;
    if (x.wx.plan.length !== 4 || !x.wx.plan.every((p) => p && fit(p, PLAN)) || x.weather.forecast.length !== 3) return null;
    if (calendar(x, x.time.day).season !== x.time.season) return null;
    return build(x);
  } catch { return null; }
}
