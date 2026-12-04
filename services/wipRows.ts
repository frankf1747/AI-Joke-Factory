/* "Work-in-process inventory" on the Instructor's Live tab: one row per team,
   the biggest pile first. The inventory is the jokes waiting for Marketing to
   decide (the idle samples' `waiting`); jokes already on the market are not
   counted. A row's "Right now" is the team's latest sample; its "Over the
   round" is every sample, drawn against the class average from
   class_average.idle. */
import type { LeanChartsResponse } from '../types/api';
import { teamLabel } from './leanCharts';

export interface WipPoint { t: number; waiting: number }

export interface WipTeamRow {
  teamId: number;
  teamName: string;
  /** Jokes waiting for Marketing at the latest sample. */
  waiting: number;
  /** More jokes waiting now than the class average now. */
  aboveAverage: boolean;
  series: WipPoint[];
  avgSeries: WipPoint[];
}

/** Every team, most jokes waiting now first; ties go by team name. */
export function wipRows(charts: LeanChartsResponse | null, teamNames: Record<string, string> = {}): WipTeamRow[] {
  if (!charts) return [];
  const avgSeries = (charts.class_average?.idle ?? []).map(s => ({ t: s.t, waiting: s.waiting }));
  const avgNow = avgSeries[avgSeries.length - 1]?.waiting ?? 0;
  return charts.teams
    .map(t => {
      const series = t.idle.map(s => ({ t: s.t, waiting: s.waiting }));
      const waiting = series[series.length - 1]?.waiting ?? 0;
      return {
        teamId: t.team_id,
        teamName: teamLabel(t.team_id, t.team_name, teamNames),
        waiting,
        aboveAverage: waiting > avgNow,
        series,
        avgSeries,
      };
    })
    .sort((a, b) => b.waiting - a.waiting || a.teamName.localeCompare(b.teamName, undefined, { numeric: true }));
}

/** The class average now: the last sample of class_average.idle. */
export function wipAverageNow(rows: ReadonlyArray<WipTeamRow>): number {
  const avg = rows[0]?.avgSeries ?? [];
  return avg[avg.length - 1]?.waiting ?? 0;
}

/** The row's highest pile over the round, for the trend's hover text. */
export function wipPeak(series: ReadonlyArray<WipPoint>): { jokes: number; t: number } | null {
  let peak: { jokes: number; t: number } | null = null;
  for (const p of series) {
    if (!peak || p.waiting > peak.jokes) peak = { jokes: p.waiting, t: p.t };
  }
  return peak;
}
