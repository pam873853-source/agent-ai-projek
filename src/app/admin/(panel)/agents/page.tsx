"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PlugZap, RotateCcw, Save } from "lucide-react";
import { Badge, Button, Card, Input, Select, Skeleton, Switch, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api, timeAgo } from "@/lib/client";
import { PROVIDERS, PROVIDER_META } from "@/config/providers";

interface A { id: string; name: string; role: string; enabled: boolean; provider: string; model: string; temperature: number; maxTokens: number; systemPrompt: string; customPrompt: boolean; timeoutMs: number; fallbackProvider: string | null; fallbackModel: string | null; connectionStatus: string; lastTestedAt: string | null; lastError: string | null; defaultPrompt: string }
interface P { provider: string; configured: boolean }

function AgentEditor({ a, providers, onSaved }: { a: A; providers: P[]; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ ...a, systemPrompt: a.customPrompt ? a.systemPrompt : "" });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const keyOk = (p: string | null) => !!p && providers.find((x) => x.provider === p)?.configured;
  const save = async () => {
    setSaving(true);
    try {
      await api(`/api/admin/agents/${a.id}`, { method: "PATCH", json: {
        name: f.name, enabled: f.enabled, provider: f.provider, model: f.model, temperature: Number(f.temperature), maxTokens: Number(f.maxTokens),
        timeoutMs: Number(f.timeoutMs), systemPrompt: f.systemPrompt.trim() ? f.systemPrompt : null,
        fallbackProvider: f.fallbackProvider || null, fallbackModel: f.fallbackModel || null,
      } });
      toast("success", `${f.name} disimpan`); onSaved();
    } catch (e: any) { toast("error", "Gagal menyimpan", e.message); } finally { setSaving(false); }
  };
  const test = async () => {
    setTesting(true); setResult(null);
    try { const r = await api(`/api/admin/agents/${a.id}/test`, { method: "POST", json: {} }); setResult(r); onSaved(); }
    catch (e: any) { toast("error", "Test gagal", e.message); } finally { setTesting(false); }
  };
  const status = !keyOk(a.provider) && !keyOk(a.fallbackProvider) ? "NOT_CONFIGURED" : a.connectionStatus;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-semibold">{a.name} <span className="text-sm font-normal text-muted">· {a.role}</span></h2>
          <p className="font-mono text-[10px] text-dim">{a.lastTestedAt ? `Terakhir dites ${timeAgo(a.lastTestedAt)}` : "Belum pernah dites"}{a.lastError ? ` · ${a.lastError.slice(0, 120)}` : ""}</p></div>
        <div className="flex items-center gap-3"><Badge tone={status === "CONNECTED" ? "ok" : status === "FAILED" ? "danger" : status === "NOT_CONFIGURED" ? "warn" : "default"}>{status === "NOT_CONFIGURED" ? "NOT CONFIGURED" : status}</Badge><Switch checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} label="Aktif" /></div>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Nama tampilan" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Select label="Provider" value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value, model: PROVIDER_META[e.target.value as keyof typeof PROVIDER_META].models[0] })}>
          {PROVIDERS.map((p) => <option key={p} value={p}>{PROVIDER_META[p].label}{keyOk(p) ? "" : " (no key)"}</option>)}
        </Select>
        <div>
          <Input label="Model" list={`models-${a.id}`} value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} />
          <datalist id={`models-${a.id}`}>{PROVIDER_META[f.provider as keyof typeof PROVIDER_META]?.models.map((m) => <option key={m} value={m} />)}</datalist>
        </div>
        <div className="block">
          <span className="mb-1.5 block text-xs font-medium text-muted">API Key</span>
          <Link href="/admin/api-config" className={`flex h-10 items-center rounded-lg border px-3 text-xs ${keyOk(f.provider) ? "border-line text-fg" : "border-[#4a4126] text-warn"}`}>
            {keyOk(f.provider) ? `Memakai key ${PROVIDER_META[f.provider as keyof typeof PROVIDER_META].label}` : "NOT CONFIGURED — atur key provider"}
          </Link>
        </div>
        <Input label="Temperature (0–2)" type="number" step="0.1" min={0} max={2} value={f.temperature} onChange={(e) => setF({ ...f, temperature: e.target.value as any })} />
        <Input label="Max tokens" type="number" min={64} max={64000} value={f.maxTokens} onChange={(e) => setF({ ...f, maxTokens: e.target.value as any })} />
        <Input label="Timeout (ms)" type="number" min={5000} max={600000} step={1000} value={f.timeoutMs} onChange={(e) => setF({ ...f, timeoutMs: e.target.value as any })} />
        <div className="grid grid-cols-2 gap-2">
          <Select label="Fallback" value={f.fallbackProvider ?? ""} onChange={(e) => setF({ ...f, fallbackProvider: e.target.value || null, fallbackModel: e.target.value ? PROVIDER_META[e.target.value as keyof typeof PROVIDER_META].models[0] : null })}>
            <option value="">Tidak ada</option>{PROVIDERS.map((p) => <option key={p} value={p}>{PROVIDER_META[p].label}</option>)}
          </Select>
          <Input label="Model fallback" value={f.fallbackModel ?? ""} disabled={!f.fallbackProvider} onChange={(e) => setF({ ...f, fallbackModel: e.target.value })} />
        </div>
      </div>
      <div className="mt-4">
        <Textarea label="System prompt (kosongkan untuk memakai prompt default)" rows={5} value={f.systemPrompt} placeholder={a.defaultPrompt} onChange={(e) => setF({ ...f, systemPrompt: e.target.value })} className="font-mono text-xs" />
        {f.systemPrompt && <button onClick={() => setF({ ...f, systemPrompt: "" })} className="mt-1 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><RotateCcw className="size-3" />Kembalikan ke default</button>}
      </div>
      {result && (
        <div className="mt-4 space-y-1 rounded-lg border border-line bg-[#0b0b0b] p-3 font-mono text-xs">
          {[["Primary", result.primary], ["Fallback", result.fallback]].filter(([, r]) => r).map(([l, r]: any) => (
            <p key={l} className={r.status === "CONNECTED" ? "text-fg" : r.status === "NOT_CONFIGURED" ? "text-warn" : "text-danger"}>{l}: {r.provider}/{r.model} → {r.status} ({r.latencyMs} ms) — {r.message}</p>
          ))}
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={test} loading={testing}><PlugZap className="size-4" />Test Connection</Button>
        <Button onClick={save} loading={saving}><Save className="size-4" />Simpan</Button>
      </div>
    </Card>
  );
}

export default function AdminAgents() {
  const [d, setD] = useState<{ agents: A[]; providers: P[] } | null>(null);
  const load = () => api<{ agents: A[]; providers: P[] }>("/api/admin/agents").then(setD).catch(() => {});
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-semibold tracking-tight">Manage Agents</h1><p className="mt-1 text-sm text-muted">Provider, model, parameter, prompt, dan fallback setiap pekerja. API key diatur per provider (bukan per agent) di API Configuration.</p></div>
      {!d ? [0, 1].map((i) => <Skeleton key={i} className="h-96" />) : d.agents.map((a) => <AgentEditor key={`${a.id}-${a.connectionStatus}-${a.lastTestedAt}`} a={a} providers={d.providers} onSaved={load} />)}
    </div>
  );
}
