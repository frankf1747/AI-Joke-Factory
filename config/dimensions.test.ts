import { describe, it, expect } from 'vitest';
import {
  DIMENSIONS,
  IDEAL_DIMENSIONS,
  MAX_FIT,
  dimById,
  categoryIndex,
  dimFit,
  trueFit,
  DEFAULT_IDEAL_PROFILE,
  PILOT_IDEAL,
  TITLE_FIT_GRADES,
  wordCount,
  classifyLength,
  LENGTH_SHORT_MAX,
  LENGTH_MEDIUM_MAX,
  TOPIC_SEPARATOR,
} from './dimensions';

describe('DIMENSIONS catalog', () => {
  it('has the six dimensions in backend order', () => {
    expect(DIMENSIONS.map(d => d.id)).toEqual([
      'LENGTH', 'TOPIC', 'HUMOR_STYLE', 'COMPLEXITY', 'WORDPLAY', 'TITLE_FIT',
    ]);
  });

  it('scores all six, so the ceiling is 6', () => {
    expect(MAX_FIT).toBe(6);
  });

  it('offers eight humor styles, no Callback, no slashes', () => {
    const hs = dimById('HUMOR_STYLE');
    expect(hs?.scoring).toBe('categorical');
    expect(hs?.categories).toEqual([
      'Pun', 'Observational', 'Irony', 'Absurdity', 'Exaggeration',
      'Self-deprecating', 'Anti-joke', 'None of the above',
    ]);
    expect(hs?.categories.some(c => c.includes('/'))).toBe(false);
    expect(DEFAULT_IDEAL_PROFILE.HUMOR_STYLE).toBe('Observational');
  });

  it('uses the course scales for Complexity and Wordplay, and has no Timeliness', () => {
    expect(dimById('COMPLEXITY')?.categories).toEqual(['Simple', 'Moderate', 'Thoughtful', 'Expert']);
    expect(dimById('WORDPLAY')?.categories).toEqual(['None', 'Medium', 'Heavy']);
    expect(dimById('TIMELINESS')).toBeUndefined();
  });

  it('offers an ideal for five dimensions — Title Fit is intrinsic', () => {
    expect(IDEAL_DIMENSIONS).toHaveLength(5);
    expect(IDEAL_DIMENSIONS.map(d => d.id)).not.toContain('TITLE_FIT');
    expect(dimById('TITLE_FIT')?.hasIdeal).toBe(false);
  });

  it('uses the backend Topic list, which includes Politics', () => {
    expect(dimById('TOPIC')?.categories).toEqual([
      'Work', 'Relationships', 'Family', 'Food', 'Technology',
      'Animals', 'School', 'Money', 'Travel', 'Health',
      'Sports', 'Politics', 'Everyday', 'Language', 'Other',
    ]);
  });

  it('marks which dimensions the code classifies rather than the LLM', () => {
    expect(dimById('LENGTH')?.classifiedBy).toBe('code');
    expect(dimById('TOPIC')?.classifiedBy).toBe('llm');
  });

  it('every id is unique', () => {
    const ids = DIMENSIONS.map(d => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('resolves a category to its index, and -1 when absent', () => {
    expect(categoryIndex('COMPLEXITY', 'Simple')).toBe(0);
    expect(categoryIndex('COMPLEXITY', 'Expert')).toBe(3);
    expect(categoryIndex('COMPLEXITY', 'Nonsense')).toBe(-1);
    expect(categoryIndex('NOT_A_DIM', 'Expert')).toBe(-1);
  });

  it('returns undefined for an unknown dimension id', () => {
    expect(dimById('BOGUS')).toBeUndefined();
  });
});

describe('dimFit — ordinal is a cliff, not a ramp', () => {
  it('scores an exact match 1', () => {
    expect(dimFit('COMPLEXITY', 'Moderate', 'Moderate')).toBe(1);
  });

  it('scores one step away 0.5', () => {
    expect(dimFit('COMPLEXITY', 'Moderate', 'Simple')).toBe(0.5);
    expect(dimFit('COMPLEXITY', 'Moderate', 'Thoughtful')).toBe(0.5);
  });

  it('scores two or more steps away 0 — the same as being completely wrong', () => {
    expect(dimFit('COMPLEXITY', 'Simple', 'Thoughtful')).toBe(0);
    expect(dimFit('COMPLEXITY', 'Moderate', 'Expert')).toBe(0);
    expect(dimFit('WORDPLAY', 'None', 'Heavy')).toBe(0);
  });

  it('scores unknown categories 0 rather than throwing', () => {
    expect(dimFit('COMPLEXITY', 'Moderate', 'Banana')).toBe(0);
    expect(dimFit('COMPLEXITY', 'Banana', 'Moderate')).toBe(0);
    expect(dimFit('NOT_A_DIM', 'a', 'b')).toBe(0);
  });

  it('scores an empty classification 0', () => {
    expect(dimFit('COMPLEXITY', 'Moderate', '')).toBe(0);
    expect(dimFit('COMPLEXITY', '', 'Moderate')).toBe(0);
  });
});

describe('dimFit — categorical is all or nothing', () => {
  it('scores an exact match 1 and anything else 0', () => {
    expect(dimFit('TOPIC', 'Work', 'Work')).toBe(1);
    expect(dimFit('TOPIC', 'Work', 'Money')).toBe(0);
  });

  it('does not reward adjacency in the list', () => {
    // Relationships sits next to Work, but categorical has no notion of near.
    expect(dimFit('TOPIC', 'Work', 'Relationships')).toBe(0);
    expect(dimFit('HUMOR_STYLE', 'Irony', 'Absurdity')).toBe(0);
  });
});

describe('dimFit — Title Fit is graded against itself', () => {
  it('maps each grade to its score, ignoring the ideal', () => {
    expect(dimFit('TITLE_FIT', '', 'Perfect')).toBe(1);
    expect(dimFit('TITLE_FIT', '', 'Strong')).toBe(0.75);
    expect(dimFit('TITLE_FIT', '', 'Moderate')).toBe(0.5);
    expect(dimFit('TITLE_FIT', '', 'Weak')).toBe(0.25);
    expect(dimFit('TITLE_FIT', '', 'Mismatch')).toBe(0);
  });

  it('scores an unknown grade 0', () => {
    expect(dimFit('TITLE_FIT', '', 'Sublime')).toBe(0);
  });

  it('exposes the grade table', () => {
    expect(TITLE_FIT_GRADES.Perfect).toBe(1);
    expect(TITLE_FIT_GRADES.Mismatch).toBe(0);
  });
});

describe('wordCount', () => {
  it('counts whitespace-separated tokens', () => {
    expect(wordCount('one two three')).toBe(3);
  });

  it('collapses runs of whitespace', () => {
    expect(wordCount('one   two\n\nthree\tfour')).toBe(4);
  });

  it('ignores leading and trailing whitespace', () => {
    expect(wordCount('  padded  ')).toBe(1);
  });

  it('counts empty and whitespace-only text as 0', () => {
    expect(wordCount('')).toBe(0);
    expect(wordCount('   \n\t ')).toBe(0);
  });

  it('does not split on non-breaking spaces, matching Go', () => {
    // JS \s matches U+00A0; Go's isWhitespace does not. Text pasted from a
    // chat window or Google Docs carries NBSPs, so this must agree with the
    // backend or a joke can land in a different Length bucket on each side.
    expect(wordCount('one two three')).toBe(2);
    expect(wordCount('em space')).toBe(1);
  });
});

describe('classifyLength', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'w').join(' ');

  it('exposes the backend thresholds', () => {
    expect(LENGTH_SHORT_MAX).toBe(15);
    expect(LENGTH_MEDIUM_MAX).toBe(40);
  });

  it('calls 15 words or fewer Short', () => {
    expect(classifyLength(words(1))).toBe('Short');
    expect(classifyLength(words(15))).toBe('Short');
  });

  it('calls 16 to 40 words Medium', () => {
    expect(classifyLength(words(16))).toBe('Medium');
    expect(classifyLength(words(40))).toBe('Medium');
  });

  it('calls more than 40 words Long', () => {
    expect(classifyLength(words(41))).toBe('Long');
  });

  it('calls empty text Short', () => {
    expect(classifyLength('')).toBe('Short');
  });
});

describe('trueFit', () => {
  /** A classification that matches DEFAULT_IDEAL_PROFILE on all five, plus a grade. */
  const perfect = (): Record<string, string> => ({
    ...PILOT_IDEAL,
    TITLE_FIT: 'Perfect',
  });

  it('scores a flawless joke the full 6', () => {
    expect(trueFit(perfect(), DEFAULT_IDEAL_PROFILE)).toBe(6);
  });

  it('docks half a point for a single adjacent ordinal miss', () => {
    const c = { ...perfect(), COMPLEXITY: 'Thoughtful' };
    expect(trueFit(c, DEFAULT_IDEAL_PROFILE)).toBe(5.5);
  });

  it('docks a whole point for a categorical miss', () => {
    expect(trueFit({ ...perfect(), TOPIC: 'Money' }, DEFAULT_IDEAL_PROFILE)).toBe(5);
    expect(trueFit({ ...perfect(), HUMOR_STYLE: 'Pun' }, DEFAULT_IDEAL_PROFILE)).toBe(5);
  });

  it('docks a whole point for an ordinal miss of two or more steps', () => {
    const c = { ...perfect(), COMPLEXITY: 'Expert' };
    expect(trueFit(c, DEFAULT_IDEAL_PROFILE)).toBe(5);
  });

  it('scores an empty classification 0', () => {
    expect(trueFit({}, DEFAULT_IDEAL_PROFILE)).toBe(0);
  });

  it('rounds to two decimals so sums of 0.5s stay exact', () => {
    const c = {
      ...perfect(),
      COMPLEXITY: 'Thoughtful',
      WORDPLAY: 'Heavy',
      TITLE_FIT: 'Strong',
    };
    expect(trueFit(c, DEFAULT_IDEAL_PROFILE)).toBe(4.75);
  });

  it('counts a joke as matching when any of its topics is any of the ideal ones', () => {
    expect(trueFit({ ...perfect(), TOPIC: `Animals${TOPIC_SEPARATOR}Work` }, DEFAULT_IDEAL_PROFILE)).toBe(6);
    expect(trueFit({ ...perfect(), TOPIC: 'Food' }, DEFAULT_IDEAL_PROFILE)).toBe(6);
    expect(trueFit({ ...perfect(), TOPIC: `Travel${TOPIC_SEPARATOR}Money` }, DEFAULT_IDEAL_PROFILE)).toBe(5);
    expect(trueFit({ ...perfect(), TOPIC: `Animals${TOPIC_SEPARATOR}Food` }, PILOT_IDEAL)).toBe(5);
  });

  it('never exceeds MAX_FIT', () => {
    expect(trueFit(perfect(), DEFAULT_IDEAL_PROFILE)).toBeLessThanOrEqual(MAX_FIT);
  });
});
