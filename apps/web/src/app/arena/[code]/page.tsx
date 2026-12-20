'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, m } from 'motion/react';
import { ClassicButton } from '@/components/ClassicButton';
import { CanvasQuestionShield, ForensicWatermark } from '@/components/CanvasQuestionShield';

interface ArenaPublicSnapshot {
  id: string;
  title: string;
  code: string;
  phase: 'LOBBY' | 'QUESTION_ACTIVE' | 'LEADERBOARD' | 'FINAL';
  defaultTimeLimitSeconds: number;
  scheduledAt: string | null;
  canvasTextShield: boolean;
  currentQuestionIndex: number;
  totalQuestions: number;
  questionStartedAtMs: number | null;
  questionEndsAtMs: number | null;
  serverNowMs: number;
  activeQuestion: {
    id: string;
    index: number;
    total: number;
    promptText: string;
    options: Array<{ id: string; label: string }>;
    timeLimitSeconds: number;
  } | null;
  revealQuestion: {
    id: string;
    promptText: string;
    options: Array<{ id: string; label: string }>;
    correctOptionId: string;
  } | null;
  distribution: Record<string, number>;
  participants: Array<{
    id: string;
    displayName: string;
    accessibleOverride: boolean;
  }>;
  leaderboard: Array<{
    id: string;
    rank: number;
    displayName: string;
    totalCorrect: number;
    totalCorrectTimeMs: number;
    totalScore: number;
  }>;
  roundRanking: Array<{
    participantId: string;
    rank: number;
    displayName: string;
    isCorrect: boolean;
    responseTimeMs: number;
    pointsAwarded: number;
  }>;
}

