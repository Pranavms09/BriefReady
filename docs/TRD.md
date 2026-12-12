# BriefReady: Technical Requirements (TRD)

## 1. Stack
- Frontend: HTML, CSS, JavaScript (no framework, no build step), served as Workers static assets
- Auth: Firebase Authentication (Google, email and password), web SDK 13.4.0 from `www.gstatic.com`
- Backend: Cloudflare Worker, Hono 4, JavaScript (ES modules); Firebase ID tokens verified with `jose`
- Database: Cloudflare D1 (SQLite)
- AI: Google Gemini `generateContent` REST API with a JSON response schema. Model in `vars.AI_MODEL` (pinned `gemini-2.5-flash`)
- Tests: vitest; route tests use `getPlatformProxy` from wrangler (real local D1)
- Hosting: Cloudflare free plan. One Worker serves the frontend and `/api/*` from the same origin, so no CORS

## 2. Folder structure
```
package.json        dev, deploy, test, db:local, db:remote, check:docs
wrangler.jsonc      Worker, assets, D1, rate limit, cron, public vars
.dev.vars.example   GEMINI_API_KEY (names only; .dev.vars is git-ignored)
frontend/
  index.html signin.html reviews.html new.html review.html 404.html
  _headers          CSP and security headers for static files
  css/app.css       Dossier design system
  js/firebase.js    Firebase init (config from /api/config), sign-in helpers
  js/api.js         fetch wrapper adding the ID token
  js/ui.js          DOM helpers (text only), badges, dates
  js/shell.js       signed-in header and account menu
  js/signin.js reviews.js new.js review.js
  fonts/ img/       self-hosted fonts and landing photos
backend/
  schema.sql
  src/index.js      Hono routes, auth middleware, cron cleanup
  src/auth.js       Firebase ID token verification
  src/ai.js         Gemini prompt and call
  src/checks.js     validation, quote checks, brief builder
  src/db.js         D1 queries
  test/             checks, ai and route tests
```

