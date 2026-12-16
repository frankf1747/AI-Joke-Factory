import { describe, expect, it } from 'vitest';
import { IDEAL_DIMENSIONS, DEFAULT_IDEAL_PROFILE } from '../config/dimensions';
import { NEVER_RANDOM, ROUND2_MIN_DIFFERENCES, profileDifferences, randomIdealProfile, round2StartProfile, type Profile } from './randomProfile';

/** A seeded generator so each draw is repeatable. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const isValid = (p: Profile) => IDEAL_DIMENSIONS.every(d => d.categories.includes(p[d.id as keyof Profile]));

describe('levels no random customer wants', () => {
  const wantsNone = (p: Profile) => Object.entries(NEVER_RANDOM).every(([id, levels]) => !levels!.includes(p[id as keyof Profile]));

  it('names real levels, so a renamed category cannot slip back in', () => {
    for (const [id, levels] of Object.entries(NEVER_RANDOM)) {
      for (const l of levels!) expect(IDEAL_DIMENSIONS.find(d => d.id === id)!.categories).toContain(l);
    }
  });

  it('never draws them for Round 1 or Round 2, and still draws every other topic', () => {
    const rand = seeded(42);
    const topics = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const r1 = randomIdealProfile(rand);
      const r2 = round2StartProfile(r1, rand);
      expect(wantsNone(r1)).toBe(true);
      expect(wantsNone(r2)).toBe(true);
      topics.add(r1.TOPIC).add(r2.TOPIC);
    }
    expect(topics.size).toBe(IDEAL_DIMENSIONS.find(d => d.id === 'TOPIC')!.categories.length - 1);
  });

  it('avoids them even when the instructor picked "Other" by hand for Round 1', () => {
    const round1 = { ...DEFAULT_IDEAL_PROFILE, TOPIC: 'Other', HUMOR_STYLE: 'None of the above' } as Profile;
    for (let seed = 1; seed <= 200; seed++) expect(wantsNone(round2StartProfile(round1, seeded(seed)))).toBe(true);
  });
});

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
