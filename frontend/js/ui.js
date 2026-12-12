// DOM helpers. All user and AI text goes in as text nodes, never as HTML.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

export const LABELS = {
  Confirmed: { icon: '✓', cls: 'b-confirmed' },
  Unclear: { icon: '?', cls: 'b-unclear' },
  Missing: { icon: '–', cls: 'b-missing' },
  'Needs review': { icon: '!', cls: 'b-review' },
};

export const badge = (label, text = label) => h('span', { class: `badge ${LABELS[label].cls}` },
  h('span', { class: 'badge-icon', 'aria-hidden': 'true' }, LABELS[label].icon), text);

export function setStatus(el, message, isError = false) {
  el.textContent = message;
  el.classList.toggle('is-error', isError);
}

export function flash(el, message) {
  setStatus(el, message);
  clearTimeout(el._timer);
  el._timer = setTimeout(() => setStatus(el, ''), 2500);
}

export const copyText = (text) => navigator.clipboard.writeText(text);

// D1 stores UTC as "YYYY-MM-DD HH:MM:SS".
export const parseDate = (value) => new Date(`${value.replace(' ', 'T')}Z`);
export const shortDate = (value) => parseDate(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const daysLeft = (value) => Math.max(0, 7 - Math.floor((Date.now() - parseDate(value)) / 86_400_000));

export function excerpt(text, max = 90) {
  const line = text.trim().split('\n')[0];
  return line.length > max ? `${line.slice(0, max).trimEnd()}…` : line;
}

// Label mix as a bar; text next to it carries the numbers, so the bar is decorative.
export function clarityBar(counts) {
  const parts = Object.keys(LABELS).filter((label) => counts[label] > 0)
    .map((label) => {
      const part = h('span', { class: LABELS[label].cls });
      part.style.flexGrow = counts[label]; // CSSOM, not a style attribute: the CSP blocks inline styles
      return part;
    });
  return h('span', { class: 'clarity', 'aria-hidden': 'true' }, parts);
}

export const countBadge = (label, n) => badge(label, [String(n), h('span', { class: 'sr-only' }, ` ${label}`)]);
