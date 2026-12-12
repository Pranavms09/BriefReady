import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { generate, AiError } from './ai.js';
import { verifyIdToken } from './auth.js';
import {
  validateRequestText, normalizeRequestText, detectLanguage, BRIEF_LANGS, parseAiOutput, checkReview, compareRevision, buildBrief, checklist, typedLabel, triesToInstruct, insideInstruction,
} from './checks.js';
import * as db from './db.js';

const MAX_VALUE = 500;
const MAX_ANSWER = 2000;
const MAX_BRIEF = 20_000;
const RETRY_DELAY_MS = 1000;

export const app = new Hono();

app.use('*', secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'self'"] },
  referrerPolicy: 'no-referrer',
}));

app.onError((err, c) => {
  // Never log request bodies: they may hold client data.
  console.error('Unhandled error:', err.name, err.message);
  return c.json({ error: 'Something went wrong. Please try again.' }, 500);
});
app.notFound(async (c) => {
  if (c.req.path.startsWith('/api/') || !c.env.ASSETS) return c.json({ error: 'Not found.' }, 404);
  const page = await c.env.ASSETS.fetch(new URL('/404', c.req.url));
  return new Response(page.body, { status: 404, headers: page.headers });
});

app.get('/health', (c) => c.json({ ok: true }));

// Firebase web config is public by design; it identifies the project, it is not a secret.
app.get('/api/config', (c) => c.json({
  firebase: {
    apiKey: c.env.FIREBASE_API_KEY,
    authDomain: c.env.FIREBASE_AUTH_DOMAIN,
    projectId: c.env.FIREBASE_PROJECT_ID,
    appId: c.env.FIREBASE_APP_ID,
  },
}));

const limitBody = bodyLimit({
  maxSize: 32 * 1024,
  onError: (c) => c.json({ error: 'Request too large.' }, 413),
});

const api = new Hono();

api.use('*', limitBody);

api.use('*', async (c, next) => {
  const match = /^Bearer (\S+)$/.exec(c.req.header('Authorization') ?? '');
  if (!match) return c.json({ error: 'Please sign in.' }, 401);
  try {
    c.set('uid', await verifyIdToken(match[1], c.env.FIREBASE_PROJECT_ID));
  } catch {
    return c.json({ error: 'Your session has expired. Please sign in again.' }, 401);
  }
  await next();
});

const readBody = async (c) => {
  const body = await c.req.json().catch(() => null);
  return body && typeof body === 'object' ? body : {};
};

// verify: the point sits in text that tries to instruct the AI, so the user must check it.
const verify = (requestText, p) =>
  insideInstruction(requestText, p) || (p.source === 'client_reply' && triesToInstruct(p.quote ?? ''));

const present = (review) => ({
  ...review,
  points: review.points.map((p) => ({ ...p, verify: verify(review.request_text, p) })),
  brief_stale: review.brief_edited && review.brief !== buildBrief(review.points, review.brief_lang),
  checklist: checklist(review.points, review.brief_lang),
});

const notFound = (c) => c.json({ error: 'Review not found.' }, 404);

// Sets the brief, and saves it as a new version when the text changed.
function briefStmts(env, review, brief, edited, reason) {
  const statements = [db.setBriefStmt(env.DB, review.id, brief, edited)];
  if (brief !== review.brief) statements.push(...db.addVersionStmts(env.DB, review.id, brief, reason));
  return statements;
}

// Adds a brief rebuild to the changes unless the user has edited the brief (TRD §9).
function withBrief(env, review, statements, reason) {
  if (!review.brief_edited) statements.push(...briefStmts(env, review, buildBrief(review.points, review.brief_lang), false, reason));
  return statements;
}

async function saveChanges(c, review, statements, reason) {
  await c.env.DB.batch(withBrief(c.env, review, statements, reason));
  return c.json(present(await db.loadReview(c.env.DB, review.id, c.get('uid'))));
}

const readAnswer = async (c) => {
  const { answer } = await readBody(c);
  const text = typeof answer === 'string' ? answer.trim() : '';
  return text && text.length <= MAX_ANSWER ? text : null;
};

