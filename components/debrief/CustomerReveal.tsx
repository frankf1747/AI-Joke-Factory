/* "What customers wanted": each round's hidden customer, the AI's example of a joke written for
   it, and the jokes that sold most. Shown only once the class is over (DebriefTab): the Debrief
   may be on the projector between the rounds. */
import React, { useEffect, useState } from 'react';
import { Card } from '../ui';
import { IDEAL_DIMENSIONS, idealText } from '../../config/dimensions';
import { instructorService } from '../../services/instructorService';
import { customerService } from '../../services/customerService';
import { bestSellers } from '../../services/debriefStory';
import { IdealExampleCard } from '../instructor/IdealExampleCard';
import { TopicDemand } from './TopicDemand';
import type { ApiMarketItem, RoundId } from '../../types';
import type { TopicDemandResponse } from '../../types/api';

export interface RoundReveal {
  profile: Record<string, string> | null;
  best: ApiMarketItem[];
  /** Null when it cannot be read (an older backend): the topics then show without their numbers. */
  demand: TopicDemandResponse | null;
}

const RETRY_MS = 5000;

/** One ended round's customer and best sellers; null until read. Retries until it has them. */
function useRoundReveal(roundId: number | null): RoundReveal | null {
  const [reveal, setReveal] = useState<RoundReveal | null>(null);
  useEffect(() => {
    setReveal(null);
    if (roundId == null) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      try {
        const [config, market, demand] = await Promise.all([
          instructorService.getRoundConfig(roundId), customerService.market(roundId as RoundId),
          instructorService.topicDemand(roundId).catch(() => null),
        ]);
        if (!stopped) setReveal({ profile: config.round?.ideal_profile ?? null, best: bestSellers(market?.items ?? []), demand: demand?.topics?.length ? demand : null });
      } catch {
        if (!stopped) timer = setTimeout(read, RETRY_MS);
      }
    };
    void read();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [roundId]);
  return reveal;
}

export const RevealColumn: React.FC<{ round: 1 | 2; reveal: RoundReveal | null; teamNames: Record<string, string>; children?: React.ReactNode }> = ({
  round, reveal, teamNames, children,
}) => (
  <section aria-label={`Round ${round} customer`} className="min-w-0">
    <h4 className="mb-2 text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>Round {round}</h4>
    {!reveal ? <p className="text-sm" style={{ color: 'var(--ink-3)' }}>Loading this round&apos;s customer.</p> : (
      <>
        {reveal.demand && <TopicDemand demand={reveal.demand} />}
        <dl className="mb-4 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 text-[13.5px]">
          {IDEAL_DIMENSIONS.filter(d => d.id !== 'TOPIC' || !reveal.demand).map(d => (
            <React.Fragment key={d.id}>
              <dt style={{ color: 'var(--ink-3)' }}>{d.label}</dt>
              <dd className="m-0 font-medium" style={{ color: 'var(--ink)' }}>{reveal.profile?.[d.id] ? idealText(d.id, reveal.profile[d.id]) : '–'}</dd>
            </React.Fragment>
          ))}
        </dl>
        {children}
        <h5 className="mb-1.5 text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>Best sellers</h5>
        {reveal.best.length === 0 ? <p className="text-sm" style={{ color: 'var(--ink-3)' }}>No joke sold in this round.</p> : (
          <ol className="m-0 list-none space-y-2.5 p-0">
            {reveal.best.map(j => (
              <li key={j.joke_id} className="text-[13.5px]">
                <span className="flex items-baseline justify-between gap-3">
                  <b className="min-w-0 font-semibold" style={{ color: 'var(--ink)' }}>{j.joke_title}</b>
                  <span className="shrink-0 whitespace-nowrap" style={{ color: 'var(--ink-3)' }}>{`${teamNames[String(j.team_id)] || j.team_name}, ${j.sold_count} sold`}</span>
                </span>
                <span className="joke-font mt-0.5 block leading-relaxed" style={{ color: 'var(--ink-2)' }}>{j.joke_text}</span>
              </li>
            ))}
          </ol>
        )}
      </>
    )}
  </section>
);

export const CustomerReveal: React.FC<{ roundIds: { 1: number | null; 2: number | null }; teamNames: Record<string, string> }> = ({ roundIds, teamNames }) => {
  const r1 = useRoundReveal(roundIds[1]);
  const r2 = useRoundReveal(roundIds[2]);
  return (
    <Card title="What customers wanted" subtitle="The hidden customers of each round, and the jokes that sold most.">
      <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-2">
        {([[1, r1], [2, r2]] as const).map(([n, reveal]) => (
          <RevealColumn key={n} round={n} reveal={reveal} teamNames={teamNames}>
            <IdealExampleCard roundId={roundIds[n] as RoundId | null} status="ENDED" />
          </RevealColumn>
        ))}
      </div>
    </Card>
  );
};
