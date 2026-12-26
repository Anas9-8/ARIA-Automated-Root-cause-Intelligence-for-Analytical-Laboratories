import { $, el, t, lang, onLanguage, table } from '../assets/site.js';
import { createTour } from '../assets/tour.js';
import { createAriaScene, CAMERAS } from './scene.js';
import { RULES, evaluate, parseValues, withRuns } from './westgard.js';
import { firstAlarm, movingAverage, withError } from './patients.js';
import { drawControls, drawPanel, drawPatients, drawSheet, num, signed } from './screens.js';

let current = null, runs = null, day = null, today = { kind: 'series', name: 'ok' };

const rule = (id) => { const r = RULES.find((x) => x.id === id); return t(r.de, r.en); };
const strongest = (hits) => ['1-3s', '2-2s', 'R-4s', '4-1s', '10x', '1-2s'].find((id) => hits[id]);

/** Works out everything the scene shows. The verdict always comes from the same rules as in the Python code. */
function work() {
  if (today.kind === 'patients') {
    const values = withError(day.values, day.start, today.shift), averages = movingAverage(values, day.plan), alarm = firstAlarm(averages, day.plan), found = alarm >= 0;
    const waited = alarm - day.start + 1, error = num(today.shift);
    return { status: found ? 'WARNING' : 'PASS', draw: (c, shown) => drawPatients(c, { values, averages, plan: day.plan, start: today.shift ? day.start : null, alarm, message: found ? t(`Mittelwert zu hoch. Alarm bei Patient ${alarm + 1}.`, `Average too high. Alarm at patient ${alarm + 1}.`) : t('Der Mittelwert bleibt im grünen Bereich.', 'The average stays in the green area.') }, shown),
      word: found ? t('KONTROLLE JETZT', 'CHECK NOW') : t('IN ORDNUNG', 'ALL GOOD'), line: found ? t('Der Mittelwert der Patienten ist verschoben.', 'The average of the patients has moved.') : t('Der Mittelwert der Patienten ist ruhig.', 'The average of the patients is steady.'), count: t('400 Patienten, Natrium', '400 patients, sodium'),
      title: found ? t('Kontrollprobe sofort messen', 'Measure a control sample now') : t('Kein Alarm', 'No alarm'),
      reason: found ? t(`Der Fehler von ${error} mmol/L begann bei Patient ${day.start + 1}. Bemerkt wurde er ${waited} Patienten später.`, `The error of ${error} mmol/L began at patient ${day.start + 1}. It was noticed ${waited} patients later.`)
        : today.shift ? t(`Das Gerät misst ${error} mmol/L zu hoch. Dieser Fehler ist zu klein, um ihn an diesem Tag zu bemerken.`, `The analyser reads ${error} mmol/L too high. This error is too small to be noticed on this day.`) : t('Das Gerät misst richtig.', 'The analyser measures correctly.'),
      rows: [[t('Prüfung', 'Check'), t('Mittelwert der letzten 50 Patienten', 'Average of the last 50 patients')], [t('Erlaubt', 'Allowed'), `${num(day.plan.target - day.plan.limit)} – ${num(day.plan.target + day.plan.limit)} mmol/L`]],
      next: found ? t('Ergebnisse zurückhalten, Kontrolle messen, dann entscheiden.', 'Hold back results, measure a control, then decide.') : t('Weiter messen. Die nächste Kontrollprobe bleibt Pflicht.', 'Carry on. The next control sample is still required.') };
  }
  const run = today.run, result = evaluate(run.z, run.run), hit = strongest(result.hits), name = run.own ? t('Ihre eigenen Werte', 'Your own values') : `${run.t} ${run.l}`;
  const marked = new Set(Object.entries(result.hits).filter(([id]) => result.status !== 'FAIL' || id !== '1-2s').flatMap(([, points]) => points)), last = run.z.length - 1;
  const word = { PASS: t('FREIGEGEBEN', 'RELEASED'), WARNING: t('BEOBACHTEN', 'WATCH'), FAIL: t('GESTOPPT', 'STOPPED') }[result.status];
  const rows = [[t('Prüfung', 'Check'), `${name}, ${run.z.length} ${t(run.z.length === 1 ? 'Kontrollwert' : 'Kontrollwerte', run.z.length === 1 ? 'control value' : 'control values')}`], [t('Grund', 'Reason'), hit ? `${rule(hit)} (${hit})` : run.own ? t('Fünf Regeln sind erfüllt. R-4s braucht eine zweite Kontrollprobe.', 'Five rules are met. R-4s needs a second control sample.') : t('Alle sechs Regeln sind erfüllt.', 'All six rules are met.')]];
  if (!run.own && result.status === 'FAIL') {
    const notes = [run.temp[last] > 23 && t(`Raum ${num(run.temp[last])} °C, erlaubt sind 18 bis 23 °C`, `Room ${num(run.temp[last])} °C, allowed is 18 to 23 °C`), !run.lot[last].endsWith('-01') && t(`Reagenz-Charge ${run.lot[last]}`, `Reagent lot ${run.lot[last]}`)].filter(Boolean);
    rows.push([t('Auffällig', 'Worth a look'), notes.join('; ') || t('Raum und Reagenz unauffällig', 'Room and reagent look normal')]);
  }
  return { status: result.status, hits: result.hits, draw: (c, shown) => drawControls(c, { title: `${name} ${t('Kontrollprobe', 'control sample')}`, z: run.z, marked, status: result.status, message: hit ? rule(hit) : t('Alle Werte liegen nahe am Sollwert.', 'All values are close to the target.') }, shown), word,
    line: { PASS: t('Das Gerät darf Patienten messen.', 'The analyser may measure patients.'), WARNING: t('Ein Wert ist auffällig. Weiter beobachten.', 'One value stands out. Keep watching.'), FAIL: t('Kein Patientenergebnis geht hinaus.', 'No patient result leaves the lab.') }[result.status], count: name,
    title: { PASS: t('Gerät darf messen', 'Analyser may measure'), WARNING: t('Gerät beobachten', 'Watch the analyser'), FAIL: t('Gerät gestoppt', 'Analyser stopped') }[result.status], reason: hit ? `${rule(hit)}.` : t('Alle Werte liegen nahe am Sollwert.', 'All values are close to the target.'), rows,
    next: { PASS: t('Patientenproben messen.', 'Measure patient samples.'), WARNING: t('Nächste Kontrolle genau ansehen.', 'Look closely at the next control.'), FAIL: t('Ursache suchen, beheben, Kontrolle neu messen.', 'Find and fix the cause, then repeat the control.') }[result.status] };
}

