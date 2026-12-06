"use client";
import { useConfirm } from "@/components/ui/confirm";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Bot, Gauge, FolderKanban, FolderTree, History, LayoutDashboard, Loader2, LogOut, MessagesSquare, UserRound, Settings, ShieldCheck, X } from "lucide-react";
import clsx from "clsx";
import { Logo } from "@/components/ui/logo";
import { GithubIcon, WhatsappIcon } from "@/components/ui/SocialIcons";
import { SITE } from "@/config/site";
import { api } from "@/lib/client";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/workers", label: "AI Workers", icon: Bot },
  { href: "/workspace", label: "Chat Workspace", icon: MessagesSquare },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/files", label: "File Manager", icon: FolderTree },
  { href: "/history", label: "Task History", icon: History },
  { href: "/usage", label: "Statistik Token", icon: Gauge },
  { href: "/github", label: "GitHub", icon: GithubIcon },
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

type SidebarUser = { name: string; username: string; role: string };

/** Kartu profil + link Profil + tombol Logout di bagian bawah sidebar. */
function ProfileCard({ user, onNavigate }: { user: SidebarUser; onNavigate?: () => void }) {
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const logout = async () => {
    if (!(await confirm({ title: "Keluar dari akun?", description: "Anda perlu masuk lagi untuk melanjutkan pekerjaan.", confirmLabel: "Keluar", icon: "logout" }))) return;
    setBusy(true);
    await api("/api/auth/logout", { method: "POST", json: {} }).catch(() => {});
    // navigasi penuh + replace: cache halaman login dibuang, Back tidak kembali ke sesi lama
    window.location.replace(user.role === "ADMIN" && path.startsWith("/admin") ? "/admin/login" : "/login");
  };
  const initials = (user.name || user.username).trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="mt-3 rounded-xl border border-line bg-card p-2">
      <Link href="/settings" onClick={onNavigate} className="focus-ring flex items-center gap-3 rounded-lg p-1.5 hover:bg-card-2" title="Buka profil">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-bg font-mono text-xs font-semibold">{initials || <UserRound className="size-4" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{user.name || user.username}</span>
          <span className="block truncate text-[11px] text-muted">@{user.username} · {user.role}</span>
        </span>
      </Link>
      <div className="mt-1.5 grid grid-cols-2 gap-1">
        <Link href="/settings" onClick={onNavigate} className="focus-ring flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs text-muted hover:bg-card-2 hover:text-fg"><UserRound className="size-3.5" />Profil</Link>
        <button onClick={logout} disabled={busy} className="focus-ring flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs text-danger hover:bg-card-2 disabled:opacity-50">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}Logout
        </button>
      </div>
    </div>
  );
}

function SocialLinks() {
  const cls = "focus-ring flex h-9 items-center gap-3 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-card/60 hover:text-fg";
  return (
    <div className="mt-auto space-y-0.5 border-t border-line pt-3">
      <a href={SITE.github} target="_blank" rel="noopener noreferrer" className={cls}><GithubIcon className="size-4 shrink-0" />GitHub Developer</a>
      <a href={SITE.whatsappChannel} target="_blank" rel="noopener noreferrer" className={cls}><WhatsappIcon className="size-4 shrink-0" />Saluran WhatsApp</a>
    </div>
  );
}

export function Sidebar({ user, isAdmin, open, onClose }: { user: SidebarUser; isAdmin: boolean; open: boolean; onClose: () => void }) {
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sidebar px-3 py-4 lg:flex">
        <div className="mb-6 px-2"><Logo href="/dashboard" /></div>
        <div className="min-h-0 flex-1 overflow-y-auto"><NavList isAdmin={isAdmin} /></div>
        <SocialLinks />
        <ProfileCard user={user} />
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
              <ProfileCard user={user} onNavigate={onClose} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
