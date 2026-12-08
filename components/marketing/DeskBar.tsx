/* The batch bar of Marketing's desk card: which batch is on the desk and where
   the team is in Split, Choose, Release. No timer: the course asked for none. */
import React from 'react';

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
const STAGES = [['split', 'Split'], ['choose', 'Choose'], ['release', 'Release']] as const;

export type DeskStage = (typeof STAGES)[number][0];

export const DeskBar: React.FC<{
  batchId: number;
  stage: DeskStage;
}> = ({ batchId, stage }) => (
  <div
    className="flex flex-wrap items-center gap-x-4 gap-y-1 pb-3"
    style={{ borderBottom: '1px solid var(--rule)' }}
  >
    <span className="text-sm font-semibold" style={{ fontFamily: MONO, color: 'var(--ink)' }}>
      {`B-${batchId}`}
    </span>
    <span className="ml-auto flex gap-0.5 text-[12.5px]" aria-label="Where you are">
      {STAGES.map(([id, label]) => {
        const current = id === stage;
        return (
          <span
            key={id}
            aria-current={current ? 'step' : undefined}
            className={`rounded-full px-2.5 py-0.5 ${current ? 'font-semibold' : ''}`}
            style={current
              ? { color: 'var(--navy)', background: 'var(--navy-tint)' }
              : { color: 'var(--ink-3)' }}
          >
            {label}
          </span>
        );
      })}
    </span>
  </div>
);
