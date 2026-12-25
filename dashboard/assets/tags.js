// Names over the things in a room, large enough to read. A click walks there. The map at the bottom does the same for keyboard and screen reader.
import { el } from './site.js';

/** places(): [{ n?, at: [x, y, z], name, go }], n is the number of the station. Returns { draw, show }. */
export function createTags(view, lab, places) {
  const { T, camera, renderer } = lab, box = el('div', { class: 'tags', 'aria-hidden': 'true' }), point = new T.Vector3(), canvas = renderer.domElement; let list = [];
  view.append(box); const sizes = new Map(); new ResizeObserver(() => sizes.clear()).observe(view);   // asking the page for sizes in every picture is slow
  const sizeOf = (tag) => { let s = sizes.get(tag); if (!s) { s = [tag.offsetWidth, tag.offsetHeight]; if (s[0]) sizes.set(tag, s); } return s; };
  lab.tick(() => {
    if (box.hidden) return; const taken = [], width = canvas.clientWidth, height = canvas.clientHeight;
    [...box.children].forEach((tag, i) => {
      point.set(...list[i].at).project(camera); const [w, h] = sizeOf(tag), foot = ((1 - point.y) / 2) * height, x = Math.max(6, Math.min(width - w - 6, ((point.x + 1) / 2) * width - w / 2)); let y = foot - h - 18;
      // If two names would overlap, the later one moves up
      for (let again = true; again;) { again = false; for (const r of taken) if (x < r.x + r.w + 8 && r.x < x + w + 8 && y < r.y + r.h + 8 && r.y < y + h + 8) { y = r.y - h - 9; again = true; } }
      taken.push({ x, y, w, h }); tag.style.transform = `translate(${x}px, ${y}px)`; tag.style.setProperty('--line', `${Math.max(10, foot - y - h)}px`); tag.style.setProperty('--at', `${((point.x + 1) / 2) * width - x}px`); tag.classList.toggle('away', point.z > 1);
    });
  });
  return { draw() { list = places(); sizes.clear(); box.replaceChildren(...list.map((p) => el('button', { type: 'button', tabindex: -1, onclick: p.go }, ...(p.n ? [el('i', {}, String(p.n))] : []), el('span', {}, p.name)))); }, show(on) { box.hidden = !on; } };
}
