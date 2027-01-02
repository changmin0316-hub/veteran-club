"use client";
import { hasAdminAccess } from "@/lib/access";
import {RoleName,useStaff} from "../RoleNames";
import {prepareVisible,prepareMatch} from './preview-cache';
import Preview from './Preview';
import ScrollGrid from "../ScrollGrid";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";


export type RoleValue = "ADMIN" | "MASTER" | "COMMANDER" | "MEMBER";

export interface MemberRow {
  id: number;
  name: string;
  job: string;
  role: RoleValue;
  guildId: number | null;
  attack: number;
  defense: number;
  accuracy: number;
  primal: string;
  myth1: string;
  myth2: string;
  myth3: string;
  skill1: boolean;
  skill2: boolean;
  pvpKills: number;
  itemCollection: number;
  bossKills: Record<string, boolean>;
}

export interface GuildOpt {
  id: number;
  order: number;
  name: string;
  count: number;
}

export interface BossOpt {
  id: number;
  name: string;
}

export interface StatDelta {
  attack: number;
  defense: number;
  accuracy: number;
  total: number;
  itemCollection: number;
}
// 전월 말일 기준선 (멤버별). 현재 입력값과 비교해 증감을 계산.
export interface BaselineStat {
  attack: number;
  defense: number;
  accuracy: number;
  itemCollection: number;
}
export type BaselineMap = Record<number, BaselineStat | undefined>;

const ROLE_LABEL: Record<RoleValue, string> = {
  MASTER: "마스터",
  ADMIN: "관리자",
  COMMANDER: "운영진",
  MEMBER: "길드원",
};
// 직책 정렬 순서 (높을수록 위)
const ROLE_RANK: Record<RoleValue, number> = { MASTER: 2, ADMIN: 2, COMMANDER: 1, MEMBER: 0 };
// 캐릭명 색상 (직책 구분)
const ROLE_NAME_CLS: Record<RoleValue, string> = {
  MASTER: "text-purple-300 font-bold",
  ADMIN: "text-amber-500 font-bold",
  COMMANDER: "text-emerald-500 font-bold",
  MEMBER: "",
};
// 직업 축약
const JOBS_ALL = [
  "엘리멘탈리스트",
  "디바인캐스터",
  "데스브링어",
  "건슬링어",
  "워로드",
  "뱅가드",
  "나이트레인저",
  "디스트로이어",
  "버서커",
  "어쌔신",
];
const JOB_SHORT: Record<string, string> = {
  엘리멘탈리스트: "엘리",
  디바인캐스터: "디바인",
  데스브링어: "데브",
  건슬링어: "건슬",
  워로드: "워로드",
  뱅가드: "뱅가드",
  나이트레인저: "나레",
  디스트로이어: "디트",
  버서커: "버서커",
  어쌔신: "어쌔신",
};
const shortJob = (j: string) => JOB_SHORT[j] ?? j;
// 군(소속) 색상 (order 기준 순환)
const GUILD_CLS = [
  "text-sky-400",
  "text-rose-400",
  "text-amber-400",
  "text-violet-400",
  "text-emerald-400",
];
const guildCls = (order?: number) =>
  order ? GUILD_CLS[(order - 1) % GUILD_CLS.length] : "text-neutral-500";

// KPI 미니바/도트 색 (리뉴얼 톤) — 직업 수만큼 순환
const JOB_COLORS = [
  "#f3b63c",
  "#5a93ff",
  "#9b8cff",
  "#36d39a",
  "#f06595",
  "#ff922b",
  "#22b8cf",
  "#c084fc",
  "#a3e635",
  "#fb7185",
  "#60a5fa",
  "#868e96",
];
const GUILD_DOT = ["#f3b63c", "#5a93ff", "#9b8cff"];
const guildDot = (order?: number) =>
  order ? GUILD_DOT[(order - 1) % GUILD_DOT.length] : "#5a6472";

// 캐릭명 표시는 VC+6글자(총 8글자)까지만, 이후는 … 로 축약(전체명은 title로)
const NAME_MAX = 8;
const shortName = (n: string) =>
  n.length > NAME_MAX ? n.slice(0, NAME_MAX) + "…" : n;

type SortKey =
  | "name"
  | "guild"
  | "attack"
  | "defense"
  | "accuracy"
  | "total"
  | "itemCollection";

