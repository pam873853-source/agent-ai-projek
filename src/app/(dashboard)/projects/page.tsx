"use client";
import { useConfirm } from "@/components/ui/confirm";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Download, FolderKanban, Plus, Trash2, Upload } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, EmptyState, Input, Modal, Skeleton, Textarea, Badge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api, formatBytes, timeAgo } from "@/lib/client";

interface P { id: string; name: string; description: string; source: string; created_at: string; updated_at: string; file_count: number; total_size: number }

export default function ProjectsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [list, setList] = useState<P[] | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", description: "" });
  const [busy, setBusy] = useState(false);
  const load = () => api<{ projects: P[] }>("/api/projects").then((d) => setList(d.projects)).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api("/api/projects", { method: "POST", json: f }); toast("success", "Proyek dibuat"); setOpen(false); setF({ name: "", description: "" }); load(); }
    catch (err: any) { toast("error", "Gagal membuat proyek", err.message); } finally { setBusy(false); }
  };
  const remove = async (p: P) => {
    if (!(await confirm({ title: "Hapus proyek ini?", description: <>Proyek <b className="text-fg">{p.name}</b> beserta {p.file_count} file akan dihapus permanen.</>, confirmLabel: "Hapus proyek", tone: "danger", icon: "trash" }))) return;
    try { await api(`/api/projects/${p.id}`, { method: "DELETE" }); toast("success", "Proyek dihapus"); load(); } catch (err: any) { toast("error", "Gagal menghapus", err.message); }
  };
  const uploadZip = async (file: File) => {
    const fd = new FormData(); fd.append("file", file);
    try { const r = await api<any>("/api/files/upload", { method: "POST", body: fd }); if (r.project) toast("success", `Proyek "${r.project.name}" dibuat`, `${r.project.files} file diekstrak`); else toast("info", "File diunggah", "Hanya ZIP yang dibuat menjadi proyek."); load(); }
    catch (err: any) { toast("error", "Upload gagal", err.message); }
  };
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader title="Projects" desc="Proyek dari hasil agent, ZIP yang Anda unggah, atau dibuat manual."
        actions={<>
          <label className="focus-ring inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-4 text-sm hover:border-line-2"><Upload className="size-4" />Upload ZIP<input type="file" accept=".zip" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) uploadZip(x); e.target.value = ""; }} /></label>
          <Button onClick={() => setOpen(true)}><Plus className="size-4" />Proyek baru</Button>
        </>} />
      {!list ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        : list.length === 0 ? <Card><EmptyState icon={<FolderKanban className="size-6" />} title="Belum ada proyek" body="Minta Raka atau Bima membuat sesuatu di Chat Workspace, atau unggah ZIP proyek Anda." action={<Link href="/workspace" className="text-sm underline">Buka Chat Workspace</Link>} /></Card>
        : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((p) => (
              <Card key={p.id} className="flex flex-col transition-colors hover:border-line-2">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/files?project=${p.id}`} className="min-w-0"><h3 className="truncate font-semibold hover:underline">{p.name}</h3></Link>
                  <Badge>{p.source}</Badge>
                </div>
                <p className="mt-2 line-clamp-2 min-h-10 text-sm text-muted">{p.description || "—"}</p>
                <p className="mt-4 font-mono text-[11px] text-dim">{p.file_count} file · {formatBytes(p.total_size)} · diperbarui {timeAgo(p.updated_at)}</p>
                <div className="mt-4 flex gap-2">
                  <Link href={`/files?project=${p.id}`} className="flex h-9 flex-1 items-center justify-center rounded-lg border border-line text-sm hover:border-line-2">Buka</Link>
                  <a href={`/api/projects/${p.id}/download`} className="grid size-9 place-items-center rounded-lg border border-line text-muted hover:text-fg" aria-label="Download ZIP" title="Download ZIP"><Download className="size-4" /></a>
                  <button onClick={() => remove(p)} className="grid size-9 place-items-center rounded-lg border border-line text-muted hover:text-danger" aria-label="Hapus"><Trash2 className="size-4" /></button>
                </div>
              </Card>
            ))}
          </div>
        )}
      <Modal open={open} onClose={() => setOpen(false)} title="Proyek baru">
        <form onSubmit={create} className="space-y-4">
          <Input label="Nama proyek" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Textarea label="Deskripsi" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Batal</Button><Button type="submit" loading={busy}>Buat</Button></div>
        </form>
      </Modal>
    </div>
  );
}
