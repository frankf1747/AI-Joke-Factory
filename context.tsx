import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApiInstructorStatsResponse,
  ApiMarketItem,
  ApiQcQueueNextResponse,
  ApiTeamBatchesResponse,
  ApiTeamSummaryResponse,
  Batch,
  BatchId,
  GameConfig,
  InstructorLobby,
  Joke,
  JokeId,
  Role,
  RoundId,
  TeamId,
  User,
  UserId,
} from './types';
import type { TeamFeedbackResponse } from './types/api';
import type { ApiActiveRoundResponse } from './types';
import { teamApi } from './services/api';
import type { RoundTimes } from './services/headerRound';
import { instructorService } from './services/instructorService';
import type { PatchUserRole } from './services/instructorService';
import { autoAssignBlock, autoAssignCount, seatOf, type MoveBody, type PairMove, type Seat } from './services/teamSeats';
import { browserNameStore, clearTeamNames, liveTeamNames, loadTeamNames, nameLabels, saveTeamNames, teamNamesKey, type SavedTeamNames } from './services/teamNames';
import { jmService } from './services/jmService';
import { queueSizeAfterRelease } from './services/desk';
import { buildPublishBody, marketingService, publishFailureMessage, toMarketingNote } from './services/marketingService';
import { customerService } from './services/customerService';
import { sessionService } from './services/sessionService';
import { ApiError } from './services/apiClient';
import { clearPersisted, getWatchIdentity, isWatchMode, mayClaimMarketingBatch } from './services/watchMode';
import { setMockRoundNumber } from './services/mockApi';
import { DEFAULT_IDEAL_PROFILE } from './config/dimensions';
import { DEFAULT_CUSTOMER_BUDGET, customerBudgetFromRound, listingAndDiscardFromRound, isRouteMissing, needsRound1Config, storedConfigPatch, storedConfigSettled } from './services/roundConfig';
import { LEAN_DEFAULTS, MARKET_MODE_LOCKED_TEXT, WIP_LIMIT_TEXT, configBodies, configSaveErrorText, isMarketModeLocked, isWipLimitReached, leanConfigFromRound, leanConfigToBody, leanTargetRounds, saveRoundConfig } from './services/leanMode';
import { isCompleteProfile } from './components/IdealProfilePicker';
import { round2StartProfile } from './services/randomProfile';
import { createWalkthroughReporter } from './services/walkthroughStatus';
import { playPracticeAsRound1, practiceFrom, practiceRunning, samePractice, type Practice } from './services/practice';
import type { DemoUi } from './services/tour/demoUi';
import { clearBotTeams } from './services/runRecord/botRegistry';

const LS_USER_ID = 'joke_factory_user_id';
const LS_DISPLAY_NAME = 'joke_factory_display_name';
const LS_ROLE = 'joke_factory_role';
const LS_ROUND_ID = 'joke_factory_round_id';
/** Config keys updateConfig sends to the backend besides the Lean ones (see leanConfigToBody).
    Batch sizes are not among them: Reset Game sets Round 1 to exactly 5 and
    Round 2 to up to 10, and the instructor screen no longer edits them. */
const PERSISTED_CONFIG_KEYS = new Set<keyof GameConfig>([
  'customerBudget', 'marketPrice', 'costOfPublishing', 'costOfDiscard', 'idealProfile',
]);

const LS_SUBMITTED_BATCH_JOKES = 'joke_factory_submitted_batch_jokes_v1';
const LS_QC_RATED_HISTORY = 'joke_factory_qc_rated_history_v1';

/** What a successful Reset Game clears outside React state: the locally kept batch and rating
    history, and which teams the bot panel created (so the next class's record marks no bots). */
export function clearLocalGameMarks(storage: Pick<Storage, 'removeItem'>): void {
  storage.removeItem(LS_SUBMITTED_BATCH_JOKES);
  storage.removeItem(LS_QC_RATED_HISTORY);
  clearBotTeams();
}

const DEFAULT_ROUND2_BATCH_LIMIT = 10;
const DEFAULT_MARKET_PRICE = 2;
const DEFAULT_COST_OF_PUBLISHING = 0.5;
// The two-cost defaults (jokefactory_be domain defaults): discards are free.
const DEFAULT_COST_OF_DISCARD = 0;
// Marketing's decision clock (see services/marketingNudge.ts). Fixed: the Setup tab has no nudge settings.
const DEFAULT_MARKETING_NUDGE_1_SECONDS = 60;
const DEFAULT_MARKETING_NUDGE_2_SECONDS = 45;
const POLL_INTERVAL_MS = 2500;

// Helper to init team names (fallback, will be replaced by /v1/teams where possible)
const INITIAL_TEAM_NAMES: Record<string, string> = {};
for (let i = 1; i <= 20; i++) INITIAL_TEAM_NAMES[i.toString()] = `Team ${i}`;


function nowMs() {
  return Date.now();
}

function isMockModeEnabled(): boolean {
  const env = (import.meta as any).env || {};
  const forceMock = String(env.VITE_USE_MOCK_API ?? '').toLowerCase() === 'true';
  const prod = Boolean(env.PROD);
  const base = String(env.VITE_API_BASE_URL ?? '').trim();
  return forceMock || (prod && !base);
}

export function toRole(apiRole: string | null): Role {
  switch (apiRole) {
    case 'INSTRUCTOR':
      return 'INSTRUCTOR' as Role;
    case 'JM':
      return 'JOKE_MAKER' as Role;
    // The backend renamed QC to MARKETING in V2 (core/domain/enums.go:6-14). The UI enum
    // keeps the name QUALITY_CONTROL to avoid a repo-wide rename; only the wire value moved.
    case 'MARKETING':
    case 'QC':
      return 'QUALITY_CONTROL' as Role;
    // The real backend can never send CUSTOMER, but the in-browser mock still does:
    // DevRoleSwitcher writes { role: 'CUSTOMER' } into the mock DB and the app re-reads it
    // through /session/me. Dropping this case would route the dev Customer view to the
    // Waiting Room. Remove it with views/Customer.tsx, not here.
    case 'CUSTOMER':
      return 'CUSTOMER' as Role;
    default:
      return 'UNASSIGNED' as Role;
  }
}

/**
 * UI role -> the value the backend will accept on a write. The mirror of `toRole`.
 *
 * The read side is deliberately permissive (it still accepts the legacy 'QC'); this side must
 * not be. usecase/instructor.go:207-218 accepts INSTRUCTOR | JM | MARKETING and returns
 * 400 VALIDATION_ERROR "unsupported role" for everything else, so a Marketing seat has exactly
 * one correct spelling on the wire and 'QC' is a guaranteed failure.
 *
 * Returns undefined for roles with no backend seat (CUSTOMER, UNASSIGNED). Callers must treat
 * undefined as "do not send a role", not as "send it without one": PatchUser falls back to
 * `existing.Role` when role is nil (instructor.go:196-198), so an omitted role silently keeps
 * the old one instead of failing.
 */
export function toApiRole(uiRole: Role | undefined): PatchUserRole | undefined {
  switch (uiRole) {
    case 'INSTRUCTOR' as Role:
      return 'INSTRUCTOR';
    case 'JOKE_MAKER' as Role:
      return 'JM';
    case 'QUALITY_CONTROL' as Role:
      return 'MARKETING';
    default:
      // CUSTOMER has no backend seat at all (customers are simulated now), and UNASSIGNED is
      // expressed as status WAITING rather than as a role.
      return undefined;
  }
}

function makeUser(base: { user_id: UserId; display_name: string }, role: Role, team_id: TeamId | null): User {
  const team = team_id ? String(team_id) : 'N/A';
  return {
    user_id: base.user_id,
    display_name: base.display_name,
    team_id,
    role,
    // UI compatibility
    id: String(base.user_id),
    name: base.display_name,
    team,
    // customer UI compatibility (populated later)
    wallet: 0,
    purchasedJokes: [],
  };
}

type RoundStatus = 'ACTIVE' | 'ENDED' | 'CONFIGURED';

function normalizeRoundStatus(s: string | undefined | null): 'ACTIVE' | 'ENDED' | 'CONFIGURED' | null {
  if (!s) return null;
  const upper = String(s).toUpperCase();
  if (upper.includes('ACTIVE')) return 'ACTIVE';
  if (upper.includes('ENDED')) return 'ENDED';
  if (upper.includes('CONFIGURED')) return 'CONFIGURED';
  return null;
}

/** ISO string from the API to ms epoch; null when missing or unparseable. */
function parseRoundTime(iso: unknown): number | null {
  if (typeof iso !== 'string' || !iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function roundTimesFrom(r1: any, r2: any): RoundTimes {
  return {
    1: { startedAt: parseRoundTime(r1?.started_at), endedAt: parseRoundTime(r1?.ended_at) },
    2: { startedAt: parseRoundTime(r2?.started_at), endedAt: parseRoundTime(r2?.ended_at) },
  };
}

const EMPTY_ROUND_TIMES: RoundTimes = {
  1: { startedAt: null, endedAt: null },
  2: { startedAt: null, endedAt: null },
};

function sameRoundTimes(a: RoundTimes, b: RoundTimes): boolean {
  return ([1, 2] as const).every(n => a[n].startedAt === b[n].startedAt && a[n].endedAt === b[n].endedAt);
}

/** Both rounds' rows, statuses and times from GET /rounds/active (bare or wrapped in `data`). */
export function roundStateFromActive(active: ApiActiveRoundResponse): {
  rounds: any[];
  statuses: Record<1 | 2, RoundStatus | null>;
  times: RoundTimes;
} {
  const payload: any = active as any;
  const raw = payload?.data?.rounds ?? payload?.rounds;
  const rounds: any[] = Array.isArray(raw) ? raw : [];
  const r1 = rounds.find(r => Number(r?.round_number) === 1) ?? null;
  const r2 = rounds.find(r => Number(r?.round_number) === 2) ?? null;
  return {
    rounds,
    statuses: { 1: normalizeRoundStatus(r1?.status), 2: normalizeRoundStatus(r2?.status) },
    times: roundTimesFrom(r1, r2),
  };
}

export function mapBatchFromTeamList(
  roundNumber: number,
  team_id: TeamId,
  teamBatches: ApiTeamBatchesResponse['batches'][number],
  jokeTexts?: string[],
): Batch {
  const batch_id = teamBatches.batch_id;
  const status = teamBatches.status;
  const jokesFromApi = Array.isArray(teamBatches.jokes) ? teamBatches.jokes : null;
  const jokes: Joke[] = jokesFromApi
    ? jokesFromApi.map(j => ({
        joke_id: j.joke_id as JokeId,
        joke_text: j.joke_text,
        id: String(j.joke_id),
        content: j.joke_text,
        joke_title: j.joke_title ?? null,
        publish_status: j.publish_status,
        sold_count: j.sold_count ?? (j as any)?.soldCount ?? undefined,
        sold_out: j.sold_out,
        is_bought: (j as any)?.is_bought ?? (j as any)?.isBought ?? undefined,
        // The backend sends publish_status: PENDING | PUBLISHED | DISCARDED. is_published is
        // kept as the UI's vocabulary, derived here at the boundary.
        is_published:
          j.publish_status != null
            ? j.publish_status === 'PUBLISHED'
            : ((j as any)?.is_published ?? (j as any)?.isPublished ?? undefined),
        first_sold_at: j.first_sold_at ?? (j as any)?.firstSoldAt ?? null,
        published_at: j.published_at ?? (j as any)?.publishedAt ?? null,
        topic: (j as any)?.topic ?? (j as any)?.category ?? undefined,
      }))
    : (jokeTexts || []).map((txt, idx) => {
        const fakeJokeId = Number(`${batch_id}${idx}`); // stable-ish per batch; only for UI rendering
        return {
          joke_id: fakeJokeId as JokeId,
          joke_text: txt,
          id: String(fakeJokeId),
          content: txt,
        };
      });

  const submittedAt = teamBatches.submitted_at ? Date.parse(teamBatches.submitted_at) : undefined;
  // The backend renamed rated_at -> processed_at in V2 (handler/batch.go). Accept both so a
  // stale mock response still maps.
  const ratedAtRaw = teamBatches.processed_at ?? teamBatches.rated_at;
  const ratedAt = ratedAtRaw ? Date.parse(ratedAtRaw) : undefined;

  return {
    batch_id,
    round_id: 0 as RoundId, // not included in list endpoint response; tracked separately
    team_id,
    status,
    jokes,
    submitted_at: teamBatches.submitted_at,
    rated_at: ratedAtRaw,
    // Marketing's note to the Joke Maker. An older backend sends no key at all,
    // and that, null and a blank string all read as "no note".
    marketing_note: toMarketingNote(teamBatches.marketing_note),
    // No avg_score / passes_count / feedback / tag_summary: the batch listing
    // sends none of them. `feedback` and `tagSummary` survive only as local
    // state, merged back in by the caller from its persisted copy.
    tagSummary: [],
    // UI compatibility aliases
    id: String(batch_id),
    team: String(team_id),
    round: roundNumber,
    submittedAt,
    ratedAt,
  };
}

/**
 * Roles that load their team's customer feedback: Marketing only.
 *
 * The backend would let the Joke Maker read it too (FeedbackService.Get
 * accepts JM or MARKETING on the team, core/usecase/feedback.go:44-49), but the
 * game wants the Joke Maker to hear from Marketing, not from a panel both
 * seats share: Marketing reads the customers and writes a note with each
 * batch. So the Joke Maker makes no /feedback requests at all.
 */
const TEAM_FEEDBACK_ROLES: ReadonlySet<string> = new Set(['QUALITY_CONTROL']);

/**
 * One poll of GET /v1/rounds/{rid}/teams/{tid}/feedback for the Marketing
 * branch. Every other role gets `undefined` without a request.
 *
 * Returns `undefined` for "nothing to apply" — no team yet, route unsupported,
 * or a failed request. That is deliberately distinct from `null`: a transient
 * failure must leave the last good feedback on screen rather than blanking the
 * panel mid-round.
 *
 * `unsupportedRef` latches on a 404 so a backend without the route is asked
 * once, not every POLL_INTERVAL_MS forever; it is reset wherever the session is
 * (see the resets below).
 *
 * teamApi.feedback unwraps the {data} envelope itself, so callers need no
 * `?.data ?? x` dance — see apiClient.apiRequest. X-User-Id is required by the
 * handler and is attached by apiRequest (from localStorage, or in a watch tab
 * from sessionStorage via services/watchMode.ts).
 */
export async function pollTeamFeedback(
  role: Role,
  roundId: RoundId | number | null,
  teamId: TeamId | null,
  unsupportedRef: { current: boolean },
): Promise<TeamFeedbackResponse | null | undefined> {
  if (!TEAM_FEEDBACK_ROLES.has(String(role))) return undefined;
  if (!roundId || !teamId || unsupportedRef.current) return undefined;
  try {
    return (await teamApi.feedback(Number(roundId), teamId)) ?? null;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.code === 'NOT_FOUND')) {
      unsupportedRef.current = true;
    }
    // ignore; retry on the next poll if supported
    return undefined;
  }
}

