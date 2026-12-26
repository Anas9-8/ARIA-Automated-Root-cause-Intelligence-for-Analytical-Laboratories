// The large screen on the wall of every room. First it asks the question of the project, at the end it shows how everything is built, as a BPMN plan.
import { lang, onLanguage, t } from './site.js';

const W = 1920, FONT = 'Archivo, system-ui, sans-serif';
/** Breaks a sentence into lines that fit. */
function lines(c, text, width) { const out = ['']; for (const word of text.split(' ')) { const next = out.at(-1) ? `${out.at(-1)} ${word}` : word; if (c.measureText(next).width > width && out.at(-1)) out.push(word); else out[out.length - 1] = next; } return out; }

/** The question of a project, white on dark, as large as it fits. hint may be missing. */
export function paintQuestion(canvas, { name, question, hint }, colour) {
  const { width: W, height: H } = canvas, c = canvas.getContext('2d'), g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b1a24'); g.addColorStop(1, '#122c36'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const wide = W - 330, fit = (weight, from, to, text) => { let size = from + 2; do { size -= 2; c.font = `${weight} ${size}px ${FONT}`; } while (size > to && c.measureText(text).width > wide); };
  c.fillStyle = colour; c.fillRect(120, 140, 16, H - 260); c.textBaseline = 'alphabetic'; fit(650, 86, 56, name); c.fillText(name, 190, 215);
  let size = 172, rows; do { size -= 6; c.font = `760 ${size}px ${FONT}`; rows = lines(c, question, wide); } while (rows.length * size * 1.08 > H - 590 || rows.some((r) => c.measureText(r).width > wide));
  c.fillStyle = '#fff'; rows.forEach((r, i) => c.fillText(r, 190, 270 + size * (0.86 + i * 1.08))); if (!hint) return;
  // the sentence below it, as large as the rest of the screen allows
  const top = 300 + size * rows.length * 1.08; let small = 98, more; do { small -= 4; c.font = `560 ${small}px ${FONT}`; more = lines(c, hint, wide); } while (small > 62 && top + more.length * small * 1.18 > H - 110);
  c.fillStyle = '#dbe8ee'; more.slice(0, 3).forEach((r, i) => c.fillText(r, 190, top + small * (0.95 + i * 1.18)));
}

/** words(): { name, question, hint }. page: folder of the project, there lies its plan. */
export async function createWall(lab, { page, words, colour = '#58d6b0' }) {
  const { T, info } = lab, [x, y, z, w, h] = info.screens[0], H = Math.round((W * h) / w), canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 16;
  const face = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false })); face.position.set(x, y, z + 0.004); lab.walls.add(face);
  const base = new URL(`../${page}/`, import.meta.url), way = await fetch(new URL('prozess.json', base)).then((r) => (r.ok ? r.json() : null)).catch(() => null), plans = {};
  // the light that walks along the plan
  const spark = new T.Group(), core = new T.Mesh(new T.SphereGeometry(0.014, 20, 14), new T.MeshBasicMaterial({ color: '#ff7a1a', toneMapped: false })), ring = new T.Mesh(new T.CircleGeometry(0.05, 40), new T.MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false })); spark.add(core, ring); spark.visible = false; lab.walls.add(spark);
  let shown = null, place = null, said = '';   // null: the question, 'plan': the plan, a function: something the project paints itself

  async function picture() { const l = lang(); plans[l] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL(`prozess.${l}.svg`, base).href; }); return plans[l]; }
  function title() { said = JSON.stringify(words()); paintQuestion(canvas, words(), colour); }
  async function paint() {
    const wanted = shown; place = null; if (typeof wanted === 'function') wanted(canvas.getContext('2d'), W, H); else if (!wanted) title(); else {
      let image; try { image = await picture(); } catch { title(); map.needsUpdate = true; lab.touch(); return; } if (shown !== wanted) return;
      const c = canvas.getContext('2d'), k = Math.min((W - 60) / image.naturalWidth, (H - 60) / image.naturalHeight), pw = image.naturalWidth * k, ph = image.naturalHeight * k; c.fillStyle = '#dfe7ea'; c.fillRect(0, 0, W, H); place = [(W - pw) / 2, (H - ph) / 2, pw, ph]; c.drawImage(image, ...place);
    }
    map.needsUpdate = true; lab.touch();
  }
  onLanguage(paint); await paint();
  return {
    camera: [[x, y + 0.02, z + 2], [x, y, z], [w * 1.03, h * 1.06]],
    /** null: the question of the project, 'plan': its plan, a function (context, width, height): its own picture. */
    async show(next) { if (next !== shown || typeof next === 'function' || (!next && JSON.stringify(words()) !== said)) { shown = next; spark.visible = false; await paint(); } },
    /** The light walks along the main path once. move: tween of the scene, so it stops when the visitor leaves. */
    async walk(motion) {
      if (!way || !place) return; const [px, py, pw, ph] = place, points = way.path.map(([a, b, stop]) => [x - w / 2 + ((px + a * pw) / W) * w, y + h / 2 - ((py + b * ph) / H) * h, stop]);
      spark.position.set(points[0][0], points[0][1], z + 0.03); spark.visible = true; lab.touch();
      for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], far = Math.hypot(b[0] - a[0], b[1] - a[1]); if (far > 0.001) await motion.tween(far / 0.42 + 0.02, (_, k) => { spark.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z + 0.03); lab.touch(); }); if (b[2]) await motion.wait(0.35); }
      spark.visible = false; lab.touch();
    } };
}
export const planText = () => t('Der ganze Ablauf als BPMN-Plan. Jeder Kasten nennt die Datei oder das Werkzeug dahinter. Das Licht zeigt den Weg.', 'The whole process as a BPMN plan. Every box names the file or tool behind it. The light shows the way.');
