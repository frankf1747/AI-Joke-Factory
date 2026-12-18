/**
 * Lean market mode — pure helpers shared by the views.
 *
 * The backend decides the rules (jokefactory_be: market_mode and the fees on
 * the round). Lean is the only mode this branch plays: one rule set and one
 * set of fees for both rounds; only the batch size differs (Round 1 exactly
 * 5, Round 2 up to 10). The frontend reads the rules off the public round.
 * Everything here tolerates a backend that predates a field: a missing mode
 * reads as CLASSIC and a missing fee as 0 (that backend does not charge it).
 */
export type MarketMode = 'CLASSIC' | 'LEAN';

export interface LeanRoundFields {
  market_mode?: string;
  arrival_window_seconds?: number;
  setup_cost_per_batch?: number;
  carrying_cost_per_joke_minute?: number;
  wip_limit?: number;
  shipping_fee_small?: number;
  shipping_fee_standard?: number;
  shipping_fee_large?: number;
  storage_fee_per_joke_minute?: number;
  hosting_fee_per_joke_minute?: number;
  /** On every round (public and instructor); absent on a backend that predates it. */
  customers_per_team?: number;
  /** Customers per staffed team arriving each minute (0 = the arrival window); absent on an older backend. */
  customers_per_minute_per_team?: number;
  /** Each team's cash at the start; absent on an older backend. */
  starting_balance?: number;
  /** Times one joke can sell before it is sold out (0 = no limit); absent on an older backend. */
  max_sales_per_joke?: number;
  /** Instructor round only (GET/POST /config); the public round never carries it. */
  buy_threshold?: number;
  /** Instructor round only, like buy_threshold. */
  jitter?: number;
}

/** The shipping tiers: small 1–4 jokes, standard exactly 5, large 6 or more. */
export interface ShippingFees {
  shippingFeeSmall: number;
  shippingFeeStandard: number;
  shippingFeeLarge: number;
}

/** The five Lean fees, as GameConfig carries them. */
export interface LeanFeeConfig extends ShippingFees {
  /** Per joke per minute a batch waits on Marketing's desk. */
  storageFeePerJokeMinute: number;
  /** Per joke per minute a published joke waits for its first sale. */
  hostingFeePerJokeMinute: number;
}

export interface LeanConfig extends LeanFeeConfig {
  marketMode: MarketMode;
  arrivalWindowSeconds: number;
  /** Stored by the backend but no longer charged (replaced by the fees). */
  setupCostPerBatch: number;
  /** Stored by the backend but no longer charged (replaced by the fees). */
  carryingCostPerJokeMinute: number;
  wipLimit: number;
  /**
   * AI customers per team (0 = use the fixed customer count). At start a Lean
   * round's customer count becomes this times the number of teams. Read from
   * the round when it carries it; kept as it was when absent (older backend).
   * Only used when customersPerMinutePerTeam is 0.
   */
  customersPerTeam: number;
  /**
   * Customers per staffed team who arrive every minute, buy and leave, until
   * the instructor ends the round. 0 falls back to the arrival window.
   */
  customersPerMinutePerTeam: number;
  /** Each team's cash at the start; a team's balance is this plus its profit. */
  startingBalance: number;
  /** Times one joke can sell before it is sold out; a team's copies of it share this. 0 = no limit. */
  maxSalesPerJoke: number;
  /** The fit (of MAX_FIT) a customer needs before buying. Instructor-only. */
  buyThreshold: number;
  /** How far each customer's own threshold may stray from buyThreshold, either way. Instructor-only. */
  jitter: number;
}

/** The backend's defaults (domain/defaults.go): what the screen shows before a round is read. */
export const LEAN_DEFAULTS: LeanConfig = {
  marketMode: 'CLASSIC', arrivalWindowSeconds: 900, setupCostPerBatch: 0, carryingCostPerJokeMinute: 0, wipLimit: 0,
  shippingFeeSmall: 0, shippingFeeStandard: 0, shippingFeeLarge: 0, storageFeePerJokeMinute: 0, hostingFeePerJokeMinute: 0,
  customersPerTeam: 0, customersPerMinutePerTeam: 2, startingBalance: 20, maxSalesPerJoke: 20,
  buyThreshold: 3.5, jitter: 0.5,
};

