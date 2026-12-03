import { describe, it, expect, vi } from 'vitest';

const payload = vi.hoisted(() => ({ value: null }));
vi.mock('jose', () => ({
  createRemoteJWKSet: () => ({}),
  jwtVerify: async () => ({ payload: payload.value }),
}));

const { verifyIdToken } = await import('../src/auth.js');
const base = () => ({ sub: 'user-1', auth_time: Math.floor(Date.now() / 1000) - 10 });

describe('verifyIdToken', () => {
  it('returns the uid for a Google or email user', async () => {
    payload.value = { ...base(), firebase: { sign_in_provider: 'google.com' } };
    await expect(verifyIdToken('t', 'proj')).resolves.toBe('user-1');
  });

  it('rejects anonymous users', async () => {
    payload.value = { ...base(), firebase: { sign_in_provider: 'anonymous' } };
    await expect(verifyIdToken('t', 'proj')).rejects.toThrow('Anonymous');
  });

  it('rejects when the project id is missing', async () => {
    await expect(verifyIdToken('t', '')).rejects.toThrow('FIREBASE_PROJECT_ID');
  });
});
