ALTER TABLE "cupping_session" ADD COLUMN "kind" text DEFAULT 'blind' NOT NULL;--> statement-breakpoint
ALTER TABLE "cupping_session" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "cupping_session" ADD COLUMN "held_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cupping_session" ADD COLUMN "helper_id" text;--> statement-breakpoint
ALTER TABLE "cupping_session" ADD COLUMN "swapped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session_coffee" ADD COLUMN "tag" text;--> statement-breakpoint
ALTER TABLE "cupping_session" ADD CONSTRAINT "cupping_session_helper_id_user_id_fk" FOREIGN KEY ("helper_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cupping_session_helper_id_idx" ON "cupping_session" USING btree ("helper_id");--> statement-breakpoint
ALTER TABLE "cupping_session" ADD CONSTRAINT "cupping_session_kind_check" CHECK ("cupping_session"."kind" in ('blind', 'double', 'open'));--> statement-breakpoint
ALTER TABLE "cupping_session" ADD CONSTRAINT "cupping_session_helper_check" CHECK (("cupping_session"."kind" = 'double') = ("cupping_session"."helper_id" is not null) and "cupping_session"."helper_id" is distinct from "cupping_session"."host_id");
