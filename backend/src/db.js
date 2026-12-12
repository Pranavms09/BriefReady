// The only module with SQL. Every query uses bound parameters.

const ACTIVE = "created_at >= datetime('now', '-7 days')";

// URL-safe random id: 16 bytes for a review, 32 for a client link token.
export function newReviewId(size = 16) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Only this hash of a client link token is stored, so a database leak does not expose live links.
export async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Returns the full review, or null if it does not exist, is expired or belongs to someone else.
export async function loadReview(db, id, uid) {
  const [review, points, questions, conflicts] = await db.batch([
    db.prepare(`SELECT id, request_text, brief, brief_edited, created_at, new_answers, language, script, brief_lang,
                CASE WHEN share_expires_at > datetime('now') THEN share_expires_at END AS share_expires_at FROM reviews
                WHERE id = ? AND user_id = ? AND ${ACTIVE}`).bind(id, uid),
    db.prepare(`SELECT id, category, field, value, label, quote, source, conflict_id, change, old_quote, summary FROM points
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
  const label = (name) => count('points', `t.label = '${name}' AND t.change IS NOT 'removed'`);
  const { results } = await db.prepare(
    `SELECT r.id, substr(r.request_text, 1, 160) AS excerpt, r.created_at,
       ${label('Confirmed')} AS confirmed,
       ${label('Unclear')} AS unclear,
       ${label('Missing')} AS missing,
       ${label('Needs review')} AS needs_review,
       ${count('questions', 't.answer IS NULL')} AS open_questions,
       ${count('conflicts', '1')} AS conflicts,
       r.new_answers
     FROM reviews r WHERE r.user_id = ? AND r.created_at >= datetime('now', '-7 days')
     ORDER BY r.created_at DESC LIMIT 100`,
  ).bind(uid).all();
  return results;
}

const childStmts = (db, id, { points, questions, conflicts }) => [
  ...points.map((p) => insertPointStmt(db, id, p)),
  ...questions.map((q) => db.prepare(
    'INSERT INTO questions (review_id, id, point_id, text, priority, answer) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(id, q.id, q.point_id, q.text, q.priority, q.answer ?? null)),
  ...conflicts.map((c) => db.prepare(
    'INSERT INTO conflicts (review_id, id, quote_a, quote_b, question) VALUES (?, ?, ?, ?, ?)',
  ).bind(id, c.id, c.quote_a, c.quote_b, c.question)),
];

// Saves a new review, its children and brief version 1 in one atomic batch.
export async function insertReview(db, { id, uid, requestText, language, script, brief, ...children }) {
  await db.batch([
    db.prepare('INSERT INTO reviews (id, user_id, request_text, language, script, brief) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, uid, requestText, language, script, brief),
    ...childStmts(db, id, children),
    ...addVersionStmts(db, id, brief, 'Analysed'),
  ]);
}

// Change Tracking: the revised request and its compared points replace the old children.
export const reviseStmts = (db, id, { requestText, language, script }, children) => [
  ...['points', 'questions', 'conflicts'].map((table) => db.prepare(`DELETE FROM ${table} WHERE review_id = ?`).bind(id)),
  db.prepare('UPDATE reviews SET request_text = ?, language = ?, script = ? WHERE id = ?').bind(requestText, language, script, id),
  ...childStmts(db, id, children),
];

const KEEP_VERSIONS = 20;

// Saves a brief as the next version and drops the oldest past KEEP_VERSIONS.
export const addVersionStmts = (db, reviewId, brief, reason) => [
  db.prepare(
    `INSERT INTO brief_versions (review_id, id, brief, reason)
     SELECT ?, COALESCE(MAX(id), 0) + 1, ?, ? FROM brief_versions WHERE review_id = ?`,
  ).bind(reviewId, brief, reason, reviewId),
  db.prepare(
    `DELETE FROM brief_versions WHERE review_id = ?
     AND id <= (SELECT MAX(id) - ${KEEP_VERSIONS} FROM brief_versions WHERE review_id = ?)`,
  ).bind(reviewId, reviewId),
];

export async function listVersions(db, reviewId) {
  const { results } = await db.prepare(
    'SELECT id, brief, reason, created_at FROM brief_versions WHERE review_id = ? ORDER BY id DESC',
  ).bind(reviewId).all();
  return results;
}

// Statement builders, so routes can combine changes into one batch.
export const updatePointStmt = (db, reviewId, p) => db.prepare(
  'UPDATE points SET value = ?, label = ?, quote = ?, source = ?, summary = ? WHERE review_id = ? AND id = ?',
).bind(p.value, p.label, p.quote, p.source, p.summary ?? null, reviewId, p.id);

export const insertPointStmt = (db, reviewId, p) => db.prepare(
  `INSERT INTO points (review_id, id, category, field, value, label, quote, source, conflict_id, change, old_quote, summary)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
).bind(reviewId, p.id, p.category, p.field, p.value, p.label, p.quote, p.source, p.conflict_id ?? null, p.change ?? null, p.old_quote ?? null, p.summary ?? null);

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

export const setBriefLangStmt = (db, reviewId, lang) => db.prepare(
  'UPDATE reviews SET brief_lang = ? WHERE id = ?',
).bind(lang, reviewId);

// Client Answer Link: one live link per review. A new link replaces the old one.
export const setShareStmt = (db, reviewId, tokenHash) => db.prepare(
  "UPDATE reviews SET share_token_hash = ?, share_expires_at = datetime('now', '+7 days') WHERE id = ?",
).bind(tokenHash, reviewId);

export const clearShareStmt = (db, reviewId) => db.prepare(
  'UPDATE reviews SET share_token_hash = NULL, share_expires_at = NULL WHERE id = ?',
).bind(reviewId);

// The owner's uid for a live link, or null if the link is unknown, turned off or expired.
export async function findShared(db, tokenHash) {
  const row = await db.prepare(
    `SELECT id, user_id FROM reviews
     WHERE share_token_hash = ? AND share_expires_at > datetime('now') AND ${ACTIVE}`,
  ).bind(tokenHash).first();
  return row ?? null;
}

export const addNewAnswerStmt = (db, reviewId) => db.prepare(
  'UPDATE reviews SET new_answers = new_answers + 1 WHERE id = ?',
).bind(reviewId);

export const clearNewAnswersStmt = (db, reviewId) => db.prepare(
  'UPDATE reviews SET new_answers = 0 WHERE id = ?',
).bind(reviewId);

export async function deleteReview(db, id, uid) {
  const { meta } = await db.prepare('DELETE FROM reviews WHERE id = ? AND user_id = ?').bind(id, uid).run();
  return meta.changes > 0;
}

export async function deleteExpired(db) {
  await db.prepare("DELETE FROM reviews WHERE created_at < datetime('now', '-7 days')").run();
}
