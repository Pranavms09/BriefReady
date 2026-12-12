# BriefReady: Progress

## Current objective
Round 3: the three improvements are live. Get PRs #5 and #6 merged so `main` matches the deployed Worker.

## Completed
- Backend, frontend and all milestones in `docs/DESIGN.md` §3; analysis hardening.
- Live: https://briefready.pranavms4848.workers.dev (D1 `briefready` `55b473be-…`, secret `GEMINI_API_KEY`, cron `0 3 * * *`). Production migrations 0002–0004 applied.
- Client answer link: hashed 7-day token, public open-questions page, New answers badge.
- Revised request compare: New, Changed, Unchanged, Removed by client; a changed Confirmed fact goes to a conflict; a point the client did not mention stays Unchanged.
- Brief history: last 20 versions, View and Restore.
- Hindi, Marathi, Hinglish: language and script detection, English summaries, NFC quote check, word lists, instruction checks.
- Brief language: English, Hindi, Marathi.
- Checklist: things the client does not want ("Blog nahi chahiye") stay out of both checklists.
- Landing and internal redesigns (PRs #2, #3).

## Branches
- Merged into `main`: PRs #1–#4.
- Open: PR #5 (`fix-checklist-quotes`, page checklist and Before quotes) and PR #6 (`fix-silence-removal`, stacked on #5). Both deployed.

## Verified test results
- 2026-12-13: `npm test` 99 passed.
- 2026-12-12/13, live site (Claude in Chrome, Hinglish sweet-shop request): client link shows only open questions; vague and injection answers stay Unclear; clear answer Confirmed with badge; revise marks New/Changed with Before/Now; reversed client answer goes to a conflict; brief history lists versions; Hinglish detected with English summaries; Hindi brief keeps the client's words; negation gone from both checklists.

## Not yet verified
- Short update message on the live site after PR #6 (unmentioned fields stay, goal keeps detail).
- Restore of an older brief version on the live site.
- Live Gemini runs on Hindi and Marathi requests.
- Firebase Authorized domains, anonymous sign-in off, `docs/SECURITY.md` §7 on the live site.

## Open items
- Undecided, vague, adding and negation checks cover listed phrases only.
- Language detection uses common marker words.
- Points kept from an old request quote text no longer in the shown request, so they are not highlighted.
- Long Gemini overloads still fail after one retry.

## Next actions
1. Merge PR #5, then PR #6.
2. Live retest: short update message, and Restore.
3. Live Gemini run on a Hindi and a Marathi sample; add fixtures.
