"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// managerOnly: 운영진(COMMANDER)/관리자(ADMIN) 전용, adminOnly: 관리자 전용
const TABS = [
  { href: "/request", label: "분배 현황", managerOnly: false, adminOnly: false },
  { href: "/event", label: "분배 등록", managerOnly: true, adminOnly: true },
  { href: "/", label: "아이템 신청", managerOnly: false, adminOnly: false },
  { href: "/attendance", label: "출석 현황", managerOnly: false, adminOnly: false },
  { href: "/closing", label: "주차(시즌) 결산", managerOnly: true, adminOnly: true },
  { href: "/adjustment", label: "분배금 정산", managerOnly: true, adminOnly: true },
  { href: "/awards", label: "낙찰 통계", managerOnly: false, adminOnly: false },
  { href: "/users", label: "길드원", managerOnly: false, adminOnly: false },
  { href: "/matching", label: "매칭표", managerOnly: false, adminOnly: false },
  { href: "/logs", label: "활동 로그", managerOnly: true, adminOnly: true },
];

export default function NavTabs({
  isManager,
  isAdmin,
  memberCount,
}: {
  isManager: boolean;
  isAdmin: boolean;
  memberCount?: number;
}) {
  const pathname = usePathname();
  const tabs = TABS.filter(
    (t) => (isManager || !t.managerOnly) && (isAdmin || !t.adminOnly)
  );
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => {
        const active = pathname === t.href;
        const count = t.href === "/users" ? memberCount : undefined;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={[
              "flex-none whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition",
              active
                ? "bg-[#f3b63c] text-[#17120a]"
                : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900",
            ].join(" ")}
          >
            {t.label}
            {count != null && (
              <span
                className={
                  active
                    ? "vc-num ml-1.5 opacity-60"
                    : "vc-num ml-1.5 font-medium text-neutral-400"
                }
              >
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
