import type { IntegrityEventType, LiveScoringMode, LiveSessionState } from './schemas.js';

export const GRACE_BUFFER_MS = 150;
export const PRE_QUESTION_LOADER_MS = 1500;

export interface ClockSyncSample {
  t0: number;
  serverTime: number;
  t1: number;
  rtt: number;
  offset: number;
}

/**
 * Computes NTP-like RTT and clock offset from a single ping sample:
 * rtt = t1 - t0
 * offset = serverTime - (t0 + rtt / 2)
 */
export function computeClockSyncSample(t0: number, serverTime: number, t1: number): ClockSyncSample {
  const rtt = Math.max(0, t1 - t0);
  const offset = serverTime - (t0 + rtt / 2);
  return { t0, serverTime, t1, rtt, offset };
}

/** Picks the lowest-RTT sample for the most accurate server clock offset. */
export function selectBestClockOffset(samples: ClockSyncSample[]): number {
  if (samples.length === 0) return 0;
  let best = samples[0]!;
  for (const s of samples) {
    if (s.rtt < best.rtt) best = s;
  }
  return best.offset;
}

export function calculateSpeedWeightedPoints(
  isCorrect: boolean,
  responseTimeMs: number,
  timeLimitSeconds: number
): number {
  if (!isCorrect) return 0;
  const limitMs = Math.max(1000, timeLimitSeconds * 1000);
  const clamped = Math.max(0, Math.min(responseTimeMs, limitMs));
  return 500 + Math.round(500 * (1 - clamped / limitMs));
}

export interface RankableParticipant {
  participantId: string;
  displayName: string;
  totalCorrect: number;
  totalCorrectTimeMs: number;
  totalScore: number;
  integrityFlagsCount: number;
  accessibleOverride: boolean;
  connected: boolean;
}

export function rankLeaderboard(
  participants: RankableParticipant[],
  mode: LiveScoringMode
): Array<RankableParticipant & { rank: number }> {
  const sorted = [...participants].sort((a, b) => {
    if (mode === 'SPEED_WEIGHTED_POINTS') {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return a.totalCorrectTimeMs - b.totalCorrectTimeMs;
    }
    // Default: Mode A (Accuracy + Lowest Time)
    if (b.totalCorrect !== a.totalCorrect) return b.totalCorrect - a.totalCorrect;
    return a.totalCorrectTimeMs - b.totalCorrectTimeMs;
  });

  return sorted.map((p, idx) => ({ ...p, rank: idx + 1 }));
}

export interface QuestionResultEntry {
  participantId: string;
  displayName: string;
  isCorrect: boolean;
  responseTimeMs: number;
  pointsAwarded: number;
  optionId: string;
}

export function rankQuestionResults(
  entries: QuestionResultEntry[]
): Array<QuestionResultEntry & { rank: number }> {
  const sorted = [...entries].sort((a, b) => {
    if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
    return a.responseTimeMs - b.responseTimeMs;
  });
  return sorted.map((e, idx) => ({ ...e, rank: idx + 1 }));
}

// Socket.IO typed event contracts
export interface LiveQuestionPublic {
  id: string;
  index: number;
  total: number;
  promptText: string;
  type: 'LIVE_MCQ' | 'LIVE_TRUE_FALSE';
  options: Array<{ id: string; label: string }>;
  timeLimitSeconds: number;
  // Note: NEVER include correct answer while QUESTION_ACTIVE
}

export interface ServerToClientEvents {
  'session:state': (payload: {
    state: LiveSessionState;
    eventId: string;
    customTitle: string;
    joinCode: string;
    currentQuestionIndex: number;
    totalQuestions: number;
    questionStartedAtServerMs: number | null;
    questionEndsAtServerMs: number | null;
    scoringMode: LiveScoringMode;
    canvasTextShield: boolean;
    participants: RankableParticipant[];
    question?: LiveQuestionPublic | null;
  }) => void;
  'question:prepare': (payload: {
    questionIndex: number;
    totalQuestions: number;
    questionStartedAtServerMs: number;
    questionEndsAtServerMs: number;
  }) => void;
  'question:start': (payload: {
    question: LiveQuestionPublic;
    questionStartedAtServerMs: number;
    questionEndsAtServerMs: number;
  }) => void;
  'question:locked': (payload: { questionId: string; lockedCount: number; totalConnected: number }) => void;
  'question:result': (payload: {
    questionId: string;
    correctOptionIds: string[];
    distribution: Record<string, number>;
    roundRanking: Array<QuestionResultEntry & { rank: number }>;
    leaderboard: Array<RankableParticipant & { rank: number }>;
  }) => void;
  'session:final': (payload: {
    leaderboard: Array<RankableParticipant & { rank: number }>;
    scoringMode: LiveScoringMode;
  }) => void;
  'answer:ack': (payload: {
    ok: boolean;
    locked?: boolean;
    responseTimeMs?: number;
    reason?: 'LATE' | 'DUPLICATE' | 'NOT_ACTIVE' | 'INVALID';
  }) => void;
  'integrity:alert': (payload: {
    participantId: string;
    displayName: string;
    eventType: IntegrityEventType;
    totalFlags: number;
    occurredAt: string;
  }) => void;
  'turnout:update': (payload: { eventId: string; count: number; totalEligible: number | null }) => void;
  'participant:override': (payload: { participantId: string; accessibleOverride: boolean }) => void;
}

export interface ClientToServerEvents {
  'clock:ping': (
    payload: { t0: number },
    cb: (res: { t0: number; serverTime: number }) => void
  ) => void;
  'answer:submit': (
    payload: { questionId: string; optionId: string },
    cb?: (res: {
      ok: boolean;
      responseTimeMs?: number;
      reason?: 'LATE' | 'DUPLICATE' | 'NOT_ACTIVE' | 'INVALID';
    }) => void
  ) => void;
  'integrity:event': (payload: { questionId: string | null; eventType: IntegrityEventType }) => void;
  'host:start': () => void;
  'host:next': () => void;
  'host:lock_now': () => void;
  'host:set_accessible_override': (payload: { participantId: string; accessibleOverride: boolean }) => void;
  'host:toggle_canvas_shield': (payload: { enabled: boolean }) => void;
  'host:set_scoring_mode': (payload: { scoringMode: LiveScoringMode }) => void;
}
