import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  autoGradeFormSubmission,
  fisherYatesShuffle,
  generateJoinCode,
  generateReceiptHash,
  sha256Hex,
  type FormSectionDefinition,
  type IntegrityEventType,
  type QuestionDefinition,
  type QuestionType,
} from '@quiz/shared';

// ---------------------------------------------------------------------------
// Data Types (Mode 1: Arcade Quiz, Mode 2: Form Filling, Mode 3: Voting)
// ---------------------------------------------------------------------------

export interface ArenaQuestion {
  id: string;
  promptText: string;
  options: Array<{ id: string; label: string }>;
  correctOptionId: string;
  timeLimitSeconds: number;
  points: number;
}

export interface ArenaParticipant {
  id: string;
  displayName: string;
  joinedAt: string;
  totalCorrect: number;
  totalCorrectTimeMs: number;
  totalScore: number;
  fairCorrect: number;
  fairCorrectTimeMs: number;
  fairScore: number;
  fairAnswersCount: number;
  unfairAnswersCount: number;
  flaggedQuestionIds: string[];
  integrityFlagsCount: number;
  lastIntegrityEvent: string | null;
  accessibleOverride: boolean;
}

export interface ArenaResponse {
  questionId: string;
  participantId: string;
  optionId: string;
  isCorrect: boolean;
  isFair: boolean;
  disqualificationReason: IntegrityEventType | null;
  responseTimeMs: number;
  pointsAwarded: number;
  submittedAt: string;
}

export interface IntegrityLogEntry {
  id: string;
  participantId: string;
  displayName: string;
  eventType: IntegrityEventType;
  questionIndex: number;
  occurredAt: string;
}

export type ArenaPhase =
  | 'LOBBY'
  | 'QUESTION_ACTIVE'
  | 'LEADERBOARD'
  | 'FINAL';

export interface ArenaRecord {
  id: string;
  hostId: string;
  title: string;
  code: string;
  defaultTimeLimitSeconds: number;
  scheduledAt: string | null; // ISO timestamp; participants can only enter at/after this time
  canvasTextShield: boolean;
  phase: ArenaPhase;
  currentQuestionIndex: number;
  questionStartedAtMs: number | null;
  questionEndsAtMs: number | null;
  questions: ArenaQuestion[];
  participants: ArenaParticipant[];
  responses: ArenaResponse[];
  integrityLog: IntegrityLogEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface FormQuestionInput {
  id: string;
  type: QuestionType;
  promptText: string;
  description?: string;
  required: boolean;
  points: number;
  optionsJson?: QuestionDefinition['optionsJson'];
  validationJson?: QuestionDefinition['validationJson'];
  branchingJson?: QuestionDefinition['branchingJson'];
  answerKeyJson?: QuestionDefinition['answerKeyJson'];
}

export interface FormSubmissionRecord {
  id: string;
  formId: string;
  respondentName: string | null;
  respondentEmail: string | null;
  answersJson: Record<string, unknown>;
  autoScore: number | null;
  maxAutoScore: number | null;
  gradingStatus: 'AUTO_GRADED' | 'PENDING_REVIEW' | 'RELEASED';
  submittedAt: string;
}

export interface FormRecord {
  id: string;
  hostId: string;
  title: string;
  description: string;
  code: string;
  acceptResponses: boolean;
  isQuiz: boolean;
  viewMode: 'PER_QUESTION' | 'ALL_AT_ONCE';
  sections: FormSectionDefinition[];
  questions: QuestionDefinition[];
  submissions: FormSubmissionRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface PollOption {
  id: string;
  label: string;
}

export interface PollKnownVote {
  id: string;
  voterToken: string;
  voterName: string;
  optionIds: string[];
  castAt: string;
}

export interface PollAnonymousBallot {
  // STRICT ANONYMITY INVARIANT: ZERO voterName, ZERO voterToken, ZERO IP, ZERO timestamp
  id: string;
  optionIds: string[];
  receiptHash: string;
}

export interface PollRecord {
  id: string;
  hostId: string;
  question: string;
  description: string;
  code: string;
  anonymityMode: 'ANONYMOUS' | 'ANNOUNCED';
  allowMultiple: boolean;
  status: 'OPEN' | 'CLOSED';
  options: PollOption[];
  // Announced mode votes (shows voter names)
  announcedVotes: PollKnownVote[];
  // Anonymous mode: eligibility tokens separate from shuffled ballots
  anonymousVoterHashes: string[];
  anonymousStaging: PollAnonymousBallot[];
  anonymousBallots: PollAnonymousBallot[];
  createdAt: string;
  updatedAt: string;
}

export interface UploadedFileRecord {
  storageKey: string;
  formId: string;
  questionId: string;
  originalDisplayName: string;
  verifiedMimeType: string;
  sizeBytes: number;
}

export interface PlatformData {
  arenas: ArenaRecord[];
  forms: FormRecord[];
  polls: PollRecord[];
  files: UploadedFileRecord[];
}

// ---------------------------------------------------------------------------
// File-Backed Persistence + In-Memory Real-Time Pub/Sub (SSE)
// ---------------------------------------------------------------------------
const DATA_FILE = path.resolve(process.cwd(), 'data', 'platform-store.json');

type Listener = (event: string, payload: unknown) => void;

interface GlobalStore {
  data: PlatformData;
  listeners: Map<string, Set<Listener>>;
  arenaTimers: Map<string, ReturnType<typeof setTimeout>>;
}

function loadInitialData(): PlatformData {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PlatformData>;
      return {
        arenas: Array.isArray(parsed.arenas) ? parsed.arenas : [],
        forms: Array.isArray(parsed.forms) ? parsed.forms : [],
        polls: Array.isArray(parsed.polls) ? parsed.polls : [],
        files: Array.isArray(parsed.files) ? parsed.files : [],
      };
    }
  } catch {
    // start fresh if corrupted
  }
  // ZERO fake/random example entries — clean slate for real host-created items
  return { arenas: [], forms: [], polls: [], files: [] };
}

