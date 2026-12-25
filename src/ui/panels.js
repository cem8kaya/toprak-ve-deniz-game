// Panel içerikleri. Her panel { title, size, nav?, build(state, arg) → düğüm[] } döndürür; her işlemden sonra baştan çizilir.
import {
  ITEMS, CROPS, CROP_IDS, FRUIT_TREES, FISH, FISH_IDS, TOOLS, TOOL_IDS, RECIPES, ANIMALS, HARDSHIPS, DIFFICULTIES, SEASONS, WEATHER, DEFAULT_OPTIONS, DEFAULT_SETTINGS,
} from '../shared/data.js';
import { t, nm, lower, num, itemName, qtyText, clock, duration, seasonList, getLang } from './strings.js';
import { icon } from './icons.js';

// ---- DOM yardımcıları -------------------------------------------------------------
/** h('div.a.b', { k: v, onclick, k2 }, ...çocuk). Metinler her zaman textContent olarak eklenir. */
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div'); if (cls.length) el.className = cls.join(' ');
  if (name === 'button') el.type = 'button';
  for (const k in props) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'k') el.dataset.k = v; else if (k === 'cls') { if (v) el.className += ' ' + v; } else if (k === 'style') el.style.cssText = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c);
  return el;
}
/** Simge düğümü (yalnız icons.js içeriği; kullanıcı metni girmez). */
export function ic(id, size, cls) { const s = document.createElement('span'); s.innerHTML = icon(id, size, cls); return s.firstChild; }
const pct = (v) => Math.max(0, Math.min(100, Math.round(v)));
const lvl = (v) => (v < 25 ? 'low' : v < 50 ? 'mid' : '');
const r2 = (v) => Math.round(v * 100) / 100;
const CATS = ['crop', 'fruit', 'fish', 'animal', 'food', 'seed', 'sapling', 'feed', 'supply'];
const NEED_ICON = { food: 'need:food', water: 'need:water', stamina: 'need:stamina', health: 'need:health', warmth: 'need:warmth' };
export const TASKS = [
  ['till', (s) => (s.stats.tilled == null ? s.time.day > 1 : s.stats.tilled > 0)], ['plant', (s) => s.stats.harvested > 0 || s.tiles.some((q) => q.crop)], ['water', (s) => s.stats.harvested > 0 || s.tiles.some((q) => q.crop && q.m > 0.5)],
  ['feed', (s) => s.stats.fed > 0], ['eat', (s) => s.stats.meals > 0], ['eggs', (s) => s.stats.eggs + s.stats.milk > 0], ['wood', (s) => s.stats.wood > 0],
  ['fish', (s) => s.stats.fish > 0], ['sell', (s) => s.stats.earned > 0], ['sleep', (s) => s.time.day > 1],
];
const MARKET_HOURS = [420, 1080];                       // sim/market.js ile aynı; api.marketHours varsa o geçerli
const NAV = [['inventory', 'ui:bag'], ['animals', 'ui:barn'], ['almanac', 'ui:calendar'], ['journal', 'ui:book']];

/** Zorluk seviyesi resmi: rüzgâr sertleştikçe dikilen flama. */
function pennant(n) {
  const flag = ['M14 8c6 1 9.500 6 9 13-.300 5-1.500 8-3.500 11-.700-4-1.500-5.500-2.500-6.500-.300 3-1.300 5-3 7z', 'M14 9c8 1 14 6 17 13-3 .500-6-.500-7 1-4-3-7-4-10-4z', 'M14 8c9-3 17 3 27 1-2 3-1 5-2 8-9 3-17-1-25 3z', 'M14 7c9-4 15 1 22-2l8-1-3 5 3 3-5 2 3 5C32 21 24 16 14 20z'][n], col = ['#8cc6dc', '#1f6491', '#b4472b', '#33424b'][n];
  const gust = ['', 'M30 33h9', 'M26 30h14M31 36h10', 'M22 27h20M27 33h18M22 39h12'][n];
  const s = document.createElement('span');
  s.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="#14303f" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 45V5" stroke-width="5"/><path d="M12 45V5" stroke="#a3734a" stroke-width="2"/><path d="${flag}" fill="${col}"/><path d="${gust}" stroke="#6fa9c2" stroke-width="2.500"/><path d="M5 45.500h16"/></svg>`;
  return s.firstChild;
}

