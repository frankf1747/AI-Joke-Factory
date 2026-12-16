/* The optional five-minute practice before Round 1, as GET /v1/rounds/active reports it.

   On the server practice is its own hidden round, so Round 1 is never touched. Students'
   screens play it as Round 1 (playPracticeAsRound1), on the real screens; the instructor's
   screen keeps Round 1 as "not started" and only says that practice is running. */

/** The practice round as the screens hold it; null when this game has had none. */
export interface Practice {
  id: number;
  status: 'ACTIVE' | 'ENDED';
  /** When it ends, on this computer's clock (ms epoch). */
  endsAt: number;
}

type Payload = { data?: Payload; practice?: any; rounds?: any[] } | null | undefined;
const body = (active: unknown): Payload => {
  const p = active as Payload;
  return p?.data ?? p;
};

/** Practice from GET /rounds/active (bare or wrapped in `data`). The server sends the seconds
    left, not a time of day, so a laptop with a wrong clock still counts down correctly. */
export function practiceFrom(active: unknown, now: number): Practice | null {
  const p = body(active)?.practice;
  const id = Number(p?.id);
  if (!Number.isFinite(id) || (p?.status !== 'ACTIVE' && p?.status !== 'ENDED')) return null;
  const left = p.status === 'ACTIVE' ? Math.max(0, Number(p.seconds_left) || 0) : 0;
  return { id, status: p.status, endsAt: now + left * 1000 };
}

/** Polls land at slightly different moments; under this much drift the old end time stays, so
    the countdown never jumps back a second. */
const DRIFT_MS = 1500;

/** `next`, or `prev` itself when nothing a screen shows has changed. */
export function samePractice(prev: Practice | null, next: Practice | null): Practice | null {
  if (!prev || !next) return next;
  const same = prev.id === next.id && prev.status === next.status
    && (next.status === 'ENDED' || Math.abs(prev.endsAt - next.endsAt) < DRIFT_MS);
  return same ? prev : next;
}

/** While practice runs, a student's Round 1 IS the practice round: same screens, same rules,
    its own id. Otherwise the payload is returned as it came. */
export function playPracticeAsRound1<T>(active: T): T {
  const p = body(active);
  if (p?.practice?.status !== 'ACTIVE') return active;
  const others = (Array.isArray(p.rounds) ? p.rounds : []).filter(r => Number(r?.round_number) !== 1);
  return { ...p, rounds: [{ ...p.practice, round_number: 1 }, ...others] } as T;
}

export const practiceRunning = (p: Practice | null | undefined): boolean => p?.status === 'ACTIVE';

/** Whole seconds left, never negative. */
export const practiceSecondsLeft = (p: Practice, now: number): number =>
  p.status === 'ACTIVE' ? Math.max(0, Math.ceil((p.endsAt - now) / 1000)) : 0;

export const PRACTICE_ON_TEXT = 'Practice. Nothing here counts.';
export const PRACTICE_OVER_TEXT = 'Practice is over. Everything is back to zero. Round 1 starts soon.';

/** The line under a student's header, or null for none: once Round 1 starts, practice is history. */
export function practiceNotice(p: Practice | null | undefined, round1: string | null): string | null {
  if (p?.status === 'ACTIVE') return PRACTICE_ON_TEXT;
  return p?.status === 'ENDED' && round1 !== 'ACTIVE' && round1 !== 'ENDED' ? PRACTICE_OVER_TEXT : null;
}
