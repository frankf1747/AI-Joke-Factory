import { describe, expect, it } from 'vitest';
import { releaseCost, releaseOutcome } from './marketingRelease';

const base = { releasedCount: 2, batchSize: 5, costOfPublishing: 0.1, costOfDiscard: 0.01 };

describe('releaseOutcome', () => {
  it('a release: the toast says what went to market and what it cost', () => {
    expect(releaseOutcome({ ...base, ok: true })).toEqual({
      toast: 'Published 2 jokes · 3 discarded · −$0.23', cost: 0.23,
    });
  });

  it('charges the jokes left behind as discards: 3 published, 2 discarded', () => {
    const out = releaseOutcome({ ...base, releasedCount: 3, ok: true });
    expect(out.cost).toBe(0.32);
    expect(out.toast).toBe('Published 3 jokes · 2 discarded · −$0.32');
  });

  it('a release that discards nothing keeps the short toast', () => {
    const out = releaseOutcome({ ...base, releasedCount: 5, ok: true });
    expect(out.cost).toBe(0.5);
    expect(out.toast).toBe('Published 5 jokes · −$0.50');
  });

  it('a whole-batch discard says it passed', () => {
    expect(releaseOutcome({ ...base, releasedCount: 0, ok: true }).toast).toBe('Passed on this batch · 5 jokes discarded · −$0.05');
    expect(releaseOutcome({ ...base, releasedCount: 1, ok: true }).toast).toBe('Published 1 joke · 4 discarded · −$0.14');
  });

  it('never mentions a note', () => {
    expect(releaseOutcome({ ...base, ok: true }).toast).not.toContain('note');
  });

  it('at the two-cost defaults (discards free) a pass names no charge, and a release charges listing only', () => {
    const twoCosts = { ...base, costOfDiscard: 0 };
    expect(releaseOutcome({ ...twoCosts, releasedCount: 0, ok: true }))
      .toEqual({ toast: 'Passed on this batch · 5 jokes discarded', cost: 0 });
    expect(releaseOutcome({ ...twoCosts, ok: true }).toast).toBe('Published 2 jokes · 3 discarded · −$0.20');
  });

  it('a failed publish shows no toast', () => {
    expect(releaseOutcome({ ...base, ok: false })).toEqual({ toast: null, cost: 0 });
  });
});

describe('releaseCost', () => {
  it('charges sold jokes at the listing fee and the rest at the discard fee, to the cent', () => {
    expect(releaseCost(3, 5, 0.1, 0.01)).toBe(0.32);
    expect(releaseCost(0, 5, 0.1, 0.01)).toBe(0.05);
    expect(releaseCost(5, 5, 0.1, 0.01)).toBe(0.5);
  });
});
