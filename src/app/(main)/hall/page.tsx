import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import HallClient, { type HallRow, type BossCol, type GuildCol } from "./HallClient";

export const dynamic = "force-dynamic";

function parseBossKills(raw: string): Record<string, boolean> {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

export default async function HallPage() {
  const me = await getCurrentUser();
  const isManager = me?.role === "ADMIN" || me?.role === "COMMANDER";

  const [members, guilds, bosses, weeks, attRecords] = await Promise.all([
    prisma.member.findMany({ include: { guild: true }, orderBy: [{ name: "asc" }] }),
    prisma.guild.findMany({ orderBy: { order: "asc" } }),
    prisma.bossMonster.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.week.findMany({ select: { id: true } }),
    prisma.attendanceRecord.findMany({
      where: { count: { gt: 0 } },
      select: { memberId: true, weekId: true },
    }),
  ]);

  const totalWeeks = weeks.length;
  const attended = new Map<number, Set<number>>();
  for (const r of attRecords) {
    if (!attended.has(r.memberId)) attended.set(r.memberId, new Set());
    attended.get(r.memberId)!.add(r.weekId);
  }

  const rows: HallRow[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    guildId: m.guildId,
    guildOrder: m.guild?.order ?? null,
    total: m.attack + m.defense + m.accuracy,
    skill1: m.skill1,
    skill2: m.skill2,
    pvpKills: m.pvpKills,
    bossKills: parseBossKills(m.bossKills),
    attendanceRate: totalWeeks > 0 ? (attended.get(m.id)?.size ?? 0) / totalWeeks : 0,
  }));

  const bossCols: BossCol[] = bosses.map((b) => ({ id: b.id, name: b.name }));
  const guildCols: GuildCol[] = guilds.map((g) => ({
    id: g.id,
    order: g.order,
    name: g.name,
  }));

  return (
    <HallClient rows={rows} bosses={bossCols} guilds={guildCols} isManager={isManager} />
  );
}
