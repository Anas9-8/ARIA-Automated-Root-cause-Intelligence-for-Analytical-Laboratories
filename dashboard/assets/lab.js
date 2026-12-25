// The room of one project. Every room was built and lit in Blender; daylight, city light, ceiling lamps and accent lamps were calculated separately.
// Here the four layers are added together with the strength and colour the visitor chooses, so walls, benches and reflections all follow.
import * as T from './three.js';
import { createPhoto } from './photo.js';

const GROUPS = ['sun', 'city', 'ceiling', 'accent'], EVENING = GROUPS.slice(1);   // the evening is loaded first, the day only when somebody asks for it
const ROOM = { min: new T.Vector3(), max: new T.Vector3(), eye: new T.Vector3(0, 1.25, 0) };
/** sun: 0 is evening, 1 is day. city: how much light the city throws into the room. The others: strength of the lamps. */
export const MOODS = { abend: { sun: 0, city: 0.35, ceiling: 0.15, accent: 0.95 }, nacht: { sun: 0, city: 0.5, ceiling: 0, accent: 0.25 }, tag: { sun: 1, city: 0, ceiling: 0.2, accent: 0.25 } };
// Film look: the neutral AgX curve plus a little more contrast and colour, like a photograph
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/, `vec3 CustomToneMapping( vec3 color ) {
  color = AgXToneMapping( color ); vec3 c = pow(max(color, 0.0), vec3(1.0 / 2.2)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.55); float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(grey), c, 1.28); return pow(clamp(c, 0.0, 1.0), vec3(2.2)); }`);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const NOTHING = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); NOTHING.needsUpdate = true;
/** Adds the light pictures on the graphics card. The files store the square root, so dark areas keep their detail. */
function createMixer(renderer, scale, size) {
  const target = new T.WebGLRenderTarget(size[0], size[1], { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false });
  const uniforms = Object.fromEntries(GROUPS.flatMap((g) => [[g, { value: NOTHING }], [`${g}Tint`, { value: new T.Color() }]]));
  const material = new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D ${GROUPS}; uniform vec3 ${GROUPS.map((g) => `${g}Tint`)};
      vec3 light(sampler2D map) { vec3 c = texture2D(map, vUv).rgb; return c * c; }
      void main() { gl_FragColor = vec4(${GROUPS.map((g) => `light(${g}) * ${scale[g].toFixed(4)} * ${g}Tint`).join(' + ')}, 1.0); }` });
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  return { texture: target.texture, use(maps) { for (const [g, map] of Object.entries(maps)) uniforms[g].value = map; },
    mix(tint) { for (const g of GROUPS) uniforms[`${g}Tint`].value.copy(tint[g]); const tone = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.toneMapping = tone; } };
}

/** The city outside: evening and day photograph of the same place, only the part that the windows show. */
function createCity(part) {
  const uniforms = { night: { value: NOTHING }, day: { value: NOTHING }, at: { value: new T.Vector4(part.left, part.right, part.top, part.low) }, nightPower: { value: 0 }, dayPower: { value: 0 } };
  const city = new T.Mesh(new T.SphereGeometry(30, 48, 24), new T.ShaderMaterial({ uniforms, side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 dir; uniform sampler2D night, day; uniform vec4 at; uniform float nightPower, dayPower; void main() { vec3 d = normalize(dir); float u = atan(d.z, d.x) * 0.15915494 + 0.5, middle = 0.5 * (at.x + at.y); u -= floor(u - middle + 0.5);
      vec2 p = clamp(vec2((u - at.x) / (at.y - at.x), 1.0 - (acos(clamp(d.y, -1.0, 1.0)) * 0.31830989 - at.z) / (at.w - at.z)), 0.001, 0.999); gl_FragColor = vec4(texture2D(night, p).rgb * nightPower + texture2D(day, p).rgb * dayPower, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  city.frustumCulled = false; city.renderOrder = -10; return city;
}

/** Close-ups look like a photograph: the room behind the equipment is drawn smaller and softly blurred, the equipment stays sharp. */
function createBlur(renderer) {
  const options = { type: T.HalfFloatType, generateMipmaps: false }, a = new T.WebGLRenderTarget(4, 4, { ...options, samples: 4 }), b = new T.WebGLRenderTarget(4, 4, { ...options, depthBuffer: false });
  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', base = { vertexShader, depthTest: false, depthWrite: false };
  const soften = new T.ShaderMaterial({ ...base, uniforms: { map: { value: a.texture }, reach: { value: new T.Vector2() } }, toneMapped: false,
    // 40 points on a golden spiral: round, bright spots as a camera lens makes them
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform vec2 reach; void main() { vec3 sum = vec3(0.0); float n = 0.0; for (int i = 0; i < 40; i++) { float r = sqrt((float(i) + 0.5) / 40.0), t = float(i) * 2.39996; vec3 c = min(texture2D(map, vUv + reach * r * vec2(cos(t), sin(t))).rgb, vec3(6.0)); float w = 1.0 + dot(c, vec3(0.3)); sum += c * w; n += w; } gl_FragColor = vec4(sum / n, 1.0); }` });
  const show = new T.ShaderMaterial({ ...base, uniforms: { map: { value: b.texture }, px: { value: new T.Vector2() } }, fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform vec2 px; void main() { vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(map, vUv + px * vec2(x, y)).rgb; gl_FragColor = vec4(c / 9.0, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), soften), flat = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new T.Vector2(); flat.add(quad);
  return (scene, camera, room, city, equipment, amount) => {
    renderer.getDrawingBufferSize(size); const w = Math.ceil(size.x / 2), h = Math.ceil(size.y / 2); if (a.width !== w || a.height !== h) { a.setSize(w, h); b.setSize(w, h); }
    equipment.visible = false; renderer.setRenderTarget(a); renderer.render(scene, camera); equipment.visible = true;
    soften.uniforms.reach.value.set((amount * h) / w, amount); quad.material = soften; renderer.setRenderTarget(b); renderer.render(flat, eye);
    show.uniforms.px.value.set(0.7 / w, 0.7 / h); quad.material = show; renderer.setRenderTarget(null); renderer.render(flat, eye);
    city.visible = room.visible = false; renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, camera); renderer.autoClear = true; city.visible = room.visible = true;
  };
}

