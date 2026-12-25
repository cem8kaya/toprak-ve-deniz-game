// Toprak ve Deniz – bütünleştirme: açılış, ana döngü, kamera, oynanış.
import * as THREE from 'three';
import { env } from './shared/env.js';
import {
  walkHeight, heightAt, coastDist, onPier, pathMask, SPAWN, HOUSE, BARN, COOP, MARKET, BENCH, GOAT_PEN, HEN_YARD, clamp, lerp, smoothstep, WORLD, FARM_Y, TILE_COUNT, isFree,
} from './shared/layout.js';
import { DEFAULT_OPTIONS, TOOL_IDS } from './shared/data.js';
import { createSim, loadSim } from './sim/index.js';
import { createSky, CREDITS as C_SKY } from './assets/sky.js';
import { createSea, CREDITS as C_SEA } from './assets/sea.js';
import * as Terrain from './assets/terrain.js';
import * as Flora from './assets/flora.js';
import * as Crops from './assets/crops.js';
import * as Buildings from './assets/buildings.js';
import { createAnimals } from './assets/animals.js';
import { createPlayer } from './assets/player.js';
import { createFishing, CREDITS as C_FISH } from './assets/fishing.js';
import * as Weather from './assets/weather.js';
import * as Post from './assets/post.js';
import { createAudio } from './audio/audio.js';
import { createUI } from './ui/ui.js';
import { createInput, bindKeyboardMouse } from './game/input.js';
import { findAction } from './game/interact.js';
import { moveBody, wading, rayBoxes } from './game/physics.js';
import { mealTime, bestFood, urge } from './game/meals.js';
import { loadSettings, saveSettings, saveGame, readGame, clearGame, saveInfo, saveList, lastSlot, freeSlot, exportJSON, exportName, exportText, parseBackup, putBackup } from './game/store.js';

const TEST = !!globalThis.__TVD_TEST;
const $ = (id) => document.getElementById(id);
const nextFrame = () => (TEST ? Promise.resolve() : new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))));

// ---------------------------------------------------------------- açılış
const canvas = $('sahne'), uiRoot = $('ui'), loadEl = $('yukle');
const settings = loadSettings();
const coarse = matchMedia('(pointer: coarse)').matches;
const input = createInput(); input.touch = coarse;
let renderer, scene, camera, ctx, quality;
let sky, sea, terrain, flora, crops, buildings, animals, player, fishing, weather, post, audio, ui;
let lampPlayer, lampHouse, kb;

function fatal(msgTr, msgEn) {
  loadEl.style.display = 'grid'; loadEl.style.opacity = 1;
  loadEl.querySelector('p').textContent = settings.lang === 'en' ? msgEn : msgTr; loadEl.querySelector('i').style.display = 'none';
}
function autoQuality(gl) {
  if (TEST && globalThis.__TVD_AUTOQ) return globalThis.__TVD_AUTOQ;
  let name = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* gizli */ }
  if (/swiftshader|llvmpipe|software/i.test(name)) return 'low';
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (coarse) return cores <= 4 || mem <= 3 ? 'low' : 'medium';
  return cores >= 8 && !/intel.*(hd|uhd) graphics/i.test(name) ? 'high' : 'medium';
}
const pickQuality = () => (settings.quality === 'auto' ? autoQuality(renderer.getContext()) : settings.quality);

async function boot() {
  const bar = loadEl.querySelector('b'), txt = loadEl.querySelector('p'), en = settings.lang === 'en';
  document.documentElement.lang = settings.lang;
  const step = async (k, tr, e) => { bar.style.width = k + '%'; txt.textContent = en ? e : tr; await nextFrame(); };
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false }); }
  catch { fatal('Bu tarayıcı WebGL 2 desteklemiyor.', 'This browser does not support WebGL 2.'); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
  quality = pickQuality();
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(52, 1, 0.12, 1100);
  ctx = { THREE, env, get quality() { return quality; }, scene, camera, renderer };
  const add = (m) => { scene.add(m.group); return m; };
  await step(8, 'Gün ağarıyor…', 'Daybreak…'); sky = add(createSky(ctx));
  await step(18, 'Toprak havalanıyor…', 'Turning the soil…'); terrain = add(Terrain.createTerrain(ctx));
  await step(32, 'Deniz kabarıyor…', 'Filling the sea…'); sea = add(createSea(ctx));
  await step(44, 'Zeytinler dikiliyor…', 'Planting olive trees…'); flora = add(Flora.createFlora(ctx));
  await step(58, 'Ev badanalanıyor…', 'Whitewashing the house…'); buildings = add(Buildings.createBuildings(ctx));
  await step(68, 'Tohumlar ayıklanıyor…', 'Sorting seeds…'); crops = add(Crops.createCrops(ctx));
  await step(76, 'Keçiler uyanıyor…', 'Waking the goats…'); animals = add(createAnimals(ctx));
  player = add(createPlayer(ctx, { look: 0 })); fishing = add(createFishing(ctx, { sea }));
  await step(86, 'Bulutlar toplanıyor…', 'Gathering clouds…'); weather = add(Weather.createWeather(ctx)); post = Post.createPost(ctx);
  lampPlayer = new THREE.PointLight(0xffb866, 0, 16, 1.35); lampHouse = new THREE.PointLight(0xffb060, 0, 15, 1.7); scene.add(lampPlayer, lampHouse);
  audio = createAudio({ safe: settings.audioSafe }); audio.setVolumes(settings);
  audio.onTrouble = () => { settings.audioSafe = true; saveSettings(settings); audio.setSafe(true); };   // telefon yetişemiyor: sağlam kipe geç
  animals.onSound = (n, x, z) => audio.play(n, { x, z });
  weather.onThunder = (d) => audio.thunder?.(d);
  fishing.onEvent = onFishEvent;
  solids.push(...(Flora.FLORA_COLLIDERS || []), ...(buildings.colliders || []));
  const key = (c) => c.name.replace(/\s*\(.*/, '').toLowerCase();
  const credits = [
    { name: 'three.js r180', author: 'three.js authors', license: 'MIT', url: 'https://threejs.org', use: { tr: '3B motoru', en: '3D engine' } },
    ...[C_SKY, C_SEA, Terrain.CREDITS, Flora.CREDITS, Crops.CREDITS, Buildings.CREDITS, Weather.CREDITS, Post.CREDITS, C_FISH].flatMap((c) => c || []),
    { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW', use: { tr: 'Shader gürültüsü', en: 'Shader noise' } },
    { name: 'Better Fog', author: 'Inigo Quilez', license: 'technique', url: 'https://iquilezles.org/articles/fog/', use: { tr: 'Mesafe ve yükseklik sisi', en: 'Distance and height fog' } },
  ].filter((c, i, a) => a.findIndex((q) => key(q) === key(c)) === i);
  ui = createUI(uiRoot, {
    input, settings, credits,
    getState: () => G.sim.state, act: uiAct, can: (t, p) => { const far = farReason(t, p); return far ? { ok: false, reason: far } : G.sim.can(t, p); }, price: (...a) => G.sim.price(...a), animalPrice: (id) => G.sim.animalPrice(id),
    saveInfo, saves: SAVES, onNewGame: newGame, onContinue: continueGame, onSave: () => save(true), onQuit: quitToMenu,
    onPause: (v) => { G.uiPaused = v; if (!v) { G.indoors = false; canvas.focus?.({ preventScroll: true }); } else { kb?.drop(); input.use = false; } },
    onSettings: applySettings, onTool: selectTool, onSleep: sleep, onEat: startEat, sound: (n) => audio.play(n, { x: G.pos.x, z: G.pos.z }), setSeed: (id) => { G.seed = id; }, onLook: (n) => player.setLook(n),
  });
  kb = bindKeyboardMouse(input, canvas, {
    eat: () => { if (!G.playing || ui.isOpen()) return; const u = urge(G.sim.state), it = u?.item || bestFood(G.sim.state); if (it) startEat(it); else reasonToast('noItem'); },
    tool: (n) => { if (!G.playing) return; const i = TOOL_IDS.indexOf(G.tool); selectTool(n === 'next' ? TOOL_IDS[(i + 1) % 8] : n === 'prev' ? TOOL_IDS[(i + 7) % 8] : TOOL_IDS[n]); },
    panel: (p) => { if (!G.playing || G.busyFade || G.dead) return; if (ui.isOpen()) ui.close(); else ui.open(p); },
    escape: () => { if (!G.playing || G.busyFade || G.dead) return; if (ui.isOpen()) ui.close(); else ui.open('pause'); },
  });
  const wake = () => audio.resume();
  for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, wake, { passive: true });
  addEventListener('resize', resize); globalThis.visualViewport?.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { const h = document.hidden; audio.suspend(h); if (h) { save(); } else last = performance.now(); });
  addEventListener('pagehide', () => save());
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); save(); fatal('Grafik bağlantısı koptu. Sayfayı yenile; kaydın duruyor.', 'Graphics context lost. Reload the page; your save is safe.'); });
  resize(); enterMenu();
  await step(94, 'Son rötuşlar…', 'Final touches…');
  try {                                                                       // shader'ları son işlemin hedefine göre arka planda derle
    renderer.setRenderTarget(post.compileTarget ?? null); const job = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null);
    let on = true; const lim = performance.now() + 25000; job.finally(() => { on = false; }).catch(() => {});
    while (on && performance.now() < lim) { audio.warm(12); await new Promise((r) => setTimeout(r, 4)); }   // beklerken sesleri üret: oyunda takılma olmasın
    await Promise.race([job, 0]);
  } catch { renderer.setRenderTarget(null); }
  frame(performance.now(), true); await step(100, '', '');
  loadEl.style.opacity = 0; setTimeout(() => { loadEl.style.display = 'none'; }, 750);
  ui.showMenu();
  if (!TEST) requestAnimationFrame(loop);
  if (TEST) globalThis.__tvd = { G, ui, input, env, sky, sea, terrain, flora, crops, buildings, animals, player, fishing, weather, post, audio, renderer, scene, camera, THREE, applySettings, get saves() { return SAVES; }, quality: () => quality, lowerQuality, tune, perf: () => perf, newGame, advance, frame, selectTool, sleep, quitToMenu, continueGame, setCam: (o) => Object.assign(cam, o), cam };
}

