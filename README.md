# BriefReady

**Turn a messy client request into a verified, editable project brief, with every point tied to the client's exact words.**

**Live demo:** https://briefready.pranavms4848.workers.dev

![BriefReady landing page](docs/screenshot-landing.jpg)

## The problem
Freelancers and small teams get project requests like *"I need a modern website ASAP, just a simple one-page site… can you also add a blog page? Budget is not fixed yet."* Start work from that and you build the wrong thing, miss the deadline, or argue about scope later. Ordinary AI summaries make it worse: they sound confident and fill the gaps with guesses.

## What BriefReady does
1. **Paste** the client's request.
2. **Every fact becomes a point** labelled **Confirmed**, **Unclear**, **Missing** or **Needs review**, each tied to the exact words it came from.
3. **Up to 8 questions** for the client, most important first, each linked to the point it settles.
4. **An editable brief and checklist** built by code from Confirmed points only. Nothing unconfirmed sneaks in.

### Three features
| Feature | What it does |
|---|---|
| **Proof Check** | Click a point to highlight its quote in the original request. A quote that is not in the request word for word becomes **Needs review**. |
| **Answer and Update** | Paste the client's reply under a question. The point becomes Confirmed (source: client reply) and the brief rebuilds itself. |
| **Conflict Finder** | Finds statements that cannot both be true ("one-page site" vs "add a blog page"). Both facts stay Unclear and locked until you record the client's decision. |

### More features
**Client answer link**
- Make a private link for one review and send it to the client.
- The client needs no account. They see only the open questions.
- Answers get the same checks as yours. They cannot overwrite a Confirmed fact. Instructions to the AI stay Unclear.
- The link stops working after 7 days, or when you turn it off.
- A "New answers" badge shows on the review. The brief rebuilds itself.

**Revised request compare**
- Paste the client's revised request into an existing review.
- Each point is marked **New**, **Changed**, **Unchanged** or **Removed by client**.
- Changed points show the old and new words side by side.
- A point the client did not mention stays Unchanged.
- If the new text changes a Confirmed fact, it goes back to Unclear in a conflict.

**Brief history**
- Every brief change is saved with its reason (last 20).
- **View** any version. **Restore** an older one.

**Hindi, Marathi and Hinglish requests, and brief language**
- Paste the request as it came. No translating.
- Language and script are found before analysis.
- Quotes stay in the client's own script. Each point also gets a short English summary.
- Vague words, undecided words and instruction checks cover all four languages.
- Things the client does not want ("Blog nahi chahiye") stay in the brief but never in the checklist.
- Choose the brief language: English, Hindi or Marathi.
- Headings are translated. The client's words are kept.

**Text with no project details**
- If nothing in the text is a project detail, no review is made. A vague goal alone does not count: that is how gibberish comes back.
- You see: "No project details found in this text."

## How it works

### Architecture
```mermaid
flowchart LR
    U([Browser]) -- "Sign in" --> F[Firebase Auth<br/>Google or email]
    U -- "HTTPS + ID token<br/>same origin" --> W

    subgraph CF [Cloudflare Worker: briefready]
        W[Hono routes<br/>auth, limits, ownership] --> A[auth.js<br/>verify token]
        W --> AI[ai.js<br/>prompt + schema]
        W --> C[checks.js<br/>trust boundary]
        W --> D[db.js<br/>SQL only]
        S[Static assets<br/>frontend/]
        R[Rate limiter<br/>10 per min per user]
        CR[Daily cron<br/>delete after 7 days]
    end

    A -- "Google public keys" --> G[(Google JWKS)]
    AI -- "generateContent" --> GM[(Gemini 2.5 Flash)]
    D --> DB[(Cloudflare D1)]
    CR --> DB
```

### Analysing a request
```mermaid
flowchart TD
    P[User pastes request] --> V{Signed in, 20 to 5000 chars,<br/>under rate limit?}
    V -- no --> E1[401 / 400 / 429]
    V -- yes --> N[Normalize line breaks<br/>and non-breaking spaces]
    N --> G[Gemini: conflicts first, then points,<br/>each question on its own point]
    G --> T{Reply OK?}
    T -- "temporary error<br/>503, 429, timeout, bad JSON" --> RT[Wait 1 s, retry once]
    RT --> T
    T -- "permanent error or 2nd failure" --> E2[502: your text is still here]
    T -- yes --> K[checks.js verifies every point]
    K --> B[Code builds brief and checklist<br/>from Confirmed points only]
    B --> SV[Save review in one atomic batch]
    SV --> SH[Show points, questions, brief]
```

