"use client";
import HistoryEdit from "./HistoryEdit";
import {useState,useRef,useEffect} from "react";
import "./calendar.css";
import {Squad,TeamRows,description} from "./SquadColors";
import {historyHint,specialCategory} from "@/lib/history-preview";

type Choice={day:string;label:string;revision:string};
export type HistoricRow={settled:boolean;title:string;clock:string|null;kind:string|null;hidden:boolean;daily:boolean;revision:string|null;choice:Choice|null;id:number;day:string;time:string;shift:string;reason:string;squad:number;week:string;stamp:string;entered:string;category:string;people:number};
export function Editor({row:r,close,complete}:{row:HistoricRow;close:()=>void;complete:(choice:Choice|null,revision:string,hidden:boolean)=>void}){
 const [remove,confirmRemove]=useState(false);
 const action=r.hidden?"restore":remove?"hide":undefined;
 const dialog=useRef<HTMLDialogElement>(null);
 const hint=historyHint(r.stamp,r.entered);
 const classify=r.daily||specialCategory(r.category);
 const max=r.entered.slice(0,10);
 const [date,dateSet]=useState(r.choice?.day??hint?.day??"");
 const [kind,setKind]=useState(r.choice?(/^(출근|퇴근)$/.test(r.choice.label)?r.choice.label:"특별점수"):"");
 const [clock,setClock]=useState(r.choice?.label.includes(":")?r.choice.label:hint?.time??"");
 const timed=!classify||kind==="특별점수";
 const label=timed?clock:kind;
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[undo,ask]=useState(false);
 useEffect(()=>{dialog.current?.showModal()},[]);
 async function save(){
   if(busy)return;
   setBusy(true);setError("");
   try{
     const res=await fetch("/api/attendance/history",{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({id:r.id,revision:r.revision,action,choice:action||undo?null:{day:date,label}})});
     const data=await res.json();
     if(!res.ok){setError(data.message);return}
     complete(action||undo?null:{day:date,label,revision:data.revision},data.revision,action==="hide");
   }catch{setError("저장 상태를 확인하려면 새로고침하세요.")}
   finally{setBusy(false)}
 }
 return <dialog ref={dialog} aria-label="출석 지정" onCancel={e=>{e.preventDefault();if(!busy)close()}}
   className="m-auto w-[min(92vw,26rem)] max-h-[90dvh] overflow-auto rounded-2xl bg-slate-900 p-5 text-slate-100 backdrop:bg-black/70">
   <h3 className="text-lg font-bold">{r.squad}군 · {r.category} · {r.people}명</h3>
   <p>등록번호 {r.id} · {r.reason}</p>
   <p className="text-sm text-slate-300">기존 입력 {r.stamp||"없음"} · 등록 {r.entered}</p>
   {action?<div className="my-4 space-y-2">
     <strong className="text-amber-200">{r.hidden?"직접 확인 목록으로 복구할까요?":"이 기록을 중복으로 삭제할까요?"}</strong>
     <p>{r.hidden?"미연결 상태로 돌아갑니다.":"달력과 직접 확인 목록에서만 사라집니다. 과거 출석 달력의 삭제 내역에서 복구할 수 있습니다."}</p>
     <p>원본 참석자와 누적 점수, 정산은 그대로 유지됩니다.</p>
   </div>:undo?<p className="my-4">지정을 해제하고 직접 확인 목록으로 돌릴까요?</p>:<>
   <label className="my-3 block">출석 날짜<input className="block w-full" type="date" min="2026-10-21" max={max} value={date} disabled={busy} onChange={e=>dateSet(e.target.value)}/></label>
   {classify&&<div className="ac-line">{["출근","퇴근","특별점수"].map(x=><button key={x} disabled={busy} aria-pressed={kind===x} onClick={()=>setKind(x)}>{x}</button>)}</div>}
   {timed&&<label>출석 시각<input className="block w-full" type="time" value={clock} disabled={busy} onChange={e=>setClock(e.target.value)}/></label>}
   {timed && date+" "+clock>r.entered && <p className="text-amber-200">등록 시각보다 늦습니다. 실제 날짜와 시각을 확인한 뒤 저장하세요.</p>}
   <p className="my-3 text-sm text-teal-200">{date||"날짜 선택"} · {timed&&classify?"특별점수 ":""}{label||"구분 미지정"} · 달력에만 반영합니다. 원본 분류와 누적 점수, 정산은 유지됩니다.</p>
   {!r.choice&&<button type="button" disabled={busy} style={{color:"#fecaca",borderColor:"#b45353"}} onClick={()=>{confirmRemove(true);setError("")}}>중복 삭제</button>}
   {r.choice&&<button disabled={busy} onClick={()=>{ask(true);setError("")}}>지정 해제</button>}</>}
   {error&&<p role="alert" className="text-amber-200">{error}</p>}
   <div className="mt-4 flex justify-end gap-2"><button disabled={busy} onClick={close}>취소</button>
   <button aria-pressed="true" disabled={busy||(!action&&!undo&&(!label||date<"2026-10-21"||date>max))} onClick={save}>{busy?"처리 중…":r.hidden?"복구 확인":remove?"삭제 확인":undo?"해제 확인":"지정 저장"}</button></div>
 </dialog>
}
export default function HistoryCalendar({rows:initial,ownOnly,tones,focus}:{focus?:HistoricRow;tones:number[];rows:HistoricRow[];ownOnly:boolean}) {
 const [source,setSource]=useState(initial),[edit,setEdit]=useState<HistoricRow|null>(null),[message,notify]=useState("");
 const [manual,onlyManual]=useState(false);
 const removed=source.filter(r=>r.hidden);
 const rows=source.filter(r=>!r.hidden).map(r=>{
   const hint=historyHint(r.stamp,r.entered);
   if(r.choice)return {...r,day:r.choice.day,time:r.choice.label,shift:r.choice.label.includes(":")?"":r.choice.label};
   if(r.reason)return {...r,day:hint?.day??"",time:hint?.time??"",shift:""};
   return r;
 });
 const [guild,pick]=useState(0),[review,toggle]=useState(false),[reason,filter]=useState("");
 const trash=removed.filter(r=>!guild||r.squad===guild);
 const subset=rows.filter(r=>!guild||r.squad===guild);
 const linked=subset.filter(r=>!r.reason||r.choice),pending=subset.filter(r=>r.reason&&!r.choice);
 const months=Array.from(new Set(rows.map(r=>r.entered.slice(0,7)).concat(rows.filter(r=>r.day).map(r=>r.day.slice(0,7))))).sort();
 const [month,change]=useState(focus?.day.slice(0,7)??months[months.length-1]??'2026-12'),[day,select]=useState(focus?.day??"");
 const [query,find]=useState("");
 const list=subset.filter(r=>r.day.startsWith(month)).sort((a,b)=>a.day.localeCompare(b.day)||a.time.localeCompare(b.time));
 const monthOrders=Array.from(new Set(list.map(r=>r.squad))).sort((a,b)=>a-b);
 const active=day||list[list.length-1]?.day;
 const first=new Date(month+"-01T00:00:00Z");
 const length=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const detail=query.trim()?subset.filter(r=>[r.stamp,r.title,r.day,r.category,r.id].join(" ").includes(query.trim())):review?pending.filter(r=>!reason||r.reason===reason):manual?linked.filter(r=>r.choice):list.filter(r=>r.day===active).sort((a,b)=>Number(a.shift==="퇴근")-Number(b.shift==="퇴근"));
 function finish(choice:Choice|null,revision:string,hidden:boolean){
   if(!edit)return;
   setSource(old=>old.map(r=>r.id===edit.id?{...r,choice,revision,hidden}:r));
   notify("등록번호 "+edit.id+(hidden?" · 중복 삭제 완료":edit.hidden?" · 복구 완료":choice?" · "+choice.day+" "+choice.label+" 지정 완료":" · 지정 해제 완료"));
   if(choice){change(choice.day.slice(0,7));select(choice.day)}
   filter("");toggle(!choice);onlyManual(false);setEdit(null);
   window.scrollTo(0,0);
 }
 return <section className="ac mx-auto max-w-4xl space-y-4">
 <a className="vc-btn" href="/attendance">← 출석 달력으로 돌아가기</a>
 <h2 className="text-xl font-bold">과거 출석 달력</h2>
 <label className="block">과거 기록 검색<input type="search" className="block w-full" placeholder="기존 입력, 제목, 날짜, 등록번호" value={query} onChange={e=>find(e.target.value)}/></label>
 {focus&&<p role="status">등록번호 {focus.id} · {focus.day} 수정 내역</p>}
 <p className="ac-note">주황색은 원본 시각으로 날짜만 찾은 기록입니다. 날짜를 눌러 출근·퇴근·특별점수를 지정하세요. 쟁은 시각을 지정합니다. 기존 점수와 정산은 바뀌지 않습니다.</p>
 <p className="ac-help">미연결 {pending.length}건 · 날짜 표시 {pending.filter(r=>r.day).length}건 · 날짜 확인 필요 {pending.filter(r=>!r.day).length}건</p>
 {message&&<p role="status" className="text-teal-200">{message}</p>}
 {edit&&<Editor row={edit} close={()=>setEdit(null)} complete={finish}/>}
 <div className="ac-line">{ownOnly ? <strong>{source.length?source[0].squad+"군 · 내 소속 기록":"내 소속 군에 과거 출석 기록이 없습니다."}</strong> :
 [0,...Array.from(new Set(source.map(r=>r.squad))).sort((a,b)=>a-b)].map(i=><button key={i} aria-pressed={i===guild} onClick={()=>{pick(i);select("");filter("")}}>{i?i+"군":"전체"}</button>)}<span>전체 {subset.length}건</span></div>
 <div className="ac-line"><button aria-pressed={!review&&!manual} onClick={()=>{toggle(false);onlyManual(false)}}>달력 {rows.filter(r=>(!guild||r.squad===guild)&&r.day).length}건</button><button aria-pressed={review} onClick={()=>{toggle(true);onlyManual(false)}}>직접 확인 {pending.length}건</button>
 <button aria-pressed={manual} onClick={()=>{toggle(false);onlyManual(true)}}>지정 완료 {linked.filter(r=>r.choice).length}건</button></div>
 <details className="rounded-xl border border-slate-700 p-3">
   <summary className="cursor-pointer font-semibold text-slate-100">삭제 내역 {trash.length}건</summary>
   <p className="ac-note">중복으로 삭제한 기록입니다. 원본과 점수, 정산은 유지됩니다.</p>
   {trash.map(r=><article key={r.id} className="mt-2 border-t border-slate-700 pt-2">
     <strong>{r.squad}군 · {r.category} · {r.people}명 · 등록번호 {r.id}</strong>
     <p>기존 입력 {r.stamp||"없음"} · 등록 {r.entered}</p>
     {r.settled&&ownOnly?<span>정산 완료 · 최고관리자만 복구 가능</span>:<button onClick={()=>setEdit(r)}>복구</button>}
   </article>)}
 </details>
 {query.trim()?null:review?<label>검토 사유 <select value={reason} onChange={e=>filter(e.target.value)}><option value="">전체 사유</option>{Array.from(new Set(pending.map(r=>r.reason))).map(k=><option key={k} value={k}>{k} ({pending.filter(r=>r.reason===k).length})</option>)}</select></label>:manual?null:<>
 <div className="ac-line">{months.map(m=><button key={m} aria-pressed={month===m} onClick={()=>{change(m);select("")}}>{m.slice(0,4)}년 {m.slice(5)}월</button>)}<span>이달 {list.length}건</span></div>
 <div className="ac-grid">{Array.from("일월화수목금토").map(k=><span key={k}>{k}</span>)}{Array.from({length:first.getUTCDay()},(_,i)=><i key={i}/>)}
 {Array.from({length},(_,i)=>{
 const d=month+"-"+String(i+1).padStart(2,"0"),items=list.filter(r=>r.day===d);
 const teams=Array.from(new Set(items.map(r=>r.squad))).sort((a,b)=>a-b).map(order=>{
 const entries=items.filter(r=>r.squad===order);
 const review=entries.filter(r=>r.reason&&!r.choice).length;
 const done=entries.length-review;
 return {order,review,done,total:done,overdue:false,extra:[]};
 });
 const count=items.filter(r=>r.reason&&!r.choice).length;
 return <button key={d} className="sq-cell" aria-label={d+" "+items.length+"건"+(count?" 미연결 "+count+"건":"")+" "+teams.map(description).join(" ")} aria-pressed={active===d} onClick={()=>select(d)}><b>{i+1}</b><TeamRows orders={monthOrders} items={teams} tones={tones} historical/></button>
 })}</div></>}
 <h3 className="font-bold">{query.trim()?"검색 결과":review?"검토 목록":manual?"지정 내역":active||month} · {detail.length}건</h3>
 {detail.map(r=><article key={r.id} className="rounded-xl border border-slate-700 bg-slate-900 p-3">
 <strong className={r.reason&&!r.choice?"text-amber-300":"text-teal-200"}><Squad order={r.squad} tones={tones}/> · 원본 {r.category} {r.shift&&!r.choice&&r.shift+" 추정"} · {r.people}명</strong>
 <p>{r.title}</p>
 {r.kind?<p>{r.day} · {r.clock} {r.kind} · 수정됨 · 등록번호 {r.id}</p>:<p>{r.choice?r.day+" "+(!r.shift&&(r.daily||specialCategory(r.category))?"특별점수 ":"")+r.choice.label+" · 관리자 지정":r.reason?(r.day?r.day+" "+r.time:"날짜 확인 필요")+" · 구분 미지정 · "+r.reason:r.time} · 등록번호 {r.id}</p>}
 <p className="text-sm text-slate-300">기존 입력 {r.stamp==="other"?"형식 확인 필요":r.stamp||"없음"} · 주차 {r.week} · 등록 {r.entered}</p>
 <HistoryEdit admin={!ownOnly} id={r.id} locked={r.settled}/> {r.reason&&!r.kind&&(!r.settled||!ownOnly)&&<button onClick={()=>setEdit(r)}>{r.choice?"지정 수정":"날짜 지정"}</button>}</article>)}
 </section>
}
