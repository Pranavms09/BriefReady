import { startApp } from './shell.js';
import { api } from './api.js';
import { h, badge, countBadge, clarityBar, setStatus, excerpt, shortDate, daysLeft } from './ui.js';

await startApp();

const list = document.getElementById('list');
const status = document.getElementById('status');
const search = document.getElementById('search');
const filters = document.getElementById('filters');
const $ = (id) => document.getElementById(id);
let reviews = [];
let filter = 'all';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const SOON_DAYS = 2;
const open = (r) => r.unclear + r.missing + r.needs_review + r.conflicts;
const FILTERS = {
  all: () => true,
  answers: (r) => r.open_questions > 0,
  ready: (r) => open(r) === 0,
  soon: (r) => daysLeft(r.created_at) <= SOON_DAYS,
};

function counts(r) {
  return h('span', { class: 'counts' },
    r.unclear > 0 && countBadge('Unclear', r.unclear),
    r.missing > 0 && countBadge('Missing', r.missing),
    r.needs_review > 0 && countBadge('Needs review', r.needs_review),
    r.conflicts > 0 && h('span', { class: 'badge b-conflict' }, h('span', { class: 'badge-icon', 'aria-hidden': 'true' }, '⇄'), `${r.conflicts} clash${r.conflicts === 1 ? '' : 'es'}`),
    r.new_answers > 0 && h('span', { class: 'badge b-new' }, plural(r.new_answers, 'new answer')),
    open(r) === 0 && badge('Confirmed', 'Ready to send'));
}

function clarity(r) {
  const total = r.confirmed + r.unclear + r.missing + r.needs_review;
  const text = !total ? 'No points' : total === r.confirmed ? `All ${plural(total, 'point')} confirmed` : `${r.confirmed} of ${total} confirmed`;
  return h('div', { class: 'clarity-cell' },
    clarityBar({ Confirmed: r.confirmed, Unclear: r.unclear, Missing: r.missing, 'Needs review': r.needs_review }),
    h('p', { class: 'muted' }, text));
}

async function remove(review) {
  if (!confirm('Delete this review? This cannot be undone.')) return;
  try {
    await api('DELETE', `/reviews/${encodeURIComponent(review.id)}`);
    reviews = reviews.filter((r) => r.id !== review.id);
    render();
    setStatus(status, 'Review deleted.');
  } catch (err) {
    setStatus(status, err.message, true);
  }
}

function renderSummary() {
  const sum = (key) => reviews.reduce((total, r) => total + r[key], 0);
  const withAny = (key) => reviews.filter((r) => r[key] > 0).length;
  $('kpi-ready').textContent = reviews.filter(FILTERS.ready).length;
  $('kpi-ready-of').textContent = `of ${plural(reviews.length, 'review')}`;
  $('kpi-questions').textContent = sum('open_questions');
  $('kpi-questions-note').textContent = `Across ${plural(withAny('open_questions'), 'review')}`;
  $('kpi-answers').textContent = sum('new_answers');
  $('kpi-answers-note').textContent = withAny('new_answers') ? `In ${plural(withAny('new_answers'), 'review')}. Check them first.` : 'None since your last visit';
  $('kpi-soon').textContent = reviews.filter(FILTERS.soon).length;
  for (const button of filters.querySelectorAll('[data-filter]')) {
    button.querySelector('[data-count]').textContent = reviews.filter(FILTERS[button.dataset.filter]).length;
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  }
}

function render() {
  const term = search.value.trim().toLowerCase();
  const shown = reviews.filter((r) => FILTERS[filter](r) && r.excerpt.toLowerCase().includes(term));
  list.replaceChildren(...shown.map((r, i) => {
    const days = daysLeft(r.created_at);
    return h('li', {},
      h('span', { class: 'idx', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
      h('div', { class: 'row-main' },
        h('a', { class: 'title', href: `/review?id=${encodeURIComponent(r.id)}` }, excerpt(r.excerpt, 80)),
        h('p', { class: `tag${days <= SOON_DAYS ? ' is-soon' : ''}` }, `Created ${shortDate(r.created_at)}. Deletes in ${plural(days, 'day')}`)),
      clarity(r),
      counts(r),
      h('div', { class: 'row-actions' },
        h('a', { class: 'link', href: `/review?id=${encodeURIComponent(r.id)}` }, 'Open'),
        h('button', { type: 'button', class: 'btn btn-ghost btn-danger', onclick: () => remove(r) }, 'Delete')));
  }));
  document.getElementById('empty').hidden = reviews.length > 0;
  filters.hidden = reviews.length === 0;
  document.querySelector('.kpis').hidden = reviews.length === 0;
  if (reviews.length && !shown.length) setStatus(status, term ? 'No reviews match your search.' : 'No reviews in this view.');
  else if (reviews.length) setStatus(status, '');
  renderSummary();
}

filters.addEventListener('click', (e) => {
  const button = e.target.closest('[data-filter]');
  if (!button) return;
  filter = button.dataset.filter;
  render();
});
search.addEventListener('input', render);

try {
  ({ reviews } = await api('GET', '/reviews'));
  setStatus(status, '');
  render();
} catch (err) {
  setStatus(status, err.message, true);
}
