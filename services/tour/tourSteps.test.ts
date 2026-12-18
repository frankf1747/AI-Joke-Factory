import { describe, expect, it } from 'vitest';
import { JOKE_MAKER_STEPS, MARKETING_STEPS, captionText, stepsFor } from './tourSteps';
import { stepDuration } from './tourMachine';
import type { TourMoney, TourRound } from './demoScript';
import { DIMENSIONS } from '../../config/dimensions';

/** The two-cost defaults: listing $0.10, hosting 5¢ a joke-minute, every other fee 0. */
const DEFAULT_FEES: TourMoney = {
  marketPrice: 1, costOfPublishing: 0.1, costOfDiscard: 0,
  shippingFeeSmall: 0, shippingFeeStandard: 0, shippingFeeLarge: 0,
  storageFeePerJokeMinute: 0, hostingFeePerJokeMinute: 0.05,
};
const R1: TourRound = { roundNumber: 1, fees: DEFAULT_FEES };
const R2: TourRound = { roundNumber: 2, fees: DEFAULT_FEES };
const ids = (steps: ReadonlyArray<{ id: string }>) => steps.map(s => s.id);
const text = (steps: ReadonlyArray<{ title: string; body: unknown }>) => steps.map(s => [s.title, s.body]);

describe('stepsFor', () => {
  it('Joke Maker: nine steps, the same in both rounds', () => {
    const want = [
      'jm-welcome', 'jm-next', 'jm-write', 'jm-send', 'jm-batch-size', 'jm-value-stream', 'jm-scoreboard',
      'jm-customers', 'jm-goal',
    ];
    expect(ids(stepsFor('JOKE_MAKER', R1))).toEqual(want);
    expect(ids(stepsFor('JOKE_MAKER', R2))).toEqual(want);
  });

  it('Marketing: nine steps, the same in both rounds: no Next step, note or Pop out', () => {
    const want = [
      'mk-welcome', 'mk-arrives', 'mk-pick', 'mk-title', 'mk-release', 'mk-scoreboard', 'mk-fees',
      'mk-feedback', 'mk-goal',
    ];
    expect(ids(stepsFor('QUALITY_CONTROL', R1))).toEqual(want);
    expect(ids(stepsFor('QUALITY_CONTROL', R2))).toEqual(want);
  });

  it('fills every caption in: no step comes back with a function', () => {
    for (const role of ['JOKE_MAKER', 'QUALITY_CONTROL'] as const) {
      for (const s of stepsFor(role, R2)) expect(typeof s.body).toBe('string');
    }
  });

  it('opens and closes on a centred card, and the last button says Start', () => {
    for (const steps of [JOKE_MAKER_STEPS, MARKETING_STEPS]) {
      expect(steps[0].target).toBeNull();
      expect(steps[steps.length - 1].target).toBeNull();
      expect(steps[steps.length - 1].finishLabel).toBe('Start');
      expect(steps.slice(0, -1).every(s => s.finishLabel === undefined)).toBe(true);
    }
  });

  it('gives the long captions time to be read', () => {
    const byId = (steps: readonly { id: string; durationMs?: number }[], id: string) => steps.find(x => x.id === id)!;
    for (const id of ['jm-scoreboard', 'jm-customers']) expect(byId(JOKE_MAKER_STEPS, id).durationMs).toBe(9000);
    for (const id of ['mk-fees', 'mk-pick']) expect(byId(MARKETING_STEPS, id).durationMs).toBe(9000);
  });

  it('runs about a minute', () => {
    const total = (steps: readonly { durationMs?: number }[]) => steps.reduce((ms, s) => ms + stepDuration(s), 0);
    expect(total(JOKE_MAKER_STEPS)).toBe(63_000);
    expect(total(MARKETING_STEPS)).toBe(63_000);
  });

  it('uses data-tour ids that are safe in a CSS selector, and unique step ids', () => {
    for (const steps of [JOKE_MAKER_STEPS, MARKETING_STEPS]) {
      expect(new Set(ids(steps)).size).toBe(steps.length);
      for (const s of steps) if (s.target !== null) expect(s.target).toMatch(/^[a-z]+(-[a-z]+)*$/);
    }
  });
});

