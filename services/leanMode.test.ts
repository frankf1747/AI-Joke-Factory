// services/leanMode.test.ts
import { describe, expect, it } from 'vitest';
import {
  MARKET_MODE_LOCKED_MESSAGE, WIP_LIMIT_MESSAGE,
  fmtCents, fmtFee, fmtMoney, fmtPerMinute, isLeanRound, isMarketModeLocked, isWipLimitReached,
  leanConfigFromRound, leanConfigToBody, leanFeesOf, learningCurvePoints, neverSold, shippingFeeFor,
  CONFIG_NOT_SAVED_TEXT, configBodies, configSaveErrorText, feeRoundsText, leanTargetRounds, saveRoundConfig,
  LEAN_DEFAULTS, arrivalsHint, productionTeamCount,
} from './leanMode';

const classic = { market_mode: 'CLASSIC', arrival_window_seconds: 900, setup_cost_per_batch: 0, carrying_cost_per_joke_minute: 0, wip_limit: 0 };
const lean = {
  ...classic, market_mode: 'LEAN', setup_cost_per_batch: 3, carrying_cost_per_joke_minute: 0.02, wip_limit: 0,
  shipping_fee_small: 1, shipping_fee_standard: 2, shipping_fee_large: 3,
  storage_fee_per_joke_minute: 0.05, hosting_fee_per_joke_minute: 0.05,
};
const fees = { shippingFeeSmall: 1, shippingFeeStandard: 2, shippingFeeLarge: 3 };

