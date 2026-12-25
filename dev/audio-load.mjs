// Ses iş parçacığı yükü: aynı sahneyi çevrimdışı çizip "1 sn ses kaç ms sürüyor" ölçer; düğüm sayısını ve hangi parçanın pahalı olduğunu gösterir.
// node dev/audio-load.mjs [--secs 20] [--variants]
import { build } from 'esbuild'; import { chromium } from 'playwright';
const root = new URL('..', import.meta.url).pathname, SECS = 20, V = process.argv.includes('--variants');
const SC = { oyun_basi: { hour: 7, season: 0, rain: 0, storm: 0, wind: 0.5, coast: 42, rough: 0.2, temp: 12, night: 0 }, yaz_kiyi: { hour: 14, season: 1, rain: 0, storm: 0, wind: 0.5, coast: 5, rough: 0.15, temp: 31, night: 0 }, firtina: { hour: 16, season: 2, rain: 1, storm: 1, wind: 2.3, coast: 28, rough: 1, temp: 12, night: 0.1 }, yaz_gecesi: { hour: 23, season: 1, rain: 0, storm: 0, wind: 0.3, coast: 38, rough: 0.12, temp: 23, night: 1 } };
const out = await build({ stdin: { contents: `import * as A from './src/audio/audio.js'; window.A = A;`, resolveDir: root }, bundle: true, write: false, format: 'iife', logLevel: 'error' });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
for (const [vn, patch] of Object.entries(V ? { simdiki: '', krate: 'krate', yankisiz: 'noconv', 'krate+yankisiz': 'krate noconv' } : { simdiki: '' })) {
  const p = await b.newPage(); await p.setContent('<body></body>');
  await p.evaluate((patch) => { window.nodes = 0; const P = BaseAudioContext.prototype; for (const k of ['createBiquadFilter', 'createGain', 'createBufferSource', 'createStereoPanner', 'createOscillator', 'createConvolver', 'createDynamicsCompressor']) { const f = P[k]; P[k] = function () { const n = f.call(this); window.nodes++; if (k === 'createBiquadFilter' && patch.includes('krate')) for (const q of ['frequency', 'Q', 'gain', 'detune']) n[q].automationRate = 'k-rate'; return n; }; } if (patch.includes('noconv')) P.createConvolver = function () { const g = this.createGain(); g.gain.value = 0; return g; }; }, patch);
  await p.addScriptTag({ content: out.outputFiles[0].text });
  const row = []; for (const [n, s] of Object.entries(SC)) {
    const r = await p.evaluate(async ({ s, SECS }) => { let best = 1e9, nn = 0; for (let k = 0; k < 2; k++) { const c = new OfflineAudioContext(2, SECS * 48000, 48000); let x = 7; const rnd = () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; const a = A.createAudio({ context: c, rnd }); a.resume(); while (!a.warm(1e9)); a.setListener(-8, -2, 0); let js = 0; const step = () => { const t = performance.now(); a.update(0.1, s); js += performance.now() - t; }; window.nodes = 0; step(); for (let t = 0.1; t < SECS - 0.05; t += 0.1) c.suspend(t).then(() => { step(); c.resume(); }); const t0 = performance.now(); await c.startRendering(); best = Math.min(best, (performance.now() - t0 - js) / SECS); nn = window.nodes; } return [best, nn / SECS]; }, { s, SECS });
    row.push(`${n} ${r[0].toFixed(1)} ms/sn (${r[1].toFixed(0)} düğüm/sn)`);
  }
  console.log(vn.padEnd(16), row.join('  |  ')); await p.close();
}
await b.close();
