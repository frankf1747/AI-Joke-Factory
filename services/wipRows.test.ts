import { describe, expect, it } from 'vitest';
import { wipAverageNow, wipPeak, wipRows } from './wipRows';
import { leanChartsFixture } from './leanCharts.testdata';

describe('wipRows (Work-in-process inventory)', () => {
  it('ranks every team by the jokes waiting for Marketing at the latest sample, most first', () => {
    // Latest sample: Team 1 waits 0 (2 on the market do not count), Team 2 waits 5, Team 3 nothing;
    // class average 5/3.
    const rows = wipRows(leanChartsFixture());
    expect(rows.map(r => r.teamId)).toEqual([2, 1, 3]);
    expect(rows[0]).toMatchObject({ teamName: 'Team 2', waiting: 5, aboveAverage: true });
    expect(rows[1]).toMatchObject({ waiting: 0, aboveAverage: false });
    expect(rows[2]).toMatchObject({ waiting: 0, aboveAverage: false });
  });

  it('keeps each team\'s waiting series and the class average over the round', () => {
    const [top] = wipRows(leanChartsFixture());
    expect(top.series).toEqual([{ t: 0, waiting: 0 }, { t: 60, waiting: 0 }, { t: 120, waiting: 2 }, { t: 180, waiting: 5 }]);
    expect(top.avgSeries.map(p => p.t)).toEqual([0, 60, 120, 180]);
    expect(top.avgSeries[2].waiting).toBeCloseTo(2 / 3);
  });

  it('gives a team with no samples zero and sorts it by name among ties', () => {
    const res = leanChartsFixture();
    res.teams[0].idle = [];
    const rows = wipRows(res, { '3': 'Acrobats' });
    expect(rows.map(r => r.teamName)).toEqual(['Team 2', 'Acrobats', 'Team 1']);
    expect(rows[2]).toMatchObject({ waiting: 0, series: [] });
  });

  it('applies the instructor\'s renames and is empty without data', () => {
    expect(wipRows(leanChartsFixture(), { '2': 'Zebras' })[0].teamName).toBe('Zebras');
    expect(wipRows(null)).toEqual([]);
  });
});

describe('wipPeak and wipAverageNow', () => {
  it('finds the highest pile and when it was, and the class average now', () => {
    const rows = wipRows(leanChartsFixture());
    expect(wipPeak(rows[0].series)).toEqual({ jokes: 5, t: 180 });
    expect(wipPeak(rows[1].series)).toEqual({ jokes: 5, t: 60 });
    expect(wipPeak([])).toBeNull();
    expect(wipAverageNow(rows)).toBeCloseTo(5 / 3);
    expect(wipAverageNow([])).toBe(0);
  });
});
