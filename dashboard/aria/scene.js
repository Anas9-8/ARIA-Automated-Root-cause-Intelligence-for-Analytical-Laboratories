// The laboratory analyser: control vials, measuring carousel, a chart made of balls, thermometer and signal tower.
import { THREE, FONT, createStage, makeKit, setLamp, write } from '../assets/stage.js';
import { t } from '../assets/site.js';

const GREEN = '#27a567', AMBER = '#f0a01e', RED = '#d23c30', OFF = '#8d94a8';
export const VIEWS = {
  all: { target: [0.2, 1.3, 0.2], from: [0.14, 0.4, 1], w: 13.6, h: 5.4 },
  input: { target: [-5.5, 0.95, 0.5], from: [-0.2, 0.5, 1], w: 3.4, h: 2.4 },
  convert: { target: [-3.1, 1.2, 0.1], from: [-0.1, 0.8, 1], w: 4.4, h: 3.2 },
  rules: { target: [2.2, 2.05, 0], from: [-0.12, 0.12, 1], w: 6.6, h: 4 },
  conditions: { target: [-0.95, 1.1, 1.3], from: [0.1, 0.3, 1], w: 2.8, h: 2.2 },
  output: { target: [5.6, 1.8, 0.4], from: [0.05, 0.25, 1], w: 4.2, h: 3.8 },
};
const CHART = { x: 2.15, y: 2.15, w: 5.4, h: 3 };      // position and size of the chart wall

