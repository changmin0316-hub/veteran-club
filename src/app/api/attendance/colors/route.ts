import { hasAdminAccess } from "@/lib/access";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { palette, type Colors } from "@/lib/calendar-colors";

const schema=z.object({
  tones:z.array(z.number().int().min(0).max(palette.length-1)).length(3)
    .refine(list=>new Set(list).size===3),
  version:z.number().int().nonnegative().max(2147483646)
}).strict();
const fail=(message:string,status:number)=>NextResponse.json({message},{status});
export async function POST(req:NextRequest){
  const user=await getCurrentUser();
  if(!user || !["ADMIN","MASTER","COMMANDER"].includes(user.role))return fail("색상 변경 권한이 없습니다.",403);
  if(!req.headers.get("content-type")?.startsWith("application/json"))return fail("잘못된 요청입니다.",400);
  const parsed=schema.safeParse(await req.json().catch(()=>null));
  if(!parsed.success)return fail("각 군에 서로 다른 색을 선택하세요.",400);
  const {tones,version}=parsed.data;
  return prisma.$transaction(async tx=>{
    const [viewer]=await tx.$queryRaw<{role:string;squad:number|null}[]>`
      SELECT m.role,g."order" AS squad FROM "Member" m LEFT JOIN "Guild" g ON m."guildId"=g.id
      WHERE m.id=${user.memberId} FOR SHARE OF m`;
    if(!viewer||viewer.role!==user.role)return fail("권한을 다시 확인하세요.",403);
    const [saved]=await tx.$queryRaw<Colors[]>`SELECT tones,version FROM "AttendanceColors" WHERE id=1 FOR UPDATE`;
    if(!saved||saved.version!==version)return fail("색상이 변경되었습니다. 새로고침 후 다시 선택하세요.",409);
    if(!hasAdminAccess(viewer.role) && (!viewer.squad || tones.some((v,i)=>v!==saved.tones[i] && i+1!==viewer.squad)))
      return fail("소속 군의 색상만 변경할 수 있습니다.",403);
    await tx.$executeRaw`UPDATE "AttendanceColors" SET tones=${tones}::integer[],version=version+1 WHERE id=1`;
    return NextResponse.json({tones,version:version+1});
  });
}
