"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { MessageSquare } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Card, Skeleton } from "@/components/ui/primitives";
import { useLive } from "@/hooks/use-live";
import { api } from "@/lib/client";
import { AGENT_MAP, BUSY_STATUSES, type AgentId, avatarStyle } from "@/config/agents";
import { PROVIDER_META } from "@/config/providers";

interface W { id: AgentId; name: string; role: string; enabled: boolean; provider: string; model: string; fallbackProvider: string | null; fallbackModel: string | null; connection: string; status: string; taskTitle: string | null; progress: number; completed: number; failed: number; description: string; personality: string; skills: string[] }

export default function WorkersPage() {
  const live = useLive();
  const [list, setList] = useState<W[] | null>(null);
  useEffect(() => { api<{ agents: W[] }>("/api/agents").then((d) => setList(d.agents)).catch(() => setList([])); }, []);
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader title="AI Workers" desc="Enam pekerja AI, provider & model yang dikonfigurasi admin, serta status real-time." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {!list ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72" />) : list.map((w, i) => {
          const l = live.agents.find((a) => a.id === w.id);
          const status = l?.status ?? w.status;
          const notConfigured = w.connection === "NOT_CONFIGURED";
          const m = AGENT_MAP[w.id];
          return (
            <motion.div key={w.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className="flex h-full flex-col transition-colors hover:border-line-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line font-mono text-base font-semibold" style={avatarStyle(m.palette)}>{w.name[0]}</span>
                    <div className="min-w-0"><h3 className="font-semibold">{w.name}</h3><p className="text-xs text-muted">{w.role}</p></div>
                  </div>
                  <Badge className="shrink-0" tone={notConfigured ? "warn" : !w.enabled ? "danger" : BUSY_STATUSES.includes(status as any) ? "solid" : "default"}>
                    {notConfigured ? "NOT CONFIGURED" : !w.enabled ? "DISABLED" : status}
                  </Badge>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted">{w.description}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">{w.skills.slice(0, 8).map((s) => <span key={s} className="rounded-md border border-line px-2 py-0.5 text-[11px] text-muted">{s}</span>)}</div>
                <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-xs">
                  <div className="flex justify-between gap-2"><dt className="shrink-0 text-muted">Provider</dt><dd className="min-w-0 truncate text-right">{PROVIDER_META[w.provider as keyof typeof PROVIDER_META]?.label} · <span className="font-mono">{w.model}</span></dd></div>
                  {w.fallbackProvider && <div className="flex justify-between gap-2"><dt className="shrink-0 text-muted">Fallback</dt><dd className="min-w-0 truncate text-right">{PROVIDER_META[w.fallbackProvider as keyof typeof PROVIDER_META]?.label} · <span className="font-mono">{w.fallbackModel}</span></dd></div>}
                  <div className="flex justify-between"><dt className="text-muted">Koneksi</dt><dd className="font-mono">{w.connection}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Tugas selesai / gagal</dt><dd className="font-mono">{w.completed} / {w.failed}</dd></div>
                  {l?.taskTitle && <div className="flex justify-between gap-2"><dt className="shrink-0 text-muted">Sedang</dt><dd className="min-w-0 truncate text-right">{l.taskTitle}</dd></div>}
                </dl>
                <Link href={`/workspace?agent=${w.id}`} className="focus-ring mt-5 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-line bg-card-2 text-sm transition hover:border-line-2"><MessageSquare className="size-4" />Chat with {w.name}</Link>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
