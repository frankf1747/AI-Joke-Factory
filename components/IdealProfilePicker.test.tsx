import { describe, it, expect } from 'vitest';
import { IDEAL_DIMENSIONS, DEFAULT_IDEAL_PROFILE } from '../config/dimensions';
import { isCompleteProfile, selectableCategories } from './IdealProfilePicker';

describe('selectableCategories', () => {
  it('offers every category of each dimension', () => {
    for (const dim of IDEAL_DIMENSIONS) {
      expect(selectableCategories(dim)).toEqual(dim.categories);
    }
  });
  it('leaves at least one choice on every dimension', () => {
    for (const dim of IDEAL_DIMENSIONS) {
      expect(selectableCategories(dim).length).toBeGreaterThan(0);
    }
  });
});

describe('isCompleteProfile', () => {
  it('accepts the defaults', () => {
    expect(isCompleteProfile(DEFAULT_IDEAL_PROFILE)).toBe(true);
  });
  it('rejects a profile missing any dimension', () => {
    const partial = { ...DEFAULT_IDEAL_PROFILE };
    delete (partial as Record<string, string>).WORDPLAY;
    expect(isCompleteProfile(partial)).toBe(false);
  });
  it('rejects a blank selection', () => {
    expect(isCompleteProfile({ ...DEFAULT_IDEAL_PROFILE, WORDPLAY: '' })).toBe(false);
  });
  it('rejects a category the dimension does not have', () => {
    expect(isCompleteProfile({ ...DEFAULT_IDEAL_PROFILE, COMPLEXITY: 'Very simple' })).toBe(false);
  });
  it('does not require TITLE_FIT, which has no ideal', () => {
    expect(Object.keys(DEFAULT_IDEAL_PROFILE)).not.toContain('TITLE_FIT');
    expect(isCompleteProfile(DEFAULT_IDEAL_PROFILE)).toBe(true);
  });
});
