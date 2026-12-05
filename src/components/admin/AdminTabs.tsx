"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { ArrowLeft } from "lucide-react";

const TABS = [
  { href: "/admin", label: "Overview", short: "Overview" },
  { href: "/admin/agents", label: "Manage Agents", short: "Agents" },
  { href: "/admin/api-config", label: "API Configuration", short: "API" },
  { href: "/admin/users", label: "User Management", short: "Users" },
  { href: "/admin/system", label: "System Settings", short: "System" },
  { href: "/admin/logs", label: "Logs", short: "Logs" },
];

export function AdminTabs() {
  const path = usePathname();
  return (
    <div className="sticky top-16 z-20 border-b border-line bg-bg/90 backdrop-blur">
      <div className="px-2 pt-2 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-xs text-muted hover:border-line-2 hover:text-fg"><ArrowLeft className="size-3.5" />Kembali ke Dashboard</Link>
      </div>
      <div className="grid grid-cols-3 px-2 sm:px-6 md:flex md:gap-1 lg:px-8">
        {TABS.map((t) => {
          const active = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href);
          return <Link key={t.href} href={t.href} className={clsx("border-b-2 px-2 py-2.5 text-center text-sm transition md:px-3 md:py-3", active ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}><span className="md:hidden">{t.short}</span><span className="hidden md:inline">{t.label}</span></Link>;
        })}
      </div>
    </div>
  );
}
