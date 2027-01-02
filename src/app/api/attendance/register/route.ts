import { hasAdminAccess } from "@/lib/access";
import { weekStart } from "@/lib/week-date";
import { NextRequest, NextResponse } from "next/server";
import { attendanceTitle } from "@/lib/attendance-title";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireManager, requireUser, AuthError } from "@/lib/guard";

export const dynamic = "force-dynamic";
const positive = z.number().int().positive().max(2147483647);
import {required,validStaff,type Rules} from "@/lib/staff-required";
const schema = z.object({
  clock: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  bonus: positive.max(999).nullable().optional(),
  war: z.boolean().optional(),
  title: attendanceTitle.optional(),
  action: z.enum(["plan", "register", "edit", "cancel", "reopen", "retime"]),
  weekId: positive,
  guildId: positive,
  categoryId: positive,
  day: z.string().date(),
  time: z.enum(["출근", "퇴근"]).or(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)),
  staffIds:z.array(positive).max(2000).default([]),
  memberIds: z.array(positive).max(2000).default([]),
  delta: positive.max(999).default(1),
  slotId: positive.optional(),
  version: positive.optional(),
});
const fail = (message: string, status = 409) => {
  throw new AuthError(message, status);
};
function error(e: unknown) {
  if (e instanceof AuthError) return NextResponse.json({ message: e.message }, { status: e.status });
  return NextResponse.json(
    { message: "처리 결과를 확인할 수 없습니다. 달력을 새로고침해 주세요." },
    { status: 500 },
  );
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const month = req.nextUrl.searchParams.get("month");
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new AuthError("월을 확인하세요.", 400);
    const [y, m] = month.split("-").map(Number);
    const edge = (offset: number, d: number) =>
      new Date(Date.UTC(y, m - 1 + offset, d)).toISOString().slice(0, 10);
    const rows = await prisma.$queryRaw`
      SELECT a.*, v.kind,e.bonus, EXISTS(SELECT 1 FROM "AttendanceBonusCredit" WHERE "sessionId"=a."sessionId") AS credited, COALESCE(NULLIF(v.clock,''),e.clock, CASE WHEN a.time LIKE '__:__' THEN a.time END) AS clock, COALESCE(v.kind='쟁 출석',EXISTS(SELECT 1 FROM "AttendanceWarSlot" WHERE "slotId"=a.id)) AS war, COALESCE(v.title,t.title,'') AS title, COALESCE(s.plays,0) AS plays, s."actorName",
        CASE WHEN v.ids IS NULL THEN ARRAY(SELECT p."memberId" FROM "AttendanceSessionMember" p
          WHERE p."sessionId"=a."sessionId" AND (${user.role !== "MEMBER"} OR p."memberId"=${user.memberId})) ELSE ARRAY(SELECT x FROM unnest(v.ids) x WHERE ${user.role !== "MEMBER"} OR x=${user.memberId}) END AS members,
        coalesce(cardinality(v.ids),(SELECT count(*)::int FROM "AttendanceSessionMember" p WHERE p."sessionId"=a."sessionId")) AS total
      FROM "AttendanceCalendar" a LEFT JOIN "AttendanceSession" s ON s.id=a."sessionId"
      LEFT JOIN "HistoryCurrent" v ON v.id=a."sessionId" AND a.history IS NOT NULL LEFT JOIN "AttendanceEvent" e ON e."slotId"=a.id
      LEFT JOIN "AttendanceTitle" t ON t."sessionId"=s.id
      WHERE a.day BETWEEN ${edge(0, -5)} AND ${edge(1, 6)} ORDER BY a.day,clock NULLS LAST,a."guildId",a.id`;
    return NextResponse.json(rows, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return error(e);
  }
}

