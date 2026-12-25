// Hava, zaman, mevsim ve zorluk dalgaları. Gerçek hava 3 gün önceden planlanır (S.wx.plan), tahmin %80 doğrudur.
import { STEP, clamp, c01, lerp, rnd, rr, pick, r1 } from './core.js';

// Mevsim ortası değerleri: Ege ile Karadeniz arası kıyı iklimi
const CLIMATE = [
  { tmin: 8, tmax: 18, w: { clear: 37, cloudy: 24, rain: 24, fog: 9, storm: 6 } },
  { tmin: 19, tmax: 30, w: { clear: 66, cloudy: 13, rain: 9, fog: 3, storm: 4, heat: 3 } },
  { tmin: 11, tmax: 20, w: { clear: 29, cloudy: 26, rain: 27, fog: 8, storm: 10 } },
  { tmin: 3, tmax: 9.5, w: { clear: 21, cloudy: 22, rain: 17, snow: 22, fog: 4, storm: 9, frost: 5 } },
];
const LF = [0, 0.6, 0.85, 1];                                    // zorluk düzeyi -> şiddet
const FROST_P = [0, 0.13, 0.22, 0.34], WAVE_P = [0, 0.09, 0.14, 0.2];

export function calendar(S, day) {
  const sd = S.options.seasonDays, k = Math.floor((day - 1) / sd);
  return { season: (S.options.startSeason + k) % 4, dayOfSeason: ((day - 1) % sd) + 1, year: 1 + Math.floor(k / 4), t: ((day - 1) % sd + 0.5) / sd };
}
function climateAt(season, t) {
  const c = CLIMATE[season], o = CLIMATE[(season + (t < 0.5 ? 3 : 1)) % 4], k = Math.abs(t - 0.5);
  return { tmin: lerp(c.tmin, o.tmin, k), tmax: lerp(c.tmax, o.tmax, k) };
}

function genDay(S, day) {
  const { season, dayOfSeason, t } = calendar(S, day), H = S.options.hardships, sd = S.options.seasonDays, wx = S.wx;
  // Yaz başında kuraklık dalgası planla
  if (season === 1 && dayOfSeason === 1) {
    const L = H.drought;
    wx.drought = null;
    if (L > 0 && rnd(S) < [0, 0.75, 1, 1][L]) {
      const len = Math.max(2, Math.round(sd * [0, 0.4, 0.55, 0.75][L]));
      const from = day + Math.max(1, Math.floor(rnd(S) * (sd - len)));
      wx.drought = { from, to: from + len - 1, sev: LF[L] };
    }
  }
  const dry = wx.drought && day >= wx.drought.from && day <= wx.drought.to;
  const w = { ...CLIMATE[season].w };
  if (H.storm === 0) { w.rain += w.storm; w.storm = 0; } else w.storm *= 0.6 + 0.45 * H.storm;
  if (w.heat) w.heat = 2 + 3 * H.drought;
  if (w.frost) w.frost = H.frost ? 3 + 5 * H.frost : 0;
  if (w.snow) w.snow *= 0.6 + 0.25 * H.frost;
  let type = pick(S, w);
  const dryHeat = rnd(S) < 0.45 + 0.12 * H.drought;
  if (dry) type = dryHeat ? 'heat' : 'clear';
  if (day <= 2) type = day === 1 || type === 'storm' || type === 'frost' ? 'clear' : type;   // yumuşak açılış

  const c = climateAt(season, t), fL = H.frost;
  let tmin = c.tmin + rr(S, -2, 2), tmax = c.tmax + rr(S, -2.5, 2.5);
  if (season === 3) { tmin -= 1.3 * fL; tmax -= 1.2 * fL; }
  if (type === 'clear') { tmax += 1.5; tmin -= 1; }
  else if (type === 'cloudy') tmax -= 1;
  else if (type === 'rain') { tmax -= 3; tmin += 1; }
  else if (type === 'storm') { tmax -= 4; tmin += 0.5; }
  else if (type === 'fog') tmax -= 2;
  else if (type === 'heat') { tmax = 35 + H.drought * 1.1 + rr(S, 0, 2); tmin = 23 + rr(S, 0, 2); }
  else if (type === 'snow') { tmin = -0.5 - fL * 1.2 - rnd(S); tmax = 2 - fL * 0.5; }
  else if (type === 'frost') { tmin = -2 - fL * rr(S, 1, 2.2); tmax = 4.5 - fL; }
  if (dry && type === 'clear') tmax += 2 + H.drought;
  // İlkbahar geç donu, sonbahar erken donu
  const risky = (season === 0 && t < 0.6) || (season === 2 && t > 0.45);
  const roll = rnd(S), depth = rr(S, 0.6, 1.4);
  let frostNight = false;
  if (risky && day > 2 && type !== 'storm' && type !== 'rain' && roll < FROST_P[fL]) { frostNight = true; tmin = -0.8 - depth * fL * 1.05; }
  else if (season !== 3) tmin = Math.max(tmin, 1.5);
  if (fL === 0) tmin = Math.max(tmin, 0.6);
  if (day <= 2) tmin = Math.max(tmin, season === 3 ? 0.6 : 3);
  if (tmax < tmin + 2) tmax = tmin + 2;

  // Yağış penceresi (saat) ve şiddeti
  let a = 0, b = 24, p = rr(S, 0.5, 1);
  const s1 = rnd(S), s2 = rnd(S);
  if (type === 'rain') { a = 2 + s1 * 13; b = Math.min(24, a + 5 + s2 * 11); p = 0.35 + 0.5 * p; }
  else if (type === 'storm') { a = 3 + s1 * 11; b = Math.min(24, a + 7 + s2 * 8); p = 0.72 + 0.28 * p; }
  else if (type === 'snow') { a = s1 * 11; b = Math.min(24, a + 8 + s2 * 8); }
  else if (type === 'fog') { a = 0; b = 9.5 + s1 * 3; p = 0.6 + 0.35 * p; }
  return { day, type, tmin: r1(tmin), tmax: r1(tmax), a: r1(a), b: r1(b), p, frostNight };
}