describe('lean mode helpers', () => {
  it('detects the mode, defaulting to classic', () => {
    expect(isLeanRound(lean)).toBe(true);
    expect(isLeanRound(classic)).toBe(false);
    expect(isLeanRound(undefined)).toBe(false);
    expect(isLeanRound({})).toBe(false);
  });

  it('maps round fields onto GameConfig keys, fees included, with defaults for old backends', () => {
    expect(leanConfigFromRound(lean)).toEqual({
      marketMode: 'LEAN', arrivalWindowSeconds: 900, setupCostPerBatch: 3, carryingCostPerJokeMinute: 0.02, wipLimit: 0,
      shippingFeeSmall: 1, shippingFeeStandard: 2, shippingFeeLarge: 3, storageFeePerJokeMinute: 0.05, hostingFeePerJokeMinute: 0.05,
    });
    expect(leanConfigFromRound({})).toEqual({
      marketMode: 'CLASSIC', arrivalWindowSeconds: 900, setupCostPerBatch: 0, carryingCostPerJokeMinute: 0, wipLimit: 0,
      shippingFeeSmall: 0, shippingFeeStandard: 0, shippingFeeLarge: 0, storageFeePerJokeMinute: 0, hostingFeePerJokeMinute: 0,
    });
  });

  it('prices a batch by its size, an unsplit batch as the standard 5', () => {
    expect(shippingFeeFor(1, fees)).toBe(1);
    expect(shippingFeeFor(4, fees)).toBe(1);
    expect(shippingFeeFor(5, fees)).toBe(2);
    expect(shippingFeeFor(6, fees)).toBe(3);
    expect(shippingFeeFor(10, fees)).toBe(3);
    for (const unknown of [0, -2, Number.NaN]) expect(shippingFeeFor(unknown, fees)).toBe(2);
  });

  it('formats money with sign and cents', () => {
    expect(fmtMoney(3)).toBe('$3.00');
    expect(fmtMoney(-1.085)).toBe('-$1.09');
    expect(fmtMoney(1.005)).toBe('$1.01');
  });

  it('formats fees for copy: whole dollars bare, per-minute rates in cents', () => {
    expect(fmtFee(2)).toBe('$2');
    expect(fmtFee(1)).toBe('$1');
    expect(fmtFee(0.5)).toBe('$0.50');
    expect(fmtFee(1.25)).toBe('$1.25');
    expect(fmtCents(0.1)).toBe('10¢');
    expect(fmtCents(0.05)).toBe('5¢');
    expect(fmtCents(0.025)).toBe('2.5¢');
    expect(fmtCents(1)).toBe('$1.00');
    expect(fmtPerMinute(0.1)).toBe('10¢ a joke each minute');
    expect(fmtPerMinute(0.05)).toBe('5¢ a joke each minute');
    expect(fmtPerMinute(1.5)).toBe('$1.50 a joke each minute');
  });

  it('maps lean config keys, the five fees included, onto the snake_case request body', () => {
    expect(leanConfigToBody({
      shippingFeeSmall: 1, shippingFeeStandard: 2, shippingFeeLarge: 3, storageFeePerJokeMinute: 0.1, hostingFeePerJokeMinute: 0.05,
    })).toEqual({
      shipping_fee_small: 1, shipping_fee_standard: 2, shipping_fee_large: 3,
      storage_fee_per_joke_minute: 0.1, hosting_fee_per_joke_minute: 0.05,
    });
    expect(leanConfigToBody({ marketMode: 'LEAN', preferenceBase: 3, customerCount: 150 })).toEqual({
      market_mode: 'LEAN', preference_base: 3, customer_count: 150,
    });
    expect(leanConfigToBody({ arrivalWindowSeconds: 600, storageFeePerJokeMinute: 0 })).toEqual({
      arrival_window_seconds: 600, storage_fee_per_joke_minute: 0,
    });
    expect(leanConfigToBody({})).toEqual({});
  });

  it('reads the three fees off a lean block, falling back to the old aliases without NaN', () => {
    expect(leanFeesOf({ shipping_cost: 8, storage_cost: 1.5, hosting_cost: 0.2, setup_cost: 8, carrying_cost: 1.7 }))
      .toEqual({ shipping: 8, storage: 1.5, hosting: 0.2 });
    // An older backend: only setup_cost and carrying_cost.
    expect(leanFeesOf({ setup_cost: 4, carrying_cost: 2.5 })).toEqual({ shipping: 4, storage: 2.5, hosting: 0 });
    expect(leanFeesOf({ setup_cost: 'x', carrying_cost: undefined })).toEqual({ shipping: 0, storage: 0, hosting: 0 });
    expect(leanFeesOf(null)).toEqual({ shipping: 0, storage: 0, hosting: 0 });
    expect(leanFeesOf(undefined)).toEqual({ shipping: 0, storage: 0, hosting: 0 });
  });

  it('counts never-sold jokes per batch, even when total sales exceed published', () => {
    const series = [
      { seq: 1, submitted_at: '', jokes: 5, published: 4, sold: 1 },
      { seq: 2, submitted_at: '', jokes: 5, published: 3, sold: 3 },
      { seq: 3, submitted_at: '', jokes: 5, published: 2, sold: 0 },
    ];
    // 9 published, 4 sold at least once; total sales could be 20 (repeat buys),
    // which the classic max(published - sales, 0) formula would report as 0 unsold.
    expect(neverSold({ batch_series: series })).toBe(5);
    expect(neverSold({ batch_series: [{ published: 1, sold: 3 }] })).toBe(0);
    expect(neverSold({ batch_series: [] })).toBe(0);
    expect(neverSold(undefined)).toBeNull();
  });

  it('recognises the locked-settings refusal', () => {
    expect(isMarketModeLocked({ status: 409, message: `${MARKET_MODE_LOCKED_MESSAGE}: round started` })).toBe(true);
    expect(isMarketModeLocked({ status: 409, message: 'WIP_LIMIT_REACHED' })).toBe(false);
    expect(isMarketModeLocked({ status: 500, message: MARKET_MODE_LOCKED_MESSAGE })).toBe(false);
    expect(isMarketModeLocked(null)).toBe(false);
  });

  it('recognises the WIP-limit refusal', () => {
    expect(isWipLimitReached({ status: 409, message: `${WIP_LIMIT_MESSAGE}: 2 batches waiting` })).toBe(true);
    expect(isWipLimitReached({ status: 409, message: MARKET_MODE_LOCKED_MESSAGE })).toBe(false);
    expect(isWipLimitReached({ status: 400, message: WIP_LIMIT_MESSAGE })).toBe(false);
    expect(isWipLimitReached(undefined)).toBe(false);
  });

  it('turns the batch series into sell-through points', () => {
    const at = '2026-10-06T00:00:00Z';
    const series = [
      { seq: 3, submitted_at: at, jokes: 5, published: 4, sold: 3 },
      { seq: 1, submitted_at: at, jokes: 5, published: 2, sold: 0 },
      { seq: 2, submitted_at: at, jokes: 5, published: 0, sold: 0 },
      { seq: 4, submitted_at: at, jokes: 5, published: 1, sold: 2 },
    ];
    expect(learningCurvePoints(series)).toEqual([{ seq: 1, rate: 0 }, { seq: 3, rate: 0.75 }, { seq: 4, rate: 1 }]);
    expect(learningCurvePoints([])).toEqual([]);
    expect(learningCurvePoints(undefined)).toEqual([]);
  });
});

