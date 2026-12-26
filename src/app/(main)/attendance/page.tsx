import { readBatch, weeksQuery, guildsQuery, categoriesQuery, select, type MemberOption } from "@/lib/menu-read";
import { readFirstAttendance } from "@/lib/attendance-initial";
import { requireUserPage } from "@/lib/page-guard";
import AttendanceHub from "./AttendanceHub";
import type { WeekOpt, GuildOpt } from "../settlement-types";

export const dynamic = "force-dynamic";

export default async function AttendancePage({searchParams}:{searchParams:Promise<{view?:string;squad?:string;week?:string}>}) {
  const me = await requireUserPage();
  const isManager = me?.role === "ADMIN" || me?.role === "COMMANDER";

  const [params, [categories, members], { weeks, guilds, records, data }] = await Promise.all([
    searchParams,
    readBatch(categoriesQuery, select<MemberOption>`
      SELECT id, name, "guildId" FROM "Member" WHERE ${isManager} OR id=${me.memberId} ORDER BY name`),
    readFirstAttendance(me).catch(async () => {
      console.warn("Attendance preload failed, using the normal API.");
      const [weeks, guilds] = await readBatch(weeksQuery, guildsQuery);
      return { weeks, guilds, records: null, data: null };
    }),
  ]);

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
    <AttendanceHub
      start={params.view==="new" && isManager} squad={Number(params.squad)||0} week={Number(params.week)||0}
      actor={me.memberId} categories={categories} members={members} locked={weeks.filter(w=>w.settled).map(w=>w.id)}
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
