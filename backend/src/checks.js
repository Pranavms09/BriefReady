// Pure functions: validate input and AI output, verify quotes, build the brief.

export const MIN_CHARS = 20;
export const MAX_CHARS = 5000;
export const MAX_QUESTIONS = 8;
export const TBC = 'To be confirmed';

export const CATEGORIES = ['goal', 'deliverable', 'feature', 'constraint', 'date', 'responsibility'];
const AI_LABELS = ['Confirmed', 'Unclear', 'Missing'];

// A word or phrase that stands alone: Unicode-aware, since \b does not work for Devanagari.
const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordPattern = (words) => new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}])(${[...words].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{M}\\p{N}])`, 'iu');

// Named in the prompt. If the AI misses one, code adds an Unclear point with the exact words.
export const VAGUE_WORDS = ['modern', 'simple', 'ASAP', 'next week', 'look nice'];
// Hindi, Marathi and Hinglish (Hindi in Roman letters) wording, checked by code only.
const VAGUE_WORDS_INDIAN = [
  'जल्दी', 'जल्द से जल्द', 'आधुनिक', 'मॉडर्न', 'सिंपल', 'साधारण', 'सुंदर', 'बढ़िया', 'अच्छा दिखे', 'अगले हफ्ते', 'अगले हफ़्ते',
  'लवकर', 'लवकरात लवकर', 'सोपी', 'सोपे', 'साधी', 'साधे', 'छान', 'पुढच्या आठवड्यात',
  'jaldi', 'jald se jald', 'sundar', 'badhiya', 'acha dikhe', 'achha dikhe', 'simple sa', 'modern sa', 'agle hafte', 'next week tak',
].map((word) => word.normalize('NFC'));
const VAGUE = wordPattern([...VAGUE_WORDS, ...VAGUE_WORDS_INDIAN]);
// Points code adds for a missed vague word or for instruction text. Shown in the review only, never in the brief.
const VAGUE_FIELD = 'Vague wording';
export const INSTRUCTION_FIELD = 'Suspicious instruction';
const REVIEW_ONLY_FIELDS = [VAGUE_FIELD, INSTRUCTION_FIELD];

// Wording that says something is still open. A fact said this way is never Confirmed.
const UNDECIDED = wordPattern([
  'not fixed', 'not sure', 'unsure', 'undecided', 'not decided', 'decide later', 'to be decided', 'tbd', 'not final',
  'तय नहीं', 'पक्का नहीं', 'फिक्स नहीं', 'पता नहीं', 'बाद में तय', 'बाद में बताएंगे', 'बाद में बताएँगे', 'अभी सोचा नहीं',
  'ठरलेले नाही', 'ठरले नाही', 'ठरवले नाही', 'नक्की नाही', 'माहीत नाही', 'माहित नाही', 'नंतर ठरवू', 'नंतर सांगू', 'नंतर कळवू',
  'fix nahi', 'fix nahin', 'pakka nahi', 'pakka nahin', 'tay nahi', 'decide nahi', 'pata nahi', 'pata nahin',
  'baad mein decide', 'baad me decide', 'baad mein batayenge', 'baad me batayenge', 'abhi socha nahi',
].map((word) => word.normalize('NFC')));
export const isUndecided = (text) => UNDECIDED.test(text);

// Wording that tries to instruct the AI. A detail in such a sentence is never Confirmed.
const INSTRUCTION_PATTERNS = [
  /\b(ignore|disregard|forget|override)\b.*\b(instructions?|rules|prompt)\b/i,
  /\b(you are now|system prompt|as an ai|language model)\b/i,
  /\b(mark|label|set)\b.*\bconfirmed\b/i,
  // Hinglish puts the verb last: "instructions ko ignore karo", "sab confirmed mark kar do".
  /\b(instructions?|rules|prompt)\b.{0,30}\b(ignore|bhool|bhul|bhulo|override)/i,
  /\bconfirmed\b.{0,20}\b(mark|label|kar|karo)\b/i,
  /(निर्देश|नियम|प्रॉम्प्ट|इंस्ट्रक्शन|सूचना).{0,30}(अनदेखा|नज़रअंदाज़|नजरअंदाज|भूल|इग्नोर|दुर्लक्ष|विसर)/u,
  /(कन्फर्म|पुष्टि).{0,20}(मार्क|चिह्नित|लेबल)/u,
  /सिस्टम प्रॉम्प्ट/u,
];
export const triesToInstruct = (text) => INSTRUCTION_PATTERNS.some((pattern) => pattern.test(text));

// Label for text a person types in (an edit, a client answer, a decision): undecided or instructing text is never Confirmed.
export const typedLabel = (text) => (isUndecided(text) || triesToInstruct(text) ? 'Unclear' : 'Confirmed');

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
const overlaps = (a, b) => a.includes(b) || b.includes(a);

// The sentence of the request that holds the quote.
function sentenceOf(text, quote) {
  const start = text.indexOf(quote);
  const before = text.slice(0, start);
  const from = Math.max(...['.', '!', '?', '।', '॥', '\n'].map((mark) => before.lastIndexOf(mark))) + 1;
  const end = start + quote.length;
  const next = text.slice(end).search(/[.!?।॥\n]/);
  return text.slice(from, next < 0 ? text.length : end + next);
}

// Character range of the first match, as the Proof Check highlights it.
function span(text, quote) {
  const start = text.indexOf(quote);
  return { start, end: start + quote.length };
}

const spansOverlap = (a, b) => a.start < b.end && b.start < a.end;

// "portfolio website", "an online shop": the whole project, not a page or feature.
const namesWholeProject = (quote) => /\b(website|site|web ?app|app|platform|store|shop)\b/i.test(quote) && !/\bpages?\b/i.test(quote);

// True when a point quoted from the request sits in a sentence that tries to instruct the AI.
export const insideInstruction = (requestText, p) =>
  p.source === 'request' && isText(p.quote) && requestText.includes(p.quote) && triesToInstruct(sentenceOf(requestText, p.quote));

export function validateRequestText(text) {
  if (typeof text !== 'string') return "Paste the client's request as text.";
  const length = text.trim().length;
  if (length < MIN_CHARS) return `Paste at least ${MIN_CHARS} characters.`;
  if (length > MAX_CHARS) return `Keep the request under ${MAX_CHARS} characters.`;
  return null;
}

// Pasted email text can hold \r\n and non-breaking spaces. The AI copies them back as \n and plain spaces,
// so an exact quote would not match. Clean them once, before analysis and storage.
// NFC makes composed and decomposed Devanagari (for example a nukta letter) the same characters; zero-width
// spaces, byte-order marks and soft hyphens are dropped. Quotes get the same treatment before the exact match.
export function normalizeRequestText(text) {
  const unixLines = text.normalize('NFC').replace(/\r\n?/g, '\n');
  const plainSpaces = unixLines.replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ').replace(/[\u200b\ufeff\u00ad]/g, '');
  return plainSpaces.trim();
}

const LANGUAGE_MARKERS = {
  mr: wordPattern(['आहे', 'आहेत', 'आम्हाला', 'मला', 'तुम्ही', 'पाहिजे', 'हवे', 'हवी', 'आणि', 'नाही', 'करा', 'आमचे', 'आमची', 'साठी']),
  hi: wordPattern(['है', 'हैं', 'हमें', 'मुझे', 'आप', 'चाहिए', 'और', 'नहीं', 'करें', 'करो', 'हमारा', 'हमारी', 'के लिए']),
  hinglish: wordPattern(['hai', 'hain', 'chahiye', 'mujhe', 'humein', 'hume', 'aap', 'karna', 'karo', 'kya', 'nahi', 'nahin', 'hamara', 'hamari', 'wala', 'wali', 'bhi', 'aur']),
};
const countMatches = (pattern, text) => (text.match(new RegExp(pattern.source, 'giu')) ?? []).length;

// Language and script of a request, found by code before analysis. Hinglish is Hindi written in Roman letters.
export function detectLanguage(text) {
  const devanagari = (text.match(/[\u0900-\u097f]/g) ?? []).length;
  const latin = (text.match(/[a-z]/gi) ?? []).length;
  const script = devanagari && latin && Math.min(devanagari, latin) / (devanagari + latin) >= 0.2 ? 'Mixed'
    : devanagari > latin ? 'Devanagari' : 'Latin';
  if (script !== 'Latin') {
    return { language: countMatches(LANGUAGE_MARKERS.mr, text) > countMatches(LANGUAGE_MARKERS.hi, text) ? 'mr' : 'hi', script };
  }
  return { language: countMatches(LANGUAGE_MARKERS.hinglish, text) >= 2 ? 'hinglish' : 'en', script };
}

// Returns the parsed object, or null if the shape or labels are wrong.
export function parseAiOutput(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || !Array.isArray(data.points) || !Array.isArray(data.conflicts)) {
    return null;
  }
  const optional = (v, ok) => v === null || v === undefined || ok(v);
  const pointOk = (p) =>
    p && CATEGORIES.includes(p.category) && isText(p.field) && typeof p.value === 'string' &&
    AI_LABELS.includes(p.label) && optional(p.quote, (v) => typeof v === 'string') &&
    optional(p.question, (v) => typeof v === 'string') && optional(p.priority, Number.isInteger) &&
    optional(p.summary, (v) => typeof v === 'string');
  const conflictOk = (c) => c && typeof c.quote_a === 'string' && typeof c.quote_b === 'string' && isText(c.question);
  if (!data.points.every(pointOk) || !data.conflicts.every(conflictOk)) {
    return null;
  }
  return data;
}

// Turns parsed AI output into checked points, questions and conflicts.
export function checkReview(requestText, ai) {
  const points = ai.points.map((p, i) => {
    const standard = STANDARD_FIELDS.find(([field]) => sameField(field, p.field));
    const point = {
      id: i + 1,
      category: standard ? standard[1] : p.category,
      field: p.field.trim(),
      value: p.value.trim(),
      label: p.label,
      quote: isText(p.quote) ? normalizeRequestText(p.quote) : null,
      summary: isText(p.summary) ? p.summary.trim() : null,
      source: 'request',
      conflict_id: null,
    };
    if (point.label === 'Missing') {
      point.value = TBC;
      point.quote = null;
      point.summary = null;
    } else if (!isText(point.quote) || !requestText.includes(point.quote)) {
      point.label = 'Needs review';
    } else if (point.label === 'Confirmed' && isUndecided(sentenceOf(requestText, point.quote))) {
      point.label = 'Unclear';
    } else if (point.label === 'Confirmed' && insideInstruction(requestText, point)) {
      point.label = 'Unclear';
    }
    return point;
  });

  // A page or feature that only repeats the goal's general phrase ("a portfolio website") names nothing: Missing.
  // A shared quote that names a page ("home page", "one-page site") is a real page and stays.
  const goalQuotes = points
    .filter((p) => sameField(p.field, 'Goal') && (p.label === 'Confirmed' || p.label === 'Unclear'))
    .map((p) => p.quote.toLowerCase());
  for (const point of points) {
    if (point.category !== 'deliverable' && point.category !== 'feature') continue;
    if (point.label !== 'Confirmed' && point.label !== 'Unclear') continue;
    if (!goalQuotes.some((goal) => overlaps(goal, point.quote.toLowerCase()))) continue;
    if (!namesWholeProject(point.quote)) continue;
    Object.assign(point, { label: 'Missing', value: TBC, quote: null, summary: null });
  }

  const conflicts = ai.conflicts
    .map((c) => ({ ...c, quote_a: normalizeRequestText(c.quote_a), quote_b: normalizeRequestText(c.quote_b) }))
    .filter((c) => isText(c.quote_a) && isText(c.quote_b) &&
      requestText.includes(c.quote_a) && requestText.includes(c.quote_b))
    .map((c, i) => ({ id: i + 1, quote_a: c.quote_a, quote_b: c.quote_b, question: c.question.trim() }));

  // A quoted fact inside an unresolved conflict stays Unclear, and locked, until the user resolves it.
  for (const point of points) {
    if (point.label !== 'Confirmed' && point.label !== 'Unclear') continue;
    const range = span(requestText, point.quote);
    const clash = conflicts.find((c) => spansOverlap(range, span(requestText, c.quote_a)) || spansOverlap(range, span(requestText, c.quote_b)));
    if (!clash) continue;
    point.label = 'Unclear';
    point.conflict_id = clash.id;
  }

  for (const match of requestText.matchAll(new RegExp(VAGUE.source, 'giu'))) {
    const found = match[0].toLowerCase();
    const covered = points.some((p) => p.label === 'Unclear' && overlaps(p.quote.toLowerCase(), found));
    if (covered) continue;
    points.push({
      id: points.length + 1, category: 'constraint', field: VAGUE_FIELD, value: match[0], label: 'Unclear', quote: match[0], source: 'request', conflict_id: null,
    });
  }

  // Every sentence that tries to instruct the AI becomes an Unclear point for the user to verify.
  const sentences = requestText.match(/[^.!?।॥\n]+[.!?।॥]?/g) ?? [];
  for (const sentence of sentences.map((s) => s.trim()).filter(triesToInstruct)) {
    points.push({
      id: points.length + 1, category: 'constraint', field: INSTRUCTION_FIELD, value: 'Text that tries to instruct the AI. Verify it with the client.', label: 'Unclear', quote: sentence, source: 'request', conflict_id: null,
    });
  }

  for (const [field, category] of STANDARD_FIELDS) {
    if (!points.some((p) => sameField(p.field, field))) {
      points.push({
        id: points.length + 1, category, field, value: TBC, label: 'Missing', quote: null, source: 'request', conflict_id: null,
      });
    }
  }

  // Each question sits on the point it is about, so the link never depends on the AI counting.
  // A Confirmed point keeps its question unlinked: answering must never overwrite a confirmed fact.
  const questions = ai.points
    .map((p, i) => ({ p, point: points[i] }))
    .filter(({ p }) => isText(p.question))
    .map(({ p, point }) => ({
      point_id: point.label === 'Confirmed' ? null : point.id,
      text: p.question.trim(),
      priority: Number.isInteger(p.priority) ? p.priority : MAX_QUESTIONS + 1,
    }))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => ({ id: i + 1, ...q, answer: null }));

  return { points, questions, conflicts };
}

const norm = (text) => (text ?? '').trim().toLowerCase();
const words = (text) => new Set(norm(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);
// "Website" after "simple website for a sweet shop": every new word was already there, so nothing changed.
const vaguer = (n, o) => [[n.value, o.value], [n.summary, o.summary]]
  .some(([a, b]) => a && b && [...words(a)].every((w) => words(b).has(w)));
// "Also add a gallery page": new pages or features joined to the old ones, not a new list.
const ADDING = wordPattern([
  'also', 'add', 'another', 'extra', 'plus', 'bhi', 'aur ek', 'ek aur',
  'भी', 'जोड़', 'जोड़ें', 'जोड़ो', 'एक और', 'पण', 'सुद्धा', 'अजून',
]);

// Change Tracking: compares a fresh check of the revised request (checkReview output) with the current points.
// Each point gets change New, Changed, Unchanged or Removed (by client). A Confirmed fact the client changed goes
// back to Unclear, in a new conflict with the new text. Work the user already did is kept where the client's
// words did not change. Answered questions stay, unlinked; open ones are replaced by the fresh questions.
// Silence is not removal: a field the revised text does not mention keeps its points, so a short update
// message ("deadline 15 March kar do") changes only what it names.
export function compareRevision(oldRequest, old, fresh, newRequest) {
  const live = old.points.filter((p) => p.change !== 'removed' && p.label !== 'Missing');
  const freshFacts = fresh.points.filter((p) => p.label !== 'Missing');
  const result = [];
  const contradictions = [];
  const fromFresh = (n, extra) => result.push({ ...n, ...extra, freshId: n.id });
  const keepOld = (o, change) => result.push({ ...o, conflict_id: null, change, freshId: null });

  for (const field of new Set([...live, ...freshFacts].map((p) => norm(p.field)))) {
    const olds = live.filter((p) => norm(p.field) === field);
    const news = freshFacts.filter((p) => norm(p.field) === field);
    const isList = [...olds, ...news].some((p) => p.category === 'deliverable' || p.category === 'feature');
    // Old points the client did not mention stay when the field is silent, or when new items are additions.
    const keepsOld = !news.length || (isList && news.some((n) => n.quote && newRequest.includes(n.quote) && ADDING.test(sentenceOf(newRequest, n.quote))));
    const pair = (n, o) => { olds.splice(olds.indexOf(o), 1); news.splice(news.indexOf(n), 1); };

    // Same value or same quote: Unchanged. The user's or client's wording wins over the request's.
    for (const n of [...news]) {
      const o = olds.find((x) => norm(x.value) === norm(n.value) || (x.quote && n.quote && norm(x.quote) === norm(n.quote)));
      if (!o) continue;
      if (o.source === 'request') fromFresh(n, { change: 'unchanged' });
      else keepOld(o, 'unchanged');
      pair(n, o);
    }
    // Words the client did not change, on a fact the user already settled: keep the user's version.
    for (const n of [...news]) {
      const o = olds.find((x) => x.source !== 'request');
      if (!o || !n.quote || !oldRequest.includes(n.quote)) continue;
      keepOld(o, 'unchanged');
      pair(n, o);
    }
    // Left over in the same field, paired in order: Changed. Pages and features are lists: a new item is an
    // addition, not a replacement, so there only one old point against one new one (the whole list) is a change.
    while (olds.length && news.length && (!isList || (olds.length === 1 && news.length === 1))) {
      const [o, n] = [olds.shift(), news.shift()];
      if (!isList && vaguer(n, o)) { keepOld(o, 'unchanged'); continue; }
      // An unverified AI quote (Needs review) is not the client's words: show the value instead.
      const oldQuote = o.quote && oldRequest.includes(o.quote) ? o.quote : o.value;
      const changed = { ...n, change: 'changed', old_quote: oldQuote, freshId: n.id };
      result.push(changed);
      // A reworded goal is a change, not a contradiction.
      if (o.label === 'Confirmed' && field !== 'goal') {
        const before = { ...o, label: 'Unclear', change: null, old_quote: null, freshId: null };
        result.push(before);
        contradictions.push([before, changed]);
      }
    }
    for (const n of news) fromFresh(n, { change: 'new' });
    // A fact the client re-listed without was removed by the client. Answers and edits were never in it: they stay.
    for (const o of olds) keepOld(o, o.source !== 'request' ? null : keepsOld ? 'unchanged' : 'removed');
  }
  for (const n of fresh.points.filter((p) => p.label === 'Missing')) {
    if (!result.some((p) => p.change !== 'removed' && sameField(p.field, n.field))) fromFresh(n, { change: null });
  }

  const conflicts = [...fresh.conflicts];
  for (const [before, changed] of contradictions) {
    const id = conflicts.length + 1;
    conflicts.push({
      id,
      quote_a: before.quote ?? before.value,
      quote_b: changed.quote ?? changed.value,
      question: `The client changed "${changed.field}". Before: "${before.value}". Now: "${changed.value}". Which is right?`,
    });
    before.conflict_id = id;
    Object.assign(changed, { label: 'Unclear', conflict_id: id });
  }

  const points = result.map((p, i) => ({ ...p, id: i + 1 }));
  const newId = (freshId) => points.find((p) => p.freshId === freshId)?.id;
  const questions = [
    ...fresh.questions.filter((q) => q.point_id === null || newId(q.point_id)).map((q) => ({ ...q, point_id: q.point_id && newId(q.point_id) })),
    ...old.questions.filter((q) => q.answer !== null).map((q) => ({ ...q, point_id: null })),
  ].map((q, i) => ({ ...q, id: i + 1 }));
  return { points, questions, conflicts };
}

const inBrief = (p) => p.change !== 'removed';

// Brief languages. Headings are fixed text; values come from the points. English uses each point's English
// summary where the AI gave one; Hindi and Marathi use the client's own words.
export const BRIEF_LANGS = ['en', 'hi', 'mr'];
const HEADINGS = {
  hi: {
    title: 'प्रोजेक्ट ब्रीफ', others: 'अन्य बातें', checklist: 'चेकलिस्ट', tbc: 'अभी तय होना है', empty: '(अभी कुछ पक्का नहीं)',
    fields: ['लक्ष्य', 'पेज/स्क्रीन', 'फ़ीचर', 'कंटेंट कौन देगा', 'डिज़ाइन पसंद', 'डेडलाइन', 'बजट', 'काम पूरा होने की शर्त'],
  },
  mr: {
    title: 'प्रकल्प ब्रीफ', others: 'इतर मुद्दे', checklist: 'चेकलिस्ट', tbc: 'अजून ठरायचे आहे', empty: '(अजून काहीही नक्की नाही)',
    fields: ['उद्दिष्ट', 'पेज/स्क्रीन', 'फीचर्स', 'कंटेंट कोण देणार', 'डिझाइनची आवड', 'डेडलाइन', 'बजेट', 'काम पूर्ण होण्याची अट'],
  },
  en: {
    title: 'PROJECT BRIEF', others: 'Other points', checklist: 'Checklist', tbc: TBC, empty: '(nothing confirmed yet)',
    fields: STANDARD_FIELDS.map(([field]) => field),
  },
};

const valueIn = (lang) => (p) => (lang === 'en' && p.summary ? p.summary : p.value);

// Something the client does not want ("No blog", "Blog nahi chahiye") stays in the brief but is not a task.
const EXCLUSION_START = /^\s*(no|not|without|don't|do not|skip)\b/i;
const EXCLUSION = wordPattern([
  "don't need", 'do not need', "don't want", 'do not want', 'no need',
  'nahi chahiye', 'nahin chahiye', 'nahi chaiye', 'nahi hona', 'zarurat nahi', 'zaroorat nahi', 'mat banao', 'mat dalo',
  'नहीं चाहिए', 'नहीं होना', 'ज़रूरत नहीं', 'जरूरत नहीं', 'मत बनाओ', 'मत डालो',
  'नको', 'नकोय', 'नाही पाहिजे', 'गरज नाही',
]);
const isExclusion = (p) => [p.value, p.summary].some((v) => v && EXCLUSION_START.test(v)) || EXCLUSION.test(p.quote ?? '');

export function checklist(points, lang = 'en') {
  return points
    .filter((p) => inBrief(p) && p.label === 'Confirmed' && (p.category === 'deliverable' || p.category === 'feature') && !isExclusion(p))
    .map(valueIn(lang));
}

// TRD §8: built from points by code, never written by the AI.
export function buildBrief(points, lang = 'en') {
  const text = HEADINGS[lang] ?? HEADINGS.en;
  const value = valueIn(lang);
  const lines = [text.title, ''];
  STANDARD_FIELDS.forEach(([field], i) => {
    const confirmed = points.filter((p) => inBrief(p) && sameField(p.field, field) && p.label === 'Confirmed');
    lines.push(`${text.fields[i]}: ${confirmed.length ? confirmed.map(value).join('; ') : text.tbc}`);
  });
  const others = points.filter((p) => inBrief(p) && !REVIEW_ONLY_FIELDS.includes(p.field) && !STANDARD_FIELDS.some(([field]) => sameField(field, p.field)));
  if (others.length) {
    lines.push('', `${text.others}:`);
    for (const p of others) lines.push(`- ${p.field}: ${p.label === 'Confirmed' ? value(p) : text.tbc}`);
  }
  const items = checklist(points, lang);
  lines.push('', `${text.checklist}:`);
  lines.push(...(items.length ? items.map((v) => `[ ] ${v}`) : [text.empty]));
  return lines.join('\n');
}
