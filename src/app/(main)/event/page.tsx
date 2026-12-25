import type { Event } from "@prisma/client";
import { readBatch, select, weeksQuery, guildsQuery } from "@/lib/menu-read";
import EventClient, {
  type EventRow,
  type WeekOpt,
  type GuildOpt,
} from "./EventClient";
import { requireAdminPage } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function EventPage() {
  await requireAdminPage();
  const [events, weeks, guilds] = await readBatch(
    select<Event & { itemCount: number }>`
      SELECT e.id, e.name, e.active, e."weekId", e."guildId", e."limitHigh", e."limitMid", e."limitLow",
             e."createdAt" AT TIME ZONE 'UTC' AS "createdAt",
             (SELECT count(*)::int FROM "EventItem" i WHERE i."eventId" = e.id) AS "itemCount"
      FROM "Event" e ORDER BY e."createdAt" DESC`,
    weeksQuery, guildsQuery,
  );

  const weekMap = new Map(weeks.map(w=>[w.id,w]));
  const guildMap = new Map(guilds.map(g=>[g.id,g]));
  const rows: EventRow[] = events.map((e) => ({
    id: e.id,
    name: e.name,
    active: e.active,
    weekId: e.weekId,
    weekName: e.weekId ? weekMap.get(e.weekId)?.name ?? `${weekMap.get(e.weekId)?.number}주차` : null,
    guildId: e.guildId,
    guildName: e.guildId ? guildMap.get(e.guildId)?.name ?? null : null,
    limitHigh: e.limitHigh,
    limitMid: e.limitMid,
    limitLow: e.limitLow,
    itemCount: e.itemCount,
    createdAt: e.createdAt.toISOString(),
  }));

  const weekOpts: WeekOpt[] = weeks.map((w) => ({
    id: w.id,
    label: w.name ?? `${w.number}주차`,
  }));

  const guildOpts: GuildOpt[] = guilds.map((g) => ({
    id: g.id,
    order: g.order,
    name: g.name,
  }));

  return <EventClient initialRows={rows} weeks={weekOpts} guilds={guildOpts} />;
}
