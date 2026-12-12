# BriefReady: Architecture

## 1. Components
```
Browser (frontend/*.html, js/*.js)  --sign in-->  Firebase Auth (Google, email)
      |  same-origin JSON over HTTPS + Firebase ID token
Cloudflare Worker "briefready" (backend/src/index.js, Hono)
   |-- static assets  --> frontend/ (Workers static assets, binding ASSETS)
   |-- auth.js        --> Google public keys (verify ID token)
   |-- ai.js          --> Google Gemini API (fetch, 30 s timeout)
   |-- checks.js      (validate, verify quotes, build brief)
   |-- db.js          --> D1 "briefready" (binding DB)
   |-- ANALYSE_LIMITER (rate limit binding)
   |-- scheduled()    (daily cron: delete reviews > 7 days)
```

| Component | Responsibility |
|---|---|
| Frontend | Landing, sign-in, dashboard, input, review tabs, highlights, copy. `textContent` only |
| `answer.html` | Public client page: open questions only, no Firebase |
| `auth.js` | Verifies Firebase ID tokens; returns `uid` |
| Hono routes | Auth middleware, input limits, rate limit, ownership checks, error mapping |
| `ai.js` | Only place that talks to the AI provider |
| `checks.js` | Pure functions; the trust boundary for AI output |
| `db.js` | Only place with SQL |
| D1 | Reviews and their points, questions, conflicts, brief versions |

## 2. Boundaries
- **Trust boundary 1, the browser:** all request bodies are untrusted. Length, body size and rate limit are checked in routes.
- **Trust boundary 2, the AI:** output is untrusted. `checks.js` validates the shape and verifies quotes before anything is saved.
- **Secrets:** `GEMINI_API_KEY` exists only as a Worker secret. The frontend has no secrets; it gets the public Firebase config from `/api/config` and calls relative `/api/*`.
- **Authentication:** Firebase in the browser; the Worker verifies every `/api/*` ID token (except `/api/config` and `/api/client/*`, whose link token is checked by hash, registered before the auth middleware).
- **Authorization:** every review query is scoped to the token's `uid`; child items are looked up by `(review_id, id)` after that check.

## 3. Flows

### Analyse
1. Browser sends `POST /api/analyse {text}` with the ID token.
2. Route checks the token (401), body size (413), text length (400) and rate limit per user (429).
3. `ai.js` gets JSON from the model (one retry, then 502).
4. `checks.js` validates, labels unmatched quotes "Needs review", caps questions at 8, builds the brief.
5. `db.js` saves the review and its children in one atomic `batch`.
6. Browser renders the full review.

### Answer and Update
`POST /api/reviews/:id/questions/:qid/answer` → point becomes Confirmed with source `client_reply` → brief rebuilt, unless `brief_edited` is set, in which case the browser asks first.

### Resolve a conflict
`POST /api/reviews/:id/conflicts/:cid/resolve` → decision saved as a new point (`client_reply`) → conflict deleted, its locked points (`conflict_id`) unlocked → brief rebuilt as above.

### Client answer link
Owner `POST /share` → token hash and 7-day expiry stored → client opens `/answer#token` → `/api/client/:token/*` finds the review by hash → answer applied with `keepConfirmed` → `new_answers` raised, brief rebuilt.

### Revise (Change Tracking)
`POST /api/reviews/:id/revise {text}` → language detected → AI → `checkReview` → `compareRevision` against current points → children replaced in one batch → brief rebuilt and saved as a version.

### Languages
`detectLanguage` runs before every analysis; the result is stored on the review and sent to the AI. `buildBrief(points, brief_lang)` builds English, Hindi or Marathi.

### Cleanup
Cron Trigger → `scheduled()` → `DELETE FROM reviews WHERE created_at < now - 7 days` (children cascade).

## 4. Integrations
- Google Gemini: `generateContent` with a JSON response schema; model from `AI_MODEL`.
- Firebase Authentication: web SDK from `www.gstatic.com`; tokens verified with `jose`.
- Cloudflare: Workers, static assets, D1, Rate Limiting binding, Cron Triggers. Free plan.
