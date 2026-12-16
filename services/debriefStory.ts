/* The Debrief tab's numbers: what became of every joke in a round, each team's two rounds side
   by side, and the best sellers. Pure; the components in components/debrief only draw. */
import type { ApiMarketItem } from '../types';
import type { LeanChartsResponse } from '../types/api';
import { neverSoldRows, teamLabel } from './leanCharts';

/* ---- What became of every joke ------------------------------------------------ */

export interface JokeOutcomes {
  round: 1 | 2;
  /** The round has ended, so nothing is still with Marketing: what it never decided is wasted. */
  ended: boolean;
  /** Jokes with at least one sale. A joke that sold five times counts once. */
  sold: number;
  /** Published, no sale. */
  neverSold: number;
  /** Discarded, or (once the round has ended) never decided. */
  wasted: number;
  /** Not decided yet, while the round runs. */
  withMarketing: number;
  /** Every joke counted here: the four above, added up. */
  made: number;
  /** Round 2 batches Marketing never opened. Their size is unknown, so they are not counted. */
  unopenedBatches: number;
}

/**
 * One round's jokes by what became of them; null before the round starts. An unopened batch
 * holds exactly 5 jokes in Round 1 (the rule) and an unknown number in Round 2.
 */
export function jokeOutcomes(round: 1 | 2, res: LeanChartsResponse | null, ended: boolean): JokeOutcomes | null {
  if (!res?.started_at) return null;
  let sold = 0, neverSold = 0, discarded = 0, undecided = 0, unopenedBatches = 0;
  for (const b of res.teams.flatMap(t => t.batches)) {
    if (b.split === false && round === 2) {
      unopenedBatches += 1;
      continue;
    }
    const bSold = Math.min(b.sold, b.published);
    const bDiscarded = b.discarded ?? 0;
    sold += bSold;
    neverSold += b.published - bSold;
    discarded += bDiscarded;
    undecided += Math.max(0, b.jokes - b.published - bDiscarded);
  }
  return {
    round, ended, sold, neverSold,
    wasted: discarded + (ended ? undecided : 0),
    withMarketing: ended ? 0 : undecided,
    made: sold + neverSold + discarded + undecided,
    unopenedBatches,
  };
}

/** Whole percent of `n` in `of`; 0 when there is nothing. */
export const pctOf = (n: number, of: number): number => (of > 0 ? Math.round((n / of) * 100) : 0);

/** "Round 1: 240 jokes made, 18% sold." Facts only, never a lesson. */
export function outcomeLine(o: JokeOutcomes): string {
  return `Round ${o.round}${o.ended ? '' : ' so far'}: ${o.made} ${o.made === 1 ? 'joke' : 'jokes'} made, ${pctOf(o.sold, o.made)}% sold.`;
}

/* ---- Each team's two rounds: a bar and a dot ----------------------------------- */

export interface TwoRoundMark {
  value: number;
  /** The printed figure, e.g. "47%". */
  text: string;
  /** The hover text's figure, e.g. "8 of 17 published jokes never sold". */
  detail: string;
}

export interface TwoRoundRow { teamId: number; team: string; r1: TwoRoundMark | null; r2: TwoRoundMark | null }

export interface TwoRoundModel {
  /** The round the bar shows: Round 2 once it has started, else Round 1 (and then no dots). */
  barRound: 1 | 2;
  rows: TwoRoundRow[];
}

type MarkOf = (res: LeanChartsResponse) => Map<number, TwoRoundMark>;

/** Every team that played either round, sorted by the bar, biggest first; teams without a bar go last. */
function twoRounds(
  r1: LeanChartsResponse | null, r2: LeanChartsResponse | null, teamNames: Record<string, string>, marksOf: MarkOf,
): TwoRoundModel {
  const started2 = Boolean(r2?.started_at);
  const barRound = started2 ? 2 : 1;
  const m1 = r1 ? marksOf(r1) : new Map<number, TwoRoundMark>();
  const m2 = r2 && started2 ? marksOf(r2) : new Map<number, TwoRoundMark>();
  const names = new Map([...(r1?.teams ?? []), ...(started2 ? r2!.teams : [])].map(t => [t.team_id, teamLabel(t.team_id, t.team_name, teamNames)]));
  const rows = [...names].map(([teamId, team]) => ({ teamId, team, r1: m1.get(teamId) ?? null, r2: m2.get(teamId) ?? null }));
  const bar = (r: TwoRoundRow) => (barRound === 2 ? r.r2 : r.r1)?.value ?? -1;
  rows.sort((a, b) => bar(b) - bar(a) || a.team.localeCompare(b.team, undefined, { numeric: true }));
  return { barRound, rows };
}

/** Published jokes that never sold, as a share of each team's published jokes. */
export function neverSoldByRound(r1: LeanChartsResponse | null, r2: LeanChartsResponse | null, teamNames: Record<string, string> = {}): TwoRoundModel {
  return twoRounds(r1, r2, teamNames, res => new Map(neverSoldRows(res).flatMap(r => (r.share == null ? [] : [[r.teamId, {
    value: r.share * 100,
    text: `${Math.round(r.share * 100)}%`,
    detail: `${r.neverSold} of ${r.released} published jokes never sold`,
  }] as const]))));
}

/**
 * Jokes waiting for Marketing, averaged over the round. The average, not the pile at the end:
 * that depends on the moment the instructor pressed End. A team that sent nothing has no mark.
 */
export function averageWipByRound(r1: LeanChartsResponse | null, r2: LeanChartsResponse | null, teamNames: Record<string, string> = {}): TwoRoundModel {
  return twoRounds(r1, r2, teamNames, res => new Map(res.teams.flatMap(t => {
    if (t.batches.length === 0 || t.idle.length === 0) return [];
    const value = t.idle.reduce((n, s) => n + s.waiting, 0) / t.idle.length;
    return [[t.team_id, { value, text: value.toFixed(1), detail: `${value.toFixed(1)} jokes waiting on average` }] as const];
  })));
}

/* ---- What customers bought ------------------------------------------------------ */

/** The round's jokes with the most sales, most first; jokes with no sale are left out. */
export function bestSellers(items: ReadonlyArray<ApiMarketItem>, n = 3): ApiMarketItem[] {
  return items
    .filter(i => Number(i.sold_count) > 0)
    .sort((a, b) => Number(b.sold_count) - Number(a.sold_count) || a.joke_id - b.joke_id)
    .slice(0, n);
}
