/* The two student tours (spec §4): the Joke Maker's and Marketing's, about a
   minute each. Captions are the spec's copy; every amount in them is read from
   the round (stepsFor fills them in), formatted as the game formats money:
   fmtFee for prices and fees ("$1", "$0.25"), cents for per-minute rates
   ("5¢"). The Joke Maker pays nothing, so its tour names no cost; the only
   round-dependent copy in it is the batch-size step. Marketing's captions name
   only the fees the round charges (an amount above 0): listing and hosting by
   default (docs/superpowers/specs/2026-11-10-two-costs-feedback-bots-design.md §2.2).

   `target` is a data-tour id on the real screen (views/JokeMaker.tsx,
   views/QualityControl.tsx, components/StatTiles.tsx,
   components/CustomerFeedbackCard.tsx); null shows a centred card. */
import { fmtCents, fmtFee, fmtPerMinute } from '../leanMode';
import { shownFees } from '../shownFees';
import {
  batchCount, batchArrives, certify, customersReport, firstSale, minuteLater, openFees, openSentBatch, pick,
  releaseSentBatch, sendBatch, splitOnDesk, giveTitles, typeDraft,
  type DemoStep, type TourRound,
} from './demoScript';
import type { TourRole } from './seen';

export const JOKE_MAKER_STEPS: readonly DemoStep[] = [
  {
    id: 'jm-welcome', target: null,
    title: "You're the Joke Maker.",
    body: "Your team earns money when AI customers buy your jokes. Here's your screen in one minute.",
  },
  {
    id: 'jm-next', target: 'jm-next-step',
    title: 'Your next step.',
    body: "The top of the Production line watches the game and tells you what to do next. Glance at it whenever you're unsure.",
  },
  {
    id: 'jm-write', target: 'jm-draft', durationMs: 7000,
    title: 'Write, then paste.',
    body: 'Write jokes with your AI tool and paste the whole reply here. Marketing splits it into separate jokes.',
    onEnter: typeDraft, typing: 'jmDraft',
  },
  {
    id: 'jm-send', target: 'jm-send',
    title: 'Send a batch.',
    body: 'Tick the box and press Send to Marketing. Each send is one batch.',
    onEnter: certify, beats: [{ atMs: 3000, apply: sendBatch }],
  },
  {
    id: 'jm-batch-size', target: 'jm-batch-rule',
    title: 'Batch size.',
    body: ({ roundNumber, round1BatchSize, round2BatchLimit }) => {
      const exact = batchCount(round1BatchSize, 5);
      return roundNumber === 1
        ? `In Round 1, every batch is exactly ${exact} jokes. Ask your AI tool for ${exact} at a time.`
        : `In Round 2 you choose the size, 1 to ${batchCount(round2BatchLimit, 10)} jokes per batch. Smaller batches reach customers and come back with feedback sooner.`;
    },
  },
  {
    id: 'jm-value-stream', target: 'jm-value-stream', durationMs: 8000,
    title: 'Follow your batches.',
    body: 'Each row is a batch and each square is a joke. Outline means with Marketing, green is sold, amber is waiting for a buyer, and grey was not published. Open a row to see each joke.',
    beats: [
      { atMs: 2000, apply: releaseSentBatch }, { atMs: 4000, apply: firstSale },
      { atMs: 5000, apply: openSentBatch },
    ],
  },
  {
    id: 'jm-scoreboard', target: 'jm-stats', durationMs: 9000,
    title: 'Your scoreboard.',
    body: 'Team rank, by profit, is your place among all teams. "Found a buyer" counts the jokes that have sold, so you can see which batches worked.',
  },
  {
    id: 'jm-customers', target: null, durationMs: 9000,
    title: 'How customers buy.',
    body: ({ maxSalesPerJoke }) => `AI customers are picky: they judge every joke on 6 criteria and only buy the ones that fit what they like. They do not all want the same topic.${sellsOut(maxSalesPerJoke, ' Better-aimed jokes beat lots of random ones.', 'so even a hit needs a follow-up.')}`,
  },
  {
    id: 'jm-goal', target: null, finishLabel: 'Start',
    title: 'Your goal.',
    body: 'Keep the line moving, learn from each batch, and improve the next one.',
  },
];