describe('fee edits go to every round still being configured', () => {
  const ids = { 1: 11, 2: 12 };

  it('targets both rounds while neither has started, the selected one first', () => {
    expect(leanTargetRounds(11, ids, { 1: 'CONFIGURED', 2: 'CONFIGURED' })).toEqual([
      { number: 1, id: 11 }, { number: 2, id: 12 },
    ]);
    expect(leanTargetRounds(12, ids, { 1: 'CONFIGURED', 2: 'CONFIGURED' })).toEqual([
      { number: 2, id: 12 }, { number: 1, id: 11 },
    ]);
  });

  it('never targets a round that has started', () => {
    expect(leanTargetRounds(12, ids, { 1: 'ENDED', 2: 'CONFIGURED' })).toEqual([{ number: 2, id: 12 }]);
    expect(leanTargetRounds(11, ids, { 1: 'ACTIVE', 2: 'CONFIGURED' })).toEqual([{ number: 2, id: 12 }]);
    expect(leanTargetRounds(12, ids, { 1: 'ENDED', 2: 'ACTIVE' })).toEqual([]);
  });

  it('still targets the selected round when its status is not known yet (the server decides)', () => {
    expect(leanTargetRounds(11, { 1: null, 2: null }, { 1: null, 2: null })).toEqual([{ number: null, id: 11 }]);
    expect(leanTargetRounds(11, ids, { 1: null, 2: 'CONFIGURED' })).toEqual([{ number: 1, id: 11 }, { number: 2, id: 12 }]);
    expect(leanTargetRounds(null, ids, { 1: 'CONFIGURED', 2: 'CONFIGURED' })).toEqual([
      { number: 1, id: 11 }, { number: 2, id: 12 },
    ]);
  });

  it('says which rounds were updated', () => {
    expect(feeRoundsText([1, 2])).toBe('Settings applied to Rounds 1 and 2');
    expect(feeRoundsText([2, 1])).toBe('Settings applied to Rounds 1 and 2');
    expect(feeRoundsText([2])).toBe('Settings applied to Round 2');
    expect(feeRoundsText([])).toBe('Settings applied');
  });
});

describe('a refused settings save', () => {
  it("shows the server's own message for a 400 VALIDATION_ERROR", () => {
    const e = { status: 400, code: 'VALIDATION_ERROR', message: 'shipping fees must rise with batch size' };
    expect(configSaveErrorText(e)).toBe('Settings were not saved: shipping fees must rise with batch size');
  });

  it('keeps the connection text for anything else', () => {
    expect(configSaveErrorText(new Error('network down'))).toBe(CONFIG_NOT_SAVED_TEXT);
    expect(configSaveErrorText({ status: 500, code: 'INTERNAL', message: 'boom' })).toBe(CONFIG_NOT_SAVED_TEXT);
    expect(configSaveErrorText({ status: 400, code: 'VALIDATION_ERROR', message: '' })).toBe(CONFIG_NOT_SAVED_TEXT);
    expect(CONFIG_NOT_SAVED_TEXT).toBe('Settings were not saved to the server. Check the connection and try again.');
  });
});

