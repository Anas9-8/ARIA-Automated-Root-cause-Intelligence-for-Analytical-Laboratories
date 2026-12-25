// Language switch and small helpers shared by all pages.
export const lang = () => document.documentElement.lang;
export const t = (de, en) => (lang() === 'de' ? de : en);
export const $ = (selector) => document.querySelector(selector);

// Creates an element. Text is always set as text, never as HTML, so user input cannot run as code.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter((c) => c != null));
  return node;
}

export function table(head, rows) {
  return el('table', { class: 'stack' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((cell, i) => el('td', { 'data-label': head[i] }, cell))))));
}

export function download(name, text) {
  const url = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Reading aloud: only voices that are installed on the device, so no text is sent anywhere.
export const voice = () => window.speechSynthesis?.getVoices().find((v) => v.localService && v.lang.startsWith(lang()));
export function say(text) {
  speechSynthesis.cancel(); const s = new SpeechSynthesisUtterance(text.replace(/µl/g, t('Mikroliter', 'microlitres')).replace(/°C/g, t('Grad', 'degrees')).replace(/\brpm\b/g, t('Umdrehungen pro Minute', 'revolutions per minute')).replace(/(\d) min\b/g, `$1 ${t('Minuten', 'minutes')}`));
  s.voice = voice(); s.lang = s.voice.lang; s.rate = 0.95; speechSynthesis.speak(s);
}
export const hush = () => window.speechSynthesis?.cancel();
addEventListener('pagehide', hush);

const listeners = [];
export const onLanguage = (fn) => listeners.push(fn);

function setLanguage(value) {
  document.documentElement.lang = value;
  try { localStorage.setItem('lang', value); } catch { /* private mode: just not remembered */ }
  const button = $('#lang');
  if (button) {
    button.textContent = value === 'de' ? 'English' : 'Deutsch';
    button.lang = value === 'de' ? 'en' : 'de';
  }
  listeners.forEach((fn) => fn());
}

let saved = null;
try { saved = localStorage.getItem('lang'); } catch { /* ignore */ }
setLanguage(saved === 'en' || saved === 'de' ? saved : 'de');
$('#lang')?.addEventListener('click', () => setLanguage(lang() === 'de' ? 'en' : 'de'));
