import { describe, expect, it } from 'vitest';
import { roundStateFromActive } from '../context';
import { headerRound } from './headerRound';
import {
  PRACTICE_ON_TEXT, PRACTICE_OVER_TEXT, playPracticeAsRound1, practiceFrom, practiceNotice, practiceSecondsLeft, samePractice, type Practice,
} from './practice';

const NOW = 1_000_000;
const rounds = [{ id: 1, round_number: 1, status: 'CONFIGURED' }, { id: 2, round_number: 2, status: 'CONFIGURED' }];
const payload = (status?: string, seconds_left = 0): any =>
  status ? { rounds, practice: { id: 1000, round_number: 1, status, seconds_left, started_at: '2026-12-16T10:00:00Z' } } : { rounds };

describe('practiceFrom', () => {
  it('turns the seconds the server says are left into an end time on this computer', () => {
    expect(practiceFrom(payload('ACTIVE', 252), NOW)).toEqual({ id: 1000, status: 'ACTIVE', endsAt: NOW + 252_000 });
    expect(practiceFrom({ data: payload('ENDED') }, NOW)).toEqual({ id: 1000, status: 'ENDED', endsAt: NOW });
  });
  it('is null when this game has had none, or the backend does not know practice', () => {
    for (const raw of [payload(), null, undefined, {}]) expect(practiceFrom(raw, NOW)).toBeNull();
  });
});

describe('samePractice', () => {
  const on: Practice = { id: 1000, status: 'ACTIVE', endsAt: NOW + 60_000 };
  it('keeps the old end time when a poll lands a moment early or late, so the clock never jumps back', () => {
    expect(samePractice(on, { ...on, endsAt: on.endsAt + 900 })).toBe(on);
    const moved = { ...on, endsAt: on.endsAt + 5000 };
    expect(samePractice(on, moved)).toBe(moved);
  });
  it('takes the end of practice and its removal at once', () => {
    const over: Practice = { ...on, status: 'ENDED', endsAt: NOW };
    expect(samePractice(on, over)).toBe(over);
    expect(samePractice(over, { ...over, endsAt: NOW + 9000 })).toBe(over);
    expect(samePractice(on, null)).toBeNull();
  });
});

describe('playPracticeAsRound1', () => {
  it('puts practice in Round 1\'s place while it runs, with its own id and start time', () => {
    const s = roundStateFromActive(playPracticeAsRound1(payload('ACTIVE', 100)));
    expect(s.statuses).toEqual({ 1: 'ACTIVE', 2: 'CONFIGURED' });
    expect(s.rounds.filter(r => r.round_number === 1).map(r => r.id)).toEqual([1000]);
    expect(s.times[1].startedAt).toBe(Date.parse('2026-12-16T10:00:00Z'));
  });
  it('gives the real Round 1 back once practice is over, and never changes it when there was none', () => {
    for (const p of [payload('ENDED'), payload()]) expect(playPracticeAsRound1(p)).toBe(p);
  });
});

describe('what students see', () => {
  const on: Practice = { id: 1000, status: 'ACTIVE', endsAt: NOW + 61_200 };
  it('counts down, and stops at zero until the server has ended it', () => {
    expect(practiceSecondsLeft(on, NOW)).toBe(62);
    expect(practiceSecondsLeft(on, NOW + 999_000)).toBe(0);
    const h = headerRound({ selectedRound: 1, statuses: { 1: 'ACTIVE', 2: null }, times: { 1: { startedAt: 0, endedAt: null }, 2: { startedAt: null, endedAt: null } }, now: NOW, practice: on });
    expect(h).toEqual({ round: 1, state: 'running', clockSecs: 62, clockLabel: 'left', practice: true });
  });
  it('says nothing counts, then that everything is back to zero, then nothing once Round 1 starts', () => {
    const over: Practice = { ...on, status: 'ENDED' };
    expect(practiceNotice(on, null)).toBe(PRACTICE_ON_TEXT);
    expect(practiceNotice(over, 'CONFIGURED')).toBe(PRACTICE_OVER_TEXT);
    expect(practiceNotice(over, 'ACTIVE')).toBeNull();
    expect(practiceNotice(over, 'ENDED')).toBeNull();
    expect(practiceNotice(null, 'CONFIGURED')).toBeNull();
  });
});
