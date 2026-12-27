ALTER TABLE "correction" ADD COLUMN "description" jsonb;--> statement-breakpoint
ALTER TABLE "cupping_session" ADD COLUMN "describes" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "score_sheet" ADD COLUMN "description" jsonb;
