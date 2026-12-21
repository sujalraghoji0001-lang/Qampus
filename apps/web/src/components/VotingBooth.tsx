'use client';

import { useState } from 'react';
import { ClassicButton } from './ClassicButton';
import { WaxSealEnvelopeLoader } from './Loaders';

interface Candidate {
  id: string;
  name: string;
  subtitle: string;
  manifesto: string;
}

interface ElectionConfig {
  anonymityMode: 'KNOWN' | 'ANONYMOUS';
  ballotType: 'SINGLE_CHOICE' | 'MULTI_SEAT' | 'RANKED_CHOICE';
  maxSelections: number;
}

interface Props {
  event: {
    id: string;
    customTitle: string;
    slug: string;
    status: string;
  };
  electionConfig: ElectionConfig;
  candidates: Candidate[];
  initialTally: {
    turnout: number;
    totalEligible?: number;
    isClosed: boolean;
    counts: Record<string, number> | null;
    irv: { winner: string | null; rounds: Array<{ round: number; counts: Record<string, number>; eliminated: string | null; winner: string | null }> } | null;
    receipts: string[];
  } | null;
}

export function VotingBooth({ event, electionConfig, candidates, initialTally }: Props) {
  const [selections, setSelections] = useState<string[]>([]);
  const [voterName, setVoterName] = useState('');
  const [voterIdentifier, setVoterIdentifier] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [sealing, setSealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptHash, setReceiptHash] = useState<string | null>(null);
  const [doneKnown, setDoneKnown] = useState(false);
  const [tally, setTally] = useState(initialTally);
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<string | null>(null);

  const isAnon = electionConfig.anonymityMode === 'ANONYMOUS';

  function toggleChoice(id: string) {
    setError(null);
    if (electionConfig.ballotType === 'SINGLE_CHOICE') {
      setSelections([id]);
      return;
    }
    if (selections.includes(id)) {
      setSelections(selections.filter((x) => x !== id));
    } else if (selections.length < (electionConfig.ballotType === 'MULTI_SEAT' ? electionConfig.maxSelections : candidates.length)) {
      setSelections([...selections, id]);
    }
  }

  async function handleCastVote(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (selections.length === 0) {
      setError('Please select at least one candidate or proposal.');
      return;
    }

    setSealing(true);
    const res = await fetch(`/api/voting/${encodeURIComponent(event.slug)}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selections,
        voterName: isAnon ? undefined : voterName,
        voterIdentifier: isAnon ? undefined : voterIdentifier,
        accessCode: isAnon ? accessCode : undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      receiptHash?: string;
    };

    if (!res.ok) {
      setSealing(false);
      setError(data.error ?? 'Could not record ballot.');
      return;
    }

    // Refresh turnout snapshot
    const refresh = await fetch(`/api/events/${encodeURIComponent(event.slug)}`);
    if (refresh.ok) {
      const refData = (await refresh.json()) as { tally: Props['initialTally'] };
      setTally(refData.tally);
    }

    setTimeout(() => {
      setSealing(false);
      if (isAnon && data.receiptHash) {
        setReceiptHash(data.receiptHash);
      } else {
        setDoneKnown(true);
      }
    }, 1050);
  }

  async function handleClosePoll() {
    const res = await fetch(`/api/voting/${encodeURIComponent(event.slug)}/close`, { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { tally: Props['initialTally'] };
      setTally(data.tally);
    }
  }

  async function handleVerifyReceipt() {
    const res = await fetch(
      `/api/voting/${encodeURIComponent(event.slug)}/receipt?receipt=${encodeURIComponent(verifyInput.trim())}`
    );
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    setVerifyResult(data.message ?? 'Could not check receipt.');
  }

  if (sealing) {
    return <WaxSealEnvelopeLoader label={isAnon ? 'Stripping metadata & sealing secret ballot...' : 'Recording roll-call ballot...'} />;
  }

  return (
    <div className="max-w-3xl mx-auto px-5 py-8 sm:py-12 space-y-8">
      <header className="border-b editorial-rule pb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#9B2226]">
            Mode 3 · {isAnon ? 'Anonymous Double-Envelope' : 'Known Roll-Call'} · {electionConfig.ballotType}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl">{event.customTitle}</h1>
        </div>
        <div className="rounded-lg border border-[var(--border-stone)] bg-white px-3.5 py-2 text-right">
          <p className="text-[10px] uppercase tracking-wider text-[var(--ink-secondary)]">Live Turnout</p>
          <p className="font-mono-tabular text-lg font-bold text-[#1B4332]">
            {tally?.turnout ?? 0}
            {tally?.totalEligible ? ` / ${tally.totalEligible}` : ''}
          </p>
        </div>
      </header>

      {receiptHash ? (
        <div className="editorial-card rounded-xl p-7 text-center space-y-4">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.18em] text-[#1B4332]">
            Secret Ballot Sealed &amp; Unlinked
          </p>
          <h2 className="font-display text-3xl italic">Your Verification Receipt</h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            Save this SHA-256 receipt code. After poll close, you can verify it exists in the shuffled ballot box without revealing your choice.
          </p>
          <div className="rounded-lg bg-[#FAF8F4] border border-[#B4831D] px-4 py-3 font-mono-tabular text-xs break-all select-all">
            {receiptHash}
          </div>
          <ClassicButton
            variant="secondary"
            size="sm"
            onClick={() => {
              setVerifyInput(receiptHash);
              setReceiptHash(null);
            }}
          >
            Check Receipt Status
          </ClassicButton>
        </div>
      ) : doneKnown ? (
        <div className="editorial-card rounded-xl p-7 text-center space-y-3">
          <h2 className="font-display text-3xl italic text-[#1B4332]">Roll-Call Vote Recorded</h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            Enforced by PostgreSQL SERIALIZABLE uniqueness on your normalized voter identifier.
          </p>
        </div>
      ) : (
        <form onSubmit={handleCastVote} className="editorial-card rounded-xl p-7 space-y-6">
          <div className="rounded-lg bg-[#FAF8F4] border editorial-rule p-4 text-xs text-[var(--ink-secondary)]">
            {isAnon ? (
              <>
                <strong>Double-Envelope Privacy Lock:</strong> Your eligibility code is marked redeemed separately in <code className="font-mono-tabular">anonymous_voter_roll</code>. Your choice is stripped of identity, IP, User-Agent, and timestamp, staged in <code className="font-mono-tabular">anonymous_ballot_staging</code>, and Fisher-Yates shuffled into <code className="font-mono-tabular">anonymous_ballots</code> in batches of 5. Demo codes: <code className="font-mono-tabular">ANON1001</code> … <code className="font-mono-tabular">ANON1005</code>.
              </>
            ) : (
              <>
                <strong>Auditable Roll-Call Election:</strong> Votes are tied to your normalized identifier with <code className="font-mono-tabular">UNIQUE(eventId, normalizedIdentifier)</code> so every voter casts exactly one ballot.
              </>
            )}
          </div>

          {isAnon ? (
            <div>
              <label htmlFor="anon-code" className="block text-sm font-medium mb-1.5">
                Single-Use 8-Character Secret Voting Code
              </label>
              <input
                id="anon-code"
                required
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                placeholder="e.g. ANON1001"
                className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
              />
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="voter-name" className="block text-sm font-medium mb-1.5">
                  Full Name
                </label>
                <input
                  id="voter-name"
                  required
                  value={voterName}
                  onChange={(e) => setVoterName(e.target.value)}
                  placeholder="e.g. Eleanor Vance"
                  className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="voter-id" className="block text-sm font-medium mb-1.5">
                  Roll / Student / Member ID
                </label>
                <input
                  id="voter-id"
                  required
                  value={voterIdentifier}
                  onChange={(e) => setVoterIdentifier(e.target.value)}
                  placeholder="e.g. CS-2026-042"
                  className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-2.5 text-sm font-mono-tabular"
                />
              </div>
            </div>
          )}

          <div className="space-y-3">
            <p className="text-sm font-medium">
              {electionConfig.ballotType === 'RANKED_CHOICE'
                ? 'Click candidates in order of preference (#1, #2, #3...):'
                : 'Select your choice:'}
            </p>
            {candidates.map((c) => {
              const rankIdx = selections.indexOf(c.id);
              const selected = rankIdx >= 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleChoice(c.id)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#1B4332] bg-[#1B4332]/5'
                      : 'border-[var(--border-stone)] bg-[#FAF8F4] hover:border-[#B4831D]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-xl">{c.name}</p>
                      <p className="text-xs font-mono-tabular text-[var(--accent-brass-text)]">{c.subtitle}</p>
                      <p className="text-sm text-[var(--ink-secondary)] mt-1">{c.manifesto}</p>
                    </div>
                    {selected && (
                      <span className="shrink-0 rounded-full bg-[#1B4332] text-[#FAF8F4] font-mono-tabular text-xs px-3 py-1">
                        {electionConfig.ballotType === 'RANKED_CHOICE' ? `#${rankIdx + 1}` : 'Selected'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {error && <p className="text-sm text-[#9B2226] font-medium">{error}</p>}

          <ClassicButton type="submit" variant="crimson" size="lg" className="w-full" error={Boolean(error)}>
            Seal &amp; Cast Ballot
          </ClassicButton>
        </form>
      )}

      {/* Post-Close Tally & Receipt Verifier */}
      <section className="editorial-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Tally &amp; Verification</h2>
          {!tally?.isClosed && (
            <ClassicButton variant="secondary" size="sm" onClick={handleClosePoll}>
              Close Poll &amp; Flush Shuffled Batch
            </ClassicButton>
          )}
        </div>

        {tally?.counts ? (
          <div className="space-y-2.5">
            {candidates.map((c) => {
              const count = tally.counts?.[c.id] ?? 0;
              return (
                <div key={c.id} className="flex items-center justify-between rounded-lg border editorial-rule px-4 py-2.5 bg-[#FAF8F4]">
                  <span className="font-medium text-sm">{c.name}</span>
                  <span className="font-mono-tabular font-bold text-[#1B4332]">{count} vote(s)</span>
                </div>
              );
            })}
            {tally.irv?.winner && (
              <p className="text-sm font-medium text-[#1B4332]">
                Instant-Runoff Winner:{' '}
                {candidates.find((c) => c.id === tally.irv?.winner)?.name ?? tally.irv.winner}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--ink-secondary)]">
            Candidate counts remain sealed until the poll closes to protect voter privacy.
          </p>
        )}

        {isAnon && (
          <div className="border-t editorial-rule pt-4 space-y-2">
            <label htmlFor="receipt-check" className="block text-xs font-medium">
              Verify Anonymous SHA-256 Receipt Hash
            </label>
            <div className="flex gap-2">
              <input
                id="receipt-check"
                value={verifyInput}
                onChange={(e) => setVerifyInput(e.target.value)}
                placeholder="Paste receipt hash..."
                className="flex-1 rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3 py-2 text-xs font-mono-tabular"
              />
              <ClassicButton variant="secondary" size="sm" onClick={handleVerifyReceipt}>
                Verify
              </ClassicButton>
            </div>
            {verifyResult && <p className="text-xs text-[#1B4332] font-medium">{verifyResult}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
