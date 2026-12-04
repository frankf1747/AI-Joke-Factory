/* The sold-joke balloon on both student screens: when the team's sales go up
   between two polls, a balloon says "Congratulations, you sold a joke!", with a
   short chime, and pops a few seconds later. Pure rules here; the balloon, the
   timer and the sound are in components/SaleCelebration.tsx.

   - The first figure seen in a round is the starting point, not a sale: a
     reload or a late join never celebrates sales made before it.
   - A new round starts over.
   - At most one balloon every CELEBRATION_GAP_MS; sales in between are added to
     the next one, so a busy minute does not stack balloons. */

/** How long a balloon floats before it pops. */
export const BALLOON_MS = 3500;
/** The pop itself, after which the balloon is gone. */
export const POP_MS = 250;
/** The least time between two balloons. */
export const CELEBRATION_GAP_MS = 10_000;

/** Where the student's sound choice is kept (this browser only). */
export const SALE_SOUND_KEY = 'jf_sale_sound';

export interface SaleWatch {
  round: number | null;
  /** The team's sales at the last poll; null before the first figure of the round. */
  sales: number | null;
  /** Sales not yet celebrated because a balloon was shown too recently. */
  pending: number;
  /** When the last balloon appeared (ms); null before any this round. */
  lastShownAt: number | null;
}

export const INITIAL_SALE_WATCH: SaleWatch = { round: null, sales: null, pending: 0, lastShownAt: null };

/**
 * One poll's step. Returns the next state and how many sales to celebrate now
 * (0: no balloon). A figure that is missing, or lower than before (a reset),
 * is a new starting point.
 */
export function nextSaleWatch(
  state: SaleWatch,
  input: { round: number | null; sales: number | null | undefined },
  now: number,
): { state: SaleWatch; celebrate: number } {
  const sales = typeof input.sales === 'number' && Number.isFinite(input.sales) ? input.sales : null;
  if (input.round !== state.round || state.sales == null || sales == null || sales < state.sales) {
    return { state: { round: input.round, sales, pending: 0, lastShownAt: input.round === state.round ? state.lastShownAt : null }, celebrate: 0 };
  }
  const pending = state.pending + (sales - state.sales);
  if (pending <= 0) return { state: { ...state, sales }, celebrate: 0 };
  if (state.lastShownAt != null && now - state.lastShownAt < CELEBRATION_GAP_MS) {
    return { state: { ...state, sales, pending }, celebrate: 0 };
  }
  return { state: { ...state, sales, pending: 0, lastShownAt: now }, celebrate: pending };
}

/** The balloon's words. */
export function celebrationText(sold: number): string {
  return sold > 1 ? `Congratulations, you sold ${sold} jokes!` : 'Congratulations, you sold a joke!';
}

/** The student's sound choice: on unless they turned it off; any storage failure means on. */
export function readSaleSound(): boolean {
  try {
    return localStorage.getItem(SALE_SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function writeSaleSound(on: boolean): void {
  try {
    localStorage.setItem(SALE_SOUND_KEY, on ? 'on' : 'off');
  } catch {
    /* storage blocked: the choice just is not remembered */
  }
}
