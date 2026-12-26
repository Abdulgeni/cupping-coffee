-- Undoes 0003_lots.sql. Every lot and its history is lost. The sessions and scores stay.
ALTER TABLE "session_coffee" DROP COLUMN "lot_id";
DROP TABLE "lot";
