import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

export default async function LoginLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/request");
  return children;
}
