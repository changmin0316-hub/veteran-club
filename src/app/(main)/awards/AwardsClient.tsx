"use client";
import CompactRow from "../CompactRow";
import ScrollGrid from "../ScrollGrid";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { compareKorean, koreanDate } from "@/lib/korean-display";
import { loadPayStats } from "./loadPayStats";

// 회차/날짜(1차·2차·3차 등)별 색상 구분 팔레트 (같은 값은 항상 같은 색)
const OCCASION_PALETTE = [
  "bg-sky-500/15 text-sky-300 ring-sky-500/40",
  "bg-amber-500/15 text-amber-300 ring-amber-500/40",
  "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40",
  "bg-violet-500/15 text-violet-300 ring-violet-500/40",
  "bg-rose-500/15 text-rose-300 ring-rose-500/40",
  "bg-cyan-500/15 text-cyan-300 ring-cyan-500/40",
  "bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-500/40",
  "bg-lime-500/15 text-lime-300 ring-lime-500/40",
];
function occasionClass(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return OCCASION_PALETTE[h % OCCASION_PALETTE.length];
}

export interface Award {
  eventItemId: number;
  itemName: string;
  category: string;
  eventName: string;
  eventDate: string;
  weekId: number | null;
  weekLabel: string | null;
  winnerName: string;
  winnerGuildId: number | null;
}
export interface GuildOpt {
  id: number;
  order: number;
  name: string;
}
export interface PayStat {
  memberId: number;
  name: string;
  guildId: number | null;
  total: number;
  weeks: { label: string; share: number }[];
}
export interface DonationRow {
  id: number;
  itemName: string;
  occasion: string | null;
  memberId: number;
  memberName: string;
  guildId: number | null;
  quantity: number;
}
export type PayoutRow = DonationRow;
export interface MemberOpt {
  id: number;
  name: string;
  guildId: number | null;
}

