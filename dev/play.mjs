// Derlenmiş oyunu baştan sona dener: node dev/play.mjs [--only a,b] [--w 844 --h 390] [--touch] [--quality high]
// Döngü durdurulur (TEST kipi); oyun advance() ile ilerletilir, yalnız bakılacak kareler çizilir.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
const args = process.argv.slice(2), opt = {}; for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : '1';
const W = +opt.w || 960, H = +opt.h || 540, tag = opt.tag || `${W}x${H}`; mkdirSync('dev/out/play', { recursive: true });
const scenes = (await import(opt.scenes ? `./${opt.scenes}-scenes.js` : './play-scenes.js')).default; const only = opt.only?.split(',');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const cx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: !!opt.touch, isMobile: !!opt.touch, deviceScaleFactor: 1 });
const page = await cx.newPage(); let errs = 0;
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /THREE|WebGL|shader/i.test(m.text()))) { if (!/GPU stall|KHR_parallel_shader_compile/.test(m.text())) { errs++; console.log(m.type(), m.text().slice(0, 1200)); } } });
page.on('pageerror', (e) => { errs++; console.log('SAYFA HATASI', (e.stack || e.message).slice(0, 900)); });
await page.addInitScript((q) => { globalThis.__TVD_TEST = true; try { localStorage.setItem('toprak-ve-deniz.ayar.v1', JSON.stringify({ quality: q, lang: 'tr' })); } catch { /* */ } }, opt.quality || 'medium');
await page.route('http://oyun.test/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync(opt.file || 'dist/toprak-ve-deniz.html', 'utf8') }));
const t0 = Date.now(); await page.goto('http://oyun.test/'); await page.waitForFunction(() => globalThis.__tvd || document.querySelector('#yukle p')?.textContent.match(/açılamadı|desteklemiyor/), null, { timeout: 240000 });
if (!(await page.evaluate(() => !!globalThis.__tvd))) { console.log('AÇILMADI:', await page.textContent('#yukle p')); await browser.close(); process.exit(1); }
console.log('açılış', Date.now() - t0, 'ms');
await page.evaluate(() => { document.getElementById('yukle').style.display = 'none'; globalThis.__run = (sec, step = 1 / 30) => { const n = Math.round(sec / step); for (let i = 0; i < n; i++) __tvd.advance(step); }; });
for (const [name, fn] of Object.entries(scenes)) {
  if (only && !only.includes(name)) continue; const s0 = Date.now();
  try {
    const note = await fn(page); await page.waitForTimeout(350);
    const info = await page.evaluate(() => { const t = performance.now(); __tvd.frame(performance.now()); __tvd.renderer.getContext().finish(); const i = __tvd.renderer.info; return `çizim ${i.render.calls} üçgen ${(i.render.triangles / 1000).toFixed(0)}k prog ${i.programs?.length} geo ${i.memory.geometries} ${Math.round(performance.now() - t)}ms`; });
    writeFileSync(`dev/out/play/${name}-${tag}.png`, await page.screenshot()); console.log(`[${name}]`, info, note ?? '', `(${Date.now() - s0}ms)`);
  } catch (e) { errs++; console.log(`[${name}] HATA`, e.message.slice(0, 700)); }
}
await browser.close(); console.log(errs ? errs + ' hata' : 'hatasız'); process.exitCode = errs ? 1 : 0;
