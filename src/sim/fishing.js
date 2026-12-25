// Balıkçılık mantığı. Saf JS: DOM/THREE yok, rastgelelik dışarıdan (rng: () => 0..1), aynı girdi = aynı sonuç.
import { FISH, FISH_IDS } from '../shared/data.js';
import { clamp, lerp, smoothstep, makeRng } from '../shared/layout.js';

const NONE = Object.freeze([]);   // olaysız karede ayırma yok
const STEP = 1 / 60;              // iç adım; büyük dt parçalanır, sonuç kare hızından etkilenmez
export const SNAP_TIME = 0.25;    // gerginlik 1'de bu kadar kalırsa misina kopar
export const SLACK_TIME = 2.2;    // gerginlik 0'da bu kadar kalırsa balık kurtulur
// Isırınca çekmek için süre (sn), sıçrama eğilimi, en bol olduğu mevsim
const TRAIT = {
  istavrit: { bite: 1.2, jump: 0.3, peak: 1 }, sardalya: { bite: 1.0, jump: 0.35, peak: 1 }, kefal: { bite: 0.9, jump: 0.7, peak: 0 }, cipura: { bite: 1.05, jump: 0.12, peak: 2 },
  levrek: { bite: 1.1, jump: 0.55, peak: 3 }, lufer: { bite: 0.75, jump: 0.75, peak: 2 }, kalkan: { bite: 1.4, jump: 0, peak: 0 },
};

/** Saat aralığı gece yarısını aşabilir: [18, 6]. */
export const hourIn = ([a, b], h) => { h = ((h % 24) + 24) % 24; return a <= b ? h >= a && h < b : h >= a || h < b; };

/** weather: 'rain' gibi tür adı ya da state.weather nesnesi → { rain, storm, cloud } 0..1 */
function readWeather(w) {
  if (w && typeof w === 'object') return { rain: w.rain ?? 0, storm: w.storm ?? (w.type === 'storm' ? 1 : 0), cloud: w.cloud ?? 0 };
  return { clear: { rain: 0, storm: 0, cloud: 0.1 }, cloudy: { rain: 0, storm: 0, cloud: 0.8 }, rain: { rain: 0.7, storm: 0, cloud: 0.9 }, storm: { rain: 1, storm: 1, cloud: 1 },
    fog: { rain: 0, storm: 0, cloud: 0.6 }, snow: { rain: 0, storm: 0, cloud: 0.8 } }[w] || { rain: 0, storm: 0, cloud: 0.1 };
}

/** O anki koşullarda tutulabilecek türler ve ağırlıkları: [{ id, w }] */
export function fishTable({ season = 0, hour = 12, spot = 'shore', weather = 'clear', bait = false, power = 0.5 }) {
  const W = readWeather(weather), out = [];
  for (const id of FISH_IDS) {
    const f = FISH[id], s = f.strength;
    if (!f.seasons.includes(season) || !hourIn(f.hours, hour) || !f.spots.includes(spot)) continue;
    let w = f.rarity * (TRAIT[id].peak === season ? 1.35 : 1);
    if (bait) w *= lerp(0.8, 2.0, s);
    w *= clamp(1 + (power - 0.5) * 2.4 * (s - 0.35), 0.3, 2.2);          // uzak atış iri balığa ulaşır
    if (W.storm > 0.3 && spot === 'pier') w *= lerp(1, s >= 0.4 ? 2.2 : 0.45, W.storm);
    out.push({ id, w });
  }
  return out;
}

function pickFish(o, rng) {
  const t = fishTable(o); if (!t.length) t.push({ id: 'istavrit', w: 1 });
  let r = rng() * t.reduce((s, e) => s + e.w, 0), id = t[t.length - 1].id;
  for (const e of t) { r -= e.w; if (r <= 0) { id = e.id; break; } }
  const [a, b] = FISH[id].kg, W = readWeather(o.weather);
  const k = Math.max(1.2, 2.5 - (o.bait ? 0.5 : 0) - (o.power - 0.5) * 0.8 - (o.spot === 'pier' ? W.storm * 0.6 : 0));   // küçüğe eğilimli
  return { id, kg: clamp(Math.round((a + (b - a) * Math.pow(rng(), k)) * 100) / 100, a, b) };
}

