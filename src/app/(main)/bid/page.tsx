import { bidPage } from "@/lib/bid-page";
import { requireUserPage } from "@/lib/page-guard";
import BidClient from "../BidClient";

export const dynamic = "force-dynamic";

export default async function ItemRequestPage() {
  const me = await requireUserPage();
  const page = await bidPage(me.memberId);
  if (!page) {
    return (
      <section>
        <h2 className="mb-3 text-base font-bold">진행중인 이벤트</h2>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 text-sm text-neutral-500">
          진행중인 이벤트가 없습니다.
        </div>
      </section>
    );
  }

  return <BidClient events={page.events} initialView={page.view} />;
}
