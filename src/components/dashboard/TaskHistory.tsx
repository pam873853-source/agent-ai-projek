"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Button, Card, EmptyState, Modal, Select, Skeleton } from "@/components/ui/primitives";
import { Markdown } from "@/components/chat/Markdown";
import { useToast } from "@/components/ui/toast";
import { api, timeAgo } from "@/lib/client";
import { AGENTS } from "@/config/agents";

interface T { id: string; agent_id: string; assigned_by: string; title: string; status: string; phase: string; progress: number; error: string | null; attempts: number; provider_used: string | null; model_used: string | null; conversation_id: string | null; project_id: string | null; created_at: string; completed_at: string | null; started_at: string | null }

const tone = (s: string) => (s === "COMPLETED" ? "ok" : s === "FAILED" ? "danger" : s === "RUNNING" ? "solid" : "default") as any;

export function TaskHistory() {
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState("");
  const [agent, setAgent] = useState("");
  const [list, setList] = useState<T[] | null>(null);
  const [detail, setDetail] = useState<{ task: T & { instruction: string; result: string | null }; logs: { id: number; level: string; message: string; created_at: string }[]; children: { id: string; agent_id: string; title: string; status: string }[] } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const load = useCallback(() => {
    setList(null);
    const q = new URLSearchParams(); if (status) q.set("status", status); if (agent) q.set("agent", agent);
    api<{ tasks: T[] }>(`/api/tasks?${q}`).then((d) => setList(d.tasks)).catch(() => setList([]));
  }, [status, agent]);
  useEffect(() => { load(); }, [load]);
  const open = useCallback(async (id: string) => {
    try { setDetail(await api(`/api/tasks/${id}`)); } catch (e: any) { toast("error", "Gagal memuat tugas", e.message); }
  }, [toast]);
  useEffect(() => { const t = params.get("task"); if (t) open(t); }, [params, open]);
  const retry = async () => {
    if (!detail) return; setRetrying(true);
    try {
      const r = await api<{ ok: boolean; taskId: string; error?: string }>(`/api/tasks/${detail.task.id}/retry`, { method: "POST", json: {} });
      if (r.ok) toast("success", "Retry berhasil", "Tugas baru selesai dijalankan."); else toast("error", "Retry gagal", r.error);
      load(); open(r.taskId);
    } catch (e: any) { toast("error", "Retry gagal", e.message); } finally { setRetrying(false); }
  };
  const dur = (t: T) => t.started_at && t.completed_at ? `${((+new Date(t.completed_at) - +new Date(t.started_at)) / 1000).toFixed(1)} dtk` : "—";
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader title="Task History" desc="Setiap tugas agent, status, provider yang dipakai, dan log eksekusinya."
        actions={<div className="flex gap-2"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status"><option value="">Semua status</option>{["QUEUED", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"].map((s) => <option key={s}>{s}</option>)}</Select>
          <Select value={agent} onChange={(e) => setAgent(e.target.value)} aria-label="Filter agent"><option value="">Semua agent</option>{AGENTS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></div>} />
      <Card className="overflow-hidden p-0">
        {!list ? <div className="space-y-2 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10" />)}</div>
          : list.length === 0 ? <EmptyState title="Belum ada tugas" body="Tugas muncul di sini setelah agent menjalankan perintah Anda." />
          : (
            <>
            {/* mobile & tablet: stacked cards, no horizontal scrolling */}
            <ul className="divide-y divide-line lg:hidden">
              {list.map((t) => (
                <li key={t.id}>
                  <button onClick={() => router.replace(`/history?task=${t.id}`)} className="block w-full px-4 py-3 text-left hover:bg-card-2">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 truncate text-sm">{t.title}</p>
                      <Badge className="shrink-0" tone={tone(t.status)}>{t.status}</Badge>
                    </div>
                    {t.error && <p className="mt-1 truncate text-xs text-danger">{t.error}</p>}
                    <p className="mt-1.5 truncate font-mono text-[11px] text-muted">{t.agent_id.toUpperCase()} · {t.provider_used ? `${t.provider_used}/${t.model_used}` : "—"} · {dur(t)} · {timeAgo(t.created_at)}</p>
                  </button>
                </li>
              ))}
            </ul>
            <table className="hidden w-full table-fixed text-sm lg:table">
                <thead className="border-b border-line text-left text-xs text-muted"><tr><th className="w-[38%] px-4 py-3 font-medium">Tugas</th><th className="px-4 py-3 font-medium">Agent</th><th className="px-4 py-3 font-medium">Status</th><th className="hidden px-4 py-3 font-medium xl:table-cell">Provider</th><th className="px-4 py-3 font-medium">Durasi</th><th className="px-4 py-3 font-medium">Waktu</th></tr></thead>
                <tbody>
                  {list.map((t) => (
                    <tr key={t.id} onClick={() => { router.replace(`/history?task=${t.id}`); }} className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-card-2">
                      <td className="truncate px-4 py-3">{t.title}{t.error && <p className="truncate text-xs text-danger">{t.error}</p>}</td>
                      <td className="px-4 py-3 font-mono text-xs">{t.agent_id.toUpperCase()}<span className="block truncate text-[10px] text-dim">oleh {t.assigned_by}</span></td>
                      <td className="px-4 py-3"><Badge tone={tone(t.status)}>{t.status}</Badge></td>
                      <td className="hidden truncate px-4 py-3 font-mono text-xs text-muted xl:table-cell">{t.provider_used ? `${t.provider_used}/${t.model_used}` : "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted">{dur(t)}</td>
                      <td className="truncate px-4 py-3 text-xs text-muted">{timeAgo(t.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
            </table>
            </>
          )}
      </Card>
      <Modal open={!!detail} onClose={() => { setDetail(null); router.replace("/history"); }} title={detail?.task.title ?? ""} wide>
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={tone(detail.task.status)}>{detail.task.status}</Badge>
              <span className="font-mono text-xs text-muted">{detail.task.agent_id.toUpperCase()} · percobaan {detail.task.attempts} · {detail.task.provider_used ?? "provider belum dipanggil"}</span>
              <div className="ml-auto flex gap-2">
                {detail.task.conversation_id && <Link href={`/workspace?c=${detail.task.conversation_id}`} className="rounded-lg border border-line px-3 py-1.5 text-xs hover:border-line-2">Buka percakapan</Link>}
                {detail.task.status === "FAILED" && <Button size="sm" onClick={retry} loading={retrying}><RotateCcw className="size-3.5" />Retry</Button>}
              </div>
            </div>
            <div><p className="mb-1 text-xs text-muted">Instruksi</p><pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-[#0b0b0b] p-3 font-mono text-xs">{detail.task.instruction}</pre></div>
            {detail.task.error && <p className="rounded-lg border border-[#4a2323] bg-[#1d1212] p-3 text-danger">{detail.task.error}</p>}
            {detail.task.result && <div><p className="mb-1 text-xs text-muted">Hasil</p><div className="max-h-96 overflow-auto rounded-lg border border-line p-3"><Markdown content={detail.task.result} /></div></div>}
            {detail.children.length > 0 && <div><p className="mb-1 text-xs text-muted">Sub-tugas</p>{detail.children.map((c) => <button key={c.id} onClick={() => open(c.id)} className="flex w-full justify-between border-b border-line/60 py-1.5 text-left text-xs hover:text-fg"><span>{c.agent_id.toUpperCase()} · {c.title}</span><span className="font-mono">{c.status}</span></button>)}</div>}
            <div><p className="mb-1 text-xs text-muted">Log</p><div className="max-h-56 space-y-1 overflow-auto rounded-lg border border-line bg-[#0b0b0b] p-3 font-mono text-[11px]">
              {detail.logs.length === 0 ? <p className="text-dim">Tidak ada log.</p> : detail.logs.map((l) => <p key={l.id} className={l.level === "ERROR" ? "text-danger" : l.level === "WARN" ? "text-warn" : "text-muted"}><span className="text-dim">{new Date(l.created_at).toLocaleTimeString("id-ID")}</span> [{l.level}] {l.message}</p>)}
            </div></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
