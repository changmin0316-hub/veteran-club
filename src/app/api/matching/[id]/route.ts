import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireManager, AuthError } from "@/lib/guard";

export const dynamic = "force-dynamic";

function handleAuth(e: unknown) {
  if (e instanceof AuthError)
    return NextResponse.json({ message: e.message }, { status: e.status });
  throw e;
}

export async function PATCH(req:NextRequest, {params}:{params:Promise<{id:string}>}) {
  try { await requireManager(); } catch(e) { return handleAuth(e); }
  const id=Number((await params).id);
  const parsed=z.object({name:z.string().trim().min(1).max(50)}).strict()
    .safeParse(await req.json().catch(()=>null));
  if(!Number.isSafeInteger(id) || id<1 || id>2147483647 || !parsed.success)
    return NextResponse.json({message:"길드 이름을 1~50자로 입력하세요."},{status:400});
  const result=await prisma.matchGuild.updateMany({where:{id},data:{name:parsed.data.name}});
  if(!result.count)return NextResponse.json({message:"삭제된 길드입니다."},{status:404});
  return NextResponse.json({ok:true});
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireManager();
  } catch (e) {
    return handleAuth(e);
  }
  const { id } = await params;
  const guildId = Number(id);
  if (!Number.isInteger(guildId)) {
    return NextResponse.json({ message: "잘못된 요청입니다." }, { status: 400 });
  }
  await prisma.matchGuild.deleteMany({ where: { id: guildId } });
  return NextResponse.json({ ok: true });
}
