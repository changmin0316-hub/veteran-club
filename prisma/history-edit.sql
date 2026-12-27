CREATE TABLE "AttendanceRevision" (
 id integer NOT NULL REFERENCES "AttendanceHistoryLink"(id) ON DELETE RESTRICT,
 revision uuid PRIMARY KEY,
 actor text NOT NULL, "actorId" integer NOT NULL,
 changed timestamptz NOT NULL DEFAULT now(),
 previous jsonb NOT NULL, current_data jsonb NOT NULL
);
CREATE INDEX ON "AttendanceRevision"(id,changed DESC);
CREATE VIEW "HistoryCurrent" AS
 SELECT h.id,r.current_data->>'kind' AS kind,r.current_data->>'title' AS title,
 r.current_data->>'clock' AS clock,
 ARRAY(SELECT jsonb_array_elements_text(r.current_data->'members')::int) AS ids
 FROM "AttendanceHistoryLink" h JOIN "AttendanceRevision" r ON r.id=h.id AND r.revision=h.revision;
