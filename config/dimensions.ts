/* ============================================================================
   The six-dimension joke rubric.

   This module is a direct mirror of the Go backend's scoring package:
     jokefactory_be/src/core/domain/scoring/{dimensions,fit,length}.go
   and of the classifier sandbox that the instructor uses to explore it.

   Keep it in lockstep with that package. If the two ever disagree, the Go code
   wins — it is what actually decides whether a joke sells.

   Ids are the backend's enum values (UPPER_SNAKE) so they can be sent straight
   back in an `ideal_profile` payload with no translation.
============================================================================ */

export type ScoringType = 'ordinal' | 'categorical' | 'graded';

/**
 * The six dimension ids, mirroring domain.Dimension (core/domain/enums.go).
 * This module owns the vocabulary; types/api.ts imports this union rather than
 * keeping a second copy of the same strings.
 *
 * DIMENSIONS below is typed by it, so adding, renaming or dropping a member
 * here without updating the catalog is a compile error — and
 * dimensions.backend-parity.test.ts pins the reverse direction (every member
 * of this union actually appears in DIMENSIONS).
 */
export type Dimension =
  | 'LENGTH'
  | 'TOPIC'
  | 'HUMOR_STYLE'
  | 'COMPLEXITY'
  | 'WORDPLAY'
  | 'TITLE_FIT';

/**
 * The five dimensions an instructor picks an ideal category for.
 *
 * TITLE_FIT is excluded because it is self-scoring — it grades how well a
 * title matches its own joke, so there is no class-wide ideal to compare
 * against. It is the only spec with HasIdeal:false (core/domain/scoring/dimensions.go).
 *
 * This is the type an `ideal_profile` payload must satisfy: the backend's
 * scoring.ValidateIdealProfile demands a category for every one of the five and
 * rejects TITLE_FIT outright.
 */
export type IdealDimension = Exclude<Dimension, 'TITLE_FIT'>;

export interface DimensionSpec {
  /** Backend enum value, e.g. 'HUMOR_STYLE'. */
  id: Dimension;
  label: string;
  scoring: ScoringType;
  /** Ordered — ordinal adjacency is defined by this order. */
  categories: string[];
  /** False only for Title Fit, which is graded against itself. */
  hasIdeal: boolean;
  classifiedBy: 'code' | 'llm';
  /** The instructor's default pick, matching the sandbox. */
  defaultIdeal?: string;
}

export const DIMENSIONS: DimensionSpec[] = [
  {
    id: 'LENGTH', label: 'Length', scoring: 'ordinal', classifiedBy: 'code',
    categories: ['Short', 'Medium', 'Long'],
    hasIdeal: true, defaultIdeal: 'Medium',
  },
  {
    id: 'TOPIC', label: 'Topic', scoring: 'categorical', classifiedBy: 'llm',
    categories: [
      'Work', 'Relationships', 'Family', 'Food', 'Technology',
      'Animals', 'School', 'Money', 'Travel', 'Health',
      'Sports', 'Politics', 'Everyday', 'Language', 'Other',
    ],
    // Three topics, most wanted first: see TOPIC_SHARES.
    hasIdeal: true, defaultIdeal: 'Work|Animals|Food',
  },
  {
    id: 'HUMOR_STYLE', label: 'Humor Style', scoring: 'categorical', classifiedBy: 'llm',
    categories: [
      'Pun', 'Observational', 'Irony', 'Absurdity', 'Exaggeration',
      'Self-deprecating', 'Anti-joke', 'None of the above',
    ],
    hasIdeal: true, defaultIdeal: 'Observational',
  },
  {
    id: 'COMPLEXITY', label: 'Complexity', scoring: 'ordinal', classifiedBy: 'llm',
    categories: ['Simple', 'Moderate', 'Thoughtful', 'Expert'],
    hasIdeal: true, defaultIdeal: 'Moderate',
  },
  {
    id: 'WORDPLAY', label: 'Wordplay', scoring: 'ordinal', classifiedBy: 'llm',
    categories: ['None', 'Medium', 'Heavy'],
    hasIdeal: true, defaultIdeal: 'Medium',
  },
  {
    id: 'TITLE_FIT', label: 'Title Fit', scoring: 'graded', classifiedBy: 'llm',
    categories: ['Perfect', 'Strong', 'Moderate', 'Weak', 'Mismatch'],
    hasIdeal: false,
  },
]

/** Every dimension contributes to true_fit, so the ceiling is 6. */
export const MAX_FIT = DIMENSIONS.length;

