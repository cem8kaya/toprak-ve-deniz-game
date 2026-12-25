// Oyun verisi / game data. Saf JS. Sim, UI, ekin ve balık modülleri aynı kimlikleri (id) kullanır.
// name: {tr,en}. Para birimi: akçe.

export const SEASONS = [
  { id: 'spring', name: { tr: 'İlkbahar', en: 'Spring' } },
  { id: 'summer', name: { tr: 'Yaz', en: 'Summer' } },
  { id: 'autumn', name: { tr: 'Sonbahar', en: 'Autumn' } },
  { id: 'winter', name: { tr: 'Kış', en: 'Winter' } },
];

// growDays: 7 günlük mevsim temel alınır; sim, seasonDays/7 ile ölçekler.
// water: günlük su isteği 0..1, frost/drought: dayanıklılık 0..1 (1 = etkilenmez), regrow: tekrar meyve verme günü (null = tek hasat)
export const CROPS = {
  tomato:     { name: { tr: 'Domates', en: 'Tomato' },      seasons: [0, 1],    growDays: 5,   water: 0.6,  frost: 0.05, drought: 0.35, seed: 14, sell: 16, yield: [2, 4], regrow: 2,    food: 10 },
  pepper:     { name: { tr: 'Biber', en: 'Pepper' },        seasons: [0, 1],    growDays: 4.5, water: 0.5,  frost: 0.05, drought: 0.45, seed: 12, sell: 14, yield: [2, 4], regrow: 2,    food: 8 },
  eggplant:   { name: { tr: 'Patlıcan', en: 'Eggplant' },   seasons: [1],       growDays: 5,   water: 0.55, frost: 0.0,  drought: 0.5,  seed: 16, sell: 20, yield: [2, 3], regrow: 2.5,  food: 11 },
  watermelon: { name: { tr: 'Karpuz', en: 'Watermelon' },   seasons: [1],       growDays: 6,   water: 0.8,  frost: 0.0,  drought: 0.3,  seed: 24, sell: 68, yield: [1, 2], regrow: null, food: 22 },
  strawberry: { name: { tr: 'Çilek', en: 'Strawberry' },    seasons: [0],       growDays: 4,   water: 0.6,  frost: 0.25, drought: 0.25, seed: 18, sell: 12, yield: [3, 5], regrow: 1.5,  food: 6 },
  carrot:     { name: { tr: 'Havuç', en: 'Carrot' },        seasons: [0, 2, 3], growDays: 3,   water: 0.4,  frost: 0.7,  drought: 0.5,  seed: 6,  sell: 13, yield: [1, 3], regrow: null, food: 9 },
  onion:      { name: { tr: 'Soğan', en: 'Onion' },         seasons: [0, 2, 3], growDays: 3.5, water: 0.3,  frost: 0.8,  drought: 0.65, seed: 5,  sell: 11, yield: [2, 3], regrow: null, food: 6 },
  cabbage:    { name: { tr: 'Lahana', en: 'Cabbage' },      seasons: [2, 3],    growDays: 4.5, water: 0.5,  frost: 0.9,  drought: 0.35, seed: 10, sell: 34, yield: [1, 1], regrow: null, food: 16 },
  pumpkin:    { name: { tr: 'Balkabağı', en: 'Pumpkin' },   seasons: [2],       growDays: 6,   water: 0.6,  frost: 0.3,  drought: 0.45, seed: 22, sell: 62, yield: [1, 2], regrow: null, food: 20 },
  wheat:      { name: { tr: 'Buğday', en: 'Wheat' },        seasons: [0, 1, 2], growDays: 4,   water: 0.25, frost: 0.5,  drought: 0.8,  seed: 4,  sell: 7,  yield: [3, 5], regrow: null, food: 3 },
};
export const CROP_IDS = Object.keys(CROPS);
export const CROP_STAGES = 5;   // 0 tohum, 1 filiz, 2 genç, 3 çiçek, 4 olgun. stage = min(4, floor(growth*4)), growth 0..1