/* ---------------------------------------------------------------------------
   One Marketing poll tick (live work): queue count, queue/next, team summary,
   feedback and the team's batches. Lifted out of the poll effect so a test can
   drive it with a fake API; the effect passes the real services, refs and setters.

   queue/next LOCKS the team's next batch to the caller, so it is the only call
   held back while a batch is on the desk: it runs when the desk is empty, and
   again once the held batch is MARKETING_QUEUE_NEXT_REFRESH_MS old, so a lock
   change or the round ending is still seen. Everything else runs every tick.
   The guard reads refs, never the qcQueue value the effect closed over.
--------------------------------------------------------------------------- */
export const MARKETING_QUEUE_NEXT_REFRESH_MS = 10_000;
const STALE_QUEUE_NEXT = Symbol('stale queue/next');

export interface MarketingPollIo {
  queueCount(roundId: RoundId): Promise<unknown>;
  queueNext(roundId: RoundId): Promise<unknown>;
  teamSummary(roundId: RoundId, teamId: TeamId): Promise<unknown>;
  listTeamBatches(roundId: RoundId, teamId: TeamId): Promise<unknown>;
  pollFeedback(
    role: Role,
    roundId: RoundId,
    teamId: TeamId | null,
    unsupportedRef: { current: boolean },
  ): Promise<TeamFeedbackResponse | null | undefined>;
}

export interface MarketingPollDeps {
  io: MarketingPollIo;
  role: Role;
  roundId: RoundId;
  roundNumber: number;
  /** The user's assigned team; null when not on one. */
  teamId: TeamId | null;
  /** False in a watch tab whose bot is not Marketing on this team: queue/next would lock a batch to the bot. */
  mayClaim: () => boolean;
  isCancelled: () => boolean;
  now?: () => number;
  refs: {
    /** Mirror of the qcQueue state (the batch on the desk). */
    qcQueue: { current: ApiQcQueueNextResponse | null };
    qcNextRetryAfter: { current: number };
    /** When queue/next was last asked. */
    qcNextFetchedAt: { current: number };
    /** Bumped by the desk actions (split, unsplit, release) that set the queue themselves. */
    qcQueueGen: { current: number };
    teamSummaryUnsupported: { current: boolean };
    teamFeedbackUnsupported: { current: boolean };
    submittedBatchJokes: { current: Record<string, string[]> };
  };
  set: {
    queue(q: ApiQcQueueNextResponse | null): void;
    queueSize(n: number): void;
    teamSummary(s: ApiTeamSummaryResponse | null): void;
    teamFeedback(f: TeamFeedbackResponse | null): void;
    batches(b: Batch[]): void;
  };
}

export const MARKETING_POLL_IO: MarketingPollIo = {
  queueCount: roundId => marketingService.queueCount(roundId),
  queueNext: roundId => marketingService.queueNext(roundId),
  teamSummary: (roundId, teamId) => jmService.teamSummary(roundId, teamId),
  listTeamBatches: (roundId, teamId) => jmService.listTeamBatches(roundId, teamId),
  pollFeedback: pollTeamFeedback,
};

export async function pollMarketingWork(deps: MarketingPollDeps): Promise<{
  summaryTeamId: TeamId | null;
}> {
  const { io, role, roundId: effectiveRound, refs, set } = deps;
  const now = deps.now ?? Date.now;
  const cancelled = deps.isCancelled;
  const setQueue = (q: ApiQcQueueNextResponse | null) => {
    if (cancelled()) return;
    refs.qcQueue.current = q;
    set.queue(q);
  };

  // Some backends return 404 "resource not found: batch" when queue is empty.
  // To avoid noisy errors, check queue/count first and only call queue/next when size > 0.
  let normalizedQueue: ApiQcQueueNextResponse | null = null;
  try {
    const countRaw = await io.queueCount(effectiveRound);
    const countAny: any = (countRaw as any)?.data ?? countRaw;
    // Support both queue_size and count field names.
    const size = Number(countAny?.queue_size ?? countAny?.count ?? 0);
    // The count belongs to the poll, not to the held batch: report it on every tick.
    if (!cancelled()) set.queueSize(size);
    if (!size) {
      setQueue(null);
    } else {
      // While a batch is held, queue/next is only re-asked every
      // MARKETING_QUEUE_NEXT_REFRESH_MS; the rest of the tick still runs.
      const held = refs.qcQueue.current !== null;
      const due = !held || now() - refs.qcNextFetchedAt.current >= MARKETING_QUEUE_NEXT_REFRESH_MS;

      // queue/next LOCKS the team's next batch to the caller. In a watch
      // tab the caller is the bot, so claim only while the bot's own
      // engine says it is Marketing on this very team — otherwise leave
      // qcQueue as it is. Always true in a normal tab. See
      // services/watchMode.ts mayClaimMarketingBatch.
      // Only call queue/next if we are not in a backoff period from a recent 404.
      if (due && deps.mayClaim() && now() >= refs.qcNextRetryAfter.current) {
        refs.qcNextFetchedAt.current = now();
        // A desk action that lands while queue/next is in flight makes its answer stale
        // (it may still show the batch as it was before the split or the release): drop it.
        const gen = refs.qcQueueGen.current;
        try {
          const rawQ = await io.queueNext(effectiveRound);
          if (refs.qcQueueGen.current !== gen) throw STALE_QUEUE_NEXT;
          const qAny: any = rawQ;
          const qData = (qAny?.data ?? qAny) as any;
          // queue/next answers 200 {batch: null, jokes: [], queue_size: N} when every
          // batch is held by a teammate: CountSubmittedBatchesForTeam counts locked
          // batches, so queue_size can be > 0 while batch is null. A null batch means
          // "the queue is not empty but nothing is available to me", which renders
          // identically to an empty queue — and without this guard QualityControl's
          // read of qcQueue.batch.batch_id throws and blanks the Marketing screen.
          normalizedQueue = qData && qData.batch
            ? {
                batch: qData.batch,
                jokes: Array.isArray(qData.jokes) ? qData.jokes : [],
                queue_size: qData.queue_size ?? size,
              }
            : null;
          setQueue(normalizedQueue);
          refs.qcNextRetryAfter.current = 0; // success, clear backoff
        } catch (e) {
          if (e === STALE_QUEUE_NEXT || refs.qcQueueGen.current !== gen) {
            // Dropped: a desk action landed while this was in flight and already set the queue.
          } else if (e instanceof ApiError && e.status === 404) {
            // If queue/next 404s despite count > 0, it usually means the batch
            // is already locked by another QC or not available to this user.
            setQueue(null);
            // Back off for 30 seconds to avoid spamming 404s if count is lying.
            refs.qcNextRetryAfter.current = now() + 30000;
          } else if (e instanceof ApiError && e.status === 409) {
            // The round is no longer active: nothing can be released.
            setQueue(null);
          } else {
            throw e; // rethrow other errors to be caught by outer block
          }
        }
      }
    }
  } catch (e) {
    // Only an answer about the queue itself clears the desk (404 or 409, as above).
    // A network blip or a 5xx keeps the batch in hand until the next tick.
    if (e instanceof ApiError && (e.status === 404 || e.status === 409)) setQueue(null);
  }

  // Team summary for QC (rank/points/avg quality). Prefer batch team_id; fallback to assignment team.
  const summaryTeamId = (normalizedQueue?.batch?.team_id ?? deps.teamId ?? null) as TeamId | null;
  if (summaryTeamId) {
    try {
      if (!refs.teamSummaryUnsupported.current) {
        const ts = await io.teamSummary(effectiveRound, summaryTeamId);
        if (!cancelled()) {
          set.teamSummary((ts as any)?.data ?? ts ?? null);
        }
      }
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.code === 'NOT_FOUND')) {
        refs.teamSummaryUnsupported.current = true;
      }
      // ignore summary failures; will retry on next poll if supported
    }
  }

  // QC batch history: load team batches from API so refresh/logout can restore submitted/rated batch stats.
  const qcTeamId = deps.teamId;

  /* Marketing's feedback panel. Gated on the user actually being on a
     team, because the route is per-team — pollTeamFeedback owns that
     gate, the Marketing-only role gate and the 404 latch. */
  const qcFeedback = await io.pollFeedback(role, effectiveRound, qcTeamId, refs.teamFeedbackUnsupported);
  if (qcFeedback !== undefined && !cancelled()) set.teamFeedback(qcFeedback);

  if (qcTeamId) {
    try {
      const listRaw = await io.listTeamBatches(effectiveRound, qcTeamId);
      const listData: any = (listRaw as any)?.data ?? listRaw;
      const batchesArr: any[] = Array.isArray(listData?.batches) ? listData.batches : [];
      const mapped = batchesArr.map(b =>
        mapBatchFromTeamList(
          deps.roundNumber,
          qcTeamId,
          b,
          refs.submittedBatchJokes.current[`${effectiveRound}:${String(b.batch_id)}`],
        ),
      );
      if (!cancelled()) {
        set.batches([...mapped].sort((a, b) => (a.batch_id - b.batch_id)));
      }
    } catch {
      // ignore; the screen keeps the last list until the next tick
    }
  }

  return { summaryTeamId };
}

/* GET /lobby: Go sends ports.LobbySnapshot, PascalCase with no json tags (ApiInstructorLobbyResponse),
   with null for empty Teams/Unassigned; the mock sends the older snake_case shape, customers included.
   Read both into one InstructorLobby. */
/** The instructor's roster for the Teams tab: every team member, the mock's customers, the lobby. */
function rosterFromLobby(lobby: InstructorLobby): User[] {
  const users: User[] = [];
  lobby.teams.forEach(t => {
    t.members.forEach(m => {
      users.push(makeUser({ user_id: m.user_id, display_name: m.display_name }, toRole(m.role), t.team.id));
    });
  });
  lobby.customers.forEach(c => {
    users.push(makeUser({ user_id: c.user_id, display_name: c.display_name }, 'CUSTOMER' as Role, null));
  });
  lobby.unassigned.forEach(u => {
    users.push(makeUser({ user_id: u.user_id, display_name: u.display_name }, 'UNASSIGNED' as Role, null));
  });
  return users;
}

/** Go's PATCH …/users/:uid answers with the full lobby; the mock answers 204. */
function looksLikeLobby(raw: unknown): boolean {
  const d = (raw as any)?.data ?? raw;
  return d != null && typeof d === 'object' && ['Teams', 'teams', 'Summary', 'summary'].some(k => k in d);
}

/** A two-PATCH change whose second PATCH failed. `reverted` says whether the first
 *  PATCH was undone; when false the server may hold a half-done change. */
export class PairSwapError extends Error {
  constructor(readonly cause: unknown, readonly reverted: boolean) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'PairSwapError';
  }
}

/**
 * Two pairs change seats with two PATCHes (PATCH …/users/:uid seats one pair at a time, and
 * the backend keeps no (team, role) uniqueness: instructor.go PatchUser). Returns the second
 * response, which Go fills with the new lobby. When the second fails, `first.undo` is sent
 * so no slot is left holding two pairs; the call rejects with a PairSwapError either way.
 */
export async function patchTwoPairs<B, T>(
  patch: (uid: UserId, body: B) => Promise<T>,
  first: { userId: number; body: B; undo: B },
  second: { userId: number; body: B },
): Promise<T> {
  await patch(first.userId as UserId, first.body);
  try {
    return await patch(second.userId as UserId, second.body);
  } catch (e) {
    let reverted = true;
    try {
      await patch(first.userId as UserId, first.undo);
    } catch {
      reverted = false;
    }
    throw new PairSwapError(e, reverted);
  }
}

/** ⇄ on a team card: the two pairs' roles flipped, through patchTwoPairs. Does nothing
 *  unless the team has exactly two pairs. */
export async function swapTeamPairs<T>(
  patch: (uid: UserId, body: { status: 'ASSIGNED'; role: Seat }) => Promise<T>,
  members: ReadonlyArray<{ user_id: UserId; role: string | null }>,
): Promise<T | undefined> {
  if (members.length !== 2) return undefined;
  const [a, b] = members;
  const aWas = seatOf(a.role);
  const aNext: Seat = aWas === 'JM' ? 'MARKETING' : 'JM';
  const bNext: Seat = aNext === 'JM' ? 'MARKETING' : 'JM';
  return patchTwoPairs(
    patch,
    { userId: a.user_id, body: { status: 'ASSIGNED', role: aNext }, undo: { status: 'ASSIGNED', role: aWas } },
    { userId: b.user_id, body: { status: 'ASSIGNED', role: bNext } },
  );
}

