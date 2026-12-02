import { describe, expect, it } from 'vitest';
import { idealExampleView } from './IdealExampleCard';

describe('idealExampleView', () => {
  it('explains what will happen before the round starts', () => {
    expect(idealExampleView('CONFIGURED', undefined)).toEqual({ kind: 'before-start' });
    expect(idealExampleView(null, { status: 'READY', title: 'T', text: 'x', true_fit: 9 })).toEqual({ kind: 'before-start' });
  });

  it('says it is writing until the example is read back, or while the backend writes it', () => {
    expect(idealExampleView('ACTIVE', undefined)).toEqual({ kind: 'writing' });
    expect(idealExampleView('ACTIVE', { status: 'WRITING' })).toEqual({ kind: 'writing' });
  });

  it('shows the joke and its grade, with a half point kept and a whole one plain', () => {
    expect(idealExampleView('ACTIVE', { status: 'READY', title: 'Reply All', text: 'Joke.', true_fit: 10.5 }))
      .toEqual({ kind: 'ready', title: 'Reply All', text: 'Joke.', fitText: '10.5' });
    expect(idealExampleView('ENDED', { status: 'READY', title: 'T', text: 'J', true_fit: 12 }))
      .toMatchObject({ fitText: '12' });
    expect(idealExampleView('ENDED', { status: 'READY', title: 'T', text: 'J' })).toMatchObject({ fitText: null });
  });

  it('says so when writing failed, and hides when the backend has no writer', () => {
    expect(idealExampleView('ACTIVE', { status: 'FAILED' })).toEqual({ kind: 'failed' });
    expect(idealExampleView('ACTIVE', null)).toEqual({ kind: 'hidden' });
  });
});
