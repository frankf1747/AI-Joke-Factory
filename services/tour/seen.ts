/* Has this browser's student seen the guided tour for their role, and should
   it start on its own?

   The flag is `jf_tour_seen_v2:<ROLE>` in localStorage. v2 (December 2026):
   the Marketing tour changed (queue, sale counts, six level boxes), so every
   student sees it once more, including anyone who saw or dismissed v1.
   (jf_tutorial_seen_v1 is the instructor's modal.) It is written when
   the tour ends (finished or skipped), never on mount, so React StrictMode's double mount cannot
   suppress it. Storage that throws or is missing reads as "unknown", which
   never auto-plays (the "?" button still works). */

export const TOUR_SEEN_PREFIX = 'jf_tour_seen_v2:';

/** The roles that have a guided tour. The UI enum calls Marketing QUALITY_CONTROL. */
export type TourRole = 'JOKE_MAKER' | 'QUALITY_CONTROL';

export function isTourRole(role: unknown): role is TourRole {
  return role === 'JOKE_MAKER' || role === 'QUALITY_CONTROL';
}

export type SeenStore = Pick<Storage, 'getItem' | 'setItem'>;

function sharedStore(): SeenStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** true / false, or null when storage cannot be read. */
export function readTourSeen(role: TourRole, store: SeenStore | null = sharedStore()): boolean | null {
  if (!store) return null;
  try {
    return store.getItem(`${TOUR_SEEN_PREFIX}${role}`) !== null;
  } catch {
    return null;
  }
}

export function markTourSeen(role: TourRole, store: SeenStore | null = sharedStore()): void {
  if (!store) return;
  try {
    store.setItem(`${TOUR_SEEN_PREFIX}${role}`, '1');
  } catch {
    // ignore — worst case the tour starts again next time
  }
}

/** How a tour ended. 'error' is the stage's error boundary: nothing is recorded. */
export type TourOutcome = 'finished' | 'skipped' | 'error';

export function recordTourEnd(role: TourRole, outcome: TourOutcome, store: SeenStore | null = sharedStore()): void {
  if (outcome === 'error') return;
  markTourSeen(role, store);
}

export interface LaunchInput {
  role: unknown;
  /** An instructor's watch tab (services/watchMode.ts isWatchMode). */
  watch: boolean;
  /** readTourSeen: null when storage is unavailable. */
  seen: boolean | null;
  /** The student's round is ACTIVE (config.isActive). */
  roundActive: boolean;
}

/** 'tour' auto-plays; 'none' leaves only the "?" to replay it. */
export type LaunchMode = 'tour' | 'none';

/* The first visit always plays the tour, mid-round too: students who logged in
   after the round started (Marketing often does) used to get only a small
   "Take the tour" text button, and missed the tour (course feedback,
   December 2026). Mid-round the tour's skip button reads "Round started. Go to
   the game.", so nobody is held up. `roundActive` stays in the input for that
   caller and for the tests. */
export function launchMode({ role, watch, seen }: LaunchInput): LaunchMode {
  if (!isTourRole(role) || watch || seen !== false) return 'none';
  return 'tour';
}

/** A tour role, not watch mode, flag unset, in any round state. */
export function shouldAutoPlay(input: LaunchInput): boolean {
  return launchMode(input) === 'tour';
}
