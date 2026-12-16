/* One round's hidden topics: how many customers wanted each, how many jokes the class published
   about it, and its share of sales. The gap between the first and last column is the point of
   the table, so both are shares of their own total. Read from GET .../topic-demand. */
import React from 'react';
import { pctOf } from '../../services/debriefStory';
import type { TopicDemandResponse } from '../../types/api';

const CELL = 'py-1 pl-3 text-right font-mono tabular-nums';

export const TopicDemand: React.FC<{ demand: TopicDemandResponse }> = ({ demand }) => {
  const rows = [
    ...demand.topics.map(t => ({ ...t, name: t.topic, wanted: t.customers as number | null })),
    { name: 'Other topics', wanted: null, jokes: demand.other.jokes, sales: demand.other.sales },
  ];
  const line = { borderTop: '1px solid var(--rule)' };
  return (
    <div className="mb-4">
      <table className="w-full border-collapse text-[13.5px]" aria-label="Topics customers wanted">
        <thead>
          <tr className="text-[12.5px]" style={{ color: 'var(--ink-3)' }}>
            <th scope="col" className="py-1 text-left font-medium">Topic</th>
            {['Customers', 'Jokes published', 'Sales'].map(h => <th key={h} scope="col" className="py-1 pl-3 text-right font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.name} style={{ ...line, color: r.wanted === null ? 'var(--ink-3)' : 'var(--ink)' }}>
              <th scope="row" className={`py-1 text-left ${r.wanted === null ? 'font-normal' : 'font-medium'}`}>{r.name}</th>
              <td className={CELL} title={r.wanted === null ? undefined : `${r.wanted} of ${demand.customers} customers`}>
                {r.wanted === null ? '–' : `${pctOf(r.wanted, demand.customers)}%`}
              </td>
              <td className={CELL}>{r.jokes}</td>
              <td className={CELL} title={`${r.sales} of ${demand.sales} sales`}>{pctOf(r.sales, demand.sales)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[12.5px]" style={{ color: 'var(--ink-3)' }}>
        {demand.topics.length > 1 ? 'A joke about two of these topics counts on both rows; each sale counts once.' : 'Every customer wanted the same topic.'}
      </p>
    </div>
  );
};
