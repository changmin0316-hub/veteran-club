"use client";
import {createContext,useContext,useState,useEffect} from "react";
import {choices,labels,defaults,rank,type Settings} from "@/lib/role-colors";
import "./roles.css";
const Context=createContext<{ranks:Record<number,number>;tones:number[]}>({ranks:{},tones:defaults});
function Badge({index,tone,children}:{index:number;tone:number;children:React.ReactNode}){
 return <span className="vc-role-name" title={labels[index]} style={{color:choices[tone][1]}}>
 {index!==2&&<svg viewBox="0 0 24 24" role="img" aria-label={labels[index]} fill="currentColor">
 <path d={index===3?"M12 1l3.3 6.8 7.5 1.1-5.4 5.3 1.3 7.5L12 18.2l-6.7 3.5 1.3-7.5L1.2 8.9l7.5-1.1z":index===0?"M2 5l6 5 4-8 4 8 6-5-3 13H5zM5 20h14v2H5z":"M12 1L3 5v6q0 7 9 12 9-5 9-12V5z"}/></svg>}{children}</span>
}
export function RoleName({id,role,children}:{id:number;role?:string;children:React.ReactNode}){
 const {ranks,tones}=useContext(Context);
 const i=role?rank(role):ranks[id]??2;
 return <Badge index={i} tone={tones[i]}>{children}</Badge>
}
export function useStaff(){
 const {ranks,tones}=useContext(Context);
 const [only,set]=useState(false);
 return {only,set,show:(id:number)=>!only||(ranks[id]??2)!==2,
 color:(id:number)=>choices[tones[ranks[id]??2]][1],
 prefix:(id:number)=>["♛ ","◆ ","","★ "][ranks[id]??2],
 toggle:<button type="button" className="vc-staff-toggle" aria-pressed={only} onClick={()=>set(!only)}>운영진만 보기</button>}
}
export function RoleProvider({initial,ranks,admin,children}:{initial:Settings;ranks:Record<number,number>;admin:boolean;children:React.ReactNode}){
 const [saved,save]=useState(initial),[draft,edit]=useState<number[]|null>(null);
 const [note,msg]=useState(""),[busy,wait]=useState(false);
 const conflict=draft&&new Set(draft).size!==labels.length;
 useEffect(()=>{save(initial)},[initial]);

 async function submit(){
  if(!draft||busy||conflict)return;
  wait(true);
  try{
   const r=await fetch("/api/role-colors",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tones:draft,version:saved.version})});
   if(!r.ok){msg(r.status===409?"설정이 변경됐습니다. 새로고침 후 다시 선택하세요.":"색상을 저장할 수 없습니다.");return}
   save(await r.json());edit(null);msg("두 메뉴에 색상을 저장했습니다.");
  }catch{msg("저장 결과를 확인하려면 새로고침하세요.")}
  finally{wait(false)}
 }
 return <Context.Provider value={{ranks,tones:saved.tones}}>
 <div className="vc-role-bar">
 {[0,3,1,2].map(i=><Badge key={labels[i]} index={i} tone={saved.tones[i]}>{labels[i]}</Badge>)}
 {admin&&!draft&&<button type="button" onClick={()=>{edit([...saved.tones]);msg("")}}>권한별 색상 설정</button>}
 {admin&&draft&&<div className="vc-role-edit">
 <p>길드원 관리와 출석에 함께 적용됩니다. 군별 색상은 그대로 유지됩니다.</p>
 {[0,3,1,2].map(i=><label key={labels[i]}><Badge index={i} tone={draft[i]}>{labels[i]}</Badge>
 <select aria-label={labels[i]+" 색상"} value={draft[i]} disabled={busy} onChange={e=>edit(draft.map((x,j)=>i===j?Number(e.target.value):x))}>
 {choices.map(([name],k)=><option key={name} value={k}>{name}</option>)}</select></label>)}
 {conflict&&<p role="alert">권한마다 다른 색을 선택하세요.</p>}
 <button type="button" disabled={busy} onClick={()=>edit([...defaults])}>기본색</button>
 <button type="button" disabled={busy} onClick={()=>{edit(null);msg("")}}>취소</button>
 <button type="button" disabled={busy||!!conflict||draft.every((x,i)=>x===saved.tones[i])} onClick={submit}>색상 저장</button>
 </div>}
 {note&&<span role="status">{note}</span>}
 </div>{children}</Context.Provider>
}
