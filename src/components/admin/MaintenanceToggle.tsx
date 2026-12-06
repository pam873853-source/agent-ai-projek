"use client";
import { useConfirm } from "@/components/ui/confirm";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Power, Wrench } from "lucide-react";
import clsx from "clsx";
import { Button, Card } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

/** Tombol satu klik untuk menyalakan / mematikan mode maintenance. */
export function MaintenanceToggle({ onChange }: { onChange?: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api<{ status: string }>("/api/admin/system").then((d) => setStatus(d.status)).catch(() => {});
  useEffect(() => { load(); }, []);

  const on = status === "MAINTENANCE";
  const toggle = async () => {
    const next = on ? "ONLINE" : "MAINTENANCE";
    const ok = await confirm(on
      ? { title: "Matikan mode maintenance?", description: "Sistem dibuka kembali dan semua pengguna bisa memakai aplikasi lagi.", confirmLabel: "Matikan maintenance", icon: "power" }
      : { title: "Aktifkan mode maintenance?", description: "Semua pengguna akan diarahkan ke halaman maintenance. Admin tetap bisa masuk dan mengelola sistem.", confirmLabel: "Aktifkan maintenance", tone: "warn", icon: "maintenance" });
    if (!ok) return;
    setBusy(true);
    try {
      await api("/api/admin/system", { method: "PATCH", json: { status: next } });
      setStatus(next);
      toast(next === "MAINTENANCE" ? "warning" : "success", next === "MAINTENANCE" ? "Mode maintenance aktif" : "Sistem kembali online", next === "MAINTENANCE" ? "Pengguna sekarang melihat halaman maintenance." : "Semua pengguna bisa memakai aplikasi lagi.");
      onChange?.();
    } catch (e: any) { toast("error", "Gagal mengubah status", e.message); }
    finally { setBusy(false); }
  };

  return (
    <Card className={clsx("flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between", on && "border-warn-line bg-warn-bg")}>
      <div className="flex items-start gap-3">
        <span className={clsx("grid size-10 shrink-0 place-items-center rounded-lg border", on ? "border-warn-line text-warn" : "border-line text-muted")}>{on ? <Wrench className="size-5" /> : <Power className="size-5" />}</span>
        <div>
          <p className="font-semibold">Mode maintenance {status === null ? "" : on ? "AKTIF" : "NONAKTIF"}</p>
          <p className="text-xs text-muted">
            {status === null ? "Memuat status…" : on ? "Pengguna sedang diarahkan ke halaman maintenance. Admin tetap bisa masuk." : status === "OFFLINE" ? "Sistem sedang OFFLINE." : "Sistem online, semua fitur bisa dipakai pengguna."}
            {" "}<Link href="/admin/system" className="underline hover:text-fg">Atur pesan maintenance</Link>
          </p>
        </div>
      </div>
      <Button onClick={toggle} loading={busy} disabled={status === null} variant={on ? "secondary" : "primary"} className="shrink-0">
        {on ? "Matikan Maintenance" : "Aktifkan Maintenance"}
      </Button>
    </Card>
  );
}
