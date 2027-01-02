import { hasAdminAccess } from "@/lib/access";
import initial from "@/lib/abyss-initial.json";
import NoticeBoard from "./NoticeBoard";
import { prisma } from "@/lib/db";
import { readRows } from "@/lib/menu-read";
import { requireUserPage } from "@/lib/page-guard";
import MatchingClient, { type MatchGuildRow } from "./MatchingClient";

export const dynamic = "force-dynamic";

export default async function MatchingPage() {
  const me = await requireUserPage();
  const isManager = hasAdminAccess(me.role) || me.role === "COMMANDER";

  const rows = await readRows<MatchGuildRow>`
    SELECT id, server, faction, name, side, grade FROM "MatchGuild"
    ORDER BY server, grade DESC, name`;

  const notices=await prisma.$queryRaw<{data:{two:string[],url:string}}[]>`SELECT data FROM "AbyssNotice" ORDER BY day DESC LIMIT 52`;
  const [state]=await prisma.$queryRaw<{checked:Date|null,error:boolean}[]>`SELECT checked,error FROM "AbyssState" WHERE id=1`;
  return (
    <section className="grid grid-cols-1 gap-5">
      {/* 주단위 매칭 보드 (분석) */}
      <div>
        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
          <NoticeBoard manager={isManager} rows={JSON.stringify(rows)} notices={notices.length?notices.map(n=>n.data):initial} admin={hasAdminAccess(me.role)} checked={state.checked?.toISOString()??""} error={state.error}/>
        </div>
      </div>

      {/* 서버/길드 수기 등록·관리 (운영진·관리자 전용) */}
      {isManager && (
        <div>
          <h2 id="match-list" className="scroll-mt-20 mb-2 text-sm font-bold text-neutral-700">서버별 길드 등록 · 관리</h2>
          <MatchingClient initial={rows} canApply={hasAdminAccess(me.role)} />
        </div>
      )}
    </section>
  );
}
