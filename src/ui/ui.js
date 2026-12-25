// Arayüz: ana menü, oyun içi göstergeler, dokunmatik kontroller, panel yönetimi.
// createUI(root, api) → { showMenu, hideMenu, update, event, toast, open, close, isOpen, fade, setLang, root }
import { ITEMS, CROPS, FRUIT_TREES, TOOLS, TOOL_IDS, NEEDS, NEED_NAMES, SEASONS, WEATHER } from '../shared/data.js';
import { CSS } from './style.js';
import { icon, logo, hasIcon } from './icons.js';
import { t, hasKey, setLang as setStrLang, getLang, nm, lower, num, qtyText, clock, itemName, eventText, promptText } from './strings.js';
import { createPanels, h, ic, TASKS } from './panels.js';
import { urge } from '../game/meals.js';

const now = () => performance.now();
const INTERACT = new Set(['drink', 'milk', 'pet', 'treat', 'enterHouse', 'market', 'sharpen', 'chest', 'compost', 'sit', 'light', 'collectEggs', 'feed', 'fillWater', 'fillCan']);
const VERB_ICON = { till: 'tool:hoe', water: 'tool:can', plant: 'item:seed_wheat', fertilize: 'tool:spade', weed: 'tool:hoe', harvest: 'tool:hand', clear: 'tool:sickle', soap: 'item:soap', cover: 'item:cover', uncover: 'item:cover', plantTree: 'tool:spade', waterTree: 'tool:can', pickTree: 'tool:hand', chop: 'tool:axe', digBait: 'item:bait', fillCan: 'tool:can', drink: 'need:water', feed: 'ui:trough', fillWater: 'ui:bucket', clean: 'tool:fork', collectEggs: 'item:egg', milk: 'item:milk', pet: 'animal:goat', treat: 'item:medicine', enterHouse: 'ui:house', market: 'ui:market', sharpen: 'ui:gear', chest: 'ui:bag', compost: 'item:compost', sit: 'ui:rest', cast: 'tool:rod', strike: 'tool:rod', reel: 'ui:line', light: 'ui:stove' };
// Gösterilmeyen (önemsiz) olaylar; öteki her tür için simge ve ton
const SILENT = new Set(['swing', 'treeHit', 'watered', 'eggLaid', 'tilled', 'drank', 'petted']);
const BAD = new Set(['frostWarning', 'stormWarning', 'hardshipStart', 'cropWilt', 'cropDead', 'pestStart', 'animalHungry', 'animalSick', 'animalDied', 'needLow', 'needCritical', 'collapsed', 'died', 'toolDull', 'canEmpty', 'reason', 'fishLost', 'stoveOut']);
const GOOD = new Set(['harvested', 'fishCaught', 'animalBorn', 'sold', 'hardshipEnd', 'cropRipe', 'fruitRipe', 'cooked', 'eggsCollected', 'milked', 'season']);
function eventIcon(ev) {
  const k = ev.type, it = ev.item && hasIcon('item:' + ev.item) && 'item:' + ev.item;
  if (k === 'season') return 'season:' + (SEASONS[ev.season]?.id || ev.season); if (k === 'weather') return 'weather:' + ev.weather; if (ev.hardship) return 'hardship:' + ev.hardship;
  if (k === 'needLow' || k === 'needCritical') return 'need:' + (ev.need || 'health');
  return it || { day: 'weather:clear', frostWarning: 'weather:frost', stormWarning: 'weather:storm', pestStart: 'hardship:pest', pestTreated: 'item:soap', covered: 'item:cover', weeded: 'tool:hoe', fertilized: 'item:compost', composted: 'item:compost', treeFelled: 'item:wood', woodSplit: 'item:wood', fed: 'ui:trough', watersFilled: 'ui:bucket', cleaned: 'tool:fork', milked: 'item:milk', eggsCollected: 'item:egg', slept: 'ui:bed', rested: 'ui:rest', stoveLit: 'ui:stove', stoveOut: 'ui:stove', toolDull: 'tool:' + ev.tool, toolSharpened: 'tool:' + ev.tool, canEmpty: 'tool:can', canFilled: 'tool:can', fishLost: 'item:fish', baitFound: 'item:bait', collapsed: 'need:stamina', died: 'need:health', reason: 'ui:warn' }[k]
    || (ev.fish && 'item:fish_' + ev.fish) || (ev.kind && (FRUIT_TREES[ev.kind] ? 'item:' + ev.kind : 'animal:' + (k === 'animalBorn' ? (ev.kind === 'goat' ? 'kid' : 'chick') : ev.kind))) || (ev.crop && 'item:' + ev.crop) || 'ui:warn';
}
const RING = 2 * Math.PI * 16.5;
const ringSvg = (cls) => { const s = document.createElement('span'); s.innerHTML = `<svg class="${cls}" viewBox="0 0 36 36" aria-hidden="true"><circle class="bg" cx="18" cy="18" r="16.5"/><circle class="fg" cx="18" cy="18" r="16.5" stroke-dasharray="${RING.toFixed(1)}" stroke-dashoffset="${RING.toFixed(1)}"/></svg>`; return s.firstChild; };

