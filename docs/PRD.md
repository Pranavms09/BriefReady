# BriefReady: Product Requirements (PRD)

## 1. Problem
Freelancers and small teams get project requests by chat or email. Pages, features, content, deadline and definition of done are often missing. Guessing leads to different expectations.

## 2. Users
| User | Need |
|---|---|
| Freelancer | Find gaps before quoting or starting |
| Small team lead | Share a clear brief and checklist with the team |

Users sign in (Firebase: Google or email and password) and see only their own reviews. The client does not log in. The user copies questions and sends them.

## 3. Goal
Turn one pasted request into an editable brief that never presents an assumption as a fact.

## 4. Core features (must have)
| ID | Feature | Done when |
|---|---|---|
| F0 | Sign in and list own reviews | Signed-out users are sent to sign in; no one sees another user's reviews |
| F1 | Paste one request (20 to 5000 characters) | Empty, short or long input shows a clear error |
| F2 | Show original text beside the review | Original is never changed |
| F3 | Extract deliverables, features, constraints, dates, responsibilities | Only stated items appear as Confirmed |
| F4 | Label points Confirmed, Unclear or Missing | Confirmed and Unclear each show a quote |
| F5 | Flag vague words (modern, simple, ASAP, quickly) | Each is Unclear with a question |
| F6 | Editable brief and checklist | Unresolved fields read "To be confirmed" |
| F7 | Short, prioritised client questions (max 8) | One click copies them |
| F8 | Edit and copy the result | Copied text includes edits |

## 5. Improvements
| ID | Feature | Done when |
|---|---|---|
| I1 | Proof Check | Clicking a point highlights its quote. An unmatched quote becomes "Needs review" |
| I2 | Answer and Update | A typed client reply makes the point Confirmed, marked "from client reply", and updates brief and checklist |
| I3 | Conflict Finder | Two clashing quotes are shown with one question |
| I4 | Client Answer Link | A private 7-day link shows the client only open questions; answers pass the same checks and never overwrite Confirmed facts; "New answers" badge |
| I5 | Change Tracking | A revised request marks points New, Changed, Unchanged or Removed by client; a changed Confirmed fact becomes Unclear in a conflict; brief versions can be restored |
| I6 | Hindi, Marathi, Hinglish | Requests work as pasted; quotes highlighted in the original script with an English summary; brief in English, Hindi or Marathi |

Details: [EXTENSIONS.md](EXTENSIONS.md).

## 6. Missing-field checklist
Always check: goal, pages/screens, features, content provider, design preference, deadline, budget, definition of done.

## 7. Out of scope
Integrations, sending email, payments, shared team accounts, file uploads, multiple requests merged into one.

## 8. User flow
Landing > Sign in > Paste > Analyse > Review labels > Answer questions (optional) > Edit brief > Copy. Reviews are listed on the dashboard for 7 days.

## 9. Success checks
- Example "Build a modern website quickly" gives no invented page count, date or feature.
- Every Confirmed quote exists in the request or comes from a client reply.
- A new user finishes the flow without help.

These are targets to test, not proven results.

## 10. Build order
F0 to F8, then I1, I2, I3. Analysis uses Google Gemini.
