import crypto from 'node:crypto';
import {
  fisherYatesShuffle,
  generateJoinCode,
  generateReceiptHash,
  generateVotingCode,
  normalizeVoterIdentifier,
  sha256Hex,
  slugifyTitle,
  tallyRankedChoiceIrv,
  type AnonymityMode,
  type BallotType,
  type EligibilityMode,
  type EventMode,
  type EventSettingsJson,
  type EventStatus,
  type FormSectionDefinition,
  type QuestionDefinition,
} from '@quiz/shared';

export interface StoredEvent {
  id: string;
  hostId: string;
  customTitle: string;
  slug: string;
  joinCode: string;
  mode: EventMode;
  status: EventStatus;
  settingsJson: EventSettingsJson;
  createdAt: string;
  updatedAt: string;
}

export interface StoredFormSubmission {
  id: string;
  eventId: string;
  participantTokenHash: string;
  respondentName: string | null;
  respondentEmail: string | null;
  answersJson: Record<string, unknown>;
  autoScore: number | null;
  manualScore: number | null;
  gradingStatus: 'AUTO_GRADED' | 'PENDING_REVIEW' | 'RELEASED';
  editTokenHash: string | null;
  submittedAt: string;
  updatedAt: string;
}

export interface StoredFileMeta {
  id: string;
  submissionId: string | null;
  eventId: string;
  questionId: string;
  storageKey: string;
  originalDisplayName: string;
  verifiedMimeType: string;
  sizeBytes: number;
}

export interface StoredElectionConfig {
  eventId: string;
  anonymityMode: AnonymityMode;
  ballotType: BallotType;
  maxSelections: number;
  opensAt: string | null;
  closesAt: string | null;
  eligibilityMode: EligibilityMode;
}

export interface StoredCandidate {
  id: string;
  eventId: string;
  orderIndex: number;
  name: string;
  subtitle: string;
  manifesto: string;
  photoUrl?: string;
}

export interface StoredKnownVote {
  id: string;
  eventId: string;
  voterName: string;
  voterIdentifier: string;
  normalizedIdentifier: string;
  selectionsJson: string[];
  castAt: string;
}

export interface StoredAnonymousRollEntry {
  id: string;
  eventId: string;
  voterLabel: string | null;
  accessCodeHash: string;
  rawCodePreview?: string; // Only returned once upon generation, never linked to ballot
  hasVoted: boolean;
  votedAt: string | null;
}

export interface StoredAnonymousBallot {
  // STRICT INVARIANT: UUIDv4 id, eventId, selectionsJson, receiptHash ONLY.
  // Zero voterId, zero accessCodeHash, zero IP, zero User-Agent, zero createdAt!
  id: string;
  eventId: string;
  selectionsJson: string[];
  receiptHash: string;
}

interface StoreState {
  events: Map<string, StoredEvent>;
  sections: Map<string, FormSectionDefinition[]>; // eventId -> sections
  questions: Map<string, QuestionDefinition[]>; // eventId -> questions
  formSubmissions: Map<string, StoredFormSubmission[]>; // eventId -> submissions
  files: Map<string, StoredFileMeta>; // storageKey -> metadata
  electionConfigs: Map<string, StoredElectionConfig>; // eventId -> config
  candidates: Map<string, StoredCandidate[]>; // eventId -> candidates
  knownVotes: Map<string, StoredKnownVote[]>; // eventId -> votes
  anonRoll: Map<string, StoredAnonymousRollEntry[]>; // eventId -> roll
  anonStaging: Map<string, StoredAnonymousBallot[]>; // eventId -> staging buffer
  anonBallots: Map<string, StoredAnonymousBallot[]>; // eventId -> final shuffled ballot box
}

const ANON_BATCH_FLUSH_SIZE = 5;

