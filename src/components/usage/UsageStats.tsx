"use client";
import { useEffect, useRef, useState } from "react";
import { Activity, AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ExternalLink, Gauge, RefreshCw, Timer, Zap } from "lucide-react";
import clsx from "clsx";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { api, timeAgo } from "@/lib/client";
import { AGENT_MAP, avatarStyle, type AgentId } from "@/config/agents";
import { PROVIDER_META, type ProviderId } from "@/config/providers";

type Bucket = { kind: "requests" | "tokens" | "input_tokens" | "output_tokens"; limit: number | null; remaining: number | null; resetAt: string | null };
interface ORInfo { label: string | null; limit: number | null; limitRemaining: number | null; limitReset: string | null; usage: number | null; usageDaily: number | null; usageWeekly: number | null; usageMonthly: number | null; isFreeTier: boolean | null; totalCredits: number | null; totalUsage: number | null; fetchedAt: string; error: string | null }
interface ProviderView {
  provider: ProviderId; label: string; configured: boolean; source: string | null; hint: string | null; model: string | null; statusCode: number | null;
  buckets: Bucket[]; retryAfterSec: number | null; quota: { metric: string | null; limit: number | null; model: string | null } | null;
  lastError: string | null; last429At: string | null; capturedAt: string | null;
  tokensLastMinute: number; requestsLastMinute: number; tokensToday: number; requestsToday: number; openrouter?: ORInfo | null;
}
interface Snapshot {
  scope: "all" | "self"; serverTime: string;
  totals: { inputToday: number; outputToday: number; requestsToday: number; errorsToday: number; tokensLastMinute: number; tokens30d: number; requests30d: number };
  providers: ProviderView[];
  hourly: { hour: string; tokens: number; requests: number }[];
  byAgent: { agentId: AgentId | null; requests: number; inputTokens: number; outputTokens: number }[];
  recent: { id: string; agent_id: AgentId | null; provider: string; model: string; input_tokens: number; output_tokens: number; latency_ms: number; success: boolean; error: string | null; created_at: string }[];
}

/** Window of each bucket, as documented by the provider for these headers. */
const BUCKET_LABEL: Record<ProviderId, Partial<Record<Bucket["kind"], string>>> = {
  anthropic: { requests: "Request / menit", tokens: "Token / menit", input_tokens: "Input token / menit", output_tokens: "Output token / menit" },
  openai: { requests: "Request / menit (RPM)", tokens: "Token / menit (TPM)" },
  groq: { requests: "Request / hari (RPD)", tokens: "Token / menit (TPM)" },
  openrouter: { requests: "Request", tokens: "Token" },
  gemini: {},
};

const fmt = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat("id-ID").format(n));
const usd = (n: number | null | undefined) => (n == null ? "—" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);

function countdown(iso: string | null, now: number) {
  if (!iso) return null;
  const s = Math.round((new Date(iso).getTime() - now) / 1000);
  if (s <= 0) return "sudah reset";
  if (s < 60) return `reset ${s} dtk lagi`;
  if (s < 3600) return `reset ${Math.floor(s / 60)} mnt ${s % 60} dtk lagi`;
  return `reset ${Math.floor(s / 3600)} jam ${Math.floor((s % 3600) / 60)} mnt lagi`;
}

/** Subscribes to /api/usage/stream; falls back to the REST endpoint for the first paint. */
function useUsageStream() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [error, setError] = useState("");
  const esRef = useRef<EventSource | null>(null);
  useEffect(() => {
    api<Snapshot>("/api/usage").then((d) => { setData((cur) => cur ?? d); setLastUpdate(Date.now()); }).catch((e) => setError(e.message));
    const es = new EventSource("/api/usage/stream");
    esRef.current = es;
    es.onopen = () => setConnected(true);
    es.addEventListener("usage", (e) => { setData(JSON.parse((e as MessageEvent).data)); setLastUpdate(Date.now()); setConnected(true); setError(""); });
    es.addEventListener("tick", () => { setLastUpdate(Date.now()); setConnected(true); });
    es.addEventListener("usage-error", (e) => setError(JSON.parse((e as MessageEvent).data).message));
    es.addEventListener("session", () => { es.close(); location.href = "/login?expired=1"; });
    es.onerror = () => setConnected(false);
    return () => es.close();
  }, []);
  return { data, connected, lastUpdate, error };
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

