// Shared header for signed-in pages: initials, account menu, sign out.
import { requireUser, logOut } from './firebase.js';

export async function startApp() {
  const user = await requireUser();
  const name = user.displayName || user.email || '';
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
  const avatar = document.getElementById('avatar');
  const menu = document.getElementById('account-menu');
  document.getElementById('initials').textContent = initials;
  document.getElementById('account-email').textContent = user.email || name;

  const toggle = (open) => {
    menu.hidden = !open;
    avatar.setAttribute('aria-expanded', String(open));
  };
  avatar.addEventListener('click', (e) => { e.stopPropagation(); toggle(menu.hidden); });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) toggle(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  document.getElementById('sign-out').addEventListener('click', async () => {
    await logOut();
    location.replace('/');
  });
  return user;
}
