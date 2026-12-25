import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, spatial, ambience, SOUND_NAMES, MIX, MAX_VOICES } from '../src/audio/audio.js';
import { SHOTS, SONGS, TEXTURES, renderShot, renderTexture, songDur } from '../src/audio/synth.js';
import { makeRng } from '../src/shared/layout.js';

const NAMES = ('step_grass step_sand step_wood step_snow step_mud step_water hoe dig reap chop treefall fork pour well splash cast reel bite fishflop pluck rustle plant milk eat drink sizzle fire sharpen door sweep '
  + 'bleat bleat_kid cluck cluck_egg rooster chick gull').split(' ');

test('AudioContext yokken bütün çağrılar güvenli', () => {
  assert.equal(globalThis.AudioContext, undefined);
  const a = createAudio(), s = { hour: 12, season: 1, rain: 0, wind: 1, coast: 20 };
  for (let i = 0; i < 2; i++) {   // resume öncesi ve sonrası
    assert.doesNotThrow(() => { a.update(0.016, s); a.update(0.016); a.play('hoe', { x: 1, z: 2 }); a.play('yok'); a.play('chop'); a.thunder(400); a.setListener(1, 2, 0.5); a.setVolumes({ volume: 0.3 }); a.setVolumes(); a.suspend(true); a.suspend(false); });
    a.resume();
  }
  assert.equal(a.running, false); assert.equal(a.voices, 0);
});

test('sözleşmedeki bütün adlar tanımlı', () => {
  for (const n of NAMES) { assert.ok(SHOTS[n], n + ' üretici'); assert.ok(MIX[n], n + ' karışım'); }
  assert.deepEqual([...SOUND_NAMES].sort(), [...NAMES].sort());
  for (const n of Object.keys(MIX)) assert.ok(SHOTS[n], n);
  assert.equal(MAX_VOICES, 24);
});

test('uzaklık ve pan', () => {
  // yaw 0: +Z'ye bakar; sağ taraf -X
  assert.ok(spatial(0, 0, 0, -10, 0).pan > 0.7); assert.ok(spatial(0, 0, 0, 10, 0).pan < -0.7); assert.ok(Math.abs(spatial(0, 0, 0, 0, 10).pan) < 1e-9);
  // yaw 90°: +X'e bakar; sağ taraf +Z
  assert.ok(spatial(0, 0, Math.PI / 2, 0, 10).pan > 0.7); assert.ok(Math.abs(spatial(5, 5, Math.PI / 2, 15, 5).pan) < 1e-9);
  assert.equal(spatial(3, 4, 1, 3, 4).gain, 1); assert.equal(spatial(3, 4, 1, 3, 4).pan, 0);
  let g = 2, c = 1e9; for (const d of [1, 5, 10, 25, 60, 100]) { const s = spatial(0, 0, 0, 0, d); assert.ok(s.gain <= g && s.cut <= c); assert.ok(s.gain >= 0); g = s.gain; c = s.cut; }
  assert.equal(spatial(0, 0, 0, 0, 140).gain, 0);
  assert.ok(spatial(0, 0, 0, 0, -20).cut < spatial(0, 0, 0, 0, 20).cut);   // arkadaki daha boğuk
});

test('ortam: mevsim, saat, hava mantığı', () => {
  const A = (o, w) => ({ ...ambience({ hour: 12, season: 0, rain: 0, storm: 0, wind: 0.5, coast: 30, rough: 0.2, temp: 18, ...o }, w) });
  assert.ok(A({ coast: 3 }).sea > 3 * A({ coast: 60 }).sea); assert.ok(A({ coast: 60 }).seaCut < 3000); assert.ok(A({ coast: 60 }).sea > 0.03, 'deniz çiftlikten de duyulur'); assert.ok(A({ rough: 1 }).sea > A({ rough: 0 }).sea);
  assert.ok(A({ season: 1, temp: 32, hour: 14 }).cicada > 0.8); assert.equal(A({ season: 0, temp: 32, hour: 14 }).cicada, 0); assert.ok(A({ season: 1, temp: 32, hour: 1, night: 1 }).cicada < 0.01); assert.ok(A({ season: 1, temp: 16, hour: 14 }).cicada < 0.01);
  assert.ok(A({ season: 1, hour: 23, temp: 22 }).cricket > 0.8); assert.ok(A({ season: 1, hour: 13, temp: 22 }).cricket < 0.01); assert.equal(A({ season: 3, hour: 23, temp: 12 }).cricket, 0);
  assert.ok(A({ hour: 5.8 }).birds > A({ hour: 14 }).birds * 1.5, 'şafak korosu'); assert.ok(A({ season: 3, temp: 3 }).birds < 0.15); assert.ok(A({ rain: 1, storm: 1 }).birds < 0.01);
  assert.ok(A({ hour: 1, night: 1 }).nightingale > 0.5); assert.equal(A({ season: 1, hour: 1, night: 1 }).nightingale, 0);
  assert.ok(A({ hour: 23, night: 1, temp: 14 }, 1).frog > 3 * A({ hour: 23, night: 1, temp: 14 }, 0).frog, 'yağmur sonrası kurbağa');
  const inn = A({ rain: 0.8, indoors: true }), out = A({ rain: 0.8 }); assert.ok(inn.roof > 0.5 && out.roof === 0); assert.ok(inn.outCut < 600 && inn.outGain < 0.5 && out.outCut > 15000);
  for (const v of Object.values(ambience({}))) assert.ok(Number.isFinite(v));   // eksik girdiyle NaN yok
});