## 3. wrangler.jsonc
- `main`: `backend/src/index.js`; `assets`: `frontend`, binding `ASSETS`
- `d1_databases`: binding `DB`; `ratelimits`: `ANALYSE_LIMITER`, 10 per 60 s; `triggers.crons`: daily
- `vars` (public): `AI_MODEL`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`
- Secret: `GEMINI_API_KEY` in `.dev.vars` locally, `wrangler secret put` in production

## 4. API
All `/api/*` routes except `/api/config` need `Authorization: Bearer <Firebase ID token>`. Reviews are scoped to the token's `uid`.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /health | none | `{"ok": true}` |
| GET | /api/config | none | public Firebase web config |
| GET | /api/reviews | none | `{reviews: [...]}` with label counts and open questions |
| POST | /api/analyse | `{text}` | full review (201) |
| GET | /api/reviews/:id | none | full review |
| PATCH | /api/reviews/:id/points/:pid | `{value}` or `{label: "Unclear"}` | full review |
| POST | /api/reviews/:id/questions/:qid/answer | `{answer}` | full review |
| POST | /api/reviews/:id/conflicts/:cid/resolve | `{answer}` | full review |
| PUT | /api/reviews/:id/brief | `{brief}` | full review |
| POST | /api/reviews/:id/brief/rebuild | none | full review |
| DELETE | /api/reviews/:id | none | `{ok: true}` |

Client link, revise, versions and brief-language routes: [EXTENSIONS.md](EXTENSIONS.md) §4. `/api/client/*` needs no token.

Errors: `{"error": "message"}` with 400, 401 (no or bad token), 404 (missing, expired or another user's), 413, 429, 502 (AI failed).

## 5. Full review format
`id`, `request_text`, `created_at`, `brief`, `brief_edited`, `brief_stale`, `points[]` (`id, category, field, value, label, quote, source, conflict_id`), `questions[]` (`id, point_id, text, priority, answer`), `conflicts[]` (`id, quote_a, quote_b, question`). Child `id`s are 1..n per review. `brief_stale` is true when the user edited the brief and the points have since changed.

## 6. AI prompt rules (`ai.js`)
- Request sent inside `<request>` tags as data; the system prompt says to ignore instructions in it.
- Only stated facts. Labels Confirmed, Unclear, Missing (quote null).
- One point per fact: each page, feature, date and constraint is its own point; many points may share a field.
- Quote: one short, continuous, exact piece of the request. No "...", no joined pieces.
- Work order: conflicts (every pair of page, scope, date and budget statements), vague words, feature details, points, questions. The schema puts `conflicts` before `points`.
- A separate Unclear point for every vague word (`VAGUE_WORDS`), under the field it describes. A date for sending content is a Content provider point, not the Deadline.
- A separate Missing point, named after the detail, for each undecided feature detail (online payment → "Payment method"; ordering → what the customer must give). Never assume answers.
- A content date is a "Content due" point; "Content provider" is only who provides it. Missing detail points get clear names ("Enquiry form fields", "Cake order details").
- Two facts in one sentence are two points: the clear fact Confirmed (quote and value without the vague words), the vague words Unclear.
- The Goal quote is the shortest phrase naming the project; never reused for pages or features.
- At least one point for each standard field: Goal, Pages/screens, Features, Content provider, Design preference, Deadline, Budget, Definition of done.
- Each question sits on its own point (`question`, `priority`), so links never depend on the AI counting. At most 8, ranked by impact on work or cost; style questions last.
- `responseSchema` enforces the JSON shape; temperature 0; 30 s timeout.

## 7. Checks in code (`checks.js`)
Before analysis and storage, `normalizeRequestText()` turns `\r\n` into `\n` and non-breaking or other Unicode spaces into plain spaces. Pasted email text otherwise breaks exact multi-sentence quotes. The quote check stays exact.

1. Shape and labels valid. Failures are typed (`AiError`: config, timeout, network, http, empty, bad_output). Only temporary ones (timeout, network, bad output, HTTP 429/500/502/503/504) are retried, once, after 1 s; then 502. Each failure logs type, status and Gemini's error code only.
2. Confirmed/Unclear quote must be non-empty and `requestText.includes(quote)`; otherwise "Needs review".
3. Missing points get value "To be confirmed" and no quote. Standard fields get their category from `STANDARD_FIELDS`, not the AI.
3a. A Confirmed point whose quote sits in a sentence with undecided wording (`isUndecided`: "not fixed", "not sure", "decide later", TBD) becomes Unclear.
3b. A Confirmed or Unclear point whose quote overlaps a kept conflict quote becomes Unclear with `conflict_id` set (locked).
3c. A `VAGUE_WORDS` entry found in the request with no Unclear point quoting it gets an Unclear "Vague wording" point with the exact words. It shows in the review only, never in the brief.
3d. A page or feature point whose quote repeats the Goal quote (either contains the other) and names the whole project (website, site, app, store, shop; no "page") becomes Missing.
3e. A Confirmed point in a sentence that tries to instruct the AI (`triesToInstruct`) becomes Unclear; responses mark it `verify: true` and the UI asks the user to check it. Each such sentence also becomes an Unclear "Suspicious instruction" point quoting it (review only, not in the brief).
4. Any standard field the AI left out is added as Missing.
5. Conflicts kept only if both quotes are found. Questions sorted by priority (unranked last), max 8; a question on a Confirmed point stays unlinked (an answer must never overwrite a confirmed fact).

A matching quote proves the words exist, not that the AI understood them. The user must review.

## 8. Brief and checklist
Built by `buildBrief()` from points: each standard field shows its Confirmed values joined with "; " or "To be confirmed"; other points listed; checklist = Confirmed deliverables and features.

## 9. Editing
- Answer: saves the answer; the linked point becomes Confirmed (Unclear if the answer is undecided), source `client_reply`, quote = answer. 409 if the point is locked by a conflict.
- Resolve conflict: the client's decision becomes a new point (field and category of the first locked point, source `client_reply`); the conflict row is deleted and its points unlocked, still Unclear, for the user to confirm or change.
- Locked points cannot be edited (409).
- Manual edit: value set, Confirmed (Unclear if undecided), source `user_edit`. `{label: "Unclear"}` sets a point back.
- After a change the brief is rebuilt unless `brief_edited`; then `brief_stale` shows and the user may rebuild.

## 10. Non-functional
- Worker CPU ~10 ms per request; AI wait is not CPU. No in-memory state; rate limit keyed by `uid`.
- New review saved with one atomic `env.DB.batch`. Body limit 32 KB.
- Reviews older than 7 days are hidden by queries and deleted by the daily cron.
- Works at 360px; text inserted with `textContent` only.

## 11. Tests (`npm test`)
Quote checks (fake, empty, missing), input limits, bad AI JSON (retry then 502), prompt-injection request sent only as data, auth 401s, cross-user 404s, rate limit 429, body 413, answer and update, brief edit and rebuild, delete cascade, `/health`, client link, change tracking, versions, Hindi/Marathi/Hinglish checks.

## 12. Local run and deploy
1. `npm install`; copy `.dev.vars.example` to `.dev.vars` and add `GEMINI_API_KEY`.
2. Fill the `FIREBASE_*` vars from Firebase console > Project settings > Web app. Enable Google and Email/Password sign-in.
3. `npm run db:local`, then `npm run dev`.
4. The user runs `wrangler login`, `wrangler d1 create briefready` (paste the id into `wrangler.jsonc`), `npm run db:remote`, `wrangler secret put GEMINI_API_KEY`, `npm run deploy`, then adds the Worker domain to Firebase Authorized domains.
