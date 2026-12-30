import { prisma } from "@/lib/db";
import { AuthError, requireAdmin } from "@/lib/guard";
import { randomUUID } from "node:crypto";
import { collect } from "@/lib/abyss-read";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

async function update(day?: string) {
  const manual = !day;
  const lease = randomUUID();
  // 한 요청만 브라우저를 실행한다. 중단된 작업은 3분 뒤 재시도할 수 있다.
  const won=await prisma.$transaction(async tx=>{
    if (day) {
      const inserted=await tx.$executeRaw`INSERT INTO "AbyssCronRun"(day,status)
        VALUES(${day}::date,'running') ON CONFLICT(day) DO NOTHING`;
      if (!inserted) return false;
    }
    const locked=await tx.$executeRaw`UPDATE "AbyssState" SET started=now(), lease=${lease}
      WHERE id=1 AND (lease IS NULL OR started < now()-interval '3 minutes')
      AND (NOT ${manual} OR checked IS NULL OR checked < now()-interval '30 seconds')`;
    if(!locked && day) await tx.$executeRaw`UPDATE "AbyssCronRun" SET finished=now(),status='busy'
      WHERE day=${day}::date`;
    return !!locked;
  });
  if (!won) return Response.json({status:"waiting"}, {status:manual?429:200});
  try {
    const rows = await collect();
    const changes = await prisma.$transaction(async tx => {
      const owned=await tx.$executeRaw`UPDATE "AbyssState" SET checked=now(),error=false,lease=NULL
        WHERE id=1 AND lease=${lease}`;
      if (!owned) throw Error("expired");
      let count=0;
      for (const n of rows) {
        count+=await tx.$executeRaw`INSERT INTO "AbyssNotice"(day,data)
          VALUES(${n.two[0]},${JSON.stringify(n)}::jsonb)
          ON CONFLICT(day) DO UPDATE SET data=excluded.data,modified=now()
          WHERE "AbyssNotice".data IS DISTINCT FROM excluded.data`;
      }
      if(day) await tx.$executeRaw`UPDATE "AbyssCronRun" SET finished=now(),status='success',
        changes=${count} WHERE day=${day}::date`;
      return count;
    },{timeout:15000});
    return Response.json({status:"checked",changes});
  } catch(e) {
    console.error("Abyss sync", e instanceof Error ? e.message.slice(0,150) : "failed");
    await prisma.$executeRaw`UPDATE "AbyssState" SET checked=now(),error=true,lease=NULL
      WHERE id=1 AND lease=${lease}`;
    if(day) await prisma.$executeRaw`UPDATE "AbyssCronRun" SET finished=now(),status='failed'
      WHERE day=${day}::date`;
    return Response.json({status:"failed"},{status:503});
  }
}

// Vercel Cron only checks the fixed public source when due. No force or payload.
export async function GET(req:Request) {
  const secret=process.env.CRON_SECRET;
  if (secret ? req.headers.get("authorization")!=="Bearer "+secret :
      req.headers.get("user-agent")!=="vercel-cron/1.0") return new Response(null,{status:401});
  const now=new Date();
  // Vercel may deliver the daily 03:00 UTC event anywhere in that hour.
  if(now.getUTCHours()!==3) return Response.json({status:"outside schedule"},{status:403});
  return update(now.toISOString().slice(0,10));
}

export async function POST(req:Request) {
  if(new URL(req.url).searchParams.has("mode")) return new Response(null,{status:403});
  if (req.headers.get("origin")!==new URL(req.url).protocol+"//"+req.headers.get("host"))
    return new Response(null,{status:403});
  try {
    await requireAdmin();
  } catch(e) {
    if (e instanceof AuthError) return new Response(null,{status:e.status});
    throw e;
  }
  return update();
}
