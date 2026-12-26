// The guided walk through a room: what happens now, names over the things, a map of the path, automatic run and reading aloud.
import { el, hush, lang, onLanguage, say, t, voice } from './site.js';
import { createLab } from './lab.js';
import { createDesk } from './desk.js';
import { createMotion } from './kit.js';
import { createTags } from './tags.js';
import { createWall, planText } from './wall.js';

const NS = 'http://www.w3.org/2000/svg', svg = (tag, a, ...c) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...c); return e; };
/** The rooms in the order of the start page, so the last station of one leads to the next. */
const ROOMS = [['rechnungen', 'Rechnungseingang', 'Invoice intake'], ['labor', 'Virtual Lab', 'Virtual Lab'], ['aria', 'ARIA', 'ARIA'], ['dokumente', 'Document Agent', 'Document Agent'], ['biosamples', 'biosamples', 'biosamples'], ['healthalliance', 'HealthAlliance', 'HealthAlliance']];
const PLAN = 'M3 4h5v4H3zM12 4h5v4h-5zM12 12h5v4h-5zM8 6h4M14.500 8v4M3 14h9';

/** room: name of the room and of the folder that holds the plan. words(): text on the wall screen { name, question, hint }.
 *  stations(): [{ name, title, text, icon, count?, at?: place of the name in the room, fact?: [class, text], link?: [text, address], extra?: element, screen?: (context, width, height) => paints the wall screen }].
 *  cameras: [[from, to, size, lens]] or a function that returns them, size is the area in metres that has to be visible. show(i): moves the scene, may return a promise.
 *  For scenes with small steps inside a station: before(i) runs first, inner(+1 or -1) returns the work for the next small step or null, places() gives other names over the things. plan: the last station shows the plan on the wall screen. */
