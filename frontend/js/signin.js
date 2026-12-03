import {
  currentUser, signInWithGoogle, signInWithEmail, createAccount, resetPassword, keepSignedIn,
} from './firebase.js';
import { setStatus } from './ui.js';

const params = new URLSearchParams(location.search);
const next = params.get('next');
// Only same-site paths, so the link cannot send people to another site.
const destination = next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/reviews';

if (await currentUser()) location.replace(destination);

const $ = (id) => document.getElementById(id);
const status = $('form-status');
let mode = 'signin';

const MESSAGES = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/configuration-not-found': 'Sign-in is not set up for this app yet. Turn on Authentication in the Firebase console.',
  'auth/operation-not-allowed': 'This sign-in method is turned off. Turn it on in the Firebase console.',
  'auth/unauthorized-domain': 'This domain is not allowed to sign in. Add it to Firebase Authorized domains.',
};
const showError = (err) => setStatus(status, `– ${MESSAGES[err.code] || 'Sign-in failed. Please try again.'}`, true);

function setMode(newMode) {
  mode = newMode;
  const signin = mode === 'signin';
  $('tab-signin').setAttribute('aria-selected', String(signin));
  $('tab-signup').setAttribute('aria-selected', String(!signin));
  $('auth-heading').textContent = signin ? 'Welcome back' : 'Create your account';
  $('submit').textContent = signin ? 'Sign in' : 'Create account';
  $('password').autocomplete = signin ? 'current-password' : 'new-password';
  $('forgot').hidden = !signin;
  setStatus(status, '');
}

async function run(action) {
  const buttons = document.querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  try {
    await keepSignedIn($('remember').checked);
    await action();
    location.replace(destination);
  } catch (err) {
    showError(err);
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$('tab-signin').addEventListener('click', () => setMode('signin'));
$('tab-signup').addEventListener('click', () => setMode('signup'));
if (params.get('mode') === 'signup') setMode('signup');

$('toggle-password').addEventListener('click', (e) => {
  const hidden = $('password').type === 'password';
  $('password').type = hidden ? 'text' : 'password';
  e.currentTarget.textContent = hidden ? 'Hide' : 'Show';
});

$('google').addEventListener('click', () => run(signInWithGoogle));

$('auth-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;
  if (!email || !password) return setStatus(status, '– Enter your email and password.', true);
  run(() => (mode === 'signin' ? signInWithEmail(email, password) : createAccount(email, password)));
});

$('forgot').addEventListener('click', async () => {
  const email = $('email').value.trim();
  if (!email) return setStatus(status, '– Enter your email first, then press "Forgot password?".', true);
  try {
    await resetPassword(email);
  } catch (err) {
    if (err.code !== 'auth/user-not-found') return showError(err);
  }
  // Same message either way, so the form does not reveal which emails have accounts.
  setStatus(status, 'If an account exists for that email, a reset link is on its way.');
});
