import { afterEach, describe, expect, it, vi } from 'vitest';
import JokeMaker from './JokeMaker';
import QualityControl from './QualityControl';
import { BatchSplitter } from '../components/marketing/BatchSplitter';
import { TEST_CONFIG, TWO_COST_CONFIG, fakeGame, renderWithGame, testUser } from './testing/renderWithGame';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DemoModeContext, GameContext } from '../context';
import { EMPTY_DEMO_UI } from '../services/tour/demoUi';
import { Role, type ApiTeamSummaryResponse, type Batch } from '../types';
import type { LeanTeamStats } from '../types/api';

afterEach(() => vi.unstubAllGlobals());

const summary = (lean?: Partial<LeanTeamStats>): ApiTeamSummaryResponse => ({
  team: { id: 1, name: 'Team 1' }, round_id: 1, rank: 1, points: 0, total_sales: 3, profit: -1.25,
  batches_created: 2, batches_processed: 1, published_jokes: 3, unprocessed_batches: 2,
  jokes_created: 5, jokes_published: 3,
  lean: lean && {
    batches_submitted: 2, setup_cost: 0, carrying_cost: 0, avg_submit_to_publish_s: 40, avg_publish_to_first_sale_s: 0,
    batch_series: [], ...lean,
  },
});

const jokeMaker = (round: 1 | 2, extra: Partial<typeof TEST_CONFIG> = {}) => renderWithGame(JokeMaker, {
  user: testUser(Role.JOKE_MAKER),
  config: { ...TEST_CONFIG, round, ...extra },
  teamSummary: summary({}),
});

const marketing = (lean: Partial<LeanTeamStats>) => renderWithGame(QualityControl, {
  user: testUser(Role.QUALITY_CONTROL),
  teamSummary: summary(lean),
});

/** The Joke Maker pays nothing (spec 2026-11-10 §2.2): no fee, cost or price anywhere on its screen. */
const NO_COST_COPY = /Shipping|Storage|Hosting|Listing|\bfees?\b|\bcosts?\b|per batch of|Costs and wait times/i;

