import { hasAdminAccess } from "@/lib/access";
import { eventResults } from "@/lib/event-results";
import { readBatch, select, guildsQuery, type MemberOption } from "@/lib/menu-read";
import { getCurrentUser } from "@/lib/session";
import RequestClient, {
  type EventOpt,
  type GuildOpt,
  type MemberOpt,
} from "./RequestClient";

export const dynamic = "force-dynamic";

export default async function RequestPage() {
  const me = await getCurrentUser();
  const isAdmin = hasAdminAccess(me?.role);

  const [[events, guilds, members], first] = await Promise.all([
    readBatch(
      select<EventOpt>`SELECT id, name, active FROM "Event" ORDER BY "createdAt" DESC, id DESC`,
      guildsQuery,
      select<MemberOption>`SELECT id, name, "guildId" FROM "Member" WHERE ${isAdmin} ORDER BY name`,
    ),
    isAdmin || me?.role === "COMMANDER" ? eventResults(null) : null,
  ]);

  return (
    <RequestClient
      initial={first}
      events={events.map((e): EventOpt => ({ id: e.id, name: e.name, active: e.active }))}
      guilds={guilds.map((g): GuildOpt => ({ id: g.id, order: g.order, name: g.name }))}
      members={members.map((m): MemberOpt => ({ id: m.id, name: m.name, guildId: m.guildId }))}
      isAdmin={isAdmin}
    />
  );
}
