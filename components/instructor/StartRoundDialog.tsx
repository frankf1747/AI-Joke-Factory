/* The confirm before either round starts. Starting a round cannot be undone without
   resetting the whole game, so one click never does it. */
import React from 'react';
import { Button, Modal } from '../../components';

export interface StartRoundDialogProps {
  /** The round about to start; the dialog is open while `open`. */
  round: 1 | 2;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  /** Seated pairs whose walkthrough is not finished (Round 1). */
  pairsInWalkthrough: number;
  /** Pairs signed in but not on a team. */
  pairsWaiting: number;
  /** This game has had no practice, and Round 1 would rule it out. */
  practiceUnused: boolean;
}

const pairs = (n: number, one: string, many: string) => `${n} ${n === 1 ? `pair ${one}` : `pairs ${many}`}`;

/** The dialog's sentences, for the round and what the room still has open. */
export function startRoundLines(p: Pick<StartRoundDialogProps, 'round' | 'pairsInWalkthrough' | 'pairsWaiting' | 'practiceUnused'>): string[] {
  const lines = p.round === 1
    ? ['This is the real game: every result counts, and only Reset Game can undo it.']
    : ['Students have seen their teammates. Everyone starts again from zero, with a new customer.'];
  if (p.round === 1 && p.pairsInWalkthrough > 0) {
    lines.push(`${pairs(p.pairsInWalkthrough, 'has', 'have')} not finished the walkthrough.`);
  }
  if (p.pairsWaiting > 0) lines.push(`${pairs(p.pairsWaiting, 'is', 'are')} not on a team yet.`);
  if (p.round === 1 && p.practiceUnused) lines.push('Practice is no longer possible once Round 1 starts.');
  return lines;
}

export const StartRoundDialog: React.FC<StartRoundDialogProps> = ({
  open, onClose, onConfirm, round, pairsInWalkthrough, pairsWaiting, practiceUnused,
}) => (
  <Modal isOpen={open} onClose={onClose} title={`Start Round ${round}?`}>
    <div className="space-y-4">
      <div className="space-y-2">
        {startRoundLines({ round, pairsInWalkthrough, pairsWaiting, practiceUnused }).map(line => (
          <p key={line} className="text-sm" style={{ color: 'var(--ink-2)' }}>{line}</p>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={onClose} className="w-full">Not yet</Button>
        <Button onClick={onConfirm} className="w-full font-bold">{`Start Round ${round}`}</Button>
      </div>
    </div>
  </Modal>
);