export function createPanels(api, ui) {
  const st = ui.st;                                       // sekme/seçim belleği: yeniden çizimde korunur
  const redraw = () => ui.redraw();
  const btn = (label, onclick, o = {}) => h('button.btn', { cls: o.cls, k: o.k, 'aria-disabled': o.off ? 'true' : null, title: o.title, onclick: (e) => { if (o.off) { if (typeof o.off === 'string') ui.toast(o.off, 'bad'); return; } onclick(e); } }, o.ic && ic(o.ic, 24), label);
  const seg = (name, value, opts, onpick, o = {}) => h('div.seg', { role: o.tabs ? 'tablist' : 'radiogroup', 'aria-label': o.label },
    opts.map(([v, label, icn]) => h('button', { role: o.tabs ? 'tab' : 'radio', k: name + v, [o.tabs ? 'aria-selected' : 'aria-checked']: String(v === value), onclick: () => onpick(v) }, icn && ic(icn, 24), label)));
  const slider = (label, k, value, min, max, step, show, oninput, o = {}) => {
    const out = h('output', null, show(value)), inp = h('input', { type: 'range', min, max, step, k, 'aria-label': label, 'aria-valuetext': show(value) }); inp.value = value;
    const paint = () => inp.style.setProperty('--p', ((inp.value - min) / (max - min)) * 100 + '%'); paint();
    inp.addEventListener('input', () => { const v = +inp.value; out.textContent = show(v); inp.setAttribute('aria-valuetext', show(v)); paint(); oninput(v); });
    if (o.onchange) inp.addEventListener('change', () => o.onchange(+inp.value));
    return h('div.slide', null, h('span', null, o.ic && ic(o.ic, 26), label), inp, out);
  };
  const toggle = (label, k, value, onchange, note) => h('div.row', null, h('span.grow', null, h('b', null, label), note && h('small', null, note)), h('button.switch', { role: 'switch', k, 'aria-checked': String(!!value), 'aria-label': label, onclick: (e) => { const v = e.currentTarget.getAttribute('aria-checked') !== 'true'; e.currentTarget.setAttribute('aria-checked', String(v)); onchange(v); } }));
  const bar = (v) => h('div.mini', { cls: lvl(v) }, h('i', { style: `width:${pct(v)}%` }));
  const pips = (n, max = 3) => h('span.pips', { 'aria-hidden': 'true' }, Array.from({ length: max }, (_, i) => h('i', { cls: i < n ? 'on' : '' })));
  const reason = (r) => (r.item ? t('hs.missing', { list: lower(r.item === 'fish' ? t('hs.anyFish') : itemName(r.item)) }) : t('r.' + (r.reason || 'invalid')));
  const act = (type, payload) => { const r = api.act(type, payload) || { ok: false }; if (!r.ok) ui.toast(reason(r), 'bad'); redraw(); return r; };
  const can = (type, payload) => { try { return api.can(type, payload) || { ok: true }; } catch { return { ok: false, reason: 'invalid' }; } };
  /** Yemek oyun dünyasında yenir: panel kapanır, çiftçi yer. */
  const eat = (id) => { if (!api.onEat) return act('eat', { item: id }); const r = api.onEat(id); if (r && r.ok === false) { ui.toast(reason(r), 'bad'); redraw(); } return r; };
  const COOK_MS = 2600;
  function startCook(id) {
    const c = st.cook = { id, t: performance.now(), done: false }; api.sound?.('sizzle'); redraw();
    setTimeout(() => { if (st.cook !== c) return; const r = api.act('cook', { recipe: id }) || { ok: false }; if (!r.ok || r.collapsed || r.died) { st.cook = null; if (!r.ok) ui.toast(reason(r), 'bad'); } else { c.done = true; c.qty = r.qty; } redraw(); }, COOK_MS);
  }
  const effects = (e) => e && h('div.fx', null, Object.entries(e).filter(([k]) => NEED_ICON[k]).map(([k, v]) => h('span', null, ic(NEED_ICON[k], 20), '+' + v)));
  const tile = (id, o) => h('button.tilebtn', { k: 'i' + id, 'aria-pressed': String(!!o.on), cls: o.dim ? 'dim' : '', onclick: o.pick }, ic(o.icon || 'item:' + id, 40), o.q && h('span.q', null, o.q), h('span', null, o.name || itemName(id)), o.price != null && h('span.p', null, o.trend && ic('ui:' + o.trend, 13, o.trend), num(o.price)));
  const money = (n) => `${num(n)} ${t('g.akce')}`;

  // ---- Çanta ----
  const useText = (id, it) => (it.cat === 'seed' ? t('use.seed', { seasons: seasonList(CROPS[it.crop].seasons) }) : it.cat === 'sapling' ? t('use.sapling', { seasons: seasonList(FRUIT_TREES[it.tree].fruitSeasons) }) : it.cat === 'fish' ? t('use.fish') : ['egg', 'hay', 'grain', 'manure', 'compost', 'wood', 'cover', 'medicine', 'soap', 'bait'].includes(id) ? t('use.' + id) : '');
  const inventory = { title: () => t('inv.title'), nav: true, w: 820, build(s) {
    const own = Object.keys(s.inv).filter((id) => s.inv[id] > 0 && ITEMS[id]);
    if (st.item && !own.includes(st.item)) st.item = null;
    const main = h('div.scroll', { 'data-scroll': 'inv' });
    for (const c of CATS) { const list = own.filter((id) => ITEMS[id].cat === c); if (list.length) main.append(h('h3', null, t('cat.' + c)), h('div.grid', null, list.map((id) => tile(id, { q: qtyText(id, s.inv[id]), on: st.item === id, pick: () => { st.item = id; redraw(); } })))); }
    if (!own.length) main.append(h('p.note', null, t('inv.empty')));
    main.append(h('h3', null, t('inv.tools')), h('ul.rows', null, TOOL_IDS.filter((id) => id !== 'hand').map((id) => {
      const tl = s.tools[id] || {}, w = tl.wear || 0;
      return h('li', null, ic('tool:' + id, 34), h('span.grow', null, h('b', null, nm(TOOLS[id])), id === 'can' ? h('small', null, t('inv.waterLeft', { n: num(tl.water || 0, 1), max: TOOLS.can.capacity })) : h('small', null, t(w < 0.35 ? 'inv.sharp' : w < 0.75 ? 'inv.worn' : 'inv.blunt'))), h('span', { style: 'width:90px' }, bar(id === 'can' ? (tl.water || 0) * 10 : (1 - w) * 100)));
    })));
    const foot = h('div.foot'), id = st.item, it = id && ITEMS[id];
    if (it) {
      const plantable = ['seed', 'sapling'].includes(it.cat) || id === 'cover' || id === 'soap';
      const sell = it.sell ? api.price(id, 1, 'sell') : null;
      foot.append(h('div.detail', null, ic('item:' + id, 52), h('div.tx', null, h('b', null, itemName(id)), useText(id, it) && h('p', null, useText(id, it)), effects(it.eat), sell != null && h('p', null, t('inv.sellAt', { n: num(sell) })))));
      const b = [];
      if (it.eat) { const chk = can('eat', { item: id }); b.push(btn(t(id === 'milk' ? 'inv.drink' : 'inv.eat'), () => eat(id), { k: 'eat', cls: 'olive', off: !chk.ok && reason(chk) })); if (!chk.ok) foot.append(h('p.warnline', null, reason(chk))); }
      if (plantable && api.setSeed) b.push(btn(t(id === 'cover' || id === 'soap' ? 'inv.use' : 'inv.plant'), () => { api.setSeed(id); api.onTool?.('hand'); ui.close(); }, { k: 'seed' }));
      if (b.length) foot.append(h('div.buyrow', null, b));
    } else foot.append(h('p.note', null, t('inv.pick')));
    return [h('div.split', null, main, foot)];
  } };

  // ---- Pazar ----
  const trend = (m) => (m > 1.05 ? 'up' : m < 0.94 ? 'down' : null);
  const hours = () => (api.marketHours || MARKET_HOURS).map(clock);
  const closedNote = (s) => (s.market.open ? s.market.fair && h('div.banner', null, ic('ui:market', 26), t('mk.fair')) : h('div.banner', null, ic('ui:warn', 26), t('mk.closed', { from: hours()[0], to: hours()[1] })));
  const market = { title: () => t('mk.title'), w: 820, build(s, arg) {
    st.mk ||= arg === 'sell' ? 'sell' : 'buy';
    const tabs = h('div.bar', null, seg('mk', st.mk, [['buy', t('mk.buy')], ['sell', t('mk.sell')], ['animals', t('mk.animals')]], (v) => { st.mk = v; st.qty = null; redraw(); }, { tabs: true, label: t('mk.title') }));
    if (st.mk === 'animals') return [tabs, marketAnimals(s)];
    const selling = st.mk === 'sell', side = selling ? 'sell' : 'buy', key = 'mk_' + side, season = s.time.season;
    const cats = selling ? CATS : ['seed', 'supply', 'feed', 'food', 'sapling'], list = Object.keys(ITEMS).filter((id) => (selling ? s.inv[id] > 0 && ITEMS[id].sell : ITEMS[id].buy)).sort((a, b) => cats.indexOf(ITEMS[a].cat) - cats.indexOf(ITEMS[b].cat));
    const inSeason = (id) => (ITEMS[id].cat !== 'seed' || CROPS[ITEMS[id].crop].seasons.includes(season));
    if (!list.includes(st[key])) { st[key] = list.find(inSeason) || list[0]; st.qty = null; }
    const main = h('div.scroll', { 'data-scroll': key }, closedNote(s));
    for (const c of cats) {
      const l = list.filter((id) => ITEMS[id].cat === c).sort((a, b) => inSeason(b) - inSeason(a)); if (!l.length) continue;
      main.append(h('h3', null, t('cat.' + c)), h('div.grid', null, l.map((id) => tile(id, { q: s.inv[id] > 0 ? qtyText(id, s.inv[id]) : null, on: st[key] === id, dim: !selling && !inSeason(id), price: api.price(id, 1, side), trend: selling ? trend(s.market.mult[id] ?? 1) : null, pick: () => { st[key] = id; st.qty = null; redraw(); } }))));
    }
    if (!list.length) { main.append(h('p.note', null, t('mk.nothing'))); return [tabs, main]; }
    const id = st[key], it = ITEMS[id], own = s.inv[id] || 0, unit = it.unit, step = unit ? 0.5 : 1, max = selling ? own : 999;
    let q = st.qty ?? (selling && unit ? own : 1); q = Math.max(unit ? Math.min(0.1, own) : 1, Math.min(max, r2(q))); st.qty = q;
    const total = api.price(id, q, side), chk = can(side, { item: id, qty: q }), set = (v) => { st.qty = v; redraw(); };
    const lines = [];
    if (it.cat === 'seed') lines.push(inSeason(id) ? t('mk.season') : t('mk.offSeason', { seasons: seasonList(CROPS[it.crop].seasons) })); else if (!selling && useText(id, it)) lines.push(useText(id, it));
    if (selling) { const m = trend(s.market.mult[id] ?? 1); lines.push(t(m ? 'mk.' + m : 'mk.flat')); if (unit) lines.push(t('mk.per', { unit, n: money(api.price(id, 1, 'sell')) })); }
    lines.push(t('mk.have', { n: qtyText(id, own) }));
    const foot = h('div.foot', null,
      h('div.detail', null, ic('item:' + id, 52), h('div.tx', null, h('b', null, itemName(id)), h('p', null, lines.join('. ').replace(/\.\./g, '.')), !selling && effects(it.eat), !chk.ok && h('p.warnline', null, reason(chk)))),
      h('div.buyrow', null,
        h('div.stepper', null, h('button', { k: 'less', 'aria-label': t('g.less'), onclick: () => set(q - step) }, ic('ui:minus', 20)), h('output', { 'aria-label': t('mk.qty') }, qtyText(id, q)), h('button', { k: 'more', 'aria-label': t('g.more'), onclick: () => set(q + step) }, ic('ui:plus', 20))),
        selling ? btn(t('g.all'), () => set(own), { cls: 'plain small', k: 'all' }) : btn('+5', () => set(q + (q === 1 ? 4 : 5)), { cls: 'plain small', k: 'five' }),
        btn(`${t(selling ? 'mk.sell' : 'mk.buy')}: ${money(total)}`, () => { const r = act(side, { item: id, qty: q }); if (r.ok) { st.qty = null; redraw(); } }, { k: 'go', cls: 'olive', off: !chk.ok && reason(chk) })));
    return [tabs, h('div.split', null, main, foot)];
  } };
  const beastIcon = (a) => 'animal:' + (a.kind === 'goat' ? (a.young ? 'kid' : 'goat') : a.young ? 'chick' : a.sex === 'm' ? 'rooster' : 'chicken');
  function marketAnimals(s) {
    const el = h('div.scroll', { 'data-scroll': 'mka' }, closedNote(s)), cols = h('div.cols'), buy = h('div.col', null, h('h3', null, t('mk.buyAnimals'))), sell = h('div.col', null, h('h3', null, t('mk.sellAnimals')));
    st.sex ||= { goat: 'f', chicken: 'f' };
    const ask = (kind, young) => { const p = api.animalPrice({ kind, young }); return typeof p === 'number' ? p : ANIMALS[kind][young ? 'buyYoung' : 'buyAdult']; };
    for (const kind of ['goat', 'chicken']) {
      const n = s.animals.filter((a) => a.kind === kind).length, sex = st.sex[kind], row = (young) => {
        const p = { kind, sex, young }, chk = can('buyAnimal', p), label = young ? t('mk.young.' + kind) : t(`mk.${sex}.${kind}`);
        return h('li', null, ic(beastIcon({ kind, young, sex }), 42), h('span.grow', null, h('b', null, label), h('small', null, young ? t('mk.youngHelp', { n: ANIMALS[kind].matureDays }) : t('mk.adultHelp.' + kind))), btn(money(ask(kind, young)), () => act('buyAnimal', p), { k: `b${kind}${young}`, cls: 'olive small', off: !chk.ok && reason(chk) }));
      };
      buy.append(h('div.row', { style: 'border:0;padding-bottom:0' }, h('span.grow', null, h('b', null, t('g.' + kind)), h('small', null, t('mk.space', { n, max: ANIMALS[kind].max }))), h('div', { style: 'width:168px' }, seg('sx' + kind, sex, [['f', t('mk.sexF')], ['m', t('mk.sexM')]], (v) => { st.sex[kind] = v; redraw(); }, { label: t('g.' + kind) }))), h('ul.rows', null, row(true), row(false)));
    }
    if (!s.animals.length) sell.append(h('p.note', null, t('mk.noAnimals')));
    else sell.append(h('ul.rows', null, s.animals.map((a) => h('li', null, ic(beastIcon(a), 40), h('span.grow', null, h('b', null, a.name), h('small', null, `${beastName(a)}, ${t('g.kg', { n: num(a.kg, 1) })}`)), sellBtn(a)))));
    cols.append(buy, sell); el.append(cols); return el;
  }
  const beastName = (a) => (a.young ? t('mk.young.' + a.kind) : t(`mk.${a.sex}.${a.kind}`));
  function sellBtn(a) {                                     // satış geri alınmaz: ikinci dokunuş onaydır
    const sure = st.sure === a.id, chk = can('sellAnimal', { id: a.id });
    return btn(sure ? t('mk.sellSure') : `${t('an.sell')}: ${num(api.animalPrice(a.id) || 0)}`, () => { if (sure) { st.sure = null; act('sellAnimal', { id: a.id }); } else { st.sure = a.id; redraw(); } }, { k: 's' + a.id, cls: sure ? 'tile small' : 'plain small', off: !chk.ok && reason(chk) });
  }

  // ---- Ev ----
  const recipeSide = (s, need) => Object.entries(need).map(([id, n]) => { const have = id === 'fish' ? FISH_IDS.reduce((q, f) => q + (s.inv['fish_' + f] || 0), 0) : s.inv[id] || 0; return { id, n, ok: have >= n - 1e-6 }; });
  const house = { title: () => t('hs.title'), w: 820, build(s) {
    const now = s.time.minute, morning = Math.max(1, Math.min(14, Math.round((((390 - now + 1440) % 1440) / 60) * 2) / 2)), H = (st.hours ??= now >= 1140 || now < 330 ? morning : 8);
    const wake = h('p.note', null, t('hs.sleepHelp', { time: clock(now + H * 60) }));
    const sl = slider(t('hs.hours'), 'hours', H, 0.5, 14, 0.5, (v) => t('g.hour', { n: num(v, 1) }), (v) => { st.hours = v; wake.textContent = t('hs.sleepHelp', { time: clock(now + v * 60) }); });
    const sleepOk = can('sleep', { hours: H }), left = s.stove.left, lit = can('light', {}), rested = can('rest', { minutes: 60, indoors: true });
    const colA = h('div.col', null,
      h('h3', null, t('hs.sleep')), sl, wake, !sleepOk.ok && h('p.warnline', null, reason(sleepOk)),
      h('div.btns', { style: 'margin-top:10px' }, btn(t('hs.sleepBtn'), async () => { const r = await api.onSleep(st.hours); if (r && r.ok === false) ui.toast(reason(r), 'bad'); else st.hours = null; }, { k: 'sleep', ic: 'ui:bed', off: !sleepOk.ok && reason(sleepOk) }), (390 - now + 1440) % 1440 <= 840 && btn(t('hs.morning'), () => { st.hours = morning; redraw(); }, { k: 'morning', cls: 'plain small' }), btn(t('hs.nap'), () => { st.hours = 1.5; redraw(); }, { k: 'nap', cls: 'plain small' })),
      h('h3', null, t('hs.stove')), h('div.row', { style: 'padding-top:0' }, ic('ui:stove', 42), h('span.grow', null, h('span', null, left > 0 ? t('hs.stoveOn', { n: duration(left) }) : t('hs.stoveOff')), h('small', null, `${t('hs.woodCost')}. ${t('mk.have', { n: num(s.inv.wood || 0) })}`)), btn(t(left > 0 ? 'hs.addWood' : 'hs.light'), () => act('light', {}), { k: 'light', cls: 'tile small', off: !lit.ok && reason(lit) })),
      h('h3', null, t('hs.rest')), h('p.note', null, t('hs.restHelp')), h('div.btns', { style: 'margin-top:8px' }, [30, 60, 120].map((m) => btn(duration(m), () => act('rest', { minutes: m, indoors: true }), { k: 'rest' + m, cls: 'plain small', off: !rested.ok && reason(rested) }))),
      h('h3', null, t('hs.today')), today(s));
    const busy = st.cook && !st.cook.done ? st.cook : null, dish = st.cook?.done && s.inv[st.cook.id] > 0 ? st.cook : null;
    const colB = h('div.col', null, h('h3', null, t('hs.cook')), dish && h('div.banner.dish', null, ic('item:' + dish.id, 44), h('b', null, t('hs.ready', { amount: num(dish.qty), item: lower(itemName(dish.id)) })), h('span.btns', null, btn(t('hs.eatNow'), () => eat(dish.id), { k: 'eatnow', cls: 'olive small' }), btn(t('hs.keep'), () => { st.cook = null; redraw(); }, { k: 'keep', cls: 'plain small' }))), h('ul.rows', null, Object.entries(RECIPES).map(([id, r]) => {
      let need = recipeSide(s, r.needs); if (r.alt && need.some((q) => !q.ok)) { const b = recipeSide(s, r.alt); if (b.filter((q) => q.ok).length > need.filter((q) => q.ok).length) need = b; }
      const chk = can('cook', { recipe: id });
      return h('li', null, ic('item:' + id, 42), h('span.grow', null, h('b', null, itemName(id)), h('small', null, t('hs.gives', { n: r.out, time: duration(r.minutes) })), h('span.ing', null, need.map((q) => h('span', { cls: q.ok ? '' : 'no' }, ic('item:' + q.id, 20), q.id === 'fish' ? `${num(q.n, 1)} kg ${t('hs.anyFish')}` : `${num(q.n)} ${lower(itemName(q.id))}`)))), busy?.id === id ? h('div.cookbar', { role: 'progressbar', 'aria-label': t('hs.cooking', { item: lower(itemName(id)) }) }, h('i', { style: `animation-duration:${COOK_MS}ms;animation-delay:-${Math.round(performance.now() - busy.t)}ms` })) : btn(t('hs.cookBtn'), () => startCook(id), { k: 'cook' + id, cls: 'small', off: busy ? t('hs.cooking', { item: lower(itemName(busy.id)) }) : !chk.ok && reason(chk) }));
    })));
    return [h('div.scroll', { 'data-scroll': 'house' }, h('div.cols', null, colA, colB))];
  } };
  function today(s) {
    const b = s.dayStart || s.stats, d = (k) => r2((s.stats[k] || 0) - (b[k] || 0)), list = ['harvested', 'fish', 'eggs', 'milk', 'wood', 'earned', 'spent'].filter((k) => d(k) > 0);
    return list.length ? statGrid(list.map((k) => [k, d(k)])) : h('p.note', null, t('hs.todayNone'));
  }
  const statGrid = (list) => h('div.stats', null, list.map(([k, v]) => h('div', null, h('b', null, k === 'milk' ? num(v, 1) + ' L' : num(v)), h('span', null, t('st.' + k)))));

  // ---- Hayvanlar ----
  const animals = { title: () => t('an.title'), nav: true, w: 900, build(s) {
    const el = h('div.scroll', { 'data-scroll': 'an' });
    for (const kind of ['goat', 'chicken']) {
      const p = s.pens[kind], list = s.animals.filter((a) => a.kind === kind), wcap = p.wcap || 30, c = (type, extra) => can(type, { pen: kind, ...extra });
      const feedItem = kind === 'goat' ? (s.inv.hay > 0 || !(s.inv.grain > 0) ? 'hay' : 'grain') : 'grain', f = c('feed', { item: feedItem }), w = c('fillWater'), cl = c('clean');
      const gauge = (label, v, b, val) => h('div', null, h('span.lab', null, label, val && h('span', null, val)), bar(v), b);
      el.append(h('h3', null, t(kind === 'goat' ? 'an.goats' : 'an.chickens')), /^far/.test(f.reason || '') && h('p.note', { style: 'margin-bottom:8px' }, t('an.far')) || '', h('div.pen', { cls: kind === 'chicken' ? 'four' : '' },
        gauge(t('an.feed'), (p.feed / p.cap) * 100, btn(t('an.doFeed'), () => act('feed', { pen: kind, item: feedItem }), { k: 'f' + kind, cls: 'plain small', ic: 'item:' + feedItem, off: !f.ok && reason(f) }), `${num(p.feed)}/${p.cap}`),
        gauge(t('an.water'), (p.water / wcap) * 100, btn(t('an.doWater'), () => act('fillWater', { pen: kind }), { k: 'w' + kind, cls: 'plain small', ic: 'tool:can', off: !w.ok && reason(w) }), `${num(p.water)}/${wcap}`),
        gauge(t('an.dirt'), (1 - p.dirt) * 100, btn(t('an.doClean'), () => act('clean', { pen: kind }), { k: 'c' + kind, cls: 'plain small', ic: 'ui:broom', off: !cl.ok && reason(cl) })),
        kind === 'chicken' && h('div', null, h('span.lab', null, t('an.eggs', { n: p.eggs || 0 })), h('div', { style: 'height:7px' }), btn(t('an.doEggs'), () => act('collectEggs', {}), { k: 'eggs', cls: 'plain small', ic: 'item:egg', off: !(p.eggs > 0) && t('r.nothing') }))));
      if (!list.length) { el.append(h('p.note', null, t('an.none.' + kind))); continue; }
      el.append(h('div', null, list.map((a) => {
        const milk = a.kind === 'goat' && a.sex === 'f' && !a.young, mk = milk && can('milk', { id: a.id }), meter = (k, v) => h('div', null, h('span', null, t('an.' + k)), bar(v));
        return h('div.beast', null, ic(beastIcon(a), 44), h('b', null, a.name), h('div.tags', null, h('small', null, `${beastName(a)}, ${a.age < 1 ? lower(t('an.newborn')) : t('an.age', { n: num(Math.floor(a.age)) })}, ${t('g.kg', { n: num(a.kg, 1) })}`), a.sick && h('span.tag.bad', null, t('an.sick')), a.pregnant > 0 && h('span.tag.good', null, t('an.pregnant', { n: Math.ceil(a.pregnant) })), milk && h('span.tag', null, ic('item:milk', 16), num(a.milk, 1) + ' L')),
        h('div.btns.acts', { style: 'justify-content:flex-end' }, a.sick && btn(t('an.treat'), () => act('treat', { id: a.id }), { k: 't' + a.id, cls: 'tile small', off: !(s.inv.medicine > 0) && t('hs.missing', { list: lower(itemName('medicine')) }) }), mk && mk.ok && btn(t('an.doMilk'), () => act('milk', { id: a.id }), { k: 'm' + a.id, cls: 'small' }), sellBtn(a)),
        h('div.meters', null, meter('food', a.food), meter('thirst', a.water), meter('health', a.health), meter('happy', a.happy)));
      })));
    }
    return [el];
  } };

  // ---- Takvim ----
  const calTable = (rows, season) => h('table.cal', null, h('thead', null, h('tr', null, h('th'), SEASONS.map((q, i) => h('th', { scope: 'col', cls: i === season ? 'now' : '' }, ic('season:' + q.id, 26), nm(q))))),
    h('tbody', null, rows.map(([icn, name, sub, on]) => h('tr', null, h('td', null, h('div.nm', null, ic(icn, 30), h('span', null, name, sub && h('small', null, sub)))), SEASONS.map((q, i) => h('td.s', { cls: i === season ? 'now' : '' }, h('i', { cls: on.includes(i) ? 'on' : '', role: 'img', 'aria-label': `${nm(q)}: ${t(on.includes(i) ? 'g.yes' : 'g.no')}` })))))));
  const almanac = { title: () => t('al.title'), nav: true, w: 780, build(s) {
    st.al ||= 'weather'; const T = s.time, sd = s.options.seasonDays, el = h('div.scroll', { 'data-scroll': 'al' + st.al }), scale = sd / 7;
    if (st.al === 'weather') {
      el.append(h('h3', null, t('al.now', { season: nm(SEASONS[T.season]), n: T.dayOfSeason, max: sd, year: T.year })), h('div.days', { 'aria-hidden': 'true' }, Array.from({ length: sd }, (_, i) => h('i', { cls: i + 1 < T.dayOfSeason ? 'past' : i + 1 === T.dayOfSeason ? 'now' : '' }))),
        h('h3', null, t('al.forecast')), h('div.fc', null, s.weather.forecast.map((f, i) => h('div', null, i ? t('al.dayN', { n: f.day }) : t('al.tomorrow'), ic('weather:' + f.type, 44), h('b', null, `${num(f.tmax)}° / ${num(f.tmin)}°`), WEATHER[f.type][getLang()]))),
        h('h3', null, t('al.hardships')), h('ul.rows', null, Object.keys(HARDSHIPS).map((k) => { const lv = s.options.hardships[k], on = (s.hardship[k] || 0) > 0.05; return h('li', null, ic('hardship:' + k, 38), h('span.grow', null, h('b', null, nm(HARDSHIPS[k])), h('small', null, lv ? t('ah.' + k) : t('al.disabled'))), h('span', { style: 'text-align:right;font-size:14px' }, pips(lv), h('br'), lv ? h('span', { cls: on ? 'down' : '', style: on ? 'font-weight:700' : '' }, t(on ? 'al.active' : 'al.quiet')) : t('lv.0'))); })));
    } else if (st.al === 'crops') {
      el.append(h('p.note', { style: 'margin-bottom:10px' }, t('al.cropHelp')), calTable(CROP_IDS.map((id) => ['item:' + id, nm(CROPS[id]), t('al.days', { n: num(CROPS[id].growDays * scale, 1) }), CROPS[id].seasons]), T.season),
        h('h3', null, t('al.trees')), h('p.note', { style: 'margin-bottom:10px' }, t('al.treeHelp')), calTable(Object.keys(FRUIT_TREES).map((id) => ['item:' + id, nm(FRUIT_TREES[id]), t('al.days', { n: num(FRUIT_TREES[id].matureDays * scale) }), FRUIT_TREES[id].fruitSeasons]), T.season));
    } else {
      const hh = (n) => String(n % 24).padStart(2, '0') + ':00';
      el.append(h('p.note', { style: 'margin-bottom:10px' }, t('al.fishHelp')), calTable(FISH_IDS.map((id) => { const f = FISH[id]; return ['item:fish_' + id, nm(f), `${f.spots.map((q) => t('al.' + q)).join(', ')}; ${f.hours[1] - f.hours[0] === 24 ? t('al.anyHour') : hh(f.hours[0]) + '-' + hh(f.hours[1])}`, f.seasons]; }), T.season));
    }
    return [h('div.bar', null, seg('al', st.al, [['weather', t('al.weather')], ['crops', t('al.crops')], ['fish', t('al.fish')]], (v) => { st.al = v; redraw(); }, { tabs: true, label: t('al.title') })), el];
  } };

  // ---- Defter ----
  function howTo() {
    const m = api.input.touch ? 'jm.' : 'jk.';
    return [h('div.prose', null, ['field', 'body', 'animals', 'fish', 'money'].map((k) => h('p', null, h('b', null, t(`jh.${k}.t`)), t('jh.' + k)))), h('h3', null, t('jr.controls')), h('dl.keys', null, ['move', 'run', 'look', 'zoom', 'use', 'interact', 'eat', 'tool', 'panels'].flatMap((k) => [h('dt', null, t('jc.' + k)), h('dd', null, t(m + k))]))];
  }
  const journal = { title: () => t('jr.title'), nav: true, w: 760, build(s) {
    const done = TASKS.map(([k, f]) => [k, !!f(s)]);
    return [h('div.scroll', { 'data-scroll': 'jr' }, h('h3', null, `${t('jr.first')}: ${t('jr.done', { n: done.filter((d) => d[1]).length, max: done.length })}`), h('ul.checks', null, done.map(([k, ok]) => h('li', { cls: ok ? 'ok' : '' }, h('span.box', null, ok && ic('ui:check', 20)), t('jt.' + k), h('span.sr', null, ok ? t('g.yes') : t('g.no'))))), h('h3', null, t('jr.how')), howTo())];
  } };
  const how = { title: () => t('jr.how'), w: 680, build: () => [h('div.scroll', { 'data-scroll': 'how' }, howTo())] };

  // ---- Duraklat, ayarlar, künye, son ----
  const pause = { title: () => t('ps.title'), w: 380, auto: true, build() {
    return [h('div.scroll', null, h('div.stackbtns', null,
      btn(t('ps.resume'), () => ui.close(), { k: 'resume', cls: 'tile wide' }),
      btn(t('ps.save'), () => { api.onSave(); ui.toast(t('ps.saved'), 'good', 'ui:save'); }, { k: 'save', cls: 'plain wide', ic: 'ui:save' }),
      btn(t('jr.title'), () => ui.open('journal'), { k: 'journal', cls: 'plain wide', ic: 'ui:book' }), btn(t('set.title'), () => ui.open('settings', null, 'pause'), { k: 'set', cls: 'plain wide', ic: 'ui:gear' }),
      btn(t('sv.title'), () => ui.open('saves', null, 'pause'), { k: 'saves', cls: 'plain wide', ic: 'ui:bag' }), btn(t('ps.quit'), () => api.onQuit(), { k: 'quit', cls: 'plain wide', ic: 'ui:leave' })))];
  } };
  const settings = { title: () => t('set.title'), w: 600, build() {
    const S = api.settings, put = (k, v) => { S[k] = v; api.onSettings({ ...S }); }, vol = (k, icn) => slider(t('set.' + k), k, S[k] ?? DEFAULT_SETTINGS[k], 0, 1, 0.05, (v) => (getLang() === 'tr' ? '%' + Math.round(v * 100) : Math.round(v * 100) + '%'), (v) => { S[k] = v; }, { ic: icn, onchange: (v) => put(k, v) });
    return [h('div.scroll', { 'data-scroll': 'set' },
      h('div.field', null, h('span.lab', null, t('set.lang')), seg('lang', S.lang, [['tr', 'Türkçe'], ['en', 'English']], (v) => { put('lang', v); ui.setLang(v); }, { label: t('set.lang') })),
      h('div.field', null, h('span.lab', null, t('set.quality')), seg('quality', S.quality, ['auto', 'low', 'medium', 'high'].map((q) => [q, t('set.q.' + q)]), (v) => { put('quality', v); redraw(); }, { label: t('set.quality') })),
      h('h3', null, t('set.sound')), vol('volume', 'ui:sound'), vol('volSea', 'season:summer'), vol('volWeather', 'weather:rain'), vol('volAnimals', 'animal:goat'), vol('volWork', 'tool:hoe'), toggle(t('set.safe'), 'audioSafe', S.audioSafe, (v) => put('audioSafe', v), t('set.safeHelp')),
      h('h3', null, t('set.camera')), slider(t('set.camSens'), 'camSens', S.camSens, 0.3, 2, 0.1, (v) => num(v, 1) + '×', (v) => { S.camSens = v; }, { ic: 'ui:camera', onchange: (v) => put('camSens', v) }),
      toggle(t('set.invertY'), 'invertY', S.invertY, (v) => put('invertY', v)), toggle(t('set.shake'), 'shake', S.shake, (v) => put('shake', v)), toggle(t('set.hints'), 'hints', S.hints, (v) => put('hints', v)),
      h('h3', null, t('set.perf')), toggle(t('set.fps'), 'fps', S.fps, (v) => put('fps', v), t('set.fpsHelp')))];
  } };
  // ---- Kayıtlar: üç yer, dosyaya/metne yedek, geri yükleme ----
  const whenText = (ms) => { try { return new Date(ms).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const saves = { title: () => t('sv.title'), w: 620, build() {
    const V = api.saves, on = V.active(), v = (st.sv ||= {});
    const restore = async (text) => { const r = await V.restore(text); if (r.ok) { v.paste = false; ui.toast(t('sv.loaded', { n: r.slot }), 'good', 'ui:save'); } else ui.toast(t({ full: 'sv.full', store: 'sv.noStore' }[r.why] || 'sv.bad'), 'bad'); ui.redraw(); };
    const copy = async (n) => { const x = await V.text(n); if (!x) return; try { await navigator.clipboard.writeText(x); v.hand = null; ui.toast(t('sv.copied'), 'good', 'ui:save'); } catch { v.hand = { n, x }; } ui.redraw(); };
    const row = (i, n) => { if (!i) return h('li', { cls: 'slot empty' }, h('span.num', null, n), h('span.grow', null, t('sv.empty'))); const sure = st.sure === 'sv' + n;
      return h('li', { cls: 'slot' }, h('span.num', null, n), h('span.grow', null, h('b', null, i.farmName), h('small', null, t('sv.line', { day: i.day, season: nm(SEASONS[i.season]), money: num(i.money) })), h('small', null, n === on ? t('sv.now') : t('sv.when', { when: whenText(i.when) })),
        h('div.btns', null, n !== on && btn(t('sv.open'), () => api.onContinue(n), { k: 'o' + n, cls: 'small' }), V.canFile() && btn(t('sv.file'), async () => { const ok = await V.file(n); ui.toast(t(ok ? 'sv.filed' : 'sv.notFiled'), ok ? 'good' : 'bad', ok && 'ui:save'); }, { k: 'f' + n, cls: 'plain small' }), btn(t('sv.copy'), () => copy(n), { k: 'c' + n, cls: 'plain small' }),
          n !== on && btn(t(sure ? 'sv.delSure' : 'sv.del'), () => { if (sure) { st.sure = null; V.remove(n); ui.toast(t('sv.deleted'), '', 'ui:save'); } else st.sure = 'sv' + n; ui.redraw(); }, { k: 'd' + n, cls: sure ? 'tile small' : 'plain small' })),
        v.hand?.n === n && h('div.field', null, h('span.lab', null, t('sv.copyHand')), h('textarea', { readonly: '', rows: 4, k: 'hand', onfocus: (e) => e.currentTarget.select() }, v.hand.x)))); };
    const file = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true, onchange: async (e) => { const f = e.currentTarget.files?.[0]; if (!f) return; let x = ''; try { if (f.size < 4e6) x = await f.text(); } catch { /* okunamadı */ } restore(x); } });
    const ta = v.paste && h('textarea', { rows: 4, k: 'paste', placeholder: t('sv.pasteHere'), 'aria-label': t('sv.pasteHere'), spellcheck: 'false', autocomplete: 'off' });
    return [h('div.scroll', { 'data-scroll': 'sv' }, h('ul.rows', null, V.list().map((i, k) => row(i, k + 1))), h('p.note', null, t('sv.where')),
      h('h3', null, t('sv.back')), h('p.note', null, t('sv.backHelp')), h('div.btns', { style: 'margin-top:10px' }, btn(t('sv.pick'), () => file.click(), { k: 'pick', cls: 'plain' }), !v.paste && btn(t('sv.paste'), () => { v.paste = true; ui.redraw(); }, { k: 'pasteb', cls: 'plain' }), file), ta && h('div.field', null, ta, h('div.btns', { style: 'margin-top:8px' }, btn(t('sv.load'), () => restore(ta.value), { k: 'load' }))))];
  } };
  const licText = (l, L) => { const p = l.split(' / '); return l === 'technique' ? (L === 'tr' ? 'teknik' : l) : p.length === 2 && /^teknik/.test(p[0]) ? p[L === 'tr' ? 0 : 1] : l; };
  const credits = { title: () => t('cr.title'), w: 640, build() {
    const list = api.credits || [], L = getLang();
    return [h('div.scroll', { 'data-scroll': 'cr' }, h('p', null, t('cr.by')), h('h3', null, t('cr.shaders')), list.length ? h('ul.rows', null, list.map((c) => h('li', null, h('span.grow', null, h('b', null, c.name.replace(/\s*\(teknik \/ technique\)/, '')), h('small', null, t('cr.author', { author: c.author, license: licText(c.license, L) })), c.use && h('small', null, typeof c.use === 'string' ? c.use : c.use[L])),
      /^https?:\/\//.test(c.url || '') && h('a.btn.plain.small', { href: c.url, target: '_blank', rel: 'noopener', 'aria-label': `${t('cr.open')}: ${c.name}` }, ic('ui:link', 20))))) : h('p.note', null, t('cr.none')))];
  } };
  const gameover = { title: () => t('go.title'), w: 480, auto: true, locked: true, build(s) {
    const x = s.stats, list = [['harvested', x.harvested], ['fish', x.fish], ['eggs', x.eggs], ['milk', x.milk], ['wood', x.wood], ['earned', x.earned]];
    return [h('div.scroll', null, h('p', { style: 'font-size:17px;margin-bottom:10px' }, t('go.text', { farm: s.options.farmName, n: s.time.day })), statGrid(list), h('div.btns', { style: 'margin-top:18px' }, btn(t('go.new'), () => ui.open('new', null, 'gameover'), { k: 'new', cls: 'tile' }), btn(t('go.quit'), () => api.onQuit(), { k: 'quit', cls: 'plain' })))];
  } };

  // ---- Yeni oyun ----
  function fresh() {
    const o = structuredClone(DEFAULT_OPTIONS); o.farmName = ''; o.seed = 2 + Math.floor(Math.random() * 1e9);
    return { step: 0, custom: false, touchedMoney: false, o };
  }
  function pickLevel(id) {
    const D = DIFFICULTIES[id], o = st.ng.o; o.difficulty = id; o.hardships = { ...D.hardships }; o.needs = D.needs; o.stamina = D.stamina; o.prices = D.prices; o.permadeath = D.permadeath; if (!st.ng.touchedMoney) o.money = D.money;
  }
  const NEEDS_STEPS = [0.6, 1, 1.25, 1.5];
  const neu = { title: () => t('new.title'), w: 1000, build() {
    const N = (st.ng ||= fresh()), o = N.o, el = h('div.scroll', { 'data-scroll': 'new' + N.step });
    const go = (n) => { N.step = n; st.scroll['new' + n] = 0; redraw(); };
    if (N.step === 0) {
      el.append(h('h3', null, t('new.level')), h('div.levels', { role: 'radiogroup', 'aria-label': t('new.level') }, Object.entries(DIFFICULTIES).map(([id, D], i) => h('button.level', { role: 'radio', k: 'd' + id, 'aria-checked': String(o.difficulty === id), onclick: () => { pickLevel(id); redraw(); } }, pennant(i), h('b', null, nm(D)), h('p', null, D.desc[getLang()]),
        h('span.hs', null, Object.keys(HARDSHIPS).map((k) => h('span', { title: nm(HARDSHIPS[k]) }, ic('hardship:' + k, 24), h('small', null, t('hb.' + k)), pips(D.hardships[k]), h('span.sr', null, t('lv.' + D.hardships[k])))))))));
      const box = h('div.custom', null, h('button.fold', { k: 'fold', 'aria-expanded': String(N.custom), onclick: () => { N.custom = !N.custom; redraw(); } }, t('new.custom'), ic('ui:next', 20)));
      if (N.custom) {
        const ni = NEEDS_STEPS.reduce((a, v, i) => (Math.abs(v - o.needs) < Math.abs(NEEDS_STEPS[a] - o.needs) ? i : a), 0);
        box.append(Object.keys(HARDSHIPS).map((k) => slider(nm(HARDSHIPS[k]), 'h' + k, o.hardships[k], 0, 3, 1, (v) => t('lv.' + v), (v) => { o.hardships[k] = v; }, { ic: 'hardship:' + k })).reduce((f, n) => (f.append(n), f), document.createDocumentFragment()),
          slider(t('new.needs'), 'needs', ni, 0, 3, 1, (v) => t('new.needs.' + v), (v) => { o.needs = NEEDS_STEPS[v]; o.stamina = [0.7, 1, 1.2, 1.4][v]; }, { ic: 'need:food' }),
          toggle(t('new.permadeath'), 'perma', o.permadeath, (v) => { o.permadeath = v; }, t('new.permadeathHelp')));
      }
      el.append(box);
    } else {
      const name = h('input', { type: 'text', id: 'td-farm', maxlength: 28, placeholder: t('new.namePh'), k: 'name', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' }); name.value = o.farmName;
      name.addEventListener('input', () => { o.farmName = name.value; }); name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
      const fld = (label, ctl, note) => h('div.field', null, h('span.lab', null, label), ctl, note && h('p.note', null, note));
      const pick = (k) => (v) => { o[k] = v; if (k === 'look') api.onLook?.(v); redraw(); };
      el.append(h('h3', null, t('new.farm')), h('div.cols', null, h('div', null,
        h('div.field', null, h('label.lab', { for: 'td-farm' }, t('new.name')), name),
        fld(t('new.look'), h('div.faces', { role: 'radiogroup', 'aria-label': t('new.look') }, [0, 1, 2, 3].map((i) => h('button', { role: 'radio', k: 'look' + i, 'aria-checked': String(o.look === i), 'aria-label': t('new.look.n', { n: i + 1 }), onclick: () => pick('look')(i) }, ic('face:' + i, 58))))),
        fld(t('new.season'), seg('ss', o.startSeason, SEASONS.map((q, i) => [i, nm(q), 'season:' + q.id]), pick('startSeason'), { label: t('new.season') }))), h('div', null,
        fld(t('new.dayLen'), seg('dm', o.dayMinutes, [8, 14, 24].map((v) => [v, t('g.min', { n: v })]), pick('dayMinutes'), { label: t('new.dayLen') })),
        fld(t('new.seasonLen'), seg('sd', o.seasonDays, [5, 7, 14].map((v) => [v, t('g.day', { n: v })]), pick('seasonDays'), { label: t('new.seasonLen') })),
        fld(t('new.animals'), seg('sa', o.startAnimals, ['none', 'few', 'herd'].map((v) => [v, t('new.animals.' + v)]), pick('startAnimals'), { label: t('new.animals') }), t('new.animalsHelp.' + o.startAnimals)),
        slider(t('new.money'), 'money', o.money, 0, 1000, 10, (v) => num(v), (v) => { o.money = v; N.touchedMoney = true; }, { ic: 'ui:coin' }))));
    }
    const list = api.saves?.list() || [], used = list.some(Boolean); if (N.slot === undefined) N.slot = api.saves?.free() || api.saves?.last() || 1;
    if (N.step === 1 && used) el.append(h('div.field', { style: 'margin-top:16px' }, h('span.lab', null, t('new.slot')), seg('slot', N.slot, list.map((q, i) => [i + 1, `${i + 1}. ${q ? q.farmName : t('sv.empty')}`]), (v) => { N.slot = v; redraw(); }, { label: t('new.slot') })));
    const save = list[N.slot - 1], foot = h('div.foot', null, N.step === 1 && save && h('p.warnline', { style: 'margin-bottom:10px' }, t('new.overwrite', { farm: save.farmName, day: save.day })),
      h('div.navrow', null, btn(t(N.step ? 'g.back' : 'g.cancel'), () => (N.step ? go(0) : ui.back()), { k: 'back', cls: 'plain' }), N.step === 0 ? btn(t('g.next'), () => go(1), { k: 'next' }) : btn(t('new.start'), () => {
        const out = structuredClone(o); out.farmName = out.farmName.trim() || DEFAULT_OPTIONS.farmName; out.slot = N.slot; st.ng = null; api.onNewGame(out);
      }, { k: 'start', cls: 'tile' })));
    return [el, foot];
  } };

  return { NAV, inventory, market, house, animals, almanac, journal, how, pause, settings, saves, credits, gameover, new: neu };
}
