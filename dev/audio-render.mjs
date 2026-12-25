// Ses denemesi: node dev/audio-render.mjs [--only bleat,rooster | --only yok] [--scene firtina,...] [--secs 24]
// Oyundaki createAudio yolunu OfflineAudioContext ile 48 kHz WAV'a yazar (dev/out/audio/), spektrogram PNG ve ölçüm tablosu üretir.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const opt = {}, av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) opt[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : '1';
const root = new URL('..', import.meta.url).pathname, dir = root + 'dev/out/audio/', SR = 48000, SECS = +(opt.secs || 24); mkdirSync(dir, { recursive: true });

// Ortam senaryoları: s + dinleyici + (sn, eylem) olayları
const SCENES = {
  oyun_basi: { s: { hour: 7, season: 0, rain: 0, storm: 0, wind: 0.5, coast: 42, rough: 0.2, temp: 12, night: 0 }, l: [-8, -2, 0], ev: [[8, 'hoe', -8, -1], [9.2, 'hoe', -8, -1], [10.4, 'hoe', -8, -1], [11.6, 'hoe', -8, -1], [14, 'step_grass', -8, -2], [14.4, 'step_grass', -8, -2], [14.8, 'step_grass', -8, -2]] },
  yaz_kiyi: { s: { hour: 14, season: 1, rain: 0, storm: 0, wind: 0.5, coast: 5, rough: 0.15, temp: 31, night: 0 }, l: [0, 40, 0] },
  firtina: { s: { hour: 16, season: 2, rain: 1, storm: 1, wind: 2.3, coast: 28, rough: 1, temp: 12, night: 0.1 }, l: [-10, 16, 0.6], ev: [[6, 'thunder', 300], [14, 'thunder', 2200]] },
  ilkbahar_safak: { s: { hour: 6, season: 0, rain: 0, storm: 0, wind: 0.35, coast: 45, rough: 0.15, temp: 13, night: 0.15 }, l: [-12, -2, 0], ev: [[5, 'rooster', -28, 5], [12, 'cluck', -28, 6], [16, 'bleat', 20, 0]] },
  yaz_gecesi: { s: { hour: 23, season: 1, rain: 0, storm: 0, wind: 0.3, coast: 38, rough: 0.12, temp: 23, night: 1 }, l: [-14, 2, 2] },
  bahar_gecesi_yagmur_sonrasi: { s: { hour: 22.5, season: 0, rain: 0, storm: 0, wind: 0.2, coast: 40, rough: 0.12, temp: 13, night: 1 }, l: [-14, 2, 2], wet: 1 },
  gok_yakin: { bare: 1, l: [0, 0, 0], ev: [[1, 'thunder', 250]] }, gok_uzak: { bare: 1, l: [0, 0, 0], ev: [[1, 'thunder', 2600]] },
  ev_yagmur_soba: { s: { hour: 20, season: 3, rain: 0.8, storm: 0.5, wind: 1.6, coast: 52, rough: 0.7, temp: 6, night: 1, indoors: true, stove: 1 }, l: [-16, -10, 0], ev: [[10, 'thunder', 700]] },
};
const out = await build({ stdin: { contents: `import * as A from './src/audio/audio.js'; import { SHOTS } from './src/audio/synth.js'; window.A = A; window.SHOTS = SHOTS;`, resolveDir: root }, bundle: true, write: false, format: 'iife', logLevel: 'error' });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const rows = []; let bad = 0;

