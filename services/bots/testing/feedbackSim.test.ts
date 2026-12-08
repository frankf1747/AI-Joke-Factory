import { describe, expect, it } from 'vitest';
import { DEFAULT_IDEAL_PROFILE } from '../../../config/dimensions';
import { directionHint, simulateFeedback } from './feedbackSim';

const IDEAL = { ...DEFAULT_IDEAL_PROFILE };

describe('simulateFeedback (a port of feedback.go)', () => {
  it('shows 2 missed and 1 landed criterion, walking the six from joke id mod 6, with directions on scales', () => {
    const joke = { ...IDEAL, TOPIC: 'Food', COMPLEXITY: 'Expert', LENGTH: 'Long', TITLE_FIT: 'Strong' };
    // id 7 starts at TOPIC (index 1): fails TOPIC, passes HUMOR_STYLE, fails COMPLEXITY.
    expect(simulateFeedback(7, joke, IDEAL)).toEqual({
      good_dimensions: ['HUMOR_STYLE'],
      improve_dimensions: ['TOPIC', 'COMPLEXITY'],
      improve_hints: { COMPLEXITY: 'LOWER' },
    });
  });

  it('backfills to 3 from the other side, and a Strong title passes', () => {
    const out = simulateFeedback(0, { ...IDEAL, TITLE_FIT: 'Strong' }, IDEAL);
    expect(out.improve_dimensions).toEqual([]);
    expect(out.good_dimensions).toEqual(['LENGTH', 'TOPIC', 'HUMOR_STYLE']);
  });

  it('gives no direction for categories, an unknown category, or a joke on the ideal', () => {
    expect(directionHint('TOPIC', 'Work', 'Food')).toBeUndefined();
    expect(directionHint('HUMOR_STYLE', 'Pun', 'Irony')).toBeUndefined();
    expect(directionHint('WORDPLAY', 'Medium', 'Light')).toBeUndefined();
    expect(directionHint('LENGTH', 'Medium', 'Medium')).toBeUndefined();
    expect(directionHint('LENGTH', 'Medium', 'Short')).toBe('HIGHER');
  });
});
