// Verifies Firebase ID tokens (RS256, Google's published keys).
import { createRemoteJWKSet, jwtVerify } from 'jose';

const GOOGLE_KEYS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

// Returns the Firebase user id (uid). Throws if the token is not valid for this project.
export async function verifyIdToken(token, projectId) {
  if (!projectId) throw new Error('FIREBASE_PROJECT_ID is not set');
  const { payload } = await jwtVerify(token, GOOGLE_KEYS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });
  const now = Date.now() / 1000;
  if (typeof payload.sub !== 'string' || payload.sub === '' || payload.sub.length > 128) {
    throw new Error('Invalid subject');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > now + 60) {
    throw new Error('Invalid auth_time');
  }
  // Anonymous users could mint unlimited uids and dodge the per-user rate limit.
  if (payload.firebase?.sign_in_provider === 'anonymous') {
    throw new Error('Anonymous sign-in not allowed');
  }
  return payload.sub;
}
