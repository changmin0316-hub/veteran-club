"use client";

import { useRef, useCallback, useEffect, useState } from "react";
import type { SettlementResult, WeekOpt, GuildOpt } from "../settlement-types";
import { fetchAttendance } from "@/lib/attendance-fetch";

export function useAttendanceTable(weeks: WeekOpt[], guilds: GuildOpt[], initial: SettlementResult | null = null) {
  const [weekId, setWeekId] = useState<number | null>(weeks[0]?.id ?? null);
  const [guildId, setGuildId] = useState<number | null>(guilds[0]?.id ?? null);
  const [data, setData] = useState<SettlementResult | null>(initial ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const first = useRef(initial ? {weekId, guildId} : null);
  const version = useRef(0);
  const reload = useCallback(async () => {
    const request = ++version.current;
    if (!weekId) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ weekId: String(weekId) });
      if (guildId) params.set("guildId", String(guildId));
      const url = `/api/attendance/table?${params.toString()}`;
      const res = await fetchAttendance(url, () => request === version.current);
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "불러오기 실패");
      if (request === version.current) setData(d);
    } catch (e) {
      if (request !== version.current) return;
      setError(e instanceof Error ? e.message : "오류");
      setData(null);
    } finally {
      if (request === version.current) setLoading(false);
    }
  }, [weekId, guildId]);

  useEffect(() => {
    if (first.current && first.current.weekId === weekId && first.current.guildId === guildId) return;
    first.current = null;
    setData(null);
    // 개발 모드에서 같은 화면을 두 번 초기화해도 실제 조회는 한 번만 한다.
    const timer = window.setTimeout(reload, 0);
    return () => { window.clearTimeout(timer); version.current++; };
  }, [reload, weekId, guildId]);

  return {
    weekId,
    setWeekId,
    guildId,
    setGuildId,
    data,
    setData,
    loading,
    error,
    reload,
  };
}
