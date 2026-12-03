# BriefReady: Software Design

Read with PRD.md, TRD.md, UI-UX.md, DB-SCHEMA.md, SECURITY.md and `../architecture.md` (components and flows).

## 1. Modules
| Module | Owns |
|---|---|
| `backend/src/index.js` | Hono app, auth middleware, routes, input limits, rate limit, error handler, `/health`, cron |
| `backend/src/auth.js` | Firebase ID token verification |
| `backend/src/ai.js` | Gemini prompt, response schema, `fetch` with timeout |
| `backend/src/checks.js` | Output validation, quote checks, question cap, brief and checklist builder (pure functions) |
| `backend/src/db.js` | D1 reads and batched writes |
| `frontend/js/*.js` | One script per page plus shared `firebase`, `api`, `ui`, `shell` modules; `textContent` only |

## 2. Key decisions
| Decision | Reason | Trade-off |
|---|---|---|
| Cloudflare Worker + Hono | Free plan, no cold starts, team standard | ~10 ms CPU per request, no in-memory state |
| One Worker serves frontend and API | Same origin, no CORS, one deploy | Frontend and API deploy together |
| Plain JavaScript, no build step | Easy to explain to judges | More manual page updates |
| D1 | Managed SQLite, survives restarts | Batches instead of transactions |
| Code builds the brief | Stops free invention at that step | Plainer wording |
| Exact quote match | Simple and testable | Small AI copy errors become Needs review |
| Firebase Auth | Real accounts, Google sign-in, no password storage | Depends on Firebase; CSP must allow its hosts |
| Gemini with response schema | JSON shape enforced by the provider | Model alias can change behaviour |

## 3. Milestones (inside the official build window only)
| Step | Work | Check |
|---|---|---|
| 1 | Setup (wrangler, Hono, D1 schema), `/health`, input page | `npm run dev` page loads, `/health` is 200 |
| 2 | AI call and checks | Tests pass |
| 3 | Points, questions, brief, copy | Full flow works |
| 4 | Proof Check | Highlight works |
| 5 | Answer and Update | Brief updates |
| 6 | Conflict Finder | Example clash shows |
| 7 | Errors, security, deploy (user runs `wrangler login` and deploy), README | Checklist done |

## 4. Working rule for Claude Code
Build one milestone at a time, in the simplest way. Run it, show how to test it, and wait before the next milestone.

## 5. Open items
- Official build window and submission stages
- Whether the "three improvements" must be declared in Round 1
- Team roles
