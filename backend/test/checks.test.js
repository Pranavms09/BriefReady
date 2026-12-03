import { describe, expect, it } from 'vitest';
import {
  TBC, buildBrief, checkReview, checklist, parseAiOutput, validateRequestText,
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
    const result = checkReview(REQUEST, ai({ questions }));
    expect(result.questions).toHaveLength(8);
    expect(result.questions[0]).toMatchObject({ id: 1, text: 'Q9', priority: 1, point_id: 1, answer: null });
    expect(result.questions[1].point_id).toBeNull();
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
