import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  return Response.json({ role: user?.role ?? null }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
