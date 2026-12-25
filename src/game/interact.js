// Bağlama göre eylem seçimi: oyuncunun önündeki karo/nesne + eldeki alet -> tek bir "yapılabilir iş".
// Saf mantık (THREE yok); sim.can() ile doğrular. Dönüş: { verb, type, payload, tool, anim, dur, sound, burst, x, z, target, … } | null
import {
  tileAt, tileCenter, FIELD, WELL, HOUSE, MARKET, WHETSTONE, CHEST, COMPOST, BENCH, GOAT_PEN, HEN_YARD, COOP, ORCHARD, CHOP_TREES,
  coastDist, onPier, pathMask, isFree, PIER,
} from '../shared/layout.js';

const near = (p, o, r) => Math.hypot(p.x - o.x, p.z - o.z) < r;
const inside = (p, r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ;
const has = (s, item, n = 1) => (s.inv[item] || 0) >= n;

// Her sim eyleminin gövde hareketi, süresi (sn), sesi ve parçacığı
export const MOVES = {
  till:       { tool: 'hoe',    anim: 'hoe',    dur: 1.15, sound: 'hoe',   burst: 'soil', repeat: true },
  weed:       { tool: 'hoe',    anim: 'hoe',    dur: 1.05, sound: 'hoe',   burst: 'leaf' },
  water:      { tool: 'can',    anim: 'water',  dur: 1.35, sound: 'pour',  burst: 'water', repeat: true },
  plant:      { tool: 'hand',   anim: 'plant',  dur: 1.25,  sound: 'plant', burst: 'dust', repeat: true },
  fertilize:  { tool: 'spade',  anim: 'dig',    dur: 1.4, sound: 'dig',   burst: 'soil' },
  harvest:    { tool: 'hand',   anim: 'pluck',  dur: 1.05,  sound: 'pluck', burst: 'leaf', repeat: true },
  reap:       { tool: 'sickle', anim: 'reap',   dur: 0.9, sound: 'reap',  burst: 'straw', repeat: true },
  clear:      { tool: 'sickle', anim: 'reap',   dur: 0.9, sound: 'reap',  burst: 'straw', repeat: true },
  soap:       { tool: 'can',    anim: 'water',  dur: 1.35, sound: 'pour',  burst: 'water' },
  cover:      { tool: 'hand',   anim: 'plant',  dur: 1.2,  sound: 'rustle' },
  uncover:    { tool: 'hand',   anim: 'pluck',  dur: 1.0,  sound: 'rustle' },
  plantTree:  { tool: 'spade',  anim: 'dig',    dur: 1.5,  sound: 'dig',   burst: 'soil' },
  waterTree:  { tool: 'can',    anim: 'water',  dur: 1.4,  sound: 'pour',  burst: 'water' },
  pickTree:   { tool: 'hand',   anim: 'pluck',  dur: 1.1,  sound: 'rustle', burst: 'leaf' },
  chop:       { tool: 'axe',    anim: 'chop',   dur: 1.15,  sound: 'chop',  burst: 'woodchip', repeat: true },
  digBait:    { tool: 'spade',  anim: 'dig',    dur: 1.4,  sound: 'dig',   burst: 'soil' },
  fillCan:    { tool: 'can',    anim: 'well',   dur: 1.3, loop: 2.6,  sound: 'well' },
  drinkWell:  { tool: 'hand',   anim: 'drink',  dur: 1.7,  sound: 'drink' },
  feed:       { tool: 'fork',   anim: 'fork',   dur: 1.3, sound: 'fork',  burst: 'straw' },
  fillWater:  { tool: 'can',    anim: 'pour',   dur: 1.5,  sound: 'pour',  burst: 'water' },
  clean:      { tool: 'fork',   anim: 'fork',   dur: 1.3, sound: 'fork',  burst: 'mud', repeat: true },
  collectEggs:{ tool: 'hand',   anim: 'pluck',  dur: 1.1,  sound: 'rustle', burst: 'feather' },
  milk:       { tool: 'hand',   anim: 'milk',   dur: 1.0, loop: 3.6,  sound: 'milk' },
  pet:        { tool: 'hand',   anim: 'pet',    dur: 1.7 },
  treat:      { tool: 'hand',   anim: 'feed',   dur: 1.3 },
  sharpen:    { tool: null,     anim: 'sharpen', dur: 0.9, loop: 2.6, sound: 'sharpen', burst: 'spark' },
  compost:    { tool: 'fork',   anim: 'fork',   dur: 1.3,  sound: 'fork',  burst: 'straw' },
};

/** g: { sim, tool, seed, pos:{x,z}, yaw, animals } */
export function findAction(g) {
  const { sim, tool, pos } = g, s = sim.state, fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
  const front = { x: pos.x + fx * 0.95, z: pos.z + fz * 0.95 };
  const can = (type, payload = {}) => sim.can(type, payload).ok;
  const mk = (type, payload, o = {}) => {
    const m = MOVES[o.move || type]; return { verb: o.verb || type, type, payload: payload || {}, ...m, x: front.x, z: front.z, ...o };
  };
  const open = (verb, panel, near_) => ({ verb, panel, near: near_ });

  // --- Tarla karosu
  let ti = tileAt(front.x, front.z); if (ti < 0) ti = tileAt(pos.x, pos.z);
  if (ti >= 0) {
    const t = s.tiles[ti], c = t.crop, ctr = tileCenter(ti), o = { x: ctr.x, z: ctr.z, target: { tile: ti } }, p = { tile: ti };
    const seedCrop = g.seed?.startsWith('seed_') ? g.seed.slice(5) : null;
    const byTool = () => {
      if (tool === 'hoe') { if (t.s === 'wild') return mk('till', p, { ...o, swings: 1 - t.h }); if (t.w > 0.08) return mk('weed', p, o); }
      if (tool === 'can') { if (t.m < 0.92 && t.s === 'tilled') return mk('water', p, { ...o, empty: (s.tools.can.water || 0) < 1 }); }
      if (tool === 'sickle') { if (c?.dead) return mk('clear', p, o); if (c?.ripe) return mk('harvest', p, { ...o, move: 'reap', item: c.id }); if (t.w > 0.2) return mk('weed', p, { ...o, move: 'reap', tool: 'sickle' }); }
      if (tool === 'spade') { if (t.s === 'tilled' && t.n < 0.9 && (has(s, 'compost') || has(s, 'manure'))) return mk('fertilize', p, o); if (t.s === 'wild') return mk('digBait', {}, { ...o }); }
      if (tool === 'hand') {
        if (c?.ripe) return mk('harvest', p, { ...o, move: c.id === 'wheat' ? 'reap' : 'harvest', item: c.id });
        if (c?.dead) return mk('clear', p, o);
        if (g.seed === 'cover' && !t.cover && has(s, 'cover') && c) return mk('cover', p, o);
        if (g.seed === 'cover' && t.cover) return mk('uncover', p, o);
        if (g.seed === 'soap' && c && c.pest > 0.02 && has(s, 'soap')) return mk('soap', p, o);
        if (t.s === 'tilled' && !c && seedCrop && has(s, g.seed)) return mk('plant', { tile: ti, crop: seedCrop }, { ...o, item: g.seed, bad: !sim.can('plant', { tile: ti, crop: seedCrop }).ok });
      }
      return null;
    };
    const smart = () => {
      if (c?.dead) return mk('clear', p, o);
      if (c?.ripe) return mk('harvest', p, { ...o, move: c.id === 'wheat' ? 'reap' : 'harvest', item: c.id });
      if (c && c.pest > 0.25 && has(s, 'soap')) return mk('soap', p, o);
      if (t.cover && s.weather.temp > 6) return mk('uncover', p, o);
      if (t.s === 'tilled' && t.w > 0.35) return mk('weed', p, o);
      if (t.s === 'tilled' && !c && seedCrop && has(s, g.seed) && can('plant', { tile: ti, crop: seedCrop })) return mk('plant', { tile: ti, crop: seedCrop }, { ...o, item: g.seed });
      if (c && t.m < 0.45) return mk('water', p, { ...o, empty: (s.tools.can.water || 0) < 1 });
      if (t.s === 'wild') return mk('till', p, { ...o, swings: 1 - t.h });
      return null;
    };
    const a = byTool() || smart();
    return a || { idle: true, target: { tile: ti } };
  }

  // --- Yemlik/yalak boşalmışken başındaki hayvandan önce gelir
  const tend = (low) => {
    let spare = null;                                       // yapılamayan (dolu, malzeme yok) ancak başka seçenek yoksa gösterilir
    for (const [pen, r] of [['goat', GOAT_PEN], ['chicken', HEN_YARD]]) {
      const pn = s.pens[pen]; if (!pn) continue;
      const item = pen === 'goat' && has(s, 'hay') ? 'hay' : 'grain', c = [];
      if (near(pos, r.trough, 2.1) && (!low || tool === 'fork' || pn.feed < pn.cap * 0.5)) c.push([r.trough, mk('feed', { pen, item }, { x: r.trough.x, z: r.trough.z, item })]);
      if (near(pos, r.water, 1.9) && (!low || tool === 'can' || pn.water < (pn.wcap || 30) * 0.5)) c.push([r.water, mk('fillWater', { pen }, { x: r.water.x, z: r.water.z })]);
      c.sort((q, w) => Math.hypot(front.x - q[0].x, front.z - q[0].z) - Math.hypot(front.x - w[0].x, front.z - w[0].z));
      for (const [, m] of c) { if (can(m.type, m.payload)) return m; spare ||= m; }
    }
    return low ? null : spare;
  };
  const urgent = tend(true); if (urgent) return urgent;
  // --- Hayvanlar
  const an = g.animals?.nearest(front.x, front.z, 1.7);
  if (an) {
    const a = s.animals.find((q) => q.id === an.id);
    if (a) {
      const o = { x: an.x, z: an.z, target: { animal: a.id }, arg: a.name };
      if (a.sick && has(s, 'medicine')) return mk('treat', { id: a.id }, o);
      if (a.kind === 'goat' && a.milk > 0.25 && can('milk', { id: a.id })) return mk('milk', { id: a.id }, o);
      if (tool !== 'fork' && tool !== 'can' && a.kind === 'goat') return mk('pet', { id: a.id }, o);
    }
  }
  // --- Ağıllar
  for (const [pen, r] of [['goat', GOAT_PEN], ['chicken', HEN_YARD]]) {
    const pn = s.pens[pen]; if (!pn) continue;
    if (pen === 'chicken' && near(pos, { x: COOP.door.x, z: COOP.door.z + 0.6 }, 2.0) && pn.eggs > 0) return mk('collectEggs', {}, { x: COOP.door.x, z: COOP.door.z });
    if (inside(pos, r) && pn.dirt > 0.08 && (tool === 'fork' || pn.dirt > 0.3)) return mk('clean', { pen });
  }
  const chore = tend(false); if (chore) return chore;
  // --- Meyve ağaçları
  for (let i = 0; i < ORCHARD.length; i++) if (near(pos, ORCHARD[i], 2.3)) {
    const t = s.orchard[i], o = { x: ORCHARD[i].x, z: ORCHARD[i].z, target: { slot: i } };
    if (!t) { const kind = g.seed?.startsWith('sapling_') ? g.seed.slice(8) : null; return kind && has(s, g.seed) ? mk('plantTree', { slot: i, kind }, { ...o, item: g.seed }) : { idle: true, ...o }; }
    if (t.ripe) return mk('pickTree', { slot: i }, { ...o, item: t.kind });
    if (t.m < 0.6 || tool === 'can') return mk('waterTree', { slot: i }, { ...o, empty: (s.tools.can.water || 0) < 1 });
  }
  // --- Orman
  for (let i = 0; i < CHOP_TREES.length; i++) if (!(s.woods[i].regrow > 0) && near(front, CHOP_TREES[i], 1.9)) {
    const t = CHOP_TREES[i]; return mk('chop', { tree: i }, { x: t.x, z: t.z, target: { tree: i }, swings: 1 - s.woods[i].hp });
  }
  // --- Sabit nesneler
  if (near(pos, HOUSE.door, 1.9)) return open('enterHouse', 'house', 'house');
  if (near(pos, { x: MARKET.x, z: MARKET.z + 1.4 }, 3.0)) return open('market', 'market', 'market');
  if (near(pos, WELL, 2.4)) {
    const w = s.tools.can.water || 0;
    if (tool === 'can' || (w < 3 && s.player.needs.water > 60)) return w < 9.9 ? mk('fillCan', {}, { x: WELL.x, z: WELL.z, near: 'well' }) : mk('drinkWell', {}, { verb: 'drink', x: WELL.x, z: WELL.z, near: 'well' });
    return mk('drinkWell', {}, { verb: 'drink', x: WELL.x, z: WELL.z, near: 'well' });
  }
  if (near(pos, WHETSTONE, 1.9)) {
    let id = null, w = 0.04; for (const [k, v] of Object.entries(s.tools)) if (v.wear > w) { w = v.wear; id = k; }
    if (s.tools[tool]?.wear > 0.04) id = tool;
    if (id) return mk('sharpen', { tool: id }, { x: WHETSTONE.x, z: WHETSTONE.z, tool: id, arg: id });
  }
  if (near(pos, CHEST, 1.9)) return open('chest', 'inventory', 'chest');
  if (near(pos, COMPOST, 2.4) && has(s, 'manure')) return mk('compost', {}, { x: COMPOST.x, z: COMPOST.z, bad: !can('compost') });
  if (near(pos, BENCH, 1.5)) return { verb: 'sit', sit: true, x: BENCH.x, z: BENCH.z };
  // --- Olta
  if (tool === 'rod') {
    const spot = fishingSpot(pos, g.yaw); if (spot) return { verb: 'cast', cast: true, spot };
  }
  if (tool === 'spade' && isFree(front.x, front.z, 0.2) && pathMask(front.x, front.z) < 0.3 && coastDist(front.x, front.z) > 4) return mk('digBait', {});
  return null;
}

/** Oltanın atılabileceği yer mi? 'pier' | 'shore' | null */
export function fishingSpot(pos, yaw) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), wet = (d) => coastDist(pos.x + fx * d, pos.z + fz * d) < -1.5 && !onPier(pos.x + fx * d, pos.z + fz * d);
  if (onPier(pos.x, pos.z) && pos.z > PIER.z0 + 9) return wet(7) ? 'pier' : null;
  return coastDist(pos.x, pos.z) < 7 && wet(12) ? 'shore' : null;
}
export const FIELD_CENTER = { x: FIELD.x0 + FIELD.cols * FIELD.tile / 2, z: FIELD.z0 + FIELD.rows * FIELD.tile / 2 };