function makeForecast(S, d) {
  const ok = rnd(S) < 0.8, season = calendar(S, d.day).season, alt = pick(S, CLIMATE[season].w), e1 = rr(S, -3, 3), e2 = rr(S, -3, 3);
  const f = ok ? { day: d.day, type: d.type, tmin: d.tmin, tmax: d.tmax } : { day: d.day, type: alt, tmin: r1(d.tmin + e1), tmax: r1(d.tmax + e2) };
  if (!ok) {
    if (f.type === 'storm' && S.options.hardships.storm === 0) f.type = 'rain';
    if (f.type === 'frost' && S.options.hardships.frost === 0) f.type = 'cloudy';
    if (f.tmax < f.tmin + 1) f.tmax = r1(f.tmin + 1);
  }
  return f;
}

export function initWeather(S) {
  const { season, t } = calendar(S, 1);
  S.wx = { prevMax: r1(climateAt(season, t).tmax), plan: [], drought: null, target: null, cand: '', candN: 0, shift: 0,
    waves: { pest: 0, disease: 0 }, on: { drought: false, frost: false, storm: false, pest: false, disease: false }, quiet: { drought: 0, frost: 0, storm: 0, pest: 0, disease: 0 } };
  for (let d = 1; d <= 4; d++) S.wx.plan.push(genDay(S, d));
  const snowStart = season === 3 && S.options.hardships.frost > 0 ? 0.25 : 0;
  S.weather = { type: 'clear', temp: 0, wind: 0.35, windDir: 0.6, cloud: 0.15, fog: 0.12, rain: 0, snowfall: 0, storm: 0, sea: 0.2, flash: 0,
    ground: { snow: snowStart, wet: season === 1 ? 0.05 : 0.2, frost: 0, dry: season === 1 ? 0.3 : 0.05 }, forecast: S.wx.plan.slice(1).map((d) => makeForecast(S, d)), today: S.wx.plan[0].type };
  S.hardship = { drought: 0, frost: 0, storm: 0, pest: 0, disease: 0 };
  S.wx.target = targets(S);
  S.weather.temp = tempAt(S, S.time.minute);
}

const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * c01(t));
/** Gün içi sıcaklık: en soğuk 05:00, en sıcak 15:00; gece yarısında kesintisiz. */
export function tempAt(S, minute) {
  const h = minute / 60, [d0, d1] = S.wx.plan, w = S.weather;
  const t = h < 5 ? lerp(S.wx.prevMax, d0.tmin, ease((h + 9) / 14)) : h < 15 ? lerp(d0.tmin, d0.tmax, ease((h - 5) / 10)) : lerp(d0.tmax, d1.tmin, ease((h - 15) / 14));
  return t - w.rain * 1.2 - w.storm * 0.8;
}

