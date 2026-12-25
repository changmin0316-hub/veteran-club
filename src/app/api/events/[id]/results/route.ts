import { NextRequest, NextResponse } from "next/server";
import { eventResults } from "@/lib/event-results";
import { requireManager, AuthError } from "@/lib/guard";


export const dynamic = "force-dynamic";

// 이벤트 입찰 결과: 아이템별 신청자 목록 + 낙찰자
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireManager();
  } catch (e) {
    if (e instanceof AuthError)
      return NextResponse.json({ message: e.message }, { status: e.status });
    throw e;
  }

  const { id } = await params;
  const eventId = Number(id);

  if (!Number.isSafeInteger(eventId) || eventId < 1 || eventId > 2147483647)
    return NextResponse.json({message:"이벤트를 확인하세요."},{status:400});
  const result = await eventResults(eventId);
  return NextResponse.json({limits:result?.limits ?? {high:3,mid:2,low:1},items:result?.items ?? []});
}
