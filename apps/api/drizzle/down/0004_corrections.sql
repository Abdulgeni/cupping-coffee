-- Undoes 0004_corrections.sql. The record of what was changed after a lock is lost. A sheet
-- that is open again at this moment stays open until its cupper locks it.
DROP TABLE "correction";