describe('Joke Maker screen', () => {
  it('names no cost in either round, even in a round that still charges shipping and storage', () => {
    for (const round of [1, 2] as const) {
      const out = jokeMaker(round).replace(/<[^>]+>/g, ' ');
      expect(out).not.toMatch(NO_COST_COPY);
    }
    expect(jokeMaker(2)).not.toContain('data-tour="jm-shipping"');
  });

  it('says 1 to 10 jokes in Round 2', () => {
    expect(jokeMaker(2)).toContain('make 1 to 10 jokes per batch');
  });

  describe('Production line card', () => {
    const lean = { marketMode: 'LEAN' as const };

    it('puts Next step first in the card, then the paste box and the send row', () => {
      const out = jokeMaker(1, { ...lean, round1BatchSize: 5 });
      const at = (t: string) => out.indexOf(`data-tour="${t}"`);
      expect(out.split('data-tour="jm-next-step"').length).toBe(2);
      const order = ['jm-next-step', 'jm-draft', 'jm-send'].map(at);
      expect(order.every(i => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      expect(out.indexOf('Production line')).toBeLessThan(at('jm-next-step'));
    });

    it('says what to make, and where it goes, in plain text', () => {
      const out = jokeMaker(1, { ...lean, round1BatchSize: 5 });
      expect(out).toContain('make exactly 5 jokes per batch with any AI tool and paste the whole response below. Marketing will split it into individual jokes.');
      expect(out).toContain('Stuck? Try work, family, food, tech or animals.');
      expect(out).not.toContain('Shipping');
      expect(out).not.toContain('bg-blue-50');
    });

    it('says 1 to 10 in Round 2', () => {
      const out = jokeMaker(2, { ...lean, round2BatchLimit: 10 });
      expect(out).toContain('Round 2:');
      expect(out).toContain('make 1 to 10 jokes per batch with any AI tool');
    });

    it('disables the gold Send to Marketing button while there is no text', () => {
      const out = jokeMaker(1, lean);
      const button = out.match(/<button[^>]*>(?:(?!<\/button>).)*Send to Marketing(?:(?!<\/button>).)*<\/button>/s)?.[0] ?? '';
      expect(button).toContain('disabled=""');
      expect(button).toContain('Send to Marketing');
      expect(button).toContain('var(--paper-2)');
    });

    it('keeps the card controls inside the watch-mode fieldset', () => {
      const out = jokeMaker(1, lean);
      const fieldset = out.match(/<fieldset[^>]*>.*<\/fieldset>/s)?.[0] ?? '';
      for (const t of ['jm-next-step', 'jm-draft', 'jm-send']) expect(fieldset).toContain(`data-tour="${t}"`);
    });
  });

  it('keeps its own numbers under More numbers: batches, waste and created to publish', () => {
    const out = jokeMaker(1, { marketMode: 'LEAN' });
    expect(out).toContain('More numbers');
    expect(out).not.toContain('Costs and wait times');
  });

  it('shows no WIP counter and no setup or carrying wording, even with an old WIP limit stored', () => {
    const out = jokeMaker(1, { wipLimit: 2, setupCostPerBatch: 2 });
    for (const gone of ['batches waiting', 'wait, or go help', 'to set up', 'Setup cost', 'Carrying cost']) {
      expect(out).not.toContain(gone);
    }
  });
});

describe('Value stream', () => {
  const NOW = 1_000_000_000_000;
  const joke = (n: number, over: Partial<Batch['jokes'][number]> = {}) => ({
    joke_id: n, id: String(n), joke_text: `Joke ${n}`, content: `Joke ${n}`, joke_title: `Title ${n}`,
    publish_status: 'PUBLISHED' as const, sold_count: 0, is_published: true, ...over,
  });
  const batch = (id: number, over: Partial<Batch> = {}): Batch => ({
    batch_id: id, round_id: 1, team_id: 1, status: 'PROCESSED', jokes: [joke(1)],
    id: String(id), team: '1', round: 1, submittedAt: NOW - 300_000, ratedAt: NOW - 120_000, ...over,
  });
  // Oldest first, the way the context provides them.
  const three = [
    batch(5001),
    batch(5002, {
      marketing_note: 'Shorter setups sell.', // an old note from the wire is never shown
      jokes: [joke(1, { joke_title: 'The Self-Starter', sold_count: 6 }), joke(2, { publish_status: 'DISCARDED', is_published: false })],
    }),
    batch(5003, { status: 'SUBMITTED', jokes: [], ratedAt: undefined }),
  ];
  const render = (open: string[]) => renderToStaticMarkup(createElement(
    GameContext.Provider,
    { value: fakeGame({ user: testUser(Role.JOKE_MAKER), teamSummary: { ...summary({}), batches_created: 3 }, batches: three }) },
    createElement(DemoModeContext.Provider, { value: { ...EMPTY_DEMO_UI, jmOpenBatchIds: open, clockMs: NOW } }, createElement(JokeMaker)),
  ));

  it('lists the newest batch first under a "Value stream" header with the batch count', () => {
    const out = render([]);
    expect(out).toContain('data-tour="jm-value-stream"');
    expect(out).toContain('Value stream');
    expect(out).toContain('3 batches');
    expect(out.indexOf('B-5003')).toBeGreaterThan(-1);
    expect(out.indexOf('B-5003')).toBeLessThan(out.indexOf('B-5001'));
    expect(out).toContain('Sent 5 min ago');
    expect(out).toContain('not split yet');
  });

  it('opens a batch to its joke cards, with no note from Marketing', () => {
    const out = render(['5002']);
    expect(out).not.toContain('jm-marketing-note');
    expect(out).not.toContain('From Marketing');
    expect(out).not.toContain('Shorter setups sell.');
    expect(out).not.toContain('Marketing left a note');
    expect(out).toContain('#1');
    expect(out).toContain('The Self-Starter');
    expect(out).toContain('6 buyers');
    expect(out).toContain('Not published by Marketing');
    expect(out).toContain('joke-font');
  });

  it('shows no jokes while closed', () => {
    const closed = render([]);
    expect(closed).not.toContain('From Marketing');
    expect(closed).not.toContain('Shorter setups sell.');
    expect(closed).not.toContain('The Self-Starter');
  });
});

describe('Jokes by stage', () => {
  const j = (n: number, over: Partial<Batch['jokes'][number]> = {}) => ({
    joke_id: n, id: String(n), joke_text: `Joke ${n}`, content: `Joke ${n}`, joke_title: `Title ${n}`,
    publish_status: 'PUBLISHED' as const, sold_count: 0, is_published: true, ...over,
  });
  const b = (id: number, status: Batch['status'], jokes: Batch['jokes']): Batch => ({
    batch_id: id, round_id: 1, team_id: 1, status, jokes, id: String(id), team: '1', round: 1,
  });
  // Sold 3 (one swapped out since), no buyer yet 2, not released 1; one batch still with Marketing.
  const fixture = [
    b(1, 'PROCESSED', [
      j(1, { sold_count: 2 }), j(2, { first_sold_at: '2026-10-18T10:00:00Z' }), j(3, { publish_status: 'DISCARDED', is_published: false }),
    ]),
    b(2, 'PROCESSED', [j(4, { sold_count: 1 }), j(5), j(6)]),
    b(3, 'SUBMITTED', []),
  ];
  const card = (batches: Batch[], unprocessed: number | undefined) => {
    const out = renderWithGame(JokeMaker, {
      user: testUser(Role.JOKE_MAKER), batches,
      teamSummary: unprocessed == null ? null : { ...summary({}), unprocessed_batches: unprocessed },
    });
    return out.slice(out.indexOf('Jokes by stage'));
  };
  const row = (out: string, label: string) =>
    out.match(new RegExp(`${label}</span><span[^>]*>(.*?)</span>`, 's'))?.[1].replace(/<[^>]*>/g, '') ?? '';

  it('shows With Marketing from the summary, then each market stage with its count', () => {
    const out = card(fixture, 1);
    expect(out).toContain('Where your output sits right now.');
    expect(out).toContain('With Marketing');
    expect(row(out, 'With Marketing')).toBe('1 batch');
    expect(out).toContain('On the market');
    expect(row(out, 'Sold')).toBe('3');
    expect(out).not.toContain('Lost its buyers');
    expect(row(out, 'No buyer yet')).toBe('2');
    expect(row(out, 'Not published')).toBe('1');
    const at = (t: string) => out.indexOf(t);
    expect(at('With Marketing')).toBeLessThan(at('Sold'));
    expect(at('Sold')).toBeLessThan(at('No buyer yet'));
    expect(at('No buyer yet')).toBeLessThan(at('Not published'));
  });

  it('says "batches" for other counts and a dash while there is no summary', () => {
    expect(row(card(fixture, 3), 'With Marketing')).toBe('3 batches');
    expect(row(card(fixture, 0), 'With Marketing')).toBe('0 batches');
    expect(row(card([], undefined), 'With Marketing')).toBe('—');
  });

  it('draws one square per joke and caps them at 30 while the count stays honest', () => {
    const many = [b(9, 'PROCESSED', Array.from({ length: 45 }, (_, i) => j(100 + i, { sold_count: 1 })))];
    const out = card(many, 0);
    expect(row(out, 'Sold')).toBe('45');
    expect(out.match(/data-square/g)?.length).toBe(30);
    expect(card(fixture, 1).match(/data-square/g)?.length).toBe(6);
  });

  it('replaces the old status rows', () => {
    const out = card(fixture, 1);
    for (const gone of ['In review', 'On market<', 'Wasted', 'w-20 shrink-0']) expect(out).not.toContain(gone);
  });
});

describe('Before the first round starts', () => {
  const pre = () => renderWithGame(JokeMaker, { user: testUser(Role.JOKE_MAKER), batches: [], teamSummary: null });

  it('tells the Joke Maker the value stream fills in once the round starts', () => {
    const out = pre();
    expect(out).toContain('Your batches show up here once the round starts.');
    expect(out).not.toContain('No batches yet.');
  });

  it('keeps "No batches yet." once the round has a summary', () => {
    const out = renderWithGame(JokeMaker, { user: testUser(Role.JOKE_MAKER), batches: [], teamSummary: summary({}) });
    expect(out).toContain('No batches yet.');
    expect(out).not.toContain('once the round starts');
  });

  it('shows a dash on the scoreboard', () => {
    const out = pre();
    const board = out.match(/aria-label="Scoreboard".*?<\/section>/s)?.[0] ?? '';
    expect(board).toContain('—');
    expect(board).not.toContain('NaN');
  });
});

describe('Header', () => {
  const header = (over: Partial<Parameters<typeof renderWithGame>[1]> = {}) => renderWithGame(JokeMaker, {
    user: { ...testUser(Role.JOKE_MAKER), display_name: 'priya_tomás', team: '3' },
    roundStatuses: { 1: 'ACTIVE', 2: 'CONFIGURED' },
    roundTimes: { 1: { startedAt: Date.now() - 439_000, endedAt: null }, 2: { startedAt: null, endedAt: null } },
    teamSummary: null,
    ...over,
  });

  it('shows the running round, its clock, the pair and the tour button', () => {
    const out = header();
    expect(out).toContain('Running');
    expect(out).toContain('Round 1');
    expect(out).toMatch(/\d\d:\d\d/);
    expect(out).toContain('elapsed');
    expect(out).toContain('Priya and Tomás');
    expect(out).toContain('title="Priya and Tomás"');
    expect(out).toContain('Team 3, Joke Maker');
    expect(out).toContain('aria-label="Replay the 1-minute tour"');
    expect(out).not.toContain('New here? Watch');
  });

  it('uses the team name from the summary when no name is stored locally', () => {
    expect(header({ teamSummary: { ...summary({}), team: { id: 3, name: 'Team Alpha' } } })).toContain('Team Alpha, Joke Maker');
  });

  it('says Round over with the total once the round has ended', () => {
    const out = header({
      roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' },
      roundTimes: { 1: { startedAt: 0, endedAt: 3_600_000 }, 2: { startedAt: null, endedAt: null } },
    });
    expect(out).toContain('Round over');
    expect(out).toContain('60:00');
    expect(out).toContain('total');
  });

  it('says Not started before the round opens', () => {
    const out = header({ roundStatuses: { 1: 'CONFIGURED', 2: null } });
    expect(out).toContain('Not started');
    expect(out).toContain('00:00');
    expect(out).toContain('not started');
  });
});

describe('Marketing screen', () => {
  it('shows the fees and the wait times (behind Costs and wait times) from the team summary', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1' });
    const out = marketing({ shipping_cost: 8, storage_cost: 1.5, hosting_cost: 0.2, setup_cost: 8, carrying_cost: 1.7, avg_submit_to_publish_s: 161, avg_publish_to_first_sale_s: 52 });
    expect(out).toContain('Where your sales went');
    for (const l of ['Shipping', 'Storage', 'Hosting', 'Publishing and discard costs']) expect(out).toContain(l);
    expect(out).toContain('$8.00');
    expect(out).toContain('$1.50');
    expect(out).toContain('$0.20');
    expect(out).toContain('With Marketing 2:41');
    expect(out).toContain('about 3:33');
    expect(out).not.toContain('Setup cost');
    expect(out).not.toContain('Carrying cost');
  });

  it('at the two-cost defaults lists only listing and hosting, and the wait timeline names no storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1' });
    const out = renderWithGame(QualityControl, {
      user: testUser(Role.QUALITY_CONTROL), config: TWO_COST_CONFIG,
      teamSummary: summary({ shipping_cost: 0, storage_cost: 0, hosting_cost: 0.2, avg_submit_to_publish_s: 161, avg_publish_to_first_sale_s: 52 }),
    }).replace(/<[^>]+>/g, ' ');
    for (const l of ['Publishing costs', 'Hosting', 'With Marketing 2:41', 'Waiting for first buyer 0:52']) expect(out).toContain(l);
    for (const l of ['Shipping', 'Storage', 'storage is charged', 'discard fees']) expect(out).not.toContain(l);
  });

  it('counts Content Backlog from queue/count, as the desk header does', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1' });
    const out = renderWithGame(QualityControl, {
      user: testUser(Role.QUALITY_CONTROL), config: { ...TEST_CONFIG, marketMode: 'CLASSIC' },
      teamSummary: summary(), qcQueue: null, qcQueueSize: 3,
    });
    // A StatBox renders its value, then its label.
    expect(out).toMatch(/>3<\/span><span[^>]*>Content Backlog</);
  });

  it('reads an older backend\'s setup and carrying costs without NaN', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1' });
    const out = marketing({ setup_cost: 4, carrying_cost: 2.5 });
    expect(out).toContain('$4.00');
    expect(out).toContain('$2.50');
    expect(out).not.toContain('NaN');
  });
});