export function buildMachine(kit) {
  const { mat, box, cyl, ball, at, group, picture, lamp, std } = kit, root = new THREE.Group();
  root.add(at(box(14.4, 0.3, 5, mat.bench, 0.05), 0, 0.15, 0.3));

  // Control vials in a rack
  root.add(at(box(1.9, 0.34, 0.9, mat.blue, 0.06), -5.6, 0.5, 0.5));
  const vials = ['#f0a01e', '#2d3a94', '#2c9a63'].map((color, i) => {
    const vial = at(group(at(cyl(0.2, 0.8, mat.glass), 0, 0.4, 0), at(cyl(0.17, 0.42, std('#e8c46a', 0.15, 0, { clearcoat: 1 })), 0, 0.24, 0), at(cyl(0.21, 0.2, std(color, 0.4)), 0, 0.88, 0)), -6.2 + i * 0.6, 0.5, 0.5);
    root.add(vial); return vial;
  });
  const rackText = picture(1.7, 0.22, 680, 88, (c, W, H) => { c.fillStyle = '#2d3a94'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; ['L1', 'L2', 'L3'].forEach((l, i) => write(c, l, 100 + i * 240, 66, 200, `700 60px ${FONT}`, '#fff')); });
  root.add(at(rackText, -5.6, 0.5, 0.956));

  // Analyser with the measuring carousel under a glass cover
  root.add(at(box(3, 0.95, 2.7, mat.shell, 0.14), -3.1, 0.78, 0), at(box(3.04, 0.09, 2.74, mat.blue, 0.03), -3.1, 0.48, 0), at(box(3, 1.5, 0.7, mat.shell, 0.14), -3.1, 1.75, -1));
  const wheel = at(group(at(cyl(0.98, 0.1, mat.brushed), 0, 0, 0), at(cyl(0.3, 0.16, mat.dark), 0, 0.03, 0)), -3.1, 1.32, 0.3);
  const liquid = std('#e8c46a', 0.15, 0, { clearcoat: 1 }), empty = std('#dce9f5', 0.1, 0, { clearcoat: 1 });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, c = at(box(0.13, 0.26, 0.13, i % 3 ? empty : liquid, 0.03), Math.cos(a) * 0.8, 0.16, Math.sin(a) * 0.8); c.rotation.y = -a; wheel.add(c); }
  root.add(wheel);
  const cover = new THREE.Mesh(new THREE.SphereGeometry(1.14, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat.glass); cover.scale.y = 0.62; root.add(at(cover, -3.1, 1.27, 0.3), at(cyl(1.17, 0.05, mat.steel), -3.1, 1.27, 0.3));
  const lens = lamp('#7fb4ff'), arm = at(group(at(cyl(0.07, 0.9, mat.steel), 0, 0, 0), at(box(1.5, 0.12, 0.16, mat.shell, 0.04), 0.7, 0.42, 0), at(cyl(0.025, 0.72, mat.steel, 0.012), 1.38, 0.08, 0)), -4.75, 1.75, 0.55);
  root.add(at(box(0.5, 1.05, 0.5, mat.shell, 0.08), -4.75, 0.82, 0.55), arm);
  const panel = picture(1.5, 0.62, 600, 248, (c, W, H, text = 'ARIA') => { c.fillStyle = '#111629'; c.fillRect(0, 0, W, H); write(c, text, 30, 100, 540, `700 62px ${FONT}`, '#fff'); write(c, t('Kontrollmessung', 'Control run'), 30, 176, 540, `400 44px ${FONT}`, '#aab2d0'); }, true);
  root.add(at(panel, -3.1, 1.95, -0.645), at(new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), lens), -1.85, 1.95, -0.64));

  // Chart wall: the lines are drawn with the real scale of the shown values
  const wall = picture(CHART.w, CHART.h, 1620, 900, (c, W, H, top = 4) => {
    c.fillStyle = '#fcfdff'; c.fillRect(0, 0, W, H); const y = (z) => H / 2 - (z / top) * (H / 2);
    c.fillStyle = '#dff2e7'; c.fillRect(0, y(2), W, y(-2) - y(2));
    const step = Math.max(1, Math.ceil(top / 4));
    for (let v = -Math.floor((top - 0.01) / step) * step; v < top; v += step) { c.fillStyle = v ? '#cfd5e6' : '#8e96b5'; c.fillRect(110, y(v) - 1.5, W, 3); write(c, `${v > 0 ? '+' : ''}${v} SD`, 14, y(v) + 12, 96, `600 32px ${FONT}`, '#555b78'); }
    c.fillStyle = RED; for (const v of [-3, 3]) c.fillRect(110, y(v) - 3, W, 6);
  }, true);
  root.add(at(box(CHART.w + 0.24, CHART.h + 0.24, 0.14, mat.dark, 0.06), CHART.x, CHART.y, -0.63), at(wall, CHART.x, CHART.y, -0.55), at(box(0.5, 0.5, 0.12, mat.brushed, 0.03), CHART.x, 0.5, -0.72), at(box(2, 0.06, 1.1, mat.brushed, 0.025), CHART.x, 0.33, -0.55), at(kit.keyboard(), CHART.x, 0.3, 1.35), at(kit.mouse(), CHART.x + 1.5, 0.31, 1.4));
  // Two bottles with buffer, and the small parts every housing has
  root.add(at(kit.bottle(1.25, '#cfe3ee'), -6.3, 0.3, -1.3), at(kit.bottle(1, '#d9a441'), -5.45, 0.3, -1.45), ...kit.slots(6, 0.7, -2.2, 0.98, 1.355), ...kit.screws([[-4.45, 0.62, 1.352], [-1.75, 0.62, 1.352], [-4.45, 2.35, -0.645], [-1.75, 2.35, -0.645]]), kit.seam(2.7, 0.008, -3.1, 1.08, 1.352));
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), std('#ffffff', 0.28, 0, { clearcoat: 0.9 }), 200);
  balls.castShadow = true; balls.count = 0; balls.frustumCulled = false; balls.setColorAt(0, new THREE.Color('#fff')); root.add(balls);

  // Thermometer for the room, and the signal tower
  const mercury = cyl(0.045, 1, std('#d23c30', 0.3, 0, { clearcoat: 1 })), scale = picture(0.86, 1.5, 430, 750, (c, W, H, text = '') => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); const y = (v) => 690 - (v - 14) * 34;
    c.fillStyle = '#dff2e7'; c.fillRect(196, y(23), 214, y(18) - y(23));
    for (let v = 16; v <= 30; v += 2) { c.fillStyle = '#8e96b5'; c.fillRect(196, y(v) - 1.5, 46, 3); write(c, v, 262, y(v) + 14, 90, `500 40px ${FONT}`, '#555b78'); }
    write(c, text, 150, 74, 270, `700 58px ${FONT}`);
  });
  root.add(at(box(1, 1.64, 0.12, mat.shell, 0.06), -0.95, 1.14, 1.42), at(scale, -0.95, 1.14, 1.485), at(cyl(0.06, 1.3, std('#f4f8ff', 0.05, 0, { transparent: true, opacity: 0.25, depthWrite: false })), -1.21, 1.12, 1.53), mercury, at(ball(0.1, std('#d23c30', 0.3, 0, { clearcoat: 1 })), -1.21, 0.46, 1.53));
  const lights = ['PASS', 'WARNING', 'FAIL'].map((_, i) => { const m = lamp(OFF); root.add(at(cyl(0.34, 0.46, m), 6.1, 1.35 + i * 0.52, 0.5), at(cyl(0.36, 0.05, mat.steel), 6.1, 1.1 + i * 0.52, 0.5)); return m; });
  root.add(at(cyl(0.36, 0.1, mat.steel), 6.1, 2.65, 0.5), at(cyl(0.09, 0.8, mat.brushed), 6.1, 0.7, 0.5), at(cyl(0.5, 0.1, mat.dark), 6.1, 0.35, 0.5));

  const relabel = (top, status, celsius) => { rackText.draw(); panel.draw(status); wall.draw(top); scale.draw(celsius); };
  relabel();
  return { root, vials, wheel, arm, lens, balls, wall, mercury, lights, relabel };
}