/** The five the instructor picks an ideal for. Title Fit is graded intrinsically. */
export const IDEAL_DIMENSIONS: DimensionSpec[] = DIMENSIONS.filter(d => d.hasIdeal);

/* Keyed by plain string, not Dimension, so dimById/categoryIndex can keep
   taking arbitrary input and returning undefined/-1 on a miss — several
   callers look up ids that came from data rather than from this union. */
const byId = new Map<string, DimensionSpec>(DIMENSIONS.map(d => [d.id, d]));

export function dimById(id: string): DimensionSpec | undefined {
  return byId.get(id);
}

/** Position of `category` in a dimension's ordered list, or -1 if unknown. */
export function categoryIndex(dimId: string, category: string): number {
  return byId.get(dimId)?.categories.indexOf(category) ?? -1;
}

/**
 * The sandbox's starting profile — a sensible default for any picker, and the
 * payload the instructor config path actually sends.
 *
 * Typed as total over IdealDimension so consumers get the backend's real rule
 * (see IdealDimension above) instead of an unchecked Record<string, string>,
 * which silently satisfies any required key set.
 *
 * The cast is load-bearing and deliberate: this is built by filtering
 * DIMENSIONS at runtime, and no compiler can prove a filter yields all five
 * keys. dimensions.backend-parity.test.ts asserts the constructed key set
 * against IdealDimension, which is what actually holds this honest.
 */
export const DEFAULT_IDEAL_PROFILE = Object.fromEntries(
  IDEAL_DIMENSIONS.map(d => [d.id, d.defaultIdeal ?? d.categories[0]]),
) as Record<IdealDimension, string>;

/**
 * The bots' and pilots' ideal: the default with one topic, which every customer then wants.
 * The local hash and trait graders are aligned to it (backend llm.PilotIdeal), so a pilot
 * started with it still measures what the earlier ones did.
 */
export const PILOT_IDEAL: Record<IdealDimension, string> = { ...DEFAULT_IDEAL_PROFILE, TOPIC: 'Work' };

/** Title Fit's intrinsic grade → score map (backend: titleFitGrades). */
export const TITLE_FIT_GRADES: Record<string, number> = {
  Perfect: 1,
  Strong: 0.75,
  Moderate: 0.5,
  Weak: 0.25,
  Mismatch: 0,
};

/**
 * Per-dimension fit in [0, 1], matching scoring.DimFit in the Go backend.
 *
 *   ordinal     → 1 exact, 0.5 one step away, 0 beyond. A cliff, not a ramp:
 *                 two steps off is worth exactly as much as being wrong.
 *   categorical → 1 when the joke's category is the ideal's, else 0. For Topic,
 *                 any of the joke's two may match any of the ideal's three:
 *                 some customers want it.
 *   graded      → Title Fit's own scale; the ideal is ignored.
 *
 * Unknown dimensions, unknown categories and empty strings score 0 rather than
 * throwing — a mis-classified joke should cost points, not crash the page.
 */
export function dimFit(dimId: string, ideal: string, joke: string): number {
  const spec = byId.get(dimId);
  if (!spec) return 0;

  switch (spec.scoring) {
    case 'graded':
      return gradedFit(joke);
    case 'categorical':
      return categoricalFit(ideal, joke);
    case 'ordinal':
      return ordinalFit(spec, ideal, joke);
    default:
      return 0;
  }
}

/** Title Fit grades itself — there is no ideal to compare against. */
function gradedFit(joke: string): number {
  return TITLE_FIT_GRADES[joke] ?? 0;
}

function categoricalFit(ideal: string, joke: string): number {
  if (!joke || !ideal) return 0;
  const wanted = splitTopics(ideal);
  return splitTopics(joke).some(t => wanted.includes(t)) ? 1 : 0;
}

/** How many topics the classifier may give one joke (scoring.MaxTopics). */
export const MAX_TOPICS = 2;
/** Joins a joke's topics in its one stored Topic category: "Animals|Work". */
export const TOPIC_SEPARATOR = '|';

/** The topics in a joke's Topic category, most fitting first (scoring.SplitTopics). */
export function splitTopics(category: string): string[] {
  return category ? category.split(TOPIC_SEPARATOR) : [];
}

/* ---- Customers want different topics ---------------------------------------
   Mirrors scoring/customer_topic.go. An ideal Topic holds three topics, most
   wanted first, joined like a joke's own two: "Work|Animals|Food". Each customer
   wants one of them; every other criterion is the same for all customers. */