export default function ParticipantArenaPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();

  const [arena, setArena] = useState<ArenaPublicSnapshot | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [remainingMs, setRemainingMs] = useState(0);
  const [selectedByQ, setSelectedByQ] = useState<Record<string, { optionId: string; responseTimeMs: number }>>({});
  const [veiled, setVeiled] = useState(false);
  const [scheduleCountdownMs, setScheduleCountdownMs] = useState(0);

  // Restore participant seat across page refresh
  useEffect(() => {
    if (!code) return;
    try {
      const saved = sessionStorage.getItem(`arena-seat:${code}`);
      if (saved) {
        const parsed = JSON.parse(saved) as { id: string; displayName: string };
        setParticipantId(parsed.id);
        setDisplayName(parsed.displayName);
      }
    } catch {
      // ignore
    }
  }, [code]);

  // Real-time SSE stream from host broadcast
  useEffect(() => {
    if (!code) return;
    const es = new EventSource(`/api/arenas/${encodeURIComponent(code)}/stream`);
    es.onmessage = (ev) => {
      try {
        const snap = JSON.parse(ev.data) as ArenaPublicSnapshot;
        setArena(snap);
        if (snap.serverNowMs) {
          setClockOffsetMs(snap.serverNowMs - Date.now());
        }
      } catch {
        // ignore
      }
    };
    es.onerror = () => {
      setError('Arena not found or connection interrupted.');
    };
    return () => es.close();
  }, [code]);

  // Countdown for scheduled start time
  useEffect(() => {
    if (!arena?.scheduledAt) {
      setScheduleCountdownMs(0);
      return;
    }
    const target = new Date(arena.scheduledAt).getTime();
    const tick = () => setScheduleCountdownMs(Math.max(0, target - (Date.now() + clockOffsetMs)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [arena?.scheduledAt, clockOffsetMs]);

  // Server-synchronized question timer
  useEffect(() => {
    if (arena?.phase !== 'QUESTION_ACTIVE' || !arena.questionEndsAtMs) return;
    const end = arena.questionEndsAtMs;
    const tick = () => {
      setRemainingMs(Math.max(0, end - (Date.now() + clockOffsetMs)));
    };
    tick();
    const id = setInterval(tick, 50);
    return () => clearInterval(id);
  }, [arena?.phase, arena?.questionEndsAtMs, clockOffsetMs]);

  // Layered Anti-Cheating Shield (active during questions)
  useEffect(() => {
    if (!participantId || arena?.phase !== 'QUESTION_ACTIVE') {
      setVeiled(false);
      return;
    }

    const report = (eventType: 'TAB_HIDDEN' | 'WINDOW_BLUR' | 'FULLSCREEN_EXIT' | 'COPY_ATTEMPT' | 'PRINT_ATTEMPT') => {
      fetch(`/api/arenas/${encodeURIComponent(code)}/integrity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId, eventType }),
      }).catch(() => {});
    };

    const onVisibility = () => {
      if (document.hidden) {
        setVeiled(true);
        report('TAB_HIDDEN');
      } else if (document.hasFocus()) {
        setVeiled(false);
      }
    };
    const onBlur = () => {
      setVeiled(true);
      report('WINDOW_BLUR');
    };
    const onFocus = () => {
      if (!document.hidden) setVeiled(false);
    };
    const onCopyOrContext = (e: Event) => {
      e.preventDefault();
      report('COPY_ATTEMPT');
    };
    const onBeforePrint = () => {
      report('PRINT_ATTEMPT');
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        report('FULLSCREEN_EXIT');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['p', 'P', 'c', 'C', 's', 'S'].includes(e.key)) {
        e.preventDefault();
        report(e.key.toLowerCase() === 'p' ? 'PRINT_ATTEMPT' : 'COPY_ATTEMPT');
      }
      if (e.key === 'PrintScreen') {
        setVeiled(true);
        report('COPY_ATTEMPT');
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('copy', onCopyOrContext);
    document.addEventListener('cut', onCopyOrContext);
    document.addEventListener('contextmenu', onCopyOrContext);
    window.addEventListener('beforeprint', onBeforePrint);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('copy', onCopyOrContext);
      document.removeEventListener('cut', onCopyOrContext);
      document.removeEventListener('contextmenu', onCopyOrContext);
      window.removeEventListener('beforeprint', onBeforePrint);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [participantId, arena?.phase, code]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Enter your display name.');
      return;
    }
    setError(null);
    setJoining(true);
    const res = await fetch(`/api/arenas/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: displayName.trim(),
        participantId: participantId ?? undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      participant?: { id: string; displayName: string };
      arena?: ArenaPublicSnapshot;
    };
    setJoining(false);
    if (!res.ok || !data.participant) {
      setError(data.error ?? 'Could not enter Arena.');
      return;
    }
    setParticipantId(data.participant.id);
    setDisplayName(data.participant.displayName);
    if (data.arena) setArena(data.arena);
    try {
      sessionStorage.setItem(
        `arena-seat:${code}`,
        JSON.stringify({ id: data.participant.id, displayName: data.participant.displayName })
      );
    } catch {
      // ignore
    }
    // Optional fullscreen prompt for anti-cheating layer
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  async function submitAnswer(questionId: string, optionId: string) {
    if (!participantId || selectedByQ[questionId]) return;
    const res = await fetch(`/api/arenas/${encodeURIComponent(code)}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participantId, questionId, optionId }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      responseTimeMs?: number;
      error?: string;
    };
    if (res.ok && data.ok) {
      setSelectedByQ((prev) => ({
        ...prev,
        [questionId]: { optionId, responseTimeMs: data.responseTimeMs ?? 0 },
      }));
    } else if (data.error) {
      setError(data.error);
    }
  }

  const me = arena?.participants.find((p) => p.id === participantId);
  const currentQ = arena?.activeQuestion;
  const locked = currentQ ? selectedByQ[currentQ.id] : undefined;
  const urgent = remainingMs < 5000;

  if (!arena) {
    return (
      <main className="max-w-xl mx-auto px-5 py-16 text-center space-y-4">
        <p className="text-sm text-[var(--ink-secondary)]">
          {error ?? `Connecting to Arena ${code}...`}
        </p>
        <Link href="/" className="text-xs underline text-[#1B4332]">
          ← Back to Home
        </Link>
      </main>
    );
  }

  return (
    <div className="min-h-screen relative quiz-print-shield">
      {participantId && arena.phase === 'QUESTION_ACTIVE' && (
        <ForensicWatermark displayName={displayName} joinCode={arena.code} />
      )}

      {/* Privacy Veil triggered on tab switch, blur, or PrintScreen */}
      {participantId && arena.phase === 'QUESTION_ACTIVE' && veiled && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#141C2B]/98 px-6 text-center text-[#FAF8F4]"
          role="alert"
        >
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#E9D8A6] mb-2">
            Question Hidden
          </p>
          <h2 className="font-display text-3xl mb-3">Come back to see the question</h2>
          <p className="text-sm text-[#D8D1C5] max-w-md mb-6">
            Switching tabs or leaving this window hides the question and lets the host know.
          </p>
          <ClassicButton variant="brass" onClick={() => setVeiled(false)}>
            Back to Question
          </ClassicButton>
        </div>
      )}

      <main className="max-w-3xl mx-auto px-5 py-8 sm:py-12 relative z-20 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b editorial-rule pb-4">
          <div>
            <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#1B4332]">
              Arcade Quiz · {arena.code}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl">{arena.title}</h1>
          </div>
          <Link href="/" className="text-xs font-mono-tabular text-[var(--ink-secondary)] hover:underline">
            ← Home
          </Link>
        </header>

        {/* Join screen (no login required) */}
        {!participantId ? (
          <form onSubmit={handleJoin} className="editorial-card rounded-xl p-7 max-w-md mx-auto space-y-4">
            <h2 className="font-display text-2xl">Enter Arena</h2>
            {scheduleCountdownMs > 0 ? (
              <div className="rounded-lg border border-[#B4831D] bg-[#B4831D]/10 p-4 text-center space-y-1">
                <p className="text-xs font-mono-tabular uppercase text-[#B4831D]">Scheduled Arena</p>
                <p className="text-sm">
                  Opens at <strong>{new Date(arena.scheduledAt!).toLocaleString()}</strong>
                </p>
                <p className="font-mono-tabular text-xl font-bold">
                  {Math.floor(scheduleCountdownMs / 60000)}m {Math.floor((scheduleCountdownMs % 60000) / 1000)}s
                </p>
              </div>
            ) : (
              <>
                <p className="text-sm text-[var(--ink-secondary)]">
                  Pick a name to join — no account needed.
                </p>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your display name"
                  className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
                />
                {error && <p className="text-xs text-[#9B2226] font-medium">{error}</p>}
                <ClassicButton type="submit" variant="primary" size="lg" loading={joining} className="w-full">
                  Enter Arena
                </ClassicButton>
              </>
            )}
            <p className="text-[11px] text-[var(--ink-secondary)] pt-2 border-t editorial-rule">
              Please stay on this tab while answering. Switching away or trying to copy/print will hide the question and notify the host.
            </p>
          </form>
        ) : (
          <AnimatePresence mode="wait">
            {arena.phase === 'LOBBY' && (
              <m.div
                key="lobby"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="editorial-card rounded-xl p-8 text-center space-y-4"
              >
                <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#1B4332]">
                  Waiting for the host to start
                </p>
                <h2 className="font-display text-3xl">You&apos;re in, {displayName}</h2>
                <p className="text-sm text-[var(--ink-secondary)]">
                  {arena.participants.length} joined · {arena.totalQuestions} questions
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {arena.participants.map((p) => (
                    <span
                      key={p.id}
                      className="rounded-full border border-[var(--border-stone)] bg-[#FAF8F4] px-3 py-1 text-xs font-medium"
                    >
                      {p.displayName}
                    </span>
                  ))}
                </div>
              </m.div>
            )}

            {arena.phase === 'QUESTION_ACTIVE' && currentQ && (
              <m.div
                key={`q-${currentQ.id}`}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="editorial-card rounded-xl p-7 select-none space-y-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--ink-secondary)]">
                    Question {currentQ.index + 1} of {currentQ.total}
                  </span>
                  <span
                    className={`font-mono-tabular text-2xl font-bold px-3.5 py-1 rounded-lg border ${
                      urgent
                        ? 'text-[#9B2226] border-[#9B2226] bg-[#9B2226]/10'
                        : 'text-[#1B4332] border-[#1B4332]/30 bg-[#1B4332]/5'
                    }`}
                  >
                    {(remainingMs / 1000).toFixed(1)}s
                  </span>
                </div>

                {arena.canvasTextShield && !me?.accessibleOverride ? (
                  <CanvasQuestionShield text={currentQ.promptText} />
                ) : (
                  <h2 className="font-display text-2xl sm:text-3xl leading-snug">{currentQ.promptText}</h2>
                )}

                <div className="grid sm:grid-cols-2 gap-3.5">
                  {currentQ.options.map((opt) => {
                    const chosen = locked?.optionId === opt.id;
                    return (
                      <ClassicButton
                        key={opt.id}
                        variant={chosen ? 'brass' : 'secondary'}
                        size="lg"
                        disabled={Boolean(locked) || remainingMs <= 0}
                        onClick={() => submitAnswer(currentQ.id, opt.id)}
                        className="justify-start text-left h-auto py-4"
                      >
                        <span className="font-mono-tabular text-xs opacity-70 mr-1 uppercase">{opt.id}.</span>
                        <span>{opt.label}</span>
                      </ClassicButton>
                    );
                  })}
                </div>

                {locked && (
                  <p className="font-mono-tabular text-sm text-[#1B4332]">
                    Locked in {(locked.responseTimeMs / 1000).toFixed(2)}s — waiting for everyone else...
                  </p>
                )}
              </m.div>
            )}

            {(arena.phase === 'LEADERBOARD' || arena.phase === 'FINAL') && (
              <m.div
                key={`lb-${arena.currentQuestionIndex}-${arena.phase}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                className="editorial-card rounded-xl p-7 space-y-6"
              >
                <div>
                  <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#B4831D]">
                    {arena.phase === 'FINAL'
                      ? 'Game Over'
                      : `Up next: Question ${arena.currentQuestionIndex + 2}`}
                  </p>
                  <h2 className="font-display text-3xl">
                    {arena.phase === 'FINAL' ? 'Final Results' : 'Standings'}
                  </h2>
                </div>

                {arena.revealQuestion && (
                  <div className="rounded-lg border editorial-rule bg-[#FAF8F4] p-4 text-sm">
                    <p className="text-xs text-[var(--ink-secondary)] mb-1">Correct Answer:</p>
                    <p className="font-medium text-[#1B4332]">
                      {arena.revealQuestion.options.find((o) => o.id === arena.revealQuestion?.correctOptionId)
                        ?.label ?? ''}
                    </p>
                  </div>
                )}

                <div className="space-y-2.5">
                  {arena.leaderboard.map((row) => (
                    <m.div
                      layout
                      layoutId={`lb-${row.id}`}
                      key={row.id}
                      className={`flex items-center justify-between rounded-lg border px-4 py-3 ${
                        row.id === participantId
                          ? 'border-[#1B4332] bg-[#1B4332]/5'
                          : 'editorial-rule bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tabular font-bold text-[#B4831D] w-7">#{row.rank}</span>
                        <span className="font-medium">{row.displayName}</span>
                      </div>
                      <span className="font-mono-tabular text-sm">
                        {row.totalCorrect} correct · {(row.totalCorrectTimeMs / 1000).toFixed(2)}s ·{' '}
                        <strong>{row.totalScore} pts</strong>
                      </span>
                    </m.div>
                  ))}
                </div>
              </m.div>
            )}
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}
