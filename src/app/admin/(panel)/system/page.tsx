"use client";
import { useConfirm } from "@/components/ui/confirm";
import { useEffect, useState } from "react";
import { Database, Power, Wrench, WifiOff } from "lucide-react";
import clsx from "clsx";
import { Badge, Button, Card, Input, Skeleton, Switch, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

export default function AdminSystem() {
  const toast = useToast();
  const confirm = useConfirm();
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [landing, setLanding] = useState({ heroTitle: "", heroDescription: "", showOffice: true });
  const [agentS, setAgentS] = useState({ autoMode: true, maxFixCycles: 1, allowRegistration: true });
  const [busy, setBusy] = useState("");
  const load = () => api<any>("/api/admin/system").then((x) => {
    setD(x); setMsg(x.maintenanceMessage ?? "");
    setLanding({ heroTitle: "Meet Your 6 AI Workers.", heroDescription: "", showOffice: true, ...x.landing });
    setAgentS({ autoMode: true, maxFixCycles: 1, allowRegistration: true, ...x.agentSettings });
  });
  useEffect(() => { load(); }, []);
  const patch = async (body: object, key: string, ok: string) => {
    setBusy(key);
    try { await api("/api/admin/system", { method: "PATCH", json: body }); toast("success", ok); load(); } catch (e: any) { toast("error", "Gagal", e.message); } finally { setBusy(""); }
  };
  if (!d) return <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>;
  const modes = [
    { s: "ONLINE", icon: Power, t: "SYSTEM ONLINE", desc: "Semua fitur tersedia untuk pengguna." },
    { s: "MAINTENANCE", icon: Wrench, t: "SYSTEM MAINTENANCE", desc: "Pengguna diarahkan ke halaman maintenance. Landing & admin tetap bisa diakses." },
    { s: "OFFLINE", icon: WifiOff, t: "SYSTEM OFFLINE", desc: "Seluruh API pengguna ditolak. Hanya admin yang dapat masuk." },
  ];
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">System Settings</h1><p className="mt-1 text-sm text-muted">Disimpan di database dan langsung berlaku untuk semua pengguna (realtime via SSE).</p></div>
      <Card>
        <h2 className="font-semibold">Status sistem</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {modes.map((m) => (
            <button key={m.s} disabled={!!busy} onClick={async () => d.status !== m.s && (await confirm({ title: `Ubah status sistem menjadi ${m.s}?`, description: m.s === "ONLINE" ? "Semua pengguna bisa kembali memakai aplikasi." : m.s === "MAINTENANCE" ? "Pengguna akan diarahkan ke halaman maintenance. Admin tetap bisa masuk." : "Sistem dimatikan untuk semua pengguna selain admin.", confirmLabel: `Ya, jadikan ${m.s}`, tone: m.s === "ONLINE" ? "default" : m.s === "MAINTENANCE" ? "warn" : "danger", icon: m.s === "MAINTENANCE" ? "maintenance" : "power" })) && patch({ status: m.s }, m.s, `Sistem sekarang ${m.s}`)}
              className={clsx("rounded-xl border p-4 text-left transition", d.status === m.s ? "border-fg bg-card-2" : "border-line hover:border-line-2")}>
              <m.icon className="size-5" /><p className="mt-3 font-mono text-xs font-semibold tracking-widest">{m.t}</p><p className="mt-1 text-xs text-muted">{m.desc}</p>
              {d.status === m.s && <Badge tone="solid" className="mt-3">AKTIF</Badge>}
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1"><Input label="Pesan maintenance" value={msg} maxLength={500} onChange={(e) => setMsg(e.target.value)} placeholder="Contoh: Kami sedang meningkatkan server, kembali pukul 14.00 WITA." /></div>
          <Button variant="secondary" loading={busy === "msg"} onClick={() => patch({ maintenanceMessage: msg }, "msg", "Pesan disimpan")}>Simpan pesan</Button>
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Landing page</h2>
          <div className="mt-4 space-y-4">
            <Input label="Judul hero" value={landing.heroTitle} onChange={(e) => setLanding({ ...landing, heroTitle: e.target.value })} />
            <Textarea label="Deskripsi hero" rows={3} value={landing.heroDescription} onChange={(e) => setLanding({ ...landing, heroDescription: e.target.value })} />
            <Switch checked={landing.showOffice} onChange={(v) => setLanding({ ...landing, showOffice: v })} label="Tampilkan 3D Office di landing" />
            <div className="flex justify-end"><Button loading={busy === "landing"} onClick={() => patch({ landing }, "landing", "Landing diperbarui")}>Simpan</Button></div>
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">Agent settings</h2>
          <div className="mt-4 space-y-4">
            <Switch checked={agentS.autoMode} onChange={(v) => setAgentS({ ...agentS, autoMode: v })} label="Mode Auto (orchestrator Kelly) aktif" />
            <Switch checked={agentS.allowRegistration} onChange={(v) => setAgentS({ ...agentS, allowRegistration: v })} label="Izinkan pendaftaran pengguna baru" />
            <Input label="Siklus fix Dimas → Liana (0–3)" type="number" min={0} max={3} value={agentS.maxFixCycles} onChange={(e) => setAgentS({ ...agentS, maxFixCycles: Math.max(0, Math.min(3, Number(e.target.value))) })} />
            <div className="flex justify-end"><Button loading={busy === "agent"} onClick={() => patch({ agentSettings: agentS }, "agent", "Agent settings disimpan")}>Simpan</Button></div>
          </div>
        </Card>
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><Database className="size-4" />Database</h2><span className="font-mono text-xs text-muted">{d.database.size} · {d.database.latency} ms</span></div>
        <p className="mt-1 truncate font-mono text-[11px] text-dim">{d.database.version}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {d.database.tables.map((t: any) => <div key={t.table} className="rounded-lg border border-line px-3 py-2"><p className="truncate font-mono text-[11px] text-muted">{t.table}</p><p className="text-sm font-semibold tabular-nums">{t.rows}</p></div>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={busy === "s"} onClick={() => patch({ action: "cleanup-sessions" }, "s", "Session kedaluwarsa dibersihkan")}>Bersihkan session kedaluwarsa</Button>
          <Button size="sm" variant="secondary" loading={busy === "r"} onClick={() => patch({ action: "cleanup-rate-limits" }, "r", "Rate limit dibersihkan")}>Bersihkan rate limit</Button>
          <Button size="sm" variant="danger" loading={busy === "t"} onClick={async () => (await confirm({ title: "Hentikan tugas macet?", description: "Tugas yang berjalan lebih dari 5 menit akan ditandai gagal.", confirmLabel: "Hentikan", tone: "danger", icon: "warning" })) && patch({ action: "reap-tasks" }, "t", "Tugas macet dihentikan")}>Hentikan tugas macet</Button>
        </div>
      </Card>
    </div>
  );
}
