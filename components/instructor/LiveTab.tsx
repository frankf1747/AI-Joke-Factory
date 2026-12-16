/* The Instructor's Live tab (spec 6b): what matters while a round runs. The class totals, the
   leaderboard, the jokes waiting for Marketing right now and the live market. The plots that
   compare the rounds are in Debrief. The screen keeps the polling (context,
   useLeanCharts), the stats rows, the sort and the rank moves, so switching tabs
   neither stops nor repeats a fetch and a rank change seen on another tab still
   tags its row. */
import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2 } from 'lucide-react';
import { useGame } from '../../context';
import { Card } from '../../components';
import { WipInventoryChart } from '../leanCharts/WipInventoryChart';
import { ChartNotice } from '../leanCharts/chartParts';
import type { LeanChartsState } from '../../services/useLeanCharts';
import { CLASSIC_CHARTS_TEXT, type LeanChartsPanelState } from '../../services/leanCharts';
import { classTotals, type LeaderboardRow } from '../../services/classTotals';
import { boardRows, nextBoardSort, type BoardRanks, type BoardSort } from '../../services/liveBoard';
import { shownFees, type FeeRates } from '../../services/shownFees';
import { ClassTotalsRow, LeaderboardTable, PresentBoard, QUIET_BUTTON, QUIET_BUTTON_STYLE } from './LiveBoard';
import { LiveMarket } from './LiveMarket';
import { practiceRunning } from '../../services/practice';

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

export interface LiveTabProps {
  viewRound: 1 | 2;
  /** The stats rows of the round in view. */
  leaderboard: LeaderboardRow[];
  /** The round in view is Lean: costs and never sold show. */
  boardLean: boolean;
  boardSort: BoardSort;
  setBoardSort: Setter<BoardSort>;
  /** The rank tags; omitted while they still belong to another round. */
  boardRanks?: BoardRanks;
  /** The current round has started, so its market is open. */
  marketOpen: boolean;
  /** The charts, the Classic notice, or nothing (a transient 409 in a Lean round). */
  leanPanel: LeanChartsPanelState;
  /** The charts of the round in view. */
  leanCharts: LeanChartsState;
  /** The round in view's own fee amounts (services/roundRates); the selected config when absent. */
  rates?: FeeRates;
}

export const LiveTab: React.FC<LiveTabProps> = ({
  viewRound, leaderboard, boardLean, boardSort, setBoardSort, boardRanks, marketOpen,
  leanPanel, leanCharts, rates,
}) => {
  const { teamNames, marketItems, config, practice } = useGame();
  // The round in view is priced from its own stored fees, so its Fees match the backend's profit;
  // only charged fees show.
  const roundRates = rates ?? config;
  const { costOfPublishing, costOfDiscard } = roundRates;
  const shown = shownFees(roundRates);
  const rows = useMemo(
    () => boardRows(leaderboard, teamNames, { costOfPublishing, costOfDiscard }),
    [leaderboard, teamNames, costOfPublishing, costOfDiscard],
  );
  const totals = useMemo(
    () => classTotals(leaderboard, boardLean, { costOfPublishing, costOfDiscard }),
    [leaderboard, boardLean, costOfPublishing, costOfDiscard],
  );
  const [presenting, setPresenting] = useState(false);
  const presentRef = useRef<HTMLButtonElement>(null);
  const closePresent = React.useCallback(() => {
    setPresenting(false);
    presentRef.current?.focus();
  }, []);
  if (practiceRunning(practice)) {
    return (
      <Card title="Practice is running">
        <p className="text-sm" style={{ color: 'var(--ink-2)' }}>Its results are not kept, so there is nothing to show here. This tab fills in once Round 1 starts.</p>
      </Card>
    );
  }
  return (
    <>
      <ClassTotalsRow totals={totals} shown={shown} />

      <Card
        title={`Leaderboard, Round ${viewRound}`}
        subtitle="Ranked by profit. Click a column to sort."
        action={
          <button ref={presentRef} type="button" onClick={() => setPresenting(true)} className={QUIET_BUTTON} style={QUIET_BUTTON_STYLE}>
            <Maximize2 size={16} aria-hidden="true" />
            Present
          </button>
        }
      >
        <LeaderboardTable
          rows={rows}
          lean={boardLean}
          sort={boardSort}
          onSort={key => setBoardSort(s => nextBoardSort(s, key))}
          ranks={boardRanks}
          shown={shown}
        />
      </Card>
      {/* A portal: out of the tab's spacing and any stacking context, over the header too. */}
      {presenting && createPortal(
        <PresentBoard round={viewRound} rows={rows} lean={boardLean} sort={boardSort} onClose={closePresent} shown={shown} />,
        document.body,
      )}

      {leanPanel === 'classic' && <ChartNotice text={CLASSIC_CHARTS_TEXT} />}
      {leanPanel === 'charts' && (
        <WipInventoryChart data={leanCharts.data} teamNames={teamNames} unavailable={leanCharts.unavailable} />
      )}

      <LiveMarket items={marketItems ?? []} open={marketOpen} teamNames={teamNames} />
    </>
  );
};
