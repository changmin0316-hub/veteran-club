CREATE TABLE "AttendanceHistoryLink" (
 id integer PRIMARY KEY REFERENCES "AttendanceSession"(id) ON DELETE CASCADE,
 day varchar(10), label varchar(5), reason text NOT NULL,
 revision uuid, reviewer integer, changed timestamptz,
 CHECK ((day IS NULL) = (label IS NULL)),
 CHECK (reason <> '' OR day IS NOT NULL),
 CHECK (label IS NULL OR label IN ('출근','퇴근') OR label ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
CREATE INDEX "AttendanceHistoryLink_day_idx" ON "AttendanceHistoryLink"(day);
CREATE VIEW "AttendanceCalendar" AS
 SELECT id,day,time,"guildId","categoryId","weekId","sessionId",version,NULL::text AS history FROM "AttendanceSlot"
 UNION ALL
 SELECT -s.id,h.day,h.label,s."guildId",s."categoryId",s."weekId",s.id,0,
 CASE WHEN h.reason='' THEN '과거 자동 연결' ELSE '관리자 지정' END
 FROM "AttendanceHistoryLink" h JOIN "AttendanceSession" s ON s.id=h.id WHERE h.day IS NOT NULL;
