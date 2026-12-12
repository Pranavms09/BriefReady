# BriefReady: UI and UX

## 1. Principles
Plain words, and the status of every fact visible at a glance.

## 2. Screens
Designs: Stitch project `2365053310651749076` ("BriefReady"), design system "BriefReady Dossier".

| Screen | Purpose |
|---|---|
| Landing (6 sections) | Hero, Problem, How it works, Proof Check, Client questions, Final CTA + footer |
| Sign in / Create account | Firebase Auth: Google or email and password |
| Dashboard "Your reviews" | Summary (Ready to send, Open questions, New client answers, Deleting soon: 2 days or less), filters for the same views, and per review a label bar, open-label badges and days until deletion. Ready to send means no Unclear, Missing, Needs review or open conflict. |
| New analysis | Input (below) |
| Review: Points, Questions, Brief | Tabs (below); mobile Points variant |
| Client answer (`/answer#token`) | No account. Open questions, one answer box and Send per question |

### Input
```
BriefReady
[ Paste the client's request here...        ]
0 / 5000        [Try an example]   [Analyse]
Note: do not paste passwords or private data. Text is sent to an AI service.
```

### Review (desktop: two columns)
```
Original request      | [Points] [Questions] [Brief]
(quote highlights)    | tab content
                      |
[Delete review]       |
```
Above both columns, a "Brief readiness" strip: confirmed out of total points, label bar and counts, new answers, open questions. Each point card names its open question ("Question 2 is open"). On mobile, the original sits above the tabs. Under the request: "Client sent a revised request?" opens a box and Compare. The header shows the language (non-English) and a "New answers" badge.

## 3. Points tab
Card: field name, value, change badge (New, Changed, Unchanged), label badge, English summary (non-English requests), quote, Edit button. Changed cards show Before and Now quotes side by side. "Removed by client" cards sit last, outside the brief.
Order: Needs review, conflicts, Unclear, Missing, Confirmed. A conflict card has a "Client's decision" box and a Resolve conflict button. Points locked by a conflict show "In a conflict: resolve it first" and no Edit button; their questions show the same note instead of an answer box.

## 4. Questions tab
Numbered by priority. Each has an answer box and Save. Top button: Copy all questions. Above them, the Client answer link card: Make link, Copy (shown once), Turn off, Make a new link.

## 5. Brief tab
Brief language select (English, Hindi, Marathi), editable text area, Brief history (View, Restore) and checklist. Buttons: Save, Copy.

## 6. Labels (text plus icon, never colour alone)
| Label | Icon | Text colour | Background |
|---|---|---|---|
| Confirmed | ✓ | #166534 | #DCFCE7 |
| Unclear | ? | #854D0E | #FEF9C3 |
| Missing | – | #991B1B | #FEE2E2 |
| Needs review | ! | #6B21A8 | #F3E8FF |

## 7. Style ("Dossier")
- Paper `#FAF8F3`, surface `#FFFFFF`, hairline `#E6E1D6`, ink `#14161A`, muted `#5B5750`
- Primary `#1D4ED8` (actions, focus ring); highlighter `#FDE68A` only for quoted words
- Label bars (decorative; numbers always shown as text): `#22A05A`, `#E7B416`, `#DC4C4C`, `#9B5DE5`
- Newsreader (headings), Hanken Grotesk (body, 16px minimum), JetBrains Mono (labels, quotes, counters)
- 8px radius, pill primary buttons, 8px spacing steps, hairlines instead of heavy shadows
- Signature: narrow margin rail with mono notes; warm editorial photos on landing and sign-in only

## 8. States
| State | Message |
|---|---|
| Loading | "Reading the request..." and button disabled |
| Too short | "Paste at least 20 characters." |
| AI failed | "Analysis failed. Your text is still here. Try again." |
| Back from a review (`pageshow`) | Analyse button and status reset |
| Copied | "Copied" |
| No conflicts | "No conflicts found. Please still check yourself." |

## 9. Interactions
- Click a point: highlight and scroll to its quote.
- Client reply points show "from client reply" and no request highlight.
- Delete asks for confirmation.

## 10. Accessibility
Keyboard usable, visible focus, labelled inputs, status messages announced with `aria-live`.