function wav(L, R) { const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); } return b; }
function measure(name, L, R, kind) {
  let pk = 0, e = 0, first = -1, last = 0, zc = 0; const W = 1920, m = []; for (let i = 0; i < L.length; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > pk) pk = a; if (a > 0.004) { if (first < 0) first = i; last = i; } e += L[i] * L[i] + R[i] * R[i]; if (i && (L[i] >= 0) !== (L[i - 1] >= 0)) zc++; if ((i + 1) % W === 0) { m.push(Math.sqrt(e / W / 2)); e = 0; } }
  const db = (v) => (20 * Math.log10(v + 1e-9)).toFixed(1), mx = Math.max(...m), avg = Math.sqrt(m.reduce((a, b) => a + b * b, 0) / m.length), dur = first < 0 ? 0 : (last - first) / SR, no = [];
  if (pk >= 0.999) no.push('KIRPILMA'); if (mx < 0.004) no.push('SESSİZ'); if (kind === 'shot' && (dur < 0.05 || dur > 9.5)) no.push('SÜRE'); if (no.length) bad++;
  rows.push(`${name.padEnd(30)} tepe ${db(pk).padStart(6)} dB  enyük.40ms ${db(mx).padStart(6)}  ort ${db(avg).padStart(6)}  süre ${dur.toFixed(2)} s  sıfır geçişi ${(zc / 2 / (L.length / SR)).toFixed(0)} Hz ${no.join(' ')}`);
}
const f32 = (b64) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const spec = (f, w, h, stop) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', dir + f + '.wav', '-lavfi', `aformat=channel_layouts=mono,aresample=${stop * 2},showspectrumpic=s=${w}x${h}:legend=1:scale=log:drange=80:win_func=hann`, dir + f + '.png']);
try {
  const page = await browser.newPage(); page.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); }); page.on('pageerror', (e) => { bad++; console.log('SAYFA HATASI', e.stack); });
  await page.setContent('<!doctype html><body></body>'); await page.addScriptTag({ content: out.outputFiles[0].text });
  await page.addScriptTag({ content: `window.b64 = (f) => { const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
    window.go = async (secs, sr, step, every) => { const c = new OfflineAudioContext(2, Math.ceil(secs * sr), sr), a = A.createAudio({ context: c }); a.resume(); a.warm(1e9); step(a, 0, c); for (let t = every; t < secs - 0.01; t += every) c.suspend(t).then(() => { try { step(a, t, c); } catch (e) { console.error(e.stack); } c.resume(); }); const r = await c.startRendering(); return [b64(r.getChannelData(0)), b64(r.getChannelData(1)), a.voices]; };` });
  // tekil sesler: tek bağlamda sırayla, sonra dilimle
  const all = await page.evaluate(() => A.SOUND_NAMES.map((n) => [n, SHOTS[n].dur])), only = opt.only?.split(','), list = all.filter(([n]) => !only || only.includes(n));
  if (list.length && !(opt.scene && !only)) {
    const Q = 0.25, plan = []; let t = Q; for (const [n, d] of list) { const reps = d < 0.9 ? 3 : 2, gap = Math.ceil((d + 0.25) / Q) * Q; plan.push({ n, t0: t, t1: t + reps * gap + 0.25 }); for (let i = 0; i < reps; i++) plan.at(-1)['p' + i] = t + i * gap; t += reps * gap + Q * 2; }
    const total = t + 1, res = await page.evaluate(async ({ plan, total, SR, Q }) => { const at = {}; for (const p of plan) for (const k of ['p0', 'p1', 'p2']) if (p[k]) at[Math.round(p[k] / Q)] = p.n; return go(total, SR, (a, t) => { const n = at[Math.round(t / Q)]; if (n) a.play(n); }, Q); }, { plan, total, SR, Q });
    const L = f32(res[0]), R = f32(res[1]); if (res[2]) { bad++; console.log('BIRAKILMAYAN SES', res[2]); }
    for (const p of plan) { const a = Math.round((p.t0 - 0.05) * SR), b = Math.round(p.t1 * SR), l = L.slice(a, b), r = R.slice(a, b); writeFileSync(dir + p.n + '.wav', wav(l, r)); measure(p.n, l, r, 'shot'); spec(p.n, 420, 220, 10000); }
    for (let i = 0, k = 0; i < plan.length; i += 9, k++) { const g = plan.slice(i, i + 9); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...g.flatMap((p) => ['-i', dir + p.n + '.png']), '-filter_complex', g.map((p, j) => `[${j}]drawtext=text='${p.n}':x=70:y=8:fontsize=22:fontcolor=white,scale=600:-2[v${j}]`).join(';') + ';' + (g.length > 1 ? g.map((_, j) => `[v${j}]`).join('') + `xstack=inputs=${g.length}:layout=${g.map((_, j) => `${['0', 'w0', 'w0+w0'][j % 3]}_${['0', 'h0', 'h0+h0'][Math.floor(j / 3)]}`).join('|')}:fill=black` : '[v0]null'), '-frames:v', '1', dir + `_sayfa${k}.png`]); }
  }
  for (const [n, c] of Object.entries(SCENES)) {
    if (opt.scene ? !opt.scene.split(',').includes(n) : only) continue;
    const T0 = Date.now(), res = await page.evaluate(async ({ c, SECS, SR }) => go(SECS, SR, (a, t) => { if (t === 0) { a.setListener(...c.l); for (let i = 0; c.wet && i < 1; i++) a.update(1, { ...c.s, rain: 1 }); } if (!c.bare) a.update(0.1, c.s); for (const [tt, k, x, z] of c.ev || []) if (Math.abs(t - tt) < 0.05) k === 'thunder' ? a.thunder(x, { delay: true }) : a.play(k, { x, z }); }, 0.1), { c, SECS, SR });
    const L = f32(res[0]), R = f32(res[1]); writeFileSync(dir + '_' + n + '.wav', wav(L, R)); measure('_' + n, L, R, 'scene'); spec('_' + n, 1200, 420, 12000); rows.push(`    çizim ${((Date.now() - T0) / 1000).toFixed(1)} sn / ${SECS} sn ses`);
  }
  // canlı bağlam: ses sınırı, duraklatma, uyanma, düğüm bırakma
  const live = await page.evaluate(async () => {
    const zz = (ms) => new Promise((r) => setTimeout(r, ms)), a = A.createAudio(), before = a.play('hoe'); a.resume(); const s = { hour: 6, season: 0, rain: 0.3, wind: 1, coast: 4, rough: 0.5 }; while (!a.warm(50));
    let mx = 0; for (let i = 0; i < 60; i++) { a.update(0.016, s); for (const n of A.SOUND_NAMES) a.play(n, { x: i % 9, z: i % 7 }); mx = Math.max(mx, a.voices); await zz(16); }
    a.thunder(300); a.play('treefall', { x: 1, z: 1, hitAt: 1.8 }); a.suspend(true); await zz(500); const off = a.running; a.suspend(false); await zz(300); const on = a.running; for (let i = 0; i < 260 && a.voices; i++) await zz(25); return { before, mx, off, on, kalan: a.voices };
  });
  console.log('canlı', JSON.stringify(live)); if (live.before || live.mx > 24 || live.mx < 10 || live.off || !live.on || live.kalan) { bad++; console.log('CANLI BAĞLAM SORUNU'); }
} finally { await browser.close(); }
console.log(rows.join('\n')); if (bad) { console.log(bad + ' sorun'); process.exitCode = 1; }
