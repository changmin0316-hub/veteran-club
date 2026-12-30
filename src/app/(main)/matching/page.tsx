import initial from "@/lib/abyss-initial.json";
import NoticeBoard from "./NoticeBoard";
import { prisma } from "@/lib/db";
import { readRows } from "@/lib/menu-read";
import { requireUserPage } from "@/lib/page-guard";
import MatchingClient, { type MatchGuildRow } from "./MatchingClient";

export const dynamic = "force-dynamic";

export default async function MatchingPage() {
  const me = await requireUserPage();
  const isManager = me.role === "ADMIN" || me.role === "COMMANDER";

  const rows = await readRows<MatchGuildRow>`
    SELECT id, server, faction, name, side, grade FROM "MatchGuild"
    ORDER BY server, grade DESC, name`;

  const notices=await prisma.$queryRaw<{data:{two:string[],url:string}}[]>`SELECT data FROM "AbyssNotice" ORDER BY day DESC LIMIT 52`;
  const [state]=await prisma.$queryRaw<{checked:Date|null,error:boolean}[]>`SELECT checked,error FROM "AbyssState" WHERE id=1`;
  return (
    <section className="grid grid-cols-1 gap-5">
      {/* 주단위 매칭 보드 (분석) */}
      <div>
        <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-700">
          레이븐2 한국 리전 어비스 2~5층 주단위 매칭 보드입니다. (층별 매칭 · 아군 브리핑 · 길드별 일정 · 로테이션 분석)
        </div>
        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
          <p className="flex flex-wrap items-center justify-between gap-x-2 px-3 py-2 text-[13px] text-neutral-500 md:hidden">
            보드 안에서 위아래로 스크롤하세요.
            {isManager && <a className="py-3 underline" href="#match-list">서버별 길드 보기 ↓</a>}
          </p>
          <NoticeBoard rows={JSON.stringify(rows)} notices={notices.length?notices.map(n=>n.data):initial} lastCheck={state.checked?.getTime()??0} admin={me.role==="ADMIN"} checked={state.checked?.toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})??""} error={state.error}/>
        </div>
      </div>

      {/* 서버/길드 수기 등록·관리 (운영진·관리자 전용) */}
      {isManager && (
        <div>
          <h2 id="match-list" className="scroll-mt-20 mb-2 text-sm font-bold text-neutral-700">서버별 길드 등록 · 관리</h2>
          <MatchingClient initial={rows} canApply={me.role === "ADMIN"} />
        </div>
      )}
    </section>
  );
}
