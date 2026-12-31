"use client";
import {useState, type ReactNode} from "react";
import RowSummary from "./RowSummary";

export default function CompactRow({name,meta,label,value,columns,className,children}:{
 name:string;meta:string;label:string;value:string;columns:number;className:string;children:ReactNode
}){
 const [expanded,toggle]=useState(false);
 return <tr className={className} data-open={expanded}>
   <RowSummary {...{name,meta,label,value,columns,expanded}} onToggle={()=>toggle(v=>!v)}/>
   {children}
 </tr>
}
