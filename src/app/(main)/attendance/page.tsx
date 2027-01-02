import { hasAdminAccess } from "@/lib/access";
import { attendanceOrder,koreaDay } from "@/lib/week-date";
import { readBatch, weeksQuery, guildsQuery, categoriesQuery, select, type MemberOption } from "@/lib/menu-read";
import { readFirstAttendance } from "@/lib/attendance-initial";
import { requireUserPage } from "@/lib/page-guard";
import AttendanceHub from "./AttendanceHub";
import HistoryCalendar, {type HistoricRow} from "./HistoryCalendar";
import { prisma } from "@/lib/db";
import { historyHint } from "@/lib/history-preview";
import type { WeekOpt, GuildOpt } from "../settlement-types";

import RoleScope from "../RoleScope";
export const dynamic = "force-dynamic";

export default async function AttendancePage({searchParams}:{searchParams:Promise<{date?:string;saved?:string;view?:string;squad?:string;week?:string}>}) {
  const me = await requireUserPage();
  const isManager = hasAdminAccess(me?.role) || me?.role === "COMMANDER";

  const params=await searchParams;
  const scope = isManager ? await prisma.member.findUnique({
    where:{id:me.memberId},select:{role:true,guildId:true}
  }) : null;
  const allHistory = hasAdminAccess(me.role) && hasAdminAccess(scope?.role);
  const historyGuild = me.role==="COMMANDER" && scope?.role==="COMMANDER" ? scope.guildId : null;
  const canReview = allHistory || historyGuild!==null;
  const historyPage=params.view==="history" && canReview;
  const [{rules,...colors}]=await prisma.$queryRaw<{tones:number[];version:number;rules:import("@/lib/staff-required").Rules}[]>`SELECT tones,version,(SELECT to_jsonb(r)-'id' FROM "StaffRequired" r WHERE id=1) AS rules FROM "AttendanceColors" WHERE id=1`;
  const historyRows=canReview ? prisma.$queryRaw<HistoricRow[]>`
      SELECT s.id,guild_closed(w.id,s."guildId") AS settled,v.kind,v.clock,coalesce(v.title,t.title,'') AS title,g."order" AS squad, w.name AS week, c.name AS category,s.time AS stamp,
        h."duplicateHidden" AS hidden,h.revision::text AS revision,s."categoryId"=1 AS daily,
        to_char(s."createdAt"+interval '9 hours','YYYY-MM-DD HH24:MI') AS entered,
        coalesce(cardinality(v.ids),(SELECT count(*)::int FROM "AttendanceSessionMember" p WHERE p."sessionId"=s.id)) AS people,
        h.reason,coalesce(h.day,'') AS day,
        CASE WHEN h.label IN ('출근','퇴근') THEN h.label ELSE '' END AS shift,
        CASE WHEN h.label IN ('출근','퇴근') OR h.day IS NULL THEN '' ELSE h.label END AS time,
        CASE WHEN h.reason<>'' AND h.day IS NOT NULL THEN
          jsonb_build_object('day',h.day,'label',h.label,'revision',h.revision) END AS choice
      FROM "AttendanceHistoryLink" h JOIN "AttendanceSession" s ON s.id=h.id
      LEFT JOIN "HistoryCurrent" v ON v.id=s.id LEFT JOIN "AttendanceTitle" t ON t."sessionId"=s.id JOIN "Guild" g ON g.id=s."guildId" JOIN "Week" w ON w.id=s."weekId"
      JOIN "AttendanceCategory" c ON c.id=s."categoryId"
      JOIN "Member" viewer ON viewer.id=${me.memberId}
      WHERE (${historyPage} OR (h.day IS NULL AND NOT h."duplicateHidden")) AND ((${allHistory} AND viewer.role IN ('ADMIN','MASTER')) OR
        (viewer.role='COMMANDER' AND viewer."guildId"=s."guildId" AND s."guildId"=${historyGuild}::int))
      ORDER BY s.id` : Promise.resolve([]);
  if(historyPage){
    const rows=await historyRows;
    const staff=await prisma.member.findMany({where:{role:{in:["ADMIN","MASTER","COMMANDER"]},...(allHistory?{}:{guildId:historyGuild})},select:{id:true,role:true}});
    return <RoleScope admin={allHistory} members={staff}><HistoryCalendar focus={rows.find(r=>r.id===Number(params.saved)&&r.day===params.date)} tones={colors.tones} rows={rows} ownOnly={!allHistory}/></RoleScope>;
  }
  const [unlinked,[categories, members], { weeks, guilds, records, data }] = await Promise.all([
    historyRows,
    readBatch(categoriesQuery, select<MemberOption & {role:string}>`
      SELECT id, name, role, "guildId" FROM "Member" WHERE ${isManager} OR id=${me.memberId} ORDER BY name`),
    readFirstAttendance(me).catch(async () => {
      console.warn("Attendance preload failed, using the normal API.");
      const [weeks, guilds] = await readBatch(weeksQuery, guildsQuery);
      return { weeks, guilds, records: null, data: null };
    }),
  ]);

  const ordered = attendanceOrder(weeks,koreaDay());
  const weekOpts: WeekOpt[] = ordered.map((w) => ({
    id: w.id,
    label: w.name ?? `${w.number}주차`,
  }));
  const guildOpts: GuildOpt[] = guilds.map((g) => ({
    id: g.id,
    order: g.order,
    name: g.name,
  }));

  return (
    <RoleScope admin={allHistory} members={members}><AttendanceHub rules={rules}
      colors={{...colors,editable:allHistory?[1,2,3]:guildOpts.filter(g=>g.id===historyGuild&&[1,2,3].includes(g.order)).map(g=>g.order)}}
      canReview={canReview}
      unlinked={unlinked.map(r=>({...r,hint:historyHint(r.stamp,r.entered)}))}
      start={params.view==="new" && isManager} squad={Number(params.squad)||0} week={Number(params.week)||0}
      guildLocks={await prisma.$queryRaw<{weekId:number;guildId:number}[]>`SELECT "weekId","guildId" FROM "GuildClose"`} actor={me.memberId} categories={categories} members={members} locked={weeks.filter(w=>w.settled).map(w=>w.id)}
      initial={data?.week.id===ordered[0]?.id ? data : null}
      initialSessions={records?.weekId === ordered[0]?.id ? records : null}
      weeks={weekOpts}
      guilds={guildOpts}
      isManager={isManager}
      isAdmin={hasAdminAccess(me.role)}
      myName={me?.name ?? null}
    /></RoleScope>
  );
}
