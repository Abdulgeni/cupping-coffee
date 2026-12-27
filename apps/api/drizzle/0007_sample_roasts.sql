CREATE TABLE "sample_roast" (
	"id" text PRIMARY KEY NOT NULL,
	"lot_id" text NOT NULL,
	"roast" jsonb NOT NULL,
	"roasted_by" text,
	"roasted_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_coffee" ADD COLUMN "roast_id" text;--> statement-breakpoint
ALTER TABLE "sample_roast" ADD CONSTRAINT "sample_roast_lot_id_lot_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sample_roast" ADD CONSTRAINT "sample_roast_roasted_by_user_id_fk" FOREIGN KEY ("roasted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sample_roast_lot_idx" ON "sample_roast" USING btree ("lot_id","roasted_at");--> statement-breakpoint
CREATE INDEX "sample_roast_by_idx" ON "sample_roast" USING btree ("roasted_by");--> statement-breakpoint
ALTER TABLE "session_coffee" ADD CONSTRAINT "session_coffee_roast_id_sample_roast_id_fk" FOREIGN KEY ("roast_id") REFERENCES "public"."sample_roast"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_coffee_roast_idx" ON "session_coffee" USING btree ("roast_id");
