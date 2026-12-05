"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Bot, Gauge, FolderKanban, FolderTree, History, LayoutDashboard, MessagesSquare, Settings, ShieldCheck, X } from "lucide-react";
import clsx from "clsx";
import { Logo } from "@/components/ui/logo";
import { GithubIcon, WhatsappIcon } from "@/components/ui/SocialIcons";
import { SITE } from "@/config/site";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/workers", label: "AI Workers", icon: Bot },
  { href: "/workspace", label: "Chat Workspace", icon: MessagesSquare },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/files", label: "File Manager", icon: FolderTree },
  { href: "/history", label: "Task History", icon: History },
  { href: "/usage", label: "Statistik Token", icon: Gauge },
  { href: "/docs-app", label: "Documentation", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

function NavList({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  // Admin Panel selalu tampil; pengguna non-admin diarahkan ke halaman login admin.
  const items = [...NAV, { href: isAdmin ? "/admin" : "/admin/login", label: "Admin Panel", icon: ShieldCheck }];
  return (
    <nav className="flex flex-col gap-0.5">
      {items.map((n) => {
        const active = n.href.startsWith("/admin") ? path.startsWith("/admin") : path === n.href || path.startsWith(n.href + "/");
        return (
          <Link key={n.href} href={n.href} onClick={onNavigate}
            className={clsx("focus-ring group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
              active ? "bg-card text-fg" : "text-muted hover:bg-card/60 hover:text-fg")}>
            {active && <motion.span layoutId="nav-active" className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-fg" />}
            <n.icon className="size-4 shrink-0" />{n.label}
          </Link>
        );
      })}
    </nav>
  );
}

function SocialLinks() {
  const cls = "focus-ring flex h-9 items-center gap-3 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-card/60 hover:text-fg";
  return (
    <div className="mt-auto space-y-0.5 border-t border-line pt-3">
      <a href={SITE.github} target="_blank" rel="noopener noreferrer" className={cls}><GithubIcon className="size-4 shrink-0" />GitHub</a>
      <a href={SITE.whatsappChannel} target="_blank" rel="noopener noreferrer" className={cls}><WhatsappIcon className="size-4 shrink-0" />Saluran WhatsApp</a>
    </div>
  );
}

export function Sidebar({ isAdmin, open, onClose }: { isAdmin: boolean; open: boolean; onClose: () => void }) {
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sidebar px-3 py-4 lg:flex">
        <div className="mb-6 px-2"><Logo href="/dashboard" /></div>
        <div className="min-h-0 flex-1 overflow-y-auto"><NavList isAdmin={isAdmin} /></div>
        <SocialLinks />
        <p className="mt-3 px-3 font-mono text-[10px] tracking-widest text-dim">AGENT AI · v1.0</p>
      </aside>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/70" onClick={onClose} />
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-line bg-sidebar px-3 py-4">
              <div className="mb-6 flex items-center justify-between px-2">
                <Logo href="/dashboard" />
                <button onClick={onClose} className="focus-ring grid size-10 place-items-center rounded-lg text-muted" aria-label="Tutup menu"><X className="size-5" /></button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto"><NavList isAdmin={isAdmin} onNavigate={onClose} /></div>
              <SocialLinks />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
