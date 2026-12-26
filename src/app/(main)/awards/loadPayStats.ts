"use server";

import { requireAdminPage } from "@/lib/page-guard";
import { prisma } from "@/lib/db";
import { computeSettlement } from "@/lib/settlement";
import type { PayStat } from "./AwardsClient";

export async function loadPayStats(): Promise<PayStat[]> {
  await requireAdminPage();
  const [weeks, guilds] = await Promise.all([
    prisma.week.findMany({ orderBy: { number: "desc" } }),
    prisma.guild.findMany({ orderBy: { order: "asc" } }),
  ]);

  // 주차별 분배금 집계 (길드원별 합계)
  // 분배금 정산(다이아)·제외비율은 군(1/2/3군)별로 개별 적용되므로,
  // 정산 페이지와 동일하게 (주차 × 군) 단위로 계산해 합산한다.
  const pairs = weeks.flatMap((w) => guilds.map((g) => ({ w, g })));
  const settlements = await Promise.all(
    pairs.map(({ w, g }) => computeSettlement(w.id, g.id))
  );
  const payMap = new Map<
    number,
    {
      name: string;
      guildId: number | null;
      total: number;
      weeks: { label: string; share: number }[];
    }
  >();
  pairs.forEach(({ w }, i) => {
    const res = settlements[i];
    if (!res) return;
    const label = w.name ?? `${w.number}주차`;
    for (const r of res.rows) {
      if (r.share <= 0) continue;
      if (!payMap.has(r.memberId))
        payMap.set(r.memberId, {
          name: r.name,
          guildId: r.guildId,
          total: 0,
          weeks: [],
        });
      const e = payMap.get(r.memberId)!;
      e.total += r.share;
      e.weeks.push({ label, share: r.share });
    }
  });
  const payStats: PayStat[] = [...payMap.entries()]
    .map(([memberId, v]) => ({ memberId, ...v }))
    .sort((a, b) => b.total - a.total);

  return payStats;
}
