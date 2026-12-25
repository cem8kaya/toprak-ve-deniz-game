// Dayanma payı: aynı ortam sesini N kat ağırlaştırıp (N kopya) canlı bağlamda çalar, tarayıcının saydığı boşluk başlayana dek artırır.
// "N kat" = sesi N kat yavaş bir çekirdekte çalmanın kaba karşılığı. node dev/audio-headroom.mjs [kaynak klasörü] [--hint x]
import { build } from 'esbuild'; import { chromium } from 'playwright';
const av = process.argv.slice(2), root = av[0] && !av[0].startsWith('--') ? av[0] : new URL('..', import.meta.url).pathname, i = av.indexOf('--hint'), hint = i < 0 ? null : av[i + 1];
const out = await build({ stdin: { contents: `import * as A from './src/audio/audio.js'; window.A = A;`, resolveDir: root }, bundle: true, write: false, format: 'iife', logLevel: 'error' });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage(); await p.goto('data:text/html,<body></body>'); await p.addScriptTag({ content: out.outputFiles[0].text });
const S = { oyun_basi: { hour: 7, season: 0, rain: 0, storm: 0, wind: 0.5, coast: 42, rough: 0.2, temp: 12, night: 0 }, firtina: { hour: 16, season: 2, rain: 1, storm: 1, wind: 2.3, coast: 5, rough: 1, temp: 12, night: 0.1 } };
for (const [n, s] of Object.entries(S)) { const row = []; for (const N of [2, 4, 6, 8, 11, 15, 20, 27, 36]) {
  const r = await p.evaluate(async ({ s, N, hint }) => {
    const AC = window.__AC ||= AudioContext; let ctx = null; window.AudioContext = class { constructor(o) { ctx ||= new AC(hint ? { ...o, latencyHint: isNaN(+hint) ? hint : +hint } : o); return ctx; } };
    const L = []; for (let k = 0; k < N; k++) { const a = A.createAudio(); a.resume(); L.push(a); } for (const a of L) { a.setVolumes({ volume: 0.05 }); while (!a.warm(1e4)); a.setListener(-8, -2, 0); }
    let t = 0; const iv = setInterval(() => { t++; for (const a of L) { a.update(0.1, s); if (t % 12 === 0) a.play('hoe', { x: -8, z: -1 }); if (t % 5 === 0) a.play('step_grass', { x: -8, z: -2 }); } }, 100);
    await new Promise((r) => setTimeout(r, 2500)); const u0 = ctx.playbackStats.underrunEvents, d0 = ctx.playbackStats.underrunDuration; await new Promise((r) => setTimeout(r, 7000)); const q = ctx.playbackStats, o = [q.underrunEvents - u0, q.underrunDuration - d0, ctx.baseLatency]; clearInterval(iv); await ctx.close(); return o; }, { s, N, hint });
  row.push(`${N}×:${r[0]}`); if (r[0] > 60) break; }
  console.log(n.padEnd(10), row.join('  ')); }
await b.close();
