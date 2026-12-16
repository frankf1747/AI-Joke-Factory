import { describe, expect, it } from 'vitest';
import { averageWipByRound, bestSellers, jokeOutcomes, neverSoldByRound, outcomeLine } from './debriefStory';
import { leanChartsFixture } from './leanCharts.testdata';
import type { LeanChartsBatch } from '../types/api';
import type { ApiMarketItem } from '../types';

const res = leanChartsFixture();
const withBatches = (batches: LeanChartsBatch[]) => leanChartsFixture({ teams: [{ ...res.teams[0], batches }] });
const batch = (over: Partial<LeanChartsBatch>): LeanChartsBatch => ({
  seq: 1, sent_s: 10, processed_s: 40, jokes: 5, split: true, published: 0, discarded: 0, sold: 0, first_sale_s: null, ...over,
});

describe('jokeOutcomes', () => {
  it('splits every joke made into sold, never sold and wasted, and the parts add up', () => {
    // 5 (2 sold, 2 unsold, 1 discarded) + 3 discarded + 5 sold.
    const o = jokeOutcomes(1, res, true)!;
    expect(o).toMatchObject({ sold: 7, neverSold: 2, wasted: 4, withMarketing: 0, made: 13 });
    expect(o.sold + o.neverSold + o.wasted + o.withMarketing).toBe(o.made);
    expect(outcomeLine(o)).toBe('Round 1: 13 jokes made, 54% sold.');
  });

  it('what Marketing never decided is still with Marketing while the round runs, and wasted once it ends', () => {
    const r = withBatches([batch({ processed_s: null, jokes: 4 })]);
    expect(jokeOutcomes(2, r, false)).toMatchObject({ withMarketing: 4, wasted: 0, made: 4 });
    expect(jokeOutcomes(2, r, true)).toMatchObject({ withMarketing: 0, wasted: 4, made: 4 });
    expect(outcomeLine(jokeOutcomes(2, r, false)!)).toBe('Round 2 so far: 4 jokes made, 0% sold.');
  });

  it('an unopened batch is 5 jokes in Round 1, and left out with a count in Round 2, where its size is unknown', () => {
    const r = withBatches([batch({ split: false, processed_s: null }), batch({ seq: 2, jokes: 2, published: 2, sold: 1 })]);
    expect(jokeOutcomes(1, r, true)).toMatchObject({ made: 7, wasted: 5, unopenedBatches: 0 });
    expect(jokeOutcomes(2, r, true)).toMatchObject({ made: 2, wasted: 0, unopenedBatches: 1 });
  });

  it('is null before the round starts', () => {
    expect(jokeOutcomes(2, null, false)).toBeNull();
    expect(jokeOutcomes(2, leanChartsFixture({ started_at: null }), false)).toBeNull();
  });
});

describe('two rounds per team', () => {
  it('Round 1 is the bar, with no dots, until Round 2 starts', () => {
    const m = neverSoldByRound(res, leanChartsFixture({ started_at: null }), { '1': 'Punchliners' });
    expect(m.barRound).toBe(1);
    expect(m.rows.map(r => [r.team, r.r1?.text ?? null, r.r2])).toEqual([['Punchliners', '50%', null], ['Team 2', '0%', null], ['Team 3', null, null]]);
  });

  it('then Round 2 sets the order, and a team that played one round has only that mark', () => {
    const r2 = leanChartsFixture({ teams: [
      { ...res.teams[0], batches: [batch({ published: 4, sold: 4 })] },
      { ...res.teams[2], batches: [batch({ published: 4, sold: 1 })] },
    ] });
    const m = neverSoldByRound(res, r2);
    expect(m.barRound).toBe(2);
    expect(m.rows.map(r => [r.teamId, r.r1?.text ?? null, r.r2?.text ?? null])).toEqual([[3, null, '75%'], [1, '50%', '0%'], [2, '0%', null]]);
  });

  it('work in process is the average over the round, and a team that sent nothing has no mark', () => {
    const rows = averageWipByRound(res, null).rows;
    // Team 2: (0 + 0 + 2 + 5) / 4; Team 1: (0 + 5 + 0 + 0) / 4.
    expect(rows.map(r => [r.teamId, r.r1?.value ?? null])).toEqual([[2, 1.75], [1, 1.25], [3, null]]);
    expect(rows[0].r1?.detail).toBe('1.8 jokes waiting on average');
  });
});

describe('bestSellers', () => {
  it('takes the jokes with the most sales and never one with none', () => {
    const item = (joke_id: number, sold_count: number) => ({ joke_id, sold_count, joke_text: '', joke_title: '', team_id: 1, team_name: 'T' }) as ApiMarketItem;
    expect(bestSellers([item(1, 2), item(2, 0), item(3, 9), item(4, 2)]).map(i => i.joke_id)).toEqual([3, 1, 4]);
    expect(bestSellers([item(2, 0)])).toEqual([]);
  });
});
