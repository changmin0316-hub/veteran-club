"use client";
import {useEffect} from "react";
export default function Loading(){
  useEffect(()=>{void import("./UsersClient").catch(()=>{})},[]);
  return <p role="status" className="py-8 text-center text-neutral-400">길드원 목록을 불러오는 중입니다.</p>
}