const shared = { sky: { value: 1 }, spark: { value: 1 }, fill: 1 };   // how much soft room light and how much direct shine the equipment gets. fill: see mix()
const bright = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** The mirror picture was taken in the middle of the room. This bends it, so the floor shows the window where it really is. */
function boxReflection(shader, withLightMap) {
  Object.assign(shader.uniforms, { roomMin: { value: ROOM.min }, roomMax: { value: ROOM.max }, roomEye: { value: ROOM.eye }, sky: shared.sky, spark: shared.spark });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 inRoom = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ninRoom = instanceMatrix * inRoom;\n#endif\nvRoom = (modelMatrix * inRoom).xyz;');
  const pars = T.ShaderChunk.envmap_physical_pars_fragment.replace(/reflectVec = transformDirectionByInverseViewMatrix\( reflectVec, viewMatrix \);/, `$&
    vec3 toWall = max((roomMax - vRoom) / reflectVec, (roomMin - vRoom) / reflectVec); reflectVec = vRoom + reflectVec * max(min(min(toWall.x, toWall.y), toWall.z), 0.0) - roomEye;`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom; uniform vec3 roomMin, roomMax, roomEye; uniform float sky, spark;').replace('#include <envmap_physical_pars_fragment>', pars);
  // The light of the room itself is already in its light pictures. The lamps below only shine on the equipment.
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps.replace(/irradiance \+= getIBLIrradiance\( geometryNormal \);/, withLightMap ? '' : 'irradiance += sky * getIBLIrradiance( geometryNormal );'))
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular *= ${withLightMap ? '0.0' : 'spark'};${withLightMap ? '\nreflectedLight.directDiffuse = vec3(0.0);' : ''}\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect *= ${withLightMap ? '0.0' : 'spark'};\n#endif`);
}
/** For equipment: reflections of this room, bent to the right place. */
export const inRoom = (material) => { material.onBeforeCompile = (s) => boxReflection(s, false); return material; };
/** Clear plastic and glass: almost invisible in the middle, bright and dense at the edge, as in reality. */
export const clear = (material, edge = 0.9) => { material.onBeforeCompile = (s) => { boxReflection(s, false); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = max(0.0, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))); diffuseColor.a = mix(diffuseColor.a, ${edge.toFixed(2)}, pow(rim, 2.2)); outgoingLight *= mix(1.0, 0.55, pow(rim, 1.5));\n#include <opaque_fragment>`); }; material.customProgramCacheKey = () => `clear${edge}`; return material; };