/** One short explanation per station, in words that need no laboratory knowledge. */
function story(w) {
  const patients = today.kind === 'patients';
  return [
    [t('Darf dieses Gerät heute messen?', 'May this analyser measure today?'), t('Das Gerät misst Blutproben. Misst es falsch, bekommt jemand ein falsches Ergebnis. ARIA passt darauf auf. Starten Sie den Rundgang. Unten rechts wählen Sie einen anderen Fall.', 'This machine measures blood samples. If it is wrong, someone gets a wrong result. ARIA watches over it. Start the tour. Choose another case at the bottom right.')],
    [t('Vier Patienten und eine Probe zum Testen', 'Four patients and one sample for testing'), patients ? t('Die grauen Röhrchen sind von Patienten. Das grüne ist eine Kontrollprobe, ihr richtiger Wert ist bekannt. Sie wird aber nur wenige Male am Tag gemessen. Was passiert dazwischen?', 'The grey tubes belong to patients. The green one is a control sample with a known value. But it is measured only a few times a day. What happens in between?') : t('Die grauen Röhrchen sind von Patienten. Beim grünen Röhrchen kennt das Labor den richtigen Wert schon. Es ist die Kontrollprobe.', 'The grey tubes belong to patients. For the green tube, the lab already knows the right value. It is the control sample.')],
    [t('Das Gerät misst', 'The analyser measures'), patients ? t('400 Patienten werden heute gemessen. ARIA rechnet nach jedem Patienten den Mittelwert der letzten 50 aus.', '400 patients are measured today. After each one, ARIA works out the average of the last 50.') : t('Das Gerät misst die Kontrollprobe wie jede andere Probe. ARIA liest den Wert und vergleicht ihn mit dem richtigen Wert.', 'The analyser measures the control like any other sample. ARIA reads the value and compares it with the right one.')],
    [t('Liegt der Wert im grünen Bereich?', 'Is the value in the green area?'), patients ? `${t('Jeder graue Punkt ist ein Patient. Die Linie ist ihr Mittelwert.', 'Each grey point is a patient. The line is their average.')} ${w.reason}` : `${t('Jeder Punkt ist eine Kontrolle. In der Mitte ist richtig.', 'Each point is one control. The middle is correct.')} ${w.reason}`],
    [{ PASS: t('Grün: Es darf gemessen werden', 'Green: go ahead'), WARNING: t('Gelb: Bitte hinsehen', 'Yellow: please have a look'), FAIL: t('Rot: Stopp', 'Red: stop') }[w.status], w.line],
    [t('Ein Mensch entscheidet', 'A person decides'), `${t('ARIA schreibt auf, was passiert ist und warum. Die Unterschrift bleibt beim Labor.', 'ARIA writes down what happened and why. The signature stays with the laboratory.')} ${w.next}`],
  ];
}

