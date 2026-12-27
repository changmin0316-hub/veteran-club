import { Prisma, type AttendanceSession } from "@prisma/client";
import { readBatch, select, guildsQuery, type MemberOption } from "@/lib/menu-read";

export async function readSessions(weekId: number | null) {
  const target = weekId === null
    ? Prisma.sql`(SELECT id FROM "Week" ORDER BY number DESC LIMIT 1)`
    : Prisma.sql`${weekId}::int`;
  const [[selected], sessions, categories, guilds, members, participants] = await readBatch(
    select<{ id: number | null }>`SELECT ${target} AS id`,
    select<AttendanceSession & {historic:boolean;credited:boolean;historyLabel:string|null;clock:string|null;bonus:number|null;war:boolean;title:string;day:string|null;historyDay:string|null}>`
      SELECT h.id IS NOT NULL AS historic, EXISTS(SELECT 1 FROM "AttendanceBonusCredit" WHERE "sessionId"="AttendanceSession".id) AS credited,
             e.bonus, h.label AS "historyLabel",
             COALESCE(e.clock, CASE WHEN h.label LIKE '__:__' THEN h.label
               WHEN h.label IS NULL AND "AttendanceSession".time LIKE '__:__' THEN "AttendanceSession".time END) AS clock,
             EXISTS(SELECT 1 FROM "AttendanceSlot" a JOIN "AttendanceWarSlot" w ON w."slotId"=a.id WHERE a."sessionId"="AttendanceSession".id) AS war,
             COALESCE((SELECT title FROM "AttendanceTitle" WHERE "sessionId"="AttendanceSession".id),'') AS title,
             h.day AS "historyDay",
             (SELECT day FROM "AttendanceSlot" WHERE "sessionId"="AttendanceSession".id) AS day, "AttendanceSession".id, "AttendanceSession"."weekId", "AttendanceSession"."guildId", "AttendanceSession"."categoryId", "AttendanceSession".time, plays, "actorName",
             "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
      FROM "AttendanceSession"
      LEFT JOIN "AttendanceHistoryLink" h ON h.id="AttendanceSession".id
      LEFT JOIN "AttendanceEvent" e ON e."slotId"=(SELECT id FROM "AttendanceSlot" WHERE "sessionId"="AttendanceSession".id)
      WHERE "weekId" = ${target} ORDER BY day DESC NULLS LAST, clock NULLS LAST, "createdAt" DESC`,
    select<{ id: number; name: string }>`SELECT id, name FROM "AttendanceCategory"`,
    guildsQuery,
    select<MemberOption>`SELECT id, name, "guildId" FROM "Member"`,
    select<{ sessionId: number; memberId: number }>`
      SELECT p."sessionId", p."memberId"
      FROM "AttendanceSessionMember" p JOIN "AttendanceSession" s ON s.id = p."sessionId"
      WHERE s."weekId" = ${target} ORDER BY p.id`,
  );

  const bySession = new Map<number, number[]>();
  for (const {sessionId,memberId} of participants) {
    const ids = bySession.get(sessionId) ?? [];
    ids.push(memberId);
    bySession.set(sessionId, ids);
  }

  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const guildName = new Map(guilds.map((g) => [g.id, `${g.order}군`]));
  const memberName = new Map(members.map((m) => [m.id, m.name]));

  return {
    weekId: selected.id,
    categories: categories.map((c) => ({ id: c.id, name: c.name })),
    roster: members
      .map((m) => ({ id: m.id, name: m.name, guildId: m.guildId }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    sessions: sessions.map((s) => ({
      id: s.id,
      historic:s.historic,credited:s.credited, historyLabel:s.historyLabel, clock:s.clock, bonus:s.bonus, war:s.war, title: s.title, day: s.day, historyDay:s.historyDay, time: s.time,
      plays: s.plays,
      actorName: s.actorName,
      createdAt: s.createdAt.toISOString(),
      categoryId: s.categoryId,
      categoryName: catName.get(s.categoryId) ?? "?",
      guildId: s.guildId,
      guildName: s.guildId ? guildName.get(s.guildId) ?? "-" : "전체",
      members: (bySession.get(s.id) ?? [])
        .map((id) => ({ id, name: memberName.get(id) ?? "?" }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })),
  };
}

export type SessionList = Awaited<ReturnType<typeof readSessions>>;
