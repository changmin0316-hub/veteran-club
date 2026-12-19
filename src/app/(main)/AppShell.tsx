"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const ROLE_KO: Record<string, string> = {
  ADMIN: "최고관리자",
  COMMANDER: "운영진",
  MEMBER: "길드원",
};

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  managerOnly?: boolean;
  adminOnly?: boolean;
  badge?: "members";
};

type NavGroup = { title: string; items: NavItem[] };

// stroke 기반 라인 아이콘 (시안과 동일 스타일)
const I = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);

const ICON = {
  people: I(
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  request: I(
    <>
      <path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" />
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
    </>
  ),
  event: I(
    <>
      <rect x="3" y="4" width="18" height="17" rx="2.5" />
      <path d="M8 2v4M16 2v4M3 10h18" />
    </>
  ),
  bid: I(
    <>
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
    </>
  ),
  attend: I(
    <>
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </>
  ),
  awards: I(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  season: I(
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  settle: I(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v10M9.5 9.2c0-1 1-1.7 2.5-1.7s2.5.8 2.5 1.9c0 2.4-5 1.3-5 3.7 0 1.1 1 1.9 2.5 1.9s2.5-.7 2.5-1.7" />
    </>
  ),
  match: I(
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M4 9h16M9 5v14" />
    </>
  ),
  log: I(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  item: I(
    <>
      <path d="M20.6 7.3 12 2 3.4 7.3v9.4L12 22l8.6-5.3z" />
      <path d="M3.6 7.4 12 12l8.4-4.6M12 22V12" />
    </>
  ),
  config: I(
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19 12a7 7 0 0 0-.1-1.3l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.3-1.3L13.7 2h-3.4l-.6 2.5a7 7 0 0 0-2.3 1.3l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .5 0 .9.1 1.3l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.3 1.3l.6 2.5h3.4l.6-2.5a7 7 0 0 0 2.3-1.3l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.3z" />
    </>
  ),
};

const GROUPS: NavGroup[] = [
  {
    title: "현황",
    items: [{ href: "/users", label: "길드원 관리", icon: ICON.people, badge: "members" }],
  },
  {
    title: "운영",
    items: [
      { href: "/request", label: "분배 현황", icon: ICON.request },
      { href: "/event", label: "분배 등록", icon: ICON.event, managerOnly: true, adminOnly: true },
      { href: "/", label: "아이템 신청", icon: ICON.bid },
      { href: "/attendance", label: "출석 현황", icon: ICON.attend },
      { href: "/awards", label: "낙찰 통계", icon: ICON.awards },
    ],
  },
  {
    title: "정산",
    items: [
      { href: "/closing", label: "시즌 결산", icon: ICON.season, managerOnly: true, adminOnly: true },
      { href: "/adjustment", label: "분배금 정산", icon: ICON.settle, managerOnly: true, adminOnly: true },
    ],
  },
  {
    title: "기타",
    items: [
      { href: "/matching", label: "매칭표", icon: ICON.match },
      { href: "/logs", label: "활동 로그", icon: ICON.log, managerOnly: true, adminOnly: true },
      { href: "/item", label: "아이템 관리", icon: ICON.item, managerOnly: true },
      { href: "/config", label: "설정", icon: ICON.config, managerOnly: true },
    ],
  },
];

export default function AppShell({
  name,
  role,
  isManager,
  isAdmin,
  memberCount,
  children,
}: {
  name: string;
  role: string;
  isManager: boolean;
  isAdmin: boolean;
  memberCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const initials = name.replace(/\s/g, "").slice(0, 2) || "VC";

  // 라우트 바뀌면 모바일 드로어 닫기
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  const visible = (it: NavItem) =>
    (isManager || !it.managerOnly) && (isAdmin || !it.adminOnly);

  async function logout() {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="vc-shell">
      {open && <div className="vc-backdrop" onClick={() => setOpen(false)} aria-hidden />}

      <aside className={open ? "vc-side open" : "vc-side"}>
        <Link href="/request" className="vc-brand">
          <div className="logo">VC</div>
          <div>
            <div className="nm">VETERAN CLUB</div>
            <div className="sub">레이븐2 길드 콘솔</div>
          </div>
        </Link>

        <nav className="vc-nav">
          {GROUPS.map((g) => {
            const items = g.items.filter(visible);
            if (items.length === 0) return null;
            return (
              <div key={g.title}>
                <div className="vc-grp">{g.title}</div>
                {items.map((it) => (
                  <Link
                    key={it.href}
                    href={it.href}
                    className={isActive(it.href) ? "on" : undefined}
                  >
                    {it.icon}
                    <span>{it.label}</span>
                    {it.badge === "members" && memberCount > 0 && (
                      <span className="cnt vc-num">{memberCount}</span>
                    )}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="vc-me">
          <div className="av">{initials}</div>
          <Link href="/user" className="who">
            <div className="nm">{name}</div>
            <div className="ro">{ROLE_KO[role] ?? "길드원"}</div>
          </Link>
          <button
            type="button"
            className="out"
            onClick={logout}
            disabled={loading}
            title="로그아웃"
            aria-label="로그아웃"
          >
            <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5M21 12H9" />
            </svg>
          </button>
        </div>
      </aside>

      <main className="vc-main">
        <div className="vc-mtop">
          <button
            type="button"
            className="vc-burger"
            onClick={() => setOpen(true)}
            aria-label="메뉴 열기"
          >
            <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} strokeLinecap="round">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
          <span className="mnm">
            VETERAN<b>·</b>CLUB
          </span>
        </div>
        {children}
      </main>
    </div>
  );
}