/** True when customers arrive at a steady rate until the round is ended, rather than over a window. */
export function isSteadyArrivals(c: Pick<LeanConfig, 'customersPerMinutePerTeam'>): boolean {
  return c.customersPerMinutePerTeam > 0;
}

/** The standard shipment: an unsplit batch counts as this many jokes for its fees. */
export const STANDARD_SHIPMENT_JOKES = 5;

/**
 * Round settings a caller may send beyond the GameConfig lean fields. The bot
 * pilot sets these; context.updateConfig never sends them.
 */
export interface LeanConfigUpdate extends Partial<LeanConfig> {
  /** How sharply customers prefer jokes that fit the hidden ideal. */
  preferenceBase?: number;
  /** AI customers per round. */
  customerCount?: number;
}

export function isLeanRound(round: LeanRoundFields | null | undefined): boolean {
  return round?.market_mode === 'LEAN';
}

/**
 * The settings read only when the round carries them: the public round never
 * has the buy threshold or jitter, and an older backend lacks the others.
 */
type OptionalRoundKey = 'customersPerTeam' | 'customersPerMinutePerTeam' | 'startingBalance' | 'maxSalesPerJoke' | 'buyThreshold' | 'jitter';

/** LeanConfig, with the optional settings present only when the round carried them. */
export type LeanConfigFromRound = Omit<LeanConfig, OptionalRoundKey> & Partial<Pick<LeanConfig, OptionalRoundKey>>;

const OPTIONAL_ROUND_FIELDS: ReadonlyArray<[OptionalRoundKey, keyof LeanRoundFields]> = [
  ['customersPerTeam', 'customers_per_team'],
  ['customersPerMinutePerTeam', 'customers_per_minute_per_team'],
  ['startingBalance', 'starting_balance'],
  ['maxSalesPerJoke', 'max_sales_per_joke'],
  ['buyThreshold', 'buy_threshold'],
  ['jitter', 'jitter'],
];

export function leanConfigFromRound(round: LeanRoundFields | null | undefined): LeanConfigFromRound {
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  // Left out when absent (the public round, an older backend): a spread of this over
  // the current config must keep the value already known, not reset it to the default.
  const optional: Partial<Pick<LeanConfig, OptionalRoundKey>> = {};
  for (const [key, field] of OPTIONAL_ROUND_FIELDS) {
    const v = round?.[field];
    if (typeof v === 'number' && Number.isFinite(v)) optional[key] = v;
  }
  return {
    marketMode: isLeanRound(round) ? 'LEAN' : 'CLASSIC',
    arrivalWindowSeconds: num(round?.arrival_window_seconds, LEAN_DEFAULTS.arrivalWindowSeconds),
    setupCostPerBatch: num(round?.setup_cost_per_batch, LEAN_DEFAULTS.setupCostPerBatch),
    carryingCostPerJokeMinute: num(round?.carrying_cost_per_joke_minute, LEAN_DEFAULTS.carryingCostPerJokeMinute),
    wipLimit: num(round?.wip_limit, LEAN_DEFAULTS.wipLimit),
    shippingFeeSmall: num(round?.shipping_fee_small, LEAN_DEFAULTS.shippingFeeSmall),
    shippingFeeStandard: num(round?.shipping_fee_standard, LEAN_DEFAULTS.shippingFeeStandard),
    shippingFeeLarge: num(round?.shipping_fee_large, LEAN_DEFAULTS.shippingFeeLarge),
    storageFeePerJokeMinute: num(round?.storage_fee_per_joke_minute, LEAN_DEFAULTS.storageFeePerJokeMinute),
    hostingFeePerJokeMinute: num(round?.hosting_fee_per_joke_minute, LEAN_DEFAULTS.hostingFeePerJokeMinute),
    ...optional,
  };
}

