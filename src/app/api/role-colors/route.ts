import {getCurrentUser} from "@/lib/session";
import {prisma} from "@/lib/db";
import {choices} from "@/lib/role-colors";
import {z} from "zod";
const schema=z.object({
 tones:z.array(z.number().int().min(0).max(choices.length-1)).length(3).refine(a=>new Set(a).size===3),
 version:z.number().int().min(0).max(2147483646)
}).strict();
export async function POST(req:Request){
 const me=await getCurrentUser();
 if(me?.role!=="ADMIN")return new Response(null,{status:403});
 if(!req.headers.get("content-type")?.startsWith("application/json"))return new Response(null,{status:415});
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return new Response(null,{status:400});
 const {tones,version}=input.data;
 const count=await prisma.$executeRaw`UPDATE "RoleColors" SET tones=${tones}::int[],version=version+1
 WHERE id=1 AND version=${version} AND EXISTS(SELECT 1 FROM "Member" WHERE id=${me.memberId} AND role='ADMIN')`;
 return count? Response.json({tones,version:version+1}):new Response(null,{status:409});
}
