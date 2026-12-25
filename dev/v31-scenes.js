// v3.1 sahneleri: orman kamerası, kare göstergesi, kayıt yerleri ve yedek. node dev/play.mjs --scenes v31 [--w 390 --h 780 --touch] [--file v3.html --only orman1,orman2]
const start = (p, o = {}) => p.evaluate(async (o) => { await __tvd.newGame({ farmName: 'Dedemin Çiftliği', startAnimals: 'few', ...o }); __run(0.5); }, o);
const wood = (p, x, z, yaw, pitch, dist) => p.evaluate(([x, z, yaw, pitch, dist]) => { const T = __tvd; T.G.sim.state.time.minute = 660; T.G.pos.x = x; T.G.pos.z = z; __run(0.6); T.setCam({ yaw, pitch, dist, idle: 0, x, z }); __run(1.2); T.setCam({ yaw, pitch }); __run(0.1); return `${T.G.pos.x.toFixed(1)},${T.G.pos.z.toFixed(1)} kam ${T.camera.position.toArray().map((v) => v.toFixed(1))}`; }, [x, z, yaw, pitch, dist]);
const click = (p, re) => p.evaluate((re) => { const b = [...document.querySelectorAll('.tdu button')].find((q) => q.offsetParent && new RegExp(re).test(q.textContent + (q.getAttribute('aria-label') || ''))); if (!b) throw new Error('düğme yok: ' + re); b.click(); return b.textContent; }, re);
export default {
  async menu(p) { await p.evaluate(() => { __tvd.ui.showMenu(); __run(0.3); }); },
  async orman1(p) { await start(p); const t = await p.evaluate(() => null); return wood(p, -34, -34, 0.6, 0.38, 9); },
  async orman2(p) { return wood(p, -38, -28, 2.4, 0.5, 9); },
  async orman3(p) { return wood(p, -30, -40, 4.2, 0.2, 7); },
  async tepe1(p) { return wood(p, -29, -36, 0.3, 0.95, 9); },
  async tepe2(p) { return wood(p, -22, -32, 1.9, 0.7, 7); },
  async gosterge(p) { await p.evaluate(() => { const T = __tvd; T.G.pos.x = -8; T.G.pos.z = -2; T.setCam({ yaw: 2.72, pitch: 0.3, dist: 9 }); __run(1); T.ui.fps({ fps: 58, worst: 24, quality: 'medium', res: 85, drops: 0, latency: 96, safe: false }); }); },
  async ayar(p) { await p.evaluate(() => { __tvd.ui.open('settings', null, 'pause'); document.querySelector('[data-scroll=set]').scrollTop = 420; }); },
  async kayitlar(p) { await p.evaluate(async () => { const T = __tvd; T.ui.close(); await T.newGame({ farmName: 'Kıyı', startSeason: 2 }); __run(1); T.ui.open('saves', null, 'pause'); }); },
  async yedek(p) {
    return p.evaluate(async () => { const T = __tvd, V = await T.saves, L = () => V.list().map((i) => i && `${i.slot}:${i.farmName}:${i.day}`), a = L(), txt = await V.text(1), r1 = await V.restore(txt), r2 = await V.restore(txt), bad = await V.restore('TVD1.bozuk'), bad2 = await V.restore('{"app":"toprak-ve-deniz","sim":"{}"}'); T.ui.redraw?.(); T.ui.close(); T.ui.open('saves', null, 'pause'); return JSON.stringify({ a, uzunluk: txt.length, r1, r2, bad, bad2, son: L(), aktif: V.active() }); });
  },
  async ac(p) { await click(p, '^Aç$'); await p.waitForTimeout(400); return p.evaluate(() => { __run(0.5); return __tvd.G.slot + ' ' + __tvd.G.sim.state.options.farmName; }); },
  async sil(p) { await p.evaluate(() => __tvd.ui.open('saves', null, 'pause')); await click(p, '^Sil$'); const s = await click(p, 'Yine dokun'); return s + ' -> ' + await p.evaluate(() => JSON.stringify(__tvd.saves.list().map((i) => i?.farmName || null))); },
  async yeni(p) { await p.evaluate(async () => { await __tvd.quitToMenu(); __run(0.2); }); await click(p, '^Yeni çiftlik'); await click(p, '^İleri'); return p.evaluate(() => { const s = document.querySelector('.tdu .sheet .scroll'); s.scrollTop = 9999; return document.querySelector('.warnline')?.textContent || 'uyarı yok'; }); },
};