test('tekil sesler: kırpılma, sessizlik, NaN yok; çeşitler farklı', () => {
  const sr = 32000;
  for (const n of Object.keys(SHOTS)) {
    const a = renderShot(n, sr, makeRng(11)), b = renderShot(n, sr, makeRng(12)); let pk = 0, e = 0, df = 0;
    for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (!(v >= 0)) assert.fail(n + ' NaN'); if (v > pk) pk = v; e += v * v; df += Math.abs(a[i] - b[i]); }
    assert.ok(pk < 1 && pk > 0.1, `${n} tepe ${pk}`); assert.ok(Math.sqrt(e / a.length) > 0.008, `${n} çok sessiz`); assert.ok(df / a.length > 0.002, `${n} çeşitleri aynı`);
    assert.ok(a.length / sr >= 0.15 && a.length / sr <= 4.5, `${n} süre`); assert.ok(Math.abs(a[a.length - 1]) < 0.01 && Math.abs(a[0]) < 0.01, `${n} uç tıkırtısı`);
  }
});

test('dokular döngüde sıçramaz', () => {
  for (const n of ['pink', 'brown', 'embers']) { const o = renderTexture(n, 16000, makeRng(3)); let m = 0, d = 0; for (let i = 1; i < o.length; i++) { d = Math.max(d, Math.abs(o[i] - o[i - 1])); m = Math.max(m, Math.abs(o[i])); } assert.ok(m < 1 && m > 0.1, n); assert.ok(Math.abs(o[0] - o[o.length - 1]) <= d, n + ' dikiş'); assert.ok(TEXTURES[n].dur > 3); }
});

test('ötüşler: notalar çakışmaz, doğal aralıkta', () => {
  for (const [k, f] of Object.entries(SONGS)) for (let s = 1; s < 25; s++) {
    const g = f(makeRng(s), 24); let end = 0; assert.ok(songDur(g) > 0.1 && songDur(g) < 14, k);
    for (const n of g.notes) { assert.ok(n.t >= end - 1e-6, `${k} çakışma`); end = n.t + n.d; assert.ok(n.d > 0.008 && n.at + n.rl <= 1 && n.a > 0 && n.a <= 1.05); for (const h of n.f) assert.ok(h > 150 && h < 9000, `${k} ${h}`); }
  }
  const cps = (T) => { const g = SONGS.cricket(makeRng(5), T); return g.notes.length / songDur(g); }; assert.ok(cps(28) > cps(14) * 1.4, 'cırcır sıcakta hızlanır');
});

test('sürekli hışırtılar kesik kesik değil', () => {
  // 8 ms pencerelerde düzey: ortancanın 9 dB altına düşen çukur saniyede 0,5'ten seyrek (v3'te yaprak dokusunda 4,3'tü)
  for (const n of ['pink', 'leaf', 'rain']) { const sr = 32000, o = renderTexture(n, sr, makeRng(5)), W = 256, e = []; for (let i = 0; i + W <= o.length; i += W) { let s = 0; for (let j = 0; j < W; j++) s += o[i + j] ** 2; e.push(10 * Math.log10(s / W + 1e-9)); }
    const med = [...e].sort((a, b) => a - b)[e.length >> 1]; let c = 0, dips = 0; for (const v of e) { if (v < med - 9) c++; else { if (c >= 2) dips++; c = 0; } } assert.ok(dips / TEXTURES[n].dur < 0.5, `${n} ${dips}`); }
});

test('sesler bağlam kurulmadan üretilir', () => { const a = createAudio(); assert.equal(a.ready, false); while (!a.warm(200)); assert.equal(a.ready, true); assert.equal(a.progress, 1); assert.deepEqual([a.health.drops, a.health.state], [0, 'none']); a.setSafe(true); assert.equal(a.health.safe, true); });
