/* The batches waiting behind the one on Marketing's desk, drawn as small
   numbered rectangles to the left of it, next up at the top. Nothing to click:
   a batch becomes workable when it reaches the desk. With none waiting, one
   empty dashed slot keeps the column (and the desk beside it) from jumping.
   The column is a light blue panel set off from the desk by a solid Bruin
   blue line (on its right, or below it on a narrow screen), so the queue
   reads as its own place. */
import React from 'react';

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
/** Shown in full; the rest fold into "+N". */
export const QUEUE_SHOWN = 8;

export const BatchQueue: React.FC<{ batchIds: readonly number[] }> = ({ batchIds }) => {
  const shown = batchIds.slice(0, QUEUE_SHOWN);
  const more = batchIds.length - shown.length;
  return (
    <div
      data-tour="mk-queue"
      className="shrink-0 rounded-l-[var(--r-sm)] border-b-[3px] px-2.5 py-2 sm:w-[84px] sm:border-b-0 sm:border-r-[3px]"
      style={{ background: 'var(--navy-tint)', borderColor: 'var(--bruin-blue)' }}
    >
      <div className="mb-2 flex items-baseline justify-between gap-1 text-[12px] font-semibold" style={{ color: 'var(--bruin-blue)' }} aria-hidden="true">
        <span>Queue</span>
        <span style={{ fontFamily: MONO }}>{batchIds.length}</span>
      </div>
      <ol
        className="m-0 flex list-none flex-wrap gap-1.5 p-0 sm:flex-col sm:flex-nowrap"
        aria-label={batchIds.length === 0
          ? 'No batches waiting'
          : `${batchIds.length} ${batchIds.length === 1 ? 'batch' : 'batches'} waiting: ${batchIds.map(id => `B-${id}`).join(', ')}`}
      >
        {shown.length === 0 ? (
          <li
            aria-hidden="true"
            className="h-[28px] w-[62px]"
            style={{ border: '1px dashed var(--light-blue)', borderRadius: 'var(--r-sm)' }}
          />
        ) : shown.map(id => (
          <li
            key={id}
            aria-hidden="true"
            className="grid h-[28px] w-[62px] select-none place-items-center text-[12px] font-semibold"
            style={{
              fontFamily: MONO,
              color: 'var(--bruin-blue)',
              background: 'var(--sheet)',
              border: '1px solid var(--light-blue)',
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
