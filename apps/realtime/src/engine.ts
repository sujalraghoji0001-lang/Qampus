import {
  GRACE_BUFFER_MS,
  PRE_QUESTION_LOADER_MS,
  calculateSpeedWeightedPoints,
  rankLeaderboard,
  rankQuestionResults,
  type IntegrityEventType,
  type LiveQuestionPublic,
  type LiveScoringMode,
  type LiveSessionState,
  type QuestionResultEntry,
  type RankableParticipant,
} from '@quiz/shared';

export interface ArenaQuestionInternal {
  id: string;
  promptText: string;
  type: 'LIVE_MCQ' | 'LIVE_TRUE_FALSE';
  options: Array<{ id: string; label: string }>;
  correctOptionIds: string[];
  timeLimitSeconds: number;
}

export interface ArenaSession {
  eventId: string;
  customTitle: string;
  joinCode: string;
  state: LiveSessionState;
  scoringMode: LiveScoringMode;
  canvasTextShield: boolean;
  questions: ArenaQuestionInternal[];
  currentQuestionIndex: number;
  questionStartedAtServerMs: number | null;
  questionEndsAtServerMs: number | null;
  participants: Map<string, RankableParticipant>;
  // key: `${questionId}:${participantId}` -> permanent lock
  lockedResponses: Map<string, QuestionResultEntry>;
  integrityLog: Array<{
    participantId: string;
    displayName: string;
    eventType: IntegrityEventType;
    occurredAt: string;
  }>;
  timers: {
    startTimer?: ReturnType<typeof setTimeout>;
    endTimer?: ReturnType<typeof setTimeout>;
  };
}

export function createArenaSession(params: {
  eventId: string;
  customTitle: string;
  joinCode: string;
  scoringMode?: LiveScoringMode;
  canvasTextShield?: boolean;
  questions: ArenaQuestionInternal[];
}): ArenaSession {
  return {
    eventId: params.eventId,
    customTitle: params.customTitle,
    joinCode: params.joinCode,
    state: 'LOBBY',
    scoringMode: params.scoringMode ?? 'ACCURACY_LOWEST_TIME',
    canvasTextShield: params.canvasTextShield ?? false,
    questions: params.questions,
    currentQuestionIndex: 0,
    questionStartedAtServerMs: null,
    questionEndsAtServerMs: null,
    participants: new Map(),
    lockedResponses: new Map(),
    integrityLog: [],
    timers: {},
  };
}

export function toPublicQuestion(
  session: ArenaSession,
  index: number
): LiveQuestionPublic | null {
  const q = session.questions[index];
  if (!q) return null;
  // Security invariant: NEVER include correctOptionIds in public payload
  return {
    id: q.id,
    index,
    total: session.questions.length,
    promptText: q.promptText,
    type: q.type,
    options: q.options,
    timeLimitSeconds: q.timeLimitSeconds,
  };
}

export function clearSessionTimers(session: ArenaSession) {
  if (session.timers.startTimer) clearTimeout(session.timers.startTimer);
  if (session.timers.endTimer) clearTimeout(session.timers.endTimer);
  session.timers = {};
}

export function upsertParticipant(
  session: ArenaSession,
  participantId: string,
  displayName: string
): RankableParticipant {
  const existing = session.participants.get(participantId);
  if (existing) {
    existing.connected = true;
    existing.displayName = displayName;
    return existing;
  }
  const created: RankableParticipant = {
    participantId,
    displayName,
    totalCorrect: 0,
    totalCorrectTimeMs: 0,
    totalScore: 0,
    integrityFlagsCount: 0,
    accessibleOverride: false,
    connected: true,
  };
  session.participants.set(participantId, created);
  return created;
}

