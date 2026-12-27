DO $migration$
BEGIN
  IF to_regclass('"AttendancePolicy"') IS NULL THEN
    CREATE TABLE "AttendancePolicy" (
      "weekId" integer PRIMARY KEY REFERENCES "Week"(id) ON DELETE CASCADE,
      threshold integer NOT NULL DEFAULT 50 CHECK (threshold BETWEEN 0 AND 100),
      inclusive boolean NOT NULL DEFAULT false,
      exceptions integer[] NOT NULL DEFAULT '{}',
      revision integer NOT NULL DEFAULT 0,
      legacy boolean NOT NULL DEFAULT false
    );
    INSERT INTO "AttendancePolicy" ("weekId",legacy) SELECT id,true FROM "Week" WHERE settled;
  END IF;
END $migration$;
