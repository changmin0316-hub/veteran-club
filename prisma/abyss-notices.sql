BEGIN;
CREATE TABLE IF NOT EXISTS "AbyssNotice" (
  day text PRIMARY KEY, data jsonb NOT NULL, modified timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "AbyssState" (
  id integer PRIMARY KEY CHECK (id=1), checked timestamptz,
  error boolean NOT NULL DEFAULT false, started timestamptz, lease text
);
INSERT INTO "AbyssState"(id) VALUES(1) ON CONFLICT DO NOTHING;
COMMIT;
