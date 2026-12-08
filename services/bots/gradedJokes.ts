/* The live bots' jokes with the grades the production AI grader gave them,
   so a "Uses feedback" bot team knows its own jokes' traits on the live site
   the way a writer knows what they wrote.

   The jokes are the 60 hand-written variedCorpus jokes every live bot already
   draws from. graded-jokes.json holds what the live grader (grok-4-1-fast-
   reasoning, 2026-11-16) said about each on the criteria it grades; Length
   comes from the word count, as the backend computes it. In a check that day,
   the grader gave the same category to the same joke 82% of the time across
   two gradings. On 2026-12-04 the grades were mapped onto the five-dimension
   rubric (Very simple to Simple, Light and Moderate wordplay to Medium); the
   criteria the rubric dropped, Freshness among them, were removed. On
   2026-12-08 Humor Style came back as a sixth criterion, with the grader's
   own Humor Style grades from 2026-11-16 restored.

   It is never the ideal and never a fit score: the bot still learns only from
   Marketing's notes. */
import { IDEAL_DIMENSIONS, classifyLength } from '../../config/dimensions';
import { variedCorpus } from '../shared/jokes';
import { TRAIT_CORPUS_VERSION, parseTraitCorpus, type TraitCorpus, type Traits } from '../shared/traitCorpus';
import graded from './graded-jokes.json';

const GRADES = graded.jokes as Record<string, Record<string, string>>;

function traitsOf(id: string, text: string): Traits | null {
  const grade = GRADES[id];
  if (!grade) return null;
  const traits: Record<string, string> = {};
  for (const d of IDEAL_DIMENSIONS) {
    const cat = d.id === 'LENGTH' ? classifyLength(text) : grade[d.id];
    if (typeof cat !== 'string' || !d.categories.includes(cat)) return null;
    traits[d.id] = cat;
  }
  return traits as Traits;
}

/** The graded live jokes as a trait corpus (the shape the feedback loop reads). */
export const GRADED_JOKES: TraitCorpus = parseTraitCorpus({
  version: TRAIT_CORPUS_VERSION,
  seed: `graded-varied-${graded.graded_on}`,
  jokes: variedCorpus.flatMap(j => {
    const traits = traitsOf(j.id, j.text);
    return traits ? [{ id: j.id, title: j.title, text: j.text, traits }] : [];
  }),
});