// ---------------------------------------------------------------- durum
const G = {
  sim: null, slot: 1, playing: false, uiPaused: false, indoors: false, busyFade: false, tool: 'hand', seed: null,
  pos: { x: SPAWN.x, z: SPAWN.z }, y: FARM_Y, yaw: 0, vel: { x: 0, z: 0 }, speed: 0, sit: false, action: null, sync: 0, save: 0, saving: 0,
  stepD: 0, cast: null, charge: 0, wasUse: false, hud: {}, effort: 0, toastT: 0, menuT: 0, hurt: 0, overdrive: 0,
};
const START = { x: -8.2, z: -2.4, cam: 2.72 };   // ilk kare: tarla, kuyu, iskele ve deniz önünde
const cam = { yaw: Math.PI * 0.93, pitch: 0.42, dist: 9, x: SPAWN.x, y: FARM_Y + 1.5, z: SPAWN.z, idle: 9, far: 9 };
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), tipV = new THREE.Vector3(), focusV = new THREE.Vector3();
const FREE_SWING = { hoe: ['hoe', 1.1], sickle: ['reap', 0.85], axe: ['chop', 1.1], fork: ['fork', 1.2] };   // boşa savurma: yalnız hareket
const solids = []; // ek çarpışmalar: ağaçlar, direkler
let last = 0;
/** Uyarlanır kalite: ratio piksel oranı, low otomatik düşürülmüş kalite, fps30 tarayıcı 30 kare/sn'ye kilitli, first ilk ölçüm */
const newPerf = () => ({ t: 0, n: 0, ratio: 1, bad: 0, good: 0, low: null, fps30: false, first: 0, tried30: false });
let perf = newPerf(), wantQ = settings.quality;

function applySettings(s) {
  Object.assign(settings, s); saveSettings(settings); audio.setVolumes(settings); audio.setSafe(settings.audioSafe); document.documentElement.lang = settings.lang; ui.setLang(settings.lang);
  if (settings.quality !== wantQ) { wantQ = settings.quality; perf = newPerf(); }          // yalnız kalite seçimi değişince baştan ölç
  setQuality(perf.low && settings.quality === 'auto' ? perf.low : pickQuality()); resize();
}
function setQuality(q) { if (q === quality) return; quality = q; for (const m of [sky, sea, terrain, flora, crops, buildings, animals, weather, post]) m.setQuality?.(q); }
function lowerQuality() { perf.low = quality === 'high' ? 'medium' : 'low'; perf.ratio = 0.9; perf.bad = 0; setQuality(perf.low); resize(); }
function resize() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  const cap = { low: 1, medium: 1.5, high: 2 }[quality], pr = Math.min(devicePixelRatio || 1, cap) * perf.ratio;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.setSize(w, h, pr);
  camera.aspect = w / h; camera.fov = w < h ? 64 : 50; camera.updateProjectionMatrix();
}