// fruitSeasons: olgun ağacın meyve verdiği mevsimler. sapling -> grown: matureDays
export const FRUIT_TREES = {
  olive:  { name: { tr: 'Zeytin', en: 'Olive' },   fruitSeasons: [2, 3], matureDays: 10, fruitDays: 3, yield: [5, 9], sapling: 120, sell: 10, food: 5,  frost: 0.6 },
  apple:  { name: { tr: 'Elma', en: 'Apple' },     fruitSeasons: [2],    matureDays: 8,  fruitDays: 2, yield: [4, 8], sapling: 100, sell: 12, food: 10, frost: 0.8 },
  fig:    { name: { tr: 'İncir', en: 'Fig' },      fruitSeasons: [1],    matureDays: 8,  fruitDays: 2, yield: [4, 7], sapling: 110, sell: 14, food: 11, frost: 0.4 },
  orange: { name: { tr: 'Portakal', en: 'Orange' }, fruitSeasons: [3, 0], matureDays: 9, fruitDays: 2, yield: [4, 8], sapling: 130, sell: 13, food: 10, frost: 0.25 },
};

// spot: 'shore' kıyı | 'pier' iskele; hours: [başlangıç,bitiş] en aktif; strength 0..1 mücadele gücü; rarity ağırlık
export const FISH = {
  istavrit: { name: { tr: 'İstavrit', en: 'Horse mackerel' }, seasons: [0, 1, 2, 3], hours: [5, 21], spots: ['shore', 'pier'], kg: [0.05, 0.25], price: 60,  strength: 0.15, rarity: 10 },
  sardalya: { name: { tr: 'Sardalya', en: 'Sardine' },        seasons: [1, 2],       hours: [18, 6], spots: ['shore', 'pier'], kg: [0.04, 0.15], price: 70,  strength: 0.1,  rarity: 8 },
  kefal:    { name: { tr: 'Kefal', en: 'Grey mullet' },       seasons: [0, 1, 2, 3], hours: [6, 19], spots: ['shore', 'pier'], kg: [0.4, 2.2],   price: 28,  strength: 0.4,  rarity: 6 },
  cipura:   { name: { tr: 'Çipura', en: 'Gilt-head bream' },  seasons: [1, 2],       hours: [5, 11], spots: ['pier'],          kg: [0.3, 1.6],   price: 62,  strength: 0.5,  rarity: 5 },
  levrek:   { name: { tr: 'Levrek', en: 'Sea bass' },         seasons: [2, 3, 0],    hours: [17, 7], spots: ['shore', 'pier'], kg: [0.6, 4.5],   price: 58,  strength: 0.7,  rarity: 3 },
  lufer:    { name: { tr: 'Lüfer', en: 'Bluefish' },          seasons: [2, 3],       hours: [16, 23], spots: ['pier'],         kg: [0.5, 3.0],   price: 80,  strength: 0.85, rarity: 2 },
  kalkan:   { name: { tr: 'Kalkan', en: 'Turbot' },           seasons: [0, 3],       hours: [0, 24], spots: ['pier'],          kg: [1.5, 6.0],   price: 95,  strength: 0.95, rarity: 1 },
};
export const FISH_IDS = Object.keys(FISH);

