import { readBatch, select, weeksQuery, guildsQuery, categoriesQuery, type MemberOption } from "@/lib/menu-read";
import AttendanceNewClient, {
  type Opt,
  type MemberOpt,
} from "./AttendanceNewClient";

export const dynamic = "force-dynamic";

export default async function AttendanceNewPage({
  searchParams,
}: {
  searchParams: Promise<{ squad?: string }>;
}) {
  const { squad } = await searchParams;

  const [weeks, guilds, categories, members] = await readBatch(
    weeksQuery, guildsQuery, categoriesQuery,
    select<MemberOption>`SELECT id, name, "guildId" FROM "Member" ORDER BY "guildId", name`,
  );

  return (
    <AttendanceNewClient
      weeks={weeks.map((w): Opt => ({ id: w.id, label: w.name ?? `${w.number}주차`, settled: w.settled }))}
      guilds={guilds.map((g) => ({ id: g.id, order: g.order, name: g.name }))}
      categories={categories.map(
        (c): Opt => ({ id: c.id, label: c.name, weight: c.weight })
      )}
      members={members.map(
        (m): MemberOpt => ({ id: m.id, name: m.name, guildId: m.guildId })
      )}
      defaultGuildId={squad ? Number(squad) : (guilds[0]?.id ?? null)}
    />
  );
}
