"use client";
import {RoleName} from "../RoleNames";
import type { Slot } from "./AttendanceHub";
import HistoryEdit from "./HistoryEdit";

import { useRef, useCallback, useEffect, useState } from "react";

import type { SessionList } from "@/lib/attendance-read";
import { fetchAttendance } from "@/lib/attendance-fetch";
import { koreanSessionTime } from "@/lib/korean-display";

interface SessMember {
  id: number;
  name: string;
}
interface RosterMember {
  id: number;
  name: string;
  guildId: number | null;
}
interface Category {
  id: number;
  name: string;
}
import AttendanceTitle from "./AttendanceTitle";
interface Session {
  historic?:boolean;
  clock?:string|null;
  credited?:boolean;
  bonus?:number|null;
  war?: boolean;
  title?: string;
  day: string | null;
  historyLabel?: string | null;
  historyDay?: string | null;
  id: number;
  time: string;
  plays: number;
  actorName: string;
  createdAt: string;
  categoryId: number;
  categoryName: string;
  guildId: number | null;
  guildName: string;
  members: SessMember[];
}

export default function SessionManager({
  guildId,
  initial,
  weekId,
  settled,
  checkingWeek, weekError, canEditTitle, admin, switchToOwn, openSession, dirty,
  canEdit,
  onChanged,
}: {
  guildId: number | null;
  initial: SessionList | null;
  weekId: number | null;
  settled: boolean;
  canEditTitle: boolean;
  checkingWeek: boolean;
  weekError: boolean;
  dirty: boolean;
  switchToOwn?: ()=>void;
  openSession: (slot:Slot)=>void;
  admin: boolean;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [allSessions, setSessions] = useState<Session[]>(initial?.sessions ?? []);
  const [showShared, setShowShared] = useState(false);
  const sessions = allSessions.filter((s) => (showShared ? s.guildId === null : s.guildId === guildId))
    .sort((a,b)=>(b.day??b.historyDay??"").localeCompare(a.day??a.historyDay??"") ||
      (a.clock??"99").localeCompare(b.clock??"99"));
  const [roster, setRoster] = useState<RosterMember[]>(initial?.roster ?? []);
  const [categories, setCategories] = useState<Category[]>(initial?.categories ?? []);
  const first = useRef(initial?.weekId);
  const [loadedWeek, setLoadedWeek] = useState(initial?.weekId ?? null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const loading = pending || weekId !== loadedWeek || checkingWeek;
  const [editId, setEditId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Set<number>>(new Set());
  const [draftCat, setDraftCat] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const version = useRef(0);
  const [opening,setOpening]=useState<number|null>(null);
  const [openError,setOpenError]=useState("");
  async function openDated(s:Session) {
    if (!s.day || !guildId || !weekId || !canEditTitle || showShared || settled || opening!==null) return;
    if (dirty) return;
    const seq=version.current;
    setOpening(s.id);setOpenError("");
    try {
      const res=await fetch("/api/attendance/register?month="+s.day.slice(0,7),{cache:"no-store"});
      if (!res.ok) throw Error();
      const rows:Slot[]=await res.json();
      if(seq!==version.current)return;
      const slot=rows.find(r=>!r.history && r.sessionId===s.id && r.guildId===guildId && r.weekId===weekId && r.day===s.day);
      if(!slot || slot.total!==slot.members.length || !slot.members.length) throw Error();
      openSession(slot);
    }catch{if(seq===version.current)setOpenError("기록을 불러오지 못했습니다. 새로고침 후 다시 확인해 주세요.")}
    finally{setOpening(null)}
  }
  const load = useCallback(async () => {
    const seq = ++version.current;
    if (!weekId) {
      setSessions([]);
      setLoadedWeek(null);
      setPending(false);
      setFailed(false);
      return;
    }
    setPending(true);
    setFailed(false);
    try {
      const res = await fetchAttendance(`/api/attendance/sessions?weekId=${weekId}`, () => seq === version.current);
      const d = await res.json();
      if (seq !== version.current) return;
      if (!res.ok || !Array.isArray(d.sessions)) throw new Error();
      setSessions(d.sessions);
      setRoster(d.roster ?? []);
      setCategories(d.categories ?? []);
    } catch {
      if (seq === version.current) setFailed(true);
    } finally {
      if (seq === version.current) {
        setLoadedWeek(weekId);
        setPending(false);
      }
    }
  }, [weekId]);

  useEffect(() => {
    const invalidate = () => {
      version.current += 1;
    };
    if (first.current === weekId) return invalidate;
    first.current = undefined;
    const timer = window.setTimeout(load, 0);
    setEditId(null);
    setOpenError("");
    setShowShared(false);
    return () => {
      window.clearTimeout(timer);
      invalidate();
    };
  }, [load, weekId]);

  function flash(m: string) {
    setMsg(m);
    window.setTimeout(() => setMsg(null), 3000);
  }

  function startEdit(s: Session) {
    setEditId(s.id);
    setDraft(new Set(s.members.map((m) => m.id)));
    setDraftCat(s.categoryId);
  }

  function toggle(id: number) {
    setDraft((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function saveEdit(s: Session) {
    setBusy(true);
    try {
      const res = await fetch(`/api/attendance/sessions/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberIds: [...draft],
          categoryId: draftCat ? Number(draftCat) : undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "저장 실패");
      setEditId(null);
      await load();
      onChanged();
      flash("출석 기록 수정 완료");
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  async function remove(s: Session) {
    if (
      !window.confirm(
        `이 출석 기록(${s.bonus ? "특별점수 "+s.bonus+"점" : s.categoryName}, ${s.members.length}명)을 삭제할까요? 누적 출석에서 차감됩니다.`,
      )
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(`/api/attendance/sessions/${s.id}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "삭제 실패");
      await load();
      onChanged();
      flash("출석 기록 삭제 완료");
    } catch (e) {
      flash(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  // 편집 중인 세션의 소속에 맞는 후보 길드원
  const candidates = (s: Session) => roster.filter((m) => (s.guildId ? m.guildId === s.guildId : true));

  const bonuses = new Map<number,{name:string;points:number}>();
  for(const s of sessions) if(s.bonus) for(const m of s.members)
    bonuses.set(m.id,{name:m.name,points:(bonuses.get(m.id)?.points??0)+s.bonus});
  const totals = new Map<number, { name: string; enter: number; exit: number }>();
  if (!loading && !failed && !showShared) {
    for (const m of roster)
      if (m.guildId === guildId) totals.set(m.id, { name: m.name, enter: 0, exit: 0 });
    for (const session of sessions) {
      if (!session.day || !["출근", "퇴근"].includes(session.time)) continue;
      for (const m of session.members) {
        const row = totals.get(m.id) ?? { name: m.name, enter: 0, exit: 0 };
        if (session.time === "출근") row.enter++;
        else row.exit++;
        totals.set(m.id, row);
      }
    }
  }
  const values = Array.from(totals.values());
  const entered = values.reduce((n, r) => n + r.enter, 0),
    exited = values.reduce((n, r) => n + r.exit, 0);
  return (
    <div className="mt-6">
      {!loading && !failed && bonuses.size>0 && <details className="ac-weekly" open>
        <summary>주차별 특별점수 · {Array.from(bonuses.values()).reduce((n,b)=>n+b.points,0)}점</summary>
        <p>정산 반영 {sessions.reduce((n,s)=>n+(s.credited ? (s.bonus??0)*s.members.length : 0),0)}점 · 기존 별도 집계 기록은 제외됩니다.</p>
        {Array.from(bonuses,([id,b])=><div key={id} className="flex justify-between gap-2"><RoleName id={id}>{b.name}</RoleName><b>{b.points}점</b></div>)}
      </details>}
      {!loading && !failed && !showShared && (
        <details className="ac-weekly" open={entered + exited > 0}>
          <summary>
            주차별 출퇴근 · 출근 {entered}회 · 퇴근 {exited}회 · 합계 {entered + exited}회
          </summary>
          <p>선택한 군의 날짜별 출퇴근 기록만 집계합니다. 기존 누적 횟수와 중복 합산하지 않습니다.</p>
          <div className="ac-counts">
            <b>캐릭터명</b>
            <b>출근</b>
            <b>퇴근</b>
            <b>합계</b>
          </div>
          {Array.from(totals, ([id, r]) => (
            <div className="ac-counts" key={id}>
              <RoleName id={id}>{r.name}</RoleName>
              <span>{r.enter}</span>
              <span>{r.exit}</span>
              <b>{r.enter + r.exit}</b>
            </div>
          ))}
        </details>
      )}
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-700">
          출석 등록 기록{" "}
          <span className="text-neutral-400">
            {loading ? "조회 중" : failed ? "" : "(" + sessions.length + ")"}
          </span>
        </h3>
        {msg && <span className="text-xs text-sky-600">{msg}</span>}
      </div>
      {switchToOwn && <button className="record-action" disabled={dirty} onClick={switchToOwn}>내 소속 군으로 이동</button>}
      {dirty && <p role="status">누적 현황의 변경 내용을 먼저 저장해 주세요.</p>}
      {openError && <p role="alert">{openError}</p>}
      <p className="mb-2 text-xs text-neutral-400">
        {switchToOwn ? "본인 군으로 이동하면 미정산 출석을 바로 수정할 수 있습니다." : canEdit
          ? "과거 연결 기록은 원본을 표시합니다. 수정본은 달력에서 확인하세요. 일반 출석의 참석자 변경은 점수에 반영됩니다."
          : "출석이 등록된 내역을 확인할 수 있습니다. (수정은 운영진만 가능)"}
      </p>

      {allSessions.some((s) => s.guildId === null) && (
        <button
          className="vc-btn mb-2"
          onClick={() => {
            setEditId(null);
            setShowShared(!showShared);
          }}
        >
          {showShared ? "선택한 군으로 돌아가기" : "소속 미지정 기록 따로 보기"}
        </button>
      )}
      {loading && <p className="py-4 text-center text-sm text-neutral-400">{weekError ? "주차를 확인할 수 없습니다. 누적 현황을 다시 불러와 주세요." : "불러오는 중..."}</p>}
      {!loading && failed && (
        <p role="alert">
          출석 기록을 불러오지 못했습니다. <button onClick={load}>다시 시도</button>
        </p>
      )}
      {!loading && !failed && sessions.length === 0 && (
        <p className="rounded-lg border border-dashed border-neutral-200 py-6 text-center text-sm text-neutral-400">
          이 주차의 출석 등록 기록이 없습니다.
        </p>
      )}

      <div className="space-y-2">
        {!loading &&
          !failed &&
          sessions.map((s) => (
            <div key={s.id} className="rounded-2xl border border-neutral-200 bg-white p-3">
              <AttendanceTitle id={s.id} initial={s.title} editable={!s.historic && !settled && (admin || (canEditTitle && !showShared))} />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">
                  {s.guildName}
                </span>
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                  {s.bonus ? "특별점수 "+s.bonus+(s.credited ? "점 · 정산 반영" : "점 · 정산 제외") : s.categoryName}
                </span>
                <span>{s.day ?? (s.historyDay ? s.historyDay+" · 과거 연결" : "출석일 미확인")}</span>
                {(s.time || s.historyLabel) && (
                  <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                    ⏱ {s.clock ?? "시간 미지정"} {s.historyLabel ? (s.clock ? "" : s.historyLabel) : s.war ? "쟁 출석" : s.time.includes(":") ? (s.bonus ? "" : "기타 출석") : s.time}
                  </span>
                )}
                <span className="text-xs text-neutral-400">×{s.plays}회</span>
                <span className="text-xs text-neutral-400">{s.members.length}명</span>
                <span className="ml-auto text-xs text-neutral-400">
                  {koreanSessionTime(s.createdAt)}
                  {s.actorName ? ` · ${s.actorName}` : ""}
                </span>
              </div>

              {canEditTitle && !showShared && (s.historic || s.day) && (
                <div className="record-actions">
                  {s.historic ? <HistoryEdit admin={admin} id={s.id} locked={settled}/> :
                    settled ? <span>정산 완료 · 조회 전용</span> :
                    <button type="button" disabled={dirty || opening!==null} onClick={()=>openDated(s)}>
                      {opening===s.id?"불러오는 중…":s.credited?"점수·참석자 수정":"참석자 수정"}
                    </button>}
                </div>
              )}
              {editId === s.id ? (
                <div className="mt-3">
                  <label className="mb-3 flex items-center gap-2 text-xs text-neutral-500">
                    <span className="font-medium">출석 카테고리</span>
                    <select
                      value={draftCat}
                      onChange={(e) => setDraftCat(e.target.value ? Number(e.target.value) : "")}
                      className="rounded border border-neutral-300 px-2 py-1 text-xs focus:border-sky-400 focus:outline-none"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="mb-2 text-xs text-neutral-500">
                    참석자 선택 ({draft.size}/{candidates(s).length})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {candidates(s).map((m) => {
                      const on = draft.has(m.id);
                      return (
                        <button
                          key={m.id}
                          onClick={() => toggle(m.id)}
                          className={[
                            "rounded px-2.5 py-1.5 text-left text-xs transition",
                            on
                              ? "bg-sky-100 text-sky-700 ring-1 ring-sky-300"
                              : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200",
                          ].join(" ")}
                        >
                          {on ? "✓ " : ""}
                          <RoleName id={m.id}>{m.name}</RoleName>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      onClick={() => setEditId(null)}
                      disabled={busy}
                      className="rounded border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100"
                    >
                      취소
                    </button>
                    <button
                      onClick={() => saveEdit(s)}
                      disabled={busy}
                      className="rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"
                    >
                      {busy ? "저장 중..." : "참석자 저장"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 flex items-start gap-2">
                  <div className="flex-1 flex flex-wrap gap-1">
                    {s.members.map((m) => (
                      <span
                        key={m.id}
                        className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700"
                      >
                        <RoleName id={m.id}>{m.name}</RoleName>
                      </span>
                    ))}
                    {s.members.length === 0 && (
                      <span className="text-xs text-neutral-400">참석자 없음</span>
                    )}
                  </div>

                  {canEdit && !s.historic && !settled && !s.day && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        onClick={() => startEdit(s)}
                        className="rounded border border-sky-300 px-2.5 py-1 text-xs text-sky-700 hover:bg-sky-50"
                      >
                        수정
                      </button>
                      <button
                        onClick={() => remove(s)}
                        disabled={busy}
                        className="rounded border border-red-300 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        삭제
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
