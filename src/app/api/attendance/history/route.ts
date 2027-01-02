import { hasAdminAccess } from "@/lib/access";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { specialCategory } from "@/lib/history-preview";

const request=z.object({
  id:z.number().int().positive().max(2147483647),
  revision:z.string().uuid().nullable(),
  action:z.enum(["hide","restore"]).optional(),
  choice:z.object({day:z.string().date(),label:z.string().max(5)}).strict().nullable()
}).strict();
const fail=(message:string,status=409)=>NextResponse.json({message},{status});
export async function POST(req:NextRequest){
  const user=await getCurrentUser();
  if(!user || (!hasAdminAccess(user.role) && user.role!=="COMMANDER"))
    return fail("출석 지정 권한이 없습니다.",403);
  if(!req.headers.get("content-type")?.startsWith("application/json"))return fail("입력 형식을 확인하세요.",400);
  const parsed=request.safeParse(await req.json().catch(()=>null));
  if(!parsed.success)return fail("입력값을 확인하세요.",400);
  const {id,revision,choice,action}=parsed.data;
  try{
    return await prisma.$transaction(async tx=>{
      const [viewer]=await tx.$queryRaw<{role:string;guildId:number|null}[]>`
        SELECT role,"guildId" FROM "Member" WHERE id=${user.memberId} FOR SHARE`;
      if(!viewer || viewer.role!==user.role || (viewer.role==="COMMANDER" && !viewer.guildId))
        return fail("출석 지정 권한이 없습니다.",403);
      const [r]=await tx.$queryRaw<{settled:boolean;hidden:boolean;guildId:number;categoryId:number;category:string;weekId:number;entered:string;revision:string|null;day:string|null}[]>`
        SELECT guild_closed(w.id,s."guildId") AS settled,s."guildId",s."categoryId",s."weekId",c.name AS category,to_char(s."createdAt"+interval '9 hours','YYYY-MM-DD') AS entered,h.revision::text,h.day,h."duplicateHidden" AS hidden
        FROM "AttendanceHistoryLink" h JOIN "AttendanceSession" s ON s.id=h.id
        JOIN "AttendanceCategory" c ON c.id=s."categoryId" JOIN "Week" w ON w.id=s."weekId"
        WHERE h.id=${id} AND h.reason<>'' AND
          (${hasAdminAccess(viewer.role)} OR s."guildId"=${viewer.guildId}::int)
        FOR UPDATE OF h FOR SHARE OF w,s`;
      if(!r)return fail("지정할 수 있는 출석 기록이 아닙니다.",403);
      if(r.settled && !hasAdminAccess(viewer.role))return fail("정산 완료 기록은 최고관리자만 변경할 수 있습니다.",403);
      if((await tx.$queryRaw<{id:number}[]>`SELECT id FROM "HistoryCurrent" WHERE id=${id}`).length)return fail("과거 출석 수정에서 변경하세요.");
      if(r.revision!==revision)return fail("다른 변경이 있습니다. 새로고침 후 다시 확인하세요.");
      const next=randomUUID();
      if(action){
        if(choice || r.day || r.hidden !== (action==="restore"))
          return fail("미연결 상태가 달라졌습니다. 새로고침 후 다시 확인하세요.");
        await tx.$executeRaw`UPDATE "AttendanceHistoryLink"
          SET "duplicateHidden"=${action==="hide"},revision=${next}::uuid,
              reviewer=${user.memberId},changed=now() WHERE id=${id}`;
        return NextResponse.json({revision:next});
      }
      if(r.hidden)return fail("삭제 내역에서 먼저 복구하세요.");
      if(!choice&&!r.day)return fail("지정된 내용이 없습니다.");
      if(choice){
        const {day,label}=choice,shift=label==="출근"||label==="퇴근";
        const canClassify=r.categoryId===1||specialCategory(r.category);
        if(day<"2026-10-21"||day>r.entered ||
          (shift?!canClassify:!/^([01]\d|2[0-3]):[0-5]\d$/.test(label)))
          return fail("날짜와 출퇴근 또는 시각을 확인하세요.",400);
        await tx.$queryRaw`SELECT id FROM "Guild" WHERE id=${r.guildId} FOR UPDATE`;
        const taken=await tx.$queryRaw<{id:number}[]>`SELECT a.id FROM "AttendanceCalendar" a
          JOIN "AttendanceCategory" c ON c.id=a."categoryId"
          WHERE a.day=${day} AND a."guildId"=${r.guildId} AND a.id<>${-id}
            AND ((a.time=${label} AND (${shift} OR a."categoryId"=${r.categoryId}
               OR (${canClassify} AND (a."categoryId"=1 OR c.name LIKE '특별점수%'))))
              OR (${shift} AND a.time IN ('출근','퇴근') AND a."weekId"<>${r.weekId})) LIMIT 1`;
        if(taken.length)return fail("같은 군에 이미 연결된 일정입니다.");
      }
      await tx.$executeRaw`UPDATE "AttendanceHistoryLink" SET day=${choice?.day??null},label=${choice?.label??null},
         revision=${next}::uuid,reviewer=${user.memberId},changed=now() WHERE id=${id}`;
      return NextResponse.json({revision:next});
    },{timeout:15000});
  }catch{return fail("저장 상태를 확인하려면 새로고침하세요.",500)}
}
