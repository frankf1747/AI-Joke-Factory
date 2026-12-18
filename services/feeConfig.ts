/* The shared market settings and costs on the instructor's Setup tab as pure
   values: the costs, the customers' arrival rate and buy threshold, the
   uncertainty, the most sales per joke and the starting balance; what Apply sends for them, the
   shipping order rule and the arrival minutes box. Kept out of
   FeeConfigFields so services/roundConfig.ts can use them without importing a
   component. */
import type { GameConfig } from '../types';
import { MAX_FIT } from '../config/dimensions';

export interface FeeConfigValues {
  shippingFeeSmall: number;
  shippingFeeStandard: number;
  shippingFeeLarge: number;
  storageFeePerJokeMinute: number;
  hostingFeePerJokeMinute: number;
  /** Customers per staffed team arriving each minute until the round is ended. */
  customersPerMinutePerTeam: number;
  /** The fit (of MAX_FIT) a customer needs before buying. */
  buyThreshold: number;
  /** How far each customer's own threshold strays from buyThreshold, either way. */
  jitter: number;
  /** Times one joke can sell before it is sold out; 0 = no limit. */
  maxSalesPerJoke: number;
  /** Each team's cash at the start. */
  startingBalance: number;
}

export const FEE_KEYS = [
  'shippingFeeSmall', 'shippingFeeStandard', 'shippingFeeLarge', 'storageFeePerJokeMinute', 'hostingFeePerJokeMinute',
  'customersPerMinutePerTeam', 'buyThreshold', 'jitter', 'maxSalesPerJoke', 'startingBalance',
] as const satisfies ReadonlyArray<keyof FeeConfigValues>;

export function feeValuesOf(config: FeeConfigValues): FeeConfigValues {
  const out = {} as FeeConfigValues;
  for (const k of FEE_KEYS) out[k] = config[k];
  return out;
}

/** The server's ranges (usecase/instructor.go), applied before a value is sent. */
export const MAX_CUSTOMERS_PER_MINUTE_PER_TEAM = 60;
export const MAX_STARTING_BALANCE = 1_000_000;
export const MAX_SALES_PER_JOKE = 100_000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The updateConfig patch for what changed, each value held to the server's
 * range: the buy threshold 0 to MAX_FIT, the arrival rate 0 to 60, the starting
 * balance 0 to 1,000,000, the most sales per joke a whole number from 0 to
 * 100,000, every cost and the uncertainty at least 0. A value
 * that is not a number is left out, so the server keeps its own.
 */
export function changedFees(local: FeeConfigValues, config: FeeConfigValues): Partial<GameConfig> {
  const out: Partial<GameConfig> = {};
  for (const k of FEE_KEYS) {
    const v = local[k];
    if (v === config[k] || !Number.isFinite(v)) continue;
    out[k] = k === 'buyThreshold' ? clamp(v, 0, MAX_FIT)
      : k === 'customersPerMinutePerTeam' ? clamp(v, 0, MAX_CUSTOMERS_PER_MINUTE_PER_TEAM)
      : k === 'maxSalesPerJoke' ? clamp(Math.round(v), 0, MAX_SALES_PER_JOKE)
      : k === 'startingBalance' ? clamp(v, 0, MAX_STARTING_BALANCE)
      : Math.max(0, v);
  }
  return out;
}

export const SHIPPING_ORDER_TEXT = 'Shipping costs must rise with batch size: 1–4 jokes ≤ 5 jokes ≤ 6–10 jokes.';

/**
 * The server refuses shipping fees that fall with batch size (400
 * VALIDATION_ERROR), so the form checks first: small ≤ standard ≤ large.
 * A value that is not a number is ignored here (changedFees leaves it out).
 */
export function shippingOrderError(v: Pick<FeeConfigValues, 'shippingFeeSmall' | 'shippingFeeStandard' | 'shippingFeeLarge'>): string | null {
  const tiers = [v.shippingFeeSmall, v.shippingFeeStandard, v.shippingFeeLarge].filter(Number.isFinite);
  return tiers.every((x, i) => i === 0 || tiers[i - 1] <= x) ? null : SHIPPING_ORDER_TEXT;
}