// Records a client answer and updates its point. Undecided or instructing text stays Unclear.
// keepConfirmed (client link): a Confirmed point is never overwritten; the answer is still stored for the user.
function applyAnswer(env, review, question, answer, { keepConfirmed = false } = {}) {
  const statements = [db.answerQuestionStmt(env.DB, review.id, question.id, answer)];
  question.answer = answer;
  const point = review.points.find((p) => p.id === question.point_id);
  if (point && !(keepConfirmed && point.label === 'Confirmed')) {
    Object.assign(point, { value: answer, label: typedLabel(answer), quote: answer, summary: null, source: 'client_reply' });
    statements.push(db.updatePointStmt(env.DB, review.id, point));
  }
  return statements;
}

// Calls the AI and parses its reply. Retries once, after a pause, only for temporary failures.
// Logs only the failure type and status: never the request text or the API key.
async function analyse(requestText, env, detected) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let failure;
    try {
      const ai = parseAiOutput(await generate(requestText, env, detected));
      if (ai) return ai;
      failure = new AiError('bad_output');
    } catch (err) {
      if (!(err instanceof AiError)) throw err;
      failure = err;
    }
    const { kind, status, reason, temporary } = failure;
    console.error('AI call failed', JSON.stringify({ attempt, kind, status, reason, temporary }));
    if (!temporary) return null;
    if (attempt === 1) await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }
  return null;
}

const loadOwned = (c) => db.loadReview(c.env.DB, c.req.param('id'), c.get('uid'));

// A project detail: a Confirmed point, or an Unclear point outside the Goal.
// An Unclear Goal alone is how the AI reads gibberish ("qwerty asdfgh"), so it is not enough.
function isDetail(p) {
  if (p.label === 'Confirmed') {
    return true;
  }
  return p.label === 'Unclear' && p.field.toLowerCase() !== 'goal';
}

api.post('/analyse', async (c) => {
  const uid = c.get('uid');
  const body = await readBody(c);
  const error = validateRequestText(body.text);
  if (error) return c.json({ error }, 400);

  const { success } = await c.env.ANALYSE_LIMITER.limit({ key: uid });
  if (!success) return c.json({ error: 'Too many analyses. Wait a minute and try again.' }, 429);

  const requestText = normalizeRequestText(body.text);
  const detected = detectLanguage(requestText);
  const ai = await analyse(requestText, c.env, detected);
  if (!ai) return c.json({ error: 'Analysis failed. Your text is still here. Try again.' }, 502);

  const checked = checkReview(requestText, ai);
  // No project details in the text, so no review is made.
  const hasDetails = checked.points.some(isDetail);
  if (!hasDetails) {
    return c.json({ error: "No project details found in this text. Paste the client's request, with what they need." }, 422);
  }
  const id = db.newReviewId();
  await db.insertReview(c.env.DB, { id, uid, requestText, ...detected, brief: buildBrief(checked.points), ...checked });
  return c.json(present(await db.loadReview(c.env.DB, id, uid)), 201);
});

api.get('/reviews', async (c) => c.json({ reviews: await db.listReviews(c.env.DB, c.get('uid')) }));

api.get('/reviews/:id', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  // The response still carries the count, so the page can say how many answers arrived.
  if (review.new_answers > 0) await db.clearNewAnswersStmt(c.env.DB, review.id).run();
  return c.json(present(review));
});

api.patch('/reviews/:id/points/:pid', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const point = review.points.find((p) => String(p.id) === c.req.param('pid'));
  if (!point) return c.json({ error: 'Point not found.' }, 404);
  if (point.conflict_id !== null) return c.json({ error: 'Resolve the conflict first.' }, 409);

  const body = await readBody(c);
  if (typeof body.value === 'string') {
    const value = body.value.trim();
    if (!value || value.length > MAX_VALUE) return c.json({ error: `Value must be 1 to ${MAX_VALUE} characters.` }, 400);
    Object.assign(point, { value, label: typedLabel(value), quote: null, summary: null, source: 'user_edit' });
  } else if (body.label === 'Unclear') {
    point.label = 'Unclear';
  } else {
    return c.json({ error: 'Send a new value, or label "Unclear".' }, 400);
  }
  return saveChanges(c, review, [db.updatePointStmt(c.env.DB, review.id, point)], `${point.field} edited`);
});