export const MARKETING_STEPS: readonly DemoStep[] = [
  {
    id: 'mk-welcome', target: null,
    title: "You're Marketing.",
    body: ({ fees }) => (shownFees(fees).listing
      ? `You decide which jokes go to market. Publishing a joke costs ${fmtFee(fees.costOfPublishing)}, and each sale earns ${fmtFee(fees.marketPrice)}.`
      : `You decide which jokes go to market. Each sale earns ${fmtFee(fees.marketPrice)}.`),
  },
  {
    id: 'mk-arrives', target: 'mk-desk',
    title: 'A batch arrives.',
    body: "Your Joke Maker's batch lands on your desk, and the batches behind it wait in the queue on the left. Cut it into separate jokes: click between two jokes and press Enter.",
    onEnter: batchArrives, beats: [{ atMs: 3000, apply: splitOnDesk }],
  },
  {
    id: 'mk-pick', target: 'mk-jokes', durationMs: 9000,
    title: 'Pick the winners, quickly.',
    body: ({ fees }) => `Tick the jokes customers will buy and leave the rest to be discarded${shownFees(fees).discard ? ` (discarding costs ${fmtFee(fees.costOfDiscard)})` : ''}. Don't be too strict: customers can only buy what's on the shelf.`,
    onEnter: pick(0), beats: [{ atMs: 1500, apply: pick(1) }, { atMs: 3000, apply: pick(2) }],
  },
  {
    id: 'mk-title', target: 'mk-title',
    title: 'Give each joke a title.',
    body: 'Write a title for each joke you sell. A good title helps it sell. The customer works out the topic from the joke itself.',
    onEnter: giveTitles, typing: 'mkTitle',
  },
  {
    id: 'mk-release', target: 'mk-release', durationMs: 5000,
    title: 'Publish.',
    body: ({ maxSalesPerJoke }) => `Publish to market puts the jokes you ticked on the market, where customers start buying. The tally beside it shows what it costs.${sellsOut(maxSalesPerJoke, '', 'and publishing the same joke again does not restart the count.')}`,
  },
  {
    id: 'mk-scoreboard', target: 'mk-stats',
    title: 'Your scoreboard.',
    body: 'Your team rank, by profit, sits beside your balance (your starting money plus profit) and sales. "Found a buyer" shows how many of your published jokes have sold so far.',
    onEnter: releaseSentBatch, beats: [{ atMs: 3000, apply: firstSale }],
  },
  {
    id: 'mk-fees', target: 'mk-more', durationMs: 9000,
    title: 'Costs add up.',
    body: ({ fees }) => feesCaption(fees),
    onEnter: s => minuteLater(openFees(s)),
  },
  {
    id: 'mk-feedback', target: 'mk-feedback', durationMs: 10000,
    title: 'What customers said.',
    body: 'Every joke you published, with how many times it sold. Each red box is a criterion customers did not like, showing the level the joke got, so you can see why it did not sell. Green boxes are the criteria they liked; a green Topic means some customers want it. Hover or tap a box for what it means, or a title to read the joke.',
    onEnter: customersReport,
  },
  {
    id: 'mk-goal', target: null, finishLabel: 'Start',
    title: 'Your goal.',
    body: 'Publish the jokes that will sell, read what customers said, and choose better with every batch.',
  },
];

/** " Each joke sells out after 20 sales, {rest}", or `without` in a round with no limit. */
const sellsOut = (max: number | undefined, without: string, rest: string): string =>
  (max ? ` Each joke sells out after ${max} ${max === 1 ? 'sale' : 'sales'}, ${rest}` : without);

/**
 * Marketing's costs step: the publishing cost and hosting ("Every joke you publish
 * costs $0.25, plus 5¢ a minute while it sits unsold. Publish jokes that will
 * sell."), then shipping and storage only in a round that still charges them.
 * A cost that is 0 is never named.
 */
export function feesCaption(fees: TourRound['fees']): string {
  const shown = shownFees(fees);
  const list = fmtFee(fees.costOfPublishing);
  const host = `${fmtCents(fees.hostingFeePerJokeMinute)} a minute while it sits unsold`;
  const parts: string[] = [];
  if (shown.listing && shown.hosting) parts.push(`Every joke you publish costs ${list}, plus ${host}.`);
  else if (shown.listing) parts.push(`Every joke you publish costs ${list}.`);
  else if (shown.hosting) parts.push(`Every joke you publish costs ${host}.`);
  if (shown.shipping) parts.push('Every batch pays shipping.');
  if (shown.storage) parts.push(`A batch waiting on your desk pays storage (${fmtPerMinute(fees.storageFeePerJokeMinute)}).`);
  parts.push('Publish jokes that will sell.');
  return parts.join(' ');
}

/** A step's caption, with the round's amounts filled in. */
export function captionText(step: Pick<DemoStep, 'body'>, round: TourRound): string {
  return typeof step.body === 'function' ? step.body(round) : step.body;
}

/** The role's tour for this round, every caption filled in from the round. */
export function stepsFor(role: TourRole, round: TourRound): DemoStep[] {
  const all = role === 'JOKE_MAKER' ? JOKE_MAKER_STEPS : MARKETING_STEPS;
  return all.map(step => ({ ...step, body: captionText(step, round) }));
}
