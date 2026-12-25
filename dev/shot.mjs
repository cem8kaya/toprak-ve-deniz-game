// Kullanım: node dev/shot.mjs dev/scenes/<ad>.js [--only a,b] [--w 720] [--h 420] [--hour 18] [--quality high] [--sheet]
// Sahnedeki her "shot" -> dev/out/<ad>-<shot>.png ; --sheet hepsini tek görüntüde birleştirir (dev/out/<ad>-sheet.png).
// Aynı anda en çok 2 tarayıcı çalışır (kilit); GPU yok, yazılımsal çizim: çözünürlüğü ve kare sayısını düşük tut.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, openSync, closeSync, unlinkSync, statSync, rmSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2), file = args[0], opt = {};
for (let i = 1; i < args.length; i++) if (args[i].startsWith('--')) { const k = args[i].slice(2); opt[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : '1'; }
const name = basename(file, '.js'), root = resolve(new URL('..', import.meta.url).pathname);
mkdirSync(root + '/dev/out', { recursive: true });

const lockDir = '/tmp/shotlock'; mkdirSync(lockDir, { recursive: true }); let lock = null;
const release = () => { if (lock) try { unlinkSync(lock); } catch {} lock = null; };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
while (!lock) {
  for (const i of [0, 1]) { const p = `${lockDir}/${i}`;
    try { closeSync(openSync(p, 'wx')); lock = p; break; } catch { try { if (Date.now() - statSync(p).mtimeMs > 240000) rmSync(p, { force: true }); } catch {} } }
  if (!lock) await new Promise((r) => setTimeout(r, 400 + Math.random() * 500));
}
const out = await build({
  stdin: { contents: `import * as mod from ${JSON.stringify(resolve(file))}; import { run } from ${JSON.stringify(root + '/dev/stage.js')}; run(mod, ${JSON.stringify(opt)}).catch(e => { console.error('BUILD HATASI', e.stack); window.__err = String(e); });`, resolveDir: root },
  bundle: true, write: false, format: 'iife', logLevel: 'error', loader: { '.glsl': 'text' },
});
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: (+opt.w || 720) + 20, height: (+opt.h || 420) + 20 } });
  page.on('console', (m) => { if (m.type() === 'error') bad++; if (['error', 'log'].includes(m.type())) console.log(m.text().slice(0, 1800)); });
  page.on('pageerror', (e) => { bad++; console.log('SAYFA HATASI', e.stack || e.message); });
  await page.setContent('<!doctype html><body style="margin:0;background:#222"></body>');
  await page.addScriptTag({ content: out.outputFiles[0].text });
  await page.waitForFunction(() => window.__ready || window.__err, null, { timeout: 120000 });
  if (await page.evaluate(() => window.__err)) throw new Error('sahne kurulamadı');
  let shots = await page.evaluate(() => window.__shots); if (opt.only) shots = shots.filter((s) => opt.only.split(',').includes(s));
  const files = [];
  for (const s of shots) { const url = await page.evaluate((n) => window.__take(n), s); const f = `${root}/dev/out/${name}-${s}.png`; writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); files.push(f); }
  if (opt.sheet && files.length > 1) {
    const cols = files.length > 4 ? 3 : 2, W = 480, inp = files.flatMap((f) => ['-i', f]);
    const sc = files.map((_, i) => `[${i}]scale=${W}:-2[s${i}]`).join(';'), H = Math.round((W * (+opt.h || 420)) / (+opt.w || 720) / 2) * 2;
    const lay = files.map((_, i) => `${(i % cols) * W}_${Math.floor(i / cols) * H}`).join('|');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inp, '-filter_complex', `${sc};${files.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${files.length}:layout=${lay}:fill=black`, '-frames:v', '1', `${root}/dev/out/${name}-sheet.png`]);
    console.log('sayfa:', `dev/out/${name}-sheet.png`);
  } else console.log(files.join('\n'));
} finally { await browser.close(); release(); }
if (bad) { console.log(`${bad} hata`); process.exitCode = 1; }