describe('Marketing desk card', () => {
  const waiting = (id: number, sentMs: number): Batch => ({
    batch_id: id, round_id: 1, team_id: 1, status: 'SUBMITTED', jokes: [], id: String(id), team: '1', round: 1, submittedAt: sentMs,
  });
  /** Marketing's screen with batch B-5004 on the desk and B-5005, B-5006 waiting behind it. */
  const deskGame = (over: Parameters<typeof renderWithGame>[1] = {}) => renderWithGame(QualityControl, {
    user: testUser(Role.QUALITY_CONTROL),
    teamSummary: summary({}),
    qcQueueSize: 3,
    qcQueue: {
      batch: { batch_id: 5004, round_id: 1, team_id: 1, submitted_at: '2026-10-18T11:58:48Z', raw_text: 'one\n\ntwo' },
      jokes: [], queue_size: 3,
    },
    batches: [waiting(5006, 3_000), waiting(5004, 1_000), waiting(5005, 2_000)],
    ...over,
  });

  it('shows the title, the batch bar, the position marker and the Enter keycap', () => {
    const out = deskGame();
    expect(out).toContain('Marketing desk');
    expect(out).toContain('B-5004');
    for (const stage of ['Split', 'Choose', 'Publish']) expect(out).toContain(`>${stage}</span>`);
    expect(out).toContain('<kbd');
    expect(out).toContain('Enter</kbd>');
    expect(out).toContain('data-tour="mk-desk"');
  });

  it('draws the waiting batches as numbered boxes left of the desk batch, next up first, with nothing to click', () => {
    const out = deskGame();
    const queue = out.slice(out.indexOf('data-tour="mk-queue"'), out.indexOf('</ol>', out.indexOf('data-tour="mk-queue"')));
    expect(queue).toContain('2 batches waiting: B-5005, B-5006');
    expect(queue.indexOf('B-5005')).toBeLessThan(queue.lastIndexOf('B-5006'));
    expect(queue).not.toContain('>B-5004<');
    expect(queue).not.toMatch(/<button|tabindex|href=/i);
    // Left of the desk: the queue comes before the batch bar.
    expect(out.indexOf('data-tour="mk-queue"')).toBeLessThan(out.indexOf('>B-5004<'));
  });

  it('has no Next step line, no waiting count and no waiting timer', () => {
    const out = deskGame();
    expect(out).not.toContain('mk-next-step');
    expect(out).not.toContain('more waiting');
    expect(out).not.toContain('nothing else waiting');
    expect(out).not.toMatch(/waiting \d+:\d\d/);
  });

  it('keeps an empty queue slot when nothing waits, and no "nothing else waiting" text', () => {
    const out = deskGame({ batches: [waiting(5004, 1_000)] });
    expect(out).toContain('aria-label="No batches waiting"');
    expect(out).not.toContain('nothing else waiting');
  });

  it('keeps the desk tour target with no batch on the desk, and an empty queue card', () => {
    const out = renderWithGame(QualityControl, { user: testUser(Role.QUALITY_CONTROL), qcQueue: null, qcQueueSize: 0 });
    expect(out).toContain('data-tour="mk-desk"');
    expect(out).toContain('aria-label="No batches waiting"');
    expect(out).not.toContain('B-');
  });

  it('puts the queue in its own card, outside the Marketing desk card', () => {
    const out = deskGame();
    const queueAt = out.indexOf('data-tour="mk-queue"');
    const deskAt = out.indexOf('data-tour="mk-desk"');
    expect(queueAt).toBeGreaterThan(-1);
    // The queue card closes before the desk card opens: siblings, not nested.
    expect(out.indexOf('</section>', queueAt)).toBeLessThan(deskAt);
    expect(out.slice(queueAt, out.indexOf('</section>', queueAt))).toContain('>Queue</h2>');
  });
});