function targets(S) {
  const d = S.wx.plan[0], h = S.time.minute / 60, se = S.time.season, inW = h >= d.a && h < d.b, T = S.weather ? S.weather.temp : 15;
  const breeze = Math.max(0, Math.sin(((h - 10) / 10) * Math.PI)) * (h > 10 && h < 20 ? 1 : 0);
  const pulse = 0.82 + 0.18 * Math.sin(h * 2.1 + d.day * 1.7);
  let cloud = 0.1 + 0.12 * Math.sin(d.day * 2.3 + h * 0.4) ** 2, fog = 0, rain = 0, snow = 0, storm = 0, wind = 0.3 + breeze * (se === 1 ? 0.45 : 0.25);
  if ((se === 0 || se === 2) && h > 3.5 && h < 8) fog = 0.16;                                            // sabah pusu
  switch (d.type) {
    case 'cloudy': cloud = 0.62 + 0.15 * Math.sin(h * 0.7 + d.day); wind += 0.2; break;
    case 'rain': cloud = inW ? 0.9 : 0.6; wind = 0.6 + (inW ? 0.3 * d.p : 0); rain = inW ? d.p * pulse : 0; fog = Math.max(fog, inW ? 0.18 : 0.08); break;
    case 'storm': cloud = inW ? 1 : 0.65; wind = inW ? 1.6 + 0.85 * d.p * pulse : 0.9; storm = inW ? d.p : 0; rain = inW ? d.p * 0.9 * pulse : 0; fog = inW ? 0.22 : 0.05; break;
    case 'fog': fog = inW ? d.p : h > 20 ? 0.5 : 0.18; cloud = 0.45; wind = 0.08; break;
    case 'heat': cloud = 0.03; wind = 0.12 + breeze * 0.15; fog = Math.max(fog, 0.06); break;
    case 'snow': cloud = inW ? 0.88 : 0.6; wind = 0.35 + 0.3 * d.p; snow = inW ? d.p * pulse : 0; fog = inW ? 0.3 : 0.08; break;
    case 'frost': cloud = 0.08; wind = 0.25; fog = h < 8 ? 0.12 : 0; break;
  }
  if (snow > 0 && T > 3) { rain = snow * 0.7; snow = 0; }
  if (rain > 0 && T < 0.3) { snow = rain * 0.8; rain = 0; }
  return { cloud: c01(cloud), fog: c01(fog), rain: c01(rain), snowfall: c01(snow), storm: c01(storm), wind: clamp(wind, 0, 2.5), sea: c01(0.1 + wind * 0.16 + storm * 0.55) };
}

const TAU = { cloud: 70, fog: 60, rain: 35, snowfall: 45, storm: 60, wind: 60, sea: 190 };
/** Her tick: görünür değerler hedefe yumuşakça yaklaşır (kare hızından bağımsız). */
export function smoothWeather(S, dt) {
  const w = S.weather, g = S.wx.target;
  for (const k in TAU) { const v = w[k] + (g[k] - w[k]) * (1 - Math.exp(-dt / TAU[k])); w[k] = v < 1e-4 ? 0 : v; }
  w.temp = tempAt(S, S.time.minute);
}

function currentType(w, L) {
  if (w.storm > 0.32) return 'storm';
  if (w.snowfall > 0.14) return 'snow';
  if (w.rain > 0.12) return 'rain';
  if (w.fog > 0.42) return 'fog';
  if (w.temp > 33) return 'heat';
  if (w.temp < -2 && L > 0) return 'frost';
  return w.cloud > 0.48 ? 'cloudy' : 'clear';
}

