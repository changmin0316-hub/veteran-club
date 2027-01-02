import { hasAdminAccess } from "@/lib/access";
import { readBatch, select, guildsQuery } from "@/lib/menu-read";
import { requireUserPage } from "@/lib/page-guard";
import AwardsClient, {
  type Award,
  type GuildOpt,
  type DonationRow,
  type PayoutRow,
  type MemberOpt,
} from "./AwardsClient";

export const dynamic = "force-dynamic";

export default async function AwardsPage() {
  const me = await requireUserPage();
  // 낙찰 통계 수정(기부/지급 등록·삭제)은 관리자(ADMIN)만 가능
  const isManager = hasAdminAccess(me.role);

  const [awards, guilds, donationRows, payoutRows, members] = await readBatch(
    select<Award>`
      SELECT x.id AS "eventItemId",i.name AS "itemName",i.category,
        e.name AS "eventName",to_char(e."createdAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "eventDate",
        e."weekId",coalesce(w.name,w.number::text || '주차') AS "weekLabel",
        m.name AS "winnerName",m."guildId" AS "winnerGuildId"
      FROM "EventItem" x JOIN "Item" i ON i.id=x."itemId"
      JOIN "Event" e ON e.id=x."eventId" JOIN "Member" m ON m.id=x."winnerId"
      LEFT JOIN "Week" w ON w.id=e."weekId" ORDER BY x.id DESC`,
    guildsQuery,
    select<DonationRow>`
      SELECT d.id,d."itemName",d.occasion,d."memberId",m.name AS "memberName",m."guildId",d.quantity
      FROM "Donation" d JOIN "Member" m ON m.id=d."memberId" ORDER BY d.id DESC`,
    select<PayoutRow>`
      SELECT p.id,p."itemName",p.occasion,p."memberId",m.name AS "memberName",m."guildId",p.quantity
      FROM "Payout" p JOIN "Member" m ON m.id=p."memberId" ORDER BY p.id DESC`,
    select<MemberOpt>`SELECT id, name, "guildId" FROM "Member" ORDER BY role DESC, name`,
  );

  const guildOpts: GuildOpt[] = guilds.map((g) => ({
    id: g.id,
    order: g.order,
    name: g.name,
  }));

  const memberOpts: MemberOpt[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    guildId: m.guildId,
  }));

  return (
    <AwardsClient
      awards={awards}
      guilds={guildOpts}
      donations={donationRows}
      payouts={payoutRows}
      members={memberOpts}
      isManager={isManager}
    />
  );
}
