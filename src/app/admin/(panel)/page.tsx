"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, AlertTriangle, Bot, Cpu, ListChecks, Users, Zap, Wifi } from "lucide-react";
import { Badge, Card, Skeleton } from "@/components/ui/primitives";
import { SystemPill } from "@/components/layout/Topbar";
import { MaintenanceToggle } from "@/components/admin/MaintenanceToggle";
import { api, timeAgo } from "@/lib/client";

export default function AdminOverview() {
  const [d, setD] = useState<any>(null);
  const load = () => api("/api/admin/overview").then(setD).catch(() => {});
  useEffect(() => { load(); const id = setInterval(load, 10000); return () => clearInterval(id); }, []);
  if (!d) return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>;
  const c = d.counts;
  const cards = [
    { l: "Total pengguna", v: c.users, i: Users }, { l: "Online (15 mnt)", v: c.online, i: Wifi },
    { l: "Agent aktif", v: `${d.activeAgents}/${d.enabledAgents}`, i: Bot }, { l: "Tugas berjalan", v: c.running, i: Activity },
    { l: "Total tugas", v: c.tasks, i: ListChecks }, { l: "Tugas gagal", v: c.failed, i: AlertTriangle },
    { l: "API requests", v: c.requests, i: Zap }, { l: "Total token", v: Number(c.tokens).toLocaleString("id-ID"), i: Cpu },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight">Admin Overview</h1><SystemPill status={d.system} connected /></div>
      <MaintenanceToggle onChange={load} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((x) => <Card key={x.l} className="p-4"><x.i className="size-4 text-muted" /><p className="mt-3 text-2xl font-semibold tabular-nums">{x.v}</p><p className="text-xs text-muted">{x.l}</p></Card>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex justify-between"><h2 className="font-semibold">Status agent</h2><Link href="/admin/agents" className="text-xs text-muted hover:text-fg">Kelola →</Link></div>
          <div className="divide-y divide-line">{d.agents.map((a: any) => (
            <div key={a.id} className="flex items-center justify-between py-2.5 text-sm">
              <span>{a.name} <span className="text-muted">· {a.provider}/{a.model}</span></span>
              <Badge tone={a.connection === "NOT_CONFIGURED" ? "warn" : a.connection === "FAILED" ? "danger" : a.connection === "CONNECTED" ? "ok" : "default"}>{!a.enabled ? "DISABLED" : a.connection === "NOT_CONFIGURED" ? "NOT CONFIGURED" : `${a.status} · ${a.connection}`}</Badge>
            </div>
          ))}</div>
        </Card>
        <Card>
          <div className="mb-3 flex justify-between"><h2 className="font-semibold">Pengguna terbaru</h2><Link href="/admin/users" className="text-xs text-muted hover:text-fg">Semua →</Link></div>
          <div className="divide-y divide-line">{d.recentUsers.map((u: any) => (
            <div key={u.id} className="flex items-center justify-between py-2.5 text-sm"><span className="truncate">{u.username} <span className="text-muted">{u.email}</span></span><span className="flex items-center gap-2"><Badge>{u.role}</Badge><span className="text-xs text-dim">{timeAgo(u.created_at)}</span></span></div>
          ))}</div>
          {c.request_errors > 0 && <p className="mt-4 text-xs text-warn">{c.request_errors} request API gagal tercatat — lihat API Configuration → Error terbaru.</p>}
        </Card>
      </div>
    </div>
  );
}
