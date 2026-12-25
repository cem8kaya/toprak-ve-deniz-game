// Ses yöneticisi: ortam katmanları, tekil sesler, konumlama, ses grupları. Müzik ve arayüz sesi YOK.
// Bütün zamanlama update() içinden yürür; AudioContext ilk dokunuşta resume() ile kurulur.
import { SHOTS, SONGS, FALL_HIT, createKit, sing, wave, thunderAt, CREDITS } from './synth.js';
import { coastDist, HOUSE, clamp, lerp, smoothstep } from '../shared/layout.js';

export { CREDITS };
export const MAX_VOICES = 24;
const { sin, cos, exp, min, max, abs, hypot, floor, PI } = Math;
const num = (v, d) => (typeof v === 'number' && v === v ? v : v === true ? 1 : v === false ? 0 : d);

// Tekil seslerin karışımı: [grup, düzey, yankı]
const W = 'work', A = 'animals';
export const MIX = {
  step_grass: [W, 0.42, 0], step_sand: [W, 0.42, 0], step_wood: [W, 0.5, 0.02], step_snow: [W, 0.5, 0], step_mud: [W, 0.46, 0], step_water: [W, 0.5, 0],
  hoe: [W, 0.95, 0.03], dig: [W, 0.85, 0.02], reap: [W, 0.7, 0], chop: [W, 1.05, 0.16], treefall: [W, 1.2, 0.2], fork: [W, 0.65, 0], pour: [W, 0.7, 0], well: [W, 0.85, 0.04],
  splash: [W, 0.8, 0.03], cast: [W, 0.62, 0], reel: [W, 0.6, 0], bite: [W, 0.75, 0], fishflop: [W, 0.8, 0], pluck: [W, 0.65, 0], rustle: [W, 0.6, 0], plant: [W, 0.7, 0], milk: [W, 0.7, 0],
  eat: [W, 0.6, 0], drink: [W, 0.65, 0], sizzle: [W, 0.6, 0], fire: [W, 0.8, 0], sharpen: [W, 0.55, 0.02], door: [W, 0.7, 0.03], sweep: [W, 0.55, 0],
  bleat: [A, 0.9, 0.07], bleat_kid: [A, 0.8, 0.07], cluck: [A, 0.65, 0.03], cluck_egg: [A, 0.85, 0.06], rooster: [A, 1, 0.16], chick: [A, 0.75, 0.02], gull: [A, 0.8, 0.14],
  _frog: [A, 0.6, 0.08], _croak: [A, 0.65, 0.08], _lap: ['sea', 0.6, 0], _pop: [W, 0.6, 0],
};
export const SOUND_NAMES = Object.keys(MIX).filter((n) => n[0] !== '_');

/**
 * Konum hesabı (saf). yaw: ileri = (sin yaw, cos yaw), sağ = (-cos yaw, sin yaw) (interact.js ile aynı).
 * Döner: { d, pan -1..1, gain 0..1, cut Hz (hava ve engel tiz kısması) }
 */
export function spatial(lx, lz, yaw, x, z, out = {}) {
  const dx = x - lx, dz = z - lz, d = hypot(dx, dz);
  out.d = d; out.pan = d < 1e-3 ? 0 : clamp(((-cos(yaw) * dx + sin(yaw) * dz) / d) * 0.85 * smoothstep(0, 2.5, d), -1, 1);
  out.gain = d <= 2 ? 1 : (1 / (1 + (d - 2) / 5.5)) * (1 - smoothstep(75, 130, d));
  const back = d > 1e-3 ? max(0, -(sin(yaw) * dx + cos(yaw) * dz) / d) : 0;   // arkadakinin tizi az kısık
  out.cut = max(700, 19000 * exp(-d / 42) * (1 - 0.35 * back * smoothstep(1, 5, d))); return out;
}

