/* The Instructor's control bar (spec 6b): the Round 1 / Round 2 segmented control,
   where the class is, and the one action that matters now.

   The segments pick the round the leaderboard, charts and debrief SHOW (viewRound).
   They never change the round Start and End act on: that is the round the poll sets
   (config.round), and the action here follows the phase alone. Hook-free on purpose,
   so tests can call it and press its buttons. */
import React from 'react';
import { BarChart3, Check, Play, Square, Users } from 'lucide-react';
import type { RoundStatus } from '../../types';
import { fmtClock } from '../../services/format';
import { instructorPhase, phaseAction, type InstructorPhase, type PhaseStatuses } from '../../services/instructorPhase';

export type ControlBarProps = {
  statuses: PhaseStatuses;
  viewRound: 1 | 2;
  onViewRound: (round: 1 | 2) => void;
  /** Used only when customersPerMinutePerTeam is 0 (the older arrival-window rule). */
  arrivalWindowSeconds: number;
  /** Customers per team arriving each minute until the round is ended; 0 = the arrival window. */
  customersPerMinutePerTeam?: number;
  /** Teams with at least one player seated. */
  teamsPlaying: number;
  /** Pairs on a team, pairs still in the lobby, and seated pairs done with the walkthrough. */
  seatedPairs: number;
  waitingPairs: number;
  walkthroughDone: number;
  /** The practice before Round 1: not used yet, running with time left, or over. */
  practice: 'unused' | 'running' | 'over';
  practiceLeft: number;
  onStartPractice: () => void;
  onEndPractice: () => void;
  showTeammates: boolean;
  onShowTeammates: (show: boolean) => void;
  /** Opens the Start confirm; the parent starts the round on yes. */
  onStart: () => void;
  /** A start request is in flight: both starts are locked so a second click cannot send another. */
  starting?: boolean;
  /** Opens the End Round confirm; the parent ends the round on yes. */
  onEnd: () => void;
  onOpenDebrief: () => void;
};

const segmentStatus = (s: RoundStatus | null) => (s === 'ACTIVE' ? 'running' : s === 'ENDED' ? 'ended' : 'not started');

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What the room is doing, for the sentence beside the buttons. */
interface Room {
  teamsPlaying: number;
  /** Pairs signed in: seated, and still waiting for a team. */
  seatedPairs: number;
  waitingPairs: number;
  walkthroughDone: number;
}

/** Before Round 1: who is here, whether they are on teams, and how far the walkthrough is. */
function lobbyText({ teamsPlaying, seatedPairs, waitingPairs, walkthroughDone }: Room, practiceOver: boolean): [string, string] {
  if (teamsPlaying === 0) {
    return waitingPairs === 0
      ? ['Waiting for students', 'Pairs appear in Teams as they sign in.']
      : ['Teams not assigned yet', `${plural(waitingPairs, 'pair', 'pairs')} signed in. Assign teams in the Teams tab to begin.`];
  }
  const left = waitingPairs > 0 ? ` ${plural(waitingPairs, 'pair is', 'pairs are')} not on a team yet.` : '';
  const done = walkthroughDone >= seatedPairs;
  const progress = done
    ? `All ${seatedPairs} pairs finished the walkthrough.`
    : `Students are in the walkthrough: ${walkthroughDone} of ${seatedPairs} pairs done.`;
  if (practiceOver) return ['Practice is over', `Start Round 1 when the room is ready.${done ? '' : ` ${progress}`}${left}`];
  return [done ? 'Ready to start' : 'Teams assigned', `${progress}${left}`];
}

