/* IdealProfilePicker — the instructor's hidden ideal joke, also called the
   customer profile.

   The backend refuses to start a round without a complete, valid ideal_profile
   (usecase/instructor.go StartRound answers 409 CONFLICT when it is unset), and
   scoring.ValidateIdealProfile enforces two rules on the payload:

     1. a category for every one of the five ideal dimensions,
     2. no TITLE_FIT — it is self-scoring and has no ideal.

   config/dimensions.ts already models both, so this module leans on it rather
   than restating the vocabulary. "Pick random customer" fills every select
   (services/randomProfile.ts). Round 2 has no choice to make: starting it draws
   a new random customer against Round 1's (context.tsx setGameActive), so until
   then the selects read "Random at start". */
import React from 'react';
import { Shuffle } from 'lucide-react';
import {
  IDEAL_DIMENSIONS, DEFAULT_IDEAL_PROFILE,
  type DimensionSpec, type IdealDimension,
} from '../config/dimensions';
import { ROUND2_MIN_DIFFERENCES, randomIdealProfile } from '../services/randomProfile';

export type IdealProfile = Record<IdealDimension, string>;

/** The categories an ideal may take: all of the dimension's categories. */
export function selectableCategories(dim: DimensionSpec): string[] {
  return dim.categories;
}

/**
 * A profile the backend will accept: total over all five ideal dimensions, each a
 * category of its dimension. Partial profiles 400 with "missing category for <DIM>",
 * so this must be true before start is even attempted.
 */
export function isCompleteProfile(profile: Partial<Record<string, string>>): boolean {
  return IDEAL_DIMENSIONS.every(dim => {
    const chosen = profile[dim.id];
    return typeof chosen === 'string' && dim.categories.includes(chosen);
  });
}

interface Props {
  value: IdealProfile;
  onChange: (next: IdealProfile) => void;
  /** Locked while a round is ACTIVE and once both rounds have ended; the buttons are hidden then too. */
  disabled?: boolean;
  /** The round in view; before Round 2 starts its profile is drawn at Start. */
  round?: 1 | 2;
  /** The random source, for tests. */
  rand?: () => number;
}

/** One row per dimension: its label and a select whose option values and labels are the
    backend's exact strings (config/dimensions.backend-parity.test.ts guards them). */
export function IdealProfilePicker({ value, onChange, disabled = false, round = 1, rand = Math.random }: Props) {
  const complete = isCompleteProfile(value);
  // Before Round 2 starts there is nothing to choose: Start draws a new random customer
  // (context.tsx setGameActive), so the selects show that instead of a stale profile.
  const randomAtStart = round === 2 && !disabled;
  const pickRandom = () => onChange(randomIdealProfile(rand));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 px-[18px] pb-1.5 pt-4">
        <div>
          <h2 className="text-[17px] font-semibold" style={{ color: 'var(--ink)' }}>Hidden ideal joke</h2>
          <p className="mt-0.5 text-[13px]" style={{ color: 'var(--ink-3)' }}>
            What the AI customers want. Students never see this.
          </p>
        </div>
        {!disabled && !randomAtStart && (
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={pickRandom}
              className="inline-flex items-center gap-1.5 border-0 bg-transparent text-[13.5px] font-medium"
              style={{ color: 'var(--navy)' }}
            >
              <Shuffle size={14} aria-hidden="true" />
              Pick random customer
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_IDEAL_PROFILE })}
              className="border-0 bg-transparent text-[13.5px] font-medium"
              style={{ color: 'var(--navy)' }}
            >
              Use defaults
            </button>
          </div>
        )}
      </div>
      <div className="px-[18px] pb-3.5 pt-1">
        {IDEAL_DIMENSIONS.map((dim, i) => (
          <div
            key={dim.id}
            className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-2.5 py-[5px]"
            style={i > 0 ? { borderTop: '1px solid var(--rule)' } : undefined}
          >
            <label htmlFor={`ideal-${dim.id}`} className="text-[14px]" style={{ color: 'var(--ink-2)' }}>{dim.label}</label>
            <select
              id={`ideal-${dim.id}`}
              value={randomAtStart ? '' : value[dim.id as IdealDimension] ?? ''}
              disabled={disabled || randomAtStart}
              onChange={e => onChange({ ...value, [dim.id]: e.target.value })}
              className="min-w-0 rounded-[4px] border bg-[color:var(--paper)] px-2 py-1.5 text-[14px] font-medium focus:border-[color:var(--navy)] focus:bg-[color:var(--sheet)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              style={{ borderColor: 'var(--rule)', color: 'var(--ink)' }}
            >
              <option value="">{randomAtStart ? 'Random at start' : 'Choose'}</option>
              {selectableCategories(dim).map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <div className="rounded-b-[var(--r-3)] border-t px-[18px] py-3.5 text-[12.5px]" style={{ borderColor: 'var(--rule)', background: 'var(--paper)' }}>
        {!complete && !randomAtStart && (
          <p className="mb-1" style={{ color: 'var(--warn)' }}>Every dimension must be set before the round can start.</p>
        )}
        {randomAtStart ? (
          <p style={{ color: 'var(--ink-2)' }}>
            {`Starting Round 2 picks a new random customer: never Round 1's topic, and different on at least ${ROUND2_MIN_DIFFERENCES} dimensions. It shows here once the round starts.`}
          </p>
        ) : (
          <p style={{ color: 'var(--ink-3)' }}>Saved as you make each change.</p>
        )}
      </div>
    </div>
  );
}
