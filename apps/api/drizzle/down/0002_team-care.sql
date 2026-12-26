-- Undoes 0002_team-care.sql. Open password links stop working, and people who left show up
-- in the team again. They have no password any more, but their Google login would work.
DROP TABLE "password_link";
ALTER TABLE "user" DROP COLUMN "left_at";
