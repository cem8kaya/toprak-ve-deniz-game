import test from 'node:test';
import assert from 'node:assert/strict';
import { saveGame, readGame, clearGame, saveInfo, saveList, lastSlot, freeSlot, exportJSON, exportName, exportText, parseBackup, putBackup, loadSettings, SLOTS } from '../src/game/store.js';
import { createSim, loadSim } from '../src/sim/index.js';
import { DEFAULT_OPTIONS, DEFAULT_SETTINGS } from '../src/shared/data.js';

const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, String(v)); }, removeItem: (k) => { box.delete(k); } };
const sim = (farmName, days = 0) => { const s = createSim({ ...DEFAULT_OPTIONS, farmName }, 7); for (let i = 0; i < days * 24; i++) s.tick(60, { effort: 0, indoors: true }); return s; };
const wait = () => new Promise((r) => setTimeout(r, 4));

test('üç kayıt yeri birbirine karışmaz; son oynanan ve boş yer doğru', async () => {
  assert.equal(SLOTS, 3); assert.equal(lastSlot(), 0); assert.equal(freeSlot(), 1); assert.equal(saveInfo(), null);
  saveGame(sim('Bir'), { x: 1 }, 1); await wait(); saveGame(sim('Üç'), { x: 3 }, 3); assert.equal(freeSlot(), 2); assert.equal(lastSlot(), 3); assert.equal(saveInfo().farmName, 'Üç');
  await wait(); saveGame(sim('Bir'), { x: 9 }, 1); assert.equal(lastSlot(), 1); assert.equal(readGame(1).extra.x, 9); assert.equal(readGame(3).extra.x, 3);
  assert.deepEqual(saveList().map((i) => i?.farmName ?? null), ['Bir', null, 'Üç']); clearGame(3); assert.deepEqual(saveList().map(Boolean), [true, false, false]); assert.ok(readGame(1));
});
test('yedek: dosya ve metin aynı oyunu geri verir', async () => {
  saveGame(sim('Şirin Köyü', 2), { x: -8, z: 2, yaw: 1, camYaw: 2, tool: 'hoe', seed: 'seed_wheat' }, 1); const was = readGame(1), text = await exportText(1), json = exportJSON(1);
  assert.match(exportName(1), /^toprak-ve-deniz-sirin-koyu-gun\d+\.json$/); assert.ok(text.startsWith('TVD1.') && text.length < json.length * 0.75, 'metin sıkıştırılmış');
  for (const src of [json, text, '\uFEFF' + json, text.replace(/(.{60})/g, '$1\n') + '\n ']) { const g = await parseBackup(src); assert.ok(g, src.slice(0, 20)); assert.equal(g.sim, was.sim); assert.deepEqual(g.extra, was.extra); assert.ok(loadSim(g.sim)); }
  const n = putBackup(await parseBackup(text)); assert.equal(n, 2); assert.equal(saveInfo(2).farmName, 'Şirin Köyü'); assert.equal(putBackup(await parseBackup(text)), 3); assert.equal(putBackup(await parseBackup(text)), 0, 'dolu');
});
test('bozuk ve yabancı yedek reddedilir', async () => {
  const text = await exportText(1); for (const x of ['', null, 'merhaba', '{}', '[]', '{"app":"baska","sim":"{}"}', text.slice(0, 200), 'TVD1.%%%', 'TVD0.e30=']) assert.equal(await parseBackup(x), null, String(x).slice(0, 20));
  const g = await parseBackup(JSON.stringify({ app: 'toprak-ve-deniz', sim: '{"a":1}', extra: { x: 'a', tool: '<b>', z: 4 } })); assert.deepEqual(g.extra, { z: 4 }); assert.ok(!loadSim(g.sim));
});
test('tarayıcı yazmaya izin vermezse söylenir', async () => { const g = await parseBackup(await exportText(1)), old = localStorage.setItem; localStorage.setItem = () => { throw new Error('kota'); }; assert.equal(putBackup(g, 2), -1); localStorage.setItem = old; });
test('yeni ayarların varsayılanı kapalı', () => { const s = loadSettings(); assert.equal(s.fps, false); assert.equal(s.audioSafe, false); assert.deepEqual(Object.keys(s).sort(), Object.keys(DEFAULT_SETTINGS).sort()); });
