-- Undoes 0010_descriptions.sql. What cuppers wrote about the strength is lost, no scores.
ALTER TABLE "correction" DROP COLUMN "description";
ALTER TABLE "score_sheet" DROP COLUMN "description";
ALTER TABLE "cupping_session" DROP COLUMN "describes";
