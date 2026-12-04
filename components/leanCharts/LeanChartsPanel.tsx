/* The instructor's four lean charts in a 2 × 2 grid on the Live tab (spec 6b).
   The round in view (the control bar's round, resolved in views/Instructor.tsx)
   sets charts 1 and 2; charts 3 and 4 always overlay both rounds. Every team is
   on every chart, so there is no team picker. A Classic round shows a one-line
   notice instead. */
import React, { useMemo } from 'react';
import type { LeanChartsState } from '../../services/useLeanCharts';
import { CLASSIC_CHARTS_TEXT, cyclesForInstructor, discardsForInstructor } from '../../services/leanCharts';
import { NeverSoldChart } from './NeverSoldChart';
import { WipInventoryChart } from './WipInventoryChart';
import { DiscardsChart } from './DiscardsChart';
import { LearningCyclesChart } from './LearningCyclesChart';
import { ChartNotice } from './chartParts';

export interface LeanChartsPanelProps {
  /** The round in view has lean charts; false shows only the Classic notice. */
  lean: boolean;
  round: 1 | 2;
  r1: LeanChartsState;
  r2: LeanChartsState;
  /** The instructor's renames, keyed by team id (the leaderboard's map). */
  teamNames: Record<string, string>;
  /** Customers arrive until the round is ended, so no batch is cut off by an arrival window. */
  steady?: boolean;
}

export const LeanChartsPanel: React.FC<LeanChartsPanelProps> = ({ lean, round, r1, r2, teamNames, steady = false }) => {
  const selected = round === 1 ? r1 : r2;
  const discards = useMemo(() => discardsForInstructor(r1.data, r2.data), [r1.data, r2.data]);
  const cycles = useMemo(() => cyclesForInstructor(r1.data, r2.data, steady), [r1.data, r2.data, steady]);
  if (!lean) return <ChartNotice text={CLASSIC_CHARTS_TEXT} />;
  const eitherUnavailable = r1.unavailable || r2.unavailable;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <NeverSoldChart data={selected.data} teamNames={teamNames} unavailable={selected.unavailable} />
      <WipInventoryChart data={selected.data} teamNames={teamNames} unavailable={selected.unavailable} />
      <DiscardsChart model={discards} unavailable={eitherUnavailable} />
      <LearningCyclesChart model={cycles} unavailable={eitherUnavailable} />
    </div>
  );
};

export default LeanChartsPanel;
