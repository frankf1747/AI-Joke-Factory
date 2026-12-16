/* Chart 1, "% of jokes published but never sold" (instructor only). One bar
   per team, highest share first, on a 0 to 100 % scale, with the count behind
   it ("3 of 8") at the end of the bar and the class's pooled share as a dashed
   line. Teams that have published nothing yet sit at the bottom with a dash.
   Rows come from services/leanCharts.ts neverSoldRows. */
import React from 'react';
import { Card } from '../ui';
import type { LeanChartsResponse } from '../../types/api';
import {
  LEAN_CHART_COLORS, LEAN_CHARTS_UNAVAILABLE_TEXT, NO_RELEASES_TEXT, classNeverSoldShare, neverSoldRows,
} from '../../services/leanCharts';
import { ChartLegend, ChartNotice } from './chartParts';

export interface NeverSoldChartProps {
  data: LeanChartsResponse | null;
  teamNames: Record<string, string>;
  unavailable?: boolean;
  className?: string;
}

const pct = (share: number) => `${Math.round(share * 100)}%`;

export const NeverSoldChart: React.FC<NeverSoldChartProps> = ({ data, teamNames, unavailable = false, className = '' }) => {
  const rows = neverSoldRows(data, teamNames);
  const classShare = classNeverSoldShare(rows);
  return (
    <Card title="% of jokes published but never sold" subtitle="Per team, highest first. Dashed line: the class." className={className}>
      {unavailable && <ChartNotice text={LEAN_CHARTS_UNAVAILABLE_TEXT} tone="warn" />}
      {classShare == null ? (
        <ChartNotice text={NO_RELEASES_TEXT} />
      ) : (
        <div className="space-y-[9px]">
          {rows.map(r => (
            <div key={r.teamId} className="grid grid-cols-[88px_minmax(0,1fr)_84px] items-center gap-2.5">
              <span className="truncate text-right text-[12.5px]" style={{ color: 'var(--ink-3)' }} title={r.team}>{r.team}</span>
              <span className="relative block h-4">
                {r.share != null && r.share > 0 && (
                  <i
                    className="absolute inset-y-0 left-0 block rounded-[3px]"
                    style={{ width: `${r.share * 100}%`, minWidth: 4, background: LEAN_CHART_COLORS.neverSold }}
                    title={`${r.team}: ${r.neverSold} of ${r.released} published jokes never sold`}
                  />
                )}
                <b
                  className="absolute -bottom-1 -top-1 w-0"
                  style={{ left: `${classShare * 100}%`, borderLeft: '1.5px dashed var(--ink-3)' }}
                  title={`Class: ${pct(classShare)}`}
                />
              </span>
              <span className="whitespace-nowrap font-mono text-[12.5px] tabular-nums" style={{ color: 'var(--ink-2)' }}>
                {r.share == null ? '–' : <>{pct(r.share)} <small style={{ color: 'var(--ink-3)' }}>{r.neverSold}/{r.released}</small></>}
              </span>
            </div>
          ))}
        </div>
      )}
      <ChartLegend
        items={[
          { label: 'Published, never sold', color: LEAN_CHART_COLORS.neverSold, kind: 'square' },
          { label: 'Class', color: LEAN_CHART_COLORS.classAverage, kind: 'dashed' },
        ]}
      />
    </Card>
  );
};

export default NeverSoldChart;
