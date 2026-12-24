import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "词航 IELTS · 高强度学习",
  description: "12000词库、点击朗读、4小时每日计划与账号云同步。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
