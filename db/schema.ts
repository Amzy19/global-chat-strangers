import {
  bigserial,
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

const at = (name: string) => timestamp(name, { withTimezone: true })

/** One browser tab. Nothing here identifies the person behind it. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid().primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull().unique(),
    status: text({ enum: ['idle', 'waiting', 'chatting'] })
      .notNull()
      .default('idle'),
    alias: text().notNull(),
    language: text().notNull(),
    // Held only while waiting, for cross-country matching. Never sent to anyone.
    country: text(),
    chatId: uuid('chat_id'),
    blocked: boolean().notNull().default(false),
    waitingSince: at('waiting_since'),
    typingAt: at('typing_at'),
    lastSeenAt: at('last_seen_at').notNull().defaultNow(),
  },
  (t) => [index('sessions_status_seen_idx').on(t.status, t.lastSeenAt)],
)

/** Aliases and shared places live here so they can't change after a chat ends. */
export const chats = pgTable(
  'chats',
  {
    id: uuid().primaryKey().defaultRandom(),
    aId: uuid('a_id').notNull(),
    bId: uuid('b_id').notNull(),
    aAlias: text('a_alias').notNull(),
    bAlias: text('b_alias').notNull(),
    aPlace: text('a_place'),
    bPlace: text('b_place'),
    language: text().notNull(),
    createdAt: at('created_at').notNull().defaultNow(),
    endedAt: at('ended_at'),
    endedBy: uuid('ended_by'),
  },
  (t) => [index('chats_a_idx').on(t.aId), index('chats_b_idx').on(t.bId)],
)

export const messages = pgTable(
  'messages',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    chatId: uuid('chat_id')
      .notNull()
      .references(() => chats.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id').notNull(),
    // Lets a retried send land once.
    clientId: uuid('client_id').notNull().unique(),
    kind: text({ enum: ['text', 'shown', 'hidden'] }).notNull(),
    body: text().notNull().default(''),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (t) => [index('messages_chat_idx').on(t.chatId, t.id)],
)

/** Outlives the chat it came from: the transcript is copied in for review. */
export const reports = pgTable(
  'reports',
  {
    id: uuid().primaryKey().defaultRandom(),
    chatId: uuid('chat_id').notNull(),
    reporterId: uuid('reporter_id').notNull(),
    reportedId: uuid('reported_id').notNull(),
    reason: text().notNull(),
    transcript: jsonb()
      .$type<{ from: 'reporter' | 'reported'; body: string; at: string }[]>()
      .notNull(),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (t) => [index('reports_reported_idx').on(t.reportedId)],
)
