import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { computeElectionTally, getEventBySlug, store } from '@/lib/store';
import { LiveArenaParticipant } from '@/components/LiveArenaParticipant';
import { FormsRunner } from '@/components/FormsRunner';
import { VotingBooth } from '@/components/VotingBooth';
import { ChronometerLoader } from '@/components/Loaders';

export const dynamic = 'force-dynamic';

export default async function EventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = getEventBySlug(slug);
  if (!event) {
    notFound();
  }

  const sections = store.sections.get(event.id) ?? [];
  const rawQuestions = store.questions.get(event.id) ?? [];
  // Security invariant: strip answer keys before passing to client components
  const publicQuestions = rawQuestions.map(({ answerKeyJson: _k, ...rest }) => rest);

  return (
    <div>
      <div className="px-5 pt-4 max-w-6xl mx-auto">
        <Link href="/" className="text-xs font-mono-tabular text-[var(--ink-secondary)] hover:text-[#1B4332]">
          ← The Editorial Ledger
        </Link>
      </div>

      {event.mode === 'LIVE_ARENA' && (
        <LiveArenaParticipant event={event} questions={publicQuestions} />
      )}

      {event.mode === 'FORM_MODE' && (
        <Suspense fallback={<ChronometerLoader title={event.customTitle} />}>
          <FormsRunner event={event} sections={sections} questions={publicQuestions} />
        </Suspense>
      )}

      {event.mode === 'VOTING_MODE' && (() => {
        const config = store.electionConfigs.get(event.id);
        const candidates = store.candidates.get(event.id) ?? [];
        const tally = computeElectionTally(event.id);
        if (!config) return notFound();
        return (
          <VotingBooth
            event={event}
            electionConfig={config}
            candidates={candidates}
            initialTally={tally}
          />
        );
      })()}
    </div>
  );
}
