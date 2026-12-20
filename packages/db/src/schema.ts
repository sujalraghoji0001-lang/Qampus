import {
  pgTable,
  pgEnum,
  uuid,
  text,
  char,
  integer,
  bigint,
  boolean,
  numeric,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// 1. Better Auth tables (HOST accounts ONLY — participants never sign in)
// ---------------------------------------------------------------------------
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// ---------------------------------------------------------------------------
// 2. Enums
// ---------------------------------------------------------------------------
export const eventModeEnum = pgEnum('event_mode', ['LIVE_ARENA', 'FORM_MODE', 'VOTING_MODE']);
export const eventStatusEnum = pgEnum('event_status', ['DRAFT', 'OPEN', 'LIVE', 'CLOSED']);

export const questionTypeEnum = pgEnum('question_type', [
  'SHORT_ANSWER',
  'PARAGRAPH',
  'MULTIPLE_CHOICE',
  'CHECKBOXES',
  'DROPDOWN',
  'FILE_UPLOAD',
  'LINEAR_SCALE',
  'RATING',
  'MULTIPLE_CHOICE_GRID',
  'CHECKBOX_GRID',
  'DATE',
  'TIME_DURATION',
  'LIVE_MCQ',
  'LIVE_TRUE_FALSE',
]);

export const liveSessionStateEnum = pgEnum('live_session_state', [
  'LOBBY',
  'PRE_QUESTION',
  'ACTIVE',
  'LOCKED',
  'RESULT',
  'FINAL',
]);

export const integrityEventTypeEnum = pgEnum('integrity_event_type', [
  'TAB_HIDDEN',
  'WINDOW_BLUR',
  'FULLSCREEN_EXIT',
  'COPY_ATTEMPT',
  'PRINT_ATTEMPT',
]);

export const gradingStatusEnum = pgEnum('grading_status', [
  'AUTO_GRADED',
  'PENDING_REVIEW',
  'RELEASED',
]);

export const anonymityModeEnum = pgEnum('anonymity_mode', ['KNOWN', 'ANONYMOUS']);
export const ballotTypeEnum = pgEnum('ballot_type', [
  'SINGLE_CHOICE',
  'MULTI_SEAT',
  'RANKED_CHOICE',
]);
export const eligibilityModeEnum = pgEnum('eligibility_mode', [
  'VOTER_ROLL_CODES',
  'OPEN_COMMUNITY_TOKEN',
]);

// ---------------------------------------------------------------------------
// 3. Events, Sections & Questions
// ---------------------------------------------------------------------------
export const events = pgTable(
  'events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hostId: text('host_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    customTitle: text('custom_title').notNull(),
    slug: text('slug').notNull(),
    joinCode: char('join_code', { length: 6 }).notNull(),
    mode: eventModeEnum('mode').notNull(),
    status: eventStatusEnum('status').notNull().default('DRAFT'),
    settingsJson: jsonb('settings_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('events_slug_unique').on(table.slug),
    uniqueIndex('events_join_code_unique').on(table.joinCode),
    index('events_host_id_idx').on(table.hostId),
  ]
);

export const formSections = pgTable(
  'form_sections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull().default(0),
    title: text('title').notNull(),
    description: text('description'),
    defaultNextSectionId: text('default_next_section_id'),
  },
  (table) => [index('form_sections_event_idx').on(table.eventId, table.orderIndex)]
);

export const questions = pgTable(
  'questions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    sectionId: uuid('section_id').references(() => formSections.id, { onDelete: 'set null' }),
    orderIndex: integer('order_index').notNull().default(0),
    type: questionTypeEnum('type').notNull(),
    promptText: text('prompt_text').notNull(),
    description: text('description'),
    mediaUrl: text('media_url'),
    required: boolean('required').notNull().default(false),
    timeLimitSeconds: integer('time_limit_seconds'),
    points: integer('points').notNull().default(1000),
    optionsJson: jsonb('options_json').$type<Record<string, unknown>>().default({}),
    validationJson: jsonb('validation_json').$type<Record<string, unknown>>().default({}),
    branchingJson: jsonb('branching_json').$type<Record<string, string>>().default({}),
    answerKeyJson: jsonb('answer_key_json').$type<Record<string, unknown>>().default({}),
  },
  (table) => [index('questions_event_idx').on(table.eventId, table.orderIndex)]
);

// ---------------------------------------------------------------------------
// 4. Mode 1: Synchronized Live Arena
// ---------------------------------------------------------------------------
export const liveSessions = pgTable('live_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  eventId: uuid('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),
  state: liveSessionStateEnum('state').notNull().default('LOBBY'),
  currentQuestionIndex: integer('current_question_index').notNull().default(0),
  questionStartedAt: timestamp('question_started_at', { withTimezone: true }),
  questionEndsAt: timestamp('question_ends_at', { withTimezone: true }),
});

export const liveParticipants = pgTable(
  'live_participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => liveSessions.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    tokenHash: text('token_hash').notNull(),
    totalCorrect: integer('total_correct').notNull().default(0),
    totalCorrectTimeMs: bigint('total_correct_time_ms', { mode: 'number' }).notNull().default(0),
    totalScore: integer('total_score').notNull().default(0),
    integrityFlagsCount: integer('integrity_flags_count').notNull().default(0),
    accessibleOverride: boolean('accessible_override').notNull().default(false),
    connected: boolean('connected').notNull().default(true),
  },
  (table) => [index('live_participants_session_idx').on(table.sessionId)]
);

