/* Marketing desk decisions, pure and JSX-free so the rules are testable
   (services/desk.test.ts). Consumed by views/QualityControl.tsx. */
import type { Batch } from '../types';
import { isProcessed, isOnMarket, jokeState } from './jokeState';

/** The team's batches waiting behind the one on the desk, next up first: every
    SUBMITTED batch but the desk's, oldest submission first (then by id).
    `released` are batches this screen just released: the batch list still says
    SUBMITTED for them until its next poll, and they must not flash back into
    the queue meanwhile. */
export function waitingBatchIds(
  batches: readonly Batch[],
  deskBatchId: number | null,
  released: ReadonlySet<number> = new Set(),
): number[] {
  return batches
    .filter(b => b.status === 'SUBMITTED' && b.batch_id !== deskBatchId && !released.has(b.batch_id))
    .sort((a, b) => (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity) || a.batch_id - b.batch_id)
    .map(b => b.batch_id);
}

/** The queue count right after a release: the released batch no longer waits. The next
    queue/count overwrites it; until then this keeps the empty desk header from lagging. */
export function queueSizeAfterRelease(queueSize: number | null): number | null {
  return queueSize === null ? null : Math.max(0, queueSize - 1);
}

export interface SplitStatusInput {
  /** Pieces already cut. The uncut remainder is not a joke yet. */
  cuts: number;
  remainder: string;
  round: 1 | 2;
  batchSize: number;
  /** Round 2 batch limit. */
  limit: number;
}

export interface SplitStatus {
  /** Jokes the split will produce: the cut pieces. */
  count: number;
  valid: boolean;
  message: string;
}

export function splitStatus(a: SplitStatusInput): SplitStatus {
  const count = a.cuts;
  if (a.remainder.trim() !== '') {
    return {
      count, valid: false,
      message: count === 0 ? 'Split at least one joke first.' : 'Split the remaining text to finish.',
    };
  }
  if (count === 0) return { count, valid: false, message: 'Split at least one joke first.' };
  if (a.round === 1) {
    return count === a.batchSize
      ? { count, valid: true, message: 'All split. Check the jokes, then confirm.' }
      : { count, valid: false, message: `Round 1 needs exactly ${a.batchSize} jokes; you have ${count}.` };
  }
  return count <= a.limit
    ? { count, valid: true, message: 'All split. Check the jokes, then confirm.' }
    : { count, valid: false, message: `Round 2 allows 1 to ${a.limit} jokes; you have ${count}.` };
}

export interface LatestRelease {
  batchId: number;
  published: number;
  discarded: number;
}

/** This team's most recently processed batch (largest ratedAt; the list is sorted by id),
    or null when none has been released yet. Published and discarded are read through
    jokeState, so legacy jokes without publish_status fall back to is_published. */
export function latestRelease(batches: Batch[]): LatestRelease | null {
  let best: Batch | null = null;
  for (const b of batches) {
    if (!isProcessed(b) || b.ratedAt === undefined || Number.isNaN(b.ratedAt)) continue;
    if (best === null || b.ratedAt > (best.ratedAt as number)) best = b;
  }
  if (best === null) return null;
  const states = best.jokes.map(j => jokeState(j, best as Batch));
  return {
    batchId: best.batch_id,
    published: states.filter(isOnMarket).length,
    discarded: states.filter(st => st === 'not-released').length,
  };
}
