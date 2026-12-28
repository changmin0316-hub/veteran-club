import {getSession} from "@/lib/session";
import {readRows} from "@/lib/menu-read";

type Result={allowed:boolean;found:boolean;version:string;equip:string|null;heaven:string|null};
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
  const {memberId}=await getSession();
  const headers={"Cache-Control":"private, no-store"};
  const empty=(status:number)=>new Response(null,{status,headers});
  if(!memberId)return empty(401);
  const id=Number((await params).id);
  if(!Number.isInteger(id)||id<1||id>2147483647)return empty(400);
  const prior=req.headers.get("If-None-Match")?.slice(0,160)??"";
  // Check the current role and row versions in the same snapshot. A cache hit
  // never returns image bytes. Row updates (including fallback images) invalidate it.
  const [row]=await readRows<Result>`
    WITH viewer AS (SELECT role IN ('ADMIN','COMMANDER') AS allowed FROM "Member" WHERE id=${memberId}),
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
  if(prior===row.version)return new Response(null,{status:304,headers:responseHeaders});
  const safe=(v:string|null)=>v && v.length<=3000000 && /^data:image\/(jpeg|png|webp|gif);base64,/i.test(v)?v:null;
  return Response.json({equip:safe(row.equip),heaven:safe(row.heaven)},{headers:responseHeaders});
}
