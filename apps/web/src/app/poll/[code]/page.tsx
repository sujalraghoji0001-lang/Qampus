'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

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

function getOrCreateVoterToken(): string {
  try {
    const key = 'platform-poll-voter-token';
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const token = crypto.randomUUID();
    localStorage.setItem(key, token);
    return token;
  } catch {
    return `guest-${Math.random().toString(36).slice(2)}`;
  }
}

export default function ParticipantPollPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();

  const [poll, setPoll] = useState<PollSnapshot | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [voterName, setVoterName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [showPercent, setShowPercent] = useState(false);
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptHash, setReceiptHash] = useState<string | null>(null);
  const [hasVoted, setHasVoted] = useState(false);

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
    es.onerror = () => {
      fetch(`/api/polls/${encodeURIComponent(code)}`).then((r) => {
        if (!r.ok) setNotFound(true);
      });
    };
    return () => es.close();
  }, [code]);

  async function castVote(optionIds: string[]) {
    if (!poll || poll.status !== 'OPEN') return;
    setError(null);

    if (poll.anonymityMode === 'ANNOUNCED' && !voterName.trim()) {
      setError('Enter your name before voting in an Announced poll.');
      return;
    }

    setVoting(true);
    const res = await fetch(`/api/polls/${encodeURIComponent(code)}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        voterToken: getOrCreateVoterToken(),
        voterName: poll.anonymityMode === 'ANNOUNCED' ? voterName.trim() : undefined,
        optionIds,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      error?: string;
      poll?: PollSnapshot;
      receiptHash?: string | null;
    };
    setVoting(false);
    if (!res.ok) {
      setError(d.error ?? 'Vote could not be recorded.');
      return;
    }
    if (d.poll) setPoll(d.poll);
    setHasVoted(true);
    if (d.receiptHash) setReceiptHash(d.receiptHash);
  }

  function handleOptionClick(optId: string) {
    if (!poll || poll.status !== 'OPEN') return;
    if (!poll.allowMultiple) {
      setSelected([optId]);
      // Instant WhatsApp-style single-tap vote!
      castVote([optId]);
      return;
    }
    const next = selected.includes(optId)
      ? selected.filter((x) => x !== optId)
      : [...selected, optId];
    setSelected(next);
  }

  if (notFound) {
    return (
      <main className="max-w-xl mx-auto px-5 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl">Poll Not Found</h1>
        <Link href="/">
          <ClassicButton variant="secondary" size="sm">
            ← Back to Home
          </ClassicButton>
        </Link>
      </main>
    );
  }

  if (!poll) {
    return (
      <main className="max-w-xl mx-auto px-5 py-16 text-center text-sm text-[var(--ink-secondary)]">
        Loading poll...
      </main>
    );
  }

  return (
    <main className="max-w-xl mx-auto px-5 py-10 space-y-6">
      <div className="flex items-center justify-between text-xs font-mono-tabular text-[var(--ink-secondary)]">
        <span>
          {poll.anonymityMode === 'ANONYMOUS' ? 'Anonymous' : 'Announced'} Poll · {poll.code}
        </span>
        <Link href="/" className="hover:underline">
          ← Home
        </Link>
      </div>

      {/* WhatsApp Polls-inspired crisp card with refined editorial aesthetic */}
      <section className="editorial-card rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium text-[#FAF8F4] ${
                poll.anonymityMode === 'ANONYMOUS' ? 'bg-[#9B2226]' : 'bg-[#1B4332]'
              }`}
            >
              {poll.anonymityMode === 'ANONYMOUS' ? 'Anonymous Vote' : 'Announced Vote'}
            </span>
            <span className="font-mono-tabular text-xs text-[var(--ink-secondary)]">
              {poll.status === 'OPEN' ? 'LIVE' : 'CLOSED'} · {poll.totalVoters} voter{poll.totalVoters === 1 ? '' : 's'}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl leading-snug">{poll.question}</h1>
          {poll.description && <p className="text-sm text-[var(--ink-secondary)]">{poll.description}</p>}
          <p className="text-xs text-[var(--ink-secondary)]">
            {poll.allowMultiple ? 'Select one or more options' : 'Select one option'}
          </p>
        </div>

        {poll.anonymityMode === 'ANNOUNCED' && poll.status === 'OPEN' && (
          <div>
            <label htmlFor="poll-voter-name" className="block text-xs font-medium mb-1">
              Your Name (shown with your vote)
            </label>
            <input
              id="poll-voter-name"
              value={voterName}
              onChange={(e) => setVoterName(e.target.value)}
              placeholder="Enter your name"
              className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2 text-sm"
            />
          </div>
        )}

        <div className="space-y-3">
          {poll.options.map((o) => {
            const isPicked = selected.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                disabled={voting || poll.status !== 'OPEN'}
                onClick={() => handleOptionClick(o.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer disabled:cursor-default ${
                  isPicked
                    ? 'border-[#1B4332] bg-[#1B4332]/5'
                    : 'border-[var(--border-stone)] bg-[#FAF8F4] hover:border-[#B4831D]'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-5 w-5 shrink-0 flex items-center justify-center border ${
                        poll.allowMultiple ? 'rounded' : 'rounded-full'
                      } ${
                        isPicked
                          ? 'bg-[#1B4332] border-[#1B4332] text-[#FAF8F4]'
                          : 'border-[#B4831D] bg-white'
                      }`}
                    >
                      {isPicked ? '✓' : ''}
                    </span>
                    <span className="text-sm font-medium">{o.label}</span>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-[#141C2B] shrink-0">
                    {o.count}
                    {showPercent ? ` (${o.percentage}%)` : ''}
                  </span>
                </div>

                {/* Live animated WhatsApp-style vote bar */}
                <div className="h-2 w-full rounded-full bg-[#E2DDD3] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      isPicked ? 'bg-[#1B4332]' : 'bg-[#B4831D]'
                    }`}
                    style={{ width: `${o.percentage}%` }}
                  />
                </div>

                {poll.anonymityMode === 'ANNOUNCED' && o.voters.length > 0 && (
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-2">
                    {o.voters.join(', ')}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {poll.allowMultiple && poll.status === 'OPEN' && (
          <ClassicButton
            variant="primary"
            className="w-full"
            loading={voting}
            disabled={selected.length === 0}
            onClick={() => castVote(selected)}
          >
            Submit Selected Vote{selected.length > 1 ? 's' : ''}
          </ClassicButton>
        )}

        {error && <p className="text-xs text-[#9B2226] font-medium">{error}</p>}

        {/* Percentage toggle button right inside the poll card */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t editorial-rule">
          <ClassicButton
            type="button"
            variant={showPercent ? 'brass' : 'secondary'}
            size="sm"
            onClick={() => setShowPercent((v) => !v)}
          >
            {showPercent ? 'Hide Percentage (%)' : 'Show Percentage (%)'}
          </ClassicButton>
          {hasVoted && (
            <span className="text-xs font-mono-tabular text-[#1B4332]">Vote recorded</span>
          )}
        </div>

        {receiptHash && (
          <div className="rounded-lg bg-[#FAF8F4] border editorial-rule p-3 text-[11px]">
            <p className="font-medium text-[#1B4332] mb-1">Your receipt code:</p>
            <p className="font-mono-tabular break-all select-all">{receiptHash}</p>
          </div>
        )}
      </section>
    </main>
  );
}
