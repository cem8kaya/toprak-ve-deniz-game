import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tr, en, t, setLang, eventText, promptText, qtyText, duration, clock } from '../src/ui/strings.js';
import { ICONS, hasIcon, icon, logo } from '../src/ui/icons.js';
import { ITEMS, TOOL_IDS, NEEDS, WEATHER, SEASONS, HARDSHIPS, EVENT_TYPES, REASONS, CROP_IDS, FRUIT_TREES, FISH_IDS, DEFAULT_SETTINGS } from '../src/shared/data.js';

const VERBS = 'till water plant fertilize weed harvest clear soap cover uncover plantTree waterTree pickTree chop digBait fillCan drink feed fillWater clean collectEggs milk pet treat enterHouse market sharpen chest compost sit cast strike reel light'.split(' ');
const params = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1].toLowerCase()))].sort().join();

test('TR ve EN anahtarları aynı, hiçbiri boş değil', () => {
  assert.deepEqual(Object.keys(tr).sort(), Object.keys(en).sort());
  for (const [k, v] of [...Object.entries(tr), ...Object.entries(en)]) assert.ok(typeof v === 'string' && v.trim(), k);
});
test('çeviriler aynı bilgiyi taşır', () => {
  const free = new Set(['e.milked', 'e.eggsCollected', 'cr.author', 'e.cleaned']);
  for (const k in tr) if (!free.has(k)) assert.equal(params(tr[k]), params(en[k]), k);
});
test('her olay, red kodu ve fiil için metin var', () => {
  for (const L of [tr, en]) {
    for (const e of EVENT_TYPES) assert.ok(L['e.' + e], 'e.' + e);
    for (const r of REASONS) assert.ok(L['r.' + r], 'r.' + r);
    for (const v of VERBS) assert.ok(L['v.' + v], 'v.' + v);
    for (const n of NEEDS) for (const p of ['nl.', 'nc.']) assert.ok(L[p + n], p + n);
    for (const h of Object.keys(HARDSHIPS)) for (const p of ['hs.', 'he.', 'hb.', 'ah.']) assert.ok(L[p + h], p + h);
  }
});
test('kaynakta kullanılan bütün metin anahtarları tanımlı', () => {
  const src = ['ui.js', 'panels.js', 'strings.js'].map((f) => readFileSync(new URL('../src/ui/' + f, import.meta.url), 'utf8')).join('\n');
  const keys = [...src.matchAll(/\bt\('([a-z]+\.[\w.]+)'/g)].map((m) => m[1]).filter((k) => !k.endsWith('.')); assert.ok(keys.length > 100);
  for (const k of keys) assert.ok(tr[k], k);
});
test('her kimlik için simge var', () => {
  for (const id of Object.keys(ITEMS)) assert.ok(hasIcon('item:' + id), id);
  for (const id of TOOL_IDS) assert.ok(hasIcon('tool:' + id), id);
  for (const id of NEEDS) assert.ok(hasIcon('need:' + id), id);
  for (const id of Object.keys(WEATHER)) assert.ok(hasIcon('weather:' + id), id);
  for (const s of SEASONS) assert.ok(hasIcon('season:' + s.id), s.id);
  for (const id of Object.keys(HARDSHIPS)) assert.ok(hasIcon('hardship:' + id), id);
  for (const id of ['goat', 'kid', 'chicken', 'rooster', 'chick']) assert.ok(hasIcon('animal:' + id), id);
  const src = ['ui.js', 'panels.js'].map((f) => readFileSync(new URL('../src/ui/' + f, import.meta.url), 'utf8')).join('\n');
  for (const m of src.matchAll(/'((?:ui|item|tool|need|weather|season|hardship|animal):[\w-]+)'/g)) if (!m[1].endsWith('_')) assert.ok(hasIcon(m[1]), m[1]);
  for (const k in ICONS) { const s = icon(k, 20); assert.ok(!/undefined|NaN/.test(s), k); assert.equal((s.match(/<g\b/g) || []).length, (s.match(/<\/g>/g) || []).length, k); }
  assert.ok(!/NaN|undefined/.test(logo()));
});
test('emoji, müzik ayarı ve dış adres yok', () => {
  const src = ['ui.js', 'panels.js', 'strings.js', 'icons.js', 'style.js'].map((f) => readFileSync(new URL('../src/ui/' + f, import.meta.url), 'utf8')).join('\n');
  assert.ok(!/\p{Extended_Pictographic}/u.test(src)); assert.ok(!/müzik|music/i.test(JSON.stringify([tr, en]))); assert.ok(!/@import|url\(\s*["']?https?:/.test(src));
  for (const k of Object.keys(DEFAULT_SETTINGS)) assert.ok(src.includes(`'${k}'`) || k === 'lang', k + ' ayarı panelde');
});
test('olay cümleleri: her tür, eksik yer tutucu bırakmadan', () => {
  const full = { item: 'tomato', crop: 'tomato', qty: 3, name: 'Benekli', need: 'water', tool: 'hoe', kg: 1.2, season: 1, weather: 'rain', hardship: 'frost', minutes: 60, money: 40, pen: 'goat', kind: 'goat', day: 4, id: 'g1' };
  for (const l of ['tr', 'en']) { setLang(l); for (const type of EVENT_TYPES) { const s = eventText({ type, ...full }); assert.ok(s && !/[{}]|undefined|^e\./.test(s), type + ': ' + s); } }
  setLang('tr');
  assert.equal(eventText({ type: 'harvested', item: 'tomato', qty: 3 }), '3 domates topladın');
  assert.equal(eventText({ type: 'fishCaught', fish: 'levrek', item: 'fish_levrek', kg: 1.25 }), '1,25 kg levrek tuttun');
  assert.equal(eventText({ type: 'treePlanted', kind: 'olive', slot: 1 }), 'Zeytin fidanı diktin');
  assert.equal(eventText({ type: 'fruitRipe', kind: 'fig', slot: 1 }), 'İncir toplanmaya hazır');
  assert.equal(eventText({ type: 'cleaned', pen: 'chicken' }), 'Kümesi temizledin');
  assert.equal(eventText({ type: 'covered', on: false }), 'Örtüyü kaldırdın');
  assert.equal(eventText({ type: 'bought', kind: 'goat', name: 'Pamuk', qty: 1 }), 'Pamuk çiftliğine katıldı');
});
test('eylem ipuçları', () => {
  setLang('tr');
  for (const verb of VERBS) assert.ok(!/[{}]|v\./.test(promptText({ verb, item: 'tomato' })), verb);
  assert.equal(promptText({ verb: 'plant', item: 'seed_tomato' }), 'Domates tohumu ek'); assert.equal(promptText({ verb: 'pickTree', item: 'fig' }), 'İncir topla');
  assert.equal(promptText({ verb: 'milk', arg: 'Benekli' }), 'Benekli: sütünü sağ'); assert.equal(promptText({ verb: 'sharpen', arg: 'axe' }), 'Aletini bile: balta');
  assert.equal(qtyText('milk', 2), '2 L'); assert.equal(duration(90), '1 saat 30 dk'); assert.equal(clock(1470), '00:30');
  setLang('en'); assert.equal(promptText({ verb: 'plant', item: 'seed_tomato' }), 'Plant tomato seeds'); setLang('tr'); assert.equal(t('yok.boyle'), 'yok.boyle');
});
test('ekin, meyve ve balık listeleri takvimde simgeli', () => { for (const id of [...CROP_IDS, ...Object.keys(FRUIT_TREES), ...FISH_IDS.map((f) => 'fish_' + f)]) assert.ok(hasIcon('item:' + id), id); });
