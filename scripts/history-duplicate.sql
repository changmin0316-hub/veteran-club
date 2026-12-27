ALTER TABLE "AttendanceHistoryLink" ADD COLUMN IF NOT EXISTS "duplicateHidden" boolean NOT NULL DEFAULT false;
