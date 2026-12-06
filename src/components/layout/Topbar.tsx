"use client";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, LogOut, Menu, Plus, Search, Settings, ShieldCheck, User } from "lucide-react";
import { useLive } from "@/hooks/use-live";
import { UserAvatar } from "@/components/ui/avatar";
import type { ShellUser } from "./AppShell";
import { api, timeAgo } from "@/lib/client";

function useClickOutside(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
  useEffect(() => {
    const on = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) cb(); };
    document.addEventListener("mousedown", on);
    return () => document.removeEventListener("mousedown", on);
  }, [ref, cb]);
}

export function SystemPill({ status, connected }: { status: string; connected?: boolean }) {
  const tone = status === "ONLINE" ? "bg-fg" : status === "MAINTENANCE" ? "bg-warn" : "bg-danger";
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 font-mono text-[10px] tracking-widest" title={connected ? "Realtime terhubung" : "Menyambungkan…"}>
      <span className={`size-1.5 rounded-full ${tone} ${status === "ONLINE" && connected ? "animate-pulse" : ""}`} />SYSTEM {status}
    </span>
  );
}

function SearchBox() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ type: string; label: string; href: string }[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return; }
    const t = setTimeout(async () => {
      try { const d = await api<{ results: typeof res }>(`/api/search?q=${encodeURIComponent(q)}`); setRes(d.results); setOpen(true); } catch { /* ignore */ }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div ref={ref} className="relative hidden w-full max-w-sm md:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
      <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => res.length && setOpen(true)} placeholder="Cari percakapan, proyek, tugas…"
        className="focus-ring h-9 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-sm placeholder:text-dim" aria-label="Search" />
      {open && q.length >= 2 && (
        <div className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-xl border border-line bg-card shadow-2xl">
          {res.length === 0 ? <p className="p-3 text-xs text-muted">Tidak ada hasil.</p> : res.map((r, i) => (
            <Link key={i} href={r.href} onClick={() => setOpen(false)} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-card-2">
              <span className="truncate">{r.label}</span><span className="shrink-0 font-mono text-[10px] text-dim">{r.type}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const live = useLive();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<{ id: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string }[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const load = async () => { try { setItems((await api<any>("/api/notifications")).notifications); } catch { setItems([]); } };
  const toggle = () => { setOpen(!open); if (!open) load(); };
  const readAll = async () => { await api("/api/notifications", { method: "POST", json: {} }); load(); };
  return (
    <div ref={ref} className="relative">
      <button onClick={toggle} className="focus-ring relative grid size-9 place-items-center rounded-lg border border-line bg-card text-muted hover:text-fg" aria-label="Notifikasi">
        <Bell className="size-4" />
        {live.unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-fg px-1 font-mono text-[9px] font-bold text-bg">{live.unread > 9 ? "9+" : live.unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="fixed inset-x-3 top-[4.5rem] z-40 overflow-hidden rounded-xl border border-line bg-card shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-96">
            <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
              <p className="text-sm font-medium">Notifikasi</p>
              <button onClick={readAll} className="shrink-0 text-xs text-muted hover:text-fg">Tandai semua dibaca</button>
            </div>
            <div className="max-h-[min(24rem,calc(100dvh-9rem))] overflow-y-auto overscroll-contain">
              {items === null ? <div className="space-y-2 p-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-10" />)}</div>
                : items.length === 0 ? <p className="p-4 text-center text-xs text-muted">Belum ada notifikasi.</p>
                : items.map((n) => (
                  <Link key={n.id} href={n.link ?? "#"} onClick={() => { setOpen(false); if (!n.read_at) api("/api/notifications", { method: "POST", json: { id: n.id } }); }}
                    className="block border-b border-line/60 px-3 py-2.5 last:border-0 hover:bg-card-2">
                    <div className="flex items-start gap-2">
                      {!n.read_at && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-fg" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{n.title}</p>
                        {n.body && <p className="line-clamp-2 text-xs text-muted">{n.body}</p>}
                        <p className="mt-0.5 font-mono text-[10px] text-dim">{timeAgo(n.created_at)}</p>
                      </div>
                    </div>
                  </Link>
                ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Profile({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const logout = async () => { await api("/api/auth/logout", { method: "POST", json: {} }).catch(() => {}); window.location.replace(user.role === "ADMIN" && location.pathname.startsWith("/admin") ? "/admin/login" : "/login"); };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="focus-ring rounded-lg" aria-label="Profil">
        <UserAvatar src={user.avatarUrl} name={user.name} username={user.username} className="size-9 rounded-lg bg-card" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 top-11 z-40 w-56 overflow-hidden rounded-xl border border-line bg-card p-1 shadow-2xl">
            <div className="flex items-center gap-3 px-3 py-2">
              <UserAvatar src={user.avatarUrl} name={user.name} username={user.username} className="size-10 rounded-full" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted">@{user.username} · {user.role}</p>
              </div>
            </div>
            <div className="my-1 h-px bg-line" />
            <div className="px-2 py-1.5"><p className="mb-1.5 px-1 text-[11px] text-dim">Tampilan</p><ThemeToggle withLabels className="w-full" /></div>
            <div className="my-1 h-px bg-line" />
            <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:bg-card-2 hover:text-fg"><User className="size-4" />Profil</Link>
            <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:bg-card-2 hover:text-fg"><Settings className="size-4" />Settings</Link>
            {user.role === "ADMIN" && <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:bg-card-2 hover:text-fg"><ShieldCheck className="size-4" />Admin Panel</Link>}
            <button onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger hover:bg-card-2"><LogOut className="size-4" />Logout</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Topbar({ user, onMenu }: { user: ShellUser; onMenu: () => void }) {
  const live = useLive();
  return (
    <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line px-4 sm:px-6">
      <button onClick={onMenu} className="focus-ring grid size-10 place-items-center rounded-lg border border-line lg:hidden" aria-label="Buka menu"><Menu className="size-5" /></button>
      <SearchBox />
      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle className="hidden md:inline-flex" />
        <div className="hidden sm:block"><SystemPill status={live.system} connected={live.connected} /></div>
        <Notifications />
        <Link href="/workspace?new=1" className="focus-ring hidden h-9 items-center gap-1.5 rounded-lg bg-fg px-3 text-sm font-medium text-bg transition hover:bg-fg-hover sm:inline-flex"><Plus className="size-4" />New Chat</Link>
        <Link href="/workspace?new=1" className="focus-ring grid size-9 place-items-center rounded-lg bg-fg text-bg sm:hidden" aria-label="New Chat"><Plus className="size-4" /></Link>
        <Profile user={user} />
      </div>
    </header>
  );
}
