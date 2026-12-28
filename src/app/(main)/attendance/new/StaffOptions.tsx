"use client";
import {useState} from "react";
import {extras,type Rules} from "@/lib/staff-required";
export default function StaffOptions({rules,save,disabled}:{rules:Rules;save:(value:Rules)=>void;disabled:boolean}){
 const [draft,edit]=useState<Rules|null>(null);
 const [busy,wait]=useState(false),[note,msg]=useState("");
 async function submit(){
  if(!draft||busy||disabled)return;
  wait(true);
  try{
   const res=await fetch("/api/attendance/staff-required",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
   if(!res.ok){msg(res.status===409?"설정이 변경됐습니다. 새로고침 후 다시 확인하세요.":"최고관리자 권한을 확인하세요.");return}
   save(await res.json());edit(null);msg("모든 군의 신규 출석에 적용했습니다.");
  }catch{msg("저장 결과를 확인하려면 새로고침하세요.")}
  finally{wait(false)}
 }
 return <div className="staff-options">
 {!draft?<button type="button" disabled={disabled} onClick={()=>{edit({...rules});msg("")}}>운영진 자동 체크 설정</button>:<>
 <strong>운영진 자동 체크 설정</strong>
 <p>모든 군의 신규 등록에 적용합니다. 출근·퇴근은 항상 필수입니다.</p>
 <p>선택한 항목은 소속 군의 최고관리자와 운영진이 자동 포함되며 해제할 수 없습니다. 특별점수도 선택하면 해당 점수를 받습니다.</p>
 <div className="ac-line">{extras.map(([key,label])=><label key={key}><input type="checkbox" disabled={busy||disabled} checked={draft[key]} onChange={e=>edit({...draft,[key]:e.target.checked})}/>{label}</label>)}</div>
 <div className="ac-line"><button type="button" disabled={busy} onClick={()=>{edit(null);msg("")}}>설정 취소</button>
 <button type="button" className="ac-primary" disabled={busy||disabled||extras.every(([k])=>draft[k]===rules[k])} onClick={submit}>설정 저장</button></div>
 </>}
 {note&&<p role="status">{note}</p>}
 </div>
}
