import { NextRequest, NextResponse } from "next/server";
import { readSessions } from "@/lib/attendance-read";
import { requireUser, AuthError } from "@/lib/guard";

export const dynamic = "force-dynamic";

// 특정 주차의 출석 등록 세션 목록 (최신순) — 조회는 로그인한 길드원 전체
export async function GET(req: NextRequest) {
  try {
    await requireUser();
  } catch (e) {
    if (e instanceof AuthError)
      return NextResponse.json({ message: e.message }, { status: e.status });
    throw e;
  }
  const weekId = Number(req.nextUrl.searchParams.get("weekId"));
  if (!Number.isInteger(weekId)) {
    return NextResponse.json({ sessions: [] });
  }

  const { sessions, roster, categories } = await readSessions(weekId);
  return NextResponse.json({ categories, roster, sessions });
}
