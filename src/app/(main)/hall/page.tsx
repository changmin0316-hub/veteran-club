import { hasAdminAccess } from "@/lib/access";
import type { Member } from "@prisma/client";
import { readBatch, select, guildsQuery, bossesQuery, weeksQuery, attendedQuery } from "@/lib/menu-read";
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
  const isManager = hasAdminAccess(me?.role) || me?.role === "COMMANDER";

  type HallMember = Pick<Member, "id" | "name" | "guildId" | "attack" | "defense" | "accuracy"
    | "skill1" | "skill2" | "pvpKills" | "bossKills">;
  const [members, guilds, bosses, weeks, attRecords] = await readBatch(
    select<HallMember>`SELECT id, name, "guildId", attack, defense, accuracy, skill1, skill2,
      "pvpKills", "bossKills" FROM "Member" ORDER BY name`,
    guildsQuery, bossesQuery, weeksQuery, attendedQuery,
  );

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
    guildOrder: guilds.find(g=>g.id===m.guildId)?.order ?? null,
    total: isManager ? m.attack + m.defense + m.accuracy : null,
    skill1: m.skill1,
    skill2: m.skill2,
    pvpKills: m.pvpKills,
    bossKills: parseBossKills(m.bossKills),
    attendanceRate: isManager && totalWeeks > 0 ? (attended.get(m.id)?.size ?? 0) / totalWeeks : null,
  }));

  const bossCols: BossCol[] = bosses.map((b) => ({ id: b.id, name: b.name }));
  const guildCols: GuildCol[] = guilds.map((g) => ({
    id: g.id,
    order: g.order,
    name: g.name,
  }));

  return (
    <HallClient key={isManager ? "manager" : "member"} rows={rows} bosses={bossCols} guilds={guildCols} isManager={isManager} />
  );
}
