# BriefReady: Memory Index

## Purpose and state
Turns a pasted client request into an editable brief that never presents an assumption as a fact. Hackathon project. Specs and Stitch designs done; no code yet. Status: [progress.md](progress.md).

## Key decisions
- Stack follows `CLAUDE.md`: one Cloudflare Worker (Hono, plain JS) serves `frontend/` as static assets and `/api/*`. D1 database. No CORS (same origin).
- The brief is built by code from points, never written freely by the AI.
- Exact quote match; an unmatched quote becomes "Needs review".
- Auth: Firebase Authentication (Google + email/password), decided 2026-12-03. Replaces "no login"; PRD/TRD/SECURITY/DB-SCHEMA not yet updated.
- AI: Google Gemini API, decided 2026-12-03. Keys added later.
- Visual design: Stitch project `2365053310651749076`, "Dossier" style (`docs/UI-UX.md` §2, §7).
- Child rows keyed `(review_id, id)` so a review saves in one atomic D1 batch.

## Critical constraints
- Free plan: ~10 ms CPU per request, no in-memory state, ~100k requests/day.
- Rate limit and 7-day cleanup use the Rate Limiting binding and a Cron Trigger, not app memory or startup code.
- Secrets only in `.dev.vars` / `wrangler secret put`. Never in the frontend.
- Never log request text or answers. `textContent` only in the UI.
- Claude never logs in or deploys; the user runs `wrangler login` and deploy.

## Pitfalls
- A quote match proves the words exist, not that the AI understood them.
- Curly vs straight quotes or whitespace differences can make valid quotes fail an exact match (open item).

## Docs
- [architecture.md](architecture.md)
- [docs/README.md](docs/README.md): index of PRD, TRD, UI-UX, DB-SCHEMA, SECURITY, DESIGN
- Word limits: `scripts/check-doc-words.sh`
