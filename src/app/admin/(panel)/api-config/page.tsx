"use client";
import { useConfirm } from "@/components/ui/confirm";
import { useEffect, useState } from "react";
import { ExternalLink, KeyRound, Trash2 } from "lucide-react";
import { Badge, Button, Card, Input, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api, timeAgo } from "@/lib/client";

interface P { provider: string; label: string; envKey: string; docs: string; configured: boolean; source: "database" | "env" | null; hint: string | null }

function ProviderRow({ p, onChange }: { p: P; onChange: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (value: string | null) => {
    setBusy(true);
    try { await api("/api/admin/providers", { method: "PUT", json: { provider: p.provider, apiKey: value } }); toast("success", value ? `Key ${p.label} disimpan (terenkripsi)` : `Key ${p.label} dihapus dari database`); setKey(""); onChange(); }
    catch (e: any) { toast("error", "Gagal", e.message); } finally { setBusy(false); }
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><KeyRound className="size-4 text-muted" /><h2 className="font-semibold">{p.label}</h2></div>
        <Badge tone={p.configured ? "ok" : "warn"}>{p.configured ? `CONFIGURED · ${p.source === "database" ? "DB (AES-256-GCM)" : "ENV"}` : "NOT CONFIGURED"}</Badge>
      </div>
      <p className="mt-2 text-xs text-muted">Variabel env: <code className="font-mono">{p.envKey}</code>{p.hint && <> · key aktif: <code className="font-mono">{p.hint}</code></>} · <a href={p.docs} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline">dapatkan key <ExternalLink className="size-3" /></a></p>
      <form onSubmit={(e) => { e.preventDefault(); if (key.trim()) save(key.trim()); }} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="flex-1"><Input type="password" autoComplete="off" placeholder={p.configured ? "Masukkan key baru untuk mengganti" : "Tempel API key"} value={key} onChange={(e) => setKey(e.target.value)} aria-label={`API key ${p.label}`} /></div>
        <Button type="submit" loading={busy} disabled={key.trim().length < 10}>Simpan key</Button>
        {p.source === "database" && <Button type="button" variant="danger" onClick={async () => (await confirm({ title: `Hapus API key ${p.label}?`, description: "Key akan dihapus dari database. Bila ada nilai di environment variable, nilai itu yang dipakai.", confirmLabel: "Hapus key", tone: "danger", icon: "trash" })) && save(null)}><Trash2 className="size-4" /></Button>}
      </form>
    </Card>
  );
}

export default function ApiConfig() {
  const [ps, setPs] = useState<P[] | null>(null);
  const [usage, setUsage] = useState<any>(null);
  const load = () => { api<{ providers: P[] }>("/api/admin/providers").then((d) => setPs(d.providers)); api("/api/admin/usage").then(setUsage); };
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">API Configuration</h1>
        <p className="mt-1 text-sm text-muted">Satu API key per provider, dipakai bersama oleh semua agent yang memilih provider tersebut. Key disimpan terenkripsi di server, tidak pernah dikirim kembali ke browser. Key di database mengalahkan variabel env.</p></div>
      <div className="grid gap-4 lg:grid-cols-2">{!ps ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-44" />) : ps.map((p) => <ProviderRow key={p.provider} p={p} onChange={load} />)}</div>
      <Card className="overflow-hidden p-0">
        <h2 className="border-b border-line px-5 py-3 font-semibold">Penggunaan API</h2>
        {!usage ? <Skeleton className="m-4 h-24" /> : usage.byProvider.length === 0 ? <p className="p-5 text-sm text-muted">Belum ada request API.</p> : (
          <>
          <ul className="divide-y divide-line md:hidden">
            {usage.byProvider.map((r: any) => (
              <li key={r.provider + r.model} className="px-5 py-3 font-mono text-xs">
                <p className="truncate text-fg">{r.provider} / {r.model}</p>
                <p className="mt-1 text-muted">{r.requests} req · {r.errors} error · {r.input_tokens}/{r.output_tokens} token · {r.avg_latency} ms</p>
              </li>
            ))}
          </ul>
          <div className="hidden md:block"><table className="w-full table-fixed text-sm">
            <thead className="text-left text-xs text-muted"><tr>{["Provider", "Model", "Requests", "Errors", "Token in", "Token out", "Avg latency"].map((h) => <th key={h} className="px-5 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>{usage.byProvider.map((r: any) => <tr key={r.provider + r.model} className="border-t border-line/60 font-mono text-xs"><td className="px-5 py-2">{r.provider}</td><td className="truncate px-5 py-2">{r.model}</td><td className="px-5 py-2">{r.requests}</td><td className="px-5 py-2">{r.errors}</td><td className="px-5 py-2">{r.input_tokens}</td><td className="px-5 py-2">{r.output_tokens}</td><td className="px-5 py-2">{r.avg_latency} ms</td></tr>)}</tbody>
          </table></div>
          </>
        )}
      </Card>
      {usage?.errors?.length > 0 && (
        <Card>
          <h2 className="mb-3 font-semibold">Error API terbaru</h2>
          <div className="max-h-80 space-y-2 overflow-y-auto font-mono text-xs">{usage.errors.map((e: any) => <p key={e.id} className="break-words text-muted"><span className="text-dim">{timeAgo(e.created_at)}</span> {e.agent_id?.toUpperCase()} {e.provider}/{e.model} — <span className="text-danger">{e.error}</span></p>)}</div>
        </Card>
      )}
    </div>
  );
}
