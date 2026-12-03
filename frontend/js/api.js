import { auth, signInUrl } from './firebase.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Calls the Worker API with the user's Firebase ID token.
export async function api(method, path, body) {
  const user = auth.currentUser;
  if (!user) throw new ApiError(401, 'Please sign in.');
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No connection. Check your internet and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) location.replace(signInUrl());
  if (!response.ok) throw new ApiError(response.status, data.error || 'Something went wrong. Please try again.');
  return data;
}
