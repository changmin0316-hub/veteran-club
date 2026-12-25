import { readBatch, select } from "@/lib/menu-read";
import ItemClient, { type ItemRow } from "./ItemClient";
import { requireManagerPage } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function ItemPage() {
  await requireManagerPage();
  const [items, [summary]] = await readBatch(
    select<ItemRow>`SELECT id, name, rarity, category, "basePrice" FROM "Item" ORDER BY name LIMIT 100`,
    select<{ total: number }>`SELECT count(*)::int AS total FROM "Item"`,
  );
  const total = summary.total;

  const rows: ItemRow[] = items.map((i) => ({
    id: i.id,
    name: i.name,
    rarity: i.rarity,
    category: i.category,
    basePrice: i.basePrice,
  }));

  return <ItemClient initialRows={rows} total={total} />;
}
