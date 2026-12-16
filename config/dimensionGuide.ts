/* What each of the six criteria means, in Marketing's words: the hover text of
   the feedback boxes and of "What customers judge"
   (components/CustomerFeedbackCard.tsx).

   The definitions follow what the AI customer is told
   (jokefactory_be src/infra/llm/prompt.go) and, for Length, the word-count
   cut-offs it is classified by (src/core/domain/scoring/length.go:
   Short ≤ 15 words, Medium 16–40, Long over 40). Levels are read from
   config/dimensions.ts so the two can never list different categories.

   Says what a level means, never which level customers want: the ideal stays
   hidden. */
import { DIMENSIONS, dimById, splitTopics, type Dimension } from './dimensions';

export interface DimensionGuide {
  id: Dimension;
  label: string;
  /** One sentence: what the criterion measures. */
  definition: string;
  /** Every level in scale order, with a short gloss where the name alone is not enough. */
  levels: ReadonlyArray<{ name: string; gloss?: string }>;
}

const DEFINITIONS: Record<Dimension, { definition: string; glosses?: Record<string, string> }> = {
  LENGTH: {
    definition: 'How long the joke is, counted in words.',
    glosses: { Short: 'up to 15 words', Medium: '16 to 40 words', Long: 'over 40 words' },
  },
  TOPIC: {
    definition: 'What the joke is about. A joke can have two topics, like a dog at the office: Animals and Work. Customers do not all want the same topic.',
  },
  HUMOR_STYLE: {
    definition: 'The main thing that makes the joke funny.',
    glosses: {
      Pun: 'a word with two meanings or sounds',
      Observational: 'a familiar truth about everyday life',
      Irony: 'the opposite of what is meant or expected',
      Absurdity: 'deliberately ridiculous logic',
      Exaggeration: 'stretched far past reality',
      'Self-deprecating': 'the teller is the butt of the joke',
      'Anti-joke': 'a flat, literal answer instead of a punchline',
      'None of the above': 'none of these styles',
    },
  },
  COMPLEXITY: {
    definition: 'How much thinking it takes to get the joke.',
  },
  WORDPLAY: {
    definition: 'How much the joke plays on words.',
    glosses: { None: 'no play on words', Medium: 'one pun or double meaning', Heavy: 'the joke rests on puns' },
  },
  TITLE_FIT: {
    definition: 'How well the title you write names what the joke is about.',
    glosses: {
      Perfect: 'names the subject or sets up the punchline',
      Strong: 'names the subject, loosely',
      Moderate: 'fits part of the joke',
      Weak: 'names a side detail',
      Mismatch: 'nothing to do with the joke',
    },
  },
};

export const DIMENSION_GUIDE: readonly DimensionGuide[] = DIMENSIONS.map(d => ({
  id: d.id,
  label: d.label,
  definition: DEFINITIONS[d.id].definition,
  levels: d.categories.map(name => {
    const gloss = DEFINITIONS[d.id].glosses?.[name];
    return gloss ? { name, gloss } : { name };
  }),
}));

export function guideFor(id: string): DimensionGuide | undefined {
  return DIMENSION_GUIDE.find(g => g.id === id);
}

/** A joke's level as Marketing reads it: "Animals and Work" for two topics. */
export function levelText(dimension: string, category: string): string {
  if (dimension === 'TOPIC') return splitTopics(category).join(' and ');
  return category;
}

/** "Short (up to 15 words), Medium (16 to 40 words), Long (over 40 words)". */
export function levelsText(g: DimensionGuide): string {
  return g.levels.map(l => (l.gloss ? `${l.name} (${l.gloss})` : l.name)).join(', ');
}

/** The label a dimension id shows, falling back to the id itself. */
export const dimLabel = (id: string): string => dimById(id)?.label ?? id;
