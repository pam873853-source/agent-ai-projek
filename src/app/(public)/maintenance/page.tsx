"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Wrench } from "lucide-react";
import { Logo } from "@/components/ui/logo";

export default function MaintenancePage() {
  const [s, setS] = useState<{ status: string; message?: string } | null>(null);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const d = await (await fetch("/api/system/status", { cache: "no-store" })).json();
        if (stop) return;
        setS(d);
        if (d.status === "ONLINE") {
          const back = new URLSearchParams(location.search).get("next") || "/dashboard";
          window.location.href = back.startsWith("/") ? back : "/dashboard";
        }
      } catch { /* retry */ }
    };
    load();
    const id = setInterval(load, 5000);
    return () => { stop = true; clearInterval(id); };
  }, []);
  return (
    <main className="grid-bg grid min-h-dvh place-items-center px-5">
      <div className="card w-full max-w-md p-8 text-center">
        <div className="flex justify-center"><Logo /></div>
        <Wrench className="mx-auto mt-8 size-8 text-muted" />
        <p className="mt-4 font-mono text-xs tracking-widest text-warn">SYSTEM {s?.status ?? "…"}</p>
        <h1 className="mt-2 text-2xl font-semibold">{s?.status === "OFFLINE" ? "Sistem sedang offline" : "Sedang dalam pemeliharaan"}</h1>
        <p className="mt-3 text-sm text-muted">{s?.message || "Tim kami sedang melakukan pemeliharaan. Halaman ini akan otomatis kembali saat sistem online."}</p>
        <div className="mt-6 flex justify-center gap-2 text-sm">
          <Link href="/" className="rounded-lg border border-line px-4 py-2 hover:border-line-2">Beranda</Link>
          <Link href="/admin/login" className="rounded-lg px-4 py-2 text-muted hover:text-fg">Admin</Link>
        </div>
      </div>
    </main>
  );
}
