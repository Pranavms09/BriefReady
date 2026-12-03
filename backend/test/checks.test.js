import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  TBC, buildBrief, checkReview, checklist, normalizeRequestText, parseAiOutput, validateRequestText,
} from '../src/checks.js';

const REQUEST = 'Can you build us a modern website quickly? We need a home page and a contact page.';

const point = (over) => ({
  category: 'deliverable', field: 'Pages/screens', value: 'Home, Contact', label: 'Confirmed',
  quote: 'a home page and a contact page', ...over,
});

const ai = (over = {}) => ({ points: [point()], questions: [], conflicts: [], ...over });

describe('validateRequestText', () => {
  it('rejects non-text, short and long input', () => {
    expect(validateRequestText(undefined)).toMatch(/as text/);
    expect(validateRequestText('   too short   ')).toBe('Paste at least 20 characters.');
    expect(validateRequestText('x'.repeat(5001))).toMatch(/under 5000/);
  });
  it('accepts 20 to 5000 characters', () => {
    expect(validateRequestText('x'.repeat(20))).toBeNull();
    expect(validateRequestText('x'.repeat(5000))).toBeNull();
  });
});

describe('parseAiOutput', () => {
  it('returns null for invalid JSON or missing keys', () => {
    expect(parseAiOutput('not json')).toBeNull();
    expect(parseAiOutput('{"points": []}')).toBeNull();
  });
  it('returns null for a label outside the allowed set', () => {
    expect(parseAiOutput(JSON.stringify(ai({ points: [point({ label: 'Probably' })] })))).toBeNull();
    expect(parseAiOutput(JSON.stringify(ai({ points: [point({ label: 'Needs review' })] })))).toBeNull();
  });
  it('accepts a valid reply', () => {
    expect(parseAiOutput(JSON.stringify(ai()))).toEqual(ai());
  });
});

describe('checkReview', () => {
  it('keeps a Confirmed point whose quote is in the request', () => {
    const { points } = checkReview(REQUEST, ai());
    expect(points[0]).toMatchObject({ id: 1, label: 'Confirmed', source: 'request' });
  });

  it('turns a fake quote into Needs review', () => {
    const { points } = checkReview(REQUEST, ai({ points: [point({ quote: 'a blog with 10 posts' })] }));
    expect(points[0].label).toBe('Needs review');
  });

  it('turns an empty or null quote into Needs review', () => {
    const { points } = checkReview(REQUEST, ai({
      points: [point({ quote: '' }), point({ label: 'Unclear', quote: null })],
    }));
    expect(points.slice(0, 2).map((p) => p.label)).toEqual(['Needs review', 'Needs review']);
  });

  it('shows Missing points as To be confirmed with no quote', () => {
    const { points } = checkReview(REQUEST, ai({
      points: [point({ field: 'Budget', category: 'constraint', label: 'Missing', value: '£5k', quote: 'x' })],
    }));
    expect(points[0]).toMatchObject({ value: TBC, quote: null, label: 'Missing' });
  });

  it('adds every standard field the AI left out as Missing', () => {
    const { points } = checkReview(REQUEST, ai());
    const fields = points.map((p) => p.field);
    expect(fields).toEqual(expect.arrayContaining(['Goal', 'Deadline', 'Budget', 'Definition of done']));
    expect(fields.filter((f) => f === 'Pages/screens')).toHaveLength(1);
    expect(points.find((p) => p.field === 'Budget')).toMatchObject({ label: 'Missing', value: TBC });
  });

  it('keeps at most 8 questions, sorted by priority, with valid point links only', () => {
    const questions = Array.from({ length: 10 }, (_, i) => ({ text: `Q${i}`, priority: 10 - i, point: i === 9 ? 1 : 99 }));
    const result = checkReview(REQUEST, ai({ points: [point({ label: 'Unclear' })], questions }));
    expect(result.questions).toHaveLength(8);
    expect(result.questions[0]).toMatchObject({ id: 1, text: 'Q9', priority: 1, point_id: 1, answer: null });
    expect(result.questions[1].point_id).toBeNull();
  });

  it('never links a question to a Confirmed point, so an answer cannot overwrite a fact', () => {
    const points = [
      point({ category: 'feature', field: 'Features', value: 'Online payment', quote: 'modern website' }),
      point({ category: 'feature', field: 'Payment method', value: '', label: 'Missing', quote: null }),
    ];
    const questions = [
      { text: 'Which payment method?', priority: 1, point: 2 },
      { text: 'Which payment method again?', priority: 2, point: 1 },
    ];
    const result = checkReview(REQUEST, ai({ points, questions }));
    expect(result.questions.map((q) => q.point_id)).toEqual([2, null]);
  });

  it('marks a quote joined with "..." as Needs review, even if both halves exist', () => {
    const quote = 'a modern website ... a contact page';
    const result = checkReview(REQUEST, ai({ points: [point({ quote })] }));
    expect(result.points[0].label).toBe('Needs review');
  });

  it('keeps one point per feature and per vague word, all with exact quotes', () => {
    const points = [
      point({ category: 'feature', field: 'Features', value: 'Home page', quote: 'a home page' }),
      point({ category: 'feature', field: 'Features', value: 'Contact page', quote: 'a contact page' }),
      point({ category: 'constraint', field: 'Design preference', value: 'Modern', label: 'Unclear', quote: 'modern' }),
      point({ category: 'date', field: 'Deadline', value: 'Quickly', label: 'Unclear', quote: 'quickly' }),
    ];
    const result = checkReview(REQUEST, ai({ points }));
    expect(result.points.slice(0, 4).map((p) => p.label)).toEqual(['Confirmed', 'Confirmed', 'Unclear', 'Unclear']);
    const brief = buildBrief(result.points);
    expect(brief).toContain('Features: Home page; Contact page');
    expect(brief).toContain('[ ] Home page\n[ ] Contact page');
  });

  it('keeps conflicts only when both quotes are in the request', () => {
    const conflicts = [
      { quote_a: 'modern', quote_b: 'quickly', question: 'Which matters more?' },
      { quote_a: 'modern', quote_b: 'invented text', question: 'Dropped' },
    ];
    expect(checkReview(REQUEST, ai({ conflicts })).conflicts).toEqual([
      { id: 1, quote_a: 'modern', quote_b: 'quickly', question: 'Which matters more?' },
    ]);
  });
});