function seedInitialStore(): StoreState {
  const s: StoreState = {
    events: new Map(),
    sections: new Map(),
    questions: new Map(),
    formSubmissions: new Map(),
    files: new Map(),
    electionConfigs: new Map(),
    candidates: new Map(),
    knownVotes: new Map(),
    anonRoll: new Map(),
    anonStaging: new Map(),
    anonBallots: new Map(),
  };

  const now = new Date().toISOString();

  // 1. Seed Mode 1 Live Arena Event
  const e1Id = '11111111-1111-4111-8111-111111111111';
  s.events.set(e1Id, {
    id: e1Id,
    hostId: 'demo-host-1',
    customTitle: "St. Xavier's Science Bowl 2026",
    slug: 'st-xaviers-science-bowl-2026',
    joinCode: 'ARCH26',
    mode: 'LIVE_ARENA',
    status: 'LIVE',
    settingsJson: {
      defaultTimeLimitSeconds: 18,
      scoringMode: 'ACCURACY_LOWEST_TIME',
      antiAiEnabled: true,
      canvasTextShield: false,
    },
    createdAt: now,
    updatedAt: now,
  });
  s.questions.set(e1Id, [
    {
      id: 'q-live-1',
      orderIndex: 0,
      type: 'LIVE_MCQ',
      promptText: 'Which PostgreSQL isolation level guarantees strict one-person-one-vote consistency?',
      required: true,
      timeLimitSeconds: 18,
      points: 1000,
      optionsJson: {
        choices: [
          { id: 'a', label: 'READ UNCOMMITTED' },
          { id: 'b', label: 'READ COMMITTED' },
          { id: 'c', label: 'SERIALIZABLE' },
          { id: 'd', label: 'REPEATABLE READ' },
        ],
      },
      answerKeyJson: { correctOptionIds: ['c'] },
    },
    {
      id: 'q-live-2',
      orderIndex: 1,
      type: 'LIVE_TRUE_FALSE',
      promptText: 'True or False: Pure web browsers can block OS-level screenshots via JavaScript.',
      required: true,
      timeLimitSeconds: 14,
      points: 1000,
      optionsJson: {
        choices: [
          { id: 'true', label: 'True' },
          { id: 'false', label: 'False' },
        ],
      },
      answerKeyJson: { correctOptionIds: ['false'] },
    },
    {
      id: 'q-live-3',
      orderIndex: 2,
      type: 'LIVE_MCQ',
      promptText: 'Which shuffle algorithm protects staged anonymous ballots against insertion-order correlation?',
      required: true,
      timeLimitSeconds: 18,
      points: 1000,
      optionsJson: {
        choices: [
          { id: 'a', label: 'Bubble Sort' },
          { id: 'b', label: 'Fisher-Yates Shuffle' },
          { id: 'c', label: 'Binary Search' },
          { id: 'd', label: 'Round-Robin Index' },
        ],
      },
      answerKeyJson: { correctOptionIds: ['b'] },
    },
  ]);

  // 2. Seed Mode 2 Complete 12-Type Google Forms Parity Event
  const e2Id = '22222222-2222-4222-8222-222222222222';
  s.events.set(e2Id, {
    id: e2Id,
    hostId: 'demo-host-1',
    customTitle: 'Annual Academic Survey & Assessment',
    slug: 'annual-academic-survey-2026',
    joinCode: 'FORM26',
    mode: 'FORM_MODE',
    status: 'OPEN',
    settingsJson: {
      isQuiz: true,
      viewMode: 'PER_QUESTION',
      acceptResponses: true,
      gradeReleaseMode: 'IMMEDIATE',
      showMissedQuestions: true,
      showCorrectAnswers: true,
      showPointValues: true,
      confirmationMessage: 'Your ledger folio has been sealed and recorded.',
    },
    createdAt: now,
    updatedAt: now,
  });
  s.sections.set(e2Id, [
    {
      id: 'sec-intro',
      orderIndex: 0,
      title: 'Section I — Identification & Track',
      description: 'Core details and branching path selection.',
      defaultNextSectionId: 'sec-details',
    },
    {
      id: 'sec-details',
      orderIndex: 1,
      title: 'Section II — Assessment & Feedback',
      description: 'Complete all question formats below.',
      defaultNextSectionId: 'sec-logistics',
    },
    {
      id: 'sec-logistics',
      orderIndex: 2,
      title: 'Section III — Grids, Files & Schedule',
      description: 'Structured matrices, safe document upload, and scheduling.',
      defaultNextSectionId: 'SUBMIT',
    },
  ]);
  s.questions.set(e2Id, [
    {
      id: 'fq-1',
      sectionId: 'sec-intro',
      orderIndex: 0,
      type: 'SHORT_ANSWER',
      promptText: 'Full Name or Student Code (e.g., AB-1234)',
      description: 'Validated with a safe regex pattern.',
      required: true,
      points: 10,
      validationJson: {
        category: 'LENGTH',
        operator: 'MIN_LENGTH',
        value: 2,
        customError: 'Please enter at least 2 characters.',
      },
      answerKeyJson: { correctValues: ['Scholar', 'Ada Lovelace'], feedbackCorrect: 'Verified!' },
    },
    {
      id: 'fq-2',
      sectionId: 'sec-intro',
      orderIndex: 1,
      type: 'MULTIPLE_CHOICE',
      promptText: 'Select your evaluation track',
      description: 'Choosing "Quick Track" jumps directly to Section III, demonstrating branch pruning.',
      required: true,
      points: 10,
      optionsJson: {
        choices: [
          { id: 'full', label: 'Full Track (All Sections)' },
          { id: 'quick', label: 'Quick Track (Skip Section II)' },
        ],
        allowOther: true,
      },
      branchingJson: { full: 'sec-details', quick: 'sec-logistics' },
      answerKeyJson: {
        correctOptionIds: ['full'],
        feedbackCorrect: 'Full track selected.',
        feedbackIncorrect: 'Quick track skips Section II.',
      },
    },
    {
      id: 'fq-3',
      sectionId: 'sec-details',
      orderIndex: 2,
      type: 'PARAGRAPH',
      promptText: 'Summarize your key takeaway from the seminar',
      description: 'Minimum 10 characters with live character counter.',
      required: false,
      points: 15,
      validationJson: { category: 'LENGTH', operator: 'MIN_LENGTH', value: 10, customError: 'Write at least 10 characters.' },
    },
    {
      id: 'fq-4',
      sectionId: 'sec-details',
      orderIndex: 3,
      type: 'CHECKBOXES',
      promptText: 'Which integrity defenses did you test?',
      required: true,
      points: 20,
      optionsJson: {
        choices: [
          { id: 'timers', label: 'Server-authoritative timers' },
          { id: 'veil', label: 'Blur privacy veil' },
          { id: 'watermark', label: 'Forensic watermark' },
        ],
        allowOther: true,
      },
      validationJson: { category: 'CHECKBOX_COUNT', operator: 'SELECT_AT_LEAST', value: 1, customError: 'Select at least one item.' },
      answerKeyJson: { correctOptionIds: ['timers', 'veil'] },
    },
    {
      id: 'fq-5',
      sectionId: 'sec-details',
      orderIndex: 4,
      type: 'DROPDOWN',
      promptText: 'Primary academic department',
      required: false,
      points: 0,
      optionsJson: {
        choices: [
          { id: 'cs', label: 'Computer Science' },
          { id: 'math', label: 'Mathematics' },
          { id: 'physics', label: 'Physics' },
          { id: 'history', label: 'History & Letters' },
        ],
      },
    },
    {
      id: 'fq-6',
      sectionId: 'sec-details',
      orderIndex: 5,
      type: 'LINEAR_SCALE',
      promptText: 'How clear was the lecture pacing?',
      required: false,
      points: 0,
      optionsJson: { scaleMin: 1, scaleMax: 5, scaleMinLabel: 'Too Slow', scaleMaxLabel: 'Ideal' },
    },
    {
      id: 'fq-7',
      sectionId: 'sec-details',
      orderIndex: 6,
      type: 'RATING',
      promptText: 'Rate the overall editorial experience',
      required: false,
      points: 0,
      optionsJson: { ratingLevels: 5, ratingIcon: 'STAR' },
    },
    {
      id: 'fq-8',
      sectionId: 'sec-logistics',
      orderIndex: 7,
      type: 'MULTIPLE_CHOICE_GRID',
      promptText: 'Assess each module quality',
      required: false,
      points: 10,
      optionsJson: {
        rows: [
          { id: 'r1', label: 'Mode 1 Live Arena' },
          { id: 'r2', label: 'Mode 2 Forms' },
        ],
        columns: [
          { id: 'c1', label: 'Needs Work' },
          { id: 'c2', label: 'Good' },
          { id: 'c3', label: 'Exemplary' },
        ],
        requireResponseInEachRow: false,
      },
      answerKeyJson: { correctGrid: { r1: ['c3'], r2: ['c3'] } },
    },
    {
      id: 'fq-9',
      sectionId: 'sec-logistics',
      orderIndex: 8,
      type: 'CHECKBOX_GRID',
      promptText: 'Select preferred review slots',
      required: false,
      points: 0,
      optionsJson: {
        rows: [
          { id: 'mon', label: 'Monday' },
          { id: 'wed', label: 'Wednesday' },
        ],
        columns: [
          { id: 'am', label: 'Morning' },
          { id: 'pm', label: 'Afternoon' },
        ],
      },
    },
    {
      id: 'fq-10',
      sectionId: 'sec-logistics',
      orderIndex: 9,
      type: 'FILE_UPLOAD',
      promptText: 'Upload supporting notes (PDF, PNG, JPEG, TXT, CSV)',
      description: 'No Google login required. Magic-byte verified; SVG/HTML/executables blocked.',
      required: false,
      points: 0,
      optionsJson: {
        allowedFileCategories: ['PDF', 'IMAGE', 'TEXT'],
        maxFileCount: 1,
        maxFileSizeMb: 5,
      },
    },
    {
      id: 'fq-11',
      sectionId: 'sec-logistics',
      orderIndex: 10,
      type: 'DATE',
      promptText: 'Preferred follow-up date',
      required: false,
      points: 0,
      optionsJson: { includeYear: true, includeTime: false },
    },
    {
      id: 'fq-12',
      sectionId: 'sec-logistics',
      orderIndex: 11,
      type: 'TIME_DURATION',
      promptText: 'Time spent completing the reading',
      required: false,
      points: 0,
      optionsJson: { timeMode: 'DURATION' },
    },
  ]);

  // 3. Seed Mode 3A Known Roll-Call Election
  const e3Id = '33333333-3333-4333-8333-333333333333';
  s.events.set(e3Id, {
    id: e3Id,
    hostId: 'demo-host-1',
    customTitle: 'Student Council Presidential Election (Known Roll-Call)',
    slug: 'student-council-election-2026',
    joinCode: 'VOTE26',
    mode: 'VOTING_MODE',
    status: 'OPEN',
    settingsJson: { showLiveTallyKnown: true },
    createdAt: now,
    updatedAt: now,
  });
  s.electionConfigs.set(e3Id, {
    eventId: e3Id,
    anonymityMode: 'KNOWN',
    ballotType: 'SINGLE_CHOICE',
    maxSelections: 1,
    opensAt: now,
    closesAt: null,
    eligibilityMode: 'VOTER_ROLL_CODES',
  });
  s.candidates.set(e3Id, [
    {
      id: 'cand-a1',
      eventId: e3Id,
      orderIndex: 0,
      name: 'Eleanor Vance',
      subtitle: 'Senior Fellow · Natural Sciences',
      manifesto: 'Expand evening library hours, transparent club budgets, and open peer tutoring.',
    },
    {
      id: 'cand-a2',
      eventId: e3Id,
      orderIndex: 1,
      name: 'Julian Mercer',
      subtitle: 'Debate Union President · Humanities',
      manifesto: 'Strengthen inter-college academic bowls and digitized archive access for all students.',
    },
    {
      id: 'cand-a3',
      eventId: e3Id,
      orderIndex: 2,
      name: 'Priya Nair',
      subtitle: 'Engineering Guild Lead · Robotics',
      manifesto: 'Modernize lab booking systems, grant funding for student prototypes, and sustainability audits.',
    },
  ]);
  s.knownVotes.set(e3Id, []);

  // 4. Seed Mode 3B Anonymous Double-Envelope Secret Election
  const e4Id = '44444444-4444-4444-8444-444444444444';
  s.events.set(e4Id, {
    id: e4Id,
    hostId: 'demo-host-1',
    customTitle: 'Community Senate Secret Ballot (Anonymous Double-Envelope)',
    slug: 'community-budget-secret-vote',
    joinCode: 'ANON26',
    mode: 'VOTING_MODE',
    status: 'OPEN',
    settingsJson: {},
    createdAt: now,
    updatedAt: now,
  });
  s.electionConfigs.set(e4Id, {
    eventId: e4Id,
    anonymityMode: 'ANONYMOUS',
    ballotType: 'RANKED_CHOICE',
    maxSelections: 3,
    opensAt: now,
    closesAt: null,
    eligibilityMode: 'VOTER_ROLL_CODES',
  });
  s.candidates.set(e4Id, [
    {
      id: 'cand-b1',
      eventId: e4Id,
      orderIndex: 0,
      name: 'Conservatory Reading Room Restoration',
      subtitle: 'Proposal I · Heritage Infrastructure',
      manifesto: 'Restore acoustic paneling, archival lighting, and ergonomic oak desks in the North Wing.',
    },
    {
      id: 'cand-b2',
      eventId: e4Id,
      orderIndex: 1,
      name: 'Community Solar Microgrid Initiative',
      subtitle: 'Proposal II · Sustainability',
      manifesto: 'Install rooftop photovoltaic arrays with live transparency telemetry.',
    },
    {
      id: 'cand-b3',
      eventId: e4Id,
      orderIndex: 2,
      name: 'Open Digital Scholarship Endowment',
      subtitle: 'Proposal III · Research Access',
      manifesto: 'Fund open-access journal memberships and micro-grants for undergraduate publications.',
    },
  ]);
  // Seed 5 demo single-use secret codes for immediate testing
  const demoCodes = ['ANON1001', 'ANON1002', 'ANON1003', 'ANON1004', 'ANON1005'];
  s.anonRoll.set(
    e4Id,
    demoCodes.map((code, idx) => ({
      id: crypto.randomUUID(),
      eventId: e4Id,
      voterLabel: `Eligible Voter #${idx + 1}`,
      accessCodeHash: sha256Hex(code),
      rawCodePreview: code,
      hasVoted: false,
      votedAt: null,
    }))
  );
  s.anonStaging.set(e4Id, []);
  s.anonBallots.set(e4Id, []);

  return s;
}

