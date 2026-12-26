// When nothing moves, the picture develops like a photograph. Many slightly different exposures are added up:
// the eye moves by less than a pixel (sharp edges), the lens by a few millimetres (soft background), and the light comes from
// a different place of the real room every time (soft shadows, dark corners). As soon as something moves, the quick picture is back.
import * as T from './three.js';

const EXPOSURES = 192, WIDE = 48, HIGH = 24;
const part = (n, base) => { let f = 1, r = 0; for (let i = n + 1; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; };   // evenly spread numbers from 0 to 1
const bright = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function createPhoto({ small: phone, renderer, scene, camera, controls, sun, shade, shared, bench, room, walls, city, equipment }) {
  const options = { type: T.HalfFloatType, generateMipmaps: false }, one = new T.WebGLRenderTarget(4, 4, options), exact = { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }, small = new T.WebGLRenderTarget(WIDE, HIGH, { type: T.FloatType, depthBuffer: false });
  let sum = new T.WebGLRenderTarget(4, 4, exact), next = new T.WebGLRenderTarget(4, 4, exact);   // many small steps need exact numbers, otherwise walls get stripes
  one.texture.colorSpace = T.SRGBColorSpace; one.isXRRenderTarget = true;   // same colours in this picture as on the screen
  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', flat = { vertexShader, depthTest: false, depthWrite: false, toneMapped: false };
  const add = new T.ShaderMaterial({ ...flat, uniforms: { map: { value: one.texture }, old: { value: null } }, fragmentShader: 'varying vec2 vUv; uniform sampler2D map, old; void main() { gl_FragColor = vec4(texture2D(old, vUv).rgb + texture2D(map, vUv).rgb, 1.0); }' });
  const show = new T.ShaderMaterial({ ...flat, uniforms: { map: { value: null }, quick: { value: null }, n: { value: 1 }, k: { value: 0 } },
    fragmentShader: 'varying vec2 vUv; uniform sampler2D map, quick; uniform float n, k; void main() { vec3 c = mix(texture2D(quick, vUv).rgb, texture2D(map, vUv).rgb / n, k); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0); }' });
  // average of 64 points per field, so no lamp and no bright window is missed
  const shrink = new T.ShaderMaterial({ ...flat, uniforms: { map: { value: null } }, fragmentShader: `varying vec2 vUv; uniform sampler2D map; void main() { vec3 c = vec3(0.0); for (int x = 0; x < 8; x++) for (int y = 0; y < 8; y++) c += texture2D(map, vUv + (vec2(x, y) - 3.5) / vec2(${WIDE * 8}.0, ${HIGH * 8}.0)).rgb; gl_FragColor = vec4(c / 64.0, 1.0); }` });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), add), paper = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new T.Vector2(); quad.frustumCulled = false; paper.add(quad);
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(paper, eye); };
  // The bench top is smooth: it mirrors the equipment a little, and more at a flat angle
  const image = new T.WebGLRenderTarget(4, 4, { ...options, samples: 4 }), under = new T.PerspectiveCamera(); image.texture.colorSpace = T.SRGBColorSpace; image.isXRRenderTarget = true;
  const gloss = new T.Mesh(new T.PlaneGeometry(3.18, 0.98).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { map: { value: image.texture }, seen: { value: new T.Matrix4() }, shake: { value: new T.Vector2() } },
    vertexShader: 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec3 at; uniform sampler2D map; uniform mat4 seen; uniform vec2 shake; void main() { vec4 p = seen * vec4(at, 1.0), c = texture2D(map, p.xy / p.w * 0.5 + 0.5 + shake); float flatness = pow(max(0.0, 1.0 - abs(normalize(cameraPosition - at).y)), 4.0); gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a * (0.07 + 0.6 * flatness)); }' }));
  gloss.position.y = 0.9009; gloss.renderOrder = 1; gloss.visible = false; scene.add(gloss);
  function mirror() {
    if (!bench) return;
    under.position.copy(camera.position).setY(1.8 - camera.position.y); under.up.set(0, -1, 0); under.lookAt(controls.target.x, 1.8 - controls.target.y, controls.target.z); under.projectionMatrix.copy(camera.projectionMatrix); under.projectionMatrixInverse.copy(camera.projectionMatrixInverse); under.updateMatrixWorld();
    gloss.material.uniforms.seen.value.multiplyMatrices(under.projectionMatrix, under.matrixWorldInverse); const ground = shade.visible; city.visible = walls.visible = shade.visible = false; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(image); renderer.clear(); renderer.render(scene, under); renderer.setRenderTarget(null); city.visible = walls.visible = true; shade.visible = ground;
  }
  let quick = null, n = 0, plan = [], planned = '';

  /** Where does the light in this room come from? Bright places are asked more often, their share is then smaller. */
  function measure(key, sunShare) {
    if (planned === key) return; planned = key; shrink.uniforms.map.value = room(); draw(shrink, small);
    const p = new Float32Array(WIDE * HIGH * 4), fields = []; renderer.readRenderTargetPixels(small, 0, 0, WIDE, HIGH, p); renderer.setRenderTarget(null); let total = 0;
    for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) {
      const i = (y * WIDE + x) * 4, tilt = ((y + 0.5) / HIGH - 0.5) * Math.PI, turn = ((x + 0.5) / WIDE - 0.5) * 2 * Math.PI, area = Math.cos(tilt) * (Math.PI / HIGH) * (2 * Math.PI / WIDE), up = Math.sin(tilt);
      const weight = (bright(p[i], p[i + 1], p[i + 2]) + 1e-4) * area * Math.max(up, 0.3); total += weight; fields.push({ to: total, weight, area, tilt, turn, up, rgb: [p[i], p[i + 1], p[i + 2]] });
    }
    plan = []; let suns = 0, skies = 0;
    for (let i = 0; i < EXPOSURES; i++) {
      if (Math.floor((i + 1) * sunShare) > Math.floor(i * sunShare)) { const a = part(suns, 2) * 2 * Math.PI, r = 0.028 * Math.sqrt(part(suns++, 3)); plan.push({ sun: true, x: r * Math.cos(a), y: r * Math.sin(a) }); continue; }
      const u = part(skies, 2) * total, f = fields.find((g) => g.to >= u) ?? fields.at(-1), tilt = f.tilt + (part(skies, 5) - 0.5) * Math.PI / HIGH, turn = f.turn + (part(skies++, 7) - 0.5) * 2 * Math.PI / WIDE;
      plan.push({ dir: new T.Vector3(Math.cos(tilt) * Math.cos(turn), Math.sin(tilt), Math.cos(tilt) * Math.sin(turn)), rgb: f.rgb.map((v) => v * f.area * total / f.weight / (1 - sunShare)), floor: f.up > 0 ? f.up / Math.max(f.up, 0.3) : 0 });
    }
  }

  const v = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), place = new T.Vector3();
  return {
    show() { draw(show, null); }, get count() { return n; }, get done() { return n >= EXPOSURES; }, stop() { n = 0; },
    /** Keeps the quick picture as the first layer, so the change is never a jump. */
    begin(key, sunShare) {
      renderer.getDrawingBufferSize(size); measure(key, sunShare);
      if (one.width !== size.x || one.height !== size.y || !quick) { one.setSize(size.x, size.y); sum.setSize(size.x, size.y); next.setSize(size.x, size.y); image.setSize(...(phone ? [size.x >> 1, size.y >> 1] : [size.x, size.y])); quick?.dispose(); quick = new T.FramebufferTexture(size.x, size.y); show.uniforms.quick.value = quick; }
      renderer.copyFramebufferToTexture(quick); mirror(); renderer.setRenderTarget(sum); renderer.clear(); renderer.setRenderTarget(null);
    },
    expose(times, { blur, sunDir, aim, sunShare, sunShadow, view }) {
      const keep = { at: camera.position.clone(), turn: camera.quaternion.clone(), light: sun.position.clone(), colour: sun.color.clone(), power: sun.intensity, dark: shade.material.opacity };
      right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1); shared.sky.value = 0.3 * shared.fill; gloss.visible = bench;
      for (let t = 0; t < times && n < EXPOSURES; t++, n++) {
        const e = plan[n], a = part(n, 7) * 2 * Math.PI, r = blur * Math.sqrt(part(n, 5));
        camera.position.copy(keep.at).addScaledVector(right, r * Math.cos(a)).addScaledVector(up, r * Math.sin(a)); if (blur) camera.lookAt(controls.target); gloss.material.uniforms.shake.value.set((part(n, 11) - 0.5) * 0.012, (part(n, 13) - 0.5) * 0.012); view(part(n, 2) - 0.5, part(n, 3) - 0.5);
        if (e.sun) { place.crossVectors(sunDir, v.set(0, 1, 0)).normalize(); v.crossVectors(place, sunDir); sun.position.copy(aim).addScaledVector(sunDir, 4).addScaledVector(place, 4 * e.x).addScaledVector(v, 4 * e.y); sun.color.copy(keep.colour); sun.intensity = keep.power / sunShare; shared.spark.value = 1; shade.material.opacity = Math.min(1, sunShadow / sunShare); }
        else { sun.position.copy(aim).addScaledVector(e.dir, 4); sun.color.setRGB(...e.rgb); sun.intensity = 0.95 * shared.fill; shared.spark.value = 0; shade.material.opacity = Math.min(1, 0.62 / (1 - sunShare)) * e.floor; }
        renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(one); renderer.render(scene, camera); add.uniforms.old.value = sum.texture; draw(add, next); [sum, next] = [next, sum];
      }
      camera.position.copy(keep.at); camera.quaternion.copy(keep.turn); view(0, 0); camera.updateMatrixWorld(); gloss.visible = false; sun.position.copy(keep.light); sun.color.copy(keep.colour); sun.intensity = keep.power; shade.material.opacity = keep.dark; shared.sky.value = shared.fill; shared.spark.value = 1;
      const f = Math.min(1, n / 48); show.uniforms.map.value = sum.texture; show.uniforms.n.value = n; show.uniforms.k.value = f * f * (3 - 2 * f); draw(show, null);
    },
  };
}
