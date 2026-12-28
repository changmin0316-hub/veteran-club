import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/db";

export async function GET(_: Request, {params}: {params:Promise<{id:string}>}) {
  const me=await getCurrentUser();
  const headers={"Cache-Control":"private, no-store"};
  if(!me || !["ADMIN","COMMANDER"].includes(me.role))
    return new Response(null,{status:me?403:401,headers});
  const id=Number((await params).id);
  if(!Number.isInteger(id)||id<1||id>2147483647) return new Response(null,{status:400,headers});
  const [row]=await prisma.$queryRaw<{equip:string|null;heaven:string|null}[]>`
    SELECT coalesce(e.body,m."equipImage") AS equip, coalesce(h.body,m."heavenImage") AS heaven
    FROM "Member" m
    LEFT JOIN "PhotoPreview" e ON e."memberId"=m.id AND e.kind='equip'
    LEFT JOIN "PhotoPreview" h ON h."memberId"=m.id AND h.kind='heaven'
    WHERE m.id=${id}`;
  if(!row) return new Response(null,{status:404,headers});
  const safe=(v:string|null)=>v && v.length<=3000000 && /^data:image\/(jpeg|png|webp|gif);base64,/i.test(v)?v:null;
  return Response.json({equip:safe(row.equip),heaven:safe(row.heaven)},{headers});
}
