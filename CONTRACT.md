# Toprak ve Deniz: ortak sözleşme

Deniz kenarında, tarayıcıda çalışan 3B çiftlik simülasyonu. three.js r180 (WebGL2), ES modülleri, `build.mjs` ile **tek bir HTML dosyasına** paketlenir. Hem telefonda (dokunmatik) hem masaüstünde oynanır. Ticari değil; bir "Opus 5.6 demosu" olarak kişisel sitede yayımlanacak, yani **görsel kalite ilk bakışta etkilemeli**. Dış dosya, doku, model, ses dosyası YOK: her şey koddan üretilir (geometri, canvas/shader doku, WebAudio).

## Değişmez kurallar
- Yalnızca sana verilen dosyaları yaz. `src/shared/*`, `dev/stage.js`, `dev/shot.mjs` ve başka ajanın dosyaları **salt okunur**. Orada hata görürsen çevresinden dolaş, son raporunda yaz.
- Önce oku: bu dosya, `src/shared/env.js`, `src/shared/layout.js` ve işine değiyorsa `src/shared/data.js`.
- Koordinatlar metre; +X doğu, +Z güney (deniz), +Y yukarı. Deniz y=0. Çiftlik düzlüğü y=2.4 (`FARM_Y`). Konumlar SADECE `layout.js` sabitlerinden gelir; yükseklik `heightAt(x,z)`.
- Renk/ışık: doğrusal HDR, `ACESFilmicToneMapping`, sRGB çıkış. Opak nesneler `farmMaterial()` kullanır (ortak sis + kar + ıslaklık + rüzgâr içerir). Kendi `ShaderMaterial`'ın varsa: uniform'ları `pickEnv(...)` ile **referansla** al, `FOG_PARS` içindeki `farmFog(col, worldPos)`'u uygula, sonda `#include <tonemapping_fragment>` ve `#include <colorspace_fragment>` kullan.
- Sanat yönü: stilize gerçekçilik. Güneşte solmuş Ege kıyı köyü: badanalı taş, kiremit, mavi doğrama, zeytin ağaçları, sıcak toprak, turkuaz-lacivert deniz. Yumuşak hatlı düşük poligon, köşe renkleriyle (vertexColors) zengin renk geçişi. Oyuncak/küp görünümü değil. `PAL` paletini kullan.
- Performans: telefonda akıcı olmalı. Aynı malzemeyi paylaşan parçaları `merge()` ile birleştir, tekrarları `InstancedMesh` yap, her karede nesne/vektör ayırma (allocation) yapma. Kalite: `ctx.quality` = 'low' | 'medium' | 'high'.
- Rastgelelik `makeRng(seed)` ile (sahne her açılışta aynı). Sim dışında `Math.random` yalnızca parçacık/ses için.
- Dil: arayüz metni TR+EN. Asset modülleri ekrana yazı basmaz. Kod yorumları kısa, Türkçe.
- Müzik ve arayüz bip sesi YOK.
- Hazır shader kullanımı serbest (ticari olmayan lisanslar dahil). Kaynaklar `ref/` içinde. Uyarladığın her parçanın başına yazar/lisans/URL yorumu koy ve modülünden `export const CREDITS = [{ name, author, license, url, use: { tr, en } }]` ver. Lisansı belirsiz kod kopyalama; yalnız formül/teknik esinlenmesi ise öyle yaz ("teknik").

## Görsel deneme
`dev/scenes/<ad>.js` yaz (`dev/scenes/_base.js` örnek): `export const shots=[{name,cam,look,hour,env,time,setup}]`, `export async function build(stage){… return {update(dt,t), render?}}`.
`node dev/shot.mjs dev/scenes/<ad>.js --sheet` → `dev/out/<ad>-sheet.png` (Read ile bak). Makinede GPU yok, 2 çekirdek var ve 13 ajan paylaşıyor: 720x420'yi aşma, en fazla ~10 çalıştırma yap, her çalıştırmada birden çok çekimi birlikte al, sonuca gerçekten bakıp kusurları düzelt. `SHADER HATASI` satırı kalmasın.

## Modül arayüzleri (imzalar bağlayıcı)
`ctx = { THREE, env, quality, scene, camera, renderer }`. Her `createX(ctx)` senkron döner ve `{ group, update(dt, …), setQuality(q)? }` içerir. `group`'u sahneye **çağıran** ekler.

