# BriefReady

Paste a client's project request. BriefReady labels every point Confirmed, Unclear, Missing or Needs review, ties each one to the client's exact words, writes up to 8 questions for the client, and builds an editable brief.

Specs: [docs/README.md](docs/README.md). Architecture: [architecture.md](architecture.md).

## Run locally
1. `npm install`
2. `cp .dev.vars.example .dev.vars` and set `GEMINI_API_KEY` (Google AI Studio).
3. In the Firebase console: create a project, add a Web app, enable **Google** and **Email/Password** sign-in. Copy `apiKey`, `authDomain`, `projectId` and `appId` into the `FIREBASE_*` vars in `wrangler.jsonc`.
4. `npm run db:local`
5. `npm run dev` and open http://localhost:8787 (use `npx wrangler dev --port 8799` if 8787 is busy).
6. `npm test` runs the test suite.

## Deploy (Cloudflare free plan)
1. `npx wrangler login`
2. `npx wrangler d1 create briefready` and paste the `database_id` into `wrangler.jsonc`.
3. `npm run db:remote`
4. `npx wrangler secret put GEMINI_API_KEY`
5. `npm run deploy`
6. Add the Worker's domain to Firebase **Authentication > Settings > Authorized domains**.

## Data and privacy
- Pasted requests are sent to the Google Gemini API for analysis. Under Google's Gemini API terms, content sent on the unpaid tier may be used to improve Google's products; the paid tier does not. Check the current terms before using real client data.
- Reviews are stored in Cloudflare D1, linked to the signed-in Firebase user, and deleted after 7 days. Users can delete a review at any time.
- Request text and answers are never logged.
- AI output is a draft. A matching quote proves the words exist, not that the AI understood them.

## Known limitations
- Quotes must match the request exactly; small AI copy differences (curly quotes, a dropped "£") become "Needs review". Line breaks and non-breaking spaces are normalized when the request comes in.
- `AI_MODEL` is pinned to `gemini-2.5-flash`. The `gemini-flash-latest` alias timed out and returned 503 (high demand) on 2026-12-03.

## Disclosure
- AI model at runtime: Google Gemini (`AI_MODEL`).
- Libraries: Hono, jose, Firebase Web SDK 13.4.0, wrangler, vitest.
- Fonts: Newsreader, Hanken Grotesk, JetBrains Mono (Google Fonts, OFL), self-hosted.
- Design: screens generated with Google Stitch; landing and sign-in photos are Stitch-generated images.
- AI assistance: code and docs written with Claude Code (Anthropic).