function phaseText(
  phase: InstructorPhase, arrivalWindowSeconds: number, perMinute: number, room: Room,
  a: { practiceOver: boolean; practiceLeft: number; showTeammates: boolean },
): [string, string] {
  const teams = `${plural(room.teamsPlaying, 'team', 'teams')} playing.`;
  const running = perMinute > 0
    ? `${teams} Customers keep arriving until you end the round.`
    : `${teams} Customers stop arriving at ${fmtClock(arrivalWindowSeconds)}; end the round around then.`;
  switch (phase) {
    case 'lobby': return lobbyText(room, a.practiceOver);
    case 'practice': return ['Practice is running', `${fmtClock(a.practiceLeft)} left. Nothing counts, and it ends on its own.`];
    case 'r1-running': return ['Round 1 is running', running];
    case 'between': return ['Round 1 is over', a.showTeammates
      ? 'Students can see their teammates. Start Round 2 when the room is ready.'
      : 'Show students their teammates so they can sit together. Then start Round 2.'];
    case 'r2-running': return ['Round 2 is running', running];
    case 'over': return ['Class is over', 'Both rounds ended. Open Debrief to compare the rounds.'];
  }
}

const QUIET_BUTTON = 'inline-flex items-center gap-[7px] rounded-[var(--r-md)] px-3.5 py-[9px] text-sm font-medium transition-colors';
/** The secondary start: white with a navy outline, the size of the gold one beside it. */
const OUTLINE =
  'inline-flex items-center gap-2 rounded-[var(--r-md)] border border-[color:var(--navy)] px-[17px] py-[9px] text-[14.5px] font-semibold text-[color:var(--navy)] transition-colors disabled:cursor-not-allowed disabled:border-[color:var(--rule-2)] disabled:text-[color:var(--ink-4)]';
const OUTLINE_BUTTON = `${OUTLINE} bg-[color:var(--sheet)] enabled:hover:bg-[color:var(--navy-tint)]`;
const OUTLINE_BUTTON_ON = `${OUTLINE} bg-[color:var(--navy-tint)]`;

