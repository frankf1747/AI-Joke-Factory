import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

/* The real GuidedTour portals into document.body, which a static render does
   not have; this stand-in shows whether the launcher chose to play it. */
vi.mock('./GuidedTour', async () => {
  const React = await import('react');
  const actual = await vi.importActual<typeof import('./GuidedTour')>('./GuidedTour');
  return {
    TourErrorBoundary: actual.TourErrorBoundary,
    GuidedTour: (props: { role: string; roundActive: boolean }) =>
      React.createElement('div', { 'data-test-tour': props.role, 'data-round-active': String(props.roundActive) }),
  };
});

import { GameContext } from '../../context';
import { RoleLayout, TOUR_PROMPT_LABEL, TOUR_PROMPT_TEXT, TOUR_REPLAY_LABEL, tourPhaseAfterPoll } from '../../components';
import { demoGameContext, type DemoGameData } from '../../services/tour/demoGame';
import { TOUR_SEEN_PREFIX } from '../../services/tour/seen';
import { TOUR_SEEN_PREFIX as E2E_TOUR_SEEN_PREFIX } from '../../scripts/e2e/browser/session';
import { Role, type GameConfig, type User } from '../../types';
import { TEST_CONFIG } from '../../views/testing/renderWithGame';

/** The gold pill the header no longer shows. */
const OLD_PILL_TEXT = 'New here? Watch the 1-minute tour';

class SpyStorage {
  map = new Map<string, string>();
  writes: string[] = [];
  broken = false;
  get length() { return this.map.size; }
  key(i: number) { return Array.from(this.map.keys())[i] ?? null; }
  getItem(k: string) { if (this.broken) throw new Error('SecurityError'); return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.writes.push(`set ${k}`); this.map.set(k, String(v)); }
  removeItem(k: string) { this.writes.push(`remove ${k}`); this.map.delete(k); }
  clear() { this.map.clear(); }
}

/** The lobby before Round 1 starts, at the default fees. */
const CONFIG: GameConfig = { ...TEST_CONFIG, status: 'LOBBY', isActive: false, startTime: null, elapsedTime: 0 };

type Over = { isActive?: boolean; roundId?: number | null; roundStatuses?: DemoGameData['roundStatuses'] };

function game(role: Role, over: Over = {}): DemoGameData {
  const user: User = {
    user_id: 5, display_name: 'Ann_bo', role, team_id: 3, id: '5', name: 'Ann_bo', team: '3', wallet: 0, purchasedJokes: [],
  };
  return {
    user, roster: [user], config: { ...CONFIG, isActive: over.isActive ?? false }, teamNames: {}, batches: [], sales: {},
    roundId: over.roundId === undefined ? 7 : over.roundId, roundIds: { 1: null, 2: null }, roundStatuses: over.roundStatuses ?? { 1: null, 2: null }, roundTimes: { 1: { startedAt: null, endedAt: null }, 2: { startedAt: null, endedAt: null } }, practice: null,
    marketItems: [], teamSummary: null, teamFeedback: null, instructorLobby: null, instructorStats: null,
    instructorStatsRound1: null, instructorStatsRound2: null, qcQueue: null, qcQueueSize: null,
  };
}

const Screen = () => createElement('main', null, 'the live screen');
const render = (role: Role, over: Over = {}) =>
  renderToStaticMarkup(createElement(GameContext.Provider, { value: demoGameContext(game(role, over)) },
    createElement(RoleLayout, { tourView: Screen }, createElement(Screen))));

let storage: SpyStorage;
beforeEach(() => {
  storage = new SpyStorage();
  (globalThis as any).localStorage = storage;
});
afterEach(() => {
  delete (globalThis as any).localStorage;
  delete (globalThis as any).sessionStorage;
});

