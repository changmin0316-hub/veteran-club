CREATE TABLE IF NOT EXISTS "AttendanceTitle" (
  "sessionId" integer PRIMARY KEY REFERENCES "AttendanceSession"(id) ON DELETE CASCADE,
  title varchar(50) NOT NULL
);
