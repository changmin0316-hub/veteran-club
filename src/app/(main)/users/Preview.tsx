"use client";
import {useRef,useState,useEffect} from "react";
import Link from "next/link";
import type {MemberRow} from "./UsersClient";
import styles from "./Preview.module.css";

import {loadPhotos,type Photos} from "./preview-cache";
const tapPreview=()=>window.matchMedia("(hover: none), (pointer: coarse), (max-width: 767px)").matches;
export default function Preview({member:m,children}:{member:Pick<MemberRow,"id"|"name"|"skill1"|"skill2">;children:React.ReactNode}){
  const trigger=useRef<HTMLAnchorElement>(null), panel=useRef<HTMLDivElement>(null);
  const intent=useRef<{time:number;request:Promise<Photos>}|null>(null);
  function prime(){
    const request=loadPhotos(m.id);
    const pending={time:Date.now(),request}; intent.current=pending; window.setTimeout(()=>{if(intent.current===pending)intent.current=null},150);
    void request.catch(()=>{});
  }
  const timer=useRef<number|undefined>(undefined), pinned=useRef(false);
  const [open,setOpen]=useState(false);
  const [photos,setPhotos]=useState<Photos|null|"error">(null);
  function cancel(){window.clearTimeout(timer.current)}
  function close(){
    cancel(); intent.current=null; pinned.current=false;
    panel.current?.hidePopover?.();
    setOpen(false);setPhotos(null);
  }
  function show(){
    cancel();
    const box=panel.current, btn=trigger.current;
    if(!box||!btn||!box.showPopover||box.matches(":popover-open"))return;
    box.showPopover();
    const r=btn.getBoundingClientRect();
    const x=r.right+10+box.offsetWidth<document.documentElement.clientWidth-12?r.right+10:r.left-10-box.offsetWidth;
    box.style.left=Math.max(12,x)+"px";
    const below=r.top<innerHeight/2;
    const gap=Math.max(12,Math.floor((below?r.top:innerHeight-r.bottom)-70));
    box.style.top=below?gap+"px":"auto";
    box.style.bottom=below?"auto":gap+"px";
    box.style.maxHeight=(innerHeight-gap-14)+"px";
    setOpen(true);
  }
  function leave(){cancel();if(!pinned.current)timer.current=window.setTimeout(close,200)}
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  useEffect(()=>{
    if(!open)return;
    let current=true;
    const started=intent.current;
    intent.current=null;
    (started && Date.now()-started.time<150 ? started.request : loadPhotos(m.id)).then(data=>{if(current)setPhotos(data)})
      .catch(()=>{if(current)setPhotos("error")});
    const hidden=()=>{if(document.hidden)close()};
    document.addEventListener("visibilitychange",hidden);
    const scroll=(e:Event)=>{if(!pinned.current && !panel.current?.contains(e.target as Node))close()};
    document.addEventListener("scroll",scroll,true);
    const resize=()=>{if(!pinned.current)close();else if(panel.current){panel.current.style.top="12px";panel.current.style.bottom="auto";panel.current.style.maxHeight="calc(100dvh - 26px)"}};
    window.addEventListener("resize",resize);
    return ()=>{current=false;document.removeEventListener("visibilitychange",hidden);document.removeEventListener("scroll",scroll,true);window.removeEventListener("resize",resize)};
  },[open,m.id]);
  return <>
    <Link href={"/users/"+m.id} prefetch={false} className={styles.trigger} ref={trigger} data-preview-id={m.id} aria-expanded={open}
      aria-label={m.name+" 장비·스킬 미리보기 및 개인 정보 수정"}
      onPointerEnter={e=>{if(e.pointerType==="mouse" && !window.matchMedia("(max-width: 767px)").matches){cancel();timer.current=window.setTimeout(()=>{prime();timer.current=window.setTimeout(show,22)},18)}}}
      onPointerLeave={leave}
      onFocus={e=>{if(e.currentTarget.matches(":focus-visible") && !tapPreview())show()}}
      // Keep the mobile keyboard spacer until click, so blur cannot move the link under the pointer.
      onMouseDown={e=>{if(e.button===0 && tapPreview() && document.activeElement instanceof HTMLInputElement)e.preventDefault()}}
      onBlur={e=>{if(!panel.current?.contains(e.relatedTarget as Node))leave()}}
      onPointerDown={e=>{if(e.isPrimary && e.button===0 && tapPreview())prime()}}
      onClick={e=>{if(panel.current?.showPopover && tapPreview() && !pinned.current){
        e.preventDefault();
        if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur();
        pinned.current=true;
        show();
      }}}>{children}</Link>
    <div popover="auto" ref={panel} role="dialog" aria-label={m.name+" 미리보기"} className={styles.panel}
      onToggle={e=>{if(e.newState==="closed")close()}}
      onPointerEnter={cancel} onPointerLeave={leave}>
      {open&&<>
        <div className={styles.head}><strong>{m.name}</strong><button type="button" onClick={close} aria-label="미리보기 닫기">닫기</button></div>
        <Link href={"/users/"+m.id} prefetch={false} className="text-sky-300 underline">개인 정보 수정</Link>
        <div className={styles.skills}>{[m.skill1,m.skill2].map((v,i)=><span key={i} data-on={v}>{i+1}전스 · {v?"보유":"미보유"}</span>)}</div>
        {!photos?<p role="status">사진 불러오는 중…</p>:photos==="error"?<p>사진을 불러오지 못했습니다.</p>:
          (["equip","heaven"] as const).map(k=><section key={k}>
            <h3>{k==="equip"?"장비":"헤븐스톤"}</h3>
            {photos[k]?<img src={photos[k]} alt={k==="equip"?"장비 사진":"헤븐스톤 사진"}/>:<p>등록된 사진이 없습니다.</p>}
          </section>)}
      </>}
    </div>
  </>;
}
