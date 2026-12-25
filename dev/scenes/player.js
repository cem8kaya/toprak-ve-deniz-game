// Çiftçi karakteri: görünümler, yürüyüş, animasyon anları.
import * as THREE from 'three';
import { createPlayer } from '../../src/assets/player.js';

const live = [];
/** Oyuncuları yan yana dizer. o: { look, tool, anim, u (0..1), dur, speed, secs, tired, lantern, rot, wade, bend } */
function lineup(stage, list, { gap = 1.5, rot = Math.PI / 2, z = 0 } = {}) {
  for (const p of live) { stage.scene.remove(p.group); p.dispose(); } live.length = 0;
  list.forEach((o, i) => {
    const p = createPlayer(stage, { look: o.look ?? 0 }); p.group.position.set((i - (list.length - 1) / 2) * gap, 0, z); p.group.rotation.y = o.rot ?? rot; stage.scene.add(p.group);
    if (o.tool) p.setTool(o.tool); if (o.lantern) p.setLantern(true); if (o.tired) p.setTired(o.tired); if (o.speed) p.setMotion({ speed: o.speed, wading: o.wade || 0 }); if (o.bend) p.setRodBend(o.bend);
    const step = (s) => { for (let k = 0; k < Math.round(s * 60); k++) p.update(1 / 60); };
    step(o.secs ?? 1.2); if (o.anim) { p.play(o.anim, { duration: o.dur }); step((o.u ?? 0.5) * p._dbg.act.dur); }
    live.push(p);
  });
}
const F = 0, SIDE = [0, 1.15, 7.2];
const strip = (name, list, o = {}) => ({ name, cam: o.cam || SIDE, look: o.at || [0, 0.98, 0], fov: o.fov || 28, hour: o.hour ?? 10, time: 0, env: o.env, setup: (stage) => lineup(stage, list, o) });
const seq = (anim, tool, us, o = {}) => us.map((u) => ({ anim, tool, u, ...o }));