describe('Desk clear', () => {
  const joke = (n: number, over: Partial<Batch['jokes'][number]> = {}) => ({
    joke_id: n, id: String(n), joke_text: `Joke ${n}`, content: `Joke ${n}`, joke_title: `Title ${n}`,
    publish_status: 'PUBLISHED' as const, sold_count: 0, is_published: true, ...over,
  });
  const released = (over: Partial<Batch> = {}): Batch => ({
    batch_id: 5004, round_id: 1, team_id: 1, status: 'PROCESSED', id: '5004', team: '1', round: 1,
    submittedAt: 1_000, ratedAt: 2_000, marketing_note: 'Shorter setups sell.',
    jokes: [joke(1), joke(2), joke(3), joke(4, { publish_status: 'DISCARDED', is_published: false }), joke(5, { publish_status: 'DISCARDED', is_published: false })],
    ...over,
  });
  const clear = (over: Parameters<typeof renderWithGame>[1] = {}) => renderWithGame(QualityControl, {
    user: testUser(Role.QUALITY_CONTROL), teamSummary: summary({}), qcQueue: null, qcQueueSize: 0, ...over,
  });
  const text = (out: string) => out.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'");

  it('says the desk is clear and recaps the last release, with no batch bar', () => {
    const out = clear({ batches: [released()] });
    expect(out).toContain('>Desk is clear</h3>');
    const t = text(out);
    expect(t).toContain("Your Joke Maker's next batch shows up here as soon as they send it.");
    expect(t).toContain('Last published, B-5004');
    expect(t).toContain('3 to market, 2 discarded');
    expect(t).not.toContain('note');
    expect(t).not.toContain('Round over');
    expect(out).not.toContain('All Clear');
    expect(out).not.toContain('>Split</span>');
    expect(out).toContain('data-tour="mk-desk"');
  });

  it('shows no recap row before anything is released, or for another team', () => {
    expect(text(clear())).not.toContain('Last published');
    expect(text(clear({ batches: [released({ team: '2' })] }))).not.toContain('Last published');
    expect(text(clear())).toContain('Desk is clear');
  });

  it('once the round has ended, says so instead and keeps the recap', () => {
    // Between rounds the context has already moved config.round on to 2.
    const out = text(clear({
      batches: [released()], config: { ...TEST_CONFIG, round: 2, isActive: false },
      roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' },
    }));
    expect(out).toContain('Round over. Nothing more to publish.');
    expect(out).not.toContain('Desk is clear');
    expect(out).not.toContain("next batch shows up here");
    expect(out).toContain('Last published, B-5004');
  });
});

