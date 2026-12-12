// Client Answer Link page. No account: the token in the URL fragment is the only key.
import { h, setStatus } from './ui.js';

const status = document.getElementById('status');
const list = document.getElementById('list');
const token = location.hash.slice(1);
const base = `/api/client/${encodeURIComponent(token)}/questions`;

async function request(method, path = '', body) {
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function render(questions) {
  list.hidden = questions.length === 0;
  if (!questions.length) setStatus(status, 'All questions are answered. Thank you!');
  list.replaceChildren(...questions.map((q, i) => {
    const box = h('textarea', { class: 'textarea', rows: '3', maxlength: '2000', 'aria-label': `Your answer to question ${i + 1}` });
    const button = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Send answer');
    return h('li', {},
      h('span', { class: 'num', 'aria-hidden': 'true' }, String(i + 1)),
      h('form', { class: 'q-body', onsubmit: async (e) => {
        e.preventDefault();
        if (!box.value.trim()) return setStatus(status, 'Type an answer first.', true);
        button.disabled = true;
        try {
          render((await request('POST', `/${q.id}/answer`, { answer: box.value })).questions);
          setStatus(status, 'Answer sent. Thank you!');
        } catch (err) {
          button.disabled = false;
          setStatus(status, err.message, true);
        }
      } }, h('p', {}, q.text), box, h('div', {}, button)));
  }));
}

try {
  if (!token) throw new Error('This link is incomplete. Ask for a new one.');
  const { questions } = await request('GET');
  setStatus(status, '');
  render(questions);
} catch (err) {
  setStatus(status, err.message, true);
}
