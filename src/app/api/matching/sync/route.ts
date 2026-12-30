import { prisma } from "@/lib/db";
import { AuthError, requireAdmin, requireUser } from "@/lib/guard";
import { randomUUID } from "node:crypto";
import { collect } from "@/lib/abyss-read";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

async function update(manual: boolean) {
  const lease = randomUUID();
  // 한 요청만 브라우저를 실행한다. 중단된 작업은 3분 뒤 재시도할 수 있다.
  const won = await prisma.$executeRaw`UPDATE "AbyssState"
    SET started=now(), lease=${lease}
    WHERE id=1 AND (lease IS NULL OR started < now()-interval '3 minutes')
      AND (checked IS NULL OR checked < now()-CASE WHEN ${manual}
        THEN interval '30 seconds' WHEN error THEN interval '15 minutes' ELSE interval '1 hour' END)`;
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
      return count;
    },{timeout:15000});
    return Response.json({status:"checked",changes});
  } catch(e) {
    console.error("Abyss sync", e instanceof Error ? e.message.slice(0,150) : "failed");
    await prisma.$executeRaw`UPDATE "AbyssState" SET checked=now(),error=true,lease=NULL
      WHERE id=1 AND lease=${lease}`;
    return Response.json({status:"failed"},{status:503});
  }
}

// Vercel Cron only checks the fixed public source when due. No force or payload.
export async function GET(req:Request) {
  const secret=process.env.CRON_SECRET;
  if (secret ? req.headers.get("authorization")!=="Bearer "+secret :
      req.headers.get("user-agent")!=="vercel-cron/1.0") return new Response(null,{status:401});
  return update(false);
}

export async function POST(req:Request) {
  const manual=new URL(req.url).searchParams.get("mode")!=="due";
  if (req.headers.get("origin")!==new URL(req.url).protocol+"//"+req.headers.get("host"))
    return new Response(null,{status:403});
  try {
    if (manual) await requireAdmin(); else await requireUser();
  } catch(e) {
    if (e instanceof AuthError) return new Response(null,{status:e.status});
    throw e;
  }
  return update(manual);
}
