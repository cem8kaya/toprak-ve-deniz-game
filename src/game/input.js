// Girdi durumu: klavye/fare burada, dokunmatik kontroller UI modülünden bu nesneye yazar.
export function createInput() {
  return {
    moveX: 0, moveY: 0,          // -1..1; moveY + = ileri (kameraya göre)
    run: false,
    lookX: 0, lookY: 0,          // biriken piksel; ana döngü okuyup sıfırlar
    zoom: 0,                     // biriken; + uzaklaş
    use: false,                  // ana eylem basılı mı (alet kullan)
    usePressed: false,           // bu karede basıldı (ana döngü sıfırlar)
    interactPressed: false,      // etkileşim (E)
    direct: false,               // olta atılıyken fare basışı bekletilmeden işlenir
    toolSelect: null,            // 'hoe' gibi; ana döngü okuyup null yapar
    touch: false,                // dokunmatik kullanılıyor mu
    enabled: false,              // oyun içi kontrol açık mı (menüde kapalı)
  };
}

const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };

/** Klavye + fare. cb: { tool(n), panel(ad), escape() } */
export function bindKeyboardMouse(input, canvas, cb) {
  const held = new Set();
  const axes = () => { input.moveX = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0); input.moveY = (held.has('f') ? 1 : 0) - (held.has('b') ? 1 : 0); };
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { cb.escape(); return; }
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const panel = { KeyI: 'inventory', Tab: 'inventory', KeyJ: 'journal', KeyC: 'almanac', KeyH: 'animals', KeyP: 'pause' }[e.code];
    if (panel && !e.repeat) { e.preventDefault(); cb.panel(panel); return; }
    if (!input.enabled) return;
    if (KEYS[e.code]) { held.add(KEYS[e.code]); axes(); e.preventDefault(); return; }
    if (e.code.startsWith('Shift')) input.run = true;
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { input.usePressed = true; input.use = true; } }
    else if (e.code === 'KeyE' || e.code === 'Enter') { if (!e.repeat) input.interactPressed = true; }
    else if (/^Digit[1-8]$/.test(e.code)) cb.tool(+e.code[5] - 1);
    else if (e.code === 'KeyF') { if (!e.repeat) cb.eat?.(); }
    else if (e.code === 'KeyQ') cb.tool('prev'); else if (e.code === 'KeyR') cb.tool('next');
  });
  addEventListener('keyup', (e) => {
    if (KEYS[e.code]) { held.delete(KEYS[e.code]); axes(); }
    if (e.code.startsWith('Shift')) input.run = false;
    if (e.code === 'Space') input.use = false;
  });
  let drag = null;
  const drop = () => { if (drag) clearTimeout(drag.timer); held.clear(); axes(); input.run = false; input.use = false; };
  addEventListener('blur', drop);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    drag = { x: e.clientX, y: e.clientY, moved: 0, b: e.button, t: performance.now() };
    const press = () => { if (!drag || !input.enabled) return; drag.hold = true; input.use = input.usePressed = true; };
    if (e.button === 0 && input.enabled) { if (input.direct) press(); else drag.timer = setTimeout(() => { if (drag && drag.moved < 8) press(); }, 170); }   // sürükleme kamera, basılı tutma iş
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerType !== 'mouse') return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (input.enabled) { input.lookX += dx; input.lookY += dy; }
  });
  const up = (e) => {
    if (!drag || e.pointerType !== 'mouse') return;
    clearTimeout(drag.timer);
    if (drag.b === 0) { input.use = false; if (!drag.hold && drag.moved < 8 && e.type === 'pointerup' && input.enabled) input.usePressed = true; }
    drag = null;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { if (input.enabled) input.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  return { drop };
}
