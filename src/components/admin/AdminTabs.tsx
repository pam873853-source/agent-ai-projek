"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const TABS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/agents", label: "Manage Agents" },
  { href: "/admin/api-config", label: "API Configuration" },
  { href: "/admin/users", label: "User Management" },
  { href: "/admin/system", label: "System Settings" },
  { href: "/admin/logs", label: "Logs" },
];

export function AdminTabs() {
  const path = usePathname();
  return (
    <div className="sticky top-16 z-20 border-b border-line bg-bg/90 backdrop-blur">
      <div className="flex gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
        {TABS.map((t) => {
          const active = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href);
          return <Link key={t.href} href={t.href} className={clsx("shrink-0 border-b-2 px-3 py-3 text-sm transition", active ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}>{t.label}</Link>;
        })}
      </div>
    </div>
  );
}
