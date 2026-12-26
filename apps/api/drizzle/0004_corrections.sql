CREATE TABLE "correction" (
	"id" text PRIMARY KEY NOT NULL,
	"sheet_id" text NOT NULL,
	"reason" text NOT NULL,
	"total" double precision NOT NULL,
	"sheet" jsonb NOT NULL,
	"notes" jsonb NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opened_at" timestamp with time zone,
	"opened_by" text
);
--> statement-breakpoint
ALTER TABLE "correction" ADD CONSTRAINT "correction_sheet_id_score_sheet_id_fk" FOREIGN KEY ("sheet_id") REFERENCES "public"."score_sheet"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction" ADD CONSTRAINT "correction_opened_by_user_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "correction_sheet_id_idx" ON "correction" USING btree ("sheet_id");--> statement-breakpoint
CREATE INDEX "correction_opened_by_idx" ON "correction" USING btree ("opened_by");--> statement-breakpoint
CREATE UNIQUE INDEX "correction_waiting_idx" ON "correction" USING btree ("sheet_id") WHERE "correction"."opened_at" is null;
