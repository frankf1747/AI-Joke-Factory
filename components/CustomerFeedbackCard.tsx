/* Marketing's "Customer feedback" card and the "What customers judge" list
   below it (views/QualityControl.tsx).

   Every joke the team published, newest first, in a list that scrolls. Each
   joke shows its title (hover or focus it for the full joke) and, top right,
   how many times it sold. Every published joke, sold or not, then shows one
   box per criterion. A missed one is red with a thumbs down and the joke's
   own level on it (Humor Style "Pun"): that is why it did not sell, or did
   not sell more. A landed one is green with a thumbs up and the criterion's
   name only, no level, so the card does not spell out the ideal. Hover or
   focus a box for what the criterion means and its levels. A joke the
   customers have not judged yet shows no boxes.

   "What customers judge" is the six labels; each one's hover holds the same
   definition and levels.

   Imports nothing from the components barrel: the barrel pulls in context,
   and context reaches back into components. */
import React from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { Card } from './ui';
import { HoverTip } from './HoverTip';
import { DIMENSION_GUIDE, guideFor, levelText, levelsText, type DimensionGuide } from '../config/dimensionGuide';
import { severalJokesNote, type FeedbackLevel, type FeedbackRow } from '../views/feedback';

export const CUSTOMER_FEEDBACK_TITLE = 'Customer feedback';

/** The top-right count: "Not sold yet", "Sold once", "Sold 3 times", "Sold out, 20 sales". */
export function soldText(n: number, soldOut = false): string {
  if (soldOut) return n <= 0 ? 'Sold out' : `Sold out, ${n} ${n === 1 ? 'sale' : 'sales'}`;
  if (n <= 0) return 'Not sold yet';
  return n === 1 ? 'Sold once' : `Sold ${n} times`;
}

/** A criterion's levels in its hover text. Levels with a gloss are a bullet list, one
    level per line ("Pun: a word with two meanings or sounds"); levels that are bare
    names (the fifteen topics) stay on one line, where a list would only add height. */
export const GuideLevels: React.FC<{ guide: DimensionGuide }> = ({ guide }) =>
  guide.levels.some(l => l.gloss) ? (
    <>
      <span className="mt-1.5 block opacity-80">Levels:</span>
      <ul className="m-0 mt-0.5 list-disc space-y-0.5 pl-4">
        {guide.levels.map(l => (
          <li key={l.name}>
            <span className="font-semibold">{l.name}</span>
            {l.gloss && <span className="opacity-80">{`: ${l.gloss}`}</span>}
          </li>
        ))}
      </ul>
    </>
  ) : (
    <span className="mt-1.5 block opacity-80">{`Levels: ${levelsText(guide)}.`}</span>
  );

/** The hover text of a criterion: what it means, its levels and, in a box, this joke's level. */
export const GuideTip: React.FC<{ guide: DimensionGuide; level?: FeedbackLevel }> = ({ guide, level }) => (
  <>
    <span className="block font-semibold">{guide.label}</span>
    <span className="mt-0.5 block">{guide.definition}</span>
    <GuideLevels guide={guide} />
    {level && (
      <span className="mt-1.5 block font-semibold">
        {level.landed ? 'Customers liked this joke on it.' : `This joke: ${levelText(level.id, level.category)}. Customers did not like it.`}
      </span>
    )}
  </>
);

/** One criterion of a published joke: the label with the thumb at the right. A missed one
    also shows the joke's level below, across the box's full width (a long level such as
    "Self-deprecating" needs it); a landed one shows the label only. */
export const LevelBox: React.FC<{ level: FeedbackLevel }> = ({ level }) => {
  const guide = guideFor(level.id);
  const Thumb = level.landed ? ThumbsUp : ThumbsDown;
  const body = (
    <>
      <span className="flex items-center justify-between gap-1.5">
        <span className="min-w-0 truncate text-[11px] leading-tight opacity-80">{level.label}</span>
        <Thumb size={14} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
      </span>
      {!level.landed && (
        <span className="mt-0.5 block break-words text-[12.5px] font-semibold leading-tight">{levelText(level.id, level.category)}</span>
      )}
      <span className="sr-only">{level.landed ? 'landed' : 'missed'}</span>
    </>
  );
  const className = 'cursor-default rounded-md px-2 py-1.5';
  const style: React.CSSProperties = level.landed
    ? { background: 'var(--landed-bg)', color: 'var(--landed)' }
    : { background: 'var(--missed-bg)', color: 'var(--missed)' };
  return guide ? (
    // Not a tab stop: six per joke would bury the keyboard in a long list. The same
    // definitions are tab stops under "What customers judge", and a screen reader
    // reads this box's tip through aria-describedby.
    <HoverTip as="li" focusable={false} tip={<GuideTip guide={guide} level={level} />} className={className} style={style}>
      {body}
    </HoverTip>
  ) : (
    <li className={className} style={style}>{body}</li>
  );
};

