import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CustomerFeedbackCard, WhatCustomersJudge, soldText } from './CustomerFeedbackCard';
import { DIMENSIONS } from '../config/dimensions';
import { toFeedbackRows, jokeTextsOf } from '../views/feedback';
import type { TeamFeedbackResponse } from '../types/api';

const SOLD_DIMS = [
  { dimension: 'LENGTH', category: 'Short', landed: true },
  { dimension: 'TOPIC', category: 'Animals|Work', landed: true },
  { dimension: 'HUMOR_STYLE', category: 'Self-deprecating', landed: true },
  { dimension: 'COMPLEXITY', category: 'Simple', landed: false },
  { dimension: 'WORDPLAY', category: 'Heavy', landed: false },
  { dimension: 'TITLE_FIT', category: 'Strong', landed: true },
] as const;

const PAYLOAD: TeamFeedbackResponse = {
  jokes: [
    {
      joke_id: 9101, joke_title: 'Corporate Comedy', was_bought: false, sold_count: 3,
      good_dimensions: ['TOPIC'], improve_dimensions: ['WORDPLAY'], dimensions: [...SOLD_DIMS],
    },
    {
      joke_id: 9100, joke_title: 'Standup Sprawl', was_bought: false, sold_count: 0,
      good_dimensions: ['COMPLEXITY'], improve_dimensions: ['LENGTH'], dimensions: [],
    },
    {
      joke_id: 9102, joke_title: 'Two in One', was_bought: false, sold_count: 0, joke_count: 2,
      good_dimensions: [], improve_dimensions: [], dimensions: [],
    },
  ],
};

const TEXTS = jokeTextsOf([{ jokes: [
  { joke_id: 9100, joke_text: 'A standup that sprawls.' },
  { joke_id: 9101, joke_text: 'My dog joined the standup and still said nothing useful.' },
] }]);

const render = (payload: TeamFeedbackResponse = PAYLOAD) =>
  renderToStaticMarkup(createElement(CustomerFeedbackCard, { rows: toFeedbackRows(payload, TEXTS) }));

describe('CustomerFeedbackCard', () => {
  it('lists every released joke with no pop out', () => {
    const out = render();
    expect(out).toContain('Customer feedback');
    expect(out).toContain('data-tour="mk-feedback"');
    expect(out).toContain('3 released jokes, newest first.');
    for (const t of ['Corporate Comedy', 'Standup Sprawl', 'Two in One']) expect(out).toContain(t);
    expect(out).not.toContain('Pop out');
    expect(out).not.toContain('mk-expand');
    expect(out).toContain('overflow-y-auto');
  });

  it('shows how many times each joke sold, top right', () => {
    expect(soldText(0)).toBe('Not sold yet');
    expect(soldText(1)).toBe('Sold once');
    expect(soldText(3)).toBe('Sold 3 times');
    const out = render();
    expect(out).toContain('Sold 3 times');
    expect(out).toContain('Not sold yet');
    expect(out).not.toContain('Has a buyer');
  });

  it('gives a sold joke six level boxes, green with a thumbs up or dark red with a thumbs down', () => {
    const out = render();
    const sold = out.slice(out.indexOf('data-feedback-joke="9101"'), out.indexOf('data-feedback-joke="9100"'));
    expect(sold.match(/<li /g)).toHaveLength(6);
    expect(sold.match(/var\(--landed-bg\)/g)).toHaveLength(4);
    expect(sold.match(/var\(--missed-bg\)/g)).toHaveLength(2);
    expect(sold.match(/lucide-thumbs-up/g)).toHaveLength(4);
    expect(sold.match(/lucide-thumbs-down/g)).toHaveLength(2);
    // The level shows as the joke's own category; two topics read as one phrase.
    expect(sold).toContain('Animals and Work');
    expect(sold).toContain('Self-deprecating');
  });

  it('gives an unsold joke no boxes', () => {
    const out = render();
    const unsold = out.slice(out.indexOf('data-feedback-joke="9100"'));
    expect(unsold).not.toContain('<li ');
  });

  it('puts each box\'s definition, levels and this joke\'s level in its hover text', () => {
    const out = render();
    expect(out).toContain('How long the joke is, counted in words.');
    expect(out).toContain('Levels: Short (up to 15 words), Medium (16 to 40 words), Long (over 40 words).');
    expect(out).toContain('This joke: Short. Customers liked it.');
    expect(out).toContain('This joke: Heavy. Customers did not like it.');
    expect(out).toMatch(/aria-describedby="[^"]+"/);
  });

  it('puts the full joke under its title', () => {
    const out = render();
    expect(out).toContain('My dog joined the standup and still said nothing useful.');
  });

  it('still warns about several jokes released as one', () => {
    expect(render()).toContain('This is 2 jokes released as one, so no customer will buy it.');
  });

  it('says so when nothing has been released', () => {
    expect(render({ jokes: [] })).toContain('No feedback yet.');
  });
});

describe('WhatCustomersJudge', () => {
  it('shows only the six labels, each with its definition and levels on hover', () => {
    const out = renderToStaticMarkup(createElement(WhatCustomersJudge));
    expect(out).toContain('What customers judge');
    expect(out.match(/<li /g)).toHaveLength(DIMENSIONS.length);
    for (const d of DIMENSIONS) expect(out).toContain(`>${d.label}<`);
    expect(out).toContain('The main thing that makes the joke funny.');
    expect(out).toContain('How well the title you write names what the joke is about.');
    expect(out).not.toContain('Pop out');
    expect(out).not.toContain('criteria.');
  });
});
