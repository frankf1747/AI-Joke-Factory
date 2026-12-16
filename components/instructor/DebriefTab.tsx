/* The Instructor's Debrief tab, top to bottom as the discussion runs: what happened to every
   joke, why (per team and over time), what customers wanted, then each team's numbers. Round 1
   shows alone until Round 2 starts. Titles state facts only: a class's results may not match
   the lesson, so the lesson is left to the instructor. */
import React, { useMemo, useState } from 'react';
import { useGame } from '../../context';
import { Button, Card } from '../../components';
import { LeanDebrief } from '../LeanDebrief';
import { JokeOutcomesChart } from '../debrief/JokeOutcomesChart';
import { BarDotChart } from '../debrief/BarDotChart';
import { CustomerReveal } from '../debrief/CustomerReveal';
import { DiscardsChart } from '../leanCharts/DiscardsChart';
import { SaveRunDialog, savableRounds } from './SaveRunDialog';
import { averageWipByRound, jokeOutcomes, neverSoldByRound } from '../../services/debriefStory';
import { NO_RELEASES_TEXT, discardsForInstructor } from '../../services/leanCharts';
import { EMPTY_LEAN_CHARTS_STATE, type LeanChartsState } from '../../services/useLeanCharts';
import type { ApiInstructorStatsResponse } from '../../types';
import type { FeeRates } from '../../services/shownFees';

export interface DebriefTabProps {
  statsR1: ApiInstructorStatsResponse | null;
  statsR2: ApiInstructorStatsResponse | null;
  /** Round 2 is ACTIVE or ENDED. */
  round2Started: boolean;
  /** Each round's own fee amounts (services/roundRates); the selected config when absent. */
  ratesR1?: FeeRates;
  ratesR2?: FeeRates;
  /** For Save run record: which rounds can be saved, and their ids. */
  roundIds: { 1: number | null; 2: number | null };
  roundStatuses: { 1: string | null; 2: string | null };
  /** Which rounds are Lean: only those have the charts. */
  leanRounds?: { 1: boolean; 2: boolean };
  chartsR1?: LeanChartsState;
  chartsR2?: LeanChartsState;
}

export const DebriefTab: React.FC<DebriefTabProps> = ({
  statsR1, statsR2, round2Started, ratesR1, ratesR2, roundIds, roundStatuses,
  leanRounds = { 1: false, 2: false }, chartsR1 = EMPTY_LEAN_CHARTS_STATE, chartsR2 = EMPTY_LEAN_CHARTS_STATE,
}) => {
  const { teamNames, config } = useGame();
  const [saveOpen, setSaveOpen] = useState(false);
  const canSave = savableRounds(roundStatuses).length > 0;
  const rates = { r1: ratesR1 ?? config, r2: ratesR2 ?? config };
  const [r1, r2] = [chartsR1.data, chartsR2.data];
  const ended1 = roundStatuses[1] === 'ENDED';
  const ended2 = roundStatuses[2] === 'ENDED';
  const outcomes = useMemo(
    () => [jokeOutcomes(1, r1, ended1), jokeOutcomes(2, r2, ended2)].filter(o => o != null),
    [r1, r2, ended1, ended2],
  );
  const neverSold = useMemo(() => neverSoldByRound(r1, r2, teamNames), [r1, r2, teamNames]);
  const wip = useMemo(() => averageWipByRound(r1, r2, teamNames), [r1, r2, teamNames]);
  const discards = useMemo(() => discardsForInstructor(r1, r2), [r1, r2]);
  const unavailable = chartsR1.unavailable || chartsR2.unavailable;

  if (!ended1 && roundStatuses[1] !== 'ACTIVE' && !round2Started) {
    return (
      <Card title="Debrief">
        <p className="text-sm" style={{ color: 'var(--ink-2)' }}>Round 1 appears here once it starts, and Round 2 beside it.</p>
      </Card>
    );
  }

  return (
    <>
      {(leanRounds[1] || leanRounds[2]) && (
        <>
          <JokeOutcomesChart rounds={outcomes} unavailable={unavailable} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <BarDotChart
              title="% of jokes published but never sold"
              subtitle={`Per team, highest in Round ${neverSold.barRound} first.`}
              model={neverSold} max={100} emptyText={NO_RELEASES_TEXT} unavailable={unavailable}
            />
            <BarDotChart
              title="Work-in-process inventory"
              subtitle={`Jokes waiting for Marketing, averaged over the round. Most in Round ${wip.barRound} first.`}
              model={wip} unavailable={unavailable}
            />
            <DiscardsChart model={discards} unavailable={unavailable} className="lg:col-span-2" />
          </div>
        </>
      )}

      {/* Not before the class is over: between the rounds this tab may be on the projector. */}
      {ended1 && ended2 && <CustomerReveal roundIds={roundIds} teamNames={teamNames} />}

      <Card
        title="Round 1 vs Round 2"
        subtitle="Same rules and costs in both rounds, per team. Sorted by Round 2 profit."
        action={
          <Button variant="secondary" disabled={!canSave} title={canSave ? undefined : 'End Round 1 first'} onClick={() => setSaveOpen(true)}>
            Save run record
          </Button>
        }
      >
        <LeanDebrief r1={statsR1} r2={statsR2} round2Started={round2Started} teamNames={teamNames} rates={rates} />
        <SaveRunDialog
          open={saveOpen} onClose={() => setSaveOpen(false)}
          roundIds={roundIds} roundStatuses={roundStatuses}
          statsR1={statsR1} statsR2={statsR2}
          ratesR1={rates.r1} ratesR2={rates.r2} teamNames={teamNames}
        />
      </Card>
    </>
  );
};