export function normalizeInstructorLobby(raw: any, fallbackRoundId: RoundId | null): InstructorLobby {
  const data = raw?.data ?? raw ?? {};
  const teamsArr: any[] = Array.isArray(data?.Teams ?? data?.teams) ? (data.Teams ?? data.teams) : [];
  const customersArr: any[] = Array.isArray(data?.Customers ?? data?.customers) ? (data.Customers ?? data.customers) : [];
  const unassignedArr: any[] = Array.isArray(data?.Unassigned ?? data?.unassigned) ? (data.Unassigned ?? data.unassigned) : [];
  return {
    round_id: data?.RoundID ?? data?.round_id ?? fallbackRoundId,
    summary: {
      waiting: data?.Summary?.Waiting ?? data?.summary?.waiting ?? 0,
      assigned: data?.Summary?.Assigned ?? data?.summary?.assigned ?? 0,
      dropped: data?.Summary?.Dropped ?? data?.summary?.dropped ?? 0,
      team_count: data?.Summary?.TeamCount ?? data?.summary?.team_count ?? teamsArr.length,
    },
    teams: teamsArr.map(t => {
      const members: any[] = Array.isArray(t.Members ?? t.members) ? (t.Members ?? t.members) : [];
      const team = t.Team ?? t.team ?? {};
      const teamId = team.ID ?? team.Id ?? team.id ?? t.TeamID ?? t.team_id;
      const teamName = team.Name ?? team.name ?? `Team ${teamId ?? ''}`;
      const createdAt = team.CreatedAt ?? team.created_at;
      return {
        team: {
          id: Number(teamId) as TeamId, name: String(teamName),
          ...(typeof createdAt === 'string' && createdAt !== '' ? { created_at: createdAt } : {}),
        },
        members: members.map(m => ({
          user_id: Number(m.UserID ?? m.user_id) as UserId,
          display_name: String(m.DisplayName ?? m.display_name ?? ''),
          role: m.Role ?? m.role ?? null,
          walkthrough: m.Walkthrough ?? m.walkthrough ?? '',
        })),
      };
    }),
    customers: customersArr.map(c => ({
      user_id: Number(c.UserID ?? c.user_id) as UserId,
      display_name: String(c.DisplayName ?? c.display_name ?? ''),
      role: c.Role ?? c.role ?? 'CUSTOMER',
    })),
    unassigned: unassignedArr.map(u => ({
      user_id: Number(u.UserID ?? u.user_id) as UserId,
      display_name: String(u.DisplayName ?? u.display_name ?? ''),
      status: u.Status ?? u.status ?? 'WAITING',
    })),
  };
}

export function normalizeInstructorStats(raw: any): ApiInstructorStatsResponse {
  const data = raw?.data ?? raw ?? {};
  const normalizeTeam = (t: any) => ({
    id: Number(t?.id ?? t?.ID ?? 0) as TeamId,
    name: String(t?.name ?? t?.Name ?? `Team ${t?.id ?? t?.ID ?? ''}`),
  });
  // Backend variants: some implementations return `leaderboard`, others return `teams`.
  const leaderboard = Array.isArray(data.leaderboard ?? data.Leaderboard)
    ? (data.leaderboard ?? data.Leaderboard)
    : Array.isArray(data.teams ?? data.Teams)
      ? (data.teams ?? data.Teams)
      : [];
  const normLeaderboard = leaderboard.map((item: any) => ({
    rank: Number(item.rank ?? item.Rank ?? 0),
    team: normalizeTeam(item.team ?? item.Team ?? {}),
    points: Number(item.points ?? item.Points ?? 0),
    total_sales: Number(item.total_sales ?? item.TotalSales ?? 0),
    unsold_jokes: Number(item.unsold_jokes ?? item.UnsoldJokes ?? item.unsoldJokes ?? 0),
    discarded_jokes: Number(item.discarded_jokes ?? item.DiscardedJokes ?? 0),
    batches_processed: Number(item.batches_processed ?? item.BatchesProcessed ?? 0),
    profit: Number(item.profit ?? item.Profit ?? 0),
    // Absent on a backend that predates it; the leaderboard then shows a dash.
    ...(item.balance != null ? { balance: Number(item.balance) } : {}),
    total_jokes: Number(item.total_jokes ?? item.TotalJokes ?? 0),
    published_jokes: Number(item.published_jokes ?? item.PublishedJokes ?? 0),
    // Lean rounds only: the leaderboard, debrief and learning curve key off it.
    ...(item.lean != null ? { lean: item.lean } : {}),
  }));

  return {
    round_id: Number(data.round_id ?? data.RoundId ?? data.roundId ?? 0) as RoundId,
    leaderboard: normLeaderboard,
  };
}

export interface ConfigSaveResult {
  /** False when the selected round refused the save (or there was no round to save to). */
  saved: boolean;
  feeRounds: number[];
}

export type InstructorLoginResult = 'ok' | 'wrong-password' | 'failed';

export interface GameContextType {
  user: User | null;
  roster: User[]; // Instructor: lobby; JM/QC: teammates
  login: (name: string, role: Role) => Promise<void>;
  /** Resolves 'wrong-password' on a 401 (the login screen says so inline, no alert),
   *  'failed' on any other error (alerted), 'ok' once signed in. */
  instructorLogin: (displayName: string, password: string) => Promise<InstructorLoginResult>;
  logout: () => void;
  
  config: GameConfig;
  /**
   * Applies `updates` locally and persists the round parameters. Lean settings
   * (fees, arrival window) go to every round still CONFIGURED; the rest to the
   * selected round. feeRounds lists the round numbers whose Lean settings were
   * written (empty when none changed or the save failed).
   */
  updateConfig: (updates: Partial<GameConfig>) => Promise<ConfigSaveResult>;
  setRound: (round: number) => void;
  /** Resolves true once the round runs; false when the start was refused (already alerted). */
  setGameActive: (active: boolean) => Promise<boolean>;
  endRound: () => Promise<void>;
  /** Instructor: start the five-minute practice before Round 1, or end it early. */
  startPractice: () => Promise<void>;
  endPractice: () => Promise<void>;
  /** Student: this pair's guided walkthrough opened, or is over. Best effort; nothing waits for it. */
  reportWalkthrough: (status: 'STARTED' | 'DONE') => void;
  toggleTeamPopup: (show: boolean) => Promise<void>;
  resetGame: () => Promise<boolean>;
  
  // Lobby / Team Formation
  formTeams: () => Promise<void>;
  resetToLobby: () => void;
  /** Instructor: switch a team's Joke Maker and Marketing pairs (two PATCHes, the first undone if the second fails). */
  swapTeamRoles: (teamId: number) => Promise<void>;
  /** Instructor: seat a pair in a team's slot, or send it back to the lobby; adopts the lobby the PATCH returns. */
  movePair: (userId: number, body: MoveBody) => Promise<void>;
  /** Instructor: a drop onto an occupied slot. The dragged pair takes it, the occupant takes its old seat (two PATCHes, the first undone if the second fails). */
  exchangePairs: (first: PairMove & { undo: MoveBody }, second: PairMove) => Promise<void>;

  // Team Name Management
  teamNames: Record<string, string>;
  updateTeamName: (teamNum: string, name: string) => void;
  updateUser: (userId: string, updates: Partial<User>) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;

  batches: Batch[];
  addBatch: (jokes: string[]) => Promise<void>;
  /** Resolves true when the backend accepted the batch, false otherwise. */
  submitRawBatch: (rawText: string) => Promise<boolean>;
  splitBatch: (batchId: string, jokes: string[]) => Promise<void>;
  unsplitBatch: (batchId: string) => Promise<void>;
  /** Resolves true when the backend accepted the publish. Resolves false when
   *  it did not: silently when there is no active round or the batch is not the
   *  one claimed (nothing was sent), or after an alert when the backend rejected
   *  it. Either way the caller keeps its decisions. There is no note to the
   *  Joke Maker: the course asked for none (the API still takes one; bots use it). */
  publishBatch: (
    batchId: string,
    publishedIds: number[],
    jokeTitles: { [jokeId: string]: string },
  ) => Promise<boolean>;
  
  sales: Record<string, number>; // jokeId -> count of purchases

  // API-driven view models
  roundId: RoundId | null;
  /** Instructor only: the backend ids of Round 1 and Round 2, from /rounds/active. */
  roundIds: { 1: RoundId | null; 2: RoundId | null };
  /** Each round's normalized status, from /rounds/active (null = unknown). Polled for the instructor and for seated students. */
  roundStatuses: { 1: RoundStatus | null; 2: RoundStatus | null };
  /** Each round's start and end (ms epoch, null when unknown), from /rounds/active whatever the round's status. */
  roundTimes: RoundTimes;
  /** The practice before Round 1; null when this game has had none (services/practice.ts). */
  practice: Practice | null;
  marketItems: ApiMarketItem[];
  teamSummary: ApiTeamSummaryResponse | null;
  /* Per-joke pass/fail feedback for the signed-in user's team. Dimension IDS
     only — the backend deliberately sends no categories, no ideal levels and no
     numbers, because teams are meant to reverse-engineer the hidden ideal by
     selling jokes. Null until the first successful poll (and in mock mode,
     which has no /feedback route). */
  teamFeedback: TeamFeedbackResponse | null;
  instructorLobby: InstructorLobby | null;
  instructorStats: ApiInstructorStatsResponse | null;
  instructorStatsRound1: ApiInstructorStatsResponse | null;
  instructorStatsRound2: ApiInstructorStatsResponse | null;
  qcQueue: ApiQcQueueNextResponse | null;
  /** Batches waiting for Marketing (queue/count `queue_size`), refreshed every poll whether or not a batch is held. Null until known. */
  qcQueueSize: number | null;
}

/** Exported so view tests can render a screen with a fake game (views/testing/renderWithGame.ts). */
export const GameContext = createContext<GameContextType | undefined>(undefined);

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) throw new Error('useGame must be used within a GameProvider');
  return context;
};

/**
 * Demo mode: on inside the guided tour's stage (components/tour/DemoStage.tsx),
 * off everywhere else. The stage renders the real student views under its own
 * GameContext.Provider (a scripted demo game, services/tour/demoGame.ts). The
 * value here is the scripted screen state the views read in place of their own
 * local state (services/tour/demoUi.ts); null means "not a demo". Anything that
 * could reach the network, write localStorage or start a timer that opens a
 * dialog checks useDemoMode() first.
 */
