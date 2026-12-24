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
