CREATE TABLE IF NOT EXISTS "StaffRequired" (
  id integer PRIMARY KEY CHECK (id=1),
  special boolean NOT NULL DEFAULT false,
  war boolean NOT NULL DEFAULT false,
  other boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 0
);
INSERT INTO "StaffRequired"(id) VALUES(1) ON CONFLICT DO NOTHING;
