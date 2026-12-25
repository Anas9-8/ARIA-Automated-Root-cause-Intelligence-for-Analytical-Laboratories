// Small helpers for all laboratory scenes: real materials, displays with text, and movement that can be stopped.
import { clear, inRoom } from './lab.js';

const GLASS = { t_clear: { opacity: 0.1, roughness: 0.05 }, t_smoke: { opacity: 0.3, roughness: 0.04 }, t_frost: { opacity: 0.62, roughness: 0.4 } };

/** Gives every part its real surface: glass, plastic or metal that mirrors the room. */
export function dress(lab, root) {
  const { T } = lab, made = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const m = o.material, glass = GLASS[m.name];
    if (!made.has(m.name)) made.set(m.name, glass ? clear(new T.MeshPhysicalMaterial({ color: m.color, transparent: true, depthWrite: false, side: T.DoubleSide, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.3, ...glass })) : inRoom(m));
    o.material = made.get(m.name); if (glass) { o.renderOrder = 3; o.castShadow = m.name === 't_frost'; }
  });
  return root;
}

/** Loads the equipment of one project and puts it on the bench. Returns a function that finds a part by its name. */
export async function loadEquipment(lab, file, at = [0, 0.9, 0]) {
  const { T } = lab, root = dress(lab, (await new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder).loadAsync(new URL(`./lab/${file}`, import.meta.url).href)).scene);
  root.position.set(...at); lab.equipment.add(root); root.updateMatrixWorld(true);
  const find = (name) => { const part = root.getObjectByName(name); if (!part) throw new Error(`Part ${name} is missing`); return part; };
  return Object.assign(find, { root });
}

/** Turns an empty rectangle into a display or a sheet of paper. draw(context, width, height) paints on it. */
export function screen(lab, part, width, height, { paper = false } = {}) {
  const { T } = lab, canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.flipY = false;
  part.material = paper ? inRoom(new T.MeshPhysicalMaterial({ map, transparent: true, roughness: 0.9, specularIntensity: 0.15 })) : new T.MeshBasicMaterial({ map, toneMapped: false }); part.castShadow = false;
  return { canvas, update() { map.needsUpdate = true; } };
}

/** Movement for one scene. stop() ends everything that is running; the waiting code then ends quietly. */
export function createMotion(lab) {
  const stopped = Symbol('stopped'); let token = 0;
  const tween = (seconds, step = () => {}) => new Promise((ok, no) => { const mine = token; let t = 0; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; const off = lab.tick((dt) => { if (mine !== token) { off(); no(stopped); return; } t = calm ? 1 : Math.min(1, t + dt / seconds); step(t * t * (3 - 2 * t), t); if (t === 1) { off(); ok(); } }); });
  return { tween, wait: (s) => tween(s), stop() { token++; },
    move(part, to, seconds = 0.8, arc = 0) { const a = part.position.clone(), b = new lab.T.Vector3(...to); return tween(seconds, (e) => { part.position.lerpVectors(a, b, e); part.position.y += Math.sin(Math.PI * e) * arc; }); },
    /** Runs a piece of a scene. True: shown to the end. False: the visitor went somewhere else. */
    async play(work) { token++; try { await work(); return true; } catch (e) { if (e === stopped) return false; throw e; } } };
}
