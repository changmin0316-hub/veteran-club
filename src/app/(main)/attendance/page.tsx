import { readBatch, weeksQuery, guildsQuery } from "@/lib/menu-read";
import { readFirstAttendance } from "@/lib/attendance-initial";
import { requireUserPage } from "@/lib/page-guard";
import AttendanceClient from "./AttendanceClient";
import type { WeekOpt, GuildOpt } from "../settlement-types";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const me = await requireUserPage();
  const isManager = me?.role === "ADMIN" || me?.role === "COMMANDER";

  const { weeks, guilds, records, data } = await readFirstAttendance(me).catch(async () => {
    console.warn("Attendance preload failed, using the normal API.");
    const [weeks, guilds] = await readBatch(weeksQuery, guildsQuery);
    return { weeks, guilds, records: null, data: null };
  });

  const weekOpts: WeekOpt[] = weeks.map((w) => ({
    id: w.id,
    label: w.name ?? `${w.number}주차`,
  }));
  const guildOpts: GuildOpt[] = guilds.map((g) => ({
    id: g.id,
    order: g.order,
    name: g.name,
  }));

  return (
    <AttendanceClient
      initial={data}
      initialSessions={records?.weekId === weeks[0]?.id ? records : null}
      weeks={weekOpts}
      guilds={guildOpts}
      isManager={isManager}
      isAdmin={me.role === "ADMIN"}
      myName={me?.name ?? null}
    />
  );
}
