// The shared 3D stage: camera, light, shadows, materials and simple movements.
// Each project adds its own machine in its own scene.js. Library: three.js (MIT licence).
import * as THREE from './three.js';
import { el } from './site.js';

export { THREE };
const { OrbitControls, RoundedBoxGeometry } = THREE;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // always the same surfaces

/** Draws a small repeating surface: plastic grain, stone speckles, wood, brushed metal or wall tiles. */
const surfaces = {};
function surface(name, size, repeat, paint, colour = false) {
  if (surfaces[name]) return surfaces[name];
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; paint(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat); map.anisotropy = 8; if (colour) map.colorSpace = THREE.SRGBColorSpace;
  return (surfaces[name] = map);
}
const speckle = (c, S, n, r, tones) => { for (let i = 0; i < n; i++) { c.fillStyle = tones[Math.floor(rnd() * tones.length)]; c.beginPath(); c.arc(rnd() * S, rnd() * S, rnd() * r + 0.3, 0, 7); c.fill(); } };
const grain = () => surface('grain', 256, [5, 5], (c, S) => { c.fillStyle = '#808080'; c.fillRect(0, 0, S, S); speckle(c, S, 9000, 1.1, ['#6c6c6c', '#949494', '#777', '#8b8b8b']); });
const streaks = () => surface('streaks', 256, [1, 2], (c, S) => { c.fillStyle = '#8c8c8c'; c.fillRect(0, 0, S, S); for (let i = 0; i < 900; i++) { const g = 105 + rnd() * 90; c.fillStyle = `rgba(${g},${g},${g},.4)`; c.fillRect(0, rnd() * S, S, rnd() * 1.4 + 0.3); } });
const stone = () => surface('stone', 512, [4, 1.4], (c, S) => { c.fillStyle = '#d5d8dc'; c.fillRect(0, 0, S, S); speckle(c, S, 5200, 1.3, ['#c3c7cd', '#e4e6e9', '#b4b9c1', '#dcdfe3', '#9da4ae']); }, true);
const timber = () => surface('timber', 256, [1, 1], (c, S) => { c.fillStyle = '#c1915f'; c.fillRect(0, 0, S, S); for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(${95 + rnd() * 60},${60 + rnd() * 35},30,.16)`; const x = rnd() * S; c.fillRect(x, 0, rnd() * 3 + 0.5, S); } }, true);
const tiles = () => surface('tiles', 512, [9, 4], (c, S) => { c.fillStyle = '#cdd2d9'; c.fillRect(0, 0, S, S); for (const x of [0, 1]) for (const y of [0, 1]) { const g = 243 + rnd() * 8; c.fillStyle = `rgb(${g},${g + 2},${g + 4})`; c.fillRect(x * 256 + 3, y * 256 + 3, 250, 250); } }, true);

/** The light of a laboratory for reflections: a window on the left, ceiling panels, darker floor. */
function labLight() {
  const room = new THREE.Scene(), add = (w, h, d, x, y, z, color, power = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); room.add(m); };
  add(24, 12, 24, 0, 4, 0, '#c4cad2', 0.8); add(23, 0.2, 23, 0, -1.8, 0, '#8d9095', 0.6);
  for (const x of [-5, 0, 5]) add(1.5, 0.1, 13, x, 9.6, 0, '#ffffff', 9);
  for (const z of [-5, 0.2, 5.4]) add(0.1, 5.4, 4.3, -11.6, 4.6, z, '#dcebff', 7);
  add(0.1, 6, 9, 11.6, 3, 1, '#fff3e2', 1.2); add(8, 3.4, 0.1, 2, 4, 11.6, '#ffffff', 1.6);
  return room;
}
const still = matchMedia('(prefers-reduced-motion: reduce)');
export const FONT = 'Archivo, system-ui, sans-serif';
export const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/** Materials and shapes that all machines are made of. */
export function makeKit({ real = true } = {}) {
  const std = (color, roughness, metalness = 0, { bumpMap, bumpScale, ...more } = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...more, ...(real && bumpMap ? { bumpMap, bumpScale } : {}) });
  const mat = {
    shell: std('#e3e4e3', 0.46, 0, { bumpMap: grain(), bumpScale: 0.35 }), grey: std('#b9bdc3', 0.5, 0, { bumpMap: grain(), bumpScale: 0.35 }),
    dark: std('#1d1f25', 0.44, 0, { bumpMap: grain(), bumpScale: 0.45 }), blue: std('#24418c', 0.42, 0, { bumpMap: grain(), bumpScale: 0.3 }),
    steel: std('#d6d8da', 0.2, 1), brushed: std('#b4b7bb', 0.62, 1, { roughnessMap: streaks(), bumpMap: streaks(), bumpScale: 0.12 }), rubber: std('#1f2023', 0.86, 0, { bumpMap: grain(), bumpScale: 0.8 }),
    bench: std('#ffffff', 0.3, 0, { map: stone(), clearcoat: 0.25, clearcoatRoughness: 0.2 }), paper: std('#f8f7f2', 0.94),
    green: std('#1f8656', 0.4, 0, { bumpMap: grain(), bumpScale: 0.3 }), amber: std('#dd8f14', 0.4, 0, { bumpMap: grain(), bumpScale: 0.3 }), red: std('#b92d24', 0.4, 0, { bumpMap: grain(), bumpScale: 0.3 }),
    wood: std('#ffffff', 0.55, 0, { map: timber(), clearcoat: 0.3 }), screw: std('#8d9095', 0.35, 1),
    glass: real ? std('#ffffff', 0.03, 0, { transmission: 1, thickness: 0.06, ior: 1.5 }) : std('#eef5ff', 0.05, 0, { transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false }),
  };
  const shadow = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; return mesh; };
  const at = (mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); return mesh; };
  return {
    mat, std, at, real,
    box: (w, h, d, material, r = 0.05) => shadow(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), material)),
    cyl: (r, h, material, r2 = r, seg = 40) => shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, seg), material)),
    ball: (r, material) => shadow(new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), material)),
    /** Small real-life details, so a housing does not look like a plain box. */
    screws: (points) => points.map(([x, y, z]) => { const s = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 20), mat.screw)); s.rotation.x = Math.PI / 2; return at(s, x, y, z); }),
    slots: (n, w, x, y, z, dy = 0.07) => Array.from({ length: n }, (_, i) => at(new THREE.Mesh(new RoundedBoxGeometry(w, 0.022, 0.02, 2, 0.008), mat.dark), x, y - i * dy, z)),
    seam: (w, h, x, y, z) => at(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.004), std('#8f9296', 0.8)), x, y, z),
    keyboard() {
      const g = new THREE.Group(), keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.112, 0.05, 0.112, 2, 0.018), std('#33363c', 0.6), 60), d = new THREE.Object3D();
      for (let i = 0; i < 60; i++) { d.position.set(-0.98 + (i % 15) * 0.14, 0.095, -0.22 + Math.floor(i / 15) * 0.14); d.updateMatrix(); keys.setMatrixAt(i, d.matrix); }
      keys.castShadow = keys.receiveShadow = true; g.add(at(shadow(new THREE.Mesh(new RoundedBoxGeometry(2.22, 0.08, 0.66, 3, 0.03), mat.dark)), 0, 0.04, 0), keys, at(shadow(new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.05, 0.1, 2, 0.018), std('#33363c', 0.6))), 0, 0.09, 0.27)); return g;
    },
    mouse() { const m = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 20), mat.dark)); m.scale.set(0.72, 0.45, 1.15); return at(m, 0, 0.05, 0); },
    /** A laboratory bottle with a blue screw cap, turned like real glass. */
    bottle(h, color) {
      const r = h * 0.27, pts = [[0, 0], [r * 0.94, 0], [r, 0.03], [r, h * 0.6], [r * 0.86, h * 0.7], [r * 0.45, h * 0.8], [r * 0.43, h * 0.9]].map((p) => new THREE.Vector2(...p));
      const fill = [[0, 0.02], [r * 0.93, 0.02], [r * 0.93, h * 0.42], [0, h * 0.42]].map((p) => new THREE.Vector2(...p));
      const g = new THREE.Group(); g.add(shadow(new THREE.Mesh(new THREE.LatheGeometry(pts, 48), mat.glass)), shadow(new THREE.Mesh(new THREE.LatheGeometry(fill, 48), std(color, 0.12, 0, { clearcoat: 1 }))), at(shadow(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, h * 0.14, 40), mat.blue)), 0, h * 0.94, 0)); return g;
    },
    /** A computer screen with a thin frame, foot and arm. `picture` is placed in front. */
    monitor(w, h, picture) {
      const g = new THREE.Group(), back = shadow(new THREE.Mesh(new RoundedBoxGeometry(w * 0.7, h * 0.7, 0.16, 3, 0.07), mat.dark)), pole = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.26, 1.5, 0.07, 3, 0.03), mat.brushed)), foot = shadow(new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.05, 0.8, 3, 0.02), mat.brushed));
      g.add(at(shadow(new THREE.Mesh(new RoundedBoxGeometry(w + 0.11, h + 0.13, 0.07, 3, 0.03), mat.dark)), 0, -0.01, -0.045), at(back, 0, 0, -0.14), picture, at(pole, 0, -h / 2 - 0.3, -0.24), at(foot, 0, -h / 2 - 1.03, -0.16)); return g;
    },
    lamp: (color = '#9aa1b5') => std(color, 0.3, 0, { emissive: color, emissiveIntensity: 0, clearcoat: 1 }),
    group: (...items) => { const g = new THREE.Group(); g.add(...items); return g; },
    /** A flat picture that is drawn with normal canvas commands. Call draw() again to change it. */
    picture(w, h, px, py, paint, glow = false) {
      const canvas = document.createElement('canvas'); canvas.width = px; canvas.height = py;
      const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const material = glow ? new THREE.MeshBasicMaterial({ map, toneMapped: false }) : new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); mesh.receiveShadow = !glow;
      mesh.draw = (...args) => { const c = canvas.getContext('2d'); c.clearRect(0, 0, px, py); paint(c, px, py, ...args); map.needsUpdate = true; };
      return mesh;
    },
  };
}
/** Joins all resting parts that share a material. A whole machine then needs few drawing steps, important for phones. */
export function join(root) {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), byMaterial = new Map();
  root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.draw && !o.material.map) byMaterial.set(o.material, [...(byMaterial.get(o.material) ?? []), o]); });
  for (const [material, parts] of byMaterial) {
    const shapes = parts.map((o) => { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld)); return g; });
    const mesh = new THREE.Mesh(THREE.mergeGeometries(shapes), material); mesh.castShadow = parts[0].castShadow; mesh.receiveShadow = true;
    parts.forEach((o) => o.removeFromParent()); root.add(mesh);
  }
}
export function setLamp(material, color, on = true) { material.color.set(color); material.emissive.set(color); material.emissiveIntensity = on ? 0.9 : 0; }
/** Writes text that never leaves its box: it is shortened with … if needed. */
export function write(c, text, x, y, max, font, color = '#171b34') {
  c.font = font; c.fillStyle = color; let s = String(text);
  const wide = c.measureText(s).width, size = Number(/([\d.]+)px/.exec(font)[1]);
  if (wide > max) c.font = font.replace(/[\d.]+px/, `${Math.max(size * 0.78, (size * max) / wide)}px`);   // a little smaller first
  if (c.measureText(s).width > max) { while (s && c.measureText(`${s}…`).width > max) s = s.slice(0, -1); s += '…'; }
  c.fillText(s, x, y);
}

/** The room around the machine: tiled wall, shelf, floor, and a bench with drawers below the worktop. */
function labRoom({ w, d, z = 0.3 }) {
  const kit = makeKit({ real: false }), { mat, box, at, std } = kit, g = new THREE.Group(), plain = (pw, ph, m) => { const x = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), m); x.receiveShadow = true; return x; };
  const wall = at(plain(60, 26, std('#ffffff', 0.35, 0, { map: tiles() })), 0, 6, -6.4), floor = at(plain(60, 40, std('#8d949d', 0.42)), 0, -5.4, 6); floor.rotation.x = -Math.PI / 2; g.add(wall, floor);
  // cabinets
  const n = 5, cw = (w - 0.5) / n; g.add(at(box(w - 0.3, 4.6, d - 0.7, mat.grey, 0.03), 0, -2.42, z - 0.1), at(box(w - 0.6, 0.7, d - 1, mat.dark, 0.02), 0, -5.05, z - 0.1));
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.25 + cw * (i + 0.5), f = z + d / 2 - 0.43; for (const [y, h] of i % 2 ? [[-0.72, 1.05], [-2.95, 3.3]] : [[-0.72, 1.05], [-1.86, 1.1], [-3.55, 2.1]]) { g.add(at(box(cw - 0.06, h, 0.09, mat.shell, 0.025), x, y, f), at(box(cw * 0.36, 0.05, 0.05, mat.steel, 0.02), x, y + h / 2 - 0.2, f + 0.12)); } }
  // shelf on the wall with bottles and boxes
  g.add(at(box(13, 0.14, 1.3, mat.shell, 0.03), 1, 5.7, -5.6));
  const tones = ['#c9782a', '#3f6fae', '#d9c25a', '#8d3f3a', '#4c8f6d'];
  for (let i = 0; i < 11; i++) { const x = -4.7 + i * 1.12; if (i % 4 === 3) g.add(at(box(0.85, 0.7 + (i % 3) * 0.2, 0.8, i % 2 ? mat.blue : mat.paper, 0.03), x, 6.2, -5.6)); else g.add(at(kit.bottle(1.1 + (i % 3) * 0.25, tones[i % 5]), x, 5.77, -5.6)); }
  return g;
}

/** Works like a camera with a long exposure: while nothing moves, it averages many slightly different pictures.
 *  That gives soft shadows, smooth edges and a little depth of field, at no cost while something moves. */
function createFilm(renderer, scene, camera, controls, lights) {
  const N = 56, target = (samples) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
  const shot = target(4), sum = target(0), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vertexShader = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const add = new THREE.ShaderMaterial({ uniforms: { map: { value: shot.texture }, k: { value: 1 } }, vertexShader, fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 u; void main(){ gl_FragColor = vec4(min(texture2D(map, u).rgb, vec3(12.)), k); }', transparent: true, depthTest: false, depthWrite: false });
  const show = new THREE.ShaderMaterial({ uniforms: { map: { value: sum.texture } }, vertexShader, fragmentShader: 'uniform sampler2D map; varying vec2 u; void main(){ vec2 d = u - .5; gl_FragColor = vec4(texture2D(map, u).rgb * (1. - .28 * dot(d, d)), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), add), page = new THREE.Scene(); quad.frustumCulled = false; page.add(quad);
  const rest = lights.map((l) => l.position.clone()), size = new THREE.Vector2(), eye = new THREE.Vector3(), turn = camera.quaternion.clone(), right = new THREE.Vector3(), up = new THREE.Vector3(); let n = 0;
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  function expose() {
    const auto = renderer.autoClear;
    renderer.setRenderTarget(shot); renderer.render(scene, camera);
    renderer.autoClear = false; quad.material = add; add.uniforms.k.value = 1 / ++n; renderer.setRenderTarget(sum); renderer.render(page, flat);
    quad.material = show; renderer.setRenderTarget(null); renderer.render(page, flat); renderer.autoClear = auto;
  }
  return {
    resize() { renderer.getDrawingBufferSize(size); shot.setSize(size.x, size.y); sum.setSize(size.x, size.y); n = 0; },
    live() { n = 0; lights.forEach((l, i) => l.position.copy(rest[i])); expose(); },
    refine() {
      if (n >= N) return;
      const i = n, a = halton(i, 2) * 6.2832, r = Math.sqrt(halton(i, 3)), b = halton(i, 5) * 6.2832, s = Math.sqrt(halton(i, 7));
      lights[0].position.copy(rest[0]).add(eye.set(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5, Math.sin(a) * r * -1.5));
      lights[1].position.set(Math.cos(b) * s * 11, 13 * Math.sqrt(1 - s * s * 0.8), Math.sin(b) * s * 11);
      eye.copy(camera.position); turn.copy(camera.quaternion);
      const far = eye.distanceTo(controls.target), lens = far * 0.0035 * Math.sqrt(halton(i, 11)), c = halton(i, 13) * 6.2832;
      camera.updateMatrixWorld(); right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      camera.position.addScaledVector(right, Math.cos(c) * lens).addScaledVector(up, Math.sin(c) * lens); camera.lookAt(controls.target);
      renderer.getDrawingBufferSize(size); camera.setViewOffset(size.x, size.y, halton(i, 2) - 0.5, halton(i, 3) - 0.5, size.x, size.y);
      expose();
      camera.clearViewOffset(); camera.position.copy(eye); camera.quaternion.copy(turn); camera.updateMatrixWorld(); lights.forEach((l, j) => l.position.copy(rest[j]));
    },
  };
}

/** Creates the stage inside `host`. Returns null if the device has no 3D, the page then stays usable without it. */
export function createStage(host, { home, light = [-7, 10, 6], reach = 9, room = null } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' }); } catch { host.classList.add('no3d'); return null; }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.5, 120);
  // Computers without a graphics chip draw everything with the processor. They get a simpler picture without shadows.
  const info = renderer.getContext().getExtension('WEBGL_debug_renderer_info');
  const slow = /swiftshader|llvmpipe|basic render/i.test(info ? renderer.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL) : '') && !location.search.includes('quality=high');
  renderer.shadowMap.enabled = !slow; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02;
  const canvas = renderer.domElement; canvas.setAttribute('aria-hidden', 'true');
  const pins = el('div', { class: 'pins' }); host.prepend(canvas, pins);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(labLight(), 0.02).texture; scene.environmentIntensity = 0.75; pmrem.dispose(); scene.background = new THREE.Color('#dfe4ea');
  const sun = new THREE.DirectionalLight('#fff4e4', 2.1); sun.position.set(...light); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 40 });
  // Light from the whole ceiling. While the picture rests, both lights wander, which gives soft shadows like in a real room.
  const sky = new THREE.DirectionalLight('#eef4ff', 0.9); sky.position.set(1, 12, 3); sky.castShadow = true; sky.shadow.mapSize.set(1024, 1024); sky.shadow.radius = 6; sky.shadow.bias = -0.0006; sky.shadow.normalBias = 0.05;
  Object.assign(sky.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 40 });
  scene.add(sun, sky);
  if (room && !slow) scene.add(labRoom(room));

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enableZoom: false, enablePan: false, minPolarAngle: 0.35, maxPolarAngle: 1.45 });
  canvas.style.touchAction = 'pan-y';               // a finger can still scroll the page up and down
  let dirty = true, visible = true, touched = false, current = home, tweens = [], labels = [], last = 0, flight = 0, rest = 0;
  controls.addEventListener('change', () => { dirty = true; });
  controls.addEventListener('start', () => { touched = true; flight++; });

  /** Camera place for a view: { target:[x,y,z], from:[x,y,z] direction, w, h } so that w × h always fits the window. */
  function place(view) {
    const target = new THREE.Vector3(...view.target), dir = new THREE.Vector3(...view.from).normalize();
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return { target, position: target.clone().addScaledVector(dir, Math.max(view.h / 2 / tan, view.w / 2 / tan / camera.aspect)) };
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = host; if (!w || !h) return;
    renderer.setPixelRatio(slow ? 0.5 : Math.min(devicePixelRatio, 1.75)); renderer.setSize(w, h, false); film?.resize();
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (!touched) { const p = place(current); camera.position.copy(p.position); controls.target.copy(p.target); }
    dirty = true;
  }
  const v = new THREE.Vector3();
  function placeLabels() {
    const w = host.clientWidth, h = host.clientHeight;
    for (const { node, point } of labels) {
      point.isObject3D ? point.getWorldPosition(v) : v.copy(point); v.project(camera);
      node.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * w}px,${((1 - v.y) / 2) * h}px)`;
      node.style.visibility = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? 'visible' : 'hidden';
    }
  }
  const film = slow ? null : createFilm(renderer, scene, camera, controls, [sun, sky]);
  const api = {
    scene, camera, controls, host, canvas, fine: !slow && innerWidth > 860,      // fine: real refraction in glass, too slow for phones
    redraw: () => { dirty = true; },
    /** Moves something: step(0…1) is called for every picture. With "reduced motion" it jumps to the end. */
    tween: (seconds, step, curve = ease) => new Promise((done) => {
      if (still.matches || !seconds) { step(1); dirty = true; done(); return; }
      tweens.push({ t: 0, seconds, step, curve, done });
    }),
    wait: (seconds) => api.tween(seconds, () => {}),
    /** Flies the camera to a view. Stops at once when the visitor takes over with the mouse. */
    fly(view, seconds = 1.3, force = true) {
      if (!force && touched) return Promise.resolve();
      touched = false; current = view; const mine = ++flight, end = place(view), p0 = camera.position.clone(), t0 = controls.target.clone();
      return api.tween(seconds, (k) => { if (mine !== flight) return; camera.position.lerpVectors(p0, end.position, k); controls.target.lerpVectors(t0, end.target, k); });
    },
    label(point, className = '') { const node = el('div', { class: `pin ${className}` }); pins.append(node); labels.push({ node, point: Array.isArray(point) ? new THREE.Vector3(...point) : point }); dirty = true; return node; },
    /** Calls fn(object) when something in `objects` is clicked, not dragged. */
    pick(objects, fn, hover) {
      const ray = new THREE.Raycaster(), p = new THREE.Vector2(); let down = null;
      const hit = (e) => { const r = canvas.getBoundingClientRect(); p.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); ray.setFromCamera(p, camera);
        let o = ray.intersectObjects(objects, true)[0]?.object; while (o && !objects.includes(o)) o = o.parent; return o; };
      canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
      canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const o = hit(e); if (o) fn(o); } down = null; });
      canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) { const o = hit(e); canvas.style.cursor = o ? 'pointer' : 'grab'; hover?.(o); } });
    },
    tick: null,                                     // optional: called for every picture with the passed seconds, returns true while something moves
  };
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.2); last = now;
    if (!visible) return;
    if (tweens.length) {
      dirty = true; const running = tweens; tweens = [];
      for (const tw of running) { tw.t += dt; const k = Math.min(tw.t / tw.seconds, 1); tw.step(tw.curve(k)); if (k < 1) tweens.push(tw); else tw.done(); }
    }
    if (!still.matches && api.tick?.(dt)) dirty = true;
    controls.update();
    if (dirty) { dirty = false; rest = 0; film ? film.live() : renderer.render(scene, camera); placeLabels(); }
    else if (film && ++rest > 6) film.refine();
  }
  new ResizeObserver(resize).observe(host); resize();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }).observe(host);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); host.classList.add('no3d'); });
  canvas.addEventListener('webglcontextrestored', () => { host.classList.remove('no3d'); dirty = true; });
  requestAnimationFrame(frame);
  return api;
}

/** Connects the list of steps under the stage with the camera. The first button shows everything. */
export function connectSteps(stage, list, views) {
  const buttons = [...list.querySelectorAll('button')];
  buttons.forEach((b, i) => b.addEventListener('click', () => { mark(i); stage?.fly(views[i]); }));
  const mark = (i) => buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
  return mark;
}
