"use client";

import { useRef, useCallback, useEffect, useState } from "react";

import type { SessionList } from "@/lib/attendance-read";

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
interface Session {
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
  initial,
  weekId,
  settled,
  canEdit,
  onChanged,
}: {
  initial: SessionList | null;
  weekId: number | null;
  settled: boolean;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [sessions, setSessions] = useState<Session[]>(initial?.sessions ?? []);
  const [roster, setRoster] = useState<RosterMember[]>(initial?.roster ?? []);
  const [categories, setCategories] = useState<Category[]>(initial?.categories ?? []);
  const first = useRef(initial?.weekId);
  const [loadedWeek, setLoadedWeek] = useState(initial?.weekId ?? null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const loading = pending || weekId !== loadedWeek;
  const [editId, setEditId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Set<number>>(new Set());
  const [draftCat, setDraftCat] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const version = useRef(0);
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
      const res = await fetch(`/api/attendance/sessions?weekId=${weekId}`);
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
    const invalidate = () => { version.current += 1; };
    if (first.current === weekId) return invalidate;
    first.current = undefined;
    const timer = window.setTimeout(load, 0);
    setEditId(null);
    return () => { window.clearTimeout(timer); invalidate(); };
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
    if (!window.confirm(`이 출석 기록(${s.categoryName}, ${s.members.length}명)을 삭제할까요? 누적 출석에서 차감됩니다.`))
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
  const candidates = (s: Session) =>
    roster.filter((m) => (s.guildId ? m.guildId === s.guildId : true));

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("ko-KR", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-700">
          출석 등록 기록{" "}
          <span className="text-neutral-400">{loading ? "조회 중" : failed ? "" : "(" + sessions.length + ")"}</span>
        </h3>
        {msg && <span className="text-xs text-sky-600">{msg}</span>}
      </div>
      <p className="mb-2 text-xs text-neutral-400">
        {canEdit
          ? "각 출석 등록 건을 개별로 확인·수정할 수 있습니다. 참석자를 바꾸거나 삭제하면 위의 누적 출석현황에 자동 반영됩니다."
          : "출석이 등록된 내역을 확인할 수 있습니다. (수정은 운영진만 가능)"}
      </p>

      {loading && <p className="py-4 text-center text-sm text-neutral-400">불러오는 중...</p>}
      {!loading && failed && <p role="alert">출석 기록을 불러오지 못했습니다. <button onClick={load}>다시 시도</button></p>}
      {!loading && !failed && sessions.length === 0 && (
        <p className="rounded-lg border border-dashed border-neutral-200 py-6 text-center text-sm text-neutral-400">
          이 주차의 출석 등록 기록이 없습니다.
        </p>
      )}

      <div className="space-y-2">
        {!loading && !failed && sessions.map((s) => (
          <div
            key={s.id}
            className="rounded-2xl border border-neutral-200 bg-white p-3"
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">
                {s.guildName}
              </span>
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                {s.categoryName}
              </span>
              {s.time && (
                <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                  ⏱ {s.time}
                </span>
              )}
              <span className="text-xs text-neutral-400">×{s.plays}회</span>
              <span className="text-xs text-neutral-400">
                {s.members.length}명
              </span>
              <span className="ml-auto text-xs text-neutral-400">
                {fmt(s.createdAt)}
                {s.actorName ? ` · ${s.actorName}` : ""}
              </span>
            </div>

            {editId === s.id ? (
              <div className="mt-3">
                <label className="mb-3 flex items-center gap-2 text-xs text-neutral-500">
                  <span className="font-medium">출석 카테고리</span>
                  <select
                    value={draftCat}
                    onChange={(e) =>
                      setDraftCat(e.target.value ? Number(e.target.value) : "")
                    }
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
                        {m.name}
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
                      {m.name}
                    </span>
                  ))}
                  {s.members.length === 0 && (
                    <span className="text-xs text-neutral-400">참석자 없음</span>
                  )}
                </div>
                {canEdit && !settled && (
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
