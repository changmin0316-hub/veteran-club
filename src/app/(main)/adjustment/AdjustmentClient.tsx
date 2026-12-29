"use client";
import ScrollGrid from "../ScrollGrid";

import { useEffect, useState } from "react";
import type { WeekOpt, GuildOpt } from "../settlement-types";
import { useSettlement } from "../useSettlement";
import { WeekSelect, GuildTabs, SortTh, useRowSort } from "../SettlementControls";

export default function AdjustmentClient({
  weeks,
  guilds,
}: {
  weeks: WeekOpt[];
  guilds: GuildOpt[];
}) {
  const { weekId, setWeekId, guildId, setGuildId, data, loading, reload } =
    useSettlement(weeks, guilds);
  const { sorted, sort, toggle } = useRowSort(data?.rows ?? []);

  const [diamond, setDiamond] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [paidSet, setPaidSet] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (data) {
      setDiamond(data.week.diamond);
      setPaidSet(new Set(data.rows.filter((r) => r.paid).map((r) => r.memberId)));
    }
  }, [data]);

  // 분배금 선지급 완료 표시 토글 (낙관적 업데이트 + 저장)
  async function togglePaid(memberId: number) {
    if (!weekId || settled) return;
    const next = !paidSet.has(memberId);
    setPaidSet((prev) => {
      const s = new Set(prev);
      if (next) s.add(memberId);
      else s.delete(memberId);
      return s;
    });
    try {
      const result=await fetch(`/api/weeks/${weekId}/paid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, paid: next }),
      });
      if(!result.ok)throw Error();
    } catch {
      // 실패 시 되돌리기
      setPaidSet((prev) => {
        const s = new Set(prev);
        if (next) s.delete(memberId);
        else s.add(memberId);
        return s;
      });
    }
  }

  function flash(m: string) {
    setMsg(m);
    window.setTimeout(() => setMsg(null), 3000);
  }

  async function saveDiamond() {
    if (!weekId) return;
    if (!guildId) return flash("군(소속)을 선택하세요.");
    setBusy(true);
    try {
      const res = await fetch(`/api/weeks/${weekId}/diamond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guildId, diamond }),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? "입력 실패");
      await reload();
      const gname = guilds.find((g) => g.id === guildId);
      flash(`${gname ? `${gname.order}군 ` : ""}길드 정산금(다이아)이 반영되었습니다.`);
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  const settled = data?.week.settled ?? false;

  const g = guilds.find(g=>g.id===guildId);
  const week = weeks.find(w=>w.id===weekId);
  const target = (week?.label??"")+" · "+(g?.order??"?")+"군";
  const [confirmKey,setConfirmKey]=useState("");
  const key=[weekId,guildId,settled].join("/");
  useEffect(()=>setConfirmKey(""),[key]);

  async function updateClose() {
    if (!weekId || !guildId || !data || loading || busy || week?.settled || confirmKey!==key) return;
    setConfirmKey("");
    setBusy(true);
    try {
      const res = await fetch(`/api/weeks/${weekId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guildId, settled: !settled }),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? "처리 실패");
      await reload();
      flash(target+(settled?" 마감 해제":" 분배 완료"));
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  const included = data?.rows.filter((r) => !r.excluded) ?? [];
  const totalShare = included.reduce((s, r) => s + r.share, 0);
  const paidCount = included.filter((r) => paidSet.has(r.memberId)).length;
  const unpaidCount = included.length - paidCount;

  return (
    <section>
      <div className="subbar-sticky mb-3 flex items-center gap-2">
        <div className="w-72">
          <WeekSelect weeks={weeks} weekId={weekId} onChange={setWeekId} />
        </div>
      </div>

      <p className="mb-3 rounded-lg bg-neutral-100 px-4 py-3 text-sm text-neutral-500">
        길드 정산금(다이아)은 <b>군(1군/2군/3군)별로 개별 입력</b>합니다. 군을 선택한 뒤
        입력하면 그 군의 출석 점수·힐비 비율을 반영해 분배금이 계산됩니다.
      </p>

      <div className="mb-3">
        <GuildTabs guilds={guilds} guildId={guildId} onChange={setGuildId} />
      </div>

      {data?.policy && <div className="mb-3 rounded-lg bg-sky-50 px-4 py-3 vc-policy">
        {data.policy.legacy ? "기존 마감 기준" : <>일반 출석률 {data.policy.threshold}% {data.policy.inclusive?"이상":"초과"} · 특별점수는 분배금에만 반영</>}
        <p>지급 대상 {included.length}명 · 제외 {data.rows.length-included.length}명 · 예외 지급 {included.filter(r=>r.exception).length}명</p>
        {!data.policy.legacy && included.some(r=>r.extra>0) && <p>추가 분배금을 먼저 배정하고 나머지를 점수로 나눕니다.</p>}
        {!data.policy.legacy && included.reduce((sum,r)=>sum+r.extra,0)>data.distributable && <p className="vc-policy-error">추가 분배금이 재원을 초과해 신청액 비율로 감액했습니다.</p>}
        {!data.totalScore && <p>분배할 점수가 없습니다.</p>}
        <a className="underline" href="/closing">시즌 결산에서 기준과 대상 확인</a>
      </div>}
      {msg && (
        <div className="mb-3 rounded border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-700">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* 길드 정산금 입력 + 요약 */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold">
              {(() => {
                const g = guilds.find((x) => x.id === guildId);
                return g ? `${g.order}군 길드 정산금` : "길드 정산금";
              })()}
            </h3>
            <label className="grid gap-1 text-xs text-neutral-500">
              <span>다이아 입력 (선택한 군 기준)</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={diamond}
                  disabled={settled}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setDiamond(Math.max(0, Number(e.target.value)))}
                  className="vc-num min-w-0 flex-1 rounded border border-neutral-300 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none disabled:opacity-60"
                />
                <button
                  onClick={saveDiamond}
                  disabled={busy || settled}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  입력
                </button>
              </div>
            </label>

            <dl className="mt-4 grid gap-2 text-sm">
              <Row label="총 재원(다이아)" value={data?.pool ?? 0} />
              <Row
                label={`제외금액(힐비 ${data?.week.excludeRatio ?? 0}%)`}
                value={data?.excludeAmount ?? 0}
                muted
              />
              <Row label="실 분배 재원" value={data?.distributable ?? 0} strong />
              <Row label="분배 합계" value={totalShare} />
              <div className="mt-1 flex items-center justify-between border-t border-neutral-100 pt-2">
                <dt className="text-neutral-500">지급 현황</dt>
                <dd className="flex items-center gap-1.5 text-xs">
                  <span className="rounded bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700">
                    지급 {paidCount}명
                  </span>
                  <span className="rounded bg-neutral-100 px-2 py-0.5 font-medium text-neutral-600">
                    미지급 {unpaidCount}명
                  </span>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* 정산 테이블 */}
        <div className="lg:col-span-3">
          <ScrollGrid className="vc-grid-scroll vc-pick-grid">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
                  <th className="w-10 px-2 py-2.5 text-center font-semibold">지급</th>
                  <SortTh label="이름" k="name" sort={sort} onSort={toggle} align="left" />
                  <SortTh label="분배율" k="shareRatio" sort={sort} onSort={toggle} />
                  <SortTh label="분배금" k="share" sort={sort} onSort={toggle} />
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-neutral-100 bg-red-50/40">
                  <td className="px-2 py-2" />
                  <td className="px-3 py-2 font-medium text-red-500">제외금액</td>
                  <td className="px-3 py-2 text-right text-neutral-400">
                    {data?.week.excludeRatio ?? 0}%
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-red-500">
                    {(data?.excludeAmount ?? 0).toLocaleString()}
                  </td>
                </tr>
                {loading && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-neutral-400">
                      불러오는 중...
                    </td>
                  </tr>
                )}
                {!loading &&
                  sorted.map((r) => {
                    const paid = paidSet.has(r.memberId);
                    return (
                    <tr
                      key={r.memberId}
                      className={`border-b border-neutral-50 ${
                        paid
                          ? "bg-emerald-50"
                          : r.excluded
                            ? "text-neutral-300"
                            : "hover:bg-neutral-50"
                      }`}
                    >
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          disabled={settled || r.excluded} checked={paid}
                          onChange={() => togglePaid(r.memberId)}
                          className="h-4 w-4 cursor-pointer accent-emerald-600"
                          title="분배금 지급 완료 표시"
                        />
                      </td>
                      <td
                        onClick={() => !r.excluded && togglePaid(r.memberId)}
                        className={`cursor-pointer select-none px-3 py-2 font-medium ${
                          paid ? "text-emerald-700" : ""
                        }`}
                        title="클릭하면 지급 완료로 표시됩니다"
                      >
                        {r.name}
                        {!!r.bonusScore && <small className="block text-sky-700">특별 +{r.bonusScore}점 · 총 {r.score}점</small>}
                        {paid && <span className="ml-1 text-xs text-emerald-600">✔ 지급</span>}
                        {r.excluded && <span className="ml-1 text-xs vc-policy-error">{r.autoExcluded?"자동 제외":"수동 제외"}</span>}
                        {r.exception && <span className="ml-1 text-xs text-emerald-700">예외 지급</span>}
                      </td>
                      <td className="vc-num px-3 py-2 text-right text-neutral-500">
                        {(r.shareRatio * 100).toFixed(2)}%
                      </td>
                      <td className="vc-num px-3 py-2 text-right font-semibold">
                        {r.share.toLocaleString()}
                      </td>
                    </tr>
                    );
                  })}
              </tbody>
            </table>
          </ScrollGrid>
          <p className="mt-2 text-xs text-neutral-400">
            정산 점수는 일반 출석 점수와 특별점수의 합입니다. 분배 대상자의 점수 비율에 따라 지급합니다.
          </p>
        </div>
      </div>

      {/* 분배 완료 처리 */}
      {weekId && (
        <div className="mt-5 flex flex-col items-center gap-2 border-t border-neutral-200 pt-5">
          {week?.settled ? <p>기존 전체 마감 주차 · 조회 전용</p> : g && data && <>
            <p className="font-semibold">{target} · {settled?"분배 완료 (출석·정산 잠김)":"정산 진행 중"}</p>
            {confirmKey===key ? <div role="group" aria-label="군별 정산 확인" className="text-center">
              <p>{target}의 {settled?"출석·정산 잠금을 해제할까요?":"분배를 완료하고 출석·정산을 잠글까요?"}</p>
              <p className="my-2 text-sm">다른 군의 입력 상태는 그대로 유지됩니다.</p>
              <button disabled={busy||loading} onClick={updateClose} className="rounded-lg bg-emerald-700 px-4 py-3 text-white">{target} {settled?"해제":"완료"} 확정</button>
              <button onClick={()=>setConfirmKey("")} className="px-4 py-3">돌아가기</button>
            </div> : <button disabled={busy||loading} onClick={()=>setConfirmKey(key)}
              className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white">{g.order}군 분배 완료{settled?" 취소":""}</button>}
          </>}
        </div>
      )}
    </section>
  );
}

function Row({
  label,
  value,
  muted,
  strong,
}: {
  label: string;
  value: number;
  muted?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <dt className={muted ? "text-neutral-400" : "text-neutral-500"}>{label}</dt>
      <dd
        className={[
          "vc-num tabular-nums",
          strong ? "font-bold text-sky-700" : "font-semibold",
          muted ? "text-red-500" : "",
        ].join(" ")}
      >
        {value.toLocaleString()}
      </dd>
    </div>
  );
}
