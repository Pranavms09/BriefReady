import { startApp } from './shell.js';
import { api } from './api.js';
import { h, badge, countBadge, clarityBar, setStatus, flash, copyText, excerpt, shortDate, parseDate, daysLeft } from './ui.js';

await startApp();

const TBC = 'To be confirmed';
const ORDER = ['Needs review', 'conflicts', 'Unclear', 'Missing', 'Confirmed']; // UI-UX §3

const $ = (id) => document.getElementById(id);
const status = $('status');
const panel = $('panel');
const reviewId = new URLSearchParams(location.search).get('id') ?? '';
const path = `/reviews/${encodeURIComponent(reviewId)}`;

let review = null;
let tab = 'points';
let selected = null; // key like "p3" or "c1"
let briefDraft = null; // unsaved brief edits survive re-renders
let shareUrl = null; // shown once, right after the link is made; only its hash is stored
let newAnswers = 0; // client answers since the last visit, counted on page load

// ---------- Original request with quote highlights (Proof Check) ----------

function highlightRanges() {
  const text = review.request_text;
  const items = [];
  for (const p of review.points) {
    if (p.source === 'request' && p.quote && (p.label === 'Confirmed' || p.label === 'Unclear')) {
      items.push({ quote: p.quote, key: `p${p.id}` });
    }
  }
  for (const c of review.conflicts) {
    items.push({ quote: c.quote_a, key: `c${c.id}` }, { quote: c.quote_b, key: `c${c.id}` });
  }
  const ranges = items
    .map(({ quote, key }) => {
      const start = text.indexOf(quote);
      return start < 0 ? null : { start, end: start + quote.length, keys: [key] };
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const merged = [];
  for (const r of ranges) {
    const last = merged.at(-1);
    if (last && r.start < last.end) {
      last.end = Math.max(last.end, r.end);
      last.keys.push(...r.keys);
    } else {
      merged.push(r);
    }
  }
  return merged;
}

function renderOriginal() {
  const text = review.request_text;
  const parts = [];
  let at = 0;
  for (const r of highlightRanges()) {
    if (r.start > at) parts.push(text.slice(at, r.start));
    parts.push(h('mark', { 'data-keys': r.keys.join(' ') }, text.slice(r.start, r.end)));
    at = r.end;
  }
  parts.push(text.slice(at));
  $('original').replaceChildren(...parts);
  markSelected(false);
}

function markSelected(scroll = true) {
  let first = null;
  for (const mark of $('original').querySelectorAll('mark')) {
    const active = selected !== null && mark.dataset.keys.split(' ').includes(selected);
    mark.classList.toggle('is-active', active);
    if (active && !first) first = mark;
  }
  if (scroll && first) first.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function select(key) {
  selected = selected === key ? null : key;
  for (const card of panel.querySelectorAll('[data-key]')) {
    card.classList.toggle('is-selected', card.dataset.key === selected);
    card.setAttribute('aria-pressed', String(card.dataset.key === selected));
  }
  markSelected();
}

// ---------- Header ----------

function renderHeader() {
  document.title = `${excerpt(review.request_text, 50)} · BriefReady`;
  $('crumb').replaceChildren(h('a', { href: '/reviews' }, 'Reviews'), ` / ${shortDate(review.created_at)}`);
  $('title').textContent = excerpt(review.request_text);
  $('title').lang = $('original').lang = review.language === 'mr' ? 'mr' : review.language === 'en' ? 'en' : 'hi';
  const count = (label) => current().filter((p) => p.label === label).length;
  const days = daysLeft(review.created_at);
  $('meta').replaceChildren(`Created ${shortDate(review.created_at)}. Deletes in ${days} day${days === 1 ? '' : 's'}.`,
    review.language !== 'en' ? ` ${LANGUAGES[review.language]}, ${review.script} script.` : '');
  const labels = ['Confirmed', 'Unclear', 'Missing', 'Needs review'];
  $('ready-count').textContent = count('Confirmed');
  $('ready-of').textContent = `of ${current().length} point${current().length === 1 ? '' : 's'} confirmed`;
  $('ready-bar').replaceChildren(clarityBar(Object.fromEntries(labels.map((label) => [label, count(label)]))));
  $('counts').replaceChildren(...labels.filter((label) => count(label) > 0).map((label) => countBadge(label, count(label))));
  const open = review.questions.filter((q) => !q.answer).length;
  $('ready-side').replaceChildren(...[
    newAnswers > 0 && h('span', { class: 'badge b-new' }, `${newAnswers} new answer${newAnswers === 1 ? '' : 's'}`),
    h('span', { class: 'tag' }, `${open} question${open === 1 ? '' : 's'} open`)].filter(Boolean));
  $('tab-questions').textContent = `Questions ${review.questions.length}`;
}

// Points still in the brief: a point the client removed is shown on its own, never counted.
const current = () => review.points.filter((p) => p.change !== 'removed');

// ---------- Saving ----------

async function save(method, suffix, body, message) {
  try {
    review = await api(method, `${path}${suffix}`, body);
    render();
    flash(status, message);
  } catch (err) {
    setStatus(status, err.message, true);
  }
}

// ---------- Points tab ----------

function sourceNote(p) {
  if (p.verify) return [h('span', { class: 'tag' }, 'Verify: this is inside text that tries to instruct the AI'), h('p', { class: 'quote' }, p.quote)];
  if (p.conflict_id !== null) return [h('span', { class: 'tag' }, 'In a conflict: resolve it first'), h('p', { class: 'quote' }, p.quote)];
  if (p.source === 'client_reply') return [h('span', { class: 'tag' }, 'from client reply'), h('p', { class: 'quote' }, p.quote)];
  if (p.source === 'user_edit') return [h('span', { class: 'tag' }, 'edited by you')];
  if (p.label === 'Missing') return [h('span', { class: 'tag' }, 'Not in request')];
  if (p.label === 'Needs review') {
    return [h('span', { class: 'tag' }, p.quote ? 'Quote not found in request' : 'No quote given'), p.quote && h('p', { class: 'quote' }, p.quote)];
  }
  return [h('p', { class: 'quote' }, p.quote)];
}

function editForm(p, card) {
  const input = h('input', { class: 'input', value: p.label === 'Confirmed' ? p.value : '', maxlength: '500', 'aria-label': `New value for ${p.field}` });
  const form = h('form', { class: 'edit-row', onsubmit: (e) => {
    e.preventDefault();
    if (!input.value.trim()) return setStatus(status, 'Enter a value, or press Cancel.', true);
    save('PATCH', `/points/${p.id}`, { value: input.value }, 'Point saved.');
  } },
  input,
  h('button', { type: 'submit', class: 'btn btn-primary' }, 'Save'),
  h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => render() }, 'Cancel'));
  form.addEventListener('click', (e) => e.stopPropagation());
  card.querySelector('.point-foot').replaceWith(form);
  input.focus();
}

const LANGUAGES = { en: 'English', hi: 'Hindi', mr: 'Marathi', hinglish: 'Hinglish' };

const CHANGES = { new: 'New', changed: 'Changed', unchanged: 'Unchanged', removed: 'Removed by client' };

function changeNote(p) {
  if (p.change === 'changed') {
    return h('div', { class: 'conflict-quotes' },
      h('span', {}, h('span', { class: 'tag' }, 'Before '), p.old_quote),
      h('span', {}, h('span', { class: 'tag' }, 'Now '), p.quote ?? p.value));
  }
  return null;
}

// Questions are numbered by their order in the Questions tab.
function questionNote(p) {
  const index = review.questions.findIndex((q) => q.point_id === p.id && !q.answer);
  return index < 0 ? '' : `Question ${index + 1} is open`;
}

function pointCard(p) {
  const key = `p${p.id}`;
  const canSelect = p.change !== 'removed' && p.source === 'request' && p.quote && (p.label === 'Confirmed' || p.label === 'Unclear');
  const card = h('article', {
    class: `card point${selected === key ? ' is-selected' : ''}`,
    ...(canSelect && { 'data-key': key, tabindex: '0', role: 'button', 'aria-pressed': String(selected === key) }),
  },
  h('div', { class: 'point-top' }, h('span', { class: 'tag' }, p.field),
    h('span', { class: 'counts' }, p.change && h('span', { class: `badge b-change-${p.change}` }, CHANGES[p.change]), badge(p.label))),
  changeNote(p),
  h('p', { class: `point-value${p.label !== 'Confirmed' || p.value === TBC ? ' is-tbc' : ''}` }, p.value || TBC),
  p.summary && p.summary !== p.value && h('p', { class: 'summary', lang: 'en' }, h('span', { class: 'tag' }, 'English '), p.summary),
  ...sourceNote(p),
  h('div', { class: 'point-foot' },
    h('span', { class: 'tag' }, questionNote(p)),
    h('span', {},
      p.label === 'Confirmed' && p.source !== 'request' && h('button', {
        type: 'button', class: 'btn btn-ghost',
        onclick: (e) => { e.stopPropagation(); save('PATCH', `/points/${p.id}`, { label: 'Unclear' }, 'Set back to Unclear.'); },
      }, 'Set back to Unclear'),
      p.conflict_id === null && h('button', {
        type: 'button', class: 'btn btn-ghost', 'aria-label': `Edit ${p.field}`,
        onclick: (e) => { e.stopPropagation(); editForm(p, card); },
      }, 'Edit'))));
  if (canSelect) {
    card.addEventListener('click', () => select(key));
    card.addEventListener('keydown', (e) => {
      if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(key); }
    });
  }
  return card;
}