// cat: crop|seed|fruit|sapling|fish|animal|food|feed|supply. buy: alış fiyatı (yoksa satılmaz), sell: satış, eat: {food,water,stamina,health,warmth}
export const ITEMS = {};
for (const [id, c] of Object.entries(CROPS)) {
  ITEMS[id] = { cat: 'crop', name: c.name, sell: c.sell, eat: { food: c.food, water: ['watermelon', 'tomato', 'strawberry'].includes(id) ? 8 : 1 } };
  ITEMS['seed_' + id] = { cat: 'seed', crop: id, name: { tr: c.name.tr + ' tohumu', en: c.name.en + ' seeds' }, buy: c.seed, sell: Math.floor(c.seed / 3) };
}
for (const [id, f] of Object.entries(FRUIT_TREES)) {
  ITEMS[id] = { cat: 'fruit', name: f.name, sell: f.sell, eat: { food: f.food, water: 3 } };
  ITEMS['sapling_' + id] = { cat: 'sapling', tree: id, name: { tr: f.name.tr + ' fidanı', en: f.name.en + ' sapling' }, buy: f.sapling, sell: Math.floor(f.sapling / 3) };
}
// Balıklar envanterde kg cinsinden tutulur: qty = kg (ondalık), fiyat = kg başına
for (const [id, f] of Object.entries(FISH)) ITEMS['fish_' + id] = { cat: 'fish', fish: id, unit: 'kg', name: f.name, sell: f.price };
Object.assign(ITEMS, {
  egg:      { cat: 'animal', name: { tr: 'Yumurta', en: 'Egg' }, sell: 7 },
  milk:     { cat: 'animal', unit: 'L', name: { tr: 'Keçi sütü', en: 'Goat milk' }, sell: 15, eat: { food: 10, water: 14 } },
  cheese:   { cat: 'food', name: { tr: 'Keçi peyniri', en: 'Goat cheese' }, sell: 58, eat: { food: 26 } },
  bread:    { cat: 'food', name: { tr: 'Köy ekmeği', en: 'Village bread' }, buy: 14, sell: 9, eat: { food: 24 } },
  menemen:  { cat: 'food', name: { tr: 'Menemen', en: 'Menemen' }, sell: 34, eat: { food: 42, water: 8, stamina: 12, warmth: 10 } },
  grilledfish: { cat: 'food', name: { tr: 'Izgara balık', en: 'Grilled fish' }, sell: 48, eat: { food: 50, stamina: 14, warmth: 10 } },
  stew:     { cat: 'food', name: { tr: 'Sebze güveci', en: 'Vegetable stew' }, sell: 52, eat: { food: 58, water: 14, stamina: 18, warmth: 22 } },
  soup:     { cat: 'food', name: { tr: 'Tarhana çorbası', en: 'Tarhana soup' }, sell: 26, eat: { food: 30, water: 20, warmth: 30, health: 4 } },
  hay:      { cat: 'feed', name: { tr: 'Kuru ot', en: 'Hay' }, buy: 4, sell: 2 },
  grain:    { cat: 'feed', name: { tr: 'Yem', en: 'Grain feed' }, buy: 6, sell: 3 },
  manure:   { cat: 'supply', name: { tr: 'Gübre', en: 'Manure' }, sell: 2 },
  compost:  { cat: 'supply', name: { tr: 'Yanmış gübre', en: 'Compost' }, buy: 10, sell: 5 },
  wood:     { cat: 'supply', name: { tr: 'Odun', en: 'Firewood' }, buy: 8, sell: 4 },
  cover:    { cat: 'supply', name: { tr: 'Don örtüsü', en: 'Frost cover' }, buy: 9, sell: 3 },
  medicine: { cat: 'supply', name: { tr: 'Baytar ilacı', en: 'Vet medicine' }, buy: 45, sell: 15 },
  soap:     { cat: 'supply', name: { tr: 'Arap sabunu', en: 'Soft soap' }, buy: 12, sell: 4 },   // zararlıya karşı
  bait:     { cat: 'supply', name: { tr: 'Yem kurdu', en: 'Bait worm' }, buy: 3, sell: 1 },      // olta yemi; bellemede de çıkar
});

export const TOOLS = {
  hand:   { name: { tr: 'El', en: 'Hands' }, wear: 0 },
  hoe:    { name: { tr: 'Çapa', en: 'Hoe' }, wear: 0.006 },                 // toprağı işle, yabani otu çapala
  can:    { name: { tr: 'Süzgeçli kova', en: 'Watering can' }, wear: 0, capacity: 10 },
  sickle: { name: { tr: 'Orak', en: 'Sickle' }, wear: 0.005 },              // buğday/ot biç, hasat, kuru ekini sök
  spade:  { name: { tr: 'Bel', en: 'Spade' }, wear: 0.006 },                // gübrele, fidan dik, solucan bul
  axe:    { name: { tr: 'Balta', en: 'Axe' }, wear: 0.008 },
  fork:   { name: { tr: 'Yaba', en: 'Pitchfork' }, wear: 0.004 },           // ahır temizle, yem ver
  rod:    { name: { tr: 'Olta', en: 'Fishing rod' }, wear: 0.004 },
};
export const TOOL_IDS = Object.keys(TOOLS);

