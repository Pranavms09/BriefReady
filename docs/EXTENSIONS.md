# BriefReady: Client Link, Change Tracking and Languages

Added 2026-12-12 (PRD I4–I6). Code: `backend/src/index.js`, `checks.js`, `db.js`; pages `frontend/answer.html`, `review.html`.

## 1. Client Answer Link (I4)
- The user makes a link on the Questions tab: `/answer#<token>`. The token is 32 random bytes (base64url), shown once. Only its SHA-256 hash is stored (`reviews.share_token_hash`).
- One live link per review. A new link replaces the old one. It stops after 7 days (`share_expires_at`), when turned off, or when the review is deleted.
- The token sits in the URL fragment, so it is not sent when the page loads. The page then calls `/api/client/<token>/questions`.
- The client sees only open questions: not answered and not locked by a conflict. Never the request, points, brief or the user's details.
- Answers use the same checks as Answer and Update (`typedLabel`): undecided or instructing text stays Unclear and is flagged `verify`. A Confirmed point is never overwritten; the answer is still stored on its question. An answered question cannot be answered again (409).
- Each answer raises `reviews.new_answers`. The list and review page show a "New answers" badge. Opening the review resets the count. The brief rebuilds unless the user edited it.

## 2. Change Tracking (I5)
- The user pastes a revised request on the review page. It is checked like a new one (`checkReview`), then compared with the current points (`compareRevision`).
- Per field: same value or quote → Unchanged; client's words unchanged on a fact the user settled (edit or answer) → the user's version is kept; left over and paired in order → Changed (old quote kept in `points.old_quote`), except in list fields (Pages/screens, Features), which pair only one old point with one new one, since a new page is an addition; new only → New. Silence is not removal: a field the revision never mentions keeps its points (Unchanged), and so do old pages/features when the new ones are additions ("also", "bhi", "भी", "पण"). A new value whose words all appear in the old one ("Website" after "simple website for a sweet shop") keeps the old. Only an old request fact the client re-listed the field without is Removed by client (shown apart, never in the brief or counts).
- A Changed fact that was Confirmed goes back to Unclear and a new conflict links the old and new facts. A reworded Goal is Changed without a conflict.
- Checklist leaves out things the client does not want ("No blog", "Blog nahi chahiye", "नको"); the brief still lists them.
- Answered questions are kept, unlinked. Open questions are replaced by the fresh ones.
- Every brief change is saved in `brief_versions` with a reason (last 20 kept). Restore puts an older text back; the brief counts as edited unless it matches the points.

## 3. Hindi, Marathi and Hinglish (I6)
- Paste as it arrived; no translating first. `detectLanguage` finds language (`en`, `hi`, `mr`, `hinglish`) and script (`Latin`, `Devanagari`, `Mixed`) by code. The result goes to the AI as a separate line after the request.
- Quotes stay in the original script and are highlighted there. Each point also gets an English `summary`; an edit or answer clears it.
- Exact quote check: request and quotes are NFC-normalised; zero-width spaces, BOM and soft hyphens are dropped.
- Vague and undecided lists include Hindi, Marathi and Hinglish phrases, matched as whole words with Unicode-aware boundaries. Instruction checks cover Hinglish verb-last order and Hindi and Marathi wording. `।` and `॥` end a sentence.
- Brief language: English (summaries), Hindi or Marathi (client's own words, translated headings). Changing it rebuilds the brief unless edited.
- Limit: word lists catch listed phrases only; language detection uses common marker words.

## 4. API
| Method | Path | Auth | Body | Returns |
|---|---|---|---|---|
| POST | /api/reviews/:id/share | token | none | full review + `share_token` (once) |
| DELETE | /api/reviews/:id/share | token | none | full review |
| GET | /api/client/:token/questions | none | none | `{questions: [{id, text}]}` |
| POST | /api/client/:token/questions/:qid/answer | none | `{answer}` | open questions; 409 if closed; 429 over 10/min per review |
| POST | /api/reviews/:id/revise | token | `{text}` | full review; 400 if the same text |
| GET | /api/reviews/:id/versions | token | none | `{versions: [{id, brief, reason, created_at}]}` |
| POST | /api/reviews/:id/versions/:vid/restore | token | none | full review |
| PUT | /api/reviews/:id/brief-language | token | `{lang: "en"\|"hi"\|"mr"}` | full review |

An unknown, replaced, turned-off or expired link returns 404 with one message for all cases.

## 5. Deploying
Existing databases need, in order: `backend/migrations/0002_client_link.sql`, `0003_change_tracking.sql`, `0004_languages.sql` (`wrangler d1 execute briefready --remote --file=...`). Then deploy the Worker.