function conflictCard(c) {
  const key = `c${c.id}`;
  const decisionBox = h('textarea', { class: 'textarea', rows: '2', maxlength: '2000', 'aria-label': "Client's decision" });
  const form = h('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    if (!decisionBox.value.trim()) return setStatus(status, "Type the client's decision first.", true);
    save('POST', `/conflicts/${c.id}/resolve`, { answer: decisionBox.value }, 'Conflict resolved. Check the unlocked points.');
  } },
  decisionBox,
  h('div', {}, h('button', { type: 'submit', class: 'btn btn-outline' }, 'Resolve conflict')));
  form.addEventListener('click', (e) => e.stopPropagation());
  form.addEventListener('keydown', (e) => e.stopPropagation());
  const card = h('article', {
    class: `card conflict${selected === key ? ' is-selected' : ''}`, 'data-key': key, tabindex: '0', role: 'button',
    'aria-pressed': String(selected === key),
  },
  h('div', { class: 'point-top' }, h('span', { class: 'tag' }, 'Conflict'), h('span', { class: 'badge b-conflict' }, h('span', { class: 'badge-icon', 'aria-hidden': 'true' }, '⇄'), 'Clash')),
  h('div', { class: 'conflict-quotes' }, h('span', {}, c.quote_a), h('span', {}, c.quote_b)),
  h('p', {}, c.question),
  form);
  card.addEventListener('click', () => select(key));
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(key); } });
  return card;
}