/** Menünün arkasında canlı duran, ekinleri büyümüş örnek çiftlik. */
function demoSim() {
  const sim = createSim({ ...DEFAULT_OPTIONS, startAnimals: 'herd', startSeason: 1, hardships: { drought: 0, frost: 0, storm: 0, pest: 0, disease: 0 } }, 12);
  const s = sim.state, ids = ['wheat', 'tomato', 'watermelon', 'pepper', 'eggplant', 'cabbage', 'pumpkin', 'strawberry'];
  for (let i = 0; i < TILE_COUNT; i++) {
    const r = Math.floor(i / 12), t = s.tiles[i]; Object.assign(t, { s: 'tilled', m: 0.35 + ((i * 7) % 10) / 20, n: 0.7, w: 0, h: 0 });
    t.crop = { id: ids[r], g: 0.72 + ((i * 13) % 9) / 32, hp: 1, pest: 0, dead: false, ripe: ((i * 13) % 9) > 5, cuts: 0 };
  }
  ['olive', 'fig', 'apple', 'olive', 'orange', 'fig'].forEach((kind, i) => { s.orchard[i] = { kind, age: 30, grown: true, hp: 1, m: 0.8, fruit: 0.9, ripe: true }; });
  Object.assign(s.weather, { type: 'clear', temp: 25, wind: 0.6, windDir: 0.5, cloud: 0.32, fog: 0, rain: 0, snowfall: 0, storm: 0, sea: 0.25 });
  return sim;
}
function enterMenu() {
  G.playing = false; G.indoors = false; G.dead = false; G.action = null; G.cast = null; G.sit = false; G.sim = demoSim(); G.menuHour = 19.2; G.menuT = 0; input.enabled = false; player.group.visible = false;
  fishing.cancel(); syncWorld(true);
}
function startPlaying(extra) {
  G.playing = true; G.uiPaused = false; G.dead = false; G.collapsing = false; G.indoors = false; G.sit = false; G.action = null; G.cast = null; G.vel.x = G.vel.z = 0; G.hurt = 0; G.fall = null; G.woodSync = 0; G.holdType = null;
  const e = extra || {}, inside = e.x > WORLD.playMinX && e.x < WORLD.playMaxX && e.z > WORLD.playMinZ && e.z < WORLD.playMaxZ; G.pos.x = inside ? e.x : START.x; G.pos.z = inside ? e.z : START.z; G.yaw = e.yaw ?? START.cam - Math.PI; G.y = walkHeight(G.pos.x, G.pos.z);
  G.seed = (G.sim.state.inv[e.seed] > 0 ? e.seed : null) ?? Object.keys(G.sim.state.inv).find((k) => k.startsWith('seed_') && G.sim.state.inv[k] > 0) ?? null;
  cam.yaw = e.camYaw ?? START.cam; cam.pitch = 0.3; cam.dist = innerWidth < innerHeight ? 10 : 9; cam.x = G.pos.x; cam.z = G.pos.z; cam.y = G.y + 1.4;
  player.setLook(G.sim.state.options.look || 0); player.group.visible = true; player.stop(); selectTool(TOOL_IDS.includes(e.tool) ? e.tool : 'hand'); input.enabled = true;
  syncWorld(true); ui.hideMenu(); G.sim.drain(); audio.suspend(false);
}
async function newGame(options) {
  if (G.busyFade) return; G.busyFade = true; await ui.fade(1, TEST ? 0 : 450);
  const o = { ...DEFAULT_OPTIONS, ...options }; o.seed = options.seed && options.seed !== 1 ? options.seed : (Date.now() % 1e9) | 0;
  G.slot = options.slot || freeSlot() || lastSlot() || 1; delete o.slot; G.sim = createSim(o, o.seed); if (o.startSeason === 3) { G.sim.state.weather.ground.snow = 0.75; } startPlaying(); save(); G.busyFade = false; await ui.fade(0, TEST ? 0 : 700);
}
async function continueGame(slot) {
  if (G.busyFade) return; slot = slot || lastSlot(); if (G.playing) save();
  const g = readGame(slot), sim = g && loadSim(g.sim); if (!sim) { ui.toast(settings.lang === 'en' ? 'The save could not be read.' : 'Kayıt okunamadı.', 'bad'); return; }
  if (G.busyFade) return; G.busyFade = true; await ui.fade(1, TEST ? 0 : 400); if (ui.isOpen()) ui.close(); G.slot = slot; G.sim = sim; startPlaying(g.extra); G.busyFade = false; await ui.fade(0, TEST ? 0 : 600);
}
async function quitToMenu() {
  save(); G.busyFade = true; await ui.fade(1, TEST ? 0 : 350); ui.close(); enterMenu(); ui.showMenu(); G.busyFade = false; await ui.fade(0, TEST ? 0 : 500);
}
function save(manual) {
  if (!G.playing || !G.sim?.state.player.alive) return;
  saveGame(G.sim, { x: G.pos.x, z: G.pos.z, yaw: G.yaw, camYaw: cam.yaw, tool: G.tool, seed: G.seed }, G.slot); G.saving = manual ? 2 : 1.2;
}


