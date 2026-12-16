import { describe, expect, it, vi } from 'vitest';
import { createWalkthroughReporter, walkthroughCount } from './walkthroughStatus';
import type { InstructorLobby } from '../types';

describe('walkthroughCount', () => {
  it('counts seated pairs only, and only DONE as done', () => {
    const member = (walkthrough?: '' | 'STARTED' | 'DONE') => ({ user_id: 1, display_name: 'A', role: 'JM', walkthrough });
    const lobby = {
      teams: [{ team: { id: 1, name: 'T' }, members: [member('DONE'), member('STARTED')] }, { team: { id: 2, name: 'U' }, members: [member(''), member()] }],
      unassigned: [{ user_id: 9, display_name: 'W', status: 'WAITING' }],
    } as unknown as InstructorLobby;
    expect(walkthroughCount(lobby)).toEqual({ done: 1, total: 4 });
    expect(walkthroughCount(null)).toEqual({ done: 0, total: 0 });
  });
});

describe('createWalkthroughReporter', () => {
  const noWait = async () => {};
  it('tries again after a failure, and stops after a few', async () => {
    const flaky = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    await createWalkthroughReporter(flaky, noWait)('DONE');
    expect(flaky.mock.calls).toEqual([['DONE'], ['DONE']]);
    const dead = vi.fn().mockRejectedValue(new Error('offline'));
    await createWalkthroughReporter(dead, noWait)('DONE');
    expect(dead).toHaveBeenCalledTimes(5);
  });
  it('never lets a late STARTED retry overwrite DONE', async () => {
    const sent: string[] = [];
    let release = () => {};
    const send = async (s: string) => { if (s === 'STARTED') throw new Error('offline'); sent.push(s); };
    const report = createWalkthroughReporter(send, () => new Promise<void>(r => { release = r; }));
    const first = report('STARTED');
    await Promise.resolve();
    await report('DONE');
    release();
    await first;
    expect(sent).toEqual(['DONE']);
  });
});
