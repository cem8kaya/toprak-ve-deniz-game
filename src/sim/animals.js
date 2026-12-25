// Keçi ve tavuk: beslenme, temizlik, süt, yumurta, besicilik, yavrulama, hastalık.
import { ANIMALS } from '../shared/data.js';
import { STEP, DT, c01, clamp, rnd, rr, r1, r2, have, addItem, takeItem, canWork, work, isNum } from './core.js';

const NAMES = {
  goat: { f: ['Pamuk', 'Ceylan', 'Nazlı', 'Karagöz', 'Benekli', 'Sürmeli', 'Papatya', 'Boncuk', 'Kınalı', 'Fındık', 'Yıldız', 'Zeytin', 'Sakız', 'Menekşe', 'Çakıl', 'Elif Kız'], m: ['Yiğit', 'Poyraz', 'Duman', 'Bozkır', 'Şimşek', 'Kara Teke', 'Efe', 'Koçak', 'Toros', 'Çınar'] },
  chicken: { f: ['Gıdı', 'Çilli', 'Sarı', 'Tombul', 'Paçalı', 'Ponpon', 'Safran', 'İnci', 'Minnoş', 'Kumru', 'Leblebi', 'Karabiber', 'Mercan', 'Susam', 'Bulut', 'Tarçın', 'Lokum', 'Kestane', 'Limon', 'Yonca'], m: ['Paşa', 'İbik', 'Çavuş', 'Kızıl', 'Borazan', 'Sultan', 'Horoz Efendi'] },
};
export const FEEDS = { goat: ['hay', 'grain', 'wheat'], chicken: ['grain', 'wheat'] };
const QUAL = { hay: 0.62, grain: 1, wheat: 0.9 };
const EAT = { goat: 2, chicken: 0.32 }, DRINK = { goat: 2.4, chicken: 0.3 };      // günlük yem ve su birimi
const DIRT = { goat: 0.05, chicken: 0.014 };
const WATER_CAP = { goat: 30, chicken: 12 };
const GRAZE = [0.4, 0.15, 0.3, 0];                                              // ağıldaki ot, mevsime göre
export const PREGNANT_DAYS = 6;

export function newAnimal(S, kind, sex, young, o = {}) {
  const A = ANIMALS[kind], used = new Set(S.animals.map((a) => a.name)), list = NAMES[kind][sex];
  const start = Math.floor(rnd(S) * list.length);
  let name = null;
  for (let r = 0; !name; r++) for (let i = 0; i < list.length && !name; i++) { const n = list[(start + i) % list.length] + (r ? ' ' + (r + 1) : ''); if (!used.has(n)) name = n; }
  const kg = young ? (o.newborn ? A.birthKg : A.birthKg + (A.adultKg - A.birthKg) * rr(S, 0.1, 0.16)) : A.adultKg * rr(S, 0.72, 0.8);
  const a = { id: (kind === 'goat' ? 'g' : 'c') + S.nextId++, kind, sex, name, age: young ? (o.newborn ? 0 : 2) : A.matureDays + Math.floor(rnd(S) * 12), young: !!young,
    kg: r2(kg), food: 80, water: 80, health: 90, happy: 60, sick: false, milk: kind === 'goat' && sex === 'f' && !young ? r1(rr(S, 0.3, 0.8)) : 0, pregnant: 0, petAt: -999 };
  S.animals.push(a);
  return a;
}

export function initAnimals(S) {
  S.nextId = 1;
  S.animals = [];
  const pen = (cap, wcap) => ({ feed: 0, water: 0, dirt: 0.1, cap, wcap, q: 0.62, low: 0 });
  S.pens = { goat: pen(30, WATER_CAP.goat), chicken: { ...pen(16, WATER_CAP.chicken), q: 1, eggs: 0 } };
  const n = { none: [0, 0, 0, 0], few: [2, 0, 4, 0], herd: [4, 1, 9, 1] }[S.options.startAnimals];
  for (let i = 0; i < n[0]; i++) newAnimal(S, 'goat', 'f', false);
  for (let i = 0; i < n[1]; i++) newAnimal(S, 'goat', 'm', false);
  for (let i = 0; i < n[2]; i++) newAnimal(S, 'chicken', 'f', false);
  for (let i = 0; i < n[3]; i++) newAnimal(S, 'chicken', 'm', false);
  if (n[0]) { S.pens.goat.feed = 2 * n[0]; S.pens.goat.water = 12; S.pens.chicken.feed = 3; S.pens.chicken.water = 6; }
}

