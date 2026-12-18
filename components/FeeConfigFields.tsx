/* The shared settings on the instructor's Setup tab: how customers arrive and
   decide (Customers), each team's starting balance (Money) and the costs other
   than the publishing cost (Costs). One rule set for both rounds: Apply writes them
   to every round still being configured, and a round that has started is locked.
   A cost appears only while the round charges it (the default round charges the
   publishing cost alone, which SetupTab shows itself). */
import React from 'react';
import { MAX_FIT } from '../config/dimensions';
import { arrivalsHint } from '../services/leanMode';
import { shippingOrderError, type FeeConfigValues } from '../services/feeConfig';
import { SetupField, SetupInput } from './instructor/SetupField';

export {
  FEE_KEYS, SHIPPING_ORDER_TEXT, changedFees, feeValuesOf, shippingOrderError, type FeeConfigValues,
} from '../services/feeConfig';

const SHIPPING_TIERS = [
  { key: 'shippingFeeSmall', id: 'cfg-shipping-small', size: '1–4 jokes' },
  { key: 'shippingFeeStandard', id: 'cfg-shipping-standard', size: '5 jokes' },
  { key: 'shippingFeeLarge', id: 'cfg-shipping-large', size: '6–10 jokes' },
] as const;

/** Which costs besides the publishing cost the round charges. */
export interface ShownCosts { hosting: boolean; shipping: boolean; storage: boolean }

export const FeeConfigFields: React.FC<{
  /** Which group of the Setup tab these fields sit in. */
  part: 'customers' | 'money' | 'costs';
  values: FeeConfigValues;
  onChange: (next: FeeConfigValues) => void;
  /** True once the selected round has started (or while one runs). */
  disabled: boolean;
  /** Tooltip while locked. */
  lockHint: string;
  /** Teams with a Joke Maker or Marketing in the lobby, for the arrivals hint. */
  teamCount?: number;
  /** The settings Apply would send, each outlined in amber. */
  changed?: ReadonlySet<keyof FeeConfigValues>;
  /** Costs only: which costs the round charges (stored above 0); all shown when not given. */
  shown?: ShownCosts;
}> = ({ part, values, onChange, disabled, lockHint, teamCount, changed, shown = { hosting: true, shipping: true, storage: true } }) => {
  const set = (k: keyof FeeConfigValues) => (v: number) => onChange({ ...values, [k]: v });
  const common = (k: keyof FeeConfigValues) => ({
    disabled, changed: changed?.has(k) ?? false, title: disabled ? lockHint : undefined,
  });

  if (part === 'customers') {
    return (
      <>
        <SetupField label="Customers arriving each minute" htmlFor="cfg-arrival-rate" hint={arrivalsHint(values.customersPerMinutePerTeam, teamCount ?? 0)}>
          <SetupInput
            id="cfg-arrival-rate" label="Customers arriving each minute, per team" value={values.customersPerMinutePerTeam}
            step="0.5" min="0" suffix="per team" {...common('customersPerMinutePerTeam')} onChange={set('customersPerMinutePerTeam')}
          />
        </SetupField>
        <SetupField label="Buy threshold" htmlFor="cfg-buy-threshold" hint="The fit a customer needs before buying a joke.">
          <SetupInput
            id="cfg-buy-threshold" label="Buy threshold" value={values.buyThreshold}
            step="0.25" min="0" suffix={`of ${MAX_FIT}`} {...common('buyThreshold')} onChange={set('buyThreshold')}
          />
        </SetupField>
        <SetupField label="Uncertainty" htmlFor="cfg-jitter" hint="Each customer's threshold may differ by up to this much. 0 means all use the buy threshold.">
          <SetupInput
            id="cfg-jitter" label="Uncertainty around the buy threshold" value={values.jitter}
            step="0.25" min="0" prefix="±" {...common('jitter')} onChange={set('jitter')}
          />
        </SetupField>
        <SetupField label="Most sales per joke" htmlFor="cfg-max-sales" hint="Then the joke is sold out. A team's copies of it count together. 0 means no limit.">
          <SetupInput
            id="cfg-max-sales" label="Most sales per joke" value={values.maxSalesPerJoke}
            step="1" min="0" suffix="sales" {...common('maxSalesPerJoke')} onChange={set('maxSalesPerJoke')}
          />
        </SetupField>
      </>
    );
  }

  if (part === 'money') {
    return (
      <SetupField label="Starting balance" htmlFor="cfg-starting-balance" hint="Each team's cash at the start. Balance is this plus profit.">
        <SetupInput
          id="cfg-starting-balance" label="Starting balance per team" value={values.startingBalance}
          step="1" min="0" prefix="$" suffix="per team" {...common('startingBalance')} onChange={set('startingBalance')}
        />
      </SetupField>
    );
  }

  const orderError = disabled || !shown.shipping ? null : shippingOrderError(values);
  return (
    <>
      {shown.hosting && (
      <SetupField label="Hosting, unsold on the market" htmlFor="cfg-hosting-fee" hint="Every minute a published joke has not sold.">
        <SetupInput
          id="cfg-hosting-fee" label="Hosting cost per joke-minute" value={values.hostingFeePerJokeMinute}
          step="0.01" min="0" prefix="$" suffix="per joke-minute" {...common('hostingFeePerJokeMinute')} onChange={set('hostingFeePerJokeMinute')}
        />
      </SetupField>
      )}
      {shown.shipping && (
      <SetupField label="Shipping per batch, by size" wide hint={orderError ? undefined : 'Must rise with batch size.'}>
        <div className="grid grid-cols-3 gap-2">
          {SHIPPING_TIERS.map(t => (
            <div key={t.key}>
              <small className="mb-[3px] block text-[12px]" style={{ color: 'var(--ink-3)' }}>{t.size}</small>
              <SetupInput
                id={t.id} label={`Shipping cost for ${t.size}`} value={values[t.key]}
                step="0.5" min="0" prefix="$" {...common(t.key)} onChange={set(t.key)}
              />
            </div>
          ))}
        </div>
        {orderError && <p role="alert" className="mt-[3px] text-[12px]" style={{ color: 'var(--warn)' }}>{orderError}</p>}
      </SetupField>
      )}
      {shown.storage && (
      <SetupField label="Storage, waiting on Marketing" htmlFor="cfg-storage-fee">
        <SetupInput
          id="cfg-storage-fee" label="Storage cost per joke-minute" value={values.storageFeePerJokeMinute}
          step="0.01" min="0" prefix="$" suffix="per joke-minute" {...common('storageFeePerJokeMinute')} onChange={set('storageFeePerJokeMinute')}
        />
      </SetupField>
      )}
    </>
  );
};
