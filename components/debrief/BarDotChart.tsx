/* One row per team with both rounds on it: a bar for Round 2 and a dot for Round 1 (Round 1 is
   the bar until Round 2 starts). Sorted by the bar. Both figures are printed at the end of the
   row, so nothing is read from colour or position alone. Rows come from services/debriefStory.ts. */
import React from 'react';
import { Card } from '../ui';
import { LEAN_CHARTS_UNAVAILABLE_TEXT, NO_BATCHES_TEXT, roundColor } from '../../services/leanCharts';
import type { TwoRoundModel } from '../../services/debriefStory';
import { ChartLegend, ChartNotice } from '../leanCharts/chartParts';

export interface BarDotChartProps {
  title: string;
  subtitle: string;
  model: TwoRoundModel;
  /** The scale's end; the largest value when absent. */
  max?: number;
  emptyText?: string;
  unavailable?: boolean;
}

const DOT = 11;
const figure = 'w-[44px] text-right font-mono text-[12.5px] tabular-nums';

export const BarDotChart: React.FC<BarDotChartProps> = ({ title, subtitle, model, max, emptyText = NO_BATCHES_TEXT, unavailable = false }) => {
  const { rows, barRound } = model;
  const values = rows.flatMap(r => [r.r1?.value, r.r2?.value]).filter((v): v is number => v != null);
  const top = max ?? Math.max(1, ...values);
  const pct = (v: number) => `${Math.min(100, (v / top) * 100)}%`;
  const both = barRound === 2;
  const barColor = roundColor(barRound);
  return (
    <Card title={title} subtitle={subtitle}>
      {unavailable && <ChartNotice text={LEAN_CHARTS_UNAVAILABLE_TEXT} tone="warn" />}
      {values.length === 0 ? <ChartNotice text={emptyText} /> : (
        <div>
          <div className="mb-1 flex items-center gap-2.5 text-[12px]" style={{ color: 'var(--ink-3)' }}>
            <span className="flex-1" />
            {both && <span className="w-[44px] text-right">R1</span>}
            <span className="w-[44px] text-right">{both ? 'R2' : 'R1'}</span>
          </div>
          {rows.map(r => {
            const bar = both ? r.r2 : r.r1;
            const dot = both ? r.r1 : null;
            const tip = [r.r1 && `Round 1: ${r.r1.detail}`, r.r2 && `Round 2: ${r.r2.detail}`].filter(Boolean).join('. ');
            return (
              <div key={r.teamId} className="flex h-[25px] items-center gap-2.5 rounded-[4px] hover:bg-[color:var(--paper)]" title={`${r.team}. ${tip || 'Nothing yet'}`}>
                <span className="w-[88px] shrink-0 truncate text-right text-[12.5px]" style={{ color: 'var(--ink-2)' }}>{r.team}</span>
                {/* The padding keeps a dot at 0 or at the end inside the track. */}
                <span className="min-w-0 flex-1" style={{ paddingRight: DOT / 2 }}>
                  <span className="relative block h-[13px]" style={{ borderLeft: '1px solid var(--rule-2)' }}>
                    {bar && bar.value > 0 && (
                      <i data-mark="bar" className="absolute inset-y-0 left-0 block rounded-r-[4px]" style={{ width: pct(bar.value), minWidth: 2, background: barColor }} />
                    )}
                    {dot && (
                      <b
                        data-mark="dot"
                        className="absolute top-1/2 block rounded-full"
                        style={{
                          left: pct(dot.value), width: DOT, height: DOT, transform: 'translate(-50%, -50%)',
                          background: 'var(--sheet)', border: '2.5px solid var(--ink-3)', boxShadow: '0 0 0 1.5px var(--sheet)',
                        }}
                      />
                    )}
                  </span>
                </span>
                {both && <span className={figure} style={{ color: 'var(--ink-3)' }}>{r.r1?.text ?? '–'}</span>}
                <span className={`${figure} font-semibold`} style={{ color: 'var(--ink)' }}>{bar?.text ?? '–'}</span>
              </div>
            );
          })}
        </div>
      )}
      <ChartLegend
        items={both
          ? [{ label: 'Round 2', color: barColor, kind: 'square' }, { label: 'Round 1', color: 'var(--ink-3)', kind: 'circle', hollow: true }]
          : [{ label: 'Round 1', color: barColor, kind: 'square' }]}
      />
    </Card>
  );
};
