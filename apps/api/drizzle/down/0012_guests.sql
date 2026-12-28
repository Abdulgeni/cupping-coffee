-- Undoes 0012_guests.sql. A guest becomes somebody who left the team, so their scores keep a
-- name and nobody can choose them again. The guest links stop working. Cuppers who were left
-- out count again.
DROP TABLE "guest_link";
UPDATE "user" SET "role" = 'cupper', "left_at" = coalesce("left_at", now()) WHERE "role" = 'guest';
ALTER TABLE "user" DROP CONSTRAINT "user_role_check";
ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK ("user"."role" in ('admin', 'judge', 'cupper'));
ALTER TABLE "session_cupper" DROP CONSTRAINT "session_cupper_left_out_check";
ALTER TABLE "session_cupper" DROP COLUMN "left_out_by";
ALTER TABLE "session_cupper" DROP COLUMN "left_out_reason";
ALTER TABLE "session_cupper" DROP COLUMN "left_out_at";
