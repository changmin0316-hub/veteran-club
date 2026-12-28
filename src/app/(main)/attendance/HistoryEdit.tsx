"use client";
import {RoleName,useStaff} from "../RoleNames";
import {useEffect,useRef,useState} from "react";

type Draft={day:string;clock:string;kind:string;title:string;members:number[]};
type Snapshot=Draft&{names:string[]};
type Data={previous:Draft;options:{id:number;name:string;local:boolean}[];missing:number[];stamp:string;
 revision:string|null;entered:string;settled:boolean;editable:boolean;category:string;
 logs:{actor:string;changed:string;previous:Snapshot;current_data:Snapshot}[]};
function summary(d:Snapshot){
 return [d.day,d.clock,d.kind,d.title||"제목 없음",d.names.join(", ")].filter(Boolean).join(" · ");
}
export default function HistoryEdit({id,locked,admin}:{id:number;locked?:boolean;admin:boolean}){
 const [open,set]=useState(false);
 return <><button type="button" onClick={()=>set(true)}>{locked?(admin?"정산 완료 · 출석 수정":"정산 완료 · 이력 보기"):"과거 출석 수정"}</button>
 {open&&<Form id={id} close={()=>set(false)}/>}</>;
}
function Form({id,close}:{id:number;close:()=>void}){
 const staff=useStaff();
 const dialog=useRef<HTMLDialogElement>(null);
 const [data,load]=useState<Data>(),[draft,set]=useState<Draft>(),[q,search]=useState("");
 const [busy,wait]=useState(false),[error,warn]=useState("");
 const url="/api/attendance/history/edit";
 useEffect(()=>{
   dialog.current?.showModal();
   const ctl=new AbortController();
   fetch(url+"?id="+id,{cache:"no-store",signal:ctl.signal}).then(async res=>{
     const x=await res.json();
     if(!res.ok)return warn(x.message);
     load(x);set(x.previous);
   }).catch(()=>{if(!ctl.signal.aborted)warn("기록을 불러오지 못했습니다.")});
   return ()=>ctl.abort();
 },[id]);
 const shift=draft?.kind==="출근"||draft?.kind==="퇴근";
 async function save(){
   if(!draft||busy||!data||!data.editable)return;
   wait(true);warn("");
   try{
     const res=await fetch(url,{method:"PATCH",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({id,revision:data.revision,...draft})});
     const payload=await res.json();
     if(!res.ok){warn(payload.message);return}
     location.assign("/attendance?view=history&date="+draft.day+"&saved="+id);
   }catch{warn("저장 결과를 다시 확인하세요.")}
   finally{wait(false)}
 }
 return <dialog className="history-form" aria-label="과거 출석 수정" ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <header><strong>과거 출석 · #{id}</strong><button onClick={close} disabled={busy}>닫기</button></header>
 {data&&draft?<section>
 <p>기존 입력 {data.stamp||"없음"} · 점수 기준 {data.category}</p>
 <p className="text-amber-200">{!data.editable?"정산 완료 · 조회만 가능합니다.":data.settled?"최고관리자 정정 · 달력과 개인별 표시만 바뀝니다. 원본·누적 점수·완료된 정산 금액은 유지됩니다.":"달력과 개인별 출석 표시만 수정합니다. 원본·누적 점수·정산은 유지됩니다."}</p>
 <fieldset disabled={busy||!data.editable}>
 <label>제목<input value={draft.title} maxLength={50} placeholder="선택 입력" onChange={e=>set({...draft,title:e.target.value})}/></label>
 <label>출석 날짜<input type="date" min="2026-10-21" max={data.entered} value={draft.day} onChange={e=>set({...draft,day:e.target.value})}/></label>
 <label>출석 구분<select value={draft.kind} onChange={e=>set({...draft,kind:e.target.value})}>
 <option value="">구분 선택</option>{["출근","퇴근","쟁 출석","기타 출석","특별점수"].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>출석 시간{shift?" (선택)":""}<input type="time" value={draft.clock} onChange={e=>set({...draft,clock:e.target.value})}/></label>
 {data.missing.length>0 && <aside className="rounded-lg border border-amber-500/50 bg-amber-950/30 p-3 text-sm text-amber-100">
   <strong>현재 명단에 없는 참석자 {data.missing.length}명 · 유지</strong>
   <p>기존 참석 인원에 포함되며, 수정해도 그대로 남습니다.</p>
   <details><summary>기존 회원 번호 보기</summary>
     <p className="break-words">{data.missing.map(id=>"#"+id).join(" · ")}</p>
   </details>
 </aside>}
 <label>참석자 {draft.members.length}명{data.missing.length>0 && ` (명단 ${draft.members.length-data.missing.length}명 + 유지 ${data.missing.length}명)`}<input type="search" placeholder="닉네임 검색" value={q} onChange={e=>search(e.target.value)}/></label>
 {staff.toggle}<div className="history-names">{data.options.filter(o=>staff.show(o.id)&&o.name.toLowerCase().includes(q.trim().toLowerCase())).map(o=>
 <label key={o.id}><input type="checkbox" checked={draft.members.includes(o.id)} onChange={e=>set({...draft,members:e.target.checked?[...draft.members,o.id]:draft.members.filter(i=>i!==o.id)})}/><RoleName id={o.id}>{o.name}</RoleName>{!o.local&&" (이전 소속)"}</label>)}</div>
 </fieldset>
 <details><summary>수정 이력 {data.logs.length}건</summary>{data.logs.map((l,i)=><article key={i} className="my-3">
 <strong>{l.actor} · {new Date(l.changed).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})}</strong>
 <p>변경 전 · {summary(l.previous)}</p><p className="text-teal-200">변경 후 · {summary(l.current_data)}</p></article>)}</details>
 </section>:!error&&<p>불러오는 중…</p>}
 <footer>{error&&<p role="alert" className="text-amber-200">{error}</p>}
 {draft&&data?.editable&&<button className="ac-primary w-full" disabled={busy||!draft.day||!draft.kind||(!shift&&!draft.clock)||!draft.members.length||JSON.stringify(draft)===JSON.stringify(data.previous)} onClick={save}>{busy?"저장 중…":"수정 저장"}</button>}</footer>
 </dialog>
}