| Dosya | Dışa aktarım |
|---|---|
| `src/assets/sky.js` | `createSky(ctx)` → `{ group, sun: DirectionalLight, hemi, update(dt, { hour, season, seasonT, cloud, fog, rain, storm, flash, dry, focus: Vector3 }) }` |
| `src/assets/sea.js` | `createSea(ctx)` → `{ group, update(dt, { rough }), waveAt(x, z) → y, ripple(x, z, güç), setQuality(q), beforeRender?(renderer, scene, camera) }` |
| `src/assets/terrain.js` | `createTerrain(ctx)` → `{ group, syncTiles(tiles), highlight(tileIndex, durum), update(dt) }` durum: 'ok' \| 'no' \| null |
| `src/assets/flora.js` | `createFlora(ctx)` → `{ group, syncWoods(woods), shakeTree(i), fellTree(i, dirX, dirZ), update(dt), setQuality(q) }` |
| `src/assets/crops.js` | `createCrops(ctx)` → `{ group, syncTiles(tiles), syncOrchard(orchard), shake(tile), update(dt) }` |
| `src/assets/buildings.js` | `createBuildings(ctx)` → `{ group, lanterns: Vector3[], update(dt, { stove, pens, compost, marketOpen, hour }) }` |
| `src/assets/animals.js` | `createAnimals(ctx)` → `{ group, sync(animals), update(dt, { player: Vector3, hour, rain, pens }), nearest(x, z, r) → { id, kind, x, z } \| null, react(id, 'pet'\|'milk'\|'feed'\|'sick'), onSound: null }` onSound(ad, x, z) |
| `src/assets/player.js` | `createPlayer(ctx, { look })` → `{ group, setTool(id), setLook(n), setMotion({ speed, wading }), play(anim, { duration, loop, onImpact, onDone }), stop(), setTired(0..1), setLantern(bool), rodTip(outVec3), lanternPos(outVec3), update(dt), busy }` |
| `src/assets/fishing.js` + `src/sim/fishing.js` | `createFishing(ctx, { sea })` (aşağıda) |
| `src/assets/weather.js` | `createWeather(ctx)` → `{ group, flash (0..1 sayı), update(dt, { rain, snowfall, storm, fog, wind, season, hour, temp, cloud }, playerPos), burst(kind, x, y, z, opts), onThunder: null }` |
| `src/assets/post.js` | `createPost(ctx)` → `{ render(dt), setSize(w, h, pixelRatio), setQuality(q), set({ tired, cold, hurt, underRoof }) }` |
| `src/audio/audio.js` | `createAudio()` → `{ resume(), update(dt, s), play(ad, { x, z, vol, pitch }), setListener(x, z, yaw), setVolumes(settings), suspend(bool) }` |
| `src/sim/index.js` | `createSim(options, seed)`, `loadSim(json)` (aşağıda) |
| `src/ui/ui.js`, `src/ui/strings.js`, `src/ui/icons.js`, `src/ui/style.js` | `createUI(root, api)` (aşağıda) |
| `src/main.js`, `src/game/*`, `build.mjs` | bütünleştirme (ana ajan) |

`env` sahipliği: gökyüzü modülü `uSunDir uMoonDir uKeyDir uKeyColor uAmbSky uAmbGround uZenith uHorizon uFog* uNight uCloud` yazar. Ana ajan `uTime uWind uWet uSnow uRain uSeason uDry uPlayer` yazar. Diğerleri yalnız okur.

Animasyon adları (`player.play`): `hoe water dig reap chop fork plant pluck milk pet feed pour drink eat well cast reel hook sharpen sit collapse cook`. Tek vuruşta `onImpact` alet değdiği anda çağrılır.

Parçacık türleri (`weather.burst`): `soil dust water splash woodchip leaf feather snow straw smoke spark mud`.

Ses adları (`audio.play`): `step_grass step_sand step_wood step_snow step_mud step_water hoe dig reap chop treefall fork pour well splash cast reel bite fishflop pluck rustle plant milk eat drink sizzle fire sharpen door sweep` ve hayvanlar `bleat bleat_kid cluck cluck_egg rooster chick gull`. Hepsi doğal/malzeme sesi.
`audio.update` girdisi `s`: `{ hour, season, rain, storm, wind, snowfall, coast (kıyı uzaklığı, m), rough, indoors, stove, night, temp, paused }`.