### What the code checks after the AI answers
The AI's reply is treated as untrusted. These rules run in code, not only in the prompt:

```mermaid
flowchart TD
    A[AI point] --> Q{Quote found in request<br/>word for word?}
    Q -- no --> NR[Needs review]
    Q -- yes --> U{Sentence says undecided?<br/>not fixed, not sure, decide later}
    U -- yes --> UC[Unclear]
    U -- no --> I{Sentence tries to instruct the AI?<br/>ignore your instructions...}
    I -- yes --> UV[Unclear + Verify flag]
    I -- no --> GR{Page or feature only repeats<br/>the goal's general phrase?}
    GR -- yes --> M[Missing]
    GR -- no --> CF{Quote inside an<br/>unresolved conflict?}
    CF -- yes --> L[Unclear, locked]
    CF -- no --> OK[Keep AI label]
```

Also enforced in code: categories of the 8 standard fields, a Missing point for any standard field the AI skipped, an Unclear point for listed vague words it missed ("modern", "simple", "ASAP", "next week", "look nice"), at most 8 questions, and no question that could overwrite a Confirmed fact.

### Answering questions and resolving conflicts
```mermaid
flowchart LR
    Q[Client answers a question] --> UD{Answer undecided?}
    UD -- no --> C1[Point Confirmed<br/>source: client reply]
    UD -- yes --> U1[Point stays Unclear]
    C1 --> RB[Brief rebuilt<br/>unless you edited it]
    U1 --> RB

    X[Client decides a conflict] --> D1[Decision saved as a new point]
    D1 --> UL[Conflict removed,<br/>its points unlocked]
    UL --> RB
```

### Client answer link
```mermaid
flowchart LR
    M[You make a link] --> S[Send it to the client]
    S --> O[Client opens it<br/>no account]
    O --> Q[Sees open questions only]
    Q --> A[Types an answer]
    A --> CK{Same checks<br/>as your answers}
    CK -- clear --> C1[Point Confirmed<br/>from client reply]
    CK -- undecided or instruction --> U1[Point stays Unclear]
    C1 --> B[Brief rebuilt<br/>New answers badge]
    U1 --> B
    M -. "7 days or turned off" .-> X[Link stops working]
```

### Revised request compare
```mermaid
flowchart LR
    R[Paste revised request] --> AI[Fresh analysis]
    AI --> CMP{Compare each point<br/>with the current brief}
    CMP -- same words --> UN[Unchanged]
    CMP -- not mentioned --> UN
    CMP -- only in new text --> NW[New]
    CMP -- different value --> CH[Changed<br/>Before and Now shown]
    CMP -- field re-listed without it --> RM[Removed by client<br/>not in the brief]
    CH --> CF{Old point<br/>Confirmed?}
    CF -- yes --> CO[Both Unclear<br/>in a conflict]
    CF -- no --> BR[Brief rebuilt<br/>version saved]
    UN --> BR
    NW --> BR
    RM --> BR
    CO --> BR
```

## Tech stack
| Layer | Choice |
|---|---|
| Hosting | Cloudflare Workers (free plan, no cold starts), one Worker serves the frontend and `/api/*` |
| Backend | Hono 4, plain JavaScript |
| Database | Cloudflare D1 (SQLite) |
| Auth | Firebase Authentication (Google, email and password); tokens verified in the Worker with `jose` |
| AI | Google Gemini `gemini-2.5-flash` with a JSON response schema, temperature 0 |
| Frontend | Plain HTML, CSS and JavaScript modules, no build step |
| Tests | Vitest, real local D1 through `wrangler getPlatformProxy` |

## Run locally
1. `npm install`
2. `cp .dev.vars.example .dev.vars` and set `GEMINI_API_KEY` (Google AI Studio).
3. In the Firebase console: create a project, add a Web app, turn on **Google** and **Email/Password** sign-in. Copy `apiKey`, `authDomain`, `projectId` and `appId` into the `FIREBASE_*` vars in `wrangler.jsonc`.
4. `npm run db:local`
5. `npm run dev` and open http://localhost:8787 (or `npx wrangler dev --port 8799` if 8787 is busy).

