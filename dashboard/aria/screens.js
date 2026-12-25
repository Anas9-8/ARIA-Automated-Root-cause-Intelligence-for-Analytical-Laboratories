// Draws the pictures for the monitor, the analyser display and the report sheet.
import { t, lang } from '../assets/site.js';
const FONT = 'Archivo, system-ui, sans-serif';
export const num = (n, digits = 1) => n.toLocaleString(lang() === 'de' ? 'de-DE' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const signed = (n, digits = 1) => (n > 0 ? '+' : '') + num(n, digits);

function text(c, s, x, y, size, { bold = false, color = '#eaf2f7', align = 'left', max } = {}) {
  c.font = `${bold ? 700 : 400} ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y, max);
}
function wrap(c, s, x, y, width, size, line, options = {}) {
  c.font = `${options.bold ? 700 : 400} ${size}px ${FONT}`; let row = '';
  for (const word of s.split(' ')) { if (row && c.measureText(`${row} ${word}`).width > width) { text(c, row, x, y, size, options); y += line; row = word; } else row = row ? `${row} ${word}` : word; }
  text(c, row, x, y, size, options); return y + line;
}
function screen(canvas, title, note) {
  const c = canvas.getContext('2d'), { width: w, height: h } = canvas; c.textBaseline = 'alphabetic';
  c.fillStyle = '#0c151f'; c.fillRect(0, 0, w, h); c.fillStyle = '#132231'; c.fillRect(0, 0, w, 74);
  text(c, title, 34, 50, 34, { bold: true }); text(c, note, w - 34, 48, 25, { color: '#9db2c0', align: 'right' }); return c;
}
const INVENTED = () => t('Erfundene Werte', 'Invented values');

/** Control chart: every point is one control sample, the middle line is the known value. */
export function drawControls(canvas, { title, z, marked, message, status }, shown = 1) {
  const c = screen(canvas, title, INVENTED()), w = canvas.width, h = canvas.height;
  const x0 = 120, x1 = w - 40, y0 = 100, y1 = h - 86, top = Math.min(8, Math.max(4, Math.ceil(Math.max(...z.map(Math.abs)) + 0.2)));
  const y = (v) => (y0 + y1) / 2 - (Math.max(-top, Math.min(top, v)) * (y1 - y0)) / (2 * top), x = (i) => x0 + ((i + 0.5) * (x1 - x0)) / z.length;
  for (const [from, to, color] of [[top, 3, '#4a1f27'], [3, 2, '#4a3c17'], [2, -2, '#17362f'], [-2, -3, '#4a3c17'], [-3, -top, '#4a1f27']]) { c.fillStyle = color; c.fillRect(x0, y(from), x1 - x0, y(to) - y(from)); }
  for (const v of [-3, -2, 0, 2, 3]) { c.strokeStyle = v ? '#ffffff44' : '#ffffffaa'; c.lineWidth = v ? 1.5 : 3; c.beginPath(); c.moveTo(x0, y(v)); c.lineTo(x1, y(v)); c.stroke(); text(c, v ? `${v > 0 ? '+' : ''}${v} SD` : t('Soll', 'Target'), x0 - 14, y(v) + 8, 23, { color: '#c3d1da', align: 'right' }); }
  c.strokeStyle = '#79dcc9'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); const seen = Math.max(1, Math.round(z.length * shown)); z.slice(0, seen).forEach((v, i) => c[i ? 'lineTo' : 'moveTo'](x(i), y(v))); c.stroke();
  z.slice(0, seen).forEach((v, i) => { const hit = marked.has(i); c.beginPath(); c.arc(x(i), y(v), hit ? 14 : 7.5, 0, 7); c.fillStyle = hit ? (status === 'WARNING' ? '#ffc04d' : '#ff5449') : '#79dcc9'; c.fill(); if (hit) { c.strokeStyle = '#fff'; c.lineWidth = 3.5; c.stroke(); } });
  if (shown === 1) text(c, message, 34, h - 30, 30, { bold: true, color: { PASS: '#8be3b4', WARNING: '#ffd27a', FAIL: '#ff9d94' }[status], max: w - 68 });
}

/** Patient chart: grey points are single patients, the line is the average of the last 50. */
export function drawPatients(canvas, { values, averages, plan, start, alarm, message }, shown = 1) {
  const c = screen(canvas, t('Natrium: alle Patienten von heute', 'Sodium: all patients today'), INVENTED()), w = canvas.width, h = canvas.height;
  const x0 = 120, x1 = w - 40, y0 = 100, y1 = h - 86, lo = 130, hi = 150, y = (v) => y1 - ((Math.max(lo, Math.min(hi, v)) - lo) * (y1 - y0)) / (hi - lo), x = (i) => x0 + ((i + 0.5) * (x1 - x0)) / values.length;
  c.fillStyle = '#17362f'; c.fillRect(x0, y(plan.target + plan.limit), x1 - x0, y(plan.target - plan.limit) - y(plan.target + plan.limit));
  for (const v of [130, 135, 140, 145, 150]) text(c, String(v), x0 - 14, y(v) + 8, 23, { color: '#c3d1da', align: 'right' });
  c.fillStyle = '#8fa3b1'; const seen = Math.round(values.length * shown); values.slice(0, seen).forEach((v, i) => { c.globalAlpha = 0.55; c.beginPath(); c.arc(x(i), y(v), 3.2, 0, 7); c.fill(); }); c.globalAlpha = 1;
  if (start != null && start < seen) { c.setLineDash([10, 8]); c.strokeStyle = '#ffd27a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x(start), y0); c.lineTo(x(start), y1); c.stroke(); c.setLineDash([]); text(c, t('Gerät misst ab hier zu hoch', 'Analyser reads too high from here'), x(start) + 12, y0 + 28, 24, { color: '#ffd27a' }); }
  c.strokeStyle = '#79dcc9'; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath(); let open = false; averages.slice(0, seen).forEach((a, i) => { if (a != null) { c[open ? 'lineTo' : 'moveTo'](x(i), y(a)); open = true; } }); c.stroke();
  if (alarm >= 0 && alarm < seen) { c.beginPath(); c.arc(x(alarm), y(averages[alarm]), 16, 0, 7); c.fillStyle = '#ffc04d'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 4; c.stroke(); }
  if (shown === 1) text(c, message, 34, h - 30, 30, { bold: true, color: alarm >= 0 ? '#ffd27a' : '#8be3b4', max: w - 68 });
}

/** Small display on the analyser. */
export function drawPanel(canvas, { status, word, line, count }) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height, color = { PASS: '#1d7a4c', WARNING: '#9a6200', FAIL: '#b3261e' }[status];
  c.fillStyle = '#0e1a24'; c.fillRect(0, 0, w, h); c.fillStyle = color; c.fillRect(0, 0, w, 130); text(c, word, 40, 90, 66, { bold: true, color: '#fff', max: w - 80 });
  wrap(c, line, 40, 215, w - 80, 44, 56, { color: '#eaf2f7' }); text(c, count, 40, h - 40, 36, { color: '#a9bcc8', max: w - 80 });
}

/** The printed sheet a person signs. The background stays clear, so the real paper shines through. */
export function drawSheet(canvas, { title, rows, next }) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height, ink = '#1a2233'; c.clearRect(0, 0, w, h);
  text(c, t('Prüfbericht', 'Check report'), 56, 128, 58, { bold: true, color: ink }); text(c, INVENTED(), 56, 172, 28, { color: '#5b6478' });
  c.fillStyle = ink; c.fillRect(56, 196, w - 112, 3); let y = wrap(c, title, 56, 262, w - 112, 44, 54, { bold: true, color: ink }) + 10;
  for (const [name, value] of rows) { text(c, name, 56, y, 27, { color: '#5b6478' }); y = wrap(c, value, 56, y + 40, w - 112, 34, 42, { color: ink }) + 16; }
  text(c, t('Nächster Schritt', 'Next step'), 56, y + 8, 27, { color: '#5b6478' }); wrap(c, next, 56, y + 50, w - 112, 36, 45, { bold: true, color: ink });
  c.fillStyle = '#8b93a5'; c.fillRect(56, h - 92, 380, 2); text(c, t('Unterschrift Labor', 'Signature laboratory'), 56, h - 56, 26, { color: '#5b6478' });
}
