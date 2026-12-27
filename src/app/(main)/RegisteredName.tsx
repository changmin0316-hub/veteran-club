"use client";
import { useState } from "react";

export default function RegisteredName({value,label,url,onSaved,limit=100}:{
  value:string; label:string; url:string; onSaved:(name:string)=>void; limit?:number;
}) {
  const [draft,setDraft]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const action=label==="분배 이벤트"?"제목":"이름";
  async function save(){
    const name=draft?.trim();
    if(!name || busy || name===value)return;
    setBusy(true);
    setError("");
    try {
      const res=await fetch(url,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})});
      if(!res.ok){
        const data=await res.json().catch(()=>({}));
        setError(data.message || "저장에 실패했습니다.");
        return;
      }
      onSaved(name);
      setDraft(null);
    } catch {setError("저장 결과를 새로고침해서 확인해 주세요.");}
    finally {setBusy(false);}
  }
  return <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 whitespace-normal text-sm">
    {draft===null ? <>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{value}</span>
      <button type="button" className="vc-btn" aria-label={value+" "+action+" 수정"}
        onClick={()=>{setDraft(value);setError("");}}>{action} 수정</button>
    </> : <>
      <label className="w-full min-w-0 text-xs">{label} {action} (최대 {limit}자)
        <input autoFocus className="block w-full min-w-0 rounded border p-2 text-base" value={draft}
          maxLength={limit} disabled={busy} onChange={e=>setDraft(e.target.value)}
          onKeyDown={e=>{
            if(e.nativeEvent.isComposing || busy)return;
            if(e.key==="Enter"){e.preventDefault();void save();}
            if(e.key==="Escape")setDraft(null);
          }}/>
      </label>
      <button type="button" className="vc-btn" disabled={busy || !draft.trim() || draft.trim()===value}
        onClick={save}>{busy?"저장 중…":action+" 저장"}</button>
      <button type="button" className="vc-btn" disabled={busy} onClick={()=>setDraft(null)}>취소</button>
      {error && <span role="alert" className="w-full">{error}</span>}
    </>}
  </span>;
}
