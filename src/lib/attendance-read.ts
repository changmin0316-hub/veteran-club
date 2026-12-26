import { Prisma, type AttendanceSession } from "@prisma/client";
import { readBatch, select, guildsQuery, type MemberOption } from "@/lib/menu-read";

export async function readSessions(weekId: number | null) {
  const target = weekId === null
    ? Prisma.sql`(SELECT id FROM "Week" ORDER BY number DESC LIMIT 1)`
    : Prisma.sql`${weekId}::int`;
  const [[selected], sessions, categories, guilds, members, participants] = await readBatch(
    select<{ id: number | null }>`SELECT ${target} AS id`,
    select<AttendanceSession & {day:string|null;historyDay:string|null}>`
      SELECT (SELECT day FROM "AttendanceHistoryLink" WHERE id="AttendanceSession".id) AS "historyDay",
             (SELECT day FROM "AttendanceSlot" WHERE "sessionId"="AttendanceSession".id) AS day, id, "weekId", "guildId", "categoryId", time, plays, "actorName",
             "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
      FROM "AttendanceSession" WHERE "weekId" = ${target} ORDER BY "createdAt" DESC`,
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
      day: s.day, historyDay:s.historyDay, time: s.time,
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
