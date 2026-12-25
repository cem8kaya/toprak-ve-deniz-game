// Görsel gözden geçirme galerisi: node dev/play.mjs --scenes gallery --quality high
const go = (p, fn, a) => p.evaluate(fn, a);
const set = async (p, o, h, w, x, z, yaw, c, after) => { await go(p, async ([o, h, w, x, z, yaw, c]) => { const t = __tvd; if (t.ui.isOpen()) t.ui.close(); await t.newGame({ seed: 7, startAnimals: 'herd', ...o }); __run(0.3); const s = t.G.sim.state, { ground, ...r } = w; s.time.total = h * 60; s.time.minute = h * 60; Object.assign(s.weather, r); Object.assign(s.weather.ground, ground || {}); s.market.open = h > 7 && h < 18; Object.assign(t.G.pos, { x, z }); t.G.yaw = yaw; t.G.y = 3; Object.assign(t.cam, c); t.G.sync = 0; __run(1.2); Object.assign(s.weather, r); Object.assign(s.weather.ground, ground || {}); __run(0.2); }, [o, h, w, x, z, yaw, c]); if (after) return go(p, after); };
const day = { cloud: 0.25, fog: 0, rain: 0 };
export default {
  look1: (p) => set(p, { look: 1 }, 10, day, -2, -1, 0.4, { yaw: 0.6, dist: 3.4, pitch: 0.08 }),
  look2: (p) => set(p, { look: 2 }, 10, day, -2, -1, 0.4, { yaw: 0.7, dist: 3.4, pitch: 0.08 }),
  look3: (p) => set(p, { look: 3 }, 17, day, -2, -1, 0.4, { yaw: 0.2, dist: 3.4, pitch: 0.08 }),
  marketfront: (p) => set(p, {}, 11, day, 2.6, -16.5, 3.1, { yaw: 0.3, dist: 8, pitch: 0.18 }),
  barn: (p) => set(p, {}, 15, day, 20, -2, 2.9, { yaw: -0.35, dist: 9, pitch: 0.2 }),
  coop: (p) => set(p, {}, 9, day, -27, 7, 2.9, { yaw: 0.2, dist: 7, pitch: 0.3 }, () => __run(4)),
  rainpath: (p) => set(p, {}, 13, { type: 'rain', cloud: 0.95, rain: 0.8, storm: 0, wind: 0.8, ground: { wet: 1 } }, -13, 8, 0.2, { yaw: 3.3, dist: 6.5, pitch: 0.35 }),
  stormpier: (p) => set(p, {}, 16, { type: 'storm', cloud: 1, rain: 1, storm: 1, wind: 2.2, sea: 1, ground: { wet: 1 } }, -4, 50, 0.1, { yaw: 3.6, dist: 7, pitch: 0.14 }),
  stormnight: (p) => set(p, {}, 23, { type: 'storm', cloud: 1, rain: 1, storm: 1, wind: 2.2, sea: 1, ground: { wet: 1 } }, -3, 5, 0.1, { yaw: 3.0, dist: 7, pitch: 0.25 }),
  nightfield: (p) => set(p, { startSeason: 1 }, 23, { cloud: 0.1, fog: 0 }, 0, 18, 3, { yaw: 0.2, dist: 8, pitch: 0.16 }),
  water: (p) => set(p, {}, 10, day, -3, 6, 0, { yaw: 1.5, dist: 4.2, pitch: 0.2 }, () => { const t = __tvd; t.selectTool('can'); t.G.sim.state.tools.can.water = 10; const i = 41; Object.assign(t.G.sim.state.tiles[i], { s: 'tilled', m: 0.1 }); __run(0.3); t.input.usePressed = true; __run(0.75); return JSON.stringify(t.G.hud.prompt) + t.G.action?.type; }),
  well: (p) => set(p, {}, 10, day, -10.9, 0.4, -1.57, { yaw: 0.4, dist: 4.5, pitch: 0.2 }, () => { const t = __tvd; t.selectTool('can'); __run(0.3); t.input.interactPressed = true; __run(1.2); return t.G.action?.type; }),
  sit: (p) => set(p, {}, 18, day, -19.6, -4.9, 0, { yaw: 0.3, dist: 5, pitch: 0.15 }, () => { const t = __tvd; const v = t.G.hud.prompt?.verb; t.input.interactPressed = true; __run(1.6); return v + ' ' + t.G.sit; }),
  milking: (p) => set(p, {}, 9, day, 24, 0, 0, { dist: 4.2, pitch: 0.15 }, () => { const t = __tvd, s = t.G.sim.state; s.animals.forEach((a) => { if (a.kind === 'goat' && a.sex === 'f') a.milk = 2; }); for (let i = 0; i < 500; i++) { const q = t.animals.nearest(24, 0, 40); if (!q) break; t.G.pos.x = q.x - 1; t.G.pos.z = q.z; t.G.yaw = Math.PI / 2; t.advance(1 / 30); if (t.G.hud.prompt?.verb === 'milk') break; } t.cam.yaw = 0.25; t.input.interactPressed = true; __run(1.6); return t.G.action?.type; }),
};