describe('normalizeRequestText', () => {
  it('turns non-breaking spaces and \\r\\n into plain spaces and \\n, nothing else', () => {
    expect(normalizeRequestText('  A.  B.\r\nC.\rD   E  ')).toBe('A.  B.\nC.\nD   E');
  });

  it('lets the exact check match a multi-sentence quote from the bakery sample', () => {
    const bakery = readFileSync(new URL('./fixtures/bakery.txt', import.meta.url), 'utf8');
    const pasted = bakery.replaceAll('. ', '.  ').replaceAll('\n', '\r\n');
    const quote = 'Customers should be able to order cakes online and pay online.  We also want a gallery of our cakes.';
    const p = point({ category: 'feature', field: 'Features', quote });
    expect(checkReview(pasted, ai({ points: [p] })).points[0].label).toBe('Needs review');
    expect(checkReview(normalizeRequestText(pasted), ai({ points: [p] })).points[0].label).toBe('Confirmed');
  });
});

describe('buildBrief and checklist', () => {
  it('shows Confirmed values and To be confirmed for everything else', () => {
    const { points } = checkReview(REQUEST, ai({
      points: [point(), point({ field: 'Design preference', category: 'constraint', label: 'Unclear', quote: 'modern', value: 'modern' })],
    }));
    const brief = buildBrief(points);
    expect(brief).toContain('Pages/screens: Home, Contact');
    expect(brief).toContain(`Design preference: ${TBC}`);
    expect(brief).toContain(`Budget: ${TBC}`);
    expect(brief).toContain('[ ] Home, Contact');
  });

  it('lists only Confirmed deliverables and features in the checklist', () => {
    const points = [
      { category: 'deliverable', label: 'Confirmed', value: 'Home page' },
      { category: 'feature', label: 'Unclear', value: 'Blog' },
      { category: 'date', label: 'Confirmed', value: '14 March' },
    ];
    expect(checklist(points)).toEqual(['Home page']);
  });
});