export function animalStep(W) {
  const S = W.S, w = S.weather, T = w.temp, se = S.time.season, H = S.options.hardships, hour = S.time.minute / 60;
  const thirst = 1 + Math.max(0, T - 22) * 0.05, cold = Math.max(0, -T), snow = w.ground.snow;
  const count = { goat: 0, chicken: 0 }, sick = { goat: 0, chicken: 0 };
  let buck = false, cock = false, eggs = 0;
  for (const a of S.animals) {
    count[a.kind]++;
    if (a.sick) sick[a.kind]++;
    if (a.sex === 'm' && !a.young && !a.sick) { if (a.kind === 'goat') buck = true; else cock = true; }
  }
  const washed = S.time.total - S.player.washed < 1440 ? 0.7 : 1;
  const dead = [];
  for (const kind in S.pens) {
    const p = S.pens[kind];
    if (count[kind]) p.dirt = c01(p.dirt + count[kind] * DIRT[kind] * DT * (1 + w.ground.wet * 0.4));
    if (w.rain > 0.1) p.water = Math.min(p.wcap, p.water + w.rain * 0.12);
    if (T < -3 && H.frost) p.water = Math.max(0, p.water - 0.02 * H.frost);                  // yalak donar
  }
  for (const a of S.animals) {
    const A = ANIMALS[a.kind], p = S.pens[a.kind], size = a.young ? 0.35 + 0.5 * Math.min(1, a.age / A.matureDays) : 1;
    a.age += DT;
    // acıkma ve yemlikten yeme (1 birim yem = 100/EAT puan)
    const chill = 1 + (H.frost ? 0.03 * cold * H.frost : 0);
    const graze = a.kind === 'goat' ? GRAZE[se] * (1 - snow) * (1 - 0.6 * w.ground.dry) : 0.25 * (1 - snow) * (se < 3 ? 1 : 0.3);
    a.food -= 62 * DT * chill * (a.food < 70 ? 1 - graze : 1);
    a.water -= 80 * DT * thirst;
    if (a.food < 88 && p.feed > 0) {
      const u = Math.min(p.feed, (EAT[a.kind] / 62) * size * Math.min(12, 92 - a.food));
      a.food += (u * 62) / (EAT[a.kind] * size); p.feed = Math.max(0, p.feed - u);
    }
    if (a.water < 88 && p.water > 0) {
      const u = Math.min(p.water, (DRINK[a.kind] / 80) * size * Math.min(16, 92 - a.water));
      a.water += (u * 80) / (DRINK[a.kind] * size); p.water = Math.max(0, p.water - u);
    }
    a.food = clamp(a.food, 0, 100); a.water = clamp(a.water, 0, 100);
    const fed = a.food / 100, wet = a.water / 100;

    // hastalık
    if (H.disease && !a.sick && S.time.day > 2) {
      const risk = H.disease * (0.0015 + 0.05 * p.dirt * p.dirt + (a.food < 20 ? 0.04 : 0) + (a.water < 20 ? 0.04 : 0) + 0.008 * w.ground.wet + 0.035 * S.hardship.disease + (sick[a.kind] ? 0.04 : 0) + 0.01 * S.hardship.frost) * (a.young ? 1.4 : 1) * washed;
      if (rnd(S) < risk * DT) { a.sick = true; W.emit('animalSick', { id: a.id, name: a.name, kind: a.kind }); }
    }
    let dh = 0;
    if (a.food <= 0.5) dh -= 16;
    if (a.water <= 0.5) dh -= 28;
    if (a.sick) dh -= 5 + 4 * H.disease;
    if (H.frost && cold > 1) dh -= (cold - 1) * 0.8 * H.frost * (a.food > 50 ? 0.25 : 1) * (a.young ? 1.6 : 1);
    if (p.dirt > 0.85) dh -= 4;
    if (dh === 0 && a.food > 35 && a.water > 35) dh = 12;
    else if (a.sick && a.food > 50 && p.dirt < 0.4 && rnd(S) < 0.12 * DT) { a.sick = false; W.emit('animalTreated', { id: a.id, name: a.name, kind: a.kind, self: true }); }
    a.health = clamp(a.health + dh * DT, 0, 100);
    if (a.health <= 0) { dead.push(a); continue; }
    const goal = clamp(45 * Math.min(1, fed * 1.6) + 20 * Math.min(1, wet * 1.6) + 25 * (1 - p.dirt) - (a.sick ? 30 : 0) - w.storm * 10, 0, 100);
    a.happy = clamp(a.happy + (goal - a.happy) * 0.55 * DT, 0, 100);

    // kilo: iyi besiyle artar, açken düşer
    const q = p.q * (0.6 + 0.4 * (a.happy / 100)) * (a.sick ? 0.2 : 1);
    if (a.food > 30) {
      const g = a.kind === 'goat' ? (a.young ? 3 : 1.8) : a.young ? 0.26 : 0.075;
      const lim = a.young ? A.adultKg * 0.95 : A.maxKg;
      a.kg = Math.min(A.maxKg, a.kg + g * q * Math.min(1, fed * 1.25) * Math.max(0, 1 - Math.pow(a.kg / lim, 5)) * DT);
    } else a.kg = Math.max(A.birthKg, a.kg - (a.kind === 'goat' ? 1.3 : 0.06) * (1 - fed / 0.3) * DT);

    if (a.young) {
      if (a.age >= A.matureDays) { a.young = false; W.emit('animalGrown', { id: a.id, name: a.name, kind: a.kind }); }
      continue;
    }
    const care = (0.35 + 0.65 * Math.min(1, fed * 1.5)) * (0.5 + 0.5 * wet) * (0.55 + 0.5 * (a.happy / 100)) * (a.health / 100) * (a.sick ? 0.2 : 1);
    if (a.kind === 'goat' && a.sex === 'f') {
      a.milk = Math.min(2.8, a.milk + 2.35 * care * (0.86 + 0.14 * p.q) * (se === 3 ? 0.8 : 1) * (a.pregnant > 0 && a.pregnant < 2 ? 0.4 : 1) * DT);
      if (a.pregnant > 0) {
        a.pregnant = Math.max(0, a.pregnant - DT);
        if (a.pregnant <= 1e-9) {
          a.pregnant = 0;
          for (let k = rnd(S) < 0.3 ? 2 : 1; k > 0 && S.animals.length && countKind(S, 'goat') < A.max; k--) born(W, 'goat', a);
          a.food = Math.max(10, a.food - 20); a.kg = Math.max(A.adultKg * 0.6, a.kg - 3);
        }
      } else if (buck && a.food > 45 && a.health > 60 && a.happy > 42 && count.goat < A.max && rnd(S) < 0.16 * DT) a.pregnant = PREGNANT_DAYS;
    }
    if (a.kind === 'chicken' && a.sex === 'f') {
      const p2 = 0.85 * care * [1.05, 1, 0.9, 0.5][se];
      if (hour >= 6 && hour < 13 && rnd(S) < p2 / 42) eggs++;                      // 42 adım = 7 saat
    }
  }
  if (eggs) { S.pens.chicken.eggs = Math.min(40, S.pens.chicken.eggs + eggs); W.emit('eggLaid', { pen: 'chicken', qty: eggs }); }
  // horoz varsa kuluçka: altında bırakılan yumurtadan civciv
  if (cock && S.pens.chicken.eggs > 0 && T > 6 && hour >= 9 && hour < 10 && count.chicken < ANIMALS.chicken.max) {
    let happy = 0, n = 0;
    for (const a of S.animals) if (a.kind === 'chicken' && a.sex === 'f' && !a.young) { happy += a.happy; n++; }
    if (n && happy / n > 45 && rnd(S) < [0.36, 0.28, 0.16, 0.04][se] / 6) {
      for (let k = 1 + Math.floor(rnd(S) * 3); k > 0 && S.pens.chicken.eggs > 0 && countKind(S, 'chicken') < ANIMALS.chicken.max; k--) { S.pens.chicken.eggs--; born(W, 'chicken'); }
    }
  }
  for (const a of dead) {
    S.animals.splice(S.animals.indexOf(a), 1);
    W.emit('animalDied', { id: a.id, name: a.name, kind: a.kind, cause: a.sick ? 'sick' : a.water <= 0.5 ? 'water' : a.food <= 0.5 ? 'food' : 'cold' });
    S.stats.lost++;
  }
  // ağıl başına tek uyarı (hayvan başına değil), histerezisli
  for (const kind in S.pens) {
    const p = S.pens[kind];
    let f = 100, wt = 100, who = null;
    for (const a of S.animals) if (a.kind === kind) { if (Math.min(a.food, a.water) < Math.min(f, wt)) who = a; f = Math.min(f, a.food); wt = Math.min(wt, a.water); }
    const low = Math.min(f, wt);
    if (who && low < 25 && !p.low) { p.low = 1; W.emit('animalHungry', { pen: kind, kind, id: who.id, name: who.name, need: wt < f ? 'water' : 'food' }); }
    else if (p.low && low > 45) p.low = 0;
  }
}
const countKind = (S, kind) => S.animals.reduce((n, a) => n + (a.kind === kind), 0);
function born(W, kind, mother) {
  const a = newAnimal(W.S, kind, rnd(W.S) < 0.55 ? 'f' : 'm', true, { newborn: true });
  W.emit('animalBorn', { id: a.id, name: a.name, kind, sex: a.sex, mother: mother ? mother.id : null });
}

