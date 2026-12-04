import { describe, expect, it } from 'vitest';
import { CELEBRATION_GAP_MS, INITIAL_SALE_WATCH, celebrationText, nextSaleWatch, type SaleWatch } from './saleCelebration';

/** Runs polls through nextSaleWatch and lists what each one celebrated. */
function run(polls: Array<{ round: number | null; sales: number | null; at: number }>): number[] {
  let state: SaleWatch = INITIAL_SALE_WATCH;
  return polls.map(p => {
    const step = nextSaleWatch(state, p, p.at);
    state = step.state;
    return step.celebrate;
  });
}

describe('nextSaleWatch', () => {
  it('takes the first figure of a round as the starting point, then celebrates each rise', () => {
    expect(run([
      { round: 1, sales: 4, at: 0 },
      { round: 1, sales: 4, at: 5_000 },
      { round: 1, sales: 5, at: 10_000 },
      { round: 1, sales: 7, at: 30_000 },
    ])).toEqual([0, 0, 1, 2]);
  });

  it('waits at least the gap between balloons and adds the sales in between to the next one', () => {
    expect(run([
      { round: 1, sales: 0, at: 0 },
      { round: 1, sales: 1, at: 1_000 },
      { round: 1, sales: 2, at: 3_000 },
      { round: 1, sales: 3, at: 6_000 },
      { round: 1, sales: 3, at: 1_000 + CELEBRATION_GAP_MS },
    ])).toEqual([0, 1, 0, 0, 2]);
  });

  it('starts over in a new round, and after a missing or lower figure', () => {
    expect(run([
      { round: 1, sales: 3, at: 0 },
      { round: 2, sales: 0, at: 20_000 },
      { round: 2, sales: 1, at: 40_000 },
      { round: 2, sales: null, at: 60_000 },
      { round: 2, sales: 2, at: 80_000 },
      { round: 2, sales: 0, at: 100_000 },
      { round: 2, sales: 1, at: 120_000 },
    ])).toEqual([0, 0, 1, 0, 0, 0, 1]);
  });
});

describe('celebrationText', () => {
  it('says a joke for one sale and the count for more', () => {
    expect(celebrationText(1)).toBe('Congratulations, you sold a joke!');
    expect(celebrationText(3)).toBe('Congratulations, you sold 3 jokes!');
  });
});
