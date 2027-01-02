import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError, requireManager } from "@/lib/guard";
import { attendanceTitle } from "@/lib/attendance-title";

const schema = z.object({
  sessionId: z.number().int().positive().max(2147483647),
  title: attendanceTitle,
  previous: attendanceTitle,
}).strict();

export async function PATCH(req: Request) {
  try {
    const me = await requireManager();
    const input = schema.safeParse(await req.json().catch(() => null));
    if (!input.success) throw new AuthError("제목은 한 줄로 50자까지 입력해 주세요.", 400);
    const { sessionId, title, previous } = input.data;
    await prisma.$transaction(async (tx) => {
      const [week] = await tx.$queryRaw<{settled:boolean;id:number}[]>`
        SELECT id, settled FROM "Week" WHERE id=(
          SELECT "weekId" FROM "AttendanceSession" WHERE id=${sessionId}
        ) FOR SHARE`;
      if (!week || week.settled || (await tx.$queryRaw<{locked:boolean}[]>`SELECT guild_closed("weekId","guildId") AS locked FROM "AttendanceSession" WHERE id=${sessionId}`)[0]?.locked) throw new AuthError("삭제되었거나 마감된 출석입니다.", 409);
      const [session] = await tx.$queryRaw<{id:number}[]>`
        SELECT s.id FROM "AttendanceSession" s JOIN "Member" m ON m.id=${me.memberId}
        WHERE s.id=${sessionId} AND s."weekId"=${week.id}
          AND (m.role IN ('ADMIN','MASTER') OR (m.role='COMMANDER' AND m."guildId"=s."guildId"))
        FOR UPDATE OF s FOR SHARE OF m`;
      if (!session) throw new AuthError("제목을 수정할 권한이 없습니다.", 403);
      if((await tx.$queryRaw<{id:number}[]>`SELECT id FROM "AttendanceHistoryLink" WHERE id=${sessionId}`).length) throw new AuthError("과거 출석 수정에서 변경하세요.",409);
      const [row] = await tx.$queryRaw<{title:string}[]>`
        SELECT title FROM "AttendanceTitle" WHERE "sessionId"=${sessionId}`;
      if ((row?.title ?? "") !== previous)
        throw new AuthError("다른 사람이 제목을 변경했습니다. 새로고침 후 확인해 주세요.", 409);
      if (title === previous) return;
      if (title) await tx.$executeRaw`INSERT INTO "AttendanceTitle" ("sessionId", title)
        VALUES (${sessionId}, ${title}) ON CONFLICT ("sessionId") DO UPDATE SET title=EXCLUDED.title`;
      else await tx.$executeRaw`DELETE FROM "AttendanceTitle" WHERE "sessionId"=${sessionId}`;
      await tx.activityLog.create({data:{actorId:me.memberId,actorName:me.name,
        action:"출석 제목 수정",detail:`출석 ${sessionId} · ${title ? "제목 변경" : "제목 삭제"}`}});
    }, {timeout:15000});
    return NextResponse.json({title});
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({message:e.message},{status:e.status});
    return NextResponse.json({message:"저장 결과를 새로고침해서 확인해 주세요."},{status:500});
  }
}
