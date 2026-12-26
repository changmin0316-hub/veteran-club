import { InstallProvider } from "./Install";
import DeferredFonts from "./DeferredFonts";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VETERAN CLUB",
  description: "길드 아이템 분배/출석/정산 관리",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/vc-32.png", apple: "/vc-180.png" },
  appleWebApp: { capable: true, title: "베테랑 클럽", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className="dark">
      <body>
        <InstallProvider>{children}</InstallProvider>
        <DeferredFonts />
      </body>
    </html>
  );
}
