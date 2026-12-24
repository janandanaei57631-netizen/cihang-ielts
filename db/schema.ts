import { sqliteTable, text, integer, primaryKey, index } from 'drizzle-orm/sqlite-core';

export const speechRequests=sqliteTable('speech_requests',{
 userId:text('user_id').primaryKey().notNull(),period:integer('period').notNull(),requests:integer('requests').notNull(),
});

export const learnerState = sqliteTable('learner_state', {
  userId: text('user_id').primaryKey().notNull(),
  stateJson: text('state_json').notNull(),
  revision: integer('revision').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
  writeToken: text('write_token').notNull().default(''),
});

export const syncEvents = sqliteTable('sync_events', {
  userId: text('user_id').notNull(),
  eventId: text('event_id').notNull(),
  createdAt: text('created_at').notNull(),
}, table => [primaryKey({ columns: [table.userId, table.eventId] })]);

export const learnerStateChunks = sqliteTable('learner_state_chunks', {
 userId:text('user_id').notNull(),
 chunkIndex:integer('chunk_index').notNull(),
 writeToken:text('write_token').notNull(),
 chunkJson:text('chunk_json').notNull(),
},table=>[primaryKey({columns:[table.userId,table.chunkIndex]})]);

export const recordings=sqliteTable('recordings',{
 userId:text('user_id').notNull(),id:text('id').notNull(),objectKey:text('object_key').notNull(),mime:text('mime').notNull(),bytes:integer('bytes').notNull(),seconds:integer('seconds').notNull(),taskId:text('task_id').notNull(),createdAt:text('created_at').notNull(),
},table=>[primaryKey({columns:[table.userId,table.id]})]);
export const desktopHandoffs=sqliteTable('desktop_handoffs',{
 id:text('id').primaryKey().notNull(),challenge:text('challenge').notNull(),state:text('state').notNull(),userJson:text('user_json').notNull(),expiresAt:integer('expires_at').notNull(),consumedTokenHash:text('consumed_token_hash'),
});
export const desktopGrants=sqliteTable('desktop_grants',{
 tokenHash:text('token_hash').primaryKey().notNull(),userJson:text('user_json').notNull(),expiresAt:integer('expires_at').notNull(),
});
export const stateSnapshots=sqliteTable('state_snapshots',{
 userId:text('user_id').notNull(),id:text('id').notNull(),objectKey:text('object_key').notNull(),revision:integer('revision').notNull(),createdAt:text('created_at').notNull(),reason:text('reason').notNull(),bytes:integer('bytes').notNull(),
},table=>[primaryKey({columns:[table.userId,table.id]})]);

// Additive storage: existing favorites, course records, and quiz scores are untouched.
export const wordbookQuizDrafts=sqliteTable('wordbook_quiz_drafts',{
 userId:text('user_id').notNull(),sessionId:text('session_id').notNull(),draftJson:text('draft_json').notNull(),questionsKey:text('questions_key').notNull(),questionsHash:text('questions_hash').notNull(),revision:integer('revision').notNull().default(1),activityTime:integer('activity_time').notNull(),status:text('status').notNull().default('active'),updatedAt:text('updated_at').notNull(),
},table=>[primaryKey({columns:[table.userId,table.sessionId]}),index('wordbook_quiz_drafts_activity_idx').on(table.userId,table.activityTime)]);
