"use client";
import ScrollGrid from "../ScrollGrid";

import { useMemo, useState } from "react";

export interface HallRow {
  id: number;
  name: string;
  guildId: number | null;
  guildOrder: number | null;
  total: number | null;
  skill1: boolean;
  skill2: boolean;
  pvpKills: number;
  bossKills: Record<string, boolean>;
  attendanceRate: number | null;
}
export interface BossCol {
  id: number;
  name: string;
}
export interface GuildCol {
  id: number;
  order: number;
  name: string;
}

type SortKey = "name" | "clear" | "pvp" | "total" | "attendanceRate";

// 쟁탈전 업적 달성 기준(킬)
const PVP_GOAL = 500;

function rateColor(pct: number) {
  if (pct >= 50) return "#36d39a";
  if (pct >= 25) return "#f3b63c";
  if (pct >= 15) return "#f0932b";
  return "#ff5d6c";
}

function cloneRow(r: HallRow): HallRow {
  return { ...r, bossKills: { ...r.bossKills } };
}

export default function HallClient({
  rows,
  bosses,
  guilds,
  isManager = false,
}: {
  rows: HallRow[];
  bosses: BossCol[];
  guilds: GuildCol[];
  isManager?: boolean;
}) {
  const [data, setData] = useState<HallRow[]>(() => rows.map(cloneRow));
  const [original, setOriginal] = useState<HallRow[]>(() => rows.map(cloneRow));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const total = data.length;
  const bossCount = bosses.length;

  function flash(t: string) {
    setMsg(t);
    window.setTimeout(() => setMsg(""), 2500);
  }

  function toggleBoss(id: number, bossId: number) {
    setData((d) =>
      d.map((r) =>
        r.id === id
          ? { ...r, bossKills: { ...r.bossKills, [bossId]: !r.bossKills[bossId] } }
          : r
      )
    );
  }
  function toggleSkill(id: number, key: "skill1" | "skill2") {
    setData((d) => d.map((r) => (r.id === id ? { ...r, [key]: !r[key] } : r)));
  }
  function setPvp(id: number, v: number) {
    setData((d) =>
      d.map((r) => (r.id === id ? { ...r, pvpKills: Math.max(0, v | 0) } : r))
    );
  }

  const origMap = useMemo(() => new Map(original.map((r) => [r.id, r])), [original]);
  const dirtyIds = useMemo(() => {
    if (!isManager) return [];
    return data
      .filter((r) => {
        const o = origMap.get(r.id);
        if (!o) return false;
        return (
          o.skill1 !== r.skill1 ||
          o.skill2 !== r.skill2 ||
          o.pvpKills !== r.pvpKills ||
          bosses.some((b) => !!o.bossKills[b.id] !== !!r.bossKills[b.id])
        );
      })
      .map((r) => r.id);
  }, [data, origMap, bosses, isManager]);

  async function saveAll() {
    if (dirtyIds.length === 0) {
      flash("변경된 내용이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      for (const id of dirtyIds) {
        const r = data.find((x) => x.id === id)!;
        const res = await fetch(`/api/members/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            skill1: r.skill1,
            skill2: r.skill2,
            pvpKills: r.pvpKills,
            bossKills: r.bossKills,
          }),
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(`${r.name}: ${d.message ?? "저장 실패"}`);
        }
      }
      setOriginal(data.map(cloneRow));
      flash(`${dirtyIds.length}명 저장 완료`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "저장 중 오류");
    } finally {
      setBusy(false);
    }
  }

  // 행별 클리어 수
  const clearOf = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of data)
      m.set(r.id, bosses.reduce((s, b) => s + (r.bossKills[b.id] ? 1 : 0), 0));
    return m;
  }, [data, bosses]);

  // KPI 집계
  const kpi = useMemo(() => {
    const allClear = bossCount > 0 ? data.filter((r) => (clearOf.get(r.id) ?? 0) === bossCount) : [];
    const zeroClear = data.filter((r) => (clearOf.get(r.id) ?? 0) === 0).length;
    const hasInc = data.filter((r) => (clearOf.get(r.id) ?? 0) < bossCount).length;
    const s1 = data.filter((r) => r.skill1).length;
    const s2 = data.filter((r) => r.skill2).length;
    // 쟁탈전 업적(500킬) 완료자 수 + 미완료 중 500킬에 가장 근접한 3명
    const pvpDone = data.filter((r) => r.pvpKills >= PVP_GOAL).length;
    const pvpNear = data
      .filter((r) => r.pvpKills < PVP_GOAL)
      .sort((a, b) => b.pvpKills - a.pvpKills)
      .slice(0, 3);
    const perBoss = bosses
      .map((b) => {
        const cnt = data.filter((r) => r.bossKills[b.id]).length;
        return { ...b, cnt, pct: total > 0 ? Math.round((cnt / total) * 100) : 0 };
      })
      .sort((a, b) => b.cnt - a.cnt);
    const hardest = perBoss.length ? perBoss[perBoss.length - 1] : null;
    return { allClear, zeroClear, hasInc, s1, s2, pvpDone, pvpNear, perBoss, hardest };
  }, [data, bosses, bossCount, total, clearOf]);

  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

  const attRank = useMemo(
    () => data.filter(r => r.attendanceRate !== null).sort((a, b) => (b.attendanceRate ?? 0) - (a.attendanceRate ?? 0)).slice(0, 5),
    [data]
  );

  // 매트릭스 필터/정렬
  const [section,setSection]=useState("boss");
  const [guildFilter, setGuildFilter] = useState<number | "all">("all");
  const [incOnly, setIncOnly] = useState(false);
  const [search, setSearch] = useState("");
  // 기본 정렬: 투력(3대 총합) 내림차순
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: isManager ? "total" : "name",
    dir: isManager ? -1 : 1,
  });

  const matrix = useMemo(() => {
    let list = data.slice();
    if (guildFilter !== "all") list = list.filter((r) => r.guildId === guildFilter);
    if (incOnly) list = list.filter((r) => (clearOf.get(r.id) ?? 0) < bossCount);
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((r) => r.name.toLowerCase().includes(q));
    const val = (r: HallRow) =>
      sort.key === "name"
        ? r.name
        : sort.key === "pvp"
          ? r.pvpKills
          : sort.key === "total"
            ? r.total ?? 0
            : sort.key === "attendanceRate" ? r.attendanceRate ?? 0 : clearOf.get(r.id) ?? 0;
    list.sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      if (va < vb) return -1 * sort.dir;
      if (va > vb) return 1 * sort.dir;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [data, guildFilter, incOnly, search, sort, clearOf, bossCount]);

  const guildName = (order: number | null) => (order != null ? `${order}군` : "-");
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === "total" || key === "attendanceRate" ? -1 : 1 }));
  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === 1 ? "▲" : "▼") : "↕");

  return (
    <section>
      {/* KPI 1행 */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          accent="#36d39a"
          label={`올클리어 (${bossCount}/${bossCount})`}
          icon="M20 6L9 17l-5-5"
          value={`${kpi.allClear.length}`}
          unit="명"
          foot={kpi.allClear.map((r) => r.name).join(" · ") || "해당 없음"}
        />
        <Kpi
          accent="#ff5d6c"
          label="미클리어 보유"
          icon="M12 2a10 10 0 100 20 10 10 0 000-20zM12 8v4M12 16h.01"
          value={`${kpi.hasInc}`}
          unit="명"
          foot={`1종 이상 미클리어 · 0클리어 ${kpi.zeroClear}명`}
        />
        <Kpi
          accent="#f3b63c"
          label="최난도 보스"
          icon="M12 2l2.9 6.3L22 9.2l-5 4.9 1.2 7L12 17.8 5.8 21 7 14.1l-5-4.9 7.1-.9z"
          value={kpi.hardest ? kpi.hardest.name : "-"}
          valueSize={kpi.hardest ? 18 : 22}
          foot={kpi.hardest ? `${kpi.hardest.cnt}명 클리어 (${kpi.hardest.pct}%)` : "보스 없음"}
        />
      </div>

      {/* KPI 2행 */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          accent="#5a93ff"
          label="스킬 1전스 보유"
          icon="M13 2L3 14h7l-1 8 10-12h-7z"
          value={`${kpi.s1}`}
          unit="명"
          foot={`전체의 ${pct(kpi.s1)}% · 미보유 ${total - kpi.s1}명`}
        />
        <Kpi
          accent="#9b8cff"
          label="스킬 2전스 보유"
          icon="M13 2L3 14h7l-1 8 10-12h-7z"
          value={`${kpi.s2}`}
          unit="명"
          foot={`전체의 ${pct(kpi.s2)}% · 미보유 ${total - kpi.s2}명`}
        />
        <NearGoalKpi
          accent="#f3b63c"
          rows={kpi.pvpNear}
          done={kpi.pvpDone}
        />
      </div>

      {/* 보스별 클리어율 */}
      {bossCount > 0 && (
        <div className="vc-card mb-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold">보스별 클리어율</h2>
            <span className="text-xs text-neutral-400">전체 {total}명 기준</span>
          </div>
          <div>
            {kpi.perBoss.map((b) => (
              <div key={b.id} className="flex items-center gap-3 py-1.5">
                <span className="w-[96px] shrink-0 truncate text-[13px] text-neutral-400">
                  {b.name}
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${b.pct}%`, background: rateColor(b.pct) }}
                  />
                </div>
                <span className="vc-num w-[78px] shrink-0 text-right text-[13px] font-semibold">
                  {b.pct}%{" "}
                  <span className="font-medium text-neutral-400">{b.cnt}명</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 보스 클리어 매트릭스 */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-extrabold">
          길드원별 보스 클리어 현황{" "}
          <span className="text-[12.5px] font-semibold text-neutral-400">
            {isManager ? "· ✓/✕ 클릭해 수정 후 저장" : "· 미클리어(✕) 체크용"}
          </span>
        </h2>
        {isManager && (
          <div className="flex items-center gap-2">
            {msg && <span className="text-xs font-semibold text-emerald-500">{msg}</span>}
            <button
              onClick={saveAll}
              disabled={busy || dirtyIds.length === 0}
              className="vc-btn vc-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              저장{dirtyIds.length > 0 ? ` (${dirtyIds.length})` : ""}
            </button>
          </div>
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Pill active={guildFilter === "all"} onClick={() => setGuildFilter("all")}>
            전체 {data.length}명
          </Pill>
          {guilds.map((g) => (
            <Pill
              key={g.id}
              active={guildFilter === g.id}
              onClick={() => setGuildFilter(g.id)}
            >
              {g.order}군
            </Pill>
          ))}
          <Pill active={incOnly} onClick={() => setIncOnly((v) => !v)}>
            미클리어만
          </Pill>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="캐릭명 검색"
          className="ml-auto w-44 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
        />
        <span className="vc-num text-xs text-neutral-400">{matrix.length}명</span>
      </div>

      {isManager && (
        <p className="mb-2 text-xs text-neutral-400">
          3대 투력은 공격력·방어력·명중의 합계입니다. 출석률은 전체 주차 중 출석한 주차의 비율입니다.
        </p>
      )}
      <div className="hall-sections" role="group" aria-label="표에 표시할 항목">
        {Object.entries({boss:"보스",stats:"기록",all:"전체 열"}).map(([k,label])=>
          <button type="button" key={k} aria-pressed={section===k} onClick={()=>setSection(k)}>{label}</button>)}
      </div>
      <ScrollGrid key={section} className={"vc-grid-scroll vc-name-grid vc-hall-grid show-"+section}>
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
              <Th onClick={() => toggleSort("name")} align="left">
                캐릭명 <Ar>{arrow("name")}</Ar>
              </Th>
              <th className="px-3 py-2.5 text-left font-semibold">소속</th>
              {isManager && (["total", "attendanceRate"] as const).map(key => (
                <th key={key} scope="col" className="whitespace-nowrap px-2 text-right"
                  aria-sort={sort.key !== key ? "none" : sort.dir === 1 ? "ascending" : "descending"}>
                  <button type="button" className="min-h-11 font-semibold" onClick={() => toggleSort(key)}>
                    {key === "total" ? "3대 투력" : "출석률"}<Ar>{arrow(key)}</Ar>
                  </button>
                </th>
              ))}
              {bosses.map((b) => (
                <th
                  key={b.id}
                  data-boss="" className="px-2 py-2.5 text-center text-[12px] font-semibold"
                >
                  {b.name}
                </th>
              ))}
              <Th onClick={() => toggleSort("clear")} align="right">
                클리어 <Ar>{arrow("clear")}</Ar>
              </Th>
              <th className="border-l border-neutral-200 px-2 py-2.5 text-center font-semibold">
                1전스
              </th>
              <th className="px-2 py-2.5 text-center font-semibold">2전스</th>
              <Th onClick={() => toggleSort("pvp")} align="right">
                쟁탈전 <Ar>{arrow("pvp")}</Ar>
              </Th>
            </tr>
          </thead>
          <tbody>
            {matrix.map((r) => {
              const c = clearOf.get(r.id) ?? 0;
              return (
                <tr key={r.id} className="border-b border-neutral-50">
                  <td className="px-3 py-2 font-semibold">{r.name}</td>
                  <td className="px-3 py-2 text-neutral-400">{guildName(r.guildOrder)}</td>
                  {isManager && <>
                    <td className="vc-num whitespace-nowrap px-2 py-2 text-right">{r.total?.toLocaleString("ko-KR") ?? "—"}</td>
                    <td className="vc-num whitespace-nowrap px-2 py-2 text-right">{r.attendanceRate == null ? "—" : (r.attendanceRate * 100).toFixed(2) + "%"}</td>
                  </>}
                  {bosses.map((b) => (
                    <td data-boss="" key={b.id} className="px-2 py-2 text-center">
                      <Chk
                        on={!!r.bossKills[b.id]}
                        editable={isManager}
                        onClick={() => toggleBoss(r.id, b.id)}
                      />
                    </td>
                  ))}
                  <td
                    className={`vc-num px-3 py-2 text-right font-bold ${
                      c === bossCount ? "text-emerald-600" : "text-red-500"
                    }`}
                  >
                    {c}/{bossCount}
                  </td>
                  <td className="border-l border-neutral-100 px-2 py-2 text-center">
                    <Chk
                      on={r.skill1}
                      editable={isManager}
                      onClick={() => toggleSkill(r.id, "skill1")}
                    />
                  </td>
                  <td className="px-2 py-2 text-center">
                    <Chk
                      on={r.skill2}
                      editable={isManager}
                      onClick={() => toggleSkill(r.id, "skill2")}
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isManager ? (
                      <input
                        type="number"
                        min={0}
                        value={r.pvpKills}
                        onChange={(e) => setPvp(r.id, Number(e.target.value))}
                        className="vc-num w-20 rounded-md border border-neutral-300 px-2 py-1 text-right text-sm focus:border-sky-400 focus:outline-none"
                      />
                    ) : (
                      <span className="vc-num text-neutral-500">
                        {r.pvpKills.toLocaleString()}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {matrix.length === 0 && (
              <tr>
                <td
                  colSpan={6 + bosses.length + (isManager ? 2 : 0)}
                  className="py-8 text-center text-neutral-400"
                >
                  해당하는 길드원이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollGrid>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-4 px-1">
        <span className="flex items-center gap-1.5 text-xs text-neutral-400">
          <Chk on /> 클리어
        </span>
        <span className="flex items-center gap-1.5 text-xs text-neutral-400">
          <Chk on={false} /> 미클리어
        </span>
        <span className="text-xs text-neutral-400">
          {isManager ? "기본 3대 투력순" : "기본 캐릭명순"} · 화살표가 있는 열 제목을 누르면 정렬됩니다.
        </span>
      </div>

      {isManager && attRank.length > 0 && (
      <div className="grid gap-4">
        <RankCard
          accent="#36d39a"
          title="출석률 랭킹"
          rows={attRank.map((r) => ({
            name: r.name,
            value: `${((r.attendanceRate ?? 0) * 100).toFixed(2)}%`,
          }))}
        />
      </div>
      )}
    </section>
  );
}

/* ---- 소품 컴포넌트 ---- */

function Kpi({
  accent,
  label,
  icon,
  value,
  unit,
  foot,
  valueSize = 22,
}: {
  accent: string;
  label: string;
  icon: string;
  value: string;
  unit?: string;
  foot?: string;
  valueSize?: number;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-white px-[18px] pb-4 pt-[18px]">
      <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: accent }} />
      <div className="flex items-start justify-between">
        <span className="text-xs font-semibold text-neutral-500">{label}</span>
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px]"
          style={{ background: `${accent}24`, color: accent }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <path d={icon} />
          </svg>
        </span>
      </div>
      <p
        className="vc-num mt-2.5 font-bold leading-none"
        style={{ fontSize: valueSize }}
      >
        {value}
        {unit && <span className="ml-0.5 text-sm text-neutral-400">{unit}</span>}
      </p>
      {foot && <p className="mt-2 whitespace-normal [overflow-wrap:anywhere] text-[13px] leading-relaxed text-neutral-400">{foot}</p>}
    </div>
  );
}

function NearGoalKpi({
  accent,
  rows,
  done,
}: {
  accent: string;
  rows: HallRow[];
  done: number;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-white px-[18px] pb-4 pt-[18px]">
      <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: accent }} />
      <div className="flex items-start justify-between">
        <span className="text-xs font-semibold text-neutral-500">
          쟁탈전 업적 임박 ({PVP_GOAL}킬)
        </span>
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px]"
          style={{ background: `${accent}24`, color: accent }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <path d="M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18M4 22h16M10 14.66V17M14 14.66V17M6 2h12v7a6 6 0 01-12 0z" />
          </svg>
        </span>
      </div>
      <div className="mt-2.5 space-y-1">
        {rows.map((r, i) => (
          <div key={r.id} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className="vc-num grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md text-[12px] font-bold"
                style={{ background: `${accent}22`, color: accent }}
              >
                {i + 1}
              </span>
              <span className="truncate text-sm font-semibold">{r.name}</span>
            </span>
            <span className="vc-num shrink-0 text-sm font-bold text-neutral-700">
              {r.pvpKills.toLocaleString()}
              <span className="ml-0.5 text-[12px] font-medium text-neutral-400">킬</span>
            </span>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="py-1 text-[12px] text-neutral-400">대상 없음</p>
        )}
      </div>
      <p className="mt-2 text-[12px] text-neutral-400">
        {PVP_GOAL}킬 달성 {done}명 · 500킬 근접 순
      </p>
    </div>
  );
}

function Chk({
  on,
  editable = false,
  onClick,
}: {
  on: boolean;
  editable?: boolean;
  onClick?: () => void;
}) {
  const style = on
    ? { background: "rgba(54,211,154,.16)", color: "#36d39a" }
    : { background: "rgba(255,93,108,.14)", color: "#ff5d6c" };
  const cls =
    "inline-grid h-[18px] w-[18px] place-items-center rounded-md text-[12px] font-bold";
  if (editable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${cls} transition hover:opacity-70`}
        style={style}
        title={on ? "클리어 (클릭 시 해제)" : "미클리어 (클릭 시 클리어)"}
      >
        {on ? "✓" : "✕"}
      </button>
    );
  }
  return (
    <span className={cls} style={style}>
      {on ? "✓" : "✕"}
    </span>
  );
}

function Th({
  children,
  onClick,
  align = "left",
}: {
  children: React.ReactNode;
  onClick: () => void;
  align?: "left" | "right";
}) {
  return (
    <th
      onClick={onClick}
      className={`cursor-pointer select-none px-3 py-2.5 font-semibold hover:text-neutral-300 ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

function Ar({ children }: { children: React.ReactNode }) {
  return <span className="ml-0.5 text-[12px] text-neutral-500">{children}</span>;
}

function Pill({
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

function RankCard({
  accent,
  title,
  rows,
}: {
  accent: string;
  title: string;
  rows: { name: string; value: string }[];
}) {
  const medal = ["#f3b63c", "#c6ccd8", "#e0935a"];
  return (
    <div className="vc-card">
      <div className="mb-1 flex items-center gap-2">
        <span
          className="grid h-7 w-7 place-items-center rounded-lg"
          style={{ background: `${accent}24`, color: accent }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4">
            <path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z" />
          </svg>
        </span>
        <h2 className="text-[15px] font-extrabold">{title}</h2>
        <span className="ml-auto text-xs text-neutral-400">TOP 5</span>
      </div>
      <div>
        {rows.map((r, i) => (
          <div
            key={i}
            className="flex items-center gap-3 border-b border-neutral-100 py-2 last:border-0"
          >
            <span
              className="vc-num grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold"
              style={
                i < 3
                  ? { background: `${medal[i]}2e`, color: medal[i] }
                  : { background: "#242a3a", color: "#aab2c6" }
              }
            >
              {i + 1}
            </span>
            <span className="flex-1 truncate text-sm font-medium">{r.name}</span>
            <span className="vc-num text-sm font-bold text-neutral-700">{r.value}</span>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="py-4 text-center text-sm text-neutral-400">데이터 없음</p>
        )}
      </div>
    </div>
  );
}
