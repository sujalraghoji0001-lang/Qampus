import { z } from 'zod';

export const EventModeSchema = z.enum(['LIVE_ARENA', 'FORM_MODE', 'VOTING_MODE']);
export type EventMode = z.infer<typeof EventModeSchema>;

export const EventStatusSchema = z.enum(['DRAFT', 'OPEN', 'LIVE', 'CLOSED']);
export type EventStatus = z.infer<typeof EventStatusSchema>;

export const QuestionTypeSchema = z.enum([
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
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const FORM_QUESTION_TYPES = [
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
] as const;

export const RatingIconSchema = z.enum(['STAR', 'HEART', 'THUMBS_UP']);
export type RatingIcon = z.infer<typeof RatingIconSchema>;

export const LiveScoringModeSchema = z.enum(['ACCURACY_LOWEST_TIME', 'SPEED_WEIGHTED_POINTS']);
export type LiveScoringMode = z.infer<typeof LiveScoringModeSchema>;

export const AnonymityModeSchema = z.enum(['KNOWN', 'ANONYMOUS']);
export type AnonymityMode = z.infer<typeof AnonymityModeSchema>;

export const BallotTypeSchema = z.enum(['SINGLE_CHOICE', 'MULTI_SEAT', 'RANKED_CHOICE']);
export type BallotType = z.infer<typeof BallotTypeSchema>;

export const EligibilityModeSchema = z.enum(['VOTER_ROLL_CODES', 'OPEN_COMMUNITY_TOKEN']);
export type EligibilityMode = z.infer<typeof EligibilityModeSchema>;

export const LiveSessionStateSchema = z.enum([
  'LOBBY',
  'PRE_QUESTION_LOADER',
  'QUESTION_ACTIVE',
  'QUESTION_LOCKED',
  'QUESTION_RESULT_LEADERBOARD',
  'FINAL_LEADERBOARD',
]);
export type LiveSessionState = z.infer<typeof LiveSessionStateSchema>;

export const IntegrityEventTypeSchema = z.enum([
  'TAB_HIDDEN',
  'WINDOW_BLUR',
  'FULLSCREEN_EXIT',
  'COPY_ATTEMPT',
  'PRINT_ATTEMPT',
]);
export type IntegrityEventType = z.infer<typeof IntegrityEventTypeSchema>;

export const SlugSchema = z
  .string()
  .trim()
  .min(3, 'Slug must be at least 3 characters')
  .max(80, 'Slug must be 80 characters or fewer')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens only');

export const JoinCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/, 'Join code must be 6 valid characters');

export const GuestSessionPayloadSchema = z.object({
  participantId: z.string().uuid(),
  eventId: z.string().uuid(),
  displayName: z.string().min(1).max(60),
  joinedAt: z.string(),
});
export type GuestSessionPayload = z.infer<typeof GuestSessionPayloadSchema>;

export const QuestionOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

export const QuestionOptionsJsonSchema = z.object({
  choices: z.array(QuestionOptionSchema).optional(),
  allowOther: z.boolean().optional(),
  shuffleOptions: z.boolean().optional(),
  rows: z.array(QuestionOptionSchema).optional(),
  columns: z.array(QuestionOptionSchema).optional(),
  requireResponseInEachRow: z.boolean().optional(),
  limitOnePerColumn: z.boolean().optional(),
  shuffleRows: z.boolean().optional(),
  scaleMin: z.union([z.literal(0), z.literal(1)]).optional(),
  scaleMax: z.number().int().min(2).max(10).optional(),
  scaleMinLabel: z.string().optional(),
  scaleMaxLabel: z.string().optional(),
  ratingLevels: z.number().int().min(3).max(10).optional(),
  ratingIcon: RatingIconSchema.optional(),
  includeYear: z.boolean().optional(),
  includeTime: z.boolean().optional(),
  timeMode: z.enum(['CLOCK_TIME', 'DURATION']).optional(),
  allowedFileCategories: z.array(z.enum(['PDF', 'IMAGE', 'DOCUMENT', 'SPREADSHEET', 'TEXT'])).optional(),
  maxFileCount: z.number().int().min(1).max(10).optional(),
  maxFileSizeMb: z.number().min(1).max(25).optional(),
});
export type QuestionOptionsJson = z.infer<typeof QuestionOptionsJsonSchema>;

export const ValidationRuleSchema = z.object({
  category: z.enum(['NUMBER', 'TEXT', 'LENGTH', 'REGEX', 'CHECKBOX_COUNT', 'GRID']).optional(),
  operator: z
    .enum([
      'GT',
      'GTE',
      'LT',
      'LTE',
      'EQ',
      'NEQ',
      'BETWEEN',
      'NOT_BETWEEN',
      'IS_NUMBER',
      'WHOLE_NUMBER',
      'CONTAINS',
      'DOES_NOT_CONTAIN',
      'EMAIL',
      'URL',
      'MIN_LENGTH',
      'MAX_LENGTH',
      'MATCHES',
      'DOES_NOT_MATCH',
      'SELECT_AT_LEAST',
      'SELECT_AT_MOST',
      'SELECT_EXACTLY',
    ])
    .optional(),
  value: z.union([z.string(), z.number()]).optional(),
  value2: z.union([z.string(), z.number()]).optional(),
  customError: z.string().max(240).optional(),
});
export type ValidationRule = z.infer<typeof ValidationRuleSchema>;

export const BranchingMapSchema = z.record(z.string(), z.string()); // optionId -> targetSectionId | 'SUBMIT'
export type BranchingMap = z.infer<typeof BranchingMapSchema>;

export const AnswerKeyJsonSchema = z.object({
  correctValues: z.array(z.string()).optional(),
  correctGrid: z.record(z.string(), z.array(z.string())).optional(),
  correctOptionIds: z.array(z.string()).optional(),
  feedbackCorrect: z.string().optional(),
  feedbackIncorrect: z.string().optional(),
  feedbackYoutubeUrl: z.string().url().optional().or(z.literal('')),
});
export type AnswerKeyJson = z.infer<typeof AnswerKeyJsonSchema>;

export const EventSettingsJsonSchema = z.object({
  accentColor: z.string().optional(),
  defaultTimeLimitSeconds: z.number().int().min(5).max(180).optional(),
  scoringMode: LiveScoringModeSchema.optional(),
  antiAiEnabled: z.boolean().optional(),
  canvasTextShield: z.boolean().optional(),
  // Mode 2 Form settings
  isQuiz: z.boolean().optional(),
  viewMode: z.enum(['PER_QUESTION', 'PER_SECTION']).optional(),
  shuffleQuestions: z.boolean().optional(),
  shuffleOptions: z.boolean().optional(),
  limitOneResponse: z.boolean().optional(),
  optionalPasscode: z.string().optional(),
  allowResponseEditing: z.boolean().optional(),
  acceptResponses: z.boolean().optional(),
  gradeReleaseMode: z.enum(['IMMEDIATE', 'MANUAL_REVIEW']).optional(),
  showMissedQuestions: z.boolean().optional(),
  showCorrectAnswers: z.boolean().optional(),
  showPointValues: z.boolean().optional(),
  confirmationMessage: z.string().optional(),
  // Mode 3 Voting settings
  showLiveTallyKnown: z.boolean().optional(),
});
export type EventSettingsJson = z.infer<typeof EventSettingsJsonSchema>;

export const CreateEventInputSchema = z.object({
  customTitle: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  slug: SlugSchema,
  mode: EventModeSchema,
  settingsJson: EventSettingsJsonSchema.optional(),
});
export type CreateEventInput = z.infer<typeof CreateEventInputSchema>;

export const QuestionDefinitionSchema = z.object({
  id: z.string().min(1),
  sectionId: z.string().nullable().optional(),
  orderIndex: z.number().int().min(0),
  type: QuestionTypeSchema,
  promptText: z.string().min(1),
  description: z.string().nullable().optional(),
  mediaUrl: z.string().nullable().optional(),
  required: z.boolean().default(false),
  timeLimitSeconds: z.number().int().min(5).max(180).nullable().optional(),
  points: z.number().int().min(0).max(10000).default(1000),
  optionsJson: QuestionOptionsJsonSchema.nullable().optional(),
  validationJson: ValidationRuleSchema.nullable().optional(),
  branchingJson: BranchingMapSchema.nullable().optional(),
  answerKeyJson: AnswerKeyJsonSchema.nullable().optional(),
});
export type QuestionDefinition = z.infer<typeof QuestionDefinitionSchema>;

export const FormSectionDefinitionSchema = z.object({
  id: z.string().min(1),
  orderIndex: z.number().int().min(0),
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  defaultNextSectionId: z.string().nullable().optional(),
});
export type FormSectionDefinition = z.infer<typeof FormSectionDefinitionSchema>;