/**
 * Bir atış. update(dt, { hold, tap }) → olay[]: { type: 'nibble'|'bite'|'fight'|'spook'|'reel'|'run'|'jump'|'landed'|'lost', … }
 * Ek okunur alanlar: run (balık atakta), dir (-1..1 kaçış yönü), stroke (sarma kolu, tur), reason ('missed'|'snapped'|'slack'|'empty').
 */
export function createCast({ season = 0, hour = 12, spot = 'shore', weather = 'clear', rough = 0.2, bait = false, power = 0.5, rng = makeRng(1) } = {}) {
  power = clamp(power, 0, 1); rough = clamp(rough, 0, 1);
  const opt = { season: Math.floor(season) & 3, hour, spot, weather, bait: !!bait, power }, W = readWeather(weather);
  const c = { phase: 'wait', tension: 0, line: 1, fish: null, kg: 0, run: false, dir: 0, stroke: 0, reason: null, update };
  let S = 0, tr = null, left = 0, nibbles = [], nibLeft = 0, biteLeft = 0, age = 0, empty = false;
  let runLeft = 0, runNext = 0, tight = 0, slack = 0, tire = 0, swing = 0, runK = 1;

  function choose() {
    const f = pickFish(opt, rng), [a, b] = FISH[f.id].kg; c.fish = f.id; c.kg = f.kg; tr = TRAIT[f.id];
    S = clamp(FISH[f.id].strength * lerp(0.88, 1.12, (f.kg - a) / (b - a)), 0.05, 1.05);
  }
  function schedule(T) {
    left = T; nibbles = [];
    const r = rng(), n = r < 0.22 ? 0 : r < 0.6 ? 1 : r < 0.86 ? 2 : 3;
    for (let i = 0; i < n; i++) nibbles.push(T * (1 - (0.32 + 0.58 * (i + 0.15 + rng() * 0.6) / n)));     // kalan süre cinsinden
  }
  choose();
  {
    const dawn = Math.max(1 - Math.abs(hour - 6.5) / 2, 1 - Math.abs(hour - 19) / 2, 0);                  // alacakaranlıkta iştah
    let T = lerp(7.5, 21, Math.pow(rng(), 1.15));
    T *= (1 - 0.22 * Math.max(W.rain, W.cloud * 0.6)) * (1 - 0.18 * dawn) * (1 + 0.45 * smoothstep(0.45, 1, rough)) * (1 + 0.35 * W.storm);
    if (bait) T *= 0.6;
    schedule(clamp(T, 4, 22));
    empty = rng() < 0.25 * smoothstep(0.65, 1, rough);                                                   // ağır dalga yemi söker
  }
  const lose = (reason, ev) => { c.phase = 'lost'; c.reason = reason; c.run = false; ev.push({ type: 'lost', reason, fish: c.fish, kg: c.kg }); };

  function step(dt, hold, tap, ev) {
    age += dt;
    if (c.phase === 'wait' || c.phase === 'nibble') {
      if (tap && age > 0.35) {                                                                            // erken çekiş ürkütür
        const hot = c.phase === 'nibble'; c.phase = 'wait'; nibLeft = 0; if (hot) choose();
        schedule(clamp(left + (hot ? 4 : 2.5) + rng() * 3, 4, 22)); ev.push({ type: 'spook' }); return;
      }
      if (nibLeft > 0 && (nibLeft -= dt) <= 0) c.phase = 'wait';
      left -= dt;
      if (nibbles.length && left <= nibbles[0]) { nibbles.shift(); nibLeft = 0.4 + rng() * 0.4; c.phase = 'nibble'; ev.push({ type: 'nibble' }); }
      if (left <= 0) {
        if (empty) { lose('empty', ev); return; }
        c.phase = 'bite'; biteLeft = clamp(tr.bite * (1.12 + rng() * 0.14), 0.7, 1.6); ev.push({ type: 'bite' });
      }
    } else if (c.phase === 'bite') {
      if (tap) {
        c.phase = 'fight'; c.tension = 0.4; c.line = 1; runNext = 0.7 + rng() * 1.2; swing = rng() < 0.5 ? -1 : 1; c.dir = swing * 0.3;
        ev.push({ type: 'fight', fish: c.fish, kg: c.kg });
      } else if ((biteLeft -= dt) <= 0) lose('missed', ev);
    } else if (c.phase === 'fight') fight(dt, hold, ev);
  }

  function fight(dt, hold, ev) {
    const vigor = 1 - 0.45 * tire;                                                                        // balık yoruldukça güçten düşer
    tire = Math.min(1, tire + dt * lerp(0.16, 0.05, S) * (hold ? 1 : 0.5));
    if (runLeft > 0) { if ((runLeft -= dt) <= 0) { c.run = false; runNext = lerp(3.4, 1.7, S) * (0.65 + rng() * 0.8); } }
    else if ((runNext -= dt) <= 0) {
      runLeft = lerp(0.3, 1.25, S) * (0.7 + rng() * 0.6); c.run = true; runK = 0.7 + rng() * 0.6; if (rng() < 0.65) swing = -swing;
      ev.push({ type: 'run', dir: swing });
      if (c.line > 0.12 && rng() < tr.jump) ev.push({ type: 'jump' });
    }
    c.dir += ((c.run ? swing : swing * 0.35) - c.dir) * Math.min(1, dt * (c.run ? 3 : 1.2));
    if (hold) {
      const before = Math.floor(c.stroke); c.stroke += dt * lerp(1.9, 1.25, S);                           // kol ritmi: güç vuruşun ortasında
      const p = 0.5 - 0.5 * Math.cos(c.stroke * Math.PI * 2), grip = 0.55 + 0.45 * smoothstep(0.08, 0.38, c.tension);
      c.line -= dt * lerp(0.235, 0.165, S) * (0.3 + 1.4 * p) * grip * (c.run ? 0.12 : 1);
      const eq = 0.5 + 0.88 * S * vigor + (c.run ? (0.55 + 0.45 * S) * runK : 0);
      c.tension += (eq - c.tension) * dt * (c.run ? (0.68 + 0.22 * S) * runK : 0.75 + 0.75 * p);
      if (Math.floor(c.stroke) !== before) ev.push({ type: 'reel' });
    } else {
      c.tension -= dt * (c.run ? 0.42 : 0.85);
      c.line += dt * S * vigor * (c.run ? 0.075 : 0.012);
    }
    c.tension = clamp(c.tension, 0, 1); c.line = clamp(c.line, 0, 1);
    tight = c.tension >= 0.999 ? tight + dt : 0; slack = c.tension <= 0.001 ? slack + dt : 0;
    if (c.line <= 0) { c.phase = 'landed'; c.run = false; ev.push({ type: 'landed', fish: c.fish, kg: c.kg }); }
    else if (tight >= SNAP_TIME) lose('snapped', ev);
    else if (slack >= SLACK_TIME) lose('slack', ev);
  }

  let acc = 0, tapped = false, ev = [];
  function update(dt, { hold = false, tap = false } = {}) {
    acc += Math.min(dt, 0.5); tapped = tapped || tap;                                      // 120 Hz'de dokunuş kaybolmasın
    while (acc >= STEP - 1e-9 && c.phase !== 'landed' && c.phase !== 'lost') { acc -= STEP; step(STEP, hold, tapped, ev); tapped = false; }
    if (!ev.length) return NONE; const out = ev; ev = []; return out;
  }
  return c;
}