const g = globalThis as unknown as { __editorialPlatformStore?: GlobalStore };
const state: GlobalStore = g.__editorialPlatformStore ?? {
  data: loadInitialData(),
  listeners: new Map(),
  arenaTimers: new Map(),
};
g.__editorialPlatformStore = state;

function persist() {
  try {
    const dir = path.dirname(DATA_FILE);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(state.data, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist platform store:', err);
  }
}

export function subscribeChannel(channel: string, listener: Listener): () => void {
  let set = state.listeners.get(channel);
  if (!set) {
    set = new Set();
    state.listeners.set(channel, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) state.listeners.delete(channel);
  };
}

export function broadcastChannel(channel: string, event: string, payload: unknown) {
  const set = state.listeners.get(channel);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(event, payload);
    } catch {
      // ignore closed subscriber
    }
  }
}

function uniqueCode(length = 6): string {
  const used = new Set([
    ...state.data.arenas.map((a) => a.code),
    ...state.data.forms.map((f) => f.code),
    ...state.data.polls.map((p) => p.code),
  ]);
  let code = generateJoinCode(length);
  while (used.has(code)) {
    code = generateJoinCode(length);
  }
  return code;
}

// ---------------------------------------------------------------------------
// MODE 1: ARCADE QUIZ (Host an Arena)
// ---------------------------------------------------------------------------

