import test from 'node:test';
import assert from 'node:assert/strict';
import { createCast, fishTable, hourIn, SNAP_TIME } from '../src/sim/fishing.js';
import { FISH, FISH_IDS } from '../src/shared/data.js';
import { makeRng } from '../src/shared/layout.js';

const DT = 1 / 60;
const smart = () => { let h = true; return (c) => { if (c.tension > 0.7) h = false; else if (c.tension < 0.45) h = true; return h; }; };
/** Atışı sonuna dek oynatır. strike: ısırınca çek, hold: savaşta tutma kararı */
function play(o, { hold = smart(), strike = true, dt = DT, log = [] } = {}) {
  const c = createCast(o); let t = 0, wait = 0, fight = 0;
  while (c.phase !== 'landed' && c.phase !== 'lost' && t < 300) {
    const p = c.phase; for (const e of c.update(dt, { hold: p === 'fight' && hold(c), tap: strike && p === 'bite' })) log.push(e);
    t += dt; if (p === 'fight') fight += dt; else if (p !== 'bite') wait += dt;
  }
  return { c, t, wait, fight, log };
}
/** İstenen türü getiren ilk tohum */
function hooked(id, extra = {}) {
  const f = FISH[id];
  for (let s = 1; s < 5000; s++) { const o = { season: f.seasons[0], hour: f.hours[0] % 24, spot: f.spots.at(-1), rough: 0.2, ...extra }; if (createCast({ ...o, rng: makeRng(s) }).fish === id) return { o, seed: s }; }
  throw new Error('bulunamadı ' + id);
}
const opts = (i) => ({ season: i % 4, hour: (i * 7) % 24, spot: i % 3 ? 'pier' : 'shore', weather: ['clear', 'cloudy', 'rain'][i % 3], rough: 0.3, bait: i % 2 === 0, power: (i % 5) / 4, rng: makeRng(i * 31 + 5) });

test('saat aralığı gece yarısını aşar', () => {
  assert.ok(hourIn([18, 6], 23) && hourIn([18, 6], 2) && !hourIn([18, 6], 12)); assert.ok(hourIn([5, 11], 5) && !hourIn([5, 11], 11)); assert.ok(hourIn([0, 24], 0) && hourIn([0, 24], 23.9));
});

test('her mevsim, saat ve yerde yalnız uygun türler gelir', () => {
  for (let season = 0; season < 4; season++) for (let hour = 0; hour < 24; hour++) for (const spot of ['shore', 'pier']) {
    assert.ok(fishTable({ season, hour, spot }).length > 0, `boş tablo ${season} ${hour} ${spot}`);
    for (let s = 0; s < 12; s++) {
      const c = createCast({ season, hour, spot, rng: makeRng(s * 97 + hour) }), f = FISH[c.fish];
      assert.ok(f.seasons.includes(season) && hourIn(f.hours, hour) && f.spots.includes(spot), `${c.fish} ${season} ${hour} ${spot}`);
      assert.ok(c.kg >= f.kg[0] && c.kg <= f.kg[1]);
    }
  }
});

test('ağırlık küçüğe eğilimli; yem ve uzak atış iri/nadir balığı artırır', () => {
  const mean = (o) => { let str = 0, frac = 0; const n = 4000; for (let i = 0; i < n; i++) { const c = createCast({ season: 3, hour: 18, spot: 'pier', ...o, rng: makeRng(i) }), [a, b] = FISH[c.fish].kg; str += FISH[c.fish].strength; frac += (c.kg - a) / (b - a); } return { str: str / n, frac: frac / n }; };
  const base = mean({ power: 0.5 }), bait = mean({ power: 0.5, bait: true }), near = mean({ power: 0 }), far = mean({ power: 1 });
  assert.ok(base.frac < 0.42); assert.ok(bait.str > base.str * 1.08 && bait.frac > base.frac); assert.ok(far.str > near.str * 1.15 && far.frac > near.frac);
  const calm = mean({}), storm = mean({ weather: 'storm' }); assert.ok(storm.str > calm.str && storm.frac > calm.frac);
});

