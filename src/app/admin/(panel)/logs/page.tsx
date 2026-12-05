"use client";
import { useEffect, useState } from "react";
import { Card, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/client";

export default function AdminLogs() {
  const [d, setD] = useState<any>(null);
  useEffect(() => { api("/api/admin/logs").then(setD); }, []);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">Logs</h1><p className="mt-1 text-sm text-muted">Audit aktivitas admin dan error/peringatan dari eksekusi agent.</p></div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-0"><h2 className="border-b border-line px-5 py-3 font-semibold">Admin logs</h2>
          <div className="max-h-[600px] overflow-y-auto p-3 font-mono text-[11px]">
            {!d ? <Skeleton className="h-40" /> : d.admin.length === 0 ? <p className="p-2 text-dim">Kosong.</p> : d.admin.map((l: any) => (
              <p key={l.id} className="border-b border-line/40 py-1.5 text-muted"><span className="text-dim">{new Date(l.created_at).toLocaleString("id-ID")}</span> <b className="text-fg">{l.username ?? "—"}</b> {l.action}{l.target ? ` → ${l.target}` : ""} {l.ip ? <span className="text-dim">({l.ip})</span> : null}</p>
            ))}
          </div>
        </Card>
        <Card className="p-0"><h2 className="border-b border-line px-5 py-3 font-semibold">Error & peringatan agent</h2>
          <div className="max-h-[600px] overflow-y-auto p-3 font-mono text-[11px]">
            {!d ? <Skeleton className="h-40" /> : d.taskErrors.length === 0 ? <p className="p-2 text-dim">Tidak ada error.</p> : d.taskErrors.map((l: any) => (
              <p key={l.id} className={`border-b border-line/40 py-1.5 ${l.level === "ERROR" ? "text-danger" : "text-warn"}`}><span className="text-dim">{new Date(l.created_at).toLocaleString("id-ID")}</span> [{l.agent_id?.toUpperCase() ?? "SYS"}] {l.username ? `(${l.username}) ` : ""}{l.message}</p>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