function renderPoints() {
  const cards = [];
  for (const group of ORDER) {
    if (group === 'conflicts') cards.push(...review.conflicts.map(conflictCard));
    else cards.push(...current().filter((p) => p.label === group).map(pointCard));
  }
  if (!review.conflicts.length) cards.push(h('p', { class: 'muted' }, 'No conflicts found. Please still check yourself.'));
  const removed = review.points.filter((p) => p.change === 'removed');
  if (removed.length) cards.push(h('p', { class: 'label' }, 'Removed by client · not in the brief'), ...removed.map(pointCard));
  return h('div', { class: 'stack' }, cards);
}

// ---------- Questions tab ----------

function questionItem(q, index) {
  const point = review.points.find((p) => p.id === q.point_id);
  const answerBox = h('textarea', { class: 'textarea', rows: '2', maxlength: '2000', 'aria-label': `Client's answer to question ${index + 1}` }, q.answer ?? '');
  const locked = Boolean(point?.conflict_id);
  const form = h('form', { class: 'stack', hidden: Boolean(q.answer) || locked, onsubmit: (e) => {
    e.preventDefault();
    if (!answerBox.value.trim()) return setStatus(status, "Type the client's answer first.", true);
    save('POST', `/questions/${q.id}/answer`, { answer: answerBox.value }, 'Answer saved.');
  } },
  answerBox,
  h('div', {}, h('button', { type: 'submit', class: 'btn btn-outline' }, 'Save answer')));

  return h('li', {},
    h('span', { class: 'num', 'aria-hidden': 'true' }, String(index + 1)),
    h('div', { class: 'q-body' },
      h('p', {}, q.text),
      h('div', {}, point ? badge(point.label, `${point.label} · ${point.field}`) : h('span', { class: 'tag' }, 'General')),
      locked && h('span', { class: 'tag' }, 'In a conflict: resolve it on the Points tab first'),
      q.answer && h('div', { class: 'answered' },
        h('p', {}, q.answer),
        h('span', { class: 'tag' }, 'from client reply'),
        h('div', {},
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { form.hidden = false; answerBox.focus(); } }, 'Change answer'),
          point && point.label === 'Confirmed' && point.source === 'client_reply' && h('button', {
            type: 'button', class: 'btn btn-ghost',
            onclick: () => save('PATCH', `/points/${point.id}`, { label: 'Unclear' }, 'Set back to Unclear.'),
          }, 'Set back to Unclear'))),
      form));
}

// ---------- Client Answer Link ----------

