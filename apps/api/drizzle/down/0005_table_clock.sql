-- Undoes 0005_table_clock.sql. The recipes and the times of the water are lost, no scores.
ALTER TABLE "session_coffee" DROP COLUMN "poured_at";
ALTER TABLE "cupping_session" DROP COLUMN "recipe";
