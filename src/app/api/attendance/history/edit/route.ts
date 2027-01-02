import { hasAdminAccess } from "@/lib/access";
import {randomUUID} from "node:crypto";
import {NextResponse} from "next/server";
import {z} from "zod";
import {prisma} from "@/lib/db";
import {attendanceTitle} from "@/lib/attendance-title";
import {historyHint,specialCategory} from "@/lib/history-preview";
import {requireManager,AuthError} from "@/lib/guard";

const key=z.number().int().positive().max(2147483647);
const input=z.object({
  id:key,revision:z.string().uuid().nullable(),title:attendanceTitle,
  day:z.string().date(),clock:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^$/),
  kind:z.enum(["출근","퇴근","쟁 출석","기타 출석","특별점수"]),
  members:z.array(key).min(1).max(2000)
}).strict();
type Row={guildId:number;weekId:number;categoryId:number;category:string;settled:boolean;
  day:string|null;label:string|null;stamp:string;entered:string;title:string;clock:string|null;
  kind:string|null;revision:string|null;ids:number[]};
const fail=(message:string,status=409)=>NextResponse.json({message},{status});
async function handle(req:Request,write:boolean){
 try{
  const me=await requireManager();
  const body=write?input.safeParse(await req.json().catch(()=>null)).data:null;
  const id=write?body?.id:key.safeParse(Number(new URL(req.url).searchParams.get("id"))).data;
  if(!id)return fail("날짜·시간과 참석자, 제목(50자 이내)을 확인하세요.",400);
  return await prisma.$transaction(async tx=>{
    const [r]=await tx.$queryRaw<Row[]>`
      SELECT s."guildId",s."weekId",s."categoryId",c.name AS category,guild_closed(w.id,s."guildId") AS settled,
        h.day,h.label,s.time AS stamp,h.revision::text,
        to_char(s."createdAt"+interval '9 hours','YYYY-MM-DD') AS entered,
        coalesce(v.title,t.title,'') AS title,v.clock,v.kind,
        coalesce(v.ids,ARRAY(SELECT p."memberId" FROM "AttendanceSessionMember" p WHERE p."sessionId"=s.id ORDER BY 1)) AS ids
      FROM "AttendanceHistoryLink" h JOIN "AttendanceSession" s ON s.id=h.id
      JOIN "Week" w ON w.id=s."weekId" JOIN "AttendanceCategory" c ON c.id=s."categoryId"
      JOIN "Member" m ON m.id=${me.memberId} AND m.role::text=${me.role}
      LEFT JOIN "AttendanceTitle" t ON t."sessionId"=s.id LEFT JOIN "HistoryCurrent" v ON v.id=s.id
      WHERE h.id=${id} AND NOT h."duplicateHidden" AND (m.role IN ('ADMIN','MASTER') OR (m.role='COMMANDER' AND m."guildId"=s."guildId"))
      FOR UPDATE OF h FOR SHARE OF m,s,w`;
    if(!r)return fail("수정 가능한 소속 기록이 아닙니다.",403);
    const hint=historyHint(r.stamp,r.entered);
    const stampDate=/^(\d{2})(\d{2})\s+쟁$/.exec(r.stamp.trim());
    const candidate=stampDate?"2026-"+stampDate[1]+"-"+stampDate[2]:"";
    const inferred=z.string().date().safeParse(candidate).success&&candidate<=r.entered&&candidate>="2026-10-21"?candidate:"";
    const previous={day:r.day??hint?.day??inferred,clock:r.clock??(r.label?.includes(":")?r.label:hint?.time??""),
      title:r.title,kind:r.kind??(r.label==="출근"||r.label==="퇴근"?r.label:/쟁/.test(r.stamp+r.category)?"쟁 출석":
        specialCategory(r.category)||r.categoryId===1&&r.label?"특별점수":r.categoryId===1?"":"기타 출석"),members:r.ids};
    const options=await tx.$queryRaw<{id:number;name:string;local:boolean}[]>`
      SELECT id,name,"guildId"=${r.guildId} AS local FROM "Member"
      WHERE "guildId"=${r.guildId} OR id=ANY(${r.ids}::int[]) ORDER BY name FOR SHARE`;
    // Only the locked record's current participants can be grandfathered.
    const known=new Map(options.map(o=>[o.id,o]));
    const existing=new Set(r.ids);
    const missing=r.ids.filter(id=>!known.has(id));
    const editable=!r.settled || hasAdminAccess(me.role);
    if(!write){
      const logs=await tx.$queryRaw`SELECT actor,changed,previous,current_data FROM "AttendanceRevision" WHERE id=${id} ORDER BY changed DESC`;
      return NextResponse.json({previous,options,missing,logs,editable,stamp:r.stamp,revision:r.revision,settled:r.settled,
        entered:r.entered,category:r.category},{headers:{"Cache-Control":"private, no-store"}});
    }
    if(!body)return fail("입력값을 확인하세요.",400);
    if(!editable)return fail("정산 완료 기록은 최고관리자만 수정할 수 있습니다.",403);
    if(r.revision!==body.revision)return fail("다른 변경이 있습니다. 창을 닫고 다시 열어 주세요.");
    const {kind,clock,day,title,members}=body;
    const shift=kind==="출근"||kind==="퇴근",label=shift?kind:clock;
    if(!label||day<"2026-10-21"||day>r.entered)return fail("날짜와 시각을 확인하세요.",400);
    const selected=new Set(members);
    if(selected.size!==members.length)
      return fail("같은 참석자가 두 번 선택됐습니다. 명단을 다시 확인해 주세요.",400);
    if(missing.some(id=>!selected.has(id)))
      return fail("현재 명단에 없는 기존 참석자는 제외할 수 없습니다. 다시 열어 주세요.",409);
    if(members.some(id=>!existing.has(id)&&!known.get(id)?.local))
      return fail("새 참석자는 해당 군의 현재 길드원만 추가할 수 있습니다.",400);
    await tx.$queryRaw`SELECT id FROM "Guild" WHERE id=${r.guildId} FOR UPDATE`;
    // Existing overlaps must not block corrections that keep the same calendar slot.
    const moved=day!==r.day || label!==r.label;
    const conflicts=await tx.$queryRaw<{id:number}[]>`SELECT a.id FROM "AttendanceCalendar" a
      WHERE a.day=${day} AND a.id<>${-id} AND (
        (${moved} AND a."guildId"=${r.guildId} AND ((a.time=${label} AND (${shift} OR a."categoryId"=${r.categoryId}))
         OR (${shift} AND a.time IN ('출근','퇴근') AND a."weekId"<>${r.weekId})))
        OR (a."guildId"<>${r.guildId} AND ${shift} AND a.time=${label} AND EXISTS(SELECT 1 FROM "AttendanceSessionMember" p
          WHERE p."sessionId"=a."sessionId" AND p."memberId"=ANY(${members}::int[])))) LIMIT 1`;
    if(conflicts.length)return fail("같은 날짜에 겹치는 출석이 있습니다.");
    const revision=randomUUID();
    const names=(ids:number[])=>ids.map(i=>known.get(i)?.name??"명단 미연결 #"+i);
    const next={kind,clock,day,title,members:members.sort((a,b)=>a-b)};
    await tx.$executeRaw`INSERT INTO "AttendanceRevision"(id,revision,actor,"actorId",previous,current_data)
      VALUES (${id},${revision}::uuid,${me.name},${me.memberId},
        ${JSON.stringify({...previous,names:names(r.ids)})}::jsonb,${JSON.stringify({...next,names:names(members)})}::jsonb)`;
    await tx.$executeRaw`UPDATE "AttendanceHistoryLink" SET day=${day},label=${label},revision=${revision}::uuid,
        reviewer=${me.memberId},changed=now() WHERE id=${id}`;
    return NextResponse.json({ok:true});
  },{timeout:15000});
 }catch(e){
  if(e instanceof AuthError)return fail(e.message,e.status);
  return fail("저장 상태를 확인하려면 다시 열어 주세요.",500);
 }
}
export const GET=(req:Request)=>handle(req,false);
export const PATCH=(req:Request)=>handle(req,true);
