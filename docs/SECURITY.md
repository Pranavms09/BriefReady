# BriefReady: Security and Responsible Design

## 1. Data
Client requests may contain names, contacts or business secrets.
- Warn the user before analysis that text goes to an AI service.
- Keep reviews 7 days at most (daily cron cleanup). Offer Delete.
- Never log request text or answers (no `console.log` of bodies; Workers logs are stored). AI failures log only `{attempt, kind, status, reason, temporary}`; never the request, the provider's message or the key.
- Check the AI provider's data policy and state it in the README.

## 2. Threats and fixes
| Threat | Fix |
|---|---|
| API key leaks | `GEMINI_API_KEY` in `.dev.vars` locally (git-ignored) and `wrangler secret put` in production. Never in code, `wrangler.jsonc` or the frontend |
| Script injection (XSS) | Use `textContent`, never `innerHTML`, for user or AI text |
| SQL injection | `prepare(...).bind(...)` only |
| Prompt injection | Send request as data, validate output, give the AI no tools. Code labels any detail in a sentence that tries to instruct the AI (`triesToInstruct`) Unclear and flags it `verify` for the user |
| Guessing review links | Random 128-bit IDs, and every query also checks `user_id` |
| Guessing or leaking client links | 256-bit random token, only its SHA-256 hash stored, token in the URL fragment, 7-day expiry, owner can turn off or replace; one 404 message for every failure |
| Client link exposing data | Public routes return only open question ids and text; no request, points, brief or account details |
| Client answers overwriting facts or planting instructions | Same checks as Answer and Update: Confirmed points never overwritten, undecided or instructing text Unclear and flagged; answered questions closed (409); 10 answers per minute per review |
| Hindi, Marathi or Hinglish instructions | Instruction patterns cover these languages; quotes compared after NFC normalisation |
| Seeing another user's data | Firebase ID token verified on every `/api/*` call (RS256, Google keys, issuer and audience = project id); reviews scoped to `uid`; other users get 404 |
| Forged or expired tokens | `jose.jwtVerify` checks signature, `exp`, `iss`, `aud`, `auth_time`; missing project id rejects all |
| Anonymous accounts dodging the rate limit | Tokens with `sign_in_provider: anonymous` are rejected (401); anonymous sign-in off in `firebase.json` |
| Open redirect after sign-in | `next` accepted only if it starts with `/` and not `//` |
| Spam and API cost | Rate limit binding (10 per minute per user), 5000 character limit, spending cap at provider |
| Huge bodies | Hono `bodyLimit` at 32 KB, returns 413 |
| Error leaks | `app.onError` returns generic messages, no stack traces |
| Cross-origin calls | Frontend and API share one origin. No CORS middleware; never `Access-Control-Allow-Origin: *` |

## 3. Access control
Users sign in with Firebase Authentication. The Worker verifies the ID token and uses its `uid`. The only exception is `/api/client/<token>/*`: the link token is the key, and it can only read open questions and answer them. A review is visible only to the user who created it; child items are looked up by `(review_id, id)` after the ownership check. The Firebase web config (`/api/config`) is public by design; restrict the API key to the deployed domains in Google Cloud.

## 4. Headers and transport
HTTPS is automatic on Cloudflare. CSP is `default-src 'self'` plus only what Firebase sign-in needs (`www.gstatic.com`, `apis.google.com` scripts; Identity Toolkit and Secure Token connections; `*.firebaseapp.com` frames). Fonts and images are self-hosted. Also `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`:
- API responses: Hono `secureHeaders`
- Static files: `frontend/_headers`

## 5. Human oversight
- AI output is a draft.
- Quote checks do not confirm meaning.
- Conflict Finder can miss or invent clashes.
- Nothing is sent to a client automatically.

## 6. Disclosure (competition rule)
List AI tools, models, libraries, reused code and AI assistance in the README.

## 7. Before submitting
- [ ] No keys in git history; `.dev.vars` git-ignored
- [ ] `<script>` in input shows as plain text
- [ ] Wrong review ID or another user's review returns 404
- [ ] Requests without a valid ID token return 401
- [ ] Delete removes all related rows
- [ ] 11th analysis within a minute returns 429
- [ ] Deployed domain added to Firebase Authorized domains
- [ ] Deployed responses carry the security headers