async function makeLink() {
  if (review.share_expires_at && !confirm('Make a new link? The old link stops working.')) return;
  try {
    const { share_token: token, ...updated } = await api('POST', `${path}/share`);
    review = updated;
    shareUrl = `${location.origin}/answer#${token}`;
    render();
    flash(status, 'Link ready. Copy it and send it to your client.');
  } catch (err) {
    setStatus(status, err.message, true);
  }
}

function shareCard() {
  const copyStatus = h('span', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const live = Boolean(review.share_expires_at);
  const until = live && parseDate(review.share_expires_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return h('section', { class: 'card share', 'aria-label': 'Client answer link' },
    h('p', { class: 'label' }, 'Client answer link'),
    h('p', { class: 'muted' }, live
      ? `On until ${until}. Your client sees only the open questions, without an account.`
      : 'Make a private link. Your client sees only the open questions and types answers, without an account. It lasts 7 days.'),
    shareUrl && live && h('div', { class: 'share-row' },
      h('input', { class: 'input', value: shareUrl, readonly: true, 'aria-label': 'Client link', onfocus: (e) => e.target.select() }),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => {
        try {
          await copyText(shareUrl);
          flash(copyStatus, '✓ Copied');
        } catch {
          setStatus(copyStatus, 'Copy failed. Select the link instead.', true);
        }
      } }, 'Copy link'), copyStatus),
    live && !shareUrl && h('p', { class: 'tag' }, 'The link is shown only once. Make a new one if you lost it.'),
    h('div', { class: 'share-row' },
      h('button', { type: 'button', class: 'btn btn-outline', onclick: makeLink }, live ? 'Make a new link' : 'Make client link'),
      live && h('button', { type: 'button', class: 'btn btn-ghost btn-danger', onclick: () => {
        shareUrl = null;
        save('DELETE', '/share', undefined, 'Link turned off.');
      } }, 'Turn off link')));
}

function renderQuestions() {
  if (!review.questions.length) return h('p', { class: 'muted' }, 'No questions. Check the points before you start.');
  const copyStatus = h('span', { class: 'status', role: 'status', 'aria-live': 'polite' });
  return h('div', {},
    shareCard(),
    h('div', { class: 'q-head' },
      h('p', { class: 'muted' }, 'Prioritised. Send these to your client.'),
      h('span', {}, copyStatus, ' ', h('button', {
        type: 'button', class: 'btn btn-outline',
        onclick: async () => {
          try {
            await copyText(review.questions.map((q, i) => `${i + 1}. ${q.text}`).join('\n'));
            flash(copyStatus, '✓ Copied');
          } catch {
            setStatus(copyStatus, 'Copy failed. Select the text instead.', true);
          }
        },
      }, 'Copy all questions'))),
    h('ol', { class: 'questions' }, review.questions.map(questionItem)),
    h('p', { class: 'tag' }, `Max 8 questions. AI output is a draft — check before sending.`));
}

// ---------- Brief tab ----------

let versions = null; // loaded when the user opens the history

function historySection() {
  const body = h('div', { class: 'stack' });
  const show = async () => {
    try {
      ({ versions } = await api('GET', `${path}/versions`));
    } catch (err) {
      return setStatus(status, err.message, true);
    }
    body.replaceChildren(h('ol', { class: 'history' }, versions.map((v) => {
      const preview = h('pre', { class: 'history-brief', hidden: true }, v.brief);
      return h('li', {},
        h('div', { class: 'history-row' },
          h('span', {}, h('strong', {}, `Version ${v.id}`), ` · ${v.reason} · `,
            parseDate(v.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })),
          h('span', {},
            h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { preview.hidden = !preview.hidden; } }, 'View'),
            v.brief !== review.brief && h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => {
              if (!confirm(`Restore version ${v.id}? The current brief is kept in the history.`)) return;
              briefDraft = null;
              versions = null;
              save('POST', `/versions/${v.id}/restore`, undefined, `Version ${v.id} restored.`);
            } }, 'Restore'))),
        preview);
    })));
  };
  if (versions) queueMicrotask(show); // keep the list open across re-renders, with fresh data
  else body.append(h('button', { type: 'button', class: 'btn btn-outline', onclick: show }, 'Show history'));
  return h('section', { class: 'card checklist', 'aria-label': 'Brief history' }, h('p', { class: 'label' }, 'Brief history'), body);
}

