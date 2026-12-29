import { prisma } from "./db";
import { AuthError } from "./guard";

export async function closed(weekId:number, guildId:number|null) {
  const [row]=await prisma.$queryRaw<{locked:boolean}[]>`SELECT guild_closed(${weekId}::int,${guildId}::int) AS locked`;
  return row.locked;
}
export async function membersLocked(weekId:number, ids:number[]) {
  const [row]=await prisma.$queryRaw<{locked:boolean}[]>`
    SELECT EXISTS(SELECT FROM "Member" WHERE id=ANY(${ids}::int[]) AND guild_closed(${weekId}::int,"guildId")) AS locked`;
  return row.locked;
}

export async function changeClose(weekId:number,guildId:number,finish:boolean,actor:{memberId:number;name:string}) {
  return prisma.$transaction(async tx=>{
    const [week]=await tx.$queryRaw<{settled:boolean;number:number}[]>`
      SELECT settled,number FROM "Week" WHERE id=${weekId} FOR UPDATE`;
    const guild=await tx.guild.findUnique({where:{id:guildId}});
    if(!week || !guild)throw new AuthError("주차와 군을 확인하세요.",400);
    if(week.settled)throw new AuthError("기존 전체 마감 주차는 개별 해제할 수 없습니다.",409);
    const changed=finish
      ? await tx.$executeRaw`INSERT INTO "GuildClose" ("weekId","guildId","actorId",policy)
          VALUES (${weekId},${guildId},${actor.memberId},(SELECT to_jsonb(p) FROM "AttendancePolicy" p WHERE "weekId"=${weekId}))
          ON CONFLICT DO NOTHING`
      : await tx.$executeRaw`DELETE FROM "GuildClose" WHERE "weekId"=${weekId} AND "guildId"=${guildId}`;
    if(!changed)throw new AuthError("이미 상태가 변경되었습니다. 새로고침 후 확인하세요.",409);
    await tx.activityLog.create({data:{actorId:actor.memberId,actorName:actor.name,
      action:finish?"분배 완료":"분배 완료 취소",detail:`${week.number}주차 · ${guild.order}군 · ${guild.name}`}});
    return {weekId,guildId,settled:finish};
  });
}
