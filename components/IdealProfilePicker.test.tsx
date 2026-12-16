import { describe, it, expect } from 'vitest';
import { IDEAL_DIMENSIONS, DEFAULT_IDEAL_PROFILE, PILOT_IDEAL, TOPIC_SHARES } from '../config/dimensions';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IdealProfilePicker, isCompleteProfile, selectableCategories, withTopic, type IdealProfile } from './IdealProfilePicker';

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
  it('needs three different topics', () => {
    for (const TOPIC of ['Work', 'Work|Food', 'Work|Food|Work', 'Work|Food|Office', 'Work|Food|Travel|Money']) {
      expect(isCompleteProfile({ ...DEFAULT_IDEAL_PROFILE, TOPIC })).toBe(false);
    }
    expect(isCompleteProfile({ ...DEFAULT_IDEAL_PROFILE, TOPIC: 'Food|Travel|Money' })).toBe(true);
  });
  it('does not require TITLE_FIT, which has no ideal', () => {
    expect(Object.keys(DEFAULT_IDEAL_PROFILE)).not.toContain('TITLE_FIT');
    expect(isCompleteProfile(DEFAULT_IDEAL_PROFILE)).toBe(true);
  });
});

describe('IdealProfilePicker before Round 2 starts', () => {
  const render = (round: 1 | 2, disabled = false) => renderToStaticMarkup(createElement(IdealProfilePicker, {
    value: { ...DEFAULT_IDEAL_PROFILE } as IdealProfile, onChange: () => {}, round, disabled,
  }));

  it('says Start picks a random customer, with the selects locked and no buttons', () => {
    const html = render(2);
    expect(html).toContain('Starting Round 2 picks a new random customer');
    expect(html).toContain('Random at start');
    expect(html).not.toContain('Pick random customer');
    expect(html).not.toContain('Use defaults');
    expect((html.match(/<select[^>]*disabled/g) ?? []).length).toBe(IDEAL_DIMENSIONS.length - 1 + TOPIC_SHARES.length);
  });

  it('shows the real profile once Round 2 is running', () => {
    const html = render(2, true);
    expect(html).not.toContain('Random at start');
    expect(html).not.toContain('Starting Round 2 picks');
  });

  it('leaves Round 1 editable with both buttons', () => {
    const html = render(1);
    expect(html).toContain('Pick random customer');
    expect(html).not.toContain('Random at start');
  });
});

describe('the three topics', () => {
  it('changes one place, and swaps when the topic is already in another', () => {
    expect(withTopic('Work|Animals|Food', 1, 'Travel')).toBe('Work|Travel|Food');
    expect(withTopic('Work|Animals|Food', 0, 'Food')).toBe('Food|Animals|Work');
    expect(withTopic('Work|Animals|Food', 2, 'Food')).toBe('Work|Animals|Food');
  });

  const render = (value: IdealProfile, disabled = false) => renderToStaticMarkup(createElement(IdealProfilePicker, { value, onChange: () => {}, disabled }));
  const selected = (html: string) => [...html.matchAll(/id="ideal-TOPIC[^"]*".*?<\/select>/gs)].map(m => m[0].match(/<option value="([^"]*)" selected/)?.[1]);

  it('shows one select per topic with its share of customers', () => {
    const html = render(DEFAULT_IDEAL_PROFILE);
    for (const label of ['Topic, 50%', 'Topic, 30%', 'Topic, 20%']) expect(html).toContain(`>${label}</label>`);
    expect(selected(html)).toEqual(['Work', 'Animals', 'Food']);
  });

  it('shows the one topic of a round that ran before customers differed', () => {
    expect(selected(render(PILOT_IDEAL, true))).toEqual(['Work']);
  });
});
