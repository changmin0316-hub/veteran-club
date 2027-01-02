import { hasAdminAccess } from "@/lib/access";
import { readBatch, weeksQuery, categoriesQuery, guildsQuery, bossesQuery } from "@/lib/menu-read";
import ConfigClient from "./ConfigClient";
import { requireManagerPage } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function ConfigPage() {
  const me = await requireManagerPage();
  const [weeks, categories, guilds, bosses] = await readBatch(
    weeksQuery, categoriesQuery, guildsQuery, bossesQuery,
  );

  return (
    <ConfigClient
      isAdmin={hasAdminAccess(me?.role)}
      initialWeeks={weeks.map((w) => ({
        id: w.id,
        number: w.number,
        name: w.name ?? `${w.number}주차`,
      }))}
      initialCategories={categories.map((c) => ({
        id: c.id,
        name: c.name,
        weight: c.weight,
        sortOrder: c.sortOrder,
      }))}
      initialGuilds={guilds.map((g) => ({
        id: g.id,
        order: g.order,
        name: g.name,
      }))}
      initialBosses={bosses.map((b) => ({
        id: b.id,
        name: b.name,
        sortOrder: b.sortOrder,
      }))}
    />
  );
}
