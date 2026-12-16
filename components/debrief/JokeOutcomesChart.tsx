/* "What happened to every joke": one stacked bar per round for the whole class, from the
   instructors' sketch. Green (sold) sits at the bottom, orange (published, never sold) on it,
   grey (wasted) on top. Both bars share one scale, so a round that made fewer jokes is shorter.
   The key beside each bar is in the bar's order and prints every number, so nothing is read
   from colour alone. Numbers come from services/debriefStory.ts. */
import React from 'react';
import { Card } from '../ui';
import { outcomeLine, pctOf, type JokeOutcomes } from '../../services/debriefStory';
import { LEAN_CHARTS_UNAVAILABLE_TEXT, LEAN_CHART_COLORS, NO_BATCHES_TEXT } from '../../services/leanCharts';
import { ChartNotice } from '../leanCharts/chartParts';

const BAR_H = 240;

interface Part { label: string; count: number; color: string }

/** Top to bottom, as drawn. */
const partsOf = (o: JokeOutcomes): Part[] => [
  ...(o.ended ? [] : [{ label: 'Still with Marketing', count: o.withMarketing, color: 'var(--rule)' }]),
  { label: o.ended ? 'Wasted, never published' : 'Discarded by Marketing', count: o.wasted, color: LEAN_CHART_COLORS.discarded },
  { label: o.ended ? 'Published, never sold' : 'Published, not sold yet', count: o.neverSold, color: LEAN_CHART_COLORS.unsold },
  { label: 'Published, sold', count: o.sold, color: LEAN_CHART_COLORS.sold },
];

const RoundBar: React.FC<{ o: JokeOutcomes; max: number }> = ({ o, max }) => {
  const parts = partsOf(o);
  const drawn = parts.filter(p => p.count > 0);
  return (
    <figure className="m-0 min-w-0 max-w-[560px] flex-1 basis-[300px]" aria-label={outcomeLine(o)}>
      <figcaption className="mb-2 text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
        Round {o.round} <span className="font-normal" style={{ color: 'var(--ink-3)' }}>{o.made} {o.made === 1 ? 'joke' : 'jokes'} made{o.ended ? '' : ' so far'}</span>
      </figcaption>
      <div className="flex items-end gap-5">
        <div className="flex w-[72px] shrink-0 flex-col justify-end gap-[2px]" style={{ height: BAR_H, borderBottom: '1px solid var(--rule-2)' }}>
          {drawn.map((p, i) => (
            <span
              key={p.label}
              className="block w-full shrink-0"
              title={`Round ${o.round}, ${p.label}: ${p.count} of ${o.made} (${pctOf(p.count, o.made)}%)`}
              style={{
                height: Math.max(2, (p.count / max) * (BAR_H - 8)),
                background: p.color,
                borderRadius: i === 0 ? '4px 4px 0 0' : undefined,
              }}
            />
          ))}
        </div>
        <table className="min-w-0 flex-1 border-collapse text-[13.5px]" style={{ color: 'var(--ink-2)' }}>
          <tbody>
            {parts.map(p => (
              <tr key={p.label}>
                <td className="py-1 pr-2 align-baseline">
                  <span aria-hidden="true" className="mr-2 inline-block h-[10px] w-[10px] rounded-[2px]" style={{ background: p.color }} />
                  {p.label}
                </td>
                <td className="whitespace-nowrap py-1 pl-2 text-right align-baseline font-mono tabular-nums" style={{ color: 'var(--ink)' }}>
                  <b className="text-[15px] font-semibold">{p.count}</b>
                </td>
                <td className="w-[46px] whitespace-nowrap py-1 text-right align-baseline font-mono text-[12.5px] tabular-nums" style={{ color: 'var(--ink-3)' }}>
                  {pctOf(p.count, o.made)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {o.unopenedBatches > 0 && (
        <p className="mt-2 text-[12.5px]" style={{ color: 'var(--ink-3)' }}>
          {`Not counted: ${o.unopenedBatches} ${o.unopenedBatches === 1 ? 'batch' : 'batches'} Marketing ${o.ended ? 'never opened' : 'has not opened yet'}, size unknown.`}
        </p>
      )}
    </figure>
  );
};

export const JokeOutcomesChart: React.FC<{ rounds: ReadonlyArray<JokeOutcomes>; unavailable?: boolean }> = ({ rounds, unavailable = false }) => {
  const max = Math.max(1, ...rounds.map(o => o.made));
  const any = rounds.some(o => o.made > 0 || o.unopenedBatches > 0);
  return (
    <Card title="What happened to every joke" subtitle="The whole class, per round. A joke that sold several times counts once.">
      {unavailable && <ChartNotice text={LEAN_CHARTS_UNAVAILABLE_TEXT} tone="warn" />}
      {!any ? <ChartNotice text={NO_BATCHES_TEXT} /> : (
        <>
          <p className="mb-5 text-[15px]" style={{ color: 'var(--ink)' }}>{rounds.map(outcomeLine).join(' ')}</p>
          <div className="flex flex-wrap gap-x-10 gap-y-6">
            {rounds.map(o => <RoundBar key={o.round} o={o} max={max} />)}
          </div>
        </>
      )}
    </Card>
  );
};