describe('saving settings to the rounds', () => {
  const ids = { 1: 11, 2: 12 };
  const fake = (failOn: number[] = []) => {
    const sent: Array<{ id: number; body: Record<string, unknown> }> = [];
    const send = async (id: number, body: Record<string, unknown>) => {
      if (failOn.includes(id)) throw { status: 400, code: 'VALIDATION_ERROR', message: 'nope' };
      sent.push({ id, body });
    };
    return { sent, send };
  };
  const fee = { storage_fee_per_joke_minute: 0.2 };

  it('writes a fee change to both CONFIGURED rounds; other settings only to the selected one', async () => {
    const { sent, send } = fake();
    const out = await saveRoundConfig({
      current: 11, currentNumber: 1, otherBody: { market_price: 2 }, leanBody: fee,
      targets: leanTargetRounds(11, ids, { 1: 'CONFIGURED', 2: 'CONFIGURED' }), send,
    });
    expect(sent).toEqual([{ id: 11, body: { market_price: 2, ...fee } }, { id: 12, body: fee }]);
    expect(out).toEqual({ currentSaved: true, feeRounds: [1, 2], error: null });
  });

  it('never writes a fee change to a round that has started', async () => {
    const { sent, send } = fake();
    const out = await saveRoundConfig({
      current: 12, currentNumber: 2, otherBody: {}, leanBody: fee,
      targets: leanTargetRounds(12, ids, { 1: 'ENDED', 2: 'CONFIGURED' }), send,
    });
    expect(sent).toEqual([{ id: 12, body: fee }]);
    expect(out.feeRounds).toEqual([2]);
  });

  it('leaves a round whose number is unknown out of the note instead of guessing', async () => {
    const { sent, send } = fake();
    const out = await saveRoundConfig({
      current: 11, currentNumber: null, otherBody: {}, leanBody: fee,
      targets: leanTargetRounds(11, { 1: null, 2: null }, { 1: null, 2: null }), send,
    });
    expect(sent).toEqual([{ id: 11, body: fee }]);
    expect(out).toEqual({ currentSaved: true, feeRounds: [], error: null });
  });

  it('treats listing and discard as fees: written to Rounds 1 and 2, like hosting', async () => {
    const bodies = configBodies({ costOfPublishing: 0.25, costOfDiscard: 0.05, marketPrice: 2 });
    expect(bodies).toEqual({ otherBody: { market_price: 2 }, leanBody: { cost_of_publishing: 0.25, cost_of_discard: 0.05 } });
    const { sent, send } = fake();
    const out = await saveRoundConfig({
      current: 11, currentNumber: 1, ...bodies,
      targets: leanTargetRounds(11, ids, { 1: 'CONFIGURED', 2: 'CONFIGURED' }), send,
    });
    expect(sent).toEqual([
      { id: 11, body: { market_price: 2, cost_of_publishing: 0.25, cost_of_discard: 0.05 } },
      { id: 12, body: { cost_of_publishing: 0.25, cost_of_discard: 0.05 } },
    ]);
    expect(feeRoundsText(out.feeRounds)).toBe('Settings applied to Rounds 1 and 2');
  });

  it('never writes listing to a round that has started (the backend locks it too)', async () => {
    const { sent, send } = fake();
    const out = await saveRoundConfig({
      current: 11, currentNumber: 1, ...configBodies({ costOfPublishing: 0.25 }),
      targets: leanTargetRounds(11, ids, { 1: 'ACTIVE', 2: 'CONFIGURED' }), send,
    });
    expect(sent).toEqual([{ id: 12, body: { cost_of_publishing: 0.25 } }]);
    expect(out.feeRounds).toEqual([2]);
  });

  it('keeps the budget, price and ideal joke on the selected round only', () => {
    const idealProfile = { TOPIC: 'Work' } as any;
    expect(configBodies({ customerBudget: 4, marketPrice: 2, idealProfile, hostingFeePerJokeMinute: 0.1 })).toEqual({
      otherBody: { customer_budget: 4, market_price: 2, ideal_profile: idealProfile },
      leanBody: { hosting_fee_per_joke_minute: 0.1 },
    });
    expect(configBodies({})).toEqual({ otherBody: {}, leanBody: {} });
  });

  it('stops at the first refusal and reports what was saved', async () => {
    const first = fake([11]);
    const a = await saveRoundConfig({
      current: 11, currentNumber: 1, otherBody: {}, leanBody: fee,
      targets: leanTargetRounds(11, ids, { 1: 'CONFIGURED', 2: 'CONFIGURED' }), send: first.send,
    });
    expect(first.sent).toEqual([]);
    expect(a).toMatchObject({ currentSaved: false, feeRounds: [] });
    expect(a.error).toMatchObject({ status: 400 });
    const second = fake([12]);
    const b = await saveRoundConfig({
      current: 11, currentNumber: 1, otherBody: {}, leanBody: fee,
      targets: leanTargetRounds(11, ids, { 1: 'CONFIGURED', 2: 'CONFIGURED' }), send: second.send,
    });
    expect(b).toMatchObject({ currentSaved: true, feeRounds: [1] });
    expect(b.error).not.toBeNull();
  });
});