const g = globalThis as unknown as { __quizEditorialStore?: StoreState };
export const store: StoreState = g.__quizEditorialStore ?? seedInitialStore();
g.__quizEditorialStore = store;

export function getAllEvents(): StoredEvent[] {
  return [...store.events.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getEventBySlug(slug: string): StoredEvent | null {
  for (const evt of store.events.values()) {
    if (evt.slug === slug) return evt;
  }
  return null;
}

export function getEventByJoinCode(code: string): StoredEvent | null {
  const upper = code.trim().toUpperCase();
  for (const evt of store.events.values()) {
    if (evt.joinCode.toUpperCase() === upper) return evt;
  }
  return null;
}

export function createEvent(params: {
  hostId: string;
  customTitle: string;
  slug?: string;
  mode: EventMode;
  anonymityMode?: AnonymityMode;
  ballotType?: BallotType;
  settingsJson?: EventSettingsJson;
}): { ok: true; event: StoredEvent } | { ok: false; error: string } {
  const slug = (params.slug?.trim() || slugifyTitle(params.customTitle)).toLowerCase();
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { ok: false, error: 'Invalid URL slug. Use lowercase letters, numbers, and hyphens.' };
  }
  if (getEventBySlug(slug)) {
    return { ok: false, error: `Slug "${slug}" is already taken.` };
  }

  let joinCode = generateJoinCode(6);
  while (getEventByJoinCode(joinCode)) {
    joinCode = generateJoinCode(6);
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const event: StoredEvent = {
    id,
    hostId: params.hostId,
    customTitle: params.customTitle.trim(),
    slug,
    joinCode,
    mode: params.mode,
    status: 'DRAFT',
    settingsJson: params.settingsJson ?? {},
    createdAt: now,
    updatedAt: now,
  };
  store.events.set(id, event);
  store.questions.set(id, []);
  store.sections.set(id, []);
  store.formSubmissions.set(id, []);

  if (params.mode === 'VOTING_MODE') {
    store.electionConfigs.set(id, {
      eventId: id,
      anonymityMode: params.anonymityMode ?? 'ANONYMOUS',
      ballotType: params.ballotType ?? 'SINGLE_CHOICE',
      maxSelections: params.ballotType === 'MULTI_SEAT' ? 2 : 1,
      opensAt: null,
      closesAt: null,
      eligibilityMode: 'VOTER_ROLL_CODES',
    });
    store.candidates.set(id, []);
    store.knownVotes.set(id, []);
    store.anonRoll.set(id, []);
    store.anonStaging.set(id, []);
    store.anonBallots.set(id, []);
  }

  return { ok: true, event };
}

/** Flush anonymous staging buffer in Fisher-Yates shuffled order into anonymous_ballots */
export function flushAnonymousStagingBuffer(eventId: string, force = false): number {
  const staged = store.anonStaging.get(eventId) ?? [];
  if (staged.length === 0) return 0;
  if (!force && staged.length < ANON_BATCH_FLUSH_SIZE) return 0;

  const shuffled = fisherYatesShuffle(staged);
  const existing = store.anonBallots.get(eventId) ?? [];
  store.anonBallots.set(eventId, [...existing, ...shuffled]);
  store.anonStaging.set(eventId, []);
  return shuffled.length;
}

export function castKnownVote(params: {
  eventId: string;
  voterName: string;
  voterIdentifier: string;
  selections: string[];
}): { ok: true; vote: StoredKnownVote } | { ok: false; error: string } {
  const normalized = normalizeVoterIdentifier(params.voterIdentifier);
  const existing = store.knownVotes.get(params.eventId) ?? [];
  if (existing.some((v) => v.normalizedIdentifier === normalized)) {
    return { ok: false, error: 'This voter identifier has already cast a ballot.' };
  }
  const vote: StoredKnownVote = {
    id: crypto.randomUUID(),
    eventId: params.eventId,
    voterName: params.voterName.trim(),
    voterIdentifier: params.voterIdentifier.trim(),
    normalizedIdentifier: normalized,
    selectionsJson: params.selections,
    castAt: new Date().toISOString(),
  };
  existing.push(vote);
  store.knownVotes.set(params.eventId, existing);
  return { ok: true, vote };
}

export function castAnonymousVote(params: {
  eventId: string;
  accessCode: string;
  selections: string[];
}): { ok: true; receiptHash: string; flushedCount: number } | { ok: false; error: string } {
  const codeHash = sha256Hex(params.accessCode.trim().toUpperCase());
  const roll = store.anonRoll.get(params.eventId) ?? [];
  const entry = roll.find((r) => r.accessCodeHash === codeHash);
  if (!entry) {
    return { ok: false, error: 'Invalid secret voting code.' };
  }
  if (entry.hasVoted) {
    return { ok: false, error: 'This single-use voting code has already been redeemed.' };
  }

  // Mark voter eligibility redeemed — ZERO reference to ballot/choice/receipt
  entry.hasVoted = true;
  entry.votedAt = new Date().toISOString();

  // Strip all identity metadata and write to durable shuffle staging buffer
  const receiptHash = generateReceiptHash();
  const staged = store.anonStaging.get(params.eventId) ?? [];
  staged.push({
    id: crypto.randomUUID(),
    eventId: params.eventId,
    selectionsJson: params.selections,
    receiptHash,
  });
  store.anonStaging.set(params.eventId, staged);

  // Flush in Fisher-Yates randomized order every 5 ballots
  const flushedCount = flushAnonymousStagingBuffer(params.eventId, false);
  return { ok: true, receiptHash, flushedCount };
}

export function generateBulkAnonymousCodes(eventId: string, count: number): string[] {
  const roll = store.anonRoll.get(eventId) ?? [];
  const generated: string[] = [];
  for (let i = 0; i < count; i++) {
    const code = generateVotingCode(8);
    roll.push({
      id: crypto.randomUUID(),
      eventId,
      voterLabel: `Bulk Code #${roll.length + 1}`,
      accessCodeHash: sha256Hex(code),
      rawCodePreview: code,
      hasVoted: false,
      votedAt: null,
    });
    generated.push(code);
  }
  store.anonRoll.set(eventId, roll);
  return generated;
}

export function computeElectionTally(eventId: string) {
  const config = store.electionConfigs.get(eventId);
  const candidates = store.candidates.get(eventId) ?? [];
  const event = store.events.get(eventId);
  if (!config || !event) return null;

  const isClosed = event.status === 'CLOSED';
  if (config.anonymityMode === 'KNOWN') {
    const votes = store.knownVotes.get(eventId) ?? [];
    const counts: Record<string, number> = {};
    for (const c of candidates) counts[c.id] = 0;
    for (const v of votes) {
      for (const cid of v.selectionsJson) {
        counts[cid] = (counts[cid] ?? 0) + 1;
      }
    }
    const irv =
      config.ballotType === 'RANKED_CHOICE'
        ? tallyRankedChoiceIrv(
            candidates.map((c) => c.id),
            votes.map((v) => v.selectionsJson)
          )
        : null;
    return {
      anonymityMode: 'KNOWN' as const,
      ballotType: config.ballotType,
      isClosed,
      turnout: votes.length,
      counts: isClosed || event.settingsJson.showLiveTallyKnown ? counts : null,
      irv: isClosed || event.settingsJson.showLiveTallyKnown ? irv : null,
      receipts: [] as string[],
    };
  }

  // ANONYMOUS: keep tallies sealed until poll close
  const roll = store.anonRoll.get(eventId) ?? [];
  const ballots = store.anonBallots.get(eventId) ?? [];
  const staged = store.anonStaging.get(eventId) ?? [];
  const turnout = roll.filter((r) => r.hasVoted).length;

  if (!isClosed) {
    return {
      anonymityMode: 'ANONYMOUS' as const,
      ballotType: config.ballotType,
      isClosed: false,
      turnout,
      totalEligible: roll.length,
      stagedPendingFlush: staged.length,
      counts: null,
      irv: null,
      receipts: [] as string[],
    };
  }

  const counts: Record<string, number> = {};
  for (const c of candidates) counts[c.id] = 0;
  for (const b of ballots) {
    for (const cid of b.selectionsJson) {
      counts[cid] = (counts[cid] ?? 0) + 1;
    }
  }
  const irv =
    config.ballotType === 'RANKED_CHOICE'
      ? tallyRankedChoiceIrv(
          candidates.map((c) => c.id),
          ballots.map((b) => b.selectionsJson)
        )
      : null;

  return {
    anonymityMode: 'ANONYMOUS' as const,
    ballotType: config.ballotType,
    isClosed: true,
    turnout,
    totalEligible: roll.length,
    stagedPendingFlush: staged.length,
    counts,
    irv,
    receipts: ballots.map((b) => b.receiptHash),
  };
}
