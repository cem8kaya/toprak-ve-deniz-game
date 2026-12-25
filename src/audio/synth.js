// Doğa sesi sentezi. Üç bölüm:
//  1) Saf JS örnek düzeyi DSP (S sınıfı): tekil sesler ve döngülü dokular Float32Array olarak üretilir (node'da da çalışır).
//  2) Ötüş üreticileri: saf nota listeleri; sing() bunları osilatör + zarf otomasyonuna çevirir.
//  3) createKit(ctx): tamponları bir kez üretip paylaşır; dalga, gök gürültüsü, tekil ses düğümleri.
// Teknik (kod kopyası yok, yalnız formül): su kabarcığı K. van den Doel "Physically-based models for liquid sounds"
// (Minnaert rezonansı + yükselen perde); pembe gürültü katsayıları Paul Kellet; TPT durum değişkenli süzgeç (A. Simper).

const TAU = Math.PI * 2, { sin, cos, exp, min, max, abs, floor, ceil, sqrt, PI, tanh } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => min(b, max(a, v));
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Parçalı doğrusal eğri: pl(u, [[0,1],[.5,2],[1,0]]) */
const pl = (u, p) => {
  if (u <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (u <= p[i][0]) { const a = p[i - 1], b = p[i]; return mix(a[1], b[1], (u - a[0]) / (b[0] - a[0] || 1)); }
  return p[p.length - 1][1];
};

// ------------------------------------------------------------------ 1) DSP
export class S {
  constructor(sr, dur, rnd = Math.random, wrap = false) { this.sr = sr; this.dur = dur; this.r = rnd; this.wrap = wrap; this.o = new Float32Array(ceil(sr * dur)); }
  u(a, b) { return a + (b - a) * this.r(); }
  /** oransal oynama: j(100,.1) -> 90..110 */
  j(v, k = 0.08) { return v * (1 + (this.r() * 2 - 1) * k); }

  /** Süzülmüş gürültü vuruşu: a sn yükseliş, d zaman sabitiyle sönüm; merkez f -> f1 kayar. */
  hit({ t = 0, a = 0.002, d = 0.05, g = 1, f = 1000, f1 = f, q = 1, type = 'bp' }) {
    const { o, sr } = this, N = o.length, n0 = floor(t * sr), na = max(1, floor(a * sr)), len = na + ceil(d * 6.5 * sr);
    const dec = exp(-1 / (d * sr)), k = 1 / q; let e = 1, s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0, x = (this.r() * 1e9) | 0;
    for (let i = 0; i < len; i++) {
      let p = n0 + i; if (p >= N) { if (!this.wrap) break; p %= N; }
      if ((i & 31) === 0) { const c = mix(f1, f, exp(-i / (d * 1.6 * sr))), G = Math.tan(PI * min(c, sr * 0.45) / sr); a1 = 1 / (1 + G * (G + k)); a2 = G * a1; a3 = G * a2; }
      x = Math.imul(x, 1664525) + 1013904223 | 0; const v0 = x / 2147483648;
      const v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      let env; if (i < na) { const w = i / na; env = w * w * (3 - 2 * w); } else { e *= dec; env = e; }
      o[p] += g * env * (type === 'bp' ? k * v1 : type === 'lp' ? v2 : v0 - k * v1 - v2);
    }
    return this;
  }

  /** Serbest zarflı gürültü süpürmesi. env(u), f(u): 0..1; grit: tanecikli genlik (0..1), gritHz: tanecik hızı. */
  sweep({ t = 0, dur = 0.3, g = 1, env, f, q = 1, type = 'bp', grit = 0, gritHz = 200, src = 'w' }) {
    const { o, sr } = this, N = o.length, n0 = floor(t * sr), len = floor(dur * sr), fn = typeof f === 'function' ? f : () => f, k = 1 / q;
    let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0, x = (this.r() * 1e9) | 0, E = env(0), dE = 0, gr = 1, grT = 1, b = 0;
    const gk = 1 - exp(-gritHz * 5 / sr), gp = gritHz / sr;
    for (let i = 0; i < len; i++) {
      const p = n0 + i; if (p >= N) break;
      if ((i & 31) === 0) { const u = i / len, G = Math.tan(PI * clamp(fn(u), 20, sr * 0.45) / sr); a1 = 1 / (1 + G * (G + k)); a2 = G * a1; a3 = G * a2; dE = (env(min(1, (i + 32) / len)) - E) / 32; }
      E += dE; x = Math.imul(x, 1664525) + 1013904223 | 0; let v0 = x / 2147483648;
      if (src === 'b') { b = b * 0.985 + v0 * 0.12; v0 = b; }
      // tanecikler arasında taban kalır: ses tam kesilmesin
      if (grit) { if (this.r() < gp) grT = 1 - grit + grit * (0.2 + 1.35 * this.r() ** 2); gr += (grT - gr) * gk; }
      const v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      o[p] += g * E * gr * (type === 'bp' ? k * v1 : type === 'lp' ? v2 : v0 - k * v1 - v2);
    }
    return this;
  }

  /** Kipsel tını: m = [[Hz, sönüm sn, genlik], …]; c: temas yumuşaklığı (sn) */
  modes({ t = 0, g = 1, m, c = 0.0006 }) {
    const { o, sr } = this, N = o.length, n0 = floor(t * sr), kc = exp(-1 / (c * sr));
    for (const [f, d, a] of m) {
      if (f > sr * 0.45) continue;
      const w = TAU * f / sr, r = exp(-1 / (d * sr)), c1 = 2 * r * cos(w), c2 = -r * r, len = ceil(d * 6.5 * sr); let y1 = 0, y2 = -sin(w) / r, s = 1;
      for (let i = 0; i < len; i++) { let p = n0 + i; if (p >= N) { if (!this.wrap) break; p %= N; } const y = c1 * y1 + c2 * y2; y2 = y1; y1 = y; s *= kc; o[p] += g * a * y * (1 - s); }
    }
    return this;
  }

  /** Gövde vuruşu: f0 -> f1 kayan sinüs */
  thump({ t = 0, f0 = 120, f1 = 60, d = 0.06, g = 1, a = 0.002 }) {
    const { o, sr } = this, N = o.length, n0 = floor(t * sr), len = ceil(d * 6.5 * sr); let ph = 0;
    for (let i = 0; i < len && n0 + i < N; i++) { const s = i / sr, f = f1 + (f0 - f1) * exp(-s / (d * 0.45)); ph += TAU * f / sr; o[n0 + i] += g * sin(ph) * exp(-s / d) * (1 - exp(-s / a)); }
    return this;
  }

  /** Su kabarcığı (Minnaert): sönüm frekansla artar, perde yükselir. xi: yüzeye yakınlık */
  bubble({ t = 0, f = 800, g = 0.5, xi = 0.1, k = 1 }) {
    const { o, sr } = this, N = o.length, n0 = floor(t * sr), dmp = (0.043 * f + 0.0014 * f ** 1.5) / k, len = min(ceil(6 / dmp * sr), sr), rise = xi * dmp; let ph = 0;
    for (let i = 0; i < len; i++) { let p = n0 + i; if (p >= N) { if (!this.wrap) break; p %= N; } const s = i / sr; ph += TAU * min(f * (1 + rise * s), sr * 0.4) / sr; o[p] += g * sin(ph) * exp(-dmp * s) * min(1, i / 24); }
    return this;
  }

  /** Dağınık tanecikler (kesek, çakıl, saman, su damlası). pow>1 başa yığar. */
  grains({ t = 0, span = 0.3, n = 20, f = [800, 3000], q = 2, d = [0.002, 0.008], g = 0.3, pow = 1, shape, type = 'bp' }) {
    for (let i = 0; i < n; i++) { const u = this.r() ** pow, F = f[0] * (f[1] / f[0]) ** this.r(); this.hit({ t: t + u * span, a: 0.0005, d: this.u(d[0], d[1]), g: g * (0.15 + 0.85 * this.r() ** 2) * (shape ? shape(u) : 1), f: F, q, type }); }
    return this;
  }
  bubbles({ t = 0, span = 0.4, n = 20, f = [500, 2500], g = 0.3, pow = 1, xi = 0.1, shape }) {
    for (let i = 0; i < n; i++) { const u = this.r() ** pow; this.bubble({ t: t + u * span, f: f[0] * (f[1] / f[0]) ** this.r(), g: g * (0.1 + 0.9 * this.r() ** 2) * (shape ? shape(u) : 1), xi: xi * this.u(0.4, 1.6) }); }
    return this;
  }

  /**
   * Gırtlak/sürtünme kaynağı + koşut formantlar.
   * f0(u) Hz, amp(u), fm(u) -> [[Hz, Q, genlik], …] (sayısı sabit), trem {hz, a, f, on}, breath, rough, jit; src 'glot' | 'click'
   */
  voice({ t = 0, dur = 0.5, g = 1, f0, amp, fm, trem = null, breath = 0.1, rough = 0, jit = 0.01, src = 'glot', open = 0.55, body = 0 }) {
    const { o, sr } = this, N = o.length, n0 = floor(t * sr), len = floor(dur * sr), nf = fm(0).length;
    const s1 = new Float64Array(nf), s2 = new Float64Array(nf), A1 = new Float64Array(nf), A2 = new Float64Array(nf), A3 = new Float64Array(nf), K = new Float64Array(nf), GA = new Float64Array(nf);
    let ph = 0, F = f0(0), cyc = 1, cj = 1, last = 0, E = 0, dE = 0, tp = this.r() * 6, tr = 1, trF = 0, trH = trem ? trem.hz : 0, trL = 1, lp = 0, alt = 1;
    for (let i = 0; i < len; i++) {
      const p = n0 + i; if (p >= N) break; const u = i / len;
      if ((i & 31) === 0) {
        F = f0(u); dE = (amp(min(1, (i + 32) / len)) - E) / 32;
        const L = fm(u); for (let m = 0; m < nf; m++) { const G = Math.tan(PI * min(L[m][0], sr * 0.44) / sr), k = 1 / L[m][1]; K[m] = k; A1[m] = 1 / (1 + G * (G + k)); A2[m] = G * A1[m]; A3[m] = G * A2[m]; GA[m] = L[m][2]; }
        if (trem) { const on = trem.on ? sm(trem.on[0], trem.on[1], u) : 1; trF = trem.f * on; tr = trem.a * on; }
      }
      E += dE;
      let ta = 1, tf = 1;
      if (trem) {
        tp += TAU * trH / sr; if (tp > TAU) { tp -= TAU; trH = trem.hz * (1 + (this.r() - 0.5) * 0.3); trL = this.u(0.75, 1.15); }
        const w = 0.5 - 0.5 * cos(tp); ta = 1 - min(0.97, tr * trL) * (1 - w) ** 1.4; tf = 1 + trF * (w - 0.5) * 2;
      }
      ph += F * tf * cj / sr;
      let flow = 0, pulse = 0;
      if (ph >= 1) { ph -= 1; cj = 1 + (this.r() * 2 - 1) * jit; alt = -alt; cyc = 1 - rough * (0.5 + 0.5 * alt) * this.u(0.5, 1); if (src === 'click') pulse = 1; }
      if (src === 'glot') { const T = open, C = 0.16; flow = ph < T ? 0.5 * (1 - cos(PI * ph / T)) : ph < T + C ? cos(0.5 * PI * (ph - T) / C) : 0; pulse = (flow - last) * sr / (F * 9); last = flow; }
      else pulse *= 14;
      const nz = (this.r() * 2 - 1) * breath * (src === 'glot' ? 0.25 + flow : 0.3);
      const x = (pulse * cyc + nz) * E * ta; let y = 0;
      for (let m = 0; m < nf; m++) { const v3 = x - s2[m], v1 = A1[m] * s1[m] + A2[m] * v3, v2 = s2[m] + A2[m] * s1[m] + A3[m] * v3; s1[m] = 2 * v1 - s1[m]; s2[m] = 2 * v2 - s2[m]; y += (m & 1 ? -1 : 1) * GA[m] * K[m] * v1; }
      if (body) { lp += (flow * E * ta * cyc - lp) * 0.08; y += body * lp; }
      o[p] += g * y;
    }
    return this;
  }

  /** DC/uğultu kesme, uç yumuşatma, işitsel seviyeye eşitleme, tepe yumuşatma. */
  finish({ level = 0.2, hp = 35, fade = 0.012, peak = 0.92 } = {}) {
    const { o, sr } = this, N = o.length, c = exp(-TAU * hp / sr); let x1 = 0, y1 = 0;
    for (let i = 0; i < N; i++) { const x = o[i]; y1 = c * (y1 + x - x1); x1 = x; o[i] = y1; }
    const nf = floor(fade * sr); for (let i = 0; i < nf; i++) o[N - 1 - i] *= i / nf;
    for (let i = 0; i < 24; i++) o[i] *= i / 24;
    const W = floor(0.04 * sr), c2 = exp(-TAU * 250 / sr); let acc = 0, best = 0, pk = 0, w1 = 0, z1 = 0;   // ~250 Hz altını az say
    for (let i = 0; i < N; i++) { const x = o[i]; z1 = c2 * (z1 + x - w1); w1 = x; const e = z1 * 0.8 + x * 0.2; acc += e * e; pk = max(pk, abs(x)); if ((i + 1) % W === 0 || i === N - 1) { best = max(best, acc / W); acc = 0; } }
    const s = min(level / sqrt(best + 1e-9), peak * 1.9 / (pk + 1e-9)), th = peak * 0.7, rg = peak * 0.3;
    for (let i = 0; i < N; i++) { const x = o[i] * s, a = abs(x); o[i] = a > th ? (x > 0 ? 1 : -1) * (th + rg * tanh((a - th) / rg)) : x; }
    return o;
  }
}

// ---- Tekil sesler: ad -> { n: çeşit sayısı, dur: sn, lv: eşitleme seviyesi, f(s) } -----------------
const lump = (a, b) => (u) => (u < a ? sm(0, a, u) : 1 - sm(b, 1, u));
const dirtFall = (s, t, n, g = 0.4, span = 0.35) => { s.grains({ t, span, n, f: [260, 1500], q: 1.1, d: [0.005, 0.018], g, pow: 1.5 }); s.grains({ t: t + 0.03, span: span * 1.2, n: n * 2 | 0, f: [1500, 5200], q: 1.4, d: [0.0015, 0.005], g: g * 0.4, pow: 1.4 }); };

export const FALL_HIT = 2.42;   // treefall kaydında gövdenin yere çarptığı an (sn)
export const SHOTS = {
  // Adımlar: topuk + burun iki temas, malzemeye göre
  step_grass: { n: 5, dur: 0.34, lv: 0.16, f(s) {
    const t2 = s.u(0.09, 0.13), c = s.j(2600, 0.2); s.thump({ f0: s.j(125), f1: 75, d: 0.02, g: 0.2 }); s.hit({ a: 0.006, d: 0.018, f: s.j(560), f1: 280, type: 'lp', g: 0.42 });
    s.sweep({ dur: 0.2, g: 0.42, env: lump(0.35, 0.4), f: (u) => mix(c, 4200, u), q: 0.7, grit: 0.9, gritHz: 160 });
    s.sweep({ t: t2, dur: 0.17, g: 0.3, env: lump(0.25, 0.3), f: s.j(3600, 0.2), q: 0.8, grit: 0.95, gritHz: 190 });
    s.grains({ t: 0.01, span: 0.25, n: 16, f: [2200, 7500], q: 2, d: [0.001, 0.004], g: 0.3 });
  } },
  step_sand: { n: 5, dur: 0.36, lv: 0.16, f(s) {
    s.thump({ f0: s.j(110), f1: 70, d: 0.024, g: 0.2 }); const c = s.j(1500, 0.15), c2 = s.j(2100, 0.15);
    s.sweep({ dur: 0.17, g: 0.7, env: lump(0.18, 0.3), f: (u) => c * (1 - 0.35 * u), q: 0.6, grit: 0.75, gritHz: 700 });
    s.sweep({ t: s.u(0.1, 0.14), dur: 0.2, g: 0.5, env: lump(0.3, 0.35), f: (u) => c2 * (1 + 0.3 * u), q: 0.6, grit: 0.8, gritHz: 900 });
    s.grains({ t: 0.02, span: 0.28, n: 60, f: [1500, 6500], q: 1.6, d: [0.0006, 0.002], g: 0.28 });
  } },
  step_wood: { n: 5, dur: 0.36, lv: 0.17, f(s) {
    const b = s.j(1, 0.12), hitT = (t, g) => { s.modes({ t, g, c: 0.0012, m: [[96 * b, 0.05, 0.8], [178 * b, 0.045, 1], [303 * b, 0.03, 0.55], [471 * b, 0.022, 0.6], [742 * b, 0.014, 0.42], [1180 * b, 0.009, 0.26]] }); s.hit({ t, a: 0.0008, d: 0.009, f: s.j(1700), q: 0.6, g: 1.1 * g }); };
    hitT(0, 0.8); hitT(s.u(0.075, 0.115), 0.45); s.grains({ t: 0.02, span: 0.12, n: 8, f: [1200, 4200], d: [0.001, 0.003], g: 0.1 });
    if (s.r() < 0.4) s.voice({ t: 0.05, dur: 0.16, g: 0.05, src: 'click', f0: (u) => mix(75, 130, u), amp: lump(0.4, 0.6), fm: () => [[420 * b, 9, 1], [860 * b, 10, 0.8], [1500 * b, 10, 0.4]], breath: 0.05, jit: 0.2 });
  } },
  step_snow: { n: 5, dur: 0.4, lv: 0.15, f(s) {
    s.thump({ f0: 105, f1: 70, d: 0.024, g: 0.16 }); const c = s.j(1, 0.12);
    s.voice({ t: 0.01, dur: 0.26, g: 0.55, src: 'click', f0: (u) => mix(210, 95, u) * c, amp: (u) => sm(0, 0.12, u) * (1 - sm(0.5, 1, u)), fm: (u) => [[mix(620, 480, u) * c, 2.2, 1], [mix(1500, 1150, u) * c, 2.5, 0.9], [3100 * c, 2, 0.6]], breath: 0.6, rough: 0.6, jit: 0.5 });
    s.sweep({ dur: 0.3, g: 0.4, env: lump(0.15, 0.35), f: 2600 * c, q: 0.6, grit: 0.95, gritHz: 260 });
  } },
  step_mud: { n: 4, dur: 0.44, lv: 0.16, f(s) {
    s.thump({ f0: 95, f1: 52, d: 0.04, g: 0.5 }); const c = s.j(1, 0.15);
    s.sweep({ dur: 0.14, g: 1.1, env: lump(0.15, 0.3), f: (u) => mix(900, 320, u) * c, q: 1.6, type: 'lp', grit: 0.5, gritHz: 120 });
    s.sweep({ t: 0.19, dur: 0.15, g: 0.9, env: (u) => u * u * (1 - sm(0.85, 1, u)), f: (u) => mix(300, 1500, u * u) * c, q: 3.5, grit: 0.7, gritHz: 90 });   // çamurdan çekiliş
    s.bubble({ t: 0.325, f: s.j(560, 0.25), g: 0.45, xi: 0.13, k: 0.8 }); s.hit({ t: 0.327, a: 0.001, d: 0.008, f: 900 * c, q: 1, g: 0.6 }); s.bubbles({ t: 0.05, span: 0.3, n: 9, f: [380, 1700], g: 0.28, xi: 0.07 });
  } },
  step_water: { n: 4, dur: 0.6, lv: 0.17, f(s) {
    s.sweep({ dur: 0.3, g: 0.7, env: (u) => sm(0, 0.06, u) * (1 - u) ** 2, f: (u) => mix(1100, 2600, u), q: 0.5, grit: 0.7, gritHz: 220 }); s.thump({ f0: 170, f1: 80, d: 0.03, g: 0.3 });
    s.bubbles({ t: 0.02, span: 0.42, n: 26, f: [380, 2400], g: 0.4, pow: 1.5, xi: 0.09 }); s.grains({ t: 0.08, span: 0.4, n: 24, f: [2500, 8000], d: [0.001, 0.003], g: 0.22 });
  } },
  // Toprak işi
  hoe: { n: 5, dur: 0.72, lv: 0.24, f(s) {
    const c = s.j(1, 0.1); s.thump({ f0: 170 * c, f1: 78, d: 0.036, g: 0.62, a: 0.0015 });
    s.hit({ a: 0.0015, d: 0.024, f: 1700 * c, f1: 480, type: 'lp', q: 1, g: 1.8 }); s.hit({ a: 0.001, d: 0.03, f: 310 * c, f1: 230, q: 1.6, g: 1.3 }); s.sweep({ t: 0.006, dur: 0.12, g: 0.9, env: (u) => (1 - u) ** 1.6, f: (u) => mix(950, 420, u) * c, q: 0.7, grit: 0.7, gritHz: 380 });
    if (s.r() < 0.45) s.modes({ t: 0.002, g: 0.09, c: 0.0002, m: [[2480 * c, 0.014, 1], [3910 * c, 0.01, 0.8], [6120 * c, 0.006, 0.5]] });   // taşa değen ağız
    dirtFall(s, 0.13, 22, 0.42, 0.42);
  } },
  dig: { n: 3, dur: 1.15, lv: 0.22, f(s) {
    const c = s.j(1, 0.1); s.thump({ f0: 140 * c, f1: 80, d: 0.026, g: 0.4 }); s.hit({ a: 0.001, d: 0.016, f: 520 * c, q: 1.1, g: 0.8 });
    s.sweep({ t: 0.01, dur: 0.2, g: 0.9, env: (u) => sm(0, 0.12, u) * (1 - u) ** 0.8, f: (u) => mix(1700, 900, u) * c, q: 0.8, grit: 0.8, gritHz: 500 }); s.modes({ t: 0.01, g: 0.05, m: [[1750 * c, 0.03, 1], [3260 * c, 0.02, 0.6]] });
    s.sweep({ t: 0.36, dur: 0.22, g: 0.45, env: lump(0.4, 0.5), f: 700 * c, q: 0.7, grit: 0.8, gritHz: 160 });
    s.thump({ t: 0.68, f0: 125, f1: 72, d: 0.036, g: 0.45 }); s.hit({ t: 0.68, a: 0.006, d: 0.035, f: 700, f1: 300, type: 'lp', g: 1.1 }); dirtFall(s, 0.7, 26, 0.45, 0.36);
  } },
  plant: { n: 3, dur: 0.75, lv: 0.17, f(s) {
    s.sweep({ dur: 0.18, g: 0.35, env: lump(0.4, 0.5), f: 1100, q: 0.6, grit: 0.9, gritHz: 240 }); dirtFall(s, 0.08, 8, 0.25, 0.15);
    for (const [t, g] of [[0.3, 1], [0.5, 0.75]]) { s.thump({ t, f0: s.j(180), f1: 105, d: 0.02, g: 0.4 * g }); s.hit({ t, a: 0.004, d: 0.022, f: s.j(950), f1: 420, type: 'lp', g: g * 1.2 }); s.grains({ t: t + 0.01, span: 0.09, n: 8, f: [900, 3800], q: 1.3, d: [0.001, 0.005], g: 0.22 * g }); }
  } },
  // Biçme, budama
  reap: { n: 4, dur: 0.55, lv: 0.2, f(s) {
    const c = s.j(1, 0.12); s.sweep({ dur: 0.2, g: 0.55, env: (u) => sin(PI * u) ** 2, f: (u) => mix(1300, 3600, sin(PI * u * 0.8)) * c, q: 1.6 });
    s.grains({ t: 0.09, span: 0.1, n: 46, f: [2300, 9000], q: 1.8, d: [0.0008, 0.003], g: 0.75 }); s.sweep({ t: 0.085, dur: 0.13, g: 0.8, env: (u) => sm(0, 0.1, u) * (1 - u), f: 5200 * c, q: 0.8, grit: 0.9, gritHz: 900 });
    s.modes({ t: 0.1, g: 0.035, m: [[3150 * c, 0.05, 1], [5230 * c, 0.035, 0.7]] }); s.sweep({ t: 0.22, dur: 0.3, g: 0.22, env: (u) => sm(0, 0.2, u) * (1 - u) ** 1.5, f: 3300, q: 0.6, grit: 1, gritHz: 130 });
  } },
  pluck: { n: 4, dur: 0.42, lv: 0.17, f(s) {
    s.sweep({ dur: 0.12, g: 0.25, env: (u) => u * u, f: 2800, q: 0.7, grit: 0.9, gritHz: 150 }); const t = 0.115, c = s.j(1, 0.18);
    s.hit({ t, a: 0.0004, d: 0.004, f: 2600 * c, q: 0.8, g: 1.6 }); s.modes({ t, g: 0.5, c: 0.0003, m: [[640 * c, 0.012, 1], [1320 * c, 0.008, 0.8], [2450 * c, 0.005, 0.6]] });
    s.sweep({ t: 0.125, dur: 0.24, g: 0.4, env: (u) => sm(0, 0.08, u) * (1 - u) ** 1.8, f: 3800 * c, q: 0.6, grit: 0.95, gritHz: 140 });
  } },
  rustle: { n: 4, dur: 0.7, lv: 0.14, f(s) {
    const c = s.j(1, 0.15), k = s.u(0.3, 0.6); s.sweep({ dur: 0.68, g: 0.7, env: (u) => sin(PI * u) * (0.45 + 0.55 * sin(PI * clamp(u / k, 0, 1))), f: (u) => (3000 + 1500 * sin(u * 9)) * c, q: 0.55, grit: 1, gritHz: 95 });
    s.grains({ t: 0.03, span: 0.55, n: 34, f: [2200, 8500], q: 1.6, d: [0.001, 0.005], g: 0.3 });
  } },
  fork: { n: 4, dur: 0.8, lv: 0.17, f(s) {
    const c = s.j(1, 0.12); s.sweep({ dur: 0.2, g: 0.7, env: (u) => sm(0, 0.2, u) * (1 - u), f: 2600 * c, q: 0.6, grit: 0.95, gritHz: 260 }); s.modes({ t: 0.015, g: 0.05, m: [[1890 * c, 0.07, 1], [3420 * c, 0.05, 0.7], [5310 * c, 0.03, 0.4]] });
    s.thump({ t: 0.05, f0: 120, f1: 70, d: 0.025, g: 0.3 }); s.sweep({ t: 0.32, dur: 0.44, g: 0.6, env: (u) => sm(0, 0.12, u) * (1 - u) ** 1.4, f: (u) => mix(3400, 2100, u) * c, q: 0.5, grit: 1, gritHz: 170 });
    s.grains({ t: 0.05, span: 0.65, n: 44, f: [1800, 7500], q: 1.5, d: [0.001, 0.004], g: 0.26 });
  } },
  // Balta
  chop: { n: 5, dur: 0.62, lv: 0.3, f(s) {
    const c = s.j(1, 0.09); s.hit({ a: 0.0003, d: 0.0022, f: 3300 * c, q: 0.5, g: 2.4 }); s.thump({ f0: 170 * c, f1: 88, d: 0.03, g: 0.9, a: 0.0008 });
    s.modes({ g: 1.05, c: 0.0004, m: [[214 * c, 0.05, 0.75], [392 * c, 0.04, 1], [655 * c, 0.03, 0.8], [1010 * c, 0.019, 0.62], [1530 * c, 0.012, 0.42], [2370 * c, 0.007, 0.28]] });
    s.grains({ t: 0.003, span: 0.085, n: 20, f: [1100, 5200], q: 2.2, d: [0.0008, 0.0035], g: 0.75, pow: 1.7 });   // lif çatırtısı
    s.modes({ t: 0.004, g: 0.03, m: [[4120 * c, 0.05, 1], [6630 * c, 0.03, 0.6]] }); s.grains({ t: 0.16, span: 0.34, n: 9, f: [700, 3000], q: 3, d: [0.002, 0.006], g: 0.13 });   // düşen yonga
  } },
  treefall: { n: 2, dur: 4.4, lv: 0.26, f(s) {
    const c = s.j(1, 0.1); s.voice({ dur: 1.5, g: 0.5, src: 'click', f0: (u) => mix(16, 62, u * u) * c, amp: (u) => 0.25 + 0.75 * u, fm: (u) => [[mix(310, 420, u) * c, 6, 1], [740 * c, 7, 0.8], [1390 * c, 6, 0.6], [2500 * c, 4, 0.35]], breath: 0.03, rough: 0.7, jit: 0.45 });
    for (let i = 0; i < 9; i++) { const t = 1.5 * (1 - s.r() ** 2.2), k = s.u(0.8, 1.4); s.hit({ t, a: 0.0004, d: s.u(0.004, 0.012), f: 1900 * k, q: 0.7, g: s.u(0.6, 1.5) }); s.modes({ t, g: 0.4, m: [[290 * k, 0.03, 1], [610 * k, 0.02, 0.8], [1130 * k, 0.012, 0.5]] }); }
    s.grains({ t: 1.15, span: 0.45, n: 60, f: [700, 5000], q: 1.6, d: [0.001, 0.007], g: 0.9 });
    s.sweep({ t: 1.2, dur: 1.35, g: 1.1, env: (u) => u ** 2.4 * (1 - sm(0.93, 1, u)), f: (u) => mix(900, 3000, u), q: 0.5, grit: 0.55, gritHz: 70 });   // dalların havayı yarışı
    const T = FALL_HIT; s.thump({ t: T, f0: 92, f1: 41, d: 0.16, g: 2.6 }); s.hit({ t: T, a: 0.006, d: 0.09, f: 500, f1: 150, type: 'lp', g: 2.4 }); s.thump({ t: T + 0.21, f0: 75, f1: 45, d: 0.08, g: 1.1 });
    s.grains({ t: T, span: 0.55, n: 70, f: [600, 5500], q: 1.3, d: [0.001, 0.009], g: 1, pow: 1.8 }); s.sweep({ t: T, dur: 1.7, g: 1.1, env: (u) => sm(0, 0.02, u) * (1 - u) ** 3, f: (u) => mix(2400, 4200, u), q: 0.5, grit: 0.85, gritHz: 110 }); dirtFall(s, T + 0.15, 30, 0.35, 1);
  } },
  // Su
  pour: { n: 2, dur: 1.7, lv: 0.15, f(s) {
    const e = (u) => sm(0, 0.12, u) * (1 - sm(0.72, 1, u)); s.sweep({ dur: 1.68, g: 0.5, env: e, f: (u) => 3600 + 500 * sin(u * 17), q: 0.5, grit: 0.55, gritHz: 420 });
    s.sweep({ dur: 1.68, g: 0.35, env: e, f: 700, q: 0.7, grit: 0.7, gritHz: 90 }); s.bubbles({ t: 0.05, span: 1.45, n: 150, f: [420, 3600], g: 0.3, xi: 0.14, shape: e }); s.grains({ t: 0.05, span: 1.5, n: 170, f: [2500, 9000], q: 1.6, d: [0.0006, 0.002], g: 0.35, shape: e });
  } },
  splash: { n: 3, dur: 1.25, lv: 0.22, f(s) {
    const c = s.j(1, 0.12); s.hit({ a: 0.002, d: 0.03, f: 1700 * c, f1: 700, q: 0.5, type: 'lp', g: 1.5 }); s.bubble({ t: 0.035, f: 175 * c, g: 1.1, xi: 0.2, k: 0.6 }); s.bubble({ t: 0.09, f: 285 * c, g: 0.7, xi: 0.16, k: 0.8 });
    s.sweep({ t: 0.03, dur: 1, g: 0.75, env: (u) => sm(0, 0.07, u) * (1 - u) ** 2.6, f: (u) => mix(1500, 3400, u), q: 0.45, grit: 0.7, gritHz: 200 });
    s.bubbles({ t: 0.05, span: 0.85, n: 70, f: [330, 3000], g: 0.42, pow: 1.7, xi: 0.08 }); s.grains({ t: 0.18, span: 0.9, n: 70, f: [2200, 8500], d: [0.0008, 0.003], g: 0.32, pow: 1.3 });
  } },
  well: { n: 2, dur: 3.3, lv: 0.2, f(s) {
    const c = s.j(1, 0.08); s.voice({ dur: 1.5, g: 0.16, src: 'click', f0: (u) => 26 + 10 * sin(u * 19), amp: lump(0.1, 0.85), fm: () => [[260 * c, 5, 1], [540 * c, 6, 0.7], [1120 * c, 6, 0.4]], breath: 0.15, jit: 0.4 });   // ip ve makara
    for (let i = 0; i < 4; i++) { const t = 0.08 + i * 0.36 + s.u(0, 0.05); s.voice({ t, dur: 0.17, g: 0.17, src: 'glot', f0: (u) => mix(410, 520, sin(PI * u)) * c * [1, 1.07, 0.95, 1.04][i], amp: lump(0.3, 0.55), fm: () => [[1240 * c, 8, 1], [2050 * c, 9, 0.8], [3300 * c, 7, 0.5]], breath: 0.7, jit: 0.08, rough: 0.35 }); s.modes({ t: t + 0.2, g: 0.22, m: [[330 * c, 0.02, 1], [870 * c, 0.012, 0.5]] }); }
    const T = 1.62; s.hit({ t: T, a: 0.003, d: 0.05, f: 900, f1: 350, type: 'lp', g: 1.5 }); s.bubble({ t: T + 0.03, f: 128, g: 1.1, xi: 0.18, k: 0.6 }); s.bubble({ t: T + 0.12, f: 200, g: 0.8, xi: 0.16, k: 0.8 });
    s.sweep({ t: T, dur: 0.8, g: 0.45, env: (u) => (1 - u) ** 3, f: 900, q: 0.6, grit: 0.7, gritHz: 140 }); s.bubbles({ t: T + 0.05, span: 1.1, n: 46, f: [220, 1300], g: 0.55, pow: 1.4, xi: 0.09 });
    const o = s.o, D = floor(0.021 * s.sr), D2 = floor(0.0337 * s.sr), i0 = floor(T * s.sr); let l = 0; for (let i = i0 + D2; i < o.length; i++) { l += (o[i - D] * 0.42 + o[i - D2] * 0.34 - l) * 0.22; o[i] += l; }   // kuyu taşında yankı
    s.bubbles({ t: 2.55, span: 0.55, n: 16, f: [700, 2600], g: 0.22 });
  } },
  drink: { n: 2, dur: 1.55, lv: 0.14, f(s) {
    for (let i = 0; i < 3; i++) { const t = 0.05 + i * s.u(0.34, 0.39), c = s.j(1, 0.08); s.hit({ t, a: 0.001, d: 0.005, f: 1300, q: 1.2, g: 0.35 });   // yutkunma: alçalan-yükselen boşluk
      s.voice({ t: t + 0.012, dur: 0.11, g: 0.85, f0: (u) => mix(150, 98, u) * c, amp: (u) => sm(0, 0.15, u) * (1 - u), fm: (u) => [[pl(u, [[0, 640], [0.5, 330], [1, 520]]) * c, 5, 1], [1300 * c, 4, 0.18]], breath: 1.6, src: 'glot' }); s.bubble({ t: t + 0.1, f: s.j(470, 0.15), g: 0.32, xi: 0.12, k: 0.8 }); }
    s.sweep({ t: 1.2, dur: 0.33, g: 0.16, env: (u) => sm(0, 0.15, u) * (1 - u) ** 1.3, f: (u) => mix(1700, 1100, u), q: 1.1 });   // nefes
  } },
  milk: { n: 2, dur: 1.9, lv: 0.15, f(s) {
    for (let i = 0; i < 4; i++) { const t = 0.02 + i * 0.44 + s.u(0, 0.03), c = s.j(i & 1 ? 1.1 : 1, 0.05); s.sweep({ t, dur: 0.34, g: 0.95, env: (u) => sm(0, 0.09, u) * (1 - u) ** 0.9, f: (u) => pl(u, [[0, 2900], [0.25, 4700], [1, 3500]]) * c, q: 1.3, grit: 0.35, gritHz: 600 });
      s.sweep({ t, dur: 0.33, g: 0.55, env: (u) => sm(0, 0.12, u) * (1 - u), f: 1150 * c, q: 5, grit: 0.3, gritHz: 200 }); s.modes({ t: t + 0.006, g: 0.09, m: [[840 * c, 0.05, 1], [1710 * c, 0.04, 0.7], [2930 * c, 0.02, 0.4]] }); s.bubbles({ t: t + 0.03, span: 0.3, n: 10, f: [900, 3600], g: 0.16, xi: 0.04 }); }
  } },
  // Balık
  cast: { n: 2, dur: 1.5, lv: 0.16, f(s) {
    const c = s.j(1, 0.1); s.sweep({ dur: 0.34, g: 1, env: (u) => sin(PI * u ** 0.8) ** 3, f: (u) => pl(u, [[0, 380], [0.5, 1500], [1, 700]]) * c, q: 2.2 });
    for (let t = 0.26, dt = 0.011; t < 1.32; t += dt) { dt = mix(0.0105, 0.045, ((t - 0.26) / 1.06) ** 2) * s.u(0.85, 1.15); s.hit({ t, a: 0.0003, d: 0.0016, f: s.j(3300 * c, 0.1), q: 2, g: 0.36 * (1 - (t - 0.26) / 1.2) }); }
    s.sweep({ t: 0.24, dur: 1, g: 0.12, env: (u) => sm(0, 0.1, u) * (1 - u) ** 1.5, f: 5200, q: 1 });
  } },
  reel: { n: 3, dur: 0.95, lv: 0.12, f(s) {
    const c = s.j(1, 0.06), r = s.u(17, 23); for (let t = 0.01, i = 0; t < 0.88; i++) { const k = s.j(1, 0.05); s.hit({ t, a: 0.0002, d: 0.0014, f: 3900 * c * k, q: 1, g: 0.8 }); s.modes({ t, g: 0.2, c: 0.0002, m: [[1180 * c * k, 0.006, 1], [2760 * c * k, 0.005, 0.9], [4630 * c * k, 0.003, 0.6]] }); s.hit({ t: t + 0.012, a: 0.0004, d: 0.002, f: 1700 * c, q: 1.5, g: 0.25 }); t += (1 / r) * (1 + 0.25 * sin(t * 13)) * s.u(0.93, 1.07); }
    s.sweep({ dur: 0.93, g: 0.1, env: lump(0.08, 0.9), f: 850 * c, q: 1.2, grit: 0.6, gritHz: 40 });
  } },
  bite: { n: 3, dur: 0.5, lv: 0.15, f(s) {
    const c = s.j(1, 0.15); s.bubble({ t: 0.004, f: 520 * c, g: 1.1, xi: 0.2, k: 0.9 }); s.hit({ a: 0.001, d: 0.007, f: 1700, q: 0.7, g: 0.5 }); s.bubble({ t: 0.1, f: 800 * c, g: 0.55, xi: 0.16, k: 0.9 });
    s.bubbles({ t: 0.05, span: 0.35, n: 9, f: [900, 3000], g: 0.22 }); s.sweep({ t: 0.01, dur: 0.3, g: 0.2, env: (u) => (1 - u) ** 2.5, f: 2400, q: 0.6, grit: 0.8, gritHz: 200 });
  } },
  fishflop: { n: 2, dur: 1.1, lv: 0.2, f(s) {
    for (let i = 0, t = 0.005; i < 5 && t < 0.95; i++, t += s.u(0.12, 0.27)) { const g = s.u(0.5, 1), c = s.j(1, 0.2); s.hit({ t, a: 0.0008, d: 0.013, f: 1500 * c, f1: 600, type: 'lp', q: 0.8, g: 1.5 * g }); s.thump({ t, f0: 210 * c, f1: 120, d: 0.018, g: 0.5 * g }); s.modes({ t, g: 0.25 * g, c: 0.001, m: [[185 * c, 0.035, 1], [330 * c, 0.022, 0.6]] }); s.sweep({ t: t + 0.006, dur: 0.09, g: 0.35 * g, env: (u) => (1 - u) ** 1.7, f: 3200, q: 0.6, grit: 0.7, gritHz: 300 }); }
  } },
  // Ev, alet
  eat: { n: 2, dur: 1.35, lv: 0.15, f(s) {
    s.hit({ a: 0.0008, d: 0.006, f: 1900, q: 0.7, g: 1.2 }); s.grains({ span: 0.11, n: 30, f: [700, 5200], q: 1.6, d: [0.001, 0.005], g: 0.9, pow: 1.3 });
    for (let i = 0; i < 4; i++) { const t = 0.36 + i * s.u(0.22, 0.25), g = 0.75 - i * 0.12; s.grains({ t, span: 0.1, n: 16, f: [450, 2700], q: 1.8, d: [0.002, 0.007], g: 0.7 * g }); s.sweep({ t, dur: 0.12, g: 0.55 * g, env: lump(0.3, 0.4), f: 620, q: 1.2, grit: 0.7, gritHz: 130 }); s.bubble({ t: t + 0.09, f: s.j(620, 0.3), g: 0.09, xi: 0.05, k: 0.7 }); }
  } },
  sizzle: { n: 2, dur: 2.4, lv: 0.12, f(s) {
    const e = (u) => sm(0, 0.03, u) * mix(1, 0.45, sm(0.05, 0.5, u)) * (1 - sm(0.75, 1, u)); s.sweep({ dur: 2.38, g: 0.6, env: e, f: (u) => mix(6200, 4600, u), q: 0.45, grit: 0.6, gritHz: 500 });
    s.grains({ span: 2.2, n: 190, f: [1800, 9000], q: 1.6, d: [0.0006, 0.003], g: 0.75, shape: e }); s.grains({ span: 2.2, n: 18, f: [600, 1600], q: 2, d: [0.003, 0.008], g: 0.5, shape: e });
  } },
  fire: { n: 2, dur: 2.3, lv: 0.15, f(s) {
    s.sweep({ dur: 0.9, g: 0.9, env: (u) => sm(0, 0.25, u) * (1 - u) ** 1.4, f: (u) => mix(260, 620, sin(PI * u)), q: 0.7, grit: 0.5, gritHz: 14 }); s.sweep({ t: 0.3, dur: 1.95, g: 0.3, env: lump(0.2, 0.6), f: 230, q: 0.7, grit: 0.6, gritHz: 11 });
    s.grains({ t: 0.12, span: 2, n: 60, f: [900, 6500], q: 1.1, d: [0.0006, 0.004], g: 0.8 }); for (let i = 0; i < 4; i++) { const t = s.u(0.3, 2); s.hit({ t, a: 0.0003, d: s.u(0.003, 0.008), f: s.u(900, 2200), q: 0.6, g: s.u(0.7, 1.3) }); s.grains({ t: t + 0.004, span: 0.05, n: 6, f: [1500, 6000], d: [0.0008, 0.002], g: 0.6 }); }
  } },
  sharpen: { n: 2, dur: 1.45, lv: 0.14, f(s) {
    for (const t of [0.02, 0.72]) { const c = s.j(1, 0.05); s.sweep({ t, dur: 0.48, g: 0.85, env: (u) => sm(0, 0.1, u) * (1 - sm(0.7, 1, u)) * (0.7 + 0.3 * u), f: (u) => mix(3300, 6100, u) * c, q: 1.1, grit: 0.55, gritHz: 1100 });
      for (const [f, g] of [[2870, 0.45], [4710, 0.35], [7050, 0.22]]) s.sweep({ t, dur: 0.6, g, env: (u) => sm(0, 0.12, u) * (1 - sm(0.55, 1, u)), f: (u) => f * c * (1 + 0.04 * u), q: 24, grit: 0.5, gritHz: 300 });   // çeliğin tınlaması gürültüyle sürülür
      s.sweep({ t, dur: 0.45, g: 0.3, env: lump(0.1, 0.7), f: 900, q: 0.8, grit: 0.8, gritHz: 260 }); }
  } },
  door: { n: 2, dur: 1.6, lv: 0.19, f(s) {
    const c = s.j(1, 0.08); s.hit({ a: 0.0004, d: 0.004, f: 2300 * c, q: 0.8, g: 0.9 }); s.modes({ g: 0.35, m: [[980 * c, 0.02, 1], [1930 * c, 0.015, 0.7], [3450 * c, 0.01, 0.4], [240 * c, 0.03, 0.8]] });
    s.voice({ t: 0.16, dur: 0.82, g: 0.8, src: 'click', f0: (u) => pl(u, [[0, 38], [0.35, 92], [0.7, 70], [1, 120]]) * c, amp: (u) => sm(0, 0.15, u) * (1 - sm(0.8, 1, u)), fm: (u) => [[mix(390, 470, u) * c, 8, 1], [mix(820, 960, u) * c, 9, 0.9], [1540 * c, 9, 0.6], [2650 * c, 6, 0.3]], breath: 0.05, rough: 0.4, jit: 0.16 });
    const T = 1.13; s.thump({ t: T, f0: 135, f1: 80, d: 0.045, g: 0.6 }); s.modes({ t: T, g: 0.6, c: 0.001, m: [[132 * c, 0.06, 1], [241 * c, 0.045, 0.8], [415 * c, 0.03, 0.5], [690 * c, 0.018, 0.3]] }); s.hit({ t: T, a: 0.001, d: 0.014, f: 1500, type: 'lp', g: 1.3 }); s.modes({ t: T + 0.035, g: 0.16, m: [[1150 * c, 0.02, 1], [2210 * c, 0.014, 0.7]] });
  } },
  sweep: { n: 3, dur: 1.15, lv: 0.14, f(s) {
    for (const [t, d] of [[0, 1], [0.58, -1]]) { const c = s.j(1, 0.1); s.sweep({ t, dur: 0.46, g: 0.75, env: (u) => sm(0, 0.18, u) * (1 - u) ** 0.8, f: (u) => mix(d > 0 ? 1900 : 2700, d > 0 ? 3100 : 1900, u) * c, q: 0.55, grit: 0.7, gritHz: 420 }); s.grains({ t: t + 0.03, span: 0.4, n: 40, f: [1700, 7000], q: 1.6, d: [0.0008, 0.003], g: 0.3 }); }
  } },
  // Hayvanlar
  bleat: { n: 5, dur: 1.3, lv: 0.2, f(s) { goat(s, { f: s.u(205, 262), k: s.u(0.95, 1.06), dur: s.u(0.8, 1.2) }); } },
  bleat_kid: { n: 4, dur: 0.8, lv: 0.17, f(s) { goat(s, { f: s.u(430, 540), k: s.u(1.28, 1.42), dur: s.u(0.42, 0.7), kid: true }); } },
  cluck: { n: 5, dur: 1.35, lv: 0.15, f(s) {
    const n = 3 + floor(s.r() * 3), c = s.u(0.93, 1.1); let t = 0.02;
    for (let i = 0; i < n && t < 1.15; i++) { hen(s, t, s.u(0.05, 0.1), s.u(0.45, 1) * (i === 0 ? 0.7 : 1), [s.j(330 * c), s.j(410 * c), s.j(255 * c)]); t += s.u(0.13, 0.36); }
  } },
  cluck_egg: { n: 3, dur: 2.4, lv: 0.2, f(s) {   // gıt gıt gıt gıdaak
    const c = s.u(0.94, 1.08); let t = 0.02; const n = 3 + floor(s.r() * 3);
    for (let i = 0; i < n; i++) { hen(s, t, s.u(0.06, 0.09), 0.55 + 0.07 * i, [s.j(390 * c, 0.05), s.j(500 * c, 0.05), 330 * c]); t += s.u(0.17, 0.23); }
    hen(s, t, 0.1, 0.8, [430 * c, 560 * c, 520 * c]); t += 0.115; hen(s, t, s.u(0.42, 0.55), 1.15, [560 * c, 880 * c, 800 * c, 560 * c], 1);
    t += 0.68; if (t < 2.2) hen(s, t, 0.08, 0.5, [390 * c, 460 * c, 300 * c]);
  } },
  rooster: { n: 2, dur: 2.7, lv: 0.24, f(s) {
    const c = s.u(0.92, 1.07), wob = s.u(0, 6), F = (k) => (u) => [[pl(u, k) * 1, 3.2, 1], [1750 * c, 4, 0.95], [2950 * c, 5, 0.75], [4300 * c, 4, 0.35], [650 * c, 2, 0.5]];
    const syl = (t, dur, p, a, fm, extra = {}) => s.voice({ t, dur, g: 1, f0: (u) => pl(u, p) * c * (1 + 0.008 * sin(u * 31 + wob)), amp: (u) => pl(u, a), fm: F(fm), breath: 0.22, jit: 0.012, rough: 0.12, open: 0.5, ...extra });
    syl(0.02, 0.19, [[0, 420], [0.5, 610], [1, 560]], [[0, 0], [0.15, 0.7], [0.75, 0.6], [1, 0]], [[0, 700], [1, 950]]);                              // ü
    syl(0.27, 0.17, [[0, 640], [0.4, 800], [1, 730]], [[0, 0], [0.12, 0.9], [0.8, 0.7], [1, 0]], [[0, 850], [1, 1150]]);                             // ü
    syl(0.47, 0.3, [[0, 720], [0.35, 905], [0.8, 880], [1, 760]], [[0, 0], [0.1, 1], [0.85, 0.95], [1, 0.05]], [[0, 950], [0.5, 1300], [1, 1000]]);  // rüü
    syl(0.8, 1.55, [[0, 760], [0.09, 965], [0.45, 930], [0.72, 800], [0.9, 600], [1, 440]], [[0, 0], [0.05, 1], [0.5, 1], [0.75, 0.75], [0.92, 0.35], [1, 0]], [[0, 1000], [0.12, 1350], [0.6, 1200], [1, 700]], { rough: 0.16, trem: { hz: 7, a: 0.12, f: 0.008, on: [0.4, 0.8] } }); // üüüüü
  } },
  chick: { n: 4, dur: 1.2, lv: 0.17, f(s) { let t = 0.01; const n = 3 + floor(s.r() * 4), c = s.u(0.92, 1.08); for (let i = 0; i < n && t < 1.05; i++) { peep(s, t, s.u(0.06, 0.11), [s.j(3300 * c, 0.04), s.j(4350 * c, 0.05), s.j(2900 * c, 0.05)], s.u(0.6, 1)); t += s.u(0.13, 0.28); } } },
  gull: { n: 3, dur: 2.6, lv: 0.18, f(s) {
    const c = s.u(0.9, 1.1), n = 2 + floor(s.r() * 5); let t = 0.02;
    for (let i = 0; i < n; i++) { const d = i === 0 && s.r() < 0.6 ? s.u(0.5, 0.75) : s.u(0.2, 0.32), p = c * mix(1, 0.86, i / n); if (t + d > 2.55) break;
      s.voice({ t, dur: d, g: s.u(0.75, 1), f0: (u) => pl(u, [[0, 720], [0.22, 1180], [0.55, 1090], [1, 760]]) * p, amp: (u) => sm(0, 0.12, u) * (1 - sm(0.55, 1, u)), fm: (u) => [[pl(u, [[0, 1150], [0.3, 1700], [1, 1250]]), 3, 1], [2700 * c, 4, 0.9], [4100 * c, 4, 0.5], [5900, 4, 0.2]], breath: 0.25, rough: 0.28, jit: 0.02, open: 0.5 }); t += d + s.u(0.05, 0.13); }
  } },
  // İç kullanım: ortamın kendi canlıları ve ayrıntıları
  _frog: { n: 3, dur: 2.6, lv: 0.16, f(s) {   // ağaç kurbağası: krek krek krek
    const n = 6 + floor(s.r() * 8), c = s.u(0.9, 1.12), p = s.u(0.165, 0.2); for (let i = 0; i < n && 0.02 + i * p < 2.45; i++) s.voice({ t: 0.02 + i * p + s.u(0, 0.008), dur: 0.092, g: mix(0.45, 1, sm(0, 3, i)), src: 'click', f0: (u) => mix(125, 158, u) * c, amp: (u) => sm(0, 0.25, u) * (1 - sm(0.7, 1, u)), fm: () => [[960 * c, 7, 0.8], [2250 * c, 9, 1], [2900 * c, 7, 0.35]], breath: 0.08, jit: 0.05 });
  } },
  _croak: { n: 3, dur: 1.5, lv: 0.16, f(s) {   // ova kurbağası: brekeke vraak
    const c = s.u(0.9, 1.1), n = 4 + floor(s.r() * 4); let t = 0.02; for (let i = 0; i < n; i++) { s.voice({ t, dur: 0.05, g: 0.75, src: 'click', f0: () => 170 * c, amp: lump(0.2, 0.5), fm: () => [[720 * c, 5, 1], [1650 * c, 6, 0.8], [2600 * c, 5, 0.3]], breath: 0.1, jit: 0.08 }); t += s.u(0.075, 0.09); }
    s.voice({ t: t + 0.08, dur: 0.42, g: 1, src: 'click', f0: (u) => mix(78, 58, u) * c, amp: (u) => sm(0, 0.15, u) * (1 - sm(0.6, 1, u)), fm: (u) => [[mix(520, 640, u) * c, 5, 1], [1380 * c, 6, 0.7], [2300 * c, 5, 0.3]], breath: 0.08, jit: 0.06, rough: 0.3 });
  } },
  _lap: { n: 4, dur: 1.1, lv: 0.12, f(s) {   // kıyıda/iskelede küçük şıpırtı
    s.sweep({ dur: 0.8, g: 0.4, env: (u) => sin(PI * u) ** 2, f: (u) => mix(500, 1300, u), q: 0.7, grit: 0.75, gritHz: 60 }); s.bubbles({ t: 0.1, span: 0.8, n: 22, f: [260, 1900], g: 0.5, xi: 0.1 });
  } },
  _pop: { n: 5, dur: 0.22, lv: 0.16, f(s) { s.hit({ t: 0.002, a: 0.0003, d: s.u(0.002, 0.008), f: s.u(900, 2600), q: 0.6, g: 1.4 }); s.grains({ t: 0.004, span: 0.14, n: 7, f: [1400, 6500], q: 1.2, d: [0.0006, 0.002], g: 0.5, pow: 1.6 }); } },
};

/** Keçi: burun "m" -> açık "e"; ~8-12 Hz gırtlak titremesi; formantlar 700/1200/2600 civarı. */
function goat(s, { f, k, dur, kid = false }) {
  const hz = kid ? s.u(10, 12.5) : s.u(8.2, 10.6), on = kid ? 0.16 : 0.12, sh = s.u(0.95, 1.08), a = s.u(0.8, 1);
  s.voice({
    t: 0.015, dur, g: 1, breath: 0.34, rough: kid ? 0.16 : 0.3, jit: 0.022, open: 0.46, body: 0.12,
    f0: (u) => f * pl(u, [[0, 0.8], [0.1, 1.02], [0.3, 1.12 * sh], [0.65, 1.02], [1, 0.82]]),
    amp: (u) => a * pl(u, [[0, 0], [0.04, 0.35], [on, 0.45], [on + 0.08, 1], [0.6, 0.85], [0.86, 0.42], [1, 0]]),
    fm: (u) => { const m = sm(on - 0.03, on + 0.09, u), e = 1 - 0.12 * sm(0.75, 1, u); return [[mix(280, 720, m) * k * e, 5, 1], [mix(950, 1290, m) * k * e, 7, mix(0.12, 0.82, m)], [mix(2150, 2620, m) * k, 9, mix(0.06, 1.75, m)], [3650 * k, 8, mix(0.02, 1.1, m)], [5000 * k, 5, mix(0.01, 0.5, m)]]; },
    trem: { hz, a: kid ? 0.62 : 0.78, f: 0.035, on: [on, on + 0.16] },
  });
}
/** Tavuk hecesi; p: perde noktaları (Hz) */
function hen(s, t, d, g, p, long = 0) {
  const n = p.length - 1, pts = p.map((v, i) => [i / n, v]), k = s.j(1, 0.06);
  s.voice({ t, dur: d, g, f0: (u) => pl(u, pts), amp: long ? (u) => sm(0, 0.08, u) * (1 - sm(0.6, 1, u)) : (u) => sm(0, 0.14, u) * (1 - u) ** 0.7, fm: (u) => [[pl(u, [[0, 720], [0.35, long ? 1250 : 1050], [1, long ? 1000 : 700]]) * k, 3.5, 1], [1850 * k, 5, long ? 1.1 : 0.85], [2950 * k, 5, long ? 0.9 : 0.6], [4200 * k, 4, long ? 0.45 : 0.25]], breath: 0.45, rough: 0.35, jit: 0.035, open: 0.45, body: long ? 0 : 0.18 });
  if (!long) s.hit({ t, a: 0.001, d: 0.006, f: 1300 * k, q: 1.2, g: 0.22 * g });
}
/** Civciv: kayan sinüs */
function peep(s, t, d, [a, b, c], g) {
  const { o, sr } = s, n0 = floor(t * sr), n = floor(d * sr); let ph = 0;
  for (let i = 0; i < n && n0 + i < o.length; i++) { const u = i / n; ph += TAU * pl(u, [[0, a], [0.3, b], [1, c]]) / sr; o[n0 + i] += g * (sin(ph) + 0.16 * sin(2 * ph)) * sm(0, 0.15, u) * (1 - sm(0.55, 1, u)); }
}

// ---- Döngülü dokular (mono, dikişsiz). Üreteçler: iş kareler arasına bölünebilsin diye ara ara yield eder ------
const norm = (o, rms = 0.2, pk = 0.97) => { let a = 0, m = 0, d = 0; const N = o.length; for (let i = 0; i < N; i++) d += o[i]; d /= N; for (let i = 0; i < N; i++) { o[i] -= d; a += o[i] * o[i]; m = max(m, abs(o[i])); } const s = min(rms / sqrt(a / N + 1e-12), pk / (m + 1e-9) * 3), th = 0.75, rg = pk - th; for (let i = 0; i < N; i++) { const x = o[i] * s, q = abs(x); o[i] = q > th ? (x > 0 ? 1 : -1) * (th + rg * tanh((q - th) / rg)) : x; } };
/** son bölümü başa çapraz geçirerek dikişsiz döngü yapar */
const seam = (o, n) => { const N = o.length, L = N - n, r = new Float32Array(L); r.set(o.subarray(0, L)); for (let i = 0; i < n; i++) { const w = i / n; r[i] = r[i] * sin(w * PI / 2) + o[L + i] * cos(w * PI / 2); } return r; };
const CH = 8000;

export const TEXTURES = {
  white: { dur: 3, *f(s) { const o = s.o; for (let i = 0; i < o.length; i++) o[i] = s.r() * 2 - 1; yield; norm(o, 0.33); return o; } },
  pink: { dur: 6.3, *f(s) {
    const o = s.o; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0;
    for (let i = 0; i < o.length; i++) { const w = s.r() * 2 - 1; a = 0.99886 * a + w * 0.0555179; b = 0.99332 * b + w * 0.0750759; c = 0.969 * c + w * 0.153852; d = 0.8665 * d + w * 0.3104856; e = 0.55 * e + w * 0.5329522; f = -0.7616 * f - w * 0.016898; o[i] = a + b + c + d + e + f + g + w * 0.5362; g = w * 0.115926; if (i % CH === 0) yield; }
    const r = seam(o, floor(0.3 * s.sr)); yield; norm(r); return r;
  } },
  brown: { dur: 7.5, *f(s) {
    const o = s.o, k = 1 - 60 / s.sr; let y = 0; for (let i = 0; i < o.length; i++) { y = y * k + (s.r() * 2 - 1) * 0.05; o[i] = y; if (i % CH === 0) yield; }
    const r = seam(o, floor(0.5 * s.sr)); yield; norm(r); return r;
  } },
  /** çekilen köpükte çakıl hışırtısı */
  gravel: { dur: 5, wrap: true, *f(s) {
    for (let i = 0; i < 2600; i++) { const f = s.r() < 0.7 ? s.u(2200, 7200) : s.u(800, 2300), d = s.u(0.0006, 0.0028), g = 0.06 + s.r() ** 4; s.modes({ t: s.r() * s.dur, g, c: 0.0001, m: [[f, d, 1], [f * s.u(1.4, 2.2), d * 0.7, 0.6]] }); if (i % 80 === 0) yield; }
    const o = s.o; for (let i = 0; i < o.length; i++) o[i] += (s.r() * 2 - 1) * 0.075; norm(o, 0.16); return o;
  } },
  /** yaprak: sürekli hışırtı üstünde yavaş kabarmalar ve seyrek kıpırtılar (ani kesilme yok) */
  leaf: { dur: 6, wrap: true, *f(s) {
    const o = s.o, H = 64, M = ceil(o.length / H), E = new Float32Array(M).fill(0.5), puff = (n, a, b, g) => { for (let i = 0; i < n * s.dur; i++) { const w = floor(s.u(a, b) * s.sr / H) + 2, p = floor(s.r() * M), q = g * (0.3 + 0.7 * s.r() ** 2); for (let j = 0; j < w; j++) E[(p + j) % M] += q * sin(PI * j / w) ** 2; } }; puff(5, 0.35, 1.1, 0.32); puff(16, 0.05, 0.16, 0.3);
    yield; let l = 0, h = 0, x1 = 0; for (let i = 0; i < o.length; i++) { const k = i / H | 0, u = i / H - k, e = E[k] * (1 - u) + E[(k + 1) % M] * u, x = (s.r() * 2 - 1); h = 0.8 * (h + x - x1); x1 = x; l += (h - l) * 0.62; o[i] = l * e; if (i % CH === 0) yield; }
    norm(o); return o;
  } },
  /** yağmur yatağı: ince sürekli hışırtı + binlerce küçük damla */
  rain: { dur: 6, wrap: true, *f(s) {
    const o = s.o; let l = 0, h = 0, x1 = 0, p = 0; for (let i = 0; i < o.length; i++) { const x = s.r() * 2 - 1; h = 0.93 * (h + x - x1); x1 = x; l += (h - l) * 0.5; p += (x - p) * 0.05; o[i] = l * 0.3 + p * 0.35; if (i % CH === 0) yield; }
    for (let i = 0; i < 4200; i++) { s.modes({ t: s.r() * s.dur, g: 0.1 + 0.9 * s.r() ** 4, c: 0.0001, m: [[s.u(1700, 9000), s.u(0.0004, 0.0016), 1]] }); if (i % 200 === 0) yield; }
    norm(o); return o;
  } },
  /** yakındaki tek tek damlalar: toprak, yaprak, su birikintisi */
  drops: { dur: 7, wrap: true, *f(s) {
    for (let i = 0; i < 190; i++) { const t = s.r() * s.dur, g = 0.08 + s.r() ** 3, k = s.r(); if (k < 0.45) s.hit({ t, a: 0.0004, d: s.u(0.002, 0.006), f: s.u(500, 1600), q: 0.8, type: 'lp', g: g * 1.4 }); else if (k < 0.8) { s.hit({ t, a: 0.0003, d: s.u(0.001, 0.004), f: s.u(1800, 5200), q: 0.9, g: g * 1.5 }); } else { s.bubble({ t: t + 0.004, f: s.u(900, 3400), g: g * 0.6, xi: 0.2 }); s.hit({ t, a: 0.0003, d: 0.001, f: 4000, g: g * 0.5 }); } if (i % 20 === 0) yield; }
    norm(s.o, 0.06); return s.o;
  } },
  /** kiremit çatıda tok tıkırtı (içeriden) */
  roof: { dur: 6, wrap: true, *f(s) {
    for (let i = 0; i < 560; i++) { const t = s.r() * s.dur, g = 0.07 + s.r() ** 3, f = s.u(280, 900); s.modes({ t, g, c: 0.0005, m: [[f, s.u(0.004, 0.012), 1], [f * 1.63, 0.005, 0.5], [f * 2.71, 0.003, 0.25]] }); s.hit({ t, a: 0.0005, d: 0.003, f: 1400, type: 'lp', q: 0.7, g: g * 0.5 }); if (i % 30 === 0) yield; }
    const o = s.o; let p = 0, q = 0; for (let i = 0; i < o.length; i++) { p += ((s.r() * 2 - 1) - p) * 0.06; q += (p - q) * 0.06; o[i] += q * 0.55; } norm(o, 0.12); return o;
  } },
  /** ağustos böcekleri: 6 birey, saniyede 4-5,5 "cır" */
  cicada: { dur: 7, wrap: true, *f(s) {
    const o = s.o, sr = s.sr, N = o.length;
    for (let b = 0; b < 6; b++) {
      const n = Math.round(s.u(4, 5.6) * s.dur), per = N / n, g = [1, 0.7, 0.5, 0.4, 0.3, 0.3][b], fc = s.u(4300, 5300), off = s.r() * N | 0, rate = s.u(165, 215), duty = s.u(0.5, 0.66);
      const mk = (f, q) => { const G = Math.tan(PI * f / sr), k = 1 / q, a1 = 1 / (1 + G * (G + k)); return { k, a1, a2: G * a1, a3: G * G * a1, s1: 0, s2: 0 }; }, F1 = mk(fc, 5), F2 = mk(fc * 1.62, 5); let ph = 0;
      for (let i = 0; i < N; i++) {
        const c = (i / per) % 1, slow = 0.72 + 0.28 * sin(TAU * i / N * (b % 3 + 1) + b), e0 = c < duty ? min(1, c * 11) * min(1, (duty - c) * 9) : 0, e = 0.2 + 0.8 * e0; ph += rate * (1 + 0.05 * sin(i / 900 + b)) / sr; let x = (s.r() * 2 - 1) * 0.5; if (ph >= 1) { ph -= 1; x += 7; }
        let y = 0; for (const F of [F1, F2]) { const v3 = x - F.s2, v1 = F.a1 * F.s1 + F.a2 * v3, v2 = F.s2 + F.a2 * F.s1 + F.a3 * v3; F.s1 = 2 * v1 - F.s1; F.s2 = 2 * v2 - F.s2; y += F.k * v1 * (F === F1 ? 1 : 0.45); }
        let p = off + i; if (p >= N) p -= N; o[p] += y * e * g * slow; if (i % CH === 0) yield;
      }
    }
    norm(o); return o;
  } },
  /** uzaktaki cırcır korosu */
  crickets: { dur: 7, wrap: true, *f(s) {
    const o = s.o, sr = s.sr, N = o.length;
    for (let b = 0; b < 11; b++) {
      const n = Math.round(s.u(1.9, 3.1) * s.dur), g = s.u(0.25, 1), f = s.u(3900, 5000), np = 3 + floor(s.r() * 2), pr = s.u(26, 33), jt = s.r();
      for (let i = 0; i < n; i++) { const t0 = (i + jt + s.u(-0.05, 0.05) + 1) / n * s.dur, gg = g * s.u(0.6, 1); for (let k = 0; k < np; k++) { const a = floor((t0 + k / pr) * sr), L = floor(0.018 * sr); let ph = s.r() * 6; for (let j = 0; j < L; j++) { const u = j / L; ph += TAU * f * (1.012 - 0.03 * u) / sr; o[(a + j) % N] += gg * sin(ph) * sin(PI * u) ** 1.3; } } }
      yield;
    }
    norm(o, 0.12); return o;
  } },
  /** soba: seyrek çatırtı + boğuk uğultu */
  embers: { dur: 7, wrap: true, *f(s) {
    for (let i = 0; i < 70; i++) { const t = s.r() * s.dur, g = 0.08 + s.r() ** 4 * 1.2; s.hit({ t, a: 0.0003, d: s.u(0.0008, 0.005), f: s.u(900, 5000), q: 0.7, g }); if (s.r() < 0.35) s.grains({ t: t + 0.003, span: s.u(0.03, 0.2), n: 5, f: [1500, 6500], d: [0.0006, 0.002], g: g * 0.8 }); if (i % 10 === 0) yield; }
    const o = s.o, N = o.length; let p = 0, q = 0; for (let i = 0; i < N; i++) { p += ((s.r() * 2 - 1) - p) * 0.03; q += (p - q) * 0.03; o[i] += q * 0.8 * (0.7 + 0.2 * sin(TAU * i / N * 9) + 0.15 * sin(TAU * i / N * 23 + 1)); } norm(o, 0.05); return o;
  } },
};
/** Eşzamanlı üretim (test ve zorunlu durumlar için) */
export function renderShot(name, sr, rnd) { const d = SHOTS[name], s = new S(sr, d.dur, rnd); d.f(s); return s.finish({ level: d.lv }); }
export function renderTexture(name, sr, rnd) { const d = TEXTURES[name], g = d.f(new S(sr, d.dur, rnd, !!d.wrap)); let r; do r = g.next(); while (!r.done); return r.value; }

// ------------------------------------------------------------------ 2) Ötüşler
// nota: { t, d, f:[Hz …eşit aralıklı], a:0..1, at: yükseliş oranı, rl: iniş oranı, fm:[Hz, sapma Hz], n: hışırtı }
const N = (t, d, f, a = 1, x = {}) => ({ t, d, f, a, at: 0.2, rl: 0.45, ...x });
export const SONGS = {
  sparrow(r) {
    const out = [], n = 3 + floor(r() * 7), c = 0.92 + r() * 0.16; let t = 0;
    for (let i = 0; i < n; i++) { const d = 0.07 + r() * 0.06, k = r(), a = 0.55 + r() * 0.45; out.push(k < 0.6 ? N(t, d, [3000 * c, 4900 * c * (0.94 + r() * 0.12), 3900 * c, 3300 * c], a) : k < 0.85 ? N(t, d * 0.8, [5200 * c, 3400 * c, 4100 * c], a) : N(t, d * 1.7, [3600 * c, 4300 * c, 3500 * c], a * 0.9, { fm: [95, 420] })); t += d + 0.1 + r() ** 1.5 * 0.42; }
    return { notes: out, h: [1, 0.22, 0.07], gain: 0.5 };
  },
  nightingale(r) {
    const out = []; let t = 0; const motif = (k) => {
      if (k === 0) { const n = 4 + floor(r() * 4), f = 2100 + r() * 900; for (let i = 0; i < n; i++) { out.push(N(t, 0.21 + r() * 0.05, [f * 1.05, f * 1.12, f, f * 0.97], 0.2 + 0.7 * i / n, { at: 0.35, rl: 0.35 })); t += 0.3 + r() * 0.03; } }
      else if (k === 1) { const n = 7 + floor(r() * 8), f = 1700 + r() * 700, p = 0.085 + r() * 0.03; for (let i = 0; i < n; i++) { out.push(N(t, p * 0.7, [f * 2.1, f * 1.2, f], 0.8 + r() * 0.2, { at: 0.12 })); t += p; } }
      else if (k === 2) { const n = 12 + floor(r() * 14), f = 3300 + r() * 1200, p = 0.044 + r() * 0.012; for (let i = 0; i < n; i++) { out.push(N(t, p * 0.65, [f * 1.4, f * 0.95], 0.55 + 0.3 * r())); t += p; } }
      else { const n = 3 + floor(r() * 4); for (let i = 0; i < n; i++) { const f = 1900 + r() * 3200, d = 0.05 + r() * 0.12; out.push(N(t, d, [f, f * (0.75 + r() * 0.7), f * (0.8 + r() * 0.4)], 0.5 + r() * 0.5, r() < 0.2 ? { fm: [120, 500] } : {})); t += d + 0.02 + r() * 0.07; } }
      t += 0.04 + r() * 0.12;
    };
    motif(r() < 0.45 ? 0 : 3); motif(1 + floor(r() * 2)); if (r() < 0.6) motif(3);
    return { notes: out, h: [1, 0.08, 0.02], gain: 0.42 };
  },
  dove(r) {
    const out = [], n = 3 + floor(r() * 3), c = 0.94 + r() * 0.12, x = { at: 0.28, rl: 0.4, n: 0.12 }; let t = 0;
    for (let i = 0; i < n; i++) { out.push(N(t, 0.19, [500 * c, 535 * c, 520 * c], 0.6, x), N(t + 0.27, 0.46, [545 * c, 612 * c, 600 * c, 560 * c], 1, x), N(t + 0.82, 0.24, [515 * c, 500 * c, 470 * c], 0.55, x)); t += 1.38 + r() * 0.14; }
    return { notes: out, h: [1, 0.16, 0.07, 0.03], gain: 0.17 };
  },
  hoopoe(r) {
    const out = [], c = 0.94 + r() * 0.12, reps = 2 + floor(r() * 3), k = r() < 0.75 ? 3 : 2, p = 0.235 + r() * 0.04; let t = 0;
    for (let j = 0; j < reps; j++) { for (let i = 0; i < k; i++) out.push(N(t + i * p, 0.125, [520 * c, 590 * c, 560 * c], i ? 1 : 0.85, { at: 0.18, rl: 0.5, n: 0.14 })); t += k * p + 1.2 + r() * 1.8; }
    return { notes: out, h: [1, 0.22, 0.08, 0.03], gain: 0.17 };
  },
  swallow(r) {
    const out = [], n = 14 + floor(r() * 14); let t = 0;
    for (let i = 0; i < n; i++) { const f = 2700 + r() * 3300, d = 0.028 + r() * 0.055, up = r() < 0.5; out.push(N(t, d, up ? [f, f * 1.4, f * 1.15] : [f * 1.35, f * 0.95, f * 1.1], 0.4 + r() * 0.6)); t += d + 0.015 + r() * 0.055; }
    if (r() < 0.7) { out.push(N(t, 0.32, [3700, 3200, 2700], 0.7, { fm: [68, 900], at: 0.1, rl: 0.25 })); t += 0.36; out.push(N(t, 0.1, [5600, 6500, 6200], 0.45)); }
    return { notes: out, h: [1, 0.14, 0.05], gain: 0.42 };
  },
  finch(r) {   // ispinoz: hızlanarak alçalan dizi + son kıvrım
    const out = [], c = 0.94 + r() * 0.12; let t = 0;
    for (const [n, f, p] of [[3 + floor(r() * 2), 5200, 0.165], [4 + floor(r() * 2), 4300, 0.125], [4 + floor(r() * 3), 3400, 0.1]]) for (let i = 0; i < n; i++) { out.push(N(t, p * 0.62, [f * 1.12 * c, f * 0.78 * c, f * 0.7 * c], 0.45 + 0.4 * r())); t += p * (0.95 + r() * 0.1); }
    out.push(N(t, 0.07, [2500 * c, 4600 * c], 0.8), N(t + 0.09, 0.08, [5000 * c, 2600 * c], 0.9), N(t + 0.19, 0.2, [2700 * c, 4100 * c, 2900 * c, 2400 * c], 1));
    return { notes: out, h: [1, 0.1, 0.03], gain: 0.5 };
  },
  eagleOwl(r) {   // puhu: BUU-hu
    const c = 0.92 + r() * 0.16, x = { at: 0.18, rl: 0.45, n: 0.1 };
    return { notes: [N(0, 0.42, [300 * c, 352 * c, 340 * c, 300 * c], 1, x), N(0.5, 0.26, [285 * c, 272 * c, 250 * c], 0.45, x)], h: [1, 0.34, 0.14, 0.05], gain: 0.2 };
  },
  tawnyOwl(r) {   // alaca baykuş: huuu … hu, huhuhuuu
    const c = 0.92 + r() * 0.14, x = { at: 0.2, rl: 0.4, n: 0.1 }, g = 1.1 + r() * 0.8, o = [N(0, 0.75, [690 * c, 800 * c, 780 * c, 700 * c], 1, x), N(0.75 + g, 0.1, [720 * c, 760 * c], 0.45, x)]; let t = 0.75 + g + 0.32;
    for (let i = 0; i < 7; i++) { o.push(N(t, 0.085, [740 * c, 800 * c, 760 * c], 0.35 + i * 0.09, { ...x, at: 0.35 })); t += 0.098; } o.push(N(t, 0.8, [820 * c, 830 * c, 780 * c, 690 * c], 1, { ...x, at: 0.08, fm: [9, 9] }));
    return { notes: o, h: [1, 0.16, 0.08], gain: 0.16 };
  },
  /** cırcır: hız sıcaklıkla artar (Dolbear yasası, tarla cırcırına uyarlanmış) */
  cricket(r, temp = 22) {
    const cps = clamp(((temp * 1.8 + 32) * 4 - 160) / 60, 0.6, 3.7), out = [], f = (4250 + r() * 750) * (1 + (temp - 22) * 0.006), np = 3 + floor(r() * 2), pr = clamp(18 + temp * 0.55, 18, 38), n = max(2, floor(cps * (3 + r() * 4))); let t = 0;
    for (let i = 0; i < n; i++) { const a = 0.7 + r() * 0.3; for (let k = 0; k < np; k++) out.push(N(t + k / pr, 0.56 / pr, [f * 1.008, f, f * 0.985], a * (k ? 1 : 0.6), { at: 0.35, rl: 0.45 })); t += (1 / cps) * (0.94 + r() * 0.12); }
    return { notes: out, h: [1, 0.07, 0.03], gain: 0.22, dur: t };
  },
};
export const songDur = (s) => s.dur || s.notes.reduce((m, n) => max(m, n.t + n.d), 0);

/** Nota listesini tek osilatör (+ gerekirse FM ve nefes) ile çalar; bitiş zamanını döner. */
export function sing(kit, out, t0, song) {
  const { ctx } = kit, o = ctx.createOscillator(), g = ctx.createGain(), end = t0 + songDur(song) + 0.05, f = o.frequency, a = g.gain;
  o.setPeriodicWave(kit.wave(song.h)); a.setValueAtTime(0, t0); let mod = null, mg = null, nz = null;
  if (song.notes.some((n) => n.fm)) { mod = ctx.createOscillator(); mg = ctx.createGain(); mg.gain.setValueAtTime(0, t0); mod.connect(mg).connect(f); mod.start(t0); mod.stop(end); }
  if (song.notes[0].n) { const bp = ctx.createBiquadFilter(); nz = kit.noise('pink', t0, end); if (nz) { bp.type = 'bandpass'; bp.frequency.value = song.notes[0].f[0] * 1.6; bp.Q.value = 1; const ng = ctx.createGain(); ng.gain.value = song.notes[0].n * 5; nz.connect(bp).connect(ng).connect(g); } }
  for (const n of song.notes) {
    const t = t0 + n.t, k = n.f.length - 1; f.setValueAtTime(n.f[0], t); for (let i = 1; i <= k; i++) f.linearRampToValueAtTime(n.f[i], t + n.d * i / k);
    const A = n.a * song.gain; a.setValueAtTime(0, t); a.linearRampToValueAtTime(A, t + n.d * n.at); a.setValueAtTime(A, t + n.d * (1 - n.rl)); a.linearRampToValueAtTime(0, t + n.d);
    if (mg) { mod.frequency.setValueAtTime(n.fm ? n.fm[0] : 10, t); mg.gain.setValueAtTime(n.fm ? n.fm[1] : 0, t); }
  }
  o.connect(g).connect(out); o.start(t0); o.stop(end); return { end, last: o };
}

// ------------------------------------------------------------------ 3) Takım
export function createKit({ rnd = Math.random, sr = 32000 } = {}) {   // 32 kHz: 16 kHz'e kadar ses, bellek ve üretim süresi 2/3
  // Üretim ses bağlamına bağlı değil: yükleme ve menüde yapılır, ilk dokunuşta tamponlar hazırdır. attach() bağlamı verir ya da değiştirir.
  const raw = {}, tex = {}, shots = {}, waves = new Map(), jobs = [], turn = {}, wideB = {}; let ctx = null, urgent = 0;
  const toBuf = (d) => { const b = ctx.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; };
  const keepTex = (n, d) => { if (ctx) tex[n] = toBuf(d); else raw[n] = d; };
  function* texJob(name) { const d = TEXTURES[name], s = new S(sr, d.dur, rnd, !!d.wrap), r = yield* d.f(s); yield; keepTex(name, r); }
  const addShot = (name) => { const d = renderShot(name, sr, rnd), b = ctx ? toBuf(d) : d; (shots[name] ||= []).push(b); return b; };
  function* shotJob(name, i) { if ((shots[name]?.length || 0) <= i) addShot(name); yield; }
  const first = ['white', 'pink', 'brown', 'leaf', 'gravel'];
  for (const n of first) jobs.push(texJob(n));
  for (let i = 0; i < 5; i++) {   // önce her sesten bir çeşit, sonra diğerleri; aralara dokular
    for (const n of Object.keys(SHOTS)) if (i < SHOTS[n].n) jobs.push(shotJob(n, i));
    if (i === 0) for (const n of Object.keys(TEXTURES)) if (!first.includes(n)) jobs.push(texJob(n));
  }
  const total = jobs.length, now = () => (globalThis.performance ? performance.now() : Date.now());
  const kit = {
    rnd, sr, tex, get ctx() { return ctx; },
    attach(c) { ctx = c; waves.clear(); for (const n in raw) { tex[n] = toBuf(raw[n]); delete raw[n]; } for (const l of Object.values(shots)) for (let i = 0; i < l.length; i++) if (l[i] instanceof Float32Array) l[i] = toBuf(l[i]); },
    get ready() { return jobs.length === 0; }, get done() { return 1 - jobs.length / total; }, get urgent() { return urgent; },
    /** Bekleyen üretimi en çok ms kadar yürüt (kare başına küçük bütçe). */
    warm(ms = 3) { const t = now(); while (jobs.length && now() - t < ms) { if (jobs[0].next().done) jobs.shift(); } return jobs.length === 0; },
    /** Paylaşılan gürültüden rastgele yerden başlayan döngülü kaynak */
    noise(name, t0, t1) { const b = tex[name]; if (!b) return null; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(t0, rnd() * b.duration); if (t1) s.stop(t1); return s; },
    /** Durağan gürültü için tek kaynaklı geniş stereo: iki kulağa aynı dokunun uzak iki yeri; açıklık 0..1 */
    wide(name, spread, t0) {
      const k = name + spread, m = tex[name]; if (!m) return null; let b = wideB[k];
      if (!b) { const d = m.getChannelData(0), n = d.length, o = floor(n * 0.47), a = sqrt(0.5 + spread / 2), c = sqrt(0.5 - spread / 2); b = wideB[k] = ctx.createBuffer(2, n, sr); const L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < n; i++) { const x = d[i], y = d[(i + o) % n]; L[i] = a * x + c * y; R[i] = c * x + a * y; } }
      const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(t0, rnd() * b.duration); return s;
    },
    wave(h) { const k = h.join(); if (!waves.has(k)) { const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((v, i) => { im[i + 1] = v; }); waves.set(k, ctx.createPeriodicWave(re, im, { disableNormalization: true })); } return waves.get(k); },
    /** Sıradaki çeşit tamponu; hiç üretilmemişse o anda üretir. */
    shot(name) { const l = shots[name]; if (!l) { urgent++; return addShot(name); } if (l.length === 1) return l[0]; let i = floor(rnd() * l.length); if (i === turn[name]) i = (i + 1) % l.length; turn[name] = i; return l[i]; },
  };
  return kit;
}

