// ARIA on the laboratory bench: samples, analyser, chart, stop light and report. It only shows; the verdict comes from westgard.js and patients.js.
import { createMotion, loadEquipment, screen } from '../assets/kit.js';
import { drawPanel, drawSheet } from './screens.js';

// where the camera stands, where it looks, and how many metres (width, height) have to be visible
export const CAMERAS = [
  [[0.5, 1.66, 2.6], [0.25, 1.42, -0.4], [3.5, 1.75], 50], [[-0.62, 1.12, 0.56], [-0.725, 0.96, 0.17], [0.24, 0.17]], [[0.12, 1.42, 1.12], [0.0, 1.14, 0.0], [0.95, 0.62]],
  [[0.955, 1.27, 0.66], [0.975, 1.225, -0.1], [0.66, 0.4]], [[0.33, 1.56, 0.56], [0.315, 1.49, -0.16], [0.3, 0.32]], [[0.5, 1.4, 0.42], [0.53, 0.905, 0.155], [0.28, 0.35]]];
const LAMPS = { PASS: ['lamp_green', '#10e05a'], WARNING: ['lamp_amber', '#ff9600'], FAIL: ['lamp_red', '#ff1a10'] };

export async function createAriaScene(lab) {
  const { T } = lab, part = await loadEquipment(lab, 'aria.glb'), m = createMotion(lab);
  const panel = screen(lab, part('screen_panel'), 848, 530), monitor = screen(lab, part('screen_monitor'), 1192, 670), sheet = screen(lab, part('screen_sheet'), 800, 1132, { paper: true });
  const control = part('sample2'), home = control.position.clone(), arm = part('arm'), carousel = part('carousel'), glow = new T.PointLight(0xffffff, 0, 1.2); glow.position.set(0.3, 1.52, 0.06); lab.equipment.add(glow);
  // a soft light inside the analyser, so the carousel can be seen
  const inside = new T.PointLight(0xe8f6ff, 0.28, 0.9); inside.position.set(-0.22, 1.36, 0.06); lab.equipment.add(inside);
  let speed = 0; lab.tick((dt) => { carousel.rotation.y += dt * speed; });
  function lamp(status, power = 1) { for (const [key, [name, colour]] of Object.entries(LAMPS)) { const on = key === status ? power : 0; part(name).traverse((o) => { if (o.isMesh) { const m = o.material; m.emissive.set(colour); m.emissiveIntensity = on; if (m.toneMapped !== (key !== status)) { m.toneMapped = key !== status; m.needsUpdate = true; } } }); if (on || key === status) { glow.color.set(colour); glow.intensity = on * 0.07; } } }
  function rest() { control.position.copy(home); control.rotation.set(0, 0, 0); arm.position.y = 0; speed = 0; }
  const chart = (w, shown) => { w.draw(monitor.canvas, shown); monitor.update(); };
  return {
    paint(w) { chart(w, 1); drawPanel(panel.canvas, w); panel.update(); drawSheet(sheet.canvas, w); sheet.update(); lamp(w.status); },
    show: (i, w) => m.play(async () => {
      rest(); lamp(w.status); chart(w, 1);
      if (i === 1) { await m.wait(1.2); await m.move(control, [home.x, home.y + 0.065, home.z + 0.02], 1); await m.tween(2.2, (e) => { control.rotation.y = Math.PI * 2 * e; }); await m.move(control, home.toArray(), 0.9); }
      if (i === 2) {
        speed = 0.5; await m.move(control, [home.x + 0.18, 0.2, 0.42], 1.1, 0.04); await m.move(control, [-0.02, 0.3, 0.34], 1); await m.move(control, [-0.02, 0.2, 0.03], 0.9);
        for (let k = 0; k < 3; k++) { await m.tween(0.5, (e) => { arm.position.y = -0.055 * e; }); await m.wait(0.35); await m.tween(0.5, (e) => { arm.position.y = -0.055 * (1 - e); }); speed = 1.6; await m.wait(0.5); speed = 0.5; }
        await m.move(control, [-0.02, 0.3, 0.34], 0.9); await m.move(control, home.toArray(), 1.2, 0.1); await m.tween(1, (e) => { speed = 0.5 * (1 - e); }); speed = 0;
      }
      if (i === 3) { chart(w, 0.01); await m.wait(1.2); let old = 0; await m.tween(3.2, (_, k) => { const step = Math.round(k * 40) / 40; if (step !== old) { old = step; chart(w, Math.max(0.01, step)); } }); chart(w, 1); }
      if (i === 4) { lamp(w.status, 0); await m.wait(1.1); for (let k = 0; k < 3; k++) { lamp(w.status, 1); await m.wait(0.35); lamp(w.status, w.status === 'PASS' ? 1 : 0.1); await m.wait(0.3); } lamp(w.status, 1); }
    }),
  };
}