/** The percent of customers who want each of the ideal's topics, in order (scoring.TopicShares). */
export const TOPIC_SHARES: readonly number[] = [50, 30, 20];

/** The topics of an ideal Topic, most wanted first. */
export const idealTopics = (ideal: string | undefined): string[] => splitTopics(ideal ?? '');

/** Whether `value` may be the ideal on a dimension (scoring.IsValidIdeal). One topic alone is
    accepted: a round stored before customers differed, where every customer wants it. */
export function isValidIdeal(dimId: string, value: string | undefined): boolean {
  const categories = byId.get(dimId)?.categories ?? [];
  if (dimId !== 'TOPIC') return value !== undefined && categories.includes(value);
  const topics = idealTopics(value);
  return (topics.length === 1 || topics.length === TOPIC_SHARES.length)
    && topics.every((t, i) => categories.includes(t) && topics.indexOf(t) === i);
}

/** An ideal as the instructor reads it: "Work 50%, Animals 30%, Food 20%", or the level itself. */
export function idealText(dimId: string, value: string): string {
  const topics = idealTopics(value);
  if (dimId !== 'TOPIC' || topics.length !== TOPIC_SHARES.length) return value;
  return topics.map((t, i) => `${t} ${TOPIC_SHARES[i]}%`).join(', ');
}

function ordinalFit(spec: DimensionSpec, ideal: string, joke: string): number {
  if (!joke || !ideal) return 0;

  const ji = spec.categories.indexOf(joke);
  const ii = spec.categories.indexOf(ideal);
  if (ji < 0 || ii < 0) return 0;

  const gap = Math.abs(ji - ii);
  if (gap === 0) return 1;
  if (gap === 1) return 0.5;
  return 0;
}

/* ---- Length: the one dimension the code classifies, not the LLM ----------
   Mirrors scoring/length.go. The backend never sends Length to the model, so
   the frontend can compute it locally and show it live as the writer types. */

export const LENGTH_SHORT_MAX = 15;   // Short:  ≤ 15 words
export const LENGTH_MEDIUM_MAX = 40;  // Medium: 16–40 words; Long: 41+

/* Go's isWhitespace recognises exactly these six. JavaScript's \s is wider —
   it also matches U+00A0 and friends — so splitting on \s would count
   "one two" as two words where the backend counts one. Text pasted from
   Google Docs or a chat window is full of non-breaking spaces, so this is a
   real divergence near the Short/Medium boundary, not a theoretical one. */
const GO_WHITESPACE = /[ \t\n\r\v\f]+/;

/** Whitespace-separated token count, matching scoring.WordCount exactly. */
export function wordCount(text: string): number {
  return text.split(GO_WHITESPACE).filter(token => token !== '').length;
}

export function classifyLength(text: string): 'Short' | 'Medium' | 'Long' {
  const n = wordCount(text);
  if (n <= LENGTH_SHORT_MAX) return 'Short';
  if (n <= LENGTH_MEDIUM_MAX) return 'Medium';
  return 'Long';
}

/** A joke's classified category per dimension, keyed by dimension id. */
export type Classification = Record<string, string>;
/** The instructor's hidden ideal, keyed by dimension id. No TITLE_FIT. */
export type IdealProfile = Record<string, string>;

/** One row per dimension: the joke's category, the ideal it was judged against
 *  (null for Title Fit, which has none), and the resulting fit. */
export interface DimRow {
  dim: DimensionSpec;
  level: string;
  ideal: string | null;
  fit: number;
}

/** Score every dimension. The single place a joke meets a profile — trueFit
 *  sums these, and the views decorate them. */
export function dimRows(classification: Classification, profile: IdealProfile): DimRow[] {
  return DIMENSIONS.map(dim => {
    const level = classification[dim.id] ?? '';
    const ideal = dim.hasIdeal ? (profile[dim.id] ?? '') : null;
    return { dim, level, ideal, fit: dimFit(dim.id, ideal ?? '', level) };
  });
}

/**
 * Sum of dim_fit across all six dimensions — the number the market buys on.
 * Range [0, 6]. Rounded to 2dp so a run of 0.5s doesn't drift in float.
 * Mirrors scoring.TrueFit.
 */
export function trueFit(classification: Classification, profile: IdealProfile): number {
  const sum = dimRows(classification, profile).reduce((acc, r) => acc + r.fit, 0);
  return Math.round(sum * 100) / 100;
}
