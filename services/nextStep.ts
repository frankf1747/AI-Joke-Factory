/* The "Next step" line on the Joke Maker's screen: one sentence that tells
   the seat what to do now. Marketing has none: the course asked for it to go. Pure: the screen passes in what it already loads,
   time included (`now`), and the first rule that matches wins
   (docs/superpowers/specs/2026-10-11-lean-fees-next-step-design.md §6).
   An input the screen does not have yet is null, and the rule that needs it
   is skipped. */
import type { Batch } from '../types';

export type NextStepTone = 'info' | 'warn';
export interface NextStep { text: string; tone: NextStepTone }

export interface JokeMakerStepInput {
  now: number;
  roundActive: boolean;
  /** The final round has ended: the class is over and the debrief follows. */
  classOver: boolean;
  roundNumber: 1 | 2;
  /** Batches waiting on Marketing's desk (the team summary's unprocessed_batches); null = unknown. */
  marketingBacklog: number | null;
  /** ms epoch of the team's latest sent batch; null = none sent (or unknown). */
  lastSentAt: number | null;
  /** Joke count of the latest sent batch; null while it is unsplit (or unknown). */
  lastBatchJokes: number | null;
  /* No Marketing note here on purpose: students find the note inside the batch
     in the Value stream, so the Next step line never quotes it. */
}

/** Round 2: a last batch of at least this many jokes earns the small-batch hint. */
export const BIG_BATCH_JOKES = 6;
/** The Joke Maker is idle once this long has passed since the last batch. */
export const JM_IDLE_MS = 90_000;

/** The game has two rounds; once this one has ended the class moves to the debrief. */
export const FINAL_ROUND = 2;
/** After the final round has ended (before rule 1). */
export const CLASS_OVER_TEXT = 'Round over. Join the debrief.';

type RoundStatusOf = 'CONFIGURED' | 'ACTIVE' | 'ENDED' | null;
/** True once the final round has ENDED; between rounds (Round 1 ended, Round 2 not started) it is false. */
function classOverFrom(roundActive: boolean, statuses: Readonly<Record<1 | 2, RoundStatusOf>> | undefined): boolean {
  return !roundActive && statuses?.[FINAL_ROUND] === 'ENDED';
}

const info = (text: string): NextStep => ({ text, tone: 'info' });
const warn = (text: string): NextStep => ({ text, tone: 'warn' });

export function jokeMakerNextStep(i: JokeMakerStepInput): NextStep {
  if (i.classOver) return info(CLASS_OVER_TEXT);
  if (!i.roundActive) return info('Get your AI tool ready. The round starts soon.');
  if (i.roundNumber === 2 && i.lastBatchJokes != null && i.lastBatchJokes >= BIG_BATCH_JOKES) {
    return warn('Big batches wait longer for feedback. Try 2 or 3 jokes next.');
  }
  if (i.marketingBacklog === 0) {
    return info(i.roundNumber === 1
      ? "Marketing's desk is empty. Send your next batch of 5."
      : "Marketing's desk is empty. Send a small batch now.");
  }
  if (i.lastSentAt != null && i.now - i.lastSentAt >= JM_IDLE_MS) {
    return warn('No batch sent in 90 s. Keep the line moving.');
  }
  return info('Keep writing. Every batch is another chance to sell.');
}

/* ---- Inputs from what the screens already load ------------------------- */


/** The batch with the latest value of `at`; batches without it are skipped, ties go to the higher id. */
function latestBy(batches: readonly Batch[], at: (b: Batch) => number | undefined): Batch | null {
  let best: Batch | null = null;
  let bestAt = -Infinity;
  for (const b of batches) {
    const t = at(b);
    if (t == null || !Number.isFinite(t)) continue;
    if (t > bestAt || (t === bestAt && best != null && b.batch_id > best.batch_id)) {
      best = b;
      bestAt = t;
    }
  }
  return best;
}

const finiteOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The Joke Maker's inputs: its own team's batches and team summary. */
export function jokeMakerInputFrom(a: {
  now: number;
  roundActive: boolean;
  round: number;
  /** Round 1 and Round 2 statuses, when the screen knows them. */
  roundStatuses?: Readonly<Record<1 | 2, RoundStatusOf>>;
  teamSummary: { unprocessed_batches?: number } | null;
  batches: readonly Batch[];
}): JokeMakerStepInput {
  const lastSent = latestBy(a.batches, b => b.submittedAt);
  return {
    now: a.now,
    roundActive: a.roundActive,
    classOver: classOverFrom(a.roundActive, a.roundStatuses),
    roundNumber: a.round === 2 ? 2 : 1,
    marketingBacklog: finiteOrNull(a.teamSummary?.unprocessed_batches),
    lastSentAt: lastSent?.submittedAt ?? null,
    lastBatchJokes: lastSent && lastSent.jokes.length > 0 ? lastSent.jokes.length : null,
  };
}