describe('captions (spec §4, verbatim)', () => {
  it('Joke Maker, Round 1, at the default fees', () => {
    expect(text(stepsFor('JOKE_MAKER', R1))).toEqual([
      ["You're the Joke Maker.", "Your team earns money when AI customers buy your jokes. Here's your screen in one minute."],
      ['Your next step.', "The top of the Production line watches the game and tells you what to do next. Glance at it whenever you're unsure."],
      ['Write, then paste.', 'Write jokes with your AI tool and paste the whole reply here. Marketing splits it into separate jokes.'],
      ['Send a batch.', 'Tick the box and press Send to Marketing. Each send is one batch.'],
      ['Batch size.', 'In Round 1, every batch is exactly 5 jokes. Ask your AI tool for 5 at a time.'],
      ['Follow your batches.', 'Each row is a batch and each square is a joke. Outline means with Marketing, green is sold, amber is waiting for a buyer, and grey was not published. Open a row to see each joke.'],
      ['Your scoreboard.', 'Team rank, by profit, is your place among all teams. "Found a buyer" counts the jokes that have sold, so you can see which batches worked.'],
      ['How customers buy.', 'AI customers are picky: they judge every joke on 6 criteria and only buy the ones that fit what they like. They do not all want the same topic. Better-aimed jokes beat lots of random ones.'],
      ['Your goal.', 'Keep the line moving, learn from each batch, and improve the next one.'],
    ]);
  });

  it('Joke Maker, Round 2: the batch-size step hands over the choice', () => {
    expect(stepsFor('JOKE_MAKER', R2)[4].body).toBe(
      'In Round 2 you choose the size, 1 to 10 jokes per batch. Smaller batches reach customers and come back with feedback sooner.',
    );
    // Every other caption is the same in both rounds.
    const r1 = stepsFor('JOKE_MAKER', R1).map(s => s.body);
    const r2 = stepsFor('JOKE_MAKER', R2).map(s => s.body);
    expect(r2.filter((b, i) => b !== r1[i])).toHaveLength(1);
  });

  it('Joke Maker: the batch-size step quotes the round\'s own batch rule', () => {
    const r = (n: 1 | 2, extra: object) => stepsFor('JOKE_MAKER', { ...R1, roundNumber: n, ...extra })[4].body;
    expect(r(1, { round1BatchSize: 4 })).toBe('In Round 1, every batch is exactly 4 jokes. Ask your AI tool for 4 at a time.');
    expect(r(2, { round2BatchLimit: 8 })).toMatch(/^In Round 2 you choose the size, 1 to 8 jokes per batch\./);
  });

  it('Marketing\'s tour never says Marketing writes to the Joke Maker (the note is gone)', () => {
    for (const s of stepsFor('QUALITY_CONTROL', R1)) expect(s.body).not.toMatch(/share|tell|note|message/i);
  });

  it('Marketing, at the default fees', () => {
    expect(text(stepsFor('QUALITY_CONTROL', R1))).toEqual([
      ["You're Marketing.", 'You decide which jokes go to market. Publishing a joke costs $0.10, and each sale earns $1.'],
      ['A batch arrives.', "Your Joke Maker's batch lands on your desk, and the batches behind it wait in the queue on the left. Cut it into separate jokes: click between two jokes and press Enter."],
      ['Pick the winners, quickly.', "Tick the jokes customers will buy and leave the rest to be discarded. Don't be too strict: customers can only buy what's on the shelf."],
      ['Give each joke a title.', 'Write a title for each joke you sell. A good title helps it sell. The customer works out the topic from the joke itself.'],
      ['Publish.', 'Publish to market puts the jokes you ticked on the market, where customers start buying. The tally beside it shows what it costs.'],
      ['Your scoreboard.', 'Your team rank, by profit, sits beside your balance (your starting money plus profit) and sales. "Found a buyer" shows how many of your published jokes have sold so far.'],
      ['Costs add up.', 'Every joke you publish costs $0.10, plus 5¢ a minute while it sits unsold. Publish jokes that will sell.'],
      ['What customers said.', 'Every joke you published, with how many times it sold. Each red box is a criterion customers did not like, showing the level the joke got, so you can see why it did not sell. Green boxes are the criteria they liked; a green Topic means some customers want it. Hover or tap a box for what it means, or a title to read the joke.'],
      ['Your goal.', 'Publish the jokes that will sell, read what customers said, and choose better with every batch.'],
    ]);
  });

  it('Marketing captions describe the redesigned desk, not the old one', () => {
    const body = (id: string) => captionText(MARKETING_STEPS.find(s => s.id === id)!, R1);
    expect(body('mk-title')).not.toMatch(/dropdown/);
    expect(body('mk-title')).toMatch(/title/);
    expect(body('mk-title')).not.toMatch(/chips/i);
    expect(body('mk-arrives')).toContain('queue');
    expect(body('mk-feedback')).toContain('how many times it sold');
    for (const step of MARKETING_STEPS) {
      const all = `${step.title} ${captionText(step, R1)}`;
      for (const old of ['Expand', 'chips', 'All Clear', 'Split the batch', 'Pick the winners —', 'Pop out', 'next step', 'Fix next']) {
        expect(all).not.toContain(old);
      }
      expect(all).not.toMatch(/[—!]/);
    }
    // There is no written note to the Joke Maker any more.
    expect(MARKETING_STEPS.filter(s => /\bnote\b/i.test(captionText(s, R1)))).toEqual([]);
  });

  it('every amount comes from the round: non-default fees show in the captions', () => {
    const odd: TourMoney = {
      marketPrice: 2, costOfPublishing: 0.25, costOfDiscard: 0.05,
      shippingFeeSmall: 0.5, shippingFeeStandard: 1.5, shippingFeeLarge: 4,
      storageFeePerJokeMinute: 0.1, hostingFeePerJokeMinute: 0.025,
    };
    const mk = stepsFor('QUALITY_CONTROL', { roundNumber: 1, fees: odd }).map(s => s.body);
    expect(mk[0]).toBe('You decide which jokes go to market. Publishing a joke costs $0.25, and each sale earns $2.');
    expect(mk[2]).toContain('(discarding costs $0.05)');
    // A round that still charges shipping and storage names them after the two costs.
    expect(mk[6]).toBe(
      'Every joke you publish costs $0.25, plus 2.5¢ a minute while it sits unsold. Every batch pays shipping. '
        + 'A batch waiting on your desk pays storage (10¢ a joke each minute). Publish jokes that will sell.',
    );
  });

  it('the Joke Maker tour names no cost in any round, at any fees', () => {
    const odd: TourMoney = { ...DEFAULT_FEES, costOfDiscard: 0.05, shippingFeeSmall: 0.5, shippingFeeStandard: 1.5, shippingFeeLarge: 4, storageFeePerJokeMinute: 0.1 };
    for (const round of [R1, R2, { roundNumber: 1 as const, fees: odd }, { roundNumber: 2 as const, fees: odd }]) {
      for (const s of stepsFor('JOKE_MAKER', round)) expect(`${s.title} ${s.body}`).not.toMatch(/\bfees?\b|\bcosts?\b|shipping|storage|hosting|listing|\$|¢/i);
    }
  });

  it('a fee that is 0 is never named: with no fees at all Marketing hears only about sales', () => {
    const free: TourMoney = { ...DEFAULT_FEES, costOfPublishing: 0, hostingFeePerJokeMinute: 0 };
    const mk = stepsFor('QUALITY_CONTROL', { roundNumber: 1, fees: free }).map(s => s.body as string);
    expect(mk[0]).toBe('You decide which jokes go to market. Each sale earns $1.');
    expect(mk[6]).toBe('Publish jokes that will sell.');
    for (const b of mk) expect(b).not.toMatch(/\$0[^.]|\$0$|0¢|discarding costs/);
    const listingOnly = stepsFor('QUALITY_CONTROL', { roundNumber: 1, fees: { ...free, costOfPublishing: 0.1 } })[6].body;
    expect(listingOnly).toBe('Every joke you publish costs $0.10. Publish jokes that will sell.');
    const hostingOnly = stepsFor('QUALITY_CONTROL', { roundNumber: 1, fees: { ...free, hostingFeePerJokeMinute: 0.05 } })[6].body;
    expect(hostingOnly).toBe('Every joke you publish costs 5¢ a minute while it sits unsold. Publish jokes that will sell.');
  });

  it('the scoreboard and fees captions describe the Scoreboard and "Costs and wait times", not the old tiles', () => {
    const find = (steps: ReadonlyArray<{ id: string }>, id: string) => steps.find(x => x.id === id)!;
    const jm = find(JOKE_MAKER_STEPS, 'jm-scoreboard') as unknown as { body: string };
    const mkFees = find(MARKETING_STEPS, 'mk-fees') as unknown as { body: (r: TourRound) => string };
    expect(jm.body).toContain('Team rank, by profit');
    expect(jm.body).not.toContain('Fees');
    for (const steps of [JOKE_MAKER_STEPS, MARKETING_STEPS]) {
      for (const step of steps) {
        const body = captionText(step, R1);
        expect(body).not.toContain('More numbers');
        expect(body).not.toContain('Jokes Sold / Made');
      }
    }
    expect(mkFees.body(R1)).toContain('Every joke you publish costs');
  });

  it('Joke Maker captions use the redesigned screen words, never the old stage names', () => {
    for (const step of JOKE_MAKER_STEPS) {
      const text = captionText(step, R1);
      for (const old of ['In review', 'On market', 'wasted', 'sold or', 'dots']) expect(text).not.toContain(old);
      expect(text).not.toMatch(/[—!]/);
    }
    // There is no written note from Marketing any more.
    expect(JOKE_MAKER_STEPS.filter(s => /\bnote\b/i.test(captionText(s, R1)))).toEqual([]);
  });

  it('says when a joke sells out, in the round that has a limit, and nothing otherwise', () => {
    const body = (role: 'JOKE_MAKER' | 'QUALITY_CONTROL', id: string, max?: number) =>
      stepsFor(role, { ...R1, maxSalesPerJoke: max }).find(s => s.id === id)!.body as string;
    expect(body('JOKE_MAKER', 'jm-customers', 20)).toContain('Each joke sells out after 20 sales, so even a hit needs a follow-up.');
    expect(body('QUALITY_CONTROL', 'mk-release', 20))
      .toContain('Each joke sells out after 20 sales, and publishing the same joke again does not restart the count.');
    for (const max of [0, undefined]) {
      expect(body('JOKE_MAKER', 'jm-customers', max)).not.toMatch(/sells? out/);
      expect(body('QUALITY_CONTROL', 'mk-release', max)).not.toMatch(/sells? out/);
    }
  });

  it('captionText leaves a plain caption alone', () => {
    expect(captionText(JOKE_MAKER_STEPS[0], R1)).toBe(JOKE_MAKER_STEPS[0].body);
  });

  it('"6 criteria" is still the number of criteria the customers judge', () => {
    expect(DIMENSIONS).toHaveLength(6);
  });
});
