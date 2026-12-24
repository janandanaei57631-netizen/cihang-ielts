CREATE TABLE `learner_state_chunks` (
	`user_id` text NOT NULL,
	`chunk_index` integer NOT NULL,
	`write_token` text NOT NULL,
	`chunk_json` text NOT NULL,
	PRIMARY KEY(`user_id`, `chunk_index`)
);
