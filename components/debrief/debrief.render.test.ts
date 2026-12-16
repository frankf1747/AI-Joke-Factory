import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JokeOutcomesChart } from './JokeOutcomesChart';
import { BarDotChart } from './BarDotChart';
import { RevealColumn } from './CustomerReveal';
import { DebriefTab } from '../instructor/DebriefTab';
import { averageWipByRound, jokeOutcomes, neverSoldByRound } from '../../services/debriefStory';
import { leanChartsFixture } from '../../services/leanCharts.testdata';
import { EMPTY_LEAN_CHARTS_STATE } from '../../services/useLeanCharts';
import { renderWithGame } from '../../views/testing/renderWithGame';
import { DEFAULT_IDEAL_PROFILE, idealText } from '../../config/dimensions';
import type { ApiMarketItem } from '../../types';

const res = leanChartsFixture();

describe('What happened to every joke', () => {
  it('stacks green at the bottom, orange, then grey on top, and prints each number', () => {
    const out = renderToStaticMarkup(createElement(JokeOutcomesChart, { rounds: [jokeOutcomes(1, res, true)!] }));
    const bar = [...out.matchAll(/title="Round 1, ([^:]+): (\d+) of 13[^"]*"[^>]*background:(var\([^)]+\))/g)].map(m => m.slice(1));
    expect(bar).toEqual([
      ['Wasted, never published', '4', 'var(--chart-discards)'],
      ['Published, never sold', '2', 'var(--chart-unsold)'],
      ['Published, sold', '7', 'var(--selling)'],
    ]);
    expect(out).toContain('Round 1: 13 jokes made, 54% sold.');
  });
});

describe('the bar and dot chart', () => {
  const draw = (model: ReturnType<typeof neverSoldByRound>) =>
    renderToStaticMarkup(createElement(BarDotChart, { title: 'T', subtitle: 'S', model }));
  it('has a bar and a dot per team once Round 2 has started, and only bars before', () => {
    const both = draw(averageWipByRound(res, res));
    expect(both.match(/data-mark="bar"/g)).toHaveLength(2);
    expect(both.match(/data-mark="dot"/g)).toHaveLength(2);
    const one = draw(averageWipByRound(res, null));
    expect(one).not.toContain('data-mark="dot"');
    expect(one).not.toContain('Round 2');
  });
  it('fits 20 teams at 25 px a row', () => {
    const teams = Array.from({ length: 20 }, (_, i) => ({ ...res.teams[0], team_id: i + 1, team_name: `Team ${i + 1}` }));
    expect(draw(neverSoldByRound(leanChartsFixture({ teams }), null)).match(/h-\[25px\]/g)).toHaveLength(20);
  });
});

describe('the Debrief tab', () => {
  const tab = (s1: string, s2: string) => renderWithGame(() => createElement(DebriefTab, {
    statsR1: null, statsR2: null, round2Started: s2 !== 'CONFIGURED', roundIds: { 1: 1, 2: 2 }, roundStatuses: { 1: s1, 2: s2 },
    leanRounds: { 1: true, 2: true }, chartsR1: { ...EMPTY_LEAN_CHARTS_STATE, data: res },
    chartsR2: s2 === 'CONFIGURED' ? EMPTY_LEAN_CHARTS_STATE : { ...EMPTY_LEAN_CHARTS_STATE, data: res },
  }));
  it('tells the story in order, and shows the hidden customers only once the class is over', () => {
    const out = tab('ENDED', 'ENDED');
    const at = ['What happened to every joke', '% of jokes published but never sold', 'Work-in-process inventory',
      'Jokes discarded by Marketing over time', 'What customers wanted', 'Round 1 vs Round 2'].map(t => out.indexOf(`>${t}<`));
    expect(at.every(i => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const [s1, s2] of [['ACTIVE', 'CONFIGURED'], ['ENDED', 'CONFIGURED'], ['ENDED', 'ACTIVE']]) {
      expect(tab(s1, s2)).not.toContain('What customers wanted');
    }
  });
  it('shows Round 1 alone between the rounds, and one sentence before Round 1', () => {
    expect(tab('ENDED', 'CONFIGURED')).toContain('Round 1: 13 jokes made, 54% sold.');
    expect(tab('CONFIGURED', 'CONFIGURED')).toContain('Round 1 appears here once it starts');
  });
});

describe('a round\'s hidden customer', () => {
  it('lists the six levels and the best sellers with their team and sales', () => {
    const best = [{ joke_id: 1, joke_title: 'Cat CEO', joke_text: 'It took a nap.', team_id: 2, team_name: 'Team 2', sold_count: 7 }] as ApiMarketItem[];
    const out = renderToStaticMarkup(createElement(RevealColumn, { round: 1, reveal: { profile: DEFAULT_IDEAL_PROFILE, best, demand: null }, teamNames: { '2': 'Zebras' } }));
    for (const [id, v] of Object.entries(DEFAULT_IDEAL_PROFILE)) expect(out).toContain(`>${idealText(id, v)}</dd>`);
    expect(out).toContain('Zebras, 7 sold');
  });

  it('puts each topic\'s share of customers beside its share of sales', () => {
    const demand = {
      round_id: 1, customers: 100, sales: 20, other: { jokes: 2, sales: 2 },
      topics: [
        { topic: 'Work', share: 50, customers: 50, jokes: 4, sales: 10 },
        { topic: 'Animals', share: 30, customers: 30, jokes: 3, sales: 3 },
        { topic: 'Food', share: 20, customers: 20, jokes: 3, sales: 5 },
      ],
    };
    const out = renderToStaticMarkup(createElement(RevealColumn, { round: 1, reveal: { profile: DEFAULT_IDEAL_PROFILE, best: [], demand }, teamNames: {} }));
    const rows = [...out.matchAll(/<tr[^>]*><th scope="row".*?<\/tr>/g)].map(m => [...m[0].matchAll(/>([^<>]+)</g)].map(x => x[1]));
    expect(rows).toEqual([
      ['Work', '50%', '4', '50%'], ['Animals', '30%', '3', '15%'], ['Food', '20%', '3', '25%'], ['Other topics', '–', '2', '10%'],
    ]);
    expect(out).not.toContain('Work 50%, Animals 30%'); // the table replaces the line
  });
});
