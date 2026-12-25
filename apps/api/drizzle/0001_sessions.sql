CREATE TABLE "cupping_session" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"protocol_id" text NOT NULL,
	"protocol_version" integer NOT NULL,
	"status" text DEFAULT 'scoring' NOT NULL,
	"host_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revealed_at" timestamp with time zone,
	CONSTRAINT "cupping_session_status_check" CHECK ("cupping_session"."status" in ('scoring', 'revealed'))
);
--> statement-breakpoint
CREATE TABLE "score_sheet" (
	"id" text PRIMARY KEY NOT NULL,
	"coffee_id" text NOT NULL,
	"member_id" text NOT NULL,
	"sheet" jsonb NOT NULL,
	"notes" jsonb NOT NULL,
	"revision" integer NOT NULL,
	"total" double precision,
	"locked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "score_sheet_lock_check" CHECK (("score_sheet"."total" is null) = ("score_sheet"."locked_at" is null))
);
--> statement-breakpoint
CREATE TABLE "session_coffee" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"code" text NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"origin" text NOT NULL,
	"process" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_cupper" (
	"session_id" text NOT NULL,
	"member_id" text NOT NULL,
	CONSTRAINT "session_cupper_session_id_member_id_pk" PRIMARY KEY("session_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "cupping_session" ADD CONSTRAINT "cupping_session_host_id_user_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_sheet" ADD CONSTRAINT "score_sheet_coffee_id_session_coffee_id_fk" FOREIGN KEY ("coffee_id") REFERENCES "public"."session_coffee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_sheet" ADD CONSTRAINT "score_sheet_member_id_user_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_coffee" ADD CONSTRAINT "session_coffee_session_id_cupping_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."cupping_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_cupper" ADD CONSTRAINT "session_cupper_session_id_cupping_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."cupping_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_cupper" ADD CONSTRAINT "session_cupper_member_id_user_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cupping_session_host_id_idx" ON "cupping_session" USING btree ("host_id");--> statement-breakpoint
CREATE INDEX "cupping_session_created_idx" ON "cupping_session" USING btree ("created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "score_sheet_coffee_member_idx" ON "score_sheet" USING btree ("coffee_id","member_id");--> statement-breakpoint
CREATE INDEX "score_sheet_member_id_idx" ON "score_sheet" USING btree ("member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_coffee_code_idx" ON "session_coffee" USING btree ("session_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "session_coffee_position_idx" ON "session_coffee" USING btree ("session_id","position");--> statement-breakpoint
CREATE INDEX "session_cupper_member_id_idx" ON "session_cupper" USING btree ("member_id");