const SEASON_T = [15, 27, 15, 4];
const bump = (h, c, w) => { let d = abs(h - c); d = min(d, 24 - d); return exp(-((d / w) ** 2)); };
/** Oyun durumundan katman hedefleri (saf; hepsi ~0..1.3). wetMem: son yağmurun izi 0..1 */
export function ambience(s, wetMem = 0, o = {}) {
  const hour = num(s.hour, 12), se = ((floor(num(s.season, 0)) % 4) + 4) % 4, rain = clamp(num(s.rain, 0), 0, 1), storm = clamp(num(s.storm, 0), 0, 1), snow = clamp(num(s.snowfall, 0), 0, 1);
  const wind = clamp(num(s.wind, 0.5), 0, 2.5), coast = num(s.coast, 40), rough = clamp(num(s.rough, 0.25), 0, 1.5), inn = clamp(num(s.indoors, 0), 0, 1), stove = clamp(num(s.stove, 0), 0, 1), temp = num(s.temp, SEASON_T[se] + (hour > 9 && hour < 20 ? 4 : -2));
  const night = clamp(num(s.night, 1 - smoothstep(5, 6.6, hour) * (1 - smoothstep(19.2, 20.8, hour))), 0, 1), day = 1 - night;
  const d = coast >= 0 ? coast : -coast * 0.2, calm = (1 - rain) ** 1.5 * (1 - storm) * (1 - 0.85 * snow) * (1 - 0.7 * smoothstep(1.1, 2.2, wind));
  o.hour = hour; o.season = se; o.temp = temp; o.rough = rough; o.wind = wind; o.storm = storm; o.night = night; o.coast = coast; o.inn = inn; o.rain = rain;
  o.near = exp(-d / 20);                                                        // dalga ayrıntısı/tizi
  o.sea = (1 / (1 + (d / 15) ** 1.35)) * (0.55 + 0.6 * rough) * (1 - 0.25 * snow);
  o.seaCut = 900 + 15000 * exp(-d / 24);
  o.rumble = (0.1 + 0.5 * rough) / (1 + d / 60);
  o.breeze = clamp(0.1 + 0.36 * wind + 0.3 * storm, 0, 1.3); o.leaf = clamp(0.05 + 0.4 * wind, 0, 1) * [0.9, 1, 0.75, 0.25][se] * (1 - 0.5 * snow) * (coast < 6 ? 0.45 : 1); o.howl = smoothstep(1.2, 2.3, wind) * 0.55 + storm * 0.55;
  o.rainBed = rain ** 0.8 * (0.8 + 0.35 * storm) * (1 - inn * 0.35); o.drops = smoothstep(0.02, 0.35, rain) * (1 - 0.35 * smoothstep(0.6, 1, rain)) * (1 - inn); o.roof = rain ** 0.7 * inn;
  const dawn = bump(hour, 5.9, 1.3), dusk = bump(hour, 19.2, 1);
  o.birds = calm * [1, 0.62, 0.5, 0.16][se] * clamp(day * (0.42 + 0.25 * bump(hour, 9, 2.5) + 0.35 * dusk) * smoothstep(-3, 8, temp) + dawn * 1.1, 0, 1.3) * (coast < 8 ? 0.45 : 1);
  o.dawn = dawn;
  o.nightingale = se === 0 ? calm * clamp(night * 0.8 + dawn * 0.7, 0, 1) : 0;
  o.cicada = se === 1 ? (1 - rain) ** 3 * (1 - storm) * smoothstep(22, 30, temp) * smoothstep(8.5, 11, hour) * (1 - smoothstep(18, 19.8, hour)) * (coast < 10 ? 0.45 : 1) : 0;
  o.cricket = calm ** 0.7 * [0.12, 1, 0.6, 0][se] * smoothstep(8, 17, temp) * smoothstep(0.35, 0.9, night) * (coast < 10 ? 0.5 : 1);
  o.owl = calm * smoothstep(0.6, 1, night) * 0.8; o.frog = [1, 0.22, 0.12, 0][se] * smoothstep(0.5, 0.95, night) * smoothstep(5, 11, temp) * (1 - 0.6 * rain) * (1 - storm) * (0.15 + 0.85 * wetMem);
  o.gull = clamp(day + dawn * 0.4, 0, 1) * (1 - 0.7 * rain) * (1 - 0.6 * storm) * (0.12 + 0.88 * exp(-d / 30));
  o.lap = coast < 5 ? exp(-abs(coast < 0 ? 0 : coast) / 3) : 0; o.stove = stove;
  o.outCut = lerp(lerp(20000, 7000, snow * 0.8), 520, inn); o.outGain = lerp(1, 0.42, inn); return o;
}

