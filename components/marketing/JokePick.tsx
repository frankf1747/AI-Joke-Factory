/* One joke on Marketing's choose stage, and the title every joke you sell
   needs. A selected card is a navy-tinted sheet with its title field; an
   unselected one is a dashed outline with no label: the line above the list
   says the rest are discarded, and a verdict on every card before Marketing has
   decided reads as one already made. Cards stay in the order the jokes were
   written. Nothing reorders them, because order has no effect on what sells.

   There is no Topic field: the AI customer reads a joke's topics (up to two)
   from its text, so Marketing only writes the title. */
import React from 'react';
import { Check } from 'lucide-react';
export const TITLE_MAX = 120;

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
const FIELD_STYLE: React.CSSProperties = {
  border: '1px solid var(--rule-2)',
  borderRadius: 'var(--r-sm)',
  background: 'var(--sheet)',
  color: 'var(--ink)',
};

/** A selected joke is ready to ship when it has a non-blank title. */
export function pickReady(title: string | undefined): boolean {
  return (title ?? '').trim().length > 0;
}

/** The status words of a selected card: what the joke still needs. */
export function pickStatus(title: string | undefined): string {
  return pickReady(title) ? 'To market' : 'Needs a title';
}

/** The Market title input. Shared by the card and the decision dialog. */
export const PickFields: React.FC<{
  title?: string;
  onTitle: (title: string) => void;
}> = ({ title = '', onTitle }) => (
  <div className="grid gap-3">
    <label className="block">
      <span className="mb-1 flex justify-between text-[12.5px]" style={{ color: 'var(--ink-3)' }}>
        <span>Market title</span>
        <span style={{ fontFamily: MONO }}>{`${title.length}/${TITLE_MAX}`}</span>
      </span>
      <input
        value={title}
        onChange={(e) => onTitle(e.target.value)}
        maxLength={TITLE_MAX}
        aria-label="Market title"
        placeholder="A short market title for this joke"
        className="w-full px-2.5 py-1.5 text-sm font-medium outline-none focus:border-[color:var(--navy)]"
        style={FIELD_STYLE}
      />
    </label>
  </div>
);

export const JokePick: React.FC<{
  index: number;
  jokeId: number;
  text: string;
  selected: boolean;
  title?: string;
  readOnly: boolean;
  onSelect: () => void;
  onToggle: () => void;
  onDeselect: () => void;
  onTitle: (title: string) => void;
}> = ({
  index, jokeId, text, selected, title, readOnly,
  onSelect, onToggle, onDeselect, onTitle,
}) => {
  const complete = selected && pickReady(title);
  const checkboxRef = React.useRef<HTMLSpanElement>(null);
  return (
    <div
      data-pick={jokeId}
      onClick={(e) => {
        if (readOnly) return;
        if ((e.target as HTMLElement).closest('button, input, textarea, select, label, [role="checkbox"]')) return;
        if (!selected) onSelect();
      }}
      className={`mt-2 transition-colors ${readOnly || selected ? 'cursor-default' : 'cursor-pointer'}`}
      style={{
        borderRadius: 'var(--r-md)',
        padding: selected ? '9.5px 13.5px 11.5px' : '10px 14px 12px',
        border: selected ? '1.5px solid var(--navy)' : '1px dashed var(--rule-2)',
        background: selected ? 'var(--navy-tint)' : 'transparent',
      }}
    >
      <div className="grid grid-cols-[18px_26px_1fr_auto] items-baseline gap-2">
        <span
          ref={checkboxRef}
          role="checkbox"
          aria-checked={selected}
          aria-label={`Sell joke #${index + 1}`}
          tabIndex={readOnly ? -1 : 0}
          onClick={() => { if (!readOnly) onToggle(); }}
          onKeyDown={(e) => {
            if (readOnly || (e.key !== ' ' && e.key !== 'Enter')) return;
            e.preventDefault();
            onToggle();
          }}
          className="grid h-[18px] w-[18px] cursor-pointer place-items-center self-center rounded-[5px] text-white"
          style={{
            border: `1.5px solid ${selected ? 'var(--navy)' : 'var(--rule-2)'}`,
            background: selected ? 'var(--navy)' : 'var(--sheet)',
          }}
        >
          {selected && <Check size={13} strokeWidth={3} />}
        </span>
        <span className="text-[12.5px]" style={{ fontFamily: MONO, color: 'var(--ink-3)' }}>{`#${index + 1}`}</span>
        <p
          className="joke-font m-0 text-[15.5px] leading-normal text-pretty"
          style={{ color: selected ? 'var(--ink)' : 'var(--ink-3)' }}
        >
          {text}
        </p>
        {selected && (
          <span
            className="whitespace-nowrap text-[12.5px] font-medium"
            style={{ color: complete ? 'var(--navy)' : 'var(--warn)' }}
          >
            {pickStatus(title)}
          </span>
        )}
      </div>

      {selected && (
        <div data-tour="mk-title" className="mt-2.5 grid gap-2.5 sm:ml-[52px]">
          <PickFields title={title} onTitle={onTitle} />
          <div>
            <button
              type="button"
              onClick={() => { onDeselect(); checkboxRef.current?.focus(); }}
              className="text-[13px] font-medium underline-offset-2 hover:underline"
              style={{ color: 'var(--navy)' }}
            >
              Deselect
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