## Sim (saf JS: DOM/THREE yok, `node --test` ile sınanır)
```js
const sim = createSim(options /* DEFAULT_OPTIONS + DIFFICULTIES */, seed);
sim.state                       // düz JSON
sim.tick(gameMinutes, ctx)      // ctx: { effort 0..1 (0 dur, .25 yürü, .6 koş), indoors, nearFire, wading, sheltered }
sim.act(type, payload)          // { ok:true, … } | { ok:false, reason } ; süre geçiren eylemler (uyku, yemek pişirme) zamanı kendi ilerletir
sim.can(type, payload)          // durum değiştirmeden aynı sonuç (UI ipucu için)
sim.drain()                     // biriken olaylar [{ type, …alanlar }] ve kuyruk boşalır
sim.price(item, qty, 'buy'|'sell'), sim.animalPrice(id), sim.serialize()  // string
```
Durum şeması:
```js
{ v:1, options, seed, rng,
  time:{ total, day, minute /*0..1440*/, season /*0..3*/, dayOfSeason /*1..*/, year },          // başlangıç: gün 1, 06:30
  weather:{ type, temp, wind /*0..2.5*/, windDir /*rad*/, cloud, fog, rain, snowfall, storm, sea, flash:0,   // 0..1, saatler içinde yumuşak geçer
            ground:{ snow, wet, frost, dry }, forecast:[{ day, type, tmin, tmax } ×3] },
  hardship:{ drought:0..1, frost:0..1, storm:0..1, pest:0..1, disease:0..1 },                       // o anki etkin şiddet
  player:{ needs:{ health, stamina, sleep, food, water, warmth }, money, alive:true },
  inv:{ [item]: qty }, tools:{ [id]:{ wear:0..1 /*0 keskin*/, water? /*can: 0..10*/ } },
  tiles:[96 × { s:'wild'|'tilled', m /*nem*/, n /*besin*/, h /*sertlik*/, w /*yabani ot*/, cover:false,
                crop: null | { id, g /*0..1*/, hp /*0..1*/, pest /*0..1*/, dead, ripe, cuts } }],
  orchard:[6 × null | { kind, age /*gün*/, grown, hp, m, fruit /*0..1*/, ripe }],
  woods:[14 × { hp /*0..1*/, regrow /*gün, 0=ayakta*/, size /*0.8..1.3*/ }],
  animals:[{ id, kind:'goat'|'chicken', sex:'f'|'m', name, age /*gün*/, young, kg, food, water, health, happy /*0..100*/, sick, milk /*L*/, pregnant /*kalan gün, 0*/ }],
  pens:{ goat:{ feed, water, dirt /*0..1*/, cap }, chicken:{ feed, water, dirt, cap, eggs } },
  stove:{ left /*dk*/ }, compost:{ raw, ready, t }, market:{ open, mult:{ [item]: çarpan } },
  stats:{ earned, spent, harvested, fish, eggs, milk, wood, days } }
```
`act` türleri: `till{tile} water{tile} plant{tile,crop} fertilize{tile} weed{tile} harvest{tile} clear{tile} soap{tile} cover{tile} uncover{tile}` · `plantTree{slot,kind} waterTree{slot} pickTree{slot}` · `chop{tree} ` · `digBait{}` · `fillCan{} drinkWell{} washUp{}` · `feed{pen,item} fillWater{pen} clean{pen} collectEggs{} milk{id} pet{id} treat{id}` · `buy{item,qty} sell{item,qty} buyAnimal{kind,sex,young} sellAnimal{id}` · `eat{item} cook{recipe} light{} sleep{hours} rest{minutes} sharpen{tool} compost{}` · `addFish{fish,kg} wearTool{tool}`.
Güç gerektiren eylemler vuruş başınadır: `till` her çağrıda sertliği azaltır, `{ok:true, done:false, progress:0..1}` döner, bitince `done:true`. `chop` aynı.
Olay alanları: `item crop qty tile slot tree id name kind need tool kg season weather hardship minutes money fish pen`. Türler `EVENT_TYPES`, red kodları `REASONS` (data.js).

## Balıkçılık
`src/sim/fishing.js` (saf): `createCast({ season, hour, spot:'shore'|'pier', weather, rough, bait, power, rng })` → `{ phase:'wait'|'nibble'|'bite'|'fight'|'landed'|'lost', tension 0..1, line 0..1 (kalan mesafe), fish, kg, update(dt, { hold, tap }) → olay[] }`.
`src/assets/fishing.js`: `createFishing(ctx, { sea })` → `{ group, active, cast({ from: Vector3 kamış ucu, dirX, dirZ, power, spot, season, hour, weather, rough, bait }), update(dt, { tip: Vector3, hold, tap }) → hud|null, cancel(), onEvent: null }`. `hud = { phase, tension, line, hint:'wait'|'strike'|'hold'|'release' }`; onEvent(tür, { fish, kg, x, z }) türler: `cast land nibble bite fight reel jump caught lost`.

## UI
```js
createUI(root, api)  // api: { input, getState(), act(type,payload), can(type,payload), price(), animalPrice(), saveInfo() → null|{farmName,day,season,year,money,when},
                     //        onNewGame(options), onContinue(), onSave(), onQuit(), onPause(bool), onSettings(settings), onTool(id), onSleep(hours), settings, credits:[…] }
→ { showMenu(), hideMenu(), update(dt, state, hud), event(ev), toast(text, tür), open(panel, arg), close(), isOpen(), fade(to, ms) → Promise, setLang(l), root }
// hud: { tool, prompt: null|{ verb:'<i18n anahtarı>', arg?, item?, swings?:0..1, bad? }, fishing: null|hud, target: null|{ tile?|animal?|tree?|slot? }, near:'house'|'market'|'well'|…|null, indoors, saving }
```
Paneller: `inventory market house animals almanac journal pause settings credits gameover`.
`input` (src/game/input.js): dokunmatik kontroller buraya yazar.
Eylem fiili anahtarları (`prompt.verb` → strings `v.<anahtar>`): `till water plant fertilize weed harvest clear soap cover uncover plantTree waterTree pickTree chop digBait fillCan drink feed fillWater clean collectEggs milk pet treat enterHouse market sharpen chest compost sit cast strike reel light`.
