"use client";
import {useState,useRef,useEffect} from "react";
import "./calendar.css";

type Choice={day:string;label:string;revision:string};
export type HistoricRow={daily:boolean;revision:string|null;choice:Choice|null;id:number;day:string;time:string;shift:string;reason:string;squad:number;week:string;stamp:string;entered:string;category:string;people:number};
function Editor({row:r,close,complete}:{row:HistoricRow;close:()=>void;complete:(choice:Choice|null,revision:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const daily=r.daily;
 const max=r.entered.slice(0,10);
 const [date,dateSet]=useState(r.choice?.day??(r.day<=max?r.day:""));
 const [label,labelSet]=useState(r.choice?.label??(daily?"":r.time));
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[undo,ask]=useState(false);
 useEffect(()=>{dialog.current?.showModal()},[]);
 async function save(){
   if(busy)return;
   setBusy(true);setError("");
   try{
     const res=await fetch("/api/attendance/history",{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({id:r.id,revision:r.revision,choice:undo?null:{day:date,label}})});
     const data=await res.json();
     if(!res.ok){setError(data.message);return}
     complete(undo?null:{day:date,label,revision:data.revision},data.revision);
   }catch{setError("저장 상태를 확인하려면 새로고침하세요.")}
   finally{setBusy(false)}
 }
 return <dialog ref={dialog} aria-label="출석 지정" onCancel={e=>{e.preventDefault();if(!busy)close()}}
   className="m-auto w-[min(92vw,26rem)] max-h-[90dvh] overflow-auto rounded-2xl bg-slate-900 p-5 text-slate-100 backdrop:bg-black/70">
   <h3 className="text-lg font-bold">{r.squad}군 · {r.category} · {r.people}명</h3>
   <p>등록번호 {r.id} · {r.reason}</p>
   <p className="text-sm text-slate-300">기존 입력 {r.stamp||"없음"} · 등록 {r.entered}</p>
   {undo?<p className="my-4">지정을 해제하고 직접 확인 목록으로 돌릴까요?</p>:<>
   <label className="my-3 block">출석 날짜<input className="block w-full" type="date" min="2026-10-21" max={max} value={date} disabled={busy} onChange={e=>dateSet(e.target.value)}/></label>
   {daily?<div className="grid grid-cols-2 gap-2">{["출근","퇴근"].map(x=><button key={x} disabled={busy} aria-pressed={label===x} onClick={()=>labelSet(x)}>{x}</button>)}</div>:
   <label>출석 시각<input className="block w-full" type="time" value={label} disabled={busy} onChange={e=>labelSet(e.target.value)}/></label>}
   <p className="my-3 text-sm text-teal-200">{date||"날짜 선택"} · {label||"구분 선택"} · 달력에만 반영</p>
   {r.choice&&<button disabled={busy} onClick={()=>{ask(true);setError("")}}>지정 해제</button>}</>}
   {error&&<p role="alert" className="text-amber-200">{error}</p>}
   <div className="mt-4 flex justify-end gap-2"><button disabled={busy} onClick={close}>취소</button>
   <button aria-pressed="true" disabled={busy||(!undo&&(!label||date<"2026-10-21"||date>max))} onClick={save}>{busy?"처리 중…":undo?"해제 확인":"지정 저장"}</button></div>
 </dialog>
}
export default function HistoryCalendar({rows:initial,ownOnly}:{rows:HistoricRow[];ownOnly:boolean}) {
 const [source,setSource]=useState(initial),[edit,setEdit]=useState<HistoricRow|null>(null),[message,notify]=useState("");
 const [manual,onlyManual]=useState(false);
 const rows=source.map(r=>r.choice?{...r,day:r.choice.day,time:r.choice.label,shift:r.daily?r.choice.label:""}:r);
 const [guild,pick]=useState(0),[review,toggle]=useState(false),[reason,filter]=useState("");
 const subset=rows.filter(r=>!guild||r.squad===guild);
 const linked=subset.filter(r=>!r.reason||r.choice),pending=subset.filter(r=>r.reason&&!r.choice);
 const months=Array.from(new Set(rows.map(r=>r.entered.slice(0,7)).concat(rows.filter(r=>r.day).map(r=>r.day.slice(0,7))))).sort();
 const [month,change]=useState(months[months.length-1]??'2026-12'),[day,select]=useState("");
 const list=linked.filter(r=>r.day.startsWith(month)).sort((a,b)=>a.day.localeCompare(b.day)||a.time.localeCompare(b.time));
 const active=day||list[list.length-1]?.day;
 const first=new Date(month+"-01T00:00:00Z");
 const length=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const detail=review?pending.filter(r=>!reason||r.reason===reason):manual?linked.filter(r=>r.choice):list.filter(r=>r.day===active).sort((a,b)=>Number(a.shift==="퇴근")-Number(b.shift==="퇴근"));
 function finish(choice:Choice|null,revision:string){
   if(!edit)return;
   setSource(old=>old.map(r=>r.id===edit.id?{...r,choice,revision}:r));
   notify("등록번호 "+edit.id+(choice?" · "+choice.day+" "+choice.label+" 지정 완료":" · 지정 해제 완료"));
   if(choice){change(choice.day.slice(0,7));select(choice.day)}
   filter("");toggle(!choice);onlyManual(false);setEdit(null);
   window.scrollTo(0,0);
 }
 return <section className="ac mx-auto max-w-4xl space-y-4">
 <a className="vc-btn" href="/attendance">← 출석 달력으로 돌아가기</a>
 <h2 className="text-xl font-bold">과거 출석 달력</h2>
 <p className="ac-note">직접 확인에서 날짜와 출퇴근을 지정하세요. 특별점수와 쟁은 시각을 지정합니다. 달력에만 표시되며 기존 출석과 정산은 유지됩니다.</p>
 {message&&<p role="status" className="text-teal-200">{message}</p>}
 {edit&&<Editor row={edit} close={()=>setEdit(null)} complete={finish}/>}
 <div className="ac-line">{ownOnly ? <strong>{rows.length?rows[0].squad+"군 · 내 소속 기록":"내 소속 군에 과거 출석 기록이 없습니다."}</strong> :
 [0,...Array.from(new Set(rows.map(r=>r.squad))).sort((a,b)=>a-b)].map(i=><button key={i} aria-pressed={i===guild} onClick={()=>{pick(i);select("");filter("")}}>{i?i+"군":"전체"}</button>)}<span>전체 {subset.length}건</span></div>
 <div className="ac-line"><button aria-pressed={!review&&!manual} onClick={()=>{toggle(false);onlyManual(false)}}>달력 {linked.length}건</button><button aria-pressed={review} onClick={()=>{toggle(true);onlyManual(false)}}>직접 확인 {pending.length}건</button>
 <button aria-pressed={manual} onClick={()=>{toggle(false);onlyManual(true)}}>지정 완료 {linked.filter(r=>r.choice).length}건</button></div>
 {review?<label>검토 사유 <select value={reason} onChange={e=>filter(e.target.value)}><option value="">전체 사유</option>{Array.from(new Set(pending.map(r=>r.reason))).map(k=><option key={k} value={k}>{k} ({pending.filter(r=>r.reason===k).length})</option>)}</select></label>:manual?null:<>
 <div className="ac-line">{months.map(m=><button key={m} aria-pressed={month===m} onClick={()=>{change(m);select("")}}>{m.slice(0,4)}년 {m.slice(5)}월</button>)}<span>이달 {list.length}건</span></div>
 <div className="ac-grid">{Array.from("일월화수목금토").map(k=><span key={k}>{k}</span>)}{Array.from({length:first.getUTCDay()},(_,i)=><i key={i}/>)}
 {Array.from({length},(_,i)=>{
 const d=month+"-"+String(i+1).padStart(2,"0"),items=list.filter(r=>r.day===d);
 return <button key={d} aria-label={d+" "+items.length+"건"} aria-pressed={active===d} onClick={()=>select(d)}><b>{i+1}</b><small style={{display:"block",color:"#8bdecf"}}>{items.length?items.length+"건":" "}</small></button>
 })}</div></>}
 <h3 className="font-bold">{review?"검토 목록":manual?"지정 내역":active||month} · {detail.length}건</h3>
 {detail.map(r=><article key={r.id} className="rounded-xl border border-slate-700 bg-slate-900 p-3">
 <strong className={review?"text-amber-300":"text-teal-200"}>{r.squad}군 · {r.category} {r.shift&&!r.choice&&r.shift+" 추정"} · {r.people}명</strong>
 <p>{review?r.reason:r.choice?r.day+" "+r.choice.label+" · 관리자 지정":r.time} · 등록번호 {r.id}</p>
 <p className="text-sm text-slate-300">기존 입력 {r.stamp==="other"?"형식 확인 필요":r.stamp||"없음"} · 주차 {r.week} · 등록 {r.entered}</p>
 {r.reason&&<button onClick={()=>setEdit(r)}>{r.choice?"지정 수정":"날짜 지정"}</button>}</article>)}
 </section>
}
