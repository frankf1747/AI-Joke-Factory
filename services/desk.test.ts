import { describe, expect, it } from 'vitest';
import type { Batch, Joke } from '../types';
import { latestRelease, queueSizeAfterRelease, splitStatus, waitingBatchIds } from './desk';

describe('waitingBatchIds', () => {
  it('lists the SUBMITTED batches behind the desk, next up first', () => {
    const list = [
      batch(7, { status: 'SUBMITTED', submittedAt: 300, jokes: [] }),
      batch(5, { status: 'SUBMITTED', submittedAt: 100, jokes: [] }),
      batch(6, { status: 'SUBMITTED', submittedAt: 200, jokes: [] }),
      batch(4, { status: 'PROCESSED', submittedAt: 50, jokes: [] }),
      batch(8, { status: 'DRAFT', submittedAt: 400, jokes: [] }),
    ];
    expect(waitingBatchIds(list, 5)).toEqual([6, 7]);
    expect(waitingBatchIds(list, null)).toEqual([5, 6, 7]);
  });
  it('breaks a tie, or a missing time, by id', () => {
    const list = [
      batch(9, { status: 'SUBMITTED', submittedAt: undefined, jokes: [] }),
      batch(3, { status: 'SUBMITTED', submittedAt: 100, jokes: [] }),
      batch(2, { status: 'SUBMITTED', submittedAt: 100, jokes: [] }),
    ];
    expect(waitingBatchIds(list, null)).toEqual([2, 3, 9]);
  });
  it('is empty with nothing waiting', () => {
    expect(waitingBatchIds([], null)).toEqual([]);
  });
  it('keeps a batch just released out of the queue while the batch list still says SUBMITTED', () => {
    const list = [
      batch(5, { status: 'SUBMITTED', submittedAt: 100, jokes: [] }),
      batch(6, { status: 'SUBMITTED', submittedAt: 200, jokes: [] }),
    ];
    // Batch 5 was released; the desk is empty until queue/next hands over batch 6.
    expect(waitingBatchIds(list, null, new Set([5]))).toEqual([6]);
    // Batch 6 reaches the desk: nothing waits.
    expect(waitingBatchIds(list, 6, new Set([5]))).toEqual([]);
  });
});

describe('queueSizeAfterRelease', () => {
  it('drops the released batch from the count', () => {
    expect(queueSizeAfterRelease(3)).toBe(2);
    expect(queueSizeAfterRelease(1)).toBe(0);
  });
  it('never goes below zero', () => {
    expect(queueSizeAfterRelease(0)).toBe(0);
  });
  it('stays unknown while the count is unknown', () => {
    expect(queueSizeAfterRelease(null)).toBeNull();
  });
});

describe('splitStatus', () => {
  const r1 = { round: 1 as const, batchSize: 5, limit: 10 };
  const r2 = { round: 2 as const, batchSize: 5, limit: 10 };

  it('asks for a first cut when nothing is split', () => {
    expect(splitStatus({ ...r1, cuts: 0, remainder: 'x' })).toEqual({
      count: 0, valid: false, message: 'Split at least one joke first.',
    });
  });
  it('asks to finish while text remains', () => {
    expect(splitStatus({ ...r1, cuts: 3, remainder: 'x' })).toEqual({
      count: 3, valid: false, message: 'Split the remaining text to finish.',
    });
  });
  it('does not count the uncut remainder as a joke', () => {
    expect(splitStatus({ ...r1, cuts: 4, remainder: 'x' }).count).toBe(4);
  });
  it('treats a whitespace-only remainder as empty', () => {
    expect(splitStatus({ ...r1, cuts: 5, remainder: ' \n ' }).valid).toBe(true);
  });
  it('Round 1 needs exactly the batch size', () => {
    expect(splitStatus({ ...r1, cuts: 4, remainder: '' })).toEqual({
      count: 4, valid: false, message: 'Round 1 needs exactly 5 jokes; you have 4.',
    });
    expect(splitStatus({ ...r1, cuts: 5, remainder: '' })).toEqual({
      count: 5, valid: true, message: 'All split. Check the jokes, then confirm.',
    });
    expect(splitStatus({ ...r1, cuts: 6, remainder: '' })).toEqual({
      count: 6, valid: false, message: 'Round 1 needs exactly 5 jokes; you have 6.',
    });
  });
  it('Round 2 allows one up to the limit', () => {
    expect(splitStatus({ ...r2, cuts: 11, remainder: '' })).toEqual({
      count: 11, valid: false, message: 'Round 2 allows 1 to 10 jokes; you have 11.',
    });
    expect(splitStatus({ ...r2, cuts: 10, remainder: '' }).valid).toBe(true);
    expect(splitStatus({ ...r2, cuts: 1, remainder: '' }).valid).toBe(true);
  });
  it('nothing left to cut and nothing cut asks for a first cut', () => {
    expect(splitStatus({ ...r2, cuts: 0, remainder: '' }).message).toBe('Split at least one joke first.');
  });
});

function joke(id: number, status: Joke['publish_status']): Joke {
  return { joke_id: id, joke_text: 't', id: String(id), content: 't', publish_status: status } as Joke;
}
function batch(id: number, over: Partial<Batch>): Batch {
  return { batch_id: id, round_id: 1, team_id: 1, status: 'PROCESSED', jokes: [], id: String(id), ...over } as unknown as Batch;
}

describe('latestRelease', () => {
  it('is null when nothing has been released', () => {
    expect(latestRelease([])).toBeNull();
    expect(latestRelease([batch(1, { status: 'SUBMITTED', jokes: [joke(1, 'PENDING')] })])).toBeNull();
    expect(latestRelease([batch(1, { ratedAt: undefined, jokes: [joke(1, 'PUBLISHED')] })])).toBeNull();
  });
  it('picks the largest ratedAt, not the largest id', () => {
    const r = latestRelease([
      batch(2, { ratedAt: 1000, jokes: [joke(1, 'PUBLISHED')] }),
      batch(9, { ratedAt: 500, jokes: [joke(2, 'DISCARDED')] }),
      batch(5, { status: 'SUBMITTED', jokes: [joke(3, 'PENDING')] }),
    ]);
    expect(r?.batchId).toBe(2);
  });
  it('reads a legacy batch without publish_status through is_published', () => {
    const legacy = (id: number, published: boolean) => ({ joke_id: id, joke_text: 't', id: String(id), content: 't', is_published: published }) as unknown as Joke;
    const r = latestRelease([batch(4, { status: 'RATED', ratedAt: 20, jokes: [legacy(1, true), legacy(2, true), legacy(3, false)] })]);
    expect(r).toEqual({ batchId: 4, published: 2, discarded: 1 });
  });
  it('skips a batch that is not processed even with a timestamp', () => {
    const r = latestRelease([
      batch(1, { ratedAt: 5, jokes: [joke(1, 'PUBLISHED')] }),
      batch(2, { status: 'SUBMITTED', ratedAt: 99, jokes: [joke(2, 'PENDING')] }),
    ]);
    expect(r?.batchId).toBe(1);
    expect(latestRelease([batch(2, { status: 'SUBMITTED', ratedAt: 99, jokes: [joke(2, 'PENDING')] })])).toBeNull();
  });
  it('counts published and discarded jokes', () => {
    const r = latestRelease([batch(3, {
      ratedAt: 10,
      jokes: [joke(1, 'PUBLISHED'), joke(2, 'PUBLISHED'), joke(3, 'PUBLISHED'), joke(4, 'DISCARDED'), joke(5, 'DISCARDED')],
    })]);
    expect(r).toEqual({ batchId: 3, published: 3, discarded: 2 });
  });
});
