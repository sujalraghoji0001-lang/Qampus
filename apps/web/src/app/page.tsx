'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

export default function HomePage() {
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
    <main className="min-h-screen px-5 py-10 sm:px-10 max-w-6xl mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b editorial-rule pb-5 mb-12">
        <div>
          <p className="font-display text-2xl leading-tight font-semibold">Quiz, Form &amp; Voting</p>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Arcade Quiz · Form Filling · Voting
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/host/login">
            <ClassicButton variant="secondary" size="sm">
              Host Login
            </ClassicButton>
          </Link>
          <Link href="/host">
            <ClassicButton variant="primary" size="sm">
              Host Dashboard
            </ClassicButton>
          </Link>
        </div>
      </header>

      <section className="mb-12">
        <h1 className="font-display text-4xl sm:text-5xl font-medium leading-[1.1] mb-3 max-w-2xl">
          Jump right in with a code.
        </h1>
        <p className="text-base text-[var(--ink-secondary)] max-w-xl">
          No sign-up needed to play, answer a form, or vote. Just paste the 6-character code your host shared.
        </p>
      </section>

      <section className="grid md:grid-cols-3 gap-6">
        <form onSubmit={handleEnterArena} className="editorial-card rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <span className="inline-block rounded-full px-3 py-1 text-[11px] font-medium text-[#FAF8F4] bg-[#1B4332] mb-3">
              Mode 1
            </span>
            <h2 className="font-display text-2xl mb-2">Arcade Quiz</h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed mb-4">
              Play live with everyone else on the same question at the same time. Answer fast to climb the leaderboard.
            </p>
            <label htmlFor="arena-code-input" className="block text-xs font-medium mb-1.5">
              Arena Code
            </label>
            <input
              id="arena-code-input"
              value={arenaCode}
              onChange={(e) => {
                setArenaCode(e.target.value.toUpperCase());
                setArenaError(null);
              }}
              placeholder="e.g. A1B2C3"
              className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            />
            {arenaError && <p className="text-xs text-[#9B2226] mt-2 font-medium">{arenaError}</p>}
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
        </form>

        <form onSubmit={handleOpenForm} className="editorial-card rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <span className="inline-block rounded-full px-3 py-1 text-[11px] font-medium text-[#FAF8F4] bg-[#B4831D] mb-3">
              Mode 2
            </span>
            <h2 className="font-display text-2xl mb-2">Form Filling</h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed mb-4">
              Fill out a clean, simple form. Your answers are saved right away for the host to review.
            </p>
            <label htmlFor="form-code-input" className="block text-xs font-medium mb-1.5">
              Form Code
            </label>
            <input
              id="form-code-input"
              value={formCode}
              onChange={(e) => {
                setFormCode(e.target.value.toUpperCase());
                setFormError(null);
              }}
              placeholder="e.g. D4E5F6"
              className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            />
            {formError && <p className="text-xs text-[#9B2226] mt-2 font-medium">{formError}</p>}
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
        </form>

        <form onSubmit={handleOpenPoll} className="editorial-card rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <span className="inline-block rounded-full px-3 py-1 text-[11px] font-medium text-[#FAF8F4] bg-[#9B2226] mb-3">
              Mode 3
            </span>
            <h2 className="font-display text-2xl mb-2">Voting (Anonymous / Announced)</h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed mb-4">
              Pick an option and watch the vote counts update live. Check percentages with one tap.
            </p>
            <label htmlFor="poll-code-input" className="block text-xs font-medium mb-1.5">
              Poll Code
            </label>
            <input
              id="poll-code-input"
              value={pollCode}
              onChange={(e) => {
                setPollCode(e.target.value.toUpperCase());
                setPollError(null);
              }}
              placeholder="e.g. G7H8J9"
              className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            />
            {pollError && <p className="text-xs text-[#9B2226] mt-2 font-medium">{pollError}</p>}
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
        </form>
      </section>
    </main>
  );
}
