// Rastgele oynayan denetçi: yürür, alet değiştirir, iş yapar, panel açıp düğmelere basar; değişmezleri her adımda denetler.
const run = (p, seed, opt) => p.evaluate(async ([seed, opt]) => {
  const t = __tvd, G = t.G, inp = t.input; let a = seed; const R = () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), a | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  if (t.ui.isOpen()) t.ui.close(); await t.newGame({ seed, startAnimals: 'herd', dayMinutes: 8, seasonDays: 5, ...opt }); __run(0.3);
  const acts = {}, ev = {}, bad = new Set(), tools = ['hand', 'hoe', 'can', 'sickle', 'spade', 'axe', 'fork', 'rod']; let stuck = 0, lastA = null, panels = 0, clicks = 0, day0 = G.sim.state.time.day, sold = 0;
  const spots = [[0, 1], [3, 9], [-6, 12], [-16, -5.2], [1, -18.7], [-11, 1.8], [17.5, -4.6], [24, 0], [-26, 3.9], [-30, 4.6], [-4, 60], [-10.4, -5.6], [-11.2, -8], [11.5, -3.4], [14, -30.4], [22, 11], [-19.6, -5.2], [30, 33]];
  for (let k = 0; k < 420; k++) {
    const s = G.sim.state; if (!s.player.alive || G.dead) { ev.ölüm = 1; break; }
    if (R() < 0.28 && !G.action && !G.cast && !G.busyFade && !G.collapsing) { const q = spots[Math.floor(R() * spots.length)]; G.pos.x = q[0] + R() - 0.5; G.pos.z = q[1] + (R() - 0.5) * 0.6; G.yaw = R() * 6.28; G.sit = false; }
    if (R() < 0.35) inp.toolSelect = tools[Math.floor(R() * 8)];
    const m = R(); inp.moveX = m < 0.4 ? R() * 2 - 1 : 0; inp.moveY = m < 0.4 ? R() * 2 - 1 : 0; inp.run = R() < 0.4; inp.lookX += (R() - 0.5) * 300; inp.lookY += (R() - 0.5) * 60;
    inp.use = R() < 0.5; if (R() < 0.75) inp[R() < 0.5 ? 'usePressed' : 'interactPressed'] = true;
    const steps = 10 + Math.floor(R() * 60);
    for (let i = 0; i < steps; i++) {
      t.advance(1 / 20); const A = G.action; if (A && A !== lastA) { acts[A.type || 'boş'] = (acts[A.type || 'boş'] || 0) + 1; }
      stuck = A && A === lastA && !G.uiPaused ? stuck + 1 / 20 : 0; lastA = A; if (stuck > 7) bad.add('eylem takıldı ' + A.type);
      const f = G.hud.fishing; if (f) { if (f.hint === 'strike') inp.usePressed = true; if (f.phase === 'fight') inp.use = f.tension < 0.6; }
      if (!Number.isFinite(G.pos.x + G.pos.z + G.y + t.camera.position.x + t.camera.position.y)) bad.add('konum NaN');
    }
    for (const [n, v] of Object.entries(s.player.needs)) if (!(v >= 0 && v <= 100)) bad.add(`ihtiyaç ${n}=${v}`);
    if (!(s.player.money >= 0)) bad.add('para ' + s.player.money); for (const [i, v] of Object.entries(s.inv)) if (!(v >= 0) || Number.isNaN(v)) bad.add(`envanter ${i}=${v}`);
    if (R() < 0.12 && !t.ui.isOpen() && !G.cast) { t.ui.open(['inventory', 'animals', 'almanac', 'journal', 'pause'][Math.floor(R() * 5)]); }
    if (t.ui.isOpen()) { panels++; for (let c = 0; c < 6 && t.ui.isOpen(); c++) { const b = [...document.querySelectorAll('.sheet button')].filter((q) => !/quit|close/.test(q.dataset.k || '')); if (!b.length) break; const q = b[Math.floor(R() * b.length)]; q.click(); clicks++; await null; __run(0.1); } await new Promise((r) => setTimeout(r, 2)); if (t.ui.isOpen()) t.ui.close(); __run(0.1); if (t.ui.isOpen()) { t.ui.close(); if (t.ui.isOpen()) bad.add('panel kapanmadı'); } if (G.uiPaused) bad.add('panel kapalı ama oyun duraklı'); }
    if (G.busyFade) await new Promise((r) => setTimeout(r, 4)); if (G.playing && !G.dead && !G.collapsing && !inp.enabled) bad.add('girdi kapalı kaldı');
    if (k % 60 === 0) t.frame(performance.now());
    Object.assign(s.player.needs, { food: Math.max(s.player.needs.food, 35), water: Math.max(s.player.needs.water, 35), health: Math.max(s.player.needs.health, 40), stamina: Math.max(s.player.needs.stamina, 20) });
  }
  inp.moveX = inp.moveY = 0; inp.use = inp.run = false; const s = G.sim.state;
  if (bad.size) throw new Error('BAŞARISIZ: ' + [...bad].join('; ')); return `gün ${day0}->${s.time.day} panel ${panels} tık ${clicks} eylem ${JSON.stringify(acts)} para ${s.player.money} balık ${s.stats.fish} kalite ${t.quality()} dil ${t.ui.root.ownerDocument.documentElement.lang}`;
}, [seed, opt]);
export default { a: (p) => run(p, 11, {}), b: (p) => run(p, 22, { startSeason: 1, difficulty: 'hard', hardships: { drought: 2, frost: 2, storm: 2, pest: 2, disease: 2 } }), c: (p) => run(p, 33, { startSeason: 3, difficulty: 'brutal', hardships: { drought: 3, frost: 3, storm: 3, pest: 3, disease: 3 }, needs: 1.5, stamina: 1.4 }), d: (p) => run(p, 44, { startSeason: 2, dayMinutes: 24 }) };
