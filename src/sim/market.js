// Pazar: 07:00-18:00, arz-talep, mevsim dışı primi, haftalık pazar günü (+%20).
import { ITEMS, ANIMALS, CROPS, FRUIT_TREES } from '../shared/data.js';
import { rnd, clamp, have, addItem, takeItem, isNum, r2 } from './core.js';
import { findAnimal, newAnimal } from './animals.js';

const OPEN = 420, CLOSE = 1080;
const ELAST = 0.0016, ELAST_FISH = 0.0028;      // bir akçelik satışın fiyatı düşürme oranı
const ANIMAL_DROP = { goat: 0.09, chicken: 0.03 };

export function initMarket(S) {
  S.market = { open: false, fair: false, mult: {} };
  for (const id in ITEMS) if (ITEMS[id].sell) S.market.mult[id] = 1;
  for (const k in ANIMALS) S.market.mult[k] = 1;
  marketStep({ S });
}
export function marketStep(W) {
  const S = W.S, m = S.time.minute;
  S.market.open = m >= OPEN && m < CLOSE;
  S.market.fair = S.time.day % 7 === 0;
}
/** Gece: fiyatlar normale doğru toparlanır, küçük günlük oynama. */
export function marketDay(W) {
  const M = W.S.market.mult;
  for (const id in M) M[id] = clamp(M[id] + (1 - M[id]) * 0.2 + (rnd(W.S) - 0.5) * 0.06, 0.15, 1.25);
}
const seasonsOf = (id) => (CROPS[id] ? CROPS[id].seasons : FRUIT_TREES[id] ? FRUIT_TREES[id].fruitSeasons : null);
const buyMul = (S) => Math.max(1, 2 - S.options.prices);
/** Bir birimin o anki satış fiyatı (yuvarlanmamış). */
export function unitSell(S, id) {
  const se = seasonsOf(id);
  return ITEMS[id].sell * S.market.mult[id] * S.options.prices * (S.market.fair ? 1.2 : 1) * (se && !se.includes(S.time.season) ? 1.35 : 1);
}
const dropOf = (id) => Math.min(0.12, ITEMS[id].sell * (ITEMS[id].cat === 'fish' ? ELAST_FISH : ELAST));
export function sellTotal(S, id, qty) {
  const k = dropOf(id), sum = unitSell(S, id) * ((1 - Math.pow(1 - k, qty)) / k);
  return ITEMS[id].unit ? Math.floor(sum) : Math.max(1, Math.floor(sum + 1e-9));
}
export const buyTotal = (S, id, qty) => Math.ceil(ITEMS[id].buy * buyMul(S) * qty - 1e-9);

/** Toplam fiyat (akçe). Alınıp satılamıyorsa null. */
export function price(S, id, qty = 1, side = 'sell') {
  if (typeof id !== 'string' || !Object.hasOwn(ITEMS, id) || !isNum(qty) || qty <= 0) return null;
  if (side === 'buy') return ITEMS[id].buy ? buyTotal(S, id, qty) : null;
  return ITEMS[id].sell ? sellTotal(S, id, qty) : null;
}
export function animalSell(S, a) {
  const A = ANIMALS[a.kind];
  return Math.max(1, Math.floor(a.kg * A.pricePerKg * 0.92 * (0.3 + 0.7 * (a.health / 100)) * S.market.mult[a.kind] * S.options.prices * (S.market.fair ? 1.2 : 1)));
}
export const animalBuy = (S, kind, young) => Math.ceil((young ? ANIMALS[kind].buyYoung : ANIMALS[kind].buyAdult) * buyMul(S) * (S.market.fair ? 1.2 : 1));

const validSpec = (p) => p.kind !== undefined && Object.hasOwn(ANIMALS, p.kind) && (p.sex === undefined || p.sex === 'f' || p.sex === 'm');

export const MARKET_ACTS = {
  buy: {
    check(W, p) {
      const S = W.S, qty = p.qty === undefined ? 1 : p.qty;
      if (typeof p.item !== 'string' || !Object.hasOwn(ITEMS, p.item) || !ITEMS[p.item].buy || !Number.isInteger(qty) || qty < 1 || qty > 999) return 'invalid';
      if (!S.market.open) return 'marketClosed';
      const money = buyTotal(S, p.item, qty);
      return money > S.player.money ? 'noMoney' : { info: { item: p.item, qty, money } };
    },
    run(W, p, { info }) {
      const S = W.S;
      S.player.money -= info.money; S.stats.spent += info.money;
      addItem(S, info.item, info.qty);
      W.emit('bought', { ...info });
      return info;
    },
  },
  sell: {
    check(W, p) {
      const S = W.S;
      if (typeof p.item !== 'string' || !Object.hasOwn(ITEMS, p.item) || !ITEMS[p.item].sell) return 'invalid';
      const it = ITEMS[p.item], own = have(S, p.item);
      let qty = p.qty === undefined ? Math.min(1, own || 1) : p.qty;
      if (!isNum(qty) || qty <= 0) return 'invalid';
      if (it.unit) qty = r2(qty); else if (!Number.isInteger(qty)) return 'invalid';
      if (qty < 0.01) return 'invalid';
      if (!S.market.open) return 'marketClosed';
      if (own < qty - 1e-9) return { reason: 'noItem', item: p.item };
      return { info: { item: p.item, qty, money: sellTotal(S, p.item, qty) } };
    },
    run(W, p, { info }) {
      const S = W.S, M = S.market.mult;
      takeItem(S, info.item, info.qty);
      M[info.item] = Math.max(0.05, M[info.item] * Math.pow(1 - dropOf(info.item), info.qty));
      S.player.money += info.money; S.stats.earned += info.money;
      W.emit('sold', { ...info });
      return info;
    },
  },
  buyAnimal: {
    check(W, p) {
      const S = W.S;
      if (!validSpec(p)) return 'invalid';
      if (!S.market.open) return 'marketClosed';
      if (S.animals.filter((a) => a.kind === p.kind).length >= ANIMALS[p.kind].max) return 'full';
      const money = animalBuy(S, p.kind, !!p.young);
      return money > S.player.money ? 'noMoney' : { info: { kind: p.kind, money } };
    },
    run(W, p, { info }) {
      const S = W.S;
      S.player.money -= info.money; S.stats.spent += info.money;
      const a = newAnimal(S, p.kind, p.sex || 'f', !!p.young);
      W.emit('bought', { id: a.id, name: a.name, kind: a.kind, qty: 1, money: info.money });
      return { ...info, id: a.id, name: a.name };
    },
  },
  sellAnimal: {
    check(W, p) {
      const S = W.S, a = findAnimal(S, p.id);
      if (!a) return 'invalid';
      if (!S.market.open) return 'marketClosed';
      return a.sick ? 'sick' : { info: { id: a.id, name: a.name, kind: a.kind, kg: r2(a.kg), money: animalSell(S, a) } };
    },
    run(W, p, { info }) {
      const S = W.S, a = findAnimal(S, p.id);
      S.animals.splice(S.animals.indexOf(a), 1);
      S.market.mult[a.kind] *= 1 - ANIMAL_DROP[a.kind];
      S.player.money += info.money; S.stats.earned += info.money;
      W.emit('sold', { ...info, qty: 1 });
      return info;
    },
  },
};
