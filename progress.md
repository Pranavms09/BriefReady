# BriefReady: Progress

## Current objective
Ship the three improvements: Client Answer Link, Change Tracking, Hindi/Marathi/Hinglish requests ([docs/EXTENSIONS.md](docs/EXTENSIONS.md)).

## Completed
- Backend, frontend and all milestones in `docs/DESIGN.md` §3; analysis hardening.
- Deployed 2026-12-03: https://briefready.pranavms4848.workers.dev (D1 `briefready` `55b473be-…`, secret `GEMINI_API_KEY`, cron `0 3 * * *`).
- 2026-12-12, on branch `briefready-setup`, not deployed:
  - Client Answer Link: hashed 7-day token, public open-questions page, New answers badge.
  - Change Tracking: revise route, New/Changed/Unchanged/Removed, conflicts for changed Confirmed facts, brief versions with restore.
  - Hindi, Marathi, Hinglish: language and script detection, English summaries, NFC quote check, word lists, instruction checks, brief language.

- 2026-12-12, on branch `landing-redesign`, not deployed: landing page redesign (split hero with review preview, margin-rail problem, bento steps, worked example, light final CTA). Same tokens and copy; `img/hero.jpg` removed.

- 2026-12-12, on branch `internal-redesign`, not deployed: dashboard summary counts and filters, label bars, review readiness strip, point-to-question note, new-analysis rail. `GET /api/reviews` now returns `conflicts`.

## Verified test results (2026-12-12)
- Internal redesign: `npm test` 95 passed; headless Chrome render of dashboard (1440, 390, empty), review Points tab and new analysis, with stubbed auth and API.
- Landing redesign: headless Chrome screenshots at 1440 and 390 wide match the OpenPencil design.
- `npm test`: 95 passed (74 before).
- Local Worker: migrations 0002–0004 applied to local D1; client link page loads, a Hindi answer saves, point Confirmed, brief rebuilt, `new_answers` 1, no console errors.

## Not yet verified
- Review page UI for the new features in a signed-in browser (share card, revise box, change badges, history, language select).
- Live Gemini runs on Hindi, Marathi and Hinglish requests (English summaries, original-script quotes).
- Production D1 migrations 0002–0004 and deploy.
- Earlier items: Firebase Authorized domains, anonymous sign-in off, `docs/SECURITY.md` §7 on the live site.

## Open items
- Undecided, vague and instruction checks cover listed phrases only.
- Language detection uses common marker words.
- Long Gemini overloads still fail after one retry.

## Next actions
1. User signs in locally and checks the new review-page controls.
2. Live Gemini run on a Hindi, a Marathi and a Hinglish sample; add fixtures.
3. User runs migrations 0002–0004 with `--remote`, then `npm run deploy`.
