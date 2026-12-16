import { describe, expect, it } from 'vitest';
import {
  LEAN_CHART_COLORS, NO_BATCHES_TEXT, NO_RELEASES_TEXT,
  batchSellThrough, classNeverSoldShare, classSellThrough, cyclesForInstructor,
  discardsForInstructor, discardsSeries, isNotLeanRound,
  isTooRecentToJudge, leanChartsPanel, leanJudgeTiming, leanRoundFlags, minuteTicks,
  neverSoldRows, resolveLeanChartsRound,
} from './leanCharts';
import { leanChartsFixture } from './leanCharts.testdata';
import type { LeanChartsResponse } from '../types/api';

const res = leanChartsFixture();
const avg = res.class_average;

describe('colours', () => {
  it('use the chart tokens from index.css', () => {
    expect(LEAN_CHART_COLORS).toEqual({
      shipping: 'var(--chart-shipping)', storage: 'var(--chart-storage)', hosting: 'var(--chart-hosting)',
      neverSold: 'var(--chart-never-sold)', discarded: 'var(--chart-discards)',
      round1: 'var(--chart-round-1)', round2: 'var(--chart-round-2)', classAverage: 'var(--ink-3)',
    });
  });
});

describe('isNotLeanRound', () => {
  it('is true only for a 409 whose message names NOT_LEAN_ROUND', () => {
    expect(isNotLeanRound({ status: 409, message: 'conflict: NOT_LEAN_ROUND: lean charts exist only for LEAN rounds' })).toBe(true);
    expect(isNotLeanRound({ status: 409, message: 'WIP_LIMIT_REACHED' })).toBe(false);
    expect(isNotLeanRound({ status: 500, message: 'NOT_LEAN_ROUND' })).toBe(false);
    expect(isNotLeanRound(null)).toBe(false);
  });
});

describe('leanRoundFlags', () => {
  it('follows the stats rows when there are any', () => {
    expect(leanRoundFlags([{ lean: {} }], [{ lean: undefined }], 1, 'CLASSIC')).toEqual({ 1: true, 2: false });
    // Rows without lean win over a config that says LEAN.
    expect(leanRoundFlags([{ lean: undefined }], [], 1, 'LEAN')).toEqual({ 1: false, 2: false });
  });
  it('falls back to the current round config before stats arrive', () => {
    expect(leanRoundFlags(undefined, [], 1, 'LEAN')).toEqual({ 1: true, 2: false });
    expect(leanRoundFlags([], null, 2, 'LEAN')).toEqual({ 1: false, 2: true });
    expect(leanRoundFlags([], [], 2, 'CLASSIC')).toEqual({ 1: false, 2: false });
  });
});

describe('neverSoldRows (chart 1)', () => {
  it('gives each team its published jokes that never sold, highest share first', () => {
    // Team 1: 4 released, 2 sold; Team 2: 5 released, all sold; Team 3: nothing released.
    const rows = neverSoldRows(res, { '1': 'Punchliners' });
    expect(rows.map(r => r.teamId)).toEqual([1, 2, 3]);
    expect(rows[0]).toEqual({ teamId: 1, team: 'Punchliners', released: 4, neverSold: 2, share: 0.5 });
    expect(rows[1]).toMatchObject({ released: 5, neverSold: 0, share: 0 });
    expect(rows[2]).toMatchObject({ released: 0, neverSold: 0, share: null });
  });
  it('pools the class share over every published joke', () => {
    expect(classNeverSoldShare(neverSoldRows(res))).toBeCloseTo(2 / 9);
    expect(classNeverSoldShare(neverSoldRows(null))).toBeNull();
    expect(neverSoldRows(null)).toEqual([]);
  });
});

describe('discards over time (chart 3)', () => {
  it('steps the class total up at each decision with discards, and carries it to now', () => {
    // Team 1 discards 1 at 40 s and 3 at 150 s; the clock reads 180 s.
    expect(discardsSeries(res)).toEqual([
      { minute: 0, total: 0 }, { minute: 40 / 60, total: 1 }, { minute: 150 / 60, total: 4 }, { minute: 3, total: 4 },
    ]);
    expect(discardsSeries(null)).toEqual([]);
  });
  it('counts nothing for a batch still waiting for Marketing', () => {
    const waiting = leanChartsFixture({
      teams: [{ ...res.teams[0], batches: [{ ...res.teams[0].batches[0], processed_s: null }] }],
    });
    expect(discardsSeries(waiting).map(p => p.total)).toEqual([0, 0]);
  });
  it('draws one line per started round, and says when nothing was sent', () => {
    const m = discardsForInstructor(res, leanChartsFixture({ started_at: null, teams: [] }));
    expect(m.series.map(s => [s.name, s.color])).toEqual([['Round 1', LEAN_CHART_COLORS.round1]]);
    expect(m.emptyText).toBeNull();
    expect(discardsForInstructor(null, null).emptyText).toBe(NO_BATCHES_TEXT);
  });
});

