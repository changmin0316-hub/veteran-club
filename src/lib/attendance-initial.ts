import { hasAdminAccess } from "@/lib/access";
import { readBatch, weeksQuery, guildsQuery } from "@/lib/menu-read";
import { readSessions } from "@/lib/attendance-read";
import { readSettlement } from "./settlement";

type Viewer = { memberId: number; role: string };
export async function readAttendanceTable(me: Viewer, weekId: number | null, guildId: number | null) {
  const first = await readSettlement(weekId,guildId);
  if (!first) return null;
  const data = first.data;
  // Operators manage everyone’s attendance. Only admins see financial fields.
  if (!hasAdminAccess(me.role) && me.role !== "COMMANDER") {
    data.rows = data.rows.filter(r => r.memberId === me.memberId);
  }
  if (!hasAdminAccess(me.role)) {
    delete data.policy;
    data.rows = data.rows.map(r => ({
      ...r, manualExcluded:undefined,autoExcluded:undefined,exception:undefined, shareRatio: 0, share: 0, extra: 0, paid: false, excluded: false,
    }));
    data.week.diamond = data.week.excludeRatio = 0;
    data.pool = data.distributable = data.excludeAmount = data.totalScore = 0;
  }
  return { guildId: first.guildId, data };
}

export async function readFirstAttendance(me: Viewer) {
  const [[weeks, guilds], records, first] = await Promise.all([
    readBatch(weeksQuery, guildsQuery),
    readSessions(null),
    readAttendanceTable(me, null, null),
  ]);
  const data = first && first.guildId === (guilds[0]?.id ?? null)
    && first.data.week.id === weeks[0]?.id ? first.data : null;
  return { weeks, guilds, records, data };
}
