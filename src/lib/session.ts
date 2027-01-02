import { hasAdminAccess } from "@/lib/access";
import { cache } from "react";
import { readRows } from "./menu-read";
import { sessionCookie } from "./session-cookie";
import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";

export type Role = "ADMIN" | "MASTER" | "COMMANDER" | "MEMBER";

export interface SessionData {
  memberId?: number;
  name?: string;
  role?: Role;
}

const password = process.env.SESSION_PASSWORD;
if (!password || password.length < 32) {
  // 개발 중 조기 경고. 운영에서는 32자 이상 강력한 키 필수.
  console.warn(
    "[session] SESSION_PASSWORD 가 없거나 32자 미만입니다. .env 를 확인하세요."
  );
}

export const sessionOptions: SessionOptions = {
  password: password ?? "insecure-dev-password-please-change-0000000000",
  cookieName: sessionCookie,
  cookieOptions: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    // 7일
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  },
};

export async function getSession() {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, sessionOptions);
}

// Deduplicate within one render. A previous session role cannot authorize a new request.
export const getCurrentUser = cache(async () => {
  const { memberId } = await getSession();
  if (!memberId) return null;
  const [member] = await readRows<{ name: string; role: string }>`
    SELECT name, role FROM "Member" WHERE id = ${memberId}`;
  if (!member) return null;
  const role: Role = hasAdminAccess(member.role) || member.role === "COMMANDER" ? member.role : "MEMBER";
  return { memberId, name: member.name, role };
});
