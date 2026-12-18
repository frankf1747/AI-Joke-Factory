import type { Batch, Joke } from '../types';
import { fmtDuration } from './format';

export type JokeState = 'with-marketing' | 'sold' | 'no-buyer' | 'not-released';

const buyersOf = (j: Joke): number => Number(j.sold_count ?? 0);

/** V2 renamed RATED to PROCESSED; the mock still says RATED. Both mean Marketing has finished. */
export const isProcessed = (b: Batch): boolean => b.status === 'PROCESSED' || b.status === 'RATED';

/** A published joke is sold once anyone has bought it, even if a Classic customer later swapped it out. */
function marketState(j: Joke): JokeState {
  return buyersOf(j) > 0 || j.first_sold_at ? 'sold' : 'no-buyer';
}

/**
 * The state of one joke, from `publish_status`, `sold_count` and `first_sold_at`.
 * The legacy mock has no `publish_status`: there the state comes from `is_published`,
 * and a joke in a batch that is not processed yet counts as with Marketing (pass the batch).
 */
export function jokeState(j: Joke, batch?: Batch): JokeState {
  switch (j.publish_status) {
    case 'PENDING': return 'with-marketing';
    case 'DISCARDED': return 'not-released';
    case 'PUBLISHED': return marketState(j);
  }
  if (batch && !isProcessed(batch)) return 'with-marketing';
  return j.is_published ? marketState(j) : 'not-released';
}

/** The text at a joke card's top right. `now` is epoch milliseconds. */
export function jokeDetail(j: Joke, now: number, batch?: Batch): string {
  switch (jokeState(j, batch)) {
    case 'with-marketing': return 'With Marketing';
    case 'sold': {
      const n = buyersOf(j);
      if (n === 0) return 'Sold before';
      const buyers = n === 1 ? '1 buyer' : `${n} buyers`;
      return j.sold_out ? `Sold out, ${buyers}` : buyers;
    }
    case 'no-buyer': {
      // Its text sold out under an earlier copy, so this one will never find a buyer.
      if (j.sold_out) return 'Copy of a sold-out joke';
      const since = j.published_at ? Date.parse(j.published_at) : NaN;
      return Number.isNaN(since)
        ? 'No buyer yet'
        : `No buyer yet, on market ${fmtDuration((now - since) / 1000)}`;
    }
    case 'not-released': return 'Not published by Marketing';
  }
}

/** The line on a batch row: "With Marketing", "4 on market, 12 buyers" or "None published". */
export function batchSummary(b: Batch): string {
  if (!isProcessed(b)) return 'With Marketing';
  const onMarket = b.jokes.filter((j) => isOnMarket(jokeState(j, b)));
  if (onMarket.length === 0) return 'None published';
  const buyers = onMarket.reduce((sum, j) => sum + buyersOf(j), 0);
  const tail = buyers === 0 ? 'no buyers yet' : buyers === 1 ? '1 buyer' : `${buyers} buyers`;
  return `${onMarket.length} on market, ${tail}`;
}

/** Whether Marketing published the joke to the market. */
export const isOnMarket = (s: JokeState): boolean => s === 'sold' || s === 'no-buyer';

/** Jokes by stage across all batches. Jokes still with Marketing are counted elsewhere. */
export function stageCounts(
  batches: Batch[],
): { sold: number; noBuyer: number; notReleased: number } {
  const counts = { sold: 0, noBuyer: 0, notReleased: 0 };
  for (const b of batches) {
    for (const j of b.jokes) {
      switch (jokeState(j, b)) {
        case 'sold': counts.sold++; break;
        case 'no-buyer': counts.noBuyer++; break;
        case 'not-released': counts.notReleased++; break;
      }
    }
  }
  return counts;
}
