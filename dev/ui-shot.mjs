// Arayüz çekimleri. Kullanım: node dev/ui-shot.mjs [--icons] [--only menu,hud] [--size dikey,yatay,masa] [--lang en] [--check: davranış denetimi]
// Çıktı: dev/out/ui-<boyut>-<ekran>.png ve dev/out/ui-<boyut>-sheet.png. Gerçek sahne yerine degrade bir taklit kullanılır.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { mkdirSync, openSync, closeSync, unlinkSync, statSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { const k = args[i].slice(2); opt[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : '1'; }
const root = resolve(new URL('..', import.meta.url).pathname), out = root + '/dev/out'; mkdirSync(out, { recursive: true });
const SIZES = { dikey: [390, 844, true], yatay: [844, 390, true], masa: [1280, 720, false], kucuk: [360, 740, true], kucukyatay: [740, 360, true] };

const lockDir = '/tmp/shotlock'; mkdirSync(lockDir, { recursive: true }); let lock = null;
const release = () => { if (lock) try { unlinkSync(lock); } catch {} lock = null; };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
while (!lock) {
  for (const i of [0, 1]) { const p = `${lockDir}/${i}`; try { closeSync(openSync(p, 'wx')); lock = p; break; } catch { try { if (Date.now() - statSync(p).mtimeMs > 240000) rmSync(p, { force: true }); } catch {} } }
  if (!lock) await new Promise((r) => setTimeout(r, 400 + Math.random() * 500));
}
const js = (await build({ entryPoints: [root + '/dev/ui-mock.js'], bundle: true, write: false, format: 'iife', logLevel: 'error' })).outputFiles[0].text;
const browser = await chromium.launch(); let bad = 0;
const sheet = (files, cols, w, name) => {
  const inp = files.flatMap((f) => ['-i', f]), sc = files.map((_, i) => `[${i}]scale=${w}:-2[s${i}]`).join(';');
  const lay = files.map((_, i) => { const c = i % cols, r = Math.floor(i / cols); return `${c ? Array(c).fill('w0').join('+') : 0}_${r ? Array(r).fill('h0').join('+') : 0}`; }).join('|');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inp, '-filter_complex', files.length > 1 ? `${sc};${files.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${files.length}:layout=${lay}:fill=white` : `[0]scale=${w}:-2`, '-frames:v', '1', `${out}/${name}.png`]);
  console.log(`dev/out/${name}.png`);
};
/** Davranış denetimi: çoklu dokunma, paneller, klavye, güvenlik. */
async function check() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => { bad++; console.log('SAYFA HATASI', e.stack); });
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;height:100vh;overflow:hidden"><canvas id="sahne" style="position:absolute;inset:0;width:100%;height:100%"></canvas><div id="ui" style="position:absolute;inset:0;pointer-events:none"></div></body>');
  await page.addScriptTag({ content: js }); await page.evaluate(() => { window.__init(true, 'tr'); window.__scene('keci'); });
  const inp = () => page.evaluate(() => ({ ...window.__input })), touch = async (type, ...pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
  const ok = (c, m) => { console.log((c ? 'tamam  ' : 'HATA   ') + m); if (!c) bad++; }, log = () => page.evaluate(() => window.__log.splice(0));
  const mid = async (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
  await touch('touchStart', [1, 90, 600]); await touch('touchMove', [1, 90, 560]); let i = await inp(); ok(i.moveY > 0.7 && !i.run && Math.abs(i.moveX) < 0.01, `çubuk ileri: ${i.moveY}`);
  await touch('touchMove', [1, 160, 600]); i = await inp(); ok(i.moveX === 1 && i.run, 'çubuk uçta: koşu');
  const a = await mid('.actb'); await touch('touchStart', [1, 160, 600], [2, ...a]); i = await inp(); ok(i.use && i.usePressed && i.moveX === 1, 'çubuk + eylem birlikte');
  await touch('touchStart', [1, 160, 600], [2, ...a], [3, 300, 400]); await touch('touchMove', [1, 160, 600], [2, ...a], [3, 330, 380]); i = await inp(); ok(i.lookX === 30 && i.lookY === -20 && i.use && i.run, 'üç parmak: yürü + kullan + bak');
  await page.evaluate(() => { const b = document.querySelector('.actb'); for (let id = 1; id < 20; id++) b.dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: false })); }); i = await inp();   // CDP tek parmağı kaldıramıyor: sentetik
  ok(!i.use && i.moveX === 1, `eylem bırakıldı, çubuk sürüyor (kullan ${i.use}, x ${i.moveX})`); await touch('touchEnd'); i = await inp(); ok(i.moveX === 0 && !i.run, 'çubuk bırakıldı');
  await touch('touchStart', [1, 260, 400], [2, 340, 400]); await touch('touchMove', [1, 240, 400], [2, 370, 400]); i = await inp(); ok(i.zoom < -1, `kıstırma açma yaklaştırır: ${i.zoom.toFixed(2)}`); await touch('touchEnd');
  await touch('touchStart', [1, 90, 500], [2, 320, 500]); await touch('touchEnd');
  const b = await mid('.intb'); await page.evaluate(() => { window.__input.interactPressed = false; }); await page.touchscreen.tap(...b); i = await inp(); ok(i.interactPressed, 'etkileşim düğmesi');
  await log(); await page.touchscreen.tap(...(await mid('.topbtns button'))); let L = await log(); ok(L.some((q) => q[0] === 'pause' && q[1] === true), 'çanta açılınca duraklar'); i = await inp(); ok(!i.interactPressed && !i.moveX, 'panelde girdiler sıfır');
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.touchpad')).display === 'none' || document.querySelector('.touchpad').hidden), 'panelde dokunmatik gizli');
  await page.touchscreen.tap(200, 40); L = await log(); ok(L.some((q) => q[0] === 'pause' && q[1] === false) && !(await page.evaluate(() => window.__ui.isOpen())), 'dışına dokununca kapanır');
  await page.evaluate(() => { window.__scene('mola'); }); await page.click('[data-k=set]'); await page.click('[data-k=langen]'); ok((await page.textContent('.head h2')) === 'Settings', 'dil anında değişir'); await page.keyboard.press('Escape'); ok((await page.textContent('.head h2')) === 'Paused', 'Esc üst panele döner'); await page.keyboard.press('Escape'); ok(!(await page.evaluate(() => window.__ui.isOpen())), 'Esc kapatır');
  await page.evaluate(() => { window.__ui.setLang('tr'); window.__scene('hayvan'); }); await log(); await page.click('[data-k=sg1]'); L = await log(); ok(!L.some((q) => q[1] === 'sellAnimal'), 'ilk dokunuşta satılmaz'); await page.click('[data-k=sg1]'); L = await log(); ok(L.some((q) => q[1] === 'sellAnimal'), 'onayla satılır');
  await page.evaluate(() => window.__scene('yeni')); await page.click('[data-k=dbrutal]'); await page.click('[data-k=fold]'); await page.evaluate(() => { const n = document.querySelector('[data-k=hpest]'); n.value = 0; n.dispatchEvent(new Event('input', { bubbles: true })); }); await page.click('[data-k=next]');
  await page.fill('#td-farm', '<img src=x onerror=window.__xss=1>'); await page.click('[data-k=sd14]'); await page.click('[data-k=look2]'); await log(); await page.click('[data-k=start]'); L = await log(); const o = L.find((q) => q[0] === 'new')?.[1]; console.log('       ' + JSON.stringify(o));
  ok(o && o.difficulty === 'brutal' && o.hardships.pest === 0 && o.hardships.frost === 3 && o.money === 100 && o.permadeath && o.seasonDays === 14 && o.look === 2 && o.seed > 1 && o.farmName.startsWith('<img'), 'yeni oyun nesnesi tam');
  await page.evaluate(() => { const s = window.__ui; window.__scene('son'); }); await page.keyboard.press('Escape'); ok(await page.evaluate(() => window.__ui.isOpen()), 'oyun sonu Esc ile kapanmaz'); await page.click('[data-k=new]'); await page.click('[data-k=back]'); ok((await page.textContent('.head h2')).includes('sessiz'), 'yeni çiftlikten vazgeçince özete döner');
  await page.evaluate(() => window.__scene('pazar')); await page.keyboard.press('Tab'); await page.keyboard.press('ArrowDown'); ok(await page.evaluate(() => document.querySelector('.sheet').contains(document.activeElement)), 'odak pano içinde kalır');
  ok(!(await page.evaluate(() => window.__xss)), 'çiftlik adı HTML olarak çalışmaz'); await ctx.close();
}
try {
  if (opt.icons) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 1000 } });
    page.on('pageerror', (e) => { bad++; console.log('SAYFA HATASI', e.stack); });
    await page.setContent('<!doctype html><body></body>'); await page.addScriptTag({ content: js });
    await page.evaluate(() => window.__icons()); await page.screenshot({ path: out + '/ui-icons.png', fullPage: true }); console.log('dev/out/ui-icons.png');
  } else for (const sz of (opt.size || (opt.check ? '' : 'dikey,yatay,masa')).split(',').filter(Boolean)) {
    const [w, h, touch] = SIZES[sz], ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 1.5 : 1, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log(m.text()); } else if (m.type() === 'log') console.log(m.text()); });
    page.on('pageerror', (e) => { bad++; console.log('SAYFA HATASI', e.stack || e.message); });
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><body style="margin:0;height:100vh;overflow:hidden"><canvas id="sahne" style="position:absolute;inset:0;width:100%;height:100%"></canvas><div id="ui" style="position:absolute;inset:0;pointer-events:none"></div></body>');
    await page.addScriptTag({ content: js });
    let names = await page.evaluate(([t, l]) => window.__init(t, l), [touch, opt.lang || 'tr']); if (opt.only) names = names.filter((n) => opt.only.split(',').includes(n));
    const files = [];
    for (const n of names) {
      await page.evaluate((x) => window.__scene(x), n); await page.waitForTimeout(120);
      const over = await page.evaluate(() => window.__overflow()); if (over.length) { console.log(`TAŞMA ${sz}/${n}:`, over.slice(0, 8).join(' | ')); }
      const f = `${out}/ui-${sz}-${n}.png`; await page.screenshot({ path: f }); files.push(f);
    }
    if (files.length) sheet(files, touch && h > w ? 5 : w > 1000 ? 2 : 3, touch && h > w ? 390 : w > 1000 ? 900 : 620, `ui-${sz}-sheet`);
    await ctx.close();
  }
  if (opt.check) await check();
} finally { await browser.close(); release(); }
if (bad) { console.log(`${bad} hata`); process.exitCode = 1; }
