-- Undoes 0000_accounts.sql. Every account and invite is lost. Never run it on real data.
DROP TABLE "invite", "session", "account", "verification", "rate_limit", "user";
