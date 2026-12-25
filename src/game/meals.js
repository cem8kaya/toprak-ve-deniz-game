// Hızlı yemek seçimi (saf). Ne yenmeli: açığı en iyi kapatan, israf etmeyen, pişmişi çiğden önce tutan.
import { ITEMS } from '../shared/data.js';

/** Bir lokmanın süresi ve toplam yeme süresi (sn): atıştırmalık kısa, pişmiş yemek uzun. */
export function mealTime(item) {
  const f = ITEMS[item]?.eat?.food || 0, bites = f >= 40 ? 4 : f >= 20 ? 3 : 2;
  return { bite: 0.95, bites, total: bites * 0.95 };
}
const have = (s, id) => (s.inv[id] || 0) >= (ITEMS[id].unit ? 0.1 : 1);

/** Çantadaki en uygun yiyecek ya da null. Süt ancak başka bir şey yoksa önerilir (peynir için saklanır). */
export function bestFood(s) {
  const gap = 100 - s.player.needs.food; let best = null, top = -1e9;
  for (const id in s.inv) {
    const e = ITEMS[id]?.eat; if (!e?.food || !have(s, id)) continue;
    const waste = Math.max(0, e.food - gap - 6), score = Math.min(e.food, gap) - waste * 1.5 + (ITEMS[id].cat === 'food' ? 6 : 0) - (ITEMS[id].sell || 0) * 0.12 - (id === 'milk' ? 60 : 0);
    if (score > top) { top = score; best = id; }
  }
  return best;
}
/** Çantadaki en uygun içecek (süt, sulu meyve) ya da null */
export function bestDrink(s) {
  let best = null, top = 0;
  for (const id in s.inv) { const w = ITEMS[id]?.eat?.water || 0; if (w > 6 && have(s, id) && w > top) { top = w; best = id; } }
  return best;
}
/** En acil bedensel ihtiyaç: { need:'food'|'water', item|null } | null */
export function urge(s) {
  const n = s.player.needs, f = n.food < 50 ? n.food : 999, w = n.water < 45 ? n.water : 999;
  if (f === 999 && w === 999) return null;
  return f <= w ? { need: 'food', item: bestFood(s) } : { need: 'water', item: bestDrink(s) };
}
