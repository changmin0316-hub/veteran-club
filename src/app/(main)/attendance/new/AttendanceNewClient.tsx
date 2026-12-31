"use client";
import { weekStart } from "@/lib/week-date";
import {RoleName,useStaff} from "../../RoleNames";
import { scanBatch } from "./batch";
import { useEffect, useState, useRef } from "react";
import { kst, type Slot, type Props } from "../AttendanceHub";
import AttendanceTitle from "../AttendanceTitle";

import StaffOptions from "./StaffOptions";
import {required,requiredIds,type Rules} from "@/lib/staff-required";
import {useRouter} from "next/navigation";
type FormProps = {
  rules:Rules;setRules:(r:Rules)=>void;
  onRegistered: (entry:{id:number; title:string; guildId:number; weekId:number; label:string})=>void;
  p: Props;
  guild: number;
  setGuild: (id:number)=>void;
  week: number;
  quick: string;
  day: string;
  setDay: (v: string) => void;
  slot: Slot | null;
  rows: Slot[];
  ready: boolean;
  pending: boolean;
  setPending: (v: boolean) => void;
  saved: (text: string) => void;
  refresh: () => void;
  cancel: () => void;
};
export default function Register({
  onRegistered,rules,setRules,
  p,
  guild, setGuild,
  week,
  quick,
  day,
  setDay,
  slot,
  rows,
  ready,
  saved,
  refresh,
  cancel,
  pending,
  setPending,
}: FormProps) {
  const [title,setTitle] = useState("");
  const [manualWeek, setWeek] = useState(week);
  const [time, setTime] = useState(slot?.time ?? (quick || "출근"));
  const [categoryId, setCat] = useState(slot?.categoryId ?? 1);
  const [plays, setPlays] = useState(slot?.plays || 1);
  const [plan, setPlan] = useState(!slot && day > kst().slice(0, 10));
  const [attendees, setAttendees] = useState(new Set(slot?.members ?? []));
  const roster = p.members;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(0);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [imageName, setImageName] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const squadMembers = roster
    .filter((m) => m.guildId === guild)
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const group = p.guilds.find((g) => g.id === guild);
  const [special,setSpecial] = useState(!!slot?.bonus);
  const legacyBonus = !!slot?.sessionId && !!slot.bonus && !slot.credited;
  const [bonus,setBonus] = useState(slot?.bonus ?? 1);
  const [clock,setClock] = useState(slot?.clock ?? kst().slice(11,16));
  const [war,setWar] = useState(!!slot?.war);
  const shift = time === "출근" || time === "퇴근";
  const kind = shift ? "출퇴근" : special ? "특별점수" : war ? "쟁 출석" : "기타 출석";
  function changeKind(next:string) {
    if (slot || next===kind || next===time) return;
    const phase = next==="출퇴근" ? "출근" : next;
    const work = phase==="출근" || phase==="퇴근";
    setWar(next==="쟁 출석");
    setSpecial(next==="특별점수");
    setTime(work ? phase : kst().slice(11,16));
    setClock(kst().slice(11,16));
    setCat(work || next==="특별점수" ? 1 : 0);
    setTitle(""); setBonus(1); setPlays(1); setAttendees(new Set());
    setQuery(""); setFilter(0); setMsg(null); setErr(null); setImageName(null);
  }
  const paired = shift
    ? rows.find(
        (s) => s.guildId === guild && s.day === day && s.time === (time === "퇴근" ? "출근" : "퇴근"),
      )
    : undefined;
  const weekId = slot?.weekId ?? paired?.weekId ?? manualWeek;
  const wrongWeek = !slot?.sessionId && !!day && weekStart(p.weeks.find(w=>w.id===weekId)?.label)>day;
  const conflict = !!paired && paired.weekId !== weekId;
  const source = rows.find(
    (s) => s.day === day && s.guildId === guild && s.time === "출근" && s.sessionId,
  );
  const category = p.categories.find((c) => c.id === categoryId);
  const router=useRouter();
  // Keep manual and OCR selections separate from the mandatory members.
  const auto=!plan&&!slot?.sessionId&&required(rules,shift,special,war);
  const fixed=requiredIds(roster,guild,auto);
  const checked=new Set([...attendees,...fixed]);
  const selected=squadMembers.filter(m=>checked.has(m.id));
  useEffect(()=>{
    if(slot?.sessionId||plan)return;
    const refreshStaff=()=>{if(!dialog.current?.open&&!document.hidden)router.refresh()};
    refreshStaff();
    window.addEventListener("focus",refreshStaff);
    return ()=>window.removeEventListener("focus",refreshStaff);
  },[router,plan,slot?.sessionId]);
  const staff=useStaff();
  const visible = squadMembers.filter(
    (m) =>
      staff.show(m.id) && m.name.toLowerCase().includes(query.toLowerCase().trim()) &&
      (!filter || checked.has(m.id) === (filter === 1)),
  );
  const isClosed=(id:number)=>p.locked.includes(id)||p.guildLocks.some(l=>l.weekId===id&&l.guildId===guild);
  const locked = isClosed(weekId);
  const duplicate = rows.find(
    (s) =>
      s.day === day &&
      s.time === time &&
      s.guildId === guild &&
      (shift || s.categoryId === categoryId) &&
      s.id !== slot?.id,
  );
  const disabled =
    pending ||
    ocrBusy ||
    !ready ||
    locked ||
    wrongWeek || conflict ||
    !!duplicate ||
    !group ||
    !weekId ||
    !category ||
    !time || (shift && !slot?.sessionId && !clock) ||
    (special && (!Number.isInteger(bonus) || bonus<1 || bonus>999)) ||
    !day ||
    (!plan &&
      (!selected.length ||
        !Number.isInteger(plays) ||
        plays < 1 ||
        plays > 999 ||
        day > kst().slice(0, 10)));
  function toggle(id: number) {
    if(fixed.has(id))return;
    setAttendees((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const [raw, setRaw] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  async function handleImage(files: File[]) {
    task.current?.abort();
    const ctl = new AbortController();
    task.current = ctl;
    setRaw("");
    setFilter(0);
    setQuery("");
    setImageName(files.length+"장");
    setOcrBusy(true);
    setOcrProgress(0);
    setErr(null);
    setMsg(null);
    try {
      const members=roster;
      const result=await scanBatch(files,members.filter(m=>p.guilds.some(g=>g.id===m.guildId)&&(!slot||m.guildId===guild)),ctl.signal,(i,n,f)=>{
        setImageName(i+"/"+n+"장");
        setOcrProgress(((i-1)+f)/n);
      });
      if(ctl.signal.aborted)return;
      setRaw(result.details);
      setImageName("사진");

      const first=result.people[0]?.guildId;
      if(!slot && first && !members.some(m=>m.guildId===guild && attendees.has(m.id)) &&
          !result.people.some(m=>m.guildId===guild)) setGuild(first);
      setAttendees(prev=>new Set([...prev,...result.people.map(m=>m.id)]));
      setQuery("");
      setFilter(result.people.length ? 1 : 0);
      setMsg(result.status);
    } catch (e) {
      if (!ctl.signal.aborted)
        setErr(
          e instanceof Error && e.message === "timeout"
            ? "사진 인식 시간이 초과됐습니다. 파티 전체 화면으로 다시 시도하세요."
            : "사진 인식에 실패했습니다. JPG 또는 PNG로 다시 시도하세요.",
        );
    } finally {
      if (!ctl.signal.aborted) setOcrBusy(false);
    }
  }

  async function save() {
    if (disabled) return;
    setPending(true);
    setErr(null);
    const action = plan ? "plan" : slot?.sessionId ? "edit" : "register";
    try {
      const res = await fetch("/api/attendance/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          staffIds: action==="register"?[...fixed]:undefined,
          war,
          bonus: special ? bonus : undefined,
          clock: shift && !slot?.sessionId ? clock : undefined,
          title: action === "register" ? title.trim() : undefined,
          day,
          time,
          weekId,
          guildId: guild,
          categoryId,
          memberIds: plan ? [] : selected.map((m) => m.id),
          delta: plan ? 1 : plays,
          slotId: slot?.id,
          version: slot?.version,
        }),
      });
      if (!res.ok) {const result=await res.json(); if(result.message?.includes("운영진"))router.refresh();throw Error(result.message)}
      if (action === "register") {
        const {registeredId} = await res.json();
        if (registeredId) onRegistered({id:registeredId, title:title.trim(), guildId:guild, weekId,
          label:`${day} · ${group?.order}군 · ${special ? "특별점수" : war ? "쟁 출석" : shift ? time : "기타 출석"}`});
      }
      const nextGroup=!plan && !slot && p.guilds.find(g=>g.id!==guild && p.members.some(m=>m.guildId===g.id && attendees.has(m.id)));
      if(nextGroup){
        setAttendees(prev=>new Set([...prev].filter(id=>!selected.some(m=>m.id===id))));
        setGuild(nextGroup.id);
        setQuery("");setFilter(0);
        setMsg(group?.order+"군 등록 완료 · "+nextGroup.order+"군도 확인 후 등록하세요.");
        refresh();
        return;
      }
      saved(
        plan
          ? "일정을 추가했습니다."
          : slot?.sessionId
            ? "참석자를 수정했습니다."
            : "출석을 등록했습니다.",
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "저장 실패");
      refresh();
    } finally {
      setPending(false);
      dialog.current?.close();
    }
  }
  const button = plan ? "일정 추가" : slot?.sessionId ? "수정 확인" : "등록 확인";
  return (
    <section className="ac-form">
      <div className="ac-card">
        <div className="ac-line">
          <h2>
            {group?.order}군 · {group?.name}
          </h2>
          {!slot && (
            <div className="ac-group ac-end">
              <button aria-pressed={!plan} onClick={() => setPlan(false)}>
                출석 체크
              </button>
              <button aria-pressed={plan} disabled={ocrBusy} onClick={() => setPlan(true)}>
                일정 예약
              </button>
            </div>
          )}
        </div>
        <div className="ac-fields">
          <label>
            주차
            <select
              disabled={!!slot || !!paired || ocrBusy}
              value={weekId}
              onChange={(e) => {
                setWeek(+e.target.value);
                setAttendees(new Set());
                setMsg(null);
                setImageName(null);
                setFilter(0);
              }}
            >
              {p.weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                  {isClosed(w.id) ? " (마감)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            출석일
            <input
              type="date"
              disabled={!!slot || ocrBusy}
              value={day}
              onChange={(e) => {
                if (e.target.value) {
                  setDay(e.target.value);
                  setAttendees(new Set());
                  setImageName(null);
                  setMsg(null);
                  setFilter(0);
                  setErr(null);
                }
              }}
            />
          </label>
          <div className="ac-line" style={{ gridColumn: "1/-1" }}>
            {["출퇴근", "특별점수", "쟁 출석", "기타 출석"].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={t === kind}
                disabled={!!slot || ocrBusy || pending}
                onClick={()=>changeKind(t)}
              >
                {t}
              </button>
            ))}
          </div>
          {shift && <div className="ac-line" style={{gridColumn:"1/-1"}}>
            {["출근","퇴근"].map(t=><button type="button" key={t} aria-pressed={time===t}
              disabled={!!slot || ocrBusy || pending} onClick={()=>changeKind(t)}>{t}</button>)}
            {!slot?.sessionId && <label>시간 (한국)
              <input type="time" value={clock} onChange={e=>setClock(e.target.value)} />
            </label>}
          </div>}
          {slot?.sessionId && (
            <div style={{gridColumn:"1/-1", minWidth:0}}>
              <AttendanceTitle id={slot.sessionId} initial={slot.title}
                editable={!locked && (p.isAdmin || (p.isManager && p.members.some(m=>m.id===p.actor && m.guildId===slot.guildId)))} />
            </div>
          )}
          {!plan && !slot?.sessionId && (
            <label style={{gridColumn:"1/-1",minWidth:0}}>출석 제목 (선택)
              <input type="text" placeholder="예) 저녁 집결 · 최대 50자" maxLength={50}
                value={title} disabled={pending} onChange={e=>setTitle(e.target.value)} />
            </label>
          )}
          {shift ? (
            <div style={{ gridColumn: "1/-1" }}>
              시간 제한 없이 출근·퇴근 각 1회 · 누적은 {category?.name}에 합산
              {!plan && time === "퇴근" && (
                <div className="ac-line">
                  <button
                    disabled={!source || conflict || locked || !!duplicate || ocrBusy || pending}
                    onClick={() => {
                      if (!source) return;
                      setAttendees(prev => new Set([...Array.from(prev).filter(id=>!squadMembers.some(m=>m.id===id)), ...squadMembers.filter(m=>source.members.includes(m.id)).map(m=>m.id)]));
                      setFilter(0);
                      setQuery("");
                      setMsg("같은 날 출근 명단으로 교체했습니다. 퇴근자를 확인해 주세요.");
                    }}
                  >
                    출근 명단 불러오기
                  </button>
                  {!source && "같은 날 출근 기록 없음"}
                </div>
              )}
            </div>
          ) : (
            <>
              <label>
                시간 (한국)
                <input
                  type="time"
                  disabled={!!slot}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
              {special ? <label>1인당 특별점수 (1~999점)
                <input type="number" min={1} max={999} value={bonus || ""} disabled={legacyBonus || pending || ocrBusy}
                  onChange={e=>setBonus(+e.target.value)} />
                <small>{legacyBonus ? "기존 기록 · 정산 제외" : "입력한 점수만큼 정산에 반영됩니다."}</small>
              </label> : <label>
                {war ? "쟁 출석 카테고리" : "카테고리"}
                <select disabled={!!slot} value={categoryId} onChange={(e) => setCat(+e.target.value)}>
                  <option value={0}>선택하세요</option>
                  {p.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>}
              {!plan && !special && (
                <label>
                  참여 횟수
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={plays || ""}
                    onChange={(e) => setPlays(+e.target.value)}
                  />
                </label>
              )}
            </>
          )}{" "}
        </div>
        <p className="ac-help">
          {plan
            ? shift
              ? "예약은 횟수에 포함되지 않습니다. 해당 날짜가 지나면 미등록으로 표시합니다."
              : "예약은 출석 횟수에 반영되지 않습니다. 예정 시각 이후 미등록 알림이 달력에 표시됩니다."
            : "날짜가 없는 기존 기록과 중복되지 않도록 누적 현황과 주차를 확인하세요. 군을 바꿔도 선택은 유지됩니다. 날짜·주차·출퇴근을 바꾸면 초기화됩니다."}
        </p>
        {paired && (
          <p className="ac-help">
            {paired.time} 기록과 같은 주차로 자동 연결 · {p.weeks.find((w) => w.id === weekId)?.label}
          </p>
        )}
        {wrongWeek && <p role="alert">선택한 주차가 출석일 이후에 시작합니다. 주차와 출석일을 확인하세요.</p>}
        {conflict && <p role="alert">출퇴근 주차가 다릅니다. 기존 기록을 확인하세요.</p>}
        {locked && <p role="alert">선택한 군은 이 주차의 정산을 완료했습니다. 저장할 수 없습니다.</p>}
        {!plan && day > kst().slice(0, 10) && <p role="alert">미래 날짜는 일정 예약을 이용하세요.</p>}
        {!plan && (!Number.isInteger(plays) || plays < 1 || plays > 999) && (
          <p role="alert">참여 횟수는 1~999 사이 정수로 입력하세요.</p>
        )}
        {duplicate && (
          <p role="alert">
            같은 일정이 이미 있습니다. {duplicate.sessionId ? duplicate.total + "명 등록" : "예약됨"}{" "}
            <button onClick={cancel}>달력에서 보기</button>
          </p>
        )}
        {slot?.sessionId && selected.length !== attendees.size && (
          <p role="alert">기존 참석자 중 소속 변경자가 있습니다. 저장 시 현재 군의 명단만 반영됩니다.</p>
        )}
      </div>
      {p.isAdmin&&!slot?.sessionId&&!plan&&<StaffOptions rules={rules} save={setRules} disabled={pending||ocrBusy}/>}
      {!plan && (
        <div className="ac-card">
          {auto&&<p className="staff-fixed" role="status">{group?.order}군 운영진 {fixed.size}명 필수 · {shift?time:kind} 자동 체크{fixed.size>0?" (해제 불가)":""}</p>}
          <div className="ac-line">
            <h2>참석자 선택</h2>
            <label className="ac-upload ac-end">
              사진으로 선택
              <input
                type="file" multiple
                accept="image/*"
                className="sr-only"
                disabled={ocrBusy || pending}
                onChange={(e) => {
                  const f = Array.from(e.target.files ?? []);
                  if (f.length) void handleImage(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <p className="ac-help">
            같은 날짜·회차의 사진만 함께 선택하세요. 한 장이라도 빨간 체력바가 보이면 한 번만 선택합니다.
            {slot?" 기존 기록에서는 현재 군만 선택합니다.":" 군별로 확인 후 각각 등록하세요."}
          </p>
          {!slot && <div className="ac-line" aria-label="군별 선택 인원">
            {p.guilds.map(g=><button key={g.id} aria-pressed={g.id===guild} disabled={pending} onClick={()=>{setGuild(g.id);setFilter(1);setQuery("");}}>
              {g.order}군 {roster.filter(m=>m.guildId===g.id && checked.has(m.id)).length}명
            </button>)}
            <strong>합계 {checked.size}명</strong>
          </div>}

          {ocrBusy && (
            <button
              onClick={() => {
                task.current?.abort();
                setOcrBusy(false);
                setMsg("인식을 중단했습니다.");
              }}
            >
              인식 중단
            </button>
          )}
          {(imageName || msg) && (
            <p className="ac-help ac-ocr" role="status">
              {imageName} {ocrBusy && "인식 중 " + Math.round(ocrProgress * 100) + "%"} {msg}
            </p>
          )}
          {imageName && raw && (
            <details className="ac-ocr">
              <summary>사진에서 읽은 글자 확인</summary>
              <pre>{raw}</pre>
            </details>
          )}
          <div className="ac-tools">
            {staff.toggle}<input
              type="search"
              enterKeyHint="search"
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              placeholder="캐릭터명 검색"
              aria-label="캐릭터명 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="ac-group">
              {["전체", "참석", "미선택"].map((t, i) => (
                <button key={t} aria-pressed={filter === i} onClick={() => setFilter(i)}>
                  {t} {[squadMembers.length, selected.length, squadMembers.length - selected.length][i]}
                </button>
              ))}
            </div>
            <button
              disabled={ocrBusy || !visible.length}
              onClick={() => setAttendees(new Set([...attendees, ...visible.filter(m=>!fixed.has(m.id)).map((m) => m.id)]))}
            >
              {query || filter || staff.only ? "표시 인원 선택" : "전체 선택"}
            </button>
            <button disabled={ocrBusy} onClick={() => setAttendees(new Set([...attendees].filter(id=>!squadMembers.some(m=>m.id===id))))}>현재 군 해제</button>
            {!slot && <button disabled={ocrBusy} onClick={()=>{setAttendees(new Set());setImageName(null);setMsg(null);}}>전체 해제</button>}
          </div>
          <div className="ac-roster">
            {visible.map((m) => (
              <button disabled={ocrBusy||fixed.has(m.id)} key={m.id} data-fixed={fixed.has(m.id)||undefined} aria-pressed={checked.has(m.id)} onClick={() => toggle(m.id)}>
                <span>{checked.has(m.id) ? "✓" : "○"}</span>{fixed.has(m.id)&&<small>필수</small>}
                <RoleName id={m.id}>{m.name}</RoleName>
              </button>
            ))}
          </div>
          {!visible.length && <p className="ac-help">조건에 맞는 길드원이 없습니다.</p>}
        </div>
      )}
      <div className="ac-bar">
        {err && <p role="alert">{err}</p>}
        <div className="ac-line">
          <strong>
            {plan ? "일정 예약" : "참석 " + selected.length + " / " + squadMembers.length + "명"}
          </strong>
          <button className="ac-end" disabled={pending} onClick={cancel}>
            취소
          </button>
          {!plan && !category && <span>출근·퇴근 또는 카테고리 선택</span>}
          <button
            className="ac-primary"
            disabled={disabled}
            onClick={() => {
              setErr(null);
              dialog.current?.showModal();
            }}
          >
            {button}
          </button>
        </div>
      </div>
      <dialog
        ref={dialog}
        aria-label="저장 전 확인"
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
      >
        <h2>저장 전 확인</h2>
        {!plan && !slot?.sessionId && title.trim() && <p style={{overflowWrap:"anywhere"}}>{title.trim()}</p>}
        <p>
          {day}　{shift ? time+" · "+(slot?.sessionId ? slot.clock ?? "시간 미지정" : clock) : kind+" · "+time} (한국)
        </p>
        <p>
          {group?.order}군 · {p.weeks.find((w) => w.id === weekId)?.label} · {special ? "특별점수" : category?.name}
        </p>
        {plan ? (
          <p>일정만 예약합니다.</p>
        ) : (
          <>
            <strong>
              참석 {selected.length}명 · 각 {plays}회 · {special ? "1인당 특별점수 "+bonus+(legacyBonus ? "점 (정산 제외)" : "점 (정산 반영)") : "1인당 반영 점수 "+(category?.weight ?? 0)*plays}
            </strong>
            {auto&&<p>운영진 {fixed.size}명 필수 포함</p>}<p>{selected.map((m,i) => <span key={m.id}>{i>0?" · ":""}<RoleName id={m.id}>{m.name}</RoleName></span>)}</p>
          </>
        )}
        <div className="ac-line">
          <button disabled={pending} onClick={() => dialog.current?.close()}>
            다시 확인
          </button>
          <button className="ac-primary" disabled={disabled} onClick={save}>
            {pending ? "저장 중…" : "저장하기"}
          </button>
        </div>
      </dialog>
    </section>
  );
}
