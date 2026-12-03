# BriefReady: System Design

Read with PRD.md, TRD.md, UI_UX.md, DB_SCHEMA.md and SECURITY.md.

## 1. Architecture
```
Browser (HTML/JS)
      |  JSON
Flask (app.py)
   |-- ai.py      --> LLM API
   |-- checks.py  (validate, verify quotes, build brief)
   |-- db.py      --> SQLite
```

## 2. Analyse flow
1. Browser sends text.
2. Flask checks length and rate limit.
3. `ai.py` gets JSON from the model.
4. `checks.py` validates it and checks quotes.
5. `checks.py` builds the brief.
6. `db.py` saves everything.
7. Browser shows the review.

## 3. Key decisions
| Decision | Reason | Trade-off |
|---|---|---|
| Plain JavaScript | Easy to explain to judges | More manual page updates |
| SQLite | No setup | Not for heavy traffic |
| Code builds the brief | Stops free invention at that step | Plainer wording |
| Exact quote match | Simple and testable | Small AI copy errors become Needs review |
| No login | Keeps scope small | ID holder has access |

## 4. Milestones (inside the official build window only)
| Step | Work | Check |
|---|---|---|
| 1 | Setup, database, input page | Page loads |
| 2 | AI call and checks | Tests pass |
| 3 | Points, questions, brief, copy | Full flow works |
| 4 | Proof Check | Highlight works |
| 5 | Answer and Update | Brief updates |
| 6 | Conflict Finder | Example clash shows |
| 7 | Errors, security, deploy, README | Checklist done |

## 5. First prompt for Claude Code
> Read all six .md files. Ask me about any conflicts or gaps. Then build milestone 1 only, in the simplest way, one statement per line. Run it, show me how to test it, and wait before milestone 2.

## 6. Open items
- Official build window and submission stages
- Whether the "three improvements" must be declared in Round 1
- AI provider and model
- Hosting
- Team roles
