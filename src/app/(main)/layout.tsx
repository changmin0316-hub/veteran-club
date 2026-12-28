import { redirect } from "next/navigation";
import { readMemberCount } from "@/lib/menu-read";
import { getCurrentUser,getSession } from "@/lib/session";
import AppShell from "./AppShell";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getSession()).memberId) redirect("/login");
  const [user, memberCount] = await Promise.all([getCurrentUser(),readMemberCount()]);
  if (!user) redirect("/login");

  const isManager = user.role === "ADMIN" || user.role === "COMMANDER";
  const isAdmin = user.role === "ADMIN";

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