export function listArenas(): ArenaRecord[] {
  return [...state.data.arenas].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getArenaByCode(code: string): ArenaRecord | null {
  const upper = code.trim().toUpperCase();
  return state.data.arenas.find((a) => a.code.toUpperCase() === upper) ?? null;
}

export function getArenaById(id: string): ArenaRecord | null {
  return state.data.arenas.find((a) => a.id === id) ?? null;
}

export function createArena(params: {
  hostId: string;
  title: string;
  defaultTimeLimitSeconds: number;
  scheduledAt: string | null;
  canvasTextShield: boolean;
  questions: Array<{
    promptText: string;
    options: Array<{ id: string; label: string }>;
    correctOptionId: string;
    timeLimitSeconds?: number;
    points?: number;
  }>;
}): ArenaRecord {
  const now = new Date().toISOString();
  const arena: ArenaRecord = {
    id: crypto.randomUUID(),
    hostId: params.hostId,
    title: params.title.trim(),
    code: uniqueCode(6),
    defaultTimeLimitSeconds: Math.max(5, Math.min(300, Math.round(params.defaultTimeLimitSeconds))),
    scheduledAt: params.scheduledAt ? new Date(params.scheduledAt).toISOString() : null,
    canvasTextShield: Boolean(params.canvasTextShield),
    phase: 'LOBBY',
    currentQuestionIndex: 0,
    questionStartedAtMs: null,
    questionEndsAtMs: null,
    questions: params.questions.map((q) => ({
      id: crypto.randomUUID(),
      promptText: q.promptText.trim(),
      options: q.options.map((o, idx) => ({
        id: o.id || String.fromCharCode(97 + idx),
        label: o.label.trim(),
      })),
      correctOptionId: q.correctOptionId,
      timeLimitSeconds: Math.max(
        5,
        Math.min(300, Math.round(q.timeLimitSeconds ?? params.defaultTimeLimitSeconds))
      ),
      points: Math.max(100, q.points ?? 1000),
    })),
    participants: [],
    responses: [],
    integrityLog: [],
    createdAt: now,
    updatedAt: now,
  };
  state.data.arenas.push(arena);
  persist();
  return arena;
}

export function updateArenaConfig(
  code: string,
  updates: {
    title?: string;
    defaultTimeLimitSeconds?: number;
    scheduledAt?: string | null;
    canvasTextShield?: boolean;
    questions?: ArenaQuestion[];
  }
): ArenaRecord | null {
  const arena = getArenaByCode(code);
  if (!arena) return null;
  if (updates.title !== undefined) arena.title = updates.title.trim();
  if (updates.defaultTimeLimitSeconds !== undefined) {
    arena.defaultTimeLimitSeconds = Math.max(5, Math.min(300, Math.round(updates.defaultTimeLimitSeconds)));
  }
  if (updates.scheduledAt !== undefined) {
    arena.scheduledAt = updates.scheduledAt ? new Date(updates.scheduledAt).toISOString() : null;
  }
  if (updates.canvasTextShield !== undefined) arena.canvasTextShield = updates.canvasTextShield;
  if (updates.questions !== undefined) arena.questions = updates.questions;
  arena.updatedAt = new Date().toISOString();
  persist();
  emitArenaUpdate(arena);
  return arena;
}

function ensureParticipantIntegrityFields(p: ArenaParticipant): ArenaParticipant {
  if (!Array.isArray(p.flaggedQuestionIds)) p.flaggedQuestionIds = [];
  if (typeof p.fairCorrect !== 'number') p.fairCorrect = p.totalCorrect ?? 0;
  if (typeof p.fairCorrectTimeMs !== 'number') p.fairCorrectTimeMs = p.totalCorrectTimeMs ?? 0;
  if (typeof p.fairScore !== 'number') p.fairScore = p.totalScore ?? 0;
  if (typeof p.fairAnswersCount !== 'number') p.fairAnswersCount = 0;
  if (typeof p.unfairAnswersCount !== 'number') p.unfairAnswersCount = 0;
  return p;
}

function recomputeParticipantTotals(arena: ArenaRecord, participant: ArenaParticipant) {
  ensureParticipantIntegrityFields(participant);
  const flaggedSet = new Set(participant.flaggedQuestionIds);
  let totalCorrect = 0;
  let totalCorrectTimeMs = 0;
  let totalScore = 0;
  let fairCorrect = 0;
  let fairCorrectTimeMs = 0;
  let fairScore = 0;
  let fairAnswersCount = 0;
  let unfairAnswersCount = 0;

  for (const r of arena.responses) {
    if (r.participantId !== participant.id) continue;
    const isFair = r.isFair !== false && !flaggedSet.has(r.questionId);
    r.isFair = isFair;
    if (r.isCorrect) {
      totalCorrect += 1;
      totalCorrectTimeMs += r.responseTimeMs;
      totalScore += r.pointsAwarded;
    }
    if (isFair) {
      fairAnswersCount += 1;
      if (r.isCorrect) {
        fairCorrect += 1;
        fairCorrectTimeMs += r.responseTimeMs;
        fairScore += r.pointsAwarded;
      }
    } else {
      unfairAnswersCount += 1;
    }
  }

  participant.totalCorrect = totalCorrect;
  participant.totalCorrectTimeMs = totalCorrectTimeMs;
  participant.totalScore = totalScore;
  participant.fairCorrect = fairCorrect;
  participant.fairCorrectTimeMs = fairCorrectTimeMs;
  participant.fairScore = fairScore;
  participant.fairAnswersCount = fairAnswersCount;
  participant.unfairAnswersCount = unfairAnswersCount;
}

export function isParticipantFairOnLeaderboard(arena: ArenaRecord, p: ArenaParticipant): boolean {
  ensureParticipantIntegrityFields(p);
  const pResponses = arena.responses.filter((r) => r.participantId === p.id);
  const hasFairAnswer = pResponses.some((r) => r.isFair !== false);
  const hasUnfairFlag =
    p.flaggedQuestionIds.length > 0 ||
    p.integrityFlagsCount > 0 ||
    pResponses.some((r) => r.isFair === false);
  return hasFairAnswer && !hasUnfairFlag;
}

export function computeArenaLeaderboard(arena: ArenaRecord) {
  return arena.participants
    .map((p) => {
      recomputeParticipantTotals(arena, p);
      return p;
    })
    // STRICT RULE: Leaderboard displays ONLY participants with fair answers (zero cheating flags).
    .filter((p) => isParticipantFairOnLeaderboard(arena, p))
    .sort((a, b) => {
      // Fair correct answers first, then fastest total fair correct response time!
      if (b.fairCorrect !== a.fairCorrect) return b.fairCorrect - a.fairCorrect;
      if (a.fairCorrect > 0 && a.fairCorrectTimeMs !== b.fairCorrectTimeMs) {
        return a.fairCorrectTimeMs - b.fairCorrectTimeMs;
      }
      if (b.fairScore !== a.fairScore) return b.fairScore - a.fairScore;
      return a.displayName.localeCompare(b.displayName);
    })
    .map((p, idx) => ({
      ...p,
      totalCorrect: p.fairCorrect,
      totalCorrectTimeMs: p.fairCorrectTimeMs,
      totalScore: p.fairScore,
      rank: idx + 1,
    }));
}

export function computeQuestionRoundRanking(arena: ArenaRecord, questionIndex: number) {
  const q = arena.questions[questionIndex];
  if (!q) return [];
  const pMap = new Map(arena.participants.map((p) => [p.id, ensureParticipantIntegrityFields(p)]));
  const rows = arena.responses
    // Only fair responses appear in round rankings.
    .filter((r) => {
      if (r.questionId !== q.id) return false;
      const p = pMap.get(r.participantId);
      if (!p) return false;
      return r.isFair !== false && !p.flaggedQuestionIds.includes(q.id);
    })
    .map((r) => ({
      participantId: r.participantId,
      displayName: pMap.get(r.participantId)?.displayName ?? 'Participant',
      optionId: r.optionId,
      isCorrect: r.isCorrect,
      isFair: true,
      responseTimeMs: r.responseTimeMs,
      pointsAwarded: r.pointsAwarded,
    }))
    .sort((a, b) => {
      if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
      return a.responseTimeMs - b.responseTimeMs;
    });
  return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
}

export function buildArenaPublicSnapshot(arena: ArenaRecord, includeHostDetails = false) {
  const q = arena.questions[arena.currentQuestionIndex] ?? null;
  const activeQuestion =
    arena.phase === 'QUESTION_ACTIVE' && q
      ? {
          id: q.id,
          index: arena.currentQuestionIndex,
          total: arena.questions.length,
          promptText: q.promptText,
          options: q.options,
          timeLimitSeconds: q.timeLimitSeconds,
          points: q.points,
          // NEVER leak correctOptionId during QUESTION_ACTIVE
          ...(includeHostDetails ? { correctOptionId: q.correctOptionId } : {}),
        }
      : null;

  const revealQuestion =
    (arena.phase === 'LEADERBOARD' || arena.phase === 'FINAL') && q
      ? {
          id: q.id,
          index: arena.currentQuestionIndex,
          total: arena.questions.length,
          promptText: q.promptText,
          options: q.options,
          correctOptionId: q.correctOptionId,
        }
      : null;

  const distribution: Record<string, number> = {};
  if (q && (arena.phase === 'LEADERBOARD' || arena.phase === 'FINAL' || includeHostDetails)) {
    for (const o of q.options) distribution[o.id] = 0;
    for (const r of arena.responses) {
      if (r.questionId === q.id) {
        distribution[r.optionId] = (distribution[r.optionId] ?? 0) + 1;
      }
    }
  }

  const answeredCurrentCount = q
    ? arena.responses.filter((r) => r.questionId === q.id).length
    : 0;

  return {
    id: arena.id,
    title: arena.title,
    code: arena.code,
    phase: arena.phase,
    defaultTimeLimitSeconds: arena.defaultTimeLimitSeconds,
    scheduledAt: arena.scheduledAt,
    canvasTextShield: arena.canvasTextShield,
    currentQuestionIndex: arena.currentQuestionIndex,
    totalQuestions: arena.questions.length,
    questionStartedAtMs: arena.questionStartedAtMs,
    questionEndsAtMs: arena.questionEndsAtMs,
    serverNowMs: Date.now(),
    activeQuestion,
    revealQuestion,
    distribution,
    answeredCurrentCount,
    participantsCount: arena.participants.length,
    participants: arena.participants.map((p) => {
      recomputeParticipantTotals(arena, p);
      return {
        id: p.id,
        displayName: p.displayName,
        totalCorrect: p.fairCorrect,
        totalCorrectTimeMs: p.fairCorrectTimeMs,
        totalScore: p.fairScore,
        fairAnswersCount: p.fairAnswersCount,
        unfairAnswersCount: p.unfairAnswersCount,
        integrityFlagsCount: p.integrityFlagsCount,
        lastIntegrityEvent: p.lastIntegrityEvent,
        accessibleOverride: p.accessibleOverride,
        excludedFromLeaderboard: p.flaggedQuestionIds.length > 0 || p.integrityFlagsCount > 0,
      };
    }),
    leaderboard: computeArenaLeaderboard(arena),
    roundRanking:
      arena.phase === 'LEADERBOARD' || arena.phase === 'FINAL'
        ? computeQuestionRoundRanking(arena, arena.currentQuestionIndex)
        : [],
    ...(includeHostDetails
      ? {
          questions: arena.questions,
          integrityLog: arena.integrityLog.slice(-50).reverse(),
          excludedParticipants: arena.participants
            .filter((p) => p.flaggedQuestionIds.length > 0 || p.integrityFlagsCount > 0)
            .map((p) => ({
              id: p.id,
              displayName: p.displayName,
              integrityFlagsCount: p.integrityFlagsCount,
              lastIntegrityEvent: p.lastIntegrityEvent,
              flaggedQuestionsCount: p.flaggedQuestionIds.length,
              unfairAnswersCount: p.unfairAnswersCount,
            })),
        }
      : {}),
  };
}

function clearArenaTimer(code: string) {
  const existing = state.arenaTimers.get(code);
  if (existing) {
    clearTimeout(existing);
    state.arenaTimers.delete(code);
  }
}

export function emitArenaUpdate(arena: ArenaRecord) {
  broadcastChannel(`arena:${arena.code}`, 'arena:update', {
    public: buildArenaPublicSnapshot(arena, false),
    host: buildArenaPublicSnapshot(arena, true),
  });
}

function scheduleArenaAutoReveal(arena: ArenaRecord) {
  clearArenaTimer(arena.code);
  if (!arena.questionEndsAtMs) return;
  const delayMs = Math.max(50, arena.questionEndsAtMs - Date.now());
  const timer = setTimeout(() => {
    const live = getArenaByCode(arena.code);
    if (!live || live.phase !== 'QUESTION_ACTIVE') return;
    live.phase = 'LEADERBOARD';
    live.updatedAt = new Date().toISOString();
    persist();
    emitArenaUpdate(live);
  }, delayMs);
  state.arenaTimers.set(arena.code, timer);
}

export function joinArenaParticipant(
  code: string,
  displayName: string,
  existingId?: string
): { ok: true; participant: ArenaParticipant; arena: ArenaRecord } | { ok: false; error: string; status: number } {
  const arena = getArenaByCode(code);
  if (!arena) return { ok: false, error: 'Arena not found for that code.', status: 404 };

  // Check schedule lock: participants can only enter at/after designated time
  if (arena.scheduledAt && Date.now() < new Date(arena.scheduledAt).getTime()) {
    return {
      ok: false,
      error: `This Arena opens at ${new Date(arena.scheduledAt).toLocaleString()}.`,
      status: 403,
    };
  }

  const trimmed = displayName.trim();
  if (!trimmed) return { ok: false, error: 'Display name is required.', status: 400 };

  if (existingId) {
    const prev = arena.participants.find((p) => p.id === existingId);
    if (prev) {
      prev.displayName = trimmed;
      persist();
      emitArenaUpdate(arena);
      return { ok: true, participant: prev, arena };
    }
  }

  const participant: ArenaParticipant = {
    id: crypto.randomUUID(),
    displayName: trimmed.slice(0, 50),
    joinedAt: new Date().toISOString(),
    totalCorrect: 0,
    totalCorrectTimeMs: 0,
    totalScore: 0,
    fairCorrect: 0,
    fairCorrectTimeMs: 0,
    fairScore: 0,
    fairAnswersCount: 0,
    unfairAnswersCount: 0,
    flaggedQuestionIds: [],
    integrityFlagsCount: 0,
    lastIntegrityEvent: null,
    accessibleOverride: false,
  };
  arena.participants.push(participant);
  arena.updatedAt = new Date().toISOString();
  persist();
  emitArenaUpdate(arena);
  return { ok: true, participant, arena };
}

export function controlArena(
  code: string,
  action: 'START' | 'NEXT' | 'SHOW_LEADERBOARD' | 'FINAL' | 'RESET' | 'TOGGLE_SHIELD' | 'SET_OVERRIDE',
  extra?: { participantId?: string; accessibleOverride?: boolean; canvasTextShield?: boolean }
): { ok: true; arena: ArenaRecord } | { ok: false; error: string } {
  const arena = getArenaByCode(code);
  if (!arena) return { ok: false, error: 'Arena not found.' };

  if (action === 'TOGGLE_SHIELD') {
    arena.canvasTextShield = Boolean(extra?.canvasTextShield);
    arena.updatedAt = new Date().toISOString();
    persist();
    emitArenaUpdate(arena);
    return { ok: true, arena };
  }

  if (action === 'SET_OVERRIDE' && extra?.participantId) {
    const p = arena.participants.find((item) => item.id === extra.participantId);
    if (p) {
      p.accessibleOverride = Boolean(extra.accessibleOverride);
      persist();
      emitArenaUpdate(arena);
    }
    return { ok: true, arena };
  }

  if (action === 'RESET') {
    clearArenaTimer(arena.code);
    arena.phase = 'LOBBY';
    arena.currentQuestionIndex = 0;
    arena.questionStartedAtMs = null;
    arena.questionEndsAtMs = null;
    arena.responses = [];
    arena.integrityLog = [];
    for (const p of arena.participants) {
      p.totalCorrect = 0;
      p.totalCorrectTimeMs = 0;
      p.totalScore = 0;
      p.fairCorrect = 0;
      p.fairCorrectTimeMs = 0;
      p.fairScore = 0;
      p.fairAnswersCount = 0;
      p.unfairAnswersCount = 0;
      p.flaggedQuestionIds = [];
      p.integrityFlagsCount = 0;
      p.lastIntegrityEvent = null;
    }
    arena.updatedAt = new Date().toISOString();
    persist();
    emitArenaUpdate(arena);
    return { ok: true, arena };
  }

  if (action === 'SHOW_LEADERBOARD') {
    clearArenaTimer(arena.code);
    arena.phase = 'LEADERBOARD';
    arena.updatedAt = new Date().toISOString();
    persist();
    emitArenaUpdate(arena);
    return { ok: true, arena };
  }

  if (action === 'FINAL') {
    clearArenaTimer(arena.code);
    arena.phase = 'FINAL';
    arena.updatedAt = new Date().toISOString();
    persist();
    emitArenaUpdate(arena);
    return { ok: true, arena };
  }

  // START or NEXT
  const nextIdx = action === 'START' ? 0 : arena.currentQuestionIndex + 1;
  const q = arena.questions[nextIdx];
  if (!q) {
    clearArenaTimer(arena.code);
    arena.phase = 'FINAL';
    arena.questionStartedAtMs = null;
    arena.questionEndsAtMs = null;
    arena.updatedAt = new Date().toISOString();
    persist();
    emitArenaUpdate(arena);
    return { ok: true, arena };
  }

  const now = Date.now();
  arena.currentQuestionIndex = nextIdx;
  arena.phase = 'QUESTION_ACTIVE';
  arena.questionStartedAtMs = now;
  arena.questionEndsAtMs = now + q.timeLimitSeconds * 1000;
  arena.updatedAt = new Date().toISOString();
  persist();
  emitArenaUpdate(arena);
  scheduleArenaAutoReveal(arena);
  return { ok: true, arena };
}

export function submitArenaAnswer(
  code: string,
  participantId: string,
  questionId: string,
  optionId: string
): { ok: true; responseTimeMs: number; isFair: boolean; disqualificationReason: IntegrityEventType | null } | { ok: false; error: string } {
  const arena = getArenaByCode(code);
  if (!arena) return { ok: false, error: 'Arena not found.' };
  if (arena.phase !== 'QUESTION_ACTIVE') {
    return { ok: false, error: 'This question is not currently active.' };
  }

  const q = arena.questions[arena.currentQuestionIndex];
  if (!q || q.id !== questionId || !arena.questionStartedAtMs || !arena.questionEndsAtMs) {
    return { ok: false, error: 'Question mismatch.' };
  }

  const participant = arena.participants.find((p) => p.id === participantId);
  if (!participant) return { ok: false, error: 'Participant not registered in this Arena.' };
  ensureParticipantIntegrityFields(participant);

  if (arena.responses.some((r) => r.questionId === q.id && r.participantId === participantId)) {
    return { ok: false, error: 'Your answer is already locked.' };
  }

  const now = Date.now();
  if (now > arena.questionEndsAtMs + 250) {
    return { ok: false, error: 'Time expired before submission arrived.' };
  }

  const responseTimeMs = Math.max(1, now - arena.questionStartedAtMs);
  const isCorrect = optionId === q.correctOptionId;
  const limitMs = Math.max(1000, q.timeLimitSeconds * 1000);
  const pointsAwarded = isCorrect
    ? Math.round(q.points * 0.5 + q.points * 0.5 * (1 - Math.min(responseTimeMs, limitMs) / limitMs))
    : 0;

  // Check if ONLY this participant already triggered a cheating event on this question.
  const flaggedForThisQuestion = participant.flaggedQuestionIds.includes(q.id);
  const isFair = !flaggedForThisQuestion;
  const disqualificationReason = flaggedForThisQuestion
    ? ((participant.lastIntegrityEvent as IntegrityEventType | null) ?? 'TAB_HIDDEN')
    : null;

  arena.responses.push({
    questionId: q.id,
    participantId,
    optionId,
    isCorrect,
    isFair,
    disqualificationReason,
    responseTimeMs,
    pointsAwarded: isFair ? pointsAwarded : 0,
    submittedAt: new Date().toISOString(),
  });

  recomputeParticipantTotals(arena, participant);

  // Auto-advance to leaderboard if all joined participants have answered
  const answeredCount = arena.responses.filter((r) => r.questionId === q.id).length;
  if (arena.participants.length > 0 && answeredCount >= arena.participants.length) {
    clearArenaTimer(arena.code);
    arena.phase = 'LEADERBOARD';
  }

  arena.updatedAt = new Date().toISOString();
  persist();
  emitArenaUpdate(arena);
  return { ok: true, responseTimeMs, isFair, disqualificationReason };
}

/**
 * Isolated per-participant cheating handler.
 * Strictly affects ONLY `participantId`: marks their current question attempt unfair
 * and excludes them from the fair-only leaderboard, leaving every other participant
 * completely unaffected.
 */
export function logArenaIntegrityEvent(
  code: string,
  participantId: string,
  eventType: IntegrityEventType
) {
  const arena = getArenaByCode(code);
  if (!arena) return null;
  const p = arena.participants.find((item) => item.id === participantId);
  if (!p) return null;
  ensureParticipantIntegrityFields(p);

  const currentQ = arena.phase === 'QUESTION_ACTIVE' ? arena.questions[arena.currentQuestionIndex] : null;
  p.integrityFlagsCount += 1;
  p.lastIntegrityEvent = eventType;

  // Only affect this participant's record for the active question (if any).
  if (currentQ) {
    if (!p.flaggedQuestionIds.includes(currentQ.id)) {
      p.flaggedQuestionIds.push(currentQ.id);
    }
    const existingResponse = arena.responses.find(
      (r) => r.questionId === currentQ.id && r.participantId === participantId
    );
    if (existingResponse) {
      existingResponse.isFair = false;
      existingResponse.disqualificationReason = eventType;
      existingResponse.pointsAwarded = 0;
    }
  }

  recomputeParticipantTotals(arena, p);

  const entry: IntegrityLogEntry = {
    id: crypto.randomUUID(),
    participantId,
    displayName: p.displayName,
    eventType,
    questionIndex: arena.currentQuestionIndex,
    occurredAt: new Date().toISOString(),
  };
  arena.integrityLog.push(entry);
  persist();
  emitArenaUpdate(arena);
  return {
    entry,
    hostId: arena.hostId,
    arenaCode: arena.code,
    affectedParticipantId: p.id,
    affectedDisplayName: p.displayName,
    excludedFromLeaderboard: true,
  };
}

// ---------------------------------------------------------------------------
// MODE 2: FORM FILLING (Google Forms-Style Server-Recorded Forms)
// ---------------------------------------------------------------------------

export function listForms(): FormRecord[] {
  return [...state.data.forms].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getFormByCode(code: string): FormRecord | null {
  const upper = code.trim().toUpperCase();
  return state.data.forms.find((f) => f.code.toUpperCase() === upper) ?? null;
}

export function createForm(params: {
  hostId: string;
  title: string;
  description: string;
  isQuiz: boolean;
  viewMode: 'PER_QUESTION' | 'ALL_AT_ONCE';
  questions: QuestionDefinition[];
  sections?: FormSectionDefinition[];
}): FormRecord {
  const now = new Date().toISOString();
  const form: FormRecord = {
    id: crypto.randomUUID(),
    hostId: params.hostId,
    title: params.title.trim(),
    description: params.description.trim(),
    code: uniqueCode(6),
    acceptResponses: true,
    isQuiz: Boolean(params.isQuiz),
    viewMode: params.viewMode,
    sections: params.sections ?? [],
    questions: params.questions.map((q, idx) => ({
      ...q,
      id: q.id || crypto.randomUUID(),
      orderIndex: idx,
    })),
    submissions: [],
    createdAt: now,
    updatedAt: now,
  };
  state.data.forms.push(form);
  persist();
  return form;
}

export function recordFormSubmission(
  code: string,
  payload: {
    respondentName?: string | null;
    respondentEmail?: string | null;
    answers: Record<string, unknown>;
  }
): { ok: true; submission: FormSubmissionRecord; form: FormRecord } | { ok: false; error: string } {
  const form = getFormByCode(code);
  if (!form) return { ok: false, error: 'Form not found.' };
  if (!form.acceptResponses) return { ok: false, error: 'This form is closed for new responses.' };

  const grade = form.isQuiz ? autoGradeFormSubmission(form.questions, payload.answers) : null;
  const submission: FormSubmissionRecord = {
    id: crypto.randomUUID(),
    formId: form.id,
    respondentName: payload.respondentName?.trim() || null,
    respondentEmail: payload.respondentEmail?.trim() || null,
    answersJson: payload.answers,
    autoScore: grade ? grade.autoScore : null,
    maxAutoScore: grade ? grade.maxAutoScore : null,
    gradingStatus: grade?.needsManualReview ? 'PENDING_REVIEW' : 'AUTO_GRADED',
    submittedAt: new Date().toISOString(),
  };
  form.submissions.push(submission);
  form.updatedAt = new Date().toISOString();
  persist();
  broadcastChannel(`form:${form.code}`, 'form:submission', {
    submissionCount: form.submissions.length,
    latest: submission,
  });
  return { ok: true, submission, form };
}

export function registerUploadedFile(meta: UploadedFileRecord) {
  state.data.files.push(meta);
  persist();
}

export function getUploadedFile(storageKey: string): UploadedFileRecord | null {
  return state.data.files.find((f) => f.storageKey === storageKey) ?? null;
}

// ---------------------------------------------------------------------------
// MODE 3: VOTING (Anonymous / Announced) — WhatsApp Polls-Style Live Voting
// ---------------------------------------------------------------------------

export function listPolls(): PollRecord[] {
  return [...state.data.polls].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getPollByCode(code: string): PollRecord | null {
  const upper = code.trim().toUpperCase();
  return state.data.polls.find((p) => p.code.toUpperCase() === upper) ?? null;
}

export function createPoll(params: {
  hostId: string;
  question: string;
  description: string;
  anonymityMode: 'ANONYMOUS' | 'ANNOUNCED';
  allowMultiple: boolean;
  options: string[];
}): PollRecord {
  const now = new Date().toISOString();
  const poll: PollRecord = {
    id: crypto.randomUUID(),
    hostId: params.hostId,
    question: params.question.trim(),
    description: params.description.trim(),
    code: uniqueCode(6),
    anonymityMode: params.anonymityMode,
    allowMultiple: Boolean(params.allowMultiple),
    status: 'OPEN',
    options: params.options
      .map((label) => label.trim())
      .filter(Boolean)
      .map((label) => ({ id: crypto.randomUUID().slice(0, 8), label })),
    announcedVotes: [],
    anonymousVoterHashes: [],
    anonymousStaging: [],
    anonymousBallots: [],
    createdAt: now,
    updatedAt: now,
  };
  state.data.polls.push(poll);
  persist();
  return poll;
}

export function buildPollSnapshot(poll: PollRecord) {
  const counts: Record<string, number> = {};
  const votersByOption: Record<string, string[]> = {};
  for (const o of poll.options) {
    counts[o.id] = 0;
    votersByOption[o.id] = [];
  }

  let totalVotes = 0;
  let totalVoters = 0;

  if (poll.anonymityMode === 'ANNOUNCED') {
    totalVoters = poll.announcedVotes.length;
    for (const v of poll.announcedVotes) {
      for (const oid of v.optionIds) {
        if (counts[oid] !== undefined) {
          counts[oid] += 1;
          votersByOption[oid]!.push(v.voterName);
          totalVotes += 1;
        }
      }
    }
  } else {
    // Combine flushed shuffled ballots + pending staging count for live WhatsApp-style tally
    totalVoters = poll.anonymousVoterHashes.length;
    const allAnonBallots = [...poll.anonymousBallots, ...poll.anonymousStaging];
    for (const b of allAnonBallots) {
      for (const oid of b.optionIds) {
        if (counts[oid] !== undefined) {
          counts[oid] += 1;
          totalVotes += 1;
        }
      }
    }
  }

  const options = poll.options.map((o) => {
    const count = counts[o.id] ?? 0;
    const base = poll.allowMultiple ? totalVoters : totalVotes;
    const percentage = base > 0 ? Math.round((count / base) * 1000) / 10 : 0;
    return {
      id: o.id,
      label: o.label,
      count,
      percentage,
      voters: poll.anonymityMode === 'ANNOUNCED' ? (votersByOption[o.id] ?? []) : [],
    };
  });

  return {
    id: poll.id,
    code: poll.code,
    question: poll.question,
    description: poll.description,
    anonymityMode: poll.anonymityMode,
    allowMultiple: poll.allowMultiple,
    status: poll.status,
    totalVoters,
    totalVotes,
    options,
    receipts:
      poll.anonymityMode === 'ANONYMOUS' && poll.status === 'CLOSED'
        ? poll.anonymousBallots.map((b) => b.receiptHash)
        : [],
    updatedAt: poll.updatedAt,
  };
}

function emitPollUpdate(poll: PollRecord) {
  broadcastChannel(`poll:${poll.code}`, 'poll:update', buildPollSnapshot(poll));
}

function flushPollStaging(poll: PollRecord, force = false) {
  if (poll.anonymousStaging.length === 0) return;
  if (!force && poll.anonymousStaging.length < 5) return;
  const shuffled = fisherYatesShuffle(poll.anonymousStaging);
  poll.anonymousBallots.push(...shuffled);
  poll.anonymousStaging = [];
}

export function castPollVote(
  code: string,
  params: { voterToken: string; voterName?: string; optionIds: string[] }
): { ok: true; snapshot: ReturnType<typeof buildPollSnapshot>; receiptHash?: string } | { ok: false; error: string } {
  const poll = getPollByCode(code);
  if (!poll) return { ok: false, error: 'Poll not found.' };
  if (poll.status !== 'OPEN') return { ok: false, error: 'This poll is closed.' };

  const validIds = new Set(poll.options.map((o) => o.id));
  const uniqueSelected = [...new Set(params.optionIds)].filter((id) => validIds.has(id));
  if (uniqueSelected.length === 0) return { ok: false, error: 'Select at least one option.' };
  if (!poll.allowMultiple && uniqueSelected.length > 1) {
    return { ok: false, error: 'Only one option can be selected in this poll.' };
  }

  if (poll.anonymityMode === 'ANNOUNCED') {
    const cleanName = params.voterName?.trim();
    if (!cleanName) return { ok: false, error: 'Enter your name for an Announced poll.' };
    const existing = poll.announcedVotes.find((v) => v.voterToken === params.voterToken);
    if (existing) {
      // WhatsApp-style update vote in place
      existing.optionIds = uniqueSelected;
      existing.voterName = cleanName.slice(0, 50);
      existing.castAt = new Date().toISOString();
    } else {
      poll.announcedVotes.push({
        id: crypto.randomUUID(),
        voterToken: params.voterToken,
        voterName: cleanName.slice(0, 50),
        optionIds: uniqueSelected,
        castAt: new Date().toISOString(),
      });
    }
    poll.updatedAt = new Date().toISOString();
    persist();
    const snap = buildPollSnapshot(poll);
    emitPollUpdate(poll);
    return { ok: true, snapshot: snap };
  }

  // ANONYMOUS double-envelope mode: one vote per browser token, ZERO link to ballot
  const hash = sha256Hex(`${poll.id}:${params.voterToken}`);
  if (poll.anonymousVoterHashes.includes(hash)) {
    return { ok: false, error: 'You have already voted in this anonymous poll.' };
  }

  poll.anonymousVoterHashes.push(hash);
  const receiptHash = generateReceiptHash();
  poll.anonymousStaging.push({
    id: crypto.randomUUID(),
    optionIds: uniqueSelected,
    receiptHash,
  });
  flushPollStaging(poll, false);
  poll.updatedAt = new Date().toISOString();
  persist();
  const snap = buildPollSnapshot(poll);
  emitPollUpdate(poll);
  return { ok: true, snapshot: snap, receiptHash };
}

export function setPollStatus(code: string, status: 'OPEN' | 'CLOSED') {
  const poll = getPollByCode(code);
  if (!poll) return null;
  poll.status = status;
  if (status === 'CLOSED') {
    flushPollStaging(poll, true);
  }
  poll.updatedAt = new Date().toISOString();
  persist();
  emitPollUpdate(poll);
  return poll;
}