/** Sabit adım: hedefler, zemin, zorluk şiddetleri, uyarılar. */
export function weatherStep(W) {
  const S = W.S, w = S.weather, g = w.ground, H = S.options.hardships, h = STEP / 60, wx = S.wx, T = w.temp;
  wx.target = targets(S);
  w.windDir = (w.windDir + (rnd(S) - 0.5) * 0.12 * (0.5 + w.wind) + Math.PI * 2) % (Math.PI * 2);
  // zemin
  const melt = T > 0 ? (T * 0.008 + w.rain * 0.05) * h : 0;
  g.wet = c01(g.wet + Math.min(g.snow, melt) * 1.2 + (w.rain * 0.5 - (0.02 + Math.max(0, T) * 0.0035 + w.wind * 0.012)) * h);
  g.snow = c01(g.snow + w.snowfall * 0.12 * h - melt);
  g.frost = c01(g.frost + (T < 0 ? -T * 0.07 : T > 1 ? -T * 0.05 : 0) * h);
  g.dry = c01(g.dry + (T > 20 ? (T - 18) * 0.0009 * (1 - w.rain) : -0.006) * h - w.rain * 0.13 * h);
  // zorluk şiddeti
  const day = S.time.day, hs = S.hardship, d = wx.drought;
  const droughtOn = d && H.drought && day >= d.from && day <= d.to ? d.sev : 0;
  const go = (k, to, tauH) => { hs[k] += (to - hs[k]) * (1 - Math.exp(-h / tauH)); if (hs[k] < 0.004) hs[k] = 0; };
  go('drought', droughtOn, droughtOn ? 5 : 8);
  hs.frost = H.frost && T < 0 ? c01(0.08 - T / 6) * LF[H.frost] : 0;
  hs.storm = H.storm ? c01(w.storm) * LF[H.storm] : 0;
  go('pest', wx.waves.pest > 0 ? LF[H.pest] : 0, 8);
  go('disease', wx.waves.disease > 0 ? LF[H.disease] : 0, 8);
  const QUIET = { drought: 0, frost: 1200, storm: 120, pest: 0, disease: 0 };
  for (const k in hs) {
    if (!wx.on[k]) { if (hs[k] > 0.15) { wx.on[k] = true; wx.quiet[k] = 0; W.emit('hardshipStart', { hardship: k, level: H[k] }); } }
    else if (hs[k] < 0.06) { wx.quiet[k] += STEP; if (wx.quiet[k] > QUIET[k]) { wx.on[k] = false; W.emit('hardshipEnd', { hardship: k }); } }
    else wx.quiet[k] = 0;
  }
  // görünen tür: 30 dk boyunca süren değişim olay üretir
  const ty = currentType(w, H.frost);
  if (ty === w.type) wx.candN = 0;
  else if (ty !== wx.cand) { wx.cand = ty; wx.candN = 1; }
  else if (++wx.candN >= 3) { w.type = ty; wx.candN = 0; W.emit('weather', { weather: ty }); }
  // bir gün önceden uyarı (07:00)
  if (S.time.minute === 420) {
    const n = wx.plan[1];
    if (H.frost && n.tmin <= (S.time.season === 3 && calendar(S, n.day).season === 3 ? -3 : 0)) W.emit('frostWarning', { day: n.day, temp: n.tmin });
    if (H.storm && n.type === 'storm') W.emit('stormWarning', { day: n.day });
  }
}

/** Gece yarısı: takvim, plan kaydırma, zararlı/hastalık dalgaları. */
export function weatherDay(W) {
  const S = W.S, wx = S.wx, H = S.options.hardships, c = calendar(S, S.time.day), was = S.time.season;
  S.time.season = c.season; S.time.dayOfSeason = c.dayOfSeason; S.time.year = c.year;
  wx.prevMax = wx.plan[0].tmax;
  wx.plan.shift();
  wx.plan.push(genDay(S, S.time.day + 3));
  S.weather.forecast.shift();
  S.weather.forecast.push(makeForecast(S, wx.plan[3]));
  S.weather.today = wx.plan[0].type;
  const r = [rnd(S), rnd(S), rnd(S), rnd(S)];
  wx.waves.pest = Math.max(0, wx.waves.pest - 1);
  wx.waves.disease = Math.max(0, wx.waves.disease - 1);
  if (H.pest && !wx.waves.pest && c.season < 3 && S.time.day > 4 && r[0] < WAVE_P[H.pest] * (c.season === 1 ? 1.4 : 1)) wx.waves.pest = 2 + Math.floor(r[1] * 2.99);
  if (H.disease && !wx.waves.disease && S.time.day > 4 && r[2] < WAVE_P[H.disease] * (c.season >= 2 ? 1.2 : 0.8)) wx.waves.disease = 2 + Math.floor(r[3] * 2.99);
  W.emit('day', { day: S.time.day, season: c.season });
  if (c.season !== was) W.emit('season', { season: c.season });
}
