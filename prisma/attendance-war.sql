CREATE TABLE IF NOT EXISTS "AttendanceWarSlot" (
  "slotId" integer PRIMARY KEY REFERENCES "AttendanceSlot"(id) ON DELETE CASCADE
);
