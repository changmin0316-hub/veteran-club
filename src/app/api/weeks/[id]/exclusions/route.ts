import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, AuthError } from "@/lib/guard";

const id = z.number().int().positive().max(2147483647);
const schema = z.object({
  guildId: id,
  threshold: z.number().int().min(0).max(100),
  inclusive: z.boolean(),
  revision: z.number().int().min(0),
  memberIds: z.array(id).max(2000),
  exceptions: z.array(id).max(2000),
}).strict();

export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}) {
  try {
    const me = await requireAdmin();
    const weekId = Number((await params).id);
    const parsed = schema.safeParse(await req.json().catch(()=>null));
    if (!parsed.success || !id.safeParse(weekId).success)
      throw new AuthError("기준은 0~100 사이 정수로 입력하세요.",400);
    const {threshold,inclusive,revision,guildId,memberIds,exceptions} = parsed.data;
    const ids = [...memberIds,...exceptions];
    if (new Set(ids).size !== ids.length) throw new AuthError("제외와 예외 지급이 중복됩니다.",400);
    await prisma.$transaction(async tx=>{
      const [week] = await tx.$queryRaw<{settled:boolean}[]>`SELECT settled FROM "Week" WHERE id=${weekId} FOR UPDATE`;
      if (!week || week.settled || (await tx.$queryRaw<{locked:boolean}[]>`SELECT guild_closed(${weekId}::int,${guildId}::int) AS locked`)[0].locked) throw new AuthError("마감된 주차는 변경할 수 없습니다.",409);
      const [current] = await tx.$queryRaw<{revision:number;exceptions:number[]}[]>`
        SELECT revision,exceptions FROM "AttendancePolicy" WHERE "weekId"=${weekId} FOR UPDATE`;
      if ((current?.revision??0)!==revision) throw new AuthError("다른 관리자가 변경했습니다. 새로고침 후 확인하세요.",409);
      const members = await tx.$queryRaw<{id:number}[]>`SELECT id FROM "Member" WHERE "guildId"=${guildId} ORDER BY id FOR SHARE`;
      const own = new Set(members.map(m=>m.id));
      if(!own.size || ids.some(i=>!own.has(i))) throw new AuthError("선택한 군의 명단을 다시 확인하세요.",400);
      const all = [...(current?.exceptions??[]).filter(i=>!own.has(i)),...exceptions];
      await tx.$executeRaw`INSERT INTO "AttendancePolicy" ("weekId",threshold,inclusive,exceptions,revision)
        VALUES (${weekId},${threshold},${inclusive},${all}::int[],1)
        ON CONFLICT ("weekId") DO UPDATE SET threshold=excluded.threshold,inclusive=excluded.inclusive,
        exceptions=excluded.exceptions,revision="AttendancePolicy".revision+1,legacy=false`;
      await tx.settlementExclusion.deleteMany({where:{weekId,memberId:{in:[...own],notIn:memberIds}}});
      if(memberIds.length) await tx.settlementExclusion.createMany({data:memberIds.map(memberId=>({weekId,memberId})),skipDuplicates:true});
      await tx.activityLog.create({data:{actorId:me.memberId,actorName:me.name,action:"정산 기준 변경",
        detail:`주차 ${weekId} · ${threshold}% ${inclusive?"이상":"초과"} · 소속 ${guildId} · 수동 제외 ${memberIds.length}명 · 예외 지급 ${exceptions.length}명`}});
    },{timeout:15000});
    return NextResponse.json({ok:true});
  } catch(e) {
    if(e instanceof AuthError) return NextResponse.json({message:e.message},{status:e.status});
    return NextResponse.json({message:"저장에 실패했습니다. 다시 확인하세요."},{status:500});
  }
}
