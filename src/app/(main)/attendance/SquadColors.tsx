"use client";
import {useState} from "react";
import {hue,palette,type ColorSettings,type Colors} from "@/lib/calendar-colors";

export function Squad({order,tones}:{order:number;tones:number[]}) {
  return <span className="sq-tag" style={{color:hue(tones,order)}}>{order}군</span>;
}

export function ColorBar({value,editable,save}:{value:Colors;editable:number[];save:(c:Colors)=>void}){
 const [draft,setDraft]=useState<number[]|null>(null);
 const [busy,setBusy]=useState(false),[note,setNote]=useState("");
 const conflict=draft && new Set(draft).size!==3;
 async function submit(){
   if(!draft||busy||conflict)return;
   setBusy(true);
   try{
     const res=await fetch("/api/attendance/colors",{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({tones:draft,version:value.version})});
     const result=await res.json();
     if(!res.ok){setNote(result.message);return}
     save(result);setDraft(null);setNote("색상을 저장했습니다.");
   }catch{setNote("저장 결과를 확인하려면 새로고침하세요.")}
   finally{setBusy(false)}
 }
 return <div className="sq-bar">
   <div className="ac-line">{value.tones.map((_,i)=><Squad key={i} order={i+1} tones={value.tones}/>)}
    {editable.length>0&&!draft&&<button className="ac-end" onClick={()=>{setDraft([...value.tones]);setNote("")}}>군별 색상 설정</button>}
   </div>
   {draft&&<div className="sq-editor">
    <p>저장하면 모든 길드원의 달력에 적용됩니다. 다른 군과 겹치지 않는 색을 선택하세요.</p>
    {draft.map((v,i)=>editable.includes(i+1)&&<label key={i}><Squad order={i+1} tones={draft}/>
      <select aria-label={i+1+"군 색상"} disabled={busy} value={v} onChange={e=>{
        setDraft(draft.map((x,j)=>i===j?Number(e.target.value):x));setNote("");
      }}>{palette.map(([name],k)=><option key={k} value={k}>{name}</option>)}</select>
    </label>)}
    {conflict&&<p role="alert">다른 군과 같은 색입니다.</p>}
    <div className="ac-line"><button disabled={busy} onClick={()=>{setDraft(null);setNote("")}}>취소</button>
      <button disabled={busy||!!conflict||draft.every((x,i)=>x===value.tones[i])} onClick={submit}>{busy?"저장 중…":"색상 저장"}</button>
    </div>
   </div>}
   {note&&<p role="status">{note}</p>}
 </div>
}

export type TeamLine={order:number;done:number;total:number;overdue:boolean;review:number;extra:{tag:string;done:number;total:number;late:boolean}[]};
export function description(t:TeamLine){
 return t.order+"군 "+(t.total?(t.done===t.total?"완료 ":t.overdue?"미등록 ":"예정 ")+t.done+"/"+t.total:"")
  +t.extra.map(e=>" "+(e.tag==="특"?"특별점수":e.tag==="쟁"?"쟁 출석":"기타 출석")+" "+(e.late?"미등록 ":e.done===e.total?"완료 ":"예정 ")+e.done+"/"+e.total).join("")+(t.review?" 미연결 "+t.review+"건":"");
}
export function TeamRows({items,orders,tones,historical=false}:{orders:number[];historical?:boolean;items:TeamLine[];tones:ColorSettings["tones"]}){
 if(!items.length)return null;
 return <span className="sq-rows" style={{gridTemplateRows:"repeat("+orders.length+",1fr)"}}>{items.map(t=>{
   const full=t.total>0&&t.done===t.total;
   return <span key={t.order} className="sq-row" title={description(t)} style={{color:hue(tones,t.order),gridRow:orders.indexOf(t.order)+1}}>
    <span className="sq-core"><span>{t.order}군</span>
    {historical&&t.done>0&&<span>{t.done}건</span>}
    {!historical&&t.total>0&&<span className={!full&&t.overdue?"sq-late":""}>
      {full?"✓":t.overdue?"!":t.done===0?"예":""}
      <span className={full||t.done===0?"sq-long":""}>{t.done}/{t.total}</span>
    </span>}</span>
    {t.extra.map(e=><span key={e.tag} className={e.late?"sq-extra sq-late":"sq-extra"}>{e.tag}{e.late?"!":e.done===e.total?"✓":"예"}</span>)}
    {t.review>0&&<span className="sq-pending">확인 {t.review}</span>}
   </span>
 })}</span>
}
