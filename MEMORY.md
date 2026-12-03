# BriefReady: Memory Index

## Purpose and state
Turns a pasted client request into an editable brief that never presents an assumption as a fact. Hackathon project. App built (backend, frontend, tests); not yet deployed. Status: [progress.md](progress.md).

## Key decisions
- Stack follows `CLAUDE.md`: one Cloudflare Worker (Hono, plain JS) serves `frontend/` as static assets and `/api/*`. D1 database. No CORS (same origin).
- The brief is built by code from points, never written freely by the AI.
- Exact quote match; an unmatched quote becomes "Needs review".
- Auth: Firebase Authentication (Google + email/password), decided 2026-12-03. Reviews scoped to `uid`.
- AI: Google Gemini `gemini-2.5-flash` in `vars.AI_MODEL`. Not the `gemini-flash-latest` alias: it returned 503/timeouts on 2026-12-03.
- Visual design: Stitch project `2365053310651749076`, "Dossier" style (`docs/UI-UX.md` §2, §7).
- Child rows keyed `(review_id, id)` so a review saves in one atomic D1 batch.
- Firebase SDK loaded from gstatic CDN (no build step); CSP in `frontend/_headers` allows only its hosts.

## Critical constraints
- Free plan: ~10 ms CPU per request, no in-memory state, ~100k requests/day.
- Rate limit and 7-day cleanup use the Rate Limiting binding and a Cron Trigger, not app memory or startup code.
- Secrets only in `.dev.vars` / `wrangler secret put`. Never in the frontend.
- Never log request text or answers. `textContent` only in the UI.
- Claude never logs in or deploys; the user runs `wrangler login` and deploy.

## Pitfalls
- Port 8787 may be taken locally; use `npx wrangler dev --port 8799`.
- Route tests mock `auth.js` and `ai.js`; real token and Gemini calls are untested until keys exist.
- A quote match proves the words exist, not that the AI understood them.
- Curly vs straight quotes or whitespace differences can make valid quotes fail an exact match (open item).

## Docs
- [architecture.md](architecture.md)
- [docs/README.md](docs/README.md): index of PRD, TRD, UI-UX, DB-SCHEMA, SECURITY, DESIGN
- Word limits: `scripts/check-doc-words.sh`
