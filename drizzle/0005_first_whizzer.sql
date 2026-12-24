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
