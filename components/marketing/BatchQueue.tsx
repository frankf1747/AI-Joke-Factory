/* The batches waiting behind the one on Marketing's desk, drawn as small
   numbered rectangles to the left of it, next up at the top. Nothing to click:
   a batch becomes workable when it reaches the desk. With none waiting, one
   empty dashed slot keeps the column (and the desk beside it) from jumping. */
import React from 'react';

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
/** Shown in full; the rest fold into "+N". */
export const QUEUE_SHOWN = 8;

export const BatchQueue: React.FC<{ batchIds: readonly number[] }> = ({ batchIds }) => {
  const shown = batchIds.slice(0, QUEUE_SHOWN);
  const more = batchIds.length - shown.length;
  return (
    <div data-tour="mk-queue" className="shrink-0 sm:w-[60px]">
      <div className="mb-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-3)' }} aria-hidden="true">Queue</div>
      <ol
        className="m-0 flex list-none flex-wrap gap-1.5 p-0 sm:flex-col sm:flex-nowrap"
        aria-label={batchIds.length === 0
          ? 'No batches waiting'
          : `${batchIds.length} ${batchIds.length === 1 ? 'batch' : 'batches'} waiting: ${batchIds.map(id => `B-${id}`).join(', ')}`}
      >
        {shown.length === 0 ? (
          <li
            aria-hidden="true"
            className="h-[26px] w-[60px]"
            style={{ border: '1px dashed var(--rule-2)', borderRadius: 'var(--r-sm)' }}
          />
        ) : shown.map(id => (
          <li
            key={id}
            aria-hidden="true"
            className="grid h-[26px] w-[60px] select-none place-items-center text-[11.5px] font-semibold"
            style={{
              fontFamily: MONO,
              color: 'var(--ink-2)',
              background: 'var(--paper)',
              border: '1px solid var(--rule-2)',
              borderRadius: 'var(--r-sm)',
            }}
          >
            {`B-${id}`}
          </li>
        ))}
        {more > 0 && (
          <li aria-hidden="true" className="text-center text-[11.5px]" style={{ fontFamily: MONO, color: 'var(--ink-3)' }}>
            {`+${more}`}
          </li>
        )}
      </ol>
    </div>
  );
};

export default BatchQueue;
