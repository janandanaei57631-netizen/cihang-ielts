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
--> statement-breakpoint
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
