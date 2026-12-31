"use client";
import { weekStart,koreaDay } from "@/lib/week-date";
import {RoleName,useStaff} from "../RoleNames";
import RowSummary from "../RowSummary";
import ScrollGrid from "../ScrollGrid";

import { useEffect, useState } from "react";

import type { WeekOpt, GuildOpt, SettlementResult } from "../settlement-types";
import { useAttendanceTable } from "./useAttendanceTable";
import { WeekSelect, GuildTabs, SortTh, useRowSort } from "../SettlementControls";
import type { SessionList } from "@/lib/attendance-read";
import type { Slot } from "./AttendanceHub";
import SessionManager from "./SessionManager";

type Edits = Record<string, number>; // `${memberId}:${categoryId}` -> count

export default function AttendanceClient({
  titleGuildId,
  openRegister,
  initial,
  initialSessions,
  weeks,
  guilds,
  isManager,
  isAdmin,
  myName,
}: {
  titleGuildId?: number | null;
  openRegister: (guild:number, week:number, slot?:Slot)=>void;
  initialSessions: SessionList | null;
  initial: SettlementResult | null;
  weeks: WeekOpt[];
  guilds: GuildOpt[];
  isManager: boolean;
  isAdmin: boolean;
  myName: string | null;
}) {

  const { weekId, setWeekId, guildId, setGuildId, data, loading, error, reload } =
    useAttendanceTable(weeks, guilds, initial);
  const { sorted, sort, toggle } = useRowSort(data?.rows ?? []);
  const [edits, setEdits] = useState<Edits>({});
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // 주차/군 변경 시 편집 초기화
  useEffect(() => {
    setExpandedId(null);
    setEdits({});
  }, [weekId, guildId]);

  const futureWeek=weekStart(weeks.find(w=>w.id===weekId)?.label)>koreaDay();
  function flash(m: string) {
    setMsg(m);
    window.setTimeout(() => setMsg(null), 3000);
  }

  function cellValue(memberId: number, categoryId: number): number {
    const key = `${memberId}:${categoryId}`;
    if (key in edits) return edits[key];
    const row = data?.rows.find((r) => r.memberId === memberId);
    return row?.counts[categoryId] ?? 0;
  }

  function setCell(memberId: number, categoryId: number, v: number) {
    setEdits((e) => ({ ...e, [`${memberId}:${categoryId}`]: Math.max(0, v) }));
  }

  async function save() {
    if (!weekId || Object.keys(edits).length === 0) {
      flash("변경된 출석이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      const entries = Object.entries(edits).map(([k, count]) => {
        const [memberId, categoryId] = k.split(":").map(Number);
        return { memberId, categoryId, count };
      });
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekId, entries }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "저장 실패");
      setEdits({});
      await reload();
      flash(`${d.saved}건 출석 저장 완료`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  const dirtyCount = Object.keys(edits).length;
  const settled = data?.week.settled ?? false;
  const baseCols = isAdmin ? 5 : 3; // 캐릭명·출석률·적용횟수(+분배율·분배금)
  // 길드원(비관리자)은 본인 행만 표시
  const staff=useStaff();
  const rowsToShow = data
    ? isManager
      ? sorted.filter(r=>staff.show(r.memberId))
      : sorted.filter((r) => myName != null && r.name === myName)
    : [];

  return (
    <section>
      {isManager&&staff.toggle}
      <div className="subbar-sticky mb-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="sm:w-72">
          {futureWeek && <span role="status">미래 주차 · 조회 전용</span>}
          <WeekSelect weeks={weeks} weekId={weekId} onChange={setWeekId} />
        </div>
        <div className="flex-1" />
        {isManager && (
          <>
            <button
              onClick={() =>
                openRegister(guildId ?? 0,weekId ?? 0)
              }
              disabled={settled || futureWeek}
              className="vc-btn"
            >
              출석등록
            </button>
            <button
              onClick={save}
              disabled={busy || dirtyCount === 0 || futureWeek || settled}
              className="vc-btn vc-btn-primary"
            >
              출석 저장{dirtyCount > 0 ? ` (${dirtyCount})` : ""}
            </button>
          </>
        )}
      </div>

      <div className="mt-2">
        <GuildTabs guilds={guilds} guildId={guildId} onChange={setGuildId} />
      </div>
      </div>

      {msg && (
        <div className="mb-3 rounded border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-700">
          {msg}
        </div>
      )}
      {error && (
        <div className="mb-3 rounded border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600">
          {error}
        </div>
      )}
      {isManager && settled && (
        <div className="mb-3 rounded border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700">
          ✔ 분배 완료된 주차입니다. 출석 입력이 잠겨 있습니다.
        </div>
      )}

      <ScrollGrid className="vc-grid-scroll vc-fold-list vc-name-grid vc-attendance-grid">
        <table className="w-full min-w-[710px] text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
              <th className="vc-fold-sort" colSpan={baseCols + (data?.categories.length ?? 0)}>
                <select aria-label="출석 정렬" value={sort?.key ?? ""}
                  onChange={e => toggle(e.target.value as Parameters<typeof toggle>[0])}>
                  <option value="" disabled>정렬 기준</option>
                  <option value="name">캐릭명</option>
                  <option value="attendanceRate">출석률</option>
                  <option value="applied">적용 횟수</option>
                  {isAdmin && <option value="shareRatio">분배율</option>}
                  {isAdmin && <option value="share">분배금</option>}
                </select>
                {sort && <button type="button" onClick={() => toggle(sort.key)}>
                  {sort.dir === "asc" ? "오름차순 ↑" : "내림차순 ↓"}
                </button>}
              </th>
              <SortTh label="캐릭명" k="name" sort={sort} onSort={toggle} align="left" />
              <SortTh label="출석률" k="attendanceRate" sort={sort} onSort={toggle} align="left" />
              {isAdmin && (
                <>
                  <SortTh label="분배율" k="shareRatio" sort={sort} onSort={toggle} />
                  <SortTh label="분배금" k="share" sort={sort} onSort={toggle} />
                </>
              )}
              <SortTh label="적용횟수" k="applied" sort={sort} onSort={toggle} />
              {data?.categories.map((c) => (
                <th key={c.id} className="px-2 py-2.5 text-center font-semibold">
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={baseCols + (data?.categories.length ?? 0)} className="py-8 text-center text-neutral-400">
                  불러오는 중...
                </td>
              </tr>
            )}
            {!loading &&
              rowsToShow.map((r) => {
                const mine = myName != null && r.name === myName;
                return (
                <tr
                  key={r.memberId} data-open={expandedId === r.memberId}
                  className={`border-b border-neutral-50 ${
                    mine
                      ? "bg-sky-50"
                      : r.excluded
                        ? "bg-neutral-50 text-neutral-400"
                        : ""
                  }`}
                >
                  <RowSummary
                    columns={baseCols + (data?.categories.length ?? 0)}
                    name={<><RoleName id={r.memberId}>{r.name}</RoleName>{ (mine ? " · 나" : "") + (r.excluded ? " (제외)" : "")}</>}
                    meta={"적용 " + r.applied + "회" + (r.bonusScore ? " · 특별 +"+r.bonusScore+"점" : "") + (data?.categories.some(c => (r.memberId + ":" + c.id) in edits) ? " · 수정 중" : "")}
                    label="출석률" value={(r.attendanceRate * 100).toFixed(2) + "%"}
                    expanded={expandedId === r.memberId}
                    onToggle={() => setExpandedId(id => id === r.memberId ? null : r.memberId)}
                  />
                  <td className="px-3 py-2 font-medium">
                    <RoleName id={r.memberId}>{r.name}</RoleName>
                    {!!r.bonusScore && <small className="block text-sky-700">특별 +{r.bonusScore}점 · 총 {r.score}점</small>}
                    {mine && (
                      <span className="ml-1 rounded bg-sky-100 px-1.5 py-0.5 text-[12px] font-medium text-sky-700">
                        나
                      </span>
                    )}
                    {r.excluded && (
                      <span className="ml-1 text-xs text-red-400">(제외)</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-14 lg:w-20 overflow-hidden rounded-full bg-neutral-100">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${Math.round(r.attendanceRate * 100)}%` }}
                        />
                      </div>
                      <span className="vc-num text-xs text-neutral-500">
                        {(r.attendanceRate * 100).toFixed(2)}%
                      </span>
                    </div>
                  </td>
                  {isAdmin && (
                    <>
                      <td data-label="분배율" className="vc-num px-3 py-2 text-right text-neutral-500">
                        {(r.shareRatio * 100).toFixed(2)}%
                      </td>
                      <td data-label="분배금" className="vc-num px-3 py-2 text-right font-semibold">
                        {r.share.toLocaleString()}
                      </td>
                    </>
                  )}
                  <td className="vc-num px-3 py-2 text-right text-neutral-500">
                    {r.applied}
                  </td>
                  {(data?.categories ?? []).map((c) => (
                    <td data-label={c.name} key={c.id} className="px-2 py-1.5 text-center">
                      {isManager ? (
                        <input
                          type="number"
                          min={0}
                          aria-label={c.name}
                          value={cellValue(r.memberId, c.id)}
                          disabled={settled || futureWeek}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setCell(r.memberId, c.id, Number(e.target.value))
                          }
                          className="vc-num w-14 rounded border border-transparent bg-transparent px-1 py-1 text-center hover:border-neutral-200 focus:border-sky-400 focus:bg-white focus:outline-none disabled:text-neutral-400"
                        />
                      ) : (
                        <span className="vc-num text-neutral-700">
                          {r.counts[c.id] ?? 0}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                );
              })}
            {!loading && data && rowsToShow.length === 0 && (
              <tr>
                <td colSpan={baseCols + data.categories.length} className="py-8 text-center text-neutral-400">
                  {isManager ? "해당 군에 길드원이 없습니다." : "본인 출석 정보가 없습니다."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollGrid>

      <p className="vc-note">
        {isAdmin
          ? "출석 점수 = Σ(횟수 × 카테고리 가중치) · 분배율 = 내 점수 / 지급 대상자 전체 점수 · 분배금은 [분배금 정산]의 다이아 재원과 [결산]의 힐비 비율을 반영합니다."
          : isManager ? "출석 점수는 카테고리별 횟수 × 가중치에 직접 입력한 정산 대상 특별점수를 더합니다."
          : "출석률은 소속 군 최고점 대비 비율입니다. 파란 '나' 표시가 본인 행입니다."}
      </p>

      <SessionManager key={guildId} guildId={guildId}
        initial={initialSessions}
        weekId={weekId}
        settled={settled}
        checkingWeek={loading || !data || data.week.id !== weekId}
        weekError={!!error}
        switchToOwn={!isAdmin && isManager && titleGuildId && titleGuildId!==guildId && guilds.some(g=>g.id===titleGuildId) ? ()=>setGuildId(titleGuildId) : undefined}
        openSession={slot=>openRegister(slot.guildId,slot.weekId,slot)}
        dirty={dirtyCount>0}
        canEdit={isManager}
        canEditTitle={isAdmin || (isManager && !!titleGuildId && titleGuildId===guildId)}
        admin={isAdmin}
        onChanged={reload}
      />
    </section>
  );
}
