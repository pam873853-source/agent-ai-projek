"use client";
import { useConfirm } from "@/components/ui/confirm";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, Download, File as FileIcon, FilePlus, Folder, Pencil, Save, Trash2, X, Eye } from "lucide-react";
import clsx from "clsx";
import hljs from "highlight.js/lib/common";
import { Button, Card, EmptyState, Input, Modal, Select, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api, formatBytes, timeAgo } from "@/lib/client";

interface PF { path: string; size: number; is_binary: boolean; updated_by_agent: string | null; updated_at: string }
interface Node { name: string; path: string; children: Map<string, Node>; file?: PF }

function buildTree(files: PF[]): Node {
  const root: Node = { name: "", path: "", children: new Map() };
  for (const f of files) {
    const parts = f.path.split("/"); let cur = root;
    parts.forEach((part, i) => {
      const p = parts.slice(0, i + 1).join("/");
      if (!cur.children.has(part)) cur.children.set(part, { name: part, path: p, children: new Map() });
      cur = cur.children.get(part)!;
      if (i === parts.length - 1) cur.file = f;
    });
  }
  return root;
}

function Tree({ node, depth, selected, onSelect, open, toggle }: { node: Node; depth: number; selected: string | null; onSelect: (p: string) => void; open: Set<string>; toggle: (p: string) => void }) {
  const kids = [...node.children.values()].sort((a, b) => (a.file ? 1 : 0) - (b.file ? 1 : 0) || a.name.localeCompare(b.name));
  return (
    <ul>
      {kids.map((k) => {
        const isDir = !k.file;
        const isOpen = open.has(k.path);
        return (
          <li key={k.path}>
            <button onClick={() => (isDir ? toggle(k.path) : onSelect(k.path))} style={{ paddingLeft: 8 + depth * 14 }}
              className={clsx("flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-[13px]", selected === k.path ? "bg-card-2 text-fg" : "text-muted hover:bg-card hover:text-fg")}>
              {isDir ? (isOpen ? <ChevronDown className="size-3.5 shrink-0" /> : <ChevronRight className="size-3.5 shrink-0" />) : <span className="w-3.5" />}
              {isDir ? <Folder className="size-3.5 shrink-0" /> : <FileIcon className="size-3.5 shrink-0" />}
              <span className="truncate">{k.name}</span>
            </button>
            {isDir && isOpen && <Tree node={k} depth={depth + 1} selected={selected} onSelect={onSelect} open={open} toggle={toggle} />}
          </li>
        );
      })}
    </ul>
  );
}

const PREVIEWABLE = /\.(html?)$/i;

