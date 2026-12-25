// Arayüz çekimleri için sahte durum + sahne taklidi. Gerçek sim'e bağlı değildir; şema CONTRACT.md "Sim" bölümünden.
import { ICONS, icon, logo } from '../src/ui/icons.js';
import { createUI } from '../src/ui/ui.js';
import { createInput } from '../src/game/input.js';
import { ITEMS, RECIPES, ANIMALS, DEFAULT_OPTIONS, DEFAULT_SETTINGS, TOOL_IDS } from '../src/shared/data.js';

export function mockState() {
  const tile = (i) => ({ s: i % 12 < 7 && i < 48 ? 'tilled' : 'wild', m: 0.6, n: 0.5, h: 0.8, w: 0.1, cover: false, crop: i % 12 < 6 && i < 36 ? { id: 'tomato', g: 0.6, hp: 1, pest: 0, dead: false, ripe: false, cuts: 0 } : null });
  const beast = (id, kind, sex, name, o = {}) => ({ id, kind, sex, name, age: 24, young: false, kg: kind === 'goat' ? 46.2 : 2.1, food: 72, water: 64, health: 93, happy: 70, sick: false, milk: sex === 'f' && kind === 'goat' ? 1.4 : 0, pregnant: 0, petAt: 0, ...o });
  return {
    v: 1, options: { ...structuredClone(DEFAULT_OPTIONS), farmName: 'Zeytinli Koy', hardships: { drought: 2, frost: 1, storm: 3, pest: 1, disease: 0 } }, seed: 7, rng: 1,
    time: { total: 17000, day: 12, minute: 14 * 60 + 20, season: 1, dayOfSeason: 5, year: 1 },
    weather: { type: 'heat', temp: 34, wind: 0.6, windDir: 0, cloud: 0.1, fog: 0, rain: 0, snowfall: 0, storm: 0, sea: 0.2, flash: 0, ground: { snow: 0, wet: 0, frost: 0, dry: 0.7 }, forecast: [{ day: 13, type: 'clear', tmin: 21, tmax: 33 }, { day: 14, type: 'storm', tmin: 17, tmax: 24 }, { day: 15, type: 'cloudy', tmin: 18, tmax: 27 }] },
    hardship: { drought: 0.8, frost: 0, storm: 0, pest: 0.3, disease: 0 },
    player: { needs: { health: 88, stamina: 41, sleep: 66, food: 18, water: 9, warmth: 90 }, money: 1284, alive: true },
    inv: { tomato: 14, pepper: 6, wheat: 11, onion: 3, fish_levrek: 2.35, fish_istavrit: 0.4, egg: 9, milk: 3.2, bread: 2, soup: 1, hay: 18, grain: 7, wood: 5, manure: 4, bait: 6, seed_tomato: 8, seed_pepper: 4, seed_cabbage: 3, seed_wheat: 12, sapling_fig: 1, soap: 2 },
    tools: Object.fromEntries(TOOL_IDS.map((id, i) => [id, id === 'can' ? { wear: 0, water: 6.4 } : { wear: [0, 0.35, 0, 0.1, 0.55, 0.9, 0.2, 0.05][i] }])),
    tiles: Array.from({ length: 96 }, (_, i) => tile(i)), orchard: [null, null, null, null, null, null], woods: Array.from({ length: 14 }, () => ({ hp: 1, regrow: 0, size: 1 })),
    animals: [beast('g1', 'goat', 'f', 'Benekli', { pregnant: 2.4 }), beast('g2', 'goat', 'f', 'Papatya', { sick: true, health: 38, food: 22, milk: 0.2 }), beast('g3', 'goat', 'm', 'Poyraz', { kg: 61.5 }), beast('g4', 'goat', 'f', 'Fındık', { young: true, age: 0.4, kg: 3.4 }), beast('c5', 'chicken', 'f', 'Gıdı'), beast('c6', 'chicken', 'f', 'Paçalı', { food: 40 }), beast('c7', 'chicken', 'm', 'Paşa')],
    pens: { goat: { feed: 9, water: 21, dirt: 0.55, cap: 30, wcap: 30 }, chicken: { feed: 2, water: 8, dirt: 0.2, cap: 16, wcap: 12, eggs: 4 } },
    stove: { left: 0 }, compost: { raw: 0, ready: 0, t: 0 }, market: { open: true, mult: { tomato: 0.82, fish_levrek: 1.2, egg: 1.1 } },
    stats: { earned: 1640, spent: 720, harvested: 46, fish: 7, fishKg: 9, eggs: 21, milk: 8.4, wood: 12, days: 11, collapses: 0, lost: 0 },
  };
}
export function mockApi(input, S, log = []) {
  const price = (id, q = 1, side = 'sell') => Math.round((side === 'buy' ? ITEMS[id].buy : ITEMS[id].sell * (S().market.mult[id] || 1)) * q);
  const can = (type, p = {}) => {
    const s = S(); if (['buy', 'sell', 'buyAnimal', 'sellAnimal'].includes(type) && !s.market.open) return { ok: false, reason: 'marketClosed' };
    if (type === 'buy' && price(p.item, p.qty, 'buy') > s.player.money) return { ok: false, reason: 'noMoney' };
    if (type === 'sellAnimal' && s.animals.find((a) => a.id === p.id)?.sick) return { ok: false, reason: 'sick' };
    if (type === 'milk') return s.animals.find((a) => a.id === p.id).milk > 0.3 ? { ok: true } : { ok: false, reason: 'notReady' };
    if (type === 'cook') { const r = RECIPES[p.recipe], miss = Object.keys(r.needs).find((k) => k !== 'fish' && (s.inv[k] || 0) < r.needs[k]); if (miss) return { ok: false, reason: 'noItem', item: miss }; }
    return { ok: true };
  };
  return {
    input, settings: { ...DEFAULT_SETTINGS }, getState: S, can, price, animalPrice: (a) => (typeof a === 'object' ? ANIMALS[a.kind][a.young ? 'buyYoung' : 'buyAdult'] : 312),
    act(type, p) { const c = can(type, p); log.push(['act', type, p]); if (!c.ok) return c; const s = S(); if (type === 'buy') { s.inv[p.item] = (s.inv[p.item] || 0) + p.qty; s.player.money -= price(p.item, p.qty, 'buy'); } if (type === 'sell') { s.player.money += price(p.item, p.qty); s.inv[p.item] -= p.qty; if (s.inv[p.item] < 0.001) delete s.inv[p.item]; } return { ok: true }; },
    saveInfo: () => ({ farmName: 'Zeytinli Koy', day: 12, season: 1, year: 1, money: 1284, when: 0 }), setSeed: (id) => log.push(['seed', id]), onLook() {},
    onNewGame: (o) => log.push(['new', o]), onContinue: () => log.push(['continue']), onSave: () => log.push(['save']), onQuit: () => log.push(['quit']), onPause: (v) => log.push(['pause', v]), onSettings: (s) => log.push(['settings', s]), onTool: (id) => log.push(['tool', id]), onSleep: async (n) => { log.push(['sleep', n]); return { ok: true }; },
    credits: [{ name: 'three.js r180', author: 'three.js authors', license: 'MIT', url: 'https://threejs.org', use: { tr: '3B motoru', en: '3D engine' } }, { name: 'Seascape', author: 'Alexander Alekseev (TDM)', license: 'CC BY-NC-SA 3.0', url: 'https://www.shadertoy.com/view/Ms2SD1', use: { tr: 'Deniz dalgaları', en: 'Sea waves' } }, { name: 'Better Fog', author: 'Inigo Quilez', license: 'technique', url: 'https://iquilezles.org/articles/fog/', use: { tr: 'Mesafe ve yükseklik sisi', en: 'Distance and height fog' } }],
  };
}
if (typeof window !== 'undefined') {
  window.__icons = () => {
    document.body.style.cssText = 'margin:12px;background:#f4f8f9;font:11px sans-serif;color:#14303f';
    document.body.innerHTML = `<div style="width:560px;background:linear-gradient(#8cc6dc,#5f9440);padding:10px">${logo()}</div><div style="display:grid;grid-template-columns:repeat(13,1fr);gap:4px">` + Object.keys(ICONS).map((k) => `<div style="text-align:center">${icon(k, 54)}<span style="background:#1f6491;border-radius:4px;display:inline-block">${icon(k, 22)}</span><br>${k.replace(/^item:/, '')}</div>`).join('') + '</div>';
  };
  // gün batımı kıyısı taklidi: gerçek oyundaki parlak/karışık zemine benzesin
  const backdrop = (cv) => {
    const W = cv.width = innerWidth, H = cv.height = innerHeight, g = cv.getContext('2d'), gr = (y0, y1, ...c) => { const q = g.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => q.addColorStop(i / (c.length - 1), v)); return q; };
    g.fillStyle = gr(0, H * 0.42, '#5fa3cf', '#cfe3ea', '#f7e3c0'); g.fillRect(0, 0, W, H); g.fillStyle = gr(H * 0.4, H * 0.62, '#2f86a8', '#5fc0c0'); g.fillRect(0, H * 0.4, W, H); g.fillStyle = gr(H * 0.56, H, '#a7b45c', '#6f9040', '#55783a');
    g.beginPath(); g.moveTo(0, H * 0.62); g.quadraticCurveTo(W * 0.4, H * 0.5, W, H * 0.6); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#6b4a30' : '#7d5a3c'; g.fillRect(W * 0.2 + i * W * 0.09, H * 0.66, W * 0.07, H * 0.17); }
    g.fillStyle = '#f3ecdc'; g.fillRect(W * 0.62, H * 0.42, W * 0.22, H * 0.15); g.fillStyle = '#b8593a'; g.beginPath(); g.moveTo(W * 0.6, H * 0.43); g.lineTo(W * 0.73, H * 0.34); g.lineTo(W * 0.86, H * 0.43); g.fill();
  };
  let ui, S, input, api, hud, log = [];
  const base = () => ({ tool: 'hoe', seed: 'seed_tomato', prompt: { verb: 'till', swings: 0.45 }, fishing: null, target: { tile: 3 }, near: null, indoors: false, saving: false });
  const play = (o, s) => { S = Object.assign(mockState(), s); ui.hideMenu(); hud = { ...base(), ...o }; for (let i = 0; i < 3; i++) ui.update(0.2, S, hud); };
  const scenes = {
    menu: () => { ui.showMenu(); }, yeni: () => { ui.showMenu(); ui.open('new'); }, yeniozel: () => { ui.showMenu(); ui.open('new'); document.querySelector('[data-k=fold]').click(); document.querySelector('[data-scroll]').scrollTop = 9999; }, yeni2: () => { ui.showMenu(); ui.open('new'); document.querySelector('[data-k=next]').click(); },
    oyun: () => { play({}); ui.event({ type: 'harvested', item: 'tomato', crop: 'tomato', qty: 3 }); ui.event({ type: 'harvested', item: 'tomato', crop: 'tomato', qty: 2 }); ui.event({ type: 'needCritical', need: 'water' }); ui.event({ type: 'animalSick', name: 'Papatya', kind: 'goat', id: 'g2' }); },
    tohum: () => { const s = mockState(); s.time = { ...s.time, day: 1, dayOfSeason: 1, season: 0, minute: 1290 }; s.stats = { ...s.stats, harvested: 0, eggs: 0, milk: 0, earned: 0, fish: 0, wood: 0 }; s.weather.type = 'clear'; s.hardship.drought = s.hardship.pest = 0; play({ tool: 'hand', saving: true, prompt: { verb: 'plant', item: 'seed_tomato' } }, s); ui.event({ type: 'reason', reason: 'noWater' }); },
    keci: () => play({ tool: 'hand', target: { animal: 'g1' }, prompt: { verb: 'milk', arg: 'Benekli' } }),
    balik: () => play({ tool: 'rod', target: null, prompt: null, fishing: { phase: 'fight', tension: 0.68, line: 0.42, hint: 'hold' } }),
    cek: () => play({ tool: 'rod', target: null, prompt: null, fishing: { phase: 'bite', tension: 0, line: 1, hint: 'strike' } }),
    pazar: () => { play({}); ui.open('market'); }, sat: () => { play({}); ui.open('market', 'sell'); document.querySelector('[data-k=ifish_levrek]')?.click(); }, pazarhayvan: () => { const s = mockState(); s.market.open = false; play({}, s); ui.open('market'); document.querySelector('[data-k=mkanimals]').click(); },
    ev: () => { play({}); ui.open('house'); }, hayvan: () => { play({}); ui.open('animals'); }, canta: () => { play({}); ui.open('inventory'); document.querySelector('[data-k=isoup]').click(); },
    takvim: () => { play({}); ui.open('almanac'); }, ekin: () => { play({}); ui.open('almanac'); document.querySelector('[data-k=alcrops]').click(); }, defter: () => { play({}); ui.open('journal'); }, mola: () => { play({}); ui.open('pause'); }, ayar: () => { play({}); ui.open('settings'); }, kunye: () => { play({}); ui.open('credits'); }, son: () => { play({}); ui.open('gameover'); },
  };
  window.__init = (touch, lang) => {
    backdrop(document.getElementById('sahne')); input = createInput(); input.touch = touch; input.enabled = true; api = mockApi(input, () => S, log); api.settings.lang = lang; S = mockState();
    ui = createUI(document.getElementById('ui'), api); window.__ui = ui; window.__input = input; window.__log = log; return Object.keys(scenes);
  };
  window.__scene = (n) => { if (ui.isOpen()) ui.showMenu(); scenes[n](); };
  /** Ekrandan taşan ya da metni kırpılan görünür öğeler. */
  window.__overflow = () => {
    const bad = [], W = innerWidth, H = innerHeight, vis = (n) => n.offsetParent !== null && getComputedStyle(n).opacity !== '0', nm = (n) => (n.className?.baseVal ?? n.className ?? n.tagName) + ' "' + (n.textContent || '').slice(0, 24) + '"';
    for (const n of document.querySelectorAll('.tdu button,.tdu .plate,.tdu .sheet,.tdu .toast,.tdu .logo')) { if (!vis(n) || n.closest('.scroll,.seeds,.split .foot')) continue; const r = n.getBoundingClientRect(); if (r.left < -1 || r.top < -9 || r.right > W + 1 || r.bottom > H + 1) bad.push(`dışarıda ${nm(n)} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`); }
    for (const n of document.querySelectorAll('.tdu .scroll,.tdu .foot,.tdu .bar,.tdu .seg button,.tdu .btn,.tdu .tilebtn,.tdu .head h2,.tdu .plank,.tdu .level')) if (vis(n) && n.scrollWidth > n.clientWidth + 1) bad.push(`yatay taşma ${nm(n)} ${n.scrollWidth}>${n.clientWidth}`);
    for (const n of document.querySelectorAll('.tdu button,.tdu input')) { if (!vis(n)) continue; const r = n.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) bad.push(`küçük hedef ${nm(n)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
    // HUD parçaları birbirine binmesin
    const hudEls = [...document.querySelectorAll('.tdu .hud:not([hidden]) :is(.clock,.money,.topbtns,.needs,.fore,.belt,.seeds,.prompt,.fish,.actb,.intb,.toast,.badge,.job)')].filter(vis), box = hudEls.map((n) => n.getBoundingClientRect());
    if (!document.querySelector('.tdu .wrap')) for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) { const a = box[i], b = box[j], w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h2 = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 2 && h2 > 2) bad.push(`üst üste ${nm(hudEls[i])} / ${nm(hudEls[j])} ${Math.round(w)}x${Math.round(h2)}`); }
    return bad;
  };
}
