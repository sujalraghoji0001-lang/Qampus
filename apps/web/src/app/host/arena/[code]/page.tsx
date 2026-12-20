'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

interface ArenaSnapshot {
  id: string;
  title: string;
  code: string;
  phase: 'LOBBY' | 'QUESTION_ACTIVE' | 'LEADERBOARD' | 'FINAL';
  defaultTimeLimitSeconds: number;
  scheduledAt: string | null;
  canvasTextShield: boolean;
  currentQuestionIndex: number;
  totalQuestions: number;
  questionEndsAtMs: number | null;
  answeredCurrentCount: number;
  participantsCount: number;
  activeQuestion: {
    id: string;
    promptText: string;
    options: Array<{ id: string; label: string }>;
    correctOptionId?: string;
    timeLimitSeconds: number;
  } | null;
  revealQuestion: {
    promptText: string;
    options: Array<{ id: string; label: string }>;
    correctOptionId: string;
  } | null;
  distribution: Record<string, number>;
  participants: Array<{
    id: string;
    displayName: string;
    totalCorrect: number;
    totalCorrectTimeMs: number;
    totalScore: number;
    integrityFlagsCount: number;
    lastIntegrityEvent: string | null;
    accessibleOverride: boolean;
  }>;
  leaderboard: Array<{
    id: string;
    rank: number;
    displayName: string;
    totalCorrect: number;
    totalCorrectTimeMs: number;
    totalScore: number;
    integrityFlagsCount: number;
  }>;
  integrityLog?: Array<{
    id: string;
    displayName: string;
    eventType: string;
    questionIndex: number;
    occurredAt: string;
  }>;
}

