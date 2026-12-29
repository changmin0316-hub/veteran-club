"use client";
import ScrollGrid from "../ScrollGrid";

import { useEffect, useState } from "react";
import type { WeekOpt, GuildOpt } from "../settlement-types";
import { useSettlement } from "../useSettlement";
import { WeekSelect, GuildTabs, SortTh, useRowSort } from "../SettlementControls";

export default function ClosingClient({
  weeks,
  guilds,
}: {
  weeks: WeekOpt[];
  guilds: GuildOpt[];
}) {
  const { weekId, setWeekId, guildId, setGuildId, data, loading, reload } =
    useSettlement(weeks, guilds);
  const { sorted, sort, toggle: sortBy } = useRowSort(data?.rows ?? []);

  const [ratio, setRatio] = useState<number>(0);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [exceptions,setExceptions]=useState(new Set<number>());
  const [threshold,setThreshold]=useState("50");
  const [inclusive,setInclusive]=useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [extraMemberId, setExtraMemberId] = useState<number | "">("");
  const [extraAmount, setExtraAmount] = useState<number>(0);

  // 데이터 로드 시 로컬 상태 동기화
  useEffect(() => {
    if (data) {
      setRatio(data.week.excludeRatio);
      setExcluded(new Set(data.rows.filter(r=>r.manualExcluded).map(r=>r.memberId)));
      setExceptions(new Set(data.rows.filter(r=>r.exception).map(r=>r.memberId)));
      setThreshold(String(data.policy?.threshold??50));
      setInclusive(data.policy?.inclusive??false);
    }
  }, [data]);

  function flash(m: string) {
    setMsg(m);
    window.setTimeout(() => setMsg(null), 3000);
  }

  async function saveExtra() {
    if (!weekId) return;
    if (!extraMemberId) return flash("길드원을 선택하세요.");
    setBusy(true);
    try {
      const res = await fetch(`/api/weeks/${weekId}/extra`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: Number(extraMemberId),
          amount: extraAmount,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? "변경 실패");
      const nm = data?.rows.find((r) => r.memberId === Number(extraMemberId))?.name;
      await reload();
      flash(
        extraAmount > 0
          ? `${nm} 추가 분배금 ${extraAmount.toLocaleString()}원 반영`
          : `${nm} 추가 분배금 해제`
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  async function saveRatio() {
    if (!weekId) return;
    if (!guildId) return flash("군(소속)을 선택하세요.");
    setBusy(true);
    try {
      const res = await fetch(`/api/weeks/${weekId}/exclude-ratio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guildId, ratio }),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? "변경 실패");
      await reload();
      const gname = guilds.find((g) => g.id === guildId);
      flash(`${gname ? `${gname.order}군 ` : ""}제외 분배금 비율이 변경되었습니다.`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  async function saveExclusions() {
    if (!weekId || locked || !valid || !data?.policy || data.week.id!==weekId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/weeks/${weekId}/exclusions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({guildId, threshold:Number(threshold), inclusive, revision:data.policy.revision, memberIds:[...excluded], exceptions:[...exceptions]}),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? "저장 실패");
      await reload();
      flash("정산 기준과 지급 대상을 저장했습니다.");
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  const locked = busy || loading || !data || data.week.settled || !guildId;
  const valid = /^\d{1,3}$/.test(threshold) && Number(threshold)<=100;
  function setMode(id:number, mode:string) {
    const manual=new Set(excluded), allowed=new Set(exceptions);
    manual.delete(id);
    allowed.delete(id);
    if(mode==="exclude") manual.add(id);
    if(mode==="include") allowed.add(id);
    setExcluded(manual);
    setExceptions(allowed);
  }

  return (
    <section>
      <div className="subbar-sticky mb-3 flex flex-wrap items-center gap-2">
        <div className="w-72">
          <WeekSelect weeks={weeks} weekId={weekId} onChange={setWeekId} />
        </div>
      </div>

      <p className="mb-3 rounded-lg bg-neutral-100 px-4 py-3 text-sm text-neutral-500">
        제외금(힐비) 비율은 <b>군(1군/2군/3군)별로 개별 적용</b>됩니다. 아래에서 군을
        선택한 뒤 비율을 조정하세요. 시즌별 분배 제외 대상도 지정할 수 있습니다.
      </p>

      <div className="mb-3">
        <GuildTabs guilds={guilds} guildId={guildId} onChange={setGuildId} />
      </div>

      {data?.policy && <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 p-4 vc-policy">
        <h2 className="mb-2 text-lg font-semibold">정산 출석률 기준</h2>
        {data.policy.legacy ? <p>기존 마감 내역 · 출석률 기준 적용 전</p> : <>
          <p>선택한 주차의 미마감 군에 공통 적용합니다. 마감한 군은 완료 당시 기준을 유지합니다. 일반 출석률은 소속 군 일반 최고점 대비 개인 점수입니다. 특별점수는 분배금에만 반영합니다. 지급 대상은 화면에 표시된 소수 둘째 자리로 반올림하기 전의 일반 점수 비율로 판정합니다.</p>
          <div className="my-3 flex flex-wrap items-center gap-2">
            <input aria-label="기준 출석률" className="h-11 w-20 rounded border bg-white px-2" type="number" min="0" max="100" step="1" value={threshold} disabled={locked} onChange={e=>setThreshold(e.target.value)} /> %
            <select aria-label="기준 조건" className="h-11 rounded border bg-white px-2" value={inclusive?"gte":"gt"} disabled={locked} onChange={e=>setInclusive(e.target.value==="gte")}>
              <option value="gt">초과</option><option value="gte">이상</option>
            </select>
            <button className="min-h-11 rounded-lg bg-sky-700 px-3 font-medium text-white disabled:opacity-50" disabled={locked||!valid} onClick={saveExclusions}>기준 및 대상 저장</button>
          </div>
          {!valid && <p className="vc-policy-error">0~100 사이 정수를 입력하세요.</p>}
          <p>저장 기준 {data.policy.threshold}% {data.policy.inclusive?"이상":"초과"} · 지급 대상끼리 점수에 비례해 재분배합니다.</p>
        </>}
        <p className="mt-2 font-semibold">지급 대상 {data.rows.filter(r=>!r.excluded).length}명 · 제외 {data.rows.filter(r=>r.excluded).length}명 (자동 {data.rows.filter(r=>r.autoExcluded).length}명 / 수동 {data.rows.filter(r=>r.manualExcluded).length}명) · 예외 지급 {data.rows.filter(r=>r.exception).length}명</p>
        {data.week.settled && <p>마감된 주차는 변경할 수 없습니다.</p>}
      </div>}
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-neutral-500">
          <span>
            {(() => {
              const g = guilds.find((x) => x.id === guildId);
              return g ? `${g.order}군 제외 분배금 비율(%)` : "제외 분배금 비율(%)";
            })()}
          </span>
          <input
            type="number"
            min={0}
            max={100}
            value={ratio}
            onChange={(e) => setRatio(Math.min(100, Math.max(0, Number(e.target.value))))}
            className="vc-num w-40 rounded border border-neutral-300 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
          />
        </label>
        <button
          onClick={saveRatio}
          disabled={busy}
          className="rounded border border-neutral-300 bg-neutral-50 px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
        >
          변경
        </button>
      </div>

      {/* 추가 분배금 */}
      <div className="mb-3 rounded-2xl border border-neutral-200 bg-white p-3">
        <p className="mb-2 text-xs font-medium text-neutral-600">추가 분배금</p>
        <div className="flex flex-wrap items-end gap-2">
          <select
            value={extraMemberId}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : "";
              setExtraMemberId(id);
              const cur = data?.rows.find((r) => r.memberId === id)?.extra ?? 0;
              setExtraAmount(cur);
            }}
            className="rounded border border-neutral-300 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
          >
            <option value="">캐릭터 선택</option>
            {(data?.rows ?? []).map((r) => (
              <option key={r.memberId} value={r.memberId}>
                {r.name}
                {r.extra > 0 ? ` (현재 ${r.extra.toLocaleString()}원)` : ""}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              value={extraAmount}
              onChange={(e) => setExtraAmount(Math.max(0, Number(e.target.value)))}
              className="vc-num w-32 rounded border border-neutral-300 px-3 py-2 text-right text-sm focus:border-sky-400 focus:outline-none"
            />
            <span className="text-sm text-neutral-500">원</span>
          </div>
          <button
            onClick={saveExtra}
            disabled={busy}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            변경
          </button>
        </div>
        {(data?.rows ?? []).some((r) => r.extra > 0) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(data?.rows ?? [])
              .filter((r) => r.extra > 0)
              .map((r) => (
                <span
                  key={r.memberId}
                  className="rounded bg-sky-50 px-2 py-1 text-xs text-sky-700"
                >
                  {r.name} +{r.extra.toLocaleString()}원
                </span>
              ))}
          </div>
        )}
      </div>

      {msg && (
        <div className="mb-3 rounded border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-700">
          {msg}
        </div>
      )}

      <div className="mb-2 flex flex-wrap gap-2 items-center justify-between rounded-lg bg-neutral-100 px-4 py-2.5 text-sm text-neutral-500">
        <span>개별 지급 방식 선택 후 저장하세요. 표시된 결과는 저장 기준입니다.</span>
        <button onClick={saveExclusions} disabled={locked || !valid}
          className="rounded-lg bg-sky-600 px-4 py-2 text-white disabled:opacity-50">
          대상 저장
        </button>
      </div>

      <ScrollGrid className="vc-grid-scroll vc-pick-grid">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
              <th className="px-2 py-2.5">지급 방식</th>
              <SortTh label="캐릭터이름" k="name" sort={sort} onSort={sortBy} align="left" />
              <SortTh label="3대" k="statTotal" sort={sort} onSort={sortBy} />
              <SortTh label="일반 출석률" k="attendanceRate" sort={sort} onSort={sortBy} />
              <SortTh label="분배금" k="share" sort={sort} onSort={sortBy} />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-neutral-400">
                  불러오는 중...
                </td>
              </tr>
            )}
            {!loading &&
              sorted.map((r) => {
                const isExcluded = r.excluded;
                return (
                  <tr
                    key={r.memberId}
                    className={`border-b border-neutral-50 ${isExcluded ? "bg-red-50/40" : "hover:bg-neutral-50"}`}
                  >
                    <td className="px-3 py-2 text-center">
                      <select aria-label={r.name+" 지급 방식"} disabled={locked}
                        className="min-h-10 rounded border bg-white px-1 text-sm"
                        value={excluded.has(r.memberId)?"exclude":exceptions.has(r.memberId)?"include":"auto"}
                        onChange={e=>setMode(r.memberId,e.target.value)}>
                        <option value="auto">자동</option><option value="include">예외 지급</option><option value="exclude">수동 제외</option>
                      </select>
                      <small className={isExcluded?"block vc-policy-error":"block text-emerald-700"}>{r.manualExcluded?"수동 제외":r.autoExcluded?"자동 제외":r.exception?"예외 지급":"지급 대상"}</small>
                    </td>
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td className="vc-num px-3 py-2 text-right font-semibold">
                      {r.statTotal.toLocaleString()}
                    </td>
                    <td className="vc-num px-3 py-2 text-right text-neutral-500">
                      {(r.attendanceRate * 100).toFixed(2)}%
                      <small className="block">일반 {r.normalScore}점{r.score>r.normalScore && <> · 특별 +{r.score-r.normalScore}</>}</small>
                    </td>
                    <td className="vc-num px-3 py-2 text-right">
                      {isExcluded ? (
                        <span className="vc-policy-error">제외</span>
                      ) : (
                        r.share.toLocaleString()
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </ScrollGrid>
    </section>
  );
}
