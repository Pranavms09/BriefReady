// Firebase Authentication. Config comes from the Worker (/api/config); it is public, not secret.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail, setPersistence, browserLocalPersistence,
  browserSessionPersistence, signOut,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const { firebase } = await fetch('/api/config').then((r) => r.json());
if (!firebase?.apiKey || !firebase?.projectId) {
  document.body.prepend(Object.assign(document.createElement('p'), {
    className: 'notice notice-error',
    textContent: 'Sign-in is not configured yet. Set the FIREBASE_* values in wrangler.jsonc.',
  }));
  throw new Error('Firebase is not configured');
}

export const auth = getAuth(initializeApp(firebase));

// Resolves once Firebase knows whether someone is signed in.
export const currentUser = () => new Promise((resolve) => {
  const stop = onAuthStateChanged(auth, (user) => { stop(); resolve(user); });
});

export const signInUrl = () => `/signin?next=${encodeURIComponent(location.pathname + location.search)}`;

export async function requireUser() {
  const user = await currentUser();
  if (!user) {
    location.replace(signInUrl());
    await new Promise(() => {}); // stop the page while the browser navigates
  }
  return user;
}

export const signInWithGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const signInWithEmail = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const createAccount = (email, password) => createUserWithEmailAndPassword(auth, email, password);
export const resetPassword = (email) => sendPasswordResetEmail(auth, email);
export const keepSignedIn = (keep) => setPersistence(auth, keep ? browserLocalPersistence : browserSessionPersistence);
export const logOut = () => signOut(auth);
