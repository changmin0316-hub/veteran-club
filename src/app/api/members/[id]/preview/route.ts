import {getSession} from "@/lib/session";
import {readPreviewRows} from "@/lib/menu-read";

type Cached={version:string;body:string;expires:number};
const memory=new Map<string,Cached>();
const lifetime=45000;
function remember(key:string,version:string,body:string) {
  if(body.length>300000)return;
  const item={version,body,expires:Date.now()+lifetime};
  memory.set(key,item);
  if(memory.size>12)memory.delete(memory.keys().next().value!);
  setTimeout(()=>{if(memory.get(key)===item)memory.delete(key)},lifetime).unref();
}
type Result={allowed:boolean;found:boolean;version:string;equip:string|null;heaven:string|null};
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
  const {memberId}=await getSession();
  const headers={"Cache-Control":"private, no-store"};
  const empty=(status:number)=>new Response(null,{status,headers});
  if(!memberId)return empty(401);
  const id=Number((await params).id);
  if(!Number.isInteger(id)||id<1||id>2147483647)return empty(400);
  const clientTag=req.headers.get("If-None-Match")?.slice(0,160)??"";
  const key=memberId+":"+id;
  const entry=memory.get(key);
  const saved=entry && entry.expires>Date.now()?entry:undefined;
  const prior=clientTag || saved?.version || "";
  // Check the current role and row versions in the same snapshot. A cache hit
  // never returns image bytes. Row updates (including fallback images) invalidate it.
  const [row]=await readPreviewRows<Result>`
    WITH viewer AS (SELECT role IN ('ADMIN','MASTER','COMMANDER') AS allowed FROM "Member" WHERE id=${memberId}),
    photo AS (
      SELECT m.id, concat_ws('/',m.xmin,m.ctid,coalesce(e.xmin::text,'-'),e.ctid,coalesce(h.xmin::text,'-'),h.ctid) AS revision,
             coalesce(e.body,m."equipImage") AS equip,coalesce(h.body,m."heavenImage") AS heaven
      FROM "Member" m
      LEFT JOIN "PhotoPreview" e ON e."memberId"=m.id AND e.kind='equip'
      LEFT JOIN "PhotoPreview" h ON h."memberId"=m.id AND h.kind='heaven'
      WHERE m.id=${id}
    )
    SELECT allowed, p.id IS NOT NULL AS found, v.tag AS version,
           CASE WHEN v.tag <> ${prior} THEN p.equip END AS equip,
           CASE WHEN v.tag <> ${prior} THEN p.heaven END AS heaven
    FROM viewer LEFT JOIN photo p ON allowed
    CROSS JOIN LATERAL (SELECT '"' || md5(concat_ws(':',${memberId}::int,p.id,p.revision)) || '"' AS tag) v`;
  if(!row)return empty(401);
  if(!row.allowed)return empty(403);
  if(!row.found)return empty(404);
  const responseHeaders={...headers,ETag:row.version};
  if(clientTag===row.version)return new Response(null,{status:304,headers:responseHeaders});
  if(saved && saved.version===row.version){
    return new Response(saved.body,{headers:{...responseHeaders,"Content-Type":"application/json"}});
  }
  const safe=(v:string|null)=>v && v.length<=3000000 && /^data:image\/(jpeg|png|webp|gif);base64,/i.test(v)?v:null;
  const body=JSON.stringify({equip:safe(row.equip),heaven:safe(row.heaven)});
  remember(key,row.version,body);
  return new Response(body,{headers:{...responseHeaders,"Content-Type":"application/json"}});
}
