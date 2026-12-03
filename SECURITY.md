# BriefReady: Security and Responsible Design

## 1. Data
Client requests may contain names, contacts or business secrets.
- Warn the user before analysis that text goes to an AI service.
- Keep reviews 7 days at most. Offer Delete.
- Never log request text or answers.
- Check the AI provider's data policy and state it in the README.

## 2. Threats and fixes
| Threat | Fix |
|---|---|
| API key leaks | Key in `.env` on the server; `.env` in `.gitignore` |
| Script injection (XSS) | Use `textContent`, never `innerHTML`, for user or AI text |
| SQL injection | `?` placeholders only |
| Prompt injection | Send request as data, validate output, give the AI no tools |
| Guessing review links | Random IDs |
| Seeing another user's data | No list-all endpoint; point and question changes need the review's token |
| Spam and API cost | Rate limit, 5000 character limit, spending cap at provider |
| Huge bodies | `MAX_CONTENT_LENGTH = 32 * 1024` |
| Error leaks | Generic messages; `debug=False` when deployed |

## 3. Access control
There are no logins. The review ID acts as a secret token.
For PATCH point and answer question, require header `X-Review-Id` and check that the item belongs to that review. Return 404 if not.
Anyone holding the ID can access that review. State this as a known limitation.

## 4. Headers and transport
HTTPS when deployed. Set `Content-Security-Policy: default-src 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.

## 5. Human oversight
- AI output is a draft.
- Quote checks do not confirm meaning.
- Conflict Finder can miss or invent clashes.
- Nothing is sent to a client automatically.

## 6. Disclosure (competition rule)
List AI tools, models, libraries, reused code and AI assistance in the README.

## 7. Before submitting
- [ ] No keys in git history
- [ ] `<script>` in input shows as plain text
- [ ] Wrong review ID returns 404
- [ ] Delete removes all related rows