export async function createLab(holder, { room, start = { from: [0.5, 1.5, 2.95], to: [0, 1.2, 0] }, onProgress = () => {} }) {
  const base = new URL(`./rooms/${room}/`, import.meta.url), canvas = holder.querySelector('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.CustomToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.02, 60);
  const controls = new T.OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.7, zoomSpeed: 0.8, enablePan: false, minDistance: 0.1, maxDistance: 3.7, minPolarAngle: 0.25, maxPolarAngle: 1.7 });
  camera.position.set(...start.from); controls.target.set(...start.to);

  let done = 0; const files = 9, count = (x) => { onProgress(++done / files); return x; };
  const picture = async (name) => { const t = await new T.TextureLoader().loadAsync(new URL(name, base).href); t.flipY = !name.startsWith('light');   // 3D files count the height of a picture from the top
    t.generateMipmaps = false; t.minFilter = T.LinearFilter; if (/^(night|day)/.test(name)) t.colorSpace = T.SRGBColorSpace; return count(t); };
  const small = matchMedia('(max-width: 900px), (pointer: coarse)').matches ? '_small' : '', load = async (kind, groups, end = '') => Object.fromEntries(await Promise.all(groups.map(async (g) => [g, await picture(`${kind}_${g}${end}.webp`)])));
  const [info, lights, panos, night, glb] = await Promise.all([
    fetch(new URL('light.json', base)).then((r) => { if (!r.ok) throw new Error('light.json'); return r.json(); }).then(count), load('light', EVENING, small), load('pano', EVENING), picture(`night${small}.webp`),
    new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder).loadAsync(new URL('room.glb', base).href).then(count)]);
  ROOM.min.fromArray(info.min); ROOM.max.fromArray(info.max); if (info.eye) ROOM.eye.fromArray(info.eye);   // where the mirror picture was taken
  renderer.toneMappingExposure *= info.exposure ?? 1;   // white rooms need a longer exposure than dark wood
  const inside = !info.outside; if (info.reach) { controls.maxDistance = info.reach; camera.far = 160; }      // the building of the start page is seen from outside
  const side = small ? info.size / 2 : info.size, walls = createMixer(renderer, info.light, [side, side]), mirror = createMixer(renderer, info.pano, [info.pano.width, info.pano.width / 2]); walls.use(lights); mirror.use(panos);
  mirror.texture.mapping = T.EquirectangularReflectionMapping; walls.texture.channel = 1;
  const city = createCity(info.view), glass = city.material.uniforms; glass.night.value = night; scene.add(city);
  const pmrem = new T.PMREMGenerator(renderer); let reflections = null, day = null;
  /** Light and view of the day arrive the first time somebody wants them. */
  const wake = () => { day ??= Promise.all([load('light', ['sun'], small), load('pano', ['sun']), picture(`day${small}.webp`)]).then(([a, b, c]) => { walls.use(a); mirror.use(b); glass.day.value = c; day.ready = true; mixed = ''; }).catch((e) => { console.warn('No daylight:', e); state.sun = 0; day = null; }); };

  const lamps = [];
  glb.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material; o.matrixAutoUpdate = false; o.updateMatrix();
    m.lightMap = walls.texture; m.lightMapIntensity = Math.PI; m.onBeforeCompile = (s) => boxReflection(s, true);
    for (const map of [m.map, m.normalMap, m.roughnessMap]) if (map) map.anisotropy = 8;
    if (m.name.startsWith('grass')) m.lightMapIntensity *= 1.5;                                               // light also shines through leaves
    if (m.transparent) { m.transparent = false; m.alphaTest = 0.5; }
    if (m.name === 'panel' || m.name.startsWith('strip')) { m.emissive = new T.Color(1, 1, 1); lamps.push(m); }
    if (m.name.startsWith('led_')) { m.emissive = m.color.clone(); m.emissiveIntensity = 2.2; }
  });
  scene.add(glb.scene);

  // The sun again as a real light, only for the equipment and its shadow on the bench
  const sun = new T.DirectionalLight(0xffffff, 0); const SUN = new T.Vector3(...info.sun).normalize(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; sun.shadow.bias = -0.0002; sun.target.position.set(0, 0.9, 0); scene.add(sun, sun.target);
  const lamp = new T.DirectionalLight(0xffffff, 0); lamp.position.set(0.3, 3, 1.1); lamp.target.position.set(0, 0.9, 0); scene.add(lamp, lamp.target);
  const shade = new T.Mesh(new T.PlaneGeometry(3.18, 0.98), new T.ShadowMaterial({ opacity: 0.4 })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.9006; shade.receiveShadow = true; shade.visible = inside;
  const equipment = new T.Group(); equipment.add(shade); scene.add(equipment); const blurred = createBlur(renderer);

  const state = { ...MOODS.abend, ...info.mood, colour: info.colour ?? '#ffffff' }, shown = { sun: 0, city: 0, ceiling: 0, accent: 0, colour: new T.Color(state.colour) };
  let mixed = '';
  function mix() {
    const dark = Math.max(0, 1 - shown.sun * 1.6), dusk = new T.Color(1, 0.8, 0.58).lerp(new T.Color(1, 1, 1), Math.min(1, shown.sun * 1.3));   // low sun is warm
    const tint = { sun: dusk.clone().multiplyScalar(shown.sun), city: new T.Color(1, 1, 1).multiplyScalar(dark * shown.city), ceiling: new T.Color(1, 1, 1).multiplyScalar(shown.ceiling), accent: shown.colour.clone().multiplyScalar(shown.accent) };
    const key = GROUPS.map((g) => tint[g].toArray().map((v) => v.toFixed(3))).join(); if (key === mixed) return; mixed = key;
    walls.mix(tint); mirror.mix(tint);
    // The mirror picture does not know lamps that are hidden behind a shelf. So the equipment gets as much light as was calculated for the bench it stands on.
    if (info.desk) { const all = (of) => GROUPS.reduce((s, g) => s + of[g] * bright(tint[g]), 0); shared.fill = shared.sky.value = all(info.desk.bench) / Math.max(1e-4, all(info.desk.mirror)); }
    const next = pmrem.fromEquirectangular(mirror.texture); scene.environment = next.texture; reflections?.dispose(); reflections = next;
    glass.nightPower.value = (info.night ?? 1.9) * dark; glass.dayPower.value = (info.day ?? 2.1) / (info.exposure ?? 1) * Math.min(1, shown.sun); sun.color.copy(dusk); sun.intensity = 2.6 * shown.sun; lamp.intensity = 0.5 * shown.ceiling + 0.12 * shown.accent; shade.material.opacity = 0.16 + 0.36 * Math.min(1, shown.sun);
    for (const m of lamps) { const isPanel = m.name === 'panel'; m.emissive.copy(isPanel ? tint.ceiling : tint.accent); m.emissiveIntensity = isPanel ? 6 : 3; if (m.name === 'strip_sign') { const day = Math.min(1, shown.sun); m.color.setScalar(1 - 0.96 * day); m.emissive.multiplyScalar(1 - day); } }   // letters on a roof glow at night and are dark by day
  }

  // Camera flights: closer to where something happens
  let flight = null; const at = new T.Vector3(), to = new T.Vector3(), shift = new T.Vector2(), goal = new T.Vector2();
  let wide = 0; const lens = () => (holder.clientWidth / holder.clientHeight < 1.2 ? (wide ? 74 : 58) : wide || 42);   // angle of view: some overviews and every phone need a wider lens
  function focus(from, target, seconds = 1.4) {
    return new Promise((ready) => { flight?.ready(); flight = { a: camera.position.clone(), b: new T.Vector3(...from), c: controls.target.clone(), d: new T.Vector3(...target), t: 0, seconds: calm.matches ? 0.001 : seconds, ready }; });
  }
  /** Flies so close that an area of size [width, height] in metres just fits into the part of the picture without panels. */
  function frame([from, target, size, angle], free, seconds) {
    wide = angle ?? 0; const W = holder.clientWidth, H = holder.clientHeight, f = free ?? { left: 0, right: W, top: 0, bottom: H }, tall = Math.tan(T.MathUtils.degToRad(lens() / 2));
    const away = Math.max(size[0] / 2 / (tall * camera.aspect * (f.right - f.left) / W), size[1] / 2 / (tall * (f.bottom - f.top) / H));
    goal.set(W / 2 - (f.left + f.right) / 2, H / 2 - (f.top + f.bottom) / 2);
    return focus(at.set(...from).sub(to.set(...target)).setLength(Math.min(away, controls.maxDistance)).add(to).toArray(), target, seconds);
  }
  /** One small step for the arrow buttons and keys. */
  function nudge(x, y, zoom = 0) {
    if (flight) { flight.ready(); flight = null; }
    const s = new T.Spherical().setFromVector3(at.copy(camera.position).sub(controls.target));
    s.theta += x * 0.28; s.phi = T.MathUtils.clamp(s.phi - y * 0.18, controls.minPolarAngle, controls.maxPolarAngle); s.radius = T.MathUtils.clamp(s.radius * (1 - zoom * 0.2), controls.minDistance, controls.maxDistance);
    focus(to.setFromSpherical(s).add(controls.target).toArray(), controls.target.toArray(), 0.35);
  }
  controls.addEventListener('start', () => { if (flight) { flight.ready(); flight = null; } holder.dataset.moved = 'yes'; });

  // The shadow picture only covers what the camera sees, so shadows stay fine in a close-up
  const aim = new T.Vector3();
  function aimSun() {
    const half = T.MathUtils.clamp(camera.position.distanceTo(controls.target) * 1.25, 0.5, 1.75), k = (half - 0.5) / 1.25, c = sun.shadow.camera;
    aim.copy(controls.target).lerp(to.set(0, 1.05, 0), k); sun.target.position.copy(aim); sun.position.copy(aim).addScaledVector(SUN, 4);
    if (Math.abs(c.right - half) > 0.01) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 8 }); c.updateProjectionMatrix(); sun.shadow.normalBias = 0.0012 + 0.0022 * k; }
  }
  /** One number for everything that can be seen: as long as it stays the same, nothing moves. */
  let version = 0;
  function look() {
    let h = 7; const mix = (x) => { h = (Math.imul(h, 31) + Math.round((x || 0) * 1e4)) | 0; };   // one missing number must not wipe out all others
    for (const x of camera.matrixWorld.elements) mix(x); mix(version); mix(shift.x); mix(shift.y); mix(camera.fov); mix(holder.clientWidth); mix(holder.clientHeight); equipment.updateMatrixWorld();
    equipment.traverseVisible((o) => { const e = o.matrixWorld.elements; for (let i = 0; i < 15; i++) mix(e[i]); const m = o.material; if (!m) return; mix(m.opacity); mix(m.emissiveIntensity ?? 0); mix(m.color ? m.color.getHex() / 1e4 : 0); mix(m.emissive ? m.emissive.getHex() / 1e4 : 0); mix(m.map ? m.map.version : 0); const p = o.geometry.attributes.position; mix(p.version ?? p.data.version); if (o.instanceMatrix) mix(o.instanceMatrix.version); });
    return `${h} ${mixed}`;
  }
  const photo = createPhoto({ renderer, scene, camera, controls, sun, shade, shared, bench: inside, room: () => mirror.texture, walls: glb.scene, city, equipment });
  const exact = renderer.extensions.has('EXT_color_buffer_float');   // some old phones only show the quick picture
  const ticks = new Set(), full = () => Math.min(devicePixelRatio, 2, Math.sqrt(5e6 / Math.max(1, holder.clientWidth * holder.clientHeight)));
  const LEAST = new T.Vector3(0.3, 0.35, 0.9), MOST = new T.Vector3(0.3, 0.2, 0.3);   // distance to the walls
  let last = performance.now(), ratio = full(), used = 0, slow = 0, visible = true, seen = '', still = last, speed = 1; const opened = last;
  const view = (x = 0, y = 0) => camera.setViewOffset(holder.clientWidth, holder.clientHeight, shift.x + x / used, shift.y + y / used, holder.clientWidth, holder.clientHeight);
  function resize(r = used || ratio) { const w = holder.clientWidth, h = holder.clientHeight; used = r; renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = lens(); view(); photo.stop(); }
  new ResizeObserver(() => resize()).observe(holder); resize();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now(); }).observe(holder);
  renderer.setAnimationLoop((now) => {
    if (!visible) return;
    const gap = (now - last) / 1000, dt = Math.min(gap, 0.05), before = mixed; last = now;
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 5);
    if (state.sun > 0 && !day) wake(); const wanted = { sun: day?.ready ? state.sun : 0, city: state.city, ceiling: state.ceiling, accent: state.accent };
    for (const g in wanted) { shown[g] += (wanted[g] - shown[g]) * k; if (Math.abs(wanted[g] - shown[g]) < 0.0005) shown[g] = wanted[g]; } shown.colour.lerp(new T.Color(state.colour), k); mix();
    if (flight) { flight.t = Math.min(1, flight.t + dt / flight.seconds); const e = flight.t * flight.t * (3 - 2 * flight.t); camera.position.lerpVectors(flight.a, flight.b, e); controls.target.lerpVectors(flight.c, flight.d, e); if (flight.t === 1) { const f = flight; flight = null; f.ready(); } }
    if (shift.distanceTo(goal) > 0.3) { shift.lerp(goal, k); if (shift.distanceTo(goal) <= 0.3) shift.copy(goal); view(); }
    if (Math.abs(camera.fov - lens()) > 0.01) { camera.fov += (lens() - camera.fov) * k; if (Math.abs(camera.fov - lens()) <= 0.01) camera.fov = lens(); camera.updateProjectionMatrix(); }
    controls.update(dt);
    camera.position.clamp(at.copy(ROOM.min).add(LEAST), to.copy(ROOM.max).sub(MOST)); camera.updateMatrixWorld();         // never through a wall
    for (const tick of ticks) tick(dt, now / 1000);
    const print = look(), far = camera.position.distanceTo(controls.target), soft = T.MathUtils.clamp((0.75 - far) / 0.5, 0, 1), sunShare = 0.5 * Math.min(1, shown.sun / 0.15);
    if (print !== seen) { seen = print; still = now; if (photo.count) { photo.stop(); speed = 1; } }
    if (!exact) still = now; if (now - still > 180 && photo.done) return;
    if (now - still > 180 && !photo.count && used !== full()) resize(full());
    if (now - still <= 180 || !photo.count) {
      if (now - still <= 180) {
        // Weaker computers get fewer pixels while something moves, not a jerky picture. Changing light and the first seconds do not count.
        slow = gap > 0.045 && gap < 0.5 && mixed === before && now - opened > 4000 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 24 && ratio > 0.75) { ratio *= 0.8; slow = 0; }
        if (used !== Math.min(ratio, full())) resize(Math.min(ratio, full()));
      }
      aimSun(); if (soft > 0.02) blurred(scene, camera, glb.scene, city, equipment, soft * 0.018); else renderer.render(scene, camera);
      holder.dataset.photo = 'no'; if (now - still <= 180) return; photo.begin(mixed, sunShare);
    }
    speed = T.MathUtils.clamp(gap < 0.022 ? speed + 1 : gap > 0.05 ? speed - 1 : speed, 1, 6);
    photo.expose(speed, { blur: soft * 0.007 * far, sunDir: SUN, aim, sunShare, sunShadow: 0.46 * Math.min(1, shown.sun), view });
    if (photo.done) holder.dataset.photo = 'ready';
  });
  holder.dataset.status = 'ready';
  return { T, scene, equipment, camera, controls, renderer, info, state, walls: glb.scene, touch: () => { version++; }, focus, frame, nudge, tick: (f) => { ticks.add(f); return () => ticks.delete(f); }, setLight: (change) => Object.assign(state, change) };
}
