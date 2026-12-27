-- Undoes 0007_sample_roasts.sql. Every roast of a sample is lost, no scores.
ALTER TABLE "session_coffee" DROP COLUMN "roast_id";
DROP TABLE "sample_roast";
