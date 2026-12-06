"use client";
import { useConfirm } from "@/components/ui/confirm";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Bot, FileArchive, FileCode2, FolderOpen, ImageIcon, Loader2, MessageSquarePlus, PanelLeft, Paperclip, RotateCcw, Square, Trash2, User, X, AlertTriangle, CheckCircle2, ArrowRightLeft, Info } from "lucide-react";
import clsx from "clsx";
import { Markdown } from "./Markdown";
import { ModelPickerButton, useModelOverrides, type AgentDefault } from "./ModelPicker";
import { useToast } from "@/components/ui/toast";
import { api, formatBytes, timeAgo } from "@/lib/client";
import { AGENTS, AGENT_MAP, statusLabel, type AgentId, type AgentStatus, avatarStyle } from "@/config/agents";

interface Msg { id: string; role: "user" | "assistant" | "event" | "system"; agent_id: AgentId | null; task_id: string | null; content: string; attachments?: { id: string; filename: string; kind: string; size: number }[]; status: string; created_at: string }
interface Conv { id: string; title: string; mode: string; updated_at: string; message_count: number }
interface Draft { taskId: string; agentId: AgentId; text: string; phase: AgentStatus; status: string; title: string; error?: string; provider?: string; model?: string }
interface Att { id: string; filename: string; kind: string; size: number; project?: { id: string; name: string; files: number; skipped: number } | null }
type Item = { k: "msg"; m: Msg } | { k: "draft"; d: Draft } | { k: "files"; id: string; projectId: string; projectName: string; paths: string[]; agentId?: AgentId } | { k: "route"; id: string; text: string };

const ACCEPT = ".zip,image/png,image/jpeg,image/webp,image/gif,.txt,.log,.js,.jsx,.ts,.tsx,.json,.css,.scss,.html,.md,.py,.php,.go,.rs,.java,.sql,.yml,.yaml,.env.example,.vue,.svelte";

function AgentAvatar({ id, size = "size-8" }: { id: AgentId | null; size?: string }) {
  if (!id) return <span className={`grid ${size} shrink-0 place-items-center rounded-lg border border-line bg-card`}><Bot className="size-4 text-muted" /></span>;
  const m = AGENT_MAP[id];
  return <span className={`grid ${size} shrink-0 place-items-center rounded-lg border border-line font-mono text-xs font-semibold`} style={avatarStyle(m.palette)}>{m.name[0]}</span>;
}

function EventLine({ text, level }: { text: string; level: string }) {
  const Icon = level === "HANDOFF" ? ArrowRightLeft : level === "SUCCESS" ? CheckCircle2 : level === "ERROR" || level === "WARN" ? AlertTriangle : Info;
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex items-start justify-center gap-2 px-4 py-1 text-center">
      <span className={clsx("inline-flex items-start gap-2 rounded-full border px-3 py-1 text-xs", level === "ERROR" ? "border-danger-line text-danger" : level === "WARN" ? "border-warn-line text-warn" : "border-line text-muted")}>
        <Icon className="mt-0.5 size-3.5 shrink-0" /><span className="text-left">{text}</span>
      </span>
    </motion.div>
  );
}

