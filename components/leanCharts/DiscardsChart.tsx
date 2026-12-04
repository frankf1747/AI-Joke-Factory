/* Chart 3, "Jokes discarded by Marketing over time" (instructor only). The
   running total of jokes Marketing discarded across the class, against the
   minute of the round: one step line per round (Round 1 grey, Round 2 navy).
   Series come from services/leanCharts.ts discardsForInstructor. */
import React from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '../ui';
import {
  LEAN_CHARTS_UNAVAILABLE_TEXT, fmtMinuteTick, minuteTicks, type DiscardsModel, type DiscardsPoint,
} from '../../services/leanCharts';
import { ChartLegend, ChartNotice, ChartTooltipBox, chartHeight } from './chartParts';

export interface DiscardsChartProps {
  model: DiscardsModel;
  unavailable?: boolean;
  className?: string;
}

const AXIS_TICK = { fontSize: 11.5, fill: 'var(--ink-3)' };

export const DiscardsChart: React.FC<DiscardsChartProps> = ({ model, unavailable = false, className = '' }) => {
  const xTicks = minuteTicks(Math.max(0, ...model.series.flatMap(s => s.points.map(p => p.minute))));
  const yMax = Math.max(1, ...model.series.flatMap(s => s.points.map(p => p.total)));
  return (
    <Card title="Jokes discarded by Marketing over time" subtitle="Running total across the class, per round." className={className}>
      {unavailable && <ChartNotice text={LEAN_CHARTS_UNAVAILABLE_TEXT} tone="warn" />}
      {model.emptyText ? (
        <ChartNotice text={model.emptyText} />
      ) : (
        <div className="w-full" style={{ height: chartHeight(false) }}>
          <ResponsiveContainer>
            <LineChart margin={{ top: 8, right: 12, left: 0, bottom: 12 }}>
              <CartesianGrid stroke="var(--rule)" vertical={false} />
              <XAxis
                type="number" dataKey="minute" domain={[0, xTicks[xTicks.length - 1]]} ticks={xTicks}
                tickFormatter={(v) => fmtMinuteTick(Number(v))} tick={AXIS_TICK}
                label={{ value: 'minutes into the round', position: 'insideBottom', offset: -6, style: AXIS_TICK }}
              />
              <YAxis type="number" dataKey="total" domain={[0, yMax]} allowDecimals={false} width={40} tick={AXIS_TICK} />
              <Tooltip
                content={(props: any) => {
                  const p = props?.active ? (props?.payload?.[0]?.payload as DiscardsPoint | undefined) : undefined;
                  if (!p) return null;
                  return (
                    <ChartTooltipBox
                      title={`Minute ${fmtMinuteTick(Math.round(p.minute * 10) / 10)}`}
                      rows={[{ label: 'Discarded so far', value: String(p.total) }]}
                    />
                  );
                }}
              />
              {model.series.map(s => (
                <Line
                  key={s.key} name={s.name} data={s.points} dataKey="total" type="stepAfter"
                  stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <ChartLegend items={model.series.map(s => ({ label: s.name, color: s.color, kind: 'line' as const }))} />
    </Card>
  );
};

export default DiscardsChart;