test('bekleme 4-22 sn; yem ~%40, yağmur biraz kısaltır; ağır dalga uzatır', () => {
  const mean = (o) => { let s = 0; const n = 300; for (let i = 0; i < n; i++) { const r = play({ hour: 12, ...o, rng: makeRng(i + 1) }, { strike: false }); assert.ok(r.wait > 3.9 && r.wait < 22.2, String(r.wait)); s += r.wait; } return s / n; };
  const base = mean({}), bait = mean({ bait: true }), rain = mean({ weather: 'rain' }), heavy = mean({ rough: 1 });
  assert.ok(bait / base > 0.5 && bait / base < 0.72, String(bait / base)); assert.ok(rain < base * 0.95); assert.ok(heavy > base);
});

test('0-3 yalancı dokunuş, sonra ısırma; pencere 0.7-1.6 sn', () => {
  for (let i = 0; i < 200; i++) {
    const c = createCast(opts(i)); let n = 0, t = 0, win = 0;
    while (c.phase !== 'lost' && t < 60) { const p = c.phase; for (const e of c.update(DT, {})) if (e.type === 'nibble') n++; t += DT; if (p === 'bite') win += DT; }
    assert.ok(n <= 3); assert.equal(c.reason, 'missed'); assert.ok(win > 0.65 && win < 1.65, String(win));
  }
});

test('ısırırken dokunmak savaşı başlatır, erken dokunmak beklemeyi uzatır', () => {
  const { o, seed } = hooked('kefal'), a = play({ ...o, rng: makeRng(seed) }, { strike: false });
  const c = createCast({ ...o, rng: makeRng(seed) }); let t = 0, ev = [];
  while (t < a.wait - 1) { c.update(DT, {}); t += DT; }
  ev = c.update(DT, { tap: true }); assert.equal(ev[0].type, 'spook'); assert.equal(c.phase, 'wait');
  while (c.phase !== 'bite' && t < 60) { c.update(DT, {}); t += DT; }
  assert.ok(t > a.wait + 1); ev = c.update(DT, { tap: true }); assert.equal(ev[0].type, 'fight'); assert.equal(c.phase, 'fight');
  const fast = createCast({ ...o, rng: makeRng(seed) }); fast.update(0.5, {}); fast.update(1 / 240, { tap: true });     // kısa karede dokunuş kaybolmaz
  let got = false; for (let i = 0; i < 8; i++) got ||= fast.update(1 / 240, {}).some((e) => e.type === 'spook'); assert.ok(got);
});

test('sürekli sarınca güçlü balık misinayı koparır', () => {
  for (const id of ['levrek', 'lufer', 'kalkan']) {
    const { o, seed } = hooked(id), r = play({ ...o, rng: makeRng(seed) }, { hold: () => true });
    assert.equal(r.c.phase, 'lost', id); assert.equal(r.c.reason, 'snapped', id); assert.ok(r.fight > SNAP_TIME);
  }
});

test('akıllı oyuncu her türü %85+ yakalar (0.25 sn gecikmeyle bile)', () => {
  const lag = () => { const f = smart(), q = []; return (c) => { q.push(c.tension); return f({ tension: q.length > 15 ? q.shift() : 0.5 }); }; };
  for (const mk of [smart, lag]) {
    const st = {}; for (let i = 0; i < 3000; i++) { const r = play(opts(i), { hold: mk() }), s = st[r.c.fish] ??= { n: 0, ok: 0 }; s.n++; if (r.c.phase === 'landed') s.ok++; }
    for (const id of FISH_IDS) assert.ok(st[id].ok / st[id].n >= 0.85, `${id} ${st[id].ok}/${st[id].n}`);
  }
});