type Slot = { id: number; weekId: number; sessionId: number | null; version: number };
export async function POST(req: NextRequest) {
  try {
    const me = await requireManager();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AuthError("날짜, 시간, 소속, 카테고리와 횟수를 확인하세요.", 400);
    const { action, day, time, weekId, guildId, categoryId, memberIds, delta, slotId, version } =
      parsed.data;
    const { clock, bonus, war } = parsed.data;
    const shift = time === "출근" || time === "퇴근";
    if (bonus && (shift || war || categoryId !== 1 || delta !== 1))
      fail("특별점수는 별도로 1회씩 등록해 주세요.", 400);
    if (action === "retime" && (!slotId || !clock)) fail("변경할 시각을 확인하세요.",400);
    if (shift && parsed.data.war) fail("출퇴근과 쟁 출석은 별도 항목입니다.", 400);
    if (shift && (delta !== 1 || categoryId !== 1)) fail("출근·퇴근은 각각 1회만 등록됩니다.", 400);
    const recording = action === "register" || action === "edit";
    if (recording && (!memberIds.length || new Set(memberIds).size !== memberIds.length))
      fail("참석자를 한 명 이상 중복 없이 선택하세요.", 400);
    if (recording && day > new Date(Date.now() + 32400000).toISOString().slice(0, 10))
      fail("미래 날짜는 일정만 추가할 수 있습니다.", 400);
    const registeredId = await prisma.$transaction(
      async (tx) => {
        let createdId: number | undefined;
        const [week] = await tx.$queryRaw<
          { settled: boolean; name:string|null }[]
        >`SELECT settled,name FROM "Week" WHERE id=${weekId} FOR UPDATE`;
        if (!week || week.settled || (await tx.$queryRaw<{locked:boolean}[]>`SELECT guild_closed(${weekId}::int,${guildId}::int) AS locked`)[0].locked) fail("선택한 군의 정산이 완료되었거나 없는 주차입니다.");
        if ((action==="register" || action==="plan") && weekStart(week?.name)>day)
          fail("주차 시작일보다 이른 날짜입니다. 출석일과 주차를 확인하세요.",400);
        if (recording || action === "plan" || action === "retime") {
          await tx.$queryRaw`SELECT id FROM "Guild" WHERE id=${guildId} FOR UPDATE`;
          const prior=await tx.$queryRaw<{id:number}[]>`SELECT id FROM "AttendanceCalendar"
            WHERE history IS NOT NULL AND day=${day} AND time=${time} AND "guildId"=${guildId} AND "categoryId"=${categoryId} LIMIT 1`;
          if(prior.length) fail("이미 과거 출석으로 연결된 일정입니다.");
        }
        if (shift && (recording || action === "plan")) {
          const other = await tx.$queryRaw<
            { weekId: number }[]
          >`SELECT "weekId" FROM "AttendanceCalendar" WHERE day=${day} AND "guildId"=${guildId} AND time IN ('출근','퇴근') AND "weekId"<>${weekId} LIMIT 1`;
          if (other.length)
            fail("같은 날 출근·퇴근은 같은 주차에 등록하세요. 새로고침 후 다시 시도하세요.");
        }
        const [valid] = await tx.$queryRaw<
          { ok: boolean }[]
        >`SELECT EXISTS(SELECT 1 FROM "Guild" WHERE id=${guildId}) AND EXISTS(SELECT 1 FROM "AttendanceCategory" WHERE id=${categoryId}) AS ok`;
        if (!valid.ok) fail("소속 또는 카테고리를 확인하세요.", 400);
        if(action==="register"){
          const [rules]=await tx.$queryRaw<Rules[]>`SELECT special,war,other,version FROM "StaffRequired" WHERE id=1 FOR SHARE`;
          const staff=required(rules,shift,!!bonus,!!war)
            ? await tx.$queryRaw<{id:number}[]>`SELECT id FROM "Member" WHERE "guildId"=${guildId} AND role IN ('ADMIN','COMMANDER') ORDER BY id FOR SHARE`
            : [];
          if(!validStaff(new Set(staff.map(m=>m.id)),parsed.data.staffIds,memberIds))
            fail("운영진 명단이나 자동 체크 설정이 변경됐습니다. 참석자를 다시 확인하세요.");
          if(slotId){
            const [saved]=await tx.$queryRaw<{war:boolean}[]>`SELECT EXISTS(SELECT 1 FROM "AttendanceWarSlot" WHERE "slotId"=${slotId}) AS war`;
            if(saved.war!==!!war)fail("예약된 출석 구분을 다시 확인하세요.");
          }
        }
        if (recording) {
          const validMembers = await tx.$queryRaw<
            { id: number }[]
          >`SELECT id FROM "Member" WHERE "guildId"=${guildId} AND id=ANY(${memberIds}::int[]) ORDER BY id FOR UPDATE`;
          if (shift) {
            const existing = await tx.$queryRaw<
              { id: number }[]
            >`SELECT a.id FROM "AttendanceCalendar" a JOIN "AttendanceSessionMember" p ON a."sessionId"=p."sessionId" WHERE a.day=${day} AND a.time=${time} AND a.id<>${slotId ?? 0} AND p."memberId"=ANY(${memberIds}::int[]) LIMIT 1`;
            if (existing.length) fail("같은 날짜에 이미 " + time + "한 인원이 있습니다.");
          }
          if (validMembers.length !== memberIds.length)
            fail("해당 군에 속하지 않은 인원이 있습니다. 명단을 새로고침하세요.", 400);
        }
        if (!slotId && (action === "plan" || action === "register")) {
          const inserted =
            await tx.$executeRaw`INSERT INTO "AttendanceSlot"(day,time,"guildId","categoryId","weekId") VALUES (${day},${time},${guildId},${categoryId},${weekId}) ON CONFLICT DO NOTHING`;
          if (!inserted)
            fail("같은 날짜·시간·군·카테고리가 이미 있습니다. 달력에서 기존 일정을 확인하세요.");
        }
        const [slot] = await tx.$queryRaw<
          Slot[]
        >`SELECT * FROM "AttendanceSlot" WHERE day=${day} AND time=${time} AND "guildId"=${guildId} AND "categoryId"=${categoryId} FOR UPDATE`;
        if (
          !slot ||
          slot.weekId !== weekId ||
          (slotId && (slot.id !== slotId || slot.version !== version)) ||
          (!slotId && action !== "register" && action !== "plan") ||
          (slotId && action === "plan") ||
          Boolean(slot.sessionId) !== (action === "edit" || action === "reopen" || action === "retime")
        )
          fail("이미 처리됐거나 변경된 일정입니다. 달력을 새로고침하세요.");
        const [event] = await tx.$queryRaw<{bonus:number|null;credited:boolean}[]>`
          SELECT bonus, EXISTS(SELECT 1 FROM "AttendanceBonusCredit" WHERE "sessionId"=${slot.sessionId}::int) AS credited FROM "AttendanceEvent" WHERE "slotId"=${slot.id}`;
        if (action === "retime" && clock) {
          const actor = await tx.member.findUnique({where:{id:me.memberId},select:{role:true,guildId:true}});
          if (!actor || !(hasAdminAccess(actor.role) || (actor.role==="COMMANDER" && actor.guildId===guildId)))
            fail("본인 소속 군의 시간만 변경할 수 있습니다.",403);
          if (shift) {
            await tx.$executeRaw`INSERT INTO "AttendanceEvent" ("slotId",clock) VALUES (${slot.id},${clock})
              ON CONFLICT ("slotId") DO UPDATE SET clock=EXCLUDED.clock`;
          } else {
            const clash = await tx.$queryRaw`SELECT id FROM "AttendanceCalendar" WHERE day=${day} AND time=${clock}
              AND "guildId"=${guildId} AND "categoryId"=${categoryId} AND id<>${slot.id} LIMIT 1` as {id:number}[];
            if (clash.length) fail("같은 시각에 이미 등록된 출석이 있습니다.");
            await tx.$executeRaw`UPDATE "AttendanceSession" SET time=${clock} WHERE id=${slot.sessionId}`;
          }
          await tx.$executeRaw`UPDATE "AttendanceSlot" SET time=${shift ? time : clock},version=version+1 WHERE id=${slot.id}`;
          await tx.activityLog.create({data:{actorId:me.memberId,actorName:me.name,action:"출석 시간 수정",
            detail:`${day} · 일정 ${slot.id} · ${clock}`}});
          return;
        }
        if (slotId && recording && (event?.bonus ?? null) !== (bonus ?? null)) {
          if (!event?.bonus || !bonus || (action==="edit" && !event.credited))
            fail("특별점수 설정이 달라졌습니다. 다시 확인하세요.");
          await tx.$executeRaw`UPDATE "AttendanceEvent" SET bonus=${bonus}::int WHERE "slotId"=${slot.id}`;
        }
        if ((!slotId && bonus) || (shift && clock && (!slotId || action==="register")))
          await tx.$executeRaw`INSERT INTO "AttendanceEvent" ("slotId",clock,bonus)
            VALUES (${slot.id},${shift ? clock : null},${bonus ?? null}::int)
            ON CONFLICT ("slotId") DO UPDATE SET clock=EXCLUDED.clock`;
        if (!slotId && parsed.data.war) await tx.$executeRaw`INSERT INTO "AttendanceWarSlot" ("slotId") VALUES (${slot.id})`;
        if (action === "cancel") {
          await tx.$executeRaw`DELETE FROM "AttendanceSlot" WHERE id=${slot.id}`;
        } else if (action !== "plan") {
          const old = slot.sessionId
            ? await tx.attendanceSession.findUniqueOrThrow({
                where: { id: slot.sessionId },
                include: { members: true },
              })
            : null;
          // Credits add points directly, never category counts.
          if (!(slotId ? event?.bonus : bonus)) {
          const diffs = new Map<number, number>();
          for (const m of old?.members ?? []) diffs.set(m.memberId, -old!.plays);
          if (recording) for (const id of memberIds) diffs.set(id, (diffs.get(id) ?? 0) + delta);
          const minus = [...diffs].filter(([, n]) => n < 0);
          const plus = [...diffs].filter(([, n]) => n > 0);
          if (minus.length) {
            const changed =
              await tx.$executeRaw`UPDATE "AttendanceRecord" r SET count=r.count+d.n FROM unnest(${minus.map((x) => x[0])}::int[],${minus.map((x) => x[1])}::int[]) AS d(id,n) WHERE r."weekId"=${weekId} AND r."categoryId"=${categoryId} AND r."memberId"=d.id AND r.count+d.n>=0`;
            if (changed !== minus.length)
              fail("누적 횟수와 기록이 달라 중단했습니다. 누적 현황을 확인하세요.");
          }
          if (plus.length)
            await tx.$executeRaw`INSERT INTO "AttendanceRecord" ("weekId","categoryId","memberId",count)
          SELECT ${weekId},${categoryId},d.id,d.n FROM unnest(${plus.map((x) => x[0])}::int[],${plus.map((x) => x[1])}::int[]) AS d(id,n)
          ON CONFLICT ("weekId","memberId","categoryId") DO UPDATE SET count="AttendanceRecord".count+EXCLUDED.count`;
          }
          let sessionId: number | null = null;
          if (recording) {
            const members = { createMany: { data: memberIds.map((memberId) => ({ memberId })) } };
            const info = { plays: delta, actorName: me.name, time };
            const session = old
              ? await tx.attendanceSession.update({
                  where: { id: old.id },
                  data: { ...info, members: { deleteMany: {}, ...members } },
                })
              : await tx.attendanceSession.create({
                  data: { weekId, guildId, categoryId, ...info, members },
                });
            sessionId = session.id;
            if (!old) createdId = session.id;
            if (!old && bonus) await tx.$executeRaw`
              INSERT INTO "AttendanceBonusCredit" ("sessionId") VALUES (${session.id})`;
            if (!old && parsed.data.title) await tx.$executeRaw`
              INSERT INTO "AttendanceTitle" ("sessionId", title) VALUES (${session.id}, ${parsed.data.title})`;
          } else if (old) await tx.attendanceSession.delete({ where: { id: old.id } });
          await tx.$executeRaw`UPDATE "AttendanceSlot" SET "sessionId"=${sessionId}::int, version=version+1 WHERE id=${slot.id}`;
        }
        await tx.activityLog.create({
          data: {
            actorId: me.memberId,
            actorName: me.name,
            action: {
              retime: "출석 시간 수정",
              register: "출석 등록",
              plan: "출석 일정 추가",
              edit: "출석 세션 수정",
              cancel: "출석 일정 취소",
              reopen: "출석 세션 삭제",
            }[action],
            detail: `${day} ${time} · 주차 ${weekId} · 일정 ${slot.id} · ${memberIds.length}명`,
          },
        });
        return createdId;
      },
      { timeout: 20000 },
    );
    return NextResponse.json({ ok: true, registeredId });
  } catch (e) {
    return error(e);
  }
}
