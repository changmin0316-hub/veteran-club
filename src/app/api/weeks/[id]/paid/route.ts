import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, AuthError } from "@/lib/guard";
import { readSettlement } from "@/lib/settlement";

const id = z.number().int().positive().max(2147483647);
const schema = z.object({
  guildId: id,
  targets: z.array(z.object({memberId:id,share:z.number().int(),name:z.string(),paid:z.boolean(),next:z.boolean()})).min(1),
}).strict();

export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}) {
  try {
    const actor = await requireAdmin();
    const weekId = Number((await params).id);
    const parsed = schema.safeParse(await req.json().catch(()=>null));
    if (!id.safeParse(weekId).success || !parsed.success)
      throw new AuthError("주차와 지급 대상을 확인하세요.",400);
    const {guildId,targets} = parsed.data;
    const count = await prisma.$transaction(async tx=>{
      // Serialize with week closure. Read the same calculation as the displayed table.
      await tx.$queryRaw`SELECT id FROM "Week" WHERE id=${weekId} FOR UPDATE`;
      const guild = await tx.guild.findUnique({where:{id:guildId}});
      const data = (await readSettlement(weekId,guildId,tx))?.data;
      if (!guild || !data) throw new AuthError("주차 또는 군을 찾지 못했습니다.",404);
      if (data.week.settled) throw new AuthError("정산이 완료되어 변경할 수 없습니다.",409);
      const rows=data.rows.filter(r=>r.guildId===guildId && !r.excluded);
      const expected=new Map(targets.map(t=>[t.memberId,t]));
      if(rows.length!==targets.length || rows.some(r=>{
        const old=expected.get(r.memberId);
        return !old || old.share!==r.share || old.name!==r.name || old.paid!==r.paid;
      }))throw new AuthError("목록이 변경되어 저장하지 않았습니다. 최신 내용을 확인하세요.",409);
      const changed=rows.filter(r=>expected.get(r.memberId)?.next!==r.paid);
      if(!changed.length)throw new AuthError("변경한 항목이 없습니다.",400);
      for(const value of [true,false]){
        const group=changed.filter(r=>r.paid!==value);
        if(!group.length)continue;
        const ids=group.map(r=>r.memberId);
        const result=value
          ? await tx.settlementPaid.createMany({data:ids.map(memberId=>({weekId,memberId}))})
          : await tx.settlementPaid.deleteMany({where:{weekId,memberId:{in:ids}}});
        if(result.count!==ids.length)throw new AuthError("목록이 변경되었습니다.",409);
        await tx.activityLog.create({data:{
          actorId:actor.memberId,actorName:actor.name,targetMemberId:ids.length===1?ids[0]:null,
          action:value?"정산 체크 저장":"정산 체크 해제",
          detail:[data.week.name || data.week.number+"주차",guild.order+"군",group.length+"명",
            group.reduce((sum,r)=>sum+r.share,0).toLocaleString("ko-KR")+" 다이아",
            group.map(r=>r.name+" (#"+r.memberId+")").join(", ")].join(" · ")
        }});
      }
      return changed.length;
    },{isolationLevel:"Serializable",timeout:15000});
    return NextResponse.json({ok:true,count});
  } catch(e) {
    if(e instanceof AuthError) return NextResponse.json({message:e.message},{status:e.status});
    return NextResponse.json({message:"저장하지 못했습니다. 최신 목록을 확인해 주세요."},{status:409});
  }
}
