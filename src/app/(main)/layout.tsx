import { redirect } from "next/navigation";
import { readMemberCount } from "@/lib/menu-read";
import { getCurrentUser } from "@/lib/session";
import AppShell from "./AppShell";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const isManager = user.role === "ADMIN" || user.role === "COMMANDER";
  const isAdmin = user.role === "ADMIN";
  const memberCount = await readMemberCount();

  return (
    <AppShell
      name={user.name}
      role={user.role}
      isManager={isManager}
      isAdmin={isAdmin}
      memberCount={memberCount}
    >
      {children}
    </AppShell>
  );
}
