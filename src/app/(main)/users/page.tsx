import { hasAdminAccess } from "@/lib/access";
import {getSession} from "@/lib/session";
import {redirect} from "next/navigation";
import { prisma } from "@/lib/db";
import type { Member } from "@prisma/client";
import { readBatch, select, guildsQuery } from "@/lib/menu-read";
import { requireUserPage } from "@/lib/page-guard";
import UsersClient, {
  type MemberRow,
  type GuildOpt,
  type BaselineMap,
} from "./UsersClient";
import { getStatBaseline, ymOf } from "@/lib/stats";

import type {Settings} from "@/lib/role-colors";
import RoleScope from "../RoleScope";
export const dynamic = "force-dynamic";

function parseBossKills(raw: string): Record<string, boolean> {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

export default async function UsersPage() {
  const { memberId } = await getSession();
  if (!memberId) redirect("/login");

  // 이번 달(1일 기준) 스냅샷 보장 후 전월 대비 증감 계산
  const ym = ymOf();

  type ListedMember = Pick<Member, "id" | "name" | "job" | "role" | "guildId" | "attack"
    | "defense" | "accuracy" | "primal" | "myth1" | "myth2" | "myth3" | "skill1"
    | "skill2" | "pvpKills" | "itemCollection" | "bossKills">;
  const [me,[packedMembers,guilds,stats,colors]]=await Promise.all([requireUserPage(),readBatch(
    select<{v:unknown[]}>`
      SELECT json_build_array(m.id, name, job, role, "guildId", attack, defense, accuracy, primal, myth1, myth2,
             myth3, skill1, skill2, "pvpKills", "itemCollection", "bossKills",
             coalesce(a.weeks::float8 / nullif((SELECT count(*) FROM "Week"), 0), 0)) AS v
      FROM "Member" m LEFT JOIN (
        SELECT "memberId", count(DISTINCT "weekId") AS weeks
        FROM "AttendanceRecord" WHERE count > 0 GROUP BY "memberId"
      ) a ON a."memberId" = m.id
      WHERE EXISTS (SELECT 1 FROM "Member" WHERE id=${memberId}) ORDER BY role DESC, name`,
    guildsQuery,
    select<BaselineMap[number] & { memberId: number }>`
      SELECT "memberId", attack, defense, accuracy, "itemCollection"
      FROM "MonthlyStat" WHERE ym = ${ym}`,
    select<Settings>`SELECT tones,version FROM "RoleColors" WHERE id=1`,
  )]);
  const members=packedMembers.map(({v:[id,name,job,role,guildId,attack,defense,accuracy,primal,myth1,myth2,myth3,skill1,skill2,pvpKills,itemCollection,bossKills,attendance]})=>
    ({id,name,job,role,guildId,attack,defense,accuracy,primal,myth1,myth2,myth3,skill1,skill2,pvpKills,itemCollection,bossKills,attendance} as ListedMember & {attendance:number}));
  const baseMap = new Map(stats.map(({ memberId, ...values }) => [memberId, values]));

  const missing = members.filter(m=>!baseMap.has(m.id));
  if (missing.length) {
    await prisma.monthlyStat.createMany({
      data: missing.map(({id,attack,defense,accuracy,itemCollection}) =>
        ({memberId:id,ym,attack,defense,accuracy,itemCollection})),
      skipDuplicates:true,
    });
    for (const [id,stats] of await getStatBaseline(ym)) baseMap.set(id,stats);
  }

  const attendanceRates = Object.fromEntries(members.map(m => [m.id, m.attendance]));

  // 전월 말일 기준선(멤버별). 클라이언트에서 현재 입력값과 비교해 증감을 실시간 계산.
  const baseline: BaselineMap = {};
  for (const [memberId, b] of baseMap) baseline[memberId] = b;

  const rows: MemberRow[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    job: m.job ?? "",
    role: m.role as MemberRow["role"],
    guildId: m.guildId,
    attack: m.attack,
    defense: m.defense,
    accuracy: m.accuracy,
    primal: m.primal,
    myth1: m.myth1,
    myth2: m.myth2,
    myth3: m.myth3,
    skill1: m.skill1,
    skill2: m.skill2,
    pvpKills: m.pvpKills,
    itemCollection: m.itemCollection,
    bossKills: parseBossKills(m.bossKills),
  }));

  const guildOpts: GuildOpt[] = guilds.map((g) => ({
    id: g.id,
    order: g.order,
    name: g.name,
    count: members.filter((m) => m.guildId === g.id).length,
  }));

  return (
    <RoleScope colors={colors[0]} admin={hasAdminAccess(me.role)} members={rows}><UsersClient
      initialRows={rows}
      guilds={guildOpts}
      baseline={baseline}
      attendanceRates={attendanceRates}
      myRole={(me?.role ?? "MEMBER") as MemberRow["role"]}
    /></RoleScope>
  );
}
