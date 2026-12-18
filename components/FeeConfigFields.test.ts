import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FeeConfigFields, SHIPPING_ORDER_TEXT, changedFees, feeValuesOf, shippingOrderError, type FeeConfigValues } from './FeeConfigFields';

const config: FeeConfigValues = {
  shippingFeeSmall: 1, shippingFeeStandard: 2, shippingFeeLarge: 3,
  storageFeePerJokeMinute: 0.05, hostingFeePerJokeMinute: 0.05,
  customersPerMinutePerTeam: 2, buyThreshold: 4, jitter: 0, maxSalesPerJoke: 20, startingBalance: 20,
};

type Part = 'customers' | 'money' | 'costs';
const render = (disabled: boolean, values: FeeConfigValues = config, teamCount?: number, part: Part = 'costs', changed: ReadonlySet<keyof FeeConfigValues> = new Set()) =>
  renderToStaticMarkup(createElement(FeeConfigFields, {
    part, values, teamCount, changed, onChange: () => {}, disabled, lockHint: 'Settings lock once the round starts',
  }));

describe('FeeConfigFields', () => {
  it('costs: labels each shipping tier above its input, then storage and hosting per joke-minute', () => {
    const out = render(false);
    expect(out).toContain('Shipping per batch, by size');
    const tiers = ['1–4 jokes', '5 jokes', '6–10 jokes'];
    const at = tiers.map(t => out.indexOf(`>${t}<`));
    const inputs = ['cfg-shipping-small', 'cfg-shipping-standard', 'cfg-shipping-large'].map(id => out.indexOf(`id="${id}"`));
    // Each size label sits above (before) its own input, in tier order.
    at.forEach((pos, i) => {
      expect(pos).toBeGreaterThan(-1);
      expect(pos).toBeLessThan(inputs[i]);
      if (i > 0) expect(pos).toBeGreaterThan(inputs[i - 1]);
    });
    expect(out).toContain('aria-label="Shipping cost for 1–4 jokes"');
    expect(out).toContain('Storage, waiting on Marketing');
    expect(out).toContain('Hosting, unsold on the market');
    expect((out.match(/per joke-minute/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(out).toContain('value="0.05"');
    expect(out).not.toContain('disabled=""');
    expect(out).not.toContain('Shipping fee (1–4 / 5 / 6–10 jokes):');
  });

  it('customers: the arrival rate, the buy threshold out of 6, the uncertainty and the most sales per joke', () => {
    const out = render(false, config, 3, 'customers');
    expect(out).toMatch(/id="cfg-arrival-rate"[^>]*value="2"/);
    expect(out).toContain('About 6 a minute for 3 teams. They keep coming until you end the round.');
    expect(out).toMatch(/id="cfg-buy-threshold"[^>]*step="0.25"[^>]*value="4"/);
    expect(out).toContain('>of 6<');
    expect(out).toMatch(/id="cfg-jitter"[^>]*value="0"/);
    expect(out).toMatch(/id="cfg-max-sales"[^>]*step="1"[^>]*value="20"/);
    expect(out).toContain('0 means no limit.');
  });

  it('money: the starting balance per team', () => {
    expect(render(false, config, undefined, 'money')).toMatch(/id="cfg-starting-balance"[^>]*value="20"/);
  });

  it('costs: shows only the costs the round charges', () => {
    const out = render(false, config, undefined, 'costs');
    expect(out).toContain('cfg-hosting-fee');
    const none = renderToStaticMarkup(createElement(FeeConfigFields, {
      part: 'costs', values: config, onChange: () => {}, disabled: false, lockHint: '',
      shown: { hosting: false, shipping: false, storage: false },
    }));
    expect(none).toBe('');
  });

  it('locks every input with the hint once the round has started', () => {
    expect(render(true).match(/disabled=""/g)?.length).toBe(5);
    expect(render(true, config, undefined, 'customers').match(/disabled=""/g)?.length).toBe(4);
    expect(render(true, config, undefined, 'money').match(/disabled=""/g)?.length).toBe(1);
    expect(render(true)).toContain('title="Settings lock once the round starts"');
  });

  it('outlines a changed field in amber, and only that one', () => {
    const out = render(false, { ...config, storageFeePerJokeMinute: 0.2 }, undefined, 'costs', new Set(['storageFeePerJokeMinute']));
    expect(out.match(/data-changed="true"/g)?.length).toBe(1);
    expect(out).toMatch(/data-changed="true"[^>]*style="[^"]*border-color:var\(--waiting\)[^"]*"[^>]*>.*?id="cfg-storage-fee"/);
    expect(render(false)).not.toContain('data-changed="true"');
  });

  it('sends only what changed, each value held to the server range', () => {
    expect(changedFees(feeValuesOf(config), config)).toEqual({});
    expect(changedFees({ ...config, storageFeePerJokeMinute: 0.2, shippingFeeLarge: 4 }, config))
      .toEqual({ storageFeePerJokeMinute: 0.2, shippingFeeLarge: 4 });
    expect(changedFees({ ...config, hostingFeePerJokeMinute: Number.NaN }, config)).toEqual({});
    expect(changedFees({ ...config, buyThreshold: 9 }, config)).toEqual({ buyThreshold: 6 });
    expect(changedFees({ ...config, buyThreshold: 4.25 }, config)).toEqual({ buyThreshold: 4.25 });
    expect(changedFees({ ...config, jitter: -1 }, config)).toEqual({ jitter: 0 });
    expect(changedFees({ ...config, customersPerMinutePerTeam: 100 }, config)).toEqual({ customersPerMinutePerTeam: 60 });
    expect(changedFees({ ...config, startingBalance: -5 }, config)).toEqual({ startingBalance: 0 });
    expect(changedFees({ ...config, maxSalesPerJoke: 12.4 }, config)).toEqual({ maxSalesPerJoke: 12 });
    expect(changedFees({ ...config, maxSalesPerJoke: -3 }, config)).toEqual({ maxSalesPerJoke: 0 });
  });

  it('accepts shipping fees that rise (or stay level) with batch size, and refuses any that fall', () => {
    expect(shippingOrderError(config)).toBeNull();
    expect(shippingOrderError({ ...config, shippingFeeSmall: 2, shippingFeeStandard: 2, shippingFeeLarge: 2 })).toBeNull();
    expect(shippingOrderError({ ...config, shippingFeeSmall: 3 })).toBe(SHIPPING_ORDER_TEXT);
    expect(shippingOrderError({ ...config, shippingFeeLarge: 1.5 })).toBe(SHIPPING_ORDER_TEXT);
    expect(SHIPPING_ORDER_TEXT).toBe('Shipping costs must rise with batch size: 1–4 jokes ≤ 5 jokes ≤ 6–10 jokes.');
  });

  it('shows the order message inline while the shipping fees fall, and not otherwise', () => {
    expect(render(false, { ...config, shippingFeeSmall: 5 })).toContain(`role="alert"`);
    expect(render(false, { ...config, shippingFeeSmall: 5 })).toContain(SHIPPING_ORDER_TEXT);
    expect(render(false)).not.toContain(SHIPPING_ORDER_TEXT);
  });
});