api.post('/reviews/:id/questions/:qid/answer', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const question = review.questions.find((q) => String(q.id) === c.req.param('qid'));
  if (!question) return c.json({ error: 'Question not found.' }, 404);

  const answer = await readAnswer(c);
  if (!answer) return c.json({ error: `Answer must be 1 to ${MAX_ANSWER} characters.` }, 400);

  const point = review.points.find((p) => p.id === question.point_id);
  if (point?.conflict_id) return c.json({ error: 'Resolve the conflict first.' }, 409);
  return saveChanges(c, review, applyAnswer(c.env, review, question, answer), 'Answer saved');
});

// The client's decision becomes one new point. The conflict is removed and its points are unlocked,
// still Unclear, so the user confirms or changes each one.
api.post('/reviews/:id/conflicts/:cid/resolve', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const conflict = review.conflicts.find((x) => String(x.id) === c.req.param('cid'));
  if (!conflict) return c.json({ error: 'Conflict not found.' }, 404);

  const answer = await readAnswer(c);
  if (!answer) return c.json({ error: `Decision must be 1 to ${MAX_ANSWER} characters.` }, 400);

  const linked = review.points.filter((p) => p.conflict_id === conflict.id);
  const decision = {
    id: Math.max(0, ...review.points.map((p) => p.id)) + 1,
    category: linked[0]?.category ?? 'constraint',
    field: linked[0]?.field ?? 'Decision',
    value: answer,
    label: typedLabel(answer),
    quote: answer,
    source: 'client_reply',
    conflict_id: null,
  };
  for (const p of linked) p.conflict_id = null;
  review.points.push(decision);
  review.conflicts = review.conflicts.filter((x) => x.id !== conflict.id);
  return saveChanges(c, review, [
    db.insertPointStmt(c.env.DB, review.id, decision),
    db.unlinkConflictStmt(c.env.DB, review.id, conflict.id),
    db.deleteConflictStmt(c.env.DB, review.id, conflict.id),
  ], 'Conflict resolved');
});

api.put('/reviews/:id/brief', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const { brief } = await readBody(c);
  if (typeof brief !== 'string' || brief.length > MAX_BRIEF) {
    return c.json({ error: `Brief must be text under ${MAX_BRIEF} characters.` }, 400);
  }
  await c.env.DB.batch(briefStmts(c.env, review, brief, true, 'Edited by you'));
  return c.json(present(await loadOwned(c)));
});

api.post('/reviews/:id/brief/rebuild', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  await c.env.DB.batch(briefStmts(c.env, review, buildBrief(review.points, review.brief_lang), false, 'Rebuilt from points'));
  return c.json(present(await loadOwned(c)));
});

// The brief is rebuilt in the chosen language, unless the user has edited it.
api.put('/reviews/:id/brief-language', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const { lang } = await readBody(c);
  if (!BRIEF_LANGS.includes(lang)) return c.json({ error: `Brief language must be one of: ${BRIEF_LANGS.join(', ')}.` }, 400);
  review.brief_lang = lang;
  return saveChanges(c, review, [db.setBriefLangStmt(c.env.DB, review.id, lang)], 'Language changed');
});

api.get('/reviews/:id/versions', async (c) => {
  const review = await loadOwned(c);
  return review ? c.json({ versions: await db.listVersions(c.env.DB, review.id) }) : notFound(c);
});

// Restores an older brief text. Points stay as they are; the brief counts as edited unless it matches them.
api.post('/reviews/:id/versions/:vid/restore', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const version = (await db.listVersions(c.env.DB, review.id)).find((v) => String(v.id) === c.req.param('vid'));
  if (!version) return c.json({ error: 'Version not found.' }, 404);
  const edited = version.brief !== buildBrief(review.points, review.brief_lang);
  await c.env.DB.batch(briefStmts(c.env, review, version.brief, edited, `Restored version ${version.id}`));
  return c.json(present(await loadOwned(c)));
});

