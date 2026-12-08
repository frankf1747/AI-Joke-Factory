import { describe, expect, it } from 'vitest';
import { jokeMakerInputFrom, jokeMakerNextStep, type JokeMakerStepInput } from './nextStep';
import type { Batch, Joke } from '../types';

const NOW = 1_000_000_000;
const s = (seconds: number) => seconds * 1000;

const jm = (over: Partial<JokeMakerStepInput> = {}): JokeMakerStepInput => ({
  now: NOW, roundActive: true, classOver: false, roundNumber: 1, marketingBacklog: 1, lastSentAt: NOW - s(10), lastBatchJokes: 5,
  ...over,
});

describe('Joke Maker next step', () => {
  it('rule 1: the round has not started', () => {
    expect(jokeMakerNextStep(jm({ roundActive: false })))
      .toEqual({ text: 'Get your AI tool ready. The round starts soon.', tone: 'info' });
  });

  it('after the final round has ended: join the debrief, whatever else is true', () => {
    expect(jokeMakerNextStep(jm({ roundActive: false, classOver: true, roundNumber: 2, marketingBacklog: 0 })))
      .toEqual({ text: 'Round over. Join the debrief.', tone: 'info' });
  });

  it('Marketing\'s note never reaches the Next step line: students find it inside the batch', () => {
    const batches = [
      batch(1, { status: 'PROCESSED', submittedAt: NOW - s(60), ratedAt: NOW - s(5), jokes: [joke(1, true)], marketing_note: 'Go shorter' }),
    ];
    const input = jokeMakerInputFrom({ now: NOW, roundActive: true, round: 1, teamSummary: { unprocessed_batches: 1 }, batches });
    expect(input).not.toHaveProperty('latestNote');
    const step = jokeMakerNextStep(input);
    expect(step.text).not.toContain('Go shorter');
    expect(step.text).not.toContain('Marketing says');
    expect(step).toEqual({ text: 'Keep writing. Every batch is another chance to sell.', tone: 'info' });
  });


  it('rule 3: Round 2, a last batch of 6 or more jokes', () => {
    expect(jokeMakerNextStep(jm({ roundNumber: 2, lastBatchJokes: 6 }))).toEqual({
      text: 'Big batches wait longer for feedback. Try 2 or 3 jokes next.', tone: 'warn',
    });
    expect(jokeMakerNextStep(jm({ roundNumber: 2, lastBatchJokes: 5 })).tone).toBe('info');
    expect(jokeMakerNextStep(jm({ roundNumber: 1, lastBatchJokes: 8 })).text).not.toContain('Big batches');
    expect(jokeMakerNextStep(jm({ roundNumber: 2, lastBatchJokes: null })).text).not.toContain('Big batches');
  });

  it('rule 4: Marketing\'s desk is empty', () => {
    expect(jokeMakerNextStep(jm({ marketingBacklog: 0 }))).toEqual({
      text: "Marketing's desk is empty. Send your next batch of 5.", tone: 'info',
    });
    expect(jokeMakerNextStep(jm({ roundNumber: 2, marketingBacklog: 0 })).text)
      .toBe("Marketing's desk is empty. Send a small batch now.");
    expect(jokeMakerNextStep(jm({ marketingBacklog: null, lastSentAt: NOW })).text)
      .toBe('Keep writing. Every batch is another chance to sell.');
  });

  it('rule 5: no batch sent for 90 s', () => {
    expect(jokeMakerNextStep(jm({ lastSentAt: NOW - s(90) }))).toEqual({
      text: 'No batch sent in 90 s. Keep the line moving.', tone: 'warn',
    });
    expect(jokeMakerNextStep(jm({ lastSentAt: NOW - s(89) })).tone).toBe('info');
    expect(jokeMakerNextStep(jm({ lastSentAt: null })).tone).toBe('info');
  });

  it('rule 6: otherwise', () => {
    expect(jokeMakerNextStep(jm())).toEqual({ text: 'Keep writing. Every batch is another chance to sell.', tone: 'info' });
  });

  it('the first matching rule wins', () => {
    const all = jm({
      roundNumber: 2, lastBatchJokes: 10,
      marketingBacklog: 0, lastSentAt: NOW - s(200),
    });
    expect(jokeMakerNextStep(all).text).toContain('Big batches');
    expect(jokeMakerNextStep({ ...all, lastBatchJokes: 3 }).text).toContain('desk is empty');
    expect(jokeMakerNextStep({ ...all, lastBatchJokes: 3, marketingBacklog: 2 }).text).toContain('No batch sent');
  });
});