export const DemoModeContext = createContext<DemoUi | null>(null);
export const useDemoMode = (): boolean => useContext(DemoModeContext) !== null;
export const useDemoUi = (): DemoUi | null => useContext(DemoModeContext);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  /* A provider inside the guided tour's demo stage never polls. The stage uses
     its own demo context, not this provider; this is the backstop. */
  const demoMode = useDemoMode();
  const [user, setUser] = useState<User | null>(null);
  const [roundId, setRoundId] = useState<RoundId | null>(null);
  const [roundIds, setRoundIds] = useState<{ 1: RoundId | null; 2: RoundId | null }>({ 1: null, 2: null });
  const [roundStatuses, setRoundStatuses] = useState<{ 1: RoundStatus | null; 2: RoundStatus | null }>({ 1: null, 2: null });
  const [roundTimes, setRoundTimes] = useState<RoundTimes>(EMPTY_ROUND_TIMES);
  const [practice, setPractice] = useState<Practice | null>(null);
  const applyPractice = (active: unknown) => {
    const next = practiceFrom(active, nowMs());
    setPractice(prev => samePractice(prev, next));
  };
  const [roster, setRoster] = useState<User[]>([]);
  // The instructor's renames with their team's created_at; teamNames (below) is what screens show.
  const [savedTeamNames, setSavedTeamNames] = useState<SavedTeamNames>({});

  const [batches, setBatches] = useState<Batch[]>([]);
  const [sales] = useState<Record<string, number>>({}); // legacy; kept for compatibility but no longer authoritative

  const [marketItems, setMarketItems] = useState<ApiMarketItem[]>([]);
  const [teamSummary, setTeamSummary] = useState<ApiTeamSummaryResponse | null>(null);
  const [teamFeedback, setTeamFeedback] = useState<TeamFeedbackResponse | null>(null);
  const [instructorLobby, setInstructorLobby] = useState<InstructorLobby | null>(null);
  const [instructorStats, setInstructorStats] = useState<ApiInstructorStatsResponse | null>(null);
  const [instructorStatsByRoundNumber, setInstructorStatsByRoundNumber] = useState<Record<1 | 2, ApiInstructorStatsResponse | null>>({
    1: null,
    2: null,
  });
  const [qcQueue, setQcQueue] = useState<ApiQcQueueNextResponse | null>(null);
  /** Batches waiting for Marketing, from queue/count; null until the first count. Independent of qcQueue. */
  const [qcQueueSize, setQcQueueSize] = useState<number | null>(null);
  /* The Marketing poll closes over its first render, so it reads the held batch and the
     time of the last queue/next from refs. qcQueueRef mirrors qcQueue. */
  const qcQueueRef = useRef<ApiQcQueueNextResponse | null>(null);
  const qcNextFetchedAtRef = useRef<number>(0);
  /* Bumped by split, unsplit and release, which set qcQueue themselves: a queue/next
     already in flight when one lands is stale and the poll drops it. */
  const qcQueueGenRef = useRef<number>(0);
  useEffect(() => { qcQueueRef.current = qcQueue; }, [qcQueue]);
  const teamSummaryUnsupportedRef = useRef<boolean>(false);
  /* Same latch as teamSummaryUnsupportedRef: the in-browser mock API has no
     /feedback route, so without this every poll tick would fire a doomed
     request. One 404 and we stop asking. */
  const teamFeedbackUnsupportedRef = useRef<boolean>(false);
  const lastInstructorStatsFetchRef = useRef<Record<number, number>>({});
  const qcNextRetryAfterRef = useRef<number>(0);

  // Local caches to preserve UI that expects joke text (API does not return it for batch history).
  const submittedBatchJokesRef = useRef<Record<string, string[]>>({});

  // Polling controls
  const pollAbortRef = useRef<AbortController | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  
  /** The customer budget last read from the round; Start sends the budget only when it differs. */
  const storedBudgetRef = useRef<number | null>(null);

  const initialConfig = (): GameConfig => ({
    status: 'LOBBY', // Start in LOBBY to show setup screen
    round: 1,
    isActive: false,
    showTeamPopup: false,
    startTime: null,
    elapsedTime: 0,
    customerBudget: DEFAULT_CUSTOMER_BUDGET,
    round1BatchSize: 5,
    round2BatchLimit: DEFAULT_ROUND2_BATCH_LIMIT,
    marketPrice: DEFAULT_MARKET_PRICE,
    costOfPublishing: DEFAULT_COST_OF_PUBLISHING,
    costOfDiscard: DEFAULT_COST_OF_DISCARD,
    marketingNudge1Seconds: DEFAULT_MARKETING_NUDGE_1_SECONDS,
    marketingNudge2Seconds: DEFAULT_MARKETING_NUDGE_2_SECONDS,
    idealProfile: { ...DEFAULT_IDEAL_PROFILE },
    ...LEAN_DEFAULTS,
  });

  const [config, setConfig] = useState<GameConfig>(initialConfig());

  /* The stored config and hidden ideal joke, read back from the backend (instructor only), so a
     reload shows what was saved rather than the defaults. Fetched on mount and when the viewed
     round changes, never on an interval. A result applies only while its round is still the one
     in view (setRound and the poll change config.round without updateConfig), and never over a
     key the instructor edited while it was in flight. See storedConfigPatch for the rules. */
  const configEditCounterRef = useRef(0);
  const configEditSeqByKeyRef = useRef(new Map<keyof GameConfig, number>());
  /** The round the stored config is being read for; set while rendering, below. */
  const viewedRoundIdRef = useRef<RoundId | null>(null);
  /** False until a read for the round in view has resolved this session (see storedConfigSettled). */
  const storedConfigLoadedRef = useRef(false);
  /** Latched when the backend has no GET /config route: today's defaults stay, no retries. */
  const roundConfigUnsupportedRef = useRef(false);
  const isInstructorUser = user?.role === ('INSTRUCTOR' as Role);

  const loadStoredRoundConfig = async (targetRoundId: RoundId): Promise<boolean> => {
    if (roundConfigUnsupportedRef.current) return false;
    const editsBefore = configEditCounterRef.current;
    try {
      const res = await instructorService.getRoundConfig(targetRoundId);
      const isFirstLoad = !storedConfigLoadedRef.current;
      // After a reload between rounds the round in view is Round 2, which has no profile yet:
      // it inherits Round 1's (R23), so read Round 1's too. A failure there keeps the defaults.
      const round1Id = roundIds[1];
      const viewedRound = targetRoundId === roundIds[2] ? 2 : 1;
      const inheritFrom = round1Id && needsRound1Config(res.round, { isFirstLoad, viewedRound })
        ? await instructorService.getRoundConfig(round1Id).then(r => r.round, () => null)
        : null;
      const editedKeys = new Set<keyof GameConfig>();
      configEditSeqByKeyRef.current.forEach((seq, key) => { if (seq > editsBefore) editedKeys.add(key); });
      const roundStillViewed = viewedRoundIdRef.current === targetRoundId;
      const patch = storedConfigPatch(res.round, {
        roundStillViewed,
        isFirstLoad,
        editedKeys,
        inheritFrom,
      });
      storedConfigLoadedRef.current = storedConfigSettled(storedConfigLoadedRef.current, roundStillViewed);
      if (Object.keys(patch).length === 0) return false;
      // Start compares against this, so it is only ever set from the round in view (patch is empty otherwise).
      if (patch.customerBudget !== undefined) storedBudgetRef.current = patch.customerBudget;
      setConfig(prev => ({ ...prev, ...patch }));
      return true;
    } catch (e) {
      storedConfigLoadedRef.current = storedConfigSettled(storedConfigLoadedRef.current, viewedRoundIdRef.current === targetRoundId);
      if (e instanceof ApiError && isRouteMissing(e)) {
        if (!roundConfigUnsupportedRef.current) console.warn('This backend cannot read the round config back (no GET /config); showing defaults.');
        roundConfigUnsupportedRef.current = true;
      }
      return false;
    }
  };

  const viewedRoundId = roundIds[config.round === 2 ? 2 : 1];
  // Set while rendering, not in the effect: a read that resolves between this render and
  // its effect must already see the new round as the one in view.
  viewedRoundIdRef.current = isInstructorUser ? viewedRoundId : null;
  useEffect(() => {
    if (!isInstructorUser || !viewedRoundId) return;
    void loadStoredRoundConfig(viewedRoundId);
    // loadStoredRoundConfig only reads refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInstructorUser, viewedRoundId]);

  // The instructor's team renames, kept in this browser (best-effort, never in a watch tab).
  const instructorIdForNames = user?.role === ('INSTRUCTOR' as Role) ? user.user_id : null;
  useEffect(() => {
    if (instructorIdForNames == null || isWatchMode()) return;
    setSavedTeamNames(loadTeamNames(browserNameStore(), teamNamesKey(instructorIdForNames)));
  }, [instructorIdForNames]);
  // A name saved for a team that a reset elsewhere has since recreated is dropped, here and in
  // the store, once the lobby lists that team (services/teamNames.ts).
  const lobbyTeams = useMemo(() => instructorLobby?.teams.map(t => t.team) ?? null, [instructorLobby]);
  const liveSavedNames = useMemo(() => liveTeamNames(savedTeamNames, lobbyTeams), [savedTeamNames, lobbyTeams]);
  useEffect(() => {
    if (liveSavedNames === savedTeamNames) return;
    setSavedTeamNames(liveSavedNames);
    if (instructorIdForNames != null && !isWatchMode()) {
      saveTeamNames(browserNameStore(), teamNamesKey(instructorIdForNames), liveSavedNames);
    }
  }, [liveSavedNames, savedTeamNames, instructorIdForNames]);
  const teamNames = useMemo(() => ({ ...INITIAL_TEAM_NAMES, ...nameLabels(liveSavedNames) }), [liveSavedNames]);

  // Restore local caches across refresh (best-effort). Not in a watch tab:
  // these shared caches belong to the instructor or another user of this
  // browser, not to the bot being watched.
  useEffect(() => {
    if (isWatchMode()) return;
    try {
      const raw = localStorage.getItem(LS_SUBMITTED_BATCH_JOKES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          submittedBatchJokesRef.current = parsed as Record<string, string[]>;
        }
      }
    } catch {
      // ignore
    }
  }, []);
  // Initial load from localStorage (session only)
  useEffect(() => {
    // A watch tab takes its identity from this tab only; the shared
    // localStorage belongs to the instructor. See services/watchMode.ts.
    const watching = getWatchIdentity();
    if (watching) {
      setUser(makeUser({ user_id: watching.userId as UserId, display_name: watching.displayName }, 'UNASSIGNED' as Role, null));
      return;
    }
    const storedUserId = localStorage.getItem(LS_USER_ID);
    const storedName = localStorage.getItem(LS_DISPLAY_NAME);
    const storedRole = localStorage.getItem(LS_ROLE);
    const storedRoundId = localStorage.getItem(LS_ROUND_ID);
    if (storedUserId && storedName) {
      const uid = Number(storedUserId);
      if (!Number.isNaN(uid)) {
        const role = storedRole === 'INSTRUCTOR' ? ('INSTRUCTOR' as Role) : ('UNASSIGNED' as Role);
        setUser(makeUser({ user_id: uid as UserId, display_name: storedName }, role, null));
        if (role === ('INSTRUCTOR' as Role) && storedRoundId) {
          const rid = Number(storedRoundId);
          if (!Number.isNaN(rid)) setRoundId(rid as RoundId);
        }
      }
    }
  }, []);

  // Professional polling: /v1/session/me + /v1/rounds/active (+ role-specific data)
  useEffect(() => {
    // Start polling only when a user is present (after login/join), and never
    // in demo mode.
    if (!user || demoMode) {
      // ensure no timers are running
      pollAbortRef.current?.abort();
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }

    let cancelled = false;

    const poll = async () => {
      pollAbortRef.current?.abort();
      pollAbortRef.current = new AbortController();

      try {
        // Instructors: poll lobby + stats, and ALSO poll /rounds/active so the instructor UI
        // always reflects whether the round is running (even after logout/login).
        if (user.role === ('INSTRUCTOR' as Role)) {
          let effectiveRoundId = roundId;
          let normalizedStatus: 'ACTIVE' | 'ENDED' | 'CONFIGURED' | null = null;
          let isActive = false;
          let round1Status: 'ACTIVE' | 'ENDED' | 'CONFIGURED' | null = null;
          let apiRoundNumber: number | undefined = undefined;
          let r1: any = null;
          let r2: any = null;
          let r1Id: RoundId | null = null;
          let r2Id: RoundId | null = null;
          let r2Status: 'ACTIVE' | 'ENDED' | 'CONFIGURED' | null = null;

          // Prefer /rounds/active to derive round status + correct round id (supports distinct ids per round).
          try {
            const active = await sessionService.activeRound();
            const payload: any = active as any;
            const rounds = Array.isArray(payload?.data?.rounds ?? payload?.rounds ?? active.rounds)
              ? (payload?.data?.rounds ?? payload?.rounds ?? active.rounds)
              : [];
            const pickStatus = (r: any) => normalizeRoundStatus(r?.status);
            r1 = rounds.find((r: any) => Number(r?.round_number) === 1) ?? null;
            r2 = rounds.find((r: any) => Number(r?.round_number) === 2) ?? null;
            round1Status = pickStatus(r1);
            r2Status = pickStatus(r2);
            r1Id = (r1?.id ?? null) as RoundId | null;
            r2Id = (r2?.id ?? null) as RoundId | null;
            if (!cancelled) {
              const ids = { 1: r1Id, 2: r2Id };
              setRoundIds(prev => (prev[1] === ids[1] && prev[2] === ids[2] ? prev : ids));
              const sts = { 1: round1Status, 2: r2Status };
              setRoundStatuses(prev => (prev[1] === sts[1] && prev[2] === sts[2] ? prev : sts));
              const times = roundTimesFrom(r1, r2);
              setRoundTimes(prev => (sameRoundTimes(prev, times) ? prev : times));
              applyPractice(active);
            }

            const activeRound = rounds.find((r: any) => pickStatus(r) === 'ACTIVE') ?? null;
            const selectedRound =
              activeRound ??
              (round1Status === 'ENDED' ? r2 : null) ??
              r1 ??
              rounds[0] ??
              null;

            normalizedStatus = pickStatus(selectedRound) ?? 'CONFIGURED';
            isActive = normalizedStatus === 'ACTIVE';
            apiRoundNumber = selectedRound?.round_number as number | undefined;
            const rid = (selectedRound?.id ?? null) as RoundId | null;
            if (rid) {
              effectiveRoundId = rid;
              if (!cancelled && rid !== roundId) setRoundId(rid);
            }

            // Keep instructor UI in sync with backend-controlled round state.
            if (!cancelled) {
              const popupActiveRaw = Boolean(
                (apiRoundNumber === 2 ? selectedRound?.is_popped_active : r2?.is_popped_active) ?? false,
              );
              const popupActive = (apiRoundNumber ?? 1) === 2 && popupActiveRaw;

              setConfig(prev => {
                const baseRound = apiRoundNumber ?? prev.round ?? 1;
                const nextRound = round1Status === 'ENDED' ? 2 : baseRound;
                const nextStartTime =
                  isActive
                    ? (selectedRound?.started_at ? Date.parse(selectedRound.started_at) : prev.startTime ?? Date.now())
                    : null;
                const elapsed =
                  isActive && nextStartTime
                    ? Math.max(0, Math.floor((nowMs() - nextStartTime) / 1000))
                    : prev.elapsedTime;

                // Only trust backend-provided config numbers once the round has started (or ended).
                // Before start, some backends return placeholder values like { customer_budget: 0, batch_size: 1 }.
                const shouldUseBackendConfig = isActive || normalizedStatus === 'ENDED';
                // The budget is read whatever the status: the stored value is real before the start too.
                const nextCustomerBudget = customerBudgetFromRound(selectedRound, prev.customerBudget);
          if (Number(selectedRound?.customer_budget) > 0) storedBudgetRef.current = Number(selectedRound?.customer_budget);
                const nextRound1BatchSize =
                  shouldUseBackendConfig && Number(r1?.batch_size) > 1
                    ? Number(r1?.batch_size)
                    : prev.round1BatchSize;
                const nextRound2BatchLimit =
                  shouldUseBackendConfig && Number((r2 as any)?.max_batch_size ?? (r2 as any)?.MaxBatchSize ?? r2?.batch_size) > 1
                    ? Number((r2 as any)?.max_batch_size ?? (r2 as any)?.MaxBatchSize ?? r2?.batch_size)
                    : (prev.round2BatchLimit ?? DEFAULT_ROUND2_BATCH_LIMIT);
                const nextMarketPrice =
                  // Read whatever the status, like the budget: a price set before Start survives a refresh.
                  Number(selectedRound?.market_price) > 0
                    ? Number(selectedRound?.market_price)
                    : prev.marketPrice ?? DEFAULT_MARKET_PRICE;
                // Listing and discard are read whatever the status, like the Lean fees: the backend stores
                // the class's values before Start, and the tour and waiting room price them.
                const { costOfPublishing: nextCostOfPublishing, costOfDiscard: nextCostOfDiscard } = listingAndDiscardFromRound(
                  selectedRound as any,
                  { costOfPublishing: prev.costOfPublishing ?? DEFAULT_COST_OF_PUBLISHING, costOfDiscard: prev.costOfDiscard ?? DEFAULT_COST_OF_DISCARD },
                );
                return {
                  ...prev,
                  status: isActive ? 'PLAYING' : (round1Status === 'ENDED' ? 'PLAYING' : 'LOBBY'),
                  round: nextRound,
                  isActive,
                  showTeamPopup: popupActive,
                  startTime: nextStartTime,
                  elapsedTime: elapsed,
                  customerBudget: nextCustomerBudget,
                  round1BatchSize: nextRound1BatchSize,
                  round2BatchLimit: nextRound2BatchLimit,
                  marketPrice: nextMarketPrice,
                  costOfPublishing: nextCostOfPublishing,
                  costOfDiscard: nextCostOfDiscard,
                  // Lean settings are read unconditionally (not gated on
                  // shouldUseBackendConfig): the instructor picks them before
                  // start, and a backend without them reads as CLASSIC.
                  ...leanConfigFromRound(selectedRound),
                };
              });
            }
          } catch {
            // ignore; fallback to session/me for round id below
          }

          // Fallback: if we still don't know roundId (e.g., older backends), resolve via /session/me.
          if (!effectiveRoundId) {
            try {
              const me = await sessionService.me();
              if (!cancelled) {
                effectiveRoundId = me.round_id;
                setRoundId(me.round_id);
              }
            } catch (e) {
              // If /session/me fails due to session loss, don't spin forever.
              if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
                logout();
                return;
              }
            }
          }

          if (!effectiveRoundId) return;
          try {
            // Market list for instructor (read-only): supports the instructor Live Market panel.
            // Best-effort; if it fails we keep the last known marketItems.
            try {
              const marketRaw = await customerService.market(effectiveRoundId);
              const market: any = (marketRaw as any)?.data ?? marketRaw;
              const items = (market?.items ?? []) as ApiMarketItem[];
              if (!cancelled) {
                setMarketItems(prev => {
                  if (prev.length !== items.length) return items;
                  for (let i = 0; i < prev.length; i++) {
                    const a = prev[i];
                    const b = items[i];
                    if (
                      a.joke_id !== b.joke_id ||
                      a.team_id !== b.team_id ||
                      Number(a.sold_count ?? 0) !== Number(b.sold_count ?? 0) ||
                      Boolean(a.sold_out) !== Boolean(b.sold_out)
                    ) {
                      return items;
                    }
                  }
                  return prev;
                });
              }
            } catch {
              // ignore
            }

            const rawLobby = await instructorService.lobby(effectiveRoundId);
            let stats: any = null;

            // Stats: keep current round stats + also cache per-round stats for Round 1/2 so the UI can
            // view Round 1 stats during Round 2.
            const now = nowMs();
            const shouldFetchStatsForRound = (roundNum: 1 | 2, rid: RoundId | null, st: any) => {
              if (!rid) return false;
              const s = normalizeRoundStatus(st?.status) ?? null;
              // Only bother fetching stats when the round has started or ended (backend may 404/empty otherwise).
              if (!(s === 'ACTIVE' || s === 'ENDED')) return false;
              const last = lastInstructorStatsFetchRef.current[roundNum] ?? 0;
              return now - last >= POLL_INTERVAL_MS; // align with poll interval
            };

            const fetches: Array<Promise<{ roundNum: 1 | 2; raw: any } | null>> = [
              (async () => {
                if (!shouldFetchStatsForRound(1, r1Id, r1)) return null;
                try {
                  const raw = await instructorService.stats(r1Id as RoundId);
                  lastInstructorStatsFetchRef.current[1] = now;
                  return { roundNum: 1, raw };
                } catch {
                  return null;
                }
              })(),
              (async () => {
                if (!shouldFetchStatsForRound(2, r2Id, r2)) return null;
                try {
                  const raw = await instructorService.stats(r2Id as RoundId);
                  lastInstructorStatsFetchRef.current[2] = now;
                  return { roundNum: 2, raw };
                } catch {
                  return null;
                }
              })(),
            ];

            // Always try current round stats if we couldn't resolve per-round ids yet.
            try {
              if (isActive || normalizedStatus === 'ENDED' || normalizedStatus == null) {
                stats = await instructorService.stats(effectiveRoundId);
              }
            } catch {
              // ignore stats failures
            }

            if (!cancelled) {
              const lobbyNormalized = normalizeInstructorLobby(rawLobby, effectiveRoundId);
              setInstructorLobby(lobbyNormalized);
              if (stats) {
                const norm = normalizeInstructorStats((stats as any)?.data ?? stats ?? null);
                setInstructorStats(norm);
                // Also drop into per-round cache if we can infer the round number.
                if (r1Id && norm.round_id === r1Id) {
                  setInstructorStatsByRoundNumber(prev => ({ ...prev, 1: norm }));
                } else if (r2Id && norm.round_id === r2Id) {
                  setInstructorStatsByRoundNumber(prev => ({ ...prev, 2: norm }));
                } else if (apiRoundNumber === 1 || apiRoundNumber === 2) {
                  setInstructorStatsByRoundNumber(prev => ({ ...prev, [apiRoundNumber as 1 | 2]: norm }));
                }
              }

              // Update per-round stats from fetches (if any).
              Promise.all(fetches).then(results => {
                if (cancelled) return;
                const updates: Partial<Record<1 | 2, ApiInstructorStatsResponse>> = {};
                for (const r of results) {
                  if (!r) continue;
                  const norm = normalizeInstructorStats((r.raw as any)?.data ?? r.raw ?? null);
                  updates[r.roundNum] = norm;
                }
                if (Object.keys(updates).length) {
                  setInstructorStatsByRoundNumber(prev => ({ ...prev, ...(updates as any) }));
                }
              });

              // Build roster for instructor drag/drop (teams + customers + unassigned)
              setRoster(rosterFromLobby(lobbyNormalized));
            }
          } catch (e) {
            // If the backend wiped the instructor during reset, stop polling and force re-login.
            if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.status === 404)) {
              logout();
              return;
            }
            // otherwise ignore; instructor endpoints will surface errors on action
          }
          return;
        }

        const me = await sessionService.me();
        if (cancelled) return;

        // Determine effective round id from session/me or active round fallback.
        // Some backends may omit round_id from /session/me; use active round id if present.
        const effectiveRoundIdFromMe = me.round_id ?? null;

        let role = toRole(me.assignment.role);
        // Only demote to UNASSIGNED when participant is waiting and not an instructor.
        if (role !== ('INSTRUCTOR' as Role) && me.participant?.status === 'WAITING') {
          role = 'UNASSIGNED' as Role;
        }
        const teamId = role === ('UNASSIGNED' as Role) ? null : me.assignment.team_id;
        const nextUser = makeUser(me.user, role, teamId);

        setUser(prev => {
          if (!prev) return nextUser;
          // IMPORTANT: avoid resetting customer fields (wallet/purchases) to defaults on every poll tick.
          // We treat these as "statistics" and only update them when API values change.
          const keepCustomerFields = role === ('CUSTOMER' as Role);
          const merged: User = {
            ...prev,
            ...nextUser,
            wallet: keepCustomerFields ? prev.wallet : nextUser.wallet,
            purchasedJokes: keepCustomerFields ? prev.purchasedJokes : nextUser.purchasedJokes,
          };
          // avoid re-render storms
          const same =
            prev.user_id === merged.user_id &&
            prev.role === merged.role &&
            prev.team_id === merged.team_id &&
            prev.wallet === merged.wallet &&
            JSON.stringify(prev.purchasedJokes) === JSON.stringify(merged.purchasedJokes);
          return same ? prev : merged;
        });

        // An unassigned pair only needs the rounds' statuses and times, for the waiting room's
        // andon and next step; everything else round-related is skipped.
        if (role === ('UNASSIGNED' as Role)) {
          try {
            const active = await sessionService.activeRound();
            if (cancelled) return;
            const { statuses: sts, times } = roundStateFromActive(playPracticeAsRound1(active));
            applyPractice(active);
            setRoundStatuses(prev => (prev[1] === sts[1] && prev[2] === sts[2] ? prev : sts));
            setRoundTimes(prev => (sameRoundTimes(prev, times) ? prev : times));
          } catch {
            // keep the last known statuses; the next poll tries again
          }
          if (cancelled) return;
          setConfig(prev => ({
            ...prev,
            status: 'LOBBY',
            isActive: false,
            startTime: null,
            elapsedTime: 0,
          }));
          return;
        }

        const active = await sessionService.activeRound();
        if (cancelled) return;

        // Both rounds' statuses, so a student screen can tell "between rounds" from "class over".
        // While practice runs it stands in for Round 1 on every student screen.
        const { rounds, statuses: sts, times } = roundStateFromActive(playPracticeAsRound1(active));
        applyPractice(active);
        const pickStatus = (r: any) => normalizeRoundStatus(r?.status);
        const r1 = rounds.find(r => Number(r?.round_number) === 1) ?? null;
        const r2 = rounds.find(r => Number(r?.round_number) === 2) ?? null;
        const round1Status = sts[1];
        setRoundStatuses(prev => (prev[1] === sts[1] && prev[2] === sts[2] ? prev : sts));
        setRoundTimes(prev => (sameRoundTimes(prev, times) ? prev : times));

        const activeRound = rounds.find(r => pickStatus(r) === 'ACTIVE') ?? null;
        // If nothing is ACTIVE, prefer Round 2 once Round 1 has ended.
        const selectedRound =
          activeRound ??
          (round1Status === 'ENDED' ? r2 : null) ??
          r1 ??
          rounds[0] ??
          null;

        const effectiveRoundId =
          (selectedRound?.id as RoundId | undefined) ??
          effectiveRoundIdFromMe ??
          roundId;
        if (effectiveRoundId && effectiveRoundId !== roundId) {
          // Leaving practice: nothing of it may show in Round 1.
          if (roundId != null && roundId === practiceFrom(active, 0)?.id) {
            setBatches([]);
            setTeamSummary(null);
            setTeamFeedback(null);
            qcQueueRef.current = null;
            qcQueueGenRef.current += 1;
            qcNextFetchedAtRef.current = 0;
            setQcQueue(null);
            setQcQueueSize(null);
          }
          setRoundId(effectiveRoundId);
        } else if (effectiveRoundIdFromMe && roundId == null) {
          setRoundId(effectiveRoundIdFromMe);
        }
        const apiRoundNumber = selectedRound?.round_number as number | undefined;
        const normalizedStatus = pickStatus(selectedRound) ?? 'CONFIGURED';
        const isActive = normalizedStatus === 'ACTIVE';

        // Backend-controlled Round 2 team popup flag.
        const popupActiveRaw = Boolean(
          (apiRoundNumber === 2 ? selectedRound?.is_popped_active : r2?.is_popped_active) ?? false,
        );
        const popupActive = (apiRoundNumber ?? 1) === 2 && popupActiveRaw;

        setConfig(prev => {
          const baseRound = apiRoundNumber ?? prev.round ?? 1;
          // Auto-advance UI: after Round 1 is ENDED, default to Round 2 even before it becomes ACTIVE.
          const nextRound = round1Status === 'ENDED' ? 2 : baseRound;
          const nextStartTime =
            isActive
              ? (selectedRound?.started_at ? Date.parse(selectedRound.started_at) : prev.startTime ?? Date.now())
              : null;
          const elapsed =
            isActive && nextStartTime
              ? Math.max(0, Math.floor((nowMs() - nextStartTime) / 1000))
              : prev.elapsedTime;

          // Only trust backend-provided config numbers once the round has started (or ended).
          // Before start, some backends return placeholder values like { customer_budget: 0, batch_size: 1 }.
          const shouldUseBackendConfig = isActive || normalizedStatus === 'ENDED';
          const nextCustomerBudget = customerBudgetFromRound(selectedRound, prev.customerBudget);
          if (Number(selectedRound?.customer_budget) > 0) storedBudgetRef.current = Number(selectedRound?.customer_budget);
          const nextRound1BatchSize =
            shouldUseBackendConfig && Number(r1?.batch_size) > 1
              ? Number(r1?.batch_size)
              : prev.round1BatchSize;
          const nextRound2BatchLimit =
            shouldUseBackendConfig && Number((r2 as any)?.max_batch_size ?? (r2 as any)?.MaxBatchSize ?? r2?.batch_size) > 1
              ? Number((r2 as any)?.max_batch_size ?? (r2 as any)?.MaxBatchSize ?? r2?.batch_size)
              : (prev.round2BatchLimit ?? DEFAULT_ROUND2_BATCH_LIMIT);
          const nextMarketPrice =
            // Read whatever the status, like the budget: a price set before Start survives a refresh.
            Number(selectedRound?.market_price) > 0
              ? Number(selectedRound?.market_price)
              : prev.marketPrice ?? DEFAULT_MARKET_PRICE;
          // Listing and discard are read whatever the status, like the Lean fees: the backend stores
          // the class's values before Start, and the tour and waiting room price them.
          const { costOfPublishing: nextCostOfPublishing, costOfDiscard: nextCostOfDiscard } = listingAndDiscardFromRound(
            selectedRound as any,
            { costOfPublishing: prev.costOfPublishing ?? DEFAULT_COST_OF_PUBLISHING, costOfDiscard: prev.costOfDiscard ?? DEFAULT_COST_OF_DISCARD },
          );
          return {
            ...prev,
            status: isActive ? 'PLAYING' : (round1Status === 'ENDED' ? 'PLAYING' : 'LOBBY'),
            round: nextRound,
            isActive,
            showTeamPopup: popupActive,
            startTime: nextStartTime,
            elapsedTime: elapsed,
            customerBudget: nextCustomerBudget,
            round1BatchSize: nextRound1BatchSize,
            round2BatchLimit: nextRound2BatchLimit,
            marketPrice: nextMarketPrice,
            costOfPublishing: nextCostOfPublishing,
            costOfDiscard: nextCostOfDiscard,
            // Lean settings of the current round; CLASSIC when absent.
            ...leanConfigFromRound(selectedRound),
          };
        });

        // Role-specific data
        if (role === ('INSTRUCTOR' as Role)) {
          try {
            const rawLobby = await instructorService.lobby(me.round_id);
            let stats: any = null;
            // NOTE: do not depend on React state `config` here; this polling closure
            // does not re-bind on config changes. Use the freshly computed round status
            // from this poll cycle (isActive / normalizedStatus).
            if (isActive || normalizedStatus === 'ENDED') {
              try {
                stats = await instructorService.stats(me.round_id);
              } catch {
                // ignore stats failures; keep lobby data
              }
            }
            if (!cancelled) {
              const lobbyNormalized = normalizeInstructorLobby(rawLobby, me.round_id);
              setInstructorLobby(lobbyNormalized);
              if (stats) setInstructorStats(normalizeInstructorStats((stats as any)?.data ?? stats ?? null));

              // Build roster for instructor drag/drop (teams + customers + unassigned)
              setRoster(rosterFromLobby(lobbyNormalized));
            }
          } catch {
            // ignore; instructor endpoints will surface errors on action
          }
        } else if (role === ('JOKE_MAKER' as Role) && me.assignment.team_id) {
          const effectiveRound = effectiveRoundId ?? me.round_id ?? null;
          if (!effectiveRound) {
            // cannot fetch team data without round id; wait for next poll
            return;
          }
          // Avoid spamming endpoints that require an ACTIVE round.
          // Also allow ENDED so teams can still view history where supported.
          const canFetchTeamData = isActive || normalizedStatus === 'ENDED';
          if (!canFetchTeamData) {
            // Still allow Round 2 popup roster to show teammates even when round isn't active.
            if (!cancelled) {
              if (popupActive) {
                const teammates = Array.isArray(me.teammates) ? me.teammates : [];
                const users: User[] = [
                  nextUser,
                  ...teammates.map(t =>
                    makeUser(
                      { user_id: Number(t.user_id) as UserId, display_name: String(t.display_name ?? '') },
                      toRole(t.role),
                      me.assignment.team_id as TeamId,
                    ),
                  ),
                ];
                setRoster(users);
              } else {
                setRoster([nextUser]);
              }
            }
            return;
          }
          try {
            const listPromise = jmService.listTeamBatches(effectiveRound, me.assignment.team_id);
            const summaryPromise = teamSummaryUnsupportedRef.current
              ? Promise.resolve(null)
              : jmService.teamSummary(effectiveRound, me.assignment.team_id);
            const [summaryRaw, listRaw] = await Promise.all([summaryPromise, listPromise]);
            if (!cancelled) {
              const summaryData: any = summaryRaw ? ((summaryRaw as any)?.data ?? summaryRaw) : null;
              const listData: any = (listRaw as any)?.data ?? listRaw;
              const batchesArr: any[] = Array.isArray(listData?.batches) ? listData.batches : [];

              if (summaryData) setTeamSummary(summaryData as any);
              const roundNumber = apiRoundNumber ?? config.round ?? 1;
              const mapped = batchesArr.map(b =>
                mapBatchFromTeamList(
                  roundNumber,
                  me.assignment.team_id!,
                  b,
                  submittedBatchJokesRef.current[`${effectiveRound}:${String(b.batch_id)}`],
                ),
              );
              setBatches([...mapped].sort((a, b) => (a.batch_id - b.batch_id)));
            }
          } catch (e) {
            // If backend doesn't implement team summary, stop calling it.
            if (e instanceof ApiError && (e.status === 404 || e.code === 'NOT_FOUND')) {
              teamSummaryUnsupportedRef.current = true;
            }
            // ignore; action will surface
          }

          /* No customer feedback for the Joke Maker: it is Marketing-only (see
             TEAM_FEEDBACK_ROLES). The Joke Maker hears from Marketing instead. */

          // Round 2: show team popup members when backend says popup is active.
          if (popupActive) {
            // Use /session/me teammates to populate popup (no lobby fetch).
            const teammates = Array.isArray(me.teammates) ? me.teammates : [];
            if (!cancelled) {
              const users: User[] = [
                nextUser,
                ...teammates.map(t =>
                  makeUser(
                    { user_id: Number(t.user_id) as UserId, display_name: String(t.display_name ?? '') },
                    toRole(t.role),
                    me.assignment.team_id as TeamId,
                  ),
                ),
              ];
              setRoster(users.length ? users : [nextUser]);
            }
          } else {
            // Default: keep roster minimal (self only)
            setRoster([nextUser]);
          }
        } else if (role === ('QUALITY_CONTROL' as Role)) {
          const effectiveRound = effectiveRoundId ?? me.round_id ?? null;
          if (!effectiveRound) {
            setQcQueue(null);
            setQcQueueSize(null);
            return;
          }
          // Avoid spamming endpoints that require an ACTIVE round.
          const canFetchQcWork = isActive || normalizedStatus === 'ENDED';
          if (!canFetchQcWork) {
            if (!cancelled) { setQcQueue(null); setQcQueueSize(null); }
            // Still allow the popup roster. The batch list keeps the last API-hydrated
            // one (as the Joke Maker's does), so the recap and Found a buyer survive.
            if (!cancelled) {
              if (popupActive) {
                const popupTeamId = (me.assignment.team_id ?? null) as TeamId | null;
                const teammates = Array.isArray(me.teammates) ? me.teammates : [];
                const users: User[] = [
                  nextUser,
                  ...teammates.map(t =>
                    makeUser(
                      { user_id: Number(t.user_id) as UserId, display_name: String(t.display_name ?? '') },
                      toRole(t.role),
                      (popupTeamId ?? null) as TeamId,
                    ),
                  ),
                ];
                setRoster(users.length ? users : [nextUser]);
              } else {
                setRoster([nextUser]);
              }
            }
            return;
          }
          // QC queue (live work), team summary, feedback and batch history: one Marketing tick.
          const { summaryTeamId } = await pollMarketingWork({
            io: MARKETING_POLL_IO,
            role,
            roundId: effectiveRound as RoundId,
            roundNumber: apiRoundNumber ?? config.round ?? 1,
            teamId: (me.assignment?.team_id ?? null) as TeamId | null,
            mayClaim: () => mayClaimMarketingBatch(teamId),
            isCancelled: () => cancelled,
            refs: {
              qcQueue: qcQueueRef,
              qcNextRetryAfter: qcNextRetryAfterRef,
              qcNextFetchedAt: qcNextFetchedAtRef,
              qcQueueGen: qcQueueGenRef,
              teamSummaryUnsupported: teamSummaryUnsupportedRef,
              teamFeedbackUnsupported: teamFeedbackUnsupportedRef,
              submittedBatchJokes: submittedBatchJokesRef,
            },
            set: {
              queue: setQcQueue,
              queueSize: setQcQueueSize,
              teamSummary: setTeamSummary,
              teamFeedback: setTeamFeedback,
              batches: setBatches,
            },
          });

          if (popupActive) {
            const popupTeamId = (summaryTeamId ?? me.assignment.team_id ?? null) as TeamId | null;
            // Use /session/me teammates to populate popup (no lobby fetch).
            const teammates = Array.isArray(me.teammates) ? me.teammates : [];
            if (!cancelled) {
              const users: User[] = [
                nextUser,
                ...teammates.map(t =>
                  makeUser(
                    { user_id: Number(t.user_id) as UserId, display_name: String(t.display_name ?? '') },
                    toRole(t.role),
                    (popupTeamId ?? null) as TeamId,
                  ),
                ),
              ];
              setRoster(users.length ? users : [nextUser]);
            }
          } else {
            setRoster([nextUser]);
          }
        }
      } catch (e) {
        // If session/me fails because user is not found, clear session so user can re-join lobby.
        if (e instanceof ApiError && e.status === 404) {
          logout();
          return;
        }
        // Otherwise ignore transient errors; user can retry.
      }
    };

    poll();

    const startTimer = () => {
      if (pollTimerRef.current) return;
      pollTimerRef.current = setInterval(poll, POLL_INTERVAL_MS);
    };
    const stopTimer = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        poll();
        startTimer();
      } else {
        stopTimer();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (document.visibilityState === 'visible') startTimer();

    return () => {
      cancelled = true;
      pollAbortRef.current?.abort();
      document.removeEventListener('visibilitychange', onVisibility);
      stopTimer();
    };
  }, [user?.user_id, user?.role, roundId]);

  // Timer Logic
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (config.isActive) {
      timer = setInterval(() => {
        setConfig(prev => {
          if (!prev.startTime) return prev;
          const nextElapsed = Math.max(0, Math.floor((nowMs() - prev.startTime) / 1000));
          if (nextElapsed === prev.elapsedTime) return prev;
          return { ...prev, elapsedTime: nextElapsed };
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [config.isActive, config.startTime]);

  const login = async (name: string, _role: Role) => {
    const display_name = name.trim();
    if (!display_name) return;
    try {
      const joined = await sessionService.join({ display_name });
      localStorage.setItem(LS_USER_ID, String(joined.user.user_id));
      localStorage.setItem(LS_DISPLAY_NAME, joined.user.display_name);
      localStorage.setItem(LS_ROLE, 'UNASSIGNED');
      localStorage.removeItem(LS_ROUND_ID);

      // Immediately set local user to unblock router; polling will hydrate assignment.
      const next = makeUser(joined.user, 'UNASSIGNED' as Role, null);
      setUser(next);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.code === 'NAME_TAKEN') {
        alert('Name already taken. Please choose a different display name.');
        return;
      }
      alert('Failed to join session. Please try again.');
    }
  };

  const instructorLogin = async (displayName: string, password: string): Promise<InstructorLoginResult> => {
    const display_name = displayName.trim();
    if (!display_name || !password.trim()) return 'failed';
    try {
      const resp = await instructorService.login({ display_name, password });
      localStorage.setItem(LS_USER_ID, String(resp.user.user_id));
      localStorage.setItem(LS_DISPLAY_NAME, resp.user.display_name);
      localStorage.setItem(LS_ROLE, 'INSTRUCTOR');
      localStorage.setItem(LS_ROUND_ID, String(resp.round_id));
      const next = makeUser(
        { user_id: resp.user.user_id as UserId, display_name: resp.user.display_name },
        'INSTRUCTOR' as Role,
        null,
      );
      setUser(next);
      setRoundId(resp.round_id);
      return 'ok';
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 401) return 'wrong-password';
        if (e.status === 400) {
          alert('Invalid login payload.');
          return 'failed';
        }
      }
      alert('Failed to login as instructor.');
      return 'failed';
    }
  };

  const logout = () => {
    // stop polling immediately
    pollAbortRef.current?.abort();
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    setUser(null);
    // No-op in a watch tab: this runs on a 404 from /session/me, so removing a
    // bot while watching it would otherwise log the instructor out everywhere.
    clearPersisted([LS_USER_ID, LS_DISPLAY_NAME, LS_ROLE, LS_ROUND_ID]);
    setRoundId(null);
    setConfig(initialConfig());
    setRoster([]);
    setBatches([]);
    setMarketItems([]);
    setTeamSummary(null);
    setTeamFeedback(null);
    /* Clear the "route missing" latches too. They exist to stop hammering a
       backend that 404s, not to remember a verdict for the rest of the page's
       life — a latch tripped before a route existed must not outlive the
       session it was tripped in. */
    teamSummaryUnsupportedRef.current = false;
    teamFeedbackUnsupportedRef.current = false;
    roundConfigUnsupportedRef.current = false;
    storedConfigLoadedRef.current = false;
    setInstructorLobby(null);
    setInstructorStats(null);
    setInstructorStatsByRoundNumber({ 1: null, 2: null });
    setRoundIds({ 1: null, 2: null });
    setRoundStatuses({ 1: null, 2: null });
    setRoundTimes(EMPTY_ROUND_TIMES);
    setPractice(null);
    setQcQueue(null);
    setQcQueueSize(null);

    // Clear local caches (avoid leaking state across users).
    submittedBatchJokesRef.current = {};
    clearPersisted([LS_SUBMITTED_BATCH_JOKES, LS_QC_RATED_HISTORY]);
  };

  const updateConfig = async (updates: Partial<GameConfig>): Promise<ConfigSaveResult> => {
    const previous = config;
    const editSeq = ++configEditCounterRef.current;
    for (const key of Object.keys(updates) as (keyof GameConfig)[]) configEditSeqByKeyRef.current.set(key, editSeq);
    setConfig(prev => ({ ...prev, ...updates }));

    // Client-only knobs: the marketing nudge timers are React state by design and have no
    // backend column. Everything else is a real round parameter and must be persisted, or
    // the instructor's settings are silently discarded (they were, until now).
    if (!roundId || !user || user.role !== ('INSTRUCTOR' as Role)) return { saved: true, feeRounds: [] };

    // One rule set and one set of fees for both rounds (spec §1): a fee or Lean edit, listing and
    // discard included, goes to every round still CONFIGURED, the selected one included; a started
    // round stays locked. Budget, price and the ideal joke go to the selected round only.
    const { otherBody, leanBody } = configBodies(updates);

    if (Object.keys(otherBody).length === 0 && Object.keys(leanBody).length === 0) return { saved: true, feeRounds: [] };

    const currentNumber = roundIds[1] === roundId ? 1 : roundIds[2] === roundId ? 2 : null;
    const result = await saveRoundConfig({
      current: roundId, currentNumber, otherBody, leanBody,
      targets: leanTargetRounds(roundId, roundIds, roundStatuses),
      send: async (id, body) => {
        const res: any = await instructorService.updateRoundConfig(id as RoundId, body);
        // Fallback: the public round now carries customers_per_team and the poll reads it; the config response (the instructor
        // round) is the only place the stored value comes back, so keep it for the field.
        const stored = res?.data?.round?.customers_per_team ?? res?.round?.customers_per_team;
        if (id === roundId && typeof stored === 'number' && Number.isFinite(stored)) {
          setConfig(prev => (prev.customersPerTeam === stored ? prev : { ...prev, customersPerTeam: stored }));
        }
        return res;
      },
    });
    if (result.error == null) return { saved: true, feeRounds: result.feeRounds };

    const e = result.error;
    console.error('Failed to persist round config', e);
    if (!result.currentSaved) {
      // The server refused (or never saw) these values: put back what was on screen before,
      // for the persisted fields only. Client-only knobs (nudge timers) were never sent.
      const persistedKeys = (Object.keys(updates) as (keyof GameConfig)[]).filter(
        k => PERSISTED_CONFIG_KEYS.has(k) || Object.keys(leanConfigToBody({ [k]: updates[k] } as Partial<GameConfig>)).length > 0,
      );
      if (persistedKeys.length > 0) {
        setConfig(prev => {
          const next = { ...prev };
          for (const k of persistedKeys) (next as Record<string, unknown>)[k] = previous[k];
          return next;
        });
      }
    }
    alert(isMarketModeLocked(e) ? MARKET_MODE_LOCKED_TEXT : configSaveErrorText(e));
    return { saved: result.currentSaved, feeRounds: result.feeRounds };
  };

  // --- LOBBY & TEAM FORMATION LOGIC ---

  const formTeams = async () => {
    if (!roundId) return;
    if (!user || user.role !== ('INSTRUCTOR' as Role)) return;
    // POST /assign has no round-status guard and reshuffles every ASSIGNED pair, which
    // would strand batches mid-round. The Teams tab disables it too; this is the backstop.
    // Unknown statuses (a refresh before the first poll) count as maybe running.
    if (autoAssignBlock(roundStatuses, practiceRunning(practice)) != null) return;

    // One account per seat: a "user" here is a student pair (App.tsx normalises two names
    // into one key), and each team is 1 JM + 1 Marketing. Human customers are gone, so
    // there is nothing to set aside — the backend ignores customer_count entirely
    // (dto.AssignRequest is {team_count} only) and pushes any surplus account back to
    // WAITING (usecase/instructor.go:175-186).
    // POST /assign reshuffles waiting and assigned pairs alike (instructor.go ~269-287), so
    // the count comes from the lobby's summary; the roster is the fallback before it lands.
    const teamCount = instructorLobby
      ? autoAssignCount(instructorLobby.summary)
      : Math.floor(roster.filter(u => u.role !== ('INSTRUCTOR' as Role)).length / 2);
    if (teamCount <= 0) {
      alert('At least 2 participants are needed to form a team.');
      return;
    }

    let res: unknown;
    try {
      res = await instructorService.autoAssign(roundId, { team_count: teamCount });
      await updateConfig({ status: 'PLAYING' });
    } catch {
      alert('Failed to auto-assign teams. Please try again.');
      return;
    }
    try {
      await adoptLobby(res);
    } catch {
      // The next lobby poll shows the new teams.
    }
  };

  const resetToLobby = () => {
    // Best-effort: instructor can move everyone back to WAITING by patching status only.
    // (Schema doesn’t specify a full “reset round” endpoint.)
    if (!roundId || !user || user.role !== ('INSTRUCTOR' as Role)) {
      setConfig(prev => ({ ...prev, status: 'LOBBY', isActive: false, elapsedTime: 0 }));
      return;
    }

    (async () => {
      try {
        // Go's lobby is PascalCase with null rosters when empty: read it through the normalizer.
        const lobby = normalizeInstructorLobby(await instructorService.lobby(roundId), roundId);
        const userIds: UserId[] = [];
        lobby.teams.forEach(t => t.members.forEach(m => userIds.push(m.user_id)));
        lobby.customers.forEach(c => userIds.push(c.user_id));

        await Promise.all(userIds.map(uid => instructorService.patchUser(roundId, uid, { status: 'WAITING' })));
        setConfig(prev => ({ ...prev, status: 'LOBBY', isActive: false, elapsedTime: 0 }));
        setBatches([]);
        setMarketItems([]);
      } catch {
        alert('Failed to reset to lobby.');
      }
    })();
  };

  // ------------------------------------

  const updateTeamName = (teamNum: string, name: string) => {
    const createdAt = instructorLobby?.teams.find(t => String(t.team.id) === teamNum)?.team.created_at;
    const newNames: SavedTeamNames = { ...liveSavedNames, [teamNum]: createdAt ? { name, createdAt } : { name } };
    setSavedTeamNames(newNames);
    // No team rename endpoint: the names are kept in this browser, per instructor.
    if (user?.role === ('INSTRUCTOR' as Role) && !isWatchMode()) {
      saveTeamNames(browserNameStore(), teamNamesKey(user.user_id), newNames);
    }
  };
  
  const updateUser = async (userId: string, updates: Partial<User>) => {
    if (!roundId) return;
    if (!user) return;
    const isInstructor = user.role === ('INSTRUCTOR' as Role);
    const isSelf = Number(userId) === user.user_id;
    // Allow the current user to switch their own role/team in mock/demo mode (even if not
    // instructor), so you can jump between the JM and Marketing views during local demos.
    // The Customer view is reached via DevRoleSwitcher, which writes the mock DB directly.
    if (!isInstructor && !(isMockModeEnabled() && isSelf)) return;
    const uid = Number(userId) as UserId;

    // There is no human Customer seat to assign any more - customers are simulated - and the
    // backend has no CUSTOMER role, so this PATCH is a guaranteed 400 VALIDATION_ERROR
    // "unsupported role" (usecase/instructor.go:207-218, reproduced against a live server).
    // views/Instructor.tsx:797 still offers a Customer drop zone; refuse here rather than fire
    // a request we know fails, and rather than omit the role, which would make the backend
    // silently keep the user's existing one. The dev route to views/Customer.tsx is
    // DevRoleSwitcher, which writes the mock DB directly and does not come through here.
    if (updates.role === ('CUSTOMER' as Role)) {
      alert('Customers are simulated in this version, so there is no Customer seat to assign.');
      return;
    }

    const role = toApiRole(updates.role);

    const status =
      updates.role === ('UNASSIGNED' as Role) ? 'WAITING'
      : updates.role ? 'ASSIGNED'
      : undefined;
    const team_id = updates.team && updates.team !== 'N/A' ? (Number(updates.team) as TeamId) : undefined;

    try {
      await instructorService.patchUser(roundId, uid, {
        status,
        role,
        team_id: updates.team === 'N/A' ? null : team_id,
      });
    } catch {
      alert('Failed to update user assignment.');
    }
  };

  /** Takes the lobby a PATCH returned; when it returned none (the mock's 204), reads the lobby. */
  const adoptLobby = async (raw: unknown) => {
    if (!roundId) return;
    const next = normalizeInstructorLobby(looksLikeLobby(raw) ? raw : await instructorService.lobby(roundId), roundId);
    setInstructorLobby(next);
    setRoster(rosterFromLobby(next));
  };

  /** After a failed change: show what the server kept, best-effort. */
  const rereadLobby = async () => {
    try {
      await adoptLobby(undefined);
    } catch {
      // The next lobby poll catches up.
    }
  };

  const swapTeamRoles = async (teamId: number) => {
    if (!roundId || !user || user.role !== ('INSTRUCTOR' as Role)) return;
    const team = instructorLobby?.teams.find(t => Number(t.team.id) === teamId);
    if (!team || team.members.length !== 2) return;
    let res: unknown;
    try {
      res = await swapTeamPairs((uid, body) => instructorService.patchUser(roundId, uid, body), team.members);
    } catch (e) {
      await rereadLobby();
      alert(e instanceof PairSwapError && !e.reverted
        ? "Could not switch the roles. Check this team's slots."
        : 'Could not switch the roles. The team keeps its roles; try again.');
      return;
    }
    try {
      await adoptLobby(res);
    } catch {
      // The next lobby poll shows the swap.
    }
  };

  const exchangePairs = async (first: PairMove & { undo: MoveBody }, second: PairMove) => {
    if (!roundId || !user || user.role !== ('INSTRUCTOR' as Role)) return;
    let res: unknown;
    try {
      res = await patchTwoPairs((uid, body: MoveBody) => instructorService.patchUser(roundId, uid, body), first, second);
    } catch (e) {
      await rereadLobby();
      alert(e instanceof PairSwapError && !e.reverted
        ? 'Could not move the pairs. Check both slots.'
        : 'Could not move the pairs. Both keep their seats; try again.');
      return;
    }
    try {
      await adoptLobby(res);
    } catch {
      // The next lobby poll shows the move.
    }
  };

  const movePair = async (userId: number, body: MoveBody) => {
    if (!roundId || !user || user.role !== ('INSTRUCTOR' as Role)) return;
    let res: unknown;
    try {
      res = await instructorService.patchUser(roundId, userId as UserId, body);
    } catch {
      alert('Failed to update user assignment.');
      return;
    }
    try {
      await adoptLobby(res);
    } catch {
      // The next lobby poll shows the move.
    }
  };

  const deleteUser = async (userId: string) => {
    if (!roundId) return;
    if (!user || user.role !== ('INSTRUCTOR' as Role)) return;
    const uid = Number(userId);
    if (!Number.isFinite(uid)) return;

    try {
      await instructorService.deleteUser(roundId, uid as UserId);
      // Optimistic removal, then the lobby as the server has it, so the board
      // never offers a second Remove on the removed pair.
      setRoster(prev => prev.filter(u => Number(u.id) !== uid));
      setInstructorLobby(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          teams: prev.teams.map(t => ({ ...t, members: t.members.filter(m => m.user_id !== (uid as UserId)) })),
          customers: prev.customers.filter(c => c.user_id !== (uid as UserId)),
          unassigned: prev.unassigned.filter(u => u.user_id !== (uid as UserId)),
        };
      });
      void rereadLobby();
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 404) {
          alert('User not found (may have already been deleted).');
          return;
        }
        if (e.status === 409) {
          alert('Cannot delete an instructor account.');
          return;
        }
        if (e.status === 400) {
          alert('Invalid user id.');
          return;
        }
      }
      alert('Failed to delete user.');
    }
  };

  const addBatch = async (jokeContents: string[]) => {
    if (!user || !roundId || !user.team_id) return;
    // Round 2: enforce max batch size (UI also enforces, but this guards refresh/paste edge cases).
    if (config.round === 2 && jokeContents.length > config.round2BatchLimit) {
      alert(`Round 2 allows 1 to ${config.round2BatchLimit} jokes per batch.`);
      return;
    }

    try {
      const created = await jmService.createBatch(roundId, { team_id: user.team_id, jokes: jokeContents });
      const createdBatch: any = (created as any)?.data?.batch ?? (created as any)?.batch ?? created;
      // Cache joke text for UI history.
      submittedBatchJokesRef.current[`${roundId}:${String(createdBatch.batch_id)}`] = jokeContents;
      try {
        localStorage.setItem(LS_SUBMITTED_BATCH_JOKES, JSON.stringify(submittedBatchJokesRef.current));
      } catch {
        // ignore
      }
      // Trigger refresh: rely on poll; also do a quick local update for responsiveness.
      const batch: Batch = {
        batch_id: createdBatch.batch_id,
        round_id: createdBatch.round_id,
        team_id: createdBatch.team_id,
        status: createdBatch.status,
        jokes: jokeContents.map((txt, idx) => {
          const fakeJokeId = Number(`${createdBatch.batch_id}${idx}`) as JokeId;
          return { joke_id: fakeJokeId, joke_text: txt, id: String(fakeJokeId), content: txt };
        }),
        submitted_at: createdBatch.submitted_at,
        id: String(createdBatch.batch_id),
        team: String(createdBatch.team_id),
        round: config.round,
        submittedAt: createdBatch.submitted_at ? Date.parse(createdBatch.submitted_at) : undefined,
      };
      setBatches(prev => [...prev.filter(b => b.batch_id !== batch.batch_id), batch]);
    } catch (e) {
      // Lean market mode: Marketing already has wip_limit batches waiting.
      if (e instanceof ApiError && isWipLimitReached(e)) {
        alert(WIP_LIMIT_TEXT);
        return;
      }
      if (e instanceof ApiError) {
        if (e.status === 409 && e.code === 'ROUND_NOT_ACTIVE') {
          alert('Round is not active. Please wait for the instructor to start.');
          return;
        }
        if (e.status === 400 && e.code === 'INVALID_BATCH_SIZE') {
          alert('Invalid batch size for this round.');
          return;
        }
      }
      alert('Failed to submit batch.');
    }
  };

  // V2: JM submits a raw text blob; Marketing splits it later.
  const submitRawBatch = async (rawText: string): Promise<boolean> => {
    if (!user || !roundId || !user.team_id) return false;
    const text = rawText.trim();
    if (!text) return false;
    try {
      await jmService.createBatch(roundId, { team_id: user.team_id, raw_text: text });
      // Rely on poll to surface the new batch; no optimistic joke list (unsplit).
      return true;
    } catch (e) {
      // Lean market mode: Marketing already has wip_limit batches waiting.
      if (e instanceof ApiError && isWipLimitReached(e)) {
        alert(WIP_LIMIT_TEXT);
        return false;
      }
      if (e instanceof ApiError && e.status === 409 && e.code === 'ROUND_NOT_ACTIVE') {
        alert('Round is not active. Please wait for the instructor to start.');
        return false;
      }
      alert('Failed to submit batch.');
      return false;
    }
  };

  // V2: Marketing splits a raw-text batch into individual jokes.
  const splitBatch = async (batchId: string, jokes: string[]) => {
    const clean = jokes.map(j => j.trim()).filter(Boolean);
    if (clean.length === 0) return;
    qcQueueGenRef.current += 1;
    try {
      const updated = await marketingService.splitBatch(Number(batchId) as BatchId, { jokes: clean });
      const q: any = (updated as any)?.data ?? updated;
      qcQueueGenRef.current += 1;
      if (q && q.batch) {
        qcNextFetchedAtRef.current = Date.now(); // the desk holds this answer, so no immediate re-ask
        setQcQueue(q as ApiQcQueueNextResponse);
      }
    } catch (e) {
      alert('Failed to split batch.');
    }
  };

  // V2: Marketing re-opens a split batch back into the splitting phase.
  const unsplitBatch = async (batchId: string) => {
    qcQueueGenRef.current += 1;
    try {
      const updated = await marketingService.unsplitBatch(Number(batchId) as BatchId);
      const q: any = (updated as any)?.data ?? updated;
      qcQueueGenRef.current += 1;
      if (q && q.batch) {
        qcNextFetchedAtRef.current = Date.now(); // the desk holds this answer, so no immediate re-ask
        setQcQueue(q as ApiQcQueueNextResponse);
      }
    } catch (e) {
      alert('Failed to reopen batch for splitting.');
    }
  };

  /* Replaces `rateBatch`. V2 deleted the rating model outright — no joke_ratings
     table, no avg_score, no /ratings route — so Marketing now states an explicit
     per-joke decision instead of scoring jokes and letting the server infer which
     ones ship.

     The old body also mirrored the batch into a local rated history + localStorage
     and pushed it through setBatches. That is deliberately NOT carried over:
       - `batches` is re-hydrated from jmService.listTeamBatches on the 2.5s poll,
         and that API data already wins over the local copy in every merge, so the
         published batch reappears on its own with real is_published / sold_count.
       - The local copy's only unique fields were `feedback` and `tagSummary`,
         which no longer exist on either side of the wire.
     That history is no longer read; its localStorage key (LS_QC_RATED_HISTORY) is
     still cleared on logout and reset so stale entries from earlier builds go away. */
  const publishBatch = async (
    batchId: string,
    publishedIds: number[],
    jokeTitles: { [jokeId: string]: string },
  ): Promise<boolean> => {
    if (!roundId) return false;
    const bid = Number(batchId) as BatchId;
    const active = qcQueue?.batch?.batch_id === bid ? qcQueue : null;
    if (!active) return false;

    // One decision per joke in the batch; no note — see buildPublishBody.
    const body = buildPublishBody(active.jokes ?? [], publishedIds, jokeTitles, '');

    qcQueueGenRef.current += 1;
    try {
      await marketingService.publish(bid, body);
      qcQueueGenRef.current += 1;
      qcNextFetchedAtRef.current = 0; // the desk is empty, so the next tick asks for the next batch
      setQcQueue(null);
      setQcQueueSize(queueSizeAfterRelease); // the released batch no longer waits; the next queue/count corrects it
      return true;
    } catch (e) {
      // The batch stays claimed and the desk keeps its decisions, so the
      // marketer can fix the problem and publish again (publishFailureMessage).
      alert(publishFailureMessage(e));
      return false;
    }
  };

  const setRound = (round: number) => {
    // Allow instructor to toggle Round 1/2 manually (e.g. during Lobby/Config).
    // If a round is ACTIVE, polling will likely revert this to the active round, which is intended.
    const next = round === 2 ? 2 : 1;
    setConfig(prev => ({ ...prev, round: next }));

    // In mock mode, also notify the mock backend
    if (isMockModeEnabled()) {
      try {
        setMockRoundNumber(next as 1 | 2);
      } catch {
        // ignore
      }
    }
  };

  const ensureInstructorRoundId = async (): Promise<RoundId | null> => {
    if (roundId) return roundId;
    if (!user || user.role !== ('INSTRUCTOR' as Role)) return null;
    try {
      const me = await sessionService.me();
      if (me?.round_id) {
        setRoundId(me.round_id);
        return me.round_id;
      }
    } catch {
      // ignore
    }
    return null;
  };

  const ensureInstructorRoundIdForRoundNumber = async (roundNumber: number): Promise<RoundId | null> => {
    if (!user || user.role !== ('INSTRUCTOR' as Role)) return null;
    // Prefer resolving by round_number from /v1/rounds/active (supports separate ids for round 1 vs round 2).
    try {
      const active = await sessionService.activeRound();
      const payload: any = active as any;
      const rounds = Array.isArray(payload?.data?.rounds ?? payload?.rounds) ? (payload?.data?.rounds ?? payload?.rounds) : [];
      const match = rounds.find((r: any) => Number(r?.round_number) === Number(roundNumber));
      const rid = (match?.id ?? null) as RoundId | null;
      if (rid) {
        setRoundId(rid);
        return rid;
      }
    } catch {
      // ignore
    }

    // Fallback: use session/me (older backends).
    return await ensureInstructorRoundId();
  };

  /** What a round's start and practice's start both send; null after an alert when a value is unusable. */
  const startBody = () => {
    const batch_size = config.round === 2 ? config.round2BatchLimit : config.round1BatchSize;
    const { customerBudget: customer_budget, marketPrice: market_price, costOfPublishing: cost_of_publishing } = config;
    const problem =
      // Prevent sending obviously invalid defaults (some backends report 0/1 before start).
      !Number.isFinite(customer_budget) || customer_budget <= 0 ? 'Customer budget must be greater than 0.'
      : !Number.isFinite(batch_size) || batch_size <= 1 ? 'Batch size must be at least 2.'
      : !Number.isFinite(market_price) || market_price <= 0 ? 'Market Price must be greater than 0.'
      : !Number.isFinite(cost_of_publishing) || cost_of_publishing < 0 ? 'Cost of Publishing must be 0 or greater.'
      : null;
    if (problem) {
      alert(problem);
      return null;
    }
    return {
      // Send the budget only when it differs from what the round stores, so Start never overwrites it with a stale value.
      ...(customer_budget !== storedBudgetRef.current ? { customer_budget } : {}),
      batch_size,
      market_price,
      cost_of_publishing,
    };
  };

  const walkthroughReporterRef = useRef(createWalkthroughReporter(status => sessionService.walkthrough(status)));
  const reportWalkthrough = (status: 'STARTED' | 'DONE') => {
    if (!isWatchMode()) void walkthroughReporterRef.current(status);
  };

  const startPractice = async () => {
    if (!user || user.role !== ('INSTRUCTOR' as Role)) return;
    const body = startBody();
    if (!body) return;
    try {
      // Its own customer, drawn to differ from Round 1's, so practice gives nothing away.
      const res: any = await instructorService.startPractice({ ...body, ideal_profile: round2StartProfile(config.idealProfile) });
      setPractice(practiceFrom(res, nowMs()));
    } catch (e) {
      console.error('Failed to start practice', e);
      alert('Could not start practice. Round 1 is not affected; you can start it as usual.');
    }
  };

  const endPractice = async () => {
    if (!user || user.role !== ('INSTRUCTOR' as Role) || !practice) return;
    try {
      await instructorService.end(practice.id as RoundId);
    } catch (e) {
      // Its five minutes may have just run out: the next poll says which.
      if (!(e instanceof ApiError && e.status === 409)) alert('Could not end practice. It ends on its own after 5 minutes.');
      return;
    }
    setPractice(prev => (prev ? { ...prev, status: 'ENDED' } : prev));
  };

  const setGameActive = async (isActive: boolean): Promise<boolean> => {
    // Backend schema supports start/end (no pause). We map `Start` to /start.
    // `Pause` remains local-only until backend supports a pause endpoint.
    if (!user || user.role !== ('INSTRUCTOR' as Role)) {
      setConfig(prev => ({ ...prev, isActive }));
      return true;
    }
    const rid = isActive ? await ensureInstructorRoundIdForRoundNumber(config.round) : await ensureInstructorRoundId();
    if (!rid) {
      alert('Missing round id; please refresh and try again.');
      return false;
    }
    try {
      let ideal_profile = config.idealProfile;
      if (isActive) {
        const body = startBody();
        if (!body) return false;
        // The backend validates the profile unconditionally on start and answers a bare
        // 409 CONFLICT with no `field` key when it is unset (usecase/instructor.go:239-245).
        // Check it here so a partial profile reads as a fixable instruction instead.
        // Round 2 always starts with a fresh random customer, drawn against Round 1's
        // stored ideal joke, so the instructor cannot forget to change it.
        if (config.round === 2) {
          let round1Profile: Record<string, string> | null = null;
          if (roundIds[1] != null) {
            try {
              round1Profile = (await instructorService.getRoundConfig(roundIds[1])).round?.ideal_profile ?? null;
            } catch {
              // Unknown Round 1 profile: draw Round 2 freely.
            }
          }
          ideal_profile = round2StartProfile(round1Profile);
        }
        if (!isCompleteProfile(ideal_profile)) {
          alert('Set every dimension of the hidden ideal joke before starting the round.');
          return false;
        }

        try {
          await instructorService.start(rid, { ...body, ideal_profile });
        } catch (err) {
          // A second Start for the same round (a double click, or a click while the
          // first start was still sizing the market) is refused with this exact
          // conflict (usecase/instructor.go StartRound). The round IS running, so
          // that is success, not "Failed to start round."
          const alreadyActive = err instanceof ApiError && err.code === 'CONFLICT' && /round already active/i.test(err.message);
          if (!alreadyActive) throw err;
        }
      }
      setConfig(prev => ({
        ...prev,
        isActive,
        status: 'PLAYING',
        ...(isActive ? { idealProfile: ideal_profile } : {}),
        startTime: isActive ? Date.now() : prev.startTime,
        elapsedTime: isActive ? 0 : prev.elapsedTime,
      }));
      return true;
    } catch {
      alert('Failed to start round.');
      return false;
    }
  };
  const toggleTeamPopup = async (show: boolean) => {
    // Backend now controls Round 2 popups via /v1/rounds/active -> is_popped_active.
    // Best-effort: update server config when instructor toggles; polling will sync all clients.
    if (!user || user.role !== ('INSTRUCTOR' as Role)) {
      updateConfig({ showTeamPopup: show });
      return;
    }
    const rid = await ensureInstructorRoundIdForRoundNumber(config.round);
    if (!rid) {
      alert('Missing round id; please refresh and try again.');
      return;
    }
    try {
      const resp = await instructorService.popups(rid, { is_popped_active: show });
      const roundAny: any = (resp as any)?.data?.round ?? (resp as any)?.round ?? resp;
      updateConfig({ showTeamPopup: Boolean(roundAny?.is_popped_active ?? show) });
    } catch {
      alert('Failed to update popup state.');
    }
  };

  const endRound = async () => {
    if (!user || user.role !== ('INSTRUCTOR' as Role)) return;
    const rid = await ensureInstructorRoundIdForRoundNumber(config.round);
    if (!rid) {
      alert('Missing round id; please refresh and try again.');
      return;
    }
    try {
      await instructorService.end(rid);
      setConfig(prev => {
        // Auto-advance: after ending Round 1, default the UI to Round 2 and keep teams.
        if (prev.round === 1) {
          if (isMockModeEnabled()) {
            try {
              setMockRoundNumber(2);
            } catch {
              // ignore
            }
          }
          return {
            ...prev,
            round: 2,
            isActive: false,
            status: 'PLAYING',
            startTime: null,
            elapsedTime: 0,
          };
        }

        // After ending Round 2, do NOT return to lobby setup (auto-assign).
        // Keep UI in PLAYING (but inactive) so instructor can resume Round 2,
        // and only show lobby setup again after an explicit reset.
        // Keep elapsedTime as the final value (do not reset to 0).
        return { ...prev, isActive: false, status: 'PLAYING', startTime: null, elapsedTime: prev.elapsedTime };
      });
    } catch {
      alert('Failed to end round.');
    }
  };
  
  const resetGame = async () => {
    // Only instructors can reset; requires X-User-Id header (set by apiClient — from localStorage, or sessionStorage in a watch tab; see services/watchMode.ts).
    if (!user || user.role !== ('INSTRUCTOR' as Role)) return false;
    try {
      await instructorService.reset();
    } catch {
      alert('Failed to reset game.');
      return false;
    }
    // Clear local game state but keep instructor logged in (do NOT logout).
    // Polling will re-hydrate roundId/lobby after reset.
    setConfig(initialConfig());
    setRoundId(null);
    setRoster([]);
    setBatches([]);
    setMarketItems([]);
    setTeamSummary(null);
    setTeamFeedback(null);
    /* Clear the "route missing" latches too. They exist to stop hammering a
       backend that 404s, not to remember a verdict for the rest of the page's
       life — a latch tripped before a route existed must not outlive the
       session it was tripped in. */
    teamSummaryUnsupportedRef.current = false;
    teamFeedbackUnsupportedRef.current = false;
    setInstructorLobby(null);
    setInstructorStats(null);
    setInstructorStatsByRoundNumber({ 1: null, 2: null });
    setRoundIds({ 1: null, 2: null });
    setRoundStatuses({ 1: null, 2: null });
    setRoundTimes(EMPTY_ROUND_TIMES);
    setPractice(null);
    setQcQueue(null);
    setQcQueueSize(null);
    setSavedTeamNames({});
    if (user?.role === ('INSTRUCTOR' as Role) && !isWatchMode()) clearTeamNames(browserNameStore(), teamNamesKey(user.user_id));
    submittedBatchJokesRef.current = {};
    clearLocalGameMarks(localStorage);
    
    // Explicitly re-fetch lobby state to ensure UI syncs with the fresh backend state immediately.
    // The instructor reset endpoint clears backend data, so we must reload the lobby (which might be empty).
    if (user && user.role === 'INSTRUCTOR') {
      try {
        const me = await sessionService.me();
        if (me.round_id) {
           setRoundId(me.round_id);
           await instructorService.lobby(me.round_id);
           // ... (polling will handle the rest, but this kickstarts the sync)
        }
      } catch {
        // ignore errors during re-sync
      }
    }
    
    return true;
  };

  return (
    <GameContext.Provider value={{
      user, login, instructorLogin, logout, roster,
      config, updateConfig, setRound, setGameActive, endRound, startPractice, endPractice, reportWalkthrough, resetGame, toggleTeamPopup,
      formTeams, resetToLobby, swapTeamRoles, movePair, exchangePairs,
      teamNames, updateTeamName, updateUser, deleteUser,
      batches, addBatch, submitRawBatch, splitBatch, unsplitBatch, publishBatch,
      sales,
      roundId,
      roundIds,
      roundStatuses,
      roundTimes,
      practice,
      marketItems,
      teamSummary,
      teamFeedback,
      instructorLobby,
      instructorStats,
      instructorStatsRound1: instructorStatsByRoundNumber[1],
      instructorStatsRound2: instructorStatsByRoundNumber[2],
      qcQueue,
      qcQueueSize,
    }}>
      {children}
    </GameContext.Provider>
  );
};