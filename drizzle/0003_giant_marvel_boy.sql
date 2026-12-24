CREATE TABLE `desktop_grants` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_json` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `desktop_handoffs` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge` text NOT NULL,
	`state` text NOT NULL,
	`user_json` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_token_hash` text
);
