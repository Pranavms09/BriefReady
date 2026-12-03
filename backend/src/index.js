import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { generate, AiError } from './ai.js';
import { verifyIdToken } from './auth.js';
import {
  validateRequestText, normalizeRequestText, parseAiOutput, checkReview, buildBrief, isUndecided, insideInstruction,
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

const api = new Hono();

api.use('*', bodyLimit({
  maxSize: 32 * 1024,
  onError: (c) => c.json({ error: 'Request too large.' }, 413),
}));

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
const present = (review) => ({
  ...review,
  points: review.points.map((p) => ({ ...p, verify: insideInstruction(review.request_text, p) })),
  brief_stale: review.brief_edited && review.brief !== buildBrief(review.points),
});

const notFound = (c) => c.json({ error: 'Review not found.' }, 404);

// Saves changed rows; rebuilds the brief too unless the user has edited it (TRD §9).
async function saveChanges(c, review, statements) {
  if (!review.brief_edited) statements.push(db.setBriefStmt(c.env.DB, review.id, buildBrief(review.points), false));
  await c.env.DB.batch(statements);
  return c.json(present(await db.loadReview(c.env.DB, review.id, c.get('uid'))));
}

// Calls the AI and parses its reply. Retries once, after a pause, only for temporary failures.
// Logs only the failure type and status: never the request text or the API key.
async function analyse(requestText, env) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let failure;
    try {
      const ai = parseAiOutput(await generate(requestText, env));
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

api.post('/analyse', async (c) => {
  const uid = c.get('uid');
  const body = await readBody(c);
  const error = validateRequestText(body.text);
  if (error) return c.json({ error }, 400);

  const { success } = await c.env.ANALYSE_LIMITER.limit({ key: uid });
  if (!success) return c.json({ error: 'Too many analyses. Wait a minute and try again.' }, 429);

  const requestText = normalizeRequestText(body.text);
  const ai = await analyse(requestText, c.env);
  if (!ai) return c.json({ error: 'Analysis failed. Your text is still here. Try again.' }, 502);

  const checked = checkReview(requestText, ai);
  const id = db.newReviewId();
  await db.insertReview(c.env.DB, { id, uid, requestText, brief: buildBrief(checked.points), ...checked });
  return c.json(present(await db.loadReview(c.env.DB, id, uid)), 201);
});

api.get('/reviews', async (c) => c.json({ reviews: await db.listReviews(c.env.DB, c.get('uid')) }));

api.get('/reviews/:id', async (c) => {
  const review = await loadOwned(c);
  return review ? c.json(present(review)) : notFound(c);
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
    const label = isUndecided(value) ? 'Unclear' : 'Confirmed';
    Object.assign(point, { value, label, quote: null, source: 'user_edit' });
  } else if (body.label === 'Unclear') {
    point.label = 'Unclear';
  } else {
    return c.json({ error: 'Send a new value, or label "Unclear".' }, 400);
  }
  return saveChanges(c, review, [db.updatePointStmt(c.env.DB, review.id, point)]);
});

api.post('/reviews/:id/questions/:qid/answer', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const question = review.questions.find((q) => String(q.id) === c.req.param('qid'));
  if (!question) return c.json({ error: 'Question not found.' }, 404);

  const body = await readBody(c);
  const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
  if (!answer || answer.length > MAX_ANSWER) return c.json({ error: `Answer must be 1 to ${MAX_ANSWER} characters.` }, 400);

  const point = review.points.find((p) => p.id === question.point_id);
  if (point?.conflict_id) return c.json({ error: 'Resolve the conflict first.' }, 409);
  const statements = [db.answerQuestionStmt(c.env.DB, review.id, question.id, answer)];
  if (point) {
    const label = isUndecided(answer) ? 'Unclear' : 'Confirmed';
    Object.assign(point, { value: answer, label, quote: answer, source: 'client_reply' });
    statements.push(db.updatePointStmt(c.env.DB, review.id, point));
  }
  return saveChanges(c, review, statements);
});

// The client's decision becomes one new point. The conflict is removed and its points are unlocked,
// still Unclear, so the user confirms or changes each one.
api.post('/reviews/:id/conflicts/:cid/resolve', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const conflict = review.conflicts.find((x) => String(x.id) === c.req.param('cid'));
  if (!conflict) return c.json({ error: 'Conflict not found.' }, 404);

  const body = await readBody(c);
  const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
  if (!answer || answer.length > MAX_ANSWER) return c.json({ error: `Decision must be 1 to ${MAX_ANSWER} characters.` }, 400);

  const linked = review.points.filter((p) => p.conflict_id === conflict.id);
  const decision = {
    id: Math.max(0, ...review.points.map((p) => p.id)) + 1,
    category: linked[0]?.category ?? 'constraint',
    field: linked[0]?.field ?? 'Decision',
    value: answer,
    label: isUndecided(answer) ? 'Unclear' : 'Confirmed',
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
  ]);
});

api.put('/reviews/:id/brief', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  const { brief } = await readBody(c);
  if (typeof brief !== 'string' || brief.length > MAX_BRIEF) {
    return c.json({ error: `Brief must be text under ${MAX_BRIEF} characters.` }, 400);
  }
  await db.setBriefStmt(c.env.DB, review.id, brief, true).run();
  return c.json(present(await loadOwned(c)));
});

api.post('/reviews/:id/brief/rebuild', async (c) => {
  const review = await loadOwned(c);
  if (!review) return notFound(c);
  await db.setBriefStmt(c.env.DB, review.id, buildBrief(review.points), false).run();
  return c.json(present(await loadOwned(c)));
});

api.delete('/reviews/:id', async (c) => {
  const deleted = await db.deleteReview(c.env.DB, c.req.param('id'), c.get('uid'));
  return deleted ? c.json({ ok: true }) : notFound(c);
});

app.route('/api', api);

export default {
  fetch: app.fetch,
  scheduled(_event, env, ctx) {
    ctx.waitUntil(db.deleteExpired(env.DB));
  },
};