export function Workspace() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [convId, setConvId] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loadingConv, setLoadingConv] = useState(false);
  const [agent, setAgent] = useState<"auto" | AgentId>((AGENTS.find((a) => a.id === params.get("agent"))?.id as AgentId) ?? "auto");
  const [input, setInput] = useState("");
  const [atts, setAtts] = useState<Att[]>([]);
  const [uploading, setUploading] = useState(0);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [showList, setShowList] = useState(false);
  const [modelOverrides, setModelOverride] = useModelOverrides();
  const [agentDefaults, setAgentDefaults] = useState<AgentDefault[]>([]);
  useEffect(() => { api<{ agents: AgentDefault[] }>("/api/agents").then((d) => setAgentDefaults(d.agents)).catch(() => {}); }, []);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const convRef = useRef<string | null>(null);
  useEffect(() => { convRef.current = convId; }, [convId]);

  const loadConvs = useCallback(async () => { try { setConvs((await api<{ conversations: Conv[] }>("/api/conversations")).conversations); } catch { setConvs([]); } }, []);
  useEffect(() => { loadConvs(); }, [loadConvs]);

  const loadConv = useCallback(async (id: string) => {
    setLoadingConv(true);
    try {
      const d = await api<{ conversation: { id: string; project_id: string | null; mode: string }; messages: Msg[] }>(`/api/conversations/${id}`);
      setItems(d.messages.map((m) => ({ k: "msg", m })));
      setProjectId(d.conversation.project_id);
    } catch (e: any) { toast("error", "Gagal memuat percakapan", e.message); setConvId(null); setItems([]); }
    finally { setLoadingConv(false); }
  }, [toast]);

  useEffect(() => {
    if (params.get("new")) { if (convRef.current !== null || items.length) newChat(); else router.replace("/workspace"); return; }
    const c = params.get("c");
    if (c && c !== convRef.current) { convRef.current = c; setConvId(c); loadConv(c); }
    const a = params.get("agent"); if (a && AGENTS.some((x) => x.id === a)) setAgent(a as AgentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    const el = scrollRef.current; if (!el) return;
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [items]);

  const newChat = () => {
    abortRef.current?.abort();
    convRef.current = null; setConvId(null); setItems([]); setAtts([]); setProjectId(null); setInput(""); setShowList(false);
    router.replace("/workspace" + (params.get("agent") ? `?agent=${params.get("agent")}` : ""));
    setTimeout(() => taRef.current?.focus(), 50);
  };

  const openConv = (id: string) => { abortRef.current?.abort(); convRef.current = id; setConvId(id); setShowList(false); router.replace(`/workspace?c=${id}`); loadConv(id); };

  const deleteConv = async (id: string) => {
    if (!(await confirm({ title: "Hapus percakapan ini?", description: "Seluruh pesan di chat ini akan dihapus permanen dan tidak bisa dikembalikan.", confirmLabel: "Hapus chat", tone: "danger", icon: "trash" }))) return;
    try { await api(`/api/conversations/${id}`, { method: "DELETE" }); toast("success", "Percakapan dihapus"); if (id === convId) newChat(); loadConvs(); }
    catch (e: any) { toast("error", "Gagal menghapus", e.message); }
  };

  const upload = async (files: FileList | File[]) => {
    for (const f of Array.from(files).slice(0, 10)) {
      setUploading((n) => n + 1);
      try {
        const fd = new FormData(); fd.append("file", f);
        const r = await api<Att>("/api/files/upload", { method: "POST", body: fd });
        setAtts((a) => [...a, r]);
        if (r.project) { setProjectId(r.project.id); toast("success", `ZIP diekstrak: ${r.project.files} file`, r.project.skipped ? `${r.project.skipped} file dilewati (biner/terlalu besar/tidak aman)` : undefined); }
      } catch (e: any) { toast("error", `Upload ${f.name} gagal`, e.message); }
      finally { setUploading((n) => n - 1); }
    }
  };

  const updateDraft = (taskId: string, fn: (d: Draft) => Draft, create?: Draft) => {
    setItems((list) => {
      const i = list.findIndex((x) => x.k === "draft" && x.d.taskId === taskId);
      if (i === -1) return create ? [...list, { k: "draft", d: create }] : list;
      const copy = list.slice(); copy[i] = { k: "draft", d: fn((list[i] as any).d) }; return copy;
    });
  };

  const send = async (opts: { regenerate?: boolean } = {}) => {
    const text = input.trim();
    if (streaming || uploading) return;
    if (!opts.regenerate && !text) return;
    const attachments = atts.map((a) => a.id);
    if (!opts.regenerate) {
      const optimistic: Msg = { id: `local-${Date.now()}`, role: "user", agent_id: null, task_id: null, content: text, attachments: atts.map(({ id, filename, kind, size }) => ({ id, filename, kind, size })), status: "COMPLETED", created_at: new Date().toISOString() };
      setItems((l) => [...l, { k: "msg", m: optimistic }]);
    } else {
      // drop everything after the last user message locally (server does the same)
      setItems((l) => { let i = l.length - 1; while (i >= 0 && !(l[i].k === "msg" && (l[i] as any).m.role === "user")) i--; return l.slice(0, i + 1); });
    }
    setInput(""); setAtts([]); stick.current = true; setStreaming(true);
    const ctrl = new AbortController(); abortRef.current = ctrl;
    let currentConv = convId;
    try {
      const res = await fetch("/api/chat", {
        method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId: convId ?? undefined, message: opts.regenerate ? "regenerate" : text, agent, attachments, projectId: projectId ?? undefined, regenerate: opts.regenerate, modelOverrides }),
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        if (d.code === "MAINTENANCE" || d.code === "OFFLINE") { location.href = "/maintenance"; return; }
        throw new Error(d.error ?? `HTTP ${res.status}`);
      }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) !== -1) {
          const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          let ev: any; try { ev = JSON.parse(line.slice(6)); } catch { continue; }
          switch (ev.type) {
            case "conversation":
              if (!currentConv) { currentConv = ev.id; convRef.current = ev.id; setConvId(ev.id); router.replace(`/workspace?c=${ev.id}`); loadConvs(); }
              break;
            case "route":
              setItems((l) => [...l, { k: "route", id: `r-${Date.now()}`, text: ev.reason }]);
              break;
            case "task":
              updateDraft(ev.taskId, (d) => ({ ...d, status: ev.status, phase: ev.phase, error: ev.error, provider: ev.provider ?? d.provider, model: ev.model ?? d.model }),
                { taskId: ev.taskId, agentId: ev.agentId, text: "", phase: ev.phase, status: ev.status, title: ev.title, error: ev.error, provider: ev.provider, model: ev.model });
              break;
            case "delta":
              updateDraft(ev.taskId, (d) => ({ ...d, text: d.text + ev.text, phase: d.phase === "THINKING" || d.phase === "READING" ? "TYPING" : d.phase }));
              break;
            case "event":
              setItems((l) => [...l, { k: "msg", m: { id: ev.id ?? `e-${Date.now()}-${Math.random()}`, role: "event", agent_id: ev.agentId ?? null, task_id: null, content: ev.text, status: ev.level, created_at: new Date().toISOString() } }]);
              break;
            case "message":
              setItems((l) => {
                const m: Msg = { id: ev.id, role: "assistant", agent_id: ev.agentId, task_id: ev.taskId, content: ev.content, status: ev.status, created_at: new Date().toISOString() };
                const i = l.findIndex((x) => x.k === "draft" && x.d.taskId === ev.taskId);
                if (i === -1) return [...l, { k: "msg", m }];
                const c = l.slice(); c[i] = { k: "msg", m }; return c;
              });
              break;
            case "files":
              setProjectId(ev.projectId);
              setItems((l) => [...l, { k: "files", id: `f-${Date.now()}-${Math.random()}`, projectId: ev.projectId, projectName: ev.projectName, paths: ev.paths, agentId: ev.agentId }]);
              break;
            case "error":
              toast("error", "Terjadi kesalahan", ev.message);
              setItems((l) => [...l, { k: "msg", m: { id: `err-${Date.now()}`, role: "event", agent_id: null, task_id: null, content: ev.message, status: "ERROR", created_at: new Date().toISOString() } }]);
              break;
          }
        }
      }
    } catch (e: any) {
      if (e.name !== "AbortError") toast("error", "Gagal mengirim pesan", e.message);
    } finally {
      setStreaming(false); abortRef.current = null;
      loadConvs();
      // mark any leftover drafts as interrupted
      setItems((l) => l.map((x) => x.k === "draft" && (x.d.status === "RUNNING" || x.d.status === "QUEUED") ? { k: "draft", d: { ...x.d, status: "INTERRUPTED" } } : x));
    }
  };

  const stop = () => { abortRef.current?.abort(); toast("info", "Streaming dihentikan", "Tugas di server mungkin tetap selesai dan tersimpan di riwayat."); };
  const lastIsAssistant = items.length > 0 && !streaming && items.some((x) => x.k === "msg" && x.m.role === "user");
  const activeDrafts = items.filter((x): x is Extract<Item, { k: "draft" }> => x.k === "draft" && (x.d.status === "RUNNING" || x.d.status === "QUEUED"));

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-0">
      {/* conversation list */}
      <aside className={clsx("absolute inset-y-16 left-0 z-20 w-72 flex-col border-r border-line bg-sidebar lg:static lg:inset-auto lg:flex", showList ? "flex" : "hidden")}>
        <div className="flex items-center gap-2 p-3">
          <button onClick={newChat} className="focus-ring flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-line bg-card text-sm hover:border-line-2"><MessageSquarePlus className="size-4" />Percakapan baru</button>
          <button onClick={() => setShowList(false)} className="grid size-10 place-items-center rounded-lg text-muted lg:hidden" aria-label="Tutup"><X className="size-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {convs === null ? <div className="space-y-2 p-1">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12" />)}</div>
            : convs.length === 0 ? <p className="p-3 text-xs text-muted">Belum ada percakapan.</p>
            : convs.map((c) => (
              <div key={c.id} className={clsx("group flex items-center rounded-lg", c.id === convId ? "bg-card" : "hover:bg-card/60")}>
                <button onClick={() => openConv(c.id)} className="min-w-0 flex-1 px-3 py-2.5 text-left">
                  <p className="truncate text-sm">{c.title}</p>
                  <p className="font-mono text-[10px] text-dim">{c.mode.toUpperCase()} · {timeAgo(c.updated_at)}</p>
                </button>
                <button onClick={() => deleteConv(c.id)} className="mr-1 grid size-8 place-items-center rounded text-dim opacity-100 hover:text-danger lg:opacity-0 lg:group-hover:opacity-100" aria-label="Hapus percakapan"><Trash2 className="size-3.5" /></button>
              </div>
            ))}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2 sm:px-4">
          <button onClick={() => setShowList(true)} className="focus-ring grid size-9 place-items-center rounded-lg border border-line lg:hidden" aria-label="Riwayat percakapan"><PanelLeft className="size-4" /></button>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1 py-1" role="radiogroup" aria-label="Pilih agent">
            {(["auto", ...AGENTS.map((a) => a.id)] as const).map((id) => (
              <button key={id} role="radio" aria-checked={agent === id} onClick={() => setAgent(id as any)}
                className={clsx("focus-ring rounded-lg border px-2.5 py-1.5 text-xs transition sm:px-3", agent === id ? "border-fg bg-fg text-bg" : "border-line text-muted hover:border-line-2 hover:text-fg")}>
                {id === "auto" ? "AUTO · Kelly" : AGENT_MAP[id as AgentId].name}
              </button>
            ))}
          </div>
          <ModelPickerButton agent={agent} overrides={modelOverrides} onChange={setModelOverride} defaults={agentDefaults} />
          {projectId && <Link href={`/files?project=${projectId}`} className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:text-fg sm:flex"><FolderOpen className="size-3.5" />Proyek</Link>}
        </div>

        <div ref={scrollRef} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
            {loadingConv && <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-20" />)}</div>}
            {!loadingConv && items.length === 0 && (
              <div className="py-16 text-center">
                <p className="font-mono text-[11px] tracking-[0.25em] text-muted">{agent === "auto" ? "AUTO MODE" : `CHAT WITH ${AGENT_MAP[agent].name}`}</p>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight">{agent === "auto" ? "Apa yang ingin tim Anda kerjakan?" : `${AGENT_MAP[agent].name} — ${AGENT_MAP[agent].role}`}</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">{agent === "auto" ? "Kelly akan menganalisis perintah Anda dan menugaskan agent yang tepat." : AGENT_MAP[agent].short}</p>
                <div className="mx-auto mt-8 grid max-w-xl gap-2 sm:grid-cols-2">
                  {["Buatkan landing page portfolio dengan Next.js dan Tailwind", "Perbaiki bug di ZIP proyek yang saya upload", "Desain dashboard admin bergaya monokrom", "Buat REST API CRUD produk dengan PostgreSQL"].map((s) => (
                    <button key={s} onClick={() => { setInput(s); taRef.current?.focus(); }} className="rounded-xl border border-line bg-card p-3 text-left text-sm text-muted transition hover:border-line-2 hover:text-fg">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {items.map((it) => {
              if (it.k === "route") return <EventLine key={it.id} text={it.text} level="INFO" />;
              if (it.k === "files") return (
                <motion.div key={it.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl border border-line bg-card p-3">
                  <p className="flex items-center gap-2 text-xs text-muted"><FileCode2 className="size-4" />{it.agentId ? `${AGENT_MAP[it.agentId].name} menyimpan` : "Tersimpan"} {it.paths.length} file ke <b className="text-fg">{it.projectName}</b></p>
                  <div className="mt-2 flex flex-wrap gap-1">{it.paths.slice(0, 12).map((p) => <span key={p} className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">{p}</span>)}{it.paths.length > 12 && <span className="text-[10px] text-dim">+{it.paths.length - 12}</span>}</div>
                  <div className="mt-3 flex gap-2">
                    <Link href={`/files?project=${it.projectId}`} className="rounded-lg border border-line px-3 py-1.5 text-xs hover:border-line-2">Buka File Manager</Link>
                    <a href={`/api/projects/${it.projectId}/download`} className="rounded-lg bg-fg px-3 py-1.5 text-xs font-medium text-bg">Download ZIP</a>
                  </div>
                </motion.div>
              );
              if (it.k === "draft") {
                const d = it.d; const meta = AGENT_MAP[d.agentId];
                return (
                  <div key={d.taskId} className="flex gap-3">
                    <AgentAvatar id={d.agentId} />
                    <div className="min-w-0 flex-1">
                      <p className="mb-1 flex flex-wrap items-center gap-2 text-xs"><b>{meta.name}</b><span className="text-dim">{meta.role}</span>{d.model && <span className="font-mono text-[10px] text-dim">{d.provider}/{d.model}</span>}</p>
                      {d.status === "FAILED" ? (
                        <p className="rounded-lg border border-danger-line bg-danger-bg p-3 text-sm text-danger">{d.error ?? "Tugas gagal"}</p>
                      ) : d.text ? <Markdown content={d.text} /> : null}
                      {(d.status === "RUNNING" || d.status === "QUEUED") && (
                        <p className="mt-1 inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1 font-mono text-[10px] tracking-wider text-muted">
                          <Loader2 className="size-3 animate-spin" />{d.status === "QUEUED" ? `${meta.name} — QUEUED` : d.phase === "TYPING" ? meta.workingLabel : statusLabel(meta, d.phase)}
                        </p>
                      )}
                      {d.status === "INTERRUPTED" && <p className="mt-1 text-xs text-warn">Stream terputus. Hasil akhir (jika selesai) tersedia di Task History.</p>}
                    </div>
                  </div>
                );
              }
              const m = it.m;
              if (m.role === "event" || m.role === "system") return <EventLine key={m.id} text={m.content} level={m.status} />;
              if (m.role === "user") return (
                <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end gap-3">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-line bg-card px-4 py-2.5">
                    <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p>
                    {!!m.attachments?.length && <div className="mt-2 flex flex-wrap gap-1">{m.attachments.map((a) => <span key={a.id} className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">{a.filename}</span>)}</div>}
                  </div>
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-card"><User className="size-4 text-muted" /></span>
                </motion.div>
              );
              const meta = m.agent_id ? AGENT_MAP[m.agent_id] : null;
              return (
                <div key={m.id} className="flex gap-3">
                  <AgentAvatar id={m.agent_id} />
                  <div className="min-w-0 flex-1">
                    <p className="mb-1 text-xs"><b>{meta?.name ?? "AGENT AI"}</b> <span className="text-dim">{meta?.role}</span></p>
                    {m.status === "FAILED" || m.status === "ERROR" ? <p className="rounded-lg border border-danger-line bg-danger-bg p-3 text-sm text-danger">{m.content}</p> : <Markdown content={m.content} />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-line bg-bg px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4">
          <div className="mx-auto max-w-3xl">
            <AnimatePresence>
              {activeDrafts.length > 0 && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 flex flex-wrap gap-1.5">
                  {activeDrafts.map(({ d }) => <span key={d.taskId} className="inline-flex items-center gap-1.5 rounded-md bg-fg px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-bg"><span className="size-1.5 animate-pulse rounded-full bg-bg" />{AGENT_MAP[d.agentId].workingLabel}</span>)}
                </motion.div>
              )}
            </AnimatePresence>
            {(atts.length > 0 || uploading > 0) && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {atts.map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2 py-1 text-xs">
                    {a.kind === "ZIP" ? <FileArchive className="size-3.5" /> : a.kind === "IMAGE" ? <ImageIcon className="size-3.5" /> : <FileCode2 className="size-3.5" />}
                    <span className="max-w-40 truncate">{a.filename}</span><span className="text-dim">{formatBytes(a.size)}</span>
                    <button onClick={() => setAtts((l) => l.filter((x) => x.id !== a.id))} aria-label="Hapus lampiran" className="text-dim hover:text-fg"><X className="size-3" /></button>
                  </span>
                ))}
                {uploading > 0 && <span className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs text-muted"><Loader2 className="size-3 animate-spin" />Mengunggah…</span>}
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-card p-2 focus-within:border-line-2"
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}>
              <input ref={fileRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
              <button onClick={() => fileRef.current?.click()} className="focus-ring grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-card-2 hover:text-fg" aria-label="Lampirkan file (ZIP, gambar, kode)" title="Lampirkan ZIP, gambar, kode, log"><Paperclip className="size-4" /></button>
              <textarea ref={taRef} value={input} onChange={(e) => { setInput(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(220, e.target.scrollHeight) + "px"; }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                rows={1} placeholder={agent === "auto" ? "Tulis perintah untuk tim… (Enter kirim, Shift+Enter baris baru)" : `Pesan untuk ${AGENT_MAP[agent].name}…`}
                className="max-h-56 min-h-10 flex-1 resize-none bg-transparent px-1 py-2.5 text-sm outline-none placeholder:text-dim" aria-label="Pesan" />
              {lastIsAssistant && !input && <button onClick={() => send({ regenerate: true })} className="focus-ring grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-card-2 hover:text-fg" title="Regenerate jawaban terakhir" aria-label="Regenerate"><RotateCcw className="size-4" /></button>}
              {streaming
                ? <button onClick={stop} className="focus-ring grid size-10 shrink-0 place-items-center rounded-xl bg-fg text-bg" aria-label="Hentikan"><Square className="size-3.5 fill-current" /></button>
                : <button onClick={() => send()} disabled={!input.trim() || uploading > 0} className="focus-ring grid size-10 shrink-0 place-items-center rounded-xl bg-fg text-bg transition disabled:opacity-30" aria-label="Kirim"><ArrowUp className="size-4" /></button>}
            </div>
            <p className="mt-1.5 text-center text-[10px] text-dim">Maks {process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 4} MB per file · ZIP diekstrak aman (anti ZIP-Slip) · kode tidak pernah dieksekusi</p>
          </div>
        </div>
      </section>
    </div>
  );
}