export default function AwardsClient({
  awards,
  guilds,
  donations,
  payouts,
  members,
  isManager = false,
}: {
  awards: Award[];
  guilds: GuildOpt[];
  donations: DonationRow[];
  payouts: PayoutRow[];
  members: MemberOpt[];
  isManager?: boolean;
}) {
  const router = useRouter();
  // Large tables otherwise arrive twice: as HTML and as React props.
  // Render every row in the browser from the same response, without an extra fetch.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const showRows = mounted || awards.length <= 150;
  const [view, setView] = useState<"items" | "pay" | "gift">("items");
  const [payStats, setPayStats] = useState<PayStat[]>([]);
  const [payState, setPayState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  async function openPay() {
    if (!isManager) return;
    setView("pay");
    if (payState === "loading" || payState === "ready") return;
    setPayState("loading");
    try {
      setPayStats(await loadPayStats());
      setPayState("ready");
    } catch {
      setPayState("error");
    }
  }
  const [guildId, setGuildId] = useState<number | "all">("all");
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");

  // 길드기부 입력
  const [dItem, setDItem] = useState("");
  const [dOccasion, setDOccasion] = useState("");
  const [dMember, setDMember] = useState<number | "">("");
  const [dQty, setDQty] = useState("");
  const [dBusy, setDBusy] = useState(false);
  const [dErr, setDErr] = useState("");

  async function addDonation() {
    setDErr("");
    const qty = Number(dQty);
    if (!dItem.trim()) return setDErr("아이템명을 입력하세요.");
    if (!dMember) return setDErr("길드원을 선택하세요.");
    if (!Number.isInteger(qty) || qty <= 0) return setDErr("수량을 확인하세요.");
    setDBusy(true);
    try {
      const res = await fetch("/api/donations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: dItem.trim(),
          occasion: dOccasion.trim() || undefined,
          memberId: dMember,
          quantity: qty,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDErr(data?.message ?? "등록에 실패했습니다.");
        return;
      }
      setDQty("");
      router.refresh();
    } finally {
      setDBusy(false);
    }
  }

  async function removeDonation(id: number) {
    const res = await fetch(`/api/donations/${id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  // 길드기부 필터 (소속/검색)
  const donateFiltered = useMemo(() => {
    const q = search.trim();
    return donations.filter(
      (d) =>
        (guildId === "all" || d.guildId === guildId) &&
        (!q ||
          d.memberName.includes(q) ||
          d.itemName.includes(q) ||
          (d.occasion ?? "").includes(q))
    );
  }, [donations, guildId, search]);

  // 아이템별 그룹
  const donateByItem = useMemo(() => {
    const map = new Map<string, { total: number; rows: DonationRow[] }>();
    for (const d of donateFiltered) {
      if (!map.has(d.itemName)) map.set(d.itemName, { total: 0, rows: [] });
      const e = map.get(d.itemName)!;
      e.total += d.quantity;
      e.rows.push(d);
    }
    return [...map.entries()]
      .map(([itemName, v]) => ({
        itemName,
        total: v.total,
        rows: [...v.rows].sort((a, b) => b.quantity - a.quantity),
      }))
      .sort((a, b) => b.total - a.total || compareKorean(a.itemName, b.itemName));
  }, [donateFiltered]);

  const donateTotal = useMemo(
    () => donateFiltered.reduce((s, d) => s + d.quantity, 0),
    [donateFiltered]
  );

  // 지급 입력
  const [pItem, setPItem] = useState("");
  const [pOccasion, setPOccasion] = useState("");
  const [pMember, setPMember] = useState<number | "">("");
  const [pQty, setPQty] = useState("");
  const [pBusy, setPBusy] = useState(false);
  const [pErr, setPErr] = useState("");

  async function addPayout() {
    setPErr("");
    const qty = Number(pQty);
    if (!pItem.trim()) return setPErr("아이템명을 입력하세요.");
    if (!pMember) return setPErr("길드원을 선택하세요.");
    if (!Number.isInteger(qty) || qty <= 0) return setPErr("수량을 확인하세요.");
    setPBusy(true);
    try {
      const res = await fetch("/api/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: pItem.trim(),
          occasion: pOccasion.trim() || undefined,
          memberId: pMember,
          quantity: qty,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPErr(data?.message ?? "등록에 실패했습니다.");
        return;
      }
      setPQty("");
      router.refresh();
    } finally {
      setPBusy(false);
    }
  }

  async function removePayout(id: number) {
    const res = await fetch(`/api/payouts/${id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  const payoutFiltered = useMemo(() => {
    const q = search.trim();
    return payouts.filter(
      (d) =>
        (guildId === "all" || d.guildId === guildId) &&
        (!q || d.memberName.includes(q) || d.itemName.includes(q))
    );
  }, [payouts, guildId, search]);

  const payoutByItem = useMemo(() => {
    const map = new Map<string, { total: number; rows: PayoutRow[] }>();
    for (const d of payoutFiltered) {
      if (!map.has(d.itemName)) map.set(d.itemName, { total: 0, rows: [] });
      const e = map.get(d.itemName)!;
      e.total += d.quantity;
      e.rows.push(d);
    }
    return [...map.entries()]
      .map(([itemName, v]) => ({
        itemName,
        total: v.total,
        rows: [...v.rows].sort((a, b) => b.quantity - a.quantity),
      }))
      .sort((a, b) => b.total - a.total || compareKorean(a.itemName, b.itemName));
  }, [payoutFiltered]);

  // 아이템명별 고정 색상 맵 (총수량 많은 순으로 팔레트 순환 → 인접 아이템은 서로 다른 색)
  const itemColor = useMemo(() => {
    const totals = new Map<string, number>();
    for (const d of donations)
      totals.set(d.itemName, (totals.get(d.itemName) ?? 0) + d.quantity);
    for (const d of payouts)
      totals.set(d.itemName, (totals.get(d.itemName) ?? 0) + d.quantity);
    const ordered = [...totals.entries()].sort(
      (a, b) => b[1] - a[1] || compareKorean(a[0], b[0])
    );
    const map = new Map<string, string>();
    ordered.forEach(([name], i) =>
      map.set(name, OCCASION_PALETTE[i % OCCASION_PALETTE.length])
    );
    return map;
  }, [donations, payouts]);
  const itemCls = (name: string) =>
    itemColor.get(name) ?? occasionClass(name);

  const payoutTotal = useMemo(
    () => payoutFiltered.reduce((s, d) => s + d.quantity, 0),
    [payoutFiltered]
  );

  // 기부 + 지급 통합 길드원별 통계 (아이템별 총 수량만)
  const giftByMember = useMemo(() => {
    type Row = {
      memberId: number;
      name: string;
      guildId: number | null;
      donate: Map<string, number>;
      payout: Map<string, number>;
      order: number; // 정렬용 기부 합계(기부 기준 나열), 표시는 안 함
    };
    const map = new Map<number, Row>();
    const ensure = (d: DonationRow) => {
      if (!map.has(d.memberId))
        map.set(d.memberId, {
          memberId: d.memberId,
          name: d.memberName,
          guildId: d.guildId,
          donate: new Map(),
          payout: new Map(),
          order: 0,
        });
      return map.get(d.memberId)!;
    };
    // 전역 아이템 순서(총수량 많은 순 → 가나다): 모든 길드원에서 동일 순서로 표시
    const gdTotals = new Map<string, number>();
    const gpTotals = new Map<string, number>();
    for (const d of donateFiltered) {
      const r = ensure(d);
      r.donate.set(d.itemName, (r.donate.get(d.itemName) ?? 0) + d.quantity);
      r.order += d.quantity;
      gdTotals.set(d.itemName, (gdTotals.get(d.itemName) ?? 0) + d.quantity);
    }
    for (const d of payoutFiltered) {
      const r = ensure(d);
      r.payout.set(d.itemName, (r.payout.get(d.itemName) ?? 0) + d.quantity);
      gpTotals.set(d.itemName, (gpTotals.get(d.itemName) ?? 0) + d.quantity);
    }
    const orderOf = (totals: Map<string, number>) => {
      const idx = new Map<string, number>();
      [...totals.entries()]
        .sort((a, b) => b[1] - a[1] || compareKorean(a[0], b[0]))
        .forEach(([name], i) => idx.set(name, i));
      return idx;
    };
    const dOrder = orderOf(gdTotals);
    const pOrder = orderOf(gpTotals);
    const toItems = (m: Map<string, number>, order: Map<string, number>) =>
      [...m.entries()]
        .map(([itemName, qty]) => ({ itemName, qty }))
        .sort(
          (a, b) =>
            (order.get(a.itemName) ?? 999) - (order.get(b.itemName) ?? 999)
        );
    return [...map.values()]
      .map((r) => ({
        memberId: r.memberId,
        name: r.name,
        guildId: r.guildId,
        donate: toItems(r.donate, dOrder),
        payout: toItems(r.payout, pOrder),
        order: r.order,
      }))
      .sort((a, b) => b.order - a.order);
  }, [donateFiltered, payoutFiltered]);

  const payFiltered = useMemo(() => {
    const q = search.trim();
    return payStats.filter(
      (p) =>
        (guildId === "all" || p.guildId === guildId) &&
        (!q || p.name.includes(q))
    );
  }, [payStats, guildId, search]);
  const payTotal = useMemo(
    () => payFiltered.reduce((s, p) => s + p.total, 0),
    [payFiltered]
  );

  const categories = useMemo(
    () => Array.from(new Set(awards.map((a) => a.category))).sort(),
    [awards]
  );

  const filtered = useMemo(() => {
    if (!showRows) return [];
    const q = search.trim();
    return awards.filter(
      (a) =>
        (guildId === "all" || a.winnerGuildId === guildId) &&
        (category === "all" || a.category === category) &&
        (!q || a.winnerName.includes(q) || a.itemName.includes(q))
    );
  }, [awards, guildId, category, search, showRows]);

  // 주차별 그룹 (최근 주차 먼저). 주차 미연동 이벤트는 이벤트명으로 묶음.
  const byWeek = useMemo(() => {
    type Grp = {
      key: string;
      label: string;
      latest: number; // 정렬용(최근 일시)
      items: (Award & { timestamp: number; day: string })[];
    };
    const map = new Map<string, Grp>();
    const dates = new Map<string, { timestamp: number; day: string }>();
    for (const a of filtered) {
      const key = a.weekId != null ? `w:${a.weekId}` : `e:${a.eventName}`;
      const label = a.weekLabel ?? a.eventName;
      let date = dates.get(a.eventDate);
      if (!date) {
        date = { timestamp: Date.parse(a.eventDate), day: koreanDate(a.eventDate) };
        dates.set(a.eventDate, date);
      }
      const t = date.timestamp;
      if (!map.has(key)) map.set(key, { key, label, latest: t, items: [] });
      const g = map.get(key)!;
      g.items.push({ ...a, ...date });
      if (t > g.latest) g.latest = t;
    }
    // 그룹 내부: 이벤트(최근순) → 카테고리 → 아이템명
    for (const g of map.values()) {
      g.items.sort(
        (a, b) =>
          b.timestamp - a.timestamp ||
          compareKorean(a.category, b.category) ||
          compareKorean(a.itemName, b.itemName)
      );
    }
    return [...map.values()].sort((a, b) => b.latest - a.latest);
  }, [filtered]);

  const guildName = (gid: number | null) =>
    guilds.find((g) => g.id === gid)?.name ?? "미지정";

  return (
    <section>
      {/* 뷰 전환 */}
      <div className="subbar-sticky mb-3 flex gap-1.5">
        <Tab active={view === "items"} onClick={() => setView("items")}>
          낙찰 아이템
        </Tab>
        {isManager && (
          <Tab active={view === "pay"} onClick={openPay}>
            분배금 통계
          </Tab>
        )}
        <Tab active={view === "gift"} onClick={() => setView("gift")}>
          기부/지급 통계
        </Tab>
      </div>

      {/* 요약 (분배금/기부·지급 탭만 — 낙찰 아이템은 주차별 대시보드로 대체) */}
      {view === "pay" && payState !== "ready" ? (
        payState === "error" ? (
          <p role="alert">분배금 통계를 불러오지 못했습니다. <button onClick={openPay}>다시 시도</button></p>
        ) : <p role="status">분배금 통계를 불러오는 중입니다.</p>
      ) : view === "pay" ? (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Card label="총 분배금" value={`${payTotal.toLocaleString()}원`} tone="sky" />
          <Card label="수령 인원" value={`${payFiltered.length}명`} />
          <Card
            label="1인 평균"
            value={`${(payFiltered.length ? Math.round(payTotal / payFiltered.length) : 0).toLocaleString()}원`}
          />
          <Card
            label="최다 수령"
            value={payFiltered[0]?.name ?? "-"}
            sub={payFiltered[0] ? `${payFiltered[0].total.toLocaleString()}원` : undefined}
            tone="amber"
          />
        </div>
      ) : view === "gift" ? (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Card label="📥 총 기부 수량" value={`${donateTotal.toLocaleString()}개`} tone="sky" />
          <Card label="📥 기부 품목" value={`${donateByItem.length}종`} tone="sky" />
          <Card label="📤 총 지급 수량" value={`${payoutTotal.toLocaleString()}개`} tone="emerald" />
          <Card label="📤 지급 품목" value={`${payoutByItem.length}종`} tone="emerald" />
        </div>
      ) : null}

      {/* 필터 */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Tab active={guildId === "all"} onClick={() => setGuildId("all")}>
            전체
          </Tab>
          {guilds.map((g) => (
            <Tab key={g.id} active={guildId === g.id} onClick={() => setGuildId(g.id)}>
              {g.order}군
            </Tab>
          ))}
        </div>
        {view === "items" && (
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded border border-neutral-300 px-2.5 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
          >
            <option value="all">전체 카테고리</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="캐릭명·아이템 검색"
          className="ml-auto w-44 rounded border border-neutral-300 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
        />
      </div>

      {/* 분배금 통계 */}
      {view === "pay" && payState === "ready" &&
        (payFiltered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-white py-10 text-center text-sm text-neutral-400">
            분배금 내역이 없습니다.
          </div>
        ) : (
          <ScrollGrid className="vc-grid-scroll vc-payout-grid">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
                  <th className="px-3 py-2.5 text-left font-semibold">길드원</th>
                  <th className="px-3 py-2.5 text-left font-semibold">소속</th>
                  <th className="px-3 py-2.5 text-right font-semibold">총 분배금</th>
                  <th className="px-3 py-2.5 text-left font-semibold">주차별 내역</th>
                </tr>
              </thead>
              <tbody>
                {payFiltered.map((p) => (
                  <tr key={p.memberId} className="border-b border-neutral-50">
                    <td className="px-3 py-2 font-medium">{p.name}</td>
                    <td className="px-3 py-2 text-neutral-500">
                      {guildName(p.guildId)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-sky-700">
                      {p.total.toLocaleString()}원
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {p.weeks.map((w, i) => (
                          <span
                            key={i}
                            className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600"
                          >
                            {w.label} {w.share.toLocaleString()}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollGrid>
        ))}

      {/* 주차별 낙찰 현황 (대시보드) */}
      {view === "items" &&
        (!showRows ? (
          <div role="status" className="py-8 text-center">낙찰 내역을 표시하는 중입니다.</div>
        ) : byWeek.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-white py-10 text-center text-sm text-neutral-400">
            낙찰 내역이 없습니다.
          </div>
        ) : (
          <div className="grid gap-3">
            {byWeek.map((g) => {
              // 군별 낙찰 수 (헤더 요약용)
              const perGuild = guilds
                .map((gd) => ({
                  order: gd.order,
                  count: g.items.filter((a) => a.winnerGuildId === gd.id).length,
                }))
                .filter((x) => x.count > 0);
              return (
                <div
                  key={g.key}
                  className="min-w-0 overflow-hidden vc-tablewrap"
                >
                  <div className="flex flex-wrap items-center gap-2 border-l-4 border-amber-400 bg-neutral-50 px-4 py-2.5">
                    <span className="text-sm font-bold text-neutral-800">
                      {g.label}
                    </span>
                    {perGuild.map((x) => (
                      <span
                        key={x.order}
                        className="rounded bg-neutral-200/60 px-1.5 py-0.5 text-[12px] font-medium text-neutral-600"
                      >
                        {x.order}군 {x.count}
                      </span>
                    ))}
                    <span className="vc-num ml-auto rounded bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                      낙찰 {g.items.length}건
                    </span>
                  </div>
                  <ScrollGrid className="vc-grid-scroll mobile-records vc-name-grid">
                  <table className="w-full min-w-[680px] table-fixed text-sm [overflow-wrap:anywhere]">
                    <colgroup>
                      <col /><col className="w-[16%]" /><col className="w-[18%]" />
                      <col className="w-[15%]" /><col className="w-44" />
                    </colgroup>
                    <thead>
                      <tr className="border-b border-neutral-100 bg-neutral-50/50 text-neutral-500">
                        <th className="px-3 py-1.5 text-left font-medium">아이템</th>
                        <th className="px-3 py-1.5 text-left font-medium">카테고리</th>
                        <th className="px-3 py-1.5 text-left font-medium">낙찰자</th>
                        <th className="px-3 py-1.5 text-left font-medium">소속</th>
                        <th className="px-3 py-1.5 text-right font-medium">일시</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.items.map((a) => (
                        <CompactRow columns={5} name={a.itemName} meta={a.day} label="낙찰자" value={a.winnerName}
                          key={a.eventItemId}
                          className="border-t border-neutral-50 hover:bg-neutral-50"
                        >
                          <td data-label="아이템" className="px-3 py-1.5 font-medium">{a.itemName}</td>
                          <td data-label="카테고리" className="px-3 py-1.5">
                            <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                              {a.category}
                            </span>
                          </td>
                          <td data-label="낙찰자" className="px-3 py-1.5 font-medium text-amber-700">
                            {a.winnerName}
                          </td>
                          <td data-label="소속" className="px-3 py-1.5 text-neutral-500">
                            {guildName(a.winnerGuildId)}
                          </td>
                          <td data-label="일시" className="vc-num px-3 py-1.5 text-right text-xs text-neutral-400">
                            {a.day}
                          </td>
                        </CompactRow>
                      ))}
                    </tbody>
                  </table>
                  </ScrollGrid>
                </div>
              );
            })}
          </div>
        ))}

      {/* 기부/지급 통계 (통합) */}
      {view === "gift" && (
        <div className="grid gap-4">
          {/* 기부 입력 폼 */}
          {isManager && (
          <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-4">
            <p className="mb-2 text-sm font-semibold text-sky-700">기부 등록</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[150px]">
                <label className="mb-1 block text-xs text-neutral-500">아이템명</label>
                <input
                  value={dItem}
                  onChange={(e) => setDItem(e.target.value)}
                  placeholder="예) 고룡의 핏줄"
                  className="w-full rounded border border-neutral-300 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="w-28">
                <label className="mb-1 block text-xs text-neutral-500">날짜/회차</label>
                <input
                  value={dOccasion}
                  onChange={(e) => setDOccasion(e.target.value)}
                  placeholder="예) 10월3일 · 1차"
                  className="w-full rounded border border-neutral-300 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="min-w-[130px]">
                <label className="mb-1 block text-xs text-neutral-500">캐릭명</label>
                <select
                  value={dMember}
                  onChange={(e) => setDMember(e.target.value ? Number(e.target.value) : "")}
                  className="w-full rounded border border-neutral-300 px-2.5 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
                >
                  <option value="">선택</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-24">
                <label className="mb-1 block text-xs text-neutral-500">수량(개)</label>
                <input
                  type="number"
                  min={1}
                  value={dQty}
                  onChange={(e) => setDQty(e.target.value)}
                  placeholder="10"
                  className="vc-num w-full rounded border border-neutral-300 px-3 py-1.5 text-sm tabular-nums focus:border-sky-400 focus:outline-none"
                />
              </div>
              <button
                onClick={addDonation}
                disabled={dBusy}
                className="rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
              >
                추가
              </button>
            </div>
            {dErr && <p className="mt-2 text-xs text-red-500">{dErr}</p>}
            <p className="mt-2 text-[12px] text-neutral-400">
              같은 아이템은 아이템명을 동일하게 입력하면 자동으로 묶여서 집계됩니다.
            </p>
          </div>
          )}

          {/* 아이템별 기부 내역 */}
          <div className="flex items-center gap-2">
            <span className="rounded bg-sky-500/15 px-2 py-0.5 text-xs font-bold text-sky-600 ring-1 ring-sky-500/40">
              📥 기부 내역
            </span>
            <span className="text-xs text-neutral-400">길드원 → 길드 (받은 것)</span>
          </div>
          {donateByItem.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-white py-10 text-center text-sm text-neutral-400">
              기부 내역이 없습니다.
            </div>
          ) : (
            <div className="grid gap-3">
              {donateByItem.map((it) => (
                <div
                  key={it.itemName}
                  className="rounded-lg border border-sky-200 bg-white p-4"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[12px] font-bold text-sky-600 ring-1 ring-sky-500/40">
                      기부
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-sm font-semibold ring-1 ${itemCls(it.itemName)}`}
                    >
                      {it.itemName}
                    </span>
                    <span className="ml-auto rounded bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-700">
                      총 {it.total.toLocaleString()}개
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {it.rows.map((r) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center gap-1.5 rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-700"
                      >
                        {r.occasion && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[12px] font-medium ring-1 ${occasionClass(r.occasion)}`}
                          >
                            {r.occasion}
                          </span>
                        )}
                        <span className="font-medium">{r.memberName}</span>
                        <span className="tabular-nums">{r.quantity.toLocaleString()}개</span>
                        {isManager && (
                        <button
                          onClick={() => removeDonation(r.id)}
                          className="text-neutral-400 hover:text-red-500"
                          title="삭제"
                        >
                          ×
                        </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 지급 입력 폼 */}
          {isManager && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
            <p className="mb-2 text-sm font-semibold text-emerald-700">지급 등록</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[150px]">
                <label className="mb-1 block text-xs text-neutral-500">아이템명</label>
                <input
                  value={pItem}
                  onChange={(e) => setPItem(e.target.value)}
                  placeholder="예) 고룡의 핏줄"
                  className="w-full rounded border border-neutral-300 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="w-28">
                <label className="mb-1 block text-xs text-neutral-500">날짜/회차</label>
                <input
                  value={pOccasion}
                  onChange={(e) => setPOccasion(e.target.value)}
                  placeholder="예) 10월3일 · 1차"
                  className="w-full rounded border border-neutral-300 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="min-w-[130px]">
                <label className="mb-1 block text-xs text-neutral-500">지급받은 길드원</label>
                <select
                  value={pMember}
                  onChange={(e) => setPMember(e.target.value ? Number(e.target.value) : "")}
                  className="w-full rounded border border-neutral-300 px-2.5 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
                >
                  <option value="">선택</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-24">
                <label className="mb-1 block text-xs text-neutral-500">수량(개)</label>
                <input
                  type="number"
                  min={1}
                  value={pQty}
                  onChange={(e) => setPQty(e.target.value)}
                  placeholder="10"
                  className="vc-num w-full rounded border border-neutral-300 px-3 py-1.5 text-sm tabular-nums focus:border-sky-400 focus:outline-none"
                />
              </div>
              <button
                onClick={addPayout}
                disabled={pBusy}
                className="rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
              >
                추가
              </button>
            </div>
            {pErr && <p className="mt-2 text-xs text-red-500">{pErr}</p>}
            <p className="mt-2 text-[12px] text-neutral-400">
              기부받은 아이템을 길드원에게 지급(분배)한 내역입니다. 같은 아이템명은 자동으로 묶여서 집계됩니다.
            </p>
          </div>
          )}

          {/* 아이템별 지급 내역 */}
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-600 ring-1 ring-emerald-500/40">
              📤 지급 내역
            </span>
            <span className="text-xs text-neutral-400">길드 → 길드원 (나눠준 것)</span>
          </div>
          {payoutByItem.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-white py-10 text-center text-sm text-neutral-400">
              지급 내역이 없습니다.
            </div>
          ) : (
            <div className="grid gap-3">
              {payoutByItem.map((it) => (
                <div
                  key={it.itemName}
                  className="rounded-lg border border-emerald-200 bg-white p-4"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[12px] font-bold text-emerald-600 ring-1 ring-emerald-500/40">
                      지급
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-sm font-semibold ring-1 ${itemCls(it.itemName)}`}
                    >
                      {it.itemName}
                    </span>
                    <span className="ml-auto rounded bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      총 {it.total.toLocaleString()}개
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {it.rows.map((r) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center gap-1.5 rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-700"
                      >
                        {r.occasion && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[12px] font-medium ring-1 ${occasionClass(r.occasion)}`}
                          >
                            {r.occasion}
                          </span>
                        )}
                        <span className="font-medium">{r.memberName}</span>
                        <span className="tabular-nums">{r.quantity.toLocaleString()}개</span>
                        {isManager && (
                        <button
                          onClick={() => removePayout(r.id)}
                          className="text-neutral-400 hover:text-red-500"
                          title="삭제"
                        >
                          ×
                        </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 전체 통계 (길드원별) - 기부/지급 통합, 아이템별 총 수량 */}
          {giftByMember.length > 0 && (
            <div className="overflow-hidden vc-tablewrap">
              <div className="border-b border-neutral-100 px-4 py-2.5 text-sm font-semibold text-neutral-700">
                전체 통계 (길드원별)
              </div>
              <ScrollGrid className="vc-grid-scroll mobile-records vc-gift-grid">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
                      <th className="px-3 py-2.5 text-left font-semibold">길드원</th>
                      <th className="px-3 py-2.5 text-left font-semibold">소속</th>
                      <th className="px-3 py-2.5 text-left font-semibold text-sky-700">
                        📥 기부 (아이템별)
                      </th>
                      <th className="border-l border-neutral-200 px-3 py-2.5 text-left font-semibold text-emerald-700">
                        📤 지급 (아이템별)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {giftByMember.map((m) => (
                      <CompactRow columns={4} name={m.name} meta={guildName(m.guildId)} label="기부 / 지급" value={m.donate.length+"종 / "+m.payout.length+"종"}
                        key={m.memberId}
                        className="border-b border-neutral-100 align-top"
                      >
                        <td data-label="길드원" className="px-3 py-2 font-semibold text-neutral-800">{m.name}</td>
                        <td data-label="소속" className="px-3 py-2 text-neutral-500">{guildName(m.guildId)}</td>
                        <td data-label="기부" className="bg-sky-500/5 px-3 py-2">
                          <ItemChips items={m.donate} colorOf={itemCls} />
                        </td>
                        <td data-label="지급" className="border-l border-neutral-200 bg-emerald-500/5 px-3 py-2">
                          <ItemChips items={m.payout} colorOf={itemCls} />
                        </td>
                      </CompactRow>
                    ))}
                  </tbody>
                </table>
              </ScrollGrid>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ItemChips({
  items,
  colorOf,
}: {
  items: { itemName: string; qty: number }[];
  colorOf?: (name: string) => string;
}) {
  if (items.length === 0)
    return <span className="text-xs text-neutral-300">-</span>;
  // 아이템명별 고정 색상 (colorOf 우선, 없으면 해시 팔레트)
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((it) => (
        <span
          key={it.itemName}
          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ring-1 ${
            colorOf ? colorOf(it.itemName) : occasionClass(it.itemName)
          }`}
        >
          <span>{it.itemName}</span>
          <span className="font-bold tabular-nums">{it.qty.toLocaleString()}개</span>
        </span>
      ))}
    </div>
  );
}

function Card({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "sky" | "amber" | "emerald";
}) {
  const cls =
    tone === "sky"
      ? "border-sky-200 bg-sky-50"
      : tone === "amber"
        ? "border-amber-200 bg-amber-50"
        : tone === "emerald"
          ? "border-emerald-200 bg-emerald-50"
          : "border-neutral-200 bg-white";
  return (
    <div className={`rounded-2xl border ${cls} px-4 py-3.5`}>
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-lg font-bold text-neutral-800">{value}</p>
      {sub && <p className="text-[12px] text-neutral-400">{sub}</p>}
    </div>
  );
}

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
        active
          ? "bg-[rgba(243,182,60,0.16)] text-[#ffd278]"
          : "bg-neutral-100 text-neutral-500 hover:bg-neutral-200",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