export function createScene(host) {
  const stage = createStage(host, { home: VIEWS.all, room: { w: 14.4, d: 5, z: 0.3 } });
  if (!stage) return null;
  const kit = makeKit({ real: stage.fine }), m = buildMachine(kit), dummy = new THREE.Object3D(), color = new THREE.Color(); stage.scene.add(m.root);
  let shown = null, spin = 0, mine = 0;
  stage.tick = (dt) => { if (spin <= 0) return false; m.wheel.rotation.y += dt * spin; return true; };

  /** Puts the balls on the wall. `k` from 0 to 1 lets them appear one after the other, `marked` turns red. */
  function points(k, marked) {
    const { z, top } = shown, n = z.length, size = Math.min(0.095, (CHART.w - 0.5) / n / 1.7);
    m.balls.count = n;
    z.forEach((value, i) => {
      const own = Math.min(Math.max(k * (n + 8) - i, 0) / 8, 1), hit = marked?.has(i);
      dummy.position.set(CHART.x - CHART.w / 2 + 0.45 + ((i + 0.5) * (CHART.w - 0.55)) / n, CHART.y + (value / top) * (CHART.h / 2), -0.42 + (1 - own) * 1.6);
      dummy.scale.setScalar(Math.max(0.0001, size * own * (hit ? 1.35 : 1))); dummy.updateMatrix();
      m.balls.setMatrixAt(i, dummy.matrix); m.balls.setColorAt(i, color.set(hit ? RED : '#2d3a94'));
    });
    m.balls.instanceMatrix.needsUpdate = m.balls.instanceColor.needsUpdate = true;
  }
  const tower = (status) => ['PASS', 'WARNING', 'FAIL'].forEach((s, i) => setLamp(m.lights[i], s === status ? [GREEN, AMBER, RED][i] : OFF, s === status));
  const word = (status) => ({ PASS: t('Freigeben', 'Release'), WARNING: t('Beobachten', 'Watch'), FAIL: t('Stoppen', 'Stop') })[status];
  const heat = (c) => { const h = c == null ? 0.02 : Math.max(0.02, ((c - 14) * 34) / 500); m.mercury.scale.y = h; m.mercury.position.set(-1.21, 0.52 - 0.02 + h / 2, 1.53); m.mercury.visible = c != null; };
  const label = () => m.relabel(shown?.top, shown?.done ? word(shown.status) : t('misst …', 'measuring …'), shown?.temp == null ? '' : `${shown.temp.toLocaleString(t('de-DE', 'en-GB'), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`);
  document.fonts.load(`700 20px ${FONT}`).then(() => { if (shown) label(); else m.relabel(); stage.redraw(); }).catch(() => {});

  return {
    stage,
    relabel() { if (shown) label(); else m.relabel(); stage.redraw(); },
    mark(set) { if (shown?.done) { points(1, set); stage.redraw(); } },
    /** Shows one series: vial, measurement, chart, room temperature, verdict. */
    async show({ z, status, marked, temp = null, level = 0 }, { follow = false, quick = false, onStep = () => {} } = {}) {
      const id = ++mine, gone = () => id !== mine, fly = (v) => follow && stage.fly(v, 1.1, false);
      shown = { z, status, temp, top: Math.max(4, Math.ceil(Math.max(...z.map(Math.abs)) + 0.3)), done: false };
      tower(null); host.dataset.light = ''; heat(temp); label(); points(0); m.vials.forEach((x) => { x.position.y = 0.5; });
      if (!quick) {
        onStep(1); fly(VIEWS.input); if (follow) await stage.wait(1); if (gone()) return;
        const vial = m.vials[level];
        await stage.tween(0.5, (k) => { vial.position.y = 0.5 + k * 0.45; m.arm.rotation.y = -Math.PI * 0.95 * k; }); if (gone()) return;
        await stage.tween(0.4, (k) => { m.arm.position.y = 1.75 - 0.25 * Math.sin(k * Math.PI); }); if (gone()) return;
        onStep(2); fly(VIEWS.convert); spin = 2.4; setLamp(m.lens, '#7fb4ff');
        await stage.tween(0.6, (k) => { vial.position.y = 0.95 - k * 0.45; m.arm.rotation.y = -Math.PI * 0.95 * (1 - k); }); await stage.wait(follow ? 1.4 : 0.4); spin = 0; if (gone()) return;
        onStep(3); fly(VIEWS.rules);
      }
      m.arm.rotation.y = 0;
      await stage.tween(quick ? 0.9 : 2.2, (k) => { if (!gone()) points(k); }, (x) => x); if (gone()) return;
      shown.done = true; points(1, marked); if (follow) { await stage.wait(1.6); if (gone()) return; onStep(4); if (temp != null) { fly(VIEWS.conditions); await stage.wait(2.2); } if (gone()) return; }
      onStep(5); fly(VIEWS.output); tower(status); host.dataset.light = status; host.dataset.balls = m.balls.count; label(); stage.redraw();
    },
  };
}

/** A resting example for the home page. */
export function preview(m) {
  const z = [0.3, -0.6, 0.8, 0.2, -0.9, 0.5, 1.1, -0.2, 1.3, 1.6, 2.2, 2.4, 3.2], o = new THREE.Object3D(), c = new THREE.Color();
  m.relabel(4, 'ARIA', ''); m.mercury.scale.y = 0.55; m.mercury.position.set(-1.21, 0.78, 1.53); m.balls.count = z.length;
  z.forEach((v, i) => { o.position.set(CHART.x - 2.1 + i * 0.38, CHART.y + (v / 4) * 1.5, -0.42); o.scale.setScalar(0.12); o.updateMatrix(); m.balls.setMatrixAt(i, o.matrix); m.balls.setColorAt(i, c.set(i > 9 ? RED : '#2d3a94')); });
  m.balls.instanceMatrix.needsUpdate = m.balls.instanceColor.needsUpdate = true; setLamp(m.lights[2], RED);
}
