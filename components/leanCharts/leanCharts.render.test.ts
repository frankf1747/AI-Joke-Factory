import { describe, expect, it } from 'vitest';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NeverSoldChart } from './NeverSoldChart';
import { WipInventoryChart } from './WipInventoryChart';
import { DiscardsChart } from './DiscardsChart';
import { LearningCyclesChart } from './LearningCyclesChart';
import { cyclesForInstructor, discardsForInstructor } from '../../services/leanCharts';
import { leanChartsFixture } from '../../services/leanCharts.testdata';

const html = (el: ReactElement) => renderToStaticMarkup(el);
const res = leanChartsFixture();

describe('chart 1, % of jokes published but never sold', () => {
  it('shows its title, subtitle, legend and the empty state', () => {
    const out = html(createElement(NeverSoldChart, { data: null, teamNames: {} }));
    expect(out).toContain('% of jokes published but never sold');
    expect(out).toContain('Per team, highest first. Dashed line: the class.');
    for (const label of ['Published, never sold', 'Class']) expect(out).toContain(label);
    expect(out).toContain('No jokes published yet');
  });
  it('draws one bar per team, highest share first, with the count behind it', () => {
    const out = html(createElement(NeverSoldChart, { data: res, teamNames: { '1': 'Punchliners' } }));
    expect(out).not.toContain('No jokes published yet');
    expect(out).toContain('title="Punchliners: 2 of 4 published jokes never sold"');
    expect(out).toMatch(/50%.*2\/4/);
    expect(out.indexOf('Punchliners')).toBeLessThan(out.indexOf('Team 2'));
    expect(out).toContain('background:var(--chart-never-sold)');
    expect(out).toContain('title="Class: 22%"');
  });
  it('says when the data is unavailable', () => {
    expect(html(createElement(NeverSoldChart, { data: res, teamNames: {}, unavailable: true }))).toContain('Chart data unavailable, retrying.');
  });
});

describe('chart 2, Work-in-process inventory', () => {
  it('shows its title, subtitle, legend and the empty state before any sample', () => {
    const out = html(createElement(WipInventoryChart, { data: null, teamNames: {} }));
    expect(out).toContain('Work-in-process inventory');
    expect(out).toContain('Jokes waiting for Marketing, per team, most first. Click a team for its full chart.');
    for (const label of ['Waiting for Marketing', 'Class average']) expect(out).toContain(label);
    expect(out).not.toContain('Unsold on the market');
    expect(out).toContain('No batches sent yet');
  });
  it('ranks the teams, marks a count above the class average and states each peak on hover', () => {
    const out = html(createElement(WipInventoryChart, { data: res, teamNames: { '2': 'Zebras' } }));
    const names = [...out.matchAll(/font-semibold" style="color:var\(--ink\)" title="([^"]+)"/g)].map(m => m[1]);
    expect(names).toEqual(['Zebras', 'Team 1', 'Team 3']);
    expect(out).toMatch(/color:var\(--warn\)">5</);
    expect(out).toContain('<title>Zebras: peak 5 jokes waiting at 3 min</title>');
    expect(out).toContain('<title>Team 3: nothing waiting yet</title>');
    expect(out).toContain('fill="var(--chart-storage)" opacity="0.45"');
    expect(out).not.toContain('var(--chart-hosting)');
    expect(out).toContain('stroke-dasharray="3 2"');
  });
  it('keeps rows about 26 px tall (twenty teams fit) and links each row to its region', () => {
    const out = html(createElement(WipInventoryChart, { data: res, teamNames: {} }));
    expect(out).toMatch(/<svg viewBox="0 0 150 20"[^>]*height="20"/);
    const controls = [...out.matchAll(/aria-controls="([^"]+)"/g)].map(m => m[1]);
    expect(controls).toHaveLength(3);
    for (const id of controls) expect(out).toContain(`id="${id}"`);
  });
});

describe('chart 3, Jokes discarded by Marketing over time', () => {
  it('shows its title, subtitle and the empty state', () => {
    const out = html(createElement(DiscardsChart, { model: discardsForInstructor(null, null) }));
    expect(out).toContain('Jokes discarded by Marketing over time');
    expect(out).toContain('Running total across the class, per round.');
    expect(out).toContain('No batches sent yet');
  });
  it('draws a line per round when there are batches', () => {
    const out = html(createElement(DiscardsChart, { model: discardsForInstructor(res, null) }));
    expect(out).toContain('recharts-responsive-container');
    expect(out).toContain('>Round 1</span>');
  });
});

describe('chart 4, % of published jokes sold, by minute sent', () => {
  it('shows its title, subtitle and why it is empty', () => {
    const out = html(createElement(LearningCyclesChart, { model: cyclesForInstructor(null, null) }));
    expect(out).toContain('% of published jokes sold, by minute sent');
    expect(out).toContain('Batches sent in each minute, across the class.');
    expect(out).toContain('No batches sent yet');
  });
  it('lists one line per round in the legend and explains the hollow dots', () => {
    const out = html(createElement(LearningCyclesChart, { model: cyclesForInstructor(res, null) }));
    expect(out).toContain('>Round 1</span>');
    expect(out).toContain('Hollow dots: sent too late to judge yet.');
    expect(out).toContain('recharts-responsive-container');
  });
});
