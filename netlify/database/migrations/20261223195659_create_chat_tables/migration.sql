CREATE TABLE "chats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"a_id" uuid NOT NULL,
	"b_id" uuid NOT NULL,
	"a_alias" text NOT NULL,
	"b_alias" text NOT NULL,
	"a_place" text,
	"b_place" text,
	"language" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by" uuid
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" bigserial PRIMARY KEY,
	"chat_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"client_id" uuid NOT NULL UNIQUE,
	"kind" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"chat_id" uuid NOT NULL,
	"reporter_id" uuid NOT NULL,
	"reported_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"transcript" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"token_hash" text NOT NULL UNIQUE,
	"status" text DEFAULT 'idle' NOT NULL,
	"alias" text NOT NULL,
	"language" text NOT NULL,
	"country" text,
	"chat_id" uuid,
	"blocked" boolean DEFAULT false NOT NULL,
	"waiting_since" timestamp with time zone,
	"typing_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "chats_a_idx" ON "chats" ("a_id");--> statement-breakpoint
CREATE INDEX "chats_b_idx" ON "chats" ("b_id");--> statement-breakpoint
CREATE INDEX "messages_chat_idx" ON "messages" ("chat_id","id");--> statement-breakpoint
CREATE INDEX "reports_reported_idx" ON "reports" ("reported_id");--> statement-breakpoint
CREATE INDEX "sessions_status_seen_idx" ON "sessions" ("status","last_seen_at");--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_chat_id_chats_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE CASCADE;