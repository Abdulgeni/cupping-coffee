CREATE TABLE "lot" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"region" text NOT NULL,
	"place" text NOT NULL,
	"station" text NOT NULL,
	"process" text NOT NULL,
	"variety" text NOT NULL,
	"altitude_from" integer,
	"altitude_to" integer,
	"harvest" integer,
	"grade" text,
	"bags" integer,
	"bag_kg" double precision NOT NULL,
	"moisture" double precision,
	"reference" text NOT NULL,
	"remarks" text NOT NULL,
	"away_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_coffee" ADD COLUMN "lot_id" text;--> statement-breakpoint
ALTER TABLE "lot" ADD CONSTRAINT "lot_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lot_created_idx" ON "lot" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "lot_created_by_idx" ON "lot" USING btree ("created_by");--> statement-breakpoint
ALTER TABLE "session_coffee" ADD CONSTRAINT "session_coffee_lot_id_lot_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_coffee_lot_id_idx" ON "session_coffee" USING btree ("lot_id");
