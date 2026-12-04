import { createElement, type ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import Instructor, { type ScreenTab } from './Instructor';
import { ControlBar, type ControlBarProps } from '../components/instructor/ControlBar';
import { TEST_CONFIG, TWO_COST_CONFIG, renderWithGame, testUser } from './testing/renderWithGame';
import { Role } from '../types';
import { leanConfigFromRound } from '../services/leanMode';
import { DEFAULT_IDEAL_PROFILE, IDEAL_DIMENSIONS } from '../config/dimensions';
import { selectableCategories } from '../components/IdealProfilePicker';
import { SetupTab } from '../components/instructor/SetupTab';
import { buildApplyUpdates, setupValuesOf, type SetupValues } from '../services/roundConfig';
import { TeamsBoard, TeamsTab, type TeamsBoardProps } from '../components/instructor/TeamsTab';
import { seatedTeams } from '../services/teamSeats';
import type { InstructorLobby } from '../types';

// Instructor reads window.location.search while rendering (the bot panel switch).
vi.stubGlobal('window', { location: { search: '' } });

const instructor = testUser(Role.INSTRUCTOR, null);
/** The Instructor screen opened on one tab (renderToStaticMarkup cannot click a tab). */
const onTab = (initialTab: ScreenTab) => () => createElement(Instructor, { initialTab });

/** The markup's text with React's escaped apostrophe put back. */
const text = (out: string) => out.replace(/&#x27;/g, "'");

describe('Instructor screen, the Setup tab', () => {
  const between = { ...TEST_CONFIG, isActive: false };
  const lobbyStatuses = { 1: 'CONFIGURED', 2: 'CONFIGURED' } as const;
  const setup = (over: Parameters<typeof renderWithGame>[1] = {}) =>
    renderWithGame(onTab('setup'), { user: instructor, config: between, roundStatuses: { ...lobbyStatuses }, ...over });

  it('groups the settings into Customers, Money, Costs and Batches, with no nudge settings', () => {
    const out = setup();
    for (const group of ['Customers', 'Money', 'Costs', 'Batches']) expect(out).toContain(`>${group}</h3>`);
    expect(out).not.toMatch(/nudge/i);
    expect(out).toMatch(/Round 1: exactly <b[^>]*>5<\/b> jokes/);
    expect(out).toMatch(/Round 2: up to <b[^>]*>10<\/b> jokes/);
    for (const gone of ['Market mode', 'Lean class preset', 'WIP limit', 'Setup cost', 'Carrying cost', 'R1 Batch Size', 'Config:',
      'cfg-arrival-window', 'cfg-customers-per-team', 'Customers per team']) {
      expect(out).not.toContain(gone);
    }
  });

  it('shows the arrival rate, buy threshold, uncertainty and starting balance, and says rounds do not end on their own', () => {
    const out = text(setup());
    expect(out).toMatch(/id="cfg-arrival-rate"[^>]*value="2"/);
    expect(out).toMatch(/id="cfg-buy-threshold"[^>]*value="3.5"/);
    expect(out).toMatch(/id="cfg-jitter"[^>]*value="0"/);
    expect(out).toMatch(/id="cfg-starting-balance"[^>]*value="20"/);
    expect(out).toContain("Rounds don't end on their own.");
    expect(out).toContain('Customers keep arriving, buying and leaving until you end the round');
  });

  it('shows the market and the costs with their stored values', () => {
    const roster = [1, 2, 3].flatMap(t => [testUser(Role.JOKE_MAKER, t), testUser(Role.QUALITY_CONTROL, t)])
      .map((u, i) => ({ ...u, id: String(i + 10), user_id: i + 10 }));
    const out = setup({ roster, config: { ...between, customerBudget: 3, marketPrice: 1, costOfPublishing: 0.1 } });
    expect(out).toContain('About 6 a minute for 3 teams.');
    expect(out).toMatch(/id="cfg-budget"[^>]*value="3"/);
    expect(out).toMatch(/id="cfg-market-price"[^>]*value="1"/);
    expect(out).toMatch(/id="cfg-publishing"[^>]*value="0.1"/);
    expect(out).toContain('Price per sale');
    expect(out).toContain('Release cost');
    expect(out).not.toContain('Publishing');
    expect(out).not.toContain('Listing');
    expect(out).toContain('per joke-minute');
  });

  it('Costs shows only Listing and Hosting at the two-cost defaults, and shipping and storage again once charged', () => {
    const two = setup({ config: { ...TWO_COST_CONFIG, isActive: false } });
    expect(two).toMatch(/id="cfg-publishing"[^>]*value="0.1"/);
    expect(two).toMatch(/id="cfg-hosting-fee"[^>]*value="0.05"/);
    for (const gone of ['cfg-shipping-small', 'cfg-shipping-standard', 'cfg-shipping-large', 'cfg-storage-fee', 'Shipping per batch', 'Storage, waiting']) {
      expect(two).not.toContain(gone);
    }
    expect(two.indexOf('id="cfg-publishing"')).toBeLessThan(two.indexOf('id="cfg-hosting-fee"'));
    const storageBack = setup({ config: { ...TWO_COST_CONFIG, isActive: false, storageFeePerJokeMinute: 0.02 } });
    expect(storageBack).toContain('id="cfg-storage-fee"');
    expect(storageBack).not.toContain('cfg-shipping-small');
    const oldRound = setup();
    for (const id of ['cfg-shipping-small', 'cfg-storage-fee']) expect(oldRound).toContain(`id="${id}"`);
  });

  it('shows the stored arrival rate and starting balance (3 and $25 from the round)', () => {
    const stored = { ...between, ...leanConfigFromRound({ market_mode: 'LEAN', customers_per_minute_per_team: 3, starting_balance: 25 }) };
    expect(setup({ config: stored })).toMatch(/id="cfg-arrival-rate"[^>]*value="3"/);
    expect(setup({ config: stored })).toMatch(/id="cfg-starting-balance"[^>]*value="25"/);
  });

  it('lets the instructor edit the fees between rounds, and greys them out once the selected round has started', () => {
    expect(setup()).not.toMatch(/id="cfg-storage-fee"[^>]*disabled=""/);
    const locked = setup({ roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' } });
    expect(locked).toMatch(/id="cfg-storage-fee"[^>]*disabled=""/);
    for (const id of ['cfg-arrival-rate', 'cfg-buy-threshold', 'cfg-jitter', 'cfg-starting-balance']) {
      expect(locked).toMatch(new RegExp(`id="${id}"[^>]*disabled=""`));
    }
    expect(locked).toContain('title="Settings lock once the round starts"');
  });

  it('says inline why shipping fees that fall with batch size cannot be applied', () => {
    expect(setup({ config: { ...between, shippingFeeSmall: 4 } })).toContain('Shipping costs must rise with batch size: 1–4 jokes ≤ 5 jokes ≤ 6–10 jokes.');
    expect(setup()).not.toContain('Shipping costs must rise');
  });

  it('with nothing changed: "No changes." and Apply is disabled', () => {
    const out = setup();
    expect(out).toContain('No changes.');
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Apply<\/button>/);
  });

  /* The screen holds the edits (renderToStaticMarkup cannot type), so the tab is rendered
     with one edited value and the patch Apply would send for it. */
  const tabWith = (local: SetupValues, applyBlocked = false) => () => createElement(SetupTab, {
    local, setLocal: () => {}, canEditBudget: true, canEditPricing: true, canEditLean: true,
    pending: buildApplyUpdates({ local, config: between, canEditBudget: true, canEditPricing: true, canEditLean: true }),
    applyBlocked, feeNotice: null, onApply: () => {}, onReset: () => {},
  });

  it('changing one field shows "1 unsaved change.", outlines that field and enables Apply', () => {
    const out = renderWithGame(tabWith({ ...setupValuesOf(between), budget: 5 }), { user: instructor, config: between, roundStatuses: { ...lobbyStatuses } });
    expect(out).toContain('1 unsaved change.');
    expect(out).toMatch(/<button(?![^>]*disabled="")[^>]*>Apply 1 change<\/button>/);
    expect(out.match(/data-changed="true"/g)?.length).toBe(1);
    expect(out).toMatch(/data-changed="true"[^>]*>(?:(?!<\/div>).)*id="cfg-budget"/);
  });

  it('counts every change: three edits read "Apply 3 changes"', () => {
    const v = setupValuesOf(between);
    const out = renderWithGame(
      tabWith({ ...v, marketPrice: 2, fees: { ...v.fees, buyThreshold: 4.5, shippingFeeLarge: 4 } }),
      { user: instructor, config: between, roundStatuses: { ...lobbyStatuses } },
    );
    expect(out).toContain('3 unsaved changes.');
    expect(out).toContain('>Apply 3 changes</button>');
  });

  it('keeps Apply disabled while the shipping fees fall, even with changes', () => {
    const v = setupValuesOf(between);
    const out = renderWithGame(tabWith({ ...v, fees: { ...v.fees, shippingFeeSmall: 5 } }, true), { user: instructor, config: between, roundStatuses: { ...lobbyStatuses } });
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Apply 1 change<\/button>/);
  });

  it('while a round is ACTIVE: the lock banner shows and the ideal joke has no "Use defaults"', () => {
    const out = renderWithGame(onTab('setup'), { user: instructor, config: TEST_CONFIG, roundStatuses: { 1: 'ACTIVE', 2: 'CONFIGURED' } });
    expect(out).toContain('Round 1 is running. Settings are locked until it ends; the ideal joke is locked too.');
    expect(out).not.toContain('Use defaults');
    expect(out).toMatch(/id="cfg-budget"[^>]*disabled=""/);
    const lobby = setup();
    expect(lobby).toContain('Use defaults');
    expect(lobby).not.toContain('Settings are locked');
  });

  it('once both rounds have ended: settings are read-only', () => {
    const out = setup({ roundStatuses: { 1: 'ENDED', 2: 'ENDED' }, config: { ...between, round: 2 } });
    expect(out).toContain('Both rounds are over. Settings are read-only.');
    for (const id of ['cfg-budget', 'cfg-market-price', 'cfg-publishing', 'cfg-storage-fee']) {
      expect(out).toMatch(new RegExp(`id="${id}"[^>]*disabled=""`));
    }
    for (const dim of IDEAL_DIMENSIONS) expect(out).toMatch(new RegExp(`id="ideal-${dim.id}"[^>]*disabled=""`));
    expect(out).not.toContain('Use defaults');
  });

  it('keeps Reset game at the bottom', () => {
    const out = setup();
    expect(out).toContain('Reset game');
    expect(out.indexOf('Reset game')).toBeGreaterThan(out.indexOf('Hidden ideal joke'));
  });
});

/* POST /start on an ENDED round answers 409 "round already ended"
   (usecase/instructor.go): a round cannot be resumed, so the control bar offers
   Start only while the round it would start is CONFIGURED. There is no pause. */
describe('Instructor screen, the control bar', () => {
  const stopped = { ...TEST_CONFIG, isActive: false };
  // An ended Round 1 has Lean stats; without them the page falls back to the Classic charts.
  const r1Stats = {
    round_id: 1,
    leaderboard: [{
      rank: 1, team: { id: 1, name: 'Team 1' }, points: 0, total_sales: 0, unsold_jokes: 0, discarded_jokes: 0,
      batches_processed: 0, profit: 0, total_jokes: 0, published_jokes: 0,
      lean: { batches_submitted: 0, setup_cost: 0, carrying_cost: 0, avg_submit_to_publish_s: 0, avg_publish_to_first_sale_s: 0, batch_series: [] },
    }],
  };
  const startButton = (n: number) => new RegExp(`<button[^>]*>(?:(?!</button>).)*Start Round ${n}(?:(?!</button>).)*</button>`, 's');

  it('between rounds: the status sentence, the teammates switch, Start Round 2 and no Resume', () => {
    const out = renderWithGame(Instructor, {
      user: instructor, config: { ...stopped, round: 2 }, roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' }, instructorStatsRound1: r1Stats,
    });
    expect(out).toContain('Round 1 is over');
    expect(out).toContain('Show students their teammates, then start Round 2 when the room is ready.');
    expect(out).toMatch(/<input[^>]*type="checkbox"[^>]*role="switch"/);
    expect(out).toContain('Show students their teammates</label>');
    expect(out).toMatch(startButton(2));
    expect(out).not.toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Start Round 2/s);
    expect(out).not.toContain('Resume');
    expect(out).toMatch(/Round 1<small[^>]*>ended<\/small>/);
    expect(out).toMatch(/Round 2<small[^>]*>not started<\/small>/);
  });

  it('while Round 1 runs: the teams playing, and that customers keep arriving until the round is ended', () => {
    const roster = [1, 2].flatMap(t => [testUser(Role.JOKE_MAKER, t), testUser(Role.QUALITY_CONTROL, t)])
      .map((u, i) => ({ ...u, id: String(i + 10), user_id: i + 10 }));
    const out = renderWithGame(Instructor, { user: instructor, roster, config: TEST_CONFIG, roundStatuses: { 1: 'ACTIVE', 2: 'CONFIGURED' } });
    expect(out).toContain('2 teams playing. Customers keep arriving until you end the round.');
  });

  it('on the older arrival-window rule: when customers stop arriving (900 s reads 15:00)', () => {
    const roster = [1, 2].flatMap(t => [testUser(Role.JOKE_MAKER, t), testUser(Role.QUALITY_CONTROL, t)])
      .map((u, i) => ({ ...u, id: String(i + 10), user_id: i + 10 }));
    const out = renderWithGame(Instructor, {
      user: instructor, roster, config: { ...TEST_CONFIG, customersPerMinutePerTeam: 0, arrivalWindowSeconds: 900 }, roundStatuses: { 1: 'ACTIVE', 2: 'CONFIGURED' },
    });
    expect(out).toContain('Round 1 is running');
    expect(out).toContain('2 teams playing. Customers stop arriving at 15:00; end the round around then.');
    expect(out).toContain('End Round 1');
    expect(out).not.toMatch(startButton(1));
    expect(out).not.toContain('Resume');
    expect(out).not.toContain('Pause');
  });

  it('in the lobby: Start Round 1, and when customers arrive', () => {
    const out = renderWithGame(Instructor, {
      user: instructor, config: stopped, roundStatuses: { 1: 'CONFIGURED', 2: 'CONFIGURED' },
    });
    expect(out).toContain('Seat every pair, check the setup, then start. Customers arrive from Start until you end the round.');
    const windowed = renderWithGame(Instructor, {
      user: instructor, config: { ...stopped, customersPerMinutePerTeam: 0, arrivalWindowSeconds: 900 }, roundStatuses: { 1: 'CONFIGURED', 2: 'CONFIGURED' },
    });
    expect(windowed).toContain('Customers arrive over 15 minutes from Start.');
    expect(out).toMatch(startButton(1));
  });

  it('once both rounds have ended: Open debrief and no Start', () => {
    const out = renderWithGame(Instructor, {
      user: instructor, config: { ...stopped, round: 2 }, roundStatuses: { 1: 'ENDED', 2: 'ENDED' },
      instructorStatsRound2: { round_id: 2, leaderboard: [] },
    });
    expect(out).toContain('Both rounds ended. Open Debrief to compare the rounds.');
    expect(out).toContain('Open debrief');
    expect(out).not.toMatch(startButton(1));
    expect(out).not.toMatch(startButton(2));
    expect(out).not.toContain('Resume');
  });

  it('keeps the Round 2 segment disabled until Round 2 has started', () => {
    const before = renderWithGame(Instructor, {
      user: instructor, config: { ...stopped, round: 2 }, roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' }, instructorStatsRound1: r1Stats,
    });
    expect(before).toMatch(/<button[^>]*disabled=""[^>]*>Round 2<small/);
    const running = renderWithGame(Instructor, {
      user: instructor, config: { ...TEST_CONFIG, round: 2 }, roundStatuses: { 1: 'ENDED', 2: 'ACTIVE' },
    });
    expect(running).not.toMatch(/<button[^>]*disabled=""[^>]*>Round 2<small/);
    expect(running).toMatch(/Round 2<small[^>]*>running<\/small>/);
  });
});

/* The control bar is hook-free, so the test calls it and walks the element tree
   to press its buttons (renderToStaticMarkup cannot click). */
describe('ControlBar, the round control views and never retargets', () => {
  type El = { type: unknown; props: Record<string, any> };
  const textOf = (n: any): string =>
    n == null || typeof n === 'boolean' ? '' : typeof n === 'string' || typeof n === 'number' ? String(n)
      : Array.isArray(n) ? n.map(textOf).join('') : textOf(n.props?.children);
  const buttons = (n: any, acc: El[] = []): El[] => {
    if (Array.isArray(n)) n.forEach(c => buttons(c, acc));
    else if (n && typeof n === 'object' && 'props' in n) {
      if (n.type === 'button') acc.push(n);
      buttons(n.props.children, acc);
    }
    return acc;
  };
  const props = (over: Partial<ControlBarProps> = {}): ControlBarProps => ({
    statuses: { 1: 'ENDED', 2: 'CONFIGURED' }, viewRound: 1, onViewRound: vi.fn(),
    arrivalWindowSeconds: 900, teamsPlaying: 3, showTeammates: false, onShowTeammates: vi.fn(),
    onStart: vi.fn(), onEnd: vi.fn(), onOpenDebrief: vi.fn(), ...over,
  });

  it('locks Start while a start is in flight, so a second click cannot send another', () => {
    const idle = buttons(ControlBar(props())).find(b => textOf(b).startsWith('Start Round 2'))!;
    expect(idle.props.disabled).toBe(false);
    const busy = buttons(ControlBar(props({ starting: true }))).find(b => textOf(b).startsWith('Starting Round 2'))!;
    expect(busy.props.disabled).toBe(true);
  });

  it('pressing Round 1 changes the viewed round only, and Start still targets Round 2', () => {
    const p = props({ statuses: { 1: 'ENDED', 2: 'ACTIVE' }, viewRound: 2 });
    const r1 = buttons(ControlBar(p)).find(b => textOf(b).startsWith('Round 1'))!;
    r1.props.onClick();
    expect(p.onViewRound).toHaveBeenCalledWith(1);
    expect(p.onStart).not.toHaveBeenCalled();
    expect(p.onEnd).not.toHaveBeenCalled();

    const between = props({ viewRound: 1 });
    const labels = buttons(ControlBar(between)).map(textOf);
    expect(labels).toContain('Start Round 2');
    expect(labels).not.toContain('Start Round 1');
  });

  it('End Round asks the parent to confirm for both rounds', () => {
    for (const statuses of [{ 1: 'ACTIVE', 2: 'CONFIGURED' }, { 1: 'ENDED', 2: 'ACTIVE' }] as const) {
      const p = props({ statuses });
      const end = buttons(ControlBar(p)).find(b => textOf(b).startsWith('End Round'))!;
      end.props.onClick();
      expect(p.onEnd).toHaveBeenCalledTimes(1);
    }
  });
});

describe('Instructor screen, the hidden ideal joke (Setup tab)', () => {
  const between = { ...TEST_CONFIG, isActive: false };
  it('shows the stored ideal in the picker (Topic Animals selected)', () => {
    const out = renderWithGame(onTab('setup'), {
      user: instructor, roundStatuses: { 1: 'CONFIGURED', 2: 'CONFIGURED' },
      config: { ...between, idealProfile: { ...DEFAULT_IDEAL_PROFILE, TOPIC: 'Animals' } },
    });
    expect(out).toMatch(/<option value="Animals" selected="">Animals<\/option>/);
    expect(out).not.toMatch(/<option value="Work" selected="">/);
  });

  it('offers the backend strings as option values and labels, dimension by dimension', () => {
    const out = renderWithGame(onTab('setup'), { user: instructor, roundStatuses: { 1: 'CONFIGURED', 2: 'CONFIGURED' }, config: between });
    const options = [...out.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].filter(m => m[1] !== '');
    const expected = IDEAL_DIMENSIONS.flatMap(d => selectableCategories(d));
    expect(options.map(m => m[1])).toEqual(expected);
    expect(options.map(m => m[2].replace(/&amp;/g, '&'))).toEqual(expected);
    expect(text(out)).toContain('Saved as you make each change.');
  });
});

/* Five tabs under the control bar; the one open by default follows the phase
   (spec 6b): Teams in the lobby, Live during and between rounds, Debrief after Round 2. */
describe('Instructor screen, the tabs', () => {
  const stopped = { ...TEST_CONFIG, isActive: false };
  const selectedTab = (out: string) => out.match(/<button[^>]*role="tab"[^>]*aria-selected="true"[^>]*>([^<]*)</)?.[1];

  it('shows Live, Teams, Setup, Debrief and Compare as tabs in a tablist', () => {
    const out = renderWithGame(Instructor, { user: instructor });
    expect(out).toMatch(/role="tablist"/);
    const labels = [...out.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)</g)].map(m => m[1]);
    expect(labels).toEqual(['Live', 'Teams', 'Setup', 'Debrief', 'Compare']);
  });

  it('opens on Teams in the lobby, Live while a round runs or between rounds, and Debrief once both rounds ended', () => {
    const cases = [
      [{ 1: 'CONFIGURED', 2: 'CONFIGURED' }, 'Teams'],
      [{ 1: 'ACTIVE', 2: 'CONFIGURED' }, 'Live'],
      [{ 1: 'ENDED', 2: 'CONFIGURED' }, 'Live'],
      [{ 1: 'ENDED', 2: 'ACTIVE' }, 'Live'],
      [{ 1: 'ENDED', 2: 'ENDED' }, 'Debrief'],
    ] as const;
    for (const [roundStatuses, tab] of cases) {
      const out = renderWithGame(Instructor, { user: instructor, config: stopped, roundStatuses: { ...roundStatuses } });
      expect(selectedTab(out)).toBe(tab);
    }
  });

  it('commits no tab while both round statuses are still unknown (a reload before the first poll)', () => {
    const out = renderWithGame(Instructor, { user: instructor, config: stopped, roundStatuses: { 1: null, 2: null } });
    expect(selectedTab(out)).toBeUndefined();
    expect(out).not.toContain('Auto-assign');
    expect(out).toContain('Waiting for the round status.');
  });

  it('shows only the open tab: the settings on Setup, the leaderboard on Live, the team cards on Teams', () => {
    const live = renderWithGame(Instructor, { user: instructor, roundStatuses: { 1: 'ACTIVE', 2: 'CONFIGURED' } });
    expect(live).toContain('Live market');
    expect(live).not.toContain('cfg-arrival-rate');
    expect(live).not.toContain('Auto-assign');
    const setup = renderWithGame(onTab('setup'), { user: instructor });
    expect(selectedTab(setup)).toBe('Setup');
    expect(setup).toContain('cfg-arrival-rate');
    expect(setup).toContain('Reset game');
    expect(setup).not.toContain('Live market');
    const teams = renderWithGame(onTab('teams'), { user: instructor });
    expect(teams).toContain('Auto-assign');
    expect(teams).not.toContain('Live market');
  });
});

