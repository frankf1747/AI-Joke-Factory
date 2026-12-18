import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CustomerFeedbackCard, WhatCustomersJudge, copiesNote, soldText } from './CustomerFeedbackCard';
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
      good_dimensions: ['COMPLEXITY'], improve_dimensions: ['LENGTH'],
      dimensions: [
        { dimension: 'LENGTH', category: 'Long', landed: false },
        { dimension: 'TOPIC', category: 'Work', landed: true },
        { dimension: 'HUMOR_STYLE', category: 'Pun', landed: false },
      ],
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
  it('lists every published joke with no pop out', () => {
    const out = render();
    expect(out).toContain('Customer feedback');
    expect(out).toContain('data-tour="mk-feedback"');
    expect(out).toContain('3 published jokes, newest first.');
    for (const t of ['Corporate Comedy', 'Standup Sprawl', 'Two in One']) expect(out).toContain(t);
    expect(out).not.toContain('Pop out');
    expect(out).not.toContain('mk-expand');
    expect(out).toContain('overflow-y-auto');
  });

  it('marks a sold-out joke, states the limit, and explains a copy that sold out below it', () => {
    const card = (maxSales: number, sold: number) => renderToStaticMarkup(createElement(CustomerFeedbackCard, {
      maxSales, rows: toFeedbackRows({ jokes: [{ ...PAYLOAD.jokes[0], sold_count: sold, sold_out: true }] }, TEXTS),
    }));
    expect(card(20, 20)).toContain('Sold out, 20 sales');
    expect(card(20, 20)).toContain('A joke sells out after 20 sales.');
    expect(card(20, 20)).not.toContain(copiesNote(20));
    expect(card(20, 8)).toContain('Sold out, 8 sales');
    expect(card(20, 8)).toContain(copiesNote(20));
    expect(soldText(0, true)).toBe('Sold out');
    expect(render()).not.toMatch(/sold out|sells out/i);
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

  it('gives a sold joke a red box with its level per missed criterion, and a green box with the name only per landed one', () => {
    const out = render();
    const sold = out.slice(out.indexOf('data-feedback-joke="9101"'), out.indexOf('data-feedback-joke="9100"'));
    expect(sold.match(/<li /g)).toHaveLength(6);
    expect(sold.match(/var\(--missed-bg\)/g)).toHaveLength(2);
    expect(sold.match(/var\(--landed-bg\)/g)).toHaveLength(4);
    expect(sold.match(/lucide-thumbs-down/g)).toHaveLength(2);
    expect(sold.match(/lucide-thumbs-up/g)).toHaveLength(4);
    // Missed boxes show the joke's own level.
    // (`leading-tight">X<` is a box's level line; the hover tips list every level by name.)
    expect(sold).toContain('leading-tight">Simple<');
    expect(sold).toContain('leading-tight">Heavy<');
    // Landed boxes show the criterion's name, never the level.
    expect(sold).toContain('>Humor Style<');
    for (const level of ['Short', 'Self-deprecating', 'Strong', 'Animals|Work', 'Animals, Work', 'Animals and Work']) expect(sold).not.toContain(`leading-tight">${level}<`);
    expect(sold).not.toMatch(/This joke: (Short|Self-deprecating|Strong|Animals)/);
    expect(sold).toContain('Customers liked this joke on it.');
  });

  it('gives an unsold joke the same boxes, with the missed levels', () => {
    const out = render();
    const unsold = out.slice(out.indexOf('data-feedback-joke="9100"'), out.indexOf('data-feedback-joke="9102"'));
    expect(unsold.match(/<li /g)).toHaveLength(3);
    expect(unsold).toContain('>Long<');
    expect(unsold).toContain('>Pun<');
    expect(unsold.match(/lucide-thumbs-up/g)).toHaveLength(1);
    expect(unsold).not.toContain('>Work<');
  });

  it('shows no boxes before the customers have judged a joke, and all green when nothing missed', () => {
    const out = render();
    expect(out.slice(out.indexOf('data-feedback-joke="9102"'))).not.toContain('<li ');
    const allLanded = render({ jokes: [{
      joke_id: 9103, joke_title: 'Spot On', was_bought: true, sold_count: 4,
      good_dimensions: [], improve_dimensions: [],
      dimensions: SOLD_DIMS.map(d => ({ ...d, landed: true })),
    }] });
    expect(allLanded.match(/var\(--landed-bg\)/g)).toHaveLength(6);
    expect(allLanded).not.toContain('var(--missed-bg)');
  });

  it('puts each box\'s definition, levels and this joke\'s level in its hover text', () => {
    const out = render();
    expect(out).toContain('How long the joke is, counted in words.');
    // Glossed levels are a bullet list, one level per line.
    expect(out).toMatch(/<ul[^>]*list-disc[^>]*>\s*<li><span class="font-semibold">Short<\/span><span class="opacity-80">: up to 15 words<\/span><\/li>/);
    expect(out).toContain('<span class="font-semibold">Long</span><span class="opacity-80">: over 40 words</span>');
    expect(out).not.toContain('Short (up to 15 words), Medium');
    // Bare topic names stay on one line.
    expect(out).toContain('Levels: Work, Relationships, Family');
    expect(out).toContain('This joke: Long. Customers did not like it.');
    expect(out).toContain('This joke: Heavy. Customers did not like it.');
    expect(out).toMatch(/aria-describedby="[^"]+"/);
  });

  it('puts the full joke under its title', () => {
    const out = render();
    expect(out).toContain('My dog joined the standup and still said nothing useful.');
  });

  it('still warns about several jokes published as one', () => {
    expect(render()).toContain('This is 2 jokes published as one, so no customer will buy it.');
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