export default function HostArenaControlPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const [arena, setArena] = useState<ArenaSnapshot | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!code) return;
    const es = new EventSource(`/api/arenas/${encodeURIComponent(code)}/stream?role=host`);
    es.onmessage = (ev) => {
      try {
        setArena(JSON.parse(ev.data) as ArenaSnapshot);
      } catch {
        // ignore parse error
      }
    };
    return () => es.close();
  }, [code]);

  useEffect(() => {
    if (arena?.phase !== 'QUESTION_ACTIVE' || !arena.questionEndsAtMs) return;
    const end = arena.questionEndsAtMs;
    const tick = () => setTimeLeft(Math.max(0, end - Date.now()));
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [arena?.phase, arena?.questionEndsAtMs]);

  async function sendControl(
    action: 'START' | 'NEXT' | 'SHOW_LEADERBOARD' | 'FINAL' | 'RESET' | 'TOGGLE_SHIELD' | 'SET_OVERRIDE',
    extra?: Record<string, unknown>
  ) {
    const res = await fetch(`/api/arenas/${encodeURIComponent(code)}/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...extra }),
    });
    if (res.ok) {
      const d = (await res.json()) as { arena: ArenaSnapshot };
      setArena(d.arena);
    }
  }

  function copyLink() {
    const url = `${window.location.origin}/arena/${code}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (!arena) {
    return (
      <main className="max-w-4xl mx-auto px-5 py-16 text-center">
        <p className="text-sm text-[var(--ink-secondary)]">Loading Arena Control Room...</p>
      </main>
    );
  }

  const isLastQ = arena.currentQuestionIndex + 1 >= arena.totalQuestions;

  return (
    <main className="max-w-6xl mx-auto px-5 py-8 sm:px-10 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b editorial-rule pb-5">
        <div>
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#1B4332]">
            Arcade Quiz · Host View
          </p>
          <h1 className="font-display text-3xl sm:text-4xl">{arena.title}</h1>
          {arena.scheduledAt && (
            <p className="text-xs font-mono-tabular text-[#B4831D] mt-1">
              Starts: {new Date(arena.scheduledAt).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border-2 border-[#B4831D] bg-white px-4 py-2 text-center">
            <p className="text-[10px] uppercase tracking-widest text-[var(--ink-secondary)]">
              Arena Code
            </p>
            <p className="font-mono-tabular text-2xl font-bold tracking-widest text-[#141C2B]">
              {arena.code}
            </p>
          </div>
          <ClassicButton variant="secondary" size="sm" onClick={copyLink}>
            {copied ? 'Copied!' : 'Copy Invite Link'}
          </ClassicButton>
          <Link href="/host">
            <ClassicButton variant="ghost" size="sm">
              ← Dashboard
            </ClassicButton>
          </Link>
        </div>
      </header>

      {/* Live Broadcast Controls */}
      <section className="editorial-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--ink-secondary)]">
            Status: <strong className="text-[#1B4332]">{arena.phase}</strong> · Question{' '}
            {Math.min(arena.currentQuestionIndex + 1, arena.totalQuestions)} of {arena.totalQuestions}
          </p>
          <p className="text-sm text-[var(--ink-secondary)]">
            {arena.participantsCount} joined · {arena.answeredCurrentCount} answered so far
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {arena.phase === 'LOBBY' && (
            <ClassicButton variant="primary" onClick={() => sendControl('START')}>
              Start Question 1
            </ClassicButton>
          )}
          {arena.phase === 'QUESTION_ACTIVE' && (
            <>
              <span className="font-mono-tabular text-xl font-bold px-3 py-1 rounded border border-[#9B2226] text-[#9B2226]">
                {(timeLeft / 1000).toFixed(1)}s
              </span>
              <ClassicButton variant="brass" onClick={() => sendControl('SHOW_LEADERBOARD')}>
                Lock &amp; Show Leaderboard
              </ClassicButton>
            </>
          )}
          {arena.phase === 'LEADERBOARD' && !isLastQ && (
            <ClassicButton variant="primary" onClick={() => sendControl('NEXT')}>
              Start Question {arena.currentQuestionIndex + 2} →
            </ClassicButton>
          )}
          {arena.phase === 'LEADERBOARD' && isLastQ && (
            <ClassicButton variant="brass" onClick={() => sendControl('FINAL')}>
              Show Final Podium
            </ClassicButton>
          )}
          <ClassicButton
            variant="secondary"
            size="sm"
            onClick={() => sendControl('TOGGLE_SHIELD', { canvasTextShield: !arena.canvasTextShield })}
          >
            Hide text from extensions: {arena.canvasTextShield ? 'On' : 'Off'}
          </ClassicButton>
          <ClassicButton variant="ghost" size="sm" onClick={() => sendControl('RESET')}>
            Reset
          </ClassicButton>
        </div>
      </section>

      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6">
        {/* Live Question / Leaderboard Stage */}
        <section className="editorial-card rounded-xl p-6 space-y-5">
          {arena.phase === 'LOBBY' && (
            <div>
              <h2 className="font-display text-2xl mb-3">Waiting for Participants</h2>
              <p className="text-sm text-[var(--ink-secondary)] mb-4">
                Share the code <strong className="font-mono-tabular">{arena.code}</strong> or send players to{' '}
                <Link href={`/arena/${arena.code}`} className="underline text-[#1B4332]">
                  /arena/{arena.code}
                </Link>.
              </p>
              <div className="flex flex-wrap gap-2">
                {arena.participants.length === 0 ? (
                  <p className="text-xs text-[var(--ink-secondary)]">No participants have entered yet.</p>
                ) : (
                  arena.participants.map((p) => (
                    <span
                      key={p.id}
                      className="rounded-full border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-1.5 text-sm font-medium"
                    >
                      {p.displayName}
                    </span>
                  ))
                )}
              </div>
            </div>
          )}

          {arena.phase === 'QUESTION_ACTIVE' && arena.activeQuestion && (
            <div className="space-y-4">
              <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#B4831D]">
                Live now ({arena.activeQuestion.timeLimitSeconds}s)
              </p>
              <h2 className="font-display text-2xl sm:text-3xl">{arena.activeQuestion.promptText}</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {arena.activeQuestion.options.map((opt) => {
                  const isCorrect = opt.id === arena.activeQuestion?.correctOptionId;
                  const count = arena.distribution[opt.id] ?? 0;
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-lg border p-3.5 flex items-center justify-between ${
                        isCorrect
                          ? 'border-[#1B4332] bg-[#1B4332]/10'
                          : 'border-[var(--border-stone)] bg-[#FAF8F4]'
                      }`}
                    >
                      <span className="text-sm font-medium">
                        <span className="font-mono-tabular uppercase mr-1">{opt.id}.</span>
                        {opt.label}
                      </span>
                      <span className="font-mono-tabular text-xs font-bold">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(arena.phase === 'LEADERBOARD' || arena.phase === 'FINAL') && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl sm:text-3xl">
                {arena.phase === 'FINAL' ? 'Final Leaderboard' : 'Leaderboard'}
              </h2>
              {arena.leaderboard.length === 0 ? (
                <p className="text-sm text-[var(--ink-secondary)]">No participants recorded.</p>
              ) : (
                <div className="space-y-2.5">
                  {arena.leaderboard.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between rounded-lg border editorial-rule bg-[#FAF8F4] px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tabular font-bold text-[#B4831D] w-7">#{row.rank}</span>
                        <span className="font-medium">{row.displayName}</span>
                        {row.integrityFlagsCount > 0 && (
                          <span className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-[#9B2226]/10 text-[#9B2226]">
                            {row.integrityFlagsCount} alert(s)
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular text-sm">
                        {row.totalCorrect} correct · {(row.totalCorrectTimeMs / 1000).toFixed(2)}s ·{' '}
                        <strong>{row.totalScore} pts</strong>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Anti-Cheat Integrity Telemetry */}
        <section className="editorial-card rounded-xl p-6 space-y-4">
          <h2 className="font-display text-2xl">Tab &amp; Focus Alerts</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Shows whenever a player switches tabs, leaves the window, copies text, or tries to print during a question.
          </p>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {arena.participants.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-lg border editorial-rule px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium">{p.displayName}</span>
                  <span className="ml-2 font-mono-tabular text-[var(--ink-secondary)]">
                    Alerts: {p.integrityFlagsCount}
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={p.accessibleOverride}
                    onChange={(e) =>
                      sendControl('SET_OVERRIDE', {
                        participantId: p.id,
                        accessibleOverride: e.target.checked,
                      })
                    }
                  />
                  Plain text (screen reader)
                </label>
              </div>
            ))}
          </div>

          {arena.integrityLog && arena.integrityLog.length > 0 && (
            <div className="border-t editorial-rule pt-3 space-y-1.5 max-h-48 overflow-y-auto">
              {arena.integrityLog.map((log) => (
                <p key={log.id} className="text-[11px] font-mono-tabular text-[#9B2226]">
                  [{new Date(log.occurredAt).toLocaleTimeString()}] {log.displayName} — {log.eventType} (Q
                  {log.questionIndex + 1})
                </p>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
