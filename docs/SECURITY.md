# BriefReady: Security and Responsible Design

## 1. Data
Client requests may contain names, contacts or business secrets.
- Warn the user before analysis that text goes to an AI service.
- Keep reviews 7 days at most (daily cron cleanup). Offer Delete.
- Never log request text or answers (no `console.log` of bodies; Workers logs are stored).
- Check the AI provider's data policy and state it in the README.

## 2. Threats and fixes
| Threat | Fix |
|---|---|
| API key leaks | `AI_API_KEY` in `.dev.vars` locally (git-ignored) and `wrangler secret put` in production. Never in code, `wrangler.jsonc` or the frontend |
| Script injection (XSS) | Use `textContent`, never `innerHTML`, for user or AI text |
| SQL injection | `prepare(...).bind(...)` only |
| Prompt injection | Send request as data, validate output, give the AI no tools |
| Guessing review links | Random 128-bit IDs |
| Seeing another user's data | No list-all endpoint; point and question changes need the review's token |
| Spam and API cost | Rate limit binding (10 per minute per IP), 5000 character limit, spending cap at provider |
| Huge bodies | Hono `bodyLimit` at 32 KB, returns 413 |
| Error leaks | `app.onError` returns generic messages, no stack traces |
| Cross-origin calls | Frontend and API share one origin. No CORS middleware; never `Access-Control-Allow-Origin: *` |

## 3. Access control
There are no logins. The review ID acts as a secret token.
For PATCH point and answer question, require header `X-Review-Id` and look the item up by `(review_id, id)`. Return 404 if not found.
Anyone holding the ID can access that review. State this as a known limitation.

## 4. Headers and transport
HTTPS is automatic on Cloudflare. Set `Content-Security-Policy: default-src 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`:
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
- [ ] Wrong review ID returns 404
- [ ] Delete removes all related rows
- [ ] 11th analysis within a minute returns 429
- [ ] Deployed responses carry the security headers
