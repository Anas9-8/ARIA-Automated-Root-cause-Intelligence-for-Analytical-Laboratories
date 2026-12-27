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
const oldSafari = Number(/Version\/(\d+).*Safari/.exec(navigator.userAgent)?.[1] ?? 99) < 17;
/** A picture as a texture. The browser unpacks it beside the page, so nothing on the screen has to wait for it. */
async function loadPicture(url, turned = true) {
  if (!oldSafari) try {
    const answer = await fetch(url); if (!answer.ok) throw new Error(`${answer.status} ${url}`);
    const t = new T.CanvasTexture(await createImageBitmap(await answer.blob(), { imageOrientation: turned ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; return t;
  } catch (e) { if (!(e instanceof TypeError)) throw e; }
  const t = await new T.TextureLoader().loadAsync(url); t.flipY = turned; return t;
}
/** The last picture stays for a moment and fades out over the new one. So light never jumps, and the photograph does not snap back. */
function createVeil(renderer) {
  const size = new T.Vector2(), material = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: { value: null }, a: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform float a; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, a); }' });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material), paper = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; paper.add(quad); let map = null, left = 0, length = 1;
  return { get on() { return left > 0; }, drop() { left = 0; }, hurry(seconds) { if (left > seconds) { length *= seconds / left; left = seconds; } },
    take(seconds) { renderer.getDrawingBufferSize(size); if (!map || map.image.width !== size.x || map.image.height !== size.y) { map?.dispose(); map = new T.FramebufferTexture(size.x, size.y); map.minFilter = map.magFilter = T.LinearFilter; material.uniforms.map.value = map; } renderer.copyFramebufferToTexture(map); left = length = seconds; },
    draw(dt) { if (left <= 0) return; left -= dt; const k = Math.max(0, left / length); material.uniforms.a.value = k * k * (3 - 2 * k); renderer.autoClear = false; renderer.render(paper, eye); renderer.autoClear = true; } };
}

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
  return (scene, camera, room, city, equipment, amount, out = null) => {
    if (out) size.set(out.width, out.height); else renderer.getDrawingBufferSize(size); const w = Math.ceil(size.x / 2), h = Math.ceil(size.y / 2); if (a.width !== w || a.height !== h) { a.setSize(w, h); b.setSize(w, h); }
    const wanted = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; equipment.visible = false; renderer.setRenderTarget(a); renderer.render(scene, camera); equipment.visible = true; renderer.shadowMap.needsUpdate = wanted;
    soften.uniforms.reach.value.set((amount * h) / w, amount); quad.material = soften; renderer.setRenderTarget(b); renderer.render(flat, eye);
    show.uniforms.px.value.set(0.7 / w, 0.7 / h); quad.material = show; renderer.setRenderTarget(out); renderer.render(flat, eye);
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
  // The light of the room itself is already in its light pictures. The lamps below only shine on the equipment, so walls do not calculate them at all.
  if (withLightMap) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0'));
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps.replace(/irradiance \+= getIBLIrradiance\( geometryNormal \);/, withLightMap ? '' : 'irradiance += sky * getIBLIrradiance( geometryNormal );'))
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular *= ${withLightMap ? '0.0' : 'spark'};${withLightMap ? '\nreflectedLight.directDiffuse = vec3(0.0);' : ''}\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect *= ${withLightMap ? '0.0' : 'spark'};\n#endif`);
}
/** For equipment: reflections of this room, bent to the right place. */
export const inRoom = (material) => { material.onBeforeCompile = (s) => boxReflection(s, false); return material; };
/** Clear plastic and glass: almost invisible in the middle, bright and dense at the edge, as in reality. */
export const clear = (material, edge = 0.9) => { material.onBeforeCompile = (s) => { boxReflection(s, false); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = max(0.0, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))); diffuseColor.a = mix(diffuseColor.a, ${edge.toFixed(2)}, pow(rim, 2.2)); outgoingLight *= mix(1.0, 0.55, pow(rim, 1.5));\n#include <opaque_fragment>`); }; material.customProgramCacheKey = () => `clear${edge}`; return material; };

