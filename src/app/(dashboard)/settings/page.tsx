"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Monitor, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Button, Card, Input, Skeleton } from "@/components/ui/primitives";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { useToast } from "@/components/ui/toast";
import { api, timeAgo } from "@/lib/client";
import { PROVIDER_META } from "@/config/providers";
import { AvatarEditor } from "@/components/settings/AvatarEditor";

interface Me { id: string; email: string | null; username: string; name: string; role: string; createdAt: string; avatarUrl: string | null }
interface S { id: string; ip: string | null; user_agent: string | null; created_at: string; last_seen_at: string; current: boolean }

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const [me, setMe] = useState<Me | null>(null);
  const [f, setF] = useState({ name: "", email: "" });
  const [saving, setSaving] = useState(false);
  const [sessions, setSessions] = useState<S[] | null>(null);
  const [providers, setProviders] = useState<{ provider: string; configured: boolean }[] | null>(null);
  const loadSessions = () => api<{ sessions: S[] }>("/api/auth/sessions").then((d) => setSessions(d.sessions)).catch(() => setSessions([]));
  useEffect(() => {
    api<{ user: Me }>("/api/auth/me").then((d) => { setMe(d.user); setF({ name: d.user.name ?? "", email: d.user.email ?? "" }); });
    loadSessions();
    api<{ providers: any[] }>("/api/dashboard").then((d) => setProviders(d.providers)).catch(() => setProviders([]));
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try { await api("/api/auth/profile", { method: "PATCH", json: f }); toast("success", "Profil disimpan"); router.refresh(); } catch (err: any) { toast("error", "Gagal menyimpan", err.message); } finally { setSaving(false); }
  };
  const revoke = async (id?: string) => {
    try { await api(`/api/auth/sessions${id ? `?id=${id}` : ""}`, { method: "DELETE" }); toast("success", "Session dicabut"); loadSessions(); } catch (err: any) { toast("error", "Gagal", err.message); }
  };
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader title="Settings" desc="Profil, keamanan akun, dan status integrasi AI." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Profil</h2>
          {!me ? <Skeleton className="mt-4 h-40" /> : (
            <form onSubmit={save} className="mt-4 space-y-4">
              <AvatarEditor name={f.name || me.name} username={me.username} initialUrl={me.avatarUrl} />
              <Input label="Username" value={me.username} disabled />
              <Input label="Nama" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
              <Input label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
              <div className="flex items-center justify-between"><Badge>{me.role}</Badge><Button type="submit" loading={saving}>Simpan</Button></div>
            </form>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Tampilan</h2>
          <p className="mt-1 text-xs text-muted">Pilih mode Sistem (mengikuti pengaturan perangkat), Gelap, atau Terang. Disimpan di browser ini.</p>
          <ThemeToggle withLabels className="mt-4 w-full" />
        </Card>
        <Card>
          <h2 className="font-semibold">Ganti password</h2>
          <div className="mt-4"><ChangePasswordForm /></div>
        </Card>
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Session aktif</h2><Button size="sm" variant="secondary" onClick={() => revoke()}>Cabut session lain</Button></div>
          <div className="mt-4 divide-y divide-line">
            {!sessions ? <Skeleton className="h-20" /> : sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-3 py-3">
                <Monitor className="size-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm">{s.user_agent ?? "Perangkat tidak dikenal"}</p><p className="truncate font-mono text-[10px] text-dim">{s.ip ?? "—"} · aktif {timeAgo(s.last_seen_at)}</p></div>
                {s.current ? <Badge tone="ok">INI</Badge> : <button onClick={() => revoke(s.id)} className="grid size-8 place-items-center rounded text-muted hover:text-danger" aria-label="Cabut"><Trash2 className="size-4" /></button>}
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">Integrasi AI</h2>
          <p className="mt-1 text-xs text-muted">API key dikelola admin di server. Nilai key tidak pernah dikirim ke browser.</p>
          <div className="mt-4 space-y-2">
            {!providers ? <Skeleton className="h-24" /> : providers.map((p) => (
              <div key={p.provider} className="flex justify-between gap-3 text-sm"><span className="text-muted">{PROVIDER_META[p.provider as keyof typeof PROVIDER_META]?.label}</span><span className={`font-mono text-xs ${p.configured ? "" : "text-warn"}`}>{p.configured ? "CONFIGURED" : "NOT CONFIGURED"}</span></div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
