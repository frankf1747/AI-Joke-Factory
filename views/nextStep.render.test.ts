import { describe, expect, it } from 'vitest';
import JokeMaker from './JokeMaker';
import QualityControl from './QualityControl';
import { TEST_CONFIG, TWO_COST_CONFIG, renderWithGame, testUser } from './testing/renderWithGame';
import { Role } from '../types';

const summary = {
  team: { id: 1, name: 'Team 1' }, round_id: 1, rank: 1, points: 0, total_sales: 0,
  batches_created: 0, batches_processed: 0, published_jokes: 0, unprocessed_batches: 0,
};

describe('the Next step line on the student screens', () => {
  it('sits in the Joke Maker\'s Production line card, before the stat tiles and Jokes by stage', () => {
    const out = renderWithGame(JokeMaker, { user: testUser(Role.JOKE_MAKER), teamSummary: summary });
    const line = out.indexOf('Next step');
    expect(line).toBeGreaterThan(out.indexOf('Production line'));
    expect(line).toBeLessThan(out.indexOf('More numbers'));
    expect(line).toBeLessThan(out.indexOf('Jokes by stage'));
    expect(out).toContain("Marketing&#x27;s desk is empty. Send your next batch of 5.");
  });

  it('tells a Joke Maker to get ready before the round starts', () => {
    const out = renderWithGame(JokeMaker, {
      user: testUser(Role.JOKE_MAKER), config: { ...TEST_CONFIG, isActive: false }, teamSummary: summary,
    });
    expect(out).toContain('Get your AI tool ready. The round starts soon.');
  });

  it('renders on the Joke Maker\'s screen before anything has loaded (no summary, no batches)', () => {
    const out = renderWithGame(JokeMaker, { user: testUser(Role.JOKE_MAKER), teamSummary: null, qcQueue: null, batches: [] });
    expect(out).toContain('Next step');
    expect(out).toContain('Keep writing. Every batch is another chance to sell.');
  });

  it('is gone from Marketing\'s desk, with no waiting timer and no waiting count', () => {
    const sent = new Date(Date.now() - 50_000).toISOString();
    for (const config of [TEST_CONFIG, TWO_COST_CONFIG]) {
      const out = renderWithGame(QualityControl, {
        user: testUser(Role.QUALITY_CONTROL), config,
        teamSummary: { ...summary, unprocessed_batches: 3 },
        qcQueue: { batch: { batch_id: 9, round_id: 1, team_id: 1, submitted_at: sent, raw_text: 'one\n\ntwo' }, jokes: [], queue_size: 3 },
      });
      expect(out).toContain('B-9');
      expect(out).not.toContain('Next step');
      expect(out).not.toContain('data-tour="mk-next-step"');
      expect(out).not.toMatch(/waiting \d/);
      expect(out).not.toContain('more waiting');
      expect(out).not.toContain('nothing else waiting');
      expect(out).not.toContain('Nudge your Joke Maker');
    }
  });

  it('sends the Joke Maker to the debrief once Round 2 has ended, but not between rounds', () => {
    const over = { ...TEST_CONFIG, isActive: false, round: 2 };
    const ended = renderWithGame(JokeMaker, { user: testUser(Role.JOKE_MAKER), config: over, teamSummary: summary, roundStatuses: { 1: 'ENDED', 2: 'ENDED' } });
    expect(ended).toContain('Round over. Join the debrief.');
    const gap = renderWithGame(JokeMaker, { user: testUser(Role.JOKE_MAKER), config: over, teamSummary: summary, roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' } });
    expect(gap).toContain('Get your AI tool ready. The round starts soon.');
    expect(gap).not.toContain('join the debrief');
    // Marketing's empty desk says the round is over in its own words.
    const mk = renderWithGame(QualityControl, { user: testUser(Role.QUALITY_CONTROL), config: over, teamSummary: summary, roundStatuses: { 1: 'ENDED', 2: 'ENDED' } });
    expect(mk).toContain('Round over. Nothing more to release.');
  });
});
