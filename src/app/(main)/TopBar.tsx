"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const ROLE_KO: Record<string, string> = {
  ADMIN: "관리자",
  COMMANDER: "운영진",
  MEMBER: "길드원",
};

export default function TopBar({
  name,
  role,
}: {
  name: string;
  role: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const isAdmin = role === "ADMIN" || role === "COMMANDER";
  const initials = name.replace(/\s/g, "").slice(0, 2).toUpperCase() || "VC";

  async function logout() {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2.5">
      {/* 브랜드 워드마크 */}
      <Link href="/request" className="flex shrink-0 items-center gap-2.5">
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-7 w-7 text-[#f3b63c]"
          style={{ filter: "drop-shadow(0 0 8px rgba(243,182,60,.35))" }}
          aria-hidden
        >
          <path d="M12 2.2l2.9 6.26 6.86.72-5.1 4.63 1.44 6.74L12 17.9l-6.1 2.65 1.44-6.74-5.1-4.63 6.86-.72z" />
        </svg>
        <span className="leading-none">
          <span className="block text-[17px] font-extrabold tracking-[0.12em]">
            VETERAN<span className="text-[#f3b63c]">·</span>CLUB
          </span>
          <span className="mt-0.5 block text-[9px] tracking-[0.38em] text-neutral-500">
            RAVEN2 GUILD
          </span>
        </span>
      </Link>

      <div className="flex-1" />

      <div className="flex items-center gap-2">
        <IconBtn
          href="/user"
          title="내 정보"
          path="M12 8a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 4-6 8-6s8 2 8 6"
        />
        {isAdmin && (
          <IconBtn
            href="/config"
            title="설정"
            path="M12 8.8a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4zM19 12a7 7 0 00-.1-1.3l2-1.5-2-3.4-2.3 1a7 7 0 00-2.3-1.3L13.7 2h-3.4l-.6 2.5a7 7 0 00-2.3 1.3l-2.3-1-2 3.4 2 1.5A7 7 0 005 12c0 .5 0 .9.1 1.3l-2 1.5 2 3.4 2.3-1a7 7 0 002.3 1.3l.6 2.5h3.4l.6-2.5a7 7 0 002.3-1.3l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.3z"
          />
        )}
        {isAdmin && (
          <IconBtn href="/item" title="아이템 관리" path="M3 6h18M3 12h18M3 18h12" />
        )}

        {/* 유저 칩 */}
        <Link
          href="/user"
          className="flex items-center gap-2 rounded-full border border-neutral-200 bg-neutral-50 py-1 pl-1 pr-3 hover:bg-neutral-100"
        >
          <span
            className="grid h-7 w-7 place-items-center rounded-full text-[11px] font-extrabold text-[#17120a]"
            style={{ background: "linear-gradient(135deg,#f3b63c,#c98a1f)" }}
          >
            {initials}
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block text-[13px] font-semibold">{name}</span>
            <span className="block text-[10px] font-bold text-[#f3b63c]">
              {ROLE_KO[role] ?? "길드원"}
            </span>
          </span>
        </Link>

        <button
          onClick={logout}
          disabled={loading}
          className="rounded border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
        >
          {loading ? "..." : "로그아웃"}
        </button>
      </div>
    </div>
  );
}

function IconBtn({
  href,
  title,
  path,
}: {
  href: string;
  title: string;
  path: string;
}) {
  return (
    <Link
      href={href}
      title={title}
      aria-label={title}
      className="grid h-9 w-9 place-items-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-[18px] w-[18px]"
      >
        <path d={path} />
      </svg>
    </Link>
  );
}
