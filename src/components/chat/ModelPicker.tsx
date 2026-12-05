"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Cpu, Loader2, RefreshCw, Search, X } from "lucide-react";
import clsx from "clsx";
import { api } from "@/lib/client";
import { AGENTS, AGENT_MAP, avatarStyle, type AgentId } from "@/config/agents";

export type ProviderId = "anthropic" | "openai" | "gemini" | "groq" | "openrouter";
export interface ModelChoice { provider: ProviderId; model: string }
export type ModelOverrides = Partial<Record<AgentId, ModelChoice>>;

interface ProviderInfo { id: ProviderId; label: string; configured: boolean }
interface ModelInfo { id: string; name: string; free: boolean; pricing: "free" | "free-tier" | "paid" | "unknown"; contextLength?: number; promptPrice?: number; completionPrice?: number; description?: string; vision?: boolean }
interface ModelList { models: ModelInfo[]; fetchedAt: number; total: number; freeCount: number }
export interface AgentDefault { id: AgentId; provider: string; model: string }

const STORAGE_KEY = "agent-ai:model-overrides";
const RENDER_LIMIT = 250;

/** Persisted per-agent model choice (localStorage, per browser). */
export function useModelOverrides() {
  const [overrides, setOverrides] = useState<ModelOverrides>({});
  useEffect(() => {
    try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) setOverrides(JSON.parse(raw)); } catch {}
  }, []);
  const update = useCallback((agentId: AgentId, choice: ModelChoice | null) => {
    setOverrides((prev) => {
      const next = { ...prev };
      if (choice) next[agentId] = choice; else delete next[agentId];
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);
  return [overrides, update] as const;
}

const fmtCtx = (n?: number) => (!n ? null : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M` : `${Math.round(n / 1000)}K`);
const shortModel = (m: string) => (m.length > 28 ? `${m.slice(0, 26)}…` : m);

/** Button shown in the chat header: current model for the selected agent + opens the picker. */
export function ModelPickerButton({ agent, overrides, onChange, defaults }: { agent: "auto" | AgentId; overrides: ModelOverrides; onChange: (a: AgentId, c: ModelChoice | null) => void; defaults: AgentDefault[] }) {
  const [open, setOpen] = useState(false);
  const focus: AgentId = agent === "auto" ? "kelly" : agent;
  const cur = overrides[focus];
  const def = defaults.find((d) => d.id === focus);
  const customCount = Object.keys(overrides).length;
  return (
    <>
      <button onClick={() => setOpen(true)} title="Pilih model AI untuk agent"
        className={clsx("focus-ring flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition", cur ? "border-fg text-fg" : "border-line text-muted hover:border-line-2 hover:text-fg")}>
        <Cpu className="size-3.5" />
        <span className="hidden max-w-48 truncate font-mono text-[11px] sm:inline">{cur ? shortModel(cur.model) : def ? shortModel(def.model) : "Model"}</span>
        <span className="sm:hidden">Model</span>
        {agent === "auto" && customCount > 0 && <span className="rounded bg-fg px-1 text-[10px] text-bg">{customCount}</span>}
        <ChevronDown className="size-3" />
      </button>
      {open && <ModelPickerDialog initialAgent={focus} overrides={overrides} onChange={onChange} defaults={defaults} onClose={() => setOpen(false)} />}
    </>
  );
}

function ModelPickerDialog({ initialAgent, overrides, onChange, defaults, onClose }: { initialAgent: AgentId; overrides: ModelOverrides; onChange: (a: AgentId, c: ModelChoice | null) => void; defaults: AgentDefault[]; onClose: () => void }) {
  const [agentId, setAgentId] = useState<AgentId>(initialAgent);
  const [providers, setProviders] = useState<ProviderInfo[] | null>(null);
  const [provider, setProvider] = useState<ProviderId | null>(null);
  const [lists, setLists] = useState<Partial<Record<ProviderId, ModelList>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [freeOnly, setFreeOnly] = useState(true);

  const current = overrides[agentId];
  const def = defaults.find((d) => d.id === agentId);

  useEffect(() => {
    api<{ providers: ProviderInfo[] }>("/api/models").then((d) => {
      setProviders(d.providers);
      const pick = (overrides[initialAgent]?.provider) ?? d.providers.find((p) => p.configured && p.id === "openrouter")?.id ?? d.providers.find((p) => p.configured)?.id ?? null;
      setProvider(pick as ProviderId | null);
    }).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async (p: ProviderId, refresh = false) => {
    setLoading(true); setError(null);
    try {
      const d = await api<ModelList>(`/api/models?provider=${p}${refresh ? "&refresh=1" : ""}`);
      setLists((l) => ({ ...l, [p]: d }));
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  // ambil daftar model live setiap kali provider dipilih / dialog dibuka
  useEffect(() => { if (provider) load(provider); }, [provider, load]);

  // auto-refresh tiap 60 detik selama dialog terbuka (real time)
  useEffect(() => {
    if (!provider) return;
    const t = setInterval(() => load(provider, true), 60_000);
    return () => clearInterval(t);
  }, [provider, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const list = provider ? lists[provider] : undefined;
  const filtered = useMemo(() => {
    if (!list) return [];
    const s = q.trim().toLowerCase();
    return list.models.filter((m) => (!freeOnly || m.free) && (!s || m.id.toLowerCase().includes(s) || m.name.toLowerCase().includes(s)));
  }, [list, q, freeOnly]);

  const choose = (m: ModelInfo) => { if (provider) onChange(agentId, { provider, model: m.id }); };

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label="Pilih model AI">
      <div className="card flex h-[88dvh] w-full flex-col overflow-hidden rounded-b-none sm:h-[80dvh] sm:max-w-3xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">Model AI per agent</h2>
            <p className="text-xs text-muted">Daftar model diambil langsung dari API key masing-masing provider.</p>
          </div>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-lg text-muted hover:text-fg" aria-label="Tutup"><X className="size-4" /></button>
        </div>

        {/* agent tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2" role="tablist">
          {AGENTS.map((a) => (
            <button key={a.id} role="tab" aria-selected={agentId === a.id} onClick={() => setAgentId(a.id)}
              className={clsx("flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs", agentId === a.id ? "border-fg bg-fg text-bg" : "border-line text-muted hover:text-fg")}>
              <span className="grid size-4 place-items-center rounded font-mono text-[9px]" style={avatarStyle(a.palette)}>{a.name[0]}</span>
              {a.name}
              {overrides[a.id] && <span className={clsx("size-1.5 rounded-full", agentId === a.id ? "bg-bg" : "bg-fg")} />}
            </button>
          ))}
        </div>

        {/* current choice */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs">
          <span className="text-muted">{AGENT_MAP[agentId].name} memakai:</span>
          <span className="rounded border border-line px-1.5 py-0.5 font-mono">{current ? `${current.provider}/${current.model}` : def ? `${def.provider}/${def.model}` : "—"}</span>
          {current ? (
            <button onClick={() => onChange(agentId, null)} className="rounded-lg border border-line px-2 py-1 text-muted hover:text-fg">Kembali ke default admin</button>
          ) : <span className="text-dim">(default dari Admin Panel)</span>}
        </div>

        {/* providers */}
        <div className="flex flex-wrap gap-1.5 px-4 pt-3">
          {providers === null ? <span className="text-xs text-muted">Memuat provider…</span> : providers.map((p) => (
            <button key={p.id} disabled={!p.configured} onClick={() => { setProvider(p.id); setQ(""); }}
              title={p.configured ? undefined : "API key belum diatur di Admin Panel"}
              className={clsx("rounded-lg border px-2.5 py-1.5 text-xs", provider === p.id ? "border-fg bg-fg text-bg" : "border-line text-muted hover:text-fg", !p.configured && "cursor-not-allowed opacity-40")}>
              {p.label}{lists[p.id] ? ` · ${lists[p.id]!.total}` : ""}{!p.configured && " · belum ada key"}
            </button>
          ))}
        </div>

        {/* search + filter */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-card px-2.5">
            <Search className="size-3.5 text-dim" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari model… (mis. deepseek, llama, qwen)" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-dim" />
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
            <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} className="accent-current" />Hanya gratis
          </label>
          <button onClick={() => provider && load(provider, true)} disabled={!provider || loading} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-2 text-xs text-muted hover:text-fg disabled:opacity-40" title="Ambil ulang daftar model dari provider">
            <RefreshCw className={clsx("size-3.5", loading && "animate-spin")} />Refresh
          </button>
        </div>
        {list && (
          <p className="px-4 pb-2 text-[11px] text-dim">
            {list.total} model · {list.freeCount} gratis · menampilkan {Math.min(filtered.length, RENDER_LIMIT)} dari {filtered.length} · diperbarui {new Date(list.fetchedAt).toLocaleTimeString("id-ID")}
          </p>
        )}

        {/* model list */}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {error && <p className="mx-2 rounded-lg border border-danger-line bg-danger-bg p-3 text-sm text-danger">{error}</p>}
          {!error && providers && !providers.some((p) => p.configured) && <p className="p-4 text-sm text-muted">Belum ada API key provider yang diatur. Tambahkan di Admin Panel → API Configuration.</p>}
          {loading && !list && <div className="flex items-center gap-2 p-4 text-sm text-muted"><Loader2 className="size-4 animate-spin" />Mengambil daftar model dari provider…</div>}
          {list && filtered.length === 0 && <p className="p-4 text-sm text-muted">Tidak ada model yang cocok{freeOnly ? " (coba matikan filter \"Hanya gratis\")" : ""}.</p>}
          {filtered.slice(0, RENDER_LIMIT).map((m) => {
            const active = current?.provider === provider && current?.model === m.id;
            return (
              <button key={m.id} onClick={() => choose(m)} className={clsx("flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition", active ? "bg-card-2" : "hover:bg-card-2/60")}>
                <span className={clsx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", active ? "border-fg bg-fg text-bg" : "border-line")}>{active && <Check className="size-3" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm">{m.name}</span>
                    {m.pricing === "free" && <span className="rounded border border-ok px-1 text-[10px] text-ok">GRATIS</span>}
                    {m.pricing === "free-tier" && <span className="rounded border border-ok px-1 text-[10px] text-ok">FREE TIER</span>}
                    {m.pricing === "paid" && m.promptPrice !== undefined && <span className="rounded border border-line px-1 text-[10px] text-dim">${m.promptPrice}/${m.completionPrice} per 1M</span>}
                    {m.pricing === "paid" && m.promptPrice === undefined && <span className="rounded border border-line px-1 text-[10px] text-dim">BERBAYAR</span>}
                    {fmtCtx(m.contextLength) && <span className="text-[10px] text-dim">{fmtCtx(m.contextLength)} ctx</span>}
                    {m.vision && <span className="text-[10px] text-dim">· gambar</span>}
                  </span>
                  <span className="block truncate font-mono text-[11px] text-dim">{m.id}</span>
                </span>
              </button>
            );
          })}
          {filtered.length > RENDER_LIMIT && <p className="p-3 text-center text-xs text-dim">+{filtered.length - RENDER_LIMIT} model lain — persempit dengan pencarian.</p>}
        </div>
      </div>
    </div>
  );
}
