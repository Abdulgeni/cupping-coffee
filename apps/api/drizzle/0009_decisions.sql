CREATE TABLE "lot_decision" (
	"id" text PRIMARY KEY NOT NULL,
	"lot_id" text NOT NULL,
	"verdict" text NOT NULL,
	"reason" text NOT NULL,
	"basis" jsonb NOT NULL,
	"facts" jsonb NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lot_decision_verdict_check" CHECK ("lot_decision"."verdict" in ('approved', 'hold', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "lot_decision" ADD CONSTRAINT "lot_decision_lot_id_lot_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lot_decision" ADD CONSTRAINT "lot_decision_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lot_decision_lot_idx" ON "lot_decision" USING btree ("lot_id","decided_at");--> statement-breakpoint
CREATE INDEX "lot_decision_by_idx" ON "lot_decision" USING btree ("decided_by");
