CREATE TABLE "ecx_sheet" (
	"id" text PRIMARY KEY NOT NULL,
	"lot_id" text NOT NULL,
	"sheet" jsonb NOT NULL,
	"graded_by" text,
	"graded_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ecx_sheet" ADD CONSTRAINT "ecx_sheet_lot_id_lot_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ecx_sheet" ADD CONSTRAINT "ecx_sheet_graded_by_user_id_fk" FOREIGN KEY ("graded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ecx_sheet_lot_idx" ON "ecx_sheet" USING btree ("lot_id","graded_at");--> statement-breakpoint
CREATE INDEX "ecx_sheet_by_idx" ON "ecx_sheet" USING btree ("graded_by");