/** Teams with at least one Joke Maker or Marketing seat: what the backend multiplies by at start. */
export function productionTeamCount(roster: ReadonlyArray<{ team: string; role: string }>): number {
  const teams = new Set<string>();
  for (const u of roster) {
    if (u.team && u.team !== 'N/A' && (u.role === 'JOKE_MAKER' || u.role === 'QUALITY_CONTROL')) teams.add(u.team);
  }
  return teams.size;
}

/**
 * The hint under "Customers arriving each minute": what the rate gives for the
 * teams in the lobby, and that customers keep coming until the round is ended.
 */
export function arrivalsHint(perTeam: number, teamCount: number): string {
  if (!Number.isFinite(perTeam) || perTeam <= 0) return 'No steady arrivals: customers come over the arrival window instead.';
  const total = Number((perTeam * teamCount).toFixed(2));
  const now = teamCount > 0 ? `About ${total} a minute for ${teamCount} ${teamCount === 1 ? 'team' : 'teams'}. ` : '';
  return `${now}They keep coming until you end the round.`;
}

/**
 * The shipping fee of one batch with this many jokes: small for 1–4, standard
 * for exactly 5, large for 6 or more. An unknown count (a batch Marketing has
 * not split: 0, negative or not a number) ships as the standard 5.
 */
export function shippingFeeFor(jokes: number, c: ShippingFees): number {
  const n = Number.isFinite(jokes) && jokes > 0 ? jokes : STANDARD_SHIPMENT_JOKES;
  if (n < STANDARD_SHIPMENT_JOKES) return c.shippingFeeSmall;
  if (n === STANDARD_SHIPMENT_JOKES) return c.shippingFeeStandard;
  return c.shippingFeeLarge;
}

/**
 * Money with a leading sign and two decimals, rounding half away from zero.
 * The cent count is taken to 12 significant digits before rounding, which
 * absorbs binary representation error: 1.005 * 100 is 100.49999999999999 in
 * floating point, so a plain Math.round (or toFixed(2)) would give $1.00.
 */
export function fmtMoney(v: number): string {
  const cents = Math.round(Number((Math.abs(v) * 100).toPrecision(12)));
  const abs = (cents / 100).toFixed(2);
  return v < 0 && cents > 0 ? `-$${abs}` : `$${abs}`;
}

/** A fee in copy: whole dollars without cents ("$2"), otherwise as fmtMoney ("$0.50"). */
export function fmtFee(v: number): string {
  const cents = Math.round(Number((Math.abs(v) * 100).toPrecision(12)));
  return cents % 100 === 0 ? `${v < 0 && cents > 0 ? '-' : ''}$${cents / 100}` : fmtMoney(v);
}

/**
 * A per-minute rate: in cents below $1 ("10¢", "5¢", "2.5¢"), in dollars from
 * $1 up ("$1.00"). Never more than two decimals of a cent.
 */
export function fmtCents(v: number): string {
  if (Math.abs(v) >= 1) return fmtMoney(v);
  const cents = Number((v * 100).toFixed(2));
  return `${cents}¢`;
}

/** "10¢ a joke each minute" — the storage or hosting fee as students read it. */
export function fmtPerMinute(v: number): string {
  return `${fmtCents(v)} a joke each minute`;
}

/** The backend reports a WIP refusal as 409 CONFLICT with this prefix in the message. */
export const WIP_LIMIT_MESSAGE = 'WIP_LIMIT_REACHED';

/** True for the backend's 409 refusal of a Lean submit beyond the WIP limit. */
export function isWipLimitReached(e: unknown): boolean {
  const err = e as { status?: unknown; message?: unknown } | null;
  return Boolean(err) && err!.status === 409 && String(err!.message ?? '').includes(WIP_LIMIT_MESSAGE);
}

/** What the Joke Maker sees when the backend refuses a submit at the WIP limit. */
export const WIP_LIMIT_TEXT = 'Marketing still has batches waiting. In a pull system you wait — or go help them decide.';

