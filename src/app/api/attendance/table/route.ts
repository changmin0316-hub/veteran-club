import { NextRequest, NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/guard";
import { readAttendanceTable } from "@/lib/attendance-initial";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  let me;
  try {
    me = await requireUser();
  } catch (e) {
    if (e instanceof AuthError)
      return NextResponse.json({ message: e.message }, { status: e.status });
    throw e;
  }
  const params = req.nextUrl.searchParams;
  const weekId = Number(params.get("weekId"));
  const guildId = params.has("guildId") ? Number(params.get("guildId")) : null;
  const valid = (id: number) => Number.isInteger(id) && id > 0 && id <= 2147483647;
  if (!valid(weekId) || (guildId !== null && !valid(guildId)))
    return NextResponse.json({ message: "주차와 군을 확인하세요." }, { status: 400 });
  const result = await readAttendanceTable(me, weekId, guildId);
  if (!result)
    return NextResponse.json({ message: "주차를 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.json(result.data, { headers: { "Cache-Control": "private, no-store" } });
}