export const RECIPES = {
  bread:       { needs: { wheat: 3 }, wood: 1, out: 2, minutes: 60 },
  menemen:     { needs: { tomato: 2, pepper: 1, egg: 2 }, wood: 1, out: 1, minutes: 25 },
  grilledfish: { needs: { fish: 0.4 }, wood: 1, out: 1, minutes: 30 },       // fish: herhangi bir balıktan kg
  stew:        { needs: { eggplant: 1, onion: 1, tomato: 1 }, alt: { cabbage: 1, onion: 1, carrot: 1 }, wood: 1, out: 1, minutes: 70 },
  soup:        { needs: { wheat: 2, onion: 1 }, wood: 1, out: 2, minutes: 40 },
  cheese:      { needs: { milk: 3 }, wood: 0, out: 1, minutes: 45 },
};

export const ANIMALS = {
  goat:    { name: { tr: 'Keçi', en: 'Goat' }, buyYoung: 180, buyAdult: 320, pricePerKg: 9, birthKg: 3, adultKg: 45, maxKg: 72, matureDays: 12, max: 12 },
  chicken: { name: { tr: 'Tavuk', en: 'Hen' }, buyYoung: 18, buyAdult: 48, pricePerKg: 22, birthKg: 0.05, adultKg: 1.9, maxKg: 3.2, matureDays: 6, max: 20 },
};

// Zorluk seviyeleri. hardships: her biri 0 (kapalı) .. 3 (çok sert)
export const HARDSHIPS = {
  drought: { name: { tr: 'Yaz kuraklığı', en: 'Summer drought' } },
  frost:   { name: { tr: 'Don ve ağır kış', en: 'Frost and hard winter' } },
  storm:   { name: { tr: 'Deniz fırtınaları', en: 'Sea storms' } },
  pest:    { name: { tr: 'Zararlı böcekler', en: 'Crop pests' } },
  disease: { name: { tr: 'Hayvan hastalıkları', en: 'Animal disease' } },
};
export const DIFFICULTIES = {
  calm:   { name: { tr: 'Meltem', en: 'Breeze' },     desc: { tr: 'Yumuşak mevsimler, sabırlı toprak.', en: 'Mild seasons, patient soil.' },
            hardships: { drought: 0, frost: 0, storm: 0, pest: 0, disease: 0 }, needs: 0.6, stamina: 0.7, money: 500, prices: 1.1, permadeath: false },
  normal: { name: { tr: 'Lodos', en: 'Southwester' }, desc: { tr: 'Mevsimler yüzünü gösterir; hazırlıklı olan kazanır.', en: 'Seasons bite now and then; prepare for them.' },
            hardships: { drought: 1, frost: 1, storm: 1, pest: 1, disease: 1 }, needs: 1, stamina: 1, money: 300, prices: 1, permadeath: false },
  hard:   { name: { tr: 'Poyraz', en: 'Northeaster' }, desc: { tr: 'Kurak yaz, uzun don, hırçın deniz.', en: 'Dry summers, long frosts, rough seas.' },
            hardships: { drought: 2, frost: 2, storm: 2, pest: 2, disease: 2 }, needs: 1.25, stamina: 1.2, money: 180, prices: 0.9, permadeath: false },
  brutal: { name: { tr: 'Karayel', en: 'Blackwind' }, desc: { tr: 'Affı yok. Can biterse çiftlik biter.', en: 'No mercy. Lose your health, lose the farm.' },
            hardships: { drought: 3, frost: 3, storm: 3, pest: 3, disease: 3 }, needs: 1.5, stamina: 1.4, money: 100, prices: 0.8, permadeath: true },
};