describe('Split stage', () => {
  const render = (props: Partial<Parameters<typeof BatchSplitter>[0]>) => renderToStaticMarkup(
    createElement(BatchSplitter, {
      rawText: 'one two three four', round: 1, batchSize: 5, limit: 10, onComplete: () => {}, ...props,
    }),
  );
  const DISABLED = /\sdisabled=""/;
  const confirmButton = (out: string) =>
    out.match(/<button[^>]*>(?:(?!<\/button>).)*Confirm, next(?:(?!<\/button>).)*<\/button>/s)?.[0] ?? '';

  it('Round 1 with four cut pieces: wrong count message, 4 of 5, Confirm disabled', () => {
    const out = render({ initialCuts: [4, 8, 14, 18] });
    expect(out).toContain('Round 1 needs exactly 5 jokes; you have 4.');
    expect(out).toContain('4 of 5');
    expect(confirmButton(out)).toMatch(DISABLED);
    expect(out).toContain('Undo from here');
  });

  it('does not count the uncut remainder as a joke', () => {
    const out = render({ rawText: 'one two three', initialCuts: [4, 8] });
    expect(out).toContain('2 of 5');
    expect(out).toContain('Split the remaining text to finish.');
    expect(confirmButton(out)).toMatch(DISABLED);
  });

  it('enables Confirm once five pieces are cut and nothing remains, and the text box goes away', () => {
    const out = render({ rawText: 'a b c d e', initialCuts: [2, 4, 6, 8, 9] });
    expect(out).toContain('All split. Check the jokes, then confirm.');
    expect(out).toContain('5 of 5');
    expect(confirmButton(out)).not.toMatch(DISABLED);
    expect(out).not.toContain('<textarea');
    expect(out).not.toContain('All text split');
    expect(out).not.toContain('Still to split');
  });

  it('shows the whole text from its first word while nothing is cut', () => {
    const out = render({});
    expect(out).toContain('<textarea');
    expect(out).toContain('Still to split');
    expect(out).toMatch(/<textarea[^>]*>one two three four<\/textarea>/);
  });

  it('Round 2 shows the cut count and the limit', () => {
    const out = render({ round: 2, initialCuts: [4, 8, 14, 18] });
    expect(out).toContain('4 cut, 1 to 10 allowed');
    expect(out).toContain('All split. Check the jokes, then confirm.');
    expect(confirmButton(out)).not.toMatch(DISABLED);
  });

  it('asks for a first cut when nothing is cut', () => {
    const out = render({});
    expect(out).toContain('Split at least one joke first.');
    expect(out).toContain('0 of 5');
    expect(confirmButton(out)).toMatch(DISABLED);
  });
});

