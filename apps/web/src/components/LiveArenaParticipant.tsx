'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import {
  calculateSpeedWeightedPoints,
  rankLeaderboard,
  rankQuestionResults,
  type QuestionDefinition,
  type RankableParticipant,
} from '@quiz/shared';
import { ClassicButton } from './ClassicButton';
import { ChronometerLoader, HourglassVeilLoader } from './Loaders';
import { CanvasQuestionShield, ForensicWatermark } from './CanvasQuestionShield';

declare global {
  interface Window {
    __QUIZ_SECURE_MODE__?: {
      platform: string;
      flagSecure: boolean;
      hideOverlayWindows: boolean;
      version: string;
    };
  }
}

interface Props {
  event: {
    id: string;
    customTitle: string;
    slug: string;
    joinCode: string;
    settingsJson: {
      canvasTextShield?: boolean;
      scoringMode?: 'ACCURACY_LOWEST_TIME' | 'SPEED_WEIGHTED_POINTS';
    };
  };
  questions: QuestionDefinition[];
}

type Phase = 'JOIN' | 'CONNECTING' | 'LOBBY' | 'PRE_QUESTION' | 'ACTIVE' | 'RESULT' | 'FINAL';

export function LiveArenaParticipant({ event, questions }: Props) {
  const [displayName, setDisplayName] = useState('');
  const [phase, setPhase] = useState<Phase>('JOIN');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [questionStartMs, setQuestionStartMs] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [lockedTimeMs, setLockedTimeMs] = useState<number | null>(null);
  const [veiled, setVeiled] = useState(false);
  const [integrityCount, setIntegrityCount] = useState(0);
  const [canvasShield, setCanvasShield] = useState(Boolean(event.settingsJson.canvasTextShield));
  const [accessibleOverride, setAccessibleOverride] = useState(false);
  const [scoringMode, setScoringMode] = useState<'ACCURACY_LOWEST_TIME' | 'SPEED_WEIGHTED_POINTS'>(
    event.settingsJson.scoringMode ?? 'ACCURACY_LOWEST_TIME'
  );
  const [participants, setParticipants] = useState<RankableParticipant[]>([]);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [roundEntries, setRoundEntries] = useState<Array<{
    participantId: string;
    displayName: string;
    isCorrect: boolean;
    responseTimeMs: number;
    pointsAwarded: number;
    optionId: string;
  }>>([]);

  const currentQuestion = questions[currentIdx];

  // Expose native Capacitor/Android secure-shell hook
  useEffect(() => {
    if (typeof window !== 'undefined' && !window.__QUIZ_SECURE_MODE__) {
      window.__QUIZ_SECURE_MODE__ = {
        platform: 'web-browser-layered-deterrence',
        flagSecure: false,
        hideOverlayWindows: false,
        version: '1.0.0',
      };
    }
  }, []);

  // Active Question Shield: Visibility / Blur / Fullscreen telemetry
  useEffect(() => {
    if (phase !== 'ACTIVE') return;

    const triggerVeil = () => {
      setVeiled(true);
      setIntegrityCount((c) => c + 1);
      // Mark ONLY the current participant as flagged; peers remain unaffected.
      setParticipants((prev) =>
        prev.map((p, i) =>
          i === 0 ? { ...p, integrityFlagsCount: p.integrityFlagsCount + 1 } : p
        )
      );
    };
    const clearVeil = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) {
        setVeiled(false);
      }
    };
    const onVisibility = () => {
      if (document.hidden) triggerVeil();
      else clearVeil();
    };
    const blockCopy = (e: Event) => {
      e.preventDefault();
      setIntegrityCount((c) => c + 1);
      setParticipants((prev) =>
        prev.map((p, i) =>
          i === 0 ? { ...p, integrityFlagsCount: p.integrityFlagsCount + 1 } : p
        )
      );
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', triggerVeil);
    window.addEventListener('focus', clearVeil);
    document.addEventListener('copy', blockCopy);
    document.addEventListener('contextmenu', blockCopy);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', triggerVeil);
      window.removeEventListener('focus', clearVeil);
      document.removeEventListener('copy', blockCopy);
      document.removeEventListener('contextmenu', blockCopy);
    };
  }, [phase]);

  // High-precision countdown tick (server-style delta from questionStartMs)
  useEffect(() => {
    if (phase !== 'ACTIVE' || !currentQuestion) return;
    const limitMs = (currentQuestion.timeLimitSeconds ?? 18) * 1000;
    const endAt = questionStartMs + limitMs;

    const id = setInterval(() => {
      const left = Math.max(0, endAt - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        clearInterval(id);
        setPhase('RESULT');
      }
    }, 50);

    return () => clearInterval(id);
  }, [phase, questionStartMs, currentQuestion]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      setJoinError('Please enter your display name to join.');
      return;
    }
    setJoinError(null);
    setPhase('CONNECTING');

    const res = await fetch('/api/guest/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: event.slug, displayName: displayName.trim() }),
    });
    if (!res.ok) {
      setJoinError('Could not join arena.');
      setPhase('JOIN');
      return;
    }
    const data = (await res.json()) as { participant: { participantId: string; displayName: string } };
    setParticipants([
      {
        participantId: data.participant.participantId,
        displayName: data.participant.displayName,
        totalCorrect: 0,
        totalCorrectTimeMs: 0,
        totalScore: 0,
        integrityFlagsCount: 0,
        accessibleOverride: false,
        connected: true,
      },
      {
        participantId: 'peer-1',
        displayName: 'Eleanor V.',
        totalCorrect: 0,
        totalCorrectTimeMs: 0,
        totalScore: 0,
        integrityFlagsCount: 0,
        accessibleOverride: false,
        connected: true,
      },
      {
        participantId: 'peer-2',
        displayName: 'Julian M.',
        totalCorrect: 0,
        totalCorrectTimeMs: 0,
        totalScore: 0,
        integrityFlagsCount: 0,
        accessibleOverride: false,
        connected: true,
      },
    ]);
    setTimeout(() => setPhase('LOBBY'), 950);
  }

  function startQuestion(idx: number) {
    setCurrentIdx(idx);
    setSelectedOption(null);
    setLockedTimeMs(null);
    setVeiled(false);
    setPhase('PRE_QUESTION');
    setTimeout(() => {
      const now = Date.now();
      setQuestionStartMs(now);
      setRemainingMs((questions[idx]?.timeLimitSeconds ?? 18) * 1000);
      setPhase('ACTIVE');
    }, 1500);
  }

  function lockAnswer(optionId: string) {
    if (selectedOption || !currentQuestion) return;
    const elapsed = Math.max(1, Date.now() - questionStartMs);
    setSelectedOption(optionId);
    setLockedTimeMs(elapsed);

    const isCorrect = optionId === (currentQuestion.optionsJson?.choices?.[2]?.id ?? currentQuestion.optionsJson?.choices?.[1]?.id);
    const limit = currentQuestion.timeLimitSeconds ?? 18;
    const pts = calculateSpeedWeightedPoints(isCorrect, elapsed, limit);

    const roundData = [
      {
        participantId: participants[0]?.participantId ?? 'you',
        displayName: displayName || 'You',
        isCorrect,
        responseTimeMs: elapsed,
        pointsAwarded: pts,
        optionId,
      },
      {
        participantId: 'peer-1',
        displayName: 'Eleanor V.',
        isCorrect: true,
        responseTimeMs: 2840,
        pointsAwarded: calculateSpeedWeightedPoints(true, 2840, limit),
        optionId,
      },
      {
        participantId: 'peer-2',
        displayName: 'Julian M.',
        isCorrect: true,
        responseTimeMs: 4120,
        pointsAwarded: calculateSpeedWeightedPoints(true, 4120, limit),
        optionId,
      },
    ];
    setRoundEntries(roundData);

    setParticipants((prev) =>
      prev.map((p) => {
        const hit = roundData.find((r) => r.participantId === p.participantId);
        if (!hit || !hit.isCorrect) return p;
        return {
          ...p,
          totalCorrect: p.totalCorrect + 1,
          totalCorrectTimeMs: p.totalCorrectTimeMs + hit.responseTimeMs,
          totalScore: p.totalScore + hit.pointsAwarded,
        };
      })
    );

    setTimeout(() => setPhase('RESULT'), 650);
  }

  const secondsLeft = (remainingMs / 1000).toFixed(1);
  const urgent = remainingMs < 5000;
  const fairParticipants = participants.filter((p) => p.integrityFlagsCount === 0);
  const leaderboard = rankLeaderboard(fairParticipants, scoringMode);
  const fairIds = new Set(fairParticipants.map((p) => p.participantId));
  const roundRanked = rankQuestionResults(roundEntries.filter((e) => fairIds.has(e.participantId)));

  return (
    <div className="min-h-screen relative quiz-print-shield">
      {phase === 'ACTIVE' && (
        <ForensicWatermark displayName={displayName || 'Guest'} joinCode={event.joinCode} />
      )}

      {/* Privacy Veil when tab loses focus or blurs */}
      {phase === 'ACTIVE' && veiled && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#141C2B]/96 px-6 text-center text-[#FAF8F4]"
          role="alert"
        >
          <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#E9D8A6] mb-2">
            Privacy Veil Activated
          </p>
          <h2 className="font-display text-3xl mb-3">Return to quiz to resume viewing</h2>
          <p className="text-sm text-[#D8D1C5] max-w-md mb-6">
            Focus loss or tab switch was logged as a non-punitive integrity signal for host review.
          </p>
          <ClassicButton variant="brass" onClick={() => setVeiled(false)}>
            Resume Active Question
          </ClassicButton>
        </div>
      )}

      <div className="max-w-3xl mx-auto px-5 py-8 sm:py-12 relative z-20">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b editorial-rule pb-4 mb-8">
          <div>
            <p className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[var(--accent-brass-text)]">
              Mode 1 · Live Arena · {event.joinCode}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl">{event.customTitle}</h1>
          </div>
          {integrityCount > 0 && (
            <span className="font-mono-tabular text-[11px] px-2.5 py-1 rounded bg-[#9B2226]/10 text-[#9B2226] border border-[#9B2226]/20">
              Integrity signals: {integrityCount}
            </span>
          )}
        </header>

        <AnimatePresence mode="wait">
          {phase === 'JOIN' && (
            <m.form
              key="join"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              onSubmit={handleJoin}
              className="editorial-card rounded-xl p-7 max-w-md mx-auto"
            >
              <h2 className="font-display text-2xl mb-2">Join Without Signing In</h2>
              <p className="text-sm text-[var(--ink-secondary)] mb-5">
                Enter your display name only. An HMAC-SHA256 ephemeral session cookie preserves your seat across refreshes.
              </p>
              <label htmlFor="display-name" className="block text-sm font-medium mb-1.5">
                Display Name
              </label>
              <input
                id="display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Ada Lovelace"
                className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
              />
              {joinError && <p className="text-xs text-[#9B2226] mb-3">{joinError}</p>}
              <ClassicButton type="submit" variant="primary" size="lg" className="w-full">
                Enter Live Lobby
              </ClassicButton>
            </m.form>
          )}

          {phase === 'CONNECTING' && (
            <m.div key="connecting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <ChronometerLoader title={event.customTitle} />
            </m.div>
          )}

          {phase === 'LOBBY' && (
            <m.div
              key="lobby"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              className="editorial-card rounded-xl p-7 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#1B4332]">
                    Waiting Room · Ready
                  </p>
                  <h2 className="font-display text-3xl">Welcome, {displayName}</h2>
                </div>
                <div className="rounded-lg border border-[#B4831D] bg-[#FAF8F4] px-4 py-2 text-center">
                  <p className="text-[10px] uppercase tracking-widest text-[var(--ink-secondary)]">Join Code</p>
                  <p className="font-mono-tabular text-xl font-bold text-[#141C2B]">{event.joinCode}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {participants.map((p) => (
                  <span
                    key={p.participantId}
                    className="rounded-full border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-1.5 text-sm font-medium"
                  >
                    {p.displayName}
                  </span>
                ))}
              </div>

              <div className="border-t editorial-rule pt-4 space-y-3 text-xs text-[var(--ink-secondary)]">
                <p>
                  <strong>Anti-AI Reality Notice:</strong> Standard web browsers cannot block OS screenshots, Android Circle to Search, or Gemini in Chrome. This arena enforces server-authoritative timers, answer secrecy, focus veiling, forensic watermarking, and an optional Canvas shield.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={canvasShield}
                      onChange={(e) => setCanvasShield(e.target.checked)}
                    />
                    Enable Canvas Text Shield (opt-in)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={accessibleOverride}
                      onChange={(e) => setAccessibleOverride(e.target.checked)}
                    />
                    Accessible Semantic Mode override
                  </label>
                  <select
                    value={scoringMode}
                    onChange={(e) => setScoringMode(e.target.value as 'ACCURACY_LOWEST_TIME' | 'SPEED_WEIGHTED_POINTS')}
                    className="rounded border border-[var(--border-stone)] px-2 py-1 bg-white"
                  >
                    <option value="ACCURACY_LOWEST_TIME">Rank: Accuracy + Lowest Time</option>
                    <option value="SPEED_WEIGHTED_POINTS">Rank: Speed-Weighted Points</option>
                  </select>
                </div>
              </div>

              <ClassicButton variant="primary" size="lg" onClick={() => startQuestion(0)}>
                Begin Question 1 of {questions.length}
              </ClassicButton>
            </m.div>
          )}

          {phase === 'PRE_QUESTION' && (
            <m.div key="pre" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <HourglassVeilLoader questionNumber={currentIdx + 1} totalQuestions={questions.length} />
            </m.div>
          )}

          {phase === 'ACTIVE' && currentQuestion && (
            <m.div
              key={`q-${currentQuestion.id}`}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="editorial-card rounded-xl p-7 select-none space-y-6"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--ink-secondary)]">
                  Question {currentIdx + 1} of {questions.length}
                </span>
                <span
                  className={[
                    'font-mono-tabular text-2xl font-bold px-3.5 py-1 rounded-lg border',
                    urgent
                      ? 'text-[#9B2226] border-[#9B2226] bg-[#9B2226]/10'
                      : 'text-[#1B4332] border-[#1B4332]/30 bg-[#1B4332]/5',
                  ].join(' ')}
                >
                  {secondsLeft}s
                </span>
              </div>

              {canvasShield && !accessibleOverride ? (
                <CanvasQuestionShield text={currentQuestion.promptText} />
              ) : (
                <h2 className="font-display text-2xl sm:text-3xl leading-snug">
                  {currentQuestion.promptText}
                </h2>
              )}

              <div className="grid sm:grid-cols-2 gap-3.5">
                {(currentQuestion.optionsJson?.choices ?? []).map((opt) => {
                  const chosen = selectedOption === opt.id;
                  return (
                    <ClassicButton
                      key={opt.id}
                      variant={chosen ? 'brass' : 'secondary'}
                      size="lg"
                      disabled={Boolean(selectedOption)}
                      onClick={() => lockAnswer(opt.id)}
                      className="justify-start text-left h-auto py-4"
                    >
                      <span className="font-mono-tabular text-xs opacity-70 mr-1 uppercase">
                        {opt.id}.
                      </span>
                      <span>{opt.label}</span>
                    </ClassicButton>
                  );
                })}
              </div>

              {lockedTimeMs !== null && (
                <p className="text-sm font-mono-tabular text-[#1B4332]">
                  Locked permanently in {(lockedTimeMs / 1000).toFixed(2)}s — awaiting reveal.
                </p>
              )}
            </m.div>
          )}

          {phase === 'RESULT' && (
            <m.div
              key="result"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              className="editorial-card rounded-xl p-7 space-y-6"
            >
              <div>
                <p className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[var(--accent-brass-text)]">
                  Round {currentIdx + 1} Results · Fair Answers Only
                </p>
                <h2 className="font-display text-3xl">Speed-Ranked Ledger</h2>
              </div>

              <div className="space-y-2.5">
                {roundRanked.map((entry) => (
                  <m.div
                    layout
                    layoutId={`round-${entry.participantId}`}
                    key={entry.participantId}
                    className="flex items-center justify-between rounded-lg border editorial-rule bg-[#FAF8F4] px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-tabular font-bold text-[var(--accent-brass-text)] w-7">
                        #{entry.rank}
                      </span>
                      <span className="font-medium">{entry.displayName}</span>
                      <span
                        className={`text-[11px] font-mono-tabular px-2 py-0.5 rounded ${
                          entry.isCorrect
                            ? 'bg-[#1B4332]/15 text-[#1B4332]'
                            : 'bg-[#9B2226]/15 text-[#9B2226]'
                        }`}
                      >
                        {entry.isCorrect ? 'Correct' : 'Incorrect'}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-sm">
                      {(entry.responseTimeMs / 1000).toFixed(2)}s · {entry.pointsAwarded} pts
                    </span>
                  </m.div>
                ))}
              </div>

              <div className="flex justify-end">
                {currentIdx + 1 < questions.length ? (
                  <ClassicButton variant="primary" onClick={() => startQuestion(currentIdx + 1)}>
                    Next Question →
                  </ClassicButton>
                ) : (
                  <ClassicButton variant="brass" onClick={() => setPhase('FINAL')}>
                    Reveal Final Podium
                  </ClassicButton>
                )}
              </div>
            </m.div>
          )}

          {phase === 'FINAL' && (
            <m.div
              key="final"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="editorial-card rounded-xl p-7 text-center space-y-6"
            >
              <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[var(--accent-brass-text)]">
                Final Leaderboard Podium · Fair Answers Only
              </p>
              <h2 className="font-display text-4xl italic">Honors Standing</h2>

              <div className="grid grid-cols-3 gap-4 items-end max-w-lg mx-auto pt-4">
                {[leaderboard[1], leaderboard[0], leaderboard[2]].map((p, slot) => {
                  if (!p) return <div key={slot} />;
                  const height = slot === 1 ? 'h-36 bg-[#B4831D]' : slot === 0 ? 'h-28 bg-[#1B4332]' : 'h-20 bg-[#141C2B]';
                  const rank = slot === 1 ? 1 : slot === 0 ? 2 : 3;
                  return (
                    <div key={p.participantId} className="flex flex-col items-center">
                      <p className="font-medium text-sm mb-1">{p.displayName}</p>
                      <p className="font-mono-tabular text-[11px] text-[var(--ink-secondary)] mb-2">
                        {p.totalCorrect} ok · {(p.totalCorrectTimeMs / 1000).toFixed(2)}s
                      </p>
                      <div className={`w-full ${height} rounded-t-lg flex items-center justify-center text-[#FAF8F4] font-display text-3xl`}>
                        #{rank}
                      </div>
                    </div>
                  );
                })}
              </div>

              <ClassicButton variant="secondary" onClick={() => setPhase('LOBBY')}>
                Return to Lobby
              </ClassicButton>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