describe('the market settings defaults', () => {
  it('match the backend: 2 customers a minute per team, a $20 balance, threshold 3.5 give or take 0.5, 20 sales per joke', () => {
    expect(LEAN_DEFAULTS).toMatchObject({
      customersPerTeam: 0, customersPerMinutePerTeam: 2, startingBalance: 20, maxSalesPerJoke: 20, buyThreshold: 3.5, jitter: 0.5, hostingFeePerJokeMinute: 0,
    });
  });

  it('reads each one off the round only when it carries it, so a poll keeps what was known', () => {
    const full = { ...lean, customers_per_minute_per_team: 3, starting_balance: 25, max_sales_per_joke: 8, buy_threshold: 4.5, jitter: 0.25 };
    expect(leanConfigFromRound(full)).toMatchObject({ customersPerMinutePerTeam: 3, startingBalance: 25, maxSalesPerJoke: 8, buyThreshold: 4.5, jitter: 0.25 });
    const got = leanConfigFromRound(lean);
    for (const k of ['customersPerMinutePerTeam', 'startingBalance', 'maxSalesPerJoke', 'buyThreshold', 'jitter']) expect(k in got).toBe(false);
  });

  it('sends each one under its backend name', () => {
    expect(leanConfigToBody({ customersPerMinutePerTeam: 0, startingBalance: 20, maxSalesPerJoke: 0, buyThreshold: 3.5, jitter: 0.5 }))
      .toEqual({ customers_per_minute_per_team: 0, starting_balance: 20, max_sales_per_joke: 0, buy_threshold: 3.5, jitter: 0.5 });
  });
});

describe('customers per team', () => {
  it('defaults to 0 and is read off the round only when the backend sends it', () => {
    expect(LEAN_DEFAULTS.customersPerTeam).toBe(0);
    expect(leanConfigFromRound({ ...lean, customers_per_team: 12 })).toMatchObject({ customersPerTeam: 12 });
    // Absent (the public round, an older backend): the key is left out so a polled config keeps what it knew.
    expect('customersPerTeam' in leanConfigFromRound(lean)).toBe(false);
    expect({ ...{ customersPerTeam: 12 }, ...leanConfigFromRound(lean) }.customersPerTeam).toBe(12);
  });

  it('sends customers_per_team only when the update carries it (0 is a value)', () => {
    expect(leanConfigToBody({ customersPerTeam: 25 })).toEqual({ customers_per_team: 25 });
    expect(leanConfigToBody({ customersPerTeam: 0 })).toEqual({ customers_per_team: 0 });
    expect(leanConfigToBody({ storageFeePerJokeMinute: 0.05 })).not.toHaveProperty('customers_per_team');
  });

  it('counts the teams that have a Joke Maker or Marketing, and words the hint', () => {
    const r = (team: string, role: string) => ({ team, role });
    expect(productionTeamCount([r('1', 'JOKE_MAKER'), r('1', 'QUALITY_CONTROL'), r('2', 'QUALITY_CONTROL'),
      r('N/A', 'UNASSIGNED'), r('3', 'UNASSIGNED'), r('N/A', 'INSTRUCTOR')])).toBe(2);
    expect(productionTeamCount([])).toBe(0);
    expect(arrivalsHint(2, 20)).toBe('About 40 a minute for 20 teams. They keep coming until you end the round.');
    expect(arrivalsHint(1.5, 1)).toBe('About 1.5 a minute for 1 team. They keep coming until you end the round.');
    expect(arrivalsHint(2, 0)).toBe('They keep coming until you end the round.');
    expect(arrivalsHint(0, 20)).toContain('arrival window');
    expect(arrivalsHint(Number.NaN, 5)).toContain('arrival window');
  });
});