// ---- kayıt yedeği
let dlApi = null;   // claude.ai sayfasında indirme ancak bu arabirimle olur; başka sitede düz bağlantı yeter
globalThis.claude?.use?.('downloads').then((d) => { dlApi = d; }, () => {});
const flushSave = (n) => { if (G.playing && n === G.slot) save(); };
/** Kaydı dosya olarak verir. Dönüş: true | false (kullanıcı vazgeçti ya da tarayıcı izin vermedi) */
async function backupFile(n) {
  flushSave(n); const data = exportJSON(n), filename = exportName(n); if (!data) return false;
  if (dlApi) { try { await dlApi.save({ filename, data }); return true; } catch { return false; } }
  try { const u = URL.createObjectURL(new Blob([data], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true; } catch { return false; }
}
/** Yedek metnini denetleyip ilk boş yere koyar. Dönüş: { ok, slot } | { ok: false, why: 'bad' | 'full' | 'store' } */
async function restoreBackup(text) {
  const g = await parseBackup(text); if (!g || !loadSim(g.sim)) return { ok: false, why: 'bad' };
  const n = putBackup(g); return n > 0 ? { ok: true, slot: n } : { ok: false, why: n < 0 ? 'store' : 'full' };
}

/** Arayüzün kayıt işlemleri */
const SAVES = {
  list: saveList, free: freeSlot, last: lastSlot, active: () => (G.playing ? G.slot : 0), file: backupFile, text: (n) => { flushSave(n); return exportText(n); }, restore: restoreBackup, remove: (n) => { if (!(G.playing && n === G.slot)) clearGame(n); }, canFile: () => !globalThis.claude?.use || !!dlApi,
};

// ---------------------------------------------------------------- eylemler
function selectTool(id) {
  if (!id || G.action) return;
  if (G.cast && id !== 'rod') stopFishing();
  G.tool = id; player.setTool(id); if (G.sit) { G.sit = false; player.stop(); }
}
function reasonToast(reason) { if (G.toastT > 0) return; G.toastT = 1.4; ui.event({ type: 'reason', reason }); }
/** Panellerden uzaktan iş yaptırma: ağıl, pazar ve ev işleri ancak oradayken olur. Dönüş: red kodu | null */
function farReason(type, p = {}) {
  const inPen = (r) => G.pos.x > r.minX - 2.5 && G.pos.x < r.maxX + 2.5 && G.pos.z > r.minZ - 2.5 && G.pos.z < r.maxZ + 2.5, by = (o, d) => Math.hypot(G.pos.x - o.x, G.pos.z - o.z) < d;
  let pen = null;
  if (['feed', 'fillWater', 'clean'].includes(type)) pen = p.pen; else if (['milk', 'treat', 'pet'].includes(type)) pen = G.sim.state.animals.find((a) => a.id === p.id)?.kind; else if (type === 'collectEggs') pen = 'chicken';
  if (pen === 'goat' && !inPen(GOAT_PEN)) return 'farGoat'; if (pen === 'chicken' && !inPen(HEN_YARD)) return 'farCoop';
  if (['buy', 'sell', 'buyAnimal', 'sellAnimal'].includes(type) && !by(MARKET, 7)) return 'farMarket';
  if (['cook', 'light', 'rest', 'sleep'].includes(type) && !by(HOUSE.door, 5)) return 'farHouse';
  return null;
}
/** UI panellerinden gelen işlemler (pazar, mutfak, yemek …) */
function uiAct(type, payload = {}) {
  const far = farReason(type, payload); if (far) return { ok: false, reason: far };
  const r = G.sim.act(type, payload); drainEvents();
  if (r.ok) {
    const snd = { light: 'fire', sharpen: 'sharpen', feed: 'fork', fillWater: 'pour', clean: 'fork', drinkWell: 'drink', collectEggs: 'rustle' }[type]; if (snd) audio.play(snd, { x: G.pos.x, z: G.pos.z });
    if (['cook', 'rest'].includes(type)) syncWorld(true); else G.sync = 0;
  }
  return r;
}
/** Yemek: çiftçi durur, lokma lokma yer; yürürse yarım kalır ve yiyecek harcanmaz. */
function startEat(item) {
  if (!G.playing || G.busyFade || G.collapsing || G.dead || G.action) return { ok: false, reason: 'invalid' };
  const chk = G.sim.can('eat', { item }); if (!chk.ok) { if (!ui.isOpen()) reasonToast(chk.reason); return chk; }
  if (ui.isOpen()) ui.close(); if (G.cast) stopFishing(); if (G.sit) { G.sit = false; player.stop(); G.pos.z += 0.5; }
  const m = mealTime(item), drink = item === 'milk'; G.vel.x = G.vel.z = 0;
  G.action = { type: 'eat', verb: 'eat', item, payload: { item }, x: G.pos.x, z: G.pos.z, t: 0, max: 99, loop: m.total, cancel: true }; G.faceTo = cam.yaw - 0.55;   // yüzü kameraya dönük yesin
  player.play(drink ? 'drink' : 'eat', { duration: m.bite, loop: true, onImpact: () => audio.play(drink ? 'drink' : 'eat', { x: G.pos.x, z: G.pos.z }) });
  return { ok: true };
}
async function sleep(hours) {
  if (G.busyFade) return { ok: false, reason: 'invalid' };
  const chk = G.sim.can('sleep', { hours }); if (!chk.ok) return chk;
  G.busyFade = true; await ui.fade(1, TEST ? 0 : 900);
  const r = G.sim.act('sleep', { hours }); ui.close(); G.indoors = false;
  G.pos.x = HOUSE.door.x + 0.6; G.pos.z = HOUSE.door.z + 2; G.yaw = 0.4; cam.yaw = 0.95; cam.pitch = 0.24; syncWorld(true); weather.setChimney?.(G.sim.state.stove.left > 0);
  save(); drainEvents(); if (!TEST) await new Promise((q) => setTimeout(q, 500)); G.busyFade = false; await ui.fade(0, TEST ? 0 : 1100); return r;
}
function doAction(a) {
  if (G.action || G.busyFade) return;
  if (a.panel) {
    if (a.panel === 'house') { G.indoors = true; audio.play('door', { x: HOUSE.door.x, z: HOUSE.door.z }); }
    player.stop(); G.vel.x = G.vel.z = 0; ui.open(a.panel); return;
  }
  if (a.sit) { G.sit = true; G.pos.x = BENCH.x; G.pos.z = BENCH.z + 0.25; G.yaw = 0; player.setTool('hand'); player.play('sit', { loop: true }); return; }
  if (a.cast || !a.type) return;
  if (a.empty) { reasonToast('noWater'); return; }
  const chk = G.sim.can(a.type, a.payload); if (!chk.ok) { reasonToast(chk.reason); return; }
  if (a.tool && a.tool !== G.tool) { G.tool = a.tool; player.setTool(a.tool); }
  const dx = a.x - G.pos.x, dz = a.z - G.pos.z; if (Math.hypot(dx, dz) > 0.25) G.faceTo = Math.atan2(dx, dz);
  G.vel.x = G.vel.z = 0;
  const tired = 1 - G.sim.state.player.needs.stamina / 100, dur = a.dur * (1 + tired * 0.45);
  G.action = a; a.t = 0; a.max = a.loop ? 99 : dur + 1.5;
  if (a.verb === 'milk' || a.verb === 'pet') { animals.react(a.payload.id, a.verb); }
  if (a.type === 'fillCan' || a.type === 'sharpen') audio.play(a.sound, { x: a.x, z: a.z });
  if (a.loop) { player.play(a.anim, { duration: a.dur, loop: true, onImpact: () => { if (a.type === 'milk') audio.play('milk', { x: a.x, z: a.z, vol: 0.8 }); if (a.type === 'sharpen') { player.toolTip?.(tipV); weather.burst('spark', tipV.x, tipV.y, tipV.z, { count: 8, scale: 0.6 }); } } }); return; }
  const lead = Math.min(0.14, audio.health.latency / 1000), early = a.sound && !['milk', 'fillCan', 'sharpen'].includes(a.type) && lead > 0.03;
  player.play(a.anim, { duration: dur, lead, onLead: early ? () => { a.sounded = true; audio.play(a.sound, { x: a.x, z: a.z }); } : null, onImpact: () => impact(a), onDone: () => { G.action = null; } });
}
function impact(a) {
  if (a.hit) return; a.hit = true;
  const hx = a.x, hz = a.z, hy = walkHeight(hx, hz) + (a.type === 'chop' ? 1.0 : 0.12), dx = Math.sin(G.yaw), dz = Math.cos(G.yaw);
  const r = G.sim.act(a.type, a.payload);
  if (!r.ok) { reasonToast(r.reason); drainEvents(); return; }
  if (a.sound && !a.sounded && !['milk', 'fillCan', 'sharpen'].includes(a.type)) audio.play(a.sound, { x: hx, z: hz });
  if (a.burst) weather.burst(a.burst, hx, hy, hz, { dirX: -dx, dirZ: -dz });
  if (a.target?.tile >= 0) { crops.shake(a.target.tile); }
  if (a.type === 'chop') {
    if (r.done) { const i = a.payload.tree; const T = flora.fellTree(i, dx, dz) || 1.6; G.woodSync = T + 1.4; audio.play('chop', { x: hx, z: hz, pitch: 0.7 }); G.fall = { t: T, x: hx + dx * 3.5, z: hz + dz * 3.5 }; }
    else flora.shakeTree(a.payload.tree);
  }
  if (a.type === 'feed') animals.react(-1, 'feed');
  if (a.type === 'treat') animals.react(a.payload.id, 'feed');
  if (settings.shake && ['till', 'chop', 'digBait', 'plantTree'].includes(a.type)) G.kick = 0.09;
  drainEvents(); G.sync = 0;
}

// ---- balık
function beginCharge(a) { G.cast = { phase: 'charge', p: 0, spot: a.spot }; }
function releaseCast() {
  const c = G.cast; if (!c || c.phase !== 'charge') return; const power = clamp(c.p < 0.12 ? 0.6 : c.p, 0.25, 1); c.phase = 'throw';
  const s = G.sim.state, wr = G.sim.act('wearTool', { tool: 'rod' }); drainEvents(); if (!wr.ok) { G.cast = null; reasonToast(wr.reason); return; }
  audio.play('cast', { x: G.pos.x, z: G.pos.z });
  player.play('cast', { duration: 0.95, onImpact: () => {
    player.rodTip(tipV); const bait = !!wr.bait;
    fishing.cast({ from: tipV, dirX: Math.sin(G.yaw), dirZ: Math.cos(G.yaw), power, spot: c.spot, season: s.time.season, hour: s.time.minute / 60, weather: s.weather, rough: s.weather.sea, bait }); c.phase = 'fish';
  }, onDone: () => { if (G.cast) player.play('reel', { loop: true }); } });
}
function stopFishing() { if (!G.cast) return; G.cast = null; fishing.cancel(); player.stop(); player.setRodBend?.(0); }
function onFishEvent(type, d = {}) {
  const at = { x: d.x ?? G.pos.x, z: d.z ?? G.pos.z };
  if (type === 'land') { audio.play('splash', { ...at, vol: 0.5 }); weather.burst('splash', at.x, sea.waveAt(at.x, at.z), at.z, { scale: 0.7 }); }
  if (type === 'nibble') audio.play('bite', { ...at, vol: 0.5 });
  if (type === 'bite') { audio.play('bite', at); weather.burst('splash', at.x, sea.waveAt(at.x, at.z), at.z, { scale: 0.8 }); }
  if (type === 'fight') player.play('hook', { duration: 0.5, onDone: () => { if (G.cast) player.play('reel', { loop: true }); } });
  if (type === 'reel') audio.play('reel', { x: G.pos.x, z: G.pos.z, vol: 0.6 });
  if (type === 'jump') { audio.play('splash', { ...at, vol: d.ambient ? 0.5 : 1 }); weather.burst('splash', at.x, sea.waveAt(at.x, at.z), at.z, { scale: 1.3 }); }
  if (type === 'caught') {
    audio.play('fishflop', { x: G.pos.x, z: G.pos.z }); audio.play('splash', at);
    G.sim.act('addFish', { fish: d.fish, kg: d.kg }); drainEvents(); G.cast = null; player.stop(); player.setRodBend?.(0); G.sync = 0;
  }
  if (type === 'lost') { if (d.reason) ui.event({ type: 'fishLost', reason: d.reason, fish: d.fish }); G.cast = null; player.stop(); player.setRodBend?.(0); }
}

// ---- sim olayları
function drainEvents() {
  for (const ev of G.sim.drain()) {
    ui.event(ev);
    if (ev.type === 'animalBorn') audio.play(ev.kind === 'goat' ? 'bleat_kid' : 'chick', {});
    if (ev.type === 'animalSick') animals.react(ev.id, 'sick');
    if (ev.type === 'collapsed') onCollapse();
    if (ev.type === 'died') { G.dead = true; player.play('collapse', { duration: 1.6 }); input.enabled = false; clearGame(G.slot); setTimeout(() => { if (G.dead && G.playing) ui.open('gameover', ev); }, TEST ? 0 : 2400); }
    if (ev.type === 'needCritical') G.hurt = 1;
  }
}
function onCollapse() {
  if (G.collapsing) return;
  if (G.busyFade) { stopFishing(); player.stop(); return; }                   // uykuda bayıldı: ekran zaten karanlık, evde uyanacak
  G.collapsing = true; if (ui.isOpen()) ui.close(); stopFishing(); player.play('collapse', { duration: 1.6 }); input.enabled = false;
  const done = () => { G.pos.x = HOUSE.door.x + 0.6; G.pos.z = HOUSE.door.z + 2; G.yaw = 0.4; cam.yaw = 0.95; cam.pitch = 0.24; player.stop(); selectTool('hand'); syncWorld(true); G.collapsing = false; input.enabled = true; save(); ui.fade(0, TEST ? 0 : 1200); };
  if (TEST) { done(); return; } setTimeout(async () => { if (ui.isOpen()) ui.close(); await ui.fade(1, 900); done(); }, 1500);
}

function syncWorld(force) {
  const s = G.sim.state; terrain.syncTiles(s.tiles); crops.syncTiles(s.tiles); crops.syncOrchard(s.orchard); animals.sync(s.animals);
  if (force || !(G.woodSync > 0)) flora.syncWoods(s.woods); G.sync = 0.4;
}

// ---------------------------------------------------------------- adım
const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

function stepGame(dt) {
  const s = G.sim.state, needs = s.player.needs, busy = !!G.action || G.busyFade || G.collapsing || !s.player.alive;
  if (G.action?.cancel && Math.hypot(input.moveX, input.moveY) > 0.35) { ui.event({ type: 'mealStopped', item: G.action.item }); G.action = null; player.stop(); player.setTool(G.tool); return; }
  // hareket
  let mx = busy ? 0 : input.moveX, my = busy ? 0 : input.moveY; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  if (G.cast && ml > 0.3) { if (fishing.active && G.hud.fishing?.phase !== 'wait' && G.cast.phase === 'fish') { mx = my = 0; } else stopFishing(); }
  if (G.sit && ml > 0.2) { G.sit = false; player.setTool(G.tool); player.stop(); G.pos.z += 0.5; }
  const wade = wading(G.pos.x, G.pos.z), canRun = needs.stamina > 6, run = input.run && canRun && ml > 0.5;
  const weak = 0.62 + 0.38 * smoothstep(0, 30, Math.min(needs.stamina, needs.health, needs.food + 12));
  const top = (run ? 4.3 : 2.15) * weak * (wade ? 0.55 : 1) * (1 - 0.18 * s.weather.ground.snow) * (0.35 + 0.65 * Math.min(1, ml));
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);                      // kamera yönü: oyuncudan kameraya; ileri = tersi
  const wx = -sy * my + cy * mx, wz = -cy * my - sy * mx, acc = 1 - Math.exp(-dt * (ml > 0.05 ? 9 : 13));
  G.vel.x = lerp(G.vel.x, ml > 0.05 ? wx / Math.max(ml, 1e-3) * Math.min(1, ml) * top / Math.max(0.35 + 0.65 * Math.min(1, ml), 0.01) : 0, acc);
  G.vel.z = lerp(G.vel.z, ml > 0.05 ? wz / Math.max(ml, 1e-3) * Math.min(1, ml) * top / Math.max(0.35 + 0.65 * Math.min(1, ml), 0.01) : 0, acc);
  const ox = G.pos.x, oz = G.pos.z;
  if (!G.sit && Math.hypot(G.vel.x, G.vel.z) > 0.02) moveBody(G.pos, G.vel.x * dt, G.vel.z * dt, s.woods, solids);
  const moved = Math.hypot(G.pos.x - ox, G.pos.z - oz); G.speed = lerp(G.speed, dt > 0 ? moved / dt : 0, 1 - Math.exp(-dt * 12));
  if (ml > 0.05 && !busy && !G.cast) { G.yaw = turn(G.yaw, Math.atan2(G.vel.x, G.vel.z), 1 - Math.exp(-dt * 11)); G.faceTo = null; }
  else if (G.faceTo != null) { G.yaw = turn(G.yaw, G.faceTo, 1 - Math.exp(-dt * 14)); if (!G.action) G.faceTo = null; }
  G.y = lerp(G.y, walkHeight(G.pos.x, G.pos.z), 1 - Math.exp(-dt * 16));
  // ayak sesi
  if (G.fall && (G.fall.t -= dt) <= 0) { const f = G.fall; G.fall = null; audio.play('treefall', f); weather.burst('dust', f.x, walkHeight(f.x, f.z) + 0.2, f.z, { count: 40, scale: 1.6 }); if (settings.shake) G.kick = 0.16; }
  G.stepD += moved; if (G.stepD > (run ? 1.25 : 0.78)) {
    G.stepD = 0; const x = G.pos.x, z = G.pos.z, d = coastDist(x, z);
    const n = onPier(x, z) ? 'step_wood' : wade ? 'step_water' : s.weather.ground.snow > 0.35 ? 'step_snow' : d < 16 ? 'step_sand' : s.weather.ground.wet > 0.5 && (pathMask(x, z) > 0.4 || !isFree(x, z, 0)) ? 'step_mud' : 'step_grass';
    audio.play(n, { x, z, vol: run ? 0.9 : 0.55 }); if (wade) { sea.ripple(x, z, 0.5); weather.burst('splash', x, 0.05, z, { count: 6, scale: 0.4 }); } else if (run && s.weather.ground.wet < 0.3 && d < 40 && n !== 'step_wood') weather.burst(n === 'step_snow' ? 'snow' : 'dust', x, G.y + 0.05, z, { count: 3, scale: 0.5 });
  }
  // zaman
  const opt = s.options, perSec = 1440 / (opt.dayMinutes * 60), nearFire = s.stove.left > 0 && Math.hypot(G.pos.x - HOUSE.x, G.pos.z - HOUSE.z) < 6;
  G.effort = lerp(G.effort, G.action ? 0.5 : G.speed > 3 ? 0.65 : G.speed > 0.4 ? 0.25 : 0, 1 - Math.exp(-dt * 4));
  const sheltered = Math.abs(G.pos.x - BENCH.x) < 5 && Math.abs(G.pos.z - (HOUSE.z + 4.4)) < 2;
  G.sim.tick(dt * perSec * (G.sit ? 4 : 1), { effort: G.sit ? 0 : G.effort, indoors: false, nearFire, wading: wade, sheltered, resting: G.sit });
  drainEvents();
  // eylem seçimi
  if (G.action) {
    const a = G.action; a.t += dt; if (a.loop && a.t >= a.loop) { impact(a); player.stop(); G.action = null; } else if (a.t > a.max) G.action = null;
  }
  G.toastT = Math.max(0, G.toastT - dt);
  let pr = null; const cand = G.action || G.cast || busy || G.sit ? null : findAction({ sim: G.sim, tool: G.tool, seed: G.seed, pos: G.pos, yaw: G.yaw, animals });
  const press = input.usePressed || input.interactPressed; const justUse = input.usePressed;
  if (cand && !cand.idle) {
    let bad = cand.empty ? 'noWater' : null; if (!bad && cand.type) { const c = G.sim.can(cand.type, cand.payload); if (!c.ok) bad = c.reason; } cand.bad = bad;
    pr = { verb: cand.verb, arg: cand.arg, item: cand.item, swings: cand.swings, bad };
    if (cand.cast) { if (press) beginCharge(cand); }
    else if (press || (input.use && cand.repeat && G.holdOk && cand.type === G.holdType && !G.wasPanel)) { doAction(cand); G.holdOk = true; G.holdType = cand.type || null; }   // basılı tutma yalnız aynı işi sürdürür
  } else if (justUse && !cand && !G.cast && !busy && !G.sit) {
    const f = FREE_SWING[G.tool]; if (G.tool === 'rod') reasonToast('invalidSpot');
    else if (f) { const d = f[1]; G.vel.x = G.vel.z = 0; G.action = { t: 0, max: d + 1 }; player.play(f[0], { duration: d, onImpact: () => audio.play('rustle', { x: G.pos.x, z: G.pos.z, vol: 0.4 }), onDone: () => { G.action = null; } }); }
  }
  if (!input.use) G.holdOk = false; else if (press) G.holdOk = true;
  input.direct = ['bite', 'fight'].includes(G.hud.fishing?.phase);          // beklerken kamerayı sürüklemek balığı ürkütmesin
  G.target = cand?.target || (G.action?.target ?? null);
  const hl = cand?.target?.tile ?? -1; terrain.highlight(hl, hl < 0 ? null : cand.bad || cand.empty ? 'no' : cand.idle ? null : 'ok');
  // olta
  G.hud.fishing = null;
  if (G.cast) {
    if (G.cast.phase === 'charge') { G.cast.p = Math.min(1, G.cast.p + dt * 0.85); pr = { verb: 'cast', swings: G.cast.p }; if (!input.use) releaseCast(); }
    else { player.rodTip(tipV); const h = fishing.update(dt, { tip: tipV, hold: input.use, tap: press }); G.hud.fishing = h; if (h) { player.setRodBend?.(h.phase === 'fight' ? h.tension : 0); pr = h.hint === 'strike' ? { verb: 'strike' } : h.phase === 'fight' ? { verb: 'reel' } : null; } }
  } else fishing.update(dt, null);
  if (G.sit) pr = { verb: 'sit', arg: 'resting' };
  G.hud.meal = G.action?.type === 'eat'; if (G.hud.meal) pr = { verb: 'eat', item: G.action.item, arg: 'resting', swings: G.action.t / G.action.loop };
  G.wasUse = input.use; G.hud.prompt = pr;
  // bozulma güvenliği: aç/üşümüş göstergeleri
  G.hurt = Math.max(needs.health < 25 ? 0.6 : 0, G.hurt - dt * 0.5);
  post.set({ tired: 1 - smoothstep(4, 32, Math.min(needs.stamina, needs.sleep)), cold: 1 - smoothstep(8, 38, needs.warmth), hurt: G.hurt, underRoof: 0 });
  player.setTired(1 - smoothstep(5, 55, Math.min(needs.stamina, needs.sleep)));
  player.setMotion({ speed: G.speed, wading: wade });
  if (s.weather.temp < 4 && weather.breath) { G.breath = (G.breath || 0) - dt; if (G.breath < 0) { G.breath = 2.6 - G.effort * 1.4; weather.breath(G.pos.x + Math.sin(G.yaw) * 0.2, G.y + 1.5, G.pos.z + Math.cos(G.yaw) * 0.2, Math.sin(G.yaw), Math.cos(G.yaw)); } }
  G.save += dt; if (G.save > 40) { G.save = 0; save(); }
}

const CAM_BOXES = [
  [HOUSE, 5.6], [BARN, 5.4], [COOP, 3.0], [MARKET, 2.6],
].map(([b, h]) => ({ minX: b.x - b.w / 2 - 0.25, maxX: b.x + b.w / 2 + 0.25, minZ: b.z - b.d / 2 - 0.25, maxZ: b.z + b.d / 2 + 0.25, minY: FARM_Y - 1, maxY: FARM_Y + h }));

function stepCamera(dt) {
  const sens = 0.0052 * settings.camSens; if (input.lookX || input.lookY) cam.idle = 0; else cam.idle += dt;
  cam.yaw -= input.lookX * sens; cam.pitch = clamp(cam.pitch + input.lookY * sens * 0.8 * (settings.invertY ? -1 : 1), -0.12, 1.32);
  cam.dist = clamp(cam.dist * Math.pow(1.1, input.zoom), 3.2, 26); input.lookX = input.lookY = input.zoom = 0;
  if (input.touch && G.speed > 1 && cam.idle > 1.2 && !G.action) { const back = G.yaw + Math.PI; let d = (back - cam.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; if (Math.abs(d) < 2.4) cam.yaw += d * (1 - Math.exp(-dt * 0.7)); }
  const k = 1 - Math.exp(-dt * 10); cam.x = lerp(cam.x, G.pos.x, k); cam.z = lerp(cam.z, G.pos.z, k); cam.y = lerp(cam.y, G.y + 1.35, k);
  const cp = Math.cos(cam.pitch), dx = Math.sin(cam.yaw) * cp, dy = Math.sin(cam.pitch), dz = Math.cos(cam.yaw) * cp;
  let d = cam.dist; V.set(cam.x, cam.y, cam.z); V2.set(cam.x + dx * d, cam.y + dy * d, cam.z + dz * d);
  d *= Math.max(0.14, rayBoxes(V, V2, CAM_BOXES) * 0.96);
  for (let i = 1; i <= 6; i++) { const q = d * i / 6, y = heightAt(cam.x + dx * q, cam.z + dz * q) + 0.35; if (cam.y + dy * q < y && dy < 0.25) { d = Math.max(1.2, d * (i - 0.8) / 6); break; } }
  cam.far = d < cam.far ? lerp(cam.far, d, 1 - Math.exp(-dt * 24)) : lerp(cam.far, d, 1 - Math.exp(-dt * 4));
  camera.position.set(cam.x + dx * cam.far, cam.y + dy * cam.far, cam.z + dz * cam.far);
  camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.3, 0.45);
  if (G.kick > 0) { G.kick = Math.max(0, G.kick - dt * 0.5); camera.position.y -= G.kick * Math.sin(env.uTime.value * 60) * 0.5; }
  camera.lookAt(cam.x, cam.y + 0.1, cam.z); camera.updateMatrixWorld();
}
function stepMenuCamera(dt) {
  G.menuT += dt; const t = G.menuT * 0.035, tall = innerWidth < innerHeight;
  // çiftliğin üstünden güneybatıya: tarla, kuyu, iskele, deniz ve batan güneş aynı karede; ağır ağır süzülür
  camera.position.set((tall ? 13 : 12) + Math.sin(t) * 3.2, 7.2 + Math.sin(t * 0.7) * 0.9, (tall ? -15 : -9) + Math.cos(t * 0.8) * 1.6);
  camera.lookAt(-13 + Math.sin(t * 0.6) * 1.5, tall ? 3.0 : 3.4, 15); camera.updateMatrixWorld();
}

const skyIn = { hour: 12, season: 0, seasonT: 0, cloud: 0, fog: 0, rain: 0, storm: 0, flash: 0, dry: 0, focus: focusV };
const wxIn = {}, bldIn = {}, anIn = { player: new THREE.Vector3() }, audIn = {};
function updateWorld(dt) {
  const s = G.sim.state, w = s.weather, hour = G.playing ? s.time.minute / 60 : G.menuHour;
  env.uTime.value += dt;
  const sT = (s.time.dayOfSeason - 1 + s.time.minute / 1440) / s.options.seasonDays;
  env.uSeason.value = s.time.season + clamp(sT, 0, 0.9999); env.uWet.value = w.ground.wet; env.uSnow.value = w.ground.snow; env.uRain.value = w.rain; env.uDry.value = w.ground.dry;
  env.uWind.value.set(Math.cos(w.windDir) * w.wind, Math.sin(w.windDir) * w.wind);
  if (G.playing) focusV.set(G.pos.x, G.y, G.pos.z); else focusV.set(-9, FARM_Y, 4);
  env.uPlayer.value.copy(focusV); if (!G.playing) env.uPlayer.value.y = -50;
  Object.assign(skyIn, { hour, season: s.time.season, seasonT: clamp(sT, 0, 1), cloud: w.cloud, fog: w.fog, rain: w.rain, storm: w.storm, flash: weather.flash || 0, dry: w.ground.dry }); sky.update(dt, skyIn);
  sea.update(dt, { rough: w.sea }); terrain.update(dt); flora.update(dt); crops.update(dt);
  bldIn.stove = s.stove.left > 0; bldIn.pens = s.pens; bldIn.compost = s.compost; bldIn.marketOpen = s.market.open; bldIn.hour = hour; buildings.update(dt, bldIn);
  anIn.player.copy(focusV); if (!G.playing) anIn.player.set(0, -50, -200); anIn.hour = hour; anIn.rain = w.rain; anIn.pens = s.pens; animals.update(dt, anIn);
  if (G.playing) {
    player.group.position.set(G.pos.x, G.y, G.pos.z); player.group.rotation.y = G.yaw;
    const dark = env.uNight.value > 0.55; if (dark !== G.lamp) { G.lamp = dark; player.setLantern(dark); }
    player.update(dt);
  }
  lampPlayer.intensity = G.playing && G.lamp ? 6 + Math.sin(env.uTime.value * 9) * 0.22 : 0;
  if (lampPlayer.intensity) { const p = player.lanternPos(lampPlayer.position) || lampPlayer.position; lampPlayer.position.set(p.x + (p.x - G.pos.x) * 1.6 + Math.sin(G.yaw) * 0.5, p.y + 0.75, p.z + (p.z - G.pos.z) * 1.6 + Math.cos(G.yaw) * 0.5); }
  let bl = null, bd = 1e9; for (const l of buildings.lanterns) { const d = (l.x - focusV.x) ** 2 + (l.z - focusV.z) ** 2; if (d < bd) { bd = d; bl = l; } }
  // en yakın fener değişince ışık sönüp yeni yerinde yanar (sıçrama görünmesin)
  if (bl && bl !== G.lampAt && (G.lampK = (G.lampK || 0) - dt * 3) <= 0) { G.lampAt = bl; G.lampK = 0; lampHouse.position.copy(bl); } else if (bl === G.lampAt) G.lampK = Math.min(1, (G.lampK || 0) + dt * 3);
  lampHouse.intensity = 14 * smoothstep(0.35, 0.8, env.uNight.value) * clamp(G.lampK, 0, 1);
  Object.assign(wxIn, { rain: w.rain, snowfall: w.snowfall, storm: w.storm, fog: w.fog, wind: w.wind, season: s.time.season, hour, temp: w.temp, cloud: w.cloud }); weather.update(dt, wxIn, focusV);
  G.chim = (G.chim || 0) - dt; if (G.chim < 0) { G.chim = 1; weather.setChimney?.(s.stove.left > 0 || !G.playing); }
  Object.assign(audIn, { hour, season: s.time.season, rain: w.rain, storm: w.storm, wind: w.wind, snowfall: w.snowfall, coast: Math.max(0, coastDist(focusV.x, focusV.z)) * (onPier(focusV.x, focusV.z) ? 0 : 1), rough: w.sea, indoors: G.indoors, stove: s.stove.left > 0 && (G.indoors || Math.hypot(focusV.x - HOUSE.x, focusV.z - HOUSE.z) < 5), night: env.uNight.value, temp: w.temp, idle: !G.playing, paused: G.playing && G.uiPaused && !G.indoors });
  audio.setListener(focusV.x, focusV.z, cam.yaw + Math.PI); audio.update(dt, audIn);
}

/** Oyun mantığını dt kadar ilerletir (çizmeden). */
function advance(dt) {
  const paused = G.uiPaused || G.dead;
  if (G.playing) {
    if (!paused) stepGame(dt); else { G.hud.prompt = null; G.speed = 0; player.setMotion({ speed: 0, wading: false }); }
    if (!paused || G.indoors) stepCamera(dt); else { input.lookX = input.lookY = input.zoom = 0; }
    G.wasPanel = paused;
  } else stepMenuCamera(dt);
  input.usePressed = input.interactPressed = false; if (input.toolSelect) { selectTool(input.toolSelect); input.toolSelect = null; }
  if (G.woodSync > 0) { G.woodSync -= dt; if (G.woodSync <= 0) flora.syncWoods(G.sim.state.woods); }
  G.sync -= dt; if (G.sync <= 0) syncWorld(false);
  updateWorld(G.uiPaused && G.playing && !G.indoors ? dt * 0.35 : dt);
  G.saving = Math.max(0, G.saving - dt);
  Object.assign(G.hud, { tool: G.tool, seed: G.seed, target: G.target, near: null, indoors: G.indoors, saving: G.saving > 0, sit: G.sit });
  ui.update(dt, G.sim.state, G.hud);
}
function frame(now, first) {
  const dt = first ? 1 / 60 : clamp((now - last) / 1000, 0.001, 0.066); last = now; advance(dt);
  camera.updateMatrixWorld(); renderer.info.reset(); sea.beforeRender?.(renderer, scene, camera); post.render(dt); return dt;
}
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden) return;
  const raw = now - last; frame(now); if (settings.fps && raw > 0 && raw < 2000) meter(raw); else if (!settings.fps && fpsM.n) { fpsM.n = 0; ui.fps(null); }
  if (raw > 0 && raw < 2000) { perf.t += Math.min(raw, 500); perf.n++; }
  if (perf.n >= (perf.t > 6000 ? 12 : 80)) { const ms = perf.t / perf.n; perf.t = perf.n = 0; tune(ms); }
}
/** Kare/sn göstergesi: yarım saniyede bir ortalama ve en uzun kare; yanında o anki kalite ve ses kesintisi sayısı */
const fpsM = { t: 0, n: 0, mx: 0 };
function meter(raw) {
  fpsM.t += raw; fpsM.n++; fpsM.mx = Math.max(fpsM.mx, raw); if (fpsM.t < 500) return; const a = audio.health;
  ui.fps({ fps: Math.round(1000 * fpsM.n / fpsM.t), worst: Math.round(fpsM.mx), quality, res: Math.round(100 * perf.ratio), drops: a.drops, latency: a.latency, safe: a.safe }); fpsM.t = fpsM.mx = 0; fpsM.n = 0.001;
}
/** Ortalama kare süresine göre piksel oranını, yetmezse kaliteyi düşürür. */
function tune(ms) {
  if (perf.fps30) { if (ms < 36.5) return; perf.fps30 = false; }              // düşük güç kipi vb.: 30 kare/sn sınırı, çözünürlük düşürmek boşuna
  if (ms > 27) {
    perf.first ||= ms; perf.good = 0;
    if (perf.ratio > 0.62) { perf.ratio = Math.max(0.6, perf.ratio * (ms > 60 ? 0.7 : 0.85)); resize(); return; }
    if (settings.quality === 'auto' && quality !== 'low') { if (++perf.bad > 1 || ms > 60) lowerQuality(); return; }
    // en alta indik ve süre hâlâ ilk ölçümdeki ~33 ms: GPU değil, tarayıcı sınırlıyor -> görüntüyü geri ver
    if (!perf.tried30 && Math.abs(ms - 33.3) < 2.2 && Math.abs(perf.first - 33.3) < 2.2) { perf.tried30 = perf.fps30 = true; perf.low = null; perf.ratio = 1; setQuality(pickQuality()); resize(); }
  } else if (ms < 17.6 && perf.ratio < 1 && ++perf.good > 5) { perf.good = 0; perf.ratio = Math.min(1, perf.ratio * 1.08); resize(); }
}

boot().catch((e) => { console.error(e); fatal('Oyun açılamadı: ' + (e?.message || e), 'The game could not start: ' + (e?.message || e)); });