/** The backend refuses a Lean setting change after the round started with this prefix. */
export const MARKET_MODE_LOCKED_MESSAGE = 'MARKET_MODE_LOCKED';

/** What the instructor sees when the backend refuses a fee or market change after the start. */
export const MARKET_MODE_LOCKED_TEXT = "Costs and market settings can't change once a round has started.";

/** What the instructor sees when a settings save fails for any reason but a validation refusal. */
export const CONFIG_NOT_SAVED_TEXT = 'Settings were not saved to the server. Check the connection and try again.';

/**
 * The alert for a failed settings save. A 400 VALIDATION_ERROR is the server
 * refusing a value, not an outage, so its own message is shown.
 */
export function configSaveErrorText(e: unknown): string {
  const err = e as { status?: unknown; code?: unknown; message?: unknown } | null;
  const message = typeof err?.message === 'string' ? err.message.trim() : '';
  if (err && err.status === 400 && err.code === 'VALIDATION_ERROR' && message) return `Settings were not saved: ${message}`;
  return CONFIG_NOT_SAVED_TEXT;
}

type RoundNo = 1 | 2;
type RoundStatusOf = 'CONFIGURED' | 'ACTIVE' | 'ENDED' | null;

/**
 * Where a Lean settings edit goes. One rule set and one set of fees for both
 * rounds (spec §1), so the edit is written to every round still CONFIGURED,
 * the selected round (`current`) first. A round that has started is never a
 * target. The selected round is kept when its status is not known yet: the
 * server stays the authority and answers 409 if it has started.
 */
export function leanTargetRounds(
  current: number | null,
  ids: Readonly<Record<RoundNo, number | null>>,
  statuses: Readonly<Record<RoundNo, RoundStatusOf>>,
): Array<{ number: RoundNo | null; id: number }> {
  const out: Array<{ number: RoundNo | null; id: number }> = [];
  const currentNo = ([1, 2] as const).find(n => ids[n] != null && ids[n] === current) ?? null;
  if (current != null && (currentNo == null || statuses[currentNo] == null || statuses[currentNo] === 'CONFIGURED')) {
    out.push({ number: currentNo, id: current });
  }
  for (const n of [1, 2] as const) {
    const id = ids[n];
    if (id == null || id === current || statuses[n] !== 'CONFIGURED') continue;
    out.push({ number: n, id });
  }
  return out;
}

/** The settings updateConfig persists beyond the Lean ones. */
export interface RoundSettingsUpdate extends LeanConfigUpdate {
  customerBudget?: number;
  marketPrice?: number;
  costOfPublishing?: number;
  costOfDiscard?: number;
  idealProfile?: Record<string, string>;
}

/**
 * One settings edit as POST /config bodies. `leanBody` holds the shared rules
 * and every fee, listing (cost_of_publishing) and discard (cost_of_discard)
 * included: one set of fees for both rounds (spec §1), so it goes to every round
 * still CONFIGURED and is locked once a round starts (the backend answers 409
 * MARKET_MODE_LOCKED). `otherBody` (budget, price, ideal joke) goes to the
 * selected round only.
 */
export function configBodies(u: RoundSettingsUpdate): { otherBody: Record<string, unknown>; leanBody: Record<string, unknown> } {
  const otherBody: Record<string, unknown> = {};
  if (u.customerBudget !== undefined) otherBody.customer_budget = u.customerBudget;
  if (u.marketPrice !== undefined) otherBody.market_price = u.marketPrice;
  if (u.idealProfile !== undefined) otherBody.ideal_profile = u.idealProfile;
  const leanBody: Record<string, unknown> = { ...leanConfigToBody(u) };
  if (u.costOfPublishing !== undefined) leanBody.cost_of_publishing = u.costOfPublishing;
  if (u.costOfDiscard !== undefined) leanBody.cost_of_discard = u.costOfDiscard;
  return { otherBody, leanBody };
}

/**
 * Sends one settings edit: the selected round (`current`) gets every changed
 * setting, its fee part (`leanBody`, see configBodies) only when it is a
 * target; every other target round gets the fee part alone. Stops at the first refusal and returns it, with
 * the round numbers whose fees were written so far (a round whose number is
 * unknown is written but not listed).
 */
