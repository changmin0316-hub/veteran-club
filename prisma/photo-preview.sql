CREATE TABLE IF NOT EXISTS "PhotoPreview" (
  "memberId" integer NOT NULL REFERENCES "Member"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  kind text NOT NULL CHECK (kind IN ('equip','heaven')),
  body text NOT NULL,
  "rawSize" integer NOT NULL,
  PRIMARY KEY ("memberId", kind)
);
-- Older clients can still change originals. Never serve their previous thumbnail.
CREATE OR REPLACE FUNCTION invalidate_member_preview() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "PhotoPreview" WHERE "memberId"=NEW.id AND
    ((kind='equip' AND NEW."equipImage" IS DISTINCT FROM OLD."equipImage")
    OR (kind='heaven' AND NEW."heavenImage" IS DISTINCT FROM OLD."heavenImage"));
  RETURN NEW;
END
$$;
CREATE OR REPLACE TRIGGER invalidate_photo AFTER UPDATE OF "equipImage","heavenImage"
ON "Member" FOR EACH ROW EXECUTE FUNCTION invalidate_member_preview();