export function createTour(holder, { room, words, stations: own, cameras, show, colour, before = () => {}, inner = () => null, places, plan = true }) {
  const view = holder.querySelector('.view'), now = el('section', { class: 'now pane', id: 'now' }), route = el('nav', { class: 'route wide pane', id: 'route' }); view.after(now, route);
  const side = holder.querySelector('.side'), phone = matchMedia('(max-width: 760px), (max-height: 520px)'); if (side) side.open = false;
  side?.addEventListener('click', (e) => { if (phone.matches && e.target.closest('.choices button')) side.open = false; });   // on a phone the list lies over the room, so it makes way
  let at = 0, running = false, talking = false, lab = null, turn = 0, wall = null, tags = null, motion = null, near = null, sorry = null;
  const file = () => new URL(`../${room}/prozess.${t('de', 'en')}.bpmn`, import.meta.url).href;
  // the last station of every room is the plan on the wall
  const stations = () => (!plan ? own() : [...own(), { name: t('Bauplan', 'Blueprint'), icon: PLAN, title: t('So ist das Projekt gebaut', 'How this project is built'), text: planText(), link: [t('BPMN-Datei herunterladen', 'Download the BPMN file'), file()] }]);
  const count = el('p', { class: 'count' }), title = el('h2', { id: 'do' }), text = el('p', { class: 'why' }), fact = el('p', { class: 'fact' }), link = el('a', { class: 'open' }), extra = el('div', { class: 'extra' }), further = el('a', { class: 'open further', hidden: true }), after = ROOMS[(ROOMS.findIndex(([r]) => r === room) + 1) % ROOMS.length];
  const button = (id, cls, fn) => el('button', { type: 'button', id, class: cls, onclick: fn }), move = (way) => { const work = inner(way); return work ? piece(work) : go(at + way); }, prev = button('prev', '', () => move(-1)), next = button('next', '', () => move(1)), play = button('play', 'go', () => run()), talk = button('talk', 'talk', () => { talking = !talking; if (talking) speak(); else hush(); draw(); });
  now.append(el('div', { 'aria-live': 'polite' }, count, title, text, fact), extra, link, el('div', { class: 'play' }, play, prev, next, talk), further);

  function draw() {
    const all = stations(), last = all.length - 1; at = Math.min(at, last); const s = all[at];      // a new protocol can have fewer stations
    count.classList.toggle('keep', Boolean(s.count) && plan); count.textContent = s.count ?? (at ? `${t('Station', 'Station')} ${at} ${t('von', 'of')} ${last}` : t('Überblick', 'Overview')); title.textContent = s.title || (sorry ? t('Hier fehlen Daten', 'Data is missing here') : ''); text.textContent = s.text || (sorry ? t(...sorry) : '');
    fact.hidden = !s.fact; if (s.fact) { fact.className = `fact ${s.fact[0]}`; fact.textContent = s.fact[1]; }
    extra.replaceChildren(...(s.extra ? [s.extra] : [])); link.hidden = !s.link; if (s.link) { [link.textContent, link.href] = s.link; link.toggleAttribute('download', s.link[1].endsWith('.bpmn')); const out = /^https:/.test(s.link[1]) && !s.link[1].startsWith(location.origin); link.target = out ? '_blank' : ''; link.rel = out ? 'noopener' : ''; }   // a source opens beside the room, not instead of it
    further.hidden = !(plan && at === last); further.textContent = `${t('Nächster Raum', 'Next room')}: ${t(after[1], after[2])}`; further.href = new URL(`../${after[0]}/`, document.querySelector('link[rel=canonical]').href).href;   // the public address, because the ARIA repository holds only its own room
    prev.textContent = t('Zurück', 'Back'); next.textContent = t('Weiter', 'Next'); prev.disabled = at === 0; next.disabled = at === last;
    play.textContent = running ? t('Anhalten', 'Stop') : at === last ? t('Von vorn', 'Start again') : t('Rundgang starten', 'Start the tour'); talk.textContent = t('Vorlesen', 'Read aloud'); talk.setAttribute('aria-pressed', talking); talk.hidden = !voice();
    route.setAttribute('aria-label', t('Karte des Weges', 'Map of the path'));
    const slim = route.clientWidth > 60 && route.clientWidth < 600, Wd = slim ? Math.round(route.clientWidth - 10) : 900, edge = slim ? 24 : 62, big = slim ? Math.max(6, Math.min(17, (Wd - 48) / last / 2 - 2)) : 17; route.classList.toggle('near', Boolean(slim));
    const x = (i) => edge + (i * (Wd - 2 * edge)) / last, y = (i) => (slim ? (i % 2 ? 34 : 44) : i % 2 ? 24 : 42), label = (i) => (slim && i % 2 ? -big - 5 : slim ? big + 14 : 38), side0 = (i) => (slim && i === 0 ? { x: -edge + 1, style: 'text-anchor:start' } : slim && i === last ? { x: edge - 1, style: 'text-anchor:end' } : {}), road = (n) => Array.from({ length: n + 1 }, (_, i) => (i ? `C${(x(i - 1) + x(i)) / 2} ${y(i - 1)} ${(x(i - 1) + x(i)) / 2} ${y(i)} ${x(i)} ${y(i)}` : `M${x(0)} ${y(0)}`)).join('');
    const focused = document.activeElement?.closest?.('.stop')?.dataset.i, map = svg('svg', { viewBox: `0 0 ${Wd} ${slim ? 80 : 88}` }, svg('path', { class: 'road', d: road(last) }), svg('path', { class: 'road gone', d: road(at) }));
    all.forEach((p, i) => { const g = svg('g', { class: `stop${i < at ? ' past' : ''}`, transform: `translate(${x(i)} ${y(i)})`, role: 'button', tabindex: 0, 'data-i': i, 'aria-label': p.name }, svg('circle', { r: i === at ? big + (slim ? 1 : 3) : big }), svg('path', { class: 'ic', d: p.icon, transform: slim ? 'scale(.85) translate(-10 -10)' : 'translate(-10 -10)' }), svg('text', { y: label(i), ...side0(i) }, (slim && p.short) || p.name)); if (i === at) g.setAttribute('aria-current', 'step'); g.addEventListener('click', () => go(i)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(i); } }); map.append(g); });
    route.replaceChildren(map); if (focused != null) map.querySelector(`[data-i="${focused}"]`)?.focus({ preventScroll: true }); if (map.clientWidth > route.clientWidth) route.scrollTo({ left: (x(at) / Wd) * map.clientWidth - route.clientWidth / 2, behavior: 'smooth' });
    tags?.draw();
    // the closed panel shows which case is chosen; a message about a problem opens it
    if (side) { const chosen = side.querySelector('[aria-pressed=true]'); side.querySelector('.chosen').textContent = [...((chosen?.querySelector(`.${lang()}`) ?? chosen)?.childNodes ?? [])].filter((n) => n.nodeName !== 'I').map((n) => n.textContent).join(' '); if (side.querySelector('.error:not([hidden])')) side.open = true; }
  }
  const speak = () => voice() && say(`${title.textContent}. ${text.textContent} ${fact.hidden ? '' : fact.textContent}`);
  window.speechSynthesis?.addEventListener?.('voiceschanged', () => { talk.hidden = !voice(); });

  /** The part of the picture that no panel covers. On an upright phone the panels lie above and below (the arrows below too, or as a block on the left), on a wide screen on the left and below. */
  function free(size) {
    const box = view.getBoundingClientRect(), r = (q) => { const e = holder.querySelector(q); return e && getComputedStyle(e).position === 'absolute' && e.offsetWidth ? e.getBoundingClientRect() : null; }, left = r('.now'), below = r('.route'), right = Math.min(box.width, ...[side?.open && r('.side'), r('.beside')].filter(Boolean).map((e) => e.left - box.left));
    if (left && below) {
      const beside = { left: left.right - box.left + 16, right: right - 16, top: 12, bottom: below.top - box.top - 12 }, under = { left: 12, right: right - 12, top: left.bottom - box.top + 12, bottom: beside.bottom }, fits = (f) => Math.min((f.right - f.left) / size[0], (f.bottom - f.top) / size[1]);
      return room === 'haus' && fits(under) > fits(beside) * 1.1 ? under : beside;   // on an upright tablet the building is larger below the story than beside it
    }
    const light = holder.querySelector('.desk .moods')?.getBoundingClientRect(), pad = r('.pad'); const block = pad && pad.height > pad.width; return light && pad ? { left: block ? pad.right - box.left + 6 : 8, right: Math.min(box.width, (r('.beside')?.left ?? 1e4) - box.left) - 8, top: light.bottom - box.top + 10, bottom: (block ? now.getBoundingClientRect().top : pad.top) - box.top - 6 } : null;
  }
  const isPlan = (i) => plan && i === stations().length - 1, views = () => (typeof cameras === 'function' ? cameras() : cameras), look = (seconds) => { const view = near ?? (isPlan(at) || stations()[at].screen ? wall.camera : views()[at]); return lab.frame(view, free(view[2]), seconds); };
  side?.addEventListener('toggle', () => lab && look(0.6));
  // Arrows and choice sit right above the story, however long its text is
  new ResizeObserver(() => { holder.style.setProperty('--low', `${now.offsetHeight + route.offsetHeight + 12}px`); }).observe(now);
  let width = 0; new ResizeObserver(() => { if (route.clientWidth > 60 && Math.abs(route.clientWidth - width) > 4) { width = route.clientWidth; draw(); } }).observe(route);
  let again; new ResizeObserver(() => { clearTimeout(again); again = setTimeout(() => lab && look(0.3), 200); }).observe(view);
  async function enter(i) {
    const mine = ++turn; at = i; near = null; before(i); holder.dataset.station = i; holder.dataset.moving = 'yes'; holder.toggleAttribute('data-plan', isPlan(i)); draw(); if (talking) speak();
    if (lab) { tags.show(i === 0); await wall?.show(isPlan(i) ? 'plan' : stations()[i].screen ?? null); if (mine !== turn) return false; look(1.5); motion.stop(); await show(isPlan(i) ? 0 : i); if (isPlan(i) && mine === turn) await motion.play(async () => { await motion.wait(1.6); await wall.walk(motion); }); }
    if (mine === turn) holder.dataset.moving = 'no'; return mine === turn;
  }
  /** One small step inside a station. */
  async function piece(work) { running = false; const mine = ++turn; holder.dataset.moving = 'yes'; motion?.stop(); await work(); if (mine === turn) holder.dataset.moving = 'no'; }
  function go(i) { running = false; return enter(Math.max(0, Math.min(stations().length - 1, i))); }
  async function run() {
    if (running) { running = false; turn++; motion?.stop(); draw(); return; }
    running = true; let i = at === stations().length - 1 ? 0 : at;
    for (; running && i < stations().length; i++) { const reading = new Promise((ok) => setTimeout(ok, i ? 2200 + 48 * (stations()[i].title + stations()[i].text).length : 1200)); if (!(await enter(i))) return; const mine = turn; await reading; while (talking && window.speechSynthesis?.speaking) await new Promise((ok) => setTimeout(ok, 300)); if (mine !== turn) return; }
    running = false; draw();
  }
  /** No 3D picture: a photograph of the room and one sentence, in both languages. Everything else on the page keeps working. */
  function fail(message) { sorry = message; holder.dataset.status = 'failed'; const load = view.querySelector('.load'); load.style.backgroundImage = 'linear-gradient(rgba(8,14,18,.35), rgba(8,14,18,.35)), url(og.jpg)'; load.replaceChildren(el('b', {}, t(...message))); draw(); }
  onLanguage(() => { draw(); if (talking) speak(); if (sorry) view.querySelector('.load b').textContent = t(...sorry); });
  return { go, draw, piece, fail, get station() { return at; },
    /** The scene moves the camera itself, to a place inside the current station. */
    frame(view, seconds) { near = view; return look(seconds); },
    /** Reads the current text aloud when the visitor switched that on. Resolves when the voice has finished. */
    async read() { if (!talking) return; speak(); await new Promise((ok) => setTimeout(ok, 400)); while (talking && window.speechSynthesis?.speaking) await new Promise((ok) => setTimeout(ok, 200)); },
    /** Starts the room. build(lab) loads the equipment. Without 3D the texts and results still work. */
    async start(build) {
      const load = view.querySelector('.load');
      try {
        const made = await createLab(view, { room, start: { from: views()[0][0], to: views()[0][1] }, onProgress: (p) => load.style.setProperty('--done', p * 0.9) }); await build(made); await document.fonts.ready;
        wall = plan ? await createWall(made, { page: room, words, colour }) : null; motion = createMotion(made); tags = createTags(view, made, places ?? (() => stations().map((s, i) => ({ ...s, n: i, go: () => go(i) })).filter((s) => s.at)));
        made.warm(); lab = made; createDesk(view, lab); window.lab = lab; holder.dataset.status = 'ready'; await enter(at);
      } catch (error) { console.warn('3D room not available:', error); fail(document.createElement('canvas').getContext('webgl2') ? ['Das 3D-Bild konnte nicht geladen werden. Texte und Ergebnisse funktionieren trotzdem.', 'The 3D picture could not be loaded. Texts and results still work.'] : ['Das 3D-Bild läuft auf diesem Gerät nicht. Texte und Ergebnisse funktionieren trotzdem.', 'The 3D picture does not run on this device. Texts and results still work.']); }
    } };
}
