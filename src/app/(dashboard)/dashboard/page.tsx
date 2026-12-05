"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Bot, CheckCircle2, FolderKanban, MessagesSquare, XCircle, ArrowUpRight, Database, Cpu } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { Office } from "@/components/office3d/Office";
import { useLive } from "@/hooks/use-live";
import { api, timeAgo } from "@/lib/client";
import { AGENT_MAP, BUSY_STATUSES, avatarStyle } from "@/config/agents";
import { PROVIDER_META } from "@/config/providers";

interface Dash {
  stats: { totalWorkers: number; activeWorkers: number; completedTasks: number; failedTasks: number; runningTasks: number; conversations: number; projects: number };
  providers: { provider: string; configured: boolean; source: string | null }[];
  system: string; dbLatency: number;
  activity: { id: number; agent_id: string | null; level: string; message: string; created_at: string }[];
  projects: { id: string; name: string; source: string; updated_at: string; file_count: number }[];
  running: { id: string; agent_id: string; title: string; phase: string; progress: number }[];
  perDay: { day: string; completed: number; failed: number }[];
}

export default function DashboardPage() {
  const live = useLive();
  const [d, setD] = useState<Dash | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => { try { setD(await api<Dash>("/api/dashboard")); setErr(""); } catch (e: any) { setErr(e.message); } }, []);
  useEffect(() => { load(); const id = setInterval(load, 15000); return () => clearInterval(id); }, [load]);
  // refresh when live running set changes (tasks start/finish)
  const runningKey = live.running.map((r) => r.id).join(",");
  useEffect(() => { if (live.connected) load(); }, [runningKey, live.connected, load]);

  const activeLive = live.agents.filter((a) => BUSY_STATUSES.includes(a.status)).length;
  const cards = d ? [
    { label: "Total AI Workers", value: d.stats.totalWorkers, icon: Bot },
    { label: "Active Workers", value: live.connected ? activeLive : d.stats.activeWorkers, icon: Activity },
    { label: "Completed Tasks", value: d.stats.completedTasks, icon: CheckCircle2 },
    { label: "Failed Tasks", value: d.stats.failedTasks, icon: XCircle },
    { label: "Total Conversations", value: d.stats.conversations, icon: MessagesSquare },
    { label: "Total Projects", value: d.stats.projects, icon: FolderKanban },
  ] : [];
  const running = live.connected ? live.running : d?.running ?? [];
  const activity = live.activity.length ? live.activity : d?.activity ?? [];
  const max = Math.max(1, ...(d?.perDay ?? []).map((x) => x.completed + x.failed));

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader title="Dashboard" desc="Ringkasan tim AI Anda — semua angka dibaca langsung dari database." />
      {err && <p className="mb-4 rounded-lg border border-danger-line bg-danger-bg p-3 text-sm text-danger">{err}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {!d ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24" />) : cards.map((c, i) => (
          <motion.div key={c.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Card className="h-full p-4 transition-colors hover:border-line-2">
              <c.icon className="size-4 text-muted" />
              <p className="mt-3 text-2xl font-semibold tabular-nums">{c.value}</p>
              <p className="text-xs text-muted">{c.label}</p>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-medium">3D Office Preview</h2><Link href="/workers" className="text-xs text-muted hover:text-fg">Semua worker →</Link></div>
          <Office live={live.agents.length ? live.agents : undefined} height="h-[380px] sm:h-[460px]" />
        </section>
        <section>
          <h2 className="mb-3 text-sm font-medium">Active Workers</h2>
          <Card className="divide-y divide-line p-0">
            {(live.agents.length ? live.agents : []).map((a) => (
              <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                <span className="grid size-8 place-items-center rounded-lg border border-line font-mono text-xs" style={avatarStyle(AGENT_MAP[a.id].palette)}>{a.name[0]}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{a.name} <span className="font-normal text-muted">· {a.role}</span></p>
                  <p className="truncate text-xs text-muted">{a.taskTitle ?? (a.enabled ? "Menunggu tugas" : "Dinonaktifkan admin")}</p>
                </div>
                <Badge tone={a.connection === "NOT_CONFIGURED" ? "warn" : BUSY_STATUSES.includes(a.status) ? "solid" : a.status === "ERROR" ? "danger" : "default"}>
                  {a.connection === "NOT_CONFIGURED" ? "NOT CONFIGURED" : a.status}
                </Badge>
              </div>
            ))}
            {!live.agents.length && <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
          </Card>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section>
          <h2 className="mb-3 text-sm font-medium">Task Progress</h2>
          <Card className="space-y-4">
            {running.length === 0 ? <p className="text-sm text-muted">Tidak ada tugas yang sedang berjalan.</p> : running.map((t) => (
              <div key={t.id}>
                <div className="flex justify-between text-xs"><span className="truncate"><b>{t.agent_id.toUpperCase()}</b> · {t.title}</span><span className="font-mono text-muted">{t.progress}%</span></div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line"><motion.div className="h-full bg-fg" animate={{ width: `${t.progress}%` }} /></div>
                <p className="mt-1 font-mono text-[10px] text-dim">{t.phase}</p>
              </div>
            ))}
            {d && (
              <div className="border-t border-line pt-4">
                <p className="mb-2 text-xs text-muted">7 hari terakhir</p>
                <div className="flex h-20 items-end gap-1.5">
                  {d.perDay.map((x) => (
                    <div key={x.day} className="flex flex-1 flex-col justify-end gap-px" title={`${x.day}: ${x.completed} selesai, ${x.failed} gagal`}>
                      <div className="rounded-sm bg-danger/70" style={{ height: `${(x.failed / max) * 64}px` }} />
                      <div className="rounded-sm bg-fg" style={{ height: `${(x.completed / max) * 64}px`, minHeight: 2 }} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </section>
        <section>
          <h2 className="mb-3 text-sm font-medium">Recent Activities</h2>
          <Card className="max-h-[340px] space-y-3 overflow-y-auto">
            {activity.length === 0 ? <EmptyState title="Belum ada aktivitas" body="Mulai percakapan untuk melihat tim bekerja." action={<Link href="/workspace" className="text-xs underline">Buka Chat Workspace</Link>} /> : activity.map((a) => (
              <div key={a.id} className="flex gap-3 text-sm">
                <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${a.level === "ERROR" ? "bg-danger" : a.level === "SUCCESS" ? "bg-fg" : "bg-dim"}`} />
                <div className="min-w-0"><p className="text-sm leading-snug">{a.message}</p><p className="font-mono text-[10px] text-dim">{timeAgo(a.created_at)}</p></div>
              </div>
            ))}
          </Card>
        </section>
        <section className="space-y-6">
          <div>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-medium">Recent Projects</h2><Link href="/projects" className="text-xs text-muted hover:text-fg">Semua →</Link></div>
            <Card className="divide-y divide-line p-0">
              {!d ? <Skeleton className="m-4 h-16" /> : d.projects.length === 0 ? <p className="p-4 text-sm text-muted">Belum ada proyek.</p> : d.projects.map((p) => (
                <Link key={p.id} href={`/files?project=${p.id}`} className="flex items-center justify-between px-4 py-3 text-sm hover:bg-card-2">
                  <span className="truncate">{p.name}</span><span className="flex items-center gap-1 text-xs text-muted">{p.file_count} file <ArrowUpRight className="size-3" /></span>
                </Link>
              ))}
            </Card>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-medium">AI System Status</h2>
            <Card className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="flex items-center gap-2 text-muted"><Cpu className="size-4" />System</span><span className="font-mono text-xs">{live.system}</span></div>
              <div className="flex justify-between"><span className="flex items-center gap-2 text-muted"><Database className="size-4" />Database</span><span className="font-mono text-xs">{d ? `OK · ${d.dbLatency}ms` : "…"}</span></div>
              <div className="flex justify-between"><span className="flex items-center gap-2 text-muted"><Activity className="size-4" />Realtime</span><span className="font-mono text-xs">{live.connected ? "CONNECTED" : "RECONNECTING"}</span></div>
              <div className="border-t border-line pt-2">
                {d?.providers.map((p) => (
                  <div key={p.provider} className="flex justify-between py-1 text-xs">
                    <span className="text-muted">{PROVIDER_META[p.provider as keyof typeof PROVIDER_META]?.label ?? p.provider}</span>
                    <span className={`font-mono ${p.configured ? "" : "text-warn"}`}>{p.configured ? "CONFIGURED" : "NOT CONFIGURED"}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