/* ---- Inputs built from the screens' data ---- */

const joke = (id: number, published?: boolean): Joke => ({
  joke_id: id, joke_text: `joke ${id}`, id: String(id), content: `joke ${id}`, is_published: published,
});
const batch = (id: number, over: Partial<Batch>): Batch => ({
  batch_id: id, round_id: 1, team_id: 1, status: 'SUBMITTED', jokes: [], id: String(id), team: '1', round: 1, ...over,
});

describe('inputs from the screens\' data', () => {
  it('the Joke Maker reads its latest sent batch and the latest processed batch\'s note', () => {
    const batches = [
      batch(1, { status: 'PROCESSED', submittedAt: NOW - s(300), ratedAt: NOW - s(250), jokes: [joke(1, true)], marketing_note: 'old note' }),
      batch(2, { status: 'PROCESSED', submittedAt: NOW - s(100), ratedAt: NOW - s(40), jokes: [joke(2, true)], marketing_note: 'Go shorter' }),
      batch(3, { status: 'SUBMITTED', submittedAt: NOW - s(20), jokes: [] }),
    ];
    const input = jokeMakerInputFrom({ now: NOW, roundActive: true, round: 2, teamSummary: { unprocessed_batches: 1 }, batches });
    expect(input).toEqual({
      now: NOW, roundActive: true, classOver: false, roundNumber: 2, marketingBacklog: 1, lastSentAt: NOW - s(20), lastBatchJokes: null,
    });
  });

  it('no backlog before the summary loads; the last batch size comes from the latest sent batch', () => {
    const batches = [
      batch(1, { status: 'PROCESSED', submittedAt: NOW - s(100), ratedAt: NOW - s(90), jokes: [joke(1)], marketing_note: 'Go shorter' }),
      batch(2, { status: 'PROCESSED', submittedAt: NOW - s(50), ratedAt: NOW - s(30), jokes: [joke(2), joke(3)], marketing_note: null }),
    ];
    const input = jokeMakerInputFrom({ now: NOW, roundActive: true, round: 1, teamSummary: null, batches });
    expect(input.marketingBacklog).toBeNull();
    expect(input.lastBatchJokes).toBe(2);
    expect(jokeMakerInputFrom({ now: NOW, roundActive: true, round: 1, teamSummary: null, batches: [] }))
      .toMatchObject({ lastSentAt: null, lastBatchJokes: null });
  });

});

describe('the class is over only once the final round has ended', () => {
  const statuses = {
    beforeR1: { 1: 'CONFIGURED', 2: 'CONFIGURED' },
    duringR1: { 1: 'ACTIVE', 2: 'CONFIGURED' },
    betweenRounds: { 1: 'ENDED', 2: 'CONFIGURED' },
    duringR2: { 1: 'ENDED', 2: 'ACTIVE' },
    afterR2: { 1: 'ENDED', 2: 'ENDED' },
    unknown: { 1: null, 2: null },
  } as const;
  const jmLine = (st: (typeof statuses)[keyof typeof statuses], roundActive: boolean, round: number) =>
    jokeMakerNextStep(jokeMakerInputFrom({ now: NOW, roundActive, round, roundStatuses: st, teamSummary: null, batches: [] })).text;

  it('before Round 1 and between rounds, rule 1 stays', () => {
    expect(jmLine(statuses.beforeR1, false, 1)).toBe('Get your AI tool ready. The round starts soon.');
    expect(jmLine(statuses.betweenRounds, false, 2)).toBe('Get your AI tool ready. The round starts soon.');
    expect(jmLine(statuses.unknown, false, 2)).toBe('Get your AI tool ready. The round starts soon.');
  });

  it('after Round 2 has ended, the Joke Maker is sent to the debrief', () => {
    expect(jmLine(statuses.afterR2, false, 2)).toBe('Round over. Join the debrief.');
  });

  it('while a round runs, the class is not over', () => {
    expect(jmLine(statuses.duringR1, true, 1)).not.toContain('debrief');
    expect(jmLine(statuses.duringR2, true, 2)).not.toContain('debrief');
  });
});

