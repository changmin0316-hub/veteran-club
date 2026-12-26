CREATE TABLE IF NOT EXISTS "AttendanceEvent" (
  "slotId" integer PRIMARY KEY REFERENCES "AttendanceSlot"(id) ON DELETE CASCADE,
  clock varchar(5) CHECK (clock ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  bonus integer CHECK (bonus BETWEEN 1 AND 999)
);
