/* What Marketing's desk shows after it presses Release (or Discard batch):
   the toast and what the publish charged. Pure and JSX-free so the rules are
   testable without React (views/marketingRelease.test.ts).

   - The publish succeeded: the toast says what went to market and what it cost.
   - It failed: no toast (context.publishBatch has already alerted). */
import { fmt$ } from '../config/brand';

export interface ReleaseOutcomeInput {
  /** Whether the backend accepted the publish. */
  ok: boolean;
  /** Jokes released to market (0 for a whole-batch discard). */
  releasedCount: number;
  /** Jokes in the batch. */
  batchSize: number;
  costOfPublishing: number;
  costOfDiscard: number;
}

export interface ReleaseOutcome {
  toast: string | null;
  /** What the publish charged: published × costOfPublishing + discarded × costOfDiscard. */
  cost: number;
}

/** What a publish charges: the sold jokes at the listing fee, the rest at the discard fee, to the cent. */
export function releaseCost(sold: number, batchSize: number, costOfPublishing: number, costOfDiscard: number): number {
  const discarded = Math.max(0, batchSize - sold);
  /* Round to cents so float noise (0.1 × 3 + 0.01 × 2) never reaches the toast or the tally. */
  return Math.round((sold * costOfPublishing + discarded * costOfDiscard) * 100) / 100;
}

export function releaseOutcome(i: ReleaseOutcomeInput): ReleaseOutcome {
  if (!i.ok) return { toast: null, cost: 0 };
  /* The jokes not released are discarded, and both are charged at publish. */
  const discarded = Math.max(0, i.batchSize - i.releasedCount);
  const cost = releaseCost(i.releasedCount, i.batchSize, i.costOfPublishing, i.costOfDiscard);
  // A charge of $0 (no listing, discards free: the two-cost default) is not a fee, so it is not shown.
  const charge = cost > 0 ? ` · −${fmt$(cost)}` : '';
  const base = i.releasedCount === 0
    ? `Passed on this batch · ${i.batchSize} joke${i.batchSize > 1 ? 's' : ''} discarded${charge}`
    : `Published ${i.releasedCount} joke${i.releasedCount > 1 ? 's' : ''}${discarded > 0 ? ` · ${discarded} discarded` : ''}${charge}`;
  return { toast: base, cost };
}
