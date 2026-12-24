// The six Westgard rules, translated line by line from ARIA's src/qc/rules.py.
// Every rule returns the positions of the points that triggered it.
export const RULES = [
  { id: '1-2s', last: 3, warning: true, de: 'Ein Wert liegt mehr als 2 SD vom Sollwert entfernt (nur Warnung)', en: 'One value is more than 2 SD from the target (warning only)' },
  { id: '1-3s', last: 3, de: 'Ein Wert liegt mehr als 3 SD vom Sollwert entfernt', en: 'One value is more than 3 SD from the target' },
  { id: '2-2s', last: 6, de: 'Zwei Werte nacheinander über 2 SD auf derselben Seite', en: 'Two values in a row beyond 2 SD on the same side' },
  { id: 'R-4s', last: 6, de: 'Sprung von mehr als 4 SD zwischen zwei Werten', en: 'Jump of more than 4 SD between two values' },
  { id: '4-1s', last: 12, de: 'Vier Werte nacheinander über 1 SD auf derselben Seite', en: 'Four values in a row beyond 1 SD on the same side' },
  { id: '10x', last: 30, de: 'Zehn Werte nacheinander auf derselben Seite', en: 'Ten values in a row on the same side' },
];

const sameSide = (values, limit) => values.every((z) => z > limit) || values.every((z) => z < -limit);
const TESTS = {
  '1-2s': [1, ([z]) => Math.abs(z) > 2],
  '1-3s': [1, ([z]) => Math.abs(z) > 3],
  '2-2s': [2, (w) => sameSide(w, 2)],
  'R-4s': [2, ([a, b]) => Math.abs(b - a) > 4],
  '4-1s': [4, (w) => sameSide(w, 1)],
  '10x': [10, (w) => sameSide(w, 0)],
};

/** Checks the newest values. Each rule only looks at its own number of recent runs. */
export function evaluate(z) {
  const hits = {};
  for (const { id, last } of RULES) {
    const [size, test] = TESTS[id];
    const points = new Set();
    for (let i = Math.max(0, z.length - last); i + size <= z.length; i++) {
      if (test(z.slice(i, i + size))) for (let k = i; k < i + size; k++) points.add(k);
    }
    if (points.size) hits[id] = [...points];
  }
  const rejected = Object.keys(hits).some((id) => id !== '1-2s');
  return { status: rejected ? 'FAIL' : hits['1-2s'] ? 'WARNING' : 'PASS', hits };
}

/** Reads numbers typed by a visitor. German decimal commas are fine when values are separated by spaces or lines. */
export function parseValues(text) {
  const parts = text.trim().split(/[\s;]+/).filter(Boolean);
  if (!parts.length) return { error: 'empty' };
  if (parts.length > 200) return { error: 'many' };
  const values = [];
  for (const part of parts) {
    if (!/^[+-]?\d{1,6}([.,]\d{1,6})?$/.test(part)) return { error: 'format', part: part.slice(0, 20) };
    values.push(Number(part.replace(',', '.')));
  }
  return { values };
}
