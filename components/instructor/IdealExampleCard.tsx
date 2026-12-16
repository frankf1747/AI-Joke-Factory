/* An example of the ideal joke the instructor set, above the ideal joke settings.
   When a round starts, the backend has the LLM write a joke to the round's ideal
   profile and grades it with the class's own grader (usecase/ideal_example.go),
   so the instructor sees what they set and how close the grader thinks it is.
   It is read from GET /config (ideal_example) and re-read while it is being
   written; a backend without the writer (local pilots) sends none, and the card
   then stays out of the way. */
import React, { useEffect, useState } from 'react';
import { instructorService } from '../../services/instructorService';
import type { ApiIdealExample, RoundId, RoundStatus } from '../../types';
import { MAX_FIT } from '../../config/dimensions';

/** How often the card asks again while the example is being written. */
export const IDEAL_EXAMPLE_POLL_MS = 5000;
/** Stop asking after this long without an answer (about the writer's own time limit). */
export const IDEAL_EXAMPLE_GIVE_UP_MS = 5 * 60_000;

export type IdealExampleView =
  | { kind: 'before-start' }
  | { kind: 'writing' }
  | { kind: 'ready'; title: string; text: string; fitText: string | null }
  | { kind: 'failed' }
  | { kind: 'hidden' };

const fmtFit = (fit: number) => (Number.isInteger(fit) ? String(fit) : fit.toFixed(1));

/** What the card shows for the round's status and the example read back (undefined: not read yet). */
export function idealExampleView(status: RoundStatus | null, example: ApiIdealExample | null | undefined): IdealExampleView {
  if (status !== 'ACTIVE' && status !== 'ENDED') return { kind: 'before-start' };
  if (example === undefined) return { kind: 'writing' };
  if (example === null) return { kind: 'hidden' };
  if (example.status === 'READY' && example.title && example.text) {
    const fit = typeof example.true_fit === 'number' && Number.isFinite(example.true_fit) ? example.true_fit : null;
    return { kind: 'ready', title: example.title, text: example.text, fitText: fit === null ? null : fmtFit(fit) };
  }
  if (example.status === 'FAILED') return { kind: 'failed' };
  return { kind: 'writing' };
}

const SHEET: React.CSSProperties = { background: 'var(--sheet)', border: '1px solid var(--rule)', borderRadius: 'var(--r-3)' };

export const IdealExampleCard: React.FC<{ roundId: RoundId | null; status: RoundStatus | null }> = ({ roundId, status }) => {
  // undefined: not read yet; null: the backend sent none (no writer).
  const [example, setExample] = useState<ApiIdealExample | null | undefined>(undefined);
  const started = status === 'ACTIVE' || status === 'ENDED';

  useEffect(() => {
    setExample(undefined);
    if (!started || roundId == null) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    const read = async () => {
      let next: ApiIdealExample | null | undefined;
      try {
        next = (await instructorService.getRoundConfig(roundId)).ideal_example ?? null;
      } catch {
        next = undefined; // a failed read: ask again
      }
      if (stopped) return;
      setExample(next);
      const settled = next === null || next?.status === 'READY' || next?.status === 'FAILED';
      if (!settled && Date.now() - startedAt < IDEAL_EXAMPLE_GIVE_UP_MS) timer = setTimeout(read, IDEAL_EXAMPLE_POLL_MS);
    };
    void read();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [roundId, started]);

  const view = idealExampleView(status, example);
  if (view.kind === 'hidden') return null;

  return (
    <section className="mb-[18px] px-[18px] py-3.5" style={SHEET} aria-label="Example ideal joke">
      <h3 className="text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>Example ideal joke</h3>
      {view.kind === 'before-start' && (
        <p className="mt-1 text-[13.5px]" style={{ color: 'var(--ink-3)' }}>
          When the round starts, the AI writes a joke to these settings, on the most wanted topic, and the grader scores it, so you can see what you set.
        </p>
      )}
      {view.kind === 'writing' && (
        <p className="mt-1 text-[13.5px]" style={{ color: 'var(--ink-3)' }} role="status">
          Writing an example to your settings. This takes about a minute.
        </p>
      )}
      {view.kind === 'failed' && (
        <p className="mt-1 text-[13.5px]" style={{ color: 'var(--ink-3)' }}>
          The AI could not write an example this time. The round is not affected.
        </p>
      )}
      {view.kind === 'ready' && (
        <>
          <p className="mt-2 text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>{view.title}</p>
          <p className="joke-font mt-1 text-[15px] leading-relaxed" style={{ color: 'var(--ink)' }}>{view.text}</p>
          {view.fitText !== null && (
            <p className="mt-2 text-[13px]" style={{ color: 'var(--ink-3)' }}>
              The grader scores it <b className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{view.fitText} of {MAX_FIT}</b> with a customer who wants the first topic.
            </p>
          )}
        </>
      )}
    </section>
  );
};