const krate = (p) => { try { p.automationRate = 'k-rate'; } catch { /* eski tarayıcı */ } return p; };
const biq = (ctx, type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; krate(b.frequency).value = f; b.Q.value = q; return b; };

/** Tek bir dalga: kabarma, kırılma, köpüğün yayılışı, çakıllı çekilme. size 0..2, near 0..1 (tiz ayrıntı), rough 0..1. */
export function wave(kit, out, t, { size = 1, near = 1, rough = 0, pan = 0 }) {
  const { ctx, rnd } = kit, k = 0.85 + rnd() * 0.35, tb = t + (1.9 + rnd() * 0.9) * k, run = (1.5 + rnd() * 0.8) * k, bk = tb + run * 0.75, drag = (2.1 + rnd() * 1.1) * k, end = bk + drag + 0.6;
  const P = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (P.pan) { P.pan.setValueAtTime(clamp(pan - 0.18, -1, 1), t); P.pan.linearRampToValueAtTime(clamp(pan + (rnd() - 0.3) * 0.5, -1, 1), end); }
  const part = (src, type, f, q, env, fenv) => { const s = kit.noise(src, t, end); if (!s) return null; const b = biq(ctx, type, f, q), g = ctx.createGain(); g.gain.setValueAtTime(0, t); for (const [tt, v] of env) g.gain.linearRampToValueAtTime(v, tt); if (fenv) { b.frequency.setValueAtTime(f, t); for (const [tt, v] of fenv) b.frequency.exponentialRampToValueAtTime(v, tt); } s.connect(b).connect(g).connect(P); return s; };
  const A = size * (0.8 + rnd() * 0.4), br = 0.22 + 0.26 * rnd() - 0.12 * rough;
  // kabarma: alçak gürleme büyür; kırılışta gövde
  const last = part('brown', 'lowpass', 170, 0.6, [[t + 0.4, 0.05 * A], [tb, 0.5 * A], [tb + br, (0.95 + 0.7 * rough) * A], [tb + 0.7, 0.38 * A], [bk, 0.07 * A], [end - 0.3, 0]], [[tb, 260], [tb + br, 520], [bk, 200]]);
  // kırılma + yayılan köpük
  part('pink', 'lowpass', 380, 0.4, [[tb - 0.7, 0.03 * A], [tb - 0.05, 0.2 * A], [tb + br, 1.05 * A], [tb + br + 0.35, 0.66 * A], [bk, 0.26 * A], [bk + drag * 0.5, 0.06 * A], [end - 0.2, 0]], [[tb - 0.05, 900], [tb + br, 5200 + 2500 * rough], [bk, 2600], [end, 1500]]);
  if (near > 0.35) {   // uzaktan duyulmaz: iki kaynak eksik çalışır
    part('white', 'highpass', 2600, 0.5, [[tb, 0.008 * A], [tb + br * 1.6, 0.13 * A * near], [bk - 0.1, 0.075 * A * near], [bk + drag * 0.45, 0.045 * A * near], [end - 0.2, 0]], [[tb + br, 2300], [bk, 3300], [end, 5200]]);   // köpük fışırtısı
    part('gravel', 'highpass', 900, 0.5, [[bk - run * 0.3, 0], [bk + drag * 0.25, 0.3 * A * near], [bk + drag * 0.6, 0.17 * A * near], [end - 0.15, 0]], null);                                           // çakıl çekilmesi
  }
  P.connect(out); if (last) last.onended = () => P.disconnect(); return { end, breakAt: tb };
}

