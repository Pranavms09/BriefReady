# BriefReady

Turns a pasted client request into a verified, editable brief. Start with `MEMORY.md` and `progress.md`; specs are indexed in `docs/README.md`. Build one milestone at a time (`docs/DESIGN.md` §3).

# Project Memory & Documentation Protection Protocol

## A. Required Files and Word Limits

Create or maintain these, within each hard word limit:

- `CLAUDE.md` (800): essential project instructions.
- `MEMORY.md` (400): compact index of durable project knowledge.
- `architecture.md` (1,200): architecture and component relationships.
- `progress.md` (500): current status, blockers, and next steps.
- `docs/PRD.md` (1,500): product requirements.
- `docs/TRD.md` (1,500): technical requirements.
- `docs/UI-UX.md` (1,200): UI/UX specifications.
- `docs/DB-SCHEMA.md` (1,000): database schema.
- `docs/SECURITY.md` (1,000): security specifications.
- `docs/DESIGN.md` (1,200): software and component design.
- `docs/README.md` (300): documentation index.
- `docs/DOCUMENTATION-CHECKLIST.md` (300): readiness checklist.

Reuse existing documentation before creating files. Use a proportionate subset for small tasks.

## B. Enforcing Limits

Limits are hard caps, not targets. Check counts with `scripts/check-doc-words.sh` before saving. If a file is over, remove redundancy and outdated content while preserving essential requirements, decisions, constraints, security details, and unresolved issues. If needed, move detail into focused supporting files and link them. Recheck; never silently discard important information.

## C. MEMORY.md

An index, not a transcript. Store purpose/state, key decisions, critical constraints, recurring pitfalls, document links, and the progress-file location. Exclude transcripts, source-code copies, large logs, obvious or temporary details, and secrets. Update entries instead of duplicating them.

## D. architecture.md

Document components and responsibilities, system boundaries, data/request flows, authentication/authorization boundaries, and critical integrations. Prefer lists and diagrams; reference source files instead of copying code. Update only when architecture or significant relationships change.

## E. progress.md

Only the current objective, completed milestones, implementation status, verified test results, active blockers, and the next 3–5 actions. Replace outdated status; don't accumulate history. Move durable decisions to `MEMORY.md` or `architecture.md`. Never claim unverified completion.

## F. Selective Context Loading

At task start, follow this file. Consult `MEMORY.md` when resuming and `progress.md` for unfinished tasks. Read `architecture.md` and detailed docs only when relevant. Inspect actual code before trusting possibly outdated notes. Never load every document or reread context already available.

## G. Documentation Maintenance

After substantial work, update `progress.md` when state changes, `MEMORY.md` for durable knowledge, `architecture.md` for architectural changes, and specifications when approved requirements change. Keep updates concise, within limits, and consistent. Don't regenerate all docs for minor changes.

## H. Protection and Validation

Before finishing substantial work:
1. Check word counts of all modified Markdown files.
2. Remove duplication, outdated content, and contradictions.
3. Preserve critical security requirements.
4. Fix violations before declaring documentation complete, or explicitly report unresolved ones.

Don't install dependencies or modify application code solely for documentation validation without approval.

## I. Token Efficiency and Accuracy

Minimize tokens through concise instructions, targeted reads, small diffs, reusable summaries, and selective documentation. Never sacrifice accuracy, security, essential context, or functionality to save tokens.

## Cloudflare Deployment (Frontend + Backend)

Both deploy to Cloudflare's free plan. No cold starts.

**Backend (Workers)**
- Use Hono, not Express. Add a `/health` route returning 200.
- `wrangler.jsonc` has `name`, `main` (entry file), `compatibility_date` (today's date), and `compatibility_flags: ["nodejs_compat"]` if Node APIs are used. Declare D1/KV/R2 bindings there.
- `package.json` scripts: `dev` = `wrangler dev`, `deploy` = `wrangler deploy`. Install `wrangler` and `hono`.
- Local secrets in `.dev.vars` (git-ignored) with `.dev.vars.example` listing names only. Production secrets via `wrangler secret put`, never in code or config.
- Limits: ~100k requests/day, ~10-30 ms CPU per request, no shared in-memory state. No heavy compute.
- Database: D1, or Neon/Supabase over their HTTP drivers. Never Render free Postgres.

**Frontend (Cloudflare Pages or Workers static assets)**
- Deploy the built output (`dist`/`build`) with `wrangler pages deploy <dir>` or the Git integration (build command + output directory). Free plan: 500 builds/month, unlimited bandwidth.
- SPAs (React/Vue/Vite): add `public/_redirects` with `/* /index.html 200` so client routes don't 404.
- Frontend env vars are build-time and public (e.g. `VITE_API_URL`). Never put secrets in the frontend.
- API base URL in an env var: the Worker URL in production, `http://localhost:8787` locally.

**Connecting them**
- Enable CORS in the Worker for the exact frontend origin(s) only (Pages URL, custom domain, localhost for dev). No `*` for authenticated routes.
- Optionally route the API under the same domain (e.g. `/api/*` to the Worker) to avoid CORS entirely. BriefReady does this: one Worker serves `frontend/` as static assets and `/api/*`.
- Use a monorepo or two folders (`/frontend`, `/backend`) with separate deploy scripts and a root-level `deploy` script that runs both.

**Rules**
- Don't log in, create accounts, or enter credentials for me. Tell me to run `wrangler login`, then the deploy commands, myself.
- If the app needs heavy CPU, long-running processes, or websockets with in-memory state, say so before building and suggest an alternative.