/* The Teams tab (spec 6b, 7.4): the lobby strip, one card per real team with a
   Joke Maker slot and a Marketing slot, the safe swap and an honest Auto-assign. */
describe('Instructor screen, the Teams tab', () => {
  const lobby: InstructorLobby = {
    round_id: 1,
    summary: { waiting: 4, assigned: 2, dropped: 0, team_count: 2 },
    teams: [
      { team: { id: 3, name: 'Team 3' }, members: [
        { user_id: 12, display_name: 'ama_kenji', role: 'JM' },
        { user_id: 13, display_name: 'noor_ben', role: 'MARKETING' },
      ] },
      { team: { id: 4, name: 'Team 4' }, members: [] },
    ],
    customers: [],
    unassigned: [20, 21, 22, 23].map(id => ({ user_id: id, display_name: `kim${id}_lee${id}`, status: 'WAITING' as const })),
  };
  const teamsTab = (over: Partial<ComponentProps<typeof TeamsTab>> = {}) => () => createElement(TeamsTab, over);
  const render = (over: Partial<ComponentProps<typeof TeamsTab>> = {}, l: InstructorLobby = lobby) =>
    renderWithGame(teamsTab(over), { user: instructor, instructorLobby: l });

  it('shows the lobby strip: the waiting count and Auto-assign for everyone, floor((4 + 2) / 2) = 3 teams', () => {
    const out = render();
    expect(out).toContain('Lobby: 4 pairs waiting');
    expect(out).toContain('Auto-assign 3 teams');
    expect(out).toContain('Kim20 and Lee20');
  });

  it('draws only real teams, with a Joke Maker and a Marketing slot, and no team id', () => {
    const out = render();
    expect(out).toContain('value="Team 3"');
    expect(out).not.toContain('Team 4');
    expect(out).not.toContain('ID:');
    expect(out).toContain('Joke Maker');
    expect(out).toContain('Marketing');
    expect(out).toContain('Ama and Kenji');
    expect(out).toContain('in this browser only');
  });

  it('turns Auto-assign off while either round runs, and keeps it in the lobby and between rounds', () => {
    const autoAssign = (out: string) => out.match(/<button([^>]*)>Auto-assign 3 teams<\/button>/)?.[1] ?? '';
    for (const roundStatuses of [{ 1: 'ACTIVE', 2: 'CONFIGURED' }, { 1: 'ENDED', 2: 'ACTIVE' }] as const) {
      const out = renderWithGame(teamsTab(), { user: instructor, instructorLobby: lobby, roundStatuses: { ...roundStatuses } });
      expect(autoAssign(out)).toContain('disabled=""');
      expect(out).toContain('Auto-assign is off while a round runs. Drag pairs to move them.');
    }
    for (const roundStatuses of [{ 1: 'CONFIGURED', 2: 'CONFIGURED' }, { 1: 'ENDED', 2: 'CONFIGURED' }] as const) {
      const out = renderWithGame(teamsTab(), { user: instructor, instructorLobby: lobby, roundStatuses: { ...roundStatuses } });
      expect(autoAssign(out)).not.toContain('disabled=""');
      expect(out).not.toContain('Auto-assign is off');
    }
  });

  it('labels each team name by the team id, not the editable name', () => {
    const out = renderWithGame(teamsTab(), { user: instructor, instructorLobby: lobby, teamNames: { '3': 'Owls' } });
    expect(out).toContain('aria-label="Name of team 3"');
    expect(out).toContain('value="Owls"');
    expect(out).not.toContain('aria-label="Name of Owls"');
  });

  it('keeps Auto-assign off until the first status poll lands (both statuses unknown after a refresh)', () => {
    const out = renderWithGame(teamsTab(), { user: instructor, instructorLobby: lobby, roundStatuses: { 1: null, 2: null } });
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Auto-assign 3 teams<\/button>/);
    expect(out).toContain('Checking the round status.');
  });

  it('asks "This reshuffles every team." before Auto-assign reshuffles existing teams', () => {
    expect(render({ initialConfirm: { kind: 'reshuffle' } })).toContain('This reshuffles every team.');
    expect(render()).not.toContain('This reshuffles every team.');
  });

  it('confirms a removal in the modal', () => {
    const out = render({ initialConfirm: { kind: 'remove', userId: 13, name: 'Noor and Ben' } });
    expect(out).toContain('Remove Noor and Ben?');
  });

  /* The board is hook-free, so the test calls it and walks its element tree to
     press buttons and drop pairs (renderToStaticMarkup cannot). */
  type El = { type: unknown; props: Record<string, any> };
  const walk = (n: any, pick: (el: El) => boolean, acc: El[] = []): El[] => {
    if (Array.isArray(n)) n.forEach(c => walk(c, pick, acc));
    else if (n && typeof n === 'object' && 'props' in n) {
      if (pick(n)) acc.push(n);
      walk(n.props.children, pick, acc);
    }
    return acc;
  };
  const boardProps = (over: Partial<TeamsBoardProps> = {}): TeamsBoardProps => ({
    teams: seatedTeams(lobby, {}), waiting: lobby.unassigned.map(u => ({ userId: u.user_id, name: u.display_name })),
    waitingCount: 4, autoAssignTeams: 3, totalPairs: 6, autoAssignOff: null, busyTeams: [], dropKey: null,
    onDropKey: vi.fn(), onRename: vi.fn(), onAutoAssign: vi.fn(), onConfirm: vi.fn(), onMove: vi.fn(), onExchange: vi.fn(), onSwap: vi.fn(),
    ...over,
  });

  it('Auto-assign with teams on the board asks first and does not assign', () => {
    const p = boardProps();
    const btn = walk(TeamsBoard(p), el => el.type === 'button' && String(el.props.children).startsWith('Auto-assign'))[0];
    btn.props.onClick();
    expect(p.onConfirm).toHaveBeenCalledWith({ kind: 'reshuffle' });
    expect(p.onAutoAssign).not.toHaveBeenCalled();
    const fresh = boardProps({ teams: [] });
    walk(TeamsBoard(fresh), el => el.type === 'button' && String(el.props.children).startsWith('Auto-assign'))[0].props.onClick();
    expect(fresh.onAutoAssign).toHaveBeenCalledTimes(1);
  });

  it('× asks the modal to confirm, never window.confirm', () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('window', { location: { search: '' }, confirm });
    const p = boardProps();
    const x = walk(TeamsBoard(p), el => el.type === 'button' && el.props['aria-label'] === 'Remove Ama and Kenji')[0];
    x.props.onClick({ preventDefault() {}, stopPropagation() {} });
    expect(p.onConfirm).toHaveBeenCalledWith({ kind: 'remove', userId: 12, name: 'Ama and Kenji' });
    expect(confirm).not.toHaveBeenCalled();
    vi.stubGlobal('window', { location: { search: '' } });
  });

  it('dropping a waiting pair into the open Marketing slot PATCHes role MARKETING on that team', () => {
    const jmOnly: InstructorLobby = { ...lobby, teams: [{ ...lobby.teams[0], members: [lobby.teams[0].members[0]] }] };
    const p = boardProps({ teams: seatedTeams(jmOnly, {}) });
    const slot = walk(TeamsBoard(p), el => el.props['data-seat'] === 'MARKETING' && el.props['data-team'] === 3)[0];
    slot.props.onDrop({ preventDefault() {}, dataTransfer: { getData: () => '20' } });
    expect(p.onMove).toHaveBeenCalledWith(20, { status: 'ASSIGNED', role: 'MARKETING', team_id: 3 });
  });

  it('dropping a waiting pair onto an occupied slot trades it with the occupant', () => {
    const p = boardProps();
    const slot = walk(TeamsBoard(p), el => el.props['data-seat'] === 'JM' && el.props['data-team'] === 3)[0];
    slot.props.onDrop({ preventDefault() {}, dataTransfer: { getData: () => '20' } });
    expect(p.onMove).not.toHaveBeenCalled();
    expect(p.onExchange).toHaveBeenCalledWith(
      { userId: 20, body: { status: 'ASSIGNED', role: 'JM', team_id: 3 }, undo: { status: 'WAITING', team_id: null } },
      { userId: 12, body: { status: 'WAITING', team_id: null } },
    );
  });

  it('a drag leaving into a child of the slot keeps the highlight', () => {
    const p = boardProps({ dropKey: '3:JM' });
    const slot = walk(TeamsBoard(p), el => el.props['data-seat'] === 'JM' && el.props['data-team'] === 3)[0];
    slot.props.onDragLeave({ currentTarget: { contains: () => true }, relatedTarget: {} });
    expect(p.onDropKey).not.toHaveBeenCalled();
    slot.props.onDragLeave({ currentTarget: { contains: () => false }, relatedTarget: null });
    expect(p.onDropKey).toHaveBeenCalledWith(null);
  });

  it('⇄ swaps the team\'s two roles through onSwap', () => {
    const p = boardProps();
    const sw = walk(TeamsBoard(p), el => el.type === 'button' && el.props['aria-label'] === 'Switch roles in Team 3')[0];
    sw.props.onClick({ preventDefault() {}, stopPropagation() {} });
    expect(p.onSwap).toHaveBeenCalledWith(3);
  });
});

