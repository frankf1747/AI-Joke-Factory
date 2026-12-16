import { describe, it, expect } from 'vitest';
import { dimWithDirection, jokeTextsOf, severalJokesNote, toFeedbackRows } from './feedback';

/* Captured live from GET /v1/rounds/{rid}/teams/{tid}/feedback. The backend
   deliberately sends no numbers, no categories and no ideal levels, because
   teams are meant to reverse-engineer the hidden ideal by selling jokes. A
   graded distance-to-ideal reveal would hand them the profile for free, so
   anything richer than pass/fail per dimension is a bug, not a feature. */
const payload = {
  jokes: [{
    joke_id: 1,
    joke_title: 'The Other IDE',
    was_bought: false,
    good_dimensions: ['TOPIC'],
    improve_dimensions: ['LENGTH', 'COMPLEXITY'],
  }],
};

describe('toFeedbackRows', () => {
  it('maps dimension ids to their display labels', () => {
    const [row] = toFeedbackRows(payload as never);
    expect(row.good.map(d => d.label)).toEqual(['Topic']);
    expect(row.improve.map(d => d.label)).toEqual(['Length', 'Complexity']);
  });

  it('carries no numeric score anywhere', () => {
    const [row] = toFeedbackRows(payload as never);
    const json = JSON.stringify(row);
    expect(json).not.toMatch(/"prox"|"fit"|"score"/);
  });

  it('survives an unknown dimension id', () => {
    const [row] = toFeedbackRows({ jokes: [{ ...payload.jokes[0], good_dimensions: ['NEW_DIM'] }] } as never);
    expect(row.good[0].label).toBe('NEW_DIM');
  });

  /* This pins the whole result, not one row: no key and no value anywhere may
     carry a number the team could read as "how far off". The sale count is a
     number on purpose: it counts sales, not fit. */
  it('carries no numeric score for either seat, across every row', () => {
    const rows = toFeedbackRows({
      jokes: [
        payload.jokes[0],
        { joke_id: 2, joke_title: 'Second', was_bought: true, good_dimensions: ['WORDPLAY'], improve_dimensions: ['COMPLEXITY', 'TITLE_FIT'] },
      ],
    } as never);
    expect(rows).toHaveLength(2);
    const values = rows.flatMap(r => [...r.good, ...r.improve]).flatMap(d => Object.values(d));
    expect(values.every(v => typeof v === 'string')).toBe(true);
    // joke_id is the React key and sold_count counts sales; nothing else may be a number.
    for (const row of rows) {
      const { joke_id, sold_count, ...rest } = row;
      expect(typeof joke_id).toBe('number');
      expect(typeof sold_count).toBe('number');
      expect(JSON.stringify(rest)).not.toMatch(/\d/);
    }
  });

  it('maps a sold joke\'s six levels, its sale count and its text, with no score', () => {
    const [row] = toFeedbackRows({
      jokes: [{
        joke_id: 7, joke_title: 'Dog Standup', was_bought: false, sold_count: 2,
        good_dimensions: [], improve_dimensions: [],
        dimensions: [
          { dimension: 'TOPIC', category: 'Animals|Work', landed: true },
          { dimension: 'LENGTH', category: 'Long', landed: false },
        ],
      }],
    }, jokeTextsOf([{ jokes: [{ joke_id: 7, joke_text: 'A dog at standup.' }] }]));
    expect(row.sold_count).toBe(2);
    expect(row.joke_text).toBe('A dog at standup.');
    expect(row.levels).toEqual([
      { id: 'TOPIC', label: 'Topic', category: 'Animals|Work', landed: true },
      { id: 'LENGTH', label: 'Length', category: 'Long', landed: false },
    ]);
    expect(JSON.stringify(row.levels)).not.toMatch(/\d/);
  });

  it('reads an older backend: no sold_count means 1 if bought, no dimensions means no boxes, no text is blank', () => {
    const rows = toFeedbackRows({
      jokes: [
        { joke_id: 1, joke_title: 'a', was_bought: true, good_dimensions: [], improve_dimensions: [] },
        { joke_id: 2, joke_title: 'b', was_bought: false, good_dimensions: [], improve_dimensions: [] },
      ],
    });
    expect(rows.map(r => r.sold_count)).toEqual([1, 0]);
    expect(rows.every(r => r.levels.length === 0 && r.joke_text === '')).toBe(true);
  });

  it('handles a joke with no feedback yet', () => {
    const [row] = toFeedbackRows({ jokes: [{ joke_id: 2, joke_title: 'x', was_bought: false, good_dimensions: [], improve_dimensions: [] }] } as never);
    expect(row.good).toEqual([]);
    expect(row.improve).toEqual([]);
  });
});

describe('direction hints on missed dimensions', () => {
  const hinted = {
    jokes: [{
      joke_id: 2, joke_title: 'Long One', was_bought: false,
      good_dimensions: ['TOPIC'],
      improve_dimensions: ['LENGTH', 'TOPIC', 'COMPLEXITY', 'WORDPLAY'],
      improve_hints: { LENGTH: 'LOWER', COMPLEXITY: 'HIGHER', TOPIC: 'LOWER', WORDPLAY: 'SIDEWAYS' },
    }],
  } as unknown as Parameters<typeof toFeedbackRows>[0];

  it('turns LOWER/HIGHER into a word for ordered scales, and nothing else', () => {
    const [row] = toFeedbackRows(hinted);
    expect(row.improve.map(d => [d.id, d.direction])).toEqual([
      ['LENGTH', 'shorter'],
      ['TOPIC', undefined], // not an ordered scale: no word even if a hint arrives
      ['COMPLEXITY', 'more complex'],
      ['WORDPLAY', undefined], // unknown hint value is ignored
    ]);
    expect(row.improve.map(dimWithDirection)).toEqual(['Length: shorter', 'Topic', 'Complexity: more complex', 'Wordplay']);
  });

  it('works with an older backend that sends no hints', () => {
    const [row] = toFeedbackRows(payload as Parameters<typeof toFeedbackRows>[0]);
    expect(row.improve.every(d => d.direction === undefined)).toBe(true);
  });
});

describe('several jokes published as one', () => {
  const several = {
    jokes: [
      { joke_id: 3, joke_title: 'Three in a Trenchcoat', was_bought: false, good_dimensions: ['TOPIC'], improve_dimensions: ['LENGTH', 'WORDPLAY'], joke_count: 3 },
      { joke_id: 4, joke_title: 'Just One', was_bought: true, good_dimensions: ['TOPIC'], improve_dimensions: [], joke_count: 1 },
    ],
  } as unknown as Parameters<typeof toFeedbackRows>[0];

  it('carries the count only when the customer counted more than one joke', () => {
    const [three, one] = toFeedbackRows(several);
    expect(three.joke_count).toBe(3);
    expect(one.joke_count).toBeUndefined();
    expect(toFeedbackRows(payload as never)[0].joke_count).toBeUndefined();
  });

  it('says why it never sells and what to do, without naming any category', () => {
    expect(severalJokesNote(3)).toBe('This is 3 jokes published as one, so no customer will buy it. Cut them apart before you publish.');
  });
});