export function prepareNextQuestion(session: ArenaSession, nowMs: number, questionIndex?: number) {
  clearSessionTimers(session);
  const targetIdx = questionIndex ?? session.currentQuestionIndex;
  const q = session.questions[targetIdx];
  if (!q) {
    session.state = 'FINAL_LEADERBOARD';
    session.questionStartedAtServerMs = null;
    session.questionEndsAtServerMs = null;
    return null;
  }

  session.currentQuestionIndex = targetIdx;
  session.state = 'PRE_QUESTION_LOADER';
  const startAt = nowMs + PRE_QUESTION_LOADER_MS;
  const endAt = startAt + q.timeLimitSeconds * 1000;
  session.questionStartedAtServerMs = startAt;
  session.questionEndsAtServerMs = endAt;
  return { question: q, questionStartedAtServerMs: startAt, questionEndsAtServerMs: endAt };
}

export interface SubmitAnswerOutcome {
  ok: boolean;
  reason?: 'LATE' | 'DUPLICATE' | 'NOT_ACTIVE' | 'INVALID';
  responseTimeMs?: number;
  allConnectedLocked?: boolean;
  lockedCount?: number;
  totalConnected?: number;
}

export function submitParticipantAnswer(
  session: ArenaSession,
  participantId: string,
  questionId: string,
  optionId: string,
  serverNowMs: number
): SubmitAnswerOutcome {
  if (session.state !== 'QUESTION_ACTIVE') {
    return { ok: false, reason: 'NOT_ACTIVE' };
  }

  const q = session.questions[session.currentQuestionIndex];
  if (!q || q.id !== questionId || !session.questionStartedAtServerMs || !session.questionEndsAtServerMs) {
    return { ok: false, reason: 'INVALID' };
  }

  const participant = session.participants.get(participantId);
  if (!participant) {
    return { ok: false, reason: 'INVALID' };
  }

  const lockKey = `${questionId}:${participantId}`;
  if (session.lockedResponses.has(lockKey)) {
    return { ok: false, reason: 'DUPLICATE' };
  }

  if (serverNowMs > session.questionEndsAtServerMs + GRACE_BUFFER_MS) {
    return { ok: false, reason: 'LATE' };
  }

  const responseTimeMs = Math.max(1, serverNowMs - session.questionStartedAtServerMs);
  const isCorrect = q.correctOptionIds.includes(optionId);
  const pointsAwarded = calculateSpeedWeightedPoints(isCorrect, responseTimeMs, q.timeLimitSeconds);

  session.lockedResponses.set(lockKey, {
    participantId,
    displayName: participant.displayName,
    isCorrect,
    responseTimeMs,
    pointsAwarded,
    optionId,
  });

  if (isCorrect) {
    participant.totalCorrect += 1;
    participant.totalCorrectTimeMs += responseTimeMs;
    participant.totalScore += pointsAwarded;
  }

  const connected = [...session.participants.values()].filter((p) => p.connected);
  const lockedCount = connected.filter((p) => session.lockedResponses.has(`${questionId}:${p.participantId}`)).length;

  return {
    ok: true,
    responseTimeMs,
    lockedCount,
    totalConnected: connected.length,
    allConnectedLocked: connected.length > 0 && lockedCount >= connected.length,
  };
}

export function buildQuestionResult(session: ArenaSession) {
  const q = session.questions[session.currentQuestionIndex];
  if (!q) return null;

  const entries: QuestionResultEntry[] = [];
  const distribution: Record<string, number> = {};
  for (const opt of q.options) distribution[opt.id] = 0;

  for (const [key, entry] of session.lockedResponses.entries()) {
    if (!key.startsWith(`${q.id}:`)) continue;
    entries.push(entry);
    distribution[entry.optionId] = (distribution[entry.optionId] ?? 0) + 1;
  }

  return {
    questionId: q.id,
    correctOptionIds: q.correctOptionIds,
    distribution,
    roundRanking: rankQuestionResults(entries),
    leaderboard: rankLeaderboard([...session.participants.values()], session.scoringMode),
  };
}

export function recordIntegrityEvent(
  session: ArenaSession,
  participantId: string,
  eventType: IntegrityEventType,
  occurredAtIso: string
) {
  const p = session.participants.get(participantId);
  if (!p) return null;
  p.integrityFlagsCount += 1;
  const item = {
    participantId,
    displayName: p.displayName,
    eventType,
    totalFlags: p.integrityFlagsCount,
    occurredAt: occurredAtIso,
  };
  session.integrityLog.push(item);
  return item;
}