export const liveResponses = pgTable(
  'live_responses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => liveSessions.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => liveParticipants.id, { onDelete: 'cascade' }),
    answerPayload: jsonb('answer_payload').$type<Record<string, unknown>>().notNull(),
    isCorrect: boolean('is_correct').notNull(),
    responseTimeMs: integer('response_time_ms').notNull(),
    pointsAwarded: integer('points_awarded').notNull().default(0),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('live_responses_lock_unique').on(
      table.sessionId,
      table.questionId,
      table.participantId
    ),
  ]
);

export const integrityEvents = pgTable(
  'integrity_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => liveSessions.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => liveParticipants.id, { onDelete: 'cascade' }),
    questionIndex: integer('question_index'),
    eventType: integrityEventTypeEnum('event_type').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('integrity_events_session_idx').on(table.sessionId)]
);

// ---------------------------------------------------------------------------
// 5. Mode 2: Google Forms Parity Engine
// ---------------------------------------------------------------------------
export const formSubmissions = pgTable(
  'form_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    participantTokenHash: text('participant_token_hash').notNull(),
    respondentName: text('respondent_name'),
    respondentEmail: text('respondent_email'),
    answersJson: jsonb('answers_json').$type<Record<string, unknown>>().notNull(),
    autoScore: numeric('auto_score', { precision: 10, scale: 2 }),
    manualScore: numeric('manual_score', { precision: 10, scale: 2 }),
    gradingStatus: gradingStatusEnum('grading_status').notNull().default('AUTO_GRADED'),
    editTokenHash: text('edit_token_hash'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('form_submissions_event_idx').on(table.eventId)]
);

export const formFiles = pgTable('form_files', {
  id: uuid('id').defaultRandom().primaryKey(),
  submissionId: uuid('submission_id')
    .notNull()
    .references(() => formSubmissions.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id')
    .notNull()
    .references(() => questions.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull().unique(),
  originalDisplayName: text('original_display_name').notNull(),
  verifiedMimeType: text('verified_mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
});

// ---------------------------------------------------------------------------
// 6. Mode 3: Voting System — STRICT ARCHITECTURAL SEPARATION
// ---------------------------------------------------------------------------
export const electionConfig = pgTable('election_config', {
  eventId: uuid('event_id')
    .primaryKey()
    .references(() => events.id, { onDelete: 'cascade' }),
  // Immutable once event status leaves 'DRAFT' (enforced at application & API layer)
  anonymityMode: anonymityModeEnum('anonymity_mode').notNull().default('ANONYMOUS'),
  ballotType: ballotTypeEnum('ballot_type').notNull().default('SINGLE_CHOICE'),
  maxSelections: integer('max_selections').notNull().default(1),
  opensAt: timestamp('opens_at', { withTimezone: true }),
  closesAt: timestamp('closes_at', { withTimezone: true }),
  eligibilityMode: eligibilityModeEnum('eligibility_mode').notNull().default('VOTER_ROLL_CODES'),
});

export const electionCandidates = pgTable(
  'election_candidates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull().default(0),
    name: text('name').notNull(),
    subtitle: text('subtitle'),
    manifesto: text('manifesto'),
    photoUrl: text('photo_url'),
  },
  (table) => [index('election_candidates_event_idx').on(table.eventId, table.orderIndex)]
);

/** Used ONLY when anonymityMode = 'KNOWN' */
export const knownVotes = pgTable(
  'known_votes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    voterName: text('voter_name').notNull(),
    voterIdentifier: text('voter_identifier').notNull(),
    normalizedIdentifier: text('normalized_identifier').notNull(),
    selectionsJson: jsonb('selections_json').$type<string[]>().notNull(),
    castAt: timestamp('cast_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('known_votes_event_identifier_unique').on(
      table.eventId,
      table.normalizedIdentifier
    ),
  ]
);

/**
 * Used ONLY when anonymityMode = 'ANONYMOUS'.
 * Contains ZERO reference to any ballot, choice, or receipt.
 */
export const anonymousVoterRoll = pgTable(
  'anonymous_voter_roll',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    voterLabel: text('voter_label'),
    accessCodeHash: text('access_code_hash').notNull(),
    hasVoted: boolean('has_voted').notNull().default(false),
    votedAt: timestamp('voted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('anonymous_voter_roll_code_unique').on(table.eventId, table.accessCodeHash),
  ]
);

/**
 * Durable crash-safe shuffle buffer (strictly inaccessible to Host UI).
 * Flushed in Fisher-Yates randomized order into anonymous_ballots and deleted
 * in batches of 5 votes (and completely flushed upon poll close).
 */
export const anonymousBallotStaging = pgTable('anonymous_ballot_staging', {
  id: uuid('id').defaultRandom().primaryKey(),
  eventId: uuid('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),
  selectionsJson: jsonb('selections_json').$type<string[]>().notNull(),
  receiptHash: text('receipt_hash').notNull().unique(),
});

/**
 * Used ONLY when anonymityMode = 'ANONYMOUS'.
 * SECURITY INVARIANT:
 * - UUIDv4 primary key (NEVER sequential serial)
 * - ZERO voterId
 * - ZERO accessCodeHash
 * - ZERO IP address
 * - ZERO User-Agent
 * - ZERO createdAt / timestamp column
 */
export const anonymousBallots = pgTable('anonymous_ballots', {
  id: uuid('id').defaultRandom().primaryKey(),
  eventId: uuid('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),
  selectionsJson: jsonb('selections_json').$type<string[]>().notNull(),
  receiptHash: text('receipt_hash').notNull().unique(),
});
