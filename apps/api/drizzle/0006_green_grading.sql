CREATE TABLE "green_grading" (
	"id" text PRIMARY KEY NOT NULL,
	"lot_id" text NOT NULL,
	"green" jsonb NOT NULL,
	"graded_by" text,
	"graded_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "green_grading" ADD CONSTRAINT "green_grading_lot_id_lot_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "green_grading" ADD CONSTRAINT "green_grading_graded_by_user_id_fk" FOREIGN KEY ("graded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "green_grading_lot_idx" ON "green_grading" USING btree ("lot_id","graded_at");--> statement-breakpoint
CREATE INDEX "green_grading_by_idx" ON "green_grading" USING btree ("graded_by");
