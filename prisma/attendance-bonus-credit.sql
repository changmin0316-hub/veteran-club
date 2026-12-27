-- Only new registrations opt in. Existing sessions are never backfilled.
CREATE TABLE IF NOT EXISTS "AttendanceBonusCredit" (
  "sessionId" integer PRIMARY KEY REFERENCES "AttendanceSession"(id) ON DELETE CASCADE
);