export async function createLab(holder, { room, start = { from: [0.5, 1.5, 2.95], to: [0, 1.2, 0] }, onProgress = () => {} }) {
  const base = new URL(`./rooms/${room}/`, import.meta.url), canvas = holder.querySelector('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: matchMedia('(max-width: 900px), (pointer: coarse)').matches, powerPreference: 'high-performance' });
  renderer.toneMapping = T.CustomToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;   // only when something that throws a shadow has moved
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.02, 60);
  const controls = new T.OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.7, zoomSpeed: 0.8, enablePan: false, minDistance: 0.1, maxDistance: 3.7, minPolarAngle: 0.25, maxPolarAngle: 1.7 });
  camera.position.set(...start.from); controls.target.set(...start.to);

  let done = 0; const files = 9, count = (x) => { onProgress(++done / files); return x; };
  const picture = async (name) => { const t = await loadPicture(new URL(name, base).href, !name.startsWith('light'));   // 3D files count the height of a picture from the top
    t.generateMipmaps = false; t.minFilter = T.LinearFilter; if (/^(night|day)/.test(name)) t.colorSpace = T.SRGBColorSpace; return count(t); };
  const small = matchMedia('(max-width: 900px), (pointer: coarse)').matches ? '_small' : '', load = async (kind, groups, end = '') => Object.fromEntries(await Promise.all(groups.map(async (g) => [g, await picture(`${kind}_${g}${end}.webp`)])));
  const [info, lights, panos, night, glb] = await Promise.all([
    fetch(new URL('light.json', base)).then((r) => { if (!r.ok) throw new Error('light.json'); return r.json(); }).then(count), load('light', EVENING, small), load('pano', EVENING), picture(`night${small}.webp`),
    new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder).loadAsync(new URL('room.glb', base).href).then(count)]);
  ROOM.min.fromArray(info.min); ROOM.max.fromArray(info.max); if (info.eye) ROOM.eye.fromArray(info.eye);   // where the mirror picture was taken
  renderer.toneMappingExposure *= info.exposure ?? 1;   // white rooms need a longer exposure than dark wood
  const inside = !info.outside; if (info.reach) { controls.maxDistance = info.reach; camera.far = 160; controls.minAzimuthAngle = -1.1; controls.maxAzimuthAngle = 1.1; }      // the building of the start page is seen from outside
  const side = small ? info.size / 2 : info.size, walls = createMixer(renderer, info.light, [side, side]), mirror = createMixer(renderer, info.pano, [info.pano.width, info.pano.width / 2]); walls.use(lights); mirror.use(panos);
  mirror.texture.mapping = T.EquirectangularReflectionMapping; walls.texture.channel = 1;
  const city = createCity(info.view), glass = city.material.uniforms; glass.night.value = night; scene.add(city);
  const pmrem = new T.PMREMGenerator(renderer); let reflections = null, day = null;
  /** Light and view of the day arrive the first time somebody wants them. */
  const wake = () => { day ??= Promise.all([load('light', ['sun'], small), load('pano', ['sun']), picture(`day${small}.webp`)]).then(async ([a, b, c]) => { for (const x of [a.sun, b.sun, c]) { renderer.initTexture(x); await new Promise((ok) => requestAnimationFrame(ok)); } walls.use(a); mirror.use(b); glass.day.value = c; day.ready = true; mixed = ''; }).catch((e) => { console.warn('No daylight:', e); state.sun = 0; day = null; }); };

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
  if (small) renderer.transmissionResolutionScale = 0.5;   // phones have less graphics memory: what is seen through glass, shadows and mirrored things are drawn smaller there
  const sun = new T.DirectionalLight(0xffffff, 0); const SUN = new T.Vector3(...info.sun).normalize(); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = 3; sun.shadow.bias = -0.0002; sun.target.position.set(0, 0.9, 0); scene.add(sun, sun.target);
  const lamp = new T.DirectionalLight(0xffffff, 0); lamp.position.set(0.3, 3, 1.1); lamp.target.position.set(0, 0.9, 0); scene.add(lamp, lamp.target);
  const shade = new T.Mesh(new T.PlaneGeometry(3.18, 0.98), new T.ShadowMaterial({ opacity: 0.4 })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.9006; shade.receiveShadow = true; shade.visible = inside;
  const equipment = new T.Group(); equipment.add(shade); scene.add(equipment); const blurred = createBlur(renderer);

  const state = { ...MOODS.abend, ...info.mood, colour: info.colour ?? '#ffffff' }, shown = { sun: 0, city: 0, ceiling: 0, accent: 0, colour: new T.Color(state.colour) };
  let mixed = ''; const hue = new T.Color();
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
  let flight = null, limit = Infinity, zoom = 0; const was = camera.position.clone(), wasTo = controls.target.clone(), pace = new T.Vector3(), paceTo = new T.Vector3();   // how fast the camera and its aim move right now
  const at = new T.Vector3(), to = new T.Vector3(), shift = new T.Vector2(), goal = new T.Vector2();
  let wide = 0; const upright = matchMedia('(max-width: 599px), (max-width: 760px) and (min-height: 521px)');   // the same line as in lab.css
  /** Angle of view: some overviews need a wider lens. On an upright phone panels cover the top and bottom, so the angle is measured across. */
  const lens = () => { const shape = holder.clientWidth / holder.clientHeight; return shape >= 1.2 ? wide || 42 : upright.matches ? Math.min(110, 2 * T.MathUtils.radToDeg(Math.atan((wide ? 0.96 : 0.71) / shape))) : wide ? Math.max(74, wide) : 58; };
  /** Starts with the speed the camera already has and lands softly, so a new wish on the way never gives a jolt. */
  function focus(from, target, seconds = 1.4, keep = false) {
    plain(); if (!keep) want.set(0, 0); zoom = 0; return new Promise((ready) => { flight?.ready(); flight = { a: camera.position.clone(), b: new T.Vector3(...from), c: controls.target.clone(), d: new T.Vector3(...target), va: pace.clone(), vc: paceTo.clone(), t: 0, seconds: calm.matches ? 0.001 : seconds, ready }; });
  }
  /** Flies so close that an area of size [width, height] in metres just fits into the part of the picture without panels. */
  function frame([from, target, size, angle], free, seconds) {
    wide = angle ?? 0; const W = holder.clientWidth, H = holder.clientHeight, f = free ?? { left: 0, right: W, top: 0, bottom: H };
    // The square in front of the building is not endless. Where a narrow screen would need more distance, a wider lens shows the whole house.
    if (!inside) wide = Math.max(wide, T.MathUtils.radToDeg(2 * Math.atan(Math.max(size[0] / camera.aspect / (f.right - f.left) * W, size[1] / (f.bottom - f.top) * H) / 2 / (ROOM.max.z - 0.4))));
    const tall = Math.tan(T.MathUtils.degToRad(lens() / 2));
    const away = Math.max(size[0] / 2 / (tall * camera.aspect * (f.right - f.left) / W), size[1] / 2 / (tall * (f.bottom - f.top) / H));
    if (limit === Infinity) limit = Math.min(controls.maxDistance, away * 1.3);   // the wheel goes a little further than the overview, then the page scrolls
    goal.set(W / 2 - (f.left + f.right) / 2, H / 2 - (f.top + f.bottom) / 2);
    return focus(at.set(...from).sub(to.set(...target)).setLength(Math.min(away, controls.maxDistance)).add(to).toArray(), target, seconds);
  }
  /** One small step for the arrow buttons and keys. */
  function nudge(x, y, closer = 0) {
    plain();
    const aimAt = (flight?.d ?? controls.target).clone(), s = new T.Spherical().setFromVector3(at.copy(flight?.b ?? camera.position).sub(aimAt));   // several quick steps add up
    s.theta = T.MathUtils.clamp(s.theta + x * 0.28, controls.minAzimuthAngle, controls.maxAzimuthAngle); s.phi = T.MathUtils.clamp(s.phi - y * 0.18, controls.minPolarAngle, controls.maxPolarAngle); s.radius = T.MathUtils.clamp(s.radius * (1 - closer * 0.2), controls.minDistance, controls.maxDistance);
    focus(to.setFromSpherical(s).add(aimAt).toArray(), aimAt.toArray(), 0.6, true);
  }
  // Looking around needs no button: the place of the mouse on the screen says where one looks. Middle is straight ahead, further left is further left.
  // The same place always shows the same view, over names, rooms and panels too, and nothing moves while the hand rests. The turn is kept apart from the place of the camera (stand, gaze), so flights, wheel and arrows go on underneath.
  const lean = new T.Vector2(), want = new T.Vector2(), stand = new T.Vector3(), gaze = new T.Vector3(), turnBy = new T.Spherical(), MOST_X = inside ? 0.78 : 0.3, MOST_Y = inside ? 0.3 : 0.1; let leaning = false, hand = null, steered = -1e4;
  holder.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || calm.matches) return; const from = hand; hand = [e.clientX, e.clientY]; if (!from || e.buttons) return;
    const r = holder.getBoundingClientRect(), near = closeness(); steered = performance.now(); holder.dataset.looked = 'yes';
    // turns quicker around the middle and calmer towards the edge, on both sides alike although the panel moves the middle
    const look = (v, start, size, off, most) => { const d = v - start - size / 2 + off, half = size / 2 + Math.sign(d) * off, u = T.MathUtils.clamp(d / Math.min(half, 1.25 * (size - half)), -1, 1); return u * (1.35 - 0.35 * u * u) * most * near; };
    // After a flight, or when the mouse comes in from the side, view and mouse do not agree yet. They find together while the hand moves, and never against the hand.
    const turn = (now, a, b, most) => { const by = b - a, apart = a - now, most2 = Math.abs(by) * (apart * by < 0 ? 0.7 : 1); return T.MathUtils.clamp(now + by + T.MathUtils.clamp(apart, -most2, most2), -most, most); };
    want.set(turn(want.x, look(from[0], r.left, r.width, goal.x, MOST_X), look(e.clientX, r.left, r.width, goal.x, MOST_X), MOST_X), turn(want.y, look(from[1], r.top, r.height, goal.y, MOST_Y), look(e.clientY, r.top, r.height, goal.y, MOST_Y), MOST_Y));
  });
  holder.addEventListener('pointerleave', () => { hand = null; });
  /** Close to a thing the same movement turns less. */
  function closeness() { return T.MathUtils.clamp((leaning ? stand : camera.position).distanceTo(leaning ? gaze : controls.target) / 2.4, 0.25, 1); }
  /** Back to the camera without the turn. The next picture puts it on again. */
  function plain() { if (leaning) { camera.position.copy(stand); controls.target.copy(gaze); leaning = false; } }
  function follow(dt) {
    if (Math.hypot(lean.x - want.x, lean.y - want.y) > 0.0002) lean.lerp(want, 1 - Math.exp(-dt * (steered < 0 || flight ? 5 : 14))); else lean.copy(want);
    stand.copy(camera.position); gaze.copy(controls.target); leaning = lean.x !== 0 || lean.y !== 0; if (!leaning) return;
    at.copy(gaze).sub(stand); const flat = Math.hypot(at.x, at.z) || 1, step = lean.x * (inside ? 0.2 * closeness() : 5);   // a small step to the same side shows the depth
    turnBy.setFromVector3(at); camera.position.x -= step * at.z / flat; camera.position.z += step * at.x / flat; camera.position.clamp(at.copy(ROOM.min).add(LEAST), to.copy(ROOM.max).sub(MOST));
    turnBy.theta -= lean.x; turnBy.phi = T.MathUtils.clamp(turnBy.phi + lean.y, 0.6, 2.6); controls.target.copy(camera.position).add(at.setFromSpherical(turnBy)); camera.lookAt(controls.target);
  }
  // The wheel moves closer and further away in one glide. At the outer end, and as soon as the page is scrolled, it belongs to the page.
  let turned = 0, page = false;
  holder.addEventListener('wheel', (e) => {   // on the whole picture, also over the names of the things
    e.stopImmediatePropagation(); const delta = T.MathUtils.clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 5 : 1), -240, 240), now = camera.position.distanceTo(controls.target), fresh = e.timeStamp - turned > 260; turned = e.timeStamp;
    if (fresh) page = !e.ctrlKey && (scrollY > 4 || (delta > 0 && now >= limit * 0.97)); if (page) return;
    e.preventDefault(); if (flight) { flight.ready(); flight = null; } zoom = T.MathUtils.clamp((zoom || now) * Math.exp(delta * 0.0014), controls.minDistance, Math.max(limit, now)); holder.dataset.moved = 'yes';
  }, { passive: false, capture: true });
  controls.addEventListener('start', () => { leaning = false; lean.set(0, 0); want.set(0, 0); zoom = 0; if (flight) { flight.ready(); flight = null; } holder.dataset.moved = 'yes'; });

  // The shadow picture only covers what the camera sees, so shadows stay fine in a close-up
  const aim = new T.Vector3();
  let cast = '', things = 0;
  function aimSun(still = false) {
    // While the view moves in the evening, one shadow picture of the whole bench is enough. By day and at rest it follows the view.
    const half = !still && shown.sun === 0 ? 1.75 : T.MathUtils.clamp(camera.position.distanceTo(controls.target) * 1.25, 0.5, 1.75), k = (half - 0.5) / 1.25, c = sun.shadow.camera;
    aim.copy(controls.target).lerp(to.set(0, 1.05, 0), k); sun.target.position.copy(aim); sun.position.copy(aim).addScaledVector(SUN, 4);
    if (Math.abs(c.right - half) > 0.01) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 8 }); c.updateProjectionMatrix(); sun.shadow.normalBias = 0.0012 + 0.0022 * k; }
    const now = `${things} ${half.toFixed(3)} ${aim.toArray().map((v) => v.toFixed(4))}`; if (now !== cast) { cast = now; renderer.shadowMap.needsUpdate = true; }
  }
  /** One number for everything that can be seen: as long as it stays the same, nothing moves. */
  let version = 0;
  function look() {
    let h = 7; const mix = (x) => { h = (Math.imul(h, 31) + Math.round((x || 0) * 1e4)) | 0; };   // one missing number must not wipe out all others
    for (const x of camera.matrixWorld.elements) mix(x); mix(version); mix(shift.x); mix(shift.y); mix(camera.fov); mix(holder.clientWidth); mix(holder.clientHeight); const view = h; h = 7; equipment.updateMatrixWorld();
    equipment.traverseVisible((o) => { const e = o.matrixWorld.elements; for (let i = 0; i < 15; i++) mix(e[i]); const m = o.material; if (!m) return; mix(m.opacity); mix(m.emissiveIntensity ?? 0); mix(m.color ? m.color.getHex() / 1e4 : 0); mix(m.emissive ? m.emissive.getHex() / 1e4 : 0); mix(m.map ? m.map.version : 0); const p = o.geometry.attributes.position; mix(p.version ?? p.data.version); if (o.instanceMatrix) mix(o.instanceMatrix.version); });
    things = h; return `${view} ${h} ${mixed}`;
  }
  const veil = createVeil(renderer);
  const photo = createPhoto({ small, renderer, scene, camera, controls, sun, shade, shared, bench: inside, room: () => mirror.texture, walls: glb.scene, city, equipment });
  const exact = renderer.extensions.has('EXT_color_buffer_float');   // some old phones only show the quick picture
  const ticks = new Set(), full = () => Math.min(devicePixelRatio, 2, Math.sqrt(5e6 / Math.max(1, holder.clientWidth * holder.clientHeight)));
  const LEAST = new T.Vector3(0.3, 0.35, 0.9), MOST = new T.Vector3(0.3, 0.2, 0.3);   // distance to the walls
  let last = performance.now(), ratio = Math.min(full(), small ? 1.5 : 1), lit = 0, used = 0, slow = 0, visible = true, seen = '', still = last, speed = 1; const opened = last;
  const view = (x = 0, y = 0) => camera.setViewOffset(holder.clientWidth, holder.clientHeight, shift.x + x / used, shift.y + y / used, holder.clientWidth, holder.clientHeight);
  // On a computer the picture on the page keeps its size. Changing it costs a fifth of a second, and that is a jolt at every start of a movement.
  // What moves is drawn into a smaller picture first and then enlarged. Phones change the size as before, that needs less memory.
  const low = small ? null : new T.WebGLRenderTarget(4, 4, { samples: 4, generateMipmaps: false, internalFormat: 'RGBA8' }); if (low) { low.texture.colorSpace = T.SRGBColorSpace; low.isXRRenderTarget = true; }
  const enlarge = low && new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: { value: low.texture } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D map; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }' })), sheet = new T.Scene(), front = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); if (enlarge) { enlarge.frustumCulled = false; sheet.add(enlarge); }
  function resize(r = used || ratio) { const w = holder.clientWidth, h = holder.clientHeight; if (low) r = full(); used = r; renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = lens(); view(); photo.stop(); }
  new ResizeObserver(() => { veil.drop(); resize(); }).observe(holder); resize();
  /** Draws what is on the screen right now once more and keeps it as the picture that fades out. */
  function hold(seconds) { if (calm.matches || holder.dataset.status !== 'ready') return; if (photo.count) photo.show(); else picture3d(); veil.draw(0); veil.take(seconds); }
  let soft = 0; const picture3d = () => {
    const out = low; if (out) { const w = Math.round(holder.clientWidth * Math.min(ratio, used)), h = Math.round(holder.clientHeight * Math.min(ratio, used)); if (low.width !== w || low.height !== h) low.setSize(w, h); }
    if (soft > 0.02) blurred(scene, camera, glb.scene, city, equipment, soft * 0.018, out); else { renderer.setRenderTarget(out); renderer.render(scene, camera); }
    if (out) { renderer.setRenderTarget(null); renderer.render(sheet, front); }
  };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now(); }).observe(holder);
  renderer.setAnimationLoop((now) => {
    if (!visible) return;
    const gap = (now - last) / 1000, dt = Math.min(gap, 0.1), before = mixed; last = now;
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 5);
    if (state.sun > 0 && !day) wake(); const wanted = { sun: day?.ready ? state.sun : 0, city: state.city, ceiling: state.ceiling, accent: state.accent };
    // New light is calculated once, and the old picture fades out over it
    if (now - lit > 110 && (!mixed || GROUPS.some((g) => shown[g] !== wanted[g]) || shown.colour.getHexString() !== hue.set(state.colour).getHexString())) { if (mixed) hold(now - lit > 500 ? 0.7 : 0.25); lit = now; Object.assign(shown, wanted); shown.colour.set(state.colour); } mix();
    plain();
    if (flight) { flight.t = Math.min(1, flight.t + dt / flight.seconds); const s = flight.t, e = s * s * s * (10 - 15 * s + 6 * s * s), v = flight.seconds * s * (1 - s * s * (6 - 8 * s + 3 * s * s)); camera.position.lerpVectors(flight.a, flight.b, e).addScaledVector(flight.va, v); controls.target.lerpVectors(flight.c, flight.d, e).addScaledVector(flight.vc, v); if (flight.t === 1) { const f = flight; flight = null; f.ready(); } }
    if (shift.distanceTo(goal) > 0.3) { shift.lerp(goal, k); if (shift.distanceTo(goal) <= 0.3) shift.copy(goal); view(); }
    if (Math.abs(camera.fov - lens()) > 0.01) { camera.fov += (lens() - camera.fov) * k; if (Math.abs(camera.fov - lens()) <= 0.01) camera.fov = lens(); camera.updateProjectionMatrix(); }
    if (zoom) { const d = camera.position.distanceTo(controls.target), next = d + (zoom - d) * (calm.matches ? 1 : 1 - Math.exp(-dt * 9)); camera.position.sub(controls.target).setLength(next).add(controls.target); if (Math.abs(zoom - next) < 0.002 * next) zoom = 0; }
    controls.update(dt);
    camera.position.clamp(at.copy(ROOM.min).add(LEAST), to.copy(ROOM.max).sub(MOST));         // never through a wall
    if (dt > 0.001) { pace.subVectors(camera.position, was).divideScalar(gap); paceTo.subVectors(controls.target, wasTo).divideScalar(gap); } let moves = was.distanceToSquared(camera.position) > 1e-9; was.copy(camera.position); wasTo.copy(controls.target);
    const turnedBefore = lean.x + 9 * lean.y; follow(dt); camera.updateMatrixWorld(); moves ||= Math.abs(lean.x + 9 * lean.y - turnedBefore) > 1e-6; if (moves) veil.hurry(0.18);
    for (const tick of ticks) tick(dt, now / 1000);
    const print = look(), far = camera.position.distanceTo(controls.target); soft = T.MathUtils.clamp((0.75 - far) / 0.5, 0, 1); const sunShare = 0.5 * Math.min(1, shown.sun / 0.15);
    if (print !== seen) { seen = print; still = now; if (photo.count) { if (!veil.on) { photo.show(); veil.take(calm.matches ? 0 : now - steered < 300 ? 0.09 : 0.22); } photo.stop(); speed = 1; } }
    // A hand rests for a moment and goes on. The fine picture waits a little longer then, otherwise the view changes at every stop.
    const pause = steered > still - 1500 ? 1500 : 180;
    if (!exact || veil.on) still = now; if (now - still > pause && photo.done) return;
    if (now - still > pause && !photo.count && used !== full()) resize(full());
    if (now - still <= pause || !photo.count) {
      if (now - still <= pause) {
        // Weaker computers get fewer pixels while something moves, not a jerky picture. Changing light and the first seconds do not count.
        slow = gap > 0.028 && gap < 0.5 && mixed === before && now - opened > 4000 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 16 && ratio > 0.8) { ratio *= 0.8; slow = 0; }
        if (!low && used !== Math.min(ratio, full())) resize(Math.min(ratio, full()));
      }
      aimSun(); picture3d(); veil.draw(dt);
      holder.dataset.photo = 'no'; if (now - still <= pause) return; aimSun(true); photo.begin(mixed, sunShare); cast = '';   // the photograph draws its own shadows
    }
    speed = T.MathUtils.clamp(gap < 0.022 ? speed + 0.5 : gap > 0.03 ? speed / 2 : speed, 1, 5);   // never so much work that a tap has to wait
    photo.expose(Math.floor(speed), { blur: soft * 0.007 * far, sunDir: SUN, aim, sunShare, sunShadow: 0.46 * Math.min(1, shown.sun), view });
    if (photo.done) holder.dataset.photo = 'ready';
  });
  /** Prepares every kind of picture once while the loading screen is still up, so the first close-up does not have to wait. */
  function warm() {
    const hidden = [], outside = []; equipment.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.isMesh && o.frustumCulled) { outside.push(o); o.frustumCulled = false; } });   // things that appear later are prepared now
    mix(); aimSun(); renderer.render(scene, camera); blurred(scene, camera, glb.scene, city, equipment, 0.01); renderer.render(scene, camera); if (exact) { photo.begin(mixed, 0); photo.expose(1, { blur: 0, sunDir: SUN, aim, sunShare: 0, sunShadow: 0, view }); photo.stop(); }
    for (const o of hidden) o.visible = false; for (const o of outside) o.frustumCulled = true; cast = ''; holder.dataset.status = 'ready';
  }
  return { T, scene, equipment, camera, controls, renderer, info, state, walls: glb.scene, touch: () => { version++; }, warm, picture: loadPicture, focus, frame, nudge, tick: (f) => { ticks.add(f); return () => ticks.delete(f); }, setLight: (change) => Object.assign(state, change) };
}
