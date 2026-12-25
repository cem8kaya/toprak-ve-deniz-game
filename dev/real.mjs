// Gerçek kip: TEST bayrağı yok; menüden dokunarak yeni oyun kurar, sanal çubukla yürür, eylem düğmesine basar.
import { chromium } from 'playwright'; import { readFileSync, mkdirSync } from 'node:fs';
mkdirSync('dev/out/real', { recursive: true }); const touch = process.argv.includes('--touch');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'] });
const cx = await b.newContext(touch ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 760, height: 430 } }); const p = await cx.newPage(); let errs = 0;
p.on('pageerror', (e) => { errs++; console.log('SAYFA', e.stack?.slice(0, 600)); }); p.on('console', (m) => { if (m.type() === 'error') { errs++; console.log('KONSOL', m.text().slice(0, 500)); } });
await p.route('http://oyun.test/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync('dist/toprak-ve-deniz.html', 'utf8') }));
const reqs = []; p.on('request', (r) => { if (!r.url().startsWith('http://oyun.test/') && !/^(blob|data):/.test(r.url())) reqs.push(r.url()); });
await p.goto('http://oyun.test/'); await p.waitForFunction(() => getComputedStyle(document.getElementById('yukle')).display === 'none', null, { timeout: 180000 });
const shot = (n) => p.screenshot({ path: `dev/out/real/${touch ? 't' : 'm'}-${n}.png` }); const tap = async (t, exact = false) => { const l = p.getByRole('button', { name: t, exact }).first(); touch ? await l.tap() : await l.click(); };
await shot('1menu'); await tap('Yeni çiftlik'); await p.waitForTimeout(900); await shot('2yeni');
console.log('düğmeler:', (await p.getByRole('button').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean).join(' | ').slice(0, 700));
for (const n of ['Devam', 'İleri', 'Çiftliğe git', 'Başla', 'Toprağa in', 'Yola çık']) { const l = p.getByRole('button', { name: n }); if (await l.count() && await l.first().isVisible()) { await tap(n); await p.waitForTimeout(700); await shot('3-' + n.replace(/\s/g, '')); } }
await p.waitForTimeout(3500); await shot('4oyun');
if (touch) {
  const c = await cx.newCDPSession(p), T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await T('touchStart', [{ x: 90, y: 620, id: 1 }]); for (let i = 1; i <= 10; i++) { await T('touchMove', [{ x: 90, y: 620 - i * 6, id: 1 }]); await p.waitForTimeout(60); } await p.waitForTimeout(2500); await shot('5yuru');
  await T('touchStart', [{ x: 90, y: 560, id: 1 }, { x: 300, y: 380, id: 2 }]); for (let i = 1; i <= 8; i++) { await T('touchMove', [{ x: 90, y: 560, id: 1 }, { x: 300 - i * 14, y: 380, id: 2 }]); await p.waitForTimeout(60); } await T('touchEnd', []); await p.waitForTimeout(800); await shot('6kamera');
} else {
  await p.keyboard.down('KeyW'); await p.waitForTimeout(3000); await shot('5yuru'); await p.keyboard.up('KeyW'); await p.keyboard.press('Digit2'); await p.waitForTimeout(500); await p.keyboard.down('Space'); await p.waitForTimeout(3500); await p.keyboard.up('Space'); await shot('6capa');
  await p.keyboard.press('KeyI'); await p.waitForTimeout(700); await shot('7envanter'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.waitForTimeout(700); await shot('8duraklat');
}
console.log('dış istek:', reqs.length, 'hata:', errs, 'kayıt:', await p.evaluate(() => (localStorage.getItem('toprak-ve-deniz.kayit.v1') || '').length)); await b.close();
