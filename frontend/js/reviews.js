import { startApp } from './shell.js';
import { api } from './api.js';
import { h, badge, setStatus, excerpt, shortDate, daysLeft } from './ui.js';

await startApp();

const list = document.getElementById('list');
const status = document.getElementById('status');
const search = document.getElementById('search');
let reviews = [];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function counts(r) {
  return h('span', { class: 'counts' },
    r.confirmed > 0 && badge('Confirmed', String(r.confirmed)),
    r.unclear > 0 && badge('Unclear', String(r.unclear)),
    r.missing > 0 && badge('Missing', String(r.missing)),
    r.needs_review > 0 && badge('Needs review', String(r.needs_review)),
    r.new_answers > 0 && h('span', { class: 'badge b-new' }, `${r.new_answers} new answer${r.new_answers === 1 ? '' : 's'}`));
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

function render() {
  const term = search.value.trim().toLowerCase();
  const shown = reviews.filter((r) => r.excerpt.toLowerCase().includes(term));
  list.replaceChildren(...shown.map((r, i) => {
    const days = daysLeft(r.created_at);
    return h('li', {},
      h('span', { class: 'idx', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
      h('div', {},
        h('a', { class: 'title', href: `/review?id=${encodeURIComponent(r.id)}` }, excerpt(r.excerpt, 80)),
        h('p', { class: 'tag' }, `Created ${shortDate(r.created_at)} · deletes in ${plural(days, 'day')}`)),
      counts(r),
      h('div', { class: 'row-actions' },
        h('a', { class: 'link', href: `/review?id=${encodeURIComponent(r.id)}` }, 'Open →'),
        h('button', { type: 'button', class: 'btn btn-ghost btn-danger', onclick: () => remove(r) }, 'Delete')));
  }));
  document.getElementById('empty').hidden = reviews.length > 0;
  if (reviews.length && !shown.length) setStatus(status, 'No reviews match your search.');
  else if (reviews.length) setStatus(status, '');
  document.getElementById('rail-reviews').textContent = plural(reviews.length, 'review');
  document.getElementById('rail-questions').textContent =
    plural(reviews.reduce((sum, r) => sum + r.open_questions, 0), 'open question');
}

search.addEventListener('input', render);

try {
  ({ reviews } = await api('GET', '/reviews'));
  setStatus(status, '');
  render();
} catch (err) {
  setStatus(status, err.message, true);
}
