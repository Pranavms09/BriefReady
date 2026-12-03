// The only module with SQL. Every query uses bound parameters.

const ACTIVE = "created_at >= datetime('now', '-7 days')";

export function newReviewId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Returns the full review, or null if it does not exist, is expired or belongs to someone else.
export async function loadReview(db, id, uid) {
  const [review, points, questions, conflicts] = await db.batch([
    db.prepare(`SELECT id, request_text, brief, brief_edited, created_at FROM reviews
                WHERE id = ? AND user_id = ? AND ${ACTIVE}`).bind(id, uid),
    db.prepare(`SELECT id, category, field, value, label, quote, source, conflict_id FROM points
                WHERE review_id = ? ORDER BY id`).bind(id),
    db.prepare(`SELECT id, point_id, text, priority, answer FROM questions
                WHERE review_id = ? ORDER BY priority, id`).bind(id),
    db.prepare('SELECT id, quote_a, quote_b, question FROM conflicts WHERE review_id = ? ORDER BY id').bind(id),
  ]);
  const row = review.results[0];
  if (!row) return null;
  return {
    ...row,
    brief_edited: row.brief_edited === 1,
    points: points.results,
    questions: questions.results,
    conflicts: conflicts.results,
  };
}

export async function listReviews(db, uid) {
  const count = (table, where) => `(SELECT COUNT(*) FROM ${table} t WHERE t.review_id = r.id AND ${where})`;
  const { results } = await db.prepare(
    `SELECT r.id, substr(r.request_text, 1, 160) AS excerpt, r.created_at,
       ${count('points', "t.label = 'Confirmed'")} AS confirmed,
       ${count('points', "t.label = 'Unclear'")} AS unclear,
       ${count('points', "t.label = 'Missing'")} AS missing,
       ${count('points', "t.label = 'Needs review'")} AS needs_review,
       ${count('questions', 't.answer IS NULL')} AS open_questions
     FROM reviews r WHERE r.user_id = ? AND r.created_at >= datetime('now', '-7 days')
     ORDER BY r.created_at DESC LIMIT 100`,
  ).bind(uid).all();
  return results;
}

// Saves a new review and its children in one atomic batch.
export async function insertReview(db, { id, uid, requestText, brief, points, questions, conflicts }) {
  await db.batch([
    db.prepare('INSERT INTO reviews (id, user_id, request_text, brief) VALUES (?, ?, ?, ?)')
      .bind(id, uid, requestText, brief),
    ...points.map((p) => db.prepare(
      `INSERT INTO points (review_id, id, category, field, value, label, quote, source, conflict_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, p.id, p.category, p.field, p.value, p.label, p.quote, p.source, p.conflict_id)),
    ...questions.map((q) => db.prepare(
      'INSERT INTO questions (review_id, id, point_id, text, priority) VALUES (?, ?, ?, ?, ?)',
    ).bind(id, q.id, q.point_id, q.text, q.priority)),
    ...conflicts.map((c) => db.prepare(
      'INSERT INTO conflicts (review_id, id, quote_a, quote_b, question) VALUES (?, ?, ?, ?, ?)',
    ).bind(id, c.id, c.quote_a, c.quote_b, c.question)),
  ]);
}

// Statement builders, so routes can combine changes into one batch.
export const updatePointStmt = (db, reviewId, p) => db.prepare(
  'UPDATE points SET value = ?, label = ?, quote = ?, source = ? WHERE review_id = ? AND id = ?',
).bind(p.value, p.label, p.quote, p.source, reviewId, p.id);

export const insertPointStmt = (db, reviewId, p) => db.prepare(
  `INSERT INTO points (review_id, id, category, field, value, label, quote, source)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
).bind(reviewId, p.id, p.category, p.field, p.value, p.label, p.quote, p.source);

// Resolving a conflict unlocks its points and removes it.
export const unlinkConflictStmt = (db, reviewId, conflictId) => db.prepare(
  'UPDATE points SET conflict_id = NULL WHERE review_id = ? AND conflict_id = ?',
).bind(reviewId, conflictId);

export const deleteConflictStmt = (db, reviewId, conflictId) => db.prepare(
  'DELETE FROM conflicts WHERE review_id = ? AND id = ?',
).bind(reviewId, conflictId);

export const answerQuestionStmt = (db, reviewId, questionId, answer) => db.prepare(
  'UPDATE questions SET answer = ? WHERE review_id = ? AND id = ?',
).bind(answer, reviewId, questionId);

export const setBriefStmt = (db, reviewId, brief, edited) => db.prepare(
  'UPDATE reviews SET brief = ?, brief_edited = ? WHERE id = ?',
).bind(brief, edited ? 1 : 0, reviewId);

export async function deleteReview(db, id, uid) {
  const { meta } = await db.prepare('DELETE FROM reviews WHERE id = ? AND user_id = ?').bind(id, uid).run();
  return meta.changes > 0;
}

export async function deleteExpired(db) {
  await db.prepare("DELETE FROM reviews WHERE created_at < datetime('now', '-7 days')").run();
}