const NAMES = [['Überblick', 'Overview', 'M3 10l7-6 7 6M5 9v7h10V9'], ['Proben', 'Samples', 'M7 3h6M8 3v11a2 2 0 0 0 4 0V3M8 9h4'], ['Gerät', 'Analyser', 'M3 16V8l3-4h11v12zM6 8h5v4H6zM14 8h1M14 11h1'], ['Kurve', 'Chart', 'M3 3v14h14M5 12l3-4 3 3 5-6'], ['Ampel', 'Light', 'M7 2h6v16H7zM10 5.5h.1M10 10h.1M10 14.5h.1'], ['Bericht', 'Report', 'M5 2h7l3 3v13H5zM8 8h4M8 11h4M8 14h2']];
let scene = null;
const PLACES = [null, [-0.6, 1.02, 0.17], [-0.15, 1.52, 0], [1.0, 1.46, -0.1], [0.315, 1.66, -0.16], [0.53, 0.93, 0.155]];   // where the names stand in the room
const tour = createTour($('#lab'), { room: 'aria', cameras: CAMERAS, show: (i) => scene.show(i, current),
  words: () => ({ name: t('ARIA, Qualitätskontrolle im Labor', 'ARIA, quality control in the laboratory'), question: t('Darf dieses Gerät heute messen?', 'May this analyser measure today?'), hint: t('Ein falsches Gerät sieht genauso aus wie ein richtiges.', 'A wrong analyser looks exactly like a correct one.') }),
  stations: () => (current ? story(current) : NAMES.map(() => ['', ''])).map(([title, text], i) => ({ name: t(...NAMES[i]), icon: NAMES[i][2], at: PLACES[i], gap: i === 3 ? -14 : 18, title, text, fact: current && i >= 3 ? [{ PASS: 'ok', WARNING: 'warn', FAIL: 'bad' }[current.status], current.title] : null })) });
