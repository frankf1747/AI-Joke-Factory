import { describe, expect, it } from 'vitest';
import {
  LEAN_CHART_COLORS, NO_BATCHES_TEXT,
  discardsForInstructor, discardsSeries, isNotLeanRound, leanChartsPanel, leanRoundFlags, minuteTicks,
  neverSoldRows, resolveLeanChartsRound,
} from './leanCharts';
import { leanChartsFixture } from './leanCharts.testdata';

const res = leanChartsFixture();

describe('colours', () => {
  it('use the chart tokens from index.css', () => {
    expect(LEAN_CHART_COLORS).toEqual({
      storage: 'var(--chart-storage)', sold: 'var(--selling)', unsold: 'var(--chart-unsold)', discarded: 'var(--chart-discards)',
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

describe('neverSoldRows', () => {
  it('gives each team its published jokes that never sold, highest share first', () => {
    // Team 1: 4 released, 2 sold; Team 2: 5 released, all sold; Team 3: nothing released.
    const rows = neverSoldRows(res, { '1': 'Punchliners' });
    expect(rows.map(r => r.teamId)).toEqual([1, 2, 3]);
    expect(rows[0]).toEqual({ teamId: 1, team: 'Punchliners', released: 4, neverSold: 2, share: 0.5 });
    expect(rows[1]).toMatchObject({ released: 5, neverSold: 0, share: 0 });
    expect(rows[2]).toMatchObject({ released: 0, neverSold: 0, share: null });
  });
  it('is empty without data', () => {
    expect(neverSoldRows(null)).toEqual([]);
  });
});

describe('discards over time', () => {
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