export default function UsersClient({
  initialRows,
  guilds,
  baseline,
  attendanceRates = {},
  myRole,
}: {
  initialRows: MemberRow[];
  guilds: GuildOpt[];
  baseline: BaselineMap;
  attendanceRates?: Record<number, number>;
  myRole: RoleValue;
}) {
  const isAdmin = hasAdminAccess(myRole);
  const isManager = hasAdminAccess(myRole) || myRole === "COMMANDER";

  // 현재 입력값(행) vs 전월 말일 기준선 → 실시간 증감 계산.
  // 기준선이 없으면(이번 달 스냅샷 미생성) 현재값을 기준선으로 보아 ±0 처리.
  const rowDelta = useCallback((r: MemberRow): StatDelta => {
    const b = baseline[r.id] ?? {
      attack: r.attack,
      defense: r.defense,
      accuracy: r.accuracy,
      itemCollection: r.itemCollection,
    };
    return {
      attack: r.attack - b.attack,
      defense: r.defense - b.defense,
      accuracy: r.accuracy - b.accuracy,
      total:
        r.attack + r.defense + r.accuracy - (b.attack + b.defense + b.accuracy),
      itemCollection: r.itemCollection - b.itemCollection,
    };
  }, [baseline]);

  const [rows, setRows] = useState<MemberRow[]>(initialRows);
  const [original, setOriginal] = useState<Map<number, MemberRow>>(
    () => new Map(initialRows.map((r) => [r.id, { ...r }]))
  );
  const [activeGuild, setActiveGuild] = useState<number | "all">("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const staff=useStaff();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(
    null
  );

  // 목록의 소속/검색/정렬과 스크롤 위치를 세션에 기억 → 상세를 다녀와도
  // 초기화면이 아니라 보던 위치로 복원한다.
  const STORE_KEY = "vc_users_list_state";
  const tableRef = useRef<HTMLDivElement>(null);
  // 수백 개의 입력란을 HTML과 React 데이터 양쪽에 중복 전송하지 않는다.
  const [compact,setCompact]=useState(false);
  const searchInput=useRef<HTMLInputElement>(null);
  const [tableReady, setTableReady] = useState(false);
  useEffect(()=>{
    if(tableReady && isManager && tableRef.current)return prepareVisible(tableRef.current);
  },[tableReady,isManager,initialRows]);
  useEffect(()=>{
    const media=window.matchMedia("(max-width: 1440px)");
    const change=()=>setCompact(media.matches);
    change();
    media.addEventListener("change",change);
    return ()=>media.removeEventListener("change",change);
  },[]);
  const firstPersistRef = useRef(true);
  useEffect(() => {
    setTableReady(true);
    let saved: {
      guild?: number | "all";
      search?: string;
      sort?: { key: SortKey; dir: "asc" | "desc" } | null;
      scrollTop?: number;
      scrollLeft?: number;
    } = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}");
    } catch {}
    if (saved.guild !== undefined) setActiveGuild(saved.guild);
    if (saved.search !== undefined) setSearch(saved.search);
    if (saved.sort !== undefined) setSort(saved.sort);

    // 세로 스크롤은 표 컨테이너(.tbl-sticky, max-height 68vh) 안쪽에서 일어난다.
    // 상태 복원 렌더가 반영되고 나서 컨테이너 스크롤 위치를 복원(짧게 재시도).
    const top = saved.scrollTop ?? 0;
    const left = saved.scrollLeft ?? 0;
    let restoreTimer = 0;
    if (top > 2 || left > 2) {
      let tries = 0;
      const tryScroll = () => {
        const el = tableRef.current;
        if (el) {
          el.scrollTop = top;
          el.scrollLeft = left;
        }
        if (
          ++tries < 24 &&
          el &&
          (Math.abs(el.scrollTop - top) > 2 || Math.abs(el.scrollLeft - left) > 2)
        ) {
          restoreTimer = window.setTimeout(tryScroll, 32);
        }
      };
      requestAnimationFrame(tryScroll);
    }

    // 스크롤 위치 지속 저장(rAF throttle) — 컨테이너 기준
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = tableRef.current;
        if (!el) return;
        try {
          const cur = JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}");
          sessionStorage.setItem(
            STORE_KEY,
            JSON.stringify({
              ...cur,
              scrollTop: el.scrollTop,
              scrollLeft: el.scrollLeft,
            })
          );
        } catch {}
      });
    };
    const el = tableRef.current;
    el?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el?.removeEventListener("scroll", onScroll);
      if (restoreTimer) window.clearTimeout(restoreTimer);
    };
  }, []);

  // 소속/검색/정렬 변경 저장(최초 복원 렌더는 건너뜀)
  useEffect(() => {
    if (firstPersistRef.current) {
      firstPersistRef.current = false;
      return;
    }
    try {
      const cur = JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}");
      sessionStorage.setItem(
        STORE_KEY,
        JSON.stringify({ ...cur, guild: activeGuild, search, sort })
      );
    } catch {}
  }, [activeGuild, search, sort]);

  const visible = useMemo(() => {
    const q = search.trim();
    const filtered = rows.filter(
      (r) =>
        (!staff.only || r.role!=="MEMBER") && (activeGuild === "all" || r.guildId === activeGuild) &&
        (!q || r.name.includes(q) || (r.job ?? "").includes(q))
    );
    // 관리자/운영진은 항상 상단 (직책순). 그 안에서 정렬/이름순 적용
    const dir = sort ? (sort.dir === "asc" ? 1 : -1) : 1;
    const val = (r: MemberRow): string | number =>
      !sort
        ? r.name
        : sort.key === "name"
          ? r.name
          : sort.key === "guild"
            ? guilds.find((g) => g.id === r.guildId)?.order ?? 999
            : sort.key === "total"
              ? r.attack + r.defense + r.accuracy
              : r[sort.key];
    return [...filtered].sort((a, b) => {
      // 정렬 미선택(첫 화면)일 때만 관리자/운영진을 상단 고정
      if (!sort) {
        const rr = ROLE_RANK[b.role] - ROLE_RANK[a.role];
        if (rr !== 0) return rr;
      }
      const va = val(a);
      const vb = val(b);
      if (typeof va === "string" && typeof vb === "string")
        return va.localeCompare(vb) * dir;
      return ((va as number) - (vb as number)) * dir;
    });
  }, [rows, activeGuild, search, sort, guilds, staff.only]);
  const onlyMatch=isManager && search.trim().length>=2 && visible.length===1 ? visible[0].id : undefined;
  useEffect(()=>{
    if(tableReady && onlyMatch!==undefined && tableRef.current)
      return prepareMatch(tableRef.current,onlyMatch);
  },[tableReady,onlyMatch]);

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" }
    );
  }

  // 요약 집계
  const summary = useMemo(() => {
    // 선택한 군(전체/1군/2군/…)에 맞춰 집계
    const scoped =
      activeGuild === "all" ? rows : rows.filter((r) => r.guildId === activeGuild);
    const byRole = { MASTER: 0, ADMIN: 0, COMMANDER: 0, MEMBER: 0 } as Record<RoleValue, number>;
    let totalSum = 0;
    let deltaSum = 0;
    let attendSum = 0;
    for (const r of scoped) {
      byRole[r.role] = (byRole[r.role] ?? 0) + 1;
      totalSum += r.attack + r.defense + r.accuracy;
      deltaSum += rowDelta(r).total;
      attendSum += attendanceRates[r.id] ?? 0;
    }
    return {
      count: scoped.length,
      byRole,
      totalSum,
      avgTotal: scoped.length ? Math.round(totalSum / scoped.length) : 0,
      avgDelta: scoped.length ? Math.round(deltaSum / scoped.length) : 0,
      avgAttendance: scoped.length ? attendSum / scoped.length : 0,
    };
  }, [rows, activeGuild, attendanceRates, rowDelta]);

  // 직업 분포 — 선택한 군 기준, 약칭(표시명)으로 묶어 전체 클래스 표시 (KPI 미니바)
  const jobDist = useMemo(() => {
    const scoped =
      activeGuild === "all" ? rows : rows.filter((r) => r.guildId === activeGuild);
    const total = scoped.length || 1;
    const m = new Map<string, number>();
    for (const r of scoped) {
      const label = shortJob(r.job?.trim() || "미지정");
      m.set(label, (m.get(label) ?? 0) + 1);
    }
    return [...m.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .map((x, i) => ({
        ...x,
        pct: (x.count / total) * 100,
        color: JOB_COLORS[i % JOB_COLORS.length],
      }));
  }, [rows, activeGuild]);

  const dirtyIds = useMemo(() => {
    const ids: number[] = [];
    for (const r of rows) {
      const o = original.get(r.id);
      if (!o) continue;
      if (
        o.job !== r.job ||
        o.role !== r.role ||
        o.guildId !== r.guildId ||
        o.attack !== r.attack ||
        o.defense !== r.defense ||
        o.accuracy !== r.accuracy ||
        o.primal !== r.primal ||
        o.myth1 !== r.myth1 ||
        o.myth2 !== r.myth2 ||
        o.myth3 !== r.myth3
      )
        ids.push(r.id);
    }
    return ids;
  }, [rows, original]);

  function patch(id: number, p: Partial<MemberRow>) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  }

  function toggle(id: number) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    const visibleIds = visible.map((v) => v.id);
    const allSelected = visibleIds.every((id) => selected.has(id));
    setSelected((s) => {
      const next = new Set(s);
      if (allSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function saveAll() {
    if (dirtyIds.length === 0) {
      flash("변경된 내용이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      for (const id of dirtyIds) {
        const r = rows.find((x) => x.id === id)!;
        const res = await fetch(`/api/members/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            job: r.job || null,
            role: r.role,
            guildId: r.guildId,
            attack: r.attack,
            defense: r.defense,
            accuracy: r.accuracy,
            primal: r.primal,
            myth1: r.myth1,
            myth2: r.myth2,
            myth3: r.myth3,
          }),
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(`${r.name}: ${d.message ?? "저장 실패"}`);
        }
      }
      // 저장된 행을 원본 스냅샷으로 반영 → dirty 초기화
      setOriginal(new Map(rows.map((r) => [r.id, { ...r }])));
      flash(`${dirtyIds.length}명 저장 완료`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "저장 중 오류");
    } finally {
      setBusy(false);
    }
  }

  async function resetPasswords() {
    const ids = [...selected];
    if (ids.length === 0) {
      flash("비번 초기화할 길드원을 선택하세요.");
      return;
    }
    if (!confirm(`${ids.length}명의 비밀번호를 초기화할까요?`)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/members/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "초기화 실패");
      setSelected(new Set());
      flash(`${d.count}명 초기화 완료 · 임시 비밀번호: ${d.tempPassword}`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "초기화 중 오류");
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: MemberRow) {
    if (!confirm(`${row.name} 길드원을 삭제할까요?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/members/${row.id}`, { method: "DELETE" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message ?? "삭제 실패");
      setRows((rs) => rs.filter((r) => r.id !== row.id));
      setOriginal((m) => {
        const next = new Map(m);
        next.delete(row.id);
        return next;
      });
      setSelected((s) => {
        const next = new Set(s);
        next.delete(row.id);
        return next;
      });
      flash(`${row.name} 삭제 완료`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "삭제 중 오류");
    } finally {
      setBusy(false);
    }
  }

  async function removeSelected() {
    const ids = [...selected].filter((id) => {
      const r = rows.find((x) => x.id === id);
      return r && (isAdmin || !hasAdminAccess(r.role));
    });
    if (ids.length === 0) {
      flash("삭제할 길드원을 체크하세요.");
      return;
    }
    const names = ids
      .map((id) => rows.find((r) => r.id === id)?.name)
      .filter(Boolean)
      .join(", ");
    if (!confirm(`선택한 ${ids.length}명(${names})을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    setBusy(true);
    try {
      let ok = 0;
      for (const id of ids) {
        const res = await fetch(`/api/members/${id}`, { method: "DELETE" });
        if (res.ok) ok++;
      }
      setRows((rs) => rs.filter((r) => !ids.includes(r.id)));
      setOriginal((m) => {
        const next = new Map(m);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      setSelected(new Set());
      flash(`${ok}명 삭제 완료`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "삭제 중 오류");
    } finally {
      setBusy(false);
    }
  }

  function flash(m: string) {
    setMsg(m);
    window.clearTimeout((flash as unknown as { t?: number }).t);
    (flash as unknown as { t?: number }).t = window.setTimeout(
      () => setMsg(null),
      4000
    );
  }

  const canEditRow = (r: MemberRow) => isAdmin || !hasAdminAccess(r.role);

  return (
    <section>
      {/* 요약 KPI */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* 전체 길드원 */}
        <KpiTile
          accent="#f3b63c"
          label="전체 길드원"
          icon="M9 11a3.4 3.4 0 100-6.8 3.4 3.4 0 000 6.8zM15.5 21c0-3.3-2.9-5-6.5-5s-6.5 1.7-6.5 5M16 11a3 3 0 100-6M21.5 21c0-2.8-1.9-4.4-4.6-4.8"
        >
          <p className="vc-num text-[26px] font-bold leading-none">
            {summary.count}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {guilds.map((g) => (
              <span
                key={g.id}
                className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[12px] font-bold"
              >
                <span
                  className="mr-1.5 inline-block h-[7px] w-[7px] rounded-full"
                  style={{ background: guildDot(g.order) }}
                />
                {g.order}군 {rows.filter((r) => r.guildId === g.id).length}
              </span>
            ))}
          </div>
        </KpiTile>

        {/* 평균 3대 스탯 */}
        <KpiTile
          accent="#5a93ff"
          label="평균 3대 스탯"
          icon="M3 20V9m5 11V4m5 16v-8m5 8V7"
        >
          <p className="vc-num text-[26px] font-bold leading-none">
            {summary.avgTotal.toLocaleString()}
          </p>
          <p className="mt-2 text-[12px] text-neutral-400">
            {summary.avgDelta !== 0 && (
              <span
                className={`vc-num font-bold ${summary.avgDelta > 0 ? "text-red-500" : "text-blue-500"}`}
              >
                {summary.avgDelta > 0 ? "▲" : "▼"}{" "}
                {Math.abs(summary.avgDelta).toLocaleString()}{" "}
              </span>
            )}
            전월 대비
          </p>
        </KpiTile>

        {/* 평균 출석률 */}
        <KpiTile
          accent="#36d39a"
          label="평균 출석률"
          icon="M20 6L9 17l-5-5"
        >
          <p className="vc-num text-[26px] font-bold leading-none">
            {(summary.avgAttendance * 100).toFixed(2)}
            <span className="text-base text-neutral-400">%</span>
          </p>
          <p className="mt-2 text-[12px] text-neutral-400">
            {activeGuild === "all"
              ? "전체 주차 평균 출석"
              : `${guilds.find((g) => g.id === activeGuild)?.order ?? ""}군 · 전체 주차 평균`}
          </p>
        </KpiTile>

        {/* 직업 분포 */}
        <KpiTile
          accent="#9b8cff"
          label="직업 분포"
          icon="M12 2l4 4-4 4-4-4zM4 12l4 4-4 4M20 12l-4 4 4 4M12 10v12"
        >
          <div className="mt-1 flex h-2.5 gap-0.5 overflow-hidden rounded">
            {jobDist.map((j) => (
              <span
                key={j.label}
                className="block h-full"
                style={{ width: `${j.pct}%`, background: j.color }}
              />
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
            {jobDist.map((j) => (
              <span
                key={j.label}
                className="flex items-center text-[12px] text-neutral-500"
              >
                <span
                  className="mr-1.5 inline-block h-[7px] w-[7px] rounded-full"
                  style={{ background: j.color }}
                />
                {j.label}
                <span className="vc-num ml-1 text-neutral-400">{j.count}</span>
              </span>
            ))}
          </div>
        </KpiTile>
      </div>

      {isManager && (
        <p className="mb-3 rounded-lg bg-neutral-100 px-4 py-2.5 text-xs text-neutral-500">
          체크박스 선택 후 <b className="text-neutral-700">비번초기화</b> · 값 수정 후{" "}
          <b className="text-neutral-700">저장</b>. 스탯 옆 ▲빨강=상승 / ▼파랑=하락(전월 대비).
        </p>
      )}

      {/* 필터 · 검색 · 액션 */}
      <div className="mb-2">{staff.toggle}</div>
      <div className="subbar-sticky mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          <GuildTab active={activeGuild === "all"} onClick={() => setActiveGuild("all")}>
            전체 ({rows.length})
          </GuildTab>
          {guilds.map((g) => (
            <GuildTab
              key={g.id}
              active={activeGuild === g.id}
              onClick={() => setActiveGuild(g.id)}
            >
              {g.order}군 ({rows.filter((r) => r.guildId === g.id).length})
            </GuildTab>
          ))}
        </div>
        <input
          ref={searchInput} value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="캐릭명·직업 검색"
          className="ml-auto w-40 rounded border border-neutral-300 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
        />
        {isManager && (
          <div className="vc-member-actions flex gap-1.5">
            <button onClick={resetPasswords} disabled={busy} className={btnGhost}>
              비번초기화
            </button>
            <button onClick={() => setShowAdd(true)} disabled={busy} className={btnGhost}>
              등록
            </button>
            {isAdmin && (
              <button
                onClick={removeSelected}
                disabled={busy || selected.size === 0}
                className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
              >
                선택 삭제{selected.size > 0 ? ` (${selected.size})` : ""}
              </button>
            )}
            <button
              onClick={saveAll}
              disabled={busy || dirtyIds.length === 0}
              className={btnPrimary}
            >
              저장{dirtyIds.length > 0 ? ` (${dirtyIds.length})` : ""}
            </button>
          </div>
        )}
      </div>

      {msg && (
        <div className="mb-3 rounded border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-700">
          {msg}
        </div>
      )}

      <ScrollGrid ref={tableRef} className="vc-grid-scroll vc-members-grid">
        <table className={isManager ? "w-full text-sm vc-member-edit" : "w-full text-sm vc-member-view"}>
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
              {isManager && (
                <th className="sticky left-0 z-20 w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={
                      visible.length > 0 && visible.every((v) => selected.has(v.id))
                    }
                    aria-label="현재 목록 전체 선택" onChange={toggleAll}
                  />
                </th>
              )}
              <th
                className={`sticky z-20 px-3 py-2.5 text-left font-semibold ${isManager ? "left-10" : "left-0"}`}
              >
                <button
                  onClick={() => toggleSort("name")}
                  className="inline-flex items-center gap-1 font-semibold hover:text-sky-600"
                >
                  캐릭명
                  <SortArrow active={sort?.key === "name"} dir={sort?.dir} />
                </button>
              </th>
              <Th>직업</Th>
              <SortTh label="소속" k="guild" sort={sort} onSort={toggleSort} />
              {isManager && (
                <>
                  <th className="px-2 py-2.5 text-right text-[12px] font-semibold leading-tight text-neutral-500">
                    태초
                  </th>
                  <th className="px-2 py-2.5 text-right text-[12px] font-semibold leading-tight text-neutral-500">
                    신화<br />성의
                  </th>
                  <th className="px-2 py-2.5 text-right text-[12px] font-semibold leading-tight text-neutral-500">
                    신화<br />사역마
                  </th>
                  <th className="px-2 py-2.5 text-right text-[12px] font-semibold leading-tight text-neutral-500">
                    신화<br />공명
                  </th>
                  <SortTh label="공격" k="attack" sort={sort} onSort={toggleSort} />
                  <SortTh label="방어" k="defense" sort={sort} onSort={toggleSort} />
                  <SortTh label="명중" k="accuracy" sort={sort} onSort={toggleSort} />
                  <SortTh label="총합" k="total" sort={sort} onSort={toggleSort} />
                  <SortTh
                    label="템컬렉"
                    k="itemCollection"
                    sort={sort}
                    onSort={toggleSort}
                  />
                  <Th>권한</Th>
                  <th className="w-12 px-3 py-2.5" aria-label="관리" />
                  <th className="member-compact member-sort">
                    <select aria-label="길드원 정렬" value={sort?.key ?? ""}
                      onChange={e => e.target.value ? toggleSort(e.target.value as SortKey) : setSort(null)}>
                      <option value="">기본 순서</option>
                      <option value="name">캐릭명</option>
                      <option value="guild">소속</option>
                      <option value="attack">공격</option>
                      <option value="defense">방어</option>
                      <option value="accuracy">명중</option>
                      <option value="total">총합</option>
                      <option value="itemCollection">템컬렉</option>
                    </select>
                    {sort && <button type="button" onClick={() => toggleSort(sort.key)}>
                      {sort.dir === "asc" ? "오름차순 ↑" : "내림차순 ↓"}
                    </button>}
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="vc-member-rows">
            {!tableReady && (
              <tr><td colSpan={isManager ? 15 : 3} className="py-8 text-center" role="status">
                길드원 목록을 불러오는 중입니다.
              </td></tr>
            )}
            {tableReady && visible.map((r) => {
              const editable = canEditRow(r);
              const g = guilds.find((x) => x.id === r.guildId);
              const d = rowDelta(r);
              return (
                <tr key={r.id} data-expanded={expandedId === r.id} className="border-b border-neutral-50 hover:bg-neutral-50">
                  {isManager && (
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={r.name + " 선택"} checked={selected.has(r.id)}
                        onChange={() => toggle(r.id)}
                      />
                    </td>
                  )}
                  <td
                    className={`sticky z-10 whitespace-nowrap bg-white px-3 py-2 font-medium ${isManager ? "left-10" : "left-0"}`}
                  >
                    {isManager ? (
                      <Preview member={r}><RoleName id={r.id} role={r.role}>{shortName(r.name)}</RoleName></Preview>
                    ) : (
                      <span className={ROLE_NAME_CLS[r.role]} title={r.name}>
                        <RoleName id={r.id} role={r.role}>{shortName(r.name)}</RoleName>
                      </span>
                    )}

                    {isManager && <span className="member-compact member-meta">
                      {r.job ? shortJob(r.job) : "직업 미지정"} · {g ? g.order + "군" : "소속 미지정"}
                      {dirtyIds.includes(r.id) && <strong> · 수정 중</strong>}
                    </span>}
                  </td>
                  {isManager && <td className="member-compact member-toggle">
                    <button type="button" aria-expanded={expandedId === r.id}
                      aria-label={r.name + (expandedId === r.id ? " 상세 접기" : " 상세 펼치기")}
                      onMouseDown={event=>{
                        // The search keyboard spacer must survive until the click is dispatched.
                        if(event.button===0 && document.activeElement===searchInput.current)event.preventDefault();
                      }}
                      onClick={event=>{
                        setExpandedId(id=>id===r.id?null:r.id);
                        if(document.activeElement===searchInput.current)event.currentTarget.focus({preventScroll:true});
                      }}>
                      {expandedId === r.id ? "접기" : "상세"}
                    </button>
                  </td>}
                  {isManager && compact && expandedId !== r.id ? <>
<td className="member-total px-2 py-1.5 text-right font-semibold">
                        <span className="member-compact">총합</span>
                        <div className="vc-num">
                          {(r.attack + r.defense + r.accuracy).toLocaleString()}
                        </div>
                        <DeltaBadge value={d?.total} />
                      </td>
<td aria-hidden="true" /></> : <>
<td className="px-2 py-1.5" data-field="직업">
                    {isManager ? (
                      <JobSelect
                        job={r.job}
                        disabled={!editable}
                        onChange={(job) => patch(r.id, { job })}
                      />
                    ) : (
                      <span className="text-neutral-700" title={r.job || "-"}>
                        {r.job ? shortJob(r.job) : "-"}
                      </span>
                    )}
                  </td>
                  <td data-field="소속" className="px-2 py-1.5">
                    {isManager ? (
                      <select aria-label="소속"
                        value={r.guildId ?? ""}
                        disabled={!editable}
                        onChange={(e) =>
                          patch(r.id, {
                            guildId: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className={`${cellInput} w-16 font-semibold ${guildCls(g?.order)}`}
                        title={g ? `${g.order}군 - ${g.name}` : "미지정"}
                      >
                        <option value="">미지정</option>
                        {guilds.map((gg) => (
                          <option key={gg.id} value={gg.id}>
                            {gg.order}군
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={`font-semibold ${guildCls(g?.order)}`}>
                        {g ? `${g.order}군 - ${g.name}` : "-"}
                      </span>
                    )}
                  </td>
                  {isManager && (
                    <>
                      <TextCell
                        label="태초"
                        value={r.primal}
                        width="w-14"
                        disabled={!editable}
                        onChange={(v) => patch(r.id, { primal: v })}
                      />
                      <TextCell
                        label="신화 성의"
                        value={r.myth1}
                        width="w-14"
                        disabled={!editable}
                        onChange={(v) => patch(r.id, { myth1: v })}
                      />
                      <TextCell
                        label="신화 사역마"
                        value={r.myth2}
                        width="w-14"
                        disabled={!editable}
                        onChange={(v) => patch(r.id, { myth2: v })}
                      />
                      <TextCell
                        label="신화 공명"
                        value={r.myth3}
                        width="w-14"
                        disabled={!editable}
                        onChange={(v) => patch(r.id, { myth3: v })}
                      />
                      <NumCell
                        label="공격"
                        value={r.attack}
                        delta={d?.attack}
                        disabled={!editable}
                        onChange={(v) => patch(r.id, { attack: v })}
                      />
                      <NumCell
                        label="방어"
                        value={r.defense}
                        delta={d?.defense}
                        disabled={!editable}
                        onChange={(v) => patch(r.id, { defense: v })}
                      />
                      <NumCell
                        label="명중"
                        value={r.accuracy}
                        delta={d?.accuracy}
                        disabled={!editable}
                        onChange={(v) => patch(r.id, { accuracy: v })}
                      />
                      <td className="member-total px-2 py-1.5 text-right font-semibold">
                        <span className="member-compact">총합</span>
                        <div className="vc-num">
                          {(r.attack + r.defense + r.accuracy).toLocaleString()}
                        </div>
                        <DeltaBadge value={d?.total} />
                      </td>
                      <td data-field="템컬렉" className="px-2 py-1.5 text-right text-neutral-700">
                        <div className="vc-num">{r.itemCollection.toFixed(2)}%</div>
                        <DeltaBadge value={d?.itemCollection} pct />
                      </td>
                      <td data-field="권한" className="px-2 py-1.5">
                        <select aria-label="권한"
                          title={r.role === "MASTER" ? "마스터 · 최고관리자 권한, 출석 자동 체크 제외" : ROLE_LABEL[r.role]}
                          value={r.role}
                          disabled={!editable}
                          onChange={(e) =>
                            patch(r.id, { role: e.target.value as RoleValue })
                          }
                          className={`${cellInput} w-16`}
                        >
                          <option value="MEMBER">{ROLE_LABEL.MEMBER}</option>
                          <option value="COMMANDER">{ROLE_LABEL.COMMANDER}</option>
                          {(isAdmin || hasAdminAccess(r.role)) && (
                            <><option value="ADMIN">{ROLE_LABEL.ADMIN}</option><option value="MASTER">{ROLE_LABEL.MASTER}</option></>
                          )}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-center">
                        {isAdmin && editable && (
                          <button
                            onClick={() => remove(r)}
                            disabled={busy}
                            aria-label={r.name + " 삭제"} title="삭제"
                            className="text-neutral-300 hover:text-red-500"
                          >
                            ✕
                          </button>
                        )}
                      </td>
                    </>
                  )}
                </>}
</tr>
              );
            })}
            {tableReady && visible.length === 0 && (
              <tr>
                <td
                  colSpan={3 + (isManager ? 12 : 0)}
                  className="py-8 text-center text-neutral-400"
                >
                  해당 군에 길드원이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollGrid>

      {showAdd && (
        <AddMemberModal
          guilds={guilds}
          isAdmin={isAdmin}
          onClose={() => setShowAdd(false)}
          onCreated={(m) => {
            setRows((rs) => [...rs, m]);
            setOriginal((map) => new Map(map).set(m.id, { ...m }));
            setShowAdd(false);
            flash(`${m.name} 등록 완료`);
          }}
        />
      )}
    </section>
  );
}

function AddMemberModal({
  guilds,
  isAdmin,
  onClose,
  onCreated,
}: {
  guilds: GuildOpt[];
  isAdmin: boolean;
  onClose: () => void;
  onCreated: (m: MemberRow) => void;
}) {
  const [form, setForm] = useState<{
    name: string;
    password: string;
    job: string;
    guildId: number | "";
    role: RoleValue;
    attack: number;
    defense: number;
    accuracy: number;
  }>({
    name: "",
    password: "0000",
    job: "",
    guildId: guilds[0]?.id ?? "",
    role: "MEMBER",
    attack: 0,
    defense: 0,
    accuracy: 0,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          password: form.password,
          job: form.job || null,
          guildId: form.guildId ? Number(form.guildId) : null,
          role: form.role,
          attack: Number(form.attack) || 0,
          defense: Number(form.defense) || 0,
          accuracy: Number(form.accuracy) || 0,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "등록 실패");
      const m = d.member;
      onCreated({
        id: m.id,
        name: m.name,
        job: m.job ?? "",
        role: m.role,
        guildId: m.guildId,
        attack: m.attack,
        defense: m.defense,
        accuracy: m.accuracy,
        primal: m.primal ?? "0(0)",
        myth1: m.myth1 ?? "0(0)",
        myth2: m.myth2 ?? "0(0)",
        myth3: m.myth3 ?? "0(0)",
        skill1: m.skill1 ?? false,
        skill2: m.skill2 ?? false,
        pvpKills: m.pvpKills ?? 0,
        itemCollection: m.itemCollection ?? 0,
        bossKills: {},
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "등록 중 오류");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vc-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div role="dialog" aria-modal="true" aria-label="길드원 등록" className="vc-modal w-full max-w-md rounded-lg bg-white shadow-xl">
        <h3 className="vc-modal-title text-base font-bold">길드원 등록</h3>
        <div className="vc-modal-body grid gap-3">
          <Field label="캐릭터 이름">
            <input
              className={modalInput}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="로그인 아이디로 사용됩니다"
            />
          </Field>
          <Field label="초기 비밀번호">
            <input
              className={modalInput}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="직업">
              <input
                className={modalInput}
                value={form.job}
                onChange={(e) => setForm({ ...form, job: e.target.value })}
              />
            </Field>
            <Field label="소속">
              <select
                className={modalInput}
                value={form.guildId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    guildId: e.target.value ? Number(e.target.value) : "",
                  })
                }
              >
                <option value="">미지정</option>
                {guilds.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.order}군 - {g.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Field label="권한">
              <select
                className={modalInput}
                title="마스터는 최고관리자 권한을 가지며 출석 자동 체크에서 제외됩니다."
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as RoleValue })
                }
              >
                <option value="MEMBER">{ROLE_LABEL.MEMBER}</option>
                <option value="COMMANDER">{ROLE_LABEL.COMMANDER}</option>
                {isAdmin && <><option value="ADMIN">{ROLE_LABEL.ADMIN}</option><option value="MASTER">{ROLE_LABEL.MASTER}</option></>}
              </select>
            </Field>
            <Field label="공격">
              <input
                type="number"
                className={modalInput}
                value={form.attack}
                onChange={(e) =>
                  setForm({ ...form, attack: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="방어">
              <input
                type="number"
                className={modalInput}
                value={form.defense}
                onChange={(e) =>
                  setForm({ ...form, defense: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="명중">
              <input
                type="number"
                className={modalInput}
                value={form.accuracy}
                onChange={(e) =>
                  setForm({ ...form, accuracy: Number(e.target.value) })
                }
              />
            </Field>
          </div>
          {err && <p className="text-sm text-red-500">{err}</p>}
        </div>
        <div className="vc-modal-actions flex justify-end gap-2">
          <button onClick={onClose} disabled={busy} className={btnGhost}>
            취소
          </button>
          <button onClick={submit} disabled={busy} className={btnPrimary}>
            {busy ? "등록 중..." : "등록"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- 작은 컴포넌트/스타일 ---------- */

function KpiTile({
  label,
  icon,
  accent,
  children,
}: {
  label: string;
  icon: string;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-white px-[18px] pb-4 pt-[18px]">
      {/* 상단 액센트 바 (시안 .kpi) */}
      <span
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: accent }}
      />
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
            className="h-[16px] w-[16px]"
          >
            <path d={icon} />
          </svg>
        </span>
      </div>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

function GuildTab({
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

// 텍스트 입력 셀 (신화성의/사역마 "4(4)" 등)
function TextCell({
  label,
  value,
  disabled,
  width = "w-14",
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  width?: string;
  onChange: (v: string) => void;
}) {
  return (
    <td data-field={label} className="px-2 py-1.5">
      <input aria-label={label}
        value={value}
        disabled={disabled}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value)}
        className={`${width} vc-num ml-auto block rounded-md border border-neutral-200 bg-transparent px-2 py-1.5 text-right text-sm tabular-nums focus:border-sky-400 focus:bg-white focus:outline-none disabled:text-neutral-500`}
      />
    </td>
  );
}

function NumCell({
  label,
  value,
  delta,
  disabled,
  width = "w-16",
  onChange,
}: {
  label: string;
  value: number;
  delta?: number;
  disabled: boolean;
  width?: string;
  onChange: (v: number) => void;
}) {
  return (
    <td data-field={label} className="px-2 py-1.5">
      <input aria-label={label}
        type="number"
        value={value}
        disabled={disabled}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`${width} vc-num ml-auto block rounded-md border border-neutral-200 bg-transparent px-2 py-1.5 text-right text-sm tabular-nums [appearance:textfield] focus:border-sky-400 focus:bg-white focus:outline-none disabled:text-neutral-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
      />
      <DeltaBadge value={delta} />
    </td>
  );
}

// 전월 대비 증감 뱃지 (▲상승 / ▼하락 / – 변동없음)
function DeltaBadge({ value, pct }: { value?: number; pct?: boolean }) {
  if (value === undefined || value === null) return null;
  // 퍼센트 값(템컬렉)은 소수 2자리 + %p, 정수 스탯은 천단위 구분
  const rounded = pct ? Math.round(value * 100) / 100 : value;
  if (rounded === 0)
      return <div className="vc-row-delta text-right text-[12px] text-neutral-400">±0</div>;
  const up = rounded > 0;
  const text = pct
    ? `${Math.abs(rounded).toFixed(2)}%p`
    : Math.abs(rounded).toLocaleString();
  return (
    <div
      className={`vc-row-delta vc-num text-right text-[12px] font-medium ${up ? "text-red-500" : "text-blue-500"}`}
    >
      {up ? "▲" : "▼"} {text}
    </div>
  );
}

function Th({
  children,
  right,
}: {
  children: React.ReactNode;
  right?: boolean;
}) {
  return (
    <th
      className={`px-2 py-2.5 font-semibold ${right ? "text-right" : "text-left"}`}
    >
      {children}
    </th>
  );
}

function SortArrow({
  active,
  dir,
}: {
  active: boolean;
  dir?: "asc" | "desc";
}) {
  return (
    <span className={active ? "text-sky-600" : "text-neutral-300"}>
      {active ? (dir === "asc" ? "▲" : "▼") : "↕"}
    </span>
  );
}

function SortTh({
  label,
  k,
  sort,
  onSort,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" } | null;
  onSort: (k: SortKey) => void;
}) {
  return (
    <th className={`px-2 py-2.5 font-semibold ${k === "guild" ? "text-left" : "text-right"}`}>
      <button
        onClick={() => onSort(k)}
        className="inline-flex items-center gap-1 font-semibold hover:text-sky-600"
      >
        {label}
        <SortArrow active={sort?.key === k} dir={sort?.dir} />
      </button>
    </th>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1 text-xs text-neutral-500">
      <span>{label}</span>
      {children}
    </label>
  );
}

const cellInput =
  "rounded-md border border-neutral-200 bg-transparent px-2 py-1.5 text-sm focus:border-sky-400 focus:bg-white focus:outline-none disabled:text-neutral-500";
const modalInput =
  "w-full rounded border border-neutral-300 px-2.5 py-2 text-sm focus:border-sky-400 focus:outline-none";
const btnGhost =
  "rounded border border-neutral-300 bg-neutral-50 px-4 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 disabled:opacity-50";
const btnPrimary =
  "rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50";


// 전체 명단에는 선택값만 렌더링하고 편집 직전에 직업 선택지를 준비한다.
function JobSelect({ job, disabled, onChange }: {
  job: string;
  disabled: boolean;
  onChange: (job: string) => void;
}) {
  const [ready, setReady] = useState(false);
  const prepare = () => setReady(true);
  return (
    <select aria-label="직업"
      value={job}
      disabled={disabled}
      onPointerDown={prepare}
      onPointerEnter={prepare}
      onFocus={prepare}
      onChange={e => onChange(e.target.value)}
      className={cellInput + " w-16"}
      title={job || "미지정"}
    >
      {ready ? (
        <>
          <option value="">-</option>
          {job && !JOBS_ALL.includes(job) && <option value={job}>{shortJob(job)}</option>}
          {JOBS_ALL.map(j => <option key={j} value={j}>{shortJob(j)}</option>)}
        </>
      ) : <option value={job}>{job ? shortJob(job) : "-"}</option>}
    </select>
  );
}