/** Why a joke is sold out below the limit: the team published its text more than once. */
export const copiesNote = (maxSales: number): string =>
  `You published this joke more than once. Its copies share one limit of ${maxSales} sales.`;

/** One published joke: title, sale count, and a box per criterion (red with the level when missed, green when landed). */
export const FeedbackItem: React.FC<{ row: FeedbackRow; maxSales?: number }> = ({ row, maxSales = 0 }) => {
  const title = row.joke_title || 'Untitled joke';
  const sold = row.sold_count > 0;
  return (
    <article className="py-3 mk-fade-in" data-feedback-joke={row.joke_id}>
      <div className="flex items-start justify-between gap-3">
        {row.joke_text ? (
          <HoverTip
            tip={<span className="joke-font block text-[14px] leading-normal">{row.joke_text}</span>}
            width={340}
            className="min-w-0 cursor-default break-words text-[14.5px] font-semibold leading-snug underline decoration-dotted decoration-[color:var(--rule-2)] underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--navy)]"
            style={{ color: 'var(--ink)' }}
          >
            {title}
          </HoverTip>
        ) : (
          <span className="min-w-0 break-words text-[14.5px] font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
            {title}
          </span>
        )}
        <span
          className="shrink-0 whitespace-nowrap rounded-full px-2 py-px text-xs font-medium tabular-nums"
          style={sold
            ? { color: 'var(--selling)', background: 'var(--selling-bg)' }
            : { color: 'var(--ink-3)', background: 'var(--paper)' }}
        >
          {soldText(row.sold_count, row.sold_out)}
        </span>
      </div>
      {row.joke_count != null && row.joke_count > 1 && (
        <p className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--warn)' }}>{severalJokesNote(row.joke_count)}</p>
      )}
      {row.sold_out && row.sold_count < maxSales && (
        <p className="mt-1.5 text-[13px]" style={{ color: 'var(--ink-2)' }}>{copiesNote(maxSales)}</p>
      )}
      {row.levels.length > 0 && (
        <ul
          className="mt-2 grid items-start gap-1.5 [grid-template-columns:repeat(auto-fill,minmax(112px,1fr))]"
          aria-label={`What customers thought of ${title}`}
        >
          {row.levels.map(l => <LevelBox key={l.id} level={l} />)}
        </ul>
      )}
    </article>
  );
};

const subtitle = (n: number, maxSales: number) =>
  `${n} published ${n === 1 ? 'joke' : 'jokes'}, newest first. ${maxSales > 0 ? `A joke sells out after ${maxSales} ${maxSales === 1 ? 'sale' : 'sales'}. ` : ''}Hover or tap a title to read the joke.`;

export const CustomerFeedbackCard: React.FC<{
  rows: FeedbackRow[];
  /** The round's most sales per joke; 0 = no limit, and the card does not mention one. */
  maxSales?: number;
}> = ({ rows, maxSales = 0 }) => (
  <Card
    tour="mk-feedback"
    title={CUSTOMER_FEEDBACK_TITLE}
    subtitle={rows.length === 0 ? undefined : subtitle(rows.length, maxSales)}
  >
    {rows.length === 0 ? (
      <p className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>
        No feedback yet. Publish jokes to start uncovering the target.
      </p>
    ) : (
      <div className="max-h-[560px] overflow-y-auto pr-1 [&>*+*]:border-t [&>*+*]:border-[color:var(--rule)]">
        {rows.map(r => <FeedbackItem key={r.joke_id} row={r} maxSales={maxSales} />)}
      </div>
    )}
  </Card>
);

/** The six criteria by label; hover or focus one for its definition and levels. */
export const WhatCustomersJudge: React.FC = () => (
  <Card title="What customers judge" tour="mk-criteria">
    <ul className="flex flex-wrap gap-1.5">
      {DIMENSION_GUIDE.map(g => (
        <HoverTip
          key={g.id}
          as="li"
          tip={<GuideTip guide={g} />}
          className="cursor-help rounded-full px-2.5 py-0.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--navy)]"
          style={{ background: 'var(--paper)', color: 'var(--ink-2)', border: '1px solid var(--rule)' }}
        >
          {g.label}
        </HoverTip>
      ))}
    </ul>
  </Card>
);

export default CustomerFeedbackCard;
