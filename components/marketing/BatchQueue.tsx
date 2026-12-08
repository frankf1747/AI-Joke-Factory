/* The batches waiting behind the one on Marketing's desk, drawn as small
   numbered rectangles, next up at the top. Nothing to click: a batch becomes
   workable when it reaches the desk. With none waiting, one empty dashed slot
   keeps the card from collapsing.
   The queue is its own card, beside the Marketing desk card (above it on a
   narrow screen), framed like every other card: no coloured edge line. */
import React from 'react';

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
/** Shown in full; the rest fold into "+N". */
export const QUEUE_SHOWN = 8;

export const BatchQueue: React.FC<{ batchIds: readonly number[] }> = ({ batchIds }) => {
  const shown = batchIds.slice(0, QUEUE_SHOWN);
  const more = batchIds.length - shown.length;
  return (
    <section
      data-tour="mk-queue"
      className="shrink-0 p-4 sm:w-[104px]"
      style={{ background: 'var(--sheet)', border: '1px solid var(--rule)', borderRadius: 'var(--r-3)' }}
    >
      <div className="mb-3 flex items-baseline justify-between gap-1" aria-hidden="true">
        <h2 className="text-base font-semibold" style={{ color: 'var(--ink)' }}>Queue</h2>
        <span className="text-[13px] font-semibold" style={{ fontFamily: MONO, color: 'var(--bruin-blue)' }}>{batchIds.length}</span>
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
            className="h-[30px] w-[62px]"
            style={{ border: '1.5px dashed var(--light-blue)', borderRadius: 'var(--r-sm)' }}
          />
        ) : shown.map(id => (
          <li
            key={id}
            aria-hidden="true"
            className="grid h-[30px] w-[62px] select-none place-items-center text-[12.5px] font-bold"
            style={{
              fontFamily: MONO,
              color: 'var(--bruin-blue)',
              // A light blue fill and a Bruin blue border, so each waiting batch stands out.
              background: 'color-mix(in srgb, var(--light-blue) 35%, var(--sheet))',
              border: '1.5px solid var(--bruin-blue)',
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
    </section>
  );
};

export default BatchQueue;
