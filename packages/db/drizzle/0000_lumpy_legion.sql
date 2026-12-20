CREATE TYPE "public"."anonymity_mode" AS ENUM('KNOWN', 'ANONYMOUS');--> statement-breakpoint
CREATE TYPE "public"."ballot_type" AS ENUM('SINGLE_CHOICE', 'MULTI_SEAT', 'RANKED_CHOICE');--> statement-breakpoint
CREATE TYPE "public"."eligibility_mode" AS ENUM('VOTER_ROLL_CODES', 'OPEN_COMMUNITY_TOKEN');--> statement-breakpoint
CREATE TYPE "public"."event_mode" AS ENUM('LIVE_ARENA', 'FORM_MODE', 'VOTING_MODE');--> statement-breakpoint
CREATE TYPE "public"."event_status" AS ENUM('DRAFT', 'OPEN', 'LIVE', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."grading_status" AS ENUM('AUTO_GRADED', 'PENDING_REVIEW', 'RELEASED');--> statement-breakpoint
CREATE TYPE "public"."integrity_event_type" AS ENUM('TAB_HIDDEN', 'WINDOW_BLUR', 'FULLSCREEN_EXIT', 'COPY_ATTEMPT', 'PRINT_ATTEMPT');--> statement-breakpoint
CREATE TYPE "public"."live_session_state" AS ENUM('LOBBY', 'PRE_QUESTION', 'ACTIVE', 'LOCKED', 'RESULT', 'FINAL');--> statement-breakpoint
CREATE TYPE "public"."question_type" AS ENUM('SHORT_ANSWER', 'PARAGRAPH', 'MULTIPLE_CHOICE', 'CHECKBOXES', 'DROPDOWN', 'FILE_UPLOAD', 'LINEAR_SCALE', 'RATING', 'MULTIPLE_CHOICE_GRID', 'CHECKBOX_GRID', 'DATE', 'TIME_DURATION', 'LIVE_MCQ', 'LIVE_TRUE_FALSE');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "anonymous_ballot_staging" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"selections_json" jsonb NOT NULL,
	"receipt_hash" text NOT NULL,
	CONSTRAINT "anonymous_ballot_staging_receipt_hash_unique" UNIQUE("receipt_hash")
);
--> statement-breakpoint
CREATE TABLE "anonymous_ballots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"selections_json" jsonb NOT NULL,
	"receipt_hash" text NOT NULL,
	CONSTRAINT "anonymous_ballots_receipt_hash_unique" UNIQUE("receipt_hash")
);
--> statement-breakpoint
CREATE TABLE "anonymous_voter_roll" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"voter_label" text,
	"access_code_hash" text NOT NULL,
	"has_voted" boolean DEFAULT false NOT NULL,
	"voted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "election_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"subtitle" text,
	"manifesto" text,
	"photo_url" text
);
--> statement-breakpoint
CREATE TABLE "election_config" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"anonymity_mode" "anonymity_mode" DEFAULT 'ANONYMOUS' NOT NULL,
	"ballot_type" "ballot_type" DEFAULT 'SINGLE_CHOICE' NOT NULL,
	"max_selections" integer DEFAULT 1 NOT NULL,
	"opens_at" timestamp with time zone,
	"closes_at" timestamp with time zone,
	"eligibility_mode" "eligibility_mode" DEFAULT 'VOTER_ROLL_CODES' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"host_id" text NOT NULL,
	"custom_title" text NOT NULL,
	"slug" text NOT NULL,
	"join_code" char(6) NOT NULL,
	"mode" "event_mode" NOT NULL,
	"status" "event_status" DEFAULT 'DRAFT' NOT NULL,
	"settings_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "form_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"original_display_name" text NOT NULL,
	"verified_mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	CONSTRAINT "form_files_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "form_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"default_next_section_id" text
);
--> statement-breakpoint
CREATE TABLE "form_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"participant_token_hash" text NOT NULL,
	"respondent_name" text,
	"respondent_email" text,
	"answers_json" jsonb NOT NULL,
	"auto_score" numeric(10, 2),
	"manual_score" numeric(10, 2),
	"grading_status" "grading_status" DEFAULT 'AUTO_GRADED' NOT NULL,
	"edit_token_hash" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"question_index" integer,
	"event_type" "integrity_event_type" NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "known_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"voter_name" text NOT NULL,
	"voter_identifier" text NOT NULL,
	"normalized_identifier" text NOT NULL,
	"selections_json" jsonb NOT NULL,
	"cast_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "live_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"token_hash" text NOT NULL,
	"total_correct" integer DEFAULT 0 NOT NULL,
	"total_correct_time_ms" bigint DEFAULT 0 NOT NULL,
	"total_score" integer DEFAULT 0 NOT NULL,
	"integrity_flags_count" integer DEFAULT 0 NOT NULL,
	"accessible_override" boolean DEFAULT false NOT NULL,
	"connected" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "live_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"answer_payload" jsonb NOT NULL,
	"is_correct" boolean NOT NULL,
	"response_time_ms" integer NOT NULL,
	"points_awarded" integer DEFAULT 0 NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "live_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"state" "live_session_state" DEFAULT 'LOBBY' NOT NULL,
	"current_question_index" integer DEFAULT 0 NOT NULL,
	"question_started_at" timestamp with time zone,
	"question_ends_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"section_id" uuid,
	"order_index" integer DEFAULT 0 NOT NULL,
	"type" "question_type" NOT NULL,
	"prompt_text" text NOT NULL,
	"description" text,
	"media_url" text,
	"required" boolean DEFAULT false NOT NULL,
	"time_limit_seconds" integer,
	"points" integer DEFAULT 1000 NOT NULL,
	"options_json" jsonb DEFAULT '{}'::jsonb,
	"validation_json" jsonb DEFAULT '{}'::jsonb,
	"branching_json" jsonb DEFAULT '{}'::jsonb,
	"answer_key_json" jsonb DEFAULT '{}'::jsonb
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anonymous_ballot_staging" ADD CONSTRAINT "anonymous_ballot_staging_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anonymous_ballots" ADD CONSTRAINT "anonymous_ballots_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anonymous_voter_roll" ADD CONSTRAINT "anonymous_voter_roll_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "election_candidates" ADD CONSTRAINT "election_candidates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "election_config" ADD CONSTRAINT "election_config_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_host_id_user_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_files" ADD CONSTRAINT "form_files_submission_id_form_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."form_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_files" ADD CONSTRAINT "form_files_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_sections" ADD CONSTRAINT "form_sections_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_submissions" ADD CONSTRAINT "form_submissions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integrity_events" ADD CONSTRAINT "integrity_events_session_id_live_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."live_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integrity_events" ADD CONSTRAINT "integrity_events_participant_id_live_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."live_participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "known_votes" ADD CONSTRAINT "known_votes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "live_participants" ADD CONSTRAINT "live_participants_session_id_live_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."live_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "live_responses" ADD CONSTRAINT "live_responses_session_id_live_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."live_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "live_responses" ADD CONSTRAINT "live_responses_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "live_responses" ADD CONSTRAINT "live_responses_participant_id_live_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."live_participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_section_id_form_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."form_sections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "anonymous_voter_roll_code_unique" ON "anonymous_voter_roll" USING btree ("event_id","access_code_hash");--> statement-breakpoint
CREATE INDEX "election_candidates_event_idx" ON "election_candidates" USING btree ("event_id","order_index");--> statement-breakpoint
CREATE UNIQUE INDEX "events_slug_unique" ON "events" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "events_join_code_unique" ON "events" USING btree ("join_code");--> statement-breakpoint
CREATE INDEX "events_host_id_idx" ON "events" USING btree ("host_id");--> statement-breakpoint
CREATE INDEX "form_sections_event_idx" ON "form_sections" USING btree ("event_id","order_index");--> statement-breakpoint
CREATE INDEX "form_submissions_event_idx" ON "form_submissions" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "integrity_events_session_idx" ON "integrity_events" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "known_votes_event_identifier_unique" ON "known_votes" USING btree ("event_id","normalized_identifier");--> statement-breakpoint
CREATE INDEX "live_participants_session_idx" ON "live_participants" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "live_responses_lock_unique" ON "live_responses" USING btree ("session_id","question_id","participant_id");--> statement-breakpoint
CREATE INDEX "questions_event_idx" ON "questions" USING btree ("event_id","order_index");