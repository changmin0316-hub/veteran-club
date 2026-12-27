"use client";

import { createContext, useContext, useState } from "react";

export const TitleContext = createContext<{
  titles: Record<number, string>;
  update: (id: number, title: string) => void;
}>({titles:{},update:()=>{}});

export default function AttendanceTitle({id, initial, editable}: {
  id:number; initial?:string; editable:boolean;
}) {
  const {titles,update} = useContext(TitleContext);
  const title = titles[id] ?? initial ?? "";
  const [draft,setDraft] = useState<string|null>(null);
  const [previous,setPrevious] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function save() {
    if (busy || draft===null) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/attendance/title", {
        method:"PATCH", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({sessionId:id,previous,title:draft}),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message); return; }
      update(id,data.title);
      setDraft(null);
    } catch { setError("저장 결과를 새로고침해서 확인해 주세요."); }
    finally { setBusy(false); }
  }
  if (!editable && !title) return null;
  return <div className="my-2 flex min-w-0 flex-wrap items-center gap-2 text-sm" style={{overflowWrap:"anywhere"}}>
    {draft===null || !editable ? <>
      {title && <strong className="min-w-0">{title}</strong>}
      {editable && <button type="button" className="vc-btn" onClick={()=>{setPrevious(title);setDraft(title);setError("");}}>제목 수정</button>}
    </> : <>
      <label className="w-full min-w-0">출석 제목 (비우면 삭제)
        <input autoFocus className="block w-full rounded border p-2" maxLength={50}
          value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}
          onKeyDown={e=>{
            if(e.nativeEvent.isComposing || busy) return;
            if(e.key==="Enter"){e.preventDefault();void save();}
            if(e.key==="Escape") setDraft(null);
          }}/>
      </label>
      <button type="button" className="vc-btn" disabled={busy} onClick={save}>{busy?"저장 중…":"제목 저장"}</button>
      <button type="button" className="vc-btn" disabled={busy} onClick={()=>setDraft(null)}>취소</button>
      {error && <p role="alert">{error}</p>}
    </>}
  </div>;
}