/** Gök gürültüsü; d metre. out: çıkış düğümü. */
export function thunderAt(kit, out, t, d) {
  const { ctx, rnd } = kit, near = clamp(1 - d / 1800, 0, 1), G = 1.7 / (1 + d / 2400), end = t + 6 + min(6, d / 700), bus = ctx.createGain(), lp = biq(ctx, 'lowpass', 320 + 2500 * exp(-d / 1000), 0.5); bus.gain.value = G; const hp = biq(ctx, 'highpass', 48, 0.5); lp.connect(hp).connect(bus).connect(out);   // duyulmayan sub-bas sınırlayıcıyı bastırmasın
  const roll = (src, tt, a, dec, g, f, type = 'lowpass', q = 0.5, to = lp) => { const s = kit.noise(src, tt, tt + a + dec * 5); if (!s) return; const b = biq(ctx, type, f, q), e = ctx.createGain(); e.gain.setValueAtTime(0, tt); e.gain.linearRampToValueAtTime(g, tt + a); e.gain.setTargetAtTime(0, tt + a, dec); s.connect(b).connect(e).connect(to); };
  if (near > 0) {   // çatırtı: yırtılır gibi sık patlamalar, sonra ana patlama
    let tt = t; for (let i = 0; i < 9; i++) { roll('white', tt, 0.001, 0.008 + rnd() * 0.03, near * near * (0.25 + rnd() * 0.6), 900 + rnd() * 2600, 'bandpass', 0.4, bus); tt += 0.012 + rnd() * 0.055; }
    roll('white', tt, 0.002, 0.09, near * 0.9, 1500, 'lowpass', 0.4, bus); roll('pink', tt, 0.004, 0.3, near * 1.5, 700, 'lowpass', 0.5, bus); t = tt;
  }
  const n = 9 + floor(rnd() * 5), span = end - t - 2.6; roll('brown', t, 0.05 + 0.5 * (1 - near), 1.5, 0.7, 190);
  for (let i = 0; i < n; i++) { const u = ((i + rnd()) / n) ** 1.25; roll(i % 2 ? 'brown' : 'pink', t + u * span, 0.04 + rnd() * 0.25, 0.22 + rnd() * 0.55, (0.35 + rnd() * 0.9) * (1 - u * 0.7), 180 + rnd() * (380 + 700 * near) * (1 - u * 0.6)); }
  return { end: end + 1.5, bus };
}

export const CREDITS = [
  { name: 'Physically-based models for liquid sounds', author: 'Kees van den Doel', license: 'teknik / technique', url: 'https://repository.gatech.edu/entities/publication/dcc121b6-5fdb-42db-b758-971522f01c70', use: { tr: 'Su kabarcığı seslerinin formülü (kod kopyası yok)', en: 'Water bubble sound formula (no code copied)' } },
  { name: 'Pink noise filter coefficients', author: 'Paul Kellet', license: 'teknik / technique', url: 'https://www.firstpr.com.au/dsp/pink-noise/', use: { tr: 'Dalga ve rüzgâr için pembe gürültü', en: 'Pink noise for waves and wind' } },
];
