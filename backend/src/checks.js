// Pure functions: validate input and AI output, verify quotes, build the brief.

export const MIN_CHARS = 20;
export const MAX_CHARS = 5000;
export const MAX_QUESTIONS = 8;
export const TBC = 'To be confirmed';

export const CATEGORIES = ['goal', 'deliverable', 'feature', 'constraint', 'date', 'responsibility'];
const AI_LABELS = ['Confirmed', 'Unclear', 'Missing'];

// PRD §6: always checked. The AI is told to use these exact field names.
export const STANDARD_FIELDS = [
  ['Goal', 'goal'],
  ['Pages/screens', 'deliverable'],
  ['Features', 'feature'],
  ['Content provider', 'responsibility'],
  ['Design preference', 'constraint'],
  ['Deadline', 'date'],
  ['Budget', 'constraint'],
  ['Definition of done', 'goal'],
];

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const sameField = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function validateRequestText(text) {
  if (typeof text !== 'string') return "Paste the client's request as text.";
  const length = text.trim().length;
  if (length < MIN_CHARS) return `Paste at least ${MIN_CHARS} characters.`;
  if (length > MAX_CHARS) return `Keep the request under ${MAX_CHARS} characters.`;
  return null;
}

// Pasted email text can hold \r\n and non-breaking spaces. The AI copies them back as \n and plain spaces,
// so an exact quote would not match. Clean them once, before analysis and storage.
export function normalizeRequestText(text) {
  const unixLines = text.replace(/\r\n?/g, '\n');
  const plainSpaces = unixLines.replace(/[  -   　]/g, ' ');
  return plainSpaces.trim();
}

// Returns the parsed object, or null if the shape or labels are wrong.
export function parseAiOutput(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || !Array.isArray(data.points) || !Array.isArray(data.questions) || !Array.isArray(data.conflicts)) {
    return null;
  }
  const pointOk = (p) =>
    p && CATEGORIES.includes(p.category) && isText(p.field) && typeof p.value === 'string' &&
    AI_LABELS.includes(p.label) && (p.quote === null || p.quote === undefined || typeof p.quote === 'string');
  const questionOk = (q) =>
    q && isText(q.text) && Number.isInteger(q.priority) &&
    (q.point === null || q.point === undefined || Number.isInteger(q.point));
  const conflictOk = (c) => c && typeof c.quote_a === 'string' && typeof c.quote_b === 'string' && isText(c.question);
  if (!data.points.every(pointOk) || !data.questions.every(questionOk) || !data.conflicts.every(conflictOk)) {
    return null;
  }
  return data;
}

// Turns parsed AI output into checked points, questions and conflicts.
export function checkReview(requestText, ai) {
  const points = ai.points.map((p, i) => {
    const point = {
      id: i + 1,
      category: p.category,
      field: p.field.trim(),
      value: p.value.trim(),
      label: p.label,
      quote: p.quote ?? null,
      source: 'request',
    };
    if (point.label === 'Missing') {
      point.value = TBC;
      point.quote = null;
    } else if (!isText(point.quote) || !requestText.includes(point.quote)) {
      point.label = 'Needs review';
    }
    return point;
  });

  for (const [field, category] of STANDARD_FIELDS) {
    if (!points.some((p) => sameField(p.field, field))) {
      points.push({
        id: points.length + 1, category, field, value: TBC, label: 'Missing', quote: null, source: 'request',
      });
    }
  }

  const aiPointCount = ai.points.length;
  // Answering a question confirms its point, so never link one to an already Confirmed fact.
  const linkable = (n) => Number.isInteger(n) && n >= 1 && n <= aiPointCount && points[n - 1].label !== 'Confirmed';
  const questions = ai.questions
    .map((q) => ({
      point_id: linkable(q.point) ? q.point : null,
      text: q.text.trim(),
      priority: q.priority,
    }))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => ({ id: i + 1, ...q, answer: null }));

  const conflicts = ai.conflicts
    .filter((c) => isText(c.quote_a) && isText(c.quote_b) &&
      requestText.includes(c.quote_a) && requestText.includes(c.quote_b))
    .map((c, i) => ({ id: i + 1, quote_a: c.quote_a, quote_b: c.quote_b, question: c.question.trim() }));

  return { points, questions, conflicts };
}

export function checklist(points) {
  return points
    .filter((p) => p.label === 'Confirmed' && (p.category === 'deliverable' || p.category === 'feature'))
    .map((p) => p.value);
}

const shown = (p) => (p.label === 'Confirmed' ? p.value : TBC);

// TRD §8: built from points by code, never written by the AI.
export function buildBrief(points) {
  const lines = ['PROJECT BRIEF', ''];
  for (const [field] of STANDARD_FIELDS) {
    const confirmed = points.filter((p) => sameField(p.field, field) && p.label === 'Confirmed');
    lines.push(`${field}: ${confirmed.length ? confirmed.map((p) => p.value).join('; ') : TBC}`);
  }
  const others = points.filter((p) => !STANDARD_FIELDS.some(([field]) => sameField(p.field, field)));
  if (others.length) {
    lines.push('', 'Other points:');
    for (const p of others) lines.push(`- ${p.field}: ${shown(p)}`);
  }
  const items = checklist(points);
  lines.push('', 'Checklist:');
  lines.push(...(items.length ? items.map((v) => `[ ] ${v}`) : ['(nothing confirmed yet)']));
  return lines.join('\n');
}
