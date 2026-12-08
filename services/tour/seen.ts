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
  /** Round 2 has ended: the class is over and nothing is left to prepare for. */
  classOver?: boolean;
}

/** 'tour' auto-plays; 'prompt' shows the header's "Take the tour" link; 'none' leaves only the "?". */
export type LaunchMode = 'tour' | 'prompt' | 'none';

/* The tour never opens on its own while the round is running: it would cover
   the screen a student is playing on. Before a round (and between rounds) it
   opens the first time. A student who arrives mid-round gets the header's
   "Take the tour" link instead, and if they neither take nor dismiss it, the
   tour opens once the round stops running, before the next one (components.tsx
   tourPhaseAfterPoll). Marketing often arrives mid-round, which is how the
   course feedback of December 2026 found students who never saw the tour.
   Once Round 2 has ended the class is over, so nothing opens and no link
   shows; "?" still replays it. */
export function launchMode({ role, watch, seen, roundActive, classOver }: LaunchInput): LaunchMode {
  if (!isTourRole(role) || watch || seen !== false || classOver) return 'none';
  return roundActive ? 'prompt' : 'tour';
}

/** A tour role, not watch mode, flag unset, round not running, class not over. */
export function shouldAutoPlay(input: LaunchInput): boolean {
  return launchMode(input) === 'tour';
}
