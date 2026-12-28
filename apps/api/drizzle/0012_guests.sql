CREATE TABLE "guest_link" (
	"user_id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_link_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT "user_role_check";--> statement-breakpoint
ALTER TABLE "session_cupper" ADD COLUMN "left_out_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session_cupper" ADD COLUMN "left_out_reason" text;--> statement-breakpoint
ALTER TABLE "session_cupper" ADD COLUMN "left_out_by" text;--> statement-breakpoint
ALTER TABLE "guest_link" ADD CONSTRAINT "guest_link_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_link" ADD CONSTRAINT "guest_link_session_id_cupping_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."cupping_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guest_link_session_idx" ON "guest_link" USING btree ("session_id");--> statement-breakpoint
ALTER TABLE "session_cupper" ADD CONSTRAINT "session_cupper_left_out_by_user_id_fk" FOREIGN KEY ("left_out_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_cupper_left_out_by_idx" ON "session_cupper" USING btree ("left_out_by");--> statement-breakpoint
ALTER TABLE "session_cupper" ADD CONSTRAINT "session_cupper_left_out_check" CHECK (("session_cupper"."left_out_at" is null) = ("session_cupper"."left_out_reason" is null));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK ("user"."role" in ('admin', 'judge', 'cupper', 'guest'));