// Change Tracking: a revised client request is checked like a new one, then compared with the current points.
api.post('/reviews/:id/revise', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const body = await readBody(c);
  const error = validateRequestText(body.text);
  if (error) return c.json({ error }, 400);

  const { success } = await c.env.ANALYSE_LIMITER.limit({ key: c.get('uid') });
  if (!success) return c.json({ error: 'Too many analyses. Wait a minute and try again.' }, 429);

  const requestText = normalizeRequestText(body.text);
  if (requestText === review.request_text) return c.json({ error: 'This is the same text as the current request.' }, 400);
  const detected = detectLanguage(requestText);
  const ai = await analyse(requestText, c.env, detected);
  if (!ai) return c.json({ error: 'Analysis failed. Your text is still here. Try again.' }, 502);

  const revised = compareRevision(review.request_text, review, checkReview(requestText, ai), requestText);
  review.points = revised.points;
  return saveChanges(c, review, db.reviseStmts(c.env.DB, review.id, { requestText, ...detected }, revised), 'Request revised');
});

// Client Answer Link. The token is returned once; only its hash is stored.
api.post('/reviews/:id/share', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const token = db.newReviewId(32);
  await db.setShareStmt(c.env.DB, review.id, await db.hashToken(token)).run();
  return c.json({ ...present(await loadOwned(c)), share_token: token });
});

api.delete('/reviews/:id/share', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  await db.clearShareStmt(c.env.DB, review.id).run();
  return c.json(present(await loadOwned(c)));
});

api.delete('/reviews/:id', async (c) => {
  const deleted = await db.deleteReview(c.env.DB, c.req.param('id'), c.get('uid'));
  return deleted ? c.json({ ok: true }) : notFound(c);
});

// Public, no account: the client sees only open questions and can only answer them.
const client = new Hono();

client.use('*', limitBody);

client.use('/:token/*', async (c, next) => {
  const shared = await db.findShared(c.env.DB, await db.hashToken(c.req.param('token')));
  const review = shared && await db.loadReview(c.env.DB, shared.id, shared.user_id);
  if (!review) return c.json({ error: 'This link has expired or was turned off.' }, 404);
  c.set('review', review);
  await next();
});

// Open: not yet answered and not locked by a conflict the user must resolve first.
const openQuestions = (review) => review.questions
  .filter((q) => q.answer === null && !review.points.find((p) => p.id === q.point_id)?.conflict_id)
  .map((q) => ({ id: q.id, text: q.text }));

client.get('/:token/questions', (c) => c.json({ questions: openQuestions(c.get('review')) }));

client.post('/:token/questions/:qid/answer', async (c) => {
  const review = c.get('review');
  const question = openQuestions(review).find((q) => String(q.id) === c.req.param('qid'));
  if (!question) return c.json({ error: 'This question is already answered or closed.' }, 409);

  const answer = await readAnswer(c);
  if (!answer) return c.json({ error: `Answer must be 1 to ${MAX_ANSWER} characters.` }, 400);

  const { success } = await c.env.ANALYSE_LIMITER.limit({ key: `client:${review.id}` });
  if (!success) return c.json({ error: 'Too many answers. Wait a minute and try again.' }, 429);

  const statements = applyAnswer(c.env, review, review.questions.find((q) => q.id === question.id), answer, { keepConfirmed: true });
  statements.push(db.addNewAnswerStmt(c.env.DB, review.id));
  await c.env.DB.batch(withBrief(c.env, review, statements, 'Client answer'));
  return c.json({ questions: openQuestions(review) });
});

// Registered before /api so the sign-in check never runs for client links.
app.route('/api/client', client);
app.route('/api', api);

export default {
  fetch: app.fetch,
  scheduled(_event, env, ctx) {
    ctx.waitUntil(db.deleteExpired(env.DB));
  },
};
