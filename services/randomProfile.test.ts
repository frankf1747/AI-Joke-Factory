import { describe, expect, it } from 'vitest';
import { IDEAL_DIMENSIONS, DEFAULT_IDEAL_PROFILE } from '../config/dimensions';
import { ROUND2_MIN_DIFFERENCES, profileDifferences, randomIdealProfile, round2StartProfile, type Profile } from './randomProfile';

/** A seeded generator so each draw is repeatable. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const isValid = (p: Profile) => IDEAL_DIMENSIONS.every(d => d.categories.includes(p[d.id as keyof Profile]));

describe('round2StartProfile', () => {
  it("is always a complete profile that avoids Round 1's topic and differs on enough dimensions", () => {
    const round1 = { ...DEFAULT_IDEAL_PROFILE } as Profile;
    for (let seed = 1; seed <= 200; seed++) {
      const p = round2StartProfile(round1, seeded(seed));
      expect(isValid(p)).toBe(true);
      expect(p.TOPIC).not.toBe(round1.TOPIC);
      expect(profileDifferences(p, round1).length).toBeGreaterThanOrEqual(ROUND2_MIN_DIFFERENCES);
    }
  });

  it("draws freely when Round 1's profile is unknown or incomplete", () => {
    for (const round1 of [null, undefined, {}, { TOPIC: 'Work' }]) {
      expect(isValid(round2StartProfile(round1, seeded(7)))).toBe(true);
    }
  });

  it('works against any random Round 1 profile', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const round1 = randomIdealProfile(seeded(seed));
      const p = round2StartProfile(round1, seeded(seed + 1000));
      expect(p.TOPIC).not.toBe(round1.TOPIC);
      expect(profileDifferences(p, round1).length).toBeGreaterThanOrEqual(ROUND2_MIN_DIFFERENCES);
    }
  });
});