test('savaş süresi: küçük 4-7 sn, iri kalkan 18-30 sn', () => {
  const med = (id, big) => { const a = []; for (let i = 0; i < 6000 && a.length < 60; i++) { const f = FISH[id], o = { season: f.seasons[0], hour: f.hours[0] % 24, spot: 'pier', bait: big, power: big ? 1 : 0.4, rng: makeRng(i) }; const c = createCast({ ...o, rng: makeRng(i) }); if (c.fish !== id || (big && c.kg < 3)) continue; const r = play(o); if (r.c.phase === 'landed') a.push(r.fight); } a.sort((x, y) => x - y); return a[a.length >> 1]; };
  for (const id of ['istavrit', 'sardalya']) { const m = med(id, false); assert.ok(m > 4 && m < 7, `${id} ${m}`); }
  const k = med('kalkan', true); assert.ok(k > 18 && k < 30, `kalkan ${k}`);
});

test('hiç tutmayan kaybeder', () => {
  for (let i = 0; i < 200; i++) { const r = play(opts(i), { hold: () => false }); assert.equal(r.c.phase, 'lost'); assert.equal(r.c.reason, 'slack'); }
});

test('determinizm ve kare hızından bağımsızlık', () => {
  for (let i = 0; i < 20; i++) {
    const a = play(opts(i)), b = play(opts(i)); assert.deepEqual(a.log, b.log); assert.equal(a.c.line, b.c.line); assert.equal(a.t, b.t);
    const f = (dt) => { const log = [], r = play(opts(i), { strike: false, dt, log }); return [r.c.fish, r.c.kg, log.map((e) => e.type)]; };
    assert.deepEqual(f(1 / 30), f(1 / 120));
  }
});

test('3B modül: olay sırası, karaya düşen atış, kopma ve iptal', async () => {
  const { createFishing, fishMesh } = await import('../src/assets/fishing.js'), THREE = await import('three');
  const sea = { waveAt: () => 0, ripple() {} }, ctx = { THREE, quality: 'low', camera: new THREE.PerspectiveCamera() };
  const fx = createFishing(ctx, { sea }), log = []; fx.onEvent = (t, e) => { if (!e.ambient) log.push(t); assert.ok(Number.isFinite(e.x) && Number.isFinite(e.z)); };
  const run = (o, hold) => {
    log.length = 0; const from = new THREE.Vector3(o.x, o.y, o.z); fx.cast({ from, dirX: 0, dirZ: o.dz, power: o.power, spot: o.spot, season: 1, hour: 12, weather: 'clear', rough: 0.2, bait: true }); assert.ok(fx.active);
    let h = fx.update(DT, { tip: from }), last = h, n = 0; while (fx.active && n++ < 20000) { h = fx.update(DT, { tip: from, hold: h && h.phase === 'fight' && hold(h), tap: h && h.phase === 'bite' }); if (h) last = { ...h }; }
    for (let i = 0; i < 300; i++) fx.update(DT, null); return last;
  };
  const pier = { x: -4, y: 3.4, z: 63, dz: 1, power: 0.6, spot: 'pier' }, shore = { x: 20, y: 2.5, z: 44, dz: 1, power: 0.8, spot: 'shore' };
  for (const o of [pier, shore]) {
    assert.equal(run(o, smart()).phase, 'landed'); const k = log.filter((t) => !['nibble', 'reel', 'jump'].includes(t)); assert.deepEqual(k, ['cast', 'land', 'bite', 'fight', 'caught']); assert.ok(log.includes('reel'));
  }
  assert.equal(run(pier, () => false).phase, 'lost'); assert.equal(log.at(-1), 'lost');
  assert.equal(run({ x: 0, y: 4, z: 0, dz: -1, power: 0.3, spot: 'shore' }, smart()).phase, 'lost'); assert.deepEqual(log, ['cast', 'lost']);       // karaya düştü
  fx.cast({ from: new THREE.Vector3(-4, 3.4, 63), dirX: 0, dirZ: 1, power: 0.5, spot: 'pier' }); fx.cancel(); assert.equal(fx.active, false); assert.equal(fx.update(DT, null), null);
  for (const id of FISH_IDS) { const m = fishMesh(id, FISH[id].kg[1]), n = m.geometry.index.count / 3; assert.ok(n > 300 && n < 460, `${id} ${n}`); assert.ok([...m.geometry.attributes.position.array, ...m.geometry.attributes.normal.array].every(Number.isFinite)); }
});