export async function saveRoundConfig(o: {
  current: number;
  currentNumber: RoundNo | null;
  otherBody: Record<string, unknown>;
  leanBody: Record<string, unknown>;
  targets: ReadonlyArray<{ number: RoundNo | null; id: number }>;
  send: (roundId: number, body: Record<string, unknown>) => Promise<unknown>;
}): Promise<{ currentSaved: boolean; feeRounds: number[]; error: unknown }> {
  const hasLean = Object.keys(o.leanBody).length > 0;
  const currentTarget = hasLean ? o.targets.find(t => t.id === o.current) : undefined;
  const first = { ...o.otherBody, ...(currentTarget ? o.leanBody : {}) };
  const feeRounds: number[] = [];
  if (Object.keys(first).length > 0) {
    try {
      await o.send(o.current, first);
    } catch (error) {
      return { currentSaved: false, feeRounds, error };
    }
  }
  // A round whose number is unknown is left out of the note rather than guessed.
  const currentNo = currentTarget ? currentTarget.number ?? o.currentNumber : null;
  if (currentNo != null) feeRounds.push(currentNo);
  if (!hasLean) return { currentSaved: true, feeRounds, error: null };
  for (const t of o.targets) {
    if (t.id === o.current) continue;
    try {
      await o.send(t.id, o.leanBody);
    } catch (error) {
      return { currentSaved: true, feeRounds, error };
    }
    if (t.number != null) feeRounds.push(t.number);
  }
  return { currentSaved: true, feeRounds, error: null };
}

/** "Settings applied to Rounds 1 and 2" / "Settings applied to Round 2". */
export function feeRoundsText(rounds: readonly number[]): string {
  const sorted = [...new Set(rounds)].sort((a, b) => a - b);
  if (sorted.length === 0) return 'Settings applied';
  if (sorted.length === 1) return `Settings applied to Round ${sorted[0]}`;
  return `Settings applied to Rounds ${sorted.slice(0, -1).join(', ')} and ${sorted[sorted.length - 1]}`;
}

/** True for the backend's 409 refusal to change Lean settings after a round started. */
export function isMarketModeLocked(e: unknown): boolean {
  const err = e as { status?: unknown; message?: unknown } | null;
  return Boolean(err) && err!.status === 409 && String(err!.message ?? '').includes(MARKET_MODE_LOCKED_MESSAGE);
}

export interface LeanConfigBody {
  market_mode?: MarketMode;
  arrival_window_seconds?: number;
  setup_cost_per_batch?: number;
  carrying_cost_per_joke_minute?: number;
  wip_limit?: number;
  preference_base?: number;
  customer_count?: number;
  customers_per_team?: number;
  customers_per_minute_per_team?: number;
  starting_balance?: number;
  max_sales_per_joke?: number;
  buy_threshold?: number;
  jitter?: number;
  shipping_fee_small?: number;
  shipping_fee_standard?: number;
  shipping_fee_large?: number;
  storage_fee_per_joke_minute?: number;
  hosting_fee_per_joke_minute?: number;
}

/**
 * GameConfig (camelCase) lean keys → the POST /config body (snake_case), the
 * same mapping context.updateConfig uses. Absent keys stay absent so the
 * backend keeps the round's current value.
 */
