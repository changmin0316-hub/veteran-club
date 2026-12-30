"use client";
import { useState,useEffect } from "react";
import {useRouter} from "next/navigation";
type Notice={two:string[],url:string}
export default function NoticeBoard({rows,notices,admin,checked,error}:{rows:string,notices:Notice[],admin:boolean,checked:string,error:boolean}){
 const router=useRouter()
 const [choice,pick]=useState("")
 const [busy,setBusy]=useState(false)
 const [msg,say]=useState("")
 const [today,date]=useState(()=>new Date(Date.now()+32400000).toISOString().slice(0,10))
 useEffect(()=>{
   const rollover=()=>date(new Date(Date.now()+32400000).toISOString().slice(0,10))
   const timer=setInterval(rollover,60000)
   return ()=>clearInterval(timer)
 },[])
 const current=notices.find(n=>n.two[0]<=today&&today<n.two[1])
 const active=notices.find(n=>n.two[0]===choice)??current??notices.find(n=>n.two[0]<=today)??notices[0]
 const index=notices.indexOf(active)
 async function sync(){
 setBusy(true);say("")
 try{
 const r=await fetch("/api/matching/sync",{method:"POST"})
 say(r.ok?"확인 완료":r.status===429?"30초 뒤 다시 시도하세요.":"갱신 실패 · 이전 자료 유지")
 router.refresh()
 }catch{say("연결 실패 · 이전 자료 유지")}finally{setBusy(false)}
 }
 return <>
 {active?<iframe key={JSON.stringify(active)+String(active===current)} id="matchBoard" data-guilds={rows} data-notice={JSON.stringify(active)} data-current={String(active===current)} src="/matching-board.html?v=official1" title="어비스 2~5층 매칭 보드" className="block h-[72svh] w-full border-0 md:h-[80vh]"/>:<p className="p-4">검증된 공식 공지를 기다리고 있습니다.</p>}
 <details className="border-t border-neutral-200 text-sm">
 <summary className="cursor-pointer px-4 py-3 text-neutral-500">공지 이력{admin?" · 즉시 갱신":""}{error?" · 갱신 실패":!current?" · 이번 주 확인 대기":active!==current?" · 지난 공지 또는 예정 공지 선택 중":""}</summary>
 <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
 <span role="status">{busy?"공식 공지 확인 중…":msg|| (error?"갱신 실패 · 이전 자료 유지":"공식 공지")} {checked&&" · 확인 "+checked+" KST"}</span>
 {!current&&<strong>이번 주 확인 대기</strong>}
 {active&&<>
 <select className="max-w-full" aria-label="공지 주차" value={active.two[0]} onChange={e=>pick(e.target.value===current?.two[0]?"":e.target.value)}>
 {notices.map(n=><option key={n.two[0]} value={n.two[0]}>{n===current?"이번 주":n.two[0]>today?"예정":"지난 공지"} · {n.two[0]} ~ {n.two[1]}</option>)}
 </select>
 {index===0&&<span>다음 공지 대기</span>}
 <a className="underline py-2" href={active.url} target="_blank" rel="noreferrer">공식 원문 ↗</a>
 </>}
 {admin&&<button type="button" disabled={busy} onClick={sync} className="rounded-lg border px-3 py-2">즉시 갱신</button>}
 </div>
 </details>
 </>
}
