"use client";
import { useState } from "react";
import { LiveProvider } from "@/hooks/use-live";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { NoBackCache } from "@/components/auth/NoBackCache";

export type ShellUser = { name: string; username: string; role: string; avatarUrl?: string | null };

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const isAdmin = user.role === "ADMIN";
  return (
    <LiveProvider isAdmin={isAdmin}>
      <NoBackCache />
      <div className="flex min-h-dvh">
        <Sidebar user={user} isAdmin={isAdmin} open={open} onClose={() => setOpen(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar user={user} onMenu={() => setOpen(true)} />
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </LiveProvider>
  );
}

export function PageHeader({ title, desc, actions }: { title: string; desc?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {desc && <p className="mt-1 text-sm text-muted">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