describe('a student\'s first visit', () => {
  for (const role of [Role.JOKE_MAKER, Role.QUALITY_CONTROL]) {
    it(`${role}: the tour plays on its own while the round is not ACTIVE`, () => {
      const html = render(role);
      expect(html).toContain(`data-test-tour="${role}"`);
      expect(html).toContain(`aria-label="${TOUR_REPLAY_LABEL}"`);
    });

    it(`${role}: mid-round the tour never opens on its own; the header offers it instead`, () => {
      const html = render(role, { isActive: true });
      expect(html).not.toContain('data-test-tour');
      expect(html).toContain(TOUR_PROMPT_TEXT);
      expect(html).toContain(`title="${TOUR_PROMPT_LABEL}"`);
      expect(html).toContain('aria-label="Dismiss the tour prompt"');
      expect(html).not.toContain(OLD_PILL_TEXT);
      expect(html).toContain(`aria-label="${TOUR_REPLAY_LABEL}"`);
    });
  }

  it('a pair re-seated mid-round: the round statuses say running though config does not yet, so no tour', () => {
    for (const roundStatuses of [{ 1: 'ACTIVE', 2: null }, { 1: 'ENDED', 2: 'ACTIVE' }] as const) {
      const html = render(Role.QUALITY_CONTROL, { isActive: false, roundStatuses });
      expect(html).not.toContain('data-test-tour');
      expect(html).toContain(TOUR_PROMPT_TEXT);
    }
  });

  it('between rounds (Round 1 over, Round 2 not started) the tour plays', () => {
    expect(render(Role.QUALITY_CONTROL, { roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' } })).toContain('data-test-tour="QUALITY_CONTROL"');
  });

  it('after Round 2 has ended (class over) nothing opens and there is no prompt; "?" still replays', () => {
    const html = render(Role.QUALITY_CONTROL, { roundStatuses: { 1: 'ENDED', 2: 'ENDED' } });
    expect(html).not.toContain('data-test-tour');
    expect(html).not.toContain(TOUR_PROMPT_TEXT);
    expect(html).toContain(`aria-label="${TOUR_REPLAY_LABEL}"`);
  });

  it('waits for the student\'s round before deciding', () => {
    const html = render(Role.JOKE_MAKER, { roundId: null });
    expect(html).not.toContain('data-test-tour');
    expect(html).toContain(`aria-label="${TOUR_REPLAY_LABEL}"`);
  });

  it('writes no seen-flag on mount, however many times it mounts (StrictMode)', () => {
    render(Role.JOKE_MAKER);
    render(Role.JOKE_MAKER);
    render(Role.QUALITY_CONTROL, { isActive: true });
    expect(storage.writes).toEqual([]);
    expect(render(Role.JOKE_MAKER)).toContain('data-test-tour="JOKE_MAKER"');
  });
});

describe('a student who arrived mid-round', () => {
  it('gets the tour once Round 1 stops running, if they neither took nor dismissed it', () => {
    expect(tourPhaseAfterPoll('prompt', false, false)).toBe('tour');
  });
  it('is never interrupted while the round runs', () => {
    expect(tourPhaseAfterPoll('prompt', true, false)).toBe('prompt');
  });
  it('when Round 2 ends the class is over: the prompt goes, and no tour opens', () => {
    expect(tourPhaseAfterPoll('prompt', false, true)).toBe('idle');
  });
  it('leaves every other phase alone', () => {
    for (const phase of ['pending', 'idle', 'tour'] as const) {
      for (const active of [false, true]) for (const over of [false, true]) expect(tourPhaseAfterPoll(phase, active, over)).toBe(phase);
    }
  });
});

describe('a student who has seen it', () => {
  it('does not get the tour again, only the "?" to replay it', () => {
    storage.setItem(`${TOUR_SEEN_PREFIX}JOKE_MAKER`, '1');
    for (const isActive of [false, true]) {
      const html = render(Role.JOKE_MAKER, { isActive });
      expect(html).not.toContain('data-test-tour');
      expect(html).toContain(`aria-label="${TOUR_REPLAY_LABEL}"`);
    }
  });

  it('the old tutorial flag does not count: everyone sees the new tour once', () => {
    storage.setItem('jf_tutorial_seen_v1:JOKE_MAKER', '1');
    expect(render(Role.JOKE_MAKER)).toContain('data-test-tour="JOKE_MAKER"');
  });
});

describe('no auto-play', () => {
  it('when localStorage cannot be read; "?" still works', () => {
    storage.broken = true;
    const html = render(Role.QUALITY_CONTROL);
    expect(html).not.toContain('data-test-tour');
    expect(html).toContain(`aria-label="${TOUR_REPLAY_LABEL}"`);
  });

  it('in an instructor watch tab — and no "?" there either', () => {
    (globalThis as any).sessionStorage = {
      getItem: (k: string) => (k === 'joke_factory_watch_user_id' ? '42' : k === 'joke_factory_watch_display_name' ? 'Bot 1' : null),
    };
    for (const role of [Role.JOKE_MAKER, Role.QUALITY_CONTROL]) {
      const html = render(role);
      expect(html).not.toContain('data-test-tour');
      expect(html).not.toContain(TOUR_REPLAY_LABEL);
    }
  });
});

describe('the instructor', () => {
  it('keeps the "How this works" modal, opened once on its own', () => {
    const html = render(Role.INSTRUCTOR);
    expect(html).toContain('title="How this works"');
    expect(html).toContain('Set up the class');
    expect(html).not.toContain('data-test-tour');
    storage.setItem('jf_tutorial_seen_v1:INSTRUCTOR', '1');
    expect(render(Role.INSTRUCTOR)).not.toContain('Set up the class');
  });

  it('a customer seat has no tutorial at all now', () => {
    const html = render(Role.CUSTOMER);
    expect(html).not.toContain('How this works');
    expect(html).not.toContain(TOUR_REPLAY_LABEL);
  });
});

describe('the browser e2e suite', () => {
  it('seeds the same seen-flag key, so the tour never covers the screen it drives', () => {
    expect(E2E_TOUR_SEEN_PREFIX).toBe(TOUR_SEEN_PREFIX);
  });
});
