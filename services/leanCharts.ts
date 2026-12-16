/**
 * Lean charts — pure transforms from GET .../lean-charts (types/api.ts
 * LeanChartsResponse) to the rows the instructor's chart cards draw. The components
 * only render; the rules are here, in wipRows.ts (Live) and in debriefStory.ts (Debrief).
 */
import type { LeanChartsResponse, LeanChartsTeam } from '../types/api';

/** Same meaning, same colour, everywhere: the chart tokens in index.css (spec 3). */
export const LEAN_CHART_COLORS = {
  storage: 'var(--chart-storage)',       // waiting on Marketing
  sold: 'var(--selling)',
  unsold: 'var(--chart-unsold)',         // published, no sale
  discarded: 'var(--chart-discards)',    // never published
  round1: 'var(--chart-round-1)',
  round2: 'var(--chart-round-2)',
  classAverage: 'var(--ink-3)',          // always drawn dashed
} as const;

export const LEAN_CHARTS_POLL_MS = 10_000;
export const LEAN_CHARTS_FAILURE_LIMIT = 3;
/** The backend refuses lean charts of a CLASSIC round: 409 CONFLICT with this in the message. */
export const NOT_LEAN_ROUND_MESSAGE = 'NOT_LEAN_ROUND';
export const LEAN_CHARTS_UNAVAILABLE_TEXT = 'Chart data unavailable, retrying.';
export const NO_BATCHES_TEXT = 'No batches sent yet';
export const NO_RELEASES_TEXT = 'No jokes published yet';
/** The charts area in a Classic round. */
export const CLASSIC_CHARTS_TEXT = 'Lean charts appear in Lean rounds.';

/** True for the backend's 409 refusal of lean charts for a CLASSIC round. */
export function isNotLeanRound(e: unknown): boolean {
  const err = e as { status?: unknown; message?: unknown } | null;
  return Boolean(err) && err!.status === 409 && String(err!.message ?? '').includes(NOT_LEAN_ROUND_MESSAGE);
}

export function roundColor(round: 1 | 2): string {
  return round === 2 ? LEAN_CHART_COLORS.round2 : LEAN_CHART_COLORS.round1;
}

