import { prisma } from "@/lib/db";
import { bidPage } from "@/lib/bid-page";
import { requireUserPage } from "@/lib/page-guard";
import BidClient from "../BidClient";

export const dynamic = "force-dynamic";

export default async function ItemRequestPage() {
  const me = await requireUserPage();
  const page = await bidPage(me.memberId);
  if (!page) {
    const member=await prisma.member.findUnique({where:{id:me.memberId},select:{guild:{select:{order:true}}}});
    return (
      <section>
        <h2 className="mb-3 text-base font-bold">진행중인 이벤트</h2>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 text-sm text-neutral-500">
          {member?.guild ? member.guild.order+"군에서 신청할 수 있는 진행 중인 이벤트가 없습니다." : "현재 신청할 수 있는 이벤트가 없습니다. 소속 군을 확인하세요."}
        </div>
      </section>
    );
  }

  return <BidClient events={page.events} initialView={page.view} />;
}
