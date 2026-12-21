'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

export function HomeCodeForms() {
  const router = useRouter();
  const [arenaCode, setArenaCode] = useState('');
  const [arenaError, setArenaError] = useState<string | null>(null);
  const [arenaLoading, setArenaLoading] = useState(false);

  const [formCode, setFormCode] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);

  const [pollCode, setPollCode] = useState('');
  const [pollError, setPollError] = useState<string | null>(null);
  const [pollLoading, setPollLoading] = useState(false);

  async function handleEnterArena(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = arenaCode.trim().toUpperCase();
    if (!cleaned) {
      setArenaError('Please enter an Arena code.');
      return;
    }
    setArenaError(null);
    setArenaLoading(true);
    const res = await fetch(`/api/arenas/${encodeURIComponent(cleaned)}`);
    setArenaLoading(false);
    if (!res.ok) {
      setArenaError("We couldn't find that Arena code.");
      return;
    }
    router.push(`/arena/${cleaned}`);
  }

  async function handleOpenForm(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = formCode.trim().toUpperCase();
    if (!cleaned) {
      setFormError('Please enter a form code.');
      return;
    }
    setFormError(null);
    setFormLoading(true);
    const res = await fetch(`/api/forms/${encodeURIComponent(cleaned)}`);
    setFormLoading(false);
    if (!res.ok) {
      setFormError("We couldn't find that form code.");
      return;
    }
    router.push(`/form/${cleaned}`);
  }

  async function handleOpenPoll(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = pollCode.trim().toUpperCase();
    if (!cleaned) {
      setPollError('Please enter a poll code.');
      return;
    }
    setPollError(null);
    setPollLoading(true);
    const res = await fetch(`/api/polls/${encodeURIComponent(cleaned)}`);
    setPollLoading(false);
    if (!res.ok) {
      setPollError("We couldn't find that poll code.");
      return;
    }
    router.push(`/poll/${cleaned}`);
  }

  return (
    <section className="grid md:grid-cols-3 gap-6" aria-label="Join modes">
      <form
        onSubmit={handleEnterArena}
        className="editorial-card rounded-xl p-6 flex flex-col gap-5"
        noValidate
      >
        <div className="flex-1">
          <span className="inline-block rounded-full px-3 py-1 text-[11px] font-medium text-[#FAF8F4] bg-[#1B4332] mb-3">
            Mode 1
          </span>
          <h2 className="font-display text-2xl mb-2">Arcade Quiz</h2>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            Play live with everyone else on the same question at the same time. Only fair answers count on the leaderboard.
          </p>
        </div>
        <div className="mt-auto space-y-4">
          <div>
            <label htmlFor="arena-code-input" className="block text-xs font-medium mb-1.5">
              Arena Code
            </label>
            <input
              id="arena-code-input"
              value={arenaCode}
              aria-invalid={Boolean(arenaError) || undefined}
              aria-describedby={arenaError ? 'arena-code-error' : undefined}
              onChange={(e) => {
                setArenaCode(e.target.value.toUpperCase());
                setArenaError(null);
              }}
              placeholder="e.g. A1B2C3"
              className="min-h-[44px] w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            />
            {arenaError && (
              <p id="arena-code-error" role="alert" className="text-xs text-[#9B2226] mt-2 font-medium">
                {arenaError}
              </p>
            )}
          </div>
          <ClassicButton
            type="submit"
            variant="primary"
            size="lg"
            loading={arenaLoading}
            error={Boolean(arenaError)}
            className="w-full"
          >
            Enter Arena
          </ClassicButton>
        </div>
      </form>

      <form
        onSubmit={handleOpenForm}
        className="editorial-card rounded-xl p-6 flex flex-col gap-5"
        noValidate
      >
        <div className="flex-1">
          {/* #141C2B on #B4831D = 5.04:1 (WCAG AA pass) */}
          <span className="inline-block rounded-full px-3 py-1 text-[11px] font-semibold text-[#141C2B] bg-[#B4831D] mb-3">
            Mode 2
          </span>
          <h2 className="font-display text-2xl mb-2">Form Filling</h2>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            Fill out a clean, simple form. Your answers are saved right away for the host to review.
          </p>
        </div>
        <div className="mt-auto space-y-4">
          <div>
            <label htmlFor="form-code-input" className="block text-xs font-medium mb-1.5">
              Form Code
            </label>
            <input
              id="form-code-input"
              value={formCode}
              aria-invalid={Boolean(formError) || undefined}
              aria-describedby={formError ? 'form-code-error' : undefined}
              onChange={(e) => {
                setFormCode(e.target.value.toUpperCase());
                setFormError(null);
              }}
              placeholder="e.g. D4E5F6"
              className="min-h-[44px] w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            />
            {formError && (
              <p id="form-code-error" role="alert" className="text-xs text-[#9B2226] mt-2 font-medium">
                {formError}
              </p>
            )}
          </div>
          <ClassicButton
            type="submit"
            variant="brass"
            size="lg"
            loading={formLoading}
            error={Boolean(formError)}
            className="w-full"
          >
            Open Form
          </ClassicButton>
        </div>
      </form>

      <form
        onSubmit={handleOpenPoll}
        className="editorial-card rounded-xl p-6 flex flex-col gap-5"
        noValidate
      >
        <div className="flex-1">
          <span className="inline-block rounded-full px-3 py-1 text-[11px] font-medium text-[#FAF8F4] bg-[#9B2226] mb-3">
            Mode 3
          </span>
          <h2 className="font-display text-2xl mb-2">Voting (Anonymous / Announced)</h2>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            Pick an option and watch the vote counts update live. Check percentages with one tap.
          </p>
        </div>
        <div className="mt-auto space-y-4">
          <div>
            <label htmlFor="poll-code-input" className="block text-xs font-medium mb-1.5">
              Poll Code
            </label>
            <input
              id="poll-code-input"
              value={pollCode}
              aria-invalid={Boolean(pollError) || undefined}
              aria-describedby={pollError ? 'poll-code-error' : undefined}
              onChange={(e) => {
                setPollCode(e.target.value.toUpperCase());
                setPollError(null);
              }}
              placeholder="e.g. G7H8J9"
              className="min-h-[44px] w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            />
            {pollError && (
              <p id="poll-code-error" role="alert" className="text-xs text-[#9B2226] mt-2 font-medium">
                {pollError}
              </p>
            )}
          </div>
          <ClassicButton
            type="submit"
            variant="crimson"
            size="lg"
            loading={pollLoading}
            error={Boolean(pollError)}
            className="w-full"
          >
            Open Poll
          </ClassicButton>
        </div>
      </form>
    </section>
  );
}
