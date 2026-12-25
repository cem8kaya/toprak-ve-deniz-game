// Kayıt ve ayarlar: localStorage (yoksa bellek). Üç kayıt yeri; dosyaya ya da metne yedekleme. Hiçbir zaman hata fırlatmaz.
import { DEFAULT_SETTINGS } from '../shared/data.js';
const SAVE = 'toprak-ve-deniz.kayit.v1', SET = 'toprak-ve-deniz.ayar.v1', APP = 'toprak-ve-deniz', mem = {};
export const SLOTS = 3;
const key = (slot) => (slot > 1 ? `${SAVE}.${slot}` : SAVE);   // 1. yer eski sürümlerin tek kaydıyla aynı anahtar
const read = (k) => { try { return localStorage.getItem(k) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } };
const write = (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); return true; } catch { return false; } };
export function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(read(SET) || '{}') }; } catch { return { ...DEFAULT_SETTINGS }; }
}
export const saveSettings = (s) => write(SET, JSON.stringify(s));
export function saveGame(sim, extra, slot = 1) { return write(key(slot), JSON.stringify({ when: Date.now(), extra, sim: sim.serialize() })); }
export function readGame(slot = 1) { try { const o = JSON.parse(read(key(slot))); return o && o.sim ? o : null; } catch { return null; } }
export function clearGame(slot = 1) { delete mem[key(slot)]; try { localStorage.removeItem(key(slot)); } catch { /* yok */ } }
/** Bir kaydın özeti (liste ve menü için); okunamıyorsa null */
export function saveInfo(slot) {
  if (slot === undefined) { slot = lastSlot(); if (!slot) return null; }
  const o = readGame(slot); if (!o) return null;
  try { const s = JSON.parse(o.sim), st = s.state || s; return { slot, farmName: st.options.farmName, day: st.time.day, season: st.time.season, dayOfSeason: st.time.dayOfSeason, year: st.time.year, money: st.player.money, when: o.when }; } catch { return null; }
}
export const saveList = () => Array.from({ length: SLOTS }, (_, i) => saveInfo(i + 1));
/** En son oynanan dolu yer; hiç yoksa 0 */
export function lastSlot() { let b = 0, w = -1; for (let i = 1; i <= SLOTS; i++) { const g = readGame(i); if (g && (g.when || 0) > w) { w = g.when || 0; b = i; } } return b; }
/** İlk boş yer; hepsi doluysa 0 */
export function freeSlot() { for (let i = 1; i <= SLOTS; i++) if (!readGame(i)) return i; return 0; }

// ---- yedek: dosya düz JSON, metin ise aynı JSON'un sıkıştırılmış hâli (mesajla ya da notla taşınabilsin)
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const pipe = async (u, stream) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(stream)).arrayBuffer());
export function exportJSON(slot) { const g = readGame(slot); return g ? JSON.stringify({ app: APP, v: 1, when: g.when, extra: g.extra, sim: g.sim }) : null; }
export function exportName(slot) {
  const i = saveInfo(slot), tr = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }, n = String(i?.farmName || 'ciftlik').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => tr[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  return `toprak-ve-deniz-${n || 'ciftlik'}-gun${i?.day ?? 1}.json`;
}
export async function exportText(slot) {
  const j = exportJSON(slot); if (!j) return null; const u = new TextEncoder().encode(j);
  if (typeof CompressionStream === 'function') { try { return 'TVD1.' + b64(await pipe(u, new CompressionStream('gzip'))); } catch { /* düz yaz */ } }
  return 'TVD0.' + b64(u);
}
/** Dosya içeriği ya da yapıştırılan metin -> { when, extra, sim } | null. Oyun kuralı denetimi çağıranda (loadSim). */
export async function parseBackup(text) {
  try {
    let s = String(text || '').replace(/^\uFEFF/, '').trim(); const m = /^TVD([01])\.([\s\S]+)$/.exec(s);
    if (m) { let u = un64(m[2].replace(/\s+/g, '')); if (m[1] === '1') u = await pipe(u, new DecompressionStream('gzip')); s = new TextDecoder().decode(u); }
    const o = JSON.parse(s); if (!o || o.app !== APP || typeof o.sim !== 'string') return null;
    const e = o.extra && typeof o.extra === 'object' ? o.extra : null, extra = e && {}; if (e) for (const k of ['x', 'z', 'yaw', 'camYaw']) if (Number.isFinite(e[k])) extra[k] = e[k]; if (e) for (const k of ['tool', 'seed']) if (typeof e[k] === 'string' && /^\w{1,24}$/.test(e[k])) extra[k] = e[k];
    return { when: Number.isFinite(o.when) ? o.when : Date.now(), extra, sim: o.sim };
  } catch { return null; }
}
/** Yedeği ilk boş yere yazar; döner: yer numarası; hepsi doluysa 0, tarayıcı yazmaya izin vermiyorsa -1 */
export function putBackup(g, slot = freeSlot()) { if (!slot) return 0; return write(key(slot), JSON.stringify({ when: Date.now(), extra: g.extra, sim: g.sim })) ? slot : -1; }