export const ControlBar = ({
  statuses, viewRound, onViewRound, arrivalWindowSeconds, customersPerMinutePerTeam = 0, teamsPlaying,
  seatedPairs, waitingPairs, walkthroughDone, practice, practiceLeft, onStartPractice, onEndPractice,
  showTeammates, onShowTeammates, onStart, starting = false, onEnd, onOpenDebrief,
}: ControlBarProps) => {
  const phase = instructorPhase(statuses, practice === 'running');
  const action = phaseAction(phase);
  const [title, sentence] = phaseText(
    phase, arrivalWindowSeconds, customersPerMinutePerTeam,
    { teamsPlaying, seatedPairs, waitingPairs, walkthroughDone },
    { practiceOver: practice === 'over', practiceLeft, showTeammates },
  );
  const noTeams = teamsPlaying === 0;
  const round2Started = statuses[2] === 'ACTIVE' || statuses[2] === 'ENDED';

  const segment = (round: 1 | 2) => {
    const pressed = viewRound === round;
    const disabled = round === 2 && !round2Started;
    return (
      <button
        key={round}
        type="button"
        aria-pressed={pressed}
        disabled={disabled}
        title={disabled ? 'Round 2 can be viewed once it has started' : undefined}
        onClick={() => onViewRound(round)}
        className="rounded-[7px] px-3.5 py-1.5 text-left text-sm font-medium disabled:cursor-not-allowed"
        style={pressed
          ? { background: 'var(--sheet)', color: 'var(--ink)', boxShadow: '0 1px 2px rgba(20,32,43,.08)' }
          : { color: disabled ? 'var(--ink-4)' : 'var(--ink-3)' }}
      >
        {`Round ${round}`}<small className="block text-[11.5px] font-normal" style={{ color: 'var(--ink-4)' }}>{segmentStatus(statuses[round])}</small>
      </button>
    );
  };

  /* A button with the line under it that says what it does, or why it is off. */
  const captioned = (button: React.ReactElement, caption: string) => (
    <div className="flex flex-col items-center gap-1">
      {button}
      <small className="text-[12px]" style={{ color: 'var(--ink-3)' }}>{caption}</small>
    </div>
  );

  const start = (round: 1 | 2, blocked: boolean) => (
    <button
      type="button"
      onClick={onStart}
      disabled={statuses[round] !== 'CONFIGURED' || starting || blocked}
      className="inline-flex items-center gap-2 rounded-[var(--r-md)] px-[18px] py-2.5 text-[14.5px] font-semibold transition-colors bg-[color:var(--gold)] hover:bg-[color:var(--gold-2)] text-[color:var(--navy)] disabled:cursor-not-allowed disabled:bg-[color:var(--paper-2)] disabled:text-[color:var(--ink-4)]"
    >
      {starting ? `Starting Round ${round}…` : `Start Round ${round}`}
      <Play size={16} aria-hidden="true" />
    </button>
  );

  const end = (round: 1 | 2) => (
    <button
      type="button"
      onClick={onEnd}
      className={`${QUIET_BUTTON} hover:bg-[color:var(--warn-bg)]`}
      style={{ background: 'var(--sheet)', color: 'var(--warn)', border: '1px solid color-mix(in srgb, var(--warn) 35%, var(--sheet))' }}
    >
      <Square size={16} aria-hidden="true" />
      {`End Round ${round}`}
    </button>
  );

  const startRound1 = captioned(start(1, noTeams), noTeams ? 'Assign teams first' : 'The real game');

  return (
    <section
      aria-label="Round control"
      className="flex flex-wrap items-center gap-x-[18px] gap-y-3 px-[18px] py-3.5"
      style={{ background: 'var(--sheet)', border: '1px solid var(--rule)', borderRadius: 'var(--r-3)' }}
    >
      <div role="group" aria-label="Round" className="inline-flex gap-0.5 rounded-[9px] p-[3px]" style={{ background: 'var(--paper)' }}>
        {segment(1)}
        {segment(2)}
      </div>
      <div className="min-w-0 flex-1 basis-72">
        <b className="block text-base font-semibold tracking-[-0.01em]" style={{ color: 'var(--ink)' }}>{title}</b>
        <span className="text-[13.5px] tabular-nums" style={{ color: 'var(--ink-3)' }}>{sentence}</span>
      </div>
      <div className="flex items-start gap-3">
        {action === 'start-r1' && (
          <>
            {practice === 'unused' && captioned(
              <button type="button" onClick={onStartPractice} disabled={noTeams || starting} className={OUTLINE_BUTTON}>
                Start practice
              </button>,
              '5 minutes, nothing counts',
            )}
            {startRound1}
          </>
        )}
        {action === 'end-practice' && (
          <button
            type="button"
            onClick={onEndPractice}
            className={`${QUIET_BUTTON} hover:bg-[color:var(--paper)]`}
            style={{ background: 'var(--sheet)', color: 'var(--ink)', border: '1px solid var(--rule-2)' }}
          >
            <Square size={16} aria-hidden="true" />
            End practice
          </button>
        )}
        {action === 'end-r1' && end(1)}
        {action === 'start-r2' && (
          <>
            {captioned(
              <button
                type="button"
                aria-pressed={showTeammates}
                onClick={() => onShowTeammates(!showTeammates)}
                className={showTeammates ? OUTLINE_BUTTON_ON : OUTLINE_BUTTON}
              >
                {showTeammates ? <Check size={16} aria-hidden="true" /> : <Users size={16} aria-hidden="true" />}
                {showTeammates ? 'Teammates shown' : 'Show teammates'}
              </button>,
              showTeammates ? 'Press again to hide' : 'On every student screen',
            )}
            {captioned(start(2, !showTeammates), showTeammates ? 'Same teams, sitting together' : 'Show teammates first')}
          </>
        )}
        {action === 'end-r2' && end(2)}
        {action === 'debrief' && (
          <button
            type="button"
            onClick={onOpenDebrief}
            className={`${QUIET_BUTTON} hover:bg-[color:var(--paper)]`}
            style={{ background: 'var(--sheet)', color: 'var(--ink)', border: '1px solid var(--rule-2)' }}
          >
            <BarChart3 size={16} aria-hidden="true" />
            Open debrief
          </button>
        )}
      </div>
    </section>
  );
};
