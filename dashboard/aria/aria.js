import { $, el, t, lang, onLanguage, table } from '../assets/site.js';
import { RULES, evaluate, parseValues } from './westgard.js';
import { connectSteps } from '../assets/stage.js';
import { VIEWS, createScene } from './scene.js';

const num = (n, digits = 2) => n.toLocaleString(lang() === 'de' ? 'de-DE' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (n) => (n > 0 ? '+' : '') + num(n);
const svg = (tag, attrs, text) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
};

const lab = createScene($('#stage'));
const mark = connectSteps(lab?.stage, $('.steps'), Object.values(VIEWS));
let data = null;
let run = null;        // the series on screen; own values have no date and no conditions
let picked = null;     // the rule whose points are highlighted

function drawChart(result) {
  const narrow = $('#chart').clientWidth < 500;
  const W = narrow ? 420 : 760, H = 330, L = 44, R = 12, T = 14, B = 30;
  const top = Math.max(4, Math.ceil(Math.max(...run.z.map(Math.abs))));
  const step = Math.max(1, Math.ceil(top / 4));
  const x = (i) => L + ((i + 0.5) * (W - L - R)) / run.z.length;
  const y = (z) => T + ((top - z) * (H - T - B)) / (2 * top);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t(`Verlauf von ${run.z.length} Kontrollwerten, letzter Wert ${signed(run.z.at(-1))} SD`, `Course of ${run.z.length} control values, latest value ${signed(run.z.at(-1))} SD`) });
  root.append(svg('rect', { x: L, y: y(2), width: W - L - R, height: y(-2) - y(2), fill: 'var(--ok-bg)' }));
  for (let v = -Math.floor(top / step) * step; v <= top; v += step) {
    root.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? '#8e96b5' : 'var(--line)', 'stroke-width': 1 }));
    root.append(svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, `${v > 0 ? '+' : ''}${v} SD`));
  }
  for (const v of [-3, 3]) root.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--bad)', 'stroke-width': 1.5 }));
  root.append(svg('polyline', { points: run.z.map((z, i) => `${x(i)},${y(z)}`).join(' '), fill: 'none', stroke: 'var(--main)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const marked = new Set(picked ? result.hits[picked] : Object.values(result.hits).flat());
  run.z.forEach((z, i) => root.append(svg('circle', { cx: x(i), cy: y(z), r: marked.has(i) ? 6.5 : 4, fill: marked.has(i) ? 'var(--bad)' : 'var(--main)', stroke: '#fff', 'stroke-width': 2 })));
  const label = (i) => (run.d ? new Date(run.d[i]).toLocaleDateString(lang() === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit' }) : String(i + 1));
  root.append(svg('text', { x: L, y: H - 8 }, label(0)), svg('text', { x: W - R, y: H - 8, 'text-anchor': 'end' }, label(run.z.length - 1)));

  const cross = svg('line', { y1: T, y2: H - B, stroke: 'var(--ink)', 'stroke-width': 1, visibility: 'hidden' });
  root.append(cross);
  const tip = el('div', { class: 'tip', hidden: true });
  root.addEventListener('pointermove', (e) => {
    const box = root.getBoundingClientRect();
    const px = ((e.clientX - box.left) * W) / box.width;
    const i = Math.min(run.z.length - 1, Math.max(0, Math.round(((px - L) * run.z.length) / (W - L - R) - 0.5)));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(`${signed(run.z[i])} SD`, el('br'), run.d ? `${label(i)} ${run.d[i].slice(11)}, ${num(run.temp[i], 1)} °C` : `${t('Wert', 'Value')} ${i + 1}`);
    tip.hidden = false;
    tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, (x(i) * box.width) / W - tip.offsetWidth / 2))}px`;
  });
  root.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  $('#chart').replaceChildren(root, tip);
}

function render() {
  if (!run) return;
  const result = evaluate(run.z);
  if (picked && !result.hits[picked]) picked = null;
  $('#ctitle').textContent = run.own ? t('Ihre eigenen Werte', 'Your own values') : `${run.t} ${run.l}, ${run.i}`;
  drawChart(result);
  $('#table').replaceChildren(table(run.own ? ['#', 'SD'] : [t('Zeit', 'Time'), 'SD', t(`Messwert (${run.unit})`, `Value (${run.unit})`), '°C', t('Charge', 'Lot')],
    run.z.map((z, i) => (run.own ? [String(i + 1), signed(z)] : [run.d[i].replace('T', ' '), signed(z), num(run.mean + z * run.sd), num(run.temp[i], 1), run.lot[i]]))));

  const verdict = { PASS: ['ok', '✓ Freigeben', '✓ Release', 'Keine Regel ist verletzt.', 'No rule is broken.'],
    WARNING: ['warn', '! Beobachten', '! Watch', 'Nur die Warnregel ist verletzt. Die Messung bleibt gültig.', 'Only the warning rule is broken. The run stays valid.'],
    FAIL: ['bad', '✕ Stoppen', '✕ Stop', 'Mindestens eine Stopp-Regel ist verletzt. Erst die Ursache suchen, dann neu messen.', 'At least one stop rule is broken. Find the cause first, then measure again.'] }[result.status];
  $('#verdict').replaceChildren(el('span', { class: `tag ${verdict[0]}` }, t(verdict[1], verdict[2])), el('p', {}, t(verdict[3], verdict[4])));
  $('#rules').replaceChildren(...RULES.map((r) => el('li', {}, el('button', {
    type: 'button', class: r.warning ? 'w' : '', disabled: !result.hits[r.id], 'aria-pressed': String(picked === r.id),
    onclick: () => { picked = picked === r.id ? null : r.id; render(); lab?.mark(new Set(picked ? result.hits[picked] : Object.values(result.hits).flat())); document.querySelector(`#rules [data-id="${r.id}"]`).focus(); }, 'data-id': r.id,
  }, el('b', {}, r.id), t(r.de, r.en)))));

  $('#condcard').hidden = Boolean(run.own);
  if (!run.own) {
    const last = run.z.length - 1, lot = run.lot[last].slice(-3);
    const ok = (good, de, en) => el('span', { class: `tag ${good ? 'ok' : 'warn'}` }, good ? t('✓ unauffällig', '✓ normal') : `! ${t(de, en)}`);
    $('#cond').replaceChildren(table([t('Bedingung', 'Condition'), t('Wert', 'Value'), t('Grenze', 'Limit'), t('Bewertung', 'Assessment')], [
      [t('Raumtemperatur', 'Room temperature'), `${num(run.temp[last], 1)} °C`, '18–23 °C', ok(run.temp[last] >= 18 && run.temp[last] <= 23, 'außerhalb', 'out of range')],
      [t('Luftfeuchte', 'Humidity'), `${num(run.hum[last], 0)} %`, '40–60 %', ok(run.hum[last] >= 40 && run.hum[last] <= 60, 'außerhalb', 'out of range')],
      [t('Stunden seit Kalibrierung', 'Hours since calibration'), `${num(run.cal[last], 0)} h`, t('bis 24 h', 'up to 24 h'), ok(run.cal[last] <= 24, 'zu lange', 'too long')],
      [t('Reagenz-Charge', 'Reagent lot'), run.lot[last], t('Referenz: -01', 'Reference: -01'), ok(lot === '-01', 'misst im Schnitt niedriger', 'reads lower on average')],
    ]));
  }
}

