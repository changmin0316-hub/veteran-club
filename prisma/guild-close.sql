-- Week.settled remains the immutable legacy lock. No backfill.
CREATE TABLE "GuildClose" (
 "weekId" integer NOT NULL REFERENCES "Week"(id) ON DELETE RESTRICT,
 "guildId" integer NOT NULL REFERENCES "Guild"(id) ON DELETE RESTRICT,
 policy jsonb, "actorId" integer NOT NULL, "closedAt" timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY ("weekId","guildId")
);
CREATE FUNCTION guild_closed(w integer,g integer) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT settled FROM "Week" WHERE id=w),true)
 OR EXISTS(SELECT FROM "GuildClose" WHERE "weekId"=w AND (g IS NULL OR "guildId"=g))
$$;
-- Serialize writes with closing, even when a stale form or a batch crosses guilds.
CREATE FUNCTION protect_guild_close() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rec jsonb; wid integer; gid integer;
BEGIN
 rec:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 wid:=(rec->>'weekId')::int;
 IF rec ? 'memberId' THEN
   SELECT "guildId" INTO gid FROM "Member" WHERE id=(rec->>'memberId')::int;
 ELSE gid:=(rec->>'guildId')::int; END IF;
 PERFORM id FROM "Week" WHERE id=wid FOR SHARE;
 IF guild_closed(wid,gid) THEN RAISE EXCEPTION 'guild closed'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guild_guard BEFORE INSERT OR UPDATE OR DELETE ON "AttendanceRecord" FOR EACH ROW EXECUTE FUNCTION protect_guild_close();
CREATE TRIGGER guild_guard BEFORE INSERT OR UPDATE OR DELETE ON "AttendanceSession" FOR EACH ROW EXECUTE FUNCTION protect_guild_close();
CREATE TRIGGER guild_guard BEFORE INSERT OR UPDATE OR DELETE ON "AttendanceSlot" FOR EACH ROW EXECUTE FUNCTION protect_guild_close();
CREATE TRIGGER guild_guard BEFORE INSERT OR UPDATE OR DELETE ON "ExtraPay" FOR EACH ROW EXECUTE FUNCTION protect_guild_close();
CREATE TRIGGER guild_guard BEFORE INSERT OR UPDATE OR DELETE ON "WeekGuildExclude" FOR EACH ROW EXECUTE FUNCTION protect_guild_close();
CREATE TRIGGER guild_guard BEFORE INSERT OR UPDATE OR DELETE ON "SettlementExclusion" FOR EACH ROW EXECUTE FUNCTION protect_guild_close();
CREATE TRIGGER guild_guard BEFORE INSERT OR UPDATE OR DELETE ON "SettlementPaid" FOR EACH ROW EXECUTE FUNCTION protect_guild_close();
