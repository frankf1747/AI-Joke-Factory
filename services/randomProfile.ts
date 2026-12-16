/* Random customer profiles for the instructor's "Pick random customer" button.

   Round 1 draws every ideal dimension uniformly, and three different topics
   (customers split over them, config/dimensions TOPIC_SHARES). Round 2 is drawn against
   Round 1's profile so the class meets a clearly different customer:
     - three topics, none of them one of Round 1's, and
     - at least ROUND2_MIN_DIFFERENCES dimensions in all that differ.
   The Round 2 draw is constructive (it forces the differences rather than
   retrying until one appears), so it always succeeds. */
import {
  IDEAL_DIMENSIONS, TOPIC_SEPARATOR, TOPIC_SHARES, idealTopics, isValidIdeal, type IdealDimension,
} from '../config/dimensions';

export type Profile = Record<IdealDimension, string>;

/** How many ideal dimensions Round 2's random customer differs from Round 1's on, at least. */
export const ROUND2_MIN_DIFFERENCES = 3;

/**
 * Levels no random customer wants. "Other" and "None of the above" only say what a
 * joke is not, so a team cannot aim for them and learns nothing from the feedback.
 * The instructor can still pick them by hand, and a joke can still be graded as one.
 */
export const NEVER_RANDOM: Partial<Record<IdealDimension, readonly string[]>> = {
  TOPIC: ['Other'],
  HUMOR_STYLE: ['None of the above'],
};

/** The levels a random customer may want on a dimension. */
const drawable = (d: { id: string; categories: readonly string[] }): string[] =>
  d.categories.filter(c => !NEVER_RANDOM[d.id as IdealDimension]?.includes(c));

const pick = <T,>(xs: readonly T[], rand: () => number): T => xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))];

/** Fisher–Yates on a copy. */
function shuffled<T>(xs: readonly T[], rand: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Three different topics, most wanted first, leaving out `avoid`. */
function randomTopics(rand: () => number, avoid: readonly string[] = []): string {
  const spec = IDEAL_DIMENSIONS.find(d => d.id === 'TOPIC')!;
  return shuffled(drawable(spec).filter(t => !avoid.includes(t)), rand).slice(0, TOPIC_SHARES.length).join(TOPIC_SEPARATOR);
}

/** A profile with every ideal dimension drawn uniformly from the levels a customer may want. */
export function randomIdealProfile(rand: () => number = Math.random): Profile {
  const out = {} as Profile;
  for (const d of IDEAL_DIMENSIONS) out[d.id as IdealDimension] = d.id === 'TOPIC' ? randomTopics(rand) : pick(drawable(d), rand);
  return out;
}

/** The ideal dimensions on which two profiles differ. */
export function profileDifferences(a: Partial<Profile>, b: Partial<Profile>): IdealDimension[] {
  return IDEAL_DIMENSIONS.map(d => d.id as IdealDimension).filter(id => a[id] !== b[id]);
}

/**
 * A random profile for Round 2: none of Round 1's topics, and different from
 * Round 1 on at least ROUND2_MIN_DIFFERENCES dimensions. Topic is one forced
 * difference; the rest are forced on randomly chosen other dimensions, and
 * every remaining dimension is drawn freely (it may differ too).
 */
export function randomRound2Profile(round1: Profile, rand: () => number = Math.random): Profile {
  const out = randomIdealProfile(rand);
  const differ = (id: IdealDimension) => {
    const spec = IDEAL_DIMENSIONS.find(d => d.id === id)!;
    out[id] = pick(drawable(spec).filter(c => c !== round1[id]), rand);
  };
  out.TOPIC = randomTopics(rand, idealTopics(round1.TOPIC));
  const others = shuffled(IDEAL_DIMENSIONS.map(d => d.id as IdealDimension).filter(id => id !== 'TOPIC'), rand);
  for (const id of others.slice(0, ROUND2_MIN_DIFFERENCES - 1)) differ(id);
  return out;
}

/** True when every ideal dimension holds a valid ideal. */
function isFullProfile(p: Partial<Record<string, string>> | null | undefined): p is Profile {
  return p != null && IDEAL_DIMENSIONS.every(d => isValidIdeal(d.id, p[d.id]));
}

/**
 * The hidden ideal joke Round 2 starts with. Starting Round 2 always draws a
 * fresh random customer, so the instructor cannot forget to change it: against
 * Round 1's stored profile when that is known (three new topics, at least
 * ROUND2_MIN_DIFFERENCES differences), or freely when it is not.
 */
export function round2StartProfile(
  round1: Partial<Record<string, string>> | null | undefined,
  rand: () => number = Math.random,
): Profile {
  return isFullProfile(round1) ? randomRound2Profile(round1, rand) : randomIdealProfile(rand);
}
