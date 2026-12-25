// Sim ortak yardımcıları. Saf JS. W = { S: durum, emit(type, alanlar), advance(dk, ctx) }.
import { ITEMS, TOOLS } from '../shared/data.js';

export const STEP = 10;            // çiftlik/hayvan/hava hedefi sabit adımı (oyun dakikası)
export const DAY = 1440;
export const DT = STEP / DAY;      // bir adım kaç gün
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const r1 = (v) => Math.round(v * 10) / 10;
export const r2 = (v) => Math.round(v * 100) / 100;
export const has = (o, k) => (typeof k === 'string' || typeof k === 'number') && Object.prototype.hasOwnProperty.call(o, k);

/** Durumu S.rng içinde tutan rastgele üreteç (kayıttan aynen sürer). */
export function rnd(S) {
  const a = (S.rng + 0x6d2b79f5) >>> 0;
  S.rng = a;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rr = (S, a, b) => a + (b - a) * rnd(S);
export function pick(S, weights) {
  let sum = 0;
  for (const k in weights) sum += weights[k];
  let r = rnd(S) * sum;
  let last = null;
  for (const k in weights) { if (weights[k] <= 0) continue; last = k; r -= weights[k]; if (r < 0) return k; }
  return last;
}

export const scaleOf = (S) => S.options.seasonDays / 7;
export const have = (S, id) => S.inv[id] || 0;
export function addItem(S, id, q) {
  const v = have(S, id) + q;
  S.inv[id] = ITEMS[id].unit ? r2(v) : Math.round(v);
}
export function takeItem(S, id, q) {
  const v = have(S, id) - q;
  const n = ITEMS[id].unit ? r2(v) : Math.round(v);
  if (n <= 0) delete S.inv[id]; else S.inv[id] = n;
}

// ---- Emek: güç harcama ve alet körelmesi --------------------------------
const hot = (S) => S.weather.temp > 31 && S.time.minute > 600 && S.time.minute < 1020;
export function costOf(S, base, tool) {
  const wear = tool ? S.tools[tool].wear : 0;
  return base * S.options.stamina * (1 + 0.7 * wear) * (hot(S) ? 1.2 : 1) * (S.player.needs.warmth < 20 ? 1.25 : 1);
}
/** Yapılabilir mi? null ya da red kodu. */
export function canWork(S, base, tool) {
  if (tool && TOOLS[tool].wear > 0 && S.tools[tool].wear >= 1) return 'toolBroken';
  return S.player.needs.stamina < costOf(S, base, tool) ? 'noStamina' : null;
}
export function work(W, base, tool) {
  const S = W.S, n = S.player.needs, c = costOf(S, base, tool);
  n.stamina = Math.max(0, n.stamina - c);
  n.food = Math.max(0, n.food - c * 0.07 * S.options.needs);
  n.water = Math.max(0, n.water - c * (hot(S) ? 0.28 : 0.12) * S.options.needs);
  if (tool) wearTool(W, tool, 1);
}
export function wearTool(W, tool, k) {
  const t = W.S.tools[tool], w = TOOLS[tool].wear * k;
  if (!w) return;
  const was = t.wear;
  t.wear = Math.min(1, t.wear + w);
  if (was < 0.6 && t.wear >= 0.6) W.emit('toolDull', { tool });
}
/** Alet keskinliğinin vuruş gücüne etkisi: 1 keskin .. 0.5 kör */
export const edge = (S, tool) => 1 - 0.5 * S.tools[tool].wear;