describe('sell-through (chart 4)', () => {
  it('skips batches with nothing published', () => {
    expect(batchSellThrough(res.teams[0], leanJudgeTiming(res))).toEqual([
      { minute: 10 / 60, rate: 0.5, label: 'Batch 1: 2 of 4 sold', pending: false },
    ]);
    expect(batchSellThrough(null)).toEqual([]);
  });
  it('drops class samples with no value', () => {
    const pts = classSellThrough(avg, leanJudgeTiming(res));
    expect(pts).toHaveLength(1);
    expect(pts[0].minute).toBe(0);
    expect(pts[0].rate).toBeCloseTo(7 / 9);
  });
});

describe('cyclesForInstructor', () => {
  it('shows the class line per round by default', () => {
    const m = cyclesForInstructor(res, null);
    expect(m.series.map(s => s.key)).toEqual(['r1-class']);
    expect(m.series[0].name).toBe('Round 1');
    expect(m.series[0].color).toBe(LEAN_CHART_COLORS.round1);
    expect(m.series[0].dashed).toBe(false);
    expect(m.emptyText).toBeNull();
  });
  it('says why it is empty', () => {
    const noBatches: LeanChartsResponse = leanChartsFixture({
      teams: res.teams.map(t => ({ ...t, batches: [] })),
      class_average: { ...avg, sell_through: avg.sell_through.map(s => ({ ...s, value: null })) },
    });
    expect(cyclesForInstructor(noBatches, null).emptyText).toBe(NO_BATCHES_TEXT);
    const unreleased: LeanChartsResponse = leanChartsFixture({
      teams: [{ ...res.teams[0], batches: [res.teams[0].batches[1]] }],
      class_average: { ...avg, sell_through: avg.sell_through.map(s => ({ ...s, value: null })) },
    });
    expect(cyclesForInstructor(unreleased, null).emptyText).toBe(NO_RELEASES_TEXT);
    expect(cyclesForInstructor(null, null).emptyText).toBe(NO_BATCHES_TEXT);
  });
});

describe('resolveLeanChartsRound / leanChartsPanel', () => {
  const both = { 1: true, 2: true };
  it('after a reset into a Lean R1, a stale R2 pick falls back to the live round', () => {
    expect(resolveLeanChartsRound(2, { 1: true, 2: false }, 1, false)).toBe(1);
    expect(resolveLeanChartsRound(2, { 1: true, 2: false }, 1, true)).toBe(1);
  });
  it('after a reset into a Classic R1 not yet started, shows the live round', () => {
    expect(resolveLeanChartsRound(2, { 1: false, 2: false }, 1, false)).toBe(1);
  });
  it('keeps a pick while both rounds are Lean', () => {
    expect(resolveLeanChartsRound(1, both, 2, true)).toBe(1);
    expect(resolveLeanChartsRound(1, both, 2, false)).toBe(1);
  });
  it('between a Lean R1 and a Classic R2 not yet started, keeps R1 for the debrief', () => {
    const flags = { 1: true, 2: false };
    expect(resolveLeanChartsRound(1, flags, 2, false)).toBe(1);
    // The dashboard follows the live round (pick 2) when R2 is configured: R1 still shows.
    expect(resolveLeanChartsRound(2, flags, 2, false)).toBe(1);
    expect(leanChartsPanel(1, flags, { 1: false, 2: false })).toBe('charts');
  });
  it('a Lean R1 followed by a Classic live R2 shows the live round (Classic cards)', () => {
    const r = resolveLeanChartsRound(1, { 1: true, 2: false }, 2, true);
    expect(r).toBe(2);
    expect(leanChartsPanel(r, { 1: true, 2: false }, { 1: false, 2: false })).toBe('classic');
  });
  it('a Classic-only game shows the Classic notice', () => {
    const flags = { 1: false, 2: false };
    const r = resolveLeanChartsRound(1, flags, 1, false);
    expect(leanChartsPanel(r, flags, { 1: false, 2: false })).toBe('classic');
  });
  it('a transient 409 NOT_LEAN_ROUND in a Lean round shows nothing, not the Classic notice, for that round only', () => {
    expect(leanChartsPanel(2, both, { 1: false, 2: true })).toBe('none');
    expect(leanChartsPanel(1, both, { 1: false, 2: true })).toBe('charts');
  });
  it('a Classic round answering 409 still shows the Classic notice', () => {
    expect(leanChartsPanel(1, { 1: false, 2: false }, { 1: true, 2: false })).toBe('classic');
  });
});

