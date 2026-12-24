-- Cihang IELTS v35 D1 schema reconstructed from the included Drizzle migrations.
-- This schema snapshot is for an empty SQLite database. For upgrades, use the versioned migrations.

CREATE TABLE `desktop_grants` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_json` text NOT NULL,
	`expires_at` integer NOT NULL
);

CREATE TABLE `desktop_handoffs` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge` text NOT NULL,
	`state` text NOT NULL,
	`user_json` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_token_hash` text
);

CREATE TABLE `learner_state` (
	`user_id` text PRIMARY KEY NOT NULL,
	`state_json` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`write_token` text DEFAULT '' NOT NULL
);

CREATE TABLE `learner_state_chunks` (
	`user_id` text NOT NULL,
	`chunk_index` integer NOT NULL,
	`write_token` text NOT NULL,
	`chunk_json` text NOT NULL,
	PRIMARY KEY(`user_id`, `chunk_index`)
);

CREATE TABLE `recordings` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`object_key` text NOT NULL,
	`mime` text NOT NULL,
	`bytes` integer NOT NULL,
	`seconds` integer NOT NULL,
	`task_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);

CREATE TABLE `speech_requests` (
	`user_id` text PRIMARY KEY NOT NULL,
	`period` integer NOT NULL,
	`requests` integer NOT NULL
);

CREATE TABLE `state_snapshots` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`object_key` text NOT NULL,
	`revision` integer NOT NULL,
	`created_at` text NOT NULL,
	`reason` text NOT NULL,
	`bytes` integer NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);

CREATE TABLE `sync_events` (
	`user_id` text NOT NULL,
	`event_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `event_id`)
);

CREATE TABLE `wordbook_quiz_drafts` (
	`user_id` text NOT NULL,
	`session_id` text NOT NULL,
	`draft_json` text NOT NULL,
	`questions_key` text NOT NULL,
	`questions_hash` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`activity_time` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `session_id`)
);

CREATE INDEX `wordbook_quiz_drafts_activity_idx` ON `wordbook_quiz_drafts` (`user_id`,`activity_time`);
