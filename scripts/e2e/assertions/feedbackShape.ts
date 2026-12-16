/**
 * CLAIM 6 — the feedback panel is the right SHAPE: every published joke of
 * the team, three curated dimensions per scored joke weighted toward
 * failures, and for a joke that sold, all six dimensions with their levels.
 *
 * WHY SHAPE IS WORTH ITS OWN CLAIM. This is the only thing a student ever sees
 * of the scoring engine. They do not see true_fit, they do not see the ideal
 * profile, and they do not see which dimensions exist — they see three labels,
 * split into "good" and "improve", and from those three they decide what to
 * write next round. If the panel returns four dimensions, or the same dimension
 * in both columns, or dimensions for a joke that was never published, the round
 * still "works" end to end and the teaching is wrong.
 *
 * EVERY PUBLISHED JOKE, NOT THE LATEST N. Since the December 2026 course
 * feedback the panel lists all of a team's published jokes (Marketing scrolls
 * through them); `feedback_joke_count` no longer caps it. A panel missing a
 * published joke is a failure.
 *
 * SOLD JOKES CARRY ALL SIX. `sold_count` counts every sale this round, returns
 * included, and a joke with sold_count > 0 carries `dimensions`: each of the
 * six with the joke's level and whether it landed. A joke that never sold
 * carries none. Both fields are optional on the wire (older backends), so
 * their absence is reported, not failed.
 *
 * THREE IS NOT A KNOB. The selection size is fixed in FeedbackService, not in
 * ConfigRequest — there is no field for it — so three is asserted literally and
 * a change to it should break this claim loudly rather than drift.
 *
 * "FAILURE-WEIGHTED" IS ASSERTED CAREFULLY, and the limit is stated rather than
 * papered over. The harness cannot see dim_fits, so it cannot verify that the
 * three dimensions chosen were the three furthest from the ideal. What it CAN
 * catch is the weighting collapsing entirely — every joke in the class coming
 * back all-good or all-improve, which no per-joke selection over varied jokes
 * produces and which is the signature of a constant classification. The
 * good/improve split is otherwise reported as a reading, not judged.
 */

import { DIMENSIONS } from '../../../config/dimensions';
import { fail, pass, type Assertion } from './types';

/** FeedbackService.SelectFeedbackDimensions returns this many per joke. */
const DIMENSIONS_PER_JOKE = 3;

const VALID_DIMENSION_IDS = new Set(DIMENSIONS.map((d) => d.id));

