/** Administrative permissions are independent of automatic attendance. */
export function hasAdminAccess(role: string | null | undefined): role is "ADMIN" | "MASTER" {
  return role === "ADMIN" || role === "MASTER";
}
