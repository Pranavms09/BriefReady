# BriefReady: Architecture

## 1. Components
```
Browser (frontend/: index.html, app.js, style.css)
      |  same-origin JSON over HTTPS
Cloudflare Worker "briefready" (backend/src/index.js, Hono)
   |-- static assets  --> frontend/ (Workers static assets)
   |-- ai.js          --> LLM API (fetch, 30 s timeout)
   |-- checks.js      (validate, verify quotes, build brief)
   |-- db.js          --> D1 "briefready" (binding DB)
   |-- ANALYSE_LIMITER (rate limit binding)
   |-- scheduled()    (daily cron: delete reviews > 7 days)
```

| Component | Responsibility |
|---|---|
| Frontend | Input, review tabs, highlights, copy. Renders text with `textContent` only |
| Hono routes | Input limits, rate limit, `X-Review-Id` check, error mapping |
| `ai.js` | Only place that talks to the AI provider |
| `checks.js` | Pure functions; the trust boundary for AI output |
| `db.js` | Only place with SQL |
| D1 | Reviews and their points, questions, conflicts |

## 2. Boundaries
- **Trust boundary 1, the browser:** all request bodies are untrusted. Length, body size and rate limit are checked in routes.
- **Trust boundary 2, the AI:** output is untrusted. `checks.js` validates the shape and verifies quotes before anything is saved.
- **Secrets:** `AI_API_KEY` exists only as a Worker secret. The frontend has no secrets and no API base URL; it calls relative `/api/*`.
- **Authorization:** no accounts. The review ID is a bearer token. Child-item changes need `X-Review-Id` and are looked up by `(review_id, id)`.

## 3. Flows

### Analyse
1. Browser sends `POST /api/analyse {text}`.
2. Route checks the rate limit (429), body size (413) and text length (400).
3. `ai.js` gets JSON from the model (one retry, then 502).
4. `checks.js` validates, labels unmatched quotes "Needs review", caps questions at 8, builds the brief.
5. `db.js` saves the review and its children in one atomic `batch`.
6. Browser renders the full review.

### Answer and Update
`POST /api/questions/:id/answer` → point becomes Confirmed with source `client_reply` → brief rebuilt, unless `brief_edited` is set, in which case the browser asks first.

### Cleanup
Cron Trigger → `scheduled()` → `DELETE FROM reviews WHERE created_at < now - 7 days` (children cascade).

## 4. Integrations
- LLM API: provider and model are still open (see `docs/DESIGN.md` §5).
- Cloudflare: Workers, static assets, D1, Rate Limiting binding, Cron Triggers. Free plan.