export function createUI(root, api) {
  const input = api.input, style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = h('div.tdu'); root.append(el);
  setStrLang(api.settings.lang);

  // ---- Durum ----
  const st = { scroll: {}, fps: null };                    // panel belleği
  let panel = null, panelArg = null, parent = null, inMenu = true, paused = false, state = null, hudNow = {}, wrap = null, lastFocus = null, heavy = 0, touchOn = null;
  const ui = { st, toast, open, close, redraw, back, setLang };
  const panels = createPanels(api, ui);
  const getState = () => api.getState?.() || state;

  // ---- Oyun içi göstergeler ----
  const R = {};                                            // DOM başvuruları
  const cacheText = (n, v) => { if (n._v !== v) { n._v = v; n.textContent = v; } };
  const cacheIcon = (n, id, size) => { if (n._i !== id) { n._i = id; n.innerHTML = id ? icon(id, size) : ''; } };
  const cacheCls = (n, c, on) => { const k = '_c' + c; on = !!on; if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); } };
  const cacheAttr = (n, a, v) => { const k = '_a' + a; if (n[k] !== v) { n[k] = v; n.setAttribute(a, v); } };
  const show = (n, on) => { on = !!on; if (n._s !== on) { n._s = on; n.hidden = !on; } };
  const noFocus = (e) => { if (e.pointerType === 'mouse') e.preventDefault(); };
  const hudBtn = (sel, label, onclick, ...kids) => h('button' + sel, { tabindex: '-1', 'aria-label': label, title: label, onpointerdown: noFocus, onmousedown: (e) => e.preventDefault(), onclick }, ...kids);

  function buildHud() {
    const old = R.hud; for (const k in R) delete R[k];
    R.wicon = h('span'); R.time = h('b'); R.date = h('small'); R.temp = h('span.temp'); R.money = h('span');
    R.fore = h('div.plate.fore', { 'aria-label': t('hud.forecast') }); R.foreCells = [0, 1, 2].map(() => { const c = { i: h('span', { style: 'min-width:0' }), n: h('span', { style: 'min-width:0' }) }; R.fore.append(c.el = h('span', null, c.i, c.n)); return c; });
    R.needEls = NEEDS.map((k) => { const ring = ringSvg('ring'), n = h('span.need', { title: nm(NEED_NAMES[k]) }, ic('need:' + k, 22), ring); n.fg = ring.lastChild; return n; });
    R.needs = hudBtn('.plate.needs', t('hud.needs'), () => { R.needbox.hidden = !R.needbox.hidden; R.boxT = 6; heavy = 0; }, R.needEls);
    R.needRows = NEEDS.map((k) => ({ k, i: h('i'), b: h('span.bar'), v: h('span') })); R.needRows.forEach((r) => r.b.append(r.i));
    R.needbox = h('div.plate.needbox', { hidden: true }, R.needRows.flatMap((r) => [h('span', null, nm(NEED_NAMES[r.k])), r.b, r.v]));
    R.badges = h('div.badges'); R.job = hudBtn('.plate.job', t('jr.first'), () => open('journal'), ic('ui:book', 26), R.jobText = h('span')); R.job.hidden = true;
    R.eatIcon = h('span'); R.eat = hudBtn('.plate.job.eat', t('jc.eat'), () => { const u = urge(getState()); if (u?.item) api.onEat?.(u.item); else toast(t(u?.need === 'water' ? 'hud.toWell' : 'hud.noFood'), '', u?.need === 'water' ? 'need:water' : 'need:food'); }, R.eatIcon, R.eatText = h('span'), h('kbd', null, 'F')); R.eat.hidden = true;
    R.toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
    R.saved = h('div.plate.saved', null, ic('ui:save', 20), t('hud.saved'));
    R.tools = TOOL_IDS.map((id, i) => { const w = h('span.wear', null, h('i')), b = hudBtn('', nm(TOOLS[id]), () => { api.onTool(id); toolLabel(id); }, h('kbd', null, i + 1), ic('tool:' + id, 29), id !== 'hand' && w); b.w = w; b.id_ = id; return b; });
    R.belt = h('div.belt', { role: 'toolbar', 'aria-label': t('hud.tools') }, R.tools);
    R.toolname = h('div.plate.toolname'); R.seeds = h('div.plate.seeds', { role: 'toolbar', 'aria-label': t('hud.seeds'), hidden: true });
    R.pic = h('span'); R.pring = ringSvg('prog'); R.pkey = h('kbd'); R.ptext = h('span'); R.prompt = h('div.plate.prompt', { hidden: true }, h('span.pic', null, R.pic, R.pring), R.pkey, R.ptext);
    const g = document.createElement('span'), arc = (a, b, c) => { const p = (v) => { const q = Math.PI * (1 - v); return `${(100 + Math.cos(q) * 78).toFixed(1)} ${(92 - Math.sin(q) * 78).toFixed(1)}`; }; return `<path d="M${p(a)}A78 78 0 0 1 ${p(b)}" fill="none" stroke="${c}" stroke-width="15"/>`; };
    g.innerHTML = `<svg class="gauge" viewBox="0 0 200 104" aria-hidden="true">${arc(0, 0.585, '#8fb653')}${arc(0.6, 0.785, '#e9b949')}${arc(0.8, 1, '#e0603c')}<g class="ndl"><path d="M100 92L94.500 88 100 22l5.500 66z" fill="#fff"/></g><circle cx="100" cy="92" r="8" fill="#fff"/></svg>`;
    R.ndl = g.querySelector('.ndl'); R.lineI = h('i'); R.lineF = h('span', null, ic('item:fish_levrek', 30)); R.say = h('div.say');
    R.fish = h('div.plate.fish', { hidden: true }, g.firstChild, h('span.bob', null, ic('ui:line', 32)), R.say, h('div.linebar', { 'aria-label': t('fish.line') }, R.lineI, R.lineF));
    // dokunmatik
    R.stick = h('div.stick'); R.actIcon = h('span'); R.actRing = ringSvg('prog'); R.act = hudBtn('.actb', t('hud.use'), null, R.actIcon, R.actRing); R.intIcon = h('span'); R.int = hudBtn('.intb', t('hud.interact'), null, R.intIcon); R.int.hidden = true;
    bindHold(R.act, () => { input.use = true; input.usePressed = true; }, () => { input.use = false; }); bindHold(R.int, () => { input.interactPressed = true; }, () => {});
    R.touch = h('div.touchpad', null, R.stick, R.act, R.int);
    R.fps = h('div.fps', { hidden: true, 'aria-hidden': 'true' });
    R.hud = h('div.hud', { hidden: inMenu }, h('div.top', null, h('div.plate.clock', null, R.wicon, h('span', null, h('span.ln', null, R.time, R.temp), R.date)), h('div.plate.money', { title: t('hud.money') }, ic('ui:coin', 24), R.money),
      h('div.topbtns', null, hudBtn('.plate', t('hud.bag'), () => open('inventory'), ic('ui:bag', 30)), hudBtn('.plate', t('hud.menu'), () => open('pause'), ic('ui:menu', 26))), h('div.brk'), R.needs, R.fore),
    h('div.under', null, h('div.badges', { style: 'flex-direction:column;align-items:flex-start' }, R.badges, R.needbox, R.eat, R.job), R.toasts), R.saved, R.touch, R.prompt, R.fish, R.seeds, R.toolname, R.belt, R.fps);
    if (old) old.replaceWith(R.hud); else el.append(R.hud);
    heavy = 0; if (touchOn != null) el.classList.toggle('touch', touchOn);
  }
  /** Kare/sn göstergesi; null gizler */
  function fps(o) { show(R.fps, o); if (o) R.fps.replaceChildren(h('b', null, t('fps.a', o)), h('span', null, t('fps.b', { q: t('set.q.' + o.quality), res: o.res })), h('span', null, t('fps.c', { drops: o.drops, latency: o.latency, safe: o.safe ? t('fps.safe') : '' }))); }
  let nameT = 0;
  function toolLabel(id) { R.toolname.textContent = nm(TOOLS[id]); R.toolname.classList.add('on'); clearTimeout(nameT); nameT = setTimeout(() => R.toolname.classList.remove('on'), 1300); }

  const setRing = (fg, v) => { const o = (RING * (1 - Math.max(0, Math.min(1, v)))).toFixed(1); if (fg._o !== o) { fg._o = o; fg.setAttribute('stroke-dashoffset', o); } };
  let badgeKey = '', seedKey = '', handT = 0, lastTool = null, taskT = 0;

  /** Saniyede ~8 kez: göstergeler. */
  function updateHeavy(s, hud) {
    const T = s.time, W = s.weather, night = T.minute < 330 || T.minute > 1200;
    cacheText(R.time, clock(Math.floor(T.minute / 10) * 10)); cacheText(R.date, t('hud.dayLine', { day: T.day, season: nm(SEASONS[T.season]) })); cacheText(R.temp, Math.round(W.temp) + '°'); cacheText(R.money, num(s.player.money));
    const wi = 'weather:' + (night && hasIcon(`weather:${W.type}-night`) ? W.type + '-night' : W.type); cacheIcon(R.wicon, wi, 32); if (R.wicon._w !== W.type) { R.wicon._w = W.type; R.wicon.title = WEATHER[W.type]?.[getLang()] || ''; }
    W.forecast.forEach((f, i) => { const c = R.foreCells[i]; if (!c) return; cacheIcon(c.i, 'weather:' + f.type, 24); cacheText(c.n, Math.round(f.tmax) + '°'); cacheAttr(c.el, 'title', `${t('al.dayN', { n: f.day })}: ${WEATHER[f.type]?.[getLang()]}`); });
    NEEDS.forEach((k, i) => { const v = s.player.needs[k], n = R.needEls[i]; setRing(n.fg, v / 100); cacheCls(n, 'mid', v < 50 && v >= 25); cacheCls(n, 'low', v < 25); cacheCls(n, 'crit', v < 12); });
    if (!R.needbox.hidden) R.needRows.forEach((r) => { const v = s.player.needs[r.k]; cacheText(r.v, String(Math.round(v))); r.i.style.width = Math.round(v) + '%'; cacheCls(r.b, 'mid', v < 50 && v >= 25); cacheCls(r.b, 'low', v < 25); });
    // etkin zorluklar
    const act = Object.entries(s.hardship).filter(([, v]) => v > 0.05).map(([k, v]) => [k, v > 0.7 ? 3 : v > 0.35 ? 2 : 1]), bk = act.join('|') + getLang();
    if (bk !== badgeKey || !R.badges._ok) { badgeKey = bk; R.badges._ok = true; R.badges.replaceChildren(...act.map(([k, l]) => h('span.badge', { cls: 'l' + l }, ic('hardship:' + k, 22), t('hb.' + k), h('i', { 'aria-hidden': 'true' }, h('b'))))); }
    // alet kuşağı
    for (const b of R.tools) {
      const tl = s.tools[b.id_] || {}, on = hud.tool === b.id_; cacheAttr(b, 'aria-pressed', String(on));
      if (b.id_ === 'hand') continue; const su = b.id_ === 'can', v = su ? (tl.water || 0) / TOOLS.can.capacity : 1 - (tl.wear || 0), w = Math.round(v * 40) / 40;
      if (b._w !== w) { b._w = w; b.w.firstChild.style.width = w * 100 + '%'; } cacheCls(b.w, 'su', su); cacheCls(b.w, 'mid', !su && v < 0.55 && v >= 0.25); cacheCls(b.w, 'low', !su && v < 0.25);
    }
    if (hud.tool !== lastTool) { if (lastTool && hud.tool) toolLabel(hud.tool); lastTool = hud.tool; if (hud.tool === 'hand') handT = now() + 3500; }
    updateSeeds(s, hud);
    // ilk günlerin sıradaki işi
    const task = T.day <= 2 && api.settings.hints && TASKS.findIndex((q) => !q[1](s)); const on = task !== false && task >= 0;
    if (on) cacheText(R.jobText, t('jt.' + TASKS[task][0])); show(R.job, on && !hud.fishing);
    // acıkınca/susayınca tek dokunuşluk öneri
    const u = !hud.fishing && !hud.meal && api.onEat ? urge(s) : null; show(R.eat, u);
    if (u) { cacheText(R.eatText, u.item ? t(u.need === 'food' ? 'hud.eat' : 'hud.drink', { item: lower(itemName(u.item)) }) : t(u.need === 'food' ? 'hud.noFood' : 'hud.toWell')); cacheIcon(R.eatIcon, u.item ? 'item:' + u.item : 'need:' + u.need, 28); cacheCls(R.eat, 'low', s.player.needs[u.need] < 25); }
  }
  /** Elde (boş el) ekilecek/örtülecek şeylerin küçük seçicisi. */
  function updateSeeds(s, hud) {
    const near = hud.target?.tile != null || hud.target?.slot != null || ['plant', 'plantTree', 'cover', 'soap'].includes(hud.prompt?.verb); if (near && hud.tool === 'hand') handT = Math.max(handT, now() + 1200);
    const list = Object.keys(s.inv).filter((id) => s.inv[id] > 0 && (['seed', 'sapling'].includes(ITEMS[id]?.cat) || id === 'cover' || id === 'soap')), tl = s.tiles[hud.target?.tile], bare = tl?.s === 'tilled' && !tl.crop && !list.some((id) => ITEMS[id].cat === 'seed'), vis = hud.tool === 'hand' && !hud.fishing && !hud.sit && now() < handT && (list.length > 0 || bare);
    show(R.seeds, vis); cacheCls(R.hud, 'hasseeds', vis); if (!vis) return;
    const cur = normSeed(hud.seed), key = list.map((id) => id + s.inv[id]).join() + bare + cur + s.time.season + getLang(); if (key === seedKey && R.seeds.firstChild) return; seedKey = key;
    const off = (id) => ITEMS[id].cat === 'seed' && !CROPS[ITEMS[id].crop].seasons.includes(s.time.season), x = R.seeds.scrollLeft; list.sort((a, b) => off(a) - off(b));
    R.seeds.replaceChildren(...list.map((id) => { const b = hudBtn('', itemName(id) + (off(id) ? `, ${t('hud.wrongSeason')}` : ''), () => { api.setSeed?.(id); handT = now() + 3500; seedKey = ''; heavy = 0; toolLabelText(itemName(id) + (off(id) ? `, ${t('hud.wrongSeason')}` : '')); }, ic('item:' + id, 34), h('span', null, qtyText(id, s.inv[id]))); b.setAttribute('aria-pressed', String(id === cur)); if (off(id)) b.classList.add('off'); return b; }), ...(bare ? [h('p', null, t('hud.seedsNone'))] : []));
    R.seeds.scrollLeft = x;
  }
  function toolLabelText(txt) { R.toolname.textContent = txt; R.toolname.classList.add('on'); clearTimeout(nameT); nameT = setTimeout(() => R.toolname.classList.remove('on'), 1500); }
  const normSeed = (id) => (!id ? null : ITEMS[id] && !CROPS[id] && !FRUIT_TREES[id] ? id : CROPS[id] ? 'seed_' + id : FRUIT_TREES[id] ? 'sapling_' + id : id);

  /** Her karede: eylem ipucu, balık göstergesi, çubuk. */
  function updateFast(s, hud) {
    const f = hud.fishing, p = f ? null : hud.prompt, inter = p && (p.key ? p.key === 'interact' : INTERACT.has(p.verb));
    // ipucu
    const vis = !!p && (api.settings.hints || p.bad || p.arg === 'resting'); show(R.prompt, vis);
    if (p) {
      const pk = p.verb + '|' + (p.arg ?? '') + '|' + (p.item ?? '') + '|' + (p.verb === 'cast' ? p.swings != null : '') + getLang(); if (R.prompt._k !== pk) { R.prompt._k = pk; let tx = promptText(p); if (typeof p.bad === 'string' && hasKey('r.' + p.bad)) tx = t('r.' + p.bad); R.ptext.textContent = tx; const id = verbIcon(p); R._vi = id; cacheIcon(R.pic, id, 26); cacheText(R.pkey, inter ? 'E' : t('hud.keyUse')); show(R.pkey, p.arg !== 'resting'); }
      cacheCls(R.prompt, 'bad', p.bad); setRing(R.pring.lastChild, p.swings || 0);
    }
    if (touchOn) {
      cacheIcon(R.actIcon, f ? 'tool:rod' : p && !inter ? verbIcon(p) : 'tool:' + (hud.tool || 'hand'), 46); cacheCls(R.act, 'ready', (p && !inter && !p.bad) || (f && (f.hint === 'strike' || f.hint === 'hold'))); setRing(R.actRing.lastChild, p?.swings || 0);
      show(R.int, inter && p.arg !== 'resting'); if (inter) { cacheIcon(R.intIcon, verbIcon(p), 36); }
    }
    // balık
    const done = f && (f.phase === 'landed' || f.phase === 'lost'); show(R.fish, f && !done);
    if (f && !done) {
      const fight = f.phase === 'fight', key = f.phase === 'nibble' ? 'nibble' : f.hint; cacheText(R.say, t('fish.' + key));
      cacheCls(R.fish, 'slim', !fight); cacheCls(R.fish, 'strike', f.hint === 'strike'); cacheCls(R.fish, 'danger', fight && f.tension > 0.8);
      if (fight) { const a = Math.round((f.tension - 0.5) * 1800) / 10; if (R._a !== a) { R._a = a; R.ndl.setAttribute('transform', `rotate(${a} 100 92)`); } const ln = Math.round(f.line * 200) / 2; if (R._l !== ln) { R._l = ln; R.lineI.style.width = ln + '%'; R.lineF.style.left = ln + '%'; } }
    }
    cacheCls(R.saved, 'on', hud.saving);
  }
  const verbIcon = (p) => (p.item && ITEMS[p.item] && ['plant', 'harvest', 'plantTree', 'pickTree', 'feed', 'eat'].includes(p.verb) ? 'item:' + p.item : p.verb === 'sharpen' && TOOLS[p.arg] ? 'tool:' + p.arg : VERB_ICON[p.verb] || 'tool:hand');

  function update(dt, s, hud) {
    state = s; hudNow = hud || {}; if (inMenu || !s) return;
    if (input.touch !== touchOn) { touchOn = !!input.touch; el.classList.toggle('touch', touchOn); }
    updateFast(s, hudNow);
    if (!R.needbox.hidden && (R.boxT -= dt) < 0) R.needbox.hidden = true;
    if ((heavy -= dt) <= 0) { heavy = 0.125; updateHeavy(s, hudNow); }
  }

  // ---- Bildirimler ----
  const live = [], queue = [];
  const maxToasts = () => (panel ? 2 : innerHeight < 560 ? 3 : innerWidth < 640 ? 3 : 5);
  function pushToast(o) {
    const same = live.find((q) => q.key === o.key && !q.dead) || queue.find((q) => q.key === o.key);
    if (same) { same.n++; if (o.merge) same.text = o.merge(same); if (same.el) { paintToast(same); arm(same); } return; }
    o.n = 1; if (o.kind === 'bad') while (live.length >= maxToasts()) { const q = live.find((x) => x.kind !== 'bad') || live[0]; clearTimeout(q.timer); q.dead = true; q.el.remove(); live.splice(live.indexOf(q), 1); }   // uyarı bekletilmez
    if (live.length < maxToasts()) mount(o); else { if (o.kind === 'bad') queue.unshift(o); else queue.push(o); if (queue.length > 8) queue.pop(); }
  }
  function paintToast(o) { o.el.replaceChildren(...[o.icon && ic(o.icon, 24), h('span', null, o.text), !o.merge && o.n > 1 && h('em', null, '×' + o.n)].filter(Boolean)); }
  function mount(o) { o.el = h('div.toast', { cls: o.kind || '' }); paintToast(o); live.push(o); R.toasts.append(o.el); arm(o); }
  function arm(o) { clearTimeout(o.timer); o.timer = setTimeout(() => { o.dead = true; o.el.classList.add('out'); setTimeout(() => { o.el.remove(); if (live.includes(o)) live.splice(live.indexOf(o), 1); while (queue.length && live.length < maxToasts()) mount(queue.shift()); }, 260); }, o.kind === 'bad' ? 4600 : 3000); }
  function toast(text, kind, icn) { pushToast({ key: 't:' + text, text, kind, icon: icn || (kind === 'bad' ? 'ui:warn' : kind === 'good' ? 'ui:check' : null) }); }
  function event(ev) {
    if (!ev || SILENT.has(ev.type)) return;
    if (ev.type === 'reason') { const r = ev.reason || 'invalid'; pushToast({ key: 'r:' + r, kind: 'bad', icon: r === 'noWater' ? 'tool:can' : r === 'noStamina' ? 'need:stamina' : 'ui:warn', text: t(hasKey('r.' + r) ? 'r.' + r : 'r.invalid'), merge: (s) => s.text }); return; }
    if (!hasKey('e.' + ev.type)) return;
    if (ev.type === 'cleaned' && ev.done === false) return;
    const e = { ...ev }, qf = e.kg != null && e.type === 'fishCaught' ? 'kg' : 'qty';
    const sums = ['harvested', 'woodSplit', 'bought', 'sold', 'cooked', 'baitFound', 'eggsCollected', 'milked'].includes(e.type) && !e.id;
    const key = [e.type, e.item || e.crop || e.kind || '', e.fish || '', e.need || '', e.name || '', e.hardship || '', e.tool || '', e.pen || '', e.on ?? ''].join(':');
    pushToast({ key, ev: e, kind: BAD.has(e.type) ? (e.type === 'fishLost' ? '' : 'bad') : GOOD.has(e.type) ? 'good' : '', icon: eventIcon(e), text: eventText(e),
      merge: sums ? (s) => { if (e[qf] != null) s.ev[qf] = Math.round(((s.ev[qf] || 0) + e[qf]) * 100) / 100; if (e.money != null) s.ev.money = (s.ev.money || 0) + e.money; return eventText(s.ev); } : null });
  }

  // ---- Paneller ----
  function resetInput() { P.clear(); input.moveX = input.moveY = 0; input.run = input.use = input.usePressed = input.interactPressed = false; input.lookX = input.lookY = input.zoom = 0; if (R.stick) R.stick.className = 'stick', R.stick.style.cssText = ''; }
  const setPaused = (v) => { if (paused !== v) { paused = v; if (!inMenu) api.onPause?.(v); } };
  const MENU_OK = new Set(['settings', 'credits', 'how', 'new', 'saves']);
  function open(name, arg = null, from = null) {
    if (!panels[name] || (inMenu && !MENU_OK.has(name)) || (panel === 'gameover' && from !== 'gameover')) return;
    if (!panel) lastFocus = document.activeElement;
    if (name === 'new' && panel !== 'new') st.ng = null; if (name === 'market' && arg) st.mk = null; if (name === 'house') st.hours = st.cook = null;
    st.sure = null; st.sv = null; panel = name; panelArg = arg; parent = from; resetInput(); el.classList.add('paneled'); setPaused(true); if (R.hud) { R.touch.hidden = true; } if (name === 'gameover') clearToasts();
    render(true);
  }
  function back() { if (parent) open(parent); else close(true); }
  function close(force) {
    if (!panel || (panel === 'gameover' && force !== true)) return;
    if (!inMenu && parent === 'gameover' && force !== true) { back(); return; }
    panel = parent = null; st.sure = null; wrap?.remove(); wrap = null; el.classList.remove('paneled'); resetInput(); if (R.touch) R.touch.hidden = false; setPaused(false); heavy = 0;
    if (inMenu) (lastFocus?.isConnected ? lastFocus : el.querySelector('.plank'))?.focus?.({ preventScroll: true });
  }
  function redraw() { if (panel) render(false); }
  function render(first) {
    const def = panels[panel], s = getState(), old = wrap, focusKey = !first && old?.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    if (!first) old?.querySelectorAll('[data-scroll]').forEach((n) => { st.scroll[n.dataset.scroll] = n.scrollTop; });
    const headId = 'td-head';
    const head = h('div.head', null, h('h2', { id: headId }, def.title()), def.nav && panels.NAV.map(([k, icn]) => h('button', { k: 'nav' + k, 'aria-label': panels[k].title(), title: panels[k].title(), 'aria-current': String(k === panel), onclick: () => { if (k !== panel) open(k); } }, ic(icn, 28), h('span', null, panels[k].title()))),
      !def.locked && h('button', { k: 'close', 'aria-label': t('g.close'), title: t('g.close'), onclick: () => (parent ? back() : close(true)) }, ic(parent ? 'ui:back' : 'ui:close', 24)));
    const sheet = h('div.sheet', { cls: def.auto ? 'auto' : '', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': headId, tabindex: '-1', style: `--w:${def.w || 740}px` }, head, def.build(s, panelArg));
    if (first || !old) {
      wrap = h('div.wrap', null, sheet); let downOut = false;
      wrap.addEventListener('pointerdown', (e) => { downOut = e.target === wrap; }); wrap.addEventListener('click', (e) => { if (downOut && e.target === wrap && !panels[panel]?.locked) back(); });
      if (old) { wrap.style.animation = 'none'; sheet.style.animation = 'none'; old.replaceWith(wrap); } else el.insertBefore(wrap, fadeEl);
    } else { sheet.style.animation = 'none'; old.firstChild.replaceWith(sheet); }
    wrap.querySelectorAll('[data-scroll]').forEach((n) => { n.scrollTop = st.scroll[n.dataset.scroll] || 0; });
    const f = focusKey && wrap.querySelector(`[data-k="${CSS_escape(focusKey)}"]`); (f || sheet).focus({ preventScroll: true });
  }
  const CSS_escape = (s) => s.replace(/["\\]/g, '\\$&');

  // ---- Ana menü ----
  let menuEl = null;
  function buildMenu() {
    const save = api.saveInfo?.(), plank = (cls, label, onclick, sub) => h('button.plank', { cls, onclick }, label, sub && h('small', null, sub)), seasonIx = save?.season;
    const planks = [];
    if (save) planks.push(plank('main', t('menu.continue'), () => api.onContinue(), t('menu.save', { farm: save.farmName, day: save.day, season: typeof seasonIx === 'number' ? nm(SEASONS[seasonIx]) : '' })));
    planks.push(plank(save ? '' : 'main', t('menu.new'), () => open('new')), h('div.pair', null, plank('', t('menu.saves'), () => open('saves')), plank('', t('menu.how'), () => open('how'))), h('div.pair', null, plank('', t('menu.settings'), () => open('settings')), plank('', t('menu.credits'), () => open('credits'))));
    const wrapL = document.createElement('div'); wrapL.innerHTML = logo(); const lg = h('h1', { style: 'margin:0;display:contents' }, wrapL.firstChild);
    const m = h('div.menu', null, lg, h('nav.post', { 'aria-label': t('menu.nav') }, planks), h('div.plate.demo', null, t('menu.demo')),
      h('div.plate.langs', { role: 'radiogroup', 'aria-label': t('lang.pick') }, [['tr', 'TR', 'Türkçe'], ['en', 'EN', 'English']].map(([l, s, n]) => h('button', { role: 'radio', 'aria-checked': String(getLang() === l), 'aria-label': n, onclick: () => { api.settings.lang = l; api.onSettings?.({ ...api.settings }); setLang(l); } }, s))));
    if (menuEl) menuEl.replaceWith(m); else el.insertBefore(m, wrap || fadeEl); menuEl = m;
  }
  function clearPanel() { if (!panel) return; panel = parent = null; wrap?.remove(); wrap = null; el.classList.remove('paneled'); }
  function showMenu() { clearPanel(); inMenu = true; paused = false; resetInput(); clearToasts(); R.hud.hidden = true; buildMenu(); }
  function hideMenu() { clearPanel(); inMenu = false; paused = false; menuEl?.remove(); menuEl = null; R.hud.hidden = false; R.touch.hidden = false; st.scroll = {}; st.item = null; st.mk = null; lastTool = null; seedKey = ''; heavy = 0; resetInput(); clearToasts(); }
  function clearToasts() { queue.length = 0; for (const o of live.splice(0)) { clearTimeout(o.timer); o.el.remove(); } }

  function setLang(l) {
    if (getLang() === (l === 'en' ? 'en' : 'tr') && R.lang === l) return;
    setStrLang(l); buildHud(); R.lang = l; badgeKey = seedKey = ''; for (const o of live) { if (o.ev) o.text = eventText(o.ev); paintToast(o); R.toasts.append(o.el); }
    if (panel) { R.touch.hidden = true; } if (menuEl) buildMenu(); redraw();
  }

  // ---- Karartma ----
  const fadeEl = h('div.fade'); el.append(fadeEl);
  function fade(to, ms = 400) {
    fadeEl.style.transition = ms > 0 ? `opacity ${ms}ms linear` : 'none'; if (ms > 0) void fadeEl.offsetWidth;
    fadeEl.style.opacity = to; fadeEl.style.pointerEvents = to > 0.5 ? 'auto' : 'none';
    return new Promise((r) => (ms > 0 ? setTimeout(r, ms) : r()));
  }

  // ---- Dokunma ----
  const P = new Map(), STICK_R = 50; let stickId = null;
  function bindHold(b, down, up) {
    let id = null; const end = (e) => { if (e.pointerId !== id) return; id = null; b.classList.remove('down'); up(); };
    b.addEventListener('pointerdown', (e) => { if (id != null || (e.pointerType === 'mouse' && e.button)) return; id = e.pointerId; try { b.setPointerCapture(id); } catch { /* sentetik */ } b.classList.add('down'); down(); e.preventDefault(); });
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('lostpointercapture', end); b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const canControl = () => !inMenu && !panel && input.enabled !== false;
  function endStick() { stickId = null; input.moveX = input.moveY = 0; input.run = false; R.stick.className = 'stick'; R.stick.style.cssText = ''; }
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { if (input.touch && e.isTrusted) input.touch = false; return; }
    input.touch = true; if (!canControl() || el.contains(e.target)) return;
    const x = e.clientX, y = e.clientY, W = innerWidth, H = innerHeight, o = { x, y, sx: x, sy: y, t: now(), role: 'look' };
    const s = stickId != null && P.get(stickId);
    if (s && now() - s.t < 220 && Math.hypot(s.x - s.sx, s.y - s.sy) < 12 && x < W * 0.5) { s.role = 'look'; endStick(); }     // iki parmak birlikte bastı: kıstırma
    else if (stickId == null && x < W * 0.46 && y > H * 0.3) { o.role = 'stick'; stickId = e.pointerId; const cx = Math.max(62, x), cy = Math.min(H - 62, y); o.sx = cx; o.sy = cy; R.stick.style.cssText = `left:${cx}px;top:${cy}px`; R.stick.className = 'stick on'; }
    P.set(e.pointerId, o);
  });
  addEventListener('pointermove', (e) => {
    const o = P.get(e.pointerId); if (!o) return; const x = e.clientX, y = e.clientY;
    if (o.role === 'stick') {
      let dx = x - o.sx, dy = y - o.sy; const d = Math.hypot(dx, dy), k = d > STICK_R ? STICK_R / d : 1; dx *= k; dy *= k; const m = Math.min(1, d / STICK_R), dead = m < 0.14;
      input.moveX = dead ? 0 : dx / STICK_R; input.moveY = dead ? 0 : -dy / STICK_R; input.run = d > STICK_R * 1.12; R.stick.style.setProperty('--kx', dx + 'px'); R.stick.style.setProperty('--ky', dy + 'px'); R.stick.classList.toggle('run', input.run);
    } else {
      let other = null; for (const [id, q] of P) if (id !== e.pointerId && q.role === 'look') other = q;
      if (other) { input.zoom -= (Math.hypot(x - other.x, y - other.y) - Math.hypot(o.x - other.x, o.y - other.y)) / 38; } else { input.lookX += x - o.x; input.lookY += y - o.y; }
    }
    o.x = x; o.y = y;
  });
  const lift = (e) => { if (!P.has(e.pointerId)) return; P.delete(e.pointerId); if (e.pointerId === stickId) endStick(); };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  addEventListener('blur', () => { if (P.size) resetInput(); stickId = null; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { resetInput(); stickId = null; } });
  document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => { if (el.contains(e.target)) e.preventDefault(); });

  // ---- Klavye: panel/menü açıkken odak dolaşımı ----
  const FOCUS = 'button:not([tabindex="-1"]),input,a[href]';
  addEventListener('keydown', (e) => {
    const scope = wrap || menuEl; if (!scope || (!panel && !inMenu)) return;
    const k = e.key, list = () => [...scope.querySelectorAll(FOCUS)].filter((n) => n.offsetParent), cur = document.activeElement;
    if (k === 'Escape') { if (panel) { e.preventDefault(); e.stopImmediatePropagation(); if (!panels[panel].locked) back(); } return; }
    if (k === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); const l = list(), i = l.indexOf(cur); if (l.length) l[i < 0 ? (e.shiftKey ? l.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); return; }
    if (k === 'Enter' || k === ' ') { e.stopImmediatePropagation(); return; }
    if (!k.startsWith('Arrow') || cur?.type === 'text' || (cur?.type === 'range' && (k === 'ArrowLeft' || k === 'ArrowRight'))) return;
    e.stopImmediatePropagation(); e.preventDefault(); const l = list(); if (!l.includes(cur)) { l[0]?.focus(); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, vx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, vy = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0; let best = null, bd = 1e9;
    for (const n of l) { if (n === cur) continue; const b = n.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay, f = dx * vx + dy * vy; if (f < 4) continue; const d = f + Math.abs(dx * vy + dy * vx) * 2.2; if (d < bd) { bd = d; best = n; } }
    best?.focus(); best?.scrollIntoView?.({ block: 'nearest' });
  }, true);

  buildHud(); R.lang = getLang(); touchOn = !!input.touch; el.classList.toggle('touch', touchOn); el.append(fadeEl);
  return { showMenu, hideMenu, update, event, toast, open: (p, a) => open(p, a), close: () => close(), isOpen: () => !!panel, fade, setLang, fps, root: el };
}