export function leanConfigToBody(c: LeanConfigUpdate): LeanConfigBody {
  const body: LeanConfigBody = {};
  if (c.marketMode !== undefined) body.market_mode = c.marketMode;
  if (c.arrivalWindowSeconds !== undefined) body.arrival_window_seconds = c.arrivalWindowSeconds;
  if (c.setupCostPerBatch !== undefined) body.setup_cost_per_batch = c.setupCostPerBatch;
  if (c.carryingCostPerJokeMinute !== undefined) body.carrying_cost_per_joke_minute = c.carryingCostPerJokeMinute;
  if (c.wipLimit !== undefined) body.wip_limit = c.wipLimit;
  if (c.preferenceBase !== undefined) body.preference_base = c.preferenceBase;
  if (c.customerCount !== undefined) body.customer_count = c.customerCount;
  if (c.customersPerTeam !== undefined) body.customers_per_team = c.customersPerTeam;
  if (c.customersPerMinutePerTeam !== undefined) body.customers_per_minute_per_team = c.customersPerMinutePerTeam;
  if (c.startingBalance !== undefined) body.starting_balance = c.startingBalance;
  if (c.maxSalesPerJoke !== undefined) body.max_sales_per_joke = c.maxSalesPerJoke;
  if (c.buyThreshold !== undefined) body.buy_threshold = c.buyThreshold;
  if (c.jitter !== undefined) body.jitter = c.jitter;
  if (c.shippingFeeSmall !== undefined) body.shipping_fee_small = c.shippingFeeSmall;
  if (c.shippingFeeStandard !== undefined) body.shipping_fee_standard = c.shippingFeeStandard;
  if (c.shippingFeeLarge !== undefined) body.shipping_fee_large = c.shippingFeeLarge;
  if (c.storageFeePerJokeMinute !== undefined) body.storage_fee_per_joke_minute = c.storageFeePerJokeMinute;
  if (c.hostingFeePerJokeMinute !== undefined) body.hosting_fee_per_joke_minute = c.hostingFeePerJokeMinute;
  return body;
}

/** A team's three Lean fees so far, in dollars. */
export interface LeanFees { shipping: number; storage: number; hosting: number }

/**
 * Shipping, storage and hosting from a Lean stats block. A backend that
 * predates the fee names sends only setup_cost and carrying_cost: shipping then
 * reads setup_cost, storage reads the whole carrying_cost (it cannot be split)
 * and hosting 0, so the three still add up to what that backend charged.
 * Anything missing or not a number reads as 0, never NaN.
 */
export function leanFeesOf(
  lean: { shipping_cost?: unknown; storage_cost?: unknown; hosting_cost?: unknown; setup_cost?: unknown; carrying_cost?: unknown } | null | undefined,
): LeanFees {
  const num = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  if (!lean) return { shipping: 0, storage: 0, hosting: 0 };
  const split = num(lean.storage_cost) != null || num(lean.hosting_cost) != null;
  return {
    shipping: num(lean.shipping_cost) ?? num(lean.setup_cost) ?? 0,
    storage: split ? num(lean.storage_cost) ?? 0 : num(lean.carrying_cost) ?? 0,
    hosting: split ? num(lean.hosting_cost) ?? 0 : 0,
  };
}

/** One learning-curve point: a batch's sell-through (sold ÷ published). */
export interface LearningCurvePoint { seq: number; rate: number }

/**
 * Sold ÷ published per batch, in submission order — the team's learning curve.
 * Batches with nothing published have no sell-through and are left out; the
 * rate is clamped to [0, 1] so a stray count can't push the line off the chart.
 */
export function learningCurvePoints(
  series: ReadonlyArray<{ seq: number; published: number; sold: number }> | null | undefined,
): LearningCurvePoint[] {
  return [...(series ?? [])]
    .filter(p => p.published > 0)
    .sort((a, b) => a.seq - b.seq)
    .map(p => ({ seq: p.seq, rate: Math.min(1, Math.max(0, p.sold / p.published)) }));
}

/**
 * Jokes published but never sold, for a Lean row: the sum over submitted
 * batches of (published − sold), each floored at 0. The backend's
 * unsold_jokes is max(published − sales, 0), and one joke can sell many
 * times, so it reads 0 even when many jokes never sold. Returns null when the
 * row has no lean stats (a Classic round), so callers keep the classic figure.
 */
export function neverSold(
  lean: { batch_series?: Array<{ published: number; sold: number }> | null } | null | undefined,
): number | null {
  if (!lean) return null;
  return (lean.batch_series ?? []).reduce(
    (n, b) => n + Math.max(0, (Number(b.published) || 0) - (Number(b.sold) || 0)),
    0,
  );
}