function render() {
  if (!today.run && today.kind === 'series') return;
  current = work(); scene?.paint(current); $('#lab').dataset.result = current.status;
  $('#urteil').className = `verdict ${current.status.toLowerCase()}`; $('#urteil').replaceChildren(el('b', {}, current.title), el('span', {}, current.reason));
  document.querySelectorAll('#lage button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lage === today.name)));
  $('#fehlergroesse').hidden = today.kind !== 'patients'; $('#eigene').hidden = today.name !== 'eigene';
  if (today.kind === 'patients') $('#fehlerwert').textContent = `${num(today.shift)} mmol/L`;
  tour.draw(); details();
}

function details() {
  if (today.kind === 'patients') { $('#regeln').hidden = true; $('#werte').hidden = true; return; }
  $('#regeln').hidden = $('#werte').hidden = false;
  $('#regelliste').replaceChildren(...RULES.map((r) => el('li', { class: current.hits[r.id] ? (r.warning ? 'warn' : 'bad') : '' }, el('b', {}, r.id), el('span', {}, t(r.de, r.en)), el('em', {}, current.hits[r.id] ? t('verletzt', 'broken') : r.pair && today.run.own ? t('braucht zwei Kontrollproben', 'needs two control samples') : t('erfüllt', 'met')))));
  const run = today.run;
  $('#tabelle').replaceChildren(table(run.own ? ['#', 'SD'] : [t('Zeit', 'Time'), 'SD', t(`Messwert (${run.unit})`, `Value (${run.unit})`), '°C', t('Charge', 'Lot')], run.z.map((z, i) => (run.own ? [String(i + 1), signed(z, 2)] : [run.d[i].replace('T', ' '), signed(z, 2), num(run.mean + z * run.sd, 2), num(run.temp[i]), run.lot[i]]))));
}
function measured() {
  $('#messung').replaceChildren(table([t('Fehler des Geräts', 'Error of the analyser'), t('bemerkt', 'noticed'), t('Patienten bis zum Alarm', 'Patients until the alarm')],
    day.measured.map((m) => (m.shift ? [`${num(m.shift)} mmol/L`, `${m.found} ${t('von', 'of')} ${m.days} ${t('Tagen', 'days')}`, m.found > m.days / 2 ? t(`${m.patients_until_alarm} (Median)`, `${m.patients_until_alarm} (median)`) : t('zu selten bemerkt', 'noticed too rarely')] : [t('kein Fehler', 'no error'), `${m.found + m.early} ${t('Fehlalarme an', 'false alarms on')} ${m.days} ${t('Tagen', 'days')}`, '–']))));
}

const series = (test) => runs.find((r) => test(evaluate(r.z, r.run)));
const pick = { ok: () => series((e) => !Object.keys(e.hits).length), sprung: () => series((e) => e.hits['1-3s']), drift: () => series((e) => e.status === 'FAIL' && !e.hits['1-3s'] && (e.hits['10x'] || e.hits['4-1s'])) };
$('#lage').addEventListener('click', (e) => {
  const name = e.target.closest('button')?.dataset.lage; if (!name) return;
  if (name === 'patienten') today = { kind: 'patients', name, shift: Number($('#shift').value) };
  else if (name === 'eigene') { today = { ...today, name }; if (!own()) { $('#eigene').hidden = false; } }
  else today = { kind: 'series', name, run: pick[name]() };
  render(); tour.go(3);
});
$('#shift').addEventListener('input', () => { today = { kind: 'patients', name: 'patienten', shift: Number($('#shift').value) }; render(); });

function own() {
  const { values, error, part } = parseValues($('#vals').value); $('#valerr').hidden = !error; $('#vals').setAttribute('aria-invalid', String(Boolean(error)));
  if (error) {
    $('#valerr').textContent = { empty: t('Bitte geben Sie mindestens eine Zahl ein.', 'Please enter at least one number.'), many: t('Bitte höchstens 200 Werte eingeben.', 'Please enter at most 200 values.'), format: t(`„${part}“ ist keine Zahl. Beispiel: 1,5 -0,3 2,1`, `“${part}” is not a number. Example: 1.5 -0.3 2.1`) }[error];
    return false;
  }
  today = { kind: 'series', name: 'eigene', run: { own: true, z: values } }; return true;
}
$('#eigene').addEventListener('submit', (e) => { e.preventDefault(); if (own()) { render(); tour.go(3); } });

const failText = () => t('Die Messdaten konnten nicht geladen werden. Prüfen Sie die Verbindung und laden Sie die Seite neu. Eigene Werte können Sie trotzdem prüfen.', 'The measurements could not be loaded. Check your connection and reload the page. You can still check your own values.');
let failed = false;
async function start() {
  const [a, b] = await Promise.all(['data.json', 'day.json'].map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })));
  runs = withRuns(a.runs); day = b; document.querySelectorAll('#lage button').forEach((x) => { x.disabled = false; });
  const list = $('#reihe'); runs.forEach((r, i) => list.append(el('option', { value: i }, `${r.t} ${r.l}, ${r.i}`))); list.disabled = false;
  list.addEventListener('change', () => { if (list.value === '') return; today = { kind: 'series', name: 'liste', run: runs[list.value] }; render(); $('#lab').scrollIntoView(); tour.go(3); });
  if (!today.run) today = { kind: 'series', name: 'sprung', run: pick.sprung() };
  render(); measured();
}
const ready = start().catch(() => { failed = true; $('#fehler').textContent = failText(); $('#fehler').hidden = false; document.querySelector('[data-lage=eigene]').disabled = false; own(); render(); });
ready.then(() => tour.start(async (lab) => { scene = await createAriaScene(lab); scene.paint(current); }));
onLanguage(() => { if (failed) $('#fehler').textContent = failText(); if (current) render(); if (day) measured(); });
