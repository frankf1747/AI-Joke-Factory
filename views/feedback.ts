/* ============================ Team customer feedback ============================
   GET /v1/rounds/{rid}/teams/{tid}/feedback, mapped for rendering.

   Only Marketing's screen (views/QualityControl.tsx) renders it; the Joke
   Maker no longer loads it (context.tsx TEAM_FEEDBACK_ROLES). The payload is
   scoped to the TEAM, not to a batch or a seat — the backend returns every
   joke the team released this round, newest first (core/usecase/feedback.go).

   Marketing's panel used to invent its own data: it scored each joke against
   config/dimensions' DEFAULT_IDEAL_PROFILE — the frontend's hardcoded default,
   NOT the round's real ideal, which the instructor configures and the scoring
   engine actually uses — then picked three dimensions from a hash of the joke
   id and drew a proximity bar. Two bugs in one: the numbers were fiction, and a
   graded distance-to-ideal reveal leaks more than the learning design allows.
   Teams are meant to reverse-engineer the hidden ideal from partial feedback;
   a per-dimension "how far off" bar would let them solve the profile without
   ever selling a joke.

   So the backend sends dimension IDS ONLY — no numbers, no categories, no ideal
   levels — and this mapper keeps it that way. A dimension either passed or
   needs work. Nothing here may carry a score. The one extra: for a missed
   dimension on an ordered scale the backend may send a direction (LOWER or
   HIGHER), shown as a word such as "shorter". It says which way to move, never
   how far, so teams close in on the ideal over several batches.

   Since the course's December 2026 requests, every published joke, sold or
   not, also carries `dimensions` once it is judged: all six criteria, each
   with the joke's own level ("Animals", "Short") and whether it landed. That
   is still no score and no ideal. Marketing's card shows the missed ones in red
   with their level (why it did not sell) and the landed ones in green, name only. The payload also lists every published joke, not the
   latest few, and how many times each sold.

   Pure and JSX-free so the mapping is testable without React
   (views/feedback.test.ts). */

import { dimById } from '../config/dimensions';
import type { TeamFeedbackResponse } from '../types/api';

export interface FeedbackDim {
  /** The backend enum id, e.g. 'WORDPLAY'. */
  id: string;
  /** Display label from the dimension catalog, falling back to the raw id so a
      dimension added upstream renders as itself rather than vanishing. */
  label: string;
  /** Missed dimensions on an ordered scale: which way to move, as a word
      ("shorter", "simpler"). Absent when there is no direction to give. */
  direction?: string;
}

/** The word for each direction on each ordered scale. LOWER = toward the
    first category of the scale (core/domain/scoring/dimensions.go). */
export const DIRECTION_WORDS: Record<string, { LOWER: string; HIGHER: string }> = {
  LENGTH: { LOWER: 'shorter', HIGHER: 'longer' },
  COMPLEXITY: { LOWER: 'simpler', HIGHER: 'more complex' },
  WORDPLAY: { LOWER: 'less wordplay', HIGHER: 'more wordplay' },
};

/** "Length: shorter", or just the label when there is no direction. */
export const dimWithDirection = (d: FeedbackDim): string => (d.direction ? `${d.label}: ${d.direction}` : d.label);

/** One criterion of a sold joke: the joke's level on it and whether it landed. */
export interface FeedbackLevel {
  id: string;
  label: string;
  /** The raw category, e.g. 'Animals|Work'. */
  category: string;
  landed: boolean;
}

export interface FeedbackRow {
  joke_id: number;
  joke_title: string;
  /** The joke itself, from the team's batch list; '' when it is not loaded yet. */
  joke_text: string;
  was_bought: boolean;
  /** How many times it sold this round, returns included. Older backends: 1 if bought, else 0. */
  sold_count: number;
  /** Reached the round's most sales per joke (with the team's copies of it). */
  sold_out: boolean;
  /** Six boxes for a joke that sold; [] otherwise. Never a score, only landed or not. */
  levels: FeedbackLevel[];
  good: FeedbackDim[];
  improve: FeedbackDim[];
  /** Set only when the customer counted more than one joke in this release. */
  joke_count?: number;
}

/** Why a release that holds several jokes never sells, in Marketing's words. */
export const severalJokesNote = (count: number): string =>
  `This is ${count} jokes published as one, so no customer will buy it. Cut them apart before you publish.`;

/** Joke text by joke id, from the team's batches: the feedback payload carries titles only. */
export function jokeTextsOf(batches: ReadonlyArray<{ jokes: ReadonlyArray<{ joke_id: number; joke_text?: string; content?: string }> }>): Map<number, string> {
  const out = new Map<number, string>();
  for (const b of batches) {
    for (const j of b.jokes) {
      const text = j.joke_text ?? j.content;
      if (text) out.set(Number(j.joke_id), text);
    }
  }
  return out;
}

export function toFeedbackRows(
  payload: TeamFeedbackResponse | null | undefined,
  texts: ReadonlyMap<number, string> = new Map(),
): FeedbackRow[] {
  const toDims = (ids: readonly string[] | null | undefined): FeedbackDim[] =>
    (ids ?? []).map(id => ({ id, label: dimById(id)?.label ?? id }));
  return (payload?.jokes ?? []).map(j => ({
    ...((j.joke_count ?? 1) > 1 ? { joke_count: j.joke_count } : {}),
    joke_id: j.joke_id,
    joke_title: j.joke_title,
    joke_text: texts.get(j.joke_id) ?? '',
    was_bought: j.was_bought,
    sold_count: j.sold_count ?? (j.was_bought ? 1 : 0),
    sold_out: j.sold_out ?? false,
    levels: (j.dimensions ?? []).map(d => ({
      id: d.dimension, label: dimById(d.dimension)?.label ?? d.dimension, category: d.category, landed: d.landed,
    })),
    good: toDims(j.good_dimensions),
    improve: toDims(j.improve_dimensions).map(d => {
      const hint = (j.improve_hints as Record<string, string> | undefined)?.[d.id];
      const words = DIRECTION_WORDS[d.id];
      const direction = hint === 'LOWER' || hint === 'HIGHER' ? words?.[hint] : undefined;
      return direction ? { ...d, direction } : d;
    }),
  }));
}
