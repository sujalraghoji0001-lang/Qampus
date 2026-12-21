'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ClassicButton, ClassicLinkButton } from '@/components/ClassicButton';

interface PollSnapshot {
  id: string;
  code: string;
  question: string;
  description: string;
  anonymityMode: 'ANONYMOUS' | 'ANNOUNCED';
  allowMultiple: boolean;
  status: 'OPEN' | 'CLOSED';
  totalVoters: number;
  totalVotes: number;
  options: Array<{
    id: string;
    label: string;
    count: number;
    percentage: number;
    voters: string[];
  }>;
}

export default function HostPollResultsPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const [poll, setPoll] = useState<PollSnapshot | null>(null);
  const [showPercent, setShowPercent] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!code) return;
    const es = new EventSource(`/api/polls/${encodeURIComponent(code)}/stream`);
    es.onmessage = (ev) => {
      try {
        setPoll(JSON.parse(ev.data) as PollSnapshot);
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [code]);

  async function toggleStatus() {
    if (!poll) return;
    const next = poll.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    const res = await fetch(`/api/polls/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      const d = (await res.json()) as { poll: PollSnapshot };
      setPoll(d.poll);
    }
  }

  if (!poll) {
    return (
      <main className="max-w-3xl mx-auto px-5 py-16 text-center text-sm text-[var(--ink-secondary)]">
        Loading live poll results...
      </main>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-5 py-8 sm:px-10 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b editorial-rule pb-5">
        <div>
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#9B2226]">
            {poll.anonymityMode === 'ANONYMOUS' ? 'Anonymous' : 'Announced'} Poll Results
          </p>
          <h1 className="font-display text-3xl">{poll.question}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-lg border-2 border-[#B4831D] bg-white px-4 py-1.5 text-center">
            <p className="text-[10px] uppercase tracking-widest text-[var(--ink-secondary)]">Poll Code</p>
            <p className="font-mono-tabular text-xl font-bold">{poll.code}</p>
          </div>
          <ClassicButton
            variant="secondary"
            size="sm"
            onClick={() => {
              navigator.clipboard?.writeText(`${window.location.origin}/poll/${poll.code}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            {copied ? 'Link Copied!' : 'Copy Link'}
          </ClassicButton>
          <ClassicLinkButton href="/host" variant="ghost" size="sm">
            ← Dashboard
          </ClassicLinkButton>
        </div>
      </header>
      <main id="main-content">

      <div className="editorial-card rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--ink-secondary)]">
            <strong className="text-[var(--ink-primary)] font-mono-tabular">{poll.totalVoters}</strong> voter(s) ·{' '}
            {poll.status} · Participant view:{' '}
            <Link href={`/poll/${poll.code}`} className="underline text-[#1B4332]">
              /poll/{poll.code}
            </Link>
          </p>
          <div className="flex gap-2">
            <ClassicButton
              variant={showPercent ? 'brass' : 'secondary'}
              size="sm"
              aria-pressed={showPercent}
              onClick={() => setShowPercent((v) => !v)}
            >
              {showPercent ? 'Hide %' : 'Show %'}
            </ClassicButton>
            <ClassicButton variant="secondary" size="sm" onClick={toggleStatus}>
              {poll.status === 'OPEN' ? 'Close Poll' : 'Reopen Poll'}
            </ClassicButton>
          </div>
        </div>

        <div className="space-y-4">
          {poll.options.map((o) => (
            <div key={o.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">{o.label}</span>
                <span className="font-mono-tabular font-semibold">
                  {o.count} vote{o.count === 1 ? '' : 's'}
                  {showPercent ? ` (${o.percentage}%)` : ''}
                </span>
              </div>
              <div
                className="h-3 rounded-full bg-[#E2DDD3] overflow-hidden"
                role="progressbar"
                aria-label={`${o.label} vote share`}
                aria-valuenow={Math.round(o.percentage)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full w-full origin-left bg-[#1B4332] transition-transform duration-500 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, o.percentage / 100))})` }}
                />
              </div>
              {poll.anonymityMode === 'ANNOUNCED' && o.voters.length > 0 && (
                <p className="text-[11px] text-[var(--ink-secondary)]">
                  Voted by: {o.voters.join(', ')}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
      </main>
    </div>
  );
}
