import { hasAdminAccess } from "@/lib/access";
import { changeClose, closed } from "@/lib/guild-close";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireManager, AuthError } from "@/lib/guard";
import { logActivity } from "@/lib/log";

export const dynamic = "force-dynamic";

function handleAuth(e: unknown) {
  if (e instanceof AuthError)
    return NextResponse.json({ message: e.message }, { status: e.status });
  throw e;
}

const updateSchema = z.object({
  name: z.string().trim().max(50).optional(),
  excludeRatio: z.number().int().min(0).max(100).optional(),
  diamond: z.number().int().min(0).optional(),
  guildId:z.number().int().positive().max(2147483647).optional(),
  settled: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let me;
  try {
    me = await requireManager();
  } catch (e) {
    return handleAuth(e);
  }
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "입력값을 확인하세요." },
      { status: 400 }
    );
  }
  if (!hasAdminAccess(me.role) && (parsed.data.diamond !== undefined ||
      parsed.data.excludeRatio !== undefined || parsed.data.settled !== undefined)) {
    return NextResponse.json({ message: "최고관리자만 정산을 변경할 수 있습니다." }, { status: 403 });
  }
  const weekId = Number(id);
  if (!Number.isSafeInteger(weekId)||weekId<1) return NextResponse.json({message:"주차를 확인하세요."},{status:400});
  const {guildId,settled,...data}=parsed.data;
  if(settled!==undefined){
    if(!guildId || Object.keys(data).length)
      return NextResponse.json({message:"한 군만 선택해서 완료 또는 취소하세요."},{status:400});
    try {return NextResponse.json(await changeClose(weekId,guildId,settled,me));}
    catch(e){return handleAuth(e)}
  }
  if(await closed(weekId,null)) return NextResponse.json({message:"마감된 군이 있어 주차 공통 정보를 수정할 수 없습니다."},{status:409});
  const week = await prisma.week.update({
    where: { id: weekId },
    data,
  });
  const wname = week.name ?? `${week.number}주차`;
  const act = data.diamond !== undefined
          ? "정산금 입력"
          : data.excludeRatio !== undefined
            ? "힐비 비율 변경"
            : "주차 수정";
  await logActivity({
    actorId: me.memberId,
    actorName: me.name,
    action: act,
    detail: `${wname}${data.diamond !== undefined ? ` · ${data.diamond} 다이아` : ""}${data.excludeRatio !== undefined ? ` · 힐비 ${data.excludeRatio}%` : ""}`,
  });
  return NextResponse.json({ week: hasAdminAccess(me.role) ? week : { id: week.id, number: week.number, name: week.name, settled: week.settled } });
}