/** opts yalnız deneme/çevrimdışı çizim içindir: { context, rnd } */
export function createAudio(opts = {}) {
  const rnd = opts.rnd || Math.random, vols = { volume: 0.8, volSea: 1, volWeather: 1, volAnimals: 1, volWork: 1 }, L = { x: 0, z: 0, yaw: 0 };
  let ctx = null, G = null, held = false, paused = false, susT = 0, tick = 0, wetMem = 0, dead = false, safe = !!opts.safe, stale = false;
  const kit = createKit({ rnd });
  const voices = [], lastPlay = {}, next = {}, layers = [], am = {}, sp = {};

  // ---- yardımcılar
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; try { b.frequency.automationRate = 'k-rate'; } catch { /* eski tarayıcı */ } b.frequency.value = min(f, ctx.sampleRate * 0.46); b.Q.value = q; if (to) b.connect(to); return b; };
  const panner = (v, to) => { if (!ctx.createStereoPanner) return gain(1, to); const p = ctx.createStereoPanner(); p.pan.value = v; if (to) p.connect(to); return p; };
  /** Yumuşak hedef; anlamlı değişim yoksa otomasyon ekleme. */
  const glide = (p, v, tc = 0.3) => { if (!(v === v)) return; const l = p._to; if (l !== undefined && abs(v - l) <= max(1e-4, abs(l) * 0.015)) return; p._to = v; p.setTargetAtTime(v, ctx.currentTime, tc); };
  const hz = (f) => min(f, ctx.sampleRate * 0.46);

  function build() {
    kit.attach(ctx); G = {}; layers.length = 0; voices.length = 0; am.outCut = undefined;
    // çıkış: gruplar -> ana -> hafif sınırlayıcı -> yumuşak kırpıcı
    const shaper = ctx.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = abs(x); cv[i] = a < 0.72 ? x : Math.sign(x) * (0.72 + 0.23 * Math.tanh((a - 0.72) / 0.23)); } shaper.curve = cv; shaper.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -8; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.14; comp.connect(shaper);
    G.master = gain(0, filt('highpass', 42, 0.6, comp));   // duyulmayan altı at: tepe payı kalsın
    // dış mekân sesleri tek süzgeçten geçer (içerideyken boğulur); in_: içeride duyulanlar
    G.outF = filt('lowpass', 20000, 0.5); G.outG = gain(1, G.master); G.outF.connect(G.outG); G.out = {}; G.inn = {};
    for (const k of ['sea', 'weather', 'animals']) G.out[k] = gain(1, G.outF); for (const k of ['weather', 'animals', 'work']) G.inn[k] = gain(1, G.master);
    G.seaCut = filt('lowpass', 9000, 0.4, G.out.sea); G.seaPan = panner(0, G.seaCut);
    // açık arazi yankısı: çeyrek saniyelik, koyu, tek kanallı. Uzun ve çift kanallı kuyruk telefonda ses iş parçacığının üçte birini yiyordu.
    const len = floor(0.25 * ctx.sampleRate), ir = ctx.createBuffer(1, len, ctx.sampleRate), h = ir.getChannelData(0); let l = 0, e = 0;
    for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; l += ((rnd() * 2 - 1) - l) * (0.5 * exp(-t * 5)); h[i] = t < 0.028 ? 0 : l * exp(-t * 13) * min(1, (0.25 - t) * 30); }
    for (let i = 0; i < len; i++) e += h[i] * h[i]; e = 0.5 / Math.sqrt(e); for (let i = 0; i < len; i++) h[i] *= e;   // enerji sabit: gönderi düzeyi öngörülebilir
    G.verb = ctx.createConvolver(); G.verb.normalize = false; G.verb.buffer = ir; G.verb.connect(G.outF); G.vIn = filt('highpass', 260, 0.5, G.verb); G.vIn.channelCount = 1; G.vIn.channelCountMode = 'explicit';
    buildLayers(); applyVol(0.05);
  }
  const lvl = (k) => vols[k] * vols[k];
  function applyVol(tc = 0.12) { if (!ctx) return; glide(G.master.gain, lvl('volume') * 1.25 * (paused ? 0.3 : 1), tc); for (const [k, v] of [['sea', 'volSea'], ['weather', 'volWeather'], ['animals', 'volAnimals'], ['work', 'volWork']]) { if (G.out[k]) glide(G.out[k].gain, lvl(v), tc); if (G.inn[k]) glide(G.inn[k].gain, lvl(v), tc); } }

  // ---- döngülü katmanlar: duyulmayanın kaynağı durdurulur
  function layer(tex, to, { filter, stereo = 0.75 } = {}) {
    const y = { tex, gain: null, f: null, src: null, quiet: 0, v: 0, rate: 1 };
    y.set = (v, tc = 0.35) => {
      y.v = v; if (v > 0.0015) { y.quiet = 0; if (!y.src) start(); } else if (y.src && (y.quiet += 1) > 40) { stop(); return; } if (y.gain) glide(y.gain.gain, v > 0.0015 ? v : 0, tc);
    };
    const steady = ['pink', 'brown', 'leaf', 'rain'].includes(tex), start = () => {
      if (!kit.tex[tex]) return; const t = ctx.currentTime; y.gain = gain(0, to); let head = y.gain; if (filter) { y.f = filt(...filter); y.f.connect(y.gain); head = y.f; }
      if (steady) { const s = kit.wide(tex, stereo, t); s.playbackRate.value = y.rate; s.connect(head); y.src = [s]; } else y.src = [-stereo, stereo].map((p, i) => { const s = kit.noise(tex, t); s.playbackRate.value = y.rate * (i ? 0.971 : 1); s.connect(panner(p, head)); return s; });   // farklı hız: döngü tekrarını gizler
    };
    const stop = () => { for (const s of y.src) { s.stop(); } const g = y.gain; y.src[0].onended = () => g.disconnect(); y.src = null; y.gain = null; y.f = null; y.quiet = 0; };
    layers.push(y); return y;
  }
  function buildLayers() {
    G.rumble = layer('brown', G.out.sea, { filter: ['lowpass', 150, 0.5] }); G.wash = layer('pink', G.seaPan, { filter: ['bandpass', 520, 0.35] });
    G.breeze = layer('pink', G.out.weather, { filter: ['bandpass', 320, 0.5] }); G.leaf = layer('leaf', G.out.weather, { filter: ['highpass', 1500, 0.5] }); G.howl = layer('pink', G.out.weather, { filter: ['bandpass', 480, 3.2], stereo: 0.5 });
    G.rain = layer('rain', G.out.weather, { filter: ['lowpass', 9000, 0.4] }); G.drops = layer('drops', G.out.weather, { stereo: 0.9 }); G.roof = layer('roof', G.inn.weather, { filter: ['lowpass', 2600, 0.5] });
    G.cicada = layer('cicada', G.out.animals, { filter: ['lowpass', 9500, 0.4], stereo: 0.85 }); G.crickets = layer('crickets', G.out.animals, { filter: ['lowpass', 6000, 0.4], stereo: 0.9 }); G.embers = layer('embers', G.inn.work, { stereo: 0.35 });
  }

  // ---- tekil sesler
  const drop = (v) => { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); };
  function shot(name, { x, z, vol = 1, pitch = 1, pan, dist, when = 0, inside = false, hitAt } = {}) {
    const m = MIX[name]; if (!m) return false; const here = x === undefined && dist === undefined; let g = m[1] * vol, p = pan || 0, cut = 20000, d = 0;
    if (x !== undefined) { spatial(L.x, L.z, L.yaw, x, z ?? L.z, sp); g *= sp.gain; p = sp.pan; cut = sp.cut; d = sp.d; } else if (dist !== undefined) { spatial(0, 0, 0, 0, dist, sp); g *= sp.gain; cut = sp.cut; d = dist; }
    if (!(g > 0.004)) return false;
    if (voices.length >= (safe ? 10 : MAX_VOICES)) { let q = voices[0]; for (const v of voices) if (v.g < q.g) q = v; if (q.g > g) return false; q.out.gain.setTargetAtTime(0, ctx.currentTime, 0.012); q.src.stop(ctx.currentTime + 0.06); drop(q); }
    const t = ctx.currentTime + when, s = ctx.createBufferSource(), out = gain(g * (0.9 + rnd() * 0.18)); s.buffer = kit.shot(name); s.playbackRate.value = clamp(pitch, 0.4, 2.5) * (0.955 + rnd() * 0.09);
    const outside = (am.inn || 0) > 0.5 && !here && !inside && m[0] !== W, bus = outside || !G.inn[m[0]] ? G.out[m[0]] : G.inn[m[0]]; let head = out;
    if (cut < 15000) { head = filt('lowpass', hz(cut), 0.4, out); } s.connect(head);
    if (abs(p) > 0.03) out.connect(panner(p, bus)); else out.connect(bus);
    const send = safe ? 0 : m[2] * (1 + min(2.5, d / 18)); if (send > 0.015) out.connect(gain(send * lvl({ work: 'volWork', animals: 'volAnimals', sea: 'volSea' }[m[0]]), G.vIn));
    const v = { src: s, out, g }; voices.push(v); s.onended = () => { drop(v); out.disconnect(); head.disconnect(); }; if (hitAt > 0 && name === 'treefall') { const k = FALL_HIT / s.playbackRate.value - hitAt; s.start(k < 0 ? t - k : t, max(0, k) * s.playbackRate.value); } else s.start(t); return true;
  }

  // ---- canlılar: rastgele yön/uzaklıkta bir ötüş
  function callAt(ang, dist, song, { level = 1, rev = 0.25 } = {}) {
    spatial(L.x, L.z, L.yaw, L.x + sin(ang) * dist, L.z + cos(ang) * dist, sp); const out = gain(level * sp.gain ** 0.75), lp = filt('lowpass', hz(max(1600, sp.cut * 1.4)), 0.4, out); out.connect(panner(sp.pan, G.out.animals));
    if (!safe) out.connect(gain(rev * (0.5 + dist / 40) * lvl('volAnimals'), G.vIn)); const r = sing(kit, lp, ctx.currentTime + 0.1, song); r.last.onended = () => { out.disconnect(); lp.disconnect(); }; return r.end;
  }
  /** Poisson benzeri zamanlayıcı: rate 0..1 -> [min,max] sn arası boşluk; rate düşükse uzar. */
  const due = (k, t, rate, lo, hi, first = 1) => { if (rate < 0.03) { next[k] = 0; return false; } if (!next[k]) { next[k] = t + rnd() * lo * first + 0.1; return false; } if (t < next[k]) return false; next[k] = t + (lo + rnd() ** 1.6 * (hi - lo)) / max(0.12, rate); return true; };
  const seaAngle = () => { const e = 4, gx = coastDist(L.x - e, L.z) - coastDist(L.x + e, L.z), gz = coastDist(L.x, L.z - e) - coastDist(L.x, L.z + e); return Math.atan2(gx, gz); };   // denize doğru yön
  const PERCH = {}; const perch = (k, lo, hi) => { let p = PERCH[k]; if (!p || p.n-- <= 0) p = PERCH[k] = { a: rnd() * 2 * PI, d: lo + rnd() * (hi - lo), n: 2 + floor(rnd() * 4) }; return p; };   // aynı kuş birkaç kez aynı daldan öter

  function creatures(t) {
    const b = am.birds, S0 = am.season, sung = (k, lo, hi, song, o) => { const p = perch(k, lo, hi), end = callAt(p.a, p.d, song, o); next[k] = max(next[k], end + 0.3); };
    if (due('sparrow', t, b, 2.2, 9)) sung('sparrow', 6, 30, SONGS.sparrow(rnd), { level: 0.8 });
    if (b > 0.75 && due('sparrow2', t, b, 2.5, 8)) sung('sparrow2', 10, 40, SONGS.sparrow(rnd), { level: 0.7 });
    if (S0 !== 3 && due('dove', t, b * (S0 === 2 ? 0.5 : 0.9), 9, 30)) sung('dove', 14, 45, SONGS.dove(rnd), { level: 0.95, rev: 0.4 });
    if ((S0 === 0 || S0 === 1) && due('hoopoe', t, b * 0.8, 16, 50)) sung('hoopoe', 18, 55, SONGS.hoopoe(rnd), { level: 0.95, rev: 0.45 });
    if ((S0 === 0 || S0 === 1) && am.night < 0.6 && due('swallow', t, b * 0.9, 6, 22)) sung('swallow', 6, 25, SONGS.swallow(rnd), { level: 0.6 });
    if (S0 !== 2 && due('finch', t, b * (0.35 + am.dawn), 5, 20)) sung('finch', 12, 40, SONGS.finch(rnd), { level: 0.75 });
    if (due('nightingale', t, am.nightingale, 2.4, 6)) sung('nightingale', 14, 38, SONGS.nightingale(rnd), { level: 0.95, rev: 0.4 });
    if (due('owl', t, am.owl, 14, 55, 0.6)) { if (rnd() < 0.62) sung('owl', 25, 60, SONGS.eagleOwl(rnd), { level: 1.5, rev: 0.6 }); else sung('owl', 25, 60, SONGS.tawnyOwl(rnd), { level: 1.2, rev: 0.6 }); }
    for (let i = 0; i < 3; i++) { const k = 'cricket' + i; if (due(k, t, am.cricket, 0.6, 5)) { const p = perch(k, 3 + i * 4, 9 + i * 8); next[k] = max(next[k], callAt(p.a, p.d, SONGS.cricket(rnd, am.temp + i * 0.6 - 0.6), { level: 0.8, rev: 0.08 }) + 0.2); } }
    for (let i = 0; i < 3; i++) { const k = 'frog' + i; if (due(k, t, am.frog, 1.8, 8)) { const p = perch(k, 9, 32); shot(i === 1 ? '_croak' : '_frog', { x: L.x + sin(p.a) * p.d, z: L.z + cos(p.a) * p.d, vol: 1.3, pitch: 0.92 + i * 0.08 }); } }
    if (due('gull', t, am.gull, 7, 32)) { const a = seaAngle() + (rnd() - 0.5) * 2, d = max(8, min(am.coast, 50)) + rnd() * 35; shot('gull', { x: L.x + sin(a) * d, z: L.z + cos(a) * d, vol: 1.5 }); }
    if (due('lap', t, am.lap, 0.7, 3)) shot('_lap', { pan: (rnd() - 0.5) * 1.4, vol: 0.5 + rnd() * 0.6 });
    if (am.fire > 0.1 && due('pop', t, am.fire, 0.8, 4)) shot('_pop', { pan: (rnd() - 0.5) * 0.5, vol: am.fire * (0.3 + 0.7 * rnd() ** 2) });
  }

  // Esinti: üç yavaş sinüs + rastgele yürüyüş; 0..1
  let gust = 0.4, gustTo = 0.5, gustT = 0;
  function ambient(t, dt) {
    if (t > gustT) { gustT = t + 1.2 + rnd() * 3.8; gustTo = rnd() ** 1.3; } gust += (gustTo - gust) * (1 - exp(-dt / (1.1 - 0.35 * min(1, am.wind / 2))));
    const w = 0.35 + 0.85 * gust;
    glide(G.outF.frequency, hz(am.outCut), 0.12); glide(G.outG.gain, am.outGain, 0.12);
    // deniz: uğultu, yatak ve tek tek dalgalar; yön dinleyiciye göre
    const sa = seaAngle(), near = am.near; glide(G.seaCut.frequency, hz(am.seaCut), 0.4);
    if (G.seaPan.pan) glide(G.seaPan.pan, clamp((-cos(L.yaw) * sin(sa) + sin(L.yaw) * cos(sa)) * smoothstep(-4, 14, am.coast) * 0.6, -1, 1), 0.15);
    G.rumble.set(am.rumble * 0.55, 0.8); G.wash.set(am.sea * (0.16 + 0.16 * am.rough) * (0.8 + 0.2 * sin(t * 0.37)), 0.8);
    if (kit.tex.gravel && t >= (next.wave || 0)) { next.wave = t + lerp(6.7, 3.6, min(1, am.rough)) * (0.75 + rnd() * 0.65); if (am.sea > 0.02) wave(kit, G.seaPan, t + 0.05, { size: am.sea * 1.9, near: safe ? 0.1 : 0.15 + 0.85 * near, rough: min(1, am.rough), pan: (rnd() - 0.5) * 1.1 }); }
    // rüzgâr ve yağmur
    G.breeze.set(am.breeze * w * (0.42 + 0.3 * am.storm), 0.5); if (G.breeze.f) glide(G.breeze.f.frequency, 210 + 330 * gust * (0.5 + am.wind * 0.5), 0.6); G.leaf.set(am.leaf * w * w * 0.3, 0.35); if (G.leaf.f) glide(G.leaf.f.frequency, 2300 - 900 * gust, 0.6);
    G.howl.set(am.howl * gust * 1.1, 0.6); if (G.howl.f) glide(G.howl.f.frequency, 300 + 330 * gust + 60 * sin(t * 0.9), 0.5);
    G.rain.set(am.rainBed * (0.72 + 0.5 * (gust - 0.3) * am.storm) * 0.44, 0.5); if (G.rain.f) glide(G.rain.f.frequency, 3800 + 2600 * am.rain + 1200 * gust * am.storm, 0.8); G.drops.set(am.drops * 1.15, 0.6); G.roof.set(am.roof * 0.4, 0.4);
    // böcek yatakları
    G.cicada.set(am.cicada * (0.62 + 0.38 * sin(t * 0.21) * sin(t * 0.083 + 1)) * 0.3, 1.2); G.crickets.rate = clamp(0.8 + (am.temp - 12) * 0.018, 0.8, 1.12); G.crickets.set(am.cricket * 0.13, 1.5);
    const hd = hypot(L.x - HOUSE.x, L.z - HOUSE.z); am.fire = am.stove * (am.inn > 0.5 ? 1 : 0.35 * (1 - smoothstep(4, 9, hd))); G.embers.set(am.fire * 0.62, 0.5);
  }

  const canRun = () => ctx && !dead && !held && ctx.state !== 'closed';
  /** Tampon boyu: küçük tampon telefonda ekran çizimiyle yarışırken boş kalıp sesi kesiyordu. Dokunmatikte 60 ms, masaüstünde 25 ms; sağlam kipte 160 ms. */
  const hint = () => (safe ? 0.16 : (globalThis.matchMedia?.('(pointer: coarse)')?.matches ? 0.06 : 0.025));
  function open() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!opts.context && !AC) { dead = true; return false; }
    try { ctx = opts.context || new AC({ latencyHint: hint() }); build(); } catch { dead = true; ctx = null; return false; }
    stale = false; tick = 0; for (const k in next) delete next[k]; for (const k in lastPlay) delete lastPlay[k]; flow.reset(); return true;
  }
  /** Bağlamı bırakıp yenisini kurar; üretilmiş tamponlar kalır. */
  function reopen() { const old = ctx; ctx = null; clearTimeout(susT); try { old.close?.()?.catch?.(() => {}); } catch { /* zaten kapalı */ } return open(); }

  /** Akış bekçisi: sesin gerçekten kesilip kesilmediğini ölçer. Tarayıcı sayıyorsa onun sayacı, yoksa ses saatinin duvar saatinden geri kalması. */
  const flow = {
    n: 0, recent: 0, w: 0, lo: 1e9, base: null, u: null, last: 0,
    reset() { this.w = 0; this.lo = 1e9; this.base = null; this.u = null; this.last = 0; },
    step() {
      if (opts.context || ctx.state !== 'running') { this.reset(); return; } const now = performance.now() / 1000, gap = now - this.last; this.last = now; if (gap > 1.5) { this.w = 0; this.lo = 1e9; this.base = null; }
      const st = ctx.playbackStats || ctx.playoutStats, u = st?.underrunEvents ?? st?.fallbackFramesEvents; this.lo = min(this.lo, now - ctx.currentTime); if (!this.w) this.w = now; if (now - this.w < 4) return;
      let hit = 0; if (typeof u === 'number') { hit = this.u === null ? 0 : u - this.u; this.u = u; } else if (this.base !== null && this.lo - this.base > 0.015) hit = 1;
      this.base = this.lo; this.w = now; this.lo = 1e9; if (hit > 0) { this.n += hit; this.recent += 1; if (this.recent >= 3 && !safe) { this.recent = 0; api.onTrouble?.(); } } else this.recent = max(0, this.recent - 0.25);
    },
  };
  const api = {
    /** Ses üç ölçümde üst üste kesildiyse çağrılır (sağlam kipe geçmek için). */
    onTrouble: null,
    /** İlk kullanıcı hareketinde çağır; sonraki çağrılar askıdaki bağlamı uyandırır, gerekiyorsa yeniler. */
    resume() {
      if (dead) return false; if (!ctx) { if (!open()) return false; } else if (!held && !opts.context && (stale || ctx.state === 'closed')) { if (!reopen()) return false; }
      if (!held && !opts.context && ctx.state !== 'running') ctx.resume()?.catch?.(() => { stale = true; });
      return true;
    },
    /** Sağlam kip: büyük tampon, az ses düğümü. Bağlam bir sonraki dokunuşta yenilenir. */
    setSafe(on) { on = !!on; if (on === safe) return; safe = on; if (ctx) stale = true; },
    /** Tanı: kesinti sayısı, gecikme (ms), kip. */
    get health() { return { drops: flow.n, latency: ctx ? Math.round(((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000) : 0, safe, state: ctx?.state || 'none', urgent: kit.urgent }; },
    update(dt, s = {}) {
      kit.warm(opts.context ? 1e9 : s.idle ? 6 : 3); if (!canRun()) return; const p = !!s.paused; if (p !== paused) { paused = p; applyVol(0.25); }
      const t = ctx.currentTime; flow.tick = (flow.tick || 0) + 1; if (flow.tick % 6 === 0) flow.step(); if (t - tick < 0.09 && tick) return; const step = tick ? min(1, t - tick) : 0.1; tick = t;   // ~10 Hz yeter
      wetMem = clamp(wetMem + step * (num(s.rain, 0) > 0.1 ? 0.05 : -1 / 260), 0, 1); ambience(s, wetMem, am); ambient(t, step); if (!paused) creatures(t);
    },
    /** Tekil ses. x,z verilmezse oyuncunun kendisinde çalar. vol 0..~1.5, pitch 1 = doğal. treefall için hitAt: gövdenin yere çarpacağı sn (flora.fellTree dönüşü). */
    play(name, o) {
      if (!canRun() || !MIX[name]) return false; const t = ctx.currentTime; if (t - (lastPlay[name] ?? -1) < 0.03) return false; lastPlay[name] = t;
      return shot(name, o || undefined);
    },
    /** Gök gürültüsü. distance metre (yakın 200, uzak 4000). Hemen çalar (gecikmeyi weather.js yapar); delay:true ışık-ses gecikmesini (d/343 sn, en çok 8) burada ekler. */
    thunder(distance = 1200, { delay = false } = {}) {
      if (!canRun() || !kit.tex.brown || !kit.tex.pink || !kit.tex.white) return false; const d = clamp(num(distance, 1200), 60, 9000), t = ctx.currentTime + 0.03 + (delay ? min(8, d / 343) : 0), r = thunderAt(kit, G.out.weather, t, d); if (!safe) r.bus.connect(gain(0.35 * lvl('volWeather'), G.vIn));
      const end = ctx.createBufferSource(); end.buffer = kit.tex.white; end.loop = true; end.connect(gain(0, r.bus)); end.start(t); end.stop(r.end + 3); end.onended = () => r.bus.disconnect(); return true;   // son kaynak bitince yolu bırak
    },
    setListener(x, z, yaw) { L.x = num(x, L.x); L.z = num(z, L.z); L.yaw = num(yaw, L.yaw); },
    setVolumes(v = {}) { for (const k in vols) if (typeof v[k] === 'number' && v[k] === v[k]) vols[k] = clamp(v[k], 0, 1); applyVol(); },
    /** Duraklatma: kısarak durdurur, açılınca kaldığı yerden sürer. */
    suspend(on) {
      on = !!on; if (on === held) return; held = on; if (!ctx || dead) return; clearTimeout(susT);
      if (on) { G.master.gain._to = 0; G.master.gain.setTargetAtTime(0, ctx.currentTime, 0.04); susT = setTimeout(() => { if (held) ctx.suspend?.()?.catch?.(() => {}); }, 220); } else { if (!opts.context) ctx.resume()?.catch?.(() => {}); applyVol(0.1); }
    },
    /** Yükleme ekranında çağrılabilir: bekleyen ses üretimini ms kadar ilerletir; bitince true. */
    warm(ms = 8) { return kit.warm(ms); },
    get running() { return !!canRun() && ctx.state === 'running'; }, get voices() { return voices.length; }, get ready() { return kit.ready; }, get progress() { return kit.done; },
  };
  return api;
}