export const feedbackShape: Assertion = (evidence) => {
  const publishedByTeam = new Map(
    evidence.outcomes.filter((o) => o.ok).map((o) => [o.teamNumber, o.publishedJokeIds]),
  );

  const problems: string[] = [];
  const rows: Array<Record<string, unknown>> = [];
  let jokesInspected = 0;
  let allGood = 0;
  let allImprove = 0;
  let mixed = 0;
  let soldJokes = 0;
  let soldWithSix = 0;
  let missingSoldCount = 0;

  for (const conv of evidence.convergence) {
    const published = publishedByTeam.get(conv.teamNumber);
    if (!published) continue; // team never published; claim 2/3 owns that failure
    const expectedIds = [...published];

    const panelIds = conv.jokes.map((j) => j.joke_id);
    const notPublished = panelIds.filter((id) => !published.includes(id));
    if (notPublished.length) {
      problems.push(
        `team ${conv.teamNumber}: panel shows joke(s) ${notPublished.join(', ')} that this team never ` +
          'published — the panel is supposed to list published jokes only',
      );
    }
    // Set comparison, not order: the handler's ordering is its own business,
    // but WHICH jokes it picked is the claim.
    const missingLatest = expectedIds.filter((id) => !panelIds.includes(id));
    if (missingLatest.length && !conv.timedOut) {
      problems.push(
        `team ${conv.teamNumber}: all ${expectedIds.length} published joke(s) should be on the ` +
          `panel but ${missingLatest.join(', ')} are absent`,
      );
    }

    for (const j of conv.jokes) {
      if (j.sold_count === undefined) missingSoldCount++;
      const sold = j.sold_count ?? 0;
      const dims = j.dimensions ?? [];
      if (sold > 0) {
        soldJokes++;
        const ids = new Set(dims.map((d) => d.dimension));
        const bad = dims.filter((d) => !VALID_DIMENSION_IDS.has(d.dimension) || !d.category);
        if (dims.length !== VALID_DIMENSION_IDS.size || ids.size !== dims.length || bad.length) {
          if (j.dimensions !== undefined) {
            problems.push(
              `team ${conv.teamNumber} joke ${j.joke_id}: sold ${sold} time(s) but carries ` +
                `${dims.length} dimension level(s) (${dims.map((d) => d.dimension).join(', ') || 'none'}); ` +
                `expected each of the ${VALID_DIMENSION_IDS.size} once, with a level`,
            );
          }
        } else {
          soldWithSix++;
        }
      } else if (dims.length > 0) {
        problems.push(
          `team ${conv.teamNumber} joke ${j.joke_id}: never sold but carries ${dims.length} dimension ` +
            'level(s); the levels are shown for sold jokes only',
        );
      }
      if (j.was_bought && sold === 0 && j.sold_count !== undefined) {
        problems.push(
          `team ${conv.teamNumber} joke ${j.joke_id}: was_bought is true but sold_count is 0; ` +
            'a joke a customer holds has sold at least once',
        );
      }

      const good = j.good_dimensions;
      const improve = j.improve_dimensions;
      const total = good.length + improve.length;
      if (total === 0) continue; // unscored — claim 4's problem, not this one's
      jokesInspected++;

      if (total !== DIMENSIONS_PER_JOKE) {
        problems.push(
          `team ${conv.teamNumber} joke ${j.joke_id}: ${total} dimension(s) (${good.length} good + ` +
            `${improve.length} improve), expected exactly ${DIMENSIONS_PER_JOKE}`,
        );
      }
      const overlap = good.filter((d) => improve.includes(d));
      if (overlap.length) {
        problems.push(
          `team ${conv.teamNumber} joke ${j.joke_id}: dimension(s) ${overlap.join(', ')} appear in ` +
            'BOTH good and improve — a dimension is above or below the pass threshold, not both',
        );
      }
      const unknown = [...good, ...improve].filter((d) => !VALID_DIMENSION_IDS.has(d));
      if (unknown.length) {
        problems.push(
          `team ${conv.teamNumber} joke ${j.joke_id}: unrecognised dimension id(s) ` +
            `${unknown.join(', ')} — the wire sends enum ids like HUMOR_STYLE, not labels, and ` +
            'config/dimensions.ts is the mirror they must agree with',
        );
      }
      const duplicated = new Set(good).size !== good.length || new Set(improve).size !== improve.length;
      if (duplicated) {
        problems.push(`team ${conv.teamNumber} joke ${j.joke_id}: a dimension is listed twice`);
      }

      if (improve.length === 0) allGood++;
      else if (good.length === 0) allImprove++;
      else mixed++;

      rows.push({
        teamNumber: conv.teamNumber,
        jokeId: j.joke_id,
        title: j.joke_title,
        wasBought: j.was_bought,
        soldCount: j.sold_count ?? null,
        levels: (j.dimensions ?? []).map((d) => `${d.dimension}:${d.category}:${d.landed ? 'landed' : 'missed'}`),
        good: good,
        improve: improve,
      });
    }
  }

  // The collapse test. Per-joke selection over a varied corpus produces a mix;
  // every joke in the class landing in one column means the selection is not
  // reacting to the jokes at all.
  const collapsed =
    jokesInspected >= 4 && mixed === 0 && (allGood === jokesInspected || allImprove === jokesInspected);

  const data = {
    dimensionsPerJoke: DIMENSIONS_PER_JOKE,
    jokesInspected,
    split: { allGood, allImprove, mixed },
    collapsed,
    soldJokes,
    soldWithSixLevels: soldWithSix,
    jokesMissingSoldCount: missingSoldCount,
    jokes: rows,
  };

  const notes = [
    `every published joke expected on the panel; ${soldWithSix}/${soldJokes} sold joke(s) carry all ` +
      `${VALID_DIMENSION_IDS.size} levels`,
    `good/improve split across ${jokesInspected} joke(s): ${mixed} mixed, ${allGood} all-good, ` +
      `${allImprove} all-improve`,
    'the harness cannot see dim_fits, so "failure-weighted" is checked only as far as the split not ' +
      'collapsing — the exact three chosen are unverifiable from outside the backend',
  ];
  if (missingSoldCount > 0) {
    notes.push(
      `${missingSoldCount} joke(s) came back without sold_count — an older backend; the sold-joke ` +
        'level check was skipped for them',
    );
  }

  if (problems.length === 0 && !collapsed && jokesInspected > 0) {
    return pass({
      id: 6,
      name: `feedback shape — ${DIMENSIONS_PER_JOKE} of 6 dims, failure-weighted, every published joke`,
      layer: 'async pipeline',
      summary:
        `${jokesInspected} joke(s) each carry exactly ${DIMENSIONS_PER_JOKE} distinct, valid, ` +
        `non-overlapping dimensions, and every published joke is on its team's panel`,
      notes,
      data,
    });
  }

  return fail({
    id: 6,
    name: `feedback shape — ${DIMENSIONS_PER_JOKE} of 6 dims, failure-weighted, every published joke`,
    layer: 'async pipeline',
    summary:
      jokesInspected === 0
        ? 'no scored joke reached any feedback panel, so the shape could not be inspected'
        : `${problems.length} shape problem(s) across ${jokesInspected} joke(s)` +
          (collapsed ? '; the good/improve split has COLLAPSED' : ''),
    diagnosis:
      (collapsed
        ? `*** EVERY joke in the class came back ${allGood === jokesInspected ? 'all-good' : 'all-improve'}. *** ` +
          'SelectFeedbackDimensions splits on each dimension\'s fit against feedback_pass_threshold, so a ' +
          'class-wide one-sided split means either every joke got an IDENTICAL classification (the ' +
          'StubClassifier signature — see claim 8) or feedback_pass_threshold is set past the end of ' +
          `the scale (this round: ${evidence.round.feedback_pass_threshold}). `
        : '') +
      (problems.some((p) => p.includes('expected exactly'))
        ? 'A wrong dimension COUNT is FeedbackService.SelectFeedbackDimensions, not the classifier — ' +
          'the classifier fills six dimensions and the service picks three from them. '
        : '') +
      (problems.some((p) => p.includes('never published'))
        ? 'A panel listing an unpublished joke means the feedback query is not filtering on ' +
          'publish_status, which would show students feedback on jokes their marketer deliberately ' +
          'discarded. '
        : '') +
      (problems.some((p) => p.includes('absent from the panel'))
        ? 'The panel is showing the wrong N jokes — check its ORDER BY against "latest published". '
        : '') +
      (problems.length ? `Problems: ${problems.slice(0, 12).join(' | ')}` : ''),
    notes,
    data,
  });
};