describe('Instructor screen, the Debrief tab', () => {
  const lean = (profit: number) => ({ round_id: 1, leaderboard: [{
    rank: 1, team: { id: 4, name: 'Team 4' }, points: 0, total_sales: 3, unsold_jokes: 0, discarded_jokes: 0,
    batches_processed: 1, profit, total_jokes: 3, published_jokes: 3,
    lean: { batches_submitted: 1, setup_cost: 0, carrying_cost: 0, avg_submit_to_publish_s: 90, avg_publish_to_first_sale_s: 30, batch_series: [] },
  }] });

  it('before Round 2 starts: available once Round 2 has started', () => {
    const out = renderWithGame(onTab('debrief'), {
      user: instructor, config: { ...TEST_CONFIG, isActive: false, round: 2 }, roundStatuses: { 1: 'ENDED', 2: 'CONFIGURED' },
      instructorStatsRound1: lean(2),
    });
    expect(out).toContain('Round 1 vs Round 2');
    expect(out).toContain('Available once Round 2 has started');
  });

  it('once Round 2 has started: each team with the instructor\'s name for it', () => {
    const out = renderWithGame(onTab('debrief'), {
      user: instructor, config: { ...TEST_CONFIG, round: 2 }, roundStatuses: { 1: 'ENDED', 2: 'ACTIVE' },
      instructorStatsRound1: lean(2), instructorStatsRound2: { ...lean(5), round_id: 2 }, teamNames: { '4': 'The Quips' },
    });
    expect(out).toContain('The Quips');
    expect(out).toContain('+$3.00');
    expect(out).not.toContain('Available once Round 2 has started');
  });
});
