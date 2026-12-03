import { startApp } from './shell.js';
import { api, ApiError } from './api.js';
import { setStatus } from './ui.js';

await startApp();

const EXAMPLE = "Hi! Can you build us a modern website quickly? We need a home page, about us and a contact page. "
  + "Budget is around £2k. We'll send content later. One page is enough to start but we need a blog too.";
const MIN = 20;
const MAX = 5000;

const $ = (id) => document.getElementById(id);
const text = $('text');
const status = $('status');
const submit = $('submit');

const updateCounter = () => { $('counter').textContent = `${text.value.length} / ${MAX}`; };

$('example').addEventListener('click', () => {
  text.value = EXAMPLE;
  updateCounter();
  text.focus();
});
text.addEventListener('input', updateCounter);
if (new URLSearchParams(location.search).has('example')) text.value = EXAMPLE;
updateCounter();

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const length = text.value.trim().length;
  if (length < MIN) return setStatus(status, `Paste at least ${MIN} characters.`, true);
  if (length > MAX) return setStatus(status, `Keep the request under ${MAX} characters.`, true);

  submit.disabled = true;
  submit.textContent = 'Analysing…';
  setStatus(status, 'Reading the request…');
  try {
    const review = await api('POST', '/analyse', { text: text.value });
    location.assign(`/review?id=${encodeURIComponent(review.id)}`);
  } catch (err) {
    const message = err instanceof ApiError && err.status === 502
      ? 'Analysis failed. Your text is still here. Try again.'
      : err.message;
    setStatus(status, message, true);
    resetButton();
  }
});

function resetButton() {
  submit.disabled = false;
  submit.textContent = 'Analyse';
}

// Back from the review page, the browser may restore this page with the button still "Analysing…".
window.addEventListener('pageshow', () => {
  resetButton();
  setStatus(status, '');
});
