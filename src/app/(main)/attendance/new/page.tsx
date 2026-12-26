import { redirect } from "next/navigation";
import { requireManagerPage } from "@/lib/page-guard";
export default async function AttendanceNew({
  searchParams,
}: {
  searchParams: Promise<{ squad?: string; week?: string }>;
}) {
  await requireManagerPage();
  const p = await searchParams;
  redirect("/attendance?view=new&squad=" + (Number(p.squad) || 0) + "&week=" + (Number(p.week) || 0));
}
