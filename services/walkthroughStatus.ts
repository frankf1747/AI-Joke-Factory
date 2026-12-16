/* How far each seated pair is in the guided walkthrough, for the instructor. The students'
   screens report it (POST /v1/session/walkthrough) and the lobby carries it. It informs the
   instructor and never blocks a start. */
import type { InstructorLobby, WalkthroughStatus } from '../types';

export interface WalkthroughCount { done: number; total: number }

/** Seated pairs, and how many have finished (or skipped) the walkthrough. One account is one pair. */
export function walkthroughCount(lobby: InstructorLobby | null): WalkthroughCount {
  const members = lobby?.teams.flatMap(t => t.members) ?? [];
  return { done: members.filter(m => m.walkthrough === 'DONE').length, total: members.length };
}

/** A pair's label in the Teams tab. */
export function walkthroughLabel(status: WalkthroughStatus | undefined): string {
  return status === 'DONE' ? 'Ready' : status === 'STARTED' ? 'In walkthrough' : 'Not opened yet';
}

const RETRY_MS = 4000;
const TRIES = 5;

/** Sends a pair's latest status, trying a few times; a newer status replaces an older one still
    being retried. A report that never gets through changes nothing for the student. */
export function createWalkthroughReporter(
  send: (status: 'STARTED' | 'DONE') => Promise<unknown>,
  wait: (ms: number) => Promise<void> = ms => new Promise(r => setTimeout(r, ms)),
) {
  let latest = 0;
  return async (status: 'STARTED' | 'DONE'): Promise<void> => {
    const mine = ++latest;
    for (let i = 0; i < TRIES && mine === latest; i++) {
      try {
        await send(status);
        return;
      } catch {
        await wait(RETRY_MS);
      }
    }
  };
}
