"use client";
import { weekStart } from "@/lib/week-date";
import {RoleName,useStaff} from "../RoleNames";
import HistoryEdit from "./HistoryEdit";
import { useState, useEffect, useRef, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import AttendanceClient from "./AttendanceClient";
import Register from "./new/AttendanceNewClient";
import "./calendar.css";
import {ColorBar, Squad, TeamRows, description} from "./SquadColors";
import {hue,type ColorSettings} from "@/lib/calendar-colors";

import AttendanceTitle, { TitleContext } from "./AttendanceTitle";
import { Editor, type HistoricRow } from "./HistoryCalendar";
import { specialCategory } from "@/lib/history-preview";
export type Slot = {
  clock?: string | null;
  credited?: boolean;
  bonus?: number | null;
  war?: boolean;
  title?: string;
  kind?: string|null;
  history?: string | null;
  id: number;
  day: string;
  time: string;
  guildId: number;
  weekId: number;
  categoryId: number;
  version: number;
  sessionId: number | null;
  total: number;
  members: number[];
  plays: number;
  actorName: string | null;
};
export type Props = Omit<ComponentProps<typeof AttendanceClient>, "openRegister"> & {
  rules:import("@/lib/staff-required").Rules;
  colors: ColorSettings;
  canReview?: boolean;
  unlinked: (HistoricRow & {hint:{day:string;time:string}|null})[];
  start: boolean;
  squad: number;
  week: number;
  actor: number;
  locked: number[];
  guildLocks:{weekId:number;guildId:number}[];
  categories: { id: number; name: string; weight: number }[];
  members: { id: number; role:string; name: string; guildId: number | null }[];
};
const tabs = ["출석 달력", "출석 등록", "누적 현황", "개인별 출석"];
export const kst = () => new Date(Date.now() + 9 * 3600000).toISOString();
const pad = (n: number) => String(n).padStart(2, "0");
const statusNames = ["일정 없음", "예정", "미등록", "일부 등록", "등록 완료"];
export default function AttendanceHub(p: Props) {
  const [localRules,setRules]=useState(p.rules);
  const rules=localRules.version>p.rules.version?localRules:p.rules;
  const [savedColors,saveColors]=useState(p.colors as Pick<ColorSettings,"tones"|"version">);
  const colors=p.colors.version>savedColors.version?p.colors:savedColors;
  const tones=colors.tones;
  const orderOf=(id:number)=>p.guilds.find(g=>g.id===id)?.order??0;
  const [titles,setTitles] = useState<Record<number,string>>({});
  const titleGuildId = p.members.find(m=>m.id===p.actor)?.guildId;
  const router = useRouter();
  const detail = useRef<HTMLElement>(null);
  function pick(date: string) {
    setDay(date);
    if (window.matchMedia("(max-width:1100px)").matches)
      requestAnimationFrame(() => detail.current?.scrollIntoView({ block: "start" }));
  }
  const [now, setNow] = useState("");
  const [day, setDay] = useState("");
  const [tab, setTab] = useState(p.start ? 1 : 0);
  const [guild, setGuild] = useState(p.guilds.find((g) => g.id === p.squad)?.id ?? (p.start ? p.guilds[0]?.id ?? 0 : 0));
  const [person, setPerson] = useState(p.actor);
  const [quick, setQuick] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [week, setWeek] = useState(p.weeks.find((w) => w.id === p.week)?.id ?? p.weeks[0]?.id ?? 0);
  const [data, setData] = useState<{ month: string; rows: Slot[] } | null>(null);
  const [error, setError] = useState(false);
  const [timing,setTiming] = useState<{id:number;clock:string;error?:string}|null>(null);
  async function changeClock(s:Slot) {
    if(!timing?.clock || pending) return;
    setPending(true);
    try {
      const response=await fetch("/api/attendance/register",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"retime",slotId:s.id,version:s.version,weekId:s.weekId,guildId:s.guildId,
          categoryId:s.categoryId,time:s.time,day:s.day,clock:timing.clock})});
      if(!response.ok) throw Error((await response.json()).message);
      setTiming(null);
      refresh();
      router.refresh();
    } catch(e) {setTiming({...timing,error:e instanceof Error ? e.message : "시간 변경 실패"});}
    finally {setPending(false);}
  }
  const [message, setMessage] = useState("");
  const [recent, setRecent] = useState<{id:number; title:string; guildId:number; weekId:number; label:string}[]>([]);
  const [rev, setRev] = useState(0);
  const [pending, setPending] = useState(false);
  const month = day.slice(0, 7);
  const today = now.slice(0, 10);
  useEffect(() => {
    const stamp = kst();
    setNow(stamp);
    setDay(stamp.slice(0, 10));
    const clock = setInterval(() => setNow(kst()), 30000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    if (!month) return;
    const ctl = new AbortController();
    setError(false);
    fetch("/api/attendance/register?month=" + month, { signal: ctl.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows = await r.json();
        if (!ctl.signal.aborted) setData({ month, rows });
      })
      .catch(() => {
        if (!ctl.signal.aborted) setError(true);
      });
    return () => ctl.abort();
  }, [month, rev]);
  const ready = data?.month === month && !error;
  const rows = ready ? data.rows : [];
  const mine = tab === 3;
  const [reviewing,setReviewing]=useState<HistoricRow|null>(null);
  const drafts=tab===0?p.unlinked.filter(r=>!guild||p.guilds.some(g=>g.id===guild&&g.order===r.squad)):[];
  const reviewMonth=drafts.filter(r=>r.hint?.day.startsWith(month));
  const reviewDay=reviewMonth.filter(r=>r.hint?.day===day);
  const staff=useStaff();
  const name = (id:number) => <RoleName id={id}>{p.members.find(m=>m.id===id)?.name ?? "이전 길드원"}</RoleName>;
  const names=(ids:number[])=>ids.filter(staff.show).map((id,i)=><span key={id}>{i>0?" · ":""}{name(id)}</span>);
  const isClosed=(w:number,g:number)=>p.locked.includes(w)||p.guildLocks.some(l=>l.weekId===w&&l.guildId===g);
  const group = (id: number) => (p.guilds.find((g) => g.id === id)?.order ?? "?") + "군";
  const category = (id: number) => p.categories.find((c) => c.id === id)?.name ?? "기타";
  const scoped = rows.filter(
    (s) => (!guild || s.guildId === guild) && (!mine || s.members.includes(person)),
  );
  const filtered = scoped.filter((s) => s.day.startsWith(month));
  // Allocate a stable line only to squads that appear this month.
  const monthOrders = Array.from(new Set([
    ...filtered.map(s=>orderOf(s.guildId)), ...reviewMonth.map(r=>r.squad)
  ])).sort((a,b)=>a-b);
  const isShift = (s: Slot) => s.time === "출근" || s.time === "퇴근";
  const monday = Date.parse(day) - ((new Date(day).getUTCDay() + 6) % 7) * 86400000;
  const shifts = scoped.filter((s) => (isShift(s) || s.bonus) && s.sessionId);
  function totals(label: string, list: Slot[]) {
    const sum = (t: string) => list.reduce((n, s) => n + (s.time === t ? (mine ? 1 : s.total) : 0), 0);
    return (
      <div key={label}>
        <b>{label}</b>
        <span>출근 {sum("출근")}회</span>
        <span>퇴근 {sum("퇴근")}회</span>
        <span>특별 {list.reduce((n,s)=>n+(s.bonus??0)*(mine?1:s.total),0)}점</span>
      </div>
    );
  }
  const byDay = new Map<string, Slot[]>();
  for (const s of filtered) {
    const list = byDay.get(s.day) ?? [];
    list.push(s);
    byDay.set(s.day, list);
  }
  const late = (s: Slot) =>
    !s.sessionId && (isShift(s) ? s.day < today : s.day + "T" + s.time <= now.slice(0, 16));
  const missing = filtered.filter(late);
  const selected = byDay.get(day) ?? [];
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const navigate = (step: number) =>
    setDay(new Date(Date.UTC(y, m - 1 + step, 1)).toISOString().slice(0, 10));
  function show(next: number) {
    if (next !== 0) setRecent([]);
    setTiming(null);
    setQuick("");
    setSlot(null);
    setTab(next);
    setMessage("");
    if (next === 1 && !guild) setGuild(p.guilds[0]?.id ?? 0);
    if (next === 3) setGuild(0);
    if (next === 0 && p.start) router.replace("/attendance", { scroll: false });
  }
  function openRegister(g: number, w: number, s: Slot | null = null, phase = "") {
    show(1);
    setGuild(g || p.guilds[0]?.id || 0);
    setWeek(w);
    if (s) setDay(s.day);
    setSlot(s);
    setQuick(phase);
    window.scrollTo({ top: 0 });
  }
  function refresh() {
    setData(null);
    setRev((v) => v + 1);
  }
  function saved(text: string) {
    show(0);
    setMessage(text);
    refresh();
    router.refresh();
    window.scrollTo({ top: 0 });
  }
  async function undo(s: Slot) {
    const action = s.sessionId ? "reopen" : "cancel";
    const text = s.sessionId
      ? s.bonus ? "특별점수를 취소하고 예정 일정으로 되돌릴까요?" : "출석을 취소하고 예정 일정으로 되돌릴까요? 참석자의 누적 횟수도 차감됩니다."
      : "예정 일정을 삭제할까요?";
    if (
      !window.confirm(
        s.day + " " + s.time + " · " + group(s.guildId) + " · " + (s.bonus ? "특별점수" : category(s.categoryId)) + "\n" + text,
      )
    )
      return;
    setPending(true);
    try {
      const r = await fetch("/api/attendance/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...s, slotId: s.id, action }),
      });
      if (!r.ok) throw Error((await r.json()).message);
      setRecent(prev=>prev.filter(r=>r.id!==s.sessionId));
      saved(s.sessionId ? "출석을 취소했습니다." : "일정을 삭제했습니다.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "처리 실패");
      refresh();
    } finally {
      setPending(false);
    }
  }
  if (!day) return <p role="status">출석 달력을 준비하고 있습니다.</p>;
  const sorted = [...p.members].sort((a, b) => a.name.localeCompare(b.name, "ko"));
  return (
    <TitleContext.Provider value={{titles,update:(id,title)=>setTitles(old=>({...old,[id]:title}))}}>
      <div className="ac">
        {p.canReview && tab===0 && <a className="vc-btn mb-3" href="/attendance?view=history">과거 출석 달력 · 직접 확인</a>}
        {reviewing&&<Editor row={reviewing} close={()=>setReviewing(null)} complete={(choice,_revision,hidden)=>{
          setReviewing(null);
          if(choice)setDay(choice.day);
          setMessage(hidden?"중복 삭제 완료 · 과거 출석 달력의 삭제 내역에서 복구할 수 있습니다.":"달력 구분을 지정했습니다. 기존 점수와 정산은 유지됩니다.");
          refresh();router.refresh();
        }}/>}
        <div className="ac-tabs">
          {tabs.map((label, i) =>
            i === 1 && !p.isManager ? null : (
              <button
                key={i}
                aria-pressed={tab === i}
                disabled={pending}
                onClick={() => {
                  if (tab !== i) show(i);
                }}
              >
                {label}
              </button>
            ),
          )}
        </div>
        {message && (
          <p role="status" className="ac-note">
            {message}
          </p>
        )}
        {recent.map(r => (
          <section className="ac-card mb-3" aria-label="방금 등록한 출석" key={r.id}>
            <div className="ac-line">
              <strong>{r.label}</strong>
              <button type="button" aria-label="등록 안내 닫기" onClick={()=>setRecent(prev=>prev.filter(v=>v.id!==r.id))}>닫기</button>
            </div>
            <AttendanceTitle id={r.id} initial={r.title}
              editable={!isClosed(r.weekId,r.guildId) && (p.isAdmin || (p.isManager && titleGuildId===r.guildId))} />
          </section>
        ))}
        {tab===0&&p.isManager&&staff.toggle}
        {tab !== 2 && (
          <div className="ac-tools">
            {mine && (
              <label>
                참여자{" "}
                {p.isManager ? (
                  <select
                    aria-label="참여자" style={{color:staff.color(person)}}
                    value={person}
                    onChange={(e) => setPerson(+e.target.value)}
                  >
                    {sorted.map((a) => (
                      <option key={a.id} value={a.id} style={{color:staff.color(a.id),background:"#151a22"}}>{staff.prefix(a.id)}
                        {a.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  name(p.actor)
                )}
              </label>
            )}
            <div className="ac-group">
              {[...(tab === 1 ? [] : [{ id: 0, name: "전체", order: 0 }]), ...p.guilds].map((g) => (
                <button
                  key={g.id}
                  disabled={pending || !!slot}
                  aria-pressed={guild === g.id}
                  onClick={() => setGuild(g.id)}
                  style={g.id?{boxShadow:"inset 0 -4px "+hue(tones,g.order)}:undefined}
                  title={g.name}
                >
                  {g.id ? g.order + "군" : "전체"}
                </button>
              ))}
            </div>
            {tab !== 1 && (
              <button onClick={()=>{refresh();if(p.canReview)router.refresh()}} disabled={pending}>
                새로고침
              </button>
            )}
          </div>
        )}
        {tab !== 2 && error && (
          <p role="alert">
            일정을 불러오지 못했습니다. <button onClick={refresh}>다시 시도</button>
          </p>
        )}
        {tab === 1 && p.isManager && (
          <Register rules={rules} setRules={setRules}
            onRegistered={entry=>setRecent(prev=>[entry,...prev])}
            key={slot?.id ?? 0} setGuild={setGuild}
            {...{
              p,
              guild,
              week,
              day,
              setDay,
              slot,
              quick,
              rows,
              ready,
              saved,
              refresh,
              pending,
              setPending,
            }}
            cancel={() => {
              show(0);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {(tab === 0 || mine) && (
          <>
            {!mine && p.isManager && <section className="ac-card mb-3 flex flex-wrap items-center gap-2" aria-label="군별 마감 상태">
              <label>정산 상태 <select value={week} onChange={e=>setWeek(Number(e.target.value))}>
              {p.weeks.map(w=><option key={w.id} value={w.id}>{w.label}</option>)}</select></label>
              {weekStart(p.weeks.find(w=>w.id===week)?.label)>today && <strong role="status">미래 주차 · 설정에서 연도를 확인하세요.</strong>}
              {p.guilds.map(g=><span key={g.id} className="rounded-md border border-current px-2 py-1 text-sm" style={{color:hue(tones,g.order)}}>
                {g.order}군 · {isClosed(week,g.id)?"마감":weekStart(p.weeks.find(w=>w.id===week)?.label)>today?"예정":"입력 가능"}</span>)}
              </section>}
              {!mine&&<ColorBar value={colors} editable={p.colors.editable} save={saveColors}/>}
            {ready && missing.length > 0 && p.isManager && (
              <button className="ac-alert" onClick={() => pick(missing[0].day)}>
                이달 미등록 {missing.length}건 · {missing[0].day.slice(5)} {missing[0].time} 첫 일정 보기
                →
              </button>
            )}
            <div className="ac-layout">
              <section className="ac-card">
                {drafts.length>0&&<div className="ac-review">
                  <strong>이달 미연결 {reviewMonth.length}건</strong>
                  <p>주황색 날짜를 눌러 확인하세요. 전체 미연결 {drafts.length}건 중 날짜가 불명확한 {drafts.filter(r=>!r.hint).length}건은 직접 확인 목록에 있습니다.</p>
                </div>}
                <div className="ac-line">
                  <button aria-label="이전 달" onClick={() => navigate(-1)}>
                    ‹
                  </button>
                  <h2>
                    {y}년 {m}월
                  </h2>
                  <button aria-label="다음 달" onClick={() => navigate(1)}>
                    ›
                  </button>
                  <button className="ac-end" onClick={() => setDay(today)}>
                    오늘
                  </button>
                </div>
                {mine ? (
                  <p className="ac-note">
                    {name(person)} · 이달 {byDay.size}일 참여 ·{" "}
                    {filtered.reduce((a, s) => a + s.plays, 0)}회
                  </p>
                ) : (
                  <div className="ac-legend">
                    <span>✓ 완료</span><span className="sq-late">! 미등록</span><span>예 = 예정</span><span className="sq-pending">확인 미연결</span>
                    <span>특 특별점수 · 쟁 쟁 출석 · 기 기타</span>

                  </div>
                )}
                <div className="ac-grid">
                  {Array.from("일월화수목금토").map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                  {Array.from({ length: start }, (_, i) => (
                    <i key={i} />
                  ))}
                  {Array.from({ length }, (_, i) => {
                    const date = month + "-" + pad(i + 1),
                      list = byDay.get(date) ?? [],
                      n = list.filter((s) => s.sessionId).length;
                    const pairs = new Set(list.filter(isShift).map((s) => s.guildId));
                    const total = mine
                      ? list.length
                      : list.filter((s) => !isShift(s)).length + 2 * pairs.size;
                    const reviewCount=reviewMonth.filter(r=>r.hint?.day===date).length;
                    const teams = !ready || mine ? [] : p.guilds.filter(g=>!guild||guild===g.id).map(g=>{
                      const own=list.filter(s=>s.guildId===g.id);
                      const pair=own.filter(isShift);
                      const others=own.filter(s=>!isShift(s));
                      const review=reviewMonth.filter(r=>r.squad===g.order&&r.hint?.day===date).length;
                      const events=others.map(s=>({
                        tag:s.kind==="기타 출석"?"기":s.kind==="특별점수"?"특":s.war?"쟁":s.bonus||specialCategory(category(s.categoryId))||(s.history&&s.categoryId===1)?"특":"기",
                        done:!!s.sessionId,late:late(s)
                      }));
                      const extra=Array.from(new Set(events.map(e=>e.tag))).map(tag=>{
                        const entries=events.filter(e=>e.tag===tag);
                        return {tag,done:entries.filter(e=>e.done).length,total:entries.length,late:entries.some(e=>e.late)};
                      });
                      const done=new Set(pair.filter(s=>s.sessionId).map(s=>s.time)).size;
                      return {order:g.order,done,total:pair.length?2:0,
                        overdue:pair.length>0&&done<2&&date<today,review,extra};
                    }).filter(t=>t.total||t.review||t.extra.length);
                    const st = reviewCount ? 3 : !list.length ? 0 : n === total ? 4 : n ? 3 : list.some(late) ? 2 : 1;
                    const label = !ready
                      ? "조회 중"
                      : mine
                        ? n
                          ? "참여"
                          : "참여 기록 없음"
                        : reviewCount ? "미연결 "+reviewCount+"건" : statusNames[st];
                    return (
                      <button
                        key={date}
                        aria-label={[date,label,...teams.map(description)].join(" ")}
                        className={mine?undefined:"sq-cell"}
                        aria-pressed={date === day}
                        data-date={date}
                        aria-current={date === today ? "date" : undefined}
                        onClick={() => pick(date)}
                      >
                        <b>{i + 1}</b>
                        {!mine&&ready?<TeamRows items={teams} orders={monthOrders} tones={tones}/>:<>
                        {reviewCount>0&&<small className="ac-unlinked">확인 {reviewCount}</small>}
                        <small className={"st" + st}>
                          {!ready
                            ? "…"
                            : st === 0 || !list.length
                              ? ""
                              : mine
                                ? n + "건"
                                : st === 2
                                  ? "미등록"
                                  : st === 1
                                    ? "예정"
                                    : (st === 4 ? "✓ " : "") + n + "/" + total}
                        </small>
                        </>}
                        {mine && list.some(isShift) && (
                          <small>
                            {list.some((s) => s.time === "출근") ? "출" : ""}
                            {list.some((s) => s.time === "퇴근") ? "퇴" : ""}
                          </small>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="ac-help">
                  {mine
                    ? "참여가 확인된 날짜만 표시합니다."
                    : "각 군의 출퇴근은 두 건 모두 등록해야 완료입니다. 인원 차이는 날짜를 눌러 확인하세요. 출퇴근은 한국 날짜가 지나면, 기타 일정은 예정 시각이 지나면 미등록으로 표시합니다."}
                </p>
              </section>
              <section ref={detail} className="ac-card ac-detail">
                <div className="ac-line">
                  <h2>{day.slice(5).replace("-", "월 ")}일</h2>
                  <span>{guild ? group(guild) : "전체 군"}</span>
                  {p.isManager && !mine && (
                    <button
                      className="ac-end ac-primary"
                      disabled={pending || (!!guild && isClosed(week,guild))}
                      onClick={() => openRegister(guild, week)}
                    >
                      + 등록
                    </button>
                  )}
                </div>
                {ready && (
                  <>
                    {reviewDay.map(r=><div className="ac-review" key={r.id}>
                      <strong><Squad order={r.squad} tones={tones}/> · {r.hint?.time} · 구분 미지정 · {r.people}명</strong>
                      <p>원본 {r.category} · {r.reason} · 등록번호 {r.id}</p>
                      {(!r.settled||p.isAdmin)&&<button onClick={()=>setReviewing(r)}>구분 지정</button>} <HistoryEdit admin={p.isAdmin} id={r.id} locked={r.settled}/>
                    </div>)}
                    {reviewDay.length>0&&<p className="ac-help">미연결 기록은 아래 출퇴근 합계에서 제외됩니다. 이미 등록된 출석은 다시 등록하지 마세요.</p>}
                    <div className="ac-shifts">
                      <strong>{mine ? name(person) : "참석 인원 합계"} · 출퇴근 및 특별점수</strong>
                      {totals(
                        "선택일",
                        shifts.filter((s) => s.day === day),
                      )}
                      {totals(
                        "주간 (월~일)",
                        shifts.filter(
                          (s) => Date.parse(s.day) >= monday && Date.parse(s.day) < monday + 604800000,
                        ),
                      )}
                      {totals(
                        "월간",
                        shifts.filter((s) => s.day.startsWith(month)),
                      )}
                    </div>
                    {p.guilds
                      .filter((g) => !guild || guild === g.id)
                      .map((g) => {
                        const pair = rows.filter(
                          (s) => s.guildId === g.id && s.day === day && isShift(s),
                        );
                        if (
                          (!pair.length && (!p.isManager || (!guild && selected.length > 0))) ||
                          (mine && !pair.some((s) => s.members.includes(person)))
                        )
                          return null;
                        const enter = pair.find((s) => s.time === "출근"),
                          exit = pair.find((s) => s.time === "퇴근");
                        const status = (s?: Slot) =>
                          mine
                            ? s?.members.includes(person)
                              ? "참여"
                              : "기록 없음"
                            : s?.sessionId
                              ? s.total + "명"
                              : s && !late(s)
                                ? "예정"
                                : reviewDay.some(r=>r.daily && r.squad===g.order) ? "확인 필요"
                                : "미등록";
                        const extra = exit?.members.filter((id) => !enter?.members.includes(id)) ?? [];
                        const waiting = enter?.members.filter((id) => !exit?.members.includes(id)) ?? [];
                        return (
                          <div className="ac-pair" key={g.id}>
                            <Squad order={g.order} tones={tones}/> · 출근 {status(enter)} · 퇴근 {status(exit)}
                            {!mine && p.isManager && (
                              <>
                                {enter?.sessionId && exit?.sessionId && (
                                  <p>
                                    인원 차이 {Math.abs(enter.total - exit.total)}명 · 두 번 모두{" "}
                                    {enter.members.length - waiting.length}명
                                  </p>
                                )}
                                {extra.length > 0 && (
                                  <p>
                                    퇴근만 {extra.length}명 · {names(extra)}
                                  </p>
                                )}
                                <div className="ac-line">
                                  {["출근", "퇴근"].map((t) => {
                                    const current = pair.find((s) => s.time === t),
                                      w = current?.weekId ?? pair[0]?.weekId ?? week;
                                    if(current?.history) return <span key={t}>{t} · {current.history}</span>;
                                    return (
                                      <button
                                        key={t}
                                        disabled={pending || (isClosed(w,g.id))}
                                        onClick={() => openRegister(g.id, w, current ?? null, t)}
                                      >
                                        {t} {current?.sessionId ? "수정" : day > today ? "예약" : "등록"}
                                      </button>
                                    );
                                  })}
                                </div>
                              </>
                            )}
                            {!mine && p.isManager && waiting.length > 0 && (
                              <p>
                                출근만 {waiting.length}명 · {names(waiting)}
                              </p>
                            )}
                          </div>
                        );
                      })}
                  </>
                )}
                {!ready ? (
                  <p className="ac-help">{error ? "조회 실패" : "일정을 불러오는 중입니다."}</p>
                ) : !selected.length ? (
                  <p className="ac-empty">
                    {mine ? "참여 기록이 없습니다." : reviewDay.length?"위 미연결 기록을 확인하세요.":"등록된 일정이 없습니다."}
                  </p>
                ) : (
                  selected.map((s) => (
                    <article key={s.id} className="sq-article" style={{borderLeftColor:hue(tones,orderOf(s.guildId))}}>
                      {s.sessionId && <AttendanceTitle id={s.sessionId} initial={s.title}
                        editable={!s.history && !mine && !isClosed(s.weekId,s.guildId) && (p.isAdmin || (p.isManager && titleGuildId===s.guildId))} />}
                      <div className="ac-line">
                        {s.history && s.sessionId && !mine && (p.isAdmin || (p.isManager && titleGuildId===s.guildId)) && <HistoryEdit admin={p.isAdmin} id={s.sessionId} locked={isClosed(s.weekId,s.guildId)}/>}
                        <strong>{s.clock ?? "시간 미지정"} · {s.kind ? s.kind : s.bonus ? "특별점수" : s.war ? "쟁 출석" : isShift(s) ? s.time : s.history && (s.categoryId===1||specialCategory(category(s.categoryId))) ? "특별점수" : s.history ? "과거 출석" : "기타 출석"}</strong>
                        <Squad order={orderOf(s.guildId)} tones={tones}/>
                        <b className={s.sessionId ? "st4" : late(s) ? "st2" : "st1"}>
                          {s.sessionId ? (mine ? "참여" : "등록 완료") : late(s) ? "미등록" : "예정"}
                        </b>
                      </div>
                        {s.sessionId && !mine && !s.history && !isClosed(s.weekId,s.guildId) &&
                          (p.isAdmin || (p.isManager && titleGuildId===s.guildId)) &&
                          (timing?.id===s.id ? <div className="ac-line">
                            <label>시간 (한국)<input type="time" value={timing.clock} disabled={pending}
                              onChange={e=>setTiming({id:s.id,clock:e.target.value})}/></label>
                            <button disabled={pending || !timing.clock} onClick={()=>changeClock(s)}>시간 저장</button>
                            <button disabled={pending} onClick={()=>setTiming(null)}>취소</button>
                            {timing.error && <p role="alert">{timing.error}</p>}
                          </div> : <button disabled={pending} onClick={()=>setTiming({id:s.id,clock:s.clock??""})}>시간 수정</button>)}
                        <h3>{s.bonus ? "1인당 "+s.bonus+"점 · "+(!s.sessionId ? "등록 시 정산 반영" : s.credited ? "정산 반영" : "기존 기록 · 정산 제외") : category(s.categoryId)} {s.history && (s.kind?" · 과거 수정본":" · "+s.history+(isShift(s)&&s.history==="과거 자동 연결"?" (출퇴근 추정)":""))}</h3>
                      <p>
                        {p.weeks.find((w) => w.id === s.weekId)?.label}{" "}
                        {s.sessionId && " · " + s.total + "명 · " + s.plays + "회"}{" "}
                        {s.actorName && " · " + s.actorName}
                      </p>
                      {s.sessionId && p.isManager && (
                        <details>
                          <summary>참석 명단 보기</summary>
                          {names(s.members)}
                        </details>
                      )}
                      {!mine && !s.history &&
                        p.isManager &&
                        (isClosed(s.weekId,s.guildId) ? (
                          <p>해당 군 정산 완료</p>
                        ) : (
                          <div className="ac-line">
                            <button
                              disabled={pending}
                              onClick={() => openRegister(s.guildId, s.weekId, s)}
                            >
                              {s.sessionId ? (s.credited ? "점수·참석자 수정" : "참석자 수정") : "출석 체크"}
                            </button>
                            <button disabled={pending} onClick={() => undo(s)}>
                              {s.sessionId ? "출석 취소" : "일정 삭제"}
                            </button>
                          </div>
                        ))}
                    </article>
                  ))
                )}
                <p className="ac-help">
                  출석일을 알 수 없는 과거 기록은 ‘누적 현황’에서 주차별로 확인하세요.
                </p>
              </section>
            </div>
          </>
        )}
      </div>
      {tab === 2 && <AttendanceClient {...p} titleGuildId={titleGuildId} openRegister={openRegister} />}
    </TitleContext.Provider>
  );
}