export const DEFAULT_OPTIONS = {
  farmName: 'Toprak ve Deniz', difficulty: 'normal',
  hardships: { drought: 1, frost: 1, storm: 1, pest: 1, disease: 1 },
  needs: 1, stamina: 1, prices: 1, money: 300, permadeath: false,
  startSeason: 0,          // 0..3
  seasonDays: 7,           // 5 | 7 | 14
  dayMinutes: 14,          // bir oyun gününün gerçek dakikası: 8 | 14 | 24
  startAnimals: 'few',     // 'none' | 'few' (2 keçi, 4 tavuk) | 'herd' (5 keçi, 9 tavuk, horoz)
  look: 0,                 // oyuncu görünümü 0..3
  seed: 1,
};
export const DEFAULT_SETTINGS = {
  lang: 'tr', quality: 'auto', // auto|low|medium|high
  volume: 0.8, volSea: 1, volWeather: 1, volAnimals: 1, volWork: 1,
  camSens: 1, invertY: false, shake: true, hints: true,
  fps: false, audioSafe: false,          // kare/sn göstergesi; kesintisiz ses (büyük tampon, az düğüm)
};

export const WEATHER = {
  clear:  { tr: 'Açık', en: 'Clear' }, cloudy: { tr: 'Bulutlu', en: 'Cloudy' }, rain: { tr: 'Yağmur', en: 'Rain' }, storm: { tr: 'Fırtına', en: 'Storm' },
  fog: { tr: 'Sis', en: 'Fog' }, heat: { tr: 'Kavurucu sıcak', en: 'Heatwave' }, snow: { tr: 'Kar', en: 'Snow' }, frost: { tr: 'Ayaz', en: 'Hard frost' },
};

// Sim olay türleri (UI metni, ses ve parçacık bunlara bağlanır)
export const EVENT_TYPES = [
  'day', 'season', 'weather', 'hardshipStart', 'hardshipEnd', 'frostWarning', 'stormWarning',
  'tilled', 'swing', 'watered', 'planted', 'fertilized', 'weeded', 'cropRipe', 'cropWilt', 'cropDead', 'harvested', 'pestStart', 'pestTreated', 'covered',
  'treePlanted', 'fruitRipe', 'treeHit', 'treeFelled', 'woodSplit',
  'fed', 'watersFilled', 'cleaned', 'milked', 'eggsCollected', 'petted', 'animalHungry', 'animalSick', 'animalTreated', 'animalDied', 'animalBorn', 'animalGrown', 'eggLaid',
  'bought', 'sold', 'cooked', 'ate', 'drank', 'slept', 'rested', 'stoveLit', 'stoveOut',
  'toolDull', 'toolSharpened', 'canEmpty', 'canFilled', 'fishCaught', 'baitFound', 'composted',
  'needLow', 'needCritical', 'collapsed', 'died',
];
// sim.act() başarısızlık kodları (UI metni: strings 'r.<kod>')
export const REASONS = [
  'noStamina', 'noItem', 'noMoney', 'noWater', 'wrongSeason', 'notTilled', 'occupied', 'notRipe', 'nothing', 'tooHard', 'toolBroken',
  'full', 'alreadyDone', 'notReady', 'sick', 'tooYoung', 'noAnimals', 'noWood', 'marketClosed', 'notTired', 'notHungry', 'invalid', 'dead',
  'farGoat', 'farCoop', 'farMarket', 'farHouse',   // panelden uzaktan iş yapılamaz (main.js: farReason)
];
export const NEEDS = ['health', 'stamina', 'sleep', 'food', 'water', 'warmth'];   // hepsi 0..100, 100 iyi
export const NEED_NAMES = {
  health: { tr: 'Can', en: 'Health' }, stamina: { tr: 'Güç', en: 'Stamina' }, sleep: { tr: 'Uyku', en: 'Sleep' },
  food: { tr: 'Tokluk', en: 'Food' }, water: { tr: 'Su', en: 'Water' }, warmth: { tr: 'Isı', en: 'Warmth' },
};
