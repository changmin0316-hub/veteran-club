import { hasAdminAccess } from "@/lib/access";
import {getCurrentUser} from "@/lib/session";
import {prisma} from "@/lib/db";
import {z} from "zod";
const schema=z.object({special:z.boolean(),war:z.boolean(),other:z.boolean(),version:z.number().int().min(0).max(2147483646)}).strict();
export async function POST(req:Request){
 const me=await getCurrentUser();
 if(!me || !hasAdminAccess(me.role))return new Response(null,{status:403});
 if(!req.headers.get("content-type")?.startsWith("application/json"))return new Response(null,{status:415});
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return new Response(null,{status:400});
 const {special,war,other,version}=input.data;
 const changed=await prisma.$executeRaw`UPDATE "StaffRequired" SET special=${special},war=${war},other=${other},version=version+1
 WHERE id=1 AND version=${version} AND EXISTS(SELECT 1 FROM "Member" WHERE id=${me.memberId} AND role IN ('ADMIN','MASTER'))`;
 return changed?Response.json({special,war,other,version:version+1}):new Response(null,{status:409});
}