describe('Choose stage', () => {
  const JOKES = [101, 102, 103, 104, 105].map(id => ({ joke_id: id, joke_text: `Joke text ${id}` }));
  const choose = (ui: Partial<typeof EMPTY_DEMO_UI>, over: Parameters<typeof renderWithGame>[1] = {}) => renderToStaticMarkup(
    createElement(GameContext.Provider, {
      value: fakeGame({
        user: testUser(Role.QUALITY_CONTROL),
        teamSummary: summary({}),
        qcQueueSize: 1,
        qcQueue: {
          batch: { batch_id: 5004, round_id: 1, team_id: 1, submitted_at: '2026-10-18T12:00:00Z', raw_text: null },
          jokes: JOKES, queue_size: 1,
        },
        ...over,
      }),
    }, createElement(DemoModeContext.Provider, { value: { ...EMPTY_DEMO_UI, ...ui } }, createElement(QualityControl))),
  );
  /* Three of five picked; the first has a title, the others have none. */
  const THREE = {
    mkSelectedIds: [101, 102, 103],
    mkTitles: { 101: 'The Self-Starter' },
  };
  const cards = (out: string) => out.split('data-pick="').slice(1);

  it('marks the three picked cards selected and shows Deselect on each', () => {
    const out = choose(THREE);
    expect(out.match(/aria-checked="true"/g)).toHaveLength(3);
    expect(out.match(/aria-checked="false"/g)).toHaveLength(2);
    expect(out.match(/>Deselect</g)).toHaveLength(3);
  });

  it('says what is missing on a selected card and "To market" when it is complete', () => {
    const out = choose(THREE);
    expect(out.match(/>Needs a title</g)).toHaveLength(2);
    expect(out.match(/>To market</g)).toHaveLength(1);
    expect(cards(out)[0]).toContain('>To market<');
    expect(cards(out)[1]).toContain('>Needs a title<');
    expect(cards(out)[2]).toContain('>Needs a title<');
  });

  it('puts no verdict on the cards not chosen, and no controls to reorder them', () => {
    const out = choose(THREE);
    expect(out).not.toContain('>Discard<');
    expect(out).not.toContain('Move joke');
    expect(out).not.toContain('draggable');
    // The chosen cards still say what they need.
    expect(cards(out)[0]).toMatch(/To market|Needs a title/);
  });

  it('keeps the cards in the order the jokes were written, whichever are chosen', () => {
    const order = (out: string) => [...out.matchAll(/data-pick="(\d+)"/g)].map(m => m[1]);
    expect(order(choose(THREE))).toEqual(order(choose({})));
  });

  it('tallies the sale: Selling 3, discarding 2, costs $0.32', () => {
    expect(choose(THREE).replace(/<[^>]+>/g, '')).toContain('Selling 3, discarding 2, costs $0.32');
  });

  it('at the two-cost defaults the tally charges listing only, and a free discard shows no cost', () => {
    expect(choose(THREE, { config: TWO_COST_CONFIG }).replace(/<[^>]+>/g, '')).toContain('Selling 3, discarding 2, costs $0.30');
    const none = choose({}, { config: TWO_COST_CONFIG }).replace(/<[^>]+>/g, '');
    expect(none).toContain('Selling 0, discarding 5');
    expect(none).not.toContain('costs $0.00');
  });

  it('keeps the tour targets on the screen, and no note target', () => {
    const out = choose(THREE);
    expect(out).not.toContain('mk-note');
    for (const t of ['mk-jokes', 'mk-title', 'mk-release', 'mk-desk']) {
      expect(out).toContain(`data-tour="${t}"`);
    }
  });

  it('asks for a market title on selected cards only, and never for a Topic', () => {
    const out = choose(THREE);
    expect(out).not.toContain('<select');
    expect(out).not.toContain('aria-label="Topic"');
    expect(out.match(/aria-label="Market title"/g)).toHaveLength(3);
    expect(cards(out)[3]).not.toContain('Market title');
  });

  it('shows the title counter and the header line, and no note box', () => {
    const out = choose(THREE);
    expect(out).toContain('0/120');
    expect(out).toContain('16/120');
    expect(out.replace(/<[^>]+>/g, '')).toContain('Choose what to sell. Every joke you sell needs a title. The rest are discarded.');
    expect(out).toContain('Back to splitting');
    expect(out).not.toContain('Note to your Joke Maker');
    expect(out).not.toContain('<textarea');
    expect(out).not.toContain('/500');
  });

  const releaseButton = (out: string) =>
    out.match(/<button[^>]*data-tour="mk-release"[^>]*>(?:(?!<\/button>).)*<\/button>/s)?.[0] ?? '';

  it('keeps Publish to market disabled until every selected joke has a title', () => {
    const incomplete = releaseButton(choose(THREE));
    expect(incomplete).toContain('Publish to market');
    expect(incomplete).toMatch(/\sdisabled=""/);
    const ready = releaseButton(choose({
      mkSelectedIds: [101], mkTitles: { 101: 'The Self-Starter' },
    }));
    expect(ready).toContain('Publish to market');
    expect(ready).not.toMatch(/\sdisabled=""/);
  });

  it('Round 1 with nothing selected: disabled Release, tally of zero sold', () => {
    const out = choose({});
    expect(releaseButton(out)).toMatch(/\sdisabled=""/);
    expect(out.replace(/<[^>]+>/g, '')).toContain('Selling 0, discarding 5, costs $0.05');
  });

  it('Round 2 with nothing selected keeps the Discard batch path', () => {
    const out = choose({}, { config: { ...TEST_CONFIG, round: 2 } });
    const button = releaseButton(out);
    expect(button).toContain('Discard batch · 5 jokes');
    expect(button).not.toMatch(/\sdisabled=""/);
  });
});