// ---- Eylemler --------------------------------------------------------------
const penOf = (S, p) => (p.pen === 'goat' || p.pen === 'chicken' ? S.pens[p.pen] : null);
export const findAnimal = (S, id) => (typeof id === 'string' || typeof id === 'number' ? S.animals.find((a) => a.id === String(id)) || null : null);

function feedPlan(S, p) {
  const pen = S.pens[p.pen], list = FEEDS[p.pen];
  if (p.item !== undefined && !list.includes(p.item)) return { reason: 'invalid' };
  const item = p.item !== undefined ? p.item : list.find((i) => have(S, i) >= 1) || list[0];
  if (have(S, item) < 1) return { reason: 'noItem', item };
  const room = Math.floor(pen.cap - pen.feed);
  if (room < 1) return { reason: 'full' };
  const want = p.qty === undefined ? 4 : p.qty;                                 // bir yaba = 4 birim
  if (!isNum(want) || want < 1) return { reason: 'invalid' };
  return { item, qty: Math.floor(Math.min(want, have(S, item), room)) };
}

export const ANIMAL_ACTS = {
  feed: {
    check(W, p) {
      const S = W.S;
      if (!penOf(S, p)) return 'invalid';
      const f = feedPlan(S, p);
      return f.reason ? f : canWork(S, 0.8, 'fork') || { info: f };
    },
    run(W, p, c) {
      W.S.stats.fed = (W.S.stats.fed || 0) + 1;
      const S = W.S, pen = S.pens[p.pen], { item, qty } = c.info;
      work(W, 0.8, 'fork'); takeItem(S, item, qty);
      pen.q = (pen.q * pen.feed + QUAL[item] * qty) / (pen.feed + qty);
      pen.feed = Math.min(pen.cap, pen.feed + qty);
      W.emit('fed', { pen: p.pen, item, qty });
      return { item, qty };
    },
  },
  fillWater: {
    check(W, p) {
      const S = W.S, pen = penOf(S, p);
      if (!pen) return 'invalid';
      return pen.water > pen.wcap - 1 ? 'full' : S.tools.can.water < 0.5 ? 'noWater' : canWork(S, 1);
    },
    run(W, p) {
      const S = W.S, pen = S.pens[p.pen], can = S.tools.can, qty = r2(Math.min(can.water, pen.wcap - pen.water));
      work(W, 1);
      can.water = r2(Math.max(0, can.water - qty)); pen.water = Math.min(pen.wcap, pen.water + qty);
      W.emit('watersFilled', { pen: p.pen, qty });
      if (can.water < 0.01) { can.water = 0; W.emit('canEmpty', { tool: 'can' }); }
      return { qty, water: can.water };
    },
  },
  clean: {
    check(W, p) { const S = W.S, pen = penOf(S, p); return !pen ? 'invalid' : pen.dirt < 0.08 ? 'alreadyDone' : canWork(S, 3, 'fork'); },
    run(W, p) {
      const S = W.S, pen = S.pens[p.pen], take = Math.min(pen.dirt, 0.35);
      work(W, 3, 'fork');
      const raw = take * (p.pen === 'goat' ? 9 : 5), qty = Math.floor(raw) + (rnd(S) < raw % 1 ? 1 : 0);
      pen.dirt = pen.dirt - take < 0.02 ? 0 : pen.dirt - take;
      if (qty) addItem(S, 'manure', qty);
      const done = pen.dirt < 0.08;
      W.emit('cleaned', { pen: p.pen, item: 'manure', qty, done });
      return { done, progress: 1 - pen.dirt, item: 'manure', qty };
    },
  },
  collectEggs: {
    check(W) { const S = W.S; return S.pens.chicken.eggs > 0 ? canWork(S, 0.4) : countKind(S, 'chicken') ? 'nothing' : 'noAnimals'; },
    run(W) {
      const S = W.S, qty = S.pens.chicken.eggs;
      work(W, 0.4); S.pens.chicken.eggs = 0;
      addItem(S, 'egg', qty); S.stats.eggs += qty;
      W.emit('eggsCollected', { item: 'egg', qty });
      return { item: 'egg', qty };
    },
  },
  milk: {
    check(W, p) {
      const S = W.S, a = findAnimal(S, p.id);
      if (!a) return 'invalid';
      if (a.kind !== 'goat' || a.sex !== 'f') return 'nothing';
      return a.young ? 'tooYoung' : a.sick ? 'sick' : a.milk < 0.3 ? 'notReady' : canWork(S, 1.2);
    },
    run(W, p) {
      const S = W.S, a = findAnimal(S, p.id), qty = r1(Math.floor(a.milk * 10) / 10);
      work(W, 1.2);
      a.milk = Math.max(0, a.milk - qty); a.happy = Math.min(100, a.happy + 2);
      addItem(S, 'milk', qty); S.stats.milk = r2(S.stats.milk + qty);
      W.emit('milked', { id: a.id, name: a.name, item: 'milk', qty });
      return { item: 'milk', qty };
    },
  },
  pet: {
    check(W, p) { const S = W.S, a = findAnimal(S, p.id); return !a ? 'invalid' : S.time.total - a.petAt < 240 ? 'alreadyDone' : null; },
    run(W, p) {
      const a = findAnimal(W.S, p.id);
      a.petAt = W.S.time.total; a.happy = Math.min(100, a.happy + 9);
      W.emit('petted', { id: a.id, name: a.name, kind: a.kind });
      return { happy: a.happy };
    },
  },
  treat: {
    check(W, p) { const S = W.S, a = findAnimal(S, p.id); return !a ? 'invalid' : !a.sick ? 'nothing' : have(S, 'medicine') < 1 ? { reason: 'noItem', item: 'medicine' } : canWork(S, 0.5); },
    run(W, p) {
      const a = findAnimal(W.S, p.id);
      work(W, 0.5); takeItem(W.S, 'medicine', 1);
      a.sick = false; a.health = Math.min(100, a.health + 15);
      W.emit('animalTreated', { id: a.id, name: a.name, kind: a.kind });
      return { health: a.health };
    },
  },
};