function bars(target, rows) {
  const max = Math.max(...rows.map((r) => Math.abs(r[1])));
  $(target).replaceChildren(...rows.map(([name, mean, count]) => el('div', { class: 'bar', title: `n = ${count.toLocaleString(lang())}` }, el('span', {}, name), el('i', { style: `width:${(Math.abs(mean) / max) * 100}%` }), el('span', {}, `${signed(mean)} SD`))));
}

/** Shows the current series in the 3D laboratory. */
function measure(options) {
  const { status, hits } = evaluate(run.z);
  return lab?.show({ z: run.z, status, marked: new Set(Object.values(hits).flat()), temp: run.temp?.at(-1), level: Math.max(0, ['L1', 'L2', 'L3'].indexOf(run.l)) }, { onStep: mark, ...options });
}

function choose(next, options = { quick: true, onStep: () => {} }) {
  run = next; picked = null;
  if (!next.own) { $('#i').value = next.i; $('#t').value = next.t; $('#l').value = next.l; }
  render(); measure(options);
}

const showLoadError = () => {
  $('#fehler').textContent = t('Die Messdaten konnten nicht geladen werden. Prüfen Sie die Verbindung und laden Sie die Seite neu. Eigene Werte können Sie trotzdem prüfen.', 'The measurements could not be loaded. Check your connection and reload the page. You can still check your own values.');
  $('#fehler').hidden = false;
};
let failed = false;

async function load() {
  const response = await fetch('data.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  data = await response.json();
  for (const key of ['i', 't', 'l']) {
    $(`#${key}`).replaceChildren(...[...new Set(data.runs.map((r) => r[key]))].map((v) => el('option', {}, v)));
    $(`#${key}`).disabled = false;
    $(`#${key}`).addEventListener('change', () => choose(data.runs.find((r) => r.i === $('#i').value && r.t === $('#t').value && r.l === $('#l').value)));
  }
  const stopped = data.runs.filter((r) => evaluate(r.z).status === 'FAIL');
  $('#next').disabled = $('#measure').disabled = false;
  $('#next').addEventListener('click', () => choose(stopped[(stopped.indexOf(run) + 1) % stopped.length]));
  bars('#temp', data.temp); bars('#lot', data.lot);
  if (!run) choose(stopped[0]);
}

$('#ownform').addEventListener('submit', (e) => {
  e.preventDefault();
  const { values, error, part } = parseValues($('#vals').value);
  $('#valerr').hidden = !error;
  if (error) {
    $('#valerr').textContent = { empty: t('Bitte geben Sie mindestens eine Zahl ein.', 'Please enter at least one number.'), many: t('Bitte höchstens 200 Werte eingeben.', 'Please enter at most 200 values.'),
      format: t(`„${part}“ ist keine Zahl. Beispiel: 1,5 -0,3 2,1`, `“${part}” is not a number. Example: 1.5 -0.3 2.1`) }[error];
    return;
  }
  choose({ own: true, z: values });
  $('#measure').disabled = false;
});
$('#measure').addEventListener('click', () => measure({ follow: true }));
onLanguage(() => { render(); lab?.relabel(); if (data) { bars('#temp', data.temp); bars('#lot', data.lot); } if (failed) showLoadError(); });
let timer; addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(render, 150); });
load().catch(() => { failed = true; $('#ctitle').textContent = ''; showLoadError(); });