export function FileManager() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const [projects, setProjects] = useState<{ id: string; name: string }[] | null>(null);
  const pid = params.get("project");
  const [files, setFiles] = useState<PF[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [content, setContent] = useState<{ path: string; content: string; is_binary: boolean; size: number; updated_at: string; updated_by_agent: string | null } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [newOpen, setNewOpen] = useState(false);
  const [newPath, setNewPath] = useState("");
  const [preview, setPreview] = useState(false);

  useEffect(() => { api<{ projects: any[] }>("/api/projects").then((d) => { setProjects(d.projects); if (!pid && d.projects[0]) router.replace(`/files?project=${d.projects[0].id}`); }).catch(() => setProjects([])); }, [pid, router]);
  const loadFiles = useCallback(async () => {
    if (!pid) return;
    setFiles(null);
    try {
      const d = await api<{ files: PF[] }>(`/api/projects/${pid}`);
      setFiles(d.files);
      setOpen(new Set(d.files.flatMap((f) => { const parts = f.path.split("/"); return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/")); }).filter((p) => p.split("/").length <= 1)));
    } catch (e: any) { toast("error", "Gagal memuat file", e.message); setFiles([]); }
  }, [pid, toast]);
  useEffect(() => { setSel(null); setContent(null); loadFiles(); }, [loadFiles]);

  const openFile = async (path: string) => {
    setSel(path); setEditing(false); setPreview(false); setContent(null);
    try { const d = await api<{ file: any }>(`/api/projects/${pid}/files?path=${encodeURIComponent(path)}`); setContent(d.file); setDraft(d.file.content ?? ""); }
    catch (e: any) { toast("error", "Gagal membuka file", e.message); }
  };
  const save = async () => {
    if (!content) return; setSaving(true);
    try { await api(`/api/projects/${pid}/files`, { method: "PUT", json: { path: content.path, content: draft } }); toast("success", "File disimpan"); setEditing(false); setContent({ ...content, content: draft, size: new Blob([draft]).size }); loadFiles(); }
    catch (e: any) { toast("error", "Gagal menyimpan", e.message); } finally { setSaving(false); }
  };
  const remove = async (path: string) => {
    if (!(await confirm({ title: "Hapus file ini?", description: <>File <code className="rounded bg-input px-1 py-0.5 font-mono text-xs text-fg">{path}</code> akan dihapus permanen dari proyek.</>, confirmLabel: "Hapus file", tone: "danger", icon: "trash" }))) return;
    try { await api(`/api/projects/${pid}/files?path=${encodeURIComponent(path)}`, { method: "DELETE" }); toast("success", "File dihapus"); setSel(null); setContent(null); loadFiles(); }
    catch (e: any) { toast("error", "Gagal menghapus", e.message); }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/projects/${pid}/files`, { method: "PUT", json: { path: newPath, content: "" } }); setNewOpen(false); setNewPath(""); await loadFiles(); openFile(newPath.replace(/^\/+/, "")); }
    catch (e: any) { toast("error", "Gagal membuat file", e.message); }
  };
  const tree = useMemo(() => buildTree(files ?? []), [files]);
  const highlighted = useMemo(() => {
    if (!content || content.is_binary) return "";
    const ext = content.path.split(".").pop() ?? "";
    try { return hljs.getLanguage(ext) ? hljs.highlight(content.content, { language: ext }).value : hljs.highlightAuto(content.content.slice(0, 200000)).value; } catch { return ""; }
  }, [content]);

  if (projects && projects.length === 0) return <div className="p-6"><Card><EmptyState title="Belum ada proyek" body="Buat proyek atau unggah ZIP di halaman Projects." /></Card></div>;

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <div className="w-full sm:w-64"><Select value={pid ?? ""} onChange={(e) => router.replace(`/files?project=${e.target.value}`)} aria-label="Pilih proyek">
          {projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select></div>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setNewOpen(true)} disabled={!pid}><FilePlus className="size-4" />File baru</Button>
          {pid && <a href={`/api/projects/${pid}/download`} className="focus-ring inline-flex h-8 items-center gap-2 rounded-lg bg-fg px-3 text-xs font-medium text-bg"><Download className="size-4" />Download ZIP</a>}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="max-h-60 overflow-y-auto border-b border-line p-2 md:max-h-none md:w-72 md:border-b-0 md:border-r">
          {files === null ? <div className="space-y-1.5 p-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-6" />)}</div>
            : files.length === 0 ? <p className="p-3 text-xs text-muted">Proyek ini belum memiliki file.</p>
            : <Tree node={tree} depth={0} selected={sel} onSelect={openFile} open={open} toggle={(p) => setOpen((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; })} />}
        </aside>
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!sel ? <div className="grid flex-1 place-items-center p-6 text-sm text-muted">Pilih file untuk dibaca atau diedit.</div> : !content ? <div className="p-4"><Skeleton className="h-64" /></div> : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
                <p className="min-w-0 flex-1 truncate font-mono text-xs">{content.path} <span className="text-dim">· {formatBytes(content.size)} · {content.updated_by_agent ? `oleh ${content.updated_by_agent.toUpperCase()}` : "manual"} · {timeAgo(content.updated_at)}</span></p>
                {!content.is_binary && !editing && PREVIEWABLE.test(content.path) && <Button size="sm" variant="ghost" onClick={() => setPreview(!preview)}><Eye className="size-4" />{preview ? "Kode" : "Preview"}</Button>}
                {!content.is_binary && (editing
                  ? <><Button size="sm" variant="ghost" onClick={() => { setEditing(false); setDraft(content.content); }}><X className="size-4" />Batal</Button><Button size="sm" onClick={save} loading={saving}><Save className="size-4" />Simpan</Button></>
                  : <Button size="sm" variant="secondary" onClick={() => { setEditing(true); setPreview(false); }}><Pencil className="size-4" />Edit</Button>)}
                <Button size="sm" variant="danger" onClick={() => remove(content.path)}><Trash2 className="size-4" /></Button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                {content.is_binary ? <p className="p-4 text-sm text-muted">File biner tidak dapat ditampilkan. Unduh proyek sebagai ZIP untuk mengaksesnya.</p>
                  : editing ? <textarea value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false} className="h-full min-h-[60vh] w-full resize-none bg-code p-4 font-mono text-[12.5px] leading-relaxed outline-none" aria-label="Editor file" />
                  : preview ? <iframe title="Preview" sandbox="" srcDoc={content.content} className="h-full min-h-[60vh] w-full bg-white" />
                  : <pre className="p-4 text-[12.5px] leading-relaxed"><code className="hljs font-mono" dangerouslySetInnerHTML={{ __html: highlighted || content.content.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!) }} /></pre>}
              </div>
            </>
          )}
        </section>
      </div>
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="File baru">
        <form onSubmit={create} className="space-y-4">
          <Input label="Path file (mis. src/components/Button.tsx)" required value={newPath} onChange={(e) => setNewPath(e.target.value)} />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setNewOpen(false)}>Batal</Button><Button type="submit">Buat</Button></div>
        </form>
      </Modal>
    </div>
  );
}
