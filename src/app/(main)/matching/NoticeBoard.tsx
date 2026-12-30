"use client";
import { useState,useEffect } from "react";
import {useRouter} from "next/navigation";
import styles from './NoticeBoard.module.css'
type Notice={two:string[],url:string}
export default function NoticeBoard({manager,rows,notices,admin,checked,error}:{manager:boolean,rows:string,notices:Notice[],admin:boolean,checked:string,error:boolean}){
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
 async function sync(){
 setBusy(true);say("")
 try{
 const r=await fetch("/api/matching/sync",{method:"POST"})
 say(r.ok?"공식 공지 확인 완료":r.status===429?"30초 뒤 다시 시도하세요.":"갱신 실패 · 이전 자료 유지")
 router.refresh()
 }catch{say("연결 실패 · 이전 자료 유지")}finally{setBusy(false)}
 }
 const offset=(days:number)=>new Date(Date.parse(today)+days*86400000).toISOString().slice(0,10)
 const weeks=[-7,0,7].map(d=>notices.find(n=>n.two[0]<=offset(d)&&offset(d)<n.two[1]))
 const short=(d:string)=>d.slice(5,10).replace("-","/")
 const period=(n:Notice)=>short(n.two[0])+" – "+short(n.two[1])
 const last=checked?new Date(Date.parse(checked)+32400000).toISOString():""
 const pending=!current||!checked
 const failed=error||msg.includes("실패")
 return <>
 <section className={styles.panel} aria-label="주차별 매칭표">
   <div className={styles.line}>
     <h2>주차별 매칭표</h2>
     <span role="status" className={styles.badge} data-state={busy?"wait":failed?"error":pending?"wait":"ok"}>
       {busy?"확인 중":failed?"갱신 실패":!current?"이번 주 공지 대기":!checked?"확인 대기":"이번 주 반영 완료"}
     </span>
   </div>
   <div className={styles.meta}>
     <span>자동 갱신 <b>매일 낮 12시</b> (한국 시간)</span>
     <span>마지막 확인 <b>{last?<time dateTime={checked} title={last.slice(0,10)+" "+last.slice(11,19)+" KST"}>{short(last)} {last.slice(11,16)}</time>:"기록 없음"}</b></span>
   </div>
   <div className={styles.weeks}>
     {weeks.map((n,i)=><button type="button" key={i} disabled={!n} aria-pressed={!!n&&n===active}
       data-current={i===1} onClick={()=>pick(i===1?"":n!.two[0])}>
       {["지난주","이번 주","다음 주"][i]}
       <span>{n?period(n):i===0?"기록 없음":"공지 대기"}</span>
     </button>)}
   </div>
   <div className={styles.actions}>
     {active&&<>
       <select aria-label="주차별 매칭표 선택" value={active.two[0]} onChange={e=>pick(e.target.value===current?.two[0]?"":e.target.value)}>
         {notices.map(n=><option key={n.two[0]} value={n.two[0]}>{n===current?"이번 주":n.two[0]>today?"예정":"이전"} · {n.two[0]} ~ {n.two[1]}</option>)}
       </select>
       <a href={active.url} target="_blank" rel="noreferrer">공식 공지 ↗</a>
     </>}
     {admin&&<button type="button" disabled={busy} onClick={sync}>즉시 갱신</button>}
   </div>
   {msg&&<div role="status">{msg}</div>}
   {active&&active!==current&&<div className={styles.hint}>현재 보는 자료는 {active.two[0]>today?"예정":"이전"} 매칭표입니다.</div>}
 </section>
 <p className="flex flex-wrap items-center justify-between gap-x-2 px-3 py-2 text-[13px] text-neutral-500 md:hidden">
   보드 안에서 위아래로 스크롤하세요.
   {manager && <a className="py-3 underline" href="#match-list">서버별 길드 보기 ↓</a>}
 </p>

 {active?<iframe key={JSON.stringify(active)+String(active===current)} id="matchBoard" data-guilds={rows} data-notice={JSON.stringify(active)} data-current={String(active===current)} src="/matching-board.html?v=official1" title="어비스 2~5층 매칭 보드" className="block h-[72svh] w-full border-0 md:h-[80vh]"/>:<p className="p-4">검증된 공식 공지를 기다리고 있습니다.</p>}
 </>
}