/** The instructor's rename (kept in the browser, keyed by team id) wins, as on the leaderboard. */
export function teamLabel(teamId: number, fallback: string, teamNames: Record<string, string> = {}): string {
  return teamNames[String(teamId)] || fallback || `Team ${teamId}`;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** "45 s" under a minute, "1.6 min" from a minute on. */
export function fmtMinutes(minutes: number): string {
  if (minutes < 1) return `${Math.round(minutes * 60)} s`;
  return `${minutes.toFixed(1)} min`;
}

/** Axis ticks: whole minutes as "3", fractions (12-second samples) as "0.2". */
export function fmtMinuteTick(minute: number): string {
  return Number.isInteger(minute) ? String(minute) : minute.toFixed(1);
}

/**
 * Minute-axis ticks: half minutes under three minutes, otherwise whole minutes
 * with the smallest step of 1, 2, 3, 5, 10, 15, 20, 30, 60 … that keeps at most
 * eight ticks. Starts at 0 and ends at the first tick at or after `maxMinutes`.
 */
export function minuteTicks(maxMinutes: number): number[] {
  const max = Number.isFinite(maxMinutes) ? Math.max(0, maxMinutes) : 0;
  let step: number;
  if (max < 3) {
    step = 0.5;
  } else {
    const fits = (s: number) => Math.ceil(max / s) + 1 <= 8;
    step = [1, 2, 3, 5, 10, 15, 20, 30, 60].find(fits) ?? Math.ceil(max / 7 / 60) * 60;
  }
  const n = Math.ceil(max / step - 1e-9);
  return Array.from({ length: n + 1 }, (_, i) => i * step);
}

/* ---- Which rounds are Lean ------------------------------------------------ */

type StatsRows = ReadonlyArray<{ lean?: unknown }> | null | undefined;

/**
 * The leaderboard's rule: a round is Lean when its stats rows carry `lean`.
 * Before any rows arrive, the current round falls back to its config.
 */
export function leanRoundFlags(
  r1Rows: StatsRows,
  r2Rows: StatsRows,
  currentRound: 1 | 2,
  currentMarketMode: string,
): { 1: boolean; 2: boolean } {
  const flag = (rows: StatsRows, n: 1 | 2) =>
    rows && rows.length > 0 ? rows.some(r => r.lean != null) : n === currentRound && currentMarketMode === 'LEAN';
  return { 1: flag(r1Rows, 1), 2: flag(r2Rows, 2) };
}

/** The round the instructor's lean-charts control may sit on. A pick stays only
 *  while both it and the live round are Lean, and a pick that is not Lean falls
 *  back to the live round. When the live round is Classic and running, the
 *  Classic cards must show. While a Classic live round has not started yet the
 *  instructor is between rounds (the debrief): a Lean round stays on screen. */
export function resolveLeanChartsRound(
  selected: 1 | 2,
  flags: { 1: boolean; 2: boolean },
  currentRound: 1 | 2,
  currentStarted: boolean,
): 1 | 2 {
  if (!flags[currentRound]) {
    if (currentStarted) return currentRound;
    if (flags[selected]) return selected;
    const other: 1 | 2 = currentRound === 1 ? 2 : 1;
    return flags[other] ? other : currentRound;
  }
  return flags[selected] ? selected : currentRound;
}

/** What the instructor's lean-charts area shows for the round in view: the charts;
 *  the Classic notice for a real Classic round; or nothing while a round whose stats
 *  or config say Lean answers a transient 409 NOT_LEAN_ROUND (a mode change racing
 *  the start), until a later poll answers again. */
export type LeanChartsPanelState = 'charts' | 'classic' | 'none';

export function leanChartsPanel(
  round: 1 | 2,
  flags: { 1: boolean; 2: boolean },
  notLean: { 1: boolean; 2: boolean },
): LeanChartsPanelState {
  if (!flags[round]) return 'classic';
  return notLean[round] ? 'none' : 'charts';
}

/* ---- % of jokes published but never sold ---------------------------- */

export interface NeverSoldRow {
  teamId: number;
  team: string;
  /** Jokes the team released (published), over all its batches. */
  released: number;
  /** Published jokes with no sale yet. */
  neverSold: number;
  /** neverSold ÷ released, 0..1; null before the team released anything. */
  share: number | null;
}

/** A team's released and never-sold jokes, summed over its batches (sold counts jokes with any sale). */
function neverSoldOf(team: LeanChartsTeam): { released: number; neverSold: number } {
  let released = 0, neverSold = 0;
  for (const b of team.batches) {
    const published = Math.max(0, b.published);
    released += published;
    neverSold += Math.max(0, published - Math.max(0, b.sold));
  }
  return { released, neverSold };
}

/** One row per team, highest share first; teams that published nothing go last (ties: lowest team id). */
export function neverSoldRows(res: LeanChartsResponse | null, teamNames: Record<string, string> = {}): NeverSoldRow[] {
  return (res?.teams ?? [])
    .map(t => {
      const { released, neverSold } = neverSoldOf(t);
      return {
        teamId: t.team_id,
        team: teamLabel(t.team_id, t.team_name, teamNames),
        released,
        neverSold,
        share: released > 0 ? clamp01(neverSold / released) : null,
      };
    })
    .sort((a, b) => {
      if (a.share == null && b.share == null) return a.teamId - b.teamId;
      if (a.share == null) return 1;
      if (b.share == null) return -1;
      return b.share - a.share || a.teamId - b.teamId;
    });
}

/* ---- Jokes discarded by Marketing over time ------------------------ */

export interface DiscardsPoint {
  minute: number;
  /** Jokes discarded so far, across the class. */
  total: number;
}

export interface DiscardsSeries {
  key: string;
  name: string;
  color: string;
  round: 1 | 2;
  points: DiscardsPoint[];
}

export interface DiscardsModel {
  series: DiscardsSeries[];
  /** Set when there is nothing to plot. */
  emptyText: string | null;
}

/**
 * The running total of jokes Marketing discarded, across the class: 0 at the
 * start, a step at each minute a batch with discards was decided, and the
 * total carried on to now. A batch still waiting (no processed_s) has
 * discarded nothing yet.
 */
export function discardsSeries(res: LeanChartsResponse | null): DiscardsPoint[] {
  if (!res) return [];
  const events = res.teams
    .flatMap(t => t.batches)
    .flatMap(b => (b.processed_s != null && (b.discarded ?? 0) > 0 ? [{ t: b.processed_s, n: b.discarded ?? 0 }] : []))
    .sort((a, b) => a.t - b.t);
  const points: DiscardsPoint[] = [{ minute: 0, total: 0 }];
  let total = 0;
  for (const e of events) {
    total += e.n;
    points.push({ minute: e.t / 60, total });
  }
  const elapsed = elapsedSeconds(res);
  if (elapsed != null && elapsed / 60 > points[points.length - 1].minute) points.push({ minute: elapsed / 60, total });
  return points;
}

/** Instructor: one running total per round that has started. */
export function discardsForInstructor(r1: LeanChartsResponse | null, r2: LeanChartsResponse | null): DiscardsModel {
  const series: DiscardsSeries[] = [];
  for (const [round, res] of [[1, r1], [2, r2]] as const) {
    if (!res?.started_at) continue;
    series.push({ key: `r${round}-discards`, name: `Round ${round}`, color: roundColor(round), round, points: discardsSeries(res) });
  }
  const anyBatch = [r1, r2].some(res => res?.teams.some(t => t.batches.length > 0));
  return { series, emptyText: anyBatch ? null : NO_BATCHES_TEXT };
}

/** Seconds from the round's start to the response's clock; null when it has not started. */
function elapsedSeconds(res: LeanChartsResponse): number | null {
  if (!res.started_at) return null;
  const elapsed = (Date.parse(res.clock_end) - Date.parse(res.started_at)) / 1000;
  return Number.isFinite(elapsed) ? elapsed : null;
}
