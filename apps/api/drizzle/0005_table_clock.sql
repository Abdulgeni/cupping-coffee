ALTER TABLE "cupping_session" ADD COLUMN "recipe" jsonb;--> statement-breakpoint
ALTER TABLE "session_coffee" ADD COLUMN "poured_at" timestamp with time zone;