function renderBrief() {
  const area = h('textarea', { class: 'textarea', id: 'brief-text', spellcheck: 'true' }, briefDraft ?? review.brief);
  area.addEventListener('input', () => { briefDraft = area.value; });
  const briefStatus = h('span', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const items = review.points.filter((p) => p.label === 'Confirmed' && (p.category === 'deliverable' || p.category === 'feature'));

  return h('div', { class: 'brief' },
    review.brief_stale && h('div', { class: 'notice' },
      h('span', { 'aria-hidden': 'true' }, '!'),
      h('div', { class: 'stack' },
        h('p', {}, 'Points changed since you edited this brief. Rebuilding replaces your edits.'),
        h('div', {}, h('button', {
          type: 'button', class: 'btn btn-outline',
          onclick: () => {
            if (!confirm('Replace your edited brief with a new one built from the points?')) return;
            briefDraft = null;
            save('POST', '/brief/rebuild', undefined, 'Brief rebuilt.');
          },
        }, 'Rebuild brief')))),
    review.brief_edited && !review.brief_stale && h('p', { class: 'notice' },
      h('span', { 'aria-hidden': 'true' }, '!'), 'You edited this brief. New answers won\'t overwrite it without asking.'),
    h('div', { class: 'field' },
      h('label', { for: 'brief-lang' }, 'Brief language'),
      h('select', { class: 'input select', id: 'brief-lang', onchange: (e) => {
        if (review.brief_edited && !confirm('Your edited brief stays as it is. Rebuild it later to use the new language. Continue?')) {
          e.target.value = review.brief_lang;
          return;
        }
        briefDraft = null;
        save('PUT', '/brief-language', { lang: e.target.value }, 'Brief language changed.');
      } }, [['en', 'English'], ['hi', 'हिन्दी (Hindi)'], ['mr', 'मराठी (Marathi)']].map(([value, name]) =>
        h('option', { value, selected: review.brief_lang === value }, name)))),
    h('div', { class: 'field' },
      h('label', { for: 'brief-text' }, 'Brief (editable)'),
      area),
    h('div', { class: 'brief-actions' },
      h('button', {
        type: 'button', class: 'btn btn-outline',
        onclick: () => { briefDraft = null; save('PUT', '/brief', { brief: area.value }, 'Brief saved.'); },
      }, 'Save'),
      h('button', {
        type: 'button', class: 'btn btn-primary',
        onclick: async () => {
          try {
            await copyText(area.value);
            flash(briefStatus, '✓ Copied');
          } catch {
            setStatus(briefStatus, 'Copy failed. Select the text instead.', true);
          }
        },
      }, 'Copy brief'),
      briefStatus),
    historySection(),
    h('section', { class: 'card checklist', 'aria-label': 'Checklist' },
      h('p', { class: 'label' }, 'Checklist · confirmed items only'),
      items.length
        ? h('ul', {}, items.map((p) => h('li', {}, h('label', { class: 'check' }, h('input', { type: 'checkbox' }), p.value))))
        : h('p', { class: 'muted' }, 'Nothing confirmed yet.')));
}

// ---------- Revised request (Change Tracking) ----------

$('revise-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const box = $('revise-text');
  const button = e.submitter;
  if (box.value.trim().length < 20) return setStatus(status, 'Paste the revised request (at least 20 characters).', true);
  button.disabled = true;
  setStatus(status, 'Comparing with the current brief…');
  try {
    review = await api('POST', `${path}/revise`, { text: box.value });
    box.value = '';
    $('revise').open = false;
    selected = null;
    versions = null;
    tab = 'points';
    render();
    flash(status, 'Compared. Check the New, Changed and Removed points.');
  } catch (err) {
    setStatus(status, err.message, true);
  } finally {
    button.disabled = false;
  }
});

// ---------- Tabs and page ----------

const TABS = { points: renderPoints, questions: renderQuestions, brief: renderBrief };

function render() {
  renderHeader();
  renderOriginal();
  for (const name of Object.keys(TABS)) $(`tab-${name}`).setAttribute('aria-selected', String(name === tab));
  panel.setAttribute('aria-labelledby', `tab-${tab}`);
  panel.replaceChildren(TABS[tab]());
}

for (const name of Object.keys(TABS)) {
  $(`tab-${name}`).addEventListener('click', () => { tab = name; render(); });
}

$('delete').addEventListener('click', async () => {
  if (!confirm('Delete this review? This cannot be undone.')) return;
  try {
    await api('DELETE', path);
    location.replace('/reviews');
  } catch (err) {
    setStatus(status, err.message, true);
  }
});

try {
  review = await api('GET', path);
  newAnswers = review.new_answers;
  if (newAnswers > 0) tab = 'questions';
  setStatus(status, '');
  $('review').hidden = false;
  render();
} catch (err) {
  setStatus(status, err.status === 404 ? 'Review not found. It may have been deleted or expired.' : err.message, true);
}