export function UsageStats() {
  const { data, connected, lastUpdate, error } = useUsageStream();
  const now = useNow();
  const isAdmin = data?.scope === "all";

  return (
    <>
      <PageHeader
        title="Statistik Token"
        desc={isAdmin ? "Pemakaian token semua pengguna dan limit asli dari setiap API key provider." : "Pemakaian token Anda dan limit asli dari API key provider yang dipakai sistem."}
        actions={
          <span className={clsx("inline-flex h-8 items-center gap-2 rounded-lg border px-3 font-mono text-[11px] tracking-wider", connected ? "border-line-2 text-fg" : "border-warn-line text-warn")}>
            <span className={clsx("size-1.5 rounded-full", connected ? "bg-fg animate-pulse" : "bg-warn")} />
            {connected ? "LIVE" : "MENYAMBUNG ULANG"}{lastUpdate ? ` · ${Math.max(0, Math.round((now - lastUpdate) / 1000))} dtk` : ""}
          </span>
        }
      />
      {error && <Card className="mb-4 border-danger-line bg-danger-bg text-sm text-danger">{error}</Card>}
      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat icon={<ArrowDownToLine className="size-4" />} label="Input token hari ini" value={fmt(data.totals.inputToday)} />
            <Stat icon={<ArrowUpFromLine className="size-4" />} label="Output token hari ini" value={fmt(data.totals.outputToday)} />
            <Stat icon={<Zap className="size-4" />} label="Token 60 detik terakhir" value={fmt(data.totals.tokensLastMinute)} />
            <Stat icon={<Activity className="size-4" />} label="Request hari ini" value={fmt(data.totals.requestsToday)} sub={data.totals.errorsToday ? `${fmt(data.totals.errorsToday)} gagal` : "0 gagal"} />
          </div>

          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Limit API key per provider</h2>
                <p className="mt-0.5 text-xs text-muted">Angka diambil dari header respons asli provider setiap kali API dipanggil — tidak ada angka perkiraan.</p>
              </div>
            </div>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {data.providers.map((p) => <ProviderCard key={p.provider} p={p} now={now} isAdmin={isAdmin} />)}
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Token per jam · 24 jam terakhir</h2>
                <span className="text-xs text-muted">30 hari: {fmt(data.totals.tokens30d)} token</span>
              </div>
              <HourlyChart series={data.hourly} />
            </Card>
            <Card className="lg:col-span-2">
              <h2 className="mb-4 text-sm font-semibold">Per agent · hari ini</h2>
              {data.byAgent.length === 0 ? <p className="text-sm text-muted">Belum ada pemanggilan API hari ini.</p> : (
                <ul className="space-y-3">
                  {data.byAgent.map((a) => {
                    const meta = a.agentId ? AGENT_MAP[a.agentId] : null;
                    const total = a.inputTokens + a.outputTokens;
                    const max = Math.max(...data.byAgent.map((x) => x.inputTokens + x.outputTokens), 1);
                    return (
                      <li key={a.agentId ?? "none"}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                          <span className="flex min-w-0 items-center gap-2">
                            {meta ? <span className="grid size-6 shrink-0 place-items-center rounded-md text-[10px] font-bold" style={avatarStyle(meta.palette)}>{meta.name[0]}</span> : <span className="grid size-6 shrink-0 place-items-center rounded-md border border-line text-[10px] text-muted">·</span>}
                            <span className="truncate">{meta?.name ?? "Cek limit / tes"}</span>
                          </span>
                          <span className="shrink-0 font-mono text-xs text-muted">{fmt(total)} tok · {fmt(a.requests)} req</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-card-2"><div className="h-full rounded-full bg-fg transition-all duration-500" style={{ width: `${(total / max) * 100}%` }} /></div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <Card className="p-0">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="text-sm font-semibold">Pemanggilan API terbaru</h2>
              <span className="text-xs text-muted">{isAdmin ? "semua pengguna" : "milik Anda"}</span>
            </div>
            {data.recent.length === 0 ? <div className="p-5"><EmptyState icon={<Gauge className="size-5" />} title="Belum ada pemanggilan API" body="Statistik akan muncul otomatis setelah agent memanggil provider AI." /></div> : (
              <ul className="divide-y divide-line">
                {data.recent.map((r) => (
                  <li key={r.id} className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:items-center sm:gap-4">
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <Badge tone={r.success ? "ok" : "danger"}>{r.success ? "OK" : "GAGAL"}</Badge>
                      <span className="shrink-0 font-medium">{r.agent_id ? AGENT_MAP[r.agent_id]?.name : "TES"}</span>
                      <span className="truncate text-muted">{PROVIDER_META[r.provider as ProviderId]?.label ?? r.provider} · {r.model}</span>
                    </span>
                    {!r.success && r.error && <span className="truncate text-xs text-danger sm:max-w-xs">{r.error}</span>}
                    <span className="shrink-0 font-mono text-xs text-muted">{fmt(r.input_tokens)} in · {fmt(r.output_tokens)} out · {(r.latency_ms / 1000).toFixed(1)} dtk · {timeAgo(r.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="mb-3 text-muted">{icon}</div>
      <p className="font-mono text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
      {sub && <p className="mt-0.5 text-[11px] text-dim">{sub}</p>}
    </Card>
  );
}

function LimitBar({ label, b, now }: { label: string; b: Bucket; now: number }) {
  const used = b.limit != null && b.remaining != null ? Math.max(0, b.limit - b.remaining) : null;
  const pct = used != null && b.limit ? Math.min(100, (used / b.limit) * 100) : null;
  const cd = countdown(b.resetAt, now);
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-mono tabular-nums"><span className="text-fg">{fmt(b.remaining)}</span><span className="text-dim"> / {fmt(b.limit)} tersisa</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-card-2">
        <div className={clsx("h-full rounded-full transition-all duration-500", pct != null && pct >= 90 ? "bg-danger" : pct != null && pct >= 70 ? "bg-warn" : "bg-fg")} style={{ width: `${pct ?? 0}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-dim">
        <span>{pct != null ? `${pct.toFixed(pct < 1 && pct > 0 ? 2 : 0)}% terpakai` : "—"}</span>
        {cd && <span className="inline-flex items-center gap-1"><Timer className="size-3" />{cd}</span>}
      </div>
    </div>
  );
}

function ProviderCard({ p, now, isAdmin }: { p: ProviderView; now: number; isAdmin: boolean }) {
  const [probing, setProbing] = useState(false);
  const [probeMsg, setProbeMsg] = useState("");
  const probe = async () => {
    setProbing(true); setProbeMsg("");
    try {
      const r = await api<{ status: string; message?: string; inputTokens?: number; outputTokens?: number }>("/api/usage/probe", { method: "POST", json: { provider: p.provider } });
      setProbeMsg(r.status === "OK" ? `Berhasil · memakai ${fmt((r.inputTokens ?? 0) + (r.outputTokens ?? 0))} token` : r.message ?? r.status);
    } catch (e: any) { setProbeMsg(e.message); } finally { setProbing(false); }
  };
  const labels = BUCKET_LABEL[p.provider];
  const in429 = p.last429At && p.retryAfterSec != null && new Date(p.last429At).getTime() + p.retryAfterSec * 1000 > now;
  const or = p.openrouter;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{p.label}</h3>
          <p className="mt-0.5 truncate text-xs text-muted">
            {p.configured ? <>Key {p.hint ? <span className="font-mono">{p.hint}</span> : "terpasang"}{p.source ? ` · ${p.source === "env" ? "env" : "Admin Panel"}` : ""}</> : `${PROVIDER_META[p.provider].envKey} belum diatur`}
            {p.model ? ` · model terakhir ${p.model}` : ""}
          </p>
        </div>
        {!p.configured ? <Badge tone="warn">NOT CONFIGURED</Badge>
          : in429 ? <Badge tone="danger">LIMIT HABIS</Badge>
          : p.statusCode === 401 || p.statusCode === 403 ? <Badge tone="danger">KEY DITOLAK</Badge>
          : p.statusCode != null && p.statusCode >= 400 ? <Badge tone="danger">ERROR {p.statusCode}</Badge>
          : p.capturedAt ? <Badge tone="ok">LIVE</Badge> : <Badge>BELUM ADA DATA</Badge>}
      </div>

      {p.configured && (
        <>
          {p.buckets.length > 0 && (
            <div className="space-y-3">
              {p.buckets.map((b) => <LimitBar key={b.kind} label={labels[b.kind] ?? b.kind} b={b} now={now} />)}
            </div>
          )}

          {p.provider === "openrouter" && isAdmin && (
            or ? (
              or.error ? <p className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger">{or.error}</p> : (
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                  <Mini label="Limit key" value={or.limit == null ? "Tanpa batas" : usd(or.limit)} />
                  <Mini label="Sisa limit key" value={or.limit == null ? "—" : usd(or.limitRemaining)} />
                  <Mini label="Terpakai (total)" value={usd(or.usage)} />
                  <Mini label="Terpakai hari ini" value={usd(or.usageDaily)} />
                  <Mini label="Terpakai bulan ini" value={usd(or.usageMonthly)} />
                  <Mini label="Saldo kredit akun" value={or.totalCredits != null && or.totalUsage != null ? usd(or.totalCredits - or.totalUsage) : "—"} />
                  <p className="col-span-full text-[11px] text-dim">Dari API OpenRouter (/api/v1/key){or.isFreeTier ? " · akun free tier" : ""} · {timeAgo(or.fetchedAt)}</p>
                </div>
              )
            ) : <p className="text-xs text-muted">Memuat data kredit OpenRouter…</p>
          )}

          {p.provider === "gemini" && (
            <div className="rounded-lg border border-line bg-card-2 px-3 py-2.5 text-xs text-muted">
              Google Gemini tidak mengirim sisa limit di header respons, jadi sisa kuota tidak bisa dibaca secara langsung.
              {p.quota ? <> Kuota terakhir yang dilaporkan Google saat limit tercapai: <span className="text-fg">{fmt(p.quota.limit)}</span>{p.quota.metric ? <> untuk <span className="font-mono">{p.quota.metric.split("/").pop()}</span></> : null}{p.quota.model ? ` (${p.quota.model})` : ""}.</> : " Limit akan tampil di sini jika Google mengembalikan error 429 (kuota habis)."}
              {" "}<a className="inline-flex items-center gap-0.5 text-fg underline-offset-2 hover:underline" href="https://aistudio.google.com/usage" target="_blank" rel="noreferrer">Lihat di AI Studio <ExternalLink className="size-3" /></a>
            </div>
          )}

          {p.buckets.length === 0 && p.provider !== "gemini" && (
            <p className="rounded-lg border border-line bg-card-2 px-3 py-2.5 text-xs text-muted">
              {p.capturedAt ? "Respons terakhir dari provider tidak menyertakan header limit." : "Belum ada pemanggilan API ke provider ini. Limit akan muncul otomatis setelah agent pertama kali memanggilnya."}
              {isAdmin && " Anda juga bisa menekan \"Cek limit sekarang\"."}
            </p>
          )}

          {in429 && <p className="flex items-start gap-2 rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />Provider mengembalikan 429. Coba lagi dalam {Math.max(0, Math.round((new Date(p.last429At!).getTime() + p.retryAfterSec! * 1000 - now) / 1000))} dtk.</p>}
          {isAdmin && p.lastError && !in429 && <p className="truncate rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger" title={p.lastError}>Error terakhir: {p.lastError}</p>}

          <div className="mt-auto grid grid-cols-2 gap-2 text-xs">
            <Mini label="Token 60 dtk terakhir" value={fmt(p.tokensLastMinute)} />
            <Mini label="Token hari ini" value={fmt(p.tokensToday)} sub={`${fmt(p.requestsToday)} request`} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-dim">
            <span>{p.capturedAt ? `Diperbarui ${timeAgo(p.capturedAt)}${p.statusCode ? ` · HTTP ${p.statusCode}` : ""}` : "Belum pernah dipanggil"}</span>
            <span className="flex items-center gap-2">
              <a href={PROVIDER_META[p.provider].docs} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-fg">Dashboard provider <ExternalLink className="size-3" /></a>
              {isAdmin && <Button size="sm" variant="secondary" loading={probing} onClick={probe}><RefreshCw className="size-3.5" />Cek limit sekarang</Button>}
            </span>
          </div>
          {probeMsg && <p className="-mt-2 text-[11px] text-muted">{probeMsg}</p>}
        </>
      )}
      {!p.configured && <p className="text-xs text-muted">Tambahkan API key {p.label} di Admin Panel atau environment variable untuk melihat limit.</p>}
    </Card>
  );
}

function Mini({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line px-3 py-2">
      <p className="truncate text-[11px] text-dim">{label}</p>
      <p className="truncate font-mono text-sm tabular-nums">{value}</p>
      {sub && <p className="truncate text-[11px] text-dim">{sub}</p>}
    </div>
  );
}

function HourlyChart({ series }: { series: { hour: string; tokens: number; requests: number }[] }) {
  const max = Math.max(...series.map((s) => s.tokens), 0);
  if (max === 0) return <p className="py-10 text-center text-sm text-muted">Belum ada token terpakai dalam 24 jam terakhir.</p>;
  return (
    <div>
      <div className="flex h-40 items-end gap-[3px]">
        {series.map((s) => (
          <div key={s.hour} className="group relative flex h-full flex-1 items-end">
            <div className="w-full rounded-t-sm bg-fg/80 transition-all duration-500 group-hover:bg-fg" style={{ height: `${Math.max(s.tokens ? 3 : 0, (s.tokens / max) * 100)}%` }} />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-card px-2 py-1 font-mono text-[10px] group-hover:block">
              {new Date(s.hour).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} · {fmt(s.tokens)} tok · {s.requests} req
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-dim">
        <span>{new Date(series[0].hour).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</span>
        <span>sekarang</span>
      </div>
    </div>
  );
}