export const shots = [
  strip('looks', [{ look: 0 }, { look: 1 }, { look: 2 }, { look: 3 }], { rot: 0.12, gap: 0.95, cam: [0, 1.25, 5.6], at: [0, 0.9, 0], hour: 9 }),
  strip('faces', [{ look: 0 }, { look: 1 }, { look: 2 }, { look: 3 }], { rot: 0.25, gap: 0.62, cam: [0, 1.52, 3.4], at: [0, 1.47, 0], fov: 17, hour: 9 }),
  strip('faces2', [{ look: 0 }, { look: 3 }], { rot: 0.1, gap: 0.62, cam: [0, 1.52, 3.4], at: [0, 1.45, 0], fov: 17, hour: 9 }),
  strip('backs', [{ look: 0, tool: 'hoe', speed: 1.9 }, { look: 1, tool: 'can', speed: 1.9 }, { look: 2, tool: 'axe', lantern: 1 }, { look: 3, tool: 'fork', speed: 1.9 }], { rot: Math.PI - 0.4, gap: 1.05, cam: [0, 1.6, 6], at: [0, 0.95, 0] }),
  strip('walk', [{ secs: 1.2, speed: 1.9 }, { secs: 1.3, speed: 1.9, look: 1, tool: 'can' }, { secs: 1.4, speed: 1.9, look: 2, tool: 'hoe' }, { secs: 1.5, speed: 1.9, look: 3, tool: 'sickle', lantern: 1 }, { secs: 1.6, speed: 1.9, tool: 'rod' }], { gap: 1.15 }),
  strip('run', [{ secs: 1.2, speed: 4.2 }, { secs: 1.29, speed: 4.2, look: 1 }, { secs: 1.38, speed: 4.2, look: 2, tool: 'spade' }, { secs: 1.47, speed: 4.2, look: 3 }], { gap: 1.45 }),
  strip('hoe', seq('hoe', 'hoe', [0.2, 0.37, 0.49, 0.56, 0.86], { look: 0 }), { gap: 1.25, cam: [0.2, 1.3, 7.6], at: [0.2, 1.05, 0] }),
  strip('hoefront', seq('hoe', 'hoe', [0.02, 0.42, 0.56, 0.86], { look: 2 }), { rot: 0.5, gap: 1.25, cam: [0, 1.6, 7], at: [0, 1.0, 0] }),
  strip('water', [...seq('water', 'can', [0.05, 0.36, 0.6], { look: 1 }), ...seq('pour', 'hand', [0.4], { look: 1 }), ...seq('cook', 'hand', [0.3], { look: 1 })], { gap: 1.25, rot: Math.PI / 2 - 0.35 }),
  strip('reap', seq('reap', 'sickle', [0.02, 0.38, 0.52, 0.68], { look: 3 }), { gap: 1.35, rot: 0.35, at: [0, 0.6, 0], cam: [0, 1.7, 6.6] }),
  strip('chop', seq('chop', 'axe', [0.2, 0.37, 0.48, 0.55, 0.8], { look: 0 }), { gap: 1.3, rot: 0.15, cam: [0, 2.2, 7.6] }),
  strip('dig', seq('dig', 'spade', [0.18, 0.37, 0.58, 0.74, 0.86], { look: 2 }), { gap: 1.3 }),
  strip('fork', seq('fork', 'fork', [0.02, 0.31, 0.62, 0.76], { look: 3 }), { gap: 1.7, cam: [0, 1.3, 8] }),
  strip('cast', [...seq('cast', 'rod', [0.02, 0.44, 0.58, 0.68], { look: 2 }), { anim: 'reel', tool: 'rod', u: 0.9, look: 2, bend: 0.8 }], { gap: 1.45, cam: [0.4, 1.5, 9.5], at: [0.4, 1.35, 0] }),
  strip('ground', [...seq('milk', 'hand', [0.22], { look: 1 }), ...seq('plant', 'hoe', [0.25, 0.44, 0.68], { look: 3 }), ...seq('pluck', 'hand', [0.42, 0.78], { look: 0 })], { gap: 1.1, at: [0, 0.6, 0], rot: 0.55, cam: [0, 1.5, 7] }),
  strip('body', [...seq('drink', 'hoe', [0.6], { look: 0 }), ...seq('eat', 'hand', [0.29], { look: 2 }), ...seq('feed', 'hand', [0.36, 0.54], { look: 1 }), ...seq('pet', 'hoe', [0.3], { look: 3 }), ...seq('wipe', 'hoe', [0.5], { look: 0, tired: 1 })], { gap: 1.05, rot: Math.PI / 2 - 0.7, cam: [0, 1.15, 7.8] }),
  strip('misc', [...seq('well', 'hand', [0.02, 0.3], { look: 2 }), ...seq('sharpen', 'hoe', [0.35], { look: 0 }), ...seq('sit', 'hand', [0.3], { look: 1 }), { look: 0, tool: 'hoe', tired: 1, secs: 6 }, { look: 3, tool: 'hoe', secs: 6 }], { gap: 1.05, rot: Math.PI / 2 - 0.6, cam: [0, 1.15, 7.8] }),
  strip('collapse', seq('collapse', 'hoe', [0.42, 0.66, 1.0], { look: 0 }), { gap: 1.7, at: [0.4, 0.4, 0], cam: [0.4, 1.8, 6.5], rot: Math.PI / 2 - 0.3 }),
  strip('night', [{ look: 3, tool: 'fork', lantern: 1, speed: 1.9 }, { look: 2, tool: 'rod', secs: 3 }, { look: 1, lantern: 1, speed: 1.2, wade: 1, secs: 1.6 }], { gap: 1.4, rot: 0.6, hour: 21.5 }),
];
export async function build(stage) {
  stage.ground('flat');
  return { update(dt) { for (const p of live) p.update(dt); }, render() { stage.renderer.render(stage.scene, stage.camera); } };
}