describe('minuteTicks', () => {
  it('uses half minutes under three minutes', () => {
    expect(minuteTicks(0)).toEqual([0]);
    expect(minuteTicks(0.8)).toEqual([0, 0.5, 1]);
    expect(minuteTicks(2.2)).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
  });
  it('uses whole minutes with at most eight ticks, ending at or after the max', () => {
    expect(minuteTicks(3)).toEqual([0, 1, 2, 3]);
    expect(minuteTicks(7)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(minuteTicks(7.5)).toEqual([0, 2, 4, 6, 8]);
    expect(minuteTicks(15)).toEqual([0, 3, 6, 9, 12, 15]);
    expect(minuteTicks(30)).toEqual([0, 5, 10, 15, 20, 25, 30]);
    for (const max of [3.1, 9, 14, 21, 44, 59, 61, 200]) {
      const ticks = minuteTicks(max);
      expect(ticks[0]).toBe(0);
      expect(ticks.length).toBeLessThanOrEqual(8);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
      expect(ticks.every(Number.isInteger)).toBe(true);
    }
  });
});

describe('too recent to judge (chart 4)', () => {
  // Fixture: sample 60 s, so the arrival window is 900 s and a batch is judged
  // only when at least 120 s old and sent before 840 s.
  const at = (clockEnd: string, over: Partial<LeanChartsResponse> = {}) =>
    leanChartsFixture({ clock_end: clockEnd, ...over });
  const batch = (sent_s: number) => ({ seq: 1, sent_s, jokes: 4, published: 4, sold: 1, first_sale_s: null });
  const team = (sent_s: number) => ({ ...res.teams[0], batches: [batch(sent_s)] });

  it('times from the response: elapsed from started_at to clock_end, and sample_seconds', () => {
    expect(leanJudgeTiming(res)).toEqual({ elapsed: 180, sample: 60 });
    expect(leanJudgeTiming(leanChartsFixture({ started_at: null }))).toBeNull();
    expect(leanJudgeTiming(null)).toBeNull();
  });
  it('a batch sent less than two samples ago is pending', () => {
    const t = { elapsed: 180, sample: 60 };
    expect(isTooRecentToJudge(61, t)).toBe(true);
    expect(isTooRecentToJudge(60, t)).toBe(false);
    expect(batchSellThrough(team(100), t)).toEqual([
      { minute: 100 / 60, rate: 0.25, label: 'Batch 1: 1 of 4 sold', pending: true },
    ]);
  });
  it('a batch sent in the last sample of the arrival window or after it is pending', () => {
    const t = { elapsed: 1200, sample: 60 };
    expect(isTooRecentToJudge(840, t)).toBe(true);
    expect(isTooRecentToJudge(1000, t)).toBe(true);
    expect(isTooRecentToJudge(839, t)).toBe(false);
    expect(batchSellThrough(team(850), t)[0].pending).toBe(true);
  });
  it('an old batch inside the window stays solid', () => {
    expect(batchSellThrough(team(800), { elapsed: 1200, sample: 60 })[0].pending).toBe(false);
  });
  it('with steady arrivals there is no window: only a batch sent in the last two samples is pending', () => {
    const t = { elapsed: 1800, sample: 60, steady: true };
    expect(isTooRecentToJudge(1000, t)).toBe(false);
    expect(isTooRecentToJudge(1700, t)).toBe(true);
    expect(leanJudgeTiming(res, true)).toEqual({ elapsed: 180, sample: 60, steady: true });
    const full = { ...avg, sell_through: [0, 840, 900, 1200].map(t => ({ t, value: 0.5 })) };
    expect(classSellThrough(full, t).map(p => p.minute * 60)).toEqual([0, 840, 900, 1200]);
    expect(classSellThrough(full, { elapsed: 1800, sample: 60 }).map(p => p.minute * 60)).toEqual([0]);
  });
  it('without timing nothing is pending', () => {
    expect(batchSellThrough(team(100))[0].pending).toBe(false);
    expect(batchSellThrough(team(100), null)[0].pending).toBe(false);
  });
  it('running round (clock_end = now) vs ended round', () => {
    const running = at('2026-10-06T10:03:00Z', { teams: [team(100)] });
    const ended = at('2026-10-06T10:10:00Z', { teams: [team(100)] });
    expect(batchSellThrough(running.teams[0], leanJudgeTiming(running))[0].pending).toBe(true);
    expect(batchSellThrough(ended.teams[0], leanJudgeTiming(ended))[0].pending).toBe(false);
  });
  it('drops class samples whose bucket starts at or after the cut', () => {
    const full = { ...avg, sell_through: [0, 60, 120, 180].map(t => ({ t, value: 0.5 })) };
    // Running: cut = min(180 - 120, 900 - 60) = 60.
    expect(classSellThrough(full, { elapsed: 180, sample: 60 }).map(p => p.minute * 60)).toEqual([0]);
    // Ended long ago: cut = min(600 - 120, 840) = 480, so all four stay.
    expect(classSellThrough(full, { elapsed: 600, sample: 60 })).toHaveLength(4);
    // Window: sample 10 s, cut = min(600 - 20, 150 - 10) = 140.
    expect(classSellThrough(full, { elapsed: 600, sample: 10 }).map(p => p.minute * 60)).toEqual([0, 60, 120]);
    expect(classSellThrough(full).every(p => p.pending === false)).toBe(true);
    const running = at('2026-10-06T10:03:00Z', { class_average: full });
    expect(cyclesForInstructor(running, null).series[0].points).toHaveLength(1);
    expect(cyclesForInstructor(at('2026-10-06T10:10:00Z', { class_average: full }), null).series[0].points).toHaveLength(4);
  });
});
