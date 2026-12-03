# BriefReady: UI and UX

## 1. Principles
One page, plain words, and the status of every fact visible at a glance.

## 2. Screens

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
On mobile, the original sits above the tabs.

## 3. Points tab
Card: field name, value, label badge, quote, Edit button.
Order: Needs review, conflicts, Unclear, Missing, Confirmed.

## 4. Questions tab
Numbered by priority. Each has an answer box and Save. Top button: Copy all questions.

## 5. Brief tab
Editable text area plus checklist. Buttons: Save, Copy.

## 6. Labels (text plus icon, never colour alone)
| Label | Icon | Text colour | Background |
|---|---|---|---|
| Confirmed | ✓ | #166534 | #DCFCE7 |
| Unclear | ? | #854D0E | #FEF9C3 |
| Missing | – | #991B1B | #FEE2E2 |
| Needs review | ! | #6B21A8 | #F3E8FF |

## 7. Style
System font, 16px base, background #F8FAFC, text #0F172A, button #1D4ED8, 8px spacing steps.

## 8. States
| State | Message |
|---|---|
| Loading | "Reading the request..." and button disabled |
| Too short | "Paste at least 20 characters." |
| AI failed | "Analysis failed. Your text is still here. Try again." |
| Copied | "Copied" |
| No conflicts | "No conflicts found. Please still check yourself." |

## 9. Interactions
- Click a point: highlight and scroll to its quote.
- Client reply points show "from client reply" and no request highlight.
- Delete asks for confirmation.

## 10. Accessibility
Keyboard usable, visible focus, labelled inputs, status messages announced with `aria-live`.
