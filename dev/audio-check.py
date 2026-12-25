# Ses dalgasında kopma, çıt ve pompalanma arar: python3 dev/audio-check.py dev/out/audio/_oyun_basi.wav ...
import sys, wave, numpy as np
def load(f):
    w = wave.open(f); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels()).astype(float) / 32768; return a, w.getframerate()
def bands(x, sr, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / sr); X[(f < lo) | (f > hi)] = 0; return np.fft.irfft(X, len(x))
def env(x, sr, ms=8):
    n = int(sr * ms / 1000); m = len(x) // n; return np.sqrt((x[:m * n].reshape(m, n) ** 2).mean(1)) + 1e-7, 1000 / ms
for f in sys.argv[1:]:
    a, sr = load(f); x = a.mean(1); name = f.split('/')[-1]
    # çıt: ikinci türevin yerel düzeyine göre sivri uçları
    d = np.abs(np.diff(x, 2)); k = int(sr * .004); m = len(d) // k; D = d[:m * k].reshape(m, k); loc = np.median(D, 1) + 2e-5; clicks = int(((D.max(1) / loc > 45) & (D.max(1) > .02)).sum())
    out = [f'{name:28s} çıt {clicks:3d}']
    for lab, lo, hi in (('alçak', 80, 600), ('orta', 600, 3000), ('tiz', 3000, 12000)):
        e, r = env(bands(x, sr, lo, hi), sr); L = 20 * np.log10(e); W = int(r * .25); med = np.array([np.median(L[max(0, i - W):i + W]) for i in range(len(L))]); dip = (L < med - 9)
        # 16-160 ms süren çukurlar = duyulur kesiklik
        runs = []; c = 0
        for v in dip: 
            if v: c += 1
            else:
                if 2 <= c <= 20: runs.append(c)
                c = 0
        E = e / (np.convolve(e, np.ones(W) / W, 'same') + 1e-9); S = np.abs(np.fft.rfft(E - E.mean())) ** 2; F = np.fft.rfftfreq(len(E), 1 / r); mod = np.sqrt(S[(F > 3) & (F < 25)].sum() * 2) / len(E)
        out.append(f'{lab}: çukur/sn {len(runs) / (len(x) / sr):4.1f}, titreme {mod:.2f}')
    print(' | '.join(out))