Existing databases: run each file in `backend/migrations/` not yet applied, in order (`0001` to `0004`), with `npx wrangler d1 execute briefready --local --file=backend/migrations/<file>.sql` (`--remote` for production).

## Tests
`npm test` runs 101 tests: quote checks, undecided and instruction wording (English, Hindi, Marathi, Hinglish), client answer link, change tracking and brief versions, checklist negations, conflict locking and resolving, question linking, retry rules, safe logging, auth, ownership, rate limit, body size and delete cascade.

## Deploy (Cloudflare free plan)
1. `npx wrangler login`
2. `npx wrangler d1 create briefready` and paste the `database_id` into `wrangler.jsonc`.
3. `npm run db:remote`
4. `npx wrangler secret put GEMINI_API_KEY`
5. `npm run deploy`
6. Add the Worker's domain to Firebase **Authentication > Settings > Authorized domains**.

## Security
- The Gemini key exists only as a Worker secret; the frontend has no secrets.
- Every `/api/*` call needs a valid Firebase ID token (RS256, issuer and audience checked). Anonymous accounts are rejected.
- Reviews are scoped to their owner; other users get 404. Review IDs are random 128-bit values.
- Prompt injection: the request is sent as data, the AI has no tools, its output is validated, and details inside instruction text are never Confirmed.
- Strict CSP, `nosniff`, `no-referrer`, 32 KB body limit, 10 analyses per minute per user.
- Full details: [docs/SECURITY.md](docs/SECURITY.md).

## Data and privacy
- Pasted requests are sent to the Google Gemini API. On Gemini's unpaid tier, content may be used to improve Google's products; the paid tier does not. Check the current terms before using real client data.
- Reviews are stored in Cloudflare D1, linked to the signed-in user, and deleted after 7 days. Users can delete a review at any time.
- Request text and answers are never logged. AI failures log only type, status and Gemini's error code.
- AI output is a draft. A matching quote proves the words exist, not that the AI understood them.

## Known limitations
- Quotes must match exactly; small AI copy slips (a dropped "£") become Needs review rather than being guessed.
- Undecided and instruction wording is caught for listed phrases, one sentence at a time.
- If Gemini is overloaded for longer than one retry, analysis fails and the text stays on screen to try again.
- After a revised request, the Goal takes the new wording, even when it drops old detail. Only a new goal whose words were all in the old one keeps the old goal.
- The phrase lists for Hindi, Marathi and Hinglish are not complete. Vague, undecided, negation and instruction wording outside the lists is missed.
- A very short or meaningless request is still sent to the AI. A review needs one Confirmed point or one Unclear point outside the Goal. So a vague one-liner ("need a website, not sure what kind") is refused too.

## Roadmap
- PDF and Word export of the brief.
- Project templates (website, app, logo) with their own standard fields.
- Read-only share link for the final brief.
- Team accounts, with shared reviews.

## Try it as a judge
1. Open the live demo and sign in with Google or email.
2. Click **New analysis**, paste a messy request (for example: *"Sweet shop ke liye simple website chahiye, jaldi. Home aur menu page. Budget abhi fix nahi hai."*) and press **Analyse**.
3. Open **Points** and click a point: its quote lights up in the original request. Check the labels and the English summaries.
4. In **Questions**, press **Make client link**, open it in a private window, and answer one question as the client. Back on the review, see the New answers badge and the rebuilt brief.
5. Open **Client sent a revised request?**, paste a short update (for example: *"Ek gallery page bhi add karo. Deadline 15 March."*) and press **Compare**. See New and Changed points, then open **Show history** in the Brief tab.

## Project docs
Specs: [docs/README.md](docs/README.md) · Architecture: [architecture.md](architecture.md) · Progress: [progress.md](progress.md)

## Disclosure
- AI model at runtime: Google Gemini (`AI_MODEL`).
- Libraries: Hono, jose, Firebase Web SDK 13.4.0, wrangler, vitest.
- Fonts: Newsreader, Hanken Grotesk, JetBrains Mono (Google Fonts, OFL), self-hosted.
- Design: screens generated with Google Stitch; landing and sign-in photos are Stitch-generated images.
- AI assistance: code and docs written with Claude Code (Anthropic).
