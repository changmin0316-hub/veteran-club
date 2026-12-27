CREATE TABLE IF NOT EXISTS "AttendanceColors" (
  id integer PRIMARY KEY CHECK (id = 1),
  tones integer[] NOT NULL,
  version integer NOT NULL DEFAULT 0
);
INSERT INTO "AttendanceColors"(id, tones) VALUES (1, ARRAY[0,1,2]) ON CONFLICT DO NOTHING;
