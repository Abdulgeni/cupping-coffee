-- Undoes 0011_table_kinds.sql. An open or double-blind table becomes a blind one, so its
-- host no longer counts. The date, the category and the tags are lost, no scores.
-- Reveal the double-blind tables first, or their hosts will see the names.
ALTER TABLE "session_coffee" DROP COLUMN "tag";
ALTER TABLE "cupping_session" DROP COLUMN "swapped_at";
ALTER TABLE "cupping_session" DROP COLUMN "helper_id";
ALTER TABLE "cupping_session" DROP COLUMN "held_at";
ALTER TABLE "cupping_session" DROP COLUMN "category";
ALTER TABLE "cupping_session" DROP COLUMN "kind";
