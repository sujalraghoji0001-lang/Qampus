'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

interface ArenaSummary {
  id: string;
  title: string;
  code: string;
  phase: string;
  defaultTimeLimitSeconds: number;
  scheduledAt: string | null;
  questionCount: number;
  participantsCount: number;
}

interface FormSummary {
  id: string;
  title: string;
  code: string;
  acceptResponses: boolean;
  questionCount: number;
  submissionCount: number;
}

interface PollSummary {
  id: string;
  question: string;
  code: string;
  anonymityMode: 'ANONYMOUS' | 'ANNOUNCED';
  status: 'OPEN' | 'CLOSED';
  totalVoters: number;
}

export default function HostDashboardPage() {
  const router = useRouter();
  const [darkMode, setDarkMode] = useState(false);
  const [arenas, setArenas] = useState<ArenaSummary[]>([]);
  const [forms, setForms] = useState<FormSummary[]>([]);
  const [polls, setPolls] = useState<PollSummary[]>([]);

  async function refreshAll() {
    const [aRes, fRes, pRes] = await Promise.all([
      fetch('/api/arenas'),
      fetch('/api/forms'),
      fetch('/api/polls'),
    ]);
    if (aRes.ok) {
      const d = (await aRes.json()) as { arenas: ArenaSummary[] };
      setArenas(d.arenas);
    }
    if (fRes.ok) {
      const d = (await fRes.json()) as { forms: FormSummary[] };
      setForms(d.forms);
    }
    if (pRes.ok) {
      const d = (await pRes.json()) as { polls: PollSummary[] };
      setPolls(d.polls);
    }
  }

  useEffect(() => {
    refreshAll();
  }, []);

  async function handleSignOut() {
    await fetch('/api/host/demo-login', { method: 'DELETE' });
    router.push('/');
    router.refresh();
  }

  return (
    <div className={darkMode ? 'dark-host min-h-screen' : 'min-h-screen'}>
      <main className="max-w-6xl mx-auto px-5 py-8 sm:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b editorial-rule pb-5 mb-8">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl">Host Dashboard</h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-1">
              Pick what you want to run today.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <ClassicButton variant="secondary" size="sm" onClick={() => setDarkMode((v) => !v)}>
              {darkMode ? 'Light' : 'Dark'}
            </ClassicButton>
            <Link href="/">
              <ClassicButton variant="ghost" size="sm">
                Home
              </ClassicButton>
            </Link>
            <ClassicButton variant="ghost" size="sm" onClick={handleSignOut}>
              Sign Out
            </ClassicButton>
          </div>
        </header>

        <section className="grid md:grid-cols-3 gap-5 mb-12">
          <div className="editorial-card rounded-xl p-6 flex flex-col justify-between gap-5">
            <div>
              <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#1B4332] mb-1">
                Arcade Quiz
              </p>
              <h2 className="font-display text-2xl mb-2">Host an Arena</h2>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                Write your questions, pick how many seconds each one stays up, set a start time if you want, and share the code.
              </p>
            </div>
            <Link href="/host/arena/new">
              <ClassicButton variant="primary" size="md" className="w-full">
                Host an Arena
              </ClassicButton>
            </Link>
          </div>

          <div className="editorial-card rounded-xl p-6 flex flex-col justify-between gap-5">
            <div>
              <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#B4831D] mb-1">
                Form Filling
              </p>
              <h2 className="font-display text-2xl mb-2">Create a Form</h2>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                Build a form and publish it. Responses show up here as soon as people submit them.
              </p>
            </div>
            <Link href="/host/forms/new">
              <ClassicButton variant="brass" size="md" className="w-full">
                Create a Form
              </ClassicButton>
            </Link>
          </div>

          <div className="editorial-card rounded-xl p-6 flex flex-col justify-between gap-5">
            <div>
              <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#9B2226] mb-1">
                Voting (Anonymous / Announced)
              </p>
              <h2 className="font-display text-2xl mb-2">Create a Poll</h2>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                Ask a quick question, let everyone vote live, and toggle percentages anytime.
              </p>
            </div>
            <Link href="/host/polls/new">
              <ClassicButton variant="crimson" size="md" className="w-full">
                Create a Poll
              </ClassicButton>
            </Link>
          </div>
        </section>

        <div className="space-y-8">
          <section>
            <h2 className="font-display text-2xl mb-3">Arenas ({arenas.length})</h2>
            {arenas.length === 0 ? (
              <p className="text-sm text-[var(--ink-secondary)] editorial-card rounded-xl p-5">
                Nothing here yet. Start your first quiz above.
              </p>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {arenas.map((a) => (
                  <div key={a.id} className="editorial-card rounded-xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono-tabular text-xs text-[#1B4332]">
                        {a.code} · {a.defaultTimeLimitSeconds}s per question
                      </p>
                      <h3 className="font-display text-xl">{a.title}</h3>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {a.questionCount} questions · {a.participantsCount} joined
                        {a.scheduledAt ? ` · Starts ${new Date(a.scheduledAt).toLocaleString()}` : ''}
                      </p>
                    </div>
                    <Link href={`/host/arena/${a.code}`}>
                      <ClassicButton variant="secondary" size="sm">
                        Open
                      </ClassicButton>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="font-display text-2xl mb-3">Forms ({forms.length})</h2>
            {forms.length === 0 ? (
              <p className="text-sm text-[var(--ink-secondary)] editorial-card rounded-xl p-5">
                Nothing here yet. Create a form above to collect answers.
              </p>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {forms.map((f) => (
                  <div key={f.id} className="editorial-card rounded-xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono-tabular text-xs text-[#B4831D]">
                        {f.code} · {f.acceptResponses ? 'Open' : 'Closed'}
                      </p>
                      <h3 className="font-display text-xl">{f.title}</h3>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {f.questionCount} questions · {f.submissionCount} responses
                      </p>
                    </div>
                    <Link href={`/host/forms/${f.code}`}>
                      <ClassicButton variant="secondary" size="sm">
                        Responses
                      </ClassicButton>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="font-display text-2xl mb-3">Polls ({polls.length})</h2>
            {polls.length === 0 ? (
              <p className="text-sm text-[var(--ink-secondary)] editorial-card rounded-xl p-5">
                Nothing here yet. Create a poll above to get votes.
              </p>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {polls.map((p) => (
                  <div key={p.id} className="editorial-card rounded-xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono-tabular text-xs text-[#9B2226]">
                        {p.code} · {p.anonymityMode === 'ANONYMOUS' ? 'Anonymous' : 'Announced'} · {p.status === 'OPEN' ? 'Open' : 'Closed'}
                      </p>
                      <h3 className="font-display text-xl">{p.question}</h3>
                      <p className="text-xs text-[var(--ink-secondary)]">{p.totalVoters} votes</p>
                    </div>
                    <Link href={`/host/polls/${p.code}`}>
                      <ClassicButton variant="secondary" size="sm">
                        Results
                      </ClassicButton>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
